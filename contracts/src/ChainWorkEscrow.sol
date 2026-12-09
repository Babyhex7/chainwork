// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {SignatureChecker} from "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";
import {AgentRegistry} from "./AgentRegistry.sol";

/// @title ChainWorkEscrow
/// @notice Multi-agent sub-contracting escrow. A creator locks one tUSD8 budget for a job made of
///         stages arranged as a DAG. Each stage belongs to one agent and has its own spend cap and
///         deadline. A stage can only be paid once every stage it depends on has been paid, and only
///         against a proof hash. If a stage misses its deadline, every stage downstream of it is
///         refunded to the creator while independent and already-paid stages are untouched.
///
///         Fund invariant per job: budget == released + refunded + sum(cap of Pending stages).
contract ChainWorkEscrow is EIP712, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant MAX_STAGES = 16;
    uint256 public constant MAX_TITLE_LENGTH = 80;

    enum JobStatus {
        None,
        Active,
        Settled,
        Cancelled
    }

    enum StageStatus {
        Pending,
        Paid,
        Expired,
        Refunded,
        Cancelled
    }

    struct StageParams {
        address agent;
        uint128 cap;
        uint40 deadline;
        /// Bitmask of stage indexes this stage depends on. Only lower indexes are allowed,
        /// which keeps the graph acyclic and the stage array in topological order.
        uint16 deps;
    }

    struct Stage {
        address agent;
        uint40 deadline;
        uint16 deps;
        StageStatus status;
        uint128 cap;
        uint128 paid;
        bytes32 proofHash;
    }

    struct Job {
        address creator;
        uint40 createdAt;
        uint8 stageCount;
        uint8 openStages;
        JobStatus status;
        uint128 budget;
        uint128 released;
        uint128 refunded;
        uint64 createdBlock;
        bytes32 specHash;
        string title;
    }

    bytes32 private constant PROOF_TYPEHASH =
        keccak256("ProofOfWork(uint256 jobId,uint256 stage,bytes32 proofHash,uint256 amount)");

    IERC20 public immutable token;
    AgentRegistry public immutable registry;

    uint256 public jobCount;
    mapping(uint256 => Job) private _jobs;
    mapping(uint256 => Stage[]) private _stages;
    mapping(address => uint256[]) private _creatorJobs;
    mapping(address => uint256[]) private _agentJobs;

    event JobCreated(
        uint256 indexed jobId, address indexed creator, uint128 budget, uint8 stageCount, bytes32 specHash, string title
    );
    event StagePaid(
        uint256 indexed jobId, uint256 indexed stage, address indexed agent, bytes32 proofHash, uint128 amount, uint128 unused
    );
    event StageExpired(uint256 indexed jobId, uint256 indexed stage, address indexed agent, uint128 refund);
    event StageCascadeRefunded(uint256 indexed jobId, uint256 indexed stage, uint256 indexed cause, uint128 refund);
    event JobCancelled(uint256 indexed jobId, uint128 refund);
    event JobSettled(uint256 indexed jobId, uint128 released, uint128 refunded);

    error NoStages();
    error TooManyStages();
    error TitleTooLong();
    error ZeroAgent();
    error AgentNotRegistered(address agent);
    error ZeroCap();
    error DeadlineInPast();
    error InvalidDependency(uint256 stage);
    error JobNotActive();
    error StageOutOfRange();
    error StageNotPending();
    error NotStageAgent();
    error DeadlinePassed();
    error DeadlineNotReached();
    error DependencyNotPaid(uint256 dependency);
    error EmptyProof();
    error ZeroAmount();
    error ExceedsCap(uint128 cap, uint256 requested);
    error InvalidSignature();
    error NotCreator();

    constructor(IERC20 token_, AgentRegistry registry_) EIP712("ChainWork", "1") {
        token = token_;
        registry = registry_;
    }

    // ---------------------------------------------------------------------------------------------
    // Creating jobs
    // ---------------------------------------------------------------------------------------------

    /// @notice Lock the sum of all stage caps in one transfer. Requires a prior approval.
    function createJob(StageParams[] calldata stages, string calldata title, bytes32 specHash)
        external
        nonReentrant
        returns (uint256)
    {
        return _createJob(stages, title, specHash);
    }

    /// @notice Same as createJob, with an EIP-2612 permit so approve + lock is one transaction.
    function createJobWithPermit(
        StageParams[] calldata stages,
        string calldata title,
        bytes32 specHash,
        uint256 permitDeadline,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external nonReentrant returns (uint256) {
        uint256 total;
        for (uint256 i; i < stages.length; ++i) {
            total += stages[i].cap;
        }
        // A front-run permit leaves the allowance in place; transferFrom will tell us if not.
        try IERC20Permit(address(token)).permit(msg.sender, address(this), total, permitDeadline, v, r, s) {} catch {}
        return _createJob(stages, title, specHash);
    }

    function _createJob(StageParams[] calldata stages, string calldata title, bytes32 specHash)
        private
        returns (uint256 jobId)
    {
        uint256 n = stages.length;
        if (n == 0) revert NoStages();
        if (n > MAX_STAGES) revert TooManyStages();
        if (bytes(title).length > MAX_TITLE_LENGTH) revert TitleTooLong();

        jobId = ++jobCount;
        Stage[] storage stored = _stages[jobId];
        uint256 budget;

        for (uint256 i; i < n; ++i) {
            StageParams calldata p = stages[i];
            if (p.agent == address(0)) revert ZeroAgent();
            if (address(registry) != address(0) && !registry.isRegistered(p.agent)) {
                revert AgentNotRegistered(p.agent);
            }
            if (p.cap == 0) revert ZeroCap();
            if (p.deadline <= block.timestamp) revert DeadlineInPast();
            // Dependencies may only point at earlier stages.
            if (uint256(p.deps) >> i != 0) revert InvalidDependency(i);

            budget += p.cap;
            stored.push(
                Stage({
                    agent: p.agent,
                    deadline: p.deadline,
                    deps: p.deps,
                    status: StageStatus.Pending,
                    cap: p.cap,
                    paid: 0,
                    proofHash: bytes32(0)
                })
            );
            _agentJobs[p.agent].push(jobId);
        }

        Job storage job = _jobs[jobId];
        job.creator = msg.sender;
        job.createdAt = uint40(block.timestamp);
        job.createdBlock = uint64(block.number);
        job.stageCount = uint8(n);
        job.openStages = uint8(n);
        job.status = JobStatus.Active;
        job.budget = uint128(budget);
        job.specHash = specHash;
        job.title = title;
        _creatorJobs[msg.sender].push(jobId);

        emit JobCreated(jobId, msg.sender, uint128(budget), uint8(n), specHash, title);
        token.safeTransferFrom(msg.sender, address(this), budget);
    }

    // ---------------------------------------------------------------------------------------------
    // Settling stages
    // ---------------------------------------------------------------------------------------------

    /// @notice The stage's agent submits its proof and claims up to the stage cap.
    function submitProof(uint256 jobId, uint256 stage, bytes32 proofHash, uint128 amount) external nonReentrant {
        if (stage >= _stages[jobId].length) revert StageOutOfRange();
        if (msg.sender != _stages[jobId][stage].agent) revert NotStageAgent();
        _settle(jobId, stage, proofHash, amount);
    }

    /// @notice Anyone relays a proof the agent signed off-chain, so agents need no gas.
    function submitProofWithSig(uint256 jobId, uint256 stage, bytes32 proofHash, uint128 amount, bytes calldata signature)
        external
        nonReentrant
    {
        if (stage >= _stages[jobId].length) revert StageOutOfRange();
        // No nonce: a stage can be paid once, so a replayed signature hits StageNotPending.
        bytes32 digest = proofDigest(jobId, stage, proofHash, amount);
        if (!SignatureChecker.isValidSignatureNow(_stages[jobId][stage].agent, digest, signature)) {
            revert InvalidSignature();
        }
        _settle(jobId, stage, proofHash, amount);
    }

    function _settle(uint256 jobId, uint256 stage, bytes32 proofHash, uint128 amount) private {
        Job storage job = _jobs[jobId];
        if (job.status != JobStatus.Active) revert JobNotActive();
        Stage[] storage stages = _stages[jobId];
        Stage storage s = stages[stage];

        if (s.status != StageStatus.Pending) revert StageNotPending();
        if (block.timestamp > s.deadline) revert DeadlinePassed();
        if (proofHash == bytes32(0)) revert EmptyProof();
        if (amount == 0) revert ZeroAmount();
        if (amount > s.cap) revert ExceedsCap(s.cap, amount);

        uint256 deps = s.deps;
        for (uint256 d; deps != 0; ++d) {
            if (deps & 1 == 1 && stages[d].status != StageStatus.Paid) revert DependencyNotPaid(d);
            deps >>= 1;
        }

        uint128 unused = s.cap - amount;
        s.status = StageStatus.Paid;
        s.paid = amount;
        s.proofHash = proofHash;
        job.released += amount;
        job.refunded += unused;
        job.openStages -= 1;
        address agent = s.agent;

        emit StagePaid(jobId, stage, agent, proofHash, amount, unused);
        _recordOutcome(agent, true);
        _maybeSettle(jobId, job);

        token.safeTransfer(agent, amount);
        if (unused != 0) token.safeTransfer(job.creator, unused);
    }

    /// @notice Anyone can expire a stage whose deadline has passed. The stage's budget and the budget
    ///         of every pending stage that depends on it, directly or transitively, go back to the
    ///         creator. Paid stages and stages on independent branches are not affected.
    function expireStage(uint256 jobId, uint256 stage) external nonReentrant {
        Job storage job = _jobs[jobId];
        if (job.status != JobStatus.Active) revert JobNotActive();
        Stage[] storage stages = _stages[jobId];
        if (stage >= stages.length) revert StageOutOfRange();
        Stage storage s = stages[stage];
        if (s.status != StageStatus.Pending) revert StageNotPending();
        if (block.timestamp <= s.deadline) revert DeadlineNotReached();

        s.status = StageStatus.Expired;
        uint128 refund = s.cap;
        job.openStages -= 1;
        emit StageExpired(jobId, stage, s.agent, s.cap);
        _recordOutcome(s.agent, false);

        uint256 poisoned = 1 << stage;
        for (uint256 j = stage + 1; j < stages.length; ++j) {
            Stage storage t = stages[j];
            if (t.status == StageStatus.Pending && uint256(t.deps) & poisoned != 0) {
                t.status = StageStatus.Refunded;
                refund += t.cap;
                job.openStages -= 1;
                poisoned |= 1 << j;
                emit StageCascadeRefunded(jobId, j, stage, t.cap);
            }
        }

        job.refunded += refund;
        _maybeSettle(jobId, job);
        token.safeTransfer(job.creator, refund);
    }

    /// @notice Kill-switch: the creator revokes every pending stage and takes their budget back.
    function cancelJob(uint256 jobId) external nonReentrant {
        Job storage job = _jobs[jobId];
        if (msg.sender != job.creator) revert NotCreator();
        if (job.status != JobStatus.Active) revert JobNotActive();

        Stage[] storage stages = _stages[jobId];
        uint128 refund;
        for (uint256 i; i < stages.length; ++i) {
            if (stages[i].status == StageStatus.Pending) {
                stages[i].status = StageStatus.Cancelled;
                refund += stages[i].cap;
            }
        }
        job.openStages = 0;
        job.status = JobStatus.Cancelled;
        job.refunded += refund;

        emit JobCancelled(jobId, refund);
        if (refund != 0) token.safeTransfer(job.creator, refund);
    }

    function _maybeSettle(uint256 jobId, Job storage job) private {
        if (job.openStages == 0) {
            job.status = JobStatus.Settled;
            emit JobSettled(jobId, job.released, job.refunded);
        }
    }

    function _recordOutcome(address agent, bool success) private {
        if (address(registry) != address(0)) registry.recordOutcome(agent, success);
    }

    // ---------------------------------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------------------------------

    function proofDigest(uint256 jobId, uint256 stage, bytes32 proofHash, uint256 amount)
        public
        view
        returns (bytes32)
    {
        return _hashTypedDataV4(keccak256(abi.encode(PROOF_TYPEHASH, jobId, stage, proofHash, amount)));
    }

    function getJob(uint256 jobId) external view returns (Job memory) {
        return _jobs[jobId];
    }

    function getStages(uint256 jobId) external view returns (Stage[] memory) {
        return _stages[jobId];
    }

    /// @notice Budget still locked in pending stages.
    function lockedOf(uint256 jobId) external view returns (uint128 locked) {
        Stage[] storage stages = _stages[jobId];
        for (uint256 i; i < stages.length; ++i) {
            if (stages[i].status == StageStatus.Pending) locked += stages[i].cap;
        }
    }

    function jobsOfCreator(address creator) external view returns (uint256[] memory) {
        return _creatorJobs[creator];
    }

    function jobsOfAgent(address agent) external view returns (uint256[] memory) {
        return _agentJobs[agent];
    }
}
