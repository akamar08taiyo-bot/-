// 19 July 2026, World Cup final, Spain 1-0 Argentina after extra time, minute 106: seven defenders run to the goal, Ferran Torres stays behind and is free.
// Play clock 0 = Ferran's shot.  CROSS = Porro, HEAD = Nico Williams nods it back, NETT = in the net.
// Tracks measured on eight stills with a known second and one of another camera (data/ferran.json, +-0.3 to 0.5 m); AIR = the still 0.5 s after the cross, used whenever the picture stands.
import tracks from '../../data/ferran.json';
import { ESP26, ARG26, GK, REF, HAIR, sk } from './kits.js';
import { Ball, roll, fly, free, toe, meet, jointAt } from '../engine/ball.js';
import { turn, keyed, POSES } from '../engine/player.js';
import { mixCam, fit } from '../engine/film.js';
import { clamp, lerp, sstep, ease } from '../engine/util.js';
import { dense } from '../engine/track.js';
import { separate } from '../engine/separate.js';
import { plan, timeline, captions, dim, glow, headOf, ballFx, GOLD } from './common.js';
import { WHITE, PI, C, hold, clocks, hide, all, count, lunge, arms, spark, netHit, word, label, maybe, steps, GREY } from './helpers.js';

export const CROSS = -3.45, AIR = -2.95, HEAD = -1.38, DROP = -.75, SHOT = 0, NETT = .31, ES = '#ff8f7e', AR = '#a8dcff', R = .11;
export const DROPB = [-47.2, -5.5, R], SB = [-44.95, -5.1, .32], G = [-52.5, -1.3, 1.9], NET = [-53.95, -.55, 2.0], LINE18 = -36;
const T0 = { ...tracks }, T = separate(T0, Object.keys(T0), .62, { heavy: ['ferran', 'nico', 'gk', 'porro'], pairs: { 'merino-a19': .56, 'merino-a2': .56 } });
const at0 = (k, t) => { const q = T[k], i = clamp((t - q.t0) / q.dt, 0, q.x.length - 1) | 0; return [q.x[i], q.y[i]]; };
// "what if": number 17 goes with Ferran, one step on the goal side of him
T.a17_g = dense([[-4.6, ...at0('a17', -4.6)], [-4, ...at0('a17', -4)], [CROSS, ...at0('a17', CROSS)], ...[-2.1, -1.6, -1.1, -.6, -.2, .2, .8].map((t, i) => { const q = at0('ferran', t), k = [.55, .85, 1, 1, 1, 1, 1][i], p = at0('a17', CROSS); return [t, lerp(p[0], q[0] - .80, k), lerp(p[1], q[1] + 1.05, k)]; }), [2.4, -47.4, -6.0]], -4.6, 2.4);
const { crouch, dive, floored, rise: up1 } = POSES, rise = (a, h) => s => h * Math.max(0, 1 - (s / a) ** 2);
const SET = { pitch: .12, j: { LeftUpLeg: [-.6, 0, .14], LeftLeg: [.85, 0, 0], RightUpLeg: [-.6, 0, -.14], RightLeg: [.85, 0, 0], LowerBack: [.25, 0, 0], LeftArm: [-.3, 0, .55], RightArm: [-.3, 0, -.55] } };
const BIG = { pitch: .02, j: { LeftUpLeg: [-.35, 0, .32], RightUpLeg: [-.35, 0, -.32], LeftLeg: [.55, 0, 0], RightLeg: [.55, 0, 0], LeftArm: [-.35, 0, 1.15], RightArm: [-.35, 0, -1.15], LowerBack: [.12, 0, 0] } };
// faces turned to the ball between two play times
const toBall = (k, a, b, w = .8) => t => { const q = at0(k, t), e = clamp((t - CROSS) / (HEAD - CROSS)), f = clamp((t - HEAD) / (SHOT - HEAD)), bx = t < HEAD ? lerp(-31, -49.7, e) : lerp(-49.7, -46.2, f), by = t < HEAD ? lerp(18.5, -4, e) : lerp(-4, -5.2, f); return [Math.atan2(bx - q[0], -(by - q[1])), hold(t, a, b, .4, .4) * w]; };

