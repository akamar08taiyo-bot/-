// What every scene needs besides its own shots.  See .claude/skills/soccer-3d-studio/references/scene.md
import { keyed, reach, turn, W3 } from '../engine/player.js';
import { COL } from '../engine/hud.js';
import { clamp, lerp, sstep, ease } from '../engine/util.js';
import { GOLD } from './common.js';

export const PI = Math.PI, WHITE = '#ffffff', RED = COL.orange, JP = COL.jpn, MIN = '"Shippori Mincho B1"', GO = '"Zen Kaku Gothic New"', NUM = '"Barlow Condensed"';
export const S = (a, b, o) => ({ a, b, ...o });
export const C = (key, fig, kit, team, label, o = {}, x = {}) => ({ key, fig, kit, team, label, o, ...x });

// ---- time
export const seg = (k, t) => { let i = 0; while (i < k.length - 2 && t > k[i + 1][0]) i++; return lerp(k[i][1], k[i + 1][1], clamp((t - k[i][0]) / (k[i + 1][0] - k[i][0]))); };
export const hold = (t, a, b, i = .3, o = .3) => sstep(a - i, a, t) * (1 - sstep(b, b + o, t)); // 1 between a and b
// play clock of the shots: PL = { [film start of the shot]: [[film time, play time], ...] };  inv(start, P) = film time at which play time P is shown
export function clocks(shots, PL) { for (const s of shots) if (PL[s.a]) { const k = PL[s.a]; s.play = tt => seg(k, s.a + tt); } return (a, P) => { const k = PL[a]; for (let i = 0; i < k.length - 1; i++) if (P >= k[i][1] && P <= k[i + 1][1]) return lerp(k[i][0], k[i + 1][0], (P - k[i][1]) / (k[i + 1][1] - k[i][1])); throw new Error(`play time ${P} is not shown in the shot at ${a}`); }; }

