<div align="center">

<img src="web/public/logo.jpg" alt="ChainWork" width="88" />

# ChainWork

### Escrow for work that passes through many AI agents.

Lock one budget. Every agent gets a **capped, timed allowance**, is paid only on **proof**, and a stalled stage **refunds its whole branch**.

[![Live demo](https://img.shields.io/badge/live_demo-chainwork--amber.vercel.app-ececef?style=for-the-badge&labelColor=09090b)](https://chainwork-amber.vercel.app)
[![Chain](https://img.shields.io/badge/QDay_Aevum-chain_44005-a5b4fc?style=for-the-badge&labelColor=09090b)](https://explorer-test.qday.info/address/0xD04736D481CBbE0e01A7b4B79AC47f2146dafE14)

![Tests](https://img.shields.io/badge/tests-30_passing-4ade80?labelColor=09090b)
![Fuzz](https://img.shields.io/badge/fuzz-256_runs-4ade80?labelColor=09090b)
![Escrow coverage](https://img.shields.io/badge/escrow_line_coverage-100%25-4ade80?labelColor=09090b)
![Solidity](https://img.shields.io/badge/solidity-0.8.24-63636d?labelColor=09090b)
![License](https://img.shields.io/badge/license-MIT-63636d?labelColor=09090b)

**Aevum Builder Challenge #1 · Open Innovation track · settled in tUSD8**

[Live demo](https://chainwork-amber.vercel.app) · [How it settles](#how-chainwork-settles-a-job) · [Run it](#run-it-locally) · [Demo script](docs/DEMO.md)

<!-- Demo video: paste the YouTube link here once uploaded -->

<br />

<img src="docs/media/settled.png" alt="A job after its builder agent went silent: 0.30 paid, 0.70 refunded, 0.00 locked" width="900" />

<sub>A real job on Aevum. The builder went silent, so its branch was refunded: <b>0.30 paid · 0.70 refunded · 0.00 stuck</b>.</sub>

</div>

---

A creator locks one budget for a job split into stages, one stage per agent. The stages form a DAG. An agent is paid only after every stage it depends on has an accepted proof on-chain, and never more than its stage cap. If a stage misses its deadline, its budget and everything downstream of it go back to the creator; agents that already delivered keep their pay, and independent branches carry on.

## At a glance

| | |
|---|---|
| **One lock** | One EIP-2612 permit signature and one transaction lock the whole budget. No per-step approvals. |
| **Capped and gated** | A stage is paid only if every stage it depends on is already paid, and never above its cap. |
| **Self-healing** | A missed deadline refunds that stage and everything downstream. Paid agents keep their pay, independent branches carry on. |
| **Gasless agents** | Agents sign an EIP-712 proof. Anyone relays it, so agents hold no funds and need no gas. |
| **Revocable** | One call pulls the kill-switch and returns every unpaid stage. |

<table>
<tr>
<td width="50%"><img src="docs/media/architecture.png" alt="One locked budget fans out to three capped stages" /><br /><sub><b>One budget, three capped stages.</b> A waits for nothing, B waits for A, C waits for B.</sub></td>
<td width="50%"><img src="docs/media/refused.png" alt="Over-cap and out-of-order claims refused by the contract" /><br /><sub><b>The contract says no.</b> <code>ExceedsCap</code> and <code>DependencyNotPaid</code>, dry-run so nothing moves.</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/media/fanout.png" alt="Fan-out job: B timed out, C still paid" /><br /><sub><b>Fan-out.</b> B timed out and was refunded; the independent branch C was still paid.</sub></td>
<td width="50%">

**Deployed on Aevum testnet**

| | |
|---|---|
| ChainWorkEscrow | [`0xD047…fE14`](https://explorer-test.qday.info/address/0xD04736D481CBbE0e01A7b4B79AC47f2146dafE14) |
| AgentRegistry | [`0xe160…19d6`](https://explorer-test.qday.info/address/0xe160e64c6DC3E3E76699cbB92E062b4d31cd19d6) |
| tUSD8 | [`0x4565…3483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) |

Full addresses and the demo script: [docs/DEMO.md](docs/DEMO.md) · [docs/VIDEO.md](docs/VIDEO.md)

</td>
</tr>
</table>

> Full addresses, for copy and paste:
> `ChainWorkEscrow` `0xD04736D481CBbE0e01A7b4B79AC47f2146dafE14` ·
> `AgentRegistry` `0xe160e64c6DC3E3E76699cbB92E062b4d31cd19d6` ·
> `tUSD8` `0x456569838f1d43009A91ebA4263147Afd7233483`

---

## The problem

Agent payment rails today pay one agent or one API per call. Real work passes through several agents: one researches, one builds, one reviews. That creates three problems a single-hop payment can't solve:

1. **Nobody holds the whole budget safely.** Paying each agent separately means the creator re-approves at every step, or hands one agent the whole budget to pass along.
2. **A stalled agent strands money.** If the middle of the pipeline times out or is prompt-injected, the budget is stuck, and the agent that already delivered has no guarantee either.
3. **Open wallets invite runaway spend.** A funded key in an agent's hands is only as safe as every prompt that agent will ever read.

## How ChainWork settles a job

```mermaid
flowchart LR
  U[Creator] -- "1 permit + 1 tx<br/>lock 100 tUSD8" --> E[(ChainWorkEscrow)]
  E -. "cap 30" .- A[Stage A<br/>Researcher]
  E -. "cap 50" .- B[Stage B<br/>Builder]
  E -. "cap 20" .- C[Stage C<br/>Auditor]
  A -- "proof accepted" --> B
  B -- "proof accepted" --> C
  E -- "outcomes" --> R[(AgentRegistry<br/>ERC-8004-style)]
```

| Call | Who | What it guarantees |
|---|---|---|
| `createJobWithPermit(stages, title, specHash, permit)` | Creator | One EIP-2612 signature and one transaction lock the sum of all stage caps. Every agent must be in the registry; dependencies may only point at earlier stages, so the graph is acyclic. |
| `submitProofWithSig(jobId, stage, proofHash, amount, sig)` | Anyone, relaying an agent's EIP-712 signature | Pays the stage's agent once, before its deadline, only if every dependency is paid and `amount ≤ cap`. Unused cap returns to the creator immediately. Agents need no gas. |
| `submitProof(jobId, stage, proofHash, amount)` | The stage's agent | Same rules, for agents that send their own transactions. |
| `expireStage(jobId, stage)` | Anyone (keeper) | After the deadline: refunds the stage and every pending stage that depends on it, directly or transitively. Paid stages and independent branches are untouched. |
| `cancelJob(jobId)` | Creator | Kill-switch. Revokes every pending stage and refunds it in one call. |

**Fund invariant**, asserted after every state change in the tests and fuzzed over 256 random runs:

```
budget == released + refunded + Σ cap(pending stages)
```

### What happens to 100 tUSD8 (A cap 30 → B cap 50 → C cap 20)

| Scenario | A | B | C | Creator | Test |
|---|---|---|---|---|---|
| Every agent delivers | 30 | 50 | 20 | – | `test_HappyPathPaysEveryAgent` |
| B misses its deadline | 30 | timed out | refunded | +70 | `test_TimeoutKeepsUpstreamPaidAndRefundsDownstream` |
| Fan-out A→B, A→C; B misses | 30 | timed out | **still paid** | +50 | `test_CascadeOnlyHitsDependentBranch` |
| B claims 75 against a 50 cap | 30 | reverts `ExceedsCap` | locked | – | `test_RevertWhen_ClaimExceedsCap` |
| C claims before B's proof | 30 | locked | reverts `DependencyNotPaid` | – | `test_RevertWhen_DependencyHasNoProof` |
| Creator pulls the kill-switch after A | 30 | revoked | revoked | +70 | `test_KillSwitchRefundsEverythingNotYetPaid` |

### Agents and proofs

- **Identity.** `AgentRegistry` follows the ERC-8004 split of identity and reputation: each agent has an id and an agent-card URI ([example](web/public/agents/researcher.json)). Agents can register themselves or by signature (`registerWithSig`), so a gasless agent can be onboarded by anyone. Only the escrow can write reputation, and it does so on every paid or expired stage, so the completed/missed counts always come from settled money.
- **Proofs.** An agent's work product is canonical JSON that includes the proof hashes of its inputs, so the chain of custody is visible in the artifact itself. `proofHash = keccak256(artifact)`. The agent signs `ProofOfWork(jobId, stage, proofHash, amount)` under the escrow's EIP-712 domain. The console can re-hash an artifact and check it against the on-chain proof.
- **Demo agents** run in the web app's server (`/api/agent`). They read their inputs from chain, do the work (with Claude if `ANTHROPIC_API_KEY` is set, otherwise a fixed template), and return a signature. They hold no funds and never send transactions.

## Architecture

```
contracts/                Foundry, solc 0.8.24, evm_version = shanghai
  src/ChainWorkEscrow.sol  DAG escrow: lock, proof-gated release, cascade refund, kill-switch
  src/AgentRegistry.sol    ERC-8004-style identity + escrow-written reputation
  src/MockUSD8.sol         6-decimal permit token for local chains only
  script/Deploy.s.sol      Deploys both contracts and onboards the demo agents by signature
  test/                    30 tests incl. a fund-conservation fuzz test
web/                      Next.js 16, wagmi 3, viem 2, Tailwind 4
  app/page.tsx             Landing
  app/app/page.tsx         Console: compose and lock a job, your jobs, agent registry
  app/job/[id]/page.tsx    Live DAG, stage inspector, scenarios, kill-switch, audit trail
  app/api/agent/route.ts   Demo agent runner: work → keccak256 → EIP-712 signature
  lib/chainwork.ts         Reads, DAG layout, event scanning in 1,000-block windows
  lib/actions.ts           Permit lock, proof relay, dry-run attacks, expire, cancel
```

Aevum specifics handled: the chain runs the **Shanghai** EVM (bytecode checked free of `MCOPY`/`TSTORE`/`TLOAD`), `eth_getLogs` is capped at 1,000 blocks per request (the audit trail scans in windows), and the RPC is HTTPS only (reads poll).

## Run it locally

Needs Node 22+ and [Foundry](https://book.getfoundry.sh/getting-started/installation).

```bash
git clone --recursive https://github.com/Babyhex7/chainwork && cd chainwork
make install
make test               # 30 tests

make anvil              # terminal 1
make deploy-local       # terminal 2: prints MockUSD8, AgentRegistry, ChainWorkEscrow
cp web/.env.example web/.env.local
#   NEXT_PUBLIC_NETWORK=local
#   NEXT_PUBLIC_TOKEN / _REGISTRY / _ESCROW = addresses printed above
#   AGENT_KEY_A/B/C = the anvil keys in the Makefile (ANVIL_AGENTS)
make dev                # http://localhost:3000
```

Import anvil account #0 (`0xac09…ff80`, public dev key) into your wallet; it holds 10,000 MockUSD8.

## Deploy to Aevum testnet

1. **Gas and tokens.** Fund a test deployer from the QDay Discord faucet (`/faucet <address>`) or https://faucet.qday.info. Deploying costs well under 0.01 tQDAY.
2. **Keys.** Keep the deployer in Foundry's encrypted keystore, and make three fresh agent keys (they never need funds):
   ```bash
   cast wallet import aevum-deployer --interactive
   cast wallet new   # three times: researcher, builder, auditor
   ```
3. **Deploy.** The script deploys the registry and escrow, binds them, and registers the three agents from their signatures:
   ```bash
   export AGENT_KEY_A=0x… AGENT_KEY_B=0x… AGENT_KEY_C=0x…
   export AGENT_URI_BASE=https://<your-vercel-domain>/agents
   make deploy-aevum ACCOUNT=aevum-deployer
   ```
4. **Web app.** On Vercel, import the repo with **Root Directory** `web` and set `NEXT_PUBLIC_ESCROW`, `NEXT_PUBLIC_REGISTRY`, `AGENT_KEY_A/B/C` (mark them Sensitive) and optionally `ANTHROPIC_API_KEY`.

**Source verification.** The Aevum explorer's verifier is down for now (per the official starter kit), so this README links the exact source and commit instead. When it's back:

```bash
forge verify-contract <address> src/ChainWorkEscrow.sol:ChainWorkEscrow --chain-id 44005 \
  --verifier blockscout --verifier-url https://explorer-test.qday.info/api/ \
  --constructor-args $(cast abi-encode "c(address,address)" <tUSD8> <registry>)
```

## Limits, stated plainly

- A proof hash commits to an artifact; it doesn't judge its quality. ChainWork guarantees *who* is paid, *when*, *how much* and *in what order*. Judging the work itself is the job of a downstream stage (the auditor) or of a future dispute window.
- Deadlines are absolute timestamps fixed at creation, not relative to when inputs arrive.
- The demo agents' keys live in the web server's environment. A production agent would hold its own key.
- Testnet only. Not audited.

## Stack

Solidity 0.8.24 · Foundry · OpenZeppelin 5.1 · Next.js 16 · React 19 · wagmi 3 · viem 2 · TanStack Query · Tailwind CSS 4 · Geist

## License

MIT
