# ChainWork — Multi-Agent DAG Sub-Contracting Escrow

> **Aevum Builder Challenge #1 (DoraHacks — QDay / Aevum Testnet)**  
> **Track:** Open Innovation | **Network:** Aevum Testnet (`44005`) | **Token:** `tUSD8`

ChainWork is an on-chain **Multi-Agent Sub-Contracting Escrow** protocol on the Aevum Testnet. It enables a user to lock `tUSD8` once for a multi-step AI agent pipeline (**Agent A → Agent B → Agent C**) with proof-gated stage releases, per-hop spend caps, deadlines, fair cascade refunds, and an instant kill-switch.

See [BRIEFING.md](./BRIEFING.md) for the complete hackathon briefing, judging criteria mapping, architecture spec, and execution plan.

## Core Features

- **1x Lock, Multi-Hop Escrow:** Lock `tUSD8` once and allocate budgets across sequential agent stages.
- **Proof-Gated Release:** Downstream agents cannot claim funds until the previous stage submits an on-chain `proofHash`.
- **Fair Cascade Refund:** If a mid-pipeline agent fails or times out, completed upstream agents keep their payout while remaining funds automatically refund to the user.
- **Least-Privilege Guardrails:** Per-stage spend caps, deadlines, and an instant user kill-switch to prevent runaway spending.

## Status

- [x] Hackathon briefing & architecture specification ([BRIEFING.md](./BRIEFING.md))
- [ ] Smart contract implementation & verification on Aevum Testnet (`44005`)
- [ ] Interactive Next.js pipeline UI & live demo
- [ ] DoraHacks submission package
