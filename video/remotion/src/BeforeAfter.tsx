import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont as loadGeist } from "@remotion/google-fonts/Geist";
import { loadFont as loadGeistMono } from "@remotion/google-fonts/GeistMono";

const { fontFamily: sans } = loadGeist("normal", { weights: ["400", "500", "600"], subsets: ["latin"] });
const { fontFamily: mono } = loadGeistMono("normal", { weights: ["400", "500"], subsets: ["latin"] });

// Same tokens as the app and the other scenes.
const C = {
  bg: "#09090b", surface: "#0f0f12", raised: "#16161a", line: "#232329", line2: "#2e2e36",
  fg: "#ececef", muted: "#9898a2", faint: "#63636d",
  paid: "#4ade80", refund: "#f5b544", fail: "#f87171", lock: "#a5b4fc",
};

export type BeforeAfterProps = {
  t: {
    today: number; pay: number; hand1: number; step: number; appr: number; hand2: number; whole: number; budget: number;
    then: number; prompt: number; move: number; all: number; cw: number; holds: number; share: number; end: number;
  };
};

const ease = Easing.bezier(0.2, 0.7, 0.2, 1);

/** 0 → 1 over `dur` seconds starting at `at`. */
function useClock() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = frame / fps;
  const p = (at: number, dur = 0.6) => interpolate(s, [at, at + dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  return { s, p };
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

// ---------- pieces ----------

function Grid() {
  return (
    <AbsoluteFill
      style={{
        backgroundImage:
          "linear-gradient(to right, rgb(255 255 255 / .03) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / .03) 1px, transparent 1px)",
        backgroundSize: "48px 48px",
        maskImage: "radial-gradient(ellipse at center, #000 40%, transparent 85%)",
      }}
    />
  );
}

type NodeProps = {
  x: number; y: number; w: number; h: number; show: number;
  border?: string; bg?: string; children: React.ReactNode; dim?: number;
};

function Node({ x, y, w, h, show, border = C.line2, bg = C.surface, children, dim = 1 }: NodeProps) {
  return (
    <div
      style={{
        position: "absolute", left: x - w / 2, top: y - h / 2, width: w, height: h,
        borderRadius: 16, border: `1.5px solid ${border}`, background: bg,
        opacity: show * dim, transform: `translateY(${(1 - show) * 14}px) scale(${0.96 + 0.04 * show})`,
        display: "flex", alignItems: "center", gap: 14, padding: "0 22px", boxSizing: "border-box",
      }}
    >
      {children}
    </div>
  );
}

function Badge({ children, color = C.fg }: { children: React.ReactNode; color?: string }) {
  return (
    <span style={{ display: "grid", placeItems: "center", width: 34, height: 34, borderRadius: 9, background: "rgb(255 255 255 / .06)", fontFamily: mono, fontSize: 17, color }}>
      {children}
    </span>
  );
}

function Chip({ x, y, show, color, children }: { x: number; y: number; show: number; color: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        position: "absolute", left: x, top: y, transform: `translate(-50%, -50%) scale(${0.8 + 0.2 * show})`, opacity: show,
        padding: "5px 12px", borderRadius: 999, fontSize: 16, fontFamily: mono, color,
        background: `color-mix(in srgb, ${color} 14%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 35%, transparent)`,
      }}
    >
      {children}
    </div>
  );
}

/** A straight or curved edge that draws itself from 0 to `k`. */
function Edge({ d, k, color = C.line2, width = 2, opacity = 1 }: { d: string; k: number; color?: string; width?: number; opacity?: number }) {
  const L = 2000;
  return (
    <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" opacity={k > 0 ? opacity : 0}
      strokeDasharray={L} strokeDashoffset={L * (1 - k)} />
  );
}

// ---------- scene ----------

