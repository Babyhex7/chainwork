// Records the app scenes against a running ChainWork app and a funded testnet wallet.
//   NETWORK=aevum|local APP_URL=http://localhost:3100 RECORDER_KEY=0x… node record.mjs [scene…]
// Scenes: S4 S5 S6 S6fan S1 S7. Every clip lands in out/raw/<name>.mp4 with a markers file.
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import {
  OUT, sleep, now, launch, installWallet, installOverlay, startRecording,
  humanClick, humanType, humanMove, zoomTo, unzoom,
} from "./lib.mjs";

const NETWORK = process.env.NETWORK ?? "local";
const BASE = process.env.APP_URL ?? "http://localhost:3100";
const KEY = process.env.RECORDER_KEY;
const EXPLORER = "https://explorer-test.qday.info";
if (!KEY) throw new Error("RECORDER_KEY is required");
const only = new Set(process.argv.slice(2));
const want = (s) => only.size === 0 || only.has(s);

// Job ids made during one run are kept so a single scene can be re-recorded later.
const STATE = `${OUT}raw/jobs-${NETWORK}.json`;
const jobs = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : {};
const save = () => writeFileSync(STATE, JSON.stringify(jobs, null, 1));

const TX_TIMEOUT = 180_000;

const { browser, context } = await launch({ width: 1920, height: 1080, scale: 4 / 3 });
const address = await installWallet(context, { key: KEY, network: NETWORK });
await installOverlay(context);
const page = await context.newPage();
page.setDefaultTimeout(TX_TIMEOUT);
console.log(`recorder ${address} on ${NETWORK}, app ${BASE}`);

// ---------- page helpers ----------

const nodes = () => page.locator(".grid-bg button[aria-pressed]");
const node = (i) => nodes().nth(i);
const scenarios = () => page.locator("aside").first();
const toast = (text) => page.locator("div.pointer-events-auto", { hasText: text }).last();

async function until(fn, timeout = TX_TIMEOUT, every = 250) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await fn().catch(() => false)) return;
    await sleep(every);
  }
  throw new Error(`timed out waiting: ${fn}`);
}

const nodeIs = (i, text) => until(async () => (await node(i).innerText()).includes(text));

async function open(path) {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function connect() {
  await open("/app");
  const btn = page.getByRole("button", { name: "Connect wallet" });
  const lock = page.getByRole("button", { name: /^(Lock .*tUSD8|Connect a wallet to lock)$/ });
  await lock.waitFor();
  await sleep(800); // the header mounts after hydration
  for (let i = 0; i < 5 && (await btn.isVisible().catch(() => false)); i++) {
    await btn.click();
    await sleep(1500);
  }
  await until(async () => !(await btn.isVisible()) && (await lockButton().count()) > 0, 30_000);
}

async function openJob(id) {
  await open(`/job/${id}`);
  await nodes().first().waitFor();
  await sleep(1200);
}

/** Smooth in-page scroll so the camera never jumps. */
async function scrollTo(locator, offset = 90, ms = 900) {
  const box = await locator.boundingBox();
  const y = await page.evaluate(([top, off]) => Math.max(0, scrollY + top - off), [box.y, offset]);
  await page.evaluate(([y, ms]) => new Promise((done) => {
    const from = scrollY, t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      scrollTo(0, from + (y - from) * e);
      k < 1 ? requestAnimationFrame(step) : done();
    };
    requestAnimationFrame(step);
  }), [y, ms]);
  await sleep(150);
}

const funds = () => page.locator("dl").first().locator("xpath=../..");
const blockedRow = () => page.locator("ol li").filter({ hasText: "Blocked:" }).first();

async function scrollTop(ms = 900) {
  await page.evaluate((ms) => new Promise((done) => {
    const from = scrollY, t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      scrollTo(0, from * (1 - e));
      k < 1 ? requestAnimationFrame(step) : done();
    };
    requestAnimationFrame(step);
  }), ms);
  await sleep(150);
}

