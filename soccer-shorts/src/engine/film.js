// Runs a scene: video time -> shot -> play time -> players, ball, camera, graphics -> one finished frame.
import * as THREE from 'three';
import { Stage } from './stage.js';
import { FX } from './fx.js';
import { Hud, FONTS } from './hud.js';
import { loadFigure } from './figure.js';
import { loadMocap } from './mocap.js';
import { Actor, W3 } from './player.js';
import { loadPhotos, photosAt, drawPhotos, scanOver } from './photo.js';
import { clamp, lerp, ease } from './util.js';

export const FPS = 30;
// the page: tall (Shorts, 1080 x 1920) or wide (the long version, 1920 x 1080).  box = where fit() puts things, up = usual height of the subject above the middle, sh = shadows must reach further to the sides
export const VIEW = { W: 1080, H: 1920, box: [90, 420, 990, 1230], up: .18, sh: 1 }; export const setView = wide => Object.assign(VIEW, wide ? { W: 1920, H: 1080, box: [200, 190, 1720, 900], up: .05, sh: 1.6 } : { W: 1080, H: 1920, box: [90, 420, 990, 1230], up: .18, sh: 1 });
// camera: {p:[x,y,z], l:[x,y,z], fov, roll, up, side}  (pitch metres);  up = how far the target sits above the middle (0..1 of half height),  side = the same to the right (off-axis, for a camera worked out from a photograph)
export const mixCam = (a, b, k) => ({ p: a.p.map((v, i) => lerp(v, b.p[i], k)), l: a.l.map((v, i) => lerp(v, b.l[i], k)), fov: lerp(a.fov ?? 40, b.fov ?? 40, k), roll: lerp(a.roll || 0, b.roll || 0, k), side: lerp(a.side || 0, b.side || 0, k), up: lerp(a.up ?? VIEW.up, b.up ?? VIEW.up, k) });
// orbit: azimuth in degrees (0 = camera on the +x side, 90 = far side), elevation in degrees
export const orbit = (l, az, el, d, o = {}) => { const A = az * Math.PI / 180, E = el * Math.PI / 180; return { p: [l[0] + d * Math.cos(E) * Math.cos(A), l[1] + d * Math.cos(E) * Math.sin(A), (l[2] || 0) + d * Math.sin(E)], l: [l[0], l[1], l[2] || 0], ...o }; };

// camera from a given direction that keeps all points inside box [x0,y0,x1,y1] (page pixels), as close as possible
export function fit(pts, az, el, o = {}) {
  const fov = o.fov ?? 40, up = 0, [bx0, by0, bx1, by1] = o.box || VIEW.box, hw = VIEW.W / 2, hh = VIEW.H / 2; const A = az * Math.PI / 180, E = el * Math.PI / 180, ty = Math.tan(fov * Math.PI / 360), tx = ty * hw / hh; const F = [-Math.cos(E) * Math.cos(A), -Math.cos(E) * Math.sin(A), -Math.sin(E)], R = el > 89.5 ? [-Math.sin(A), Math.cos(A), 0] : [F[1] / Math.cos(E), -F[0] / Math.cos(E), 0]; const U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]]; const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const Q = pts.map(p => { const q = [p[0], p[1], p[2] ?? 1]; return [dot(q, R), dot(q, U), dot(q, F)]; }); // camera at (cx, cy, cz) in this frame:  x = (qx - cx) / (qz - cz) / tx
  const nx0 = bx0 / hw - 1, nx1 = bx1 / hw - 1, ny1 = 1 - by0 / hh, ny0 = 1 - by1 / hh; let lo = -400, hi = Math.min(...Q.map(q => q[2])) - 2, best = null; const feas = cz => { let x0 = -1e9, x1 = 1e9, y0 = -1e9, y1 = 1e9; for (const [x, y, z] of Q) { const d = z - cz; x0 = Math.max(x0, x - nx1 * d * tx); x1 = Math.min(x1, x - nx0 * d * tx); y0 = Math.max(y0, y - ny1 * d * ty); y1 = Math.min(y1, y - ny0 * d * ty); } return x0 <= x1 && y0 <= y1 ? [(x0 + x1) / 2, (y0 + y1) / 2, cz] : null; };
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, f = feas(m); if (f) { best = f; lo = m; } else hi = m; } const c = best || [0, 0, -100], p = [0, 1, 2].map(i => R[i] * c[0] + U[i] * c[1] + F[i] * c[2]); const D = Math.max(6, p[2] / Math.max(.2, -F[2] || .2)); return { p, l: [0, 1, 2].map(i => p[i] + F[i] * D), fov, up: 0, d: D, ...(el > 80 ? { north: A + Math.PI } : {}), ...(o.x || {}) };
}

