// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {ChainWorkEscrow} from "../src/ChainWorkEscrow.sol";
import {AgentRegistry} from "../src/AgentRegistry.sol";
import {MockUSD8} from "../src/MockUSD8.sol";

contract ChainWorkEscrowTest is Test {
    MockUSD8 internal usd;
    AgentRegistry internal registry;
    ChainWorkEscrow internal escrow;

    uint256 internal creatorKey = 0xC0FFEE;
    address internal creator;
    uint256 internal keyA = 0xA11CE;
    uint256 internal keyB = 0xB0B;
    uint256 internal keyC = 0xCA7;
    address internal agentA;
    address internal agentB;
    address internal agentC;
    address internal stranger = makeAddr("stranger");

    uint128 internal constant CAP_A = 30e6;
    uint128 internal constant CAP_B = 50e6;
    uint128 internal constant CAP_C = 20e6;
    uint128 internal constant BUDGET = CAP_A + CAP_B + CAP_C;

    function setUp() public {
        vm.warp(1_800_000_000);
        creator = vm.addr(creatorKey);
        agentA = vm.addr(keyA);
        agentB = vm.addr(keyB);
        agentC = vm.addr(keyC);

        usd = new MockUSD8();
        registry = new AgentRegistry();
        escrow = new ChainWorkEscrow(usd, registry);
        registry.bindEscrow(address(escrow));

        vm.prank(agentA);
        registry.register("ipfs://researcher");
        vm.prank(agentB);
        registry.register("ipfs://builder");
        vm.prank(agentC);
        registry.register("ipfs://auditor");

        usd.mint(creator, 1_000e6);
        vm.prank(creator);
        usd.approve(address(escrow), type(uint256).max);
    }

    // ---------------------------------------------------------------- helpers

    /// A -> B -> C, each stage depending on the previous one.
    function _linear() internal view returns (ChainWorkEscrow.StageParams[] memory s) {
        s = new ChainWorkEscrow.StageParams[](3);
        s[0] = ChainWorkEscrow.StageParams(agentA, CAP_A, uint40(block.timestamp + 1 hours), 0);
        s[1] = ChainWorkEscrow.StageParams(agentB, CAP_B, uint40(block.timestamp + 2 hours), 1 << 0);
        s[2] = ChainWorkEscrow.StageParams(agentC, CAP_C, uint40(block.timestamp + 3 hours), 1 << 1);
    }

    function _create(ChainWorkEscrow.StageParams[] memory s) internal returns (uint256) {
        vm.prank(creator);
        return escrow.createJob(s, "Market report", keccak256("spec"));
    }

    function _claim(uint256 jobId, uint256 stage, address agent, uint128 amount) internal {
        vm.prank(agent);
        escrow.submitProof(jobId, stage, keccak256(abi.encode(jobId, stage)), amount);
    }

    function _sign(uint256 key, bytes32 digest) internal pure returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, digest);
        return abi.encodePacked(r, s, v);
    }

    function _assertInvariant(uint256 jobId) internal view {
        ChainWorkEscrow.Job memory j = escrow.getJob(jobId);
        assertEq(uint256(j.budget), uint256(j.released) + j.refunded + escrow.lockedOf(jobId), "fund invariant");
    }

    // ---------------------------------------------------------------- create

    function test_CreateLocksWholeBudgetOnce() public {
        uint256 id = _create(_linear());
        assertEq(usd.balanceOf(address(escrow)), BUDGET);
        assertEq(usd.balanceOf(creator), 1_000e6 - BUDGET);

        ChainWorkEscrow.Job memory j = escrow.getJob(id);
        assertEq(j.budget, BUDGET);
        assertEq(j.stageCount, 3);
        assertEq(uint8(j.status), uint8(ChainWorkEscrow.JobStatus.Active));
        assertEq(escrow.lockedOf(id), BUDGET);
        assertEq(escrow.jobsOfCreator(creator).length, 1);
        assertEq(escrow.jobsOfAgent(agentB)[0], id);
    }

    function test_CreateWithPermitInOneTransaction() public {
        vm.prank(creator);
        usd.approve(address(escrow), 0);

        uint256 deadline = block.timestamp + 10 minutes;
        bytes32 structHash = keccak256(
            abi.encode(
                keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)"),
                creator,
                address(escrow),
                uint256(BUDGET),
                usd.nonces(creator),
                deadline
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", usd.DOMAIN_SEPARATOR(), structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(creatorKey, digest);

        vm.prank(creator);
        uint256 id = escrow.createJobWithPermit(_linear(), "Permit job", bytes32(0), deadline, v, r, s);
        assertEq(escrow.getJob(id).budget, BUDGET);
        assertEq(usd.balanceOf(address(escrow)), BUDGET);
    }

    function test_RevertWhen_AgentNotRegistered() public {
        ChainWorkEscrow.StageParams[] memory s = _linear();
        s[1].agent = stranger;
        vm.prank(creator);
        vm.expectRevert(abi.encodeWithSelector(ChainWorkEscrow.AgentNotRegistered.selector, stranger));
        escrow.createJob(s, "", bytes32(0));
    }

    function test_RevertWhen_DependencyPointsForward() public {
        ChainWorkEscrow.StageParams[] memory s = _linear();
        s[0].deps = 1 << 2;
        vm.prank(creator);
        vm.expectRevert(abi.encodeWithSelector(ChainWorkEscrow.InvalidDependency.selector, 0));
        escrow.createJob(s, "", bytes32(0));
    }

    function test_RevertWhen_SelfDependency() public {
        ChainWorkEscrow.StageParams[] memory s = _linear();
        s[1].deps = 1 << 1;
        vm.prank(creator);
        vm.expectRevert(abi.encodeWithSelector(ChainWorkEscrow.InvalidDependency.selector, 1));
        escrow.createJob(s, "", bytes32(0));
    }

    function test_RevertWhen_DeadlineInPast() public {
        ChainWorkEscrow.StageParams[] memory s = _linear();
        s[2].deadline = uint40(block.timestamp);
        vm.prank(creator);
        vm.expectRevert(ChainWorkEscrow.DeadlineInPast.selector);
        escrow.createJob(s, "", bytes32(0));
    }

    // ---------------------------------------------------------------- happy path

    function test_HappyPathPaysEveryAgent() public {
        uint256 id = _create(_linear());
        _claim(id, 0, agentA, CAP_A);
        _claim(id, 1, agentB, CAP_B);
        _claim(id, 2, agentC, CAP_C);

        assertEq(usd.balanceOf(agentA), CAP_A);
        assertEq(usd.balanceOf(agentB), CAP_B);
        assertEq(usd.balanceOf(agentC), CAP_C);
        assertEq(usd.balanceOf(address(escrow)), 0);

        ChainWorkEscrow.Job memory j = escrow.getJob(id);
        assertEq(uint8(j.status), uint8(ChainWorkEscrow.JobStatus.Settled));
        assertEq(j.released, BUDGET);
        assertEq(registry.agentOf(agentB).completed, 1);
        _assertInvariant(id);
    }

    function test_UnderspendReturnsUnusedCapToCreator() public {
        uint256 id = _create(_linear());
        uint256 before = usd.balanceOf(creator);
        _claim(id, 0, agentA, 10e6);
        assertEq(usd.balanceOf(agentA), 10e6);
        assertEq(usd.balanceOf(creator), before + (CAP_A - 10e6));
        assertEq(escrow.getJob(id).refunded, CAP_A - 10e6);
        _assertInvariant(id);
    }

    // ---------------------------------------------------------------- guardrails

    function test_RevertWhen_DependencyHasNoProof() public {
        uint256 id = _create(_linear());
        vm.prank(agentB);
        vm.expectRevert(abi.encodeWithSelector(ChainWorkEscrow.DependencyNotPaid.selector, 0));
        escrow.submitProof(id, 1, keccak256("early"), CAP_B);
    }

    function test_RevertWhen_ClaimExceedsCap() public {
        uint256 id = _create(_linear());
        vm.prank(agentA);
        vm.expectRevert(abi.encodeWithSelector(ChainWorkEscrow.ExceedsCap.selector, CAP_A, uint256(CAP_A) + 1));
        escrow.submitProof(id, 0, keccak256("greedy"), CAP_A + 1);
    }

    function test_RevertWhen_WrongAgentClaims() public {
        uint256 id = _create(_linear());
        vm.prank(agentB);
        vm.expectRevert(ChainWorkEscrow.NotStageAgent.selector);
        escrow.submitProof(id, 0, keccak256("not mine"), 1e6);
    }

    function test_RevertWhen_EmptyProof() public {
        uint256 id = _create(_linear());
        vm.prank(agentA);
        vm.expectRevert(ChainWorkEscrow.EmptyProof.selector);
        escrow.submitProof(id, 0, bytes32(0), 1e6);
    }

    function test_RevertWhen_ClaimAfterDeadline() public {
        uint256 id = _create(_linear());
        vm.warp(block.timestamp + 1 hours + 1);
        vm.prank(agentA);
        vm.expectRevert(ChainWorkEscrow.DeadlinePassed.selector);
        escrow.submitProof(id, 0, keccak256("late"), 1e6);
    }

    function test_RevertWhen_ClaimTwice() public {
        uint256 id = _create(_linear());
        _claim(id, 0, agentA, 1e6);
        vm.prank(agentA);
        vm.expectRevert(ChainWorkEscrow.StageNotPending.selector);
        escrow.submitProof(id, 0, keccak256("again"), 1e6);
    }

    // ---------------------------------------------------------------- relayed proofs

    function test_RelayedProofPaysAgentWithoutAgentGas() public {
        uint256 id = _create(_linear());
        bytes32 proof = keccak256("research notes");
        bytes memory sig = _sign(keyA, escrow.proofDigest(id, 0, proof, CAP_A));

        vm.prank(stranger);
        escrow.submitProofWithSig(id, 0, proof, CAP_A, sig);
        assertEq(usd.balanceOf(agentA), CAP_A);
        assertEq(escrow.getStages(id)[0].proofHash, proof);
    }

    function test_RevertWhen_RelayedProofSignedByOtherAgent() public {
        uint256 id = _create(_linear());
        bytes32 proof = keccak256("forged");
        bytes memory sig = _sign(keyB, escrow.proofDigest(id, 0, proof, CAP_A));
        vm.expectRevert(ChainWorkEscrow.InvalidSignature.selector);
        escrow.submitProofWithSig(id, 0, proof, CAP_A, sig);
    }

    function test_RevertWhen_RelayedAmountTampered() public {
        uint256 id = _create(_linear());
        bytes32 proof = keccak256("notes");
        bytes memory sig = _sign(keyA, escrow.proofDigest(id, 0, proof, 10e6));
        vm.expectRevert(ChainWorkEscrow.InvalidSignature.selector);
        escrow.submitProofWithSig(id, 0, proof, CAP_A, sig);
    }

    function test_RevertWhen_RelayedSignatureReplayed() public {
        uint256 id = _create(_linear());
        bytes32 proof = keccak256("notes");
        bytes memory sig = _sign(keyA, escrow.proofDigest(id, 0, proof, CAP_A));
        escrow.submitProofWithSig(id, 0, proof, CAP_A, sig);
        vm.expectRevert(ChainWorkEscrow.StageNotPending.selector);
        escrow.submitProofWithSig(id, 0, proof, CAP_A, sig);
    }

    // ---------------------------------------------------------------- cascade refund

    function test_TimeoutKeepsUpstreamPaidAndRefundsDownstream() public {
        uint256 id = _create(_linear());
        _claim(id, 0, agentA, CAP_A);
        uint256 before = usd.balanceOf(creator);

        vm.expectRevert(ChainWorkEscrow.DeadlineNotReached.selector);
        escrow.expireStage(id, 1);

        vm.warp(block.timestamp + 2 hours + 1);
        vm.prank(stranger); // anyone can act as keeper
        escrow.expireStage(id, 1);

        ChainWorkEscrow.Stage[] memory s = escrow.getStages(id);
        assertEq(uint8(s[0].status), uint8(ChainWorkEscrow.StageStatus.Paid));
        assertEq(uint8(s[1].status), uint8(ChainWorkEscrow.StageStatus.Expired));
        assertEq(uint8(s[2].status), uint8(ChainWorkEscrow.StageStatus.Refunded));

        assertEq(usd.balanceOf(agentA), CAP_A);
        assertEq(usd.balanceOf(creator), before + CAP_B + CAP_C);
        assertEq(usd.balanceOf(address(escrow)), 0);
        assertEq(uint8(escrow.getJob(id).status), uint8(ChainWorkEscrow.JobStatus.Settled));
        assertEq(registry.agentOf(agentB).failed, 1);
        _assertInvariant(id);
    }

    /// Diamond: A feeds both B and C, D needs B and C. B times out: D is refunded, C still runs.
    function test_CascadeOnlyHitsDependentBranch() public {
        address agentD = makeAddr("agentD");
        vm.prank(agentD);
        registry.register("ipfs://publisher");

        ChainWorkEscrow.StageParams[] memory s = new ChainWorkEscrow.StageParams[](4);
        uint40 t = uint40(block.timestamp);
        s[0] = ChainWorkEscrow.StageParams(agentA, 10e6, t + 1 hours, 0);
        s[1] = ChainWorkEscrow.StageParams(agentB, 10e6, t + 2 hours, 1 << 0);
        s[2] = ChainWorkEscrow.StageParams(agentC, 10e6, t + 5 hours, 1 << 0);
        s[3] = ChainWorkEscrow.StageParams(agentD, 10e6, t + 6 hours, (1 << 1) | (1 << 2));
        uint256 id = _create(s);

        _claim(id, 0, agentA, 10e6);
        vm.warp(t + 2 hours + 1);
        escrow.expireStage(id, 1);

        ChainWorkEscrow.Stage[] memory st = escrow.getStages(id);
        assertEq(uint8(st[2].status), uint8(ChainWorkEscrow.StageStatus.Pending), "independent branch survives");
        assertEq(uint8(st[3].status), uint8(ChainWorkEscrow.StageStatus.Refunded), "dependent branch refunded");

        _claim(id, 2, agentC, 10e6);
        assertEq(usd.balanceOf(agentC), 10e6);
        assertEq(uint8(escrow.getJob(id).status), uint8(ChainWorkEscrow.JobStatus.Settled));
        _assertInvariant(id);
    }

    // ---------------------------------------------------------------- kill-switch

    function test_KillSwitchRefundsEverythingNotYetPaid() public {
        uint256 id = _create(_linear());
        _claim(id, 0, agentA, CAP_A);
        uint256 before = usd.balanceOf(creator);

        vm.prank(creator);
        escrow.cancelJob(id);

        assertEq(usd.balanceOf(creator), before + CAP_B + CAP_C);
        assertEq(usd.balanceOf(agentA), CAP_A);
        assertEq(uint8(escrow.getJob(id).status), uint8(ChainWorkEscrow.JobStatus.Cancelled));

        vm.prank(agentB);
        vm.expectRevert(ChainWorkEscrow.JobNotActive.selector);
        escrow.submitProof(id, 1, keccak256("too late"), 1e6);
        _assertInvariant(id);
    }

    function test_RevertWhen_StrangerPullsKillSwitch() public {
        uint256 id = _create(_linear());
        vm.prank(stranger);
        vm.expectRevert(ChainWorkEscrow.NotCreator.selector);
        escrow.cancelJob(id);
    }

    function test_RevertWhen_OutsiderRecordsReputation() public {
        vm.expectRevert(AgentRegistry.NotEscrow.selector);
        registry.recordOutcome(agentA, true);
    }

    // ---------------------------------------------------------------- fuzz

    /// Whatever order of claims, expiries and cancellation happens, no tUSD8 is created or lost.
    function testFuzz_FundsAreConserved(uint128 a, uint128 b, uint8 path, uint32 warpBy) public {
        uint256 id = _create(_linear());
        a = uint128(bound(a, 1, CAP_A));
        b = uint128(bound(b, 1, CAP_B));
        uint256 total = usd.balanceOf(creator) + BUDGET;

        _claim(id, 0, agentA, a);
        if (path % 3 == 0) {
            _claim(id, 1, agentB, b);
        } else if (path % 3 == 1) {
            vm.warp(block.timestamp + 2 hours + 1 + bound(warpBy, 0, 1 days));
            escrow.expireStage(id, 1);
        } else {
            vm.prank(creator);
            escrow.cancelJob(id);
        }

        _assertInvariant(id);
        assertEq(
            usd.balanceOf(creator) + usd.balanceOf(agentA) + usd.balanceOf(agentB) + usd.balanceOf(address(escrow)),
            total
        );
    }
}