const cast = [
  C('ferran', 'eur_std', ESP26(7, HAIR.bk, { beard: .45, boots: '#f08a4a' }), 'S', 'フェラン', { turn: 11, yaw: t => (t < -.45 ? toBall('ferran', -4.2, -.9, .75)(t) : [-1.05, hold(t, -.35, .35, .3, .4)]),
    acts: [{ clip: 'kick2', c: 2.93, mirror: true, at: SHOT, before: .34, after: .42, in: .20, out: .45 }, arms(1.9, { before: .8, after: 3, up: 1.4 })] }),
  C('nico', 'afr_std', ESP26(17, HAIR.bk, { skin: sk.dk, beard: .1, boots: '#f2e04a' }), 'S', 'ニコ', { turn: 11, yaw: t => [-2.85, hold(t, -1.68, -1.18, .35, .45)],
    acts: [{ clip: 'jump16b', c: 2.10, at: HEAD - .02, before: .36, after: .26, in: .20, out: .34, y: rise(.34, .08), lean: () => .10, pose: (p, s, w) => { const snap = sstep(-.12, .03, s), back = sstep(-.34, -.12, s) * (1 - snap); turn(p, 'Spine', (-.18 * back + .16 * snap) * w, -.35 * snap * w); turn(p, 'Neck', (-.12 * back + .14 * snap) * w, -.55 * snap * w); turn(p, 'LeftArm', 0, 0, .50 * w); turn(p, 'RightArm', 0, 0, -.60 * w); } }] }),
  C('porro', 'eur_std', ESP26(12, HAIR.bk, { beard: .2, boots: '#f2f4f5' }), 'S', 'ポロ', { turn: 11, yaw: t => [lerp(-2.3, -2.65, sstep(-3.9, CROSS, t)), hold(t, -3.75, -3.2, .3, .5)], acts: [{ clip: 'kick6', c: 3.42, at: CROSS, before: .34, after: .36, in: .22, out: .45 }] }),
  C('merino', 'eur_tall', ESP26(6, HAIR.bk, { beard: .15, boots: '#f2f4f5' }), 'S', 'メリーノ', { turn: 10, yaw: toBall('merino', -4.0, -1.6, .55) }),
  C('rodri', 'eur_tall', ESP26(16, HAIR.db, { beard: .3 }), 'S', '16番', { turn: 9, yaw: toBall('rodri', -4.4, .6, .8) }),
  C('e20', 'eur_std', ESP26(20, HAIR.db), 'S', '20番', { turn: 9, yaw: toBall('e20', -4.4, .6, .8) }),
  C('cucu', 'eur_std', ESP26(24, HAIR.db, { beard: .4 }), 'S', '24番', { turn: 9, yaw: toBall('cucu', -4.4, .6, .8) }), C('wing', 'eur_std', ESP26('', HAIR.bk), 'S', '', { turn: 10 }),
  C('a26', 'eur_std', ARG26(26, HAIR.bk), 'A', '26番', { turn: 10, yaw: toBall('a26', -4.0, -1.8, .5) }), C('a19', 'eur_tall', ARG26(19, HAIR.bk, { beard: .35 }), 'A', '19番', { turn: 10 }),
  C('a2', 'eur_std', ARG26(2, HAIR.bk), 'A', '2番', { turn: 10 }), C('a6', 'eur_std', ARG26(6, HAIR.bk, { beard: .3 }), 'A', '6番', { turn: 10 }), C('a5', 'eur_std', ARG26(5, HAIR.bk, { beard: .25 }), 'A', '5番', { turn: 9, yaw: toBall('a5', -4.4, .6, .7) }),
  C('a17', 'eur_std', ARG26(17, HAIR.bk), 'A', '17番', { turn: 9, yaw: toBall('a17', -4.4, .2, .75) }), C('a11', 'eur_std', ARG26(11, HAIR.bk), 'A', '', { turn: 10 }), C('pres', 'eur_std', ARG26('', HAIR.bk), 'A', '', { turn: 10 }),
  C('gk', 'gk_eur', GK(23, '#54d873', HAIR.bk, { shirt2: '#2fae52', socks2: '#2fae52', num: '#14361f', glove: '#eef2e6', boots: '#f2f4f5', beard: .2 }), 'A', 'マルティネス', { crouch: .6, turn: 9, yaw: t => (t < -1.0 ? toBall('gk', -4.8, -1.0, .9)(t) : [1.25, 1]),
    acts: [keyed([[-4.6, SET], [-1.75, SET], [-1.42, BIG], [-1.1, BIG], [-.45, SET], [-.05, SET], [.16, dive('Left', .55, .18)], [.36, dive('Left', .92, .10)], [.62, floored('Left')], [3, floored('Left')]], { in: .25, out: .6 })] }),
  C('ref', 'eur_std', REF('#e8d23a'), 'R', '', { turn: 9 }),
  C('a17_g', 'eur_std', ARG26(17, HAIR.bk), 'A', '17番', { turn: 10, yaw: toBall('a17_g', -4.4, .2, .6), acts: [lunge(SHOT + .06, 'Right', .9)] }, { ghost: true }),
];

// ---------------------------------------------------------------- ball: cross, header back, the bounce, the left foot, the net
function makeBall(A) {
  const k0 = toe(A.porro, 'Right', CROSS), c0 = [k0[0], k0[1], .13], a0 = [-34.0, 23.3, R];
  const h = jointAt(A.nico, 'Head', HEAD), y = A.nico.s(A.nico.dyaw, HEAD), f = [Math.sin(y), -Math.cos(y)], h1 = [h[0] + f[0] * .14 + .10, h[1] + f[1] * .14, h[2] + .17];
  const S = [free(-20, -4.55, () => a0), roll(-4.55, CROSS, a0, c0, .3), fly(CROSS, HEAD, c0, h1, { spin: 5, k: .06, g: .9 }), fly(HEAD, DROP, h1, DROPB, { spin: 3, k: .02 }), fly(DROP, SHOT, DROPB, SB, { spin: 3, k: .1, g: .55 }),
    fly(SHOT, NETT, SB, G, { spin: 4, k: .05 }), fly(NETT, NETT + .07, G, NET, { spin: 2 }), free(NETT + .07, 60, t => { const s = t - NETT - .07, u = 1 - Math.exp(-s * 2.4); return [NET[0] - .2 * u, NET[1] + .15 * u, R + Math.max(0, NET[2] - R - 4.2 * s * s)]; })];
  const B = new Ball(S); Object.assign(B, { c0, h1 }); return B;
}
function setup(film) { const A = film.A, B = film.ball; meet(A.porro, CROSS, B.pos(CROSS), { side: 'Right', w: .4 }); meet(A.ferran, SHOT, B.pos(SHOT), { side: 'Left', w: .4 }); A.a17_g.f.mesh.renderOrder = 4.7; A.a17_g.f.pre.renderOrder = 4.6; }

// ---------------------------------------------------------------- cuts and voice
const { X, TL, shot } = plan([
  ['cov', 2.6, ['g01', .1]], ['goal0', 2.1],
  ['seven', 5.1, ['g61', .15]], ['runF', 5.0, ['g04', .1]], ['ferP', 1.5],
  ['porP', 2.0, ['g11', .05]], ['line', 3.8, ['g14', .25]], ['four', 3.4, ['g15', .1]],
  ['run5', 3.7, ['g62', .1]], ['fk', 1.5],
  ['nicP', 1.5, ['g18', .05]], ['head', 3.5], ['away', 4.8, ['g19', .1]], ['ferR', 1.25, ['g21', .1]], ['run13', 3.7], ['shoot', 2.5, ['g22', .1]], ['zg', 3.4], ['zj', 2.1],
  ['if0', 1.5, ['g24', .1]], ['if1', 1.9], ['if2', 2.7, ['g25', .1]], ['if3', 4.9, ['g26', .1]],
  ['again', 4.6],
  ['enzP', 2.6, ['g27', .1]], ['zenz', 2.7],
  ['next', 4.1, ['g31', .1]], ['stay', 2.75, ['g32', .1]],
  ['lawC', 2.4, ['g33', .1]], ['lawP', 2.65], ['last', 3.05, ['l16', .1]], ['loop', .5],
]);
const { at, end, ph } = timeline(TL);

