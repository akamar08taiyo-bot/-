// 5 July 2026, World Cup round of 16, Norway 2-1 Brazil: the opening goal.  Schjelderup's cross, Haaland's header, and the two men who never touch the ball: Wolfe takes a centre back with him, Bobb holds the far side.
// Play clock 0 = the cross.  1.18 the header.  1.72 goal.  Tracks measured from eleven pictures between -0.5 and 2.0 (data/norway.json); outside of that they run on evenly.
import tracks from '../../data/norway.json';
import { NOR26, BRA26, GK, REF, HAIR, sk } from './kits.js';
import { Ball, fly, free, carry, meet, jointAt } from '../engine/ball.js';
import { turn, W3, keyed, POSES } from '../engine/player.js';
import { mixCam, orbit, fit } from '../engine/film.js';
import { COL } from '../engine/hud.js';
import { clamp, lerp, sstep, ease } from '../engine/util.js';
import { dense, nudge } from '../engine/track.js';
import { separate } from '../engine/separate.js';
import { plan, timeline, captions, dim, glow, headOf, camPath, dive, ballFx, GOLD } from './common.js';
import { WHITE, C, hold, clocks, hide, dist, mid, facing, count, arms, cheer, spark, netHit, word, label, maybe, steps, GREY } from './helpers.js';

export const CROSS = 0, HEAD = 1.18, GOAL = 1.72, NO = '#ff7d6e', BR = '#8df0b0', LC = '#e0354a', RC = '#d9b514';
// the keeper lies where he fell: his track ends at 2.05
const stop = (q, t1) => { const n = Math.round((t1 - q.t0) / q.dt); return { ...q, x: q.x.map((v, i) => (i > n ? q.x[n] : v)), y: q.y.map((v, i) => (i > n ? q.y[n] : v)) }; };
const T0 = { ...tracks, alisson: stop(tracks.alisson, 2.05) };
const T = separate(T0, Object.keys(T0), .62, { heavy: ['haaland', 'wolfe', 'schjelderup', 'bobb'], pairs: { 'gabriel-haaland': .52, 'marquinhos-wolfe': .60 } });
// "what if": number 4 lets the runner go and stays in the middle
T.m4_g = dense([[-1, 42.6, 6.0], [-.4, 44.2, 5.2], [0, 45.0, 4.6], [.4, 45.5, 3.9], [.9, 45.9, 3.0], [1.4, 46.2, 2.2], [3, 46.4, 1.8]], -1, 3);
const { dive: leap, floored } = POSES, rise = (a, h) => s => h * Math.max(0, 1 - (s / a) ** 2);
const point = (at, side, up, x = {}) => ({ at, before: 1, after: 1, in: .4, out: .4, ...x, pose: (p, s, w) => turn(p, side + 'Arm', 0, 0, (side === 'Left' ? 1 : -1) * up * w) });

const cast = [
  C('haaland', 'eur_tall', NOR26(9, HAIR.bl, { scale: 1.04 }), 'N', 'ハーランド', { turn: 11, yaw: t => [lerp(2.55, 2.0, sstep(.9, HEAD + .1, t)), hold(t, -.2, 1.45, .5, .5)],
    acts: [{ clip: 'jump16b', c: 2.10, at: HEAD - .02, before: .40, after: .28, in: .22, out: .36, y: rise(.38, .20), lean: () => .20, pose: (p, s, w) => { const snap = sstep(-.12, .03, s), back = sstep(-.34, -.12, s) * (1 - snap); turn(p, 'LowerBack', .10 * snap * w); turn(p, 'Spine', (-.26 * back + .30 * snap) * w); turn(p, 'Neck', (-.16 * back + .18 * snap) * w); turn(p, 'LeftArm', 0, 0, .55 * w); turn(p, 'RightArm', 0, 0, -.65 * w); } }, arms(2.9, { before: .6, after: 3, up: 1.5 })] }),
  C('wolfe', 'eur_std', NOR26(5, HAIR.lb), 'N', 'ウルフ', { turn: 10 }),
  C('schjelderup', 'eur_std', NOR26(21, '#a9813f'), 'N', 'シェルデルップ', { turn: 11, yaw: t => [lerp(.55, .35, sstep(-.3, .1, t)), hold(t, -.6, .3, .35, .45)], acts: [{ clip: 'kick2', c: 2.93, at: CROSS, before: .40, after: .44, in: .24, out: .5 }] }),
  C('bobb', 'afr_std', NOR26(22, HAIR.bk, { skin: sk.br, boots: '#c9f03a' }), 'N', 'ボブ', { turn: 9, yaw: t => [2.6, hold(t, -1.2, .9, .3, .5) * .75], acts: [point(-.1, 'Left', 1.25, { before: .7, after: .6 })] }),
  C('odegaard', 'eur_std', NOR26(10, HAIR.br, { boots: '#f4f4f4' }), 'N', '', { acts: [arms(.1, { before: .5, after: .3, up: 2.1 })] }),
  C('marquinhos', 'afr_std', BRA26(4, HAIR.bk, { skin: sk.br }), 'B', '4番', { turn: 10 }),
  C('gabriel', 'afr_std', BRA26(3, HAIR.bk, { skin: sk.dk2, scale: 1.03 }), 'B', '3番', { turn: 10, yaw: t => [lerp(2.7, 2.2, sstep(.6, HEAD, t)), hold(t, .2, 1.6, .5, .5)],
    acts: [{ at: HEAD + .06, before: .20, after: .14, in: .22, out: .30, y: rise(.30, .07), lean: () => .30, pose: (p, s, w) => { turn(p, 'LowerBack', .26 * w); turn(p, 'Spine', .22 * w); turn(p, 'LeftArm', 0, 0, .75 * w); turn(p, 'RightArm', 0, 0, -.75 * w); turn(p, 'RightLeg', .7 * w); turn(p, 'LeftUpLeg', -.35 * w); turn(p, 'LeftLeg', .5 * w); } }] }),
  C('b5', 'afr_std', BRA26(5, HAIR.bk, { skin: sk.br }), 'B', '', {}), C('b16', 'eur_std', BRA26(16, HAIR.db, { skin: sk.br }), 'B', '16番', {}), C('b18', 'afr_std', BRA26(18, HAIR.bk, { skin: sk.dk2 }), 'B', '', {}),
  C('ba', 'afr_std', BRA26('', HAIR.bk, { skin: sk.br }), 'B', '', {}), C('bb', 'afr_std', BRA26(2, HAIR.bk, { skin: sk.dk2 }), 'B', '', {}), C('bc', 'eur_std', BRA26('', HAIR.bk, { skin: sk.br, boots: '#f4f4f4' }), 'B', '', {}),
  C('alisson', 'gk_eur', GK(1, '#5a2c8c', HAIR.db, { shirt2: '#38195c', socks2: '#38195c', boots: '#ef4a78', beard: .5 }), 'B', '', { crouch: .7, yaw: t => [lerp(-2.25, -1.75, sstep(.3, 1.3, t)), hold(t, -1, 9, .5, .5)],
    acts: [keyed([[1.24, { pitch: .10, j: { LeftUpLeg: [-.75, 0, .25], LeftLeg: [1.0, 0, 0], RightUpLeg: [-.75, 0, -.25], RightLeg: [1.0, 0, 0], LowerBack: [.35, 0, 0], LeftArm: [-.4, 0, .5], RightArm: [-.4, 0, -.5] } }], [1.44, leap('Left', .42)], [1.68, leap('Left', .90, .30)], [1.86, leap('Left', 1.0, .10)], [2.2, floored('Left')], [6, floored('Left')]], { in: .22, out: .6 })] }),
  C('ref', 'eur_std', REF('#1b1d24'), 'R', '', {}),
  C('m4_g', 'afr_std', BRA26(4, HAIR.bk, { skin: sk.br }), 'B', '', { turn: 9, yaw: t => [2.6, .8] }, { ghost: true }),
];

