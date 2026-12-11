// Shared recording helpers: browser, wallet, screencast, cursor and zoom overlays.
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright-core";
import { createWalletClient, defineChain, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";

export const ROOT = new URL(".", import.meta.url).pathname;
export const OUT = `${ROOT}out/`;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const now = () => Date.now() / 1000;

export const NETWORKS = {
  aevum: {
    rpc: "https://rpc-test.qday.info",
    chain: defineChain({
      id: 44005,
      name: "QDay Aevum Testnet",
      nativeCurrency: { name: "tQDAY", symbol: "tQDAY", decimals: 18 },
      rpcUrls: { default: { http: ["https://rpc-test.qday.info"] } },
    }),
  },
  local: {
    rpc: "http://127.0.0.1:8545",
    chain: defineChain({
      id: 31337,
      name: "Anvil",
      nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
      rpcUrls: { default: { http: ["http://127.0.0.1:8545"] } },
    }),
  },
};

export async function launch({ width = 1920, height = 1080, scale = 1 } = {}) {
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--hide-scrollbars", "--force-color-profile=srgb"] });
  // Recorded at 1920x1080 device pixels. For the app, a 1440x810 viewport at 4/3 scale
  // makes the UI read like a 133% zoom: large enough to read on a phone.
  const context = await browser.newContext({
    viewport: { width: Math.round(width / scale), height: Math.round(height / scale) },
    deviceScaleFactor: scale,
    colorScheme: "dark",
    reducedMotion: "no-preference",
  });
  return { browser, context };
}

/**
 * An injected EIP-1193 wallet. The page only sees a provider; signing happens here, in Node,
 * with a testnet-only key. Reads go straight to the chain's RPC.
 */
export async function installWallet(context, { key, network }) {
  const net = NETWORKS[network];
  const account = privateKeyToAccount(key);
  const wallet = createWalletClient({ account, chain: net.chain, transport: http(net.rpc) });
  let id = 1;

  const rpc = async (method, params) => {
    const res = await fetch(net.rpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: id++, method, params }),
    });
    const body = await res.json();
    if (body.error) return { __error: body.error };
    return body.result;
  };

  await context.exposeFunction("__wallet", async (method, params) => {
    try {
      switch (method) {
        case "eth_requestAccounts":
        case "eth_accounts":
          return [account.address];
        case "wallet_switchEthereumChain":
        case "wallet_addEthereumChain":
          return null;
        case "wallet_requestPermissions":
        case "wallet_getPermissions":
          return [{ parentCapability: "eth_accounts" }];
        case "eth_sendTransaction": {
          const tx = params[0];
          return await wallet.sendTransaction({
            to: tx.to,
            data: tx.data,
            value: tx.value ? BigInt(tx.value) : undefined,
            gas: tx.gas ? BigInt(tx.gas) : undefined,
          });
        }
        case "eth_signTypedData_v4": {
          const typed = typeof params[1] === "string" ? JSON.parse(params[1]) : params[1];
          const { EIP712Domain, ...types } = typed.types;
          return await account.signTypedData({ domain: typed.domain, types, primaryType: typed.primaryType, message: typed.message });
        }
        case "personal_sign":
          return await account.signMessage({ message: { raw: params[0] } });
        default:
          return await rpc(method, params);
      }
    } catch (e) {
      return { __error: { code: -32000, message: e.shortMessage ?? e.message, data: e.data } };
    }
  });

  await context.addInitScript(() => {
    window.ethereum = {
      isMetaMask: true,
      request: async ({ method, params }) => {
        const r = await window.__wallet(method, params ?? []);
        if (r && r.__error) {
          const e = new Error(r.__error.message);
          e.code = r.__error.code;
          e.data = r.__error.data;
          throw e;
        }
        return r;
      },
      on() {},
      removeListener() {},
    };
  });
  return account.address;
}

/** Cursor dot, click ring and smooth zoom, drawn inside the page so text stays sharp. */
export async function installOverlay(context) {
  await context.addInitScript(() => {
    const css = `
      #__cursor{position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;
        background:rgba(236,236,239,.92);box-shadow:0 0 0 1.5px rgba(9,9,11,.85),0 2px 10px rgba(0,0,0,.5);
        pointer-events:none;z-index:2147483647;transition:transform .08s ease-out, opacity .3s;opacity:0}
      #__cursor.down{transform:scale(.78)}
      .__ring{position:fixed;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:2px solid #ececef;
        pointer-events:none;z-index:2147483646;animation:__ring .55s ease-out forwards}
      @keyframes __ring{from{transform:scale(1);opacity:.9}to{transform:scale(3.2);opacity:0}}
      body{transition:transform .8s cubic-bezier(.2,.7,.2,1);transform-origin:0 0}
      html{background:#09090b}`;
    const boot = () => {
      if (document.getElementById("__cursor")) return;
      const style = document.createElement("style");
      style.textContent = css;
      document.documentElement.appendChild(style);
      const c = document.createElement("div");
      c.id = "__cursor";
      document.documentElement.appendChild(c);
      document.addEventListener("mousemove", (e) => {
        c.style.left = e.clientX + "px";
        c.style.top = e.clientY + "px";
        c.style.opacity = "1";
      }, true);
      document.addEventListener("mousedown", (e) => {
        c.classList.add("down");
        const r = document.createElement("div");
        r.className = "__ring";
        r.style.left = e.clientX + "px";
        r.style.top = e.clientY + "px";
        document.documentElement.appendChild(r);
        setTimeout(() => r.remove(), 600);
      }, true);
      document.addEventListener("mouseup", () => c.classList.remove("down"), true);
    };
    // Zoom so that `rect` (viewport coordinates, unzoomed) fills about `fill` of the screen.
    window.__zoom = (rect, maxScale = 1.6, fill = 0.8) => {
      const vw = innerWidth, vh = innerHeight;
      const s = Math.max(1, Math.min(maxScale, (vw * fill) / rect.width, (vh * fill) / rect.height));
      // Document coordinates of the target's centre. Body scales from its top-left (0,0).
      const cx = rect.x + rect.width / 2 + scrollX, cy = rect.y + rect.height / 2 + scrollY;
      const W = document.documentElement.scrollWidth, H = document.documentElement.scrollHeight;
      const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
      // Put the target in the middle of the viewport, but never show past the page edges.
      const tx = clamp(scrollX + vw / 2 - cx * s, scrollX + vw - W * s, scrollX);
      const ty = clamp(scrollY + vh / 2 - cy * s, scrollY + vh - H * s, scrollY);
      return `translate(${tx}px, ${ty}px) scale(${s})`;
    };
    // Measures `el` in the unzoomed layout, then eases from the current zoom to the new one.
    window.__zoomEl = (el, maxScale, fill) => {
      const b = document.body, prev = b.style.transform;
      b.style.transition = "none";
      b.style.transform = "";
      const next = window.__zoom(el.getBoundingClientRect(), maxScale, fill);
      b.style.transform = prev;
      void b.offsetHeight;
      b.style.transition = "";
      b.style.transformOrigin = "0 0";
      b.style.transform = next;
    };
    window.__unzoom = () => (document.body.style.transform = "");
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
  });
}

