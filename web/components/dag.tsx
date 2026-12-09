"use client";

import { depsList, layoutDag, STAGE_LETTERS, type AgentInfo, type Stage } from "@/lib/chainwork";
import { formatAmount, formatDuration, shortAddress, shortHash } from "@/lib/format";
import { stageView, type StageView } from "./status";
import { Pill } from "./ui";

const NODE_W = 212;
const NODE_H = 128;
const GAP_X = 56;
const GAP_Y = 20;

type Props = {
  stages: readonly Stage[];
  agents: Map<string, AgentInfo>;
  now: number;
  jobActive: boolean;
  selected: number;
  busyStage?: number;
  onSelect: (i: number) => void;
};

export function Dag({ stages, agents, now, jobActive, selected, busyStage, onSelect }: Props) {
  const { columns } = layoutDag(stages);
  const tallest = Math.max(...columns.map((c) => c.length));
  const height = tallest * NODE_H + (tallest - 1) * GAP_Y;
  const width = columns.length * NODE_W + (columns.length - 1) * GAP_X;

  const pos: { x: number; y: number }[] = [];
  columns.forEach((col, c) => {
    const colHeight = col.length * NODE_H + (col.length - 1) * GAP_Y;
    const top = (height - colHeight) / 2;
    col.forEach((i, r) => (pos[i] = { x: c * (NODE_W + GAP_X), y: top + r * (NODE_H + GAP_Y) }));
  });

  const views = stages.map((s) => stageView(s, stages, now, jobActive));

  return (
    <div className="overflow-x-auto">
      <div className="relative mx-auto" style={{ width, height }}>
        <svg className="absolute inset-0 overflow-visible" width={width} height={height} aria-hidden>
          {stages.flatMap((s, i) =>
            depsList(s.deps).map((d) => {
              const a = pos[d];
              const b = pos[i];
              const x1 = a.x + NODE_W;
              const y1 = a.y + NODE_H / 2;
              const x2 = b.x;
              const y2 = b.y + NODE_H / 2;
              const mx = (x1 + x2) / 2;
              return (
                <path
                  key={`${d}-${i}`}
                  d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`}
                  fill="none"
                  strokeWidth={1.5}
                  {...edgeStyle(views[d], views[i])}
                />
              );
            }),
          )}
        </svg>
        {stages.map((s, i) => (
          <Node
            key={i}
            index={i}
            stage={s}
            view={views[i]}
            agent={agents.get(s.agent.toLowerCase())}
            now={now}
            selected={selected === i}
            busy={busyStage === i}
            onClick={() => onSelect(i)}
            style={{ left: pos[i].x, top: pos[i].y, width: NODE_W, height: NODE_H }}
          />
        ))}
      </div>
    </div>
  );
}

function edgeStyle(from: StageView, to: StageView): { stroke: string; className?: string; strokeDasharray?: string } {
  if (from.key === "paid" && to.key === "paid") return { stroke: "rgb(74 222 128 / 0.55)" };
  if (from.key === "paid" && (to.key === "ready" || to.key === "overdue")) return { stroke: "rgb(236 236 239 / 0.7)", className: "edge-flow" };
  if (from.key === "expired" || to.key === "refunded") return { stroke: "rgb(245 181 68 / 0.45)", strokeDasharray: "3 5" };
  if (to.key === "revoked") return { stroke: "rgb(255 255 255 / 0.12)", strokeDasharray: "3 5" };
  return { stroke: "#2e2e36" };
}

function Node({
  index,
  stage,
  view,
  agent,
  now,
  selected,
  busy,
  onClick,
  style,
}: {
  index: number;
  stage: Stage;
  view: StageView;
  agent?: AgentInfo;
  now: number;
  selected: boolean;
  busy: boolean;
  onClick: () => void;
  style: React.CSSProperties;
}) {
  const open = view.key === "ready" || view.key === "waiting";
  const settled = stage.status === 1;
  return (
    <button
      onClick={onClick}
      style={style}
      aria-pressed={selected}
      className={`absolute flex flex-col rounded-xl border p-3.5 text-left transition-colors ${
        selected ? "border-fg/50 bg-raised" : "border-line-strong bg-surface hover:border-[#3a3a44] hover:bg-raised"
      } ${busy ? "pulse" : ""}`}
    >
      <div className="flex w-full items-center gap-2">
        <span className="grid size-6 place-items-center rounded-md bg-white/5 font-mono text-xs">{STAGE_LETTERS[index]}</span>
        <span className="truncate text-[13.5px] font-medium">{agent?.role ?? "Agent"}</span>
        <span className="num ml-auto font-mono text-[11.5px] text-muted">
          {settled ? formatAmount(stage.paid) : formatAmount(stage.cap)}
        </span>
      </div>
      <div className="mt-2.5">
        <Pill tone={view.tone}>{busy ? "Working…" : view.label}</Pill>
      </div>
      <div className="mt-auto flex w-full items-end justify-between gap-2 font-mono text-[11px]">
        <span className="truncate text-faint">
          {settled ? shortHash(stage.proofHash) : shortAddress(stage.agent)}
        </span>
        {open && (
          <span className={`num shrink-0 ${stage.deadline - now < 60 ? "text-fail" : "text-muted"}`}>
            {formatDuration(stage.deadline - now)}
          </span>
        )}
      </div>
    </button>
  );
}
