"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { isAddress, keccak256, parseUnits, toBytes, type Address } from "viem";
import { useConnection, useReadContract } from "wagmi";
import { jobIdFromReceipt, sendCreateJob } from "@/lib/actions";
import { STAGE_LETTERS, useRegistryAgents } from "@/lib/chainwork";
import { addresses, chain, FAUCET_URL, isLocal, TOKEN_DECIMALS } from "@/lib/config";
import { formatAmount, formatDuration, shortAddress, unixNow } from "@/lib/format";
import { tokenAbi } from "@/lib/token";
import { useTx } from "./tx";
import { Button, Card, Label } from "./ui";

type Row = { agent: string; cap: string; timeout: number; deps: number };
type DemoAgent = { role: string; address: Address };

const TIMEOUTS = [60, 120, 300, 600, 900, 3600, 86400];
const TEMPLATES = {
  pipeline: { label: "Pipeline", hint: "A → B → C", deps: [0, 0b1, 0b10] },
  fanout: { label: "Fan-out", hint: "A → B, A → C", deps: [0, 0b1, 0b1] },
} as const;
type TemplateKey = keyof typeof TEMPLATES;

const DEFAULT_CAPS = ["30", "50", "20"];
// B gets a short deadline so a timeout can be shown live without a long wait.
const DEFAULT_TIMEOUTS = [600, 120, 900];
const MAX_STAGES = 6;