/** The refusal, as the audit trail records it: "Blocked: … revert <Error>". */
async function showBlocked(hold) {
  await blockedRow().waitFor();
  await scrollTo(blockedRow(), 330, 900);
  await zoomTo(page, blockedRow(), { maxScale: 1.8, fill: 1 });
  await sleep(hold);
  await unzoom(page);
  await scrollTop(900);
}

const lockButton = () => page.getByRole("button", { name: /^Lock .*tUSD8$/ });

/** Agents listed and filled in; the wallet balance shown. Lock may still be disabled. */
async function composerReady() {
  await until(async () => {
    const vals = await page.locator('select[aria-label="Agent"]').evaluateAll((els) => els.map((e) => e.value));
    return vals.length >= 3 && vals.every((v) => v.startsWith("0x")) && (await lockButton().count()) > 0;
  });
  await sleep(500);
}

/** Fills the composer without the human cursor: used for jobs made off camera. */
async function createJob({ template = "pipeline", title, caps, deadlines }) {
  await open("/app");
  await composerReady();
  if (template === "fanout") {
    await page.getByRole("radio", { name: /Fan-out/ }).click();
    await composerReady();
  }
  if (title) await page.getByPlaceholder("What should the agents produce?").fill(title);
  for (let i = 0; i < caps.length; i++) {
    const L = "ABC"[i];
    await page.getByLabel(`Stage ${L} spend cap`).fill(caps[i]);
    await page.getByLabel(`Stage ${L} deadline`).selectOption(String(deadlines[i]));
  }
  await until(() => lockButton().isEnabled(), 30_000);
  await lockButton().click();
  await page.waitForURL(/\/job\/\d+/, { timeout: TX_TIMEOUT });
  const id = Number(page.url().match(/\/job\/(\d+)/)[1]);
  await nodes().first().waitFor();
  return id;
}

async function runStageOffCamera(i) {
  await node(i).click();
  const run = page.getByRole("button", { name: "Run agent" });
  await until(() => run.isEnabled());
  await run.click();
  await nodeIs(i, "Paid");
  await sleep(800);
}

// ---------- scenes ----------

const CAPS = ["0.30", "0.50", "0.20"];

async function prepFanout() {
  // B gets the shortest deadline so it has passed by the time the insert is recorded.
  const id = await createJob({ template: "fanout", title: "Vendor shortlist", caps: CAPS, deadlines: [600, 60, 900] });
  const at = now();
  await runStageOffCamera(0);
  jobs.fanout = { id, deadline: at + 60 + 30 };
  save();
  console.log(`fan-out job #${id} ready, B expires ~${new Date(jobs.fanout.deadline * 1000).toLocaleTimeString()}`);
}

async function recordS4() {
  await open("/app");
  await composerReady();
  // Caps are set before the camera rolls; on camera the split is pointed at, word by word.
  for (let i = 0; i < 3; i++) await page.getByLabel(`Stage ${"ABC"[i]} spend cap`).fill(CAPS[i]);
  await until(() => lockButton().isEnabled(), 30_000);
  await humanMove(page, 1000, 330, 10);
  await sleep(600);
  const rec = await startRecording(page, "S4");
  rec.mark("start");
  await humanMove(page, 760, 300, 1200);
  await sleep(1000);

  // One signature, one transaction: the footer.
  const footer = page.locator("div.grid.gap-5.border-t").first();
  await zoomTo(page, footer, { maxScale: 1.5, fill: 0.9 });
  rec.mark("permit");
  const prompts = page.getByText("1 signature, 1 transaction");
  const pb = await prompts.boundingBox();
  await humanMove(page, pb.x + pb.width / 2, pb.y - 30, 800);
  await sleep(2000);

  // The split, the agents, the deadlines.
  await unzoom(page);
  await zoomTo(page, page.locator(".divide-y").first(), { maxScale: 1.45, fill: 0.92 });
  rec.mark("rows");
  for (let i = 0; i < 3; i++) {
    const b = await page.getByLabel(`Stage ${"ABC"[i]} spend cap`).boundingBox();
    await humanMove(page, b.x + b.width * 0.35, b.y + b.height / 2, 650);
    rec.mark(`cap${i}`);
    await sleep(500);
  }
  const ag = await page.locator('select[aria-label="Agent"]').nth(1).boundingBox();
  await humanMove(page, ag.x + ag.width * 0.4, ag.y + ag.height / 2, 800);
  rec.mark("agents");
  await sleep(1000);
  const dl = await page.getByLabel("Stage B deadline").boundingBox();
  await humanMove(page, dl.x + dl.width * 0.4, dl.y + dl.height / 2, 700);
  rec.mark("deadline");
  await sleep(1000);

  // Lock.
  await unzoom(page);
  await zoomTo(page, footer, { maxScale: 1.35, fill: 0.9 });
  rec.mark("lock");
  await humanClick(page, lockButton());
  rec.mark("signing");
  await page.waitForURL(/\/job\/\d+/, { timeout: TX_TIMEOUT });
  await page.evaluate(() => window.__unzoom());
  await nodes().first().waitFor();
  rec.mark("job");
  await sleep(2200);
  rec.mark("settled");
  await sleep(600);
  await rec.stop();
  jobs.happy = Number(page.url().match(/\/job\/(\d+)/)[1]);
  save();
}

