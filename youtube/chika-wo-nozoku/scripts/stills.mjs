/**
 * 確認用：指定した秒のコマをまとめて描き、1 枚の一覧（コンタクトシート）にする。
 * 使い方: node scripts/stills.mjs <出力フォルダ> <秒,秒,秒…> [縮尺=0.5] [列数=4]
 *   例）  node scripts/stills.mjs out/c1 70,78,84,96 0.5 4
 *   COMP=Ura01 node scripts/stills.mjs …   描く動画（コンポジション）を選ぶ。既定は Ep001
 *   REUSE_BUNDLE=1 …                       前回の組み立て結果を使い回す（ソースを変えていないときだけ）
 * まとめて 1 回だけ組み立てる（バンドルする）ので、1 コマずつ描くより速い。
 */
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition, openBrowser } from "@remotion/renderer";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [outDir = "out/stills", list = "0", scaleArg = "0.5", colsArg = "4"] = process.argv.slice(2);
const times = list.split(",").map(Number);
const scale = Number(scaleArg);
const cols = Number(colsArg);
const compId = process.env.COMP ?? "Ep001";

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const preinstalled = "/opt/pw-browsers/chromium_headless_shell";
const browserExecutable = process.env.REMOTION_BROWSER ?? (fs.existsSync(preinstalled) ? preinstalled : undefined);
const gl = process.env.REMOTION_GL ?? (process.platform === "linux" ? "swangle" : undefined);
const chromiumOptions = gl ? { gl } : {};

const cache = "out/.bundle";
const serveUrl = process.env.REUSE_BUNDLE && fs.existsSync(path.join(cache, "index.html")) ? cache : await bundle({ entryPoint: path.resolve("src/index.ts"), rspack: true, outDir: path.resolve(cache) });
const browser = await openBrowser("chrome", { browserExecutable, chromiumOptions });
const composition = await selectComposition({ serveUrl, id: compId, puppeteerInstance: browser, browserExecutable, chromiumOptions });

const files = [];
let next = 0;
async function worker() {
  while (next < times.length) {
    const i = next++;
    const t = times[i];
    const out = path.join(outDir, `f${String(i).padStart(3, "0")}_${t.toFixed(1)}.jpg`);
    await renderStill({ composition, serveUrl, output: out, frame: Math.min(composition.durationInFrames - 1, Math.round(t * composition.fps)), scale, imageFormat: "jpeg", jpegQuality: 82, puppeteerInstance: browser, browserExecutable, chromiumOptions, logLevel: "error" });
    files[i] = out;
  }
}
await Promise.all(Array.from({ length: Number(process.env.STILL_WORKERS ?? 3) }, worker));
await browser.close({ silent: true });

const rows = Math.ceil(times.length / cols);
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-pattern_type", "glob", "-i", path.join(outDir, "f*.jpg"), "-vf", `tile=${cols}x${rows}:padding=4`, "-frames:v", "1", "-q:v", "3", path.join(outDir, "sheet.jpg")]);
console.log(`${times.length} コマ -> ${path.join(outDir, "sheet.jpg")}`);
