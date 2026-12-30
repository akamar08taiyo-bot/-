// where the men, the ball and the goal lie in the picture of a flying camera, before anything is drawn
//   node tools/fly.mjs <scene> <path.json> t0 t1 dt name,name,...
//   path.json: {"keys": [[play second, {"p":[x,y,z],"l":[x,y,z],"fov":46}], ...], "ball": [[t,x,y,z,lob?], ...]}   (lob 1 = thrown in an arc since the entry before)
// printed: picture position in px of a 1080 x 1920 page (head of a man, 1.75 m) and his height in px;  * = inside the picture
import { execFileSync } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const [scene, file, a, b, dt, names = ''] = process.argv.slice(2), root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fly-'));
fs.writeFileSync(`${dir}/in.js`, `import S from '${root}/src/scenes/${scene}.js'; import { camPath } from '${root}/src/scenes/common.js'; export { S, camPath };`);
execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [`${dir}/in.js`, '--bundle', '--format=esm', '--platform=node', `--outfile=${dir}/s.mjs`, '--log-level=error', '--loader:.json=json'], { cwd: root });
const { S, camPath } = await import(`${dir}/s.mjs`), { keys, ball = [] } = JSON.parse(fs.readFileSync(file, 'utf8')), PATH = keys.map(([t, k]) => [t, { up: 0, ...k }]), L = names.split(',').filter(k => S.tracks[k]);
const at = (T, t) => { const f = Math.min(T.x.length - 1.001, Math.max(0, (t - T.t0) / T.dt)), i = Math.floor(f), u = f - i; return [T.x[i] + (T.x[i + 1] - T.x[i]) * u, T.y[i] + (T.y[i + 1] - T.y[i]) * u]; };
const ballAt = t => { let i = 0; while (i < ball.length - 1 && t > ball[i + 1][0]) i++; const p = ball[i], q = ball[i + 1]; if (!p) return null; if (!q || t < p[0]) return p.slice(1, 4); const d = q[0] - p[0], u = (t - p[0]) / d; return [1, 2, 3].map(k => p[k] + (q[k] - p[k]) * u + (k === 3 && q[4] ? 4.9 * d * d * u * (1 - u) : 0)); };
const sub = (p, q) => p.map((v, i) => v - q[i]), dot = (p, q) => p.reduce((s, v, i) => s + v * q[i], 0), cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], unit = p => { const n = Math.hypot(...p); return p.map(v => v / n); };
console.log('t'.padStart(6), 'm/s'.padStart(5), 'ball'.padStart(11), ...L.map(k => k.slice(0, 9).padStart(15)), 'left post'.padStart(11), 'right post'.padStart(11)); let old;
for (let t = +a; t <= +b + 1e-6; t += +dt) { const c = camPath(PATH, t), f = unit(sub(c.l, c.p)), r = unit(cross(f, [0, 0, 1])), u = cross(r, f), T = Math.tan(c.fov * Math.PI / 360);
  const px = p => { const d = sub(p, c.p), z = dot(d, f); return z < .3 ? null : [540 + 540 * dot(d, r) / z / (T * 9 / 16), 960 - 960 * dot(d, u) / z / T]; }, s = p => { const q = p && px(p); return q ? `${q[0] > 0 && q[0] < 1080 && q[1] > 0 && q[1] < 1920 ? '*' : ''}${q[0].toFixed(0)},${q[1].toFixed(0)}` : '-'; };
  const side = c.l[0] < c.p[0] || c.l[0] < 0 ? -52.5 : 52.5, man = k => { const [x, y] = at(S.tracks[k], t), h = px([x, y, 1.75]), g = px([x, y, 0]); return h && g ? `${s([x, y, 1.75])}/${(g[1] - h[1]).toFixed(0)}` : '-'; };
  console.log(t.toFixed(2).padStart(6), (old ? Math.hypot(...sub(c.p, old)) / +dt : 0).toFixed(1).padStart(5), s(ballAt(t)).padStart(11), ...L.map(k => man(k).padStart(15)), s([side, -3.66, 0]).padStart(11), s([side, 3.66, 0]).padStart(11)); old = c.p; }
fs.rmSync(dir, { recursive: true });
