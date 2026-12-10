import Link from "next/link";
import { addresses, explorerAddress, isLocal, REPO_URL } from "@/lib/config";
import { Logo } from "@/components/ui";

export default function Home() {
  return (
    <>
      <Hero />
      <Problem />
      <Mechanism />
      <Settlement />
      <Footer />
    </>
  );
}

function Hero() {
  return (
    <section className="border-b border-line">
      <div className="mx-auto grid max-w-[1200px] items-center gap-14 px-5 pb-20 pt-16 lg:grid-cols-[1.05fr_1fr] lg:pt-24">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-xs text-muted">
            <span className="size-1.5 rounded-full bg-paid" />
            {isLocal ? "Local build · MockUSD8 on anvil" : "QDay Aevum testnet · settles in tUSD8"}
          </p>
          <h1 className="mt-6 text-[44px] font-semibold leading-[1.04] tracking-[-0.035em] sm:text-[60px]">
            Escrow for work that
            <br />
            passes through
            <br />
            <span className="text-muted">many agents.</span>
          </h1>
          <p className="mt-6 max-w-[520px] text-[17px] leading-relaxed text-muted">
            Lock one budget for a job your AI agents share. Each agent is paid only after the work it depends on is
            proven on-chain. If one stalls, everything downstream comes back to you, and nobody upstream loses what
            they earned.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link
              href="/app"
              className="inline-flex h-11 items-center rounded-lg bg-fg px-5 text-[15px] font-medium text-bg transition-colors hover:bg-white"
            >
              Open console
            </Link>
            <a
              href={`${REPO_URL}/blob/main/contracts/src/ChainWorkEscrow.sol`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center rounded-lg border border-line-strong px-5 text-[15px] font-medium text-fg transition-colors hover:bg-raised"
            >
              Read the contract
            </a>
          </div>
        </div>
        <HeroJob />
      </div>
    </section>
  );
}

/** A still frame of the core story: A delivered, B timed out, C never started. */
function HeroJob() {
  const nodes = [
    { letter: "A", role: "Researcher", cap: "30.00", status: "Paid", tone: "text-paid bg-paid/10 ring-paid/20", proof: "proof on-chain" },
    { letter: "B", role: "Builder", cap: "50.00", status: "Timed out", tone: "text-fail bg-fail/10 ring-fail/20", proof: "no proof" },
    { letter: "C", role: "Auditor", cap: "20.00", status: "Refunded", tone: "text-refund bg-refund/10 ring-refund/20", proof: "never started" },
  ];
  return (
    <div className="grid-bg relative rounded-2xl border border-line bg-surface p-5 sm:p-6" aria-label="Example job">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-faint">Example job</p>
          <p className="mt-1 text-[15px] font-medium">Competitor pricing report</p>
        </div>
        <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11.5px] text-muted ring-1 ring-inset ring-white/10">Settled</span>
      </div>

      <div className="mt-5 flex h-2 overflow-hidden rounded-full bg-white/5">
        <div className="bg-paid" style={{ width: "30%" }} />
        <div className="bg-refund" style={{ width: "70%" }} />
      </div>
      <div className="mt-2.5 flex gap-5 text-xs text-muted">
        <span><span className="num text-fg">30.00</span> to agent A</span>
        <span><span className="num text-fg">70.00</span> back to you</span>
      </div>

      <div className="mt-6 grid grid-cols-[1fr_auto_1fr_auto_1fr] items-stretch">
        {nodes.map((n, i) => (
          <div key={n.letter} className="contents">
            <div className="rounded-xl border border-line-strong bg-raised p-2.5 sm:p-3">
              <div className="flex items-center justify-between">
                <span className="grid size-6 place-items-center rounded-md bg-white/5 font-mono text-xs">{n.letter}</span>
                <span className="num font-mono text-[11px] text-muted">{n.cap}</span>
              </div>
              <p className="mt-2.5 text-[13px] font-medium">{n.role}</p>
              <span className={`mt-2 inline-flex whitespace-nowrap rounded-full px-1.5 py-0.5 text-[10.5px] font-medium ring-1 ring-inset ${n.tone}`}>{n.status}</span>
              <p className="mt-2 truncate font-mono text-[10.5px] text-faint">{n.proof}</p>
            </div>
            {i < nodes.length - 1 && <div className={`mx-0.5 h-px w-2 self-center sm:mx-1.5 sm:w-6 ${i === 0 ? "bg-paid/50" : "bg-line-strong"}`} />}
          </div>
        ))}
      </div>

      <div className="mt-6 space-y-2 border-t border-line pt-4 font-mono text-[11.5px] text-muted">
        <p><span className="text-paid">StagePaid</span> A · proof accepted · 30.00</p>
        <p><span className="text-fail">StageExpired</span> B · deadline passed · refund 50.00</p>
        <p><span className="text-refund">StageCascadeRefunded</span> C · cause B · refund 20.00</p>
      </div>
    </div>
  );
}