const veil = (c, a, y) => { const g = c.hud.g, G_ = g.createLinearGradient(0, 0, 0, y); G_.addColorStop(0, `rgba(4,8,22,${a})`); G_.addColorStop(.7, `rgba(4,8,22,${a * .8})`); G_.addColorStop(1, 'rgba(4,8,22,0)'); g.fillStyle = G_; g.fillRect(0, 0, 1080, y); };
const place = (c, s, a = 1) => c.hud.text(s, 77, 1590, { font: '900 40px "Zen Kaku Gothic New"', c: '#e6edfa', a, lv: 1 });
const net = (c, P) => netHit(c, P - NETT, 0, NET, .55);
const ring = (c, k, P, col, o = {}) => c.fx.ring(...c.A[k].at(P), { r: .9, c: col, w: .08, ...o });
const hero = (c, k, P, o = {}) => { const [x, y] = c.A[k].at(P); c.fx.ring(x, y, { r: 1.0, c: GOLD, dash: 5, w: .08, a: o.a ?? 1 }); if (o.h !== 0) c.fx.pillar(x, y, { c: GOLD, h: o.h ?? 6, a: (o.pa ?? .55) * (o.a ?? 1) }); };
const score = (c, a, s, sub, o = {}) => c.hud.score({ a, y: 480, top: 'ワールドカップ 決勝', l: 'スペイン', r: 'アルゼンチン', s, lc: '#c2202b', rc: '#6fb7e6', sub, ...o });
const tag = (c, k, s, col, o = {}) => c.hud.tag(headOf(c.A[k]), s, c.cam, { c: col, size: 58, big: 1, ...o });
const VIEW = (pt, az, el, o = {}) => fit(pt.map(p => (p.length > 2 ? p : [...p, 0])), az, el, { fov: 36, box: [50, 620, 1030, 1300], ...o });
const DEF = ['gk', 'a26', 'a19', 'a2', 'a6', 'a5', 'a17'], ATT = ['ferran', 'merino', 'nico'], MID = ['a19', 'a2', 'a6'], FAR = ['wing', 'a11', 'pres', 'porro', 'cucu', 'ref', 'rodri', 'e20'];
const way = (a, t0, t1) => { let L = 0, p = a.at(t0); for (let i = 1; i <= 40; i++) { const q = a.at(lerp(t0, t1, i / 40)); L += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; } return L; };
const num = (c, v, u, t0, x, y, z, o = {}) => { const k = ease.out(clamp((c.t - t0) / .16)); if (k > 0) c.hud.num(v, u, x, y, { size: z * (1.2 - .2 * k), align: 'center', c: GOLD, ...o, a: k * (o.a ?? 1) }); };
const off = (c, ...k) => hide(c, 'a17_g', ...k);
const AREA = [[-52.5, -20.16], [LINE18, -20.16], [LINE18, 20.16], [-52.5, 20.16]];
const box18 = (c, k, o = {}) => { if (k > 0) c.fx.path([[LINE18, -20.16], [LINE18, lerp(-20.16, 20.16, k)]], { c: GOLD, w: .22, a: .95, ...o }); };
const ROOM = [[-52.5, -12.5], [-52.5, 12.5], [-34.6, -12.5], [-34.6, 12.5]], NEARF = [[-40.5, -3], [-40.5, 8], [-31.5, -3], [-31.5, 8]];
const ballPath = (c, a, b, P, o = {}) => { const t1 = Math.min(b, P); if (t1 > a + .01) { const L = count(28, (i, n) => c.film.ball.pos(lerp(a, t1, i / (n - 1)))); c.fx.path(L.map(p => p.slice(0, 2)), { c: GOLD, w: .16, a: .95, ...o }); } };
function ghosts(c) { hide(c, 'a17', ...FAR.filter(n => !/rodri|e20/.test(n))); const g = c.A.a17_g; g.visible = true; g.f.u.uGhost.value.set(1, .82, .35, .12); g.f.u.uAlpha.value = .9; }

