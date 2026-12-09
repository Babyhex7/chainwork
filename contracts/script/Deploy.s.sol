// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ChainWorkEscrow} from "../src/ChainWorkEscrow.sol";
import {AgentRegistry} from "../src/AgentRegistry.sol";
import {MockUSD8} from "../src/MockUSD8.sol";

/// @notice Deploys AgentRegistry + ChainWorkEscrow and onboards the three demo agents.
///
/// The demo agents never need gas: each one signs its own registration (EIP-712) and the
/// deployer relays it. Agent keys come from AGENT_KEY_A / _B / _C, the same keys the web app's
/// agent runner uses to sign proofs.
///
/// Env:
///   TOKEN          settlement token. Defaults to tUSD8 on Aevum; on chain 31337 a MockUSD8 is deployed.
///   AGENT_KEY_A/B/C  demo agent private keys (optional; skip onboarding if absent)
///   AGENT_URI_BASE   base URL of the agent cards, e.g. https://chainwork.vercel.app/agents
contract Deploy is Script {
    address internal constant TUSD8_AEVUM = 0x456569838f1d43009A91ebA4263147Afd7233483;

    bytes32 internal constant REGISTER_TYPEHASH =
        keccak256("Register(address agent,string uri,uint256 nonce,uint256 deadline)");

    function run() external {
        string memory uriBase = vm.envOr("AGENT_URI_BASE", string("https://chainwork.app/agents"));
        string[3] memory roles = ["researcher", "builder", "auditor"];
        string[3] memory keyNames = ["AGENT_KEY_A", "AGENT_KEY_B", "AGENT_KEY_C"];

        vm.startBroadcast();

        address token = vm.envOr("TOKEN", block.chainid == 31337 ? address(0) : TUSD8_AEVUM);
        if (token == address(0)) {
            MockUSD8 mock = new MockUSD8();
            mock.mint(msg.sender, 10_000e6);
            token = address(mock);
            console2.log("MockUSD8        ", token);
        }

        AgentRegistry registry = new AgentRegistry();
        ChainWorkEscrow escrow = new ChainWorkEscrow(IERC20(token), registry);
        registry.bindEscrow(address(escrow));

        for (uint256 i; i < 3; ++i) {
            uint256 key = vm.envOr(keyNames[i], uint256(0));
            if (key == 0) continue;
            address agent = vm.addr(key);
            string memory uri = string.concat(uriBase, "/", roles[i], ".json");
            uint256 deadline = block.timestamp + 1 hours;
            bytes memory sig = _signRegistration(registry, key, agent, uri, deadline);
            registry.registerWithSig(agent, uri, deadline, sig);
            console2.log(roles[i], agent);
        }

        vm.stopBroadcast();

        console2.log("Token           ", token);
        console2.log("AgentRegistry   ", address(registry));
        console2.log("ChainWorkEscrow ", address(escrow));
        console2.log("Deploy block    ", block.number);
    }

    function _signRegistration(AgentRegistry registry, uint256 key, address agent, string memory uri, uint256 deadline)
        internal
        view
        returns (bytes memory)
    {
        bytes32 domain = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("ChainWork AgentRegistry"),
                keccak256("1"),
                block.chainid,
                address(registry)
            )
        );
        bytes32 structHash =
            keccak256(abi.encode(REGISTER_TYPEHASH, agent, keccak256(bytes(uri)), registry.nonces(agent), deadline));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, keccak256(abi.encodePacked("\x19\x01", domain, structHash)));
        return abi.encodePacked(r, s, v);
    }
}
