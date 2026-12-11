// Word timings from the S2 narration -> clip-relative times for the BeforeAfter composition.
//   node props.mjs  -> ../out/remotion/props.json
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

export const LEAD = 0.4; // narration offset inside every scene (render.mjs, edit.py)
export const CUT = 16.1; // scene time where S2's animated cards hand over to this clip
const TAIL = 1.8;

const vo = JSON.parse(readFileSync(new URL("../out/vo/S2.json", import.meta.url)));
const norm = (w) => w.replace(/\W/g, "").toLowerCase();
const at = (word, n = 1) => {
  const hits = vo.words.filter((w) => norm(w.w) === norm(word));
  if (hits.length < n) throw new Error(`S2: "${word}" #${n} not found`);
  return +(hits[n - 1].t + LEAD - CUT).toFixed(3);
};
const t = {
  today: at("Today"), pay: at("pay"), hand1: at("hand", 1), step: at("step"), appr: at("approval"),
  hand2: at("hand", 2), whole: at("whole"), budget: at("budget"), then: at("Then"), prompt: at("prompt", 2),
  move: at("move"), all: at("all"), cw: at("ChainWork"), holds: at("holds"), share: at("share"),
  end: +(vo.duration + LEAD + TAIL - CUT).toFixed(3),
};
mkdirSync(new URL("../out/remotion/", import.meta.url), { recursive: true });
writeFileSync(new URL("../out/remotion/props.json", import.meta.url), JSON.stringify({ t }, null, 1));
console.log(t);
