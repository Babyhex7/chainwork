"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { keccak256, toBytes, type Address } from "viem";
import { useConnection } from "wagmi";
import { simulateContract } from "wagmi/actions";
import {
  loadArtifact,
  requestAgentWork,
  saveArtifact,
  sendCancel,
  sendExpire,
  sendProof,
  simulateProof,
} from "@/lib/actions";
import { chainWorkEscrowAbi } from "@/lib/abi";
import {
  depsList,
  STAGE_LETTERS,
  useAgentInfo,
  useJob,
  useJobActivity,
  useNow,
  type Job,
  type Stage,
} from "@/lib/chainwork";
import { addresses, chain } from "@/lib/config";
import { describeError, formatAmount, formatDuration } from "@/lib/format";
import { wagmiConfig } from "@/lib/wagmi";
import { Activity, type BlockedAttempt } from "./activity";
import { Dag } from "./dag";
import { JobStatusPill, stageView } from "./status";
import { useTx } from "./tx";
import { AddressLink, Button, Card, CopyButton, Label, Pill, Spinner } from "./ui";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Scenario = { name: "happy" | "timeout"; message: string; until?: number } | null;

export function JobView({ id }: { id: bigint }) {
  const { address, chainId } = useConnection();
  const { job, stages, refetch, isLoading, missing } = useJob(id);
  const agents = useAgentInfo(stages?.map((s) => s.agent));
  const activity = useJobActivity(id, job?.createdBlock);
  const now = useNow();
  const { run, notify } = useTx();

  const [selected, setSelected] = useState(0);
  const [busyStage, setBusyStage] = useState<number>();
  const [scenario, setScenario] = useState<Scenario>(null);
  const [attacking, setAttacking] = useState<string>();
  const [blocked, setBlocked] = useState<BlockedAttempt[]>([]);
  const [demoAgents, setDemoAgents] = useState<Set<string>>(new Set());
  const abort = useRef(false);

  useEffect(() => {
    fetch("/api/agents")
      .then((r) => r.json())
      .then((list: { address: string }[]) => setDemoAgents(new Set(list.map((a) => a.address.toLowerCase()))))
      .catch(() => {});
  }, []);

  if (isLoading) {
    return (
      <Shell id={id}>
        <div className="flex items-center gap-2 py-24 text-sm text-muted">
          <Spinner /> Reading job #{id.toString()} from chain…
        </div>
      </Shell>
    );
  }
  if (missing || !job || !stages) {
    return (
      <Shell id={id}>
        <Card className="mt-6 p-6">
          <p className="font-medium">Job #{id.toString()} doesn&apos;t exist on this escrow.</p>
          <Link href="/app" className="mt-3 inline-block text-sm text-muted underline underline-offset-2 hover:text-fg">
            Back to the console
          </Link>
        </Card>
      </Shell>
    );
  }

  const active = job.status === 1;
  const isCreator = address?.toLowerCase() === job.creator.toLowerCase();
  const canSend = Boolean(address) && chainId === chain.id;
  const locked = job.budget - job.released - job.refunded;
  const views = stages.map((s) => stageView(s, stages, now, active));
  const role = (i: number) => agents.get(stages[i].agent.toLowerCase())?.role ?? "Agent";
  const label = (i: number) => `Stage ${STAGE_LETTERS[i]}`;
  const running = scenario !== null || busyStage !== undefined || attacking !== undefined;

  async function fresh(): Promise<{ job: Job; stages: readonly Stage[] } | undefined> {
    const r = await refetch();
    return r.data ? { job: r.data[0] as Job, stages: r.data[1] as readonly Stage[] } : undefined;
  }

  async function runStage(i: number) {
    setSelected(i);
    setBusyStage(i);
    try {
      const work = await requestAgentWork(id, i);
      const receipt = await run(`${label(i)} · ${role(i)} submits proof`, () => sendProof(id, i, work));
      if (receipt) saveArtifact(id, i, work);
      return Boolean(receipt);
    } catch (e) {
      notify(`${label(i)} agent`, "failed", describeError(e).title);
      return false;
    } finally {
      setBusyStage(undefined);
    }
  }

  async function happyPath() {
    abort.current = false;
    setScenario({ name: "happy", message: "Running every stage in dependency order" });
    for (let guard = 0; guard < stages!.length && !abort.current; guard++) {
      const d = await fresh();
      if (!d || d.job.status !== 1) break;
      const t = Math.floor(Date.now() / 1000);
      const next = d.stages.findIndex((s) => stageView(s, d.stages, t, true).key === "ready");
      if (next < 0) break;
      setScenario({ name: "happy", message: `${label(next)} · ${role(next)} is working` });
      if (!(await runStage(next))) break;
    }
    setScenario(null);
  }

  /** Pays the target's ancestors, lets the target's deadline pass, then expires it. */
  async function simulateTimeout(target: number) {
    abort.current = false;
    const ancestors = new Set<number>();
    const walk = (i: number) => depsList(stages![i].deps).forEach((d) => (ancestors.add(d), walk(d)));
    walk(target);

    setScenario({ name: "timeout", message: `Paying ${label(target)}'s upstream stages first` });
    for (let guard = 0; guard < stages!.length && !abort.current; guard++) {
      const d = await fresh();
      if (!d || d.job.status !== 1) break;
      const t = Math.floor(Date.now() / 1000);
      const next = [...ancestors].sort().find((a) => stageView(d.stages[a], d.stages, t, true).key === "ready");
      if (next === undefined) break;
      if (!(await runStage(next))) return setScenario(null);
    }

    const deadline = stages![target].deadline;
    setSelected(target);
    setScenario({ name: "timeout", message: `${role(target)} stays silent. Waiting out its deadline`, until: deadline });
    // Wait until the deadline has passed, then dry-run expireStage until the contract accepts it.
    // If the chain is quiet and its latest block is still older than the deadline, send anyway
    // after a short grace period: the transaction is mined in a new block past the deadline.
    while (!abort.current) {
      if (Date.now() / 1000 > deadline + 10) break;
      if (Date.now() / 1000 > deadline) {
        try {
          await simulateContract(wagmiConfig, {
            account: address,
            address: addresses.escrow!,
            abi: chainWorkEscrowAbi,
            functionName: "expireStage",
            args: [id, BigInt(target)],
          });
          break;
        } catch (e) {
          if (describeError(e).errorName !== "DeadlineNotReached") {
            notify(`Expire ${label(target)}`, "failed", describeError(e).title);
            return setScenario(null);
          }
        }
      }
      await sleep(2000);
    }
    if (abort.current) return setScenario(null);
    setScenario({ name: "timeout", message: `Expiring ${label(target)} and refunding everything downstream` });
    await run(`Expire ${label(target)} · cascade refund`, () => sendExpire(id, target));
    setScenario(null);
  }

  /** Has a demo agent sign a claim the contract must refuse, and dry-runs it. Nothing is written. */
  async function attack(kind: "overcap" | "skip", i: number) {
    setAttacking(kind);
    setSelected(i);
    try {
      const work = await requestAgentWork(id, i, kind);
      const what =
        kind === "overcap"
          ? `${role(i)} tried to claim ${formatAmount(BigInt(work.amount))} against a ${formatAmount(stages![i].cap)} cap`
          : `${role(i)} tried to get paid before its inputs were proven`;
      try {
        await simulateProof(address as Address, id, i, work);
        notify("Claim was accepted", "failed", "The contract should have refused this.");
      } catch (e) {
        const { detail, title } = describeError(e);
        setBlocked((b) => [...b, { key: `${Date.now()}`, at: Date.now(), title: `Blocked: ${what}`, detail: `revert ${detail ?? title}` }]);
        notify(kind === "overcap" ? "Over-cap claim refused" : "Out-of-order claim refused", "blocked", detail ?? title);
      }
    } catch (e) {
      notify("Attack simulation", "failed", describeError(e).title);
    } finally {
      setAttacking(undefined);
    }
  }

  const readyIdx = views.findIndex((v) => v.key === "ready");
  const waitingIdx = views.findIndex((v) => v.key === "waiting");
  const timeoutTarget = stages.findIndex((s, i) => s.deps !== 0 && (views[i].key === "waiting" || views[i].key === "ready" || views[i].key === "overdue"));
  const attackTarget = readyIdx >= 0 ? readyIdx : waitingIdx;
  const demoReady = stages.every((s) => demoAgents.has(s.agent.toLowerCase()));

  const sel = Math.min(selected, stages.length - 1);

  return (
    <Shell id={id}>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{job.title || "Untitled job"}</h1>
            <JobStatusPill status={job.status} />
          </div>
          <p className="mt-1.5 text-sm text-muted">
            Created by <AddressLink address={job.creator} /> · {job.stageCount} stages ·{" "}
            {new Date(job.createdAt * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <Funds budget={job.budget} released={job.released} refunded={job.refunded} locked={locked} />
            <div className="grid-bg border-t border-line px-5 py-8">
              <Dag
                stages={stages}
                agents={agents}
                now={now}
                jobActive={active}
                selected={sel}
                busyStage={busyStage}
                onSelect={setSelected}
              />
            </div>
          </Card>

          <Inspector
            key={`${sel}-${stages[sel].status}`}
            jobId={id}
            index={sel}
            stage={stages[sel]}
            view={views[sel]}
            role={role(sel)}
            agent={agents.get(stages[sel].agent.toLowerCase())}
            now={now}
            canRun={active && canSend && !running && views[sel].key === "ready" && demoAgents.has(stages[sel].agent.toLowerCase())}
            canExpire={active && canSend && !running && views[sel].key === "overdue"}
            onRun={() => runStage(sel)}
            onExpire={() => run(`Expire ${label(sel)} · cascade refund`, () => sendExpire(id, sel))}
          />

          <Activity events={activity.data} blocked={blocked} loading={activity.isFetching && !activity.data} />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card className="overflow-hidden">
            <div className="px-5 pb-1 pt-4">
              <h3 className="text-sm font-semibold">Scenarios</h3>
              <p className="mt-0.5 text-xs text-muted">Each one runs the real contract. Attacks are dry-run, so they cost nothing.</p>
            </div>

            {scenario && (
              <div className="mx-4 mt-3 rounded-lg border border-line-strong bg-raised p-3">
                <div className="flex items-center gap-2 text-sm">
                  <Spinner />
                  <span className="min-w-0 flex-1">{scenario.message}</span>
                </div>
                {scenario.until !== undefined && (
                  <p className="num mt-1.5 pl-[22px] font-mono text-xs text-muted">
                    {now <= scenario.until ? `deadline in ${formatDuration(scenario.until - now)}` : "deadline passed, waiting for the next block"}
                  </p>
                )}
                <button onClick={() => (abort.current = true)} className="mt-2 pl-[22px] text-xs text-faint hover:text-fg">
                  Stop
                </button>
              </div>
            )}

            <div className="divide-y divide-line pt-2">
              <ScenarioRow
                title="Happy path"
                body="Every agent works, signs its proof and is paid in order."
                action={
                  <Button size="sm" variant="primary" onClick={happyPath} disabled={!active || !canSend || running || readyIdx < 0 || !demoReady}>
                    Run
                  </Button>
                }
              />
              <ScenarioRow
                title={timeoutTarget >= 0 ? `${STAGE_LETTERS[timeoutTarget]} times out` : "Mid-pipeline timeout"}
                body={
                  timeoutTarget >= 0
                    ? `Upstream gets paid, ${STAGE_LETTERS[timeoutTarget]} misses its deadline (${
                        stages[timeoutTarget].deadline > now ? `in ${formatDuration(stages[timeoutTarget].deadline - now)}` : "passed"
                      }), its branch is refunded.`
                    : "No pending stage with inputs left to time out."
                }
                action={
                  <Button size="sm" onClick={() => simulateTimeout(timeoutTarget)} disabled={!active || !canSend || running || timeoutTarget < 0 || !demoReady}>
                    Run
                  </Button>
                }
              />
              <ScenarioRow
                title="Over-cap claim"
                body={attackTarget >= 0 ? `${role(attackTarget)} signs a claim 50% above its cap.` : "No open stage to attack."}
                action={
                  <Button size="sm" onClick={() => attack("overcap", attackTarget)} loading={attacking === "overcap"} disabled={!active || running || attackTarget < 0 || !demoReady}>
                    Try
                  </Button>
                }
              />
              <ScenarioRow
                title="Skip the queue"
                body={waitingIdx >= 0 ? `${role(waitingIdx)} claims before its inputs have proofs.` : "No stage is waiting on inputs."}
                action={
                  <Button size="sm" onClick={() => attack("skip", waitingIdx)} loading={attacking === "skip"} disabled={!active || running || waitingIdx < 0 || !demoReady}>
                    Try
                  </Button>
                }
              />
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold">Kill-switch</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">
                  Revoke every unpaid stage and take back {formatAmount(locked)} tUSD8. Paid agents keep their pay.
                </p>
              </div>
            </div>
            <Button
              variant="danger"
              className="mt-4 w-full"
              disabled={!active || !isCreator || !canSend || running || locked === 0n}
              onClick={() => run("Kill-switch · revoke unpaid stages", () => sendCancel(id))}
            >
              Revoke and refund
            </Button>
            {active && !isCreator && <p className="mt-2 text-xs text-faint">Only the creator can pull it.</p>}
          </Card>

          {!canSend && (
            <p className="px-1 text-xs text-faint">
              {address ? "Switch your wallet to the right network to send transactions." : "Connect a wallet to drive this job. Reading it needs none."}
            </p>
          )}
          {canSend && !demoReady && (
            <p className="px-1 text-xs text-faint">Some stages use external agents. They submit their own proofs; demo scenarios are off.</p>
          )}
        </aside>
      </div>
    </Shell>
  );
}

function Shell({ id, children }: { id: bigint; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-[1200px] px-5 py-8">
      <nav className="flex items-center gap-2 text-sm text-muted">
        <Link href="/app" className="hover:text-fg">
          Console
        </Link>
        <span className="text-faint">/</span>
        <span className="font-mono text-fg">Job #{id.toString()}</span>
      </nav>
      {children}
    </div>
  );
}

function Funds({ budget, released, refunded, locked }: { budget: bigint; released: bigint; refunded: bigint; locked: bigint }) {
  const pct = (v: bigint) => (budget === 0n ? 0 : Number((v * 10000n) / budget) / 100);
  const parts = [
    { label: "Paid to agents", value: released, cls: "bg-paid", text: "text-paid" },
    { label: "Refunded to you", value: refunded, cls: "bg-refund", text: "text-refund" },
    { label: "Still locked", value: locked, cls: "hatch", text: "text-lock" },
  ];
  return (
    <div className="p-5">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <Label>Budget</Label>
          <p className="num mt-1 text-3xl font-semibold tracking-tight">
            {formatAmount(budget)} <span className="text-base font-normal text-muted">tUSD8</span>
          </p>
        </div>
        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          {parts.map((p) => (
            <div key={p.label}>
              <dt className="flex items-center gap-1.5 text-xs text-muted">
                <span className={`size-2 rounded-sm ${p.cls}`} />
                {p.label}
              </dt>
              <dd className="num mt-0.5 text-[15px] font-medium">{formatAmount(p.value)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="mt-4 flex h-2 gap-0.5 overflow-hidden rounded-full bg-white/5">
        {parts.map((p) =>
          p.value > 0n ? <div key={p.label} className={`${p.cls} transition-all duration-700`} style={{ width: `${pct(p.value)}%` }} /> : null,
        )}
      </div>
    </div>
  );
}

function ScenarioRow({ title, body, action }: { title: string; body: string; action: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 px-5 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{body}</p>
      </div>
      {action}
    </div>
  );
}

function Inspector({
  jobId,
  index,
  stage,
  view,
  role,
  agent,
  now,
  canRun,
  canExpire,
  onRun,
  onExpire,
}: {
  jobId: bigint;
  index: number;
  stage: Stage;
  view: ReturnType<typeof stageView>;
  role: string;
  agent?: { completed: number; failed: number };
  now: number;
  canRun: boolean;
  canExpire: boolean;
  onRun: () => void;
  onExpire: () => void;
}) {
  // Re-read when the stage settles; the parent keys this component by stage and status.
  const artifact = useMemo(() => loadArtifact(jobId, index), [jobId, index]);
  const [verified, setVerified] = useState<boolean>();
  const [showArtifact, setShowArtifact] = useState(false);

  const deps = depsList(stage.deps);
  const remaining = stage.deadline - now;
  const hasProof = stage.status === 1;

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4">
        <span className="grid size-7 place-items-center rounded-md border border-line-strong bg-raised font-mono text-sm">{STAGE_LETTERS[index]}</span>
        <div className="mr-auto">
          <p className="text-sm font-semibold">{role}</p>
          <p className="text-xs text-muted">Stage {STAGE_LETTERS[index]}</p>
        </div>
        <Pill tone={view.tone}>{view.label}</Pill>
        {canRun && (
          <Button size="sm" variant="primary" onClick={onRun}>
            Run agent
          </Button>
        )}
        {canExpire && (
          <Button size="sm" variant="danger" onClick={onExpire}>
            Expire and refund
          </Button>
        )}
      </div>

      <dl className="grid gap-x-8 gap-y-4 p-5 text-sm sm:grid-cols-3">
        <Field label="Agent">
          <AddressLink address={stage.agent} />
          {agent && (
            <span className="ml-2 text-xs text-muted">
              {agent.completed} paid · {agent.failed} missed
            </span>
          )}
        </Field>
        <Field label="Spend cap">
          <span className="num">{formatAmount(stage.cap)}</span>
        </Field>
        <Field label="Paid">
          <span className={`num ${hasProof ? "text-paid" : "text-muted"}`}>{hasProof ? formatAmount(stage.paid) : "–"}</span>
        </Field>
        <Field label="Deadline">
          <span className="num">{new Date(stage.deadline * 1000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
          {stage.status === 0 && (
            <span className={`num ml-2 text-xs ${remaining < 60 ? "text-fail" : "text-muted"}`}>
              {remaining > 0 ? `in ${formatDuration(remaining)}` : "passed"}
            </span>
          )}
        </Field>
        <Field label="Waits for">
          {deps.length ? <span className="font-mono">{deps.map((d) => STAGE_LETTERS[d]).join(", ")}</span> : <span className="text-muted">Nothing</span>}
        </Field>
        <Field label="Release rule">
          <span className="text-muted">{deps.length ? "Proof + inputs paid" : "Proof only"}</span>
        </Field>
        <div className="sm:col-span-3">
          <Label>Proof hash</Label>
          <dd className="mt-1.5 flex items-center gap-3">
            {hasProof ? (
              <>
                <code className="min-w-0 truncate font-mono text-[12.5px]">{stage.proofHash}</code>
                <CopyButton value={stage.proofHash} />
              </>
            ) : (
              <span className="text-muted">No proof submitted</span>
            )}
          </dd>
        </div>
      </dl>

      {hasProof && artifact && (
        <div className="border-t border-line px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <p className="mr-auto text-sm">
              Work artifact{" "}
              <span className="text-xs text-muted">· {artifact.source === "claude" ? "written by Claude" : "template output"}</span>
            </p>
            {verified !== undefined && (
              <Pill tone={verified ? "paid" : "fail"}>{verified ? "keccak256 matches on-chain proof" : "Hash mismatch"}</Pill>
            )}
            <Button size="sm" variant="ghost" onClick={() => setVerified(keccak256(toBytes(artifact.artifact)) === stage.proofHash)}>
              Verify hash
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setShowArtifact((s) => !s)}>
              {showArtifact ? "Hide" : "Show"}
            </Button>
          </div>
          {showArtifact && (
            <pre className="mt-3 max-h-72 overflow-auto rounded-lg border border-line bg-bg p-3 font-mono text-[11.5px] leading-relaxed text-muted">
              {JSON.stringify(JSON.parse(artifact.artifact), null, 2)}
            </pre>
          )}
        </div>
      )}
    </Card>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <Label>{label}</Label>
      <dd className="mt-1.5">{children}</dd>
    </div>
  );
}