/** Zoom onto an element (measured unzoomed). */
export async function zoomTo(page, locator, { maxScale = 1.6, fill = 0.8, hold = 0 } = {}) {
  await locator.evaluate((el, [m, f]) => window.__zoomEl(el, m, f), [maxScale, fill]);
  await sleep(850 + hold);
}

export async function unzoom(page, hold = 0) {
  await page.evaluate(() => window.__unzoom());
  await sleep(850 + hold);
}

let cursor = { x: 960, y: 700 };

/** Moves like a hand: eased path, a short settle, then the click. */
export async function humanMove(page, x, y, ms = 650) {
  const steps = Math.max(12, Math.round(ms / 16));
  const from = { ...cursor };
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    await page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e);
    await sleep(ms / steps);
  }
  cursor = { x, y };
}

export async function humanClick(page, locator, { settle = 220, ms = 650 } = {}) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await humanMove(page, x, y, ms);
  await sleep(settle);
  await page.mouse.down();
  await sleep(90);
  await page.mouse.up();
}

export async function humanType(page, locator, text) {
  await humanClick(page, locator);
  await page.keyboard.press("Meta+A");
  await sleep(120);
  for (const ch of text) {
    await page.keyboard.type(ch);
    await sleep(70 + Math.random() * 60);
  }
}

/**
 * Records the page through Chrome's screencast (full-quality JPEG frames, timestamped), then
 * turns the frames into a constant-30fps H.264 clip. Returns { stop, mark }.
 */
export async function startRecording(page, name) {
  const dir = `${OUT}frames/${name}/`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  const markers = {};
  let t0;
  let n = 0;

  cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
    const file = `${dir}${String(n++).padStart(6, "0")}.jpg`;
    writeFileSync(file, Buffer.from(data, "base64"));
    frames.push({ file, t: metadata.timestamp });
    t0 ??= metadata.timestamp;
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  const wall0 = now();
  // nudge a repaint so the first frame arrives immediately
  await page.evaluate(() => document.body.offsetHeight);

  return {
    mark(label) {
      markers[label] = now() - wall0;
      console.log(`  [${name}] ${label} @ ${markers[label].toFixed(1)}s`);
    },
    async stop() {
      const end = now();
      await cdp.send("Page.stopScreencast").catch(() => {});
      await sleep(200);
      // Screencast timestamps and wall clock share the epoch; align on the first frame.
      const base = frames[0]?.t ?? wall0;
      // When the first frame comes late, the clip starts there: it must also end at `end`.
      const lag = base - wall0 > 0 && base - wall0 < 5 ? base - wall0 : 0;
      const lines = [];
      frames.forEach((f, i) => {
        const next = i + 1 < frames.length ? frames[i + 1].t : base + (end - wall0) - lag;
        lines.push(`file '${f.file}'`, `duration ${Math.max(0.001, next - f.t).toFixed(4)}`);
      });
      lines.push(`file '${frames.at(-1).file}'`);
      writeFileSync(`${dir}list.txt`, lines.join("\n"));
      const out = `${OUT}raw/${name}.mp4`;
      mkdirSync(`${OUT}raw`, { recursive: true });
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", `${dir}list.txt`,
        "-vf", "scale=1920:1080:flags=lanczos,fps=30,format=yuv420p", "-c:v", "libx264", "-crf", "14", "-preset", "medium", out]);
      // markers are wall-clock offsets; shift by the gap between recording start and first frame
      const shift = base - wall0 > 0 && base - wall0 < 5 ? base - wall0 : 0;
      const shifted = Object.fromEntries(Object.entries(markers).map(([k, v]) => [k, Math.max(0, v - shift)]));
      shifted.__duration = end - wall0 - shift;
      writeFileSync(`${OUT}raw/${name}.json`, JSON.stringify(shifted, null, 1));
      rmSync(dir, { recursive: true, force: true });
      console.log(`  [${name}] saved ${shifted.__duration.toFixed(1)}s, ${frames.length} frames`);
      return shifted;
    },
  };
}