// ---------------------------------------------------------------- ball: measured path, touched by the real forehead
const G = [52.5, -2.9, .80], NET = [54.15, -3.3, .5];
function makeBall(A) {
  const S = [], c0 = carry(A.schjelderup, -2.2, CROSS, [40.4, 26.6], { side: 'Right' }); S.push(...c0.segs);
  const h = jointAt(A.haaland, 'Head', HEAD), y = A.haaland.s(A.haaland.dyaw, HEAD), f = [Math.sin(y), -Math.cos(y)], h1 = [h[0] + f[0] * .20, h[1] + f[1] * .20, h[2] + .17];
  S.push(fly(CROSS, HEAD, [...c0.end.slice(0, 2), .13], h1, { spin: 6, k: .10, g: .78 }), fly(HEAD, GOAL, h1, G, { spin: 3, k: .04 }), fly(GOAL, GOAL + .09, G, NET, { spin: 2 }));
  S.push(free(GOAL + .09, 60, t => { const s = t - GOAL - .09, u = 1 - Math.exp(-s * 3); return [NET[0] - .5 * u, NET[1] + .25 * u, .11 + Math.max(0, NET[2] - .11 - 4.4 * s * s)]; }));
  const B = new Ball(S); B.h1 = h1; B.c0 = c0.end; return B;
}
function setup(film) { const A = film.A, B = film.ball; meet(A.schjelderup, CROSS, B.pos(CROSS), { side: 'Right', w: .35 }); A.m4_g.f.mesh.renderOrder = 4.7; A.m4_g.f.pre.renderOrder = 4.6; }

// ---------------------------------------------------------------- cuts and voice, laid on the beats of the music (one beat = 0.632 s)
const b = .632, { X, TL, shot } = plan([
  ['cov', 2 * b, ['n01', .10]], ['smoke', 2 * b], ['head0', 3 * b], ['net0', 2 * b],
  ['haaP', 3 * b, ['n02', .06]], ['two', 5 * b, ['n03', .05]], ['wolP', 2 * b], ['bobP', 2 * b],
  ['pk', 5 * b, ['n04', .05]], ['pk2', 4 * b, ['n05', 1.80]], ['cb', 4 * b],
  ['wide', 2 * b, ['n06', .05]], ['sorP', 3 * b], ['schP', 2 * b], ['bobP2', 2 * b], ['wide3', 4 * b],
  ['marP', 2 * b, ['n07', .05]], ['bra', 3 * b], ['m79', 4 * b, ['n08', .06]],
  ['five', 5 * b, ['n09', .08]], ['run', 2 * b, ['n10', .05]], ['wolP2', 2 * b], ['four', 3 * b, ['n11', .03]], ['gap', 8 * b, ['n12', .08]], ['bob3', 2 * b, ['n13', .05]], ['bobP3', 2 * b], ['one', 4 * b, ['n14', .08]], ['head', 3 * b],
  ['if1', 8 * b, ['n15', .12]], ['if2', 6 * b, ['n16', .08]],
  ['real', 7 * b], ['joy', 3 * b], ['row', 3 * b],
  ['fair', 3.5 * b, ['n17', .10]], ['nylP', 3.5 * b], ['next', 7 * b, ['n18', .08]],
  ['law', 7 * b, ['n19', .10]], ['last', 5 * b, ['l16', .12]], ['loop', b],
]);
const { at, end, ph } = timeline(TL);
const SCAN = .55, goalT = X.real + 4 * b, P0 = GOAL - 4 * b;

const veil = (c, a, y) => { const g = c.hud.g, G = g.createLinearGradient(0, 0, 0, y); G.addColorStop(0, `rgba(4,8,22,${a})`); G.addColorStop(.7, `rgba(4,8,22,${a * .8})`); G.addColorStop(1, 'rgba(4,8,22,0)'); g.fillStyle = G; g.fillRect(0, 0, c.hud.W, y); };
const place = (c, s, a = 1) => c.hud.text(s, 77, 1590, { font: '900 40px "Zen Kaku Gothic New"', c: '#e6edfa', a, lv: 1 });
const net = (c, P) => netHit(c, P - GOAL - .06, 1, NET, .5);
const ring = (c, k, P, col, o = {}) => c.fx.ring(...c.A[k].at(P), { r: .9, c: col, w: .08, ...o });
const hero = (c, k, P, o = {}) => { const [x, y] = c.A[k].at(P); c.fx.ring(x, y, { r: 1.0, c: GOLD, dash: 5, w: .08, a: o.a ?? 1 }); if (o.h !== 0) c.fx.pillar(x, y, { c: GOLD, h: o.h ?? 6, a: (o.pa ?? .55) * (o.a ?? 1) }); };
const score = (c, a, s, sub, o = {}) => c.hud.score({ a, y: 520, top: '2026年7月　ワールドカップ ベスト16', l: 'ノルウェー', r: 'ブラジル', s, lc: LC, rc: RC, sub, ...o });
const TOP = (pt, az, el, o = {}) => fit(pt.map(p => (p.length > 2 ? p : [...p, 0])), az, el, { fov: 40, box: [70, 560, 1010, 1330], ...o });
const feet = (A, ks, P) => ks.map(k => A[k].at(P)), LEFT5 = ['ba', 'bb', 'bc', 'marquinhos', 'b5'];
const goalPts = [[52.5, -3.66], [52.5, 3.66]];
// the two seats of the supporter who filmed the match (tools/measure/photocam.py: 3 to 5 px on the page)
const SEAT = { p: [69.07, -84.07, 41.12], l: [60.77, -49.15, 23.47], fov: 20.88, roll: .0219, up: 0, sh: 60, near: 60 };
const nearCam = (c, k, P, az, el, d, h, o = {}) => { const [x, y] = c.A[k].at(P); return orbit([x, y, h], az, el, d, { fov: 40, up: 0, sh: 16, ...o }); };

