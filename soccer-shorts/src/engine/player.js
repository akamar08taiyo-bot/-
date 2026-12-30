// A player on the pitch: measured track -> running, turning, looking, kicking.  Every pose is a pure function of play time.
import * as THREE from 'three';
import { NJ, Figure, Rig } from './figure.js';
import { clips, Pose, sample, JN } from './mocap.js';
import { clamp, lerp, sstep } from './util.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion; const X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);
const q1 = new Q(), q2 = new Q(), q3 = new Q(), v1 = new V3(), v2 = new V3(), v3 = new V3(), v4 = new V3(), v5 = new V3();
const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export const W3 = (x, y, z = 0) => new V3(x, z, -y);                          // pitch metres (X right, Y far, Z up) -> three.js

// ------------------------------------------------------------------ pose helpers
let IDX = null; const J = n => { if (!IDX) { IDX = {}; JN.forEach((k, i) => (IDX[k] = i)); } return IDX[n]; };
export function turn(p, joint, rx = 0, ry = 0, rz = 0) { const q = p.q[J(joint)]; if (rz) q.premultiply(q1.setFromAxisAngle(Z, rz)); if (rx) q.premultiply(q1.setFromAxisAngle(X, rx)); if (ry) q.premultiply(q1.setFromAxisAngle(Y, ry)); return p; }
export function mirror(p) { for (let i = 0; i < NJ; i++) { const n = JN[i]; if (n.startsWith('Left')) { const k = J('Right' + n.slice(4)); q1.copy(p.q[i]); p.q[i].copy(p.q[k]); p.q[k].copy(q1); } } for (let i = 0; i < NJ; i++) { const q = p.q[i]; q.set(q.x, -q.y, -q.z, q.w); } p.root.x *= -1; return p; }
const MEAN = {}; // average rotation of each joint over a loop: the centre of the swing
function meanOf(clip) { if (MEAN[clip.name]) return MEAN[clip.name]; const m = Array.from({ length: NJ }, () => new THREE.Vector4()), p = new Pose(); for (let k = 0; k < 24; k++) { sample(clip, k / 24, p, 1); for (let i = 0; i < NJ; i++) { const q = p.q[i], s = m[i].dot(q) < 0 ? -1 : 1; m[i].x += q.x * s; m[i].y += q.y * s; m[i].z += q.z * s; m[i].w += q.w * s; } } return (MEAN[clip.name] = m.map(v => new Q(v.x, v.y, v.z, v.w).normalize())); }
function amplify(q, mean, k) { q2.copy(mean).invert().multiply(q); if (q2.w < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w); const a = 2 * Math.acos(clamp(q2.w, -1, 1)), s = Math.sqrt(Math.max(0, 1 - q2.w * q2.w)); if (s < 1e-4) return; v1.set(q2.x / s, q2.y / s, q2.z / s); q.copy(mean).multiply(q2.setFromAxisAngle(v1, a * k)); }

