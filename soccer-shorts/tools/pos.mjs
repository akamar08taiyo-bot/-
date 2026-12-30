// where everybody is (metres on the pitch) and how fast (m/s):  node tools/pos.mjs <scene> maeda,gk 12.9 13.7 .1
import { execFileSync } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path';
const [, , n, names, a, b, d = '.1'] = process.argv, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pos-'));
execFileSync('node_modules/.bin/esbuild', [`src/scenes/${n}.js`, '--bundle', '--format=esm', '--platform=node', `--outfile=${dir}/s.mjs`, '--log-level=error', '--loader:.json=json']);
const S = (await import(`${dir}/s.mjs`)).default, L = names.split(',');
const at = (T, t) => { const f = Math.min(T.x.length - 1.001, Math.max(0, (t - T.t0) / T.dt)), i = Math.floor(f), u = f - i; return [T.x[i] + (T.x[i + 1] - T.x[i]) * u, T.y[i] + (T.y[i + 1] - T.y[i]) * u]; };
console.log('t'.padStart(7) + L.map(k => k.padStart(20)).join(''));
for (let t = +a; t <= +b + 1e-6; t += +d) console.log(t.toFixed(2).padStart(7) + L.map(k => { const T = S.tracks[k]; if (!T) return '-'.padStart(20); const p = at(T, t), q = at(T, t + .1), r = at(T, t - .1); return `${p[0].toFixed(1)},${p[1].toFixed(1)}  ${(Math.hypot(q[0] - r[0], q[1] - r[1]) / .2).toFixed(1)}`.padStart(20); }).join(''));
fs.rmSync(dir, { recursive: true });
