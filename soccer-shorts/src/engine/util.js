// small maths helpers shared by the engine
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const ease = {
  io: t => { t = clamp(t); return t * t * (3 - 2 * t); },
  io5: t => { t = clamp(t); return t * t * t * (t * (6 * t - 15) + 10); },
  out: t => 1 - Math.pow(1 - clamp(t), 3),
  outExpo: t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(t))),
  in: t => Math.pow(clamp(t), 3),
  back: t => { t = clamp(t) - 1; const s = 1.6; return t * t * ((s + 1) * t + s) + 1; },
};
export const pulse = (t, a, b, f = .3) => Math.min(sstep(a, a + f, t), 1 - sstep(b - f, b, t));
export function rng(seed = 1) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// piecewise curve through [t, v] keys (v number or array); eased segments
export function keys(k, t, e = ease.io) {
  if (t <= k[0][0]) return k[0][1];
  const n = k.length; if (t >= k[n - 1][0]) return k[n - 1][1];
  let i = 0; while (t > k[i + 1][0]) i++;
  const [t0, a] = k[i], [t1, b, ee] = k[i + 1]; const u = (ee || e)((t - t0) / (t1 - t0));
  return Array.isArray(a) ? a.map((x, j) => lerp(x, b[j], u)) : lerp(a, b, u);
}
// Catmull-Rom through [t, [..]] keys (non-uniform, centripetal-free, C1)
export function curve(k, t) {
  const n = k.length; if (t <= k[0][0]) return k[0][1].slice(); if (t >= k[n - 1][0]) return k[n - 1][1].slice();
  let i = 0; while (t > k[i + 1][0]) i++;
  const P = j => k[clamp(j, 0, n - 1)]; const [t0, a] = P(i), [t1, b] = P(i + 1); const h = t1 - t0, u = (t - t0) / h;
  const m = (j) => { const p = P(j - 1), q = P(j + 1); const d = q[0] - p[0] || 1; return q[1].map((x, c) => (x - p[1][c]) / d); };
  const ma = m(i), mb = m(i + 1), u2 = u * u, u3 = u2 * u;
  return a.map((x, c) => (2 * u3 - 3 * u2 + 1) * x + (u3 - 2 * u2 + u) * h * ma[c] + (-2 * u3 + 3 * u2) * b[c] + (u3 - u2) * h * mb[c]);
}