export const BeforeAfter: React.FC<BeforeAfterProps> = ({ t }) => {
  const { s, p } = useClock();

  // Phases
  const todayIn = p(t.today - 0.35, 0.6);
  const row1In = p(t.pay - 0.3, 0.6);
  const row2In = p(t.hand2 - 0.3, 0.7);
  const morph = p(t.cw - 0.35, 0.9); // Today -> With ChainWork
  const row1Dim = mix(1, 0.28, p(t.hand2 - 0.25, 0.7)) * (1 - morph);

  // Row 1: You -> A -> B -> C, every hop needs your approval.
  const r1y = 360;
  const r1 = [260, 640, 1020, 1400];
  const r1Edges = [0, 1, 2].map((i) => p(t.pay - 0.1 + i * 0.5, 0.6));
  const approvals = [0, 1, 2].map((i) => p(t.step + 0.1 + i * 0.55, 0.45));
  const stuck = p(t.appr + 0.2, 0.5); // "you are the bottleneck"

  // Row 2 morphs into the ChainWork layout.
  const you = { x: mix(260, 230, morph), y: mix(700, 560, morph) };
  const agent = { x: mix(800, 690, morph), y: mix(700, 560, morph) };
  const tokenK = p(t.whole - 0.35, 1.1); // the whole 1.00 travels to the agent
  const danger = p(t.prompt - 0.1, 0.7) * (1 - morph);
  const drain = p(t.move, Math.max(0.5, t.all - t.move + 0.4)) * (1 - morph); // the 1.00 starts to leak

  // ChainWork stages
  const stages = [
    { L: "A", role: "Researcher", cap: 0.3, y: 330 },
    { L: "B", role: "Builder", cap: 0.5, y: 560 },
    { L: "C", role: "Auditor", cap: 0.2, y: 790 },
  ];
  const sx = 1270;
  const stageIn = stages.map((_, i) => p(t.cw + 0.45 + i * 0.18, 0.6));
  const branch = stages.map((_, i) => p(t.cw + 0.3 + i * 0.18, 0.7));
  const deps = [p(t.cw + 1.2, 0.5), p(t.cw + 1.4, 0.5)];
  const fill = stages.map((_, i) => p(t.holds - 0.1 + i * 0.12, 0.8));
  const rule = p(t.share + 0.1, 0.6);
  const pulse = Math.max(0, Math.sin(Math.min(1, Math.max(0, (s - t.share) / 0.6)) * Math.PI));

  const escrowBorder = morph > 0.5 ? C.lock : danger > 0 ? `color-mix(in srgb, ${C.fail} ${Math.round(danger * 60)}%, ${C.line2})` : C.line2;

  return (
    <AbsoluteFill style={{ background: C.bg, fontFamily: sans, color: C.fg }}>
      <Grid />
      {/* The stage: centred and a touch larger so it reads on a phone. */}
      <AbsoluteFill style={{ transform: "translate(175px, 0) scale(1.1)", transformOrigin: "50% 50%" }}>

      {/* Headline: Today -> With ChainWork */}
      <div style={{ position: "absolute", left: 160, top: 110, fontSize: 30, fontWeight: 500, letterSpacing: -0.3 }}>
        <span style={{ position: "absolute", whiteSpace: "nowrap", color: C.muted, opacity: todayIn * (1 - morph), transform: `translateY(${(1 - todayIn) * 12 - morph * 10}px)` }}>
          Today
        </span>
        <span style={{ position: "absolute", whiteSpace: "nowrap", opacity: morph, transform: `translateY(${(1 - morph) * 12}px)` }}>
          With ChainWork
        </span>
      </div>

      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {/* row 1 edges */}
        {[0, 1, 2].map((i) => (
          <Edge key={i} d={`M ${r1[i] + 95} ${r1y} L ${r1[i + 1] - 95} ${r1y}`} k={r1Edges[i]} opacity={row1In * row1Dim} />
        ))}
        {/* row 2 edge: you -> agent */}
        <Edge d={`M ${you.x + 95} ${you.y} L ${agent.x - 130} ${agent.y}`} k={row2In} color={morph > 0.5 ? C.lock : C.line2} opacity={0.9} />
        {/* ChainWork: escrow -> stages (allowances) */}
        {stages.map((st, i) => (
          <Edge
            key={st.L}
            d={`M ${agent.x + 130} ${agent.y} C ${agent.x + 290} ${agent.y}, ${sx - 330} ${st.y}, ${sx - 170} ${st.y}`}
            k={branch[i]} color={C.lock} width={2} opacity={0.55}
          />
        ))}
        {/* dependencies A -> B -> C */}
        {[0, 1].map((i) => (
          <Edge key={i} d={`M ${sx} ${stages[i].y + 62} L ${sx} ${stages[i + 1].y - 62}`} k={deps[i]} color={C.line2} width={2} />
        ))}
      </svg>

      {/* Row 1: pay every agent by hand */}
      {r1.map((x, i) => (
        <Node key={i} x={x} y={r1y} w={i === 0 ? 150 : 190} h={84} show={row1In} dim={row1Dim}>
          {i === 0 ? <span style={{ fontSize: 22, margin: "0 auto" }}>You</span> : (
            <>
              <Badge>{"ABC"[i - 1]}</Badge>
              <span style={{ fontSize: 20, color: C.muted }}>Agent</span>
            </>
          )}
        </Node>
      ))}
      {[0, 1, 2].map((i) => (
        <Chip key={i} x={(r1[i] + r1[i + 1]) / 2} y={r1y - 46} show={approvals[i] * row1Dim} color={C.refund}>
          approve
        </Chip>
      ))}
      <div style={{ position: "absolute", left: 160, top: r1y + 70, fontSize: 21, color: C.muted, opacity: p(t.hand1, 0.5) * row1Dim }}>
        Pay every agent by hand.
      </div>
      <div style={{ position: "absolute", left: 160, top: r1y + 108, fontSize: 21, color: C.refund, opacity: stuck * row1Dim }}>
        Every step waits for you. You are the bottleneck.
      </div>

      {/* Row 2: hand one agent the whole budget -> becomes the escrow */}
      <Node x={you.x} y={you.y} w={150} h={84} show={row2In}>
        <span style={{ fontSize: 22, margin: "0 auto" }}>You</span>
      </Node>
      <Node x={agent.x} y={agent.y} w={260} h={108} show={row2In} border={escrowBorder} bg={morph > 0.5 ? C.raised : C.surface}>
        <div style={{ position: "relative", width: "100%", height: "100%" }}>
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", gap: 14, opacity: Math.max(0, 1 - morph * 2.4) }}>
            <span style={{ fontSize: 21, color: C.muted }}>Agent</span>
            <span style={{ marginLeft: "auto", fontFamily: mono, fontSize: 34, opacity: tokenK >= 1 ? 1 : 0.15, color: danger > 0.5 ? C.fail : C.fg }}>
              {"1.00"}
            </span>
          </div>
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", justifyContent: "center", opacity: Math.min(1, Math.max(0, (morph - 0.5) * 2.4)) }}>
            <span style={{ fontSize: 15, fontFamily: mono, letterSpacing: 1.5, color: C.lock }}>ESCROW · LOCKED</span>
            <span style={{ fontFamily: mono, fontSize: 34, marginTop: 4 }}>1.00 <span style={{ fontSize: 18, color: C.muted }}>tUSD8</span></span>
          </div>
        </div>
      </Node>
      {/* the whole budget, travelling from you to one agent */}
      {tokenK > 0 && tokenK < 1 && (
        <div
          style={{
            position: "absolute", left: mix(you.x + 60, agent.x + 70, tokenK), top: you.y, transform: "translate(-50%, -50%)",
            fontFamily: mono, fontSize: 22, padding: "4px 10px", borderRadius: 8, background: C.raised, border: `1px solid ${C.line2}`,
          }}
        >
          1.00
        </div>
      )}
      <div style={{ position: "absolute", left: agent.x - 130, top: agent.y + 74, fontSize: 23, color: C.fail, opacity: danger, whiteSpace: "nowrap", transform: `translateY(${(1 - danger) * 8}px)` }}>
        Every prompt it reads can move all of it.
      </div>
      {/* outgoing arrows: where the whole budget can go */}
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          style={{
            position: "absolute", left: agent.x + 140 + i * 18, top: agent.y - 30 + i * 30, fontFamily: mono, fontSize: 20, color: C.fail,
            opacity: drain * (1 - morph) * (1 - i * 0.2), transform: `translateX(${drain * 24}px)`,
          }}
        >
          →
        </div>
      ))}

      {/* ChainWork stages: capped, timed, gated */}
      {stages.map((st, i) => (
        <Node key={st.L} x={sx} y={st.y} w={340} h={124} show={stageIn[i]} border={pulse > 0 ? `color-mix(in srgb, ${C.lock} ${Math.round(pulse * 55)}%, ${C.line2})` : C.line2}>
          <div style={{ width: "100%" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <Badge>{st.L}</Badge>
              <span style={{ fontSize: 21, fontWeight: 500 }}>{st.role}</span>
              <span style={{ marginLeft: "auto", fontFamily: mono, fontSize: 22, color: C.muted }}>cap <span style={{ color: C.fg }}>{st.cap.toFixed(2)}</span></span>
            </div>
            {/* share of the budget this agent can ever hold */}
            <div style={{ marginTop: 16, height: 8, borderRadius: 99, background: "rgb(255 255 255 / .05)", overflow: "hidden" }}>
              <div style={{ width: `${st.cap * 100 * fill[i]}%`, height: "100%", borderRadius: 99, background: C.lock, opacity: 0.85 }} />
            </div>
          </div>
        </Node>
      ))}
      {[0, 1].map((i) => (
        <div key={i} style={{ position: "absolute", left: sx + 16, top: (stages[i].y + stages[i + 1].y) / 2 - 12, fontFamily: mono, fontSize: 15, color: C.faint, opacity: deps[i] }}>
          waits for {stages[i].L}
        </div>
      ))}

      {/* The rule */}
      <div style={{ position: "absolute", left: 160, top: 860, opacity: rule, transform: `translateY(${(1 - rule) * 12}px)` }}>
        <p style={{ fontSize: 26, fontWeight: 500, margin: 0 }}>
          No agent holds more than its cap. <span style={{ color: C.paid }}>Paid only on proof.</span>
        </p>
        <p style={{ fontSize: 21, color: C.muted, margin: "10px 0 0" }}>
          If a stage stalls, <span style={{ color: C.refund }}>its branch comes back to you.</span>
        </p>
      </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