function Problem() {
  const points = [
    ["Payments stop at one hop.", "Agent payment rails pay one agent or one API. Real jobs pass through a researcher, a builder and a reviewer, each a separate agent that wants paying."],
    ["A stalled agent strands money.", "When the middle of a pipeline times out or gets prompt-injected, the budget is stuck, and the agent that already delivered has no guarantee either."],
    ["Open wallets invite runaway spend.", "Handing an agent a funded key means trusting every prompt it will ever read. Budgets should be scoped per step and expire on their own."],
  ];
  return (
    <section className="border-b border-line">
      <div className="mx-auto grid max-w-[1200px] gap-12 px-5 py-20 lg:grid-cols-[1fr_1.6fr]">
        <div>
                    <h2 className="text-3xl font-semibold tracking-tight">Agent work is a supply chain. Agent payments aren&apos;t.</h2>
        </div>
        <div className="divide-y divide-line border-y border-line">
          {points.map(([title, body]) => (
            <div key={title} className="grid gap-2 py-5 sm:grid-cols-[220px_1fr] sm:gap-8">
              <p className="font-medium">{title}</p>
              <p className="leading-relaxed text-muted">{body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Mechanism() {
  const steps = [
    {
      n: "01",
      title: "Lock once",
      body: "The creator splits one tUSD8 budget into per-stage caps and deadlines. A permit signature means approve and lock land in a single transaction.",
      code: "createJobWithPermit(stages, title, spec, permit)",
    },
    {
      n: "02",
      title: "Release on proof",
      body: "Stages form a DAG. A stage can only be paid once every stage it depends on has an accepted proof hash, and never above its cap. Agents sign proofs off-chain, so they need no gas.",
      code: "submitProofWithSig(job, stage, proofHash, amount, sig)",
    },
    {
      n: "03",
      title: "Refund the branch, not the job",
      body: "When a stage misses its deadline, anyone can expire it. Its budget and every stage downstream of it go back to the creator. Paid stages and independent branches carry on.",
      code: "expireStage(job, stage)",
    },
    {
      n: "04",
      title: "Revoke at any time",
      body: "The creator can pull every unpaid stage back in one call. Agents keep what they've already been paid; nothing else can leave the contract.",
      code: "cancelJob(job)",
    },
  ];
  return (
    <section className="border-b border-line">
      <div className="mx-auto max-w-[1200px] px-5 py-20">
                <h2 className="max-w-xl text-3xl font-semibold tracking-tight">Four calls. Every unit of the budget is always accounted for.</h2>
        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2">
          {steps.map((s) => (
            <div key={s.n} className="flex flex-col bg-surface p-6 sm:p-7">
              <p className="font-mono text-xs text-faint">{s.n}</p>
              <p className="mt-4 text-lg font-medium">{s.title}</p>
              <p className="mt-2 flex-1 leading-relaxed text-muted">{s.body}</p>
              <code className="mt-6 block overflow-x-auto rounded-lg border border-line bg-bg px-3 py-2.5 font-mono text-[12px] text-muted">
                {s.code}
              </code>
            </div>
          ))}
        </div>
        <p className="mt-5 font-mono text-xs text-faint">budget = released + refunded + locked, checked in every test and fuzzed over 256 random runs.</p>
      </div>
    </section>
  );
}

function Settlement() {
  const cols = ["Agent A", "Agent B", "Agent C", "You"];
  const rows: { scenario: string; cells: [string, string][] }[] = [
    { scenario: "Every agent delivers", cells: [["Paid 30", "paid"], ["Paid 50", "paid"], ["Paid 20", "paid"], ["Job done", "muted"]] },
    { scenario: "B misses its deadline", cells: [["Paid 30", "paid"], ["Timed out", "fail"], ["Refunded", "refund"], ["Back 70", "refund"]] },
    { scenario: "B claims 75 against a 50 cap", cells: [["Paid 30", "paid"], ["Reverted", "fail"], ["Locked", "lock"], ["Untouched", "muted"]] },
    { scenario: "You pull the kill-switch after A", cells: [["Paid 30", "paid"], ["Revoked", "muted"], ["Revoked", "muted"], ["Back 70", "refund"]] },
    { scenario: "C tries to claim before B's proof", cells: [["Paid 30", "paid"], ["Locked", "lock"], ["Reverted", "fail"], ["Untouched", "muted"]] },
  ];
  const tone: Record<string, string> = {
    paid: "text-paid",
    fail: "text-fail",
    refund: "text-refund",
    lock: "text-lock",
    muted: "text-muted",
  };
  return (
    <section id="how-it-settles" className="scroll-mt-14 border-b border-line">
      <div className="mx-auto max-w-[1200px] px-5 py-20">
                <h2 className="max-w-xl text-3xl font-semibold tracking-tight">What happens to 100 tUSD8 when things go wrong.</h2>
        <p className="mt-3 max-w-xl text-muted">A three-stage pipeline: A (cap 30) feeds B (cap 50) feeds C (cap 20). Every row is a test in the contract suite and a button in the console.</p>
        <div className="mt-10 divide-y divide-line rounded-2xl border border-line sm:hidden">
          {rows.map((r) => (
            <div key={r.scenario} className="p-4">
              <p className="font-medium">{r.scenario}</p>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                {r.cells.map(([text, t], i) => (
                  <div key={i} className="flex items-baseline justify-between gap-3">
                    <dt className="text-muted">{cols[i]}</dt>
                    <dd className={`num ${tone[t]}`}>{text}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
        <div className="mt-10 hidden overflow-x-auto rounded-2xl border border-line sm:block">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-line bg-surface text-left">
                <th className="px-5 py-3 font-mono text-[11px] font-normal uppercase tracking-[0.08em] text-faint">Scenario</th>
                {cols.map((c) => (
                  <th key={c} className="px-5 py-3 font-mono text-[11px] font-normal uppercase tracking-[0.08em] text-faint">{c}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.scenario} className="hover:bg-surface/60">
                  <td className="px-5 py-3.5 font-medium">{r.scenario}</td>
                  {r.cells.map(([text, t], i) => (
                    <td key={i} className={`num px-5 py-3.5 ${tone[t]}`}>{text}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  const rows = [
    ["ChainWorkEscrow", addresses.escrow],
    ["AgentRegistry", addresses.registry],
    ["tUSD8", addresses.token],
  ] as const;
  return (
    <footer>
      <div className="mx-auto grid max-w-[1200px] gap-10 px-5 py-14 md:grid-cols-[1fr_auto]">
        <div>
          <div className="flex items-center gap-2 font-semibold">
            <Logo className="size-4" /> ChainWork
          </div>
          <p className="mt-3 max-w-sm text-sm text-muted">
            Built for the Aevum Builder Challenge #1, Open Innovation track. Testnet only; nothing here holds real value.
          </p>
        </div>
        <dl className="grid gap-2 text-sm">
          <div className="flex justify-between gap-8">
            <dt className="text-muted">Network</dt>
            <dd>{isLocal ? "Local anvil" : "QDay Aevum testnet · 44005"}</dd>
          </div>
          {rows.map(([name, addr]) => (
            <div key={name} className="flex justify-between gap-8">
              <dt className="text-muted">{name}</dt>
              <dd className="font-mono text-[13px]">
                {addr ? (
                  <a href={explorerAddress(addr)} target="_blank" rel="noreferrer" className="hover:underline underline-offset-2">
                    {addr.slice(0, 8)}…{addr.slice(-6)}
                  </a>
                ) : (
                  <span className="text-faint">not deployed</span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </footer>
  );
}
