"use client";

import { STAGE_LETTERS, type ActivityEvent } from "@/lib/chainwork";
import { explorerTx } from "@/lib/config";
import { formatAmount, shortAddress, shortHash } from "@/lib/format";
import { Card } from "./ui";

/** A refused call: dry-run against the contract, nothing written on-chain. */
export type BlockedAttempt = { key: string; at: number; title: string; detail: string };

type Item =
  | { kind: "event"; sort: number; ev: ActivityEvent }
  | { kind: "blocked"; sort: number; b: BlockedAttempt };

export function Activity({
  events,
  blocked,
  loading,
}: {
  events: ActivityEvent[] | undefined;
  blocked: BlockedAttempt[];
  loading: boolean;
}) {
  // Blocked attempts carry a wall-clock time; chain events sit in block order. Show the blocked ones
  // first (they are always the most recent thing the user did) and chain events after, newest first.
  const items: Item[] = [
    ...blocked.map((b) => ({ kind: "blocked" as const, sort: b.at, b })).sort((a, z) => z.sort - a.sort),
    ...(events ?? []).map((ev) => ({ kind: "event" as const, sort: 0, ev })),
  ];

  return (
    <Card>
      <div className="flex items-center justify-between px-5 pb-3 pt-4">
        <div>
          <h3 className="text-sm font-semibold">Audit trail</h3>
          <p className="mt-0.5 text-xs text-muted">Contract events for this job, read straight from the chain.</p>
        </div>
        {loading && <span className="text-xs text-faint">Syncing…</span>}
      </div>
      {items.length === 0 ? (
        <p className="border-t border-line px-5 py-6 text-sm text-muted">{loading ? "Reading events…" : "No events yet."}</p>
      ) : (
        <ol className="border-t border-line">
          {items.map((it) =>
            it.kind === "blocked" ? (
              <li key={it.b.key} className="flex gap-3 border-b border-line px-5 py-3 last:border-0">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-refund" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm">{it.b.title}</p>
                  <p className="mt-0.5 break-words font-mono text-[11px] text-muted">{it.b.detail}</p>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-faint">eth_call</span>
              </li>
            ) : (
              <EventRow key={it.ev.key} ev={it.ev} />
            ),
          )}
        </ol>
      )}
    </Card>
  );
}

function EventRow({ ev }: { ev: ActivityEvent }) {
  const { text, dot } = describe(ev);
  const url = explorerTx(ev.transactionHash);
  return (
    <li className="flex gap-3 border-b border-line px-5 py-3 last:border-0">
      <span className={`mt-1.5 size-1.5 shrink-0 rounded-full ${dot}`} />
      <div className="min-w-0 flex-1">
        <p className="text-sm">{text}</p>
        <p className="mt-0.5 font-mono text-[11px] text-faint">
          {ev.eventName} · block {ev.blockNumber.toString()}
        </p>
      </div>
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" className="shrink-0 font-mono text-[11px] text-faint hover:text-fg hover:underline">
          {shortHash(ev.transactionHash)} ↗
        </a>
      ) : (
        <span className="shrink-0 font-mono text-[11px] text-faint">{shortHash(ev.transactionHash)}</span>
      )}
    </li>
  );
}

function describe(ev: ActivityEvent): { text: string; dot: string } {
  const a = ev.args as Record<string, bigint & string>;
  const L = (n: bigint) => STAGE_LETTERS[Number(n)];
  switch (ev.eventName) {
    case "JobCreated":
      return { text: `${formatAmount(a.budget)} tUSD8 locked across ${a.stageCount} stages by ${shortAddress(a.creator)}`, dot: "bg-lock" };
    case "StagePaid":
      return {
        text: `Stage ${L(a.stage)} paid ${formatAmount(a.amount)} against proof ${shortHash(a.proofHash)}${
          a.unused > 0n ? `, ${formatAmount(a.unused)} unused returned` : ""
        }`,
        dot: "bg-paid",
      };
    case "StageExpired":
      return { text: `Stage ${L(a.stage)} missed its deadline, ${formatAmount(a.refund)} refunded`, dot: "bg-fail" };
    case "StageCascadeRefunded":
      return { text: `Stage ${L(a.stage)} refunded ${formatAmount(a.refund)} because stage ${L(a.cause)} failed`, dot: "bg-refund" };
    case "JobCancelled":
      return { text: `Kill-switch pulled, ${formatAmount(a.refund)} returned to the creator`, dot: "bg-refund" };
    case "JobSettled":
      return { text: `Job settled: ${formatAmount(a.released)} paid out, ${formatAmount(a.refunded)} refunded`, dot: "bg-fg" };
  }
}
