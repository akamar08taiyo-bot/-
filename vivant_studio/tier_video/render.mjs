// scene.html を1コマずつ描いて動画（音なし）にする。CSSアニメは使わず renderAt(t) で状態を決めるので、並列に分割しても同じ絵になる。
//   node render.mjs --tl timeline.json --out video.mp4 [--workers 4] [--fps 30] [--scale 1]
//   node render.mjs --tl timeline.json --stills 1.5,20,40 --outdir dir   （確認用の静止画）
//   node render.mjs --tl timeline.json --check report.json             （全カードの文字はみ出し検査）
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright'); // 共通インストールのPlaywrightを使う
const here = path.dirname(url.fileURLToPath(import.meta.url));
const A = {}; for (let i = 2; i < process.argv.length; i += 2) A[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const tl = JSON.parse(fs.readFileSync(A.tl, 'utf8'));
const fps = +(A.fps || tl.fps || 30), scale = +(A.scale || 1), workers = +(A.workers || 4);
const W = tl.layout === 'port' ? 1080 : 1920, H = tl.layout === 'port' ? 1920 : 1080;
const sceneUrl = url.pathToFileURL(path.join(here, 'scene.html')).href;

// 後からCodex（ChatGPTログイン）で作った肖像画を assets/cards/<id>.png に置けば、自動でカードの絵に使う
function assets() {
  const dir = path.join(here, '..', 'assets', 'cards'), out = {};
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir)) { const m = f.match(/^([\w-]+)\.(png|jpe?g|webp)$/i); if (m) out[m[1]] = url.pathToFileURL(path.join(dir, f)).href; }
  return out;
}

async function openPage(browser) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: scale });
  page.on('pageerror', e => { console.error('PAGE ERROR', e.message); process.exitCode = 2; });
  await page.goto(sceneUrl);
  const fonts = await page.evaluate(([t, a]) => window.init(t, a), [tl, assets()]);
  if (!fonts.dela || !fonts.noto) throw new Error('フォントが読み込めませんでした: ' + JSON.stringify(fonts));
  return page;
}

async function renderChunk(i, f0, f1, out) {
  const browser = await chromium.launch();
  const page = await openPage(browser);
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(fps), out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg ' + c))));
  const t0 = Date.now();
  for (let f = f0; f < f1; f++) {
    await page.evaluate(t => window.renderAt(t), f / fps);
    const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if ((f - f0) % 300 === 0) console.log(`[w${i}] ${f - f0}/${f1 - f0} frames, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end(); await done; await browser.close();
}

async function main() {
  if (A.stills) {
    fs.mkdirSync(A.outdir, { recursive: true });
    const browser = await chromium.launch(); const page = await openPage(browser);
    for (const s of A.stills.split(',')) { const t = +s; await page.evaluate(x => window.renderAt(x), t); await page.screenshot({ path: path.join(A.outdir, `still_${t.toFixed(2)}.png`) }); }
    await browser.close(); return;
  }
  if (A.check) {
    const browser = await chromium.launch(); const page = await openPage(browser); const rep = [];
    for (const s of tl.segments) {
      const t = s.start + s.dur - 0.5; await page.evaluate(x => window.renderAt(x), t);
      const bad = await page.evaluate(() => window.layoutCheck());
      if (bad.length) rep.push({ type: s.type, id: s.id || s.tier || '', t, bad });
    }
    fs.writeFileSync(A.check, JSON.stringify(rep, null, 1)); console.log('layout issues:', rep.length);
    await browser.close(); return;
  }
  const total = Math.round(tl.duration * fps);
  const per = Math.ceil(total / workers), tmp = A.out + '.parts'; fs.mkdirSync(tmp, { recursive: true });
  const jobs = [], parts = [];
  for (let i = 0; i < workers; i++) {
    const f0 = i * per, f1 = Math.min(total, f0 + per); if (f0 >= f1) break;
    const p = path.join(tmp, `part${i}.mp4`); parts.push(p); jobs.push(renderChunk(i, f0, f1, p));
  }
  const t0 = Date.now(); await Promise.all(jobs);
  fs.writeFileSync(path.join(tmp, 'list.txt'), parts.map(p => `file '${path.resolve(p)}'`).join('\n'));
  await new Promise((res, rej) => spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'list.txt'), '-c', 'copy', A.out], { stdio: 'inherit' })
    .on('close', c => c === 0 ? res() : rej(new Error('concat ' + c))));
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`rendered ${total} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s -> ${A.out}`);
}
main().catch(e => { console.error(e); process.exit(1); });
