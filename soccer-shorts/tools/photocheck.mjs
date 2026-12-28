// how far every photo and clip of a film is enlarged on the page, before anything is drawn
//   node tools/photocheck.mjs <scene> [<scene> ...]          PHOTO=folder of the prepared pictures (default work/photo/set)
// x = pixels of the 1080 x 1920 page per pixel of the file.  A face enlarged more than about 1.35 times looks soft on a phone, more than 1.7 times it looks smeared: take a larger photo or show it smaller.
// A picture that is sharp to the single pixel bears more: look at it at 100 % on the page and write the size it bears into data/photos.json as "bears": 1.9.
// Clips move, so the eye forgives a little more: good up to 1.8, a fast cheering crowd up to 2.4 (measured against the piece that was cut out of the original); above that the footage looks old.   The program ends with code 1 when something is over the limit.
import { execFileSync } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), set = process.env.PHOTO || path.join(root, 'work/photo/set'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-')); let W = 1080, H = 1920, bad = 0;
const LIM = { ok: 1.35, look: 1.70, clipOk: 1.80, clip: 2.40 }, list = f => JSON.parse(fs.readFileSync(path.join(root, 'data', f), 'utf8')), PH = list('photos.json'), CL = list('clips.json');
const cropW = c => (!c?.crop ? 0 : Array.isArray(c.crop[0]) ? Math.min(...c.crop.map(k => k[3])) : c.crop[2]);
for (const scene of process.argv.slice(2)) {
  [W, H] = scene.endsWith('_full') ? [1920, 1080] : [1080, 1920];   // long versions are wide
  fs.writeFileSync(`${dir}/in.js`, `import S from '${root}/src/scenes/${scene}.js'; export { S };`);
  execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [`${dir}/in.js`, '--bundle', '--format=esm', '--platform=node', `--outfile=${dir}/${scene}.mjs`, '--log-level=error', '--loader:.json=json'], { cwd: root });
  const { S } = await import(`${dir}/${scene}.mjs`), val = (v, t, u) => (typeof v === 'function' ? v(t, u) : v); console.log(`\n${scene}   (film ${S.TL?.dur ?? S.shots[S.shots.length - 1].b} s)`);
  for (const [a, b, id, o = {}] of S.photos || []) {
    const m = JSON.parse(fs.readFileSync(`${set}/${id}.json`, 'utf8')), d = b - a, src = cropW(CL[id]) || m.w, bears = Math.max(LIM.look, PH[id]?.bears || 0); let lo = 1e9, hi = 0;
    for (let i = 0; i <= 20; i++) { const t = d * i / 20, u = i / 20; let x;
      if (m.clip) { const [, , w, h] = o.box || [0, 0, W, H]; x = Math.max(w / m.w, h / m.h) * (1 + (o.push ?? .04) * u) * (val(o.k, t, u) ?? 1) * (m.w / src); }
      else x = m.k * (val(o.k, t, u) ?? 1.2) * (1 + (o.push ?? .055) * u);
      lo = Math.min(lo, x); hi = Math.max(hi, x); }
    const v = m.clip ? (hi <= LIM.clip ? 'ok' : 'TOO MUCH') : hi <= LIM.ok ? 'ok' : hi > bears ? 'TOO MUCH' : PH[id]?.bears ? `ok (bears ${PH[id].bears})` : 'look at it at 100 %'; if (v === 'TOO MUCH') bad++;
    console.log(`${a.toFixed(2).padStart(7)} - ${b.toFixed(2).padStart(6)}  ${d.toFixed(2)} s  ${id.padEnd(12)} ${m.clip ? 'clip ' : 'photo'}  x ${lo.toFixed(2)} - ${hi.toFixed(2)}   ${v}`); }
}
fs.rmSync(dir, { recursive: true }); process.exitCode = bad ? 1 : 0;
