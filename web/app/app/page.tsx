"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useConnection } from "wagmi";
import { Composer } from "@/components/composer";
import { JobStatusPill } from "@/components/status";
import { AddressLink, Card, Label } from "@/components/ui";
import { useCreatorJobs, useRegistryAgents } from "@/lib/chainwork";
import { isConfigured } from "@/lib/config";
import { formatAmount } from "@/lib/format";

export default function ConsolePage() {
  if (!isConfigured) return <NotConfigured />;
  return (
    <div className="mx-auto grid max-w-[1200px] gap-6 px-5 py-10 lg:grid-cols-[1fr_340px]">
      <div className="min-w-0">
        <Composer />
      </div>
      <aside className="space-y-6">
        <YourJobs />
        <Agents />
        <OpenJob />
      </aside>
    </div>
  );
}

function YourJobs() {
  const { address } = useConnection();
  const { jobs, isLoading } = useCreatorJobs(address);
  return (
    <Card>
      <div className="flex items-center justify-between px-5 pb-3 pt-4">
        <h3 className="text-sm font-semibold">Your jobs</h3>
        {jobs.length > 0 && <span className="num text-xs text-faint">{jobs.length}</span>}
      </div>
      {!address ? (
        <p className="px-5 pb-5 text-sm text-muted">Connect a wallet to see jobs you created.</p>
      ) : isLoading ? (
        <div className="space-y-2 px-5 pb-5">
          {[0, 1].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-lg bg-raised" />
          ))}
        </div>
      ) : jobs.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted">No jobs yet. Your first lock will show up here.</p>
      ) : (
        <ul className="max-h-[340px] overflow-y-auto border-t border-line">
          {jobs.map(({ id, job }) => (
            <li key={id.toString()}>
              <Link href={`/job/${id}`} className="flex items-center gap-3 border-b border-line px-5 py-3 transition-colors last:border-0 hover:bg-raised">
                <span className="num w-8 font-mono text-xs text-faint">#{id.toString()}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{job?.title || "Untitled job"}</p>
                  <p className="num text-xs text-muted">{formatAmount(job?.budget)} tUSD8 · {job?.stageCount} stages</p>
                </div>
                {job && <JobStatusPill status={job.status} />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Agents() {
  const { agents, isLoading } = useRegistryAgents();
  return (
    <Card>
      <div className="px-5 pb-3 pt-4">
        <h3 className="text-sm font-semibold">Agent registry</h3>
        <p className="mt-0.5 text-xs text-muted">ERC-8004-style identity. Reputation is written only by the escrow.</p>
      </div>
      {isLoading ? (
        <div className="mx-5 mb-5 h-24 animate-pulse rounded-lg bg-raised" />
      ) : agents.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted">No agents registered yet.</p>
      ) : (
        <ul className="border-t border-line">
          {agents.map((a) => (
            <li key={a.address} className="flex items-center gap-3 border-b border-line px-5 py-3 last:border-0">
              <span className="grid size-7 place-items-center rounded-md bg-raised font-mono text-[11px] text-muted">{a.id.toString()}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm">{a.role}</p>
                <AddressLink address={a.address} className="text-xs text-muted" />
              </div>
              <div className="text-right text-xs">
                <p className="num text-paid">{a.completed} paid</p>
                <p className={`num ${a.failed ? "text-fail" : "text-faint"}`}>{a.failed} missed</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function OpenJob() {
  const router = useRouter();
  const [id, setId] = useState("");
  return (
    <Card className="p-5">
      <Label>Open any job</Label>
      <form
        className="mt-2.5 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (/^\d+$/.test(id)) router.push(`/job/${id}`);
        }}
      >
        <input
          value={id}
          onChange={(e) => setId(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          placeholder="Job ID"
          className="num h-9 min-w-0 flex-1 rounded-lg border border-line-strong bg-bg px-3 text-sm outline-none focus:border-fg/40"
        />
        <button className="h-9 rounded-lg border border-line-strong bg-raised px-3 text-sm hover:bg-hover">View</button>
      </form>
      <p className="mt-2 text-xs text-faint">Jobs are public. Anyone can audit one without a wallet.</p>
    </Card>
  );
}

function NotConfigured() {
  return (
    <div className="mx-auto max-w-xl px-5 py-24">
      <Card className="p-6">
        <h2 className="text-lg font-semibold">Contracts aren&apos;t configured</h2>
        <p className="mt-2 text-sm text-muted">
          Set <code className="font-mono text-fg">NEXT_PUBLIC_ESCROW</code>, <code className="font-mono text-fg">NEXT_PUBLIC_REGISTRY</code> and,
          for a local chain, <code className="font-mono text-fg">NEXT_PUBLIC_TOKEN</code> in <code className="font-mono text-fg">web/.env.local</code>, then restart the dev server.
          The README has the full walkthrough.
        </p>
      </Card>
    </div>
  );
}