async function recordS5() {
  if (!page.url().includes(`/job/${jobs.happy}`)) await openJob(jobs.happy);
  await page.evaluate(() => window.scrollTo(0, 0));
  const rec = await startRecording(page, "S5");
  rec.mark("start");
  await sleep(700);
  await humanClick(page, scenarios().getByRole("button", { name: "Run", exact: true }).first());
  rec.mark("run");
  for (let i = 0; i < 3; i++) {
    await until(async () => /Working|Paid/.test(await node(i).innerText()), TX_TIMEOUT, 100);
    rec.mark(`work${i}`);
    await nodeIs(i, "Paid");
    rec.mark(`paid${i}`);
  }
  await sleep(1800);
  rec.mark("done");
  // The builder's stage: its proof, then the hash check against the chain.
  await humanClick(page, node(1));
  await sleep(600);
  const inspector = page.locator("div.rounded-2xl, div.rounded-xl").filter({ has: page.getByRole("button", { name: "Verify hash" }) }).last();
  await scrollTo(inspector, 70);
  await zoomTo(page, inspector, { maxScale: 1.4, fill: 0.92 });
  rec.mark("inspector");
  await humanClick(page, page.getByRole("button", { name: "Verify hash" }));
  await page.getByText("keccak256 matches on-chain proof").waitFor();
  rec.mark("verified");
  await sleep(2600);
  await rec.stop();
  await unzoom(page);
}

async function recordS6() {
  const id = await createJob({ title: "Quarterly pricing brief", caps: CAPS, deadlines: [600, 60, 900] });
  const deadline = now() + 60 + 30;
  await runStageOffCamera(0);
  jobs.timeout = id;
  save();
  await openJob(id);
  await node(1).click();
  await sleep(600);

  const rec = await startRecording(page, "S6");
  rec.mark("start");
  await sleep(800);

  // Over-cap: the builder signs for 0.75 against a 0.50 cap. Dry run.
  await humanClick(page, scenarios().getByRole("button", { name: "Try" }).first());
  rec.mark("overcap");
  await toast("Over-cap claim refused").waitFor();
  rec.mark("overcap_refused");
  await showBlocked(1800);
  rec.mark("overcap_out");

  // Skip the queue: the auditor claims before the builder is proven.
  await humanClick(page, scenarios().getByRole("button", { name: "Try" }).nth(1));
  rec.mark("skip");
  await toast("Out-of-order claim refused").waitFor();
  rec.mark("skip_refused");
  await showBlocked(1300);
  rec.mark("skip_out");

  // Timeout: the builder never answers. Wait out its deadline, then expire.
  await humanClick(page, scenarios().getByRole("button", { name: "Run", exact: true }).nth(1));
  rec.mark("timeout");
  await sleep(1200);
  await zoomTo(page, page.locator(".grid-bg").first(), { maxScale: 1.3, fill: 0.95 });
  rec.mark("waiting");
  await humanMove(page, 1180, 300, 900);
  await until(() => Promise.resolve(now() > deadline - 3), 300_000, 500);
  rec.mark("deadline");
  await nodeIs(1, "Timed out");
  rec.mark("expired");
  await sleep(700);
  await unzoom(page);
  await zoomTo(page, funds(), { maxScale: 1.6, fill: 0.95 });
  rec.mark("funds");
  await sleep(6500);
  await unzoom(page);
  rec.mark("end");
  await sleep(800);
  await rec.stop();
}