// ---- places
export const hide = (c, ...k) => { for (const n of k) c.A[n].visible = false; };
export const only = (c, ...k) => { for (const a of c.film.list) a.visible = k.includes(a.key); }; // also shows a man who is normally off
// nobody may stand between the lens and the man it follows: hides every other man closer than r to that line
export const clearView = (c, p, key, r = .85) => { const [x, y] = c.A[key].at(c.P ?? 0), dx = x - p[0], dy = y - p[1], L = dx * dx + dy * dy; for (const a of c.film.list) { if (a.key === key || !a.visible) continue; const [ax, ay] = a.at(c.P ?? 0), k = clamp(((ax - p[0]) * dx + (ay - p[1]) * dy) / L); if (k < .93 && Math.hypot(ax - p[0] - dx * k, ay - p[1] - dy * k) < r) a.visible = false; } };
export const all = (A, ks, P, z = 1.9) => ks.flatMap(k => { const q = A[k].at(P); return [[...q, 0], [...q, z]]; }); // points for fit(): feet and heads
export const dist = (A, a, b, P) => { const p = A[a].at(P), q = A[b].at(P); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
export const mid = (A, a, b, P, k = .5) => { const p = A[a].at(P), q = A[b].at(P); return [lerp(p[0], q[0], k), lerp(p[1], q[1], k)]; };
// where the body of a fallen man really is between t0 and t1 (a slide carries it away from his track)
export const hip = (a, P, t0, t1) => { const j = a.f.rig.joint('Hips'), q = a.at(P), k = sstep(t0, t0 + .3, P) * (1 - sstep(t1, t1 + .3, P)); return [lerp(q[0], j.x, k), lerp(q[1], -j.z, k)]; };
export const facing = (T, a, b) => t => { const A = T[a], B = T[b], i = clamp((t - A.t0) / A.dt, 0, A.x.length - 1) | 0; return Math.atan2(B.x[i] - A.x[i], -(B.y[i] - A.y[i])); };
export const count = (n, f) => [...Array(n)].map((_, i) => f(i, n));

// ---- body
export const lunge = (at, side = 'Right', k = 1, x = {}) => ({ at, before: .08, after: .10, in: .16, out: .28, ...x, pose: (p, s, w) => { w *= k; const o = side === 'Right' ? 'Left' : 'Right'; turn(p, side + 'UpLeg', -.95 * w, 0, 0); turn(p, side + 'Leg', .15 * w); turn(p, o + 'UpLeg', .35 * w); turn(p, o + 'Leg', .75 * w); turn(p, 'LowerBack', .18 * w); p.root.y -= .20 * w; } });
export const arms = (at, x = {}) => ({ at, before: 1, after: 2, in: .4, out: .3, ...x, pose: (p, s, w) => { turn(p, 'LeftArm', 0, 0, (x.up ?? 1.2) * w); turn(p, 'RightArm', 0, 0, -(x.up ?? 1.2) * w); } });
export const handAt = (a, name, w) => (a.ik ||= []).push((rig, t) => { const k = w(t); if (k && k[1] > 0) reach(rig, name, k[0], k[1]); }); // w(t) -> [three.js point, weight]

// a man on his knees who beats the turf with his fists.  hits = [[play time, 'R' | 'L' | 'B'], ...];  afterwards his forehead sinks to the grass.  Use a figure with closed fists.
export function pound(x, y, yaw, hits, end) {
  const legs = (th, kn) => ({ LeftUpLeg: [th, 0, .16], RightUpLeg: [th, 0, -.16], LeftLeg: [kn, 0, 0], RightLeg: [kn, 0, 0], LeftFoot: [1.05, 0, 0], RightFoot: [1.05, 0, 0] });
  const UP = { pitch: .50, j: { ...legs(-1.12, 2.19), LowerBack: [.22, 0, 0], Spine: [.16, 0, 0], Spine1: [.05, 0, 0], Neck: [.32, 0, 0], Neck1: [.12, 0, 0], Head: [.14, 0, 0] } };
  const DOWN = { pitch: .92, j: { ...legs(-1.52, 2.17), LowerBack: [.42, 0, 0], Spine: [.30, 0, 0], Spine1: [.12, 0, 0], Neck: [.22, 0, 0], Neck1: [.10, 0, 0], Head: [.12, 0, 0] } };
  const FLOOR = { pitch: 1.06, j: { ...legs(-1.72, 2.23), LowerBack: [.60, 0, 0], Spine: [.42, 0, 0], Spine1: [.20, 0, 0], Neck: [.10, 0, 0], Neck1: [.05, 0, 0], Head: [.10, 0, 0] } };
  const K = []; hits.forEach(([h], i) => { const p = i ? hits[i - 1][0] : h - 1; K.push([Math.max(p + .10, h - .46), DOWN], [h - .15, UP], [h + .03, DOWN]); }); const last = hits[hits.length - 1][0]; K.push([last + .55, DOWN], [last + 1.35, FLOOR], [end, FLOOR]);
  const key = keyed(K, { in: .001, out: .001, abs: 1 }), act = { ...key, before: 1e3, after: 1e3, pose: (p, t, w) => { p.q[0].identity(); key.pose(p, t, w); const b = Math.sin(t * 3.1); turn(p, 'Spine', .022 * b); turn(p, 'Spine1', .018 * b); } };
  // the fists: on the grass in front of the knees, up beside the head before a blow
  const f = [Math.sin(yaw), -Math.cos(yaw)], r = [f[1], -f[0]], P = (fw, rt, z) => W3(x + f[0] * fw + r[0] * rt, y + f[1] * fw + r[1] * rt, z); // rt > 0 = his right
  const hand = side => t => { const g = side === 'R' ? 1 : -1; let k = 0; for (const [h, w] of hits) if (w === side || w === 'B') k = Math.max(k, sstep(h - .46, h - .17, t) * (t < h ? 1 - ((clamp((t - h + .15) / .15)) ** 1.7) : 0)); const b = k * k * (3 - 2 * k); return [P(lerp(1.0, .52, b), g * lerp(.19, .36, Math.sin(k * Math.PI * .5)), lerp(.055, 1.22, b)), 1]; };
  return { act, yaw: () => [yaw, 1], track: { t0: hits[0][0] - 2, dt: 1, x: Array(9).fill(x), y: Array(9).fill(y) }, hands: a => { handAt(a, 'RightHand', hand('R')); handAt(a, 'LeftHand', hand('L')); }, fist: side => { const q = P(1.0, side === 'R' ? .19 : -.19, 0); return [q.x, -q.z]; } };
}

// ---- marks in the picture
export const cheer = (c, a, b = .1) => c.st.world.crowdU.uCheer.value.set(a, b);
export const spark = (c, p, k) => { if (k <= 0 || k >= 1) return; const v = W3(...p); c.fx.glow(v, { r: .16 + .5 * k, c: '#fff1cf', a: (1 - k) * 1.2, px: 26 }); c.fx.glow(v, { r: .5 + 1.2 * k, c: GOLD, a: (1 - k) * .5, px: 60 }); };
export const netHit = (c, s, i, [x, y, z], amp = .42) => { if (s <= 0) return; const u = c.st.world.nets[i].mat.uniforms; u.uHit.value.set(x, z, -y); u.uAmp.value = amp * Math.exp(-s * 2.6) * Math.cos(s * 9) + .08 * Math.min(1, amp / .42); }; // i: 0 = goal at x -52.5, 1 = goal at +52.5;  s = seconds since the ball reached the net
export const link = (c, a, b, P, o = {}) => c.fx.link(c.A[a].at(P), c.A[b].at(P), { c: JP, w: .07, a: .95, ...o });
export const metre = (c, a, b, P, s, o = {}) => c.hud.pin([...mid(c.A, a, b, P, o.k ?? .5), .1], s, c.cam, { num: true, size: 92, c: o.c || JP, bg: 'rgba(5,10,24,.72)', ...o });
export const big = (c, s, t0, o = {}) => { const k = clamp((c.t - t0) / .14), m = c.hud.W / 2; c.hud.text(s, o.x ?? m, o.y ?? c.hud.L.big, { font: `700 ${lerp(1.27, 1, ease.out(k)) * (o.size ?? 330)}px ${NUM}`, align: 'center', c: o.c || GOLD, a: k * (o.a ?? 1), stroke: 18, shadow: 50 }); };
export const word = (c, s, t0, o = {}) => { const k = clamp((c.t - t0) / .14), m = c.hud.W / 2; if (k <= 0) return; c.hud.text(s, o.x ?? m, o.y ?? c.hud.L.word, { font: `800 ${lerp(1.2, 1, ease.out(k)) * (o.size ?? 92)}px ${MIN}`, align: 'center', c: o.c || WHITE, a: k * (o.a ?? 1), stroke: 15, shadow: 44 }); };
export const label = (c, s, x, y, k, o = {}) => k > 0 && c.hud.text(s, x, y, { font: `900 ${o.size ?? 48}px ${GO}`, align: 'center', a: clamp(k / .13), stroke: 9, c: '#dbeaff', ...o });

// "what if": the picture turns grey (put GREY into the shot's grade), MAYBE stands above it, the outcome comes as a word and a red cross ends it
export const GREY = { sat: .05, gain: 1.62, vig: .52 };
export const maybe = (c, t0 = 0, o = {}) => { const k = clamp((c.tt - t0) / .16); if (k > 0) c.hud.text('もし', o.x ?? c.hud.W / 2, o.y ?? 372, { font: `800 ${lerp(1.25, 1, ease.out(k)) * (o.size ?? 200)}px ${MIN}`, align: 'center', c: '#ffffff', a: k * .96, stroke: 18, shadow: 60 }); };

// ---- the long wide films
// where the picture was taken, at the top right
export const place = (c, s, k = 1) => c.hud.text(s, 1850, 92, { font: `900 36px ${GO}`, align: 'right', a: clamp(k), stroke: 7, c: '#e6edfa', lv: 1 });
// a part of the film: a huge number that shrinks into the heading at the left
export const chap = (c, n, s, t0) => { const k = c.t - t0, q = ease.io5(clamp((k - .95) / .45)); if (k < 0) return; if (q < 1) { const a = clamp(k / .12) * (1 - q); c.hud.text(String(n), 960, 520, { font: `700 ${lerp(520, 420, ease.out(clamp(k / .3)))}px ${NUM}`, align: 'center', c: GOLD, a, stroke: 20, shadow: 60 }); c.hud.title([[s, 104]], 690, { t: k - .12, a: 1 - q }); } if (q > 0) c.hud.chapter(String(n), s, q * (1 - c.hud.pv), { x: 440, y: 104 }); }; // steps aside while "through X's eyes" stands there

// ---- sound
export const steps = (a, b, n, g = -12, o = {}) => count(n, i => [lerp(a, b, n > 1 ? i / (n - 1) : 0), 'steps', g + 3 * i / n, { rate: .9 + .1 * (i % 2), pan: i % 2 ? .18 : -.18, ...o }]);