// the moment the "what if" man appears: with his line, but never before the real picture has gone
const GH = () => Math.max(ph('n15', 1), X.if1 + 3 * b + .06);
const shots = [
  shot('cov', { play: () => .8 }), shot('smoke', { play: () => .8 }),
  // ---- the header, the net
  shot('head0', { mb: 6, shutter: .42, play: 0, look: c => { hide(c, 'ref', 'b16', 'b18', 'b5', 'odegaard'); dim(c.film, .85, ['haaland', 'gabriel']); }, cam: (c, P) => { const [x, y] = c.A.haaland.at(clamp(P, .8, 1.45)); return { p: [48.7 - .2 * c.tt, 2.5 - .2 * c.tt, 1.35], l: [x + .55, y + .00, 2.14], fov: 44, up: -.13, sh: 14, dof: [4.9, .9, 7] }; }, fx: (c, P) => { ballFx(c, { len: .16 }); spark(c, c.film.ball.h1, (P - HEAD) / .12); } }),
  shot('net0', { mb: 6, shutter: .42, play: t => GOAL + (t - .40) * .85, look: c => hide(c, 'ref'), cam: c => ({ p: [54.4, 2.2 - c.tt * .3, 1.9], l: [51.4, -3.0, 1.15], fov: 62, up: -.12, sh: 16 }), fx: (c, P) => { net(c, P); cheer(c, .1 + .8 * sstep(GOAL, GOAL + .15, P)); ballFx(c, { len: .18 }); } }),
  shot('haaP', { play: () => .8 }),
  // ---- two men who never touch the ball
  shot('two', { play: t => -.95 + t * .42, look: c => { const k = sstep(1.35, 1.8, c.tt); hide(c, 'ref'); dim(c.film, lerp(.9, .34, k), ['wolfe', 'bobb']); for (const n of ['wolfe', 'bobb']) glow(c.A[n], .22 * k); }, cam: (c, P) => { const pt = [[37, 16.5], [37, -18.5], [50, 16.5], [52.5, -18.5]]; const B = { box: [50, 380, 1030, 1390] }; return mixCam(TOP(pt, -92, 50, B), TOP(pt, -84, 58, B), ease.io(c.u)); }, fx: (c, P) => { const k = sstep(1.35, 1.7, c.tt); if (k > 0) for (const n of ['wolfe', 'bobb']) { hero(c, n, P, { a: k, h: 9, pa: .8 }); c.fx.trail(c.A[n], -1, P, { c: GOLD, a: .9 * k, w: .2 }); } ballFx(c, { len: .3, r: .6, px: 22 }); },
    hud: c => { const k = c.t - ph('n03', 1); c.hud.tag(headOf(c.A.wolfe), 'ウルフ', c.cam, { c: GOLD, size: 58, big: 1, t: k - .5, dx: -130 }); c.hud.tag(headOf(c.A.bobb), 'ボブ', c.cam, { c: GOLD, size: 58, big: 1, t: k - .7, dx: 130 }); } }),
  shot('wolP', { play: () => .8 }), shot('bobP', { play: () => .8 }),
  // ---- the penalty of the first half in real pictures, then the same goal in 3D
  shot('pk', { play: () => -.9, hud: c => { const k = c.t - ph('n04', 2); veil(c, .5, 760); if (k > 0) score(c, clamp(k / .14), '0 – 0', '前半'); else place(c, '前半14分　ブラジルのPK', clamp((c.tt - .06) / .15)); } }),
  shot('pk2', { play: () => -.9, cam: () => SEAT, look: c => hide(c, 'ref'), hud: c => { veil(c, .5 * (1 - sstep(1.3, 1.6, c.tt)), 760); if (c.tt < .62) score(c, 1, '0 – 0', '前半'); else if (c.tt < 1.7) word(c, '止めた', X.pk2 + .62, { y: 470, size: 200, c: GOLD, a: 1 - sstep(1.45, 1.65, c.tt) }); } }),
  shot('cb', { play: t => -.9 + .55 * t, mb: t => (t < X.cb + 1.1 ? 8 : 4), look: c => { const k = sstep(.55, 1.1, c.tt); hide(c, 'ref'); dim(c.film, lerp(1, .42, k), ['marquinhos', 'gabriel']); for (const n of ['marquinhos', 'gabriel']) glow(c.A[n], .10 * k, BR); }, cam: (c, P) => { const to = TOP([...feet(c.A, ['marquinhos', 'gabriel'], .1), [40, 13], [52.5, 4], [40, -6]], -80, 44), d = 1.25; return c.tt >= d ? to : { ...dive(SEAT, to, c.tt, d), near: Math.max(.2, 60 - 90 * ease.io5(c.tt / d)) }; },
    fx: (c, P) => { const k = sstep(.75, 1.15, c.tt), A = c.A.marquinhos.at(P), B = c.A.gabriel.at(P); for (const n of ['marquinhos', 'gabriel']) ring(c, n, P, BR, { r: 1.15, fill: .3, a: k, w: .11 }); c.fx.path([A, B], { c: WHITE, w: .22, a: k, grow: ease.out(clamp((c.tt - .95) / .5)) }); }, hud: (c, P) => { const k = c.tt - .85; for (const [n, s] of [['marquinhos', '4番'], ['gabriel', '3番']]) c.hud.tag(headOf(c.A[n]), s, c.cam, { c: BR, size: 54, big: 1, t: k, dx: 110 }); const q = c.tt - 1.35; if (q > 0) c.hud.pin([...mid(c.A, 'marquinhos', 'gabriel', P), .1], '？', c.cam, { size: 120, c: GOLD, t: q, bg: 'rgba(5,10,24,.72)' }); } }),
  // ---- half-time: one tall man off, two for the wings on
  shot('wide', { play: () => -.9, hud: c => { veil(c, .55, 700); word(c, '後半', X.wide + .08, { y: 420, size: 230 }); } }),
  shot('sorP', { play: () => -.9 }), shot('schP', { play: () => -.9 }), shot('bobP2', { play: () => -.9 }),
  shot('wide3', { play: t => -.95 + t * .30, look: c => { hide(c, 'ref'); dim(c.film, .40, ['schjelderup', 'bobb']); for (const n of ['schjelderup', 'bobb']) glow(c.A[n], .2); }, cam: (c, P) => { const pt = [...feet(c.A, ['schjelderup', 'bobb'], -.6), [52.5, 22], [52.5, -18]]; const B = { box: [60, 440, 1020, 1360] }; return mixCam(TOP(pt, -92, 46, B), TOP(pt, -86, 54, B), ease.io(c.u)); }, fx: (c, P) => { const k = ease.io(clamp((c.tt - .35) / .7)), A = c.A.schjelderup.at(P), B = c.A.bobb.at(P), m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; for (const n of ['schjelderup', 'bobb']) hero(c, n, P, { h: 9, pa: .7 }); if (k > 0) for (const Q of [A, B]) c.fx.path([m, [lerp(m[0], Q[0], .95 * k), lerp(m[1], Q[1], .95 * k)]], { c: GOLD, w: .28, a: .95, head: 1.3 }); ballFx(c, { len: .2, r: .6, px: 22 }); },
    hud: (c, P) => { c.hud.tag(headOf(c.A.schjelderup), 'シェルデルップ', c.cam, { c: GOLD, size: 50, big: 1, t: c.tt - .1, dx: 0, up: 30 }); c.hud.tag(headOf(c.A.bobb), 'ボブ', c.cam, { c: GOLD, size: 50, big: 1, t: c.tt - .1, dx: 0, up: 30 }); const k = ease.out(clamp((c.tt - 1.0) / .16)); if (k > 0) c.hud.num(String(Math.round(dist(c.A, 'schjelderup', 'bobb', -.6))), 'm', 225, 900, { size: 340 - 60 * k, align: 'center', c: GOLD, a: k }); } }),
  // ---- Brazil change three; minute 79
  shot('marP', { play: () => -.9 }), shot('bra', { play: () => -.9, hud: c => { veil(c, .6, 820); const k = c.t - (at('n07') + .80); word(c, '前の', X.bra + .02, { y: 330, size: 110, a: 1 }); c.hud.num('3', '人', 540, 610, { size: 330 + 60 * Math.exp(-c.tt * 12), align: 'center', c: BR, a: clamp(c.tt / .12) }); word(c, '交代', X.bra + .35, { y: 760, size: 120 }); } }),
  shot('m79', { play: t => -.62 + t * .02, mb: 3, grade: c => ({ sat: lerp(1, .6, sstep(.3, .9, c.tt)) }), look: c => { hide(c, 'ref'); dim(c.film, lerp(1, .55, sstep(.4, 1, c.tt)), ['schjelderup']); }, cam: (c, P) => { const e = ease.io(c.u), [x, y] = c.A.schjelderup.at(-.6); return { p: [lerp(39.5, 36.6, e), lerp(30.6, 29.4, e), lerp(2.1, 4.6, e)], l: [lerp(x + 1.5, 46.5, e), lerp(y - 5, 6, e), lerp(1.1, .6, e)], fov: 46, up: 0, sh: 26 }; }, fx: (c, P) => { ballFx(c, { len: .02 }); }, hud: c => { const k = ease.out(clamp((c.t - at('n08') - .78) / .16)); label(c, '0 – 0', 540, 258, c.tt - .1, { size: 74 }); if (k > 0) c.hud.num('79', '分', 540, 610, { size: 450 - 80 * k, align: 'center', c: WHITE, a: k }); } }),
  // ---- five yellow shirts on one side
  shot('five', { play: t => -.6 + t * .10, look: c => { hide(c, 'ref', 'b18', 'odegaard'); dim(c.film, .55, [...LEFT5, 'schjelderup', 'wolfe']); }, cam: (c, P) => { const pt = [...feet(c.A, [...LEFT5, 'schjelderup', 'wolfe'], -.5), [50, 8], [50, 26]]; const B = { box: [120, 650, 960, 1215] }; return mixCam(TOP(pt, -112, 40, B), TOP(pt, -100, 47, B), ease.io(c.u)); }, fx: (c, P) => { ['ba', 'bb', 'bc', 'marquinhos', 'b5'].forEach((n, i) => { const k = ease.back(clamp((c.tt - .62 - i * .20) / .22)); if (k > 0) ring(c, n, P, BR, { r: 1.15 * k, fill: .32, w: .12 }); }); for (const n of ['schjelderup', 'wolfe']) ring(c, n, P, NO, { r: 1.05, w: .10, fill: .22, a: sstep(1.9, 2.1, c.tt) }); ballFx(c, { len: .1, r: .5, px: 22 }); },
    hud: (c, P) => { const n = Math.min(5, Math.floor((c.tt - .62) / .20) + 1); if (n > 0) c.hud.num(String(n), '人', 330, 470, { size: 330 * (1 + .18 * Math.exp(-Math.max(0, c.tt - .62 - (n - 1) * .20) * 14)), align: 'center', c: BR }); const k = c.tt - 1.95; if (k > 0) { c.hud.num('2', '人', 800, 470, { size: 330 * (1 + .18 * Math.exp(-k * 14)), align: 'center', c: NO, a: clamp(k / .1) }); c.hud.text('対', 562, 440, { font: '800 84px "Shippori Mincho B1"', align: 'center', a: clamp(k / .1), stroke: 10 }); } } }),
  // ---- Wolfe runs inside, number 4 goes with him
  shot('run', { play: 0, mb: 6, look: c => { hide(c, 'ref', 'b5', 'bc', 'ba'); dim(c.film, .55, ['wolfe']); glow(c.A.wolfe, .16); }, cam: (c, P) => { const [x, y] = c.A.wolfe.at(P); return { p: [x - 5.6, y - 3.4, 1.3], l: [x + 1.0, y + .1, 1.0], fov: 44, up: -.02, sh: 18 }; }, fx: (c, P) => { hero(c, 'wolfe', P, { h: 0 }); c.fx.trail(c.A.wolfe, -1, P, { c: GOLD, a: .95, w: .18 }); } }),
  shot('wolP2', { play: () => .3 }),
  shot('four', { play: 0, mb: 4, look: c => { hide(c, 'ref', 'b5'); dim(c.film, .50, ['wolfe', 'marquinhos']); glow(c.A.wolfe, .12); glow(c.A.marquinhos, .10, BR); }, cam: (c, P) => { const pt = [...feet(c.A, ['wolfe', 'marquinhos'], -.5), ...feet(c.A, ['wolfe', 'marquinhos'], .7), [45, 5]]; const B = { box: [120, 520, 960, 1200] }; return mixCam(TOP(pt, -108, 34, B), TOP(pt, -96, 42, B), ease.io(c.u)); }, fx: (c, P) => { hero(c, 'wolfe', P, { h: 5, pa: .4 }); c.fx.trail(c.A.wolfe, -.9, P, { c: GOLD, a: .95, w: .20 }); ring(c, 'marquinhos', P, BR, { r: 1.05, fill: .3, w: .10 }); c.fx.trail(c.A.marquinhos, -.9, P, { c: BR, a: .95, w: .22 }); }, hud: (c, P) => { if (c.tt > 1.15) c.hud.tag(headOf(c.A.wolfe), 'ウルフ', c.cam, { c: GOLD, size: 60, big: 1, t: c.tt - 1.15, dx: 130 }); c.hud.tag(headOf(c.A.marquinhos), '4番', c.cam, { c: BR, size: 72, big: 1, t: c.tt - .02, dx: -130 }); } }),
  // ---- sixteen metres: two goals laid between them
  shot('gap', { play: t => .02 + t * .012, mb: 2, look: c => { hide(c, 'ref', 'b18'); dim(c.film, .36, ['marquinhos', 'gabriel', 'haaland']); for (const n of ['marquinhos', 'gabriel']) glow(c.A[n], .10, BR); glow(c.A.haaland, .14 * sstep(3.9, 4.3, c.tt), NO); }, cam: (c, P) => { const pt = [...feet(c.A, ['marquinhos', 'gabriel'], P), [39.5, 4], [52.5, 4]]; const B = { box: [250, 520, 1000, 1260] }; return mixCam(TOP(pt, -86, 40, B), TOP(pt, -94, 58, B), ease.io(clamp(c.tt / 2.4))); },
    fx: (c, P) => { const A = c.A.marquinhos.at(P), B = c.A.gabriel.at(P), D = Math.hypot(A[0] - B[0], A[1] - B[1]), q = (d, o = 0) => [lerp(A[0], B[0], d / D) - o * (A[1] - B[1]) / D, lerp(A[1], B[1], d / D) + o * (A[0] - B[0]) / D], g = ease.io(clamp((c.t - ph('n12', 0) - .30) / .8)); for (const n of ['marquinhos', 'gabriel']) ring(c, n, P, BR, { r: 1.15, fill: .35, w: .12 }); if (g > 0) c.fx.path([A, q(D * g)], { c: WHITE, w: .26, a: 1 });
      const t2 = ph('n12', 2), W = 7.32; for (const i of [0, 1]) { const k = ease.back(clamp((c.t - t2 - .05 - i * .42) / .28)); if (k <= 0) continue; const s0 = .59 + i * W, s1 = s0 + W, m = (s0 + s1) / 2, z = 2.44; const col = i ? GOLD : GOLD; c.fx.poly([q(lerp(m, s0, k)), q(lerp(m, s1, k)), q(lerp(m, s1, k), z), q(lerp(m, s0, k), z)], { c: col, a: .34 * Math.min(1, k) }); for (const [u, v] of [[[s0, 0], [s0, z]], [[s0, z], [s1, z]], [[s1, z], [s1, 0]]]) c.fx.path([q(lerp(m, u[0], k), u[1]), q(lerp(m, v[0], k), v[1])], { c: WHITE, w: .20, a: 1 }); } },
    hud: (c, P) => { for (const [n, s] of [['marquinhos', '4番'], ['gabriel', '3番']]) c.hud.tag(headOf(c.A[n]), s, c.cam, { c: BR, size: 54, big: 1, dx: 120 }); const t1 = ph('n12', 1) + .42, k = ease.out(clamp((c.t - t1) / .16)); if (k > 0) c.hud.num('16', 'm', 210, 860, { size: 370 - 70 * k, align: 'center', c: GOLD, a: k }); } }),
  // ---- the other side: Bobb, wide and alone
  shot('bob3', { play: t => -.35 + t * .76, mb: 3, look: c => { hide(c, 'ref'); dim(c.film, .5, ['bobb', 'b16']); glow(c.A.bobb, .16); }, cam: (c, P) => { const [x, y] = c.A.bobb.at(P), [u, v] = c.A.b16.at(P); return { p: [x - 5.2, y - 4.6, 1.7], l: [lerp(x, u, .42), lerp(y, v, .42), 1.0], fov: 46, up: -.02, sh: 20 }; }, fx: (c, P) => { hero(c, 'bobb', P, { h: 6 }); ring(c, 'b16', P, BR, { r: 1.0 }); link10(c, P); }, hud: (c, P) => { const k = ease.out(clamp((c.tt - .40) / .16)); if (k > 0) c.hud.num(String(Math.round(dist(c.A, 'bobb', 'b16', .6))), 'm', 540, 470, { size: 380 - 60 * k, align: 'center', c: GOLD, a: k }); } }),
  shot('bobP3', { play: () => .1 }),
  shot('one', { play: t => .15 + t * .20, mb: 3, look: c => { hide(c, 'ref', 'b18', 'b5'); dim(c.film, .42, ['haaland', 'gabriel']); glow(c.A.haaland, .10, NO); }, cam: (c, P) => { const [x, y] = mid(c.A, 'haaland', 'gabriel', P); return orbit([x, y, 1.05], lerp(-150, -112, ease.io(c.u)), lerp(20, 9, ease.io(c.u)), lerp(11, 7.4, ease.io(c.u)), { fov: 40, up: 0, sh: 16 }); }, fx: (c, P) => { ring(c, 'haaland', P, NO, { fill: .3 }); ring(c, 'gabriel', P, BR, { fill: .3 }); }, hud: (c, P) => { if (c.t < ph('n14', 0) + .88) c.hud.tag(headOf(c.A.haaland), 'ハーランド', c.cam, { c: NO, size: 60, big: 1, t: c.tt - .15, dx: -150 }); if (c.t < ph('n14', 0) + .88) c.hud.tag(headOf(c.A.gabriel), '3番', c.cam, { c: BR, size: 60, big: 1, t: c.tt - .3, dx: 130 }); word(c, '1対1', ph('n14', 0) + .93, { y: 400, size: 230, c: GOLD }); } }),
  shot('head', { play: 0, mb: 6, shutter: .42, look: c => { hide(c, 'ref', 'b16', 'b18', 'odegaard'); dim(c.film, .7, ['haaland', 'gabriel']); }, cam: (c, P) => { const [x, y] = c.A.haaland.at(clamp(P, .8, 1.45)); return { p: [42.6 + .15 * c.tt, -4.6 + .2 * c.tt, 1.10], l: [x + .60, y + .35, 1.90], fov: 44, up: -.06, sh: 14, dof: [4.9, .9, 7] }; }, fx: (c, P) => { ballFx(c, { len: .16 }); spark(c, c.film.ball.h1, (P - HEAD) / .12); } }),
  // ---- what if number 4 had stayed?
  shot('if1', { grade: () => GREY, play: t => -.55 + .16 * t, look: c => { hide(c, 'ref', 'marquinhos', 'b18'); dim(c.film, .5, ['wolfe', 'haaland', 'gabriel', 'm4_g']); const g = c.A.m4_g; g.visible = true; g.f.u.uGhost.value.set(.5, 1, .7, .12); g.f.u.uAlpha.value = 1; glow(g, .25, BR); }, cam: (c, P) => { const pt = [[45.5, 13], [43, -5], [52.5, 4], [40, 4]]; return mixCam(TOP(pt, -80, 38), TOP(pt, -92, 50), ease.io(c.u)); },
    fx: (c, P) => { const A = c.A.m4_g.at(P), B = c.A.gabriel.at(P), k = clamp((c.t - GH()) / .3), q = clamp((c.t - ph('n15', 2)) / .35); ring(c, 'm4_g', P, BR, { r: 1.2 * ease.back(k), fill: .45, w: .12 }); ring(c, 'gabriel', P, BR, { r: 1.05, w: .10 }); ring(c, 'haaland', P, NO, { r: 1.05, w: .10 }); if (q > 0) { c.fx.path([[A[0], A[1] + 4.6], A], { c: BR, w: .5, a: .55 * q }); c.fx.path([A, B], { c: BR, w: .5, a: .55 * q }); } ballFx(c, { len: .02 }); }, hud: (c, P) => { if (c.t < ph('n15', 2) + .70) maybe(c, .05); c.hud.tag(headOf(c.A.m4_g), '4番', c.cam, { c: BR, size: 72, big: 1, t: c.t - GH(), dx: 140 }); word(c, '埋まる', ph('n15', 2) + .70, { y: 400, size: 200, c: BR }); } }),
  shot('if2', { grade: () => GREY, play: t => -.10 + .06 * t, look: c => { hide(c, 'ref', 'marquinhos', 'b18'); dim(c.film, .42, ['wolfe', 'schjelderup', 'm4_g']); const g = c.A.m4_g; g.visible = true; g.f.u.uGhost.value.set(.5, 1, .7, .12); g.f.u.uAlpha.value = 1; glow(c.A.wolfe, .3 * sstep(.5, .8, c.tt), NO); }, cam: (c, P) => { const pt = [[43, 21], [51, 10], [43, 7], [52.5, 4]]; return mixCam(TOP(pt, -96, 36), TOP(pt, -108, 44), ease.io(c.u)); },
    fx: (c, P) => { const S = c.A.schjelderup.at(P), W = c.A.wolfe.at(P), k = clamp((c.t - ph('n16', 0) - .75) / .4), L = Math.hypot(S[0] - W[0], S[1] - W[1]); ring(c, 'wolfe', P, NO, { r: 1.2 * ease.back(clamp((c.t - ph('n16', 0) - .55) / .25)), fill: .55, w: .13 }); if (k > 0) { c.fx.path([S, [lerp(S[0], W[0], 1 - 1.3 / L), lerp(S[1], W[1], 1 - 1.3 / L)]], { c: NO, a: 1, w: .24, dash: 1, flow: 3, head: 1.0, grow: k }); } const q = clamp((c.tt - 2.1) / .5); if (q > 0) c.fx.path([W, [lerp(W[0], 51.6, q), lerp(W[1], 2.6, q)]], { c: NO, a: 1, w: .26, dash: 1, flow: 3, head: 1.1 }); ring(c, 'm4_g', P, BR, { r: 1.0, w: .08 }); }, hud: c => { if (c.t < at('n16') + 1.62) maybe(c, -1); c.hud.tag(headOf(c.A.wolfe), 'ウルフ', c.cam, { c: NO, size: 76, big: 1, t: c.t - ph('n16', 0) - .58, dx: 140 }); word(c, '空く', at('n16') + 1.62, { y: 400, size: 220, c: NO }); } }),
  // ---- the goal at real speed, nobody speaks
  shot('real', { play: t => P0 + t, mb: 7, shutter: .5, look: (c, P) => { hide(c, 'ref'); const q = P ?? c.P, p = camPath(FLY, q).p; for (const a of c.film.list) if (a.visible && !['haaland', 'schjelderup', 'gabriel', 'alisson'].includes(a.key)) { const [x, y] = a.at(q); if (Math.hypot(x - p[0], y - p[1]) < 2.4) a.visible = false; } }, cam: (c, P) => ({ ...camPath(FLY, P), sh: 30 }), fx: (c, P) => { net(c, P); spark(c, c.film.ball.h1, (P - HEAD) / .10); cheer(c, .1 + .9 * sstep(GOAL, GOAL + .15, P)); ballFx(c, { len: .4, px: 26, r: .62 }); }, hud: (c, P) => { c.hud.flash(.38 * Math.exp(-Math.max(0, P - GOAL) * 11) * (P >= GOAL ? 1 : 0)); if (P > GOAL) score(c, clamp((P - GOAL - .12) / .12), '1 – 0', '後半34分　ハーランド'); } }),
  shot('joy', { play: () => 3, hud: c => { place(c, '後半45分　2点目の直後', clamp(c.tt / .15)); } }), shot('row', { play: () => 3, hud: c => { score(c, clamp(c.tt / .15), '2 – 1', '試合終了', { y: 1210 }); } }),
  // ---- fair to both
  shot('fair', { play: () => 3, hud: c => place(c, '前半14分　ブラジルのPK', clamp(c.tt / .15)) }), shot('nylP', { play: () => 3 }),
  shot('next', { play: () => 3, hud: c => { veil(c, .55, 760); const a = c.t < ph('n18', 2); word(c, 'クロスの前に', ph('n18', 1), { y: 330, size: 124, a: a ? 1 : .0 }); word(c, 'ここを見る', ph('n18', 2), { y: 330, size: 110 }); word(c, '2人のあいだ', ph('n18', 2) + .55, { y: 540, size: 158, c: GOLD }); } }),
  shot('law', { play: () => 3 }), shot('last', { play: () => 3 }), shot('loop', { play: () => 3 }),
];
function link10(c, P) { const k = ease.io(clamp((c.tt - .15) / .35)), A = c.A.bobb.at(P), B = c.A.b16.at(P); if (k > 0) c.fx.path([A, [lerp(A[0], B[0], k), lerp(A[1], B[1], k)]], { c: WHITE, w: .12, a: .95 }); }
// one flight: over the crosser's shoulder, with the ball across the box, past the header to the net
const FLY = [
  [-.9, { p: [37.4, 27.6, 2.5], l: [44.6, 17.5, 1.2], fov: 52, up: 0 }], [-.4, { p: [39.2, 26.6, 2.6], l: [45.0, 15.6, 1.3], fov: 52, up: 0 }], [0, { p: [41.0, 25.4, 3.0], l: [44.9, 12.0, 1.7], fov: 52, up: 0 }], [.35, { p: [42.7, 21.2, 3.9], l: [45.0, 5.0, 2.4], fov: 52, up: 0 }], [.75, { p: [43.6, 13.4, 4.0], l: [45.7, -1.2, 2.2], fov: 50, up: 0 }],
  [1.10, { p: [43.2, 6.2, 3.4], l: [46.3, -1.8, 1.9], fov: 48, up: 0 }], [1.40, { p: [42.9, 3.2, 3.1], l: [49.2, -2.1, 1.4], fov: 46, up: 0 }], [1.75, { p: [43.0, 1.6, 3.0], l: [51.6, -2.6, 1.0], fov: 44, up: 0 }], [2.6, { p: [43.4, 1.2, 3.0], l: [51.4, -1.9, 1.0], fov: 44, up: 0 }], [3.8, { p: [43.4, 1.2, 3.0], l: [51.0, -.6, 1.1], fov: 44, up: 0 }],
];
const inv = clocks(shots, {
  [X.head0]: [[X.head0, .80], [X.head0 + .62, HEAD], [X.head0 + 1.15, HEAD + .10], [X.net0, 1.52]],
  [X.run]: [[X.run, -.85], [X.wolP2, .42]],
  [X.four]: [[X.four, -.75], [X.gap, .45]],
  [X.head]: [[X.head, .82], [X.head + .82, HEAD], [X.head + 1.45, HEAD + .10], [X.if1, 1.42]],
});
// ---------------------------------------------------------------- real footage and photographs (credits: data/clips.json, data/photos.json)
const MEN = { colour: .92, dim: .42, blur: 6, con: 1.06 };
const LIVE = { push: .03, slam: .04, flash: .35, hud: 1, top: .30, topTo: .4, gain: 1, sat: 1 };
const COVER = { ...MEN, at: [540, 1062], k: .60, name: 0, blur: 14, dim: .62, gain: 1.06, flash: 0, slam: 0, hud: 1 };
const OUT = { ...MEN, colour: .10, gain: .86 };
const PHOTOS = [
  [0, X.smoke, 'haaland', { ...COVER, push: .07 }], [X.smoke, X.head0, 'nor_smoke', { ...LIVE, speed: 1.25, top: .5, topTo: .5, flash: .5 }],
  [X.haaP, X.two, 'haaland2', { ...MEN, at: [540, 960], k: .80, name: 'ハーランド', c: WHITE, hor: 1, nz: 176, nx: 540, ny: 420, ez: 76, push: .07 }],
  [X.wolP, X.bobP, 'wolfe', { ...MEN, at: [550, 1000], k: .72, name: 'ウルフ', c: GOLD, hor: 1, nz: 226, nx: 560, ny: 400, ez: 78, push: .06 }],
  [X.bobP, X.pk, 'bobb', { ...MEN, at: [520, 760], k: .58, name: 'ボブ', c: GOLD, hor: 1, nz: 236, nx: 560, ny: 395, ez: 76, push: .06 }],
  [X.pk, X.pk2, 'nor_save', { ...LIVE, speed: .80, look: [420, 900], k: 1.22, push: 0 }],
  [X.pk2, X.cb + SCAN * 0, 'nor_save', { ...LIVE, scan: SCAN, time: t => { const D = 4 * b; return t < D - SCAN - .1 ? lerp(1.12, 2.0, clamp(t / (D - SCAN - .1))) : lerp(2.0, 2.2667, clamp((t - (D - SCAN - .1)) / .12)); }, look: [520, 960], k: t => lerp(1.30, 1.0, ease.io(clamp((t - .9) / .9))), push: 0, slam: 0, flash: 0, top: 0 }],
  [X.wide, X.sorP, 'nor_wide', { ...LIVE, skip: .1 }],
  [X.sorP, X.schP, 'sorloth', { ...OUT, at: [540, 920], k: .66, name: 'セルロート', c: '#c9d2e2', hor: 1, nz: 170, nx: 540, ny: 380, ez: 76, push: .05 }],
  [X.schP, X.bobP2, 'schjelderup', { ...MEN, at: [640, 760], k: .74, name: 'シェルデルップ', c: GOLD, hor: 1, nz: 138, nx: 540, ny: 420, ez: 76, push: .06 }],
  [X.bobP2, X.wide3, 'bobb', { ...MEN, at: [500, 880], k: .92, name: 'ボブ', c: GOLD, hor: 1, nz: 236, nx: 560, ny: 395, ez: 76, push: .06 }],
  [X.marP, X.bra, 'martinelli', { ...OUT, at: [540, 960], k: .80, name: 'マルティネッリ', c: '#c9d2e2', hor: 1, nz: 138, nx: 540, ny: 370, ez: 76, push: .05 }],
  [X.bra, X.m79, 'nor_bra', { ...LIVE }],
  [X.wolP2, X.four, 'wolfe', { ...MEN, at: [560, 1030], k: .80, name: 'ウルフ', c: GOLD, hor: 1, nz: 226, nx: 560, ny: 400, ez: 78, push: .06 }],
  [X.bobP3, X.one, 'bobb', { ...MEN, at: [540, 800], k: .70, name: 'ボブ', c: GOLD, hor: 1, nz: 236, nx: 560, ny: 395, ez: 76, push: .06 }],
  // people who have just seen the result: real, grey, slow (it also keeps the stretch without real pictures under 12 s)
  [X.if1, X.if1 + 3 * b, 'nor_bra', { ...LIVE, skip: .92, speed: .95, sat: .08, gain: .8, k: 1.2, look: [430, 1330], top: .55, topTo: .5 }],
  [X.joy, X.row, 'nor_joy', { ...LIVE, look: [60, 760], k: 1.22, skip: .05 }], [X.row, X.fair, 'nor_row3', { ...LIVE, look: [690, 260], k: 1.22, skip: .3, top: .2 }],
  [X.fair, X.nylP, 'nor_save', { ...LIVE, time: t => lerp(.95, 2.05, clamp(t / (3.5 * b))), look: [640, 930], k: t => lerp(1.18, 1.34, clamp(t / 2.2)), push: 0 }],
  [X.nylP, X.next, 'nyland', { ...MEN, at: [540, 900], k: .78, name: 'ニランド', c: WHITE, hor: 1, nz: 200, nx: 540, ny: 420, ez: 76, push: .06 }],
  [X.next, X.law, 'nor_game', { ...LIVE, k: t => lerp(1.12, 1.27, clamp(t / 4.4)), look: [420, 1240], top: .55, topTo: .5 }],
  [X.law, X.last, 'nor_flag', { ...LIVE, k: t => lerp(1.12, 1.25, clamp(t / 4.4)), look: [420, 1150], top: .45 }],
  [X.last, X.loop, 'wolfe', { ...MEN, colour: .55, at: [540, 1040], k: .76, name: 0, dim: .30, blur: 12, push: .05, slam: .05, hud: 1 }],
  [X.loop, X.end, 'haaland', { ...COVER, push: 0, flash: .5, k: (t, u) => .61 * lerp(1.10, 1, ease.out(u)) }],
];
export const SH = Object.fromEntries(Object.keys(X).filter(k => k !== 'end').map(k => [k, shots.find(s => s.a === X[k])]));
export { X, inv, goalT, G, NET, T, FLY, TOP, SEAT, LEFT5, hero, ring, net, feet, cast, makeBall, setup };
const hit = (t, g = -4, o = {}) => [[t, 'tom', g, { wet: -8, ...o }], [t, 'sub', g - 3]], RR = p => X.real + p - P0, h0 = X.head0 + .62, n0 = X.net0 + .40, hs = X.head + .82, kickA = X.pk + 1.25 / .8, saveA = X.pk + 1.66 / .8, five1 = i => X.five + .62 + i * .20, m16 = ph('n12', 1) + .42, g1 = ph('n12', 2) + .05, fill = ph('n15', 2) + .70, open = at('n16') + 1.62, eins = ph('n14', 0) + .93;
const sound = {
  // v6s.wav = the piece up to the kick-off of the goal, silence, its great lift exactly at the goal, eight beats twice near the end (tools/music.py --join)
  music: { f: 'v6s.wav', at: 0, from: 0, duck: 7, g: [[0, 1], [X.haaP, 0], [X.pk - .05, 0], [X.pk + .1, -5], [X.cb, -2], [X.wide, 1], [X.m79 - .05, 0], [X.m79 + .1, -7], [X.five, 0], [X.gap, -1], [m16, 1], [X.one, -2], [X.head - .05, -3], [X.head + .1, -10], [X.if1 - .05, -10], [X.if1 + .15, -8], [X.real - .4, -10], [X.real - .02, -60], [goalT - .03, -60], [goalT - .005, .8], [X.joy, -.6], [X.fair, -1], [X.fair + .3, -4], [X.next, -1], [X.law, 0], [X.last, 0], [X.end - .4, 1], [X.end, -8]] },
  amb: [[0, 4], [X.head0 - .05, 4], [X.head0 + .05, -3], [n0, 5], [X.haaP - .05, 3], [X.haaP + .1, -11], [X.two, -8], [X.wolP, -11], [X.pk - .05, -10], [X.pk + .1, 1], [saveA, 5], [X.pk2 - .05, 3], [X.pk2 + .1, -6], [X.cb, -9], [X.wide - .05, -9], [X.wide + .1, -1], [X.sorP + .1, -11], [X.wide3, -8], [X.marP, -11], [X.bra - .05, -10], [X.bra + .1, 0], [X.m79 - .05, -2], [X.m79 + .1, -9], [X.run, -7], [X.gap, -12], [X.bob3, -7], [X.one, -9], [X.head - .05, -8], [X.head + .1, -16], [X.if1 + .1, -17], [X.real - .1, -17], [X.real + .03, 1], [RR(.9), 3], [goalT, 5], [goalT + .25, 7], [X.joy, 5], [X.row, 3], [X.fair - .05, 2], [X.fair + .15, -8], [X.nylP, -12], [X.next - .05, -10], [X.next + .15, -3], [X.law, -5], [X.last - .05, -7], [X.last + .15, -13], [X.loop - .1, -10], [X.loop + .05, 3], [X.end, 2]],
  mute: [[0, 0], [X.haaP - .02, 0], [X.haaP + .1, .9], [X.two, .6], [X.wolP, .9], [X.pk - .02, .8], [X.pk + .08, 0], [X.pk2 - .02, 0], [X.pk2 + .1, .75], [X.cb, .6], [X.wide, .3], [X.sorP, .9], [X.wide3, .6], [X.marP, .9], [X.bra, .2], [X.m79, .8], [X.run, .4], [X.gap, .85], [X.bob3, .5], [X.one, .6], [X.head - .02, .5], [X.head + .08, 1], [X.if1 + .1, 1], [X.real - .05, 1], [X.real + .02, 0], [X.row, 0], [X.fair, .6], [X.nylP, .9], [X.next, .3], [X.last, .9], [X.loop - .05, .9], [X.loop + .05, 0], [X.end, 0]],
  sfx: [
    [0, 'cheer_l', -5, { len: 1.6, fi: .01, fo: .3, hp: 160 }], [.02, 'sub', -7], [X.smoke - .02, 'swipe', -9, { peak: 1 }], [X.smoke + .02, 'cheer_m', -7, { len: 1.2, fi: .1, fo: .4 }], [X.head0 - .02, 'swipe', -8, { peak: 1 }], [h0 - .5, 'air', -9, { peak: .4 }], [h0, 'kick', -1, { rate: .8, wet: -6 }], ...hit(h0, -3), [h0, 'gold', -6], [X.net0, 'metal', -10, { peak: 1 }], [n0 - .16, 'cloth', -4, { rate: 1.5 }], [n0, 'sub2', -5, { len: 1.0, fo: .5 }], [n0, 'tom', -4, { rate: .85, wet: -7 }], [n0 + .05, 'net', -1, { wet: -8 }], [n0, 'cheer_l', -3, { len: 1.1, fo: .4, hp: 160 }],
    [X.haaP - .02, 'shutter', -2], ...hit(X.haaP, -4), [ph('n02', 0) + .80, 'gold', -8], [X.two - .02, 'swipe', -10, { peak: 1 }], [X.two + 1.40, 'pop2', -7], [X.two + 1.40, 'sub', -7], [X.two + 1.62, 'pop2', -8, { rate: 1.12 }], [X.wolP - .02, 'shutter', -2], ...hit(X.wolP, -4), [X.bobP - .02, 'shutter', -2], ...hit(X.bobP, -3), [X.bobP, 'gold', -8],
    // the penalty: the shot, the hands, the roar
    [X.pk - .02, 'swipe', -9, { peak: 1 }], [X.pk + .1, 'heart2', -10, { len: 1.3, fo: .2, lp: 280 }], [kickA, 'kick', 0, { wet: -6 }], [saveA, 'cloth', -3, { rate: 1.2 }], [saveA, 'tom', -4, { wet: -7 }], [saveA + .03, 'gasp', -6], [saveA + .08, 'cheer_m', -4, { len: 2.0, fi: .06, fo: .8 }], [ph('n04', 2) - .02, 'pop2', -9], [X.pk2 + .62, 'tom', -3, { rate: .8, wet: -7 }], [X.pk2 + .62, 'sub', -5], [X.cb - SCAN - .01, 'scan', -5], [X.cb + .05, 'air', -7, { peak: .6 }], [X.cb + .85, 'pop2', -8], [X.cb + 1.02, 'pop2', -8, { rate: 1.1 }], [X.cb + 1.35, 'tom', -6, { wet: -8 }],
    // half-time
    [X.wide - .02, 'swipe', -9, { peak: 1 }], ...hit(X.wide + .08, -3), [X.sorP - .02, 'shutter', -4], [X.sorP + .02, 'sub1', -8], [X.schP - .02, 'shutter', -2], ...hit(X.schP, -4), [X.bobP2 - .02, 'shutter', -2], ...hit(X.bobP2, -4), [X.wide3 - .02, 'swipe', -9, { peak: 1, rate: .8 }], [X.wide3 + .35, 'air', -7, { peak: .6, rate: .8 }], ...hit(X.wide3 + 1.0, -2), [X.wide3 + 1.0, 'gold', -7],
    [X.marP - .02, 'shutter', -4], [X.marP + .02, 'sub1', -8], [X.bra - .02, 'swipe', -10, { peak: 1 }], ...hit(X.bra + .02, -4), [X.bra + .05, 'gasp', -8], [X.m79 - .02, 'swipe', -9, { peak: 1, rate: .8 }], [X.m79 + .05, 'heart2', -9, { len: 2.0, fo: .3, lp: 280 }], ...hit(at('n08') + .78, -1), [at('n08') + .78, 'gold', -6],
    // five, two
    ...count(5, i => [five1(i), 'pop2', -8 + i * .5, { rate: .9 + i * .07 }]), ...hit(five1(4), -5), [X.five + 1.95, 'tom', -4, { rate: 1.15, wet: -8 }], [X.five + 1.95, 'pop2', -7, { rate: 1.3 }],
    [X.run - .02, 'swipe', -8, { peak: 1 }], ...steps(X.run + .05, X.wolP2 - .08, 5, -7), [X.wolP2 - .02, 'shutter', -2], ...hit(X.wolP2, -2), [X.wolP2, 'gold', -7], [X.four - .02, 'swipe', -9, { peak: 1 }], [X.four + .05, 'pop2', -8, { rate: .8 }], ...steps(X.four + .1, X.gap - .15, 6, -10),
    // sixteen metres, one goal, two goals
    [X.gap - .02, 'swipe', -10, { peak: 1, rate: .8 }], [X.gap + .38, 'air', -8, { peak: .7, rate: .7 }], ...hit(m16, -1), [m16, 'gold', -5], [g1, 'metal', -8, { peak: 1, rate: .8 }], [g1, 'tom', -5, { wet: -8 }], [g1 + .42, 'metal', -7, { peak: 1, rate: .9 }], ...hit(g1 + .42, -3), [X.bob3 - .02, 'swipe', -9, { peak: 1 }], ...hit(X.bob3 + .40, -4), [X.bobP3 - .02, 'shutter', -2], ...hit(X.bobP3, -3), [X.bobP3, 'gold', -8],
    [X.one - .02, 'swipe', -10, { peak: 1 }], ...hit(eins, -1), [eins, 'gold', -6], [X.head - .01, 'stop', -4], [X.head + .02, 'vacuum', -8, { len: .8, fo: .3 }], [X.head + .1, 'heart', -8, { len: .7, fo: .2, lp: 260 }], [hs, 'kick', 0, { rate: .75, wet: -5 }], ...hit(hs, -2, { rate: .85 }), [hs + .02, 'sub2', -6, { len: 1.0, fo: .5 }],
    // what if
    [X.if1, 'swipe', -5, { peak: 1, rate: .7 }], [X.if1 + .02, 'stop', -1], [X.if1 + .06, 'tom', -6, { rate: .7, wet: -8 }], [GH(), 'pop2', -7, { rate: .8 }], [ph('n15', 2), 'air', -9, { peak: .3, rate: .8 }], ...hit(fill, -3, { rate: .85 }), [ph('n16', 0) + .55, 'pop2', -6, { rate: 1.1 }], [X.if2 + .02, 'swipe', -11, { peak: 1, rate: .7 }], ...hit(open, -3), [X.if2 + 2.1, 'air', -8, { peak: .4 }],
    // real speed: only the stadium and the ball
    [X.real - .1, 'swipe', -8, { peak: 1 }], ...steps(X.real + .1, RR(-.1), 3, -12), [RR(-.45), 'kick', -12, { rate: 1.2 }], [RR(0), 'kick', 2, { wet: -5 }], [RR(0) + .03, 'sand', -12], [RR(.1), 'air', -7, { peak: .4 }], [RR(.75), 'gasp', -9], [RR(HEAD), 'kick', 0, { rate: .78, wet: -5 }], [RR(HEAD), 'tom', -6, { wet: -8 }], [RR(1.45), 'cloth', -5, { rate: 1.5 }], [goalT + .05, 'net', 1, { wet: -7 }], [goalT, 'sub2', -3, { fo: .8 }], [goalT + .01, 'cheer_l', 1, { fo: 2.6, len: 6.2, hp: 160 }], [goalT + .5, 'cheer_m', -5, { fo: 1.8 }],
    [X.joy - .02, 'shutter', -4], [X.row - .02, 'shutter', -4], ...hit(X.row + .03, -3), [X.fair - .02, 'swipe', -10, { peak: 1, rate: .7 }], [X.fair + 1.2, 'cloth', -8, { rate: .8 }], [X.nylP - .02, 'shutter', -3], ...hit(X.nylP, -4), [ph('n17', 1) + .6, 'gold', -9],
    [X.next - .02, 'swipe', -10, { peak: 1 }], ...hit(ph('n18', 1), -5), ...hit(ph('n18', 2) + .55, -3), [ph('n18', 2) + .55, 'gold', -7],
    [X.law - .02, 'swipe', -11, { peak: 1, rate: .8 }], ...hit(ph('n19', 1), -5), ...hit(ph('n19', 2) + .1, -4), [ph('n19', 2) + 1.05, 'gold', -7], [X.last - .02, 'shutter', -4], [X.last, 'air', -10, { peak: 1 }], [ph('l16', 1) - .03, 'gold', -6], [ph('l16', 1) - .03, 'sub2', -6, { fo: 1.2 }], [ph('l16', 1) - .03, 'tom', -8, { rate: .85, wet: -8 }], [X.loop - .02, 'swipe', -11, { peak: 1 }], [X.loop, 'cheer_l', -8, { len: .6, fi: .02, fo: .1, hp: 160 }],
  ],
};
const WHIPS = [[X.five, 1, .8], [X.if1, 1, 1.1], [X.real, 1, 1]];
export default { name: 'norway', TL, sound, whips: WHIPS, photos: PHOTOS, tracks: T, cast, face: t => { const k = [[-1, 42, 24], [0, 43.6, 20.4], [.6, 44.6, 9.5], [HEAD, 45.8, -1], [GOAL, 52.5, -2.9]]; let i = 0; while (i < k.length - 2 && t > k[i + 1][0]) i++; const u = clamp((t - k[i][0]) / (k[i + 1][0] - k[i][0])); return [lerp(k[i][1], k[i + 1][1], u), lerp(k[i][2], k[i + 1][2], u)]; }, ball: makeBall, setup, world: { home: ['#f2cf1d', '#e9b813', '#1c8a4b'], away: ['#c9142a', '#eef0f4', '#15234f'] }, shots,
  over: (c, P) => { const t = c.t, h = c.hud;
    if (t < X.haaP || t >= X.loop) { const q = t >= X.loop ? 9 : t - (X.head0 + .62), g = h.g, k = q >= 0 && q < 5 ? .13 * Math.exp(-q * 8) : 0; g.save(); g.translate(540, 330); g.scale(1 + k, 1 + k); g.translate(-540, -330);
      h.title([['ノルウェー 2–1 ブラジル', 66, '#e6edfa', 2]], 170, { t: 9 }); h.title([['なぜ、頭で', 168, WHITE, 2]], 400, { t: 9 }); h.title([['勝てた？', 220, GOLD]], 640, { t: 9, ez: 60, key: 'なぜ、頭で勝てた？' }); g.restore();
      h.flash(.24 * Math.exp(-Math.max(0, q) * 12) * (q >= 0 && q < 5 ? 1 : 0)); }
    else if (t < X.last) h.bug(sstep(X.haaP, X.haaP + .3, t));
    if (t >= X.last && t < X.loop) { const m = ph('l16', 1); h.title([['ボールの外側に', 112]], 330, { t: t - at('l16') + .05, ez: 44 }); h.title([['もう一人の主役がいる', 100, GOLD]], 520, { t: t - m + .05, ez: 44 }); }
    captions(c, TL, ['n01', 'l16', ...(t < X.pk2 && t > X.pk ? [] : [])]); } };
