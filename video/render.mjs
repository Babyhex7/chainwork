// Records the animated scenes (S2, S3, S7card, S8) and renders caption/label PNGs.
// Run: node render.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { launch, OUT, ROOT, sleep, startRecording } from "./lib.mjs";

export const LEAD = 0.4; // narration starts this long into every scene
const script = JSON.parse(readFileSync(`${ROOT}script.json`, "utf8"));
const vo = (id) => {
  try {
    return JSON.parse(readFileSync(`${OUT}vo/${id}.json`, "utf8"));
  } catch {
    return { duration: 0, words: [] };
  }
};

const { browser, context } = await launch();
const page = await context.newPage();

const only = process.argv.slice(2);
for (const id of ["S2", "S3", "S7card", "S8"].filter((x) => !only.length || only.includes(x))) {
  const v = vo(id);
  await page.addInitScript((T) => (window.T = T), { words: v.words, duration: v.duration, lead: LEAD });
  await page.goto(`file://${ROOT}scenes/${id}.html`);
  await page.evaluate(() => document.fonts.ready);
  await sleep(400);
  const length = await page.evaluate(() => window.SCENE_LENGTH);
  const rec = await startRecording(page, id);
  await page.evaluate(() => window.__go());
  await sleep(length * 1000);
  await rec.stop();
  console.log(`${id}: ${length.toFixed(1)}s`);
}

// Captions and labels as transparent 1920x1080 PNGs, laid over the footage in edit.py.
mkdirSync(`${OUT}captions`, { recursive: true });
const shot = async (file, params) => {
  await page.goto(`file://${ROOT}scenes/caption.html?${new URLSearchParams(params)}`);
  await page.evaluate(() => document.fonts.ready);
  await sleep(150);
  await page.screenshot({ path: `${OUT}captions/${file}`, omitBackground: true });
};
const index = {};
for (const s of script.scenes) {
  for (const [i, c] of s.captions.entries()) {
    const file = `${s.id}_${i}.png`;
    await shot(file, { text: c.text });
    (index[s.id] ??= []).push({ file, at: c.at });
  }
}
await shot("label_wait.png", { text: "wait cut", kind: "label" });
for (let n = 2; n <= 24; n++) await shot(`label_${n}x.png`, { text: `${n}× speed`, kind: "label" });
writeFileSync(`${OUT}captions/index.json`, JSON.stringify(index, null, 1));
console.log("captions:", Object.values(index).flat().length);

await browser.close();