const shots = [
  shot('cov', { play: () => -4.2 }), shot('goal0', { play: () => -4.2 }),
  // ---- seven men and three, and nobody beside Ferran
  shot('seven', { play: t => AIR + t * .012, mb: 2, look: c => { off(c, ...FAR); dim(c.film, .55, [...DEF, ...ATT]); const k = sstep(ph('g61', 1) - .1, ph('g61', 1) + .4, c.t); if (k > 0) { dim(c.film, lerp(.55, .42, k), ['ferran', 'a17']); glow(c.A.ferran, .14 * k); } },
    cam: c => { const k = ease.io(clamp((c.t - ph('g61', 1) + .15) / 1.0)); return mixCam(mixCam(VIEW(ROOM, 4, 42), VIEW(ROOM, 0, 48), ease.io(clamp(c.tt / 2.4))), VIEW(NEARF, -14, 36), k); },
    fx: (c, P) => { c.fx.poly(AREA, { c: WHITE, a: .08 }); const t1 = ph('g61', 0) + .55, q = 1 - sstep(ph('g61', 1), ph('g61', 1) + .4, c.t); DEF.forEach((n, i) => { const k = ease.back(clamp((c.t - t1 - i * .12) / .22)); if (k > 0) ring(c, n, P, AR, { r: 1.05 * k, fill: .40, w: .1, a: n === 'a17' ? 1 : .25 + .75 * q }); }); ring(c, 'merino', P, ES, { a: q * sstep(.3, .6, c.tt) }); ring(c, 'nico', P, ES, { a: q * sstep(.3, .6, c.tt) });
      const z = sstep(ph('g61', 2) - .2, ph('g61', 2) + .3, c.t); hero(c, 'ferran', P, { h: 6, a: Math.max(.35 * sstep(.3, .6, c.tt), z) }); if (z > 0) c.fx.zone(...c.A.ferran.at(P), { r: 3.3 * ease.back(z), c: GOLD, a: .55 }); },
    hud: c => { const t1 = ph('g61', 0) + .55, n = clamp(Math.floor((c.t - t1) / .12) + 1, 0, 7), q = 1 - sstep(ph('g61', 1) - .1, ph('g61', 1) + .15, c.t); if (n > 0 && q > 0) c.hud.num(String(n), '人', 540, 470, { size: 420, align: 'center', c: AR, a: q }); tag(c, 'ferran', 'フェラン', GOLD, { t: c.t - ph('g61', 1) - .2, dx: 60 }); word(c, 'だれも いない', ph('g61', 2) - .05, { y: 440, size: 138, c: GOLD }); } }),
  // ---- everybody runs to the goal, one stays
  shot('runF', { play: 0, mb: 4, look: c => { off(c, ...FAR); dim(c.film, .5, [...DEF, ...ATT]); glow(c.A.ferran, .14); }, cam: c => mixCam(VIEW(ROOM, 2, 40), VIEW([[-52.5, -10], [-52.5, 8], [-35.5, -10], [-35.5, 8]], -16, 34), ease.io(c.u)),
    fx: (c, P) => { for (const n of [...DEF.filter(n => !/gk|a17|a5/.test(n)), 'merino', 'nico']) { c.fx.trail(c.A[n], CROSS, P, { c: /^a/.test(n) ? AR : ES, a: .9, w: .2 }); ring(c, n, P, /^a/.test(n) ? AR : ES, { r: .8 }); } hero(c, 'ferran', P, { h: 6 }); ballFx(c, { len: .3 }); },
    hud: c => { word(c, 'みんな 走る', ph('g04', 0) + .35, { y: 420, size: 130, a: 1 - sstep(ph('g04', 1) - .1, ph('g04', 1) + .1, c.t) }); tag(c, 'ferran', 'フェラン', GOLD, { t: c.t - ph('g04', 1) - .05, dx: 60 }); word(c, '残った 1人', ph('g04', 2) - .05, { y: 420, size: 160, c: GOLD }); } }),
  shot('ferP', { play: () => -1 }), shot('porP', { play: () => -1 }),
  // ---- the ruler: the line of the penalty area
  shot('line', { play: t => AIR - .04 + t * .016, mb: 2, look: c => { off(c, 'cucu', 'ref', 'e20', 'rodri'); dim(c.film, .5, ['ferran', 'porro', 'a17']); glow(c.A.ferran, .14); }, cam: c => mixCam(VIEW([[-52.5, -10], [-52.5, 21], [-30, -6], [-30, 21]], 10, 40), VIEW([[-41, -4], [-41, 8], [-31, -4], [-31, 8]], -8, 30), ease.io(clamp((c.tt - .3) / 1.5))),
    fx: (c, P) => { c.fx.poly(AREA, { c: WHITE, a: .07 }); box18(c, ease.io(clamp((c.t - ph('g14', 1) + .2) / .7))); hero(c, 'ferran', P, { h: 6, a: sstep(.1, .5, c.tt) }); },
    hud: c => { tag(c, 'ferran', 'フェラン', GOLD, { t: c.t - ph('g14', 0) - .5, dx: 60 }); word(c, '線の上', ph('g14', 2) - .05, { y: 440, size: 190, c: GOLD }); } }),
  shot('four', { play: t => AIR + t * .01, mb: 2, look: c => { off(c, 'cucu', 'ref', 'e20', 'rodri', 'porro', 'wing', 'pres', 'a11'); dim(c.film, .5, ['ferran', 'a17']); glow(c.A.ferran, .12); glow(c.A.a17, .08, AR); }, cam: c => mixCam(VIEW([[-41, -4], [-41, 8], [-31, -4], [-31, 8]], -8, 30), VIEW([[-38.5, -3], [-38.5, 5.6], [-32.5, -3], [-32.5, 5.6]], 6, 44), ease.io(c.u)),
    fx: (c, P) => { ring(c, 'a17', P, AR, { r: 1.0, fill: .35 }); hero(c, 'ferran', P, { h: 0 }); const a = c.A.ferran.at(P), b = c.A.a17.at(P), k = ease.io(clamp((c.t - ph('g15', 0) - .7) / .5)); if (k > 0) c.fx.path([a, [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]], { c: GOLD, w: .2, a: 1 }); },
    hud: c => { tag(c, 'a17', '17番', AR, { t: c.tt - .3, dx: -40 }); tag(c, 'ferran', 'フェラン', GOLD, { t: c.tt - .1, dx: 60 }); num(c, '4', 'm', ph('g15', 1) - .05, 540, 480, 430); } }),
  // ---- the defenders' five metres
  shot('run5', { play: 0, mb: 4, look: c => { off(c, ...FAR, 'a5'); dim(c.film, .5, [...MID, 'merino', 'ferran']); MID.forEach(n => glow(c.A[n], .08, AR)); }, cam: c => mixCam(VIEW([[-50, -5], [-50, 8], [-38, -5], [-38, 8]], -52, 24), VIEW([[-50, -4], [-50, 7], [-40, -4], [-40, 7]], -34, 30), ease.io(c.u)),
    fx: (c, P) => { for (const n of MID) { c.fx.trail(c.A[n], CROSS, P, { c: AR, a: 1, w: .26 }); ring(c, n, P, AR, { r: .9, fill: .3 }); } ballFx(c, { len: .3 }); }, hud: c => { const t1 = ph('g62', 1) + .95; word(c, 'ゴールへ 走る', ph('g62', 1) - .1, { y: 420, size: 130, a: 1 - sstep(t1 - .15, t1, c.t) }); num(c, '5', 'm', t1, 540, 480, 420, { c: AR }); } }),
  shot('fk', { play: () => -1, hud: c => place(c, 'この試合　客席からの映像', clamp(c.tt / .15)) }),
  // ---- Nico does not shoot
  shot('nicP', { play: () => -1 }),
  shot('head', { play: 0, mb: 5, shutter: .45, look: c => { off(c, ...FAR, 'a6', 'a2', 'a19', 'merino', 'a5', 'a17'); dim(c.film, .66, ['nico', 'gk']); }, cam: c => ({ ...mixCam({ p: [-47.2, -11.6, 1.5], l: [-50.0, -5.2, 1.35], fov: 46 }, { p: [-46.6, -11.2, 1.35], l: [-49.5, -5.2, 1.15], fov: 46 }, ease.io(c.u)), up: -.04, near: .08, sh: 12 }),
    fx: (c, P) => { ballFx(c, { len: .14 }); spark(c, c.film.ball.h1, (P - HEAD) / .12); ballPath(c, HEAD, DROP, P, { w: .1 }); }, hud: c => { word(c, '打たない', ph('g18', 1), { y: 400, size: 170, a: 1 - sstep(ph('g18', 2) - .05, ph('g18', 2) + .1, c.t) }); word(c, 'うしろへ', ph('g18', 2) + .25, { y: 400, size: 190, c: GOLD }); } }),
  // ---- the ball goes one way, the defenders the other
  shot('away', { play: 0, mb: 3, look: c => { off(c, ...FAR, 'a5'); dim(c.film, .46, [...MID, 'gk', 'nico', 'ferran']); MID.forEach(n => glow(c.A[n], .08, AR)); }, cam: c => mixCam(VIEW([[-53, -9], [-53, 6], [-37.5, -9], [-37.5, 6]], 0, 50, { box: [60, 620, 1020, 1240] }), VIEW([[-53, -9], [-53, 5], [-38.5, -9], [-38.5, 5]], -10, 58, { box: [60, 620, 1020, 1240] }), ease.io(c.u)),
    fx: (c, P) => { for (const n of [...MID, 'gk']) { const [x, y] = c.A[n].at(P), k = ease.out(clamp((c.t - ph('g19', 2) + .1) / .4)); ring(c, n, P, AR, { r: .8, fill: .3 }); if (k > 0) c.fx.arrow([x - .7, y], [x - .7 - 2.1 * k, y], { c: AR, w: .28, a: 1 }); } const k = ease.io(clamp((c.t - ph('g19', 1) + .2) / .7)); if (k > 0) c.fx.arrow([-49.6, -4.2], [lerp(-49.6, -44.6, k), lerp(-4.2, -5.9, k)], { c: GOLD, w: .42, a: 1 }); hero(c, 'ferran', P, { h: 4, a: .8 }); ballFx(c, { len: .3 }); },
    hud: c => word(c, '逆 向き', ph('g19', 3) - .05, { y: 430, size: 210, c: GOLD }) }),
  // ---- thirteen metres
  shot('ferR', { play: () => -1 }),
  shot('run13', { play: 0, mb: 4, look: c => { off(c, ...FAR.filter(n => n !== 'porro')); dim(c.film, .5, ['ferran']); glow(c.A.ferran, .16); }, cam: c => mixCam(VIEW([[-49, -8], [-49, 5], [-34, -8], [-34, 5]], -26, 32), VIEW([[-50, -8.5], [-50, 3], [-37, -8.5], [-37, 3]], -44, 26), ease.io(c.u)),
    fx: (c, P) => { const z = 1 - sstep(-.5, -.1, P); c.fx.zone(-45.6, -5.0, { r: 2.7 * ease.back(clamp(c.tt / .4)), c: GOLD, a: .5 * z }); c.fx.trail(c.A.ferran, CROSS, P, { c: GOLD, a: 1, w: .32 }); hero(c, 'ferran', P, { h: 5 }); ballFx(c, { len: .25 }); ring(c, 'a17', P, AR, {}); },
    hud: (c, P) => { tag(c, 'ferran', 'フェラン', GOLD, { t: c.tt - .1, dx: 60 }); if (c.t > ph('g21', 1)) c.hud.num(String(Math.min(12, Math.round(way(c.A.ferran, CROSS, P)))), 'm', 540, 480, { size: 400, align: 'center', c: GOLD, a: clamp((c.t - ph('g21', 1)) / .15) }); } }),
  shot('shoot', { play: 0, mb: 6, shutter: .42, look: c => { off(c, ...FAR, 'nico', 'a26', 'a5', 'a6'); dim(c.film, .74, ['ferran', 'gk']); }, cam: c => ({ ...mixCam({ p: [-41.0, -8.6, 1.7], l: [-48.2, -3.9, .25], fov: 46 }, { p: [-41.4, -8.0, 1.75], l: [-48.8, -3.3, .45], fov: 43 }, ease.io(c.u)), up: -.03, near: .08, sh: 14 }), fx: (c, P) => { net(c, P); ballFx(c, { len: .14 }); spark(c, SB, P / .12); }, hud: (c, P) => { word(c, '左足', ph('g22', 0) + .05, { y: 400, size: 200, c: GOLD }); if (P > NETT) c.hud.flash(.5 * Math.exp(-(P - NETT) * 9)); } }),
  shot('zg', { play: () => 2, hud: c => place(c, 'その瞬間　スペイン側の客席', clamp(c.tt / .15)) }),
  shot('zj', { play: () => 2, hud: c => { score(c, clamp((c.tt - .05) / .14), '1 – 0', '延長 106分　フェラン', { y: 420, rs: 42 }); } }),
  // ---- what if 17 had gone with him
  shot('if0', { grade: () => GREY, play: () => -2, hud: c => maybe(c, .05) }),
  shot('if1', { grade: () => GREY, play: 0, mb: 3, look: c => ghosts(c), cam: c => mixCam(VIEW([[-49, -8], [-49, 5], [-34, -8], [-34, 5]], -10, 40), VIEW([[-50, -8.5], [-50, 3], [-37, -8.5], [-37, 3]], -20, 36), ease.io(c.u)), fx: (c, P) => { ring(c, 'a17_g', P, GOLD, { r: 1.0, fill: .35, dash: 5 }); c.fx.trail(c.A.a17_g, CROSS, P, { c: GOLD, a: .9, w: .2 }); ring(c, 'ferran', P, ES, {}); }, hud: c => tag(c, 'a17_g', '17番', GOLD, { t: c.tt - .1, dx: -50 }) }),
  shot('if2', { grade: () => GREY, play: 0, mb: 3, look: c => ghosts(c), cam: c => mixCam(VIEW([[-53, -8], [-53, 3.5], [-43, -8], [-43, 3.5]], 14, 30), VIEW([[-53, -8], [-53, 3.5], [-43.5, -8], [-43.5, 3.5]], 22, 34), ease.io(c.u)), fx: (c, P) => { ring(c, 'a17_g', P, GOLD, { r: 1.0, fill: .4, dash: 5 }); ring(c, 'ferran', P, ES, {}); const k = ease.io(clamp((c.tt - .5) / .6)); if (k > 0) { const q = c.A.a17_g.at(P); c.fx.path([SB.slice(0, 2), [lerp(SB[0], q[0] + .35, k), lerp(SB[1], q[1] - .1, k)]], { c: WHITE, w: .16, dash: .5, a: .9 }); } }, hud: c => word(c, '打ちにくい', ph('g25', 1) - .1, { y: 420, size: 150 }) }),
  shot('if3', { grade: () => GREY, play: 0, mb: 2, look: c => { ghosts(c); dim(c.film, .6, ['rodri', 'e20']); const k = sstep(ph('g26', 1), ph('g26', 1) + .3, c.t); glow(c.A.rodri, .14 * k); glow(c.A.e20, .14 * k); }, cam: c => mixCam(VIEW([[-50, -8], [-50, 8], [-38, -8], [-38, 8]], 0, 42), VIEW([[-48, -9], [-48, 13], [-27, -9], [-27, 13]], 0, 46), ease.io(clamp(c.tt / 1.5))),
    fx: (c, P) => { box18(c, 1, { a: .6 }); ring(c, 'a17_g', P, GOLD, { r: .9, dash: 5 }); ['e20', 'rodri'].forEach((n, i) => { const k = ease.back(clamp((c.t - ph('g26', 2) - i * .25) / .25)); if (k > 0) { ring(c, n, P, ES, { r: 1.2 * k, fill: .45, w: .12 }); c.fx.zone(...c.A[n].at(P), { r: 3.6 * k, c: ES, a: .5 }); } }); }, hud: c => { tag(c, 'e20', '20番', ES, { t: c.t - ph('g26', 2), dx: -40 }); tag(c, 'rodri', '16番', ES, { t: c.t - ph('g26', 2) - .25, dx: 50 }); num(c, '2', '人', ph('g26', 2) + .25, 540, 470, 400, { c: ES }); } }),
  // ---- once more at real speed from the other side
  shot('again', { play: t => -3.75 + t, mb: 5, look: c => { off(c); dim(c.film, .92, []); }, cam: (c, P) => { const o = { box: [40, 620, 1040, 1420] }, a = VIEW([[-52.5, -7], [-52.5, 20], [-30, -7], [-30, 20]], 34, 26, o), b = VIEW([[-53.5, -8.5], [-53.5, 4], [-42.5, -8.5], [-42.5, 4]], 22, 20, o); return mixCam(a, b, ease.io(clamp((P + 3.2) / 2.2))); }, fx: (c, P) => { net(c, P); ballFx(c, { len: .18 }); }, hud: (c, P) => { if (P > NETT) c.hud.flash(.5 * Math.exp(-(P - NETT) * 9)); } }),
  // ---- ten men
  shot('enzP', { play: () => 2, hud: c => word(c, '10人 対 11人', ph('g27', 1) - .1, { y: 420, size: 150, c: AR }) }), shot('zenz', { play: () => 2, hud: c => place(c, '会場の大画面　2枚目の警告', clamp(c.tt / .15)) }),
  shot('next', { play: () => 2, hud: c => { place(c, 'この試合　客席からの映像', clamp(c.tt / .15)); word(c, 'クロスが 上がったら', ph('g31', 1) - .05, { y: 310, size: 100 }); word(c, 'うしろを 見る', ph('g31', 2) - .05, { y: 530, size: 150, c: GOLD }); } }),
  shot('stay', { play: 0, mb: 3, look: c => { off(c, ...FAR); dim(c.film, .46, ['ferran']); glow(c.A.ferran, .16); }, cam: c => mixCam(VIEW([[-52.5, -10], [-52.5, 8], [-34.5, -10], [-34.5, 8]], -4, 36), VIEW([[-42, -5], [-42, 6], [-34, -5], [-34, 6]], -12, 28), ease.io(c.u)), fx: (c, P) => { hero(c, 'ferran', P, { h: 7 }); }, hud: c => word(c, '走らない 1人', ph('g32', 1) - .1, { y: 420, size: 150, c: GOLD }) }),
  shot('lawC', { play: () => 2, hud: c => place(c, '試合後　金の紙ふぶき', clamp(c.tt / .15)) }), shot('lawP', { play: () => 2 }), shot('last', { play: () => 2 }), shot('loop', { play: () => 2 }),
];
const inv = clocks(shots, {
  [X.runF]: [[X.runF, CROSS - .05], [X.runF + .4, CROSS + .02], [X.runF + 3.4, HEAD - .05], [X.ferP, HEAD + .05]],
  [X.run5]: [[X.run5, CROSS], [X.run5 + .5, CROSS + .08], [X.run5 + 3.2, HEAD], [X.fk, HEAD + .04]],
  [X.head]: [[X.head, HEAD - .36], [X.head + 1.15, HEAD], [X.head + 1.55, HEAD + .05], [X.away, DROP - .04]],
  [X.away]: [[X.away, HEAD], [X.away + 1.2, HEAD + .12], [X.ferR, DROP - .08]],
  [X.run13]: [[X.run13, CROSS], [X.run13 + .5, CROSS + .45], [X.run13 + 3.2, -.10], [X.shoot, -.06]],
  [X.shoot]: [[X.shoot, -.34], [X.shoot + .9, 0], [X.shoot + 1.25, .05], [X.shoot + 1.75, NETT], [X.zg, .75]],
  [X.if1]: [[X.if1, CROSS], [X.if2, -.9]], [X.if2]: [[X.if2, -.5], [X.if2 + 1.1, -.04], [X.if3, .03]], [X.if3]: [[X.if3, -.06], [X.again, .03]],
  [X.stay]: [[X.stay, CROSS + .2], [X.lawC, HEAD - .1]],
});
// ---------------------------------------------------------------- real footage and photographs (credits: data/clips.json, data/photos.json)
const MEN = { colour: .95, dim: .42, blur: 6, con: 1.04 }, LIVE = { push: .03, slam: .04, flash: .35, hud: 1, top: .30, topTo: .4, gain: 1.0, sat: 1.02 };
const BAND = { ...LIVE, box: [0, 656, 1080, 608], edge: 60, foot: 60, wall: 1, back: .42, top: 0, topTo: 0 };
const PHOTOS = [
  [0, X.goal0, 'ferran', { ...MEN, at: [520, 1010], k: .86, name: 0, hud: 1, push: .06, slam: 0, flash: 0 }],
  [X.goal0, X.seven, 'z_goal', { ...BAND, box: [0, 760, 1080, 608], time: t => 1.1 + t }],
  [X.ferP, X.porP, 'ferran_k', { ...MEN, at: [560, 780], k: .84, name: 'フェラン', c: GOLD, hor: 1, nz: 200, nx: 540, ny: 400, ez: 76, push: .06 }],
  [X.porP, X.line, 'porro', { ...MEN, at: [560, 860], k: .86, name: 'ポロ', c: WHITE, hor: 1, nz: 250, nx: 540, ny: 400, ez: 80, push: .06 }],
  [X.fk, X.nicP, 'z_fk', { ...BAND, time: t => .4 + t }],
  [X.nicP, X.head, 'nico', { ...MEN, at: [540, 1010], k: .94, name: 'ニコ', c: WHITE, hor: 1, nz: 230, nx: 540, ny: 370, ez: 76, push: .05, without: ['main'] }],
  [X.ferR, X.run13, 'ferran', { ...MEN, at: [520, 960], k: .64, name: 0 }], [X.zg, X.zj, 'z_goal', { ...BAND, time: t => .1 + t }], [X.zj, X.if0, 'z_joy', { ...BAND, box: [0, 730, 1080, 608], time: t => .15 + t }],
  [X.if0, X.if1, 'z_wait', { ...BAND, box: [0, 730, 1080, 608], sat: .1, time: t => 3.4 + t }],
  [X.enzP, X.zenz, 'enzo', { ...MEN, at: [560, 800], k: .80, name: 0, hud: 1, push: .05 }], [X.zenz, X.next, 'z_enzo', { ...BAND, time: t => .2 + t }],
  [X.next, X.stay, 'z_fk', { ...BAND, box: [0, 700, 1080, 608], time: t => Math.min(3.7, t * .9) }],
  [X.lawC, X.lawP, 'z_cup', { ...BAND, time: t => 1.15 + t }], [X.lawP, X.last, 'champs', { ...LIVE, top: .2, topTo: .3, push: .05 }],
  [X.last, X.loop, 'ferran_k', { ...MEN, colour: .6, at: [540, 1040], k: .90, name: 0, dim: .28, blur: 12, push: .05, slam: .05, hud: 1 }],
  [X.loop, X.end, 'ferran', { ...MEN, at: [520, 1010], k: .84, name: 0, hud: 1, push: .04, flash: .4 }],
];
export const SH = Object.fromEntries(Object.keys(X).filter(k => k !== 'end').map(k => [k, shots.find(s => s.a === X[k])]));
export { X, inv, T, VIEW, DEF, ATT, MID, FAR, AREA, hero, ring, net, way, off, box18, ballPath, ghosts, cast, makeBall, setup };
const hit = (t, g = -4, o = {}) => [[t, 'tom', g, { wet: -8, ...o }], [t, 'sub', g - 3]], cut = (t, g = -9, r = 1) => [t - .02, 'swipe', g, { peak: 1, rate: r }], photo = t => [[t - .02, 'shutter', -2], ...hit(t, -3)];
// BOOM = when the stand understands (1.5 s into the real clip); RG = the goal of the run at real speed
const BOOM = X.zg + 1.45, RG = X.again + 3.75, KICKT = inv(X.shoot, 0), NETS = inv(X.shoot, NETT);
const sound = {
  music: { f: 'v1f.wav', at: 0, from: 0, duck: 7, g: [[0, 1], [X.seven, 0], [X.runF, 0], [X.ferP, 1], [X.line, -1], [X.run5, 0], [X.nicP, 1], [X.head, -2], [X.away, 0], [X.run13, 0], [X.shoot - .1, -2], [KICKT, -6], [NETS, -12], [X.zg, -14], [BOOM - .05, -12], [BOOM, 1], [X.if0 - .05, 0], [X.if0 + .15, -7], [X.again - .5, -9], [X.again - .02, -60], [RG - .03, -60], [RG - .005, .8], [X.enzP, -1], [X.next, -1], [X.stay, 0], [X.lawP, 1], [X.end - .5, 1], [X.end, -8]] },
  amb: [[0, -8], [X.goal0 - .05, -6], [X.goal0, 2], [X.goal0 + .55, 7], [X.seven - .05, 4], [X.seven + .1, -13], [X.runF, -6], [X.ferP, -10], [X.line, -12], [X.four, -13], [X.run5, -7], [X.fk, 1], [X.nicP, -10], [X.head, -6], [X.away, -7], [X.run13, -6], [X.shoot, -3], [NETS, 1], [X.zg, 1], [BOOM, 8], [X.zj, 7], [X.if0, -6], [X.if0 + .2, -15], [X.if1, -17], [X.again - .1, -17], [X.again + .03, 1], [RG - .7, 4], [RG, 6], [RG + .25, 8], [X.enzP - .05, 3], [X.enzP, -9], [X.zenz, 1], [X.next, -1], [X.stay, -8], [X.lawC, 4], [X.lawP, 3], [X.last - .05, 1], [X.last + .15, -13], [X.loop, -6], [X.end, -6]],
  mute: [[0, .6], [X.goal0, 0], [X.seven, .9], [X.runF, .5], [X.ferP, .9], [X.line, .9], [X.run5, .6], [X.fk, 0], [X.nicP, .9], [X.head, .4], [X.away, .5], [X.ferR, .9], [X.run13, .4], [X.shoot, .2], [X.zg, 0], [X.if0, .7], [X.if0 + .2, 1], [X.again - .05, 1], [X.again + .02, 0], [X.enzP, .8], [X.zenz, 0], [X.next, .2], [X.stay, .6], [X.lawC, 0], [X.lawP, .1], [X.last, .9], [X.loop, .5], [X.end, .5]],
  sfx: [
    [.02, 'sub', -6], [.02, 'tom', -5, { wet: -8 }], [.05, 'heart2', -8, { len: 2.2, fo: .3, lp: 300 }], cut(X.goal0, -8), [X.goal0 + .55, 'cheer_l', 0, { len: 2.0, fo: .5, hp: 160 }], ...hit(X.goal0 + .55, -4),
    cut(X.seven), [X.seven + .1, 'air', -9, { peak: .6, rate: .8 }], ...count(7, i => [ph('g61', 0) + .55 + i * .12, 'pop2', -7 + i * .2, { rate: .85 + i * .05 }]), ...hit(ph('g61', 0) + 1.3, -4), [ph('g61', 2) - .1, 'gold', -6], [ph('g61', 2) - .1, 'pop', -7],
    [X.runF - .25, 'vacuum', -11, { len: .5, fo: .1 }], cut(X.runF, -7), ...steps(X.runF + .4, X.runF + 3.4, 20, -8), ...hit(ph('g04', 0) + .35, -4), ...hit(ph('g04', 1), -3), [ph('g04', 1), 'gold', -7],
    ...photo(X.ferP), ...photo(X.porP),
    cut(X.line, -9, .8), [ph('g14', 1) - .2, 'metal', -11, { peak: 1, rate: .8 }], ...hit(ph('g14', 2) - .05, -2), [ph('g14', 2) - .05, 'gold', -6], cut(X.four, -11, .7), [ph('g15', 0) + .7, 'metal', -11, { peak: 1, rate: .95 }], ...hit(ph('g15', 1) - .05, -3), [ph('g15', 1) - .05, 'pop', -7],
    cut(X.run5), ...steps(X.run5 + .5, X.run5 + 3.2, 16, -7), ...hit(ph('g62', 1) - .05, -3), cut(X.fk, -10), ...photo(X.nicP),
    cut(X.head), [X.head + .2, 'air', -10, { peak: .7, rate: .8 }], [inv(X.head, HEAD), 'kick', -1, { rate: .72, wet: -5 }], ...hit(inv(X.head, HEAD), -4), ...hit(ph('g18', 1), -3), [ph('g18', 2) - .05, 'pop', -8],
    cut(X.away, -9, .8), [ph('g19', 1) - .2, 'air', -9, { peak: .5 }], ...count(4, i => [ph('g19', 2) - .1 + i * .05, 'pop2', -9, { rate: .9 + i * .05 }]), ...hit(ph('g19', 3) - .05, -1), [ph('g19', 3) - .05, 'gold', -5],
    ...photo(X.ferR), cut(X.run13), ...steps(X.run13 + .5, X.run13 + 3.2, 18, -6), [X.run13 + .1, 'heart', -8, { len: 3.0, fo: .3, lp: 300 }], ...hit(ph('g21', 1) + .1, -3),
    cut(X.shoot, -9), [X.shoot + .1, 'vacuum', -9, { len: .75, fo: .1 }], [KICKT, 'kick', 2, { rate: .85, wet: -5 }], ...hit(KICKT, -3), [NETS, 'net', 0, { wet: -7 }],
    // seen from the stand: a breath, then the whole block goes up
    cut(X.zg, -9), [X.zg + .1, 'gasp', -6], [BOOM, 'cheer_l', 2, { fo: 2.0, len: 4.6, hp: 150 }], [BOOM + .3, 'cheer_m', -3, { fo: 1.6 }], ...hit(BOOM, -1), [BOOM, 'sub2', -4, { fo: .8 }], cut(X.zj, -12), [X.zj + .05, 'pop', -7], ...hit(X.zj + .05, -4),
    [X.if0 - .01, 'shutter', -4, { rate: .8 }], [X.if0, 'swipe', -6, { peak: 1, rate: .7 }], [X.if0 + .02, 'stop', -4], cut(X.if1, -10, .7), ...steps(X.if1 + .2, X.if2 - .1, 9, -11), cut(X.if2, -12, .7), ...hit(ph('g25', 1) - .05, -5), cut(X.if3, -12, .7), ...count(2, i => [ph('g26', 2) + i * .25, 'pop', -6, { rate: .9 + i * .15 }]), ...hit(ph('g26', 2), -4, { rate: .9 }),
    // real speed, no music and no voice: cross, header, bounce, shot, net
    cut(X.again), [X.again + 3.75 + CROSS, 'kick', 0, { rate: .95, wet: -6 }], [X.again + 3.75 + CROSS + .2, 'air', -10, { peak: .5 }], [X.again + 1.1, 'gasp', -8], [RG + HEAD, 'kick', -4, { rate: .75, wet: -6 }], [RG + DROP, 'sand', -12], [RG, 'kick', 1, { rate: .9, wet: -6 }], [RG + NETT, 'net', 0, { wet: -7 }], [RG + .25, 'cheer_l', 1, { fo: 1.2, len: 2.2, hp: 160 }],
    ...photo(X.enzP), [ph('g27', 1) - .1, 'pop', -7], ...hit(ph('g27', 1) - .1, -4), cut(X.zenz, -10), [X.zenz + .1, 'groan1', -9, { len: 1.8, fo: .4 }],
    cut(X.next), ...hit(ph('g31', 1) - .05, -5), ...hit(ph('g31', 2) - .05, -2), [ph('g31', 2) - .05, 'gold', -6], cut(X.stay, -10, .8), ...hit(ph('g32', 1) - .1, -3), [ph('g32', 1) - .1, 'pop', -8],
    cut(X.lawC, -9), [X.lawC + .05, 'cheer_m', -6, { fo: 1.2, len: 3.2, hp: 160 }], [X.lawP - .02, 'shutter', -2], ...hit(X.lawP, -2), [X.lawP, 'gold', -6],
    [X.last - .02, 'shutter', -3], ...hit(X.last, -4), ...hit(ph('l16', 1), -2), [ph('l16', 1), 'gold', -5], cut(X.loop, -9),
  ],
};
export default { name: 'ferran', TL, sound, whips: [[X.runF, -1, .8], [X.if1, 1, 1.1]], photos: PHOTOS, tracks: T, cast, face: t => { const k = [[-4.4, -32, 19], [CROSS, -31.3, 18.6], [-1.9, -41, 7], [HEAD, -49.7, -4], [DROP, -47.6, -4.5], [SHOT, -46.2, -5.1], [NETT, -52.5, -1.3], [3, -53.5, -.5]]; let i = 0; while (i < k.length - 2 && t > k[i + 1][0]) i++; const u = clamp((t - k[i][0]) / (k[i + 1][0] - k[i][0])); return [lerp(k[i][1], k[i + 1][1], u), lerp(k[i][2], k[i + 1][2], u)]; }, ball: makeBall, setup, world: { home: ['#c2202b', '#f2c230', '#8f1620'], away: ['#8fc8ee', '#f4f7fb', '#5f9fd0'] }, shots,
  over: (c, P) => { const t = c.t, h = c.hud;
    if (t < X.seven || t >= X.loop) { if (t < X.seven) veil(c, .5, 700); h.title([['スペイン 1–0 アルゼンチン', 62, '#e6edfa', 2]], 140, { t: 9 }); h.title([['守備陣 7人', 180, WHITE]], 384, { t: 9 }); h.title([['なぜ、空いた？', 126, GOLD]], 590, { t: 9, ez: 50 }); }
    else if (t < X.last) h.bug(sstep(X.seven, X.seven + .3, t));
    if (t >= X.last && t < X.loop) { const m = ph('l16', 1); h.title([['ボールの外側に', 112]], 330, { t: t - at('l16') + .05, ez: 44 }); h.title([['もう一人の主役がいる', 100, GOLD]], 520, { t: t - m + .05, ez: 44 }); }
    captions(c, TL, ['l16']); } };