async function recordS6fan() {
  const { id, deadline } = jobs.fanout;
  const wait = deadline + 4 - now();
  if (wait > 0) {
    console.log(`  waiting ${wait.toFixed(0)}s for the fan-out deadline`);
    await sleep(wait * 1000);
  }
  await openJob(id);
  // Expire B off camera; the insert shows C, independent of B, still getting paid.
  await node(1).click();
  const expire = page.getByRole("button", { name: "Expire and refund" });
  await until(() => expire.isEnabled(), 60_000);
  await expire.click();
  await nodeIs(1, "Timed out");
  await node(2).click();
  await sleep(1500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await zoomTo(page, page.locator(".grid-bg").first(), { maxScale: 1.35, fill: 0.95 });

  const rec = await startRecording(page, "S6fan");
  rec.mark("start");
  await sleep(700);
  await page.getByRole("button", { name: "Run agent" }).click();
  rec.mark("run");
  await nodeIs(2, "Paid");
  rec.mark("paid");
  await sleep(3000);
  await rec.stop();
  await unzoom(page);
}

async function recordS1() {
  await openJob(jobs.timeout);
  await node(1).click();
  await sleep(500);
  await zoomTo(page, page.locator(".grid-bg").first(), { maxScale: 1.4, fill: 0.95 });
  await humanMove(page, 1300, 760, 10);
  const rec = await startRecording(page, "S1");
  rec.mark("start");
  await sleep(2000);
  await zoomTo(page, funds(), { maxScale: 1.7, fill: 0.95 });
  rec.mark("funds");
  await sleep(4200);
  await rec.stop();
  await unzoom(page);
}

async function recordS7() {
  // a) the audit trail of the happy-path job
  await openJob(jobs.happy);
  const trail = page.locator("h3", { hasText: "Audit trail" });
  await trail.waitFor();
  await until(async () => (await page.getByText(/· block \d+/).count()) >= 4, 60_000);
  let rec = await startRecording(page, "S7a");
  rec.mark("start");
  await sleep(600);
  await scrollTo(trail, 40, 1400);
  rec.mark("trail");
  await sleep(3600);
  await rec.stop();

  // b) one of its transactions on the explorer
  if (NETWORK === "aevum") {
    const href = await page.locator(`a[href^="${EXPLORER}/tx/"]`).first().getAttribute("href");
    await page.goto(href, { waitUntil: "networkidle" }).catch(() => {});
    await sleep(2500);
    rec = await startRecording(page, "S7b");
    rec.mark("start");
    await sleep(4500);
    await rec.stop();
  }

  // c) the registry, where only the escrow writes reputation
  await open("/app");
  const reg = page.locator("h3", { hasText: "Agent registry" });
  await reg.waitFor();
  await sleep(2500);
  const card = page.locator("aside > *").filter({ has: reg });
  rec = await startRecording(page, "S7c");
  rec.mark("start");
  await sleep(300);
  await scrollTo(card, 120, 600);
  await zoomTo(page, card, { maxScale: 2.1, fill: 0.9 });
  rec.mark("registry");
  await sleep(3800);
  await rec.stop();
  await unzoom(page);
}

// ---------- run ----------

try {
  await connect();
  if (want("S6fan") && !jobs.fanout) await prepFanout();
  if (want("S4")) await recordS4();
  if (want("S5")) await recordS5();
  if (want("S6")) await recordS6();
  if (want("S6fan")) await recordS6fan();
  if (want("S1")) await recordS1();
  if (want("S7")) await recordS7();
  console.log("done", jobs);
} catch (e) {
  await page.screenshot({ path: `${OUT}check/record-error.png` }).catch(() => {});
  throw e;
} finally {
  await browser.close();
}