export function Composer() {
  const router = useRouter();
  const { address, chainId } = useConnection();
  const { run } = useTx();
  const { agents: registryAgents } = useRegistryAgents();
  const [demoAgents, setDemoAgents] = useState<DemoAgent[]>([]);
  const [title, setTitle] = useState("Competitor pricing report");
  const [template, setTemplate] = useState<TemplateKey | "custom">("pipeline");
  const [rows, setRows] = useState<Row[]>(() =>
    TEMPLATES.pipeline.deps.map((deps, i) => ({ agent: "", cap: DEFAULT_CAPS[i], timeout: DEFAULT_TIMEOUTS[i], deps })),
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/agents")
      .then((r) => r.json())
      .then((list: DemoAgent[]) => {
        setDemoAgents(list);
        setRows((rs) => rs.map((r, i) => (r.agent ? r : { ...r, agent: list[i]?.address ?? "" })));
      })
      .catch(() => {});
  }, []);

  const balance = useReadContract({
    address: addresses.token,
    abi: tokenAbi,
    functionName: "balanceOf",
    args: [address!],
    query: { enabled: Boolean(address && addresses.token), refetchInterval: 8000 },
  });

  const agentOptions = useMemo(() => {
    const seen = new Map<string, string>();
    registryAgents.forEach((a) => seen.set(a.address.toLowerCase(), `${a.role} · ${shortAddress(a.address)}`));
    demoAgents.forEach((a) => {
      if (!seen.has(a.address.toLowerCase())) seen.set(a.address.toLowerCase(), `${cap(a.role)} · ${shortAddress(a.address)}`);
    });
    return [...seen.entries()];
  }, [registryAgents, demoAgents]);

  const registered = new Set(registryAgents.map((a) => a.address.toLowerCase()));

  const caps = rows.map((r) => {
    try {
      return parseUnits(r.cap || "0", TOKEN_DECIMALS);
    } catch {
      return 0n;
    }
  });
  const total = caps.reduce((a, b) => a + b, 0n);
  const problems: string[] = [];
  rows.forEach((r, i) => {
    const L = STAGE_LETTERS[i];
    if (!isAddress(r.agent)) problems.push(`Stage ${L} needs an agent address`);
    else if (registryAgents.length && !registered.has(r.agent.toLowerCase())) problems.push(`Stage ${L}'s agent isn't registered`);
    if (caps[i] <= 0n) problems.push(`Stage ${L} needs a cap above zero`);
  });
  const insufficient = balance.data !== undefined && total > balance.data;
  const wrongChain = address && chainId !== chain.id;

  function applyTemplate(key: TemplateKey) {
    setTemplate(key);
    setRows(
      TEMPLATES[key].deps.map((deps, i) => ({
        agent: rows[i]?.agent || demoAgents[i]?.address || "",
        cap: DEFAULT_CAPS[i],
        timeout: DEFAULT_TIMEOUTS[i],
        deps,
      })),
    );
  }

  function patch(i: number, p: Partial<Row>) {
    setTemplate("custom");
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));
  }

  function removeStage(i: number) {
    setTemplate("custom");
    // Re-index dependency masks: drop bit i, shift higher bits down.
    setRows((rs) =>
      rs
        .filter((_, j) => j !== i)
        .map((r) => {
          const low = r.deps & ((1 << i) - 1);
          const high = (r.deps >> (i + 1)) << i;
          return { ...r, deps: low | high };
        }),
    );
  }

  async function submit() {
    if (!address) return;
    setBusy(true);
    const now = unixNow();
    // A little slack so the deadline isn't eaten by wallet confirmation and block time.
    const stages = rows.map((r, i) => ({ agent: r.agent as Address, cap: caps[i], deadline: now + r.timeout + 30, deps: r.deps }));
    const specHash = keccak256(toBytes(JSON.stringify({ title, stages: rows.map((r) => ({ agent: r.agent, deps: r.deps })) })));
    const receipt = await run(`Lock ${formatAmount(total)} tUSD8`, () => sendCreateJob(address, stages, title.slice(0, 80), specHash));
    setBusy(false);
    const id = receipt && jobIdFromReceipt(receipt);
    if (id !== undefined) router.push(`/job/${id}`);
  }

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-line p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">New job</h2>
            <p className="mt-1 text-sm text-muted">Split one budget across agents. Each stage is capped, timed and gated on the proofs it depends on.</p>
          </div>
          <div className="flex rounded-lg border border-line bg-bg p-0.5" role="radiogroup" aria-label="Template">
            {(Object.keys(TEMPLATES) as TemplateKey[]).map((k) => (
              <button
                key={k}
                role="radio"
                aria-checked={template === k}
                onClick={() => applyTemplate(k)}
                className={`rounded-md px-3 py-1.5 text-[13px] transition-colors ${
                  template === k ? "bg-raised text-fg shadow-sm" : "text-muted hover:text-fg"
                }`}
              >
                {TEMPLATES[k].label} <span className="ml-1 hidden font-mono text-[11px] text-faint sm:inline">{TEMPLATES[k].hint}</span>
              </button>
            ))}
          </div>
        </div>

        <label className="mt-5 block">
          <Label>Job title</Label>
          <input
            value={title}
            maxLength={80}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-2 h-10 w-full rounded-lg border border-line-strong bg-bg px-3 text-[15px] outline-none transition-colors placeholder:text-faint focus:border-fg/40"
            placeholder="What should the agents produce?"
          />
        </label>
      </div>

      <div className="divide-y divide-line">
        <div className="hidden grid-cols-[36px_1.5fr_110px_110px_1fr_52px] gap-3 px-6 py-2.5 md:grid">
          {["", "Agent", "Spend cap", "Deadline", "Waits for", ""].map((h, i) => (
            <Label key={i}>{h}</Label>
          ))}
        </div>
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[36px_1fr] gap-3 px-5 py-4 sm:px-6 md:grid-cols-[36px_1.5fr_110px_110px_1fr_52px] md:items-center">
            <span className="grid size-8 place-items-center rounded-lg border border-line-strong bg-raised font-mono text-sm">{STAGE_LETTERS[i]}</span>
            <div className="contents md:block">
              <AgentField value={r.agent} options={agentOptions} onChange={(agent) => patch(i, { agent })} />
            </div>
            <div className="col-start-2 grid grid-cols-2 gap-3 md:contents">
              <div className="relative">
                <input
                  inputMode="decimal"
                  value={r.cap}
                  onChange={(e) => /^\d*\.?\d{0,6}$/.test(e.target.value) && patch(i, { cap: e.target.value })}
                  className="num h-9 w-full rounded-lg border border-line-strong bg-bg pl-3 pr-12 text-sm outline-none focus:border-fg/40"
                  aria-label={`Stage ${STAGE_LETTERS[i]} spend cap`}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-faint">tUSD8</span>
              </div>
              <select
                value={r.timeout}
                onChange={(e) => patch(i, { timeout: Number(e.target.value) })}
                className="h-9 w-full rounded-lg border border-line-strong bg-bg px-2.5 text-sm outline-none focus:border-fg/40"
                aria-label={`Stage ${STAGE_LETTERS[i]} deadline`}
              >
                {TIMEOUTS.map((t) => (
                  <option key={t} value={t}>
                    in {formatDuration(t).replace(" 00s", "").replace(" 00m", "")}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-start-2 flex flex-wrap items-center gap-1.5 md:col-start-auto">
              {i === 0 ? (
                <span className="text-xs text-faint">Starts immediately</span>
              ) : (
                Array.from({ length: i }, (_, d) => {
                  const on = Boolean(r.deps & (1 << d));
                  return (
                    <button
                      key={d}
                      onClick={() => patch(i, { deps: r.deps ^ (1 << d) })}
                      aria-pressed={on}
                      className={`h-7 min-w-7 rounded-md border px-2 font-mono text-xs transition-colors ${
                        on ? "border-fg/40 bg-fg/10 text-fg" : "border-line-strong text-faint hover:text-muted"
                      }`}
                    >
                      {STAGE_LETTERS[d]}
                    </button>
                  );
                })
              )}
            </div>
            <div className="col-start-2 md:col-start-auto">
              {rows.length > 1 && (
                <button onClick={() => removeStage(i)} className="text-xs text-faint hover:text-fail" aria-label={`Remove stage ${STAGE_LETTERS[i]}`}>
                  Remove
                </button>
              )}
            </div>
          </div>
        ))}
        {rows.length < MAX_STAGES && (
          <div className="px-5 py-3 sm:px-6">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setTemplate("custom");
                setRows((rs) => [...rs, { agent: "", cap: "10", timeout: 900, deps: 1 << (rs.length - 1) }]);
              }}
            >
              + Add stage
            </Button>
          </div>
        )}
      </div>

      <div className="grid gap-5 border-t border-line bg-bg/40 p-5 sm:p-6 md:grid-cols-[1fr_auto] md:items-end">
        <dl className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted">Locked now</dt>
            <dd className="num mt-0.5 text-xl font-semibold tracking-tight">{formatAmount(total)} <span className="text-sm font-normal text-muted">tUSD8</span></dd>
          </div>
          <div>
            <dt className="text-muted">Your balance</dt>
            <dd className={`num mt-0.5 text-xl font-semibold tracking-tight ${insufficient ? "text-fail" : ""}`}>
              {address ? formatAmount(balance.data) : "–"}
            </dd>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <dt className="text-muted">Wallet prompts</dt>
            <dd className="mt-1 text-sm">1 signature, 1 transaction</dd>
          </div>
        </dl>
        <div className="flex flex-col items-stretch gap-2 md:items-end">
          <Button
            variant="primary"
            size="lg"
            loading={busy}
            disabled={!address || Boolean(wrongChain) || problems.length > 0 || insufficient || total === 0n}
            onClick={submit}
          >
            {!address ? "Connect a wallet to lock" : `Lock ${formatAmount(total)} tUSD8`}
          </Button>
          <p className="text-xs text-faint md:text-right">
            {problems[0] ??
              (insufficient ? (
                isLocal ? (
                  "Not enough tUSD8 on this account"
                ) : (
                  <a href={FAUCET_URL} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-fg">
                    Not enough tUSD8. Get some from the faucet ↗
                  </a>
                )
              ) : wrongChain ? (
                "Switch your wallet to the right network"
              ) : (
                "Unused cap returns to you when a stage is paid below it."
              ))}
          </p>
        </div>
      </div>
    </Card>
  );
}