// ------------------------------------------------------------------ keyed poses: falls, slides, crouches
// keys = [[play time, {pitch, roll, air, j: {Joint: [rx, ry, rz], ...}}], ...].  Legs and back are absolute angles, arms are added to the swing.
// Thigh: -x = forward, z outward (+ left, - right);  knee: +x = bent;  back: +x = forward;  left arm: +z = up sideways, right arm: -z;  arms -x = forward.
// The body is then set down so that its lowest point touches the grass (air = height above it).
const ABS = /Leg|Foot|Back|Spine|Neck/, ONE = new Q();
export function keyed(keys, o = {}) {
  const names = [...new Set(keys.flatMap(k => Object.keys(k[1].j || {})))]; const cut = t => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)]; return [a[1], b[1], b[0] > a[0] ? sstep(a[0], b[0], t) : 0]; };
  const num = n => t => { const [a, b, k] = cut(t); return lerp(a[n] || 0, b[n] || 0, k); }; const Z3 = [0, 0, 0];
  return { at: 0, before: -keys[0][0], after: keys[keys.length - 1][0], in: o.in ?? .2, out: o.out ?? .35, settle: true, pitch: num('pitch'), roll: num('roll'), airAt: num('air'), pose: (p, t, w) => { const [a, b, k] = cut(t); for (const n of names) { const u = a.j?.[n] || Z3, v = b.j?.[n] || Z3; if (ABS.test(n)) p.q[J(n)].slerp(ONE, w * (o.abs ?? .85)); turn(p, n, lerp(u[0], v[0], k) * w, lerp(u[1] || 0, v[1] || 0, k) * w, lerp(u[2] || 0, v[2] || 0, k) * w); } } };
}
const side = (S, j) => { const O = S === 'Left' ? 'Right' : 'Left', out = {}; for (const [n, v] of Object.entries(j)) { const m = S === 'Left' ? n : n.replace('Left', '#').replace('Right', 'Left').replace('#', 'Right'); out[m] = S === 'Left' ? v : [v[0], -(v[1] || 0), -(v[2] || 0)]; } return out; };
// ready-made keys; S = the leading (stretched) leg
export const POSES = {
  stretch: (S = 'Left', k = 1) => ({ pitch: -.10 * k, j: side(S, { LeftUpLeg: [-.62 * k, 0, .52 * k], LeftLeg: [.12, 0, 0], RightUpLeg: [.10 * k, 0, -.10 * k], RightLeg: [.72 * k, 0, 0], LowerBack: [.18 * k, 0, 0], LeftArm: [0, 0, .85 * k], RightArm: [0, 0, -.75 * k] }) }),
  falling: (S = 'Left') => ({ pitch: -.52, j: side(S, { LeftUpLeg: [-.95, 0, .18], LeftLeg: [.12, 0, 0], RightUpLeg: [-.75, 0, 0], RightLeg: [.62, 0, 0], LowerBack: [.40, 0, 0], Spine: [.15, 0, 0], LeftArm: [0, 0, .80], RightArm: [.5, 0, -.70] }) }),
  slide: (S = 'Left') => ({ pitch: -1.02, j: side(S, { LeftUpLeg: [-.58, 0, .06], LeftLeg: [.10, 0, 0], RightUpLeg: [-1.00, 0, -.10], RightLeg: [1.75, 0, 0], LowerBack: [.52, 0, 0], Spine: [.30, 0, 0], Neck: [.15, 0, 0], LeftArm: [.2, 0, .60], RightArm: [.75, 0, -.45] }) }),
  sit: (S = 'Left') => ({ pitch: -.40, j: side(S, { LeftUpLeg: [-1.42, 0, .14], LeftLeg: [.55, 0, 0], RightUpLeg: [-1.55, 0, -.16], RightLeg: [1.70, 0, 0], LowerBack: [.40, 0, 0], Spine: [.25, 0, 0], LeftArm: [-.35, 0, .20], RightArm: [.95, 0, -.35] }) }),
  crouch: (S = 'Left') => ({ pitch: .10, j: side(S, { LeftUpLeg: [-1.85, 0, .18], LeftLeg: [2.05, 0, 0], RightUpLeg: [-1.10, 0, -.12], RightLeg: [2.15, 0, 0], RightFoot: [.55, 0, 0], LowerBack: [.62, 0, 0], Spine: [.28, 0, 0], Neck: [-.55, 0, 0], LeftArm: [-.25, 0, 1.05], RightArm: [-.15, 0, -.12] }) }),
  rise: (S = 'Left') => ({ pitch: .26, j: side(S, { LeftUpLeg: [-1.05, 0, 0], LeftLeg: [1.10, 0, 0], RightUpLeg: [-.15, 0, 0], RightLeg: [.65, 0, 0], LowerBack: [.35, 0, 0], Spine: [.15, 0, 0], LeftArm: [0, 0, .75], RightArm: [0, 0, -.35] }) }),
  kneel: (S = 'Left') => ({ j: side(S, { LeftUpLeg: [-1.50, 0, .08], LeftLeg: [1.55, 0, 0], RightUpLeg: [.05, 0, -.05], RightLeg: [1.62, 0, 0], RightFoot: [.65, 0, 0], LowerBack: [.32, 0, 0], Spine: [.24, 0, 0], Neck: [.38, 0, 0], LeftArm: [-.35, 0, 0], RightArm: [-.15, 0, 0] }) }),
  // keeper: S = the side he dives to;  k = how far along the ground (0 = upright)
  dive: (S = 'Left', k = 1, air = 0) => ({ roll: (S === 'Left' ? -1 : 1) * 1.36 * k, air, j: side(S, { LeftUpLeg: [-.35, 0, .10], LeftLeg: [.35, 0, 0], RightUpLeg: [-.80, 0, -.12], RightLeg: [1.05, 0, 0], LowerBack: [.08, 0, .10], LeftArm: [-.25, 0, 2.70], RightArm: [-.60, 0, -2.55] }) }),
  floored: (S = 'Left') => ({ roll: (S === 'Left' ? -1 : 1) * 1.40, j: side(S, { LeftUpLeg: [-.55, 0, 0], LeftLeg: [.95, 0, 0], RightUpLeg: [-.95, 0, -.05], RightLeg: [1.25, 0, 0], LowerBack: [.18, 0, .08], Spine: [.10, 0, 0], Neck: [-.1, 0, -.35], LeftArm: [-.60, 0, 1.75], RightArm: [-1.05, 0, -.10] }) }),
};
const TOUCH = [['Hips', .115], ['Spine1', .125], ['Head', .06], ['LeftLeg', .062], ['RightLeg', .062], ['LeftForeArm', .045], ['RightForeArm', .045], ['LeftHand', .04], ['RightHand', .04], ['LeftArm', .06], ['RightArm', .06]];

