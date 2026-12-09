import { depsList, type Stage } from "@/lib/chainwork";
import { Pill, type Tone } from "./ui";

export function JobStatusPill({ status }: { status: number }) {
  if (status === 1) return <Pill tone="lock">Active</Pill>;
  if (status === 2) return <Pill tone="neutral">Settled</Pill>;
  if (status === 3) return <Pill tone="refund">Cancelled</Pill>;
  return <Pill tone="neutral">Unknown</Pill>;
}

export type StageView = {
  key: "waiting" | "ready" | "overdue" | "paid" | "expired" | "refunded" | "revoked";
  label: string;
  tone: Tone;
};

/** What a stage means to a person right now, combining on-chain status with the clock. */
export function stageView(stage: Stage, all: readonly Stage[], now: number, jobActive: boolean): StageView {
  switch (stage.status) {
    case 1:
      return { key: "paid", label: "Paid", tone: "paid" };
    case 2:
      return { key: "expired", label: "Timed out", tone: "fail" };
    case 3:
      return { key: "refunded", label: "Refunded", tone: "refund" };
    case 4:
      return { key: "revoked", label: "Revoked", tone: "neutral" };
  }
  if (!jobActive) return { key: "revoked", label: "Revoked", tone: "neutral" };
  if (now > stage.deadline) return { key: "overdue", label: "Overdue", tone: "fail" };
  const ready = depsList(stage.deps).every((d) => all[d]?.status === 1);
  return ready ? { key: "ready", label: "Ready for proof", tone: "ready" } : { key: "waiting", label: "Locked", tone: "lock" };
}
