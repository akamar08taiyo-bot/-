import vo from '../../data/vo.json';
import { COL } from '../engine/hud.js';
import { enCap } from '../engine/en.js';
import { clamp, lerp, sstep, ease } from '../engine/util.js';
export const GOLD = COL.gold;
export function timeline(TL) { const at = id => TL.vo.find(v => v[0] === id)[1]; return { at, end: id => at(id) + vo[id].d, ph: (id, k) => at(id) + vo[id].p[k][1] }; }
// captions for whatever line is being spoken
export function captions(c, TL, skip = []) { const t = c.t; for (let i = 0; i < TL.vo.length; i++) { const [id, a] = TL.vo[i]; if (skip.includes(id)) continue; const V = vo[id], next = TL.vo[i + 1] ? TL.vo[i + 1][1] : TL.dur, end = Math.min(next - .04, a + V.d + .55); if (t < a - .05 || t > end) continue; const np = V.p[V.p.length - 1][0] + 1; for (let p = 0; p < np; p++) { const L = V.p.filter(q => q[0] === p), s = a + L[0][1], nx = V.p.find(q => q[0] === p + 1), e = nx ? a + nx[1] - .02 : end; if (t >= s - .03 && t < e) c.hud.caption(L.map(q => [a + q[1], q[2]]), t, e, { en: enCap(id, p) }); } } }
export function dim(film, v, keep = [], w = 1) { film.st.S.uCalm.value = lerp(1, v, w); for (const a of film.list) a.f.u.uDim.value = keep.includes(a.key) ? 1 : lerp(1, Math.min(1, v * 1.15 + .06), w); }
const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map(v => Math.pow(v, 2.2)); };
export function glow(a, k = 1, c = GOLD) { const [r, g, b] = rgb(c); a.f.u.uGlow.value.setRGB(r * k, g * k, b * k); }
export function shade(a, k, c = '#000000') { const [r, g, b] = rgb(c); a.f.u.uFlash.value.set(r, g, b, k); }
// number badges that pop one after another
export const pop = (t, t0, d = .22) => clamp((t - t0) / d);
export const headOf = (a, o = .30) => a.head(o);
// smooth camera path through timed keys: [[time, spec, ease?], ...]
export function camKeys(k, t, mix) { if (t <= k[0][0]) return k[0][1]; const n = k.length; if (t >= k[n - 1][0]) return k[n - 1][1]; let i = 0; while (t > k[i + 1][0]) i++; const u = (t - k[i][0]) / (k[i + 1][0] - k[i][0]); return mix(k[i][1], k[i + 1][1], (k[i + 1][2] || ease.io)(u)); }
export function ballFx(c, o = {}) { const f = c.fx, B = c.film.ball; if (o.a === 0) return; f.glow(c.ball, { r: o.r ?? .34, px: o.px ?? 15, a: (o.a ?? 1) * .55, c: '#dfe9ff' }); if (o.streak !== 0) f.streak(t => B.v3(t), c.P, { len: o.len ?? .5, a: (o.a ?? 1) * .55, c: '#cfe0ff', w: .085, from: o.from }); }