const GAIT = [['walk', 1.27], ['jog', 2.78], ['run', 3.63], ['fast', 4.12], ['sprint', 4.7]];
const STRIDE = [[0, .7], [.6, .95], [1.27, 1.43], [2.78, 2.24], [3.63, 2.69], [4.6, 3.05], [6, 3.42], [7.5, 3.75], [9, 4.08], [12, 4.6]];
const strideAt = v => { let i = 0; while (i < STRIDE.length - 2 && v > STRIDE[i + 1][0]) i++; const [a, b] = [STRIDE[i], STRIDE[i + 1]]; return lerp(a[1], b[1], clamp((v - a[0]) / (b[0] - a[0]))); };
const pA = new Pose(), pB = new Pose();
// the clips were captured on a training run-up: too much bend at the hips and in the back for a man at match speed.  [pelvis, spine] = degrees taken out
const UPRIGHT = { walk: [0, 2], jog: [4, 5], run: [0, 6], fast: [1, 3], sprint: [16, 12] };
const qh = new Q(), AX = { Left: new V3(1, 0, 0), Right: new V3(-1, 0, 0) }, soft = (x, a, b) => (x <= a ? x : a + (b - a) * (1 - Math.exp(-(x - a) / (b - a)))); // runs straight up to a, then flattens out below b
function carryArms(p, open = .12) {
  for (const s of ['Left', 'Right']) {
    const g = s === 'Left' ? 1 : -1, ax = AX[s];
    v1.copy(ax).applyQuaternion(p.q[J(s + 'Arm')]); const a = Math.atan2(v1.z, -v1.y), b = a < 0 ? -soft(-a, .70, 1.12) : soft(a, .30, .62); // + in front of the trunk, - behind it
    turn(p, s + 'Arm', a - b, 0, open * g); const k = b * -.24 * g; turn(p, s + 'Shoulder', 0, k, 0); turn(p, s + 'Arm', 0, -k, 0); // the shoulder blade goes back with the arm
    const q = p.q[J(s + 'ForeArm')]; v2.copy(ax).applyQuaternion(q); const f = Math.acos(clamp(v2.dot(ax), -1, 1)), h = soft(f, 1.55, 2.02); if (f > h) { v3.crossVectors(ax, v2).normalize(); q.premultiply(q1.setFromAxisAngle(v3, h - f)); } // hands stay in front of the chest, not at the chin
  }
}
export function gait(v, phase, legs, out, idleT = 0, stance = 'idle') {
  const stand = clips[stance]; if (v < .25) { sample(stand, (idleT * .6) % (stand.T * .5), out, legs); out.root.x = out.root.z = 0; return out; }
  let i = 0; while (i < GAIT.length - 1 && v > GAIT[i + 1][1]) i++; sample(clips[GAIT[i][0]], phase, out, legs); let mk = GAIT[i][0], up = UPRIGHT[mk];
  if (i < GAIT.length - 1) { const k = clamp((v - GAIT[i][1]) / (GAIT[i + 1][1] - GAIT[i][1])); if (k > 0) { sample(clips[GAIT[i + 1][0]], phase, pB, legs); out.mix(pB, k); const u2 = UPRIGHT[GAIT[i + 1][0]]; up = [lerp(up[0], u2[0], k), lerp(up[1], u2[1], k)]; if (k > .5) mk = GAIT[i + 1][0]; } }
  const over = sstep(4.2, 8.6, v); // the captured sprint is a training sprint: open the stride for match speed
  if (over > 0) { const m = meanOf(clips[mk]), am = (n, k) => amplify(out.q[J(n)], m[J(n)], 1 + k * over); for (const s of ['Left', 'Right']) { am(s + 'UpLeg', STR.leg); am(s + 'Leg', STR.knee); am(s + 'Foot', .2); am(s + 'Arm', .18); } am('Spine', .3); am('Spine1', .4); out.root.y += .012 * over; }
  // straighten up: the pelvis comes back, the thighs keep their direction, the rest is taken out of the back
  const a = up[0] * Math.PI / 180, b = up[1] * Math.PI / 180, H = out.q[0]; qh.copy(H).invert().multiply(q1.setFromAxisAngle(X, a)).multiply(H); H.premultiply(q1.setFromAxisAngle(X, -a)); out.q[J('LeftUpLeg')].premultiply(qh); out.q[J('RightUpLeg')].premultiply(qh); turn(out, 'LowerBack', -b * .4); turn(out, 'Spine', -b * .3); turn(out, 'Spine1', -b * .3);
  carryArms(out, .12 * sstep(1, 4, v));
  if (v < 1.1) { sample(stand, (idleT * .6) % (stand.T * .5), pB, legs); pB.root.x = pB.root.z = 0; out.mix(pB, 1 - sstep(.25, 1.1, v)); }
  out.root.x = out.root.z = 0; return out;
}
const STR = { leg: .36, knee: .28 };
// how far the lower boot stays above the grass (0 = standing on it), and the smallest value over a whole stride at this speed: without it a sprinter hovers
const lowest = (rig, S) => Math.min(rig.joint('LeftToeBase').y, rig.joint('RightToeBase').y, rig.joint('LeftFoot').y - S.footY * .55, rig.joint('RightFoot').y - S.footY * .55) - S.toeY * .8;
const RIDE = new WeakMap(), pC = new Pose(), ZERO = new V3();
function rideHeight(S, scale, v) {
  let M = RIDE.get(S); if (!M) RIDE.set(S, (M = { rig: new Rig(S), h: {} })); const at = k => { if (M.h[k] === undefined) { let m = 9; for (let i = 0; i < 32; i++) { gait(k / 2, i / 32, S.legLen, pC); m = Math.min(m, lowest(M.rig.solve(pC, ZERO, 0, scale), S)); } M.h[k] = m; } return M.h[k]; };
  const u = v * 2, i = Math.floor(u); return lerp(at(i), at(i + 1), u - i);
}

