import vo from '../../data/vo.json';
import { COL } from '../engine/hud.js';
import { enCap } from '../engine/en.js';
import { clamp, lerp, sstep, ease } from '../engine/util.js';
export const GOLD = COL.gold;
export function timeline(TL) { const at = id => TL.vo.find(v => v[0] === id)[1]; return { at, end: id => at(id) + vo[id].d, ph: (id, k) => at(id) + vo[id].p[k][1] }; }
// the whole film as one ordered list:  [name, seconds, [voice id, seconds after the start of the shot], ...]
// -> X (film time at which every shot starts, X.end = length), TL ({dur, vo}) and shot(name, {...}) = that stretch of the film as a shot;  a sentence that would run into the next one stops the build
export function plan(list) {
  const X = {}, V = []; let t = 0; for (const [n, d, ...v] of list) { if (n in X || n === 'end') throw new Error(n === 'end' ? 'a shot cannot be called end (X.end is the length of the film)' : 'two shots are called ' + n); X[n] = +t.toFixed(3); for (const [id, o] of v) V.push([id, +(t + o).toFixed(3)]); t += d; } X.end = +t.toFixed(3);
  V.forEach(([id, a], i) => { if (!vo[id]) throw new Error('no recording of ' + id); const n = V[i + 1], e = a + vo[id].d; if (n && e > n[1] - .03) throw new Error(`${id} ends at ${e.toFixed(2)} but ${n[0]} starts at ${n[1]}`); if (!n && e > X.end) throw new Error(`${id} is longer than the film`); });
  const N = Object.keys(X); return { X, TL: { dur: X.end, vo: V }, shot: (n, o) => ({ a: X[n], b: X[N[N.indexOf(n) + 1]], ...o }) };
}
// captions for whatever line is being spoken;  skip: 'l16' = the whole line, 'r10#1' = its second page
export function captions(c, TL, skip = []) { const t = c.t; for (let i = 0; i < TL.vo.length; i++) { const [id, a] = TL.vo[i]; if (skip.includes(id)) continue; const V = vo[id], next = TL.vo[i + 1] ? TL.vo[i + 1][1] : TL.dur, end = Math.min(next - .04, a + V.d + .55); if (t < a - .05 || t > end) continue; const np = V.p[V.p.length - 1][0] + 1; for (let p = 0; p < np; p++) { if (skip.includes(id + '#' + p)) continue; const L = V.p.filter(q => q[0] === p), s = a + L[0][1], nx = V.p.find(q => q[0] === p + 1), e = nx ? a + nx[1] - .02 : end; if (t >= s - .03 && t < e) c.hud.caption(L.map(q => [a + q[1], q[2]]), t, e, { en: enCap(id, p) }); } } }
export function dim(film, v, keep = [], w = 1) { film.st.S.uCalm.value = lerp(1, v, w); for (const a of film.list) a.f.u.uDim.value = keep.includes(a.key) ? 1 : lerp(1, Math.min(1, v * 1.15 + .06), w); }
const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map(v => Math.pow(v, 2.2)); };
export function glow(a, k = 1, c = GOLD) { const [r, g, b] = rgb(c); a.f.u.uGlow.value.setRGB(r * k, g * k, b * k); }
export function shade(a, k, c = '#000000') { const [r, g, b] = rgb(c); a.f.u.uFlash.value.set(r, g, b, k); }
// number badges that pop one after another
export const pop = (t, t0, d = .22) => clamp((t - t0) / d);
export const headOf = (a, o = .30) => a.head(o);
// smooth camera path through timed keys: [[time, spec, ease?], ...]
export function camKeys(k, t, mix) { if (t <= k[0][0]) return k[0][1]; const n = k.length; if (t >= k[n - 1][0]) return k[n - 1][1]; let i = 0; while (t > k[i + 1][0]) i++; const u = (t - k[i][0]) / (k[i + 1][0] - k[i][0]); return mix(k[i][1], k[i + 1][1], (k[i + 1][2] || ease.io)(u)); }
// one flight through all keys without slowing down at any of them: [[time, {p, l, fov, up}], ...]
// a dive towards one man: the lens turns to him first and arrives later, so he never leaves the picture.  t = seconds since the start, d = length of the dive
export function dive(a, b, t, d, turn = .45) { const kp = ease.io5(t / d), kl = ease.io(t / (d * turn)), F = (q, r, k) => q.map((v, i) => lerp(v, r[i], k)), p = F(a.p, b.p, kp), D = Math.hypot(...a.l.map((v, i) => v - a.p[i])), E = Math.hypot(...b.l.map((v, i) => v - b.p[i])), da = a.l.map((v, i) => (v - a.p[i]) / D), to = b.l.map((v, i) => v - p[i]), T = Math.hypot(...to), dir = da.map((v, i) => lerp(v, to[i] / T, kl)), n = Math.hypot(...dir), R = lerp(D, T, kl); return { ...b, p, l: p.map((v, i) => v + dir[i] / n * R), fov: lerp(a.fov ?? 40, b.fov ?? 40, kp), up: lerp(a.up ?? 0, b.up ?? 0, kl), side: lerp(a.side || 0, b.side || 0, kl), roll: lerp(a.roll || 0, b.roll || 0, kp) }; }
export function camPath(k, t) { const n = k.length - 1, T = clamp(t, k[0][0], k[n][0]); let i = 0; while (i < n - 1 && T > k[i + 1][0]) i++; const [t0, A] = k[i], [t1, B] = k[i + 1], h = t1 - t0, u = (T - t0) / h, u2 = u * u, u3 = u2 * u; const v = (s, f) => typeof s[f] === 'number' ? [s[f]] : s[f]; const slope = (j, f, m) => { const a = k[Math.max(0, j - 1)], b = k[Math.min(n, j + 1)]; return (v(b[1], f)[m] - v(a[1], f)[m]) / (b[0] - a[0]); };
  const at = f => v(A, f).map((a, m) => (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * h * slope(i, f, m) + (3 * u2 - 2 * u3) * v(B, f)[m] + (u3 - u2) * h * slope(i + 1, f, m)); return { ...A, p: at('p'), l: at('l'), fov: at('fov')[0], up: at('up')[0] }; }
export function ballFx(c, o = {}) { const f = c.fx, B = c.film.ball; if (o.a === 0) return; f.glow(c.ball, { r: o.r ?? .34, px: o.px ?? 15, a: (o.a ?? 1) * .55, c: '#dfe9ff' }); if (o.streak !== 0) f.streak(t => B.v3(t), c.P, { len: o.len ?? .5, a: (o.a ?? 1) * .55, c: '#cfe0ff', w: .085, from: o.from }); }
