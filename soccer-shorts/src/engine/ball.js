// The ball: a list of flights, rolls, touches and holds.  Contact points come from the players' real foot positions.
import * as THREE from 'three';
import { clamp, lerp } from './util.js';
import { W3 } from './player.js';
const R = .11, G = 9.81;
export const still = (t0, t1, p) => ({ t0, t1, f: () => p, spin: 0 });
// along the grass, slowing down (k = 0 constant speed)
export const roll = (t0, t1, a, b, k = .3, o = {}) => ({ t0, t1, a, b, f: t => { const u = clamp((t - t0) / (t1 - t0)), s = u * (1 + k) - k * u * u; const c = o.curl ? 4 * u * (1 - u) * o.curl : 0; const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; const h = o.hop ? Math.abs(Math.sin(u * Math.PI * o.hops)) * o.hop * (1 - u * .6) : 0; return [a[0] + dx * s - dy / L * c, a[1] + dy * s + dx / L * c, lerp(a[2] ?? R, b[2] ?? R, u) + h]; } });
// through the air under gravity
export const fly = (t0, t1, a, b, o = {}) => { const T = t1 - t0, vz = (b[2] - a[2]) / T + G * T / 2 * (o.g ?? 1); return { t0, t1, a, b, air: true, spin: o.spin ?? 6, f: t => { const s = clamp(t - t0, 0, T), u = s / T, k = o.k ?? .12, q = u * (1 + k) - k * u * u; const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, c = o.curl ? 4 * u * (1 - u) * o.curl : 0; return [a[0] + dx * q - dy / L * c, a[1] + dy * q + dx / L * c, a[2] + vz * s - G * (o.g ?? 1) * s * s / 2]; } }; };
export const free = (t0, t1, f, o = {}) => ({ t0, t1, f, ...o });

export class Ball {
  constructor(segs) { this.s = segs.sort((a, b) => a.t0 - b.t0); const t0 = this.t0 = segs[0].t0, t1 = segs[segs.length - 1].t1; const n = Math.ceil((t1 - t0) * 120) + 1; this.Q = new Float32Array(n * 4); const q = new THREE.Quaternion(), d = new THREE.Quaternion(), ax = new THREE.Vector3(); let p = W3(...this.pos(t0)); for (let i = 0; i < n; i++) { const t = t0 + i / 120, s = this.seg(t), c = W3(...this.pos(t)); const v = c.clone().sub(p); const L = Math.hypot(v.x, v.z); if (L > 1e-5 && L < 1) { ax.set(v.z, 0, -v.x).normalize(); if (s.air) { ax.multiplyScalar(-1).add(new THREE.Vector3(0, .5, 0)).normalize(); d.setFromAxisAngle(ax, (s.spin ?? 6) * 6.283 / 120); } else d.setFromAxisAngle(ax, L / R * (s.spin === 0 ? 0 : 1)); q.premultiply(d).normalize(); } this.Q.set([q.x, q.y, q.z, q.w], i * 4); p = c; } this.n = n; }
  seg(t) { const S = this.s; let i = 0; while (i < S.length - 1 && t >= S[i + 1].t0) i++; return S[i]; }
  pos(t) { const p = this.seg(t).f(t); return [p[0], p[1], p[2] ?? R]; }
  v3(t) { return W3(...this.pos(t)); }
  at(t) { const i = clamp(Math.round((t - this.t0) * 120), 0, this.n - 1) * 4; return { p: this.v3(t), q: new THREE.Quaternion(this.Q[i], this.Q[i + 1], this.Q[i + 2], this.Q[i + 3]) }; }
}
// where a joint is at time t, in pitch coordinates
const far = new THREE.Vector3(0, 1, 0);
export function jointAt(actor, name, t, look) { const v = actor.visible; actor.visible = true; actor.update(t, look || far); const p = actor.f.rig.joint(name); actor.visible = v; return [p.x, -p.z, p.y]; }
export function toe(actor, side, t, o = {}) { const p = jointAt(actor, side + 'ToeBase', t); const y = actor.s(actor.dyaw, t), f = [Math.sin(y), -Math.cos(y)], fw = o.fw ?? .16, sd = o.sd ?? 0; return [p[0] + f[0] * fw - f[1] * sd, p[1] + f[1] * fw + f[0] * sd, Math.max(R, o.z ?? R)]; }
// moves a player's run a little so that his foot (or another joint) is exactly at the ball at time t;  w = how long before and after the shift fades (seconds)
export function meet(actor, t, p, o = {}) { let q, moved = 0; for (let i = 0; i < 2; i++) { q = o.joint ? jointAt(actor, o.joint, t) : toe(actor, o.side || 'Right', t, o); const ex = p[0] - q[0], ey = p[1] - q[1], w = o.w ?? .4; for (let k = 0; k < actor.n; k++) { const s = (actor.t0 + k / 100 - t) / w; if (s > -1 && s < 1) { const g = (1 - s * s) ** 2; actor.dx[k] += ex * g; actor.dy[k] += ey * g; } } if (!i) moved = Math.hypot(ex, ey); } return moved; }
// running with the ball: a touch every stride of the given foot
export function carry(actor, t0, t1, start, o = {}) {
  const side = o.side || 'Right', want = side === 'Right' ? .5 : 0; const T = []; let last = null; for (let t = t0; t < t1 - (o.tail ?? .3); t += .01) { const p = ((actor.s(actor.dph, t) - want + .5) % 1 + 1) % 1 - .5; if (last !== null && last < 0 && p >= 0 && p - last < .5) T.push(t); last = p; }
  const S = []; let a = start, ta = t0; for (const t of T) { if (t - ta < .12) continue; const b = toe(actor, side, t, { fw: o.fw ?? .14 }); S.push(roll(ta, t, a, b, o.k ?? .5)); a = b; ta = t; } return { segs: S, end: a, t: ta, touches: T };
}