// a whip pan across a cut:  scene.whips = [[film time of the cut, 1 | -1 (view swings to the left | right), strength 1], ...]
const WHIP = .15; export function whip(L, t) { if (!L) return null; for (const [t0, d, k = 1] of L) { const q = Math.abs(t - t0) / WHIP; if (q < 1) { const w = 1 - q; return { turn: d * (t < t0 ? 1 : -1) * .62 * k * w * w, px: 1500 * k * w }; } } return null; }

export class Film {
  constructor(canvas, hudCanvas, scene) { this.cv = canvas; this.scene = scene; this.W = canvas.width; this.H = canvas.height; setView(this.W > this.H); this.hud = new Hud(hudCanvas); this.cam = new THREE.PerspectiveCamera(40, this.W / this.H, .1, 700); this.cams = [this.cam, new THREE.PerspectiveCamera(40, 1, .1, 700)]; }
  async init(opt = {}) {
    await Promise.all(FONTS.map(f => document.fonts.load(f, '主役ルカク0123'))); await loadMocap(); const sc = this.scene; this.st = new Stage(this.cv, this.W, this.H, { samples: opt.samples ?? 4, world: sc.world }); this.fx = new FX(this.st); this.fx.H = this.H; this.fx.cam = this.cam; if (opt.lod) this.st.lodBias = opt.lod; this.A = {}; this.list = [];
    const figs = {}; await Promise.all([...new Set(sc.cast.map(c => c.fig))].map(async f => (figs[f] = await loadFigure(f)))); const tr = sc.tracks;
    for (const c of sc.cast) { const T = c.track || tr[c.key]; if (!T) throw new Error('no track ' + c.key); const a = new Actor(c.key, figs[c.fig], c.kit, T, this.st.S, c.o || {}); a.team = c.team; a.key = c.key; a.label = c.label; a.off = !!c.off; this.st.addFigure(a.f); a.prepare(c.face || sc.face); if (c.ghost) { a.ghost = true; a.f.mat.transparent = true; a.f.shadow = false; const d = new THREE.Mesh(a.f.fig.geos[0], new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: a.f.mat.vertexShader, fragmentShader: 'precision highp float; layout(location=0) out vec4 o; void main(){ o=vec4(0.); }', uniforms: a.f.u, side: THREE.DoubleSide })); d.material.colorWrite = false; d.frustumCulled = false; d.renderOrder = 5.5; a.f.mesh.renderOrder = 6; a.f.pre = d; this.st.scene.add(d); } this.A[c.key] = a; this.list.push(a); }
    if (sc.photos) await loadPhotos([...new Set(sc.photos.map(q => q[2]))]); this.ball = sc.ball(this.A); this.dur = sc.shots[sc.shots.length - 1].b; if (sc.setup) sc.setup(this); return this;
  }
  setCam(c, spec, W = this.W, H = this.H) { c.fov = spec.fov ?? 40; c.aspect = W / H; c.near = spec.near ?? .12; c.far = 700; c.position.copy(W3(...spec.p)); c.up.set(0, 1, 0); if (spec.north !== undefined) c.up.set(Math.cos(spec.north), 0, -Math.sin(spec.north)); c.lookAt(W3(...spec.l)); if (spec.roll) c.rotateZ(spec.roll); c.updateProjectionMatrix(); c.projectionMatrix.elements[8] -= spec.side || 0; c.projectionMatrix.elements[9] -= spec.up ?? VIEW.up; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld(); }
  // place everything for play time P
  pose(P, ctx) { const st = this.st, b = this.ball.at(P, this); st.ball.position.copy(b.p); if (b.q) st.ball.quaternion.copy(b.q); ctx.ball = b.p; ctx.P = P; for (const a of this.list) if (a.f.mesh.visible || a.always) a.update(P, b.p); if (this.ball.late) { const l = this.ball.late(P, this); if (l) { st.ball.position.copy(l); ctx.ball = l; } } }
  draw(t) {
    const sc = this.scene, st = this.st, S = st.S, hud = this.hud, fx = this.fx; let k = sc.shots.findIndex(s => t < s.b); if (k < 0) k = sc.shots.length - 1; const s = this.dbg || sc.shots[k]; const tt = t - s.a, u = clamp(tt / (s.b - s.a)); const ctx = { t, tt, u, s, film: this, A: this.A, fx, hud, cam: this.cam, st };
    const ph = this.dbg || this.noHud ? [] : photosAt(sc.photos, t), scan = ph.length > 0 && ph.every(q => (q[3]?.scan && t > q[1] - q[3].scan) || (q[3]?.into && t < q[0] + q[3].into)); if (ph.length && !scan) { hud.clear(); ctx.P = s.play(tt, u, ctx); drawPhotos(hud, ph, t); if (s.hud && ph.some(q => q[3] && q[3].hud)) s.hud(ctx, ctx.P); if (sc.over) sc.over(ctx, ctx.P); return ctx; }
    hud.clear(); const reset = () => { fx.reset(); S.uCalm.value = 1; S.uExpo.value = 1; st.world.blades.visible = false; st.world.crowdU.uCheer.value.set(.12, .12); st.world.nets.forEach(n => (n.mat.uniforms.uAmp.value = 0)); st.ball.mat.uniforms.uGlowB.value = 0; st.ball.visible = true; st.keyR = 14; for (const a of this.list) { a.visible = !a.ghost && !a.off; a.f.u.uDim.value = 1; a.f.u.uGlow.value.setRGB(0, 0, 0); a.f.u.uFlash.value.set(0, 0, 0, 0); a.f.u.uGhost.value.set(0, 0, 0, 0); a.f.u.uAlpha.value = 1; if (a.f.pre) a.f.pre.visible = false; } };
    const out = { bloom: .11, vig: .36, grain: .020, sat: 1.0, gain: this.gain ?? 1.75 }; const n = this.preview ? 1 : Math.min(this.mbMax || 99, (typeof s.mb === 'function' ? s.mb(tt) : s.mb) || 1), sh = s.shutter ?? .55;
    if (n > 1) st.begin(); let views;
    for (let j = 0; j < n; j++) { const t2 = t + (n > 1 ? ((j + .5) / n - .5) * sh / FPS : 0); ctx.t = t2; ctx.tt = clamp(t2 - s.a, 0, s.b - s.a); ctx.u = clamp(ctx.tt / (s.b - s.a)); S.uTime.value = t2; reset(); const P = s.play(ctx.tt, ctx.u, ctx); if (s.look) s.look(ctx, P); this.pose(P, ctx); let cam = s.cam(ctx, P); const wp = this.dbg ? null : whip(sc.whips, t2); if (wp) { const c = Math.cos(wp.turn), i = Math.sin(wp.turn), x = cam.l[0] - cam.p[0], y = cam.l[1] - cam.p[1]; cam = { ...cam, l: [cam.p[0] + x * c - y * i, cam.p[1] + x * i + y * c, cam.l[2]] }; } this.setCam(this.cam, cam); this.spec = cam; if (s.fx) s.fx(ctx, P); for (const a of this.list) if (a.f.pre) { a.f.pre.visible = a.visible; a.f.pre.geometry = a.f.mesh.geometry; } const F = cam.focus ? W3(...cam.focus) : W3(cam.l[0], cam.l[1], 0); st.shadows(F, (cam.sh ?? 32) * VIEW.sh); views = s.views ? s.views(ctx, P) : [{ cam: this.cam }]; st.scenePass(views); if (n > 1) st.accumulate(1 / n, this.cam, cam.dof); }
    ctx.t = t; ctx.tt = tt; ctx.u = u; const c = this.spec; st.finish({ cam: this.cam, t, dof: c.dof && !this.preview ? c.dof : null, ...out, ...(s.grade ? s.grade(ctx) : {}), ...(n > 1 ? { src: st.acc.texture } : {}) });
    if (!this.noHud) { hud.under(this.cv); const wp = this.dbg ? null : whip(sc.whips, t); if (wp) hud.smear(this.cv, wp.px); if (!this.dbg) { hud.shade(this.shade ?? .7); if (scan) scanOver(hud, this.hud2 ||= new Hud(Object.assign(document.createElement('canvas'), { width: hud.c.width, height: hud.c.height })), ph, t); if (s.hud) s.hud(ctx, ctx.P); if (sc.over) sc.over(ctx, ctx.P); if (sc.photos) for (const q of sc.photos) if (!q[3]?.scan && !q[3]?.soft && t >= q[1] - 1e-4 && t < q[1] + .2) hud.flash(.55 * Math.exp(-(t - q[1]) * 24)); } } return ctx;
  }
}
