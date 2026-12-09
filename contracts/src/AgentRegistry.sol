// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {SignatureChecker} from "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";

/// @title AgentRegistry
/// @notice Identity and reputation registry for ChainWork agents, modelled on the ERC-8004
///         identity + reputation split. An agent is an address with a metadata URI (its "agent card").
///         Only the bound escrow can write reputation, so outcomes always come from settled jobs.
contract AgentRegistry is EIP712 {
    struct Agent {
        uint64 id;
        uint64 registeredAt;
        uint32 completed;
        uint32 failed;
        string uri;
    }

    bytes32 private constant REGISTER_TYPEHASH =
        keccak256("Register(address agent,string uri,uint256 nonce,uint256 deadline)");

    address public immutable owner;
    address public escrow;

    mapping(address => Agent) private _agents;
    mapping(address => uint256) public nonces;
    address[] private _agentList;

    event AgentRegistered(address indexed agent, uint64 indexed id, string uri);
    event AgentUriUpdated(address indexed agent, string uri);
    event OutcomeRecorded(address indexed agent, bool success, uint32 completed, uint32 failed);
    event EscrowBound(address indexed escrow);

    error NotOwner();
    error NotEscrow();
    error EscrowAlreadyBound();
    error AlreadyRegistered();
    error NotRegistered();
    error EmptyUri();
    error SignatureExpired();
    error InvalidSignature();

    constructor() EIP712("ChainWork AgentRegistry", "1") {
        owner = msg.sender;
    }

    /// @notice One-time binding of the escrow allowed to record outcomes.
    function bindEscrow(address escrow_) external {
        if (msg.sender != owner) revert NotOwner();
        if (escrow != address(0)) revert EscrowAlreadyBound();
        escrow = escrow_;
        emit EscrowBound(escrow_);
    }

    /// @notice Register the caller as an agent.
    function register(string calldata uri) external returns (uint64) {
        return _register(msg.sender, uri);
    }

    /// @notice Register an agent from its signature, so a gasless agent can be onboarded by anyone.
    function registerWithSig(address agent, string calldata uri, uint256 deadline, bytes calldata signature)
        external
        returns (uint64)
    {
        if (block.timestamp > deadline) revert SignatureExpired();
        bytes32 digest = _hashTypedDataV4(
            keccak256(abi.encode(REGISTER_TYPEHASH, agent, keccak256(bytes(uri)), nonces[agent]++, deadline))
        );
        if (!SignatureChecker.isValidSignatureNow(agent, digest, signature)) revert InvalidSignature();
        return _register(agent, uri);
    }

    function setUri(string calldata uri) external {
        if (_agents[msg.sender].id == 0) revert NotRegistered();
        if (bytes(uri).length == 0) revert EmptyUri();
        _agents[msg.sender].uri = uri;
        emit AgentUriUpdated(msg.sender, uri);
    }

    /// @notice Called by the escrow when a stage is paid (success) or expires (failure).
    function recordOutcome(address agent, bool success) external {
        if (msg.sender != escrow) revert NotEscrow();
        Agent storage a = _agents[agent];
        if (success) a.completed += 1;
        else a.failed += 1;
        emit OutcomeRecorded(agent, success, a.completed, a.failed);
    }

    function isRegistered(address agent) external view returns (bool) {
        return _agents[agent].id != 0;
    }

    function agentOf(address agent) external view returns (Agent memory) {
        return _agents[agent];
    }

    function agentCount() external view returns (uint256) {
        return _agentList.length;
    }

    function agentAt(uint256 index) external view returns (address) {
        return _agentList[index];
    }

    function _register(address agent, string calldata uri) private returns (uint64 id) {
        if (_agents[agent].id != 0) revert AlreadyRegistered();
        if (bytes(uri).length == 0) revert EmptyUri();
        _agentList.push(agent);
        id = uint64(_agentList.length);
        _agents[agent] = Agent({id: id, registeredAt: uint64(block.timestamp), completed: 0, failed: 0, uri: uri});
        emit AgentRegistered(agent, id, uri);
    }
}