// ------------------------------------------------------------------ actor
export class Actor {
  // track: {t0, dt, x:[], y:[]} dense smooth samples
  constructor(name, fig, kit, track, shared, o = {}) { this.name = name; this.f = new Figure(fig, kit, shared); this.legs = fig.skel.legLen; this.track = track; this.o = o; this.p = new Pose(); this.acts = o.acts || []; this.pos = new V3(); this.yaw = 0; this.v = 0; this.look = o.look; this.S = fig.skel; }
  // facing: (t, pos) -> world point the body turns to at low speed;  o.yaw: (t) -> [angle, weight] explicit override
  prepare(facing) {
    const T = this.track, n = this.n = Math.round((T.x.length - 1) * T.dt * 100) + 1; this.t0 = T.t0; const mk = () => new Float32Array(n); this.dx = mk(); this.dy = mk(); this.ds = mk(); this.dyaw = mk(); this.dph = mk(); this.dlean = mk(); this.droll = mk();
    const at = (a, u) => { const i = clamp(Math.floor(u), 0, a.length - 2), f = u - i, p = a[Math.max(0, i - 1)], b = a[i], c = a[i + 1], d = a[Math.min(a.length - 1, i + 2)]; return b + .5 * f * (c - p + f * (2 * p - 5 * b + 4 * c - d + f * (3 * (b - c) + d - p))); };
    for (let k = 0; k < n; k++) { const u = k / 100 / T.dt; this.dx[k] = at(T.x, u); this.dy[k] = at(T.y, u); }
    const vx = mk(), vy = mk(); for (let k = 0; k < n; k++) { const a = Math.max(0, k - 4), b = Math.min(n - 1, k + 4); vx[k] = (this.dx[b] - this.dx[a]) / (b - a) * 100; vy[k] = (this.dy[b] - this.dy[a]) / (b - a) * 100; this.ds[k] = Math.hypot(vx[k], vy[k]); }
    let yaw = null, ph = this.o.phase ?? (this.name.length * .37 + (this.name.charCodeAt(0) % 7) * .13); const W = mk();
    for (let k = 0; k < n; k++) {
      const t = this.t0 + k / 100, v = this.ds[k]; let y = v > .15 ? Math.atan2(vx[k], -vy[k]) : (yaw ?? 0); const f = facing && facing(t, this, this.dx[k], this.dy[k]); let w = 0; if (f) { const yf = Math.atan2(f[0] - this.dx[k], -(f[1] - this.dy[k])); w = 1 - sstep(this.o.faceV?.[0] ?? 1.4, this.o.faceV?.[1] ?? 3.4, v); y = y + wrap(yf - y) * w; }
      if (this.o.yaw) { const r = this.o.yaw(t); if (r && r[1] > 0) y = y + wrap(r[0] - y) * r[1]; }
      if (yaw === null) yaw = y; else { const rate = this.o.turn || 7; const d = wrap(y - yaw); yaw += clamp(d * (1 - Math.exp(-.01 * rate * 1.6)), -.01 * 9, .01 * 9); } this.dyaw[k] = yaw; const rel = v > .3 ? Math.cos(wrap(Math.atan2(vx[k], -vy[k]) - yaw)) : 1; W[k] = rel; ph += (rel < -.25 ? -1 : 1) * v / strideAt(v) / (this.legs / .93) * .01; this.dph[k] = ph;
    }
    for (let k = 0; k < n; k++) { const a = Math.max(0, k - 14), b = Math.min(n - 1, k + 14), h = (b - a) / 100, acc = (this.ds[b] - this.ds[a]) / h, om = wrap(this.dyaw[b] - this.dyaw[a]) / h; const v = this.ds[k]; this.dlean[k] = clamp(.008 * v * sstep(2, 6, v) + acc * .030, -.22, .30) * (W[k] < 0 ? -.4 : 1); this.droll[k] = clamp(-om * v / 9.8 * .62, -.38, .38); }
    return this;
  }
  s(a, t) { const u = clamp((t - this.t0) * 100, 0, this.n - 1.001), i = Math.floor(u), f = u - i; return a[i] * (1 - f) + a[i + 1] * f; }
  at(t) { return [this.s(this.dx, t), this.s(this.dy, t)]; }
  speed(t) { return this.s(this.ds, t); }
  update(t, ball) {
    if (!this.f.mesh.visible) return this; const p = this.p; const x = this.s(this.dx, t), y = this.s(this.dy, t), v = this.s(this.ds, t); this.v = v; this.pos.set(x, 0, -y); let yaw = this.s(this.dyaw, t); const legs = this.legs; let lean = this.s(this.dlean, t), roll = this.s(this.droll, t);
    gait(v, this.s(this.dph, t), legs, p, t + this.name.length, this.o.stance);
    // upper body carries the lean, the whole body the bank
    turn(p, 'LowerBack', lean * .45); turn(p, 'Spine', lean * .35); if (v < 2.5) { const k = (1 - sstep(.6, 2.5, v)) * (this.o.crouch ?? .5); turn(p, 'LeftUpLeg', -.30 * k); turn(p, 'RightUpLeg', -.30 * k); turn(p, 'LeftLeg', .52 * k); turn(p, 'RightLeg', .52 * k); turn(p, 'LeftFoot', -.22 * k); turn(p, 'RightFoot', -.22 * k); turn(p, 'LowerBack', .22 * k); p.root.y -= .055 * k * legs; }
    let air = 0, noFloor = 0, settle = 0, lift = 0; for (const a of this.acts) { const tau = (t - a.at) * (a.rate || 1); const b = a.before ?? .4, f = a.after ?? .45, fi = a.in ?? .22, fo = a.out ?? .35; const w = Math.min(sstep(-b - fi, -b, tau), 1 - sstep(f, f + fo, tau)) * (a.w ?? 1); if (w <= 0) continue;
      if (a.clip) { sample(clips[a.clip], a.c + tau, pA, legs); if (a.mirror) mirror(pA); const y0 = pA.root.y; pA.root.x = pA.root.z = 0; if (a.yaw) pA.q[0].premultiply(q3.setFromAxisAngle(Y, a.yaw)); if (a.upper) { p.mix(pA, w, UPPER(), false); } else { p.mix(pA, w); noFloor = Math.max(noFloor, w); } }
      if (a.pose) a.pose(p, tau, w, this, t); if (a.settle) { settle = Math.max(settle, w); lift += a.airAt(tau) * w; } if (a.y) air += a.y(tau) * w; if (a.lean) lean += a.lean(tau) * w; if (a.roll) roll += a.roll(tau) * w; if (a.pitch) this._pitch = (this._pitch || 0) + a.pitch(tau) * w; if (a.dyaw) yaw += a.dyaw(tau) * w; }
    p.root.y += air; const rig = this.f.rig, pitch = (this._pitch || 0) + clamp(lean, 0, .3) * .35 * sstep(3, 7, v); this._pitch = 0; const go = () => rig.solve(p, this.pos, yaw, this.f.scale, pitch, roll);
    go(); this.yaw = yaw;
    // eyes on the ball
    const L = this.look ? this.look(t, this) : ball; if (L && (this.o.lookW ?? 1) > 0) { v1.copy(L).sub(rig.joint('Head')); q1.copy(rig.jointQ('Spine1')).invert(); v1.applyQuaternion(q1); const yw = clamp(Math.atan2(v1.x, v1.z), -1.15, 1.15), pt = clamp(-Math.atan2(v1.y, Math.hypot(v1.x, v1.z)), -.55, .75), k = (this.o.lookW ?? .85) * (Math.abs(Math.atan2(v1.x, v1.z)) > 2.4 ? .35 : 1); for (const [n, w] of [['Neck', .3], ['Neck1', .3], ['Head', .4]]) { const q = p.q[J(n)]; q.slerp(q2.identity(), .6 * k); turn(p, n, pt * w * k, yw * w * k); } go(); }
    // keep the boots on the grass
    const low = lowest(rig, this.S);
    if (settle > 0) { let g = low; for (const [n, r] of TOUCH) { const y = rig.joint(n).y - r * this.f.scale; if (y < g) g = y; } this.pos.y -= g * settle - lift; go(); if (settle < 1) { const l2 = low - g * settle + lift; if (l2 < 0) { this.pos.y -= l2 * (1 - settle); go(); } } }
    else { let drop = low < 0 ? low : 0; if (low > 0 && air < .01) { const r = v > 2.2 ? Math.min(low, Math.max(0, rideHeight(this.S, this.f.scale, v))) : 0, run = r + (low - r) * .45, walk = low * .9, k = sstep(2.4, 3.8, v); drop = lerp(noFloor ? 0 : walk, run, k) * (1 - noFloor); } if (drop) { p.root.y -= drop; go(); } }
    if (this.ik) for (const k of this.ik) k(rig, t, this, ball);
    this.f.sync(); return this;
  }
  head(o = .32) { return v5.copy(this.f.rig.joint('Head')).add(v4.set(0, o, 0)).clone(); }
  set visible(v) { this.f.mesh.visible = v; } get visible() { return this.f.mesh.visible; }
}
let _up = null; const UPPER = () => (_up ||= JN.map(n => (/Spine1|Neck|Head|Shoulder|Arm|Hand/.test(n) ? 1 : /Spine/.test(n) ? .7 : /LowerBack/.test(n) ? .35 : 0)));