function AgentField({ value, options, onChange }: { value: string; options: [string, string][]; onChange: (v: string) => void }) {
  const known = options.some(([a]) => a === value.toLowerCase());
  const [custom, setCustom] = useState(false);
  if (custom || (value && !known && options.length > 0)) {
    return (
      <div className="flex items-center gap-2">
        <input
          value={value}
          onChange={(e) => onChange(e.target.value.trim())}
          placeholder="0x… registered agent"
          className={`h-9 min-w-0 flex-1 rounded-lg border bg-bg px-3 font-mono text-[13px] outline-none focus:border-fg/40 ${
            value && !isAddress(value) ? "border-fail/50" : "border-line-strong"
          }`}
          aria-label="Agent address"
        />
        {options.length > 0 && (
          <button
            onClick={() => {
              setCustom(false);
              onChange(options[0][0]);
            }}
            className="text-xs text-faint hover:text-fg"
          >
            List
          </button>
        )}
      </div>
    );
  }
  return (
    <select
      value={value.toLowerCase()}
      onChange={(e) => (e.target.value === "__custom" ? (setCustom(true), onChange("")) : onChange(e.target.value))}
      className="h-9 w-full rounded-lg border border-line-strong bg-bg px-2.5 text-sm outline-none focus:border-fg/40"
      aria-label="Agent"
    >
      {!value && <option value="">Choose an agent</option>}
      {options.map(([addr, label]) => (
        <option key={addr} value={addr}>
          {label}
        </option>
      ))}
      <option value="__custom">Other address…</option>
    </select>
  );
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
