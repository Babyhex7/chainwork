// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {AgentRegistry} from "../src/AgentRegistry.sol";

contract AgentRegistryTest is Test {
    AgentRegistry internal registry;
    uint256 internal agentKey = 0xA6E47;
    address internal agent;

    bytes32 internal constant REGISTER_TYPEHASH =
        keccak256("Register(address agent,string uri,uint256 nonce,uint256 deadline)");

    function setUp() public {
        registry = new AgentRegistry();
        agent = vm.addr(agentKey);
    }

    function _domainSeparator() internal view returns (bytes32) {
        return keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("ChainWork AgentRegistry"),
                keccak256("1"),
                block.chainid,
                address(registry)
            )
        );
    }

    function _sig(string memory uri, uint256 nonce, uint256 deadline) internal view returns (bytes memory) {
        bytes32 structHash = keccak256(abi.encode(REGISTER_TYPEHASH, agent, keccak256(bytes(uri)), nonce, deadline));
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", _domainSeparator(), structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(agentKey, digest);
        return abi.encodePacked(r, s, v);
    }

    function test_SelfRegister() public {
        vm.prank(agent);
        uint64 id = registry.register("https://agents.example/researcher.json");
        assertEq(id, 1);
        assertTrue(registry.isRegistered(agent));
        assertEq(registry.agentAt(0), agent);
    }

    function test_RegisterWithSigIsRelayable() public {
        uint256 deadline = block.timestamp + 1 hours;
        registry.registerWithSig(agent, "uri", deadline, _sig("uri", 0, deadline));
        assertTrue(registry.isRegistered(agent));
        assertEq(registry.nonces(agent), 1);
    }

    function test_RevertWhen_SignatureForDifferentUri() public {
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _sig("uri", 0, deadline);
        vm.expectRevert(AgentRegistry.InvalidSignature.selector);
        registry.registerWithSig(agent, "other", deadline, sig);
    }

    function test_RevertWhen_RegisteringTwice() public {
        vm.startPrank(agent);
        registry.register("a");
        vm.expectRevert(AgentRegistry.AlreadyRegistered.selector);
        registry.register("b");
    }

    function test_EscrowBindsOnce() public {
        registry.bindEscrow(address(0xE5C));
        vm.expectRevert(AgentRegistry.EscrowAlreadyBound.selector);
        registry.bindEscrow(address(0xBAD));
    }

    function test_RevertWhen_StrangerBindsEscrow() public {
        vm.prank(address(0xBAD));
        vm.expectRevert(AgentRegistry.NotOwner.selector);
        registry.bindEscrow(address(0xBAD));
    }
}