// two-bone IK: end = 'LeftHand' | 'RightFoot' ... ; bends in the plane it already has (or toward pole)
const CH = { LeftHand: ['LeftArm', 'LeftForeArm'], RightHand: ['RightArm', 'RightForeArm'], LeftFoot: ['LeftUpLeg', 'LeftLeg'], RightFoot: ['RightUpLeg', 'RightLeg'] };
export function reach(rig, end, target, w = 1, pole = null) {
  if (w <= 0) return; const s = rig.s, a = J(CH[end][0]), b = J(CH[end][1]), c = J(end), P = rig.P, G = rig.G; const pa = P[a], pb = P[b], pc = P[c]; const l1 = pa.distanceTo(pb), l2 = pb.distanceTo(pc); const pt = v1.copy(pc).lerp(target, Math.min(1, w)); const n = v2.copy(pt).sub(pa); const d = clamp(n.length(), Math.abs(l1 - l2) + .02, (l1 + l2) * .998); n.normalize(); pt.copy(pa).addScaledVector(n, d);
  const po = v3.copy(pole || v4.copy(pb).sub(pa)); po.addScaledVector(n, -po.dot(n)); if (po.lengthSq() < 1e-6) po.set(0, 0, 1).addScaledVector(n, -n.z); po.normalize(); const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); const kn = v4.copy(pa).addScaledVector(n, x).addScaledVector(po, h);
  q1.setFromUnitVectors(v5.copy(pb).sub(pa).normalize(), v3.copy(kn).sub(pa).normalize()); const ga = G[a], gb = G[b], gc = G[c]; const lc = q3.copy(gb).invert().multiply(gc).clone(); ga.premultiply(q1); gb.premultiply(q1); const dir = v5.copy(pc).sub(pb).applyQuaternion(q1).normalize(); q2.setFromUnitVectors(dir, v3.copy(pt).sub(kn).normalize()); gb.premultiply(q2); pb.copy(kn); pc.copy(pt); if (/Hand/.test(end)) gc.copy(gb).multiply(lc); if (end.endsWith('Foot')) { const t = J(end.replace('Foot', 'ToeBase')); P[t].copy(s.off[t]).multiplyScalar(rig.scale || 1).applyQuaternion(gc).add(pc); }
}
