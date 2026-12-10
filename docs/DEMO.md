# Demo Day script (4 minutes)

> Ini untuk pitch **live**. Storyboard video submission (±3 menit, lengkap dengan gaya, data bersumber, dan daftar adegan) ada di [VIDEO.md](./VIDEO.md).

Prepare before going on stage:

- Wallet on Aevum testnet with ≥ 300 tUSD8 and some tQDAY.
- **Job 1** (Pipeline), created about 2 minutes before you start, so B's 2-minute deadline is nearly up when you reach part 3. Run stage A on it in advance.
- Console open in one tab, the explorer in another.

## 0:00 · The problem (30 s)

"Agent payments today are one hop: one user pays one agent. Real work passes through several agents: research, build, review. Hand one agent the whole budget and you trust every prompt it reads. Pay each step by hand and you're the bottleneck. And when the middle agent stalls, the money and the first agent's pay are stuck."

## 0:30 · Lock once (45 s)

Console → Pipeline template → point at the caps (30 / 50 / 20) and per-stage deadlines → **Lock 100 tUSD8**.

"One permit signature and one transaction. The budget is now split into three capped, timed allowances. No agent holds a key to it."

## 1:15 · Happy path (45 s)

On the new job → **Happy path → Run**. Narrate as the nodes turn green:

"Each agent reads its inputs' proof hashes from chain, does its work, hashes the artifact and signs. The agents have no gas; I'm relaying their signatures. B could not be paid before A's proof landed."

Click stage C → **Verify hash**: "The artifact hashes to exactly what's on-chain."

## 2:00 · Things going wrong (1 min 30 s)

Switch to **Job 1** (A already paid, B nearly overdue).

1. **Over-cap claim → Try.** "The builder signs a claim for 75 against a 50 cap. Refused: `ExceedsCap`. That was a dry run; nothing moved."
2. **Skip the queue → Try.** "The auditor tries to get paid before the builder delivered. Refused: `DependencyNotPaid`."
3. **B times out → Run.** "B stays silent past its deadline. Anyone can call expire. B's 50 and C's 20 come back to me in the same transaction. A keeps the 30 it earned." Point at the funds bar and the audit trail; open the transaction in the explorer.

Optional if time allows: a Fan-out job where B fails but C, which only depends on A, still gets paid. "We refund the branch, not the job."

## 3:30 · Close (30 s)

"Kill-switch on every job, reputation written only by the escrow, and one invariant: budget equals paid plus refunded plus still locked. It's in every test and fuzzed. ChainWork is the settlement layer for agent supply chains, live on Aevum in tUSD8."
