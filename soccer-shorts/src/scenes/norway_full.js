// The long, wide version (16:9) of norway.js: the goal once as it happened, the 1.2 seconds as a ruler, the two changes at half-time, Brazil's answer, the sixteen metres, two what-ifs and what was fair.  Men, ball and marks come from norway.js.
// Real pictures of the same match (CC BY): the penalty that was saved, the seconds after the second goal, Neymar's late penalty and the row after the match.  Haaland's two goals are not in any footage that may be used again: they are drawn from measured positions.
import base, { SH, G, T, FLY, LEFT5, hero, ring, net, feet, cast, HEAD, GOAL, NO, BR, LC, RC } from './norway.js';
import { BRA26, HAIR, sk } from './kits.js';
import { mixCam, orbit, fit } from '../engine/film.js';
import { clamp, lerp, sstep, ease } from '../engine/util.js';
import { dense } from '../engine/track.js';
import { plan, timeline, captions, dim, glow, headOf, camPath, dive, ballFx, GOLD } from './common.js';
import { WHITE, C, hide, clocks, dist, mid, word, label, maybe, steps, GREY, count, cheer, spark, place, chap } from './helpers.js';

const { X, TL, shot } = plan([
  // the gap in the logic, the small answer
  ['cover', 1.6, ['w01', .1]], ['smoke', 3.95, ['w02', 1.12]], ['head0', 2.55, ['w03', .1]], ['net0', 1.9],
  ['haaP', 2.1, ['n02', .15]], ['two', 4.7, ['w04', .1]], ['wolP', 1.35, ['w05', .15]], ['bobP', .95], ['meas', 2.45], ['meas2', 2.6],
  // where we are
  ['s1', 4.2, ['w06', .2]], ['s2', 3.7, ['w07', .5]], ['pk', 3.3, ['w08', .15]], ['pk2', 5.6, ['w09', 2.55]], ['s3', 4.3, ['n08', .2], ['w10', 2.25]],
  // once at real speed, once slowly from the goal
  ['once', 5.5], ['boom', 2.6], ['slow', 8.4],
  // 1  the ruler
  ['r0', 2.75, ['w11', .9]], ['sec', 1.95], ['run12', 4.3, ['w12', .1]], ['r1', 1.15, ['w13', .1]], ['cb', 2.2], ['gw', 6.35, ['w14', .1], ['w15', 3.45]],
  // 2  Norway move first
  ['half', 4.5, ['w16', .95]], ['sorP', 2.35, ['w17', .1]], ['sorB', 1.1], ['schP', 1.65, ['w18', .1]], ['bobP2', 1.6], ['duo', 2.5, ['w19', -.45]], ['w41', 7.3, ['w20', .15], ['w21', 4.75]], ['flag', 4.2, ['w22', .15]],
  // 3  Brazil answer
  ['bra0', 3.0, ['w23', .95]], ['marP', 2.3, ['w24', .1]], ['bra', 4.5], ['back4', 4.3, ['w25', .35]],
  // 4  minute 79
  ['c4', 1.75, ['w26', .95]], ['m79', 3.3], ['five', 3.4, ['w27', .1]], ['run', 2.15, ['w28', .1]], ['wolP2', 1.6], ['four', 2.4, ['n11', .1]], ['gap', 6.9, ['w29', .1], ['w30', 3.75]],
  ['bob3', 1.15, ['n13', .1]], ['bobP3', 1.5], ['b16', 3.2, ['w31', .1]], ['one', 4.1, ['w32', .1]], ['head', 3.7, ['w33', .1]], ['haaP2', 1.7],
  // 5  what if
  ['gry', 3.35, ['w34', .9]], ['if1', 3.35, ['w35', 1.75]], ['if2', 2.1], ['wolP3', 1.2], ['if3', 4.8, ['w36', .1], ['w37', 3.05]], ['if4', 2.1], ['bobP4', 1.0], ['any', 2.8, ['w38', .1]],
  ['real2', 7.1],
  // fair to both
  ['joy', 3.2, ['w39', .35]], ['ney', 4.0, ['w40', .1]], ['xg', 3.7, ['w41', .15]], ['save2', 3.9, ['w42', .15]], ['nylP', 1.7],
  // the root, where to look next time, the rule
  ['rowc', 4.0, ['w43', .1]], ['far', 4.7, ['w44', .1]], ['row', 3.0], ['next', 4.4, ['n18', .15]], ['next2', 3.9, ['w45', .3]], ['law', 4.7, ['n19', .2]], ['last', 5.1, ['l16', .2]],
]);
const { at, end, ph } = timeline(TL);

// ---------------------------------------------------------------- cameras and marks
const START = -1.05, AG = -1.35, goal1 = X.once + GOAL - START, goal2 = X.real2 + GOAL - AG;
const sky = { p: [40, -56, 38], l: [10, 0, 0], fov: 50, up: 0, sh: 60 };
const under = (n, hud) => shot(n, { play: () => -2, cam: () => sky, hud });   // a real picture covers it
const W = (k, o) => { const { a, b, ...q } = SH[k]; return { ...q, ...o }; };
const TOP = (pt, az, el, o = {}) => fit(pt.map(p => (p.length > 2 ? p : [...p, 0])), az, el, { fov: 34, box: [420, 330, 1500, 900], ...o });
const WFLY = FLY.map(([t, q]) => [t, { ...q, fov: q.fov - 9 }]);
const nm = (c, k, s, o = {}) => c.hud.tag(headOf(c.A[k]), s, c.cam, { size: 46, big: 1, ...o });
const score = (c, s, o) => c.hud.score({ y: 400, l: 'ノルウェー', r: 'ブラジル', s, lc: LC, rc: RC, ...o });
const num = (c, v, u, t0, x, y, z, o = {}) => { const k = ease.out(clamp((c.t - t0) / .16)); if (k > 0) c.hud.num(v, u, x, y, { size: z * (1.2 - .2 * k), align: 'center', c: GOLD, ...o, a: k * (o.a ?? 1) }); };
const flash = (c, P) => c.hud.flash(.42 * Math.exp(-Math.max(0, P - GOAL) * 10) * (P >= GOAL ? 1 : 0));
const PARTS = [['r0', 1, 'ものさし', 'half'], ['half', 2, 'ノルウェーの一手', 'bra0'], ['bra0', 3, 'ブラジルの答え', 'c4'], ['c4', 4, '決まった瞬間', 'gry'], ['gry', 5, 'もしも', 'real2']];
// the seat of the supporter who filmed the match, for the whole 16:9 picture (tools/measure/photocam.py: 5 px at most)
const SEAT = { p: [68.99, -85.55, 40.89], l: [59.10, -50.89, 23.54], fov: 20.43, roll: .0054, up: 0, sh: 60, near: 60 }, SCAN = .55, FROZEN = 2.2667;
const fromSeat = (c, to, d) => (c.tt >= d ? to : { ...dive(SEAT, to, c.tt, d), near: Math.max(.2, 60 - 90 * ease.io5(c.tt / d)) });
// the goal seen from behind its left post: both men who never touch the ball are in the picture
const GOALFLY = [[-.5, { p: [65.5, 9.0, 8.2], l: [46.0, 6.2, .8], fov: 33, up: 0 }], [.45, { p: [63.0, 8.2, 6.6], l: [46.2, 4.6, .9], fov: 33, up: 0 }], [.85, { p: [59.6, 6.8, 4.6], l: [46.0, .6, 1.4], fov: 31, up: 0 }], [1.18, { p: [58.2, 6.2, 3.9], l: [46.2, -1.0, 1.7], fov: 28, up: 0 }], [1.45, { p: [57.8, 6.3, 3.6], l: [48.4, -.9, 1.5], fov: 31, up: 0 }], [1.75, { p: [57.6, 6.6, 3.2], l: [51.0, .6, 1.1], fov: 36, up: 0 }], [2.9, { p: [57.4, 7.2, 2.9], l: [50.6, 1.9, 1.1], fov: 34, up: 0 }]];
// the whole picture from the side: Bobb near, Wolfe far
const SIDE = [[-1.4, { p: [35.5, -46, 17], l: [43.6, 6.0, .4], fov: 27, up: 0 }], [0, { p: [36.5, -45, 16.5], l: [44.0, 4.4, .6], fov: 27, up: 0 }], [HEAD, { p: [38.0, -42, 15], l: [46.0, -.6, 1.0], fov: 23, up: 0 }], [GOAL, { p: [38.6, -41, 14.5], l: [48.4, -1.4, 1.0], fov: 20, up: 0 }], [3.2, { p: [39.6, -39, 13], l: [47.0, -1.2, 1.0], fov: 15, up: 0 }], [6, { p: [40.2, -38, 12.4], l: [46.4, -1.0, 1.0], fov: 12.5, up: 0 }]];
const real = (K, r = 2.4) => ({ mb: 5, shutter: .5, look: (c, P) => { hide(c, 'ref'); const q = P ?? c.P, p = camPath(K, q).p; for (const a of c.film.list) if (a.visible && !['haaland', 'schjelderup', 'gabriel', 'alisson'].includes(a.key)) { const [x, y] = a.at(q); if (Math.hypot(x - p[0], y - p[1]) < r) a.visible = false; } }, cam: (c, P) => ({ ...camPath(K, P), sh: 30 }), fx: (c, P) => { net(c, P); spark(c, c.film.ball.h1, (P - HEAD) / .10); cheer(c, .1 + .9 * sstep(GOAL, GOAL + .15, P)); ballFx(c, { len: .4, px: 24, r: .6 }); } });
const ghost = (c, k) => { const g = c.A[k]; g.visible = true; g.f.u.uGhost.value.set(.5, 1, .7, .12); g.f.u.uAlpha.value = 1; glow(g, .25, BR); };
const two = 14.64, FRONT = (pt, az, el, o) => TOP(pt, az, el, { fov: 30, ...o });   // az 180 = from midfield: the goal behind, left and right as the attackers see them
// lines of the pitch on the frozen real picture: found, then joined
const MARK = [[36, 20.16], [52.5, 20.16], [47, 9.16], [52.5, 9.16], [36, 7.31], [36, -7.31], [47, -9.16], [52.5, -9.16], [36, -20.16], [52.5, -20.16]], JOIN = [[1, 0], [0, 8], [8, 9], [9, 1], [3, 2], [2, 6], [6, 7]];
const marks = (c, t0) => { c.film.setCam(c.cam, SEAT); const g = c.hud.g, q = MARK.map(m => c.hud.proj([...m, 0], c.cam)); g.save(); g.lineCap = 'round'; JOIN.forEach(([i, j], n) => { const k = ease.io(clamp((c.t - t0 - .55 - n * .07) / .35)); if (k <= 0) return; g.strokeStyle = 'rgba(5,10,24,.6)'; g.lineWidth = 9; for (const s of [0, 1]) { if (s) { g.strokeStyle = GOLD; g.lineWidth = 5; } g.beginPath(); g.moveTo(q[i].x, q[i].y); g.lineTo(lerp(q[i].x, q[j].x, k), lerp(q[i].y, q[j].y, k)); g.stroke(); } }); q.forEach((p, i) => { const k = ease.back(clamp((c.t - t0 - i * .05) / .2)); if (k <= 0) return; g.fillStyle = '#0a1022'; g.beginPath(); g.arc(p.x, p.y, 15 * k, 0, 7); g.fill(); g.fillStyle = WHITE; g.beginPath(); g.arc(p.x, p.y, 9 * k, 0, 7); g.fill(); }); g.restore(); };
// goals drawn standing on a line of the pitch
const gate = (c, A, B, s0, k, o = {}) => { if (k <= 0) return; const D = Math.hypot(B[0] - A[0], B[1] - A[1]), w = 7.32, m = s0 + w / 2, h = c.hud, g = h.g, P = (d, z) => { const s = lerp(m, s0 + d * w, k), q = h.proj([lerp(A[0], B[0], s / D), lerp(A[1], B[1], s / D), z], c.cam); return [q.x, q.y]; }, L = (a, b) => { g.moveTo(...a); g.lineTo(...b); }; g.save(); g.globalAlpha = Math.min(1, k) * (o.a ?? 1); g.lineJoin = g.lineCap = 'round'; const Q = [P(0, 0), P(0, 2.44), P(1, 2.44), P(1, 0)]; g.fillStyle = 'rgba(255,193,69,.30)'; g.beginPath(); Q.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fill(); g.strokeStyle = 'rgba(255,255,255,.34)'; g.lineWidth = 2; g.beginPath(); for (let i = 1; i < 12; i++) L(P(i / 12, 0), P(i / 12, 2.44)); for (let i = 1; i < 5; i++) L(P(0, i * 2.44 / 5), P(1, i * 2.44 / 5)); g.stroke(); for (const [c2, lw] of [['rgba(5,10,24,.7)', 15], [WHITE, 9]]) { g.strokeStyle = c2; g.lineWidth = lw; g.beginPath(); Q.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke(); } g.restore(); };
const span = (c, x, y0, y1, k, o = {}) => k > 0 && c.fx.path([[x, y0], [x, lerp(y0, y1, k)]], { c: GOLD, w: .20, a: 1, ...o });

// ---------------------------------------------------------------- shots
const CB = ['marquinhos', 'gabriel'], BACK = ['bc', 'marquinhos', 'gabriel', 'b16'];
const shots = [
  under('cover'), under('smoke'),
  shot('head0', W('head0', { cam: (c, P) => { const [x, y] = c.A.haaland.at(clamp(P, .8, 1.45)); return { p: [48.9 - .2 * c.tt, 2.7 - .2 * c.tt, 1.35], l: [x + .55, y + 1.15, 1.95], fov: 34, up: 0, side: .86, sh: 14, dof: [4.9, .9, 7] }; } })),
  shot('net0', W('net0', { play: t => GOAL + (t - .32) * .85, cam: c => ({ p: [54.5, 3.6 - c.tt * .3, 1.9], l: [51.6, -2.4, 1.3], fov: 50, up: 0, side: .72, sh: 16 }) })),
  under('haaP'),
  shot('two', { play: t => -.95 + t * .42, look: c => { const k = sstep(.9, 1.4, c.tt); hide(c, 'ref'); dim(c.film, lerp(.9, .34, k), ['wolfe', 'bobb']); for (const n of ['wolfe', 'bobb']) glow(c.A[n], .22 * k); }, cam: c => { const pt = [[37, 19], [37, -19], [52.5, 19], [52.5, -19]], B = { box: [330, 260, 1590, 900], x: { side: .22 } }; return mixCam(TOP(pt, -92, 44, B), TOP(pt, -88, 52, B), ease.io(c.u)); }, fx: (c, P) => { const k = sstep(1.0, 1.4, c.tt); if (k > 0) for (const n of ['wolfe', 'bobb']) { hero(c, n, P, { a: k, h: 9, pa: .8 }); c.fx.trail(c.A[n], -1, P, { c: GOLD, a: .9 * k, w: .2 }); } ballFx(c, { len: .3, r: .6, px: 20 }); },
    hud: c => { const k = c.t - ph('w04', 2); nm(c, 'wolfe', 'ウルフ', { c: GOLD, size: 58, t: k, dx: -110 }); nm(c, 'bobb', 'ボブ', { c: GOLD, size: 58, t: k - .2, dx: 110 }); } }),
  under('wolP'), under('bobP'),
  shot('meas', { play: () => -.5, cam: () => SEAT, look: c => hide(c, 'ref'), hud: c => { if (c.tt < 1.95) marks(c, X.meas + .30); if (c.tt < 2.1) c.hud.title([['芝の線から 計算', 100, GOLD]], 250, { x: 480, t: c.tt - .15 }); } }),
  shot('meas2', { play: t => -.5 + .25 * t, mb: 3, look: c => { const k = sstep(.4, 1.0, c.tt); hide(c, 'ref'); dim(c.film, lerp(1, .42, k), ['wolfe', 'bobb']); for (const n of ['wolfe', 'bobb']) glow(c.A[n], .2 * k); }, cam: c => fromSeat(c, TOP([[37, 18], [37, -19], [52.5, 18], [52.5, -19]], -86, 52, { box: [360, 280, 1560, 900], x: { side: .22 } }), 1.35),
    fx: (c, P) => { const k = sstep(1.0, 1.35, c.tt); for (const a of c.film.list) if (a.visible && k > 0 && !['wolfe', 'bobb'].includes(a.key)) c.fx.ring(...a.at(P), { r: .55, c: WHITE, w: .07, a: .8 * k }); if (k > 0) for (const n of ['wolfe', 'bobb']) hero(c, n, P, { a: k, h: 7, pa: .7 }); const q = ease.io(clamp((c.tt - 1.25) / .5)); if (q > 0) for (const n of ['wolfe', 'bobb']) { const [x, y] = c.A[n].at(P); c.fx.path([[x, y], [lerp(x, 52.5, q), y]], { c: WHITE, w: .14, a: .9 }); } },
    hud: (c, P) => { const k = c.tt - 1.7; if (k > 0) for (const n of ['wolfe', 'bobb']) { const [x, y] = c.A[n].at(P); c.hud.pin([(x + 52.5) / 2, y, .1], (52.5 - x).toFixed(1) + 'm', c.cam, { size: 58, c: GOLD, t: k, num: true, bg: 'rgba(5,10,24,.72)' }); } } }),

  under('s1', c => { place(c, '試合の前　ニューヨーク・ニュージャージー', c.tt / .2); c.hud.title([['ワールドカップ', 90, '#e6edfa']], 250, { x: 560, t: c.t - ph('w06', 1) + .05 }); c.hud.title([['ベスト16', 190, GOLD]], 470, { x: 560, t: c.t - ph('w06', 1) - .85 }); }),
  under('s2', c => { place(c, '試合の前　ニューヨーク・ニュージャージー', 1); num(c, '5', '回', at('w07') + 1.02, 1560, 490, 300, { c: BR }); label(c, '優勝', 1560, 220, c.t - at('w07') - .62, { size: 76 }); }),
  under('pk', c => place(c, '前半14分　ブラジルのPK', c.tt / .15)),
  under('pk2', c => { const k = c.t - at('w09'); place(c, '前半14分　ブラジルのPK', 1); if (k < ph('w09', 1) - at('w09') + .15) c.hud.title([['止めた', 220, GOLD]], 420, { x: 480, t: k + .02 }); else score(c, '0 – 0', { x: 560, top: '前半', a: clamp((k - .98) / .14) }); }),
  under('s3', c => { place(c, '試合中の スタジアム', c.tt / .2); num(c, '79', '分', at('n08') + .78, 560, 470, 380, { c: WHITE }); }),

  shot('once', { ...real(WFLY), play: t => START + t, hud: (c, P) => { flash(c, P); if (P < .2) nm(c, 'schjelderup', 'シェルデルップ', { c: NO, size: 48, t: c.tt - .15 }); if (P > .45 && P < 1.5) nm(c, 'haaland', 'ハーランド', { c: NO, size: 56, t: P - .45, dx: -60 }); if (P > GOAL) score(c, '1 – 0', { y: 850, a: clamp((P - GOAL - .25) / .12), top: '後半34分　ハーランド' }); } }),
  under('boom', c => place(c, '試合のあと　ノルウェーの サポーター', c.tt / .2)),
  shot('slow', { ...real(GOALFLY, 1.6), mb: 6, shutter: .45, play: 0, hud: (c, P) => { flash(c, P); place(c, 'ゴールの うしろから', c.tt / .2); } }),

  // ---- 1  the ruler
  under('r0', c => place(c, '試合中の スタジアム', c.tt / .2)),
  shot('sec', { play: 0, mb: 4, look: c => { hide(c, 'ref'); dim(c.film, .62, ['schjelderup', 'haaland']); }, cam: c => { const pt = [[40.5, 25], [46.5, -3], [52.5, -4], [52.5, 24]]; return mixCam(TOP(pt, -34, 30), TOP(pt, -28, 33), c.u); }, fx: (c, P) => { ring(c, 'schjelderup', P, NO, { r: 1 }); ring(c, 'haaland', P, NO, { r: 1 }); const B = c.film.ball, n = 14, q = clamp(P / HEAD); if (q > 0) c.fx.path(count(n + 1, i => B.pos(HEAD * q * i / n)), { c: GOLD, w: .16, a: .95 }); ballFx(c, { len: .1, r: .7, px: 24 }); }, hud: (c, P) => { c.hud.num((Math.round(clamp(P, 0, HEAD) * 10) / 10).toFixed(1), '秒', 440, 470, { size: 330, align: 'center', c: P >= HEAD - .01 ? GOLD : WHITE }); } }),
  shot('run12', { play: 0, mb: 5, shutter: .5, look: c => { for (const a of c.film.list) a.visible = a.key === 'runner'; }, cam: (c, P) => { const x = c.A.runner.at(clamp(P, -.4, 1.2))[0]; return mixCam({ p: [x - 1.2, -16.6, 1.5], l: [x + 1.3, -10, 1.0], fov: 38, up: 0, sh: 14 }, { p: [14.0, -23.6, 3.0], l: [14.0, -10, .55], fov: 38, up: 0, sh: 20 }, ease.io(clamp((c.tt - .9) / 1.1))); }, fx: (c, P) => { const x = c.A.runner.at(P)[0], q = clamp((x - 8) / 12); for (const i of count(13, i => i)) c.fx.path([[8 + i, -11.1], [8 + i, i % 6 ? -11.6 : -12.0]], { c: i % 6 ? WHITE : GOLD, w: .07, a: .95 }); c.fx.path([[8, -11.1], [20, -11.1]], { c: WHITE, w: .08, a: .8 }); if (q > .01) c.fx.path([[8, -11.1], [8 + 12 * q, -11.1]], { c: GOLD, w: .20, a: 1 }); },
    hud: (c, P) => { const q = clamp(P / 1.2); label(c, '時速36キロ', 960, 300, c.tt - .75, { size: 80, a: 1 - sstep(ph('w12', 1), ph('w12', 1) + .15, c.t) }); c.hud.num((1.2 * q).toFixed(1), '秒', 480, 400, { size: 210, align: 'center', c: WHITE }); if (q > 0) c.hud.num(String(Math.round(12 * q)), 'm', 1440, 420, { size: q >= 1 ? 310 : 250, align: 'center', c: GOLD }); } }),
  under('r1', c => place(c, '試合中の スタジアム', 1)),
  shot('cb', { play: t => -.45 + .16 * t, mb: 3, look: c => { hide(c, 'ref'); dim(c.film, .42, CB); for (const n of CB) glow(c.A[n], .10, BR); }, cam: (c, P) => { const pt = [...feet(c.A, CB, 0), [52.5, 4, 2.4], [52.5, -4, 2.4]], B = { box: [430, 420, 1490, 860] }; return mixCam(FRONT(pt, 184, 20, B), FRONT(pt, 178, 25, B), ease.io(c.u)); }, fx: (c, P) => { const A = c.A.marquinhos.at(P), B = c.A.gabriel.at(P); for (const n of CB) ring(c, n, P, BR, { r: 1.15, fill: .3, w: .11 }); c.fx.path([A, B], { c: WHITE, w: .2, a: 1, grow: ease.out(clamp((c.tt - .25) / .5)) }); },
    hud: (c, P) => { nm(c, 'marquinhos', '4番', { c: BR, size: 58, t: c.tt - .05 }); nm(c, 'gabriel', '3番', { c: BR, size: 58, t: c.tt - .15 }); const q = c.tt - .75; if (q > 0) c.hud.pin([...mid(c.A, ...CB, P), .1], '？', c.cam, { size: 130, c: GOLD, t: q, bg: 'rgba(5,10,24,.72)' }); } }),
  shot('gw', { play: () => -2, look: c => { for (const a of c.film.list) a.visible = false; }, cam: c => { const e = ease.io(clamp((c.t - at('w15') + .2) / .9)); return mixCam({ p: [38.5, -.6, 2.0], l: [52.5, 0, 1.75], fov: 34, up: 0, sh: 24 }, { p: [33.0, 4.4, 3.0], l: [52.5, 3.66, 2.1], fov: 43, up: 0, sh: 24 }, e); },
    fx: c => { const k = ease.io(clamp((c.t - ph('w14', 1) + .1) / .5)), q = clamp((c.t - at('w15') - .05) / .4), r = clamp((c.t - ph('w15', 1) - .05) / .55); if (q <= 0) span(c, 51.6, -3.66, 3.66, k, { w: .16 }); else span(c, 51.6, -3.66, -3.66 + two, Math.max(.5, ease.io(q)), { w: .18 }); if (r > 0) c.fx.path([[49.8, -3.66], [49.8, -3.66 + 12 * r]], { c: '#ff8a4a', w: .28, a: 1, head: 1.1 }); },
    hud: c => { const q = ease.back(clamp((c.t - at('w15') - .05) / .3)); if (q > 0) { gate(c, [52.4, -3.66], [52.4, 40], 0, 1, { a: .9 * Math.min(1, q) }); gate(c, [52.4, -3.66], [52.4, 40], 7.32, q); } if (c.t < at('w15')) num(c, '7.32', 'm', ph('w14', 1), 960, 330, 260); else { num(c, '14.6', 'm', at('w15') + .3, 560, 340, 240); num(c, '12', 'm', ph('w15', 1) + .3, 1440, 340, 240, { c: '#ff8a4a' }); } } }),
  // ---- 2  Norway move first
  under('half', c => { place(c, '試合中の スタジアム', c.tt / .2); if (c.tt > 1.45) c.hud.title([['後半', 230, GOLD]], 470, { x: 560, t: c.tt - 1.45 }); }),
  under('sorP', c => { label(c, '交代で ベンチへ', 560, 330, c.tt - .3, { size: 60 }); c.hud.title([['セルロート', 170, '#c9d2e2']], 520, { x: 560, t: c.t - ph('w17', 1) + .02 }); }),
  under('sorB', c => { label(c, '交代で ベンチへ', 560, 330, 1, { size: 60 }); c.hud.title([['ヌサ', 200, '#c9d2e2']], 570, { x: 560, t: c.tt + .05 }); }),
  under('schP', c => { label(c, 'ピッチへ', 560, 330, c.tt - .1, { size: 60 }); c.hud.title([['シェルデルップ', 128, GOLD]], 510, { x: 560, t: c.t - ph('w18', 1) + .02 }); }),
  under('bobP2', c => { label(c, 'ピッチへ', 560, 330, 1, { size: 60 }); c.hud.title([['ボブ', 210, GOLD]], 575, { x: 560, t: c.tt + .05 }); }),
  under('duo', c => { c.hud.title([['左の 外', 110, WHITE]], 830, { x: 480, t: c.tt + .05 }); c.hud.title([['右の 外', 110, WHITE]], 830, { x: 1440, t: c.tt - .15 }); }),
  shot('w41', { play: t => -.95 + t * .10, mb: 2, look: c => { hide(c, 'ref'); dim(c.film, .40, ['schjelderup', 'bobb']); for (const n of ['schjelderup', 'bobb']) glow(c.A[n], .2); }, cam: (c, P) => { const near = [...feet(c.A, ['schjelderup', 'bobb'], -.6), [52.5, 4, 2.4]], all = [[33, 34], [33, -34], [52.5, 34], [52.5, -34]], B = { box: [230, 470, 1690, 840] }, e = ease.io(clamp((c.t - at('w21') + .5) / 1.0)); return mixCam(mixCam(FRONT(near, 185, 22, B), FRONT(near, 179, 26, B), ease.io(clamp(c.tt / 4))), FRONT(all, 180, 30, { box: [90, 470, 1830, 850] }), e); },
    fx: (c, P) => { const k = ease.io(clamp((c.t - ph('w20', 1) + .5) / .7)), A = c.A.schjelderup.at(P), B = c.A.bobb.at(P), m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], q = ease.io(clamp((c.t - at('w21') - .05) / .7)); for (const n of ['schjelderup', 'bobb']) hero(c, n, P, { h: 7, pa: .7 }); if (k > 0) for (const Q of [A, B]) c.fx.path([m, [lerp(m[0], Q[0], .95 * k), lerp(m[1], Q[1], .95 * k)]], { c: GOLD, w: .28, a: .95, head: 1.3 }); if (q > 0) { c.fx.path([[34, 34 * q], [34, -34 * q]], { c: WHITE, w: .30, a: .95 }); c.fx.path([[34, Math.min(34 * q, A[1])], [34, Math.max(-34 * q, B[1])]], { c: GOLD, w: .55, a: 1 }); } ballFx(c, { len: .1, r: .6, px: 20 }); },
    hud: (c, P) => { nm(c, 'schjelderup', 'シェルデルップ', { c: GOLD, size: 50, t: c.tt - .1 }); nm(c, 'bobb', 'ボブ', { c: GOLD, size: 50, t: c.tt - .2 }); const s = ph('w20', 1) + .85; if (c.t < ph('w21', 1)) num(c, String(Math.round(dist(c.A, 'schjelderup', 'bobb', -.6))), 'm', s, 960, 380, 290); else num(c, '6', '割', ph('w21', 1), 960, 380, 290); } }),
  under('flag', c => { place(c, '試合の前　ニューヨーク・ニュージャージー', c.tt / .2); c.hud.title([['高さより', 110, '#e6edfa']], 230, { x: 520, t: c.t - ph('w22', 0) - .9 }); c.hud.title([['横の広さ', 180, GOLD]], 460, { x: 520, t: c.t - ph('w22', 1) }); }),

  // ---- 3  Brazil answer
  under('bra0', c => place(c, 'ブラジルの サポーター', c.tt / .2)),
  under('marP', c => c.hud.title([['マルティネッリ', 128, '#c9d2e2']], 520, { x: 560, t: c.tt - .9 }), label),
  under('bra', c => { place(c, 'ブラジルの サポーター', 1); const L = [['58分', 'エンドリッキ'], ['67分', 'ダニーロ・サントス'], ['67分', 'ネイマール']], T0 = [X.bra + .1, X.bra + .55, ph('w24', 2)]; L.forEach(([m, s], i) => { const k = ease.out(clamp((c.t - T0[i]) / .2)), y = 260 + i * 190, last = i === 2; if (k <= 0) return; c.hud.text(m, 330 - 40 * (1 - k), y, { font: '700 84px "Barlow Condensed"', align: 'right', c: BR, a: k, stroke: 12 }); c.hud.title([[s, last ? 118 : 92, last ? GOLD : WHITE]], y, { x: 380, align: 'left', t: k * 9, a: k, ez: 40 }); }); }),
  shot('back4', { play: t => -.75 + t * .06, mb: 2, look: c => { hide(c, 'ref'); dim(c.film, .42, BACK); for (const n of BACK) glow(c.A[n], .10, BR); }, cam: (c, P) => { const pt = [...feet(c.A, BACK, -.6), [52.5, 4, 2.4], [52.5, -4, 2.4]], B = { box: [330, 520, 1590, 860] }; return mixCam(FRONT(pt, 186, 17, B), FRONT(pt, 178, 22, B), ease.io(c.u)); }, fx: (c, P) => { BACK.forEach((n, i) => { const k = ease.back(clamp((c.t - at('w25') - .1 - i * .16) / .22)); if (k > 0) ring(c, n, P, BR, { r: 1.15 * k, fill: .34, w: .12 }); }); const k = ease.io(clamp((c.t - at('w25') - .9) / .5)); if (k > 0) BACK.slice(0, 3).forEach((n, i) => c.fx.path([c.A[n].at(P), c.A[BACK[i + 1]].at(P)], { c: BR, w: .12, a: .9 * k })); },
    hud: c => { const n = Math.min(4, Math.floor((c.t - at('w25') - .1) / .16) + 1); if (n > 0) c.hud.num(String(n), '人', 480, 400, { size: 280, align: 'center', c: BR }); word(c, '交代なし', ph('w25', 1) + .02, { x: 1330, y: 390, size: 130, c: WHITE }); } }),

  // ---- 4  minute 79
  under('c4', c => place(c, '試合中の スタジアム', c.tt / .2)),
  shot('m79', W('m79', { play: t => -.75 + t * .03, cam: c => { const e = ease.io(c.u), [x, y] = c.A.schjelderup.at(-.6); return { p: [lerp(39.4, 36.0, e), lerp(30.8, 30.4, e), lerp(2.0, 5.0, e)], l: [lerp(x + 1.2, 46.0, e), lerp(y - 4, 9, e), lerp(1.0, .6, e)], fov: 34, up: 0, sh: 26 }; }, hud: c => { label(c, '0 – 0', 1560, 190, c.tt - .02, { size: 70 }); num(c, '79', '分', X.m79 + .05, 1560, 440, 280, { c: WHITE }); nm(c, 'schjelderup', 'シェルデルップ', { c: NO, size: 50, t: c.t - ph('w26', 1) - .55 }); } })),
  shot('five', W('five', { cam: (c, P) => { const pt = [...feet(c.A, [...LEFT5, 'schjelderup', 'wolfe'], -.5), [50, 8], [50, 26]], B = { box: [520, 380, 1400, 880] }; return mixCam(TOP(pt, -112, 38, B), TOP(pt, -100, 45, B), ease.io(c.u)); }, hud: c => { const n = Math.min(5, Math.floor((c.tt - .62) / .20) + 1), k = c.tt - 1.95; if (n > 0) c.hud.num(String(n), '人', 300, 540, { size: 330 * (1 + .18 * Math.exp(-Math.max(0, c.tt - .62 - (n - 1) * .20) * 14)), align: 'center', c: BR }); if (k > 0) c.hud.num('2', '人', 1620, 540, { size: 330 * (1 + .18 * Math.exp(-k * 14)), align: 'center', c: NO, a: clamp(k / .1) }); } })),
  shot('run', W('run', { cam: (c, P) => { const [x, y] = c.A.wolfe.at(P); return { p: [x - 6.4, y - 3.9, 1.3], l: [x + .6, y - .1, 1.0], fov: 31, up: 0, sh: 18 }; } })),
  under('wolP2', c => c.hud.title([['ウルフ', 230, GOLD]], 540, { x: 560, t: c.t - ph('w28', 1) + .03 })),
  shot('four', W('four', { cam: (c, P) => { const pt = [...feet(c.A, ['wolfe', 'marquinhos'], -.5), ...feet(c.A, ['wolfe', 'marquinhos'], .7), [45, 5]]; const B = { box: [560, 380, 1360, 880] }; return mixCam(TOP(pt, -108, 32, B), TOP(pt, -96, 40, B), ease.io(c.u)); }, hud: c => { nm(c, 'wolfe', 'ウルフ', { c: GOLD, size: 56, dx: -150 }); nm(c, 'marquinhos', '4番', { c: BR, size: 66, t: c.tt - .02, dx: 150 }); } })),
  shot('gap', { play: t => .02 + t * .010, mb: 2, look: c => { hide(c, 'ref', 'b18'); dim(c.film, .36, [...CB, 'haaland']); for (const n of CB) glow(c.A[n], .10, BR); glow(c.A.haaland, .14 * sstep(5.4, 5.9, c.tt), NO); }, cam: (c, P) => { const pt = [...feet(c.A, CB, P), [52.5, 4, 2.4], [52.5, -4, 2.4]], B = { box: [330, 500, 1590, 850] }; return mixCam(FRONT(pt, 188, 16, B), FRONT(pt, 179, 21, B), ease.io(clamp(c.tt / 3.4))); },
    fx: (c, P) => { const A = c.A.marquinhos.at(P), B = c.A.gabriel.at(P), g = ease.io(clamp((c.t - at('w29') - .5) / 1.0)); for (const n of CB) ring(c, n, P, BR, { r: 1.15, fill: .35, w: .12 }); if (g > 0) c.fx.path([A, [lerp(A[0], B[0], g), lerp(A[1], B[1], g)]], { c: WHITE, w: .24, a: 1 }); },
    hud: (c, P) => { const A = c.A.marquinhos.at(P), B = c.A.gabriel.at(P); for (const i of [0, 1]) gate(c, A, B, .59 + i * 7.32, ease.back(clamp((c.t - at('w30') - .02 - i * .42) / .28))); nm(c, 'marquinhos', '4番', { c: BR, size: 60 }); nm(c, 'gabriel', '3番', { c: BR, size: 60 }); num(c, '16', 'm', ph('w29', 1) + .42, 960, 370, 320); } }),
  shot('bob3', { play: t => -.35 + t * .5, mb: 3, look: c => { hide(c, 'ref'); dim(c.film, .5, ['bobb', 'b16']); glow(c.A.bobb, .16); }, cam: (c, P) => { const [x, y] = c.A.bobb.at(P), [u, v] = c.A.b16.at(P); return { p: [x - 7.2, y - 5.0, 2.0], l: [lerp(x, u, .40), lerp(y, v, .40), 1.0], fov: 34, up: 0, sh: 20 }; }, fx: (c, P) => hero(c, 'bobb', P, { h: 6 }) }),
  under('bobP3', c => c.hud.title([['ボブ', 250, GOLD]], 540, { x: 560, t: c.t - ph('n13', 1) + .03 })),
  shot('b16', { play: t => .1 + t * .12, mb: 3, look: c => { hide(c, 'ref', 'b18'); dim(c.film, .46, ['bobb', 'b16']); glow(c.A.bobb, .16); glow(c.A.b16, .10, BR); }, cam: (c, P) => { const pt = [...feet(c.A, ['bobb', 'b16', 'gabriel'], .4), [35, -18], [52.5, -4]]; return mixCam(TOP(pt, -112, 26), TOP(pt, -98, 34), ease.io(c.u)); }, fx: (c, P) => { const k = ease.io(clamp((c.tt - .45) / .45)), A = c.A.b16.at(P), B = c.A.bobb.at(P); hero(c, 'bobb', P, { h: 6 }); ring(c, 'b16', P, BR, { r: 1.1, fill: .34, w: .11 }); if (k > 0) c.fx.path([A, [lerp(A[0], B[0], k), lerp(A[1], B[1], k)]], { c: WHITE, w: .16, a: .95 }); },
    hud: c => { nm(c, 'b16', '16番', { c: BR, size: 60, t: c.tt - .05, dx: 100 }); nm(c, 'bobb', 'ボブ', { c: GOLD, size: 56, dx: -90 }); num(c, String(Math.round(dist(c.A, 'bobb', 'b16', .6))), 'm', X.b16 + 1.0, 1540, 480, 280); } }),
  shot('one', { play: t => .15 + t * .19, mb: 3, look: c => { hide(c, 'ref', 'b18', 'b5'); dim(c.film, .42, ['haaland', 'gabriel']); glow(c.A.haaland, .10, NO); }, cam: (c, P) => { const [x, y] = mid(c.A, 'haaland', 'gabriel', P), e = ease.io(c.u); return orbit([x, y, 1.15], lerp(-150, -112, e), lerp(20, 9, e), lerp(13, 8.6, e), { fov: 32, up: 0, sh: 16 }); }, fx: (c, P) => { ring(c, 'haaland', P, NO, { fill: .3 }); ring(c, 'gabriel', P, BR, { fill: .3 }); }, hud: c => { nm(c, 'haaland', 'ハーランド', { c: NO, size: 58, t: c.tt - .15, dx: -200 }); nm(c, 'gabriel', '3番', { c: BR, size: 58, t: c.tt - .3, dx: 190 }); word(c, '1対1', ph('w32', 1) + 1.24, { x: 330, y: 520, size: 190, c: GOLD }); } }),
  shot('head', W('head', { cam: (c, P) => { const [x, y] = c.A.haaland.at(clamp(P, .8, 1.45)); return { p: [42.3 + .15 * c.tt, -4.9 + .2 * c.tt, 1.10], l: [x + .60, y + .35, 1.62], fov: 33, up: 0, sh: 14, dof: [4.9, .9, 7] }; } })),
  under('haaP2', c => c.hud.title([['ハーランド', 170, WHITE]], 530, { x: 560, t: c.tt + .03 })),

  // ---- 5  what if
  under('gry', c => { place(c, '試合のあと　ブラジルの サポーター', c.tt / .2); }),
  shot('if1', { grade: () => GREY, play: t => -.35 + .14 * t, look: c => { hide(c, 'ref', 'marquinhos', 'b18'); dim(c.film, .5, ['wolfe', 'haaland', 'gabriel', 'm4_g']); ghost(c, 'm4_g'); }, cam: c => { const pt = [[46.5, 15], [43, -6], [52.5, 4, 2.4]], B = { box: [420, 480, 1640, 850] }; return mixCam(FRONT(pt, 184, 19, B), FRONT(pt, 177, 24, B), ease.io(c.u)); },
    fx: (c, P) => { const A = c.A.m4_g.at(P), B = c.A.gabriel.at(P), k = clamp((c.tt - .12) / .3), q = clamp((c.t - at('w35') - .1) / .35); ring(c, 'm4_g', P, BR, { r: 1.2 * ease.back(k), fill: .45, w: .12 }); ring(c, 'gabriel', P, BR, { r: 1.05, w: .10 }); ring(c, 'haaland', P, NO, { r: 1.05, w: .10 }); if (q > 0) { c.fx.path([[A[0], A[1] + 4.6], A], { c: BR, w: .5, a: .55 * q }); c.fx.path([A, B], { c: BR, w: .5, a: .55 * q }); } ballFx(c, { len: .02 }); },
    hud: c => { const f = at('w35') + .5; if (c.t < f) maybe(c, .05, { x: 330, y: 400, size: 210 }); nm(c, 'm4_g', '4番', { c: BR, size: 66, t: c.tt - .12, dx: 120 }); word(c, '埋まる', f, { x: 380, y: 400, size: 180, c: BR }); } }),
  shot('if2', { grade: () => GREY, play: t => -.10 + .10 * t, look: c => { hide(c, 'ref', 'marquinhos', 'b18'); dim(c.film, .42, ['wolfe', 'schjelderup', 'm4_g']); ghost(c, 'm4_g'); glow(c.A.wolfe, .3 * sstep(.3, .6, c.tt), NO); }, cam: c => { const pt = [[43, 21], [51, 10], [43, 7], [52.5, 4]]; return mixCam(TOP(pt, -100, 34), TOP(pt, -110, 40), ease.io(c.u)); },
    fx: (c, P) => { const S = c.A.schjelderup.at(P), V = c.A.wolfe.at(P), k = clamp((c.tt - .7) / .4), L = Math.hypot(S[0] - V[0], S[1] - V[1]); ring(c, 'wolfe', P, NO, { r: 1.2 * ease.back(clamp((c.tt - .35) / .25)), fill: .55, w: .13 }); if (k > 0) c.fx.path([S, [lerp(S[0], V[0], 1 - 1.3 / L), lerp(S[1], V[1], 1 - 1.3 / L)]], { c: NO, a: 1, w: .24, dash: 1, flow: 3, head: 1.0, grow: k }); const q = clamp((c.tt - 1.2) / .5); if (q > 0) c.fx.path([V, [lerp(V[0], 51.6, q), lerp(V[1], 2.6, q)]], { c: NO, a: 1, w: .26, dash: 1, flow: 3, head: 1.1 }); ring(c, 'm4_g', P, BR, { r: 1.0, w: .08 }); }, hud: c => nm(c, 'wolfe', 'ウルフ', { c: NO, size: 68, t: c.tt - .35, dx: 120 }) }),
  under('wolP3', c => c.hud.title([['空く', 260, NO]], 540, { x: 560, t: c.tt + .05 })),
  shot('if3', { grade: () => GREY, play: t => -.20 + .10 * t, look: c => { hide(c, 'ref', 'b16', 'b18'); dim(c.film, .5, ['bobb', 'haaland', 'gabriel', 'b16_g']); ghost(c, 'b16_g'); }, cam: c => { const pt = [[45, 1.5], [37.6, -17.2], [52.5, 3.7, 2.4]], B = { box: [330, 480, 1760, 850] }; return mixCam(FRONT(pt, 184, 19, B), FRONT(pt, 178, 25, B), ease.io(c.u)); },
    fx: (c, P) => { const A = c.A.b16_g.at(P), B = c.A.gabriel.at(P), k = clamp((c.tt - .7) / .3), q = clamp((c.t - at('w37') - .1) / .35); c.fx.path([[43.0, -7.0], A], { c: BR, w: .16, a: .9 * clamp((c.t - ph('w36', 1)) / .3), dash: 1, head: .8 }); ring(c, 'b16_g', P, BR, { r: 1.2 * ease.back(k), fill: .45, w: .12 }); ring(c, 'gabriel', P, BR, { r: 1.05, w: .10 }); ring(c, 'haaland', P, NO, { r: 1.05, w: .10 }); if (q > 0) c.fx.path([A, B], { c: BR, w: .5, a: .6 * q }); ballFx(c, { len: .02 }); },
    hud: c => { const f = at('w37') + .75; if (c.t < f) maybe(c, .05, { x: 330, y: 400, size: 210 }); nm(c, 'b16_g', '16番', { c: BR, size: 66, t: c.tt - .7, dx: 120 }); word(c, '助けられる', f, { x: 450, y: 400, size: 150, c: BR }); } }),
  shot('if4', { grade: () => GREY, play: t => .25 + .10 * t, look: c => { hide(c, 'ref', 'b16', 'b18'); dim(c.film, .42, ['bobb', 'b16_g']); ghost(c, 'b16_g'); glow(c.A.bobb, .3 * sstep(.2, .5, c.tt), NO); }, cam: c => { const pt = [[36, -19], [45, -3], [52.5, -4], [52.5, -18]]; return mixCam(TOP(pt, -116, 30), TOP(pt, -104, 38), ease.io(c.u)); },
    fx: (c, P) => { const B = c.A.bobb.at(P), q = clamp((c.tt - .8) / .6); ring(c, 'bobb', P, NO, { r: 1.2 * ease.back(clamp((c.tt - .25) / .25)), fill: .55, w: .13 }); if (q > 0) c.fx.path([B, [lerp(B[0], 51, q), lerp(B[1], -5.4, q)]], { c: NO, a: 1, w: .26, dash: 1, flow: 3, head: 1.1 }); ring(c, 'b16_g', P, BR, { r: 1.0, w: .08 }); }, hud: c => nm(c, 'bobb', 'ボブ', { c: NO, size: 68, t: c.tt - .25, dx: -100 }) }),
  under('bobP4', c => c.hud.title([['空く', 260, NO]], 540, { x: 560, t: c.tt + .05 })),
  under('any', c => { place(c, 'ブラジルの サポーター', 1); num(c, '1', '人', ph('w38', 1), 400, 470, 330, { c: NO }); word(c, '空く', ph('w38', 1) + .35, { x: 760, y: 450, size: 190, c: NO }); }),
  // ---- once more at real speed; now the eye knows where to look
  shot('real2', { ...real(SIDE), play: t => AG + t, look: (c, P) => { hide(c, 'ref'); const k = 1 - sstep(.75, 1.1, P ?? c.P); dim(c.film, lerp(1, .72, k), ['wolfe', 'bobb', 'haaland']); for (const n of ['wolfe', 'bobb']) glow(c.A[n], .24 * k); }, fx: (c, P) => { const a = 1 - sstep(GOAL - .3, GOAL, P); net(c, P); spark(c, c.film.ball.h1, (P - HEAD) / .10); cheer(c, .1 + .9 * sstep(GOAL, GOAL + .15, P)); if (a > .02) for (const n of ['wolfe', 'bobb']) hero(c, n, P, { a, h: 7, pa: .75 }); ballFx(c, { len: .4, px: 24, r: .7 }); }, hud: (c, P) => { flash(c, P); if (P < 1.0) { nm(c, 'wolfe', 'ウルフ', { c: GOLD, size: 54, t: c.tt - .5, dx: -80 }); nm(c, 'bobb', 'ボブ', { c: GOLD, size: 54, t: c.tt - .6, dx: 80 }); } if (P > GOAL) score(c, '1 – 0', { y: 850, a: clamp((P - GOAL - .3) / .12), top: '後半34分　ハーランド' }); } }),

  // ---- fair to both
  under('joy', c => { place(c, '後半45分　2点目の直後', c.tt / .15); score(c, '2 – 0', { x: 1430, y: 800, a: clamp((c.t - ph('w39', 1)) / .14), top: '後半45分　ハーランド' }); }),
  under('ney', c => { place(c, '後半ロスタイム　ネイマールのPK', c.tt / .15); score(c, '2 – 1', { x: 560, y: 330, a: clamp((c.tt - 2.0) / .14), top: '' }); }),
  under('xg', c => { place(c, '試合中の スタジアム', c.tt / .2); c.hud.title([['いい形の チャンス', 84, '#e6edfa']], 230, { x: 560, t: c.t - at('w41') - .7 }); c.hud.title([['ブラジルが 上', 150, BR]], 430, { x: 560, t: c.t - ph('w41', 1) }); }),
  under('save2', c => place(c, '前半14分　ブラジルのPK', c.tt / .15)),
  under('nylP', c => { label(c, 'PKを 止めた', 560, 330, c.tt - .1, { size: 64 }); c.hud.title([['ニランド', 190, WHITE]], 560, { x: 560, t: c.tt + .03 }); }),

  // ---- the root
  under('rowc', c => place(c, '試合のあと　選手と サポーター', c.tt / .2)),
  shot('far', { play: t => -.55 + t * .09, mb: 2, look: c => { hide(c, 'ref'); dim(c.film, .40, ['schjelderup', 'bobb', 'haaland', ...CB]); for (const n of ['schjelderup', 'bobb']) glow(c.A[n], .2); for (const n of CB) glow(c.A[n], .1, BR); }, cam: (c, P) => { const pt = [[43.7, 25], [38, -21], [52.5, 4, 2.4]], B = { box: [120, 480, 1800, 850] }; return mixCam(FRONT(pt, 178, 22, B), FRONT(pt, 184, 28, B), ease.io(c.u)); },
    fx: (c, P) => { const k = ease.io(clamp((c.tt - .3) / .9)), g = ease.io(clamp((c.t - ph('w44', 1) - .1) / .6)), S = c.A.schjelderup.at(P), B = c.A.bobb.at(P), A = c.A.marquinhos.at(P), D = c.A.gabriel.at(P); for (const n of ['schjelderup', 'bobb']) hero(c, n, P, { h: 7, pa: .7 }); if (k > 0) { c.fx.path([[S[0], S[1] - 6], [S[0], lerp(S[1] - 6, S[1] + 5, k)]], { c: GOLD, w: .34, a: .95, head: 1.4 }); c.fx.path([[B[0], B[1] + 6], [B[0], lerp(B[1] + 6, B[1] - 5, k)]], { c: GOLD, w: .34, a: .95, head: 1.4 }); } for (const n of CB) ring(c, n, P, BR, { r: 1.15, fill: .3, w: .12 }); if (g > 0) c.fx.path([A, [lerp(A[0], D[0], g), lerp(A[1], D[1], g)]], { c: WHITE, w: .34, a: 1 }); ring(c, 'haaland', P, NO, { r: 1.1, fill: .4 * g }); },
    hud: c => num(c, '16', 'm', ph('w44', 1) + .55, 960, 370, 280) }),
  under('row', c => score(c, '2 – 1', { a: clamp((c.tt - .15) / .14), top: '試合終了' })),

  // ---- where to look next time, the rule
  under('next', c => { word(c, 'クロスの前に', ph('n18', 1), { x: 600, y: 280, size: 110 }); word(c, '2人のあいだ', ph('n18', 2) + .55, { x: 600, y: 540, size: 170, c: GOLD }); }),
  under('next2', c => { word(c, 'ゴール 1つ分？', at('w45') + .02, { x: 600, y: 300, size: 120 }); word(c, 'ゴール 2つ分？', ph('w45', 1), { x: 600, y: 520, size: 150, c: GOLD }); }),
  under('law', c => { place(c, '試合の前　ニューヨーク・ニュージャージー', c.tt / .2); }),
  under('last', c => { c.hud.title([['ボールの外側に', 110]], 420, { x: 600, t: c.t - at('l16') + .05 }); c.hud.title([['もう一人の主役がいる', 100, GOLD]], 610, { x: 600, t: c.t - ph('l16', 1) + .05 }); }),
];

// ---------------------------------------------------------------- play clock
const h0 = X.head0 + 1.75, hs = X.head + 2.05;
const inv = clocks(shots, {
  [X.head0]: [[X.head0, .70], [h0, HEAD], [h0 + .55, HEAD + .10], [X.net0, 1.45]],
  [X.slow]: [[X.slow, -.42], [X.slow + 2.2, .55], [X.slow + 4.2, HEAD], [X.slow + 4.9, HEAD + .10], [X.slow + 6.3, GOAL], [X.slow + 8.4, 2.95], [X.r0 + 20, 12]],
  [X.sec]: [[X.sec, -.10], [X.sec + 1.15, HEAD], [X.run12, HEAD]],
  [X.run12]: [[X.run12, -.35], [X.run12 + .45, 0], [ph('w12', 1) + .15, 1.2], [X.r1, 1.2]],
  [X.run]: [[X.run, -.85], [X.wolP2, .42]], [X.four]: [[X.four, -.75], [X.gap, .45]],
  [X.head]: [[X.head, .72], [hs, HEAD], [hs + .75, HEAD + .10], [X.haaP2, 1.45]],
});

// ---------------------------------------------------------------- real footage and photographs (credits: data/clips.json, data/photos.json)
const V = { push: .03, slam: .03, flash: .35, hud: 1, top: .30, topTo: .35, gain: 1, sat: 1 }, MEN = { hor: 1, flash: .5, hud: 1, name: 0, colour: .92, con: 1.06, blur: 7, dim: .42, push: .05, gain: 1 }, OUT = { ...MEN, colour: .10, gain: .86 }, R = [1420, 420];
const half = (x0, x1, o) => ({ ...MEN, clip: [[x0, 0], [x1, 0], [x1, 1080], [x0, 1080]], ...o });
const PHOTOS = [
  [0, X.smoke, 'haaland', { ...MEN, at: [1430, 440], k: .58, left: 190, push: .07, slam: .04, flash: 0, gain: 1.06, dim: .6, blur: 12 }], [X.smoke, X.head0, 'norw_smoke', { ...V, top: .45, topTo: .5 }],
  [X.haaP, X.two, 'haaland2', { ...MEN, at: R, k: .60 }], [X.wolP, X.bobP, 'wolfe', { ...MEN, at: R, k: .60 }], [X.bobP, X.meas, 'bobb', { ...MEN, at: R, k: .54 }],
  [X.meas, X.meas2, 'norw_save', { ...V, time: t => (t < .35 ? lerp(1.95, FROZEN, t / .35) : FROZEN), push: 0, slam: 0, top: 0, scan: SCAN }],
  [X.s1, X.s2, 'norw_smoke2', { ...V, k: 1.03 }], [X.s2, X.pk, 'norw_flag', { ...V, k: t => lerp(1.05, 1.16, clamp(t / 3.7)), look: [760, 520] }], [X.pk, X.pk2, 'norw_run', { ...V, k: t => lerp(1.04, 1.24, clamp(t / 3.3)), look: [900, 460], speed: .95 }],
  // the penalty close: the shot at real speed, the hands slowly, then the picture stays for a moment
  [X.pk2, X.s3, 'norw_save', { ...V, time: t => (t < 1.5 ? .08 + t * .84 : t < 2.6 ? lerp(1.34, 1.80, (t - 1.5) / 1.1) : lerp(1.80, 2.5, clamp((t - 2.6) / 3.0))), look: [1000, 480], k: t => lerp(1.10, 1.32, ease.io(clamp(t / 2.4))), push: 0 }],
  [X.s3, X.once, 'norw_final', { ...V, k: 1.04, speed: .95 }],
  [X.boom, X.slow, 'norw_scarf2', { ...V }],
  [X.r0, X.sec, 'norw_final', { ...V, skip: 4.4, k: 1.1, look: [500, 420] }], [X.r1, X.cb, 'norw_final0', { ...V, skip: .3, k: 1.12, look: [700, 420] }],
  [X.half, X.sorP, 'norw_half', { ...V, speed: .82 }], [X.sorP, X.sorB, 'sorloth', { ...OUT, at: R, k: .58 }], [X.sorB, X.schP, 'norw_final0', { ...V, skip: 2.2, sat: .1, gain: .7 }], [X.schP, X.bobP2, 'schjelderup', { ...MEN, at: R, k: .58 }], [X.bobP2, X.duo, 'bobb', { ...MEN, at: R, k: .56 }],
  [X.duo, X.w41, 'schjelderup', half(0, 956, { at: [500, 400], k: .62, line: [960, 0, 960, 1080] })], [X.duo, X.w41, 'bobb', half(964, 1920, { at: [1440, 380], k: .60 })],
  [X.flag, X.bra0, 'norw_flag', { ...V, k: t => lerp(1.32, 1.18, clamp(t / 3.8)), look: [1250, 560], skip: .6 }],
  [X.bra0, X.marP, 'norw_pen', { ...V, skip: 2.5, k: 1.06 }], [X.marP, X.bra, 'martinelli', { ...OUT, at: R, k: .60 }], [X.bra, X.back4, 'norw_bra', { ...V, top: .5, topTo: .9 }],
  [X.c4, X.m79, 'norw_final0', { ...V, skip: 5.6, k: 1.16, look: [640, 440], top: .4, topTo: .5 }], [X.wolP2, X.four, 'wolfe', { ...MEN, at: R, k: .62 }], [X.bobP3, X.b16, 'bobb', { ...MEN, at: R, k: .60 }], [X.haaP2, X.gry, 'haaland', { ...MEN, at: [1430, 440], k: .60, left: 190, dim: .5 }],
  // people who have just seen the result: real, grey
  [X.gry, X.if1, 'norw_fans', { ...V, sat: .08, gain: .8, skip: .3, k: 1.24, look: [700, 330], top: .4, topTo: .5 }], [X.wolP3, X.if3, 'wolfe', { ...MEN, at: R, k: .64 }], [X.bobP4, X.any, 'bobb', { ...MEN, at: R, k: .62 }], [X.any, X.real2, 'norw_bra', { ...V, sat: .08, gain: .8, skip: 1.6, k: 1.1, look: [500, 640], top: .5, topTo: .6 }],
  [X.joy, X.ney, 'norw_joy', { ...V, k: t => lerp(1.12, 1.28, clamp(t / 3.2)), look: [620, 240], push: 0 }], [X.ney, X.xg, 'norw_ney', { ...V, k: 1.06, look: [800, 420], push: .02 }],
  [X.xg, X.save2, 'norw_pen', { ...V, skip: .2, top: .5, topTo: .6 }], [X.save2, X.nylP, 'norw_save', { ...V, time: t => lerp(.95, 2.3, clamp(t / 3.9)), look: [1060, 460], k: t => lerp(1.22, 1.40, clamp(t / 2.6)), push: 0 }], [X.nylP, X.rowc, 'nyland', { ...MEN, at: R, k: .60 }],
  [X.rowc, X.far, 'norw_rowc', { ...V, k: 1.04, speed: .97 }], [X.row, X.next, 'norw_row', { ...V, k: 1.12, look: [760, 520], skip: .4 }],
  [X.next, X.next2, 'norw_scarf', { ...V, top: .5, topTo: .6 }], [X.next2, X.law, 'norw_fans', { ...V, skip: 2.6, k: 1.24, look: [760, 330], top: .5, topTo: .6 }],
  [X.law, X.last, 'norw_roll', { ...V, k: 1.05 }], [X.last, X.end + .1, 'wolfe', { ...MEN, at: R, k: .60, colour: .7, dim: .34, push: .06 }],
];

// ---------------------------------------------------------------- sound
const hit = (t, g = -4, o = {}) => [[t, 'tom', g, { wet: -8, ...o }], [t, 'sub', g - 3]];
// one goal in sound: r = play time -> film time
const strikeUp = (r, g) => [...steps(r(-.75), r(-.15), 3, -12), [r(-.45), 'kick', -12, { rate: 1.2 }], [r(0), 'kick', 2, { wet: -5 }], [r(0) + .03, 'sand', -12], [r(.1), 'air', -7, { peak: .4 }], [r(.75), 'gasp', -9], [r(HEAD), 'kick', 0, { rate: .78, wet: -5 }], [r(HEAD), 'tom', -6, { wet: -8 }], [r(1.45), 'cloth', -5, { rate: 1.5 }], [g + .05, 'net', 1, { wet: -7 }], [g, 'sub2', -3, { fo: .8 }], [g + .01, 'cheer_l', 1, { fo: 2.4, len: 5.6, hp: 160 }], [g + .5, 'cheer_m', -5, { fo: 1.8 }]];
const REAL = PHOTOS.filter(q => q[2].startsWith('norw') && q[0] > 0).map(q => q[0]), FACE = PHOTOS.filter(q => !q[2].startsWith('norw') && q[0] > 0).map(q => q[0]).filter((t, i, a) => a.indexOf(t) === i);
const n0 = X.net0 + .32, kickA = X.pk2 + 1.17 / .84, saveA = X.pk2 + 1.5 + .32 / .46 * 1.1, five1 = i => X.five + .62 + i * .20, m16 = ph('w29', 1) + .42, g1 = at('w30') + .02, eins = ph('w32', 1) + 1.24, slowG = X.slow + 6.3, slowH = X.slow + 4.2;
const sound = {
  // v6L.wav = tools/music.py --join: the great lift of the piece falls on both goals (goal1, goal2), a new part starts where a chapter starts
  music: { f: 'v6L.wav', at: 0, from: 0, duck: 7, g: [[0, 1], [X.haaP, -1], [X.pk - .05, -1], [X.pk + .1, -6], [X.s3, -3], [X.once - .5, -8], [X.once - .02, -60], [goal1 - .03, -60], [goal1 - .005, 1], [X.boom, 0], [X.slow, -3], [slowH - .4, -6], [slowG - .05, -6], [slowG, -1], [X.r0, -2], [X.half, -1], [X.w41, -2], [X.bra0, -1], [X.m79, -2], [X.gap, -2], [m16, 1], [X.bob3, -1], [X.one, -2], [X.head - .05, -3], [X.head + .1, -10], [hs - .02, -10], [hs + .1, -3], [X.haaP2, 0], [X.gry - .05, -2], [X.gry + .2, -8], [X.if1, -7], [X.any, -5], [X.real2 - .5, -9], [X.real2 - .02, -60], [goal2 - .03, -60], [goal2 - .005, 1], [X.joy, -1], [X.ney, -3], [X.xg, -3], [X.rowc, -2], [X.far, -2], [X.next, -1], [X.law, 0], [X.last, 0], [X.end - 1.2, 0], [X.end, -14]] },
  amb: [[0, 3], [X.head0 - .05, 3], [X.head0 + .05, -4], [n0, 5], [X.haaP - .05, 3], [X.haaP + .1, -12], [X.two, -9], [X.wolP, -13], [X.meas, -5], [X.meas2, -10], [X.s1 - .05, -8], [X.s1 + .1, 0], [X.pk, 1], [X.pk2, 1], [saveA, 6], [saveA + 1.4, 2], [X.s3, -3], [X.once - .1, -6], [X.once + .03, 1], [goal1 - .8, 3], [goal1, 5], [goal1 + .25, 7], [X.boom, 5], [X.slow - .05, 3], [X.slow + .1, -9], [slowG - .05, -9], [slowG + .1, 1], [X.r0, -3], [X.sec, -10], [X.r1, -4], [X.cb, -11], [X.half - .05, -10], [X.half + .1, -1], [X.sorP + .1, -12], [X.w41, -11], [X.flag, -2], [X.bra0, -1], [X.marP + .1, -12], [X.bra, -2], [X.back4, -10], [X.m79, -8], [X.run, -7], [X.wolP2, -12], [X.gap, -12], [X.b16, -9], [X.one, -9], [X.head - .05, -8], [X.head + .1, -16], [hs, -10], [X.gry - .05, -11], [X.gry + .1, -7], [X.if1, -17], [X.any - .05, -16], [X.any + .1, -8], [X.real2 - .1, -12], [X.real2 + .03, 1], [goal2 - .8, 3], [goal2, 5], [goal2 + .25, 7], [X.joy, 5], [X.ney, 2], [X.ney + 1.35, 5], [X.xg, 0], [X.save2, -4], [X.nylP, -12], [X.rowc - .05, -10], [X.rowc + .1, 0], [X.far, -9], [X.row, 2], [X.next, -4], [X.law, -4], [X.last - .05, -7], [X.last + .15, -13], [X.end, -18]],
  mute: [[0, 0], [X.haaP - .02, 0], [X.haaP + .1, .9], [X.two, .6], [X.wolP, .9], [X.meas, .5], [X.s1, .1], [X.pk, 0], [X.s3, .3], [X.once - .05, .5], [X.once + .02, 0], [X.boom, 0], [X.slow, .6], [slowG, .1], [X.r0, .4], [X.sec, .8], [X.half, .2], [X.sorP, .9], [X.w41, .8], [X.flag, .3], [X.bra0, .2], [X.marP, .9], [X.bra, .3], [X.back4, .8], [X.m79, .6], [X.run, .4], [X.wolP2, .9], [X.gap, .85], [X.b16, .6], [X.head - .02, .5], [X.head + .08, 1], [X.gry, .7], [X.if1, 1], [X.any, .7], [X.real2 - .05, 1], [X.real2 + .02, 0], [X.xg, .2], [X.save2, .5], [X.nylP, .9], [X.rowc, .1], [X.far, .7], [X.row, 0], [X.next, .4], [X.last, .9], [X.end, .9]],
  sfx: [
    [0, 'cheer_l', -5, { len: 1.8, fi: .01, fo: .5, hp: 160 }], [.02, 'sub', -7], ...REAL.map(t => [t - .03, 'swipe', -12, { peak: 1, rate: .9 }]), ...FACE.flatMap(t => [[t - .02, 'shutter', -4], [t, 'sub', -9]]), [X.smoke + .05, 'cheer_m', -8, { len: 3.4, fi: .3, fo: 1 }],
    [h0 - .5, 'air', -9, { peak: .4 }], [h0, 'kick', -1, { rate: .8, wet: -6 }], ...hit(h0, -3), [h0, 'gold', -6], [n0 - .16, 'cloth', -4, { rate: 1.5 }], [n0, 'sub2', -5, { len: 1.0, fo: .5 }], [n0, 'tom', -4, { rate: .85, wet: -7 }], [n0 + .05, 'net', -1, { wet: -8 }], [n0, 'cheer_l', -3, { len: 1.5, fo: .6, hp: 160 }],
    [ph('w04', 2), 'pop2', -7], [ph('w04', 2), 'gold', -8], [ph('w04', 2) + .2, 'pop2', -8, { rate: 1.12 }], ...count(10, i => [X.meas + .30 + i * .05, 'tick1', -9, { rate: 1 + i * .03 }]), [X.meas + .85, 'air', -9, { peak: .5 }], [X.meas2 - SCAN - .01, 'scan', -5], [X.meas2 + .05, 'air', -7, { peak: .6 }], [X.meas2 + 1.7, 'pop2', -7],
    ...hit(ph('w06', 1) + .85, -3), [ph('w06', 1) + .85, 'gold', -7], ...hit(at('w07') + 1.02, -4), [X.pk + .1, 'heart2', -10, { len: 3.0, fo: .3, lp: 280 }], [kickA, 'kick', 0, { wet: -6 }], [saveA, 'cloth', -3, { rate: 1.1 }], ...hit(saveA, -3), [saveA + .03, 'gasp', -5], [saveA + .1, 'cheer_m', -3, { len: 2.8, fi: .06, fo: 1 }], [ph('w09', 1) + .15, 'pop2', -9], ...hit(at('n08') + .78, -2), [at('n08') + .78, 'gold', -7],
    ...strikeUp(P => X.once + P - START, goal1), [goal1 + .25, 'pop2', -8],
    // slowly, from the goal
    [X.slow - .02, 'swipe', -8, { peak: 1, rate: .7 }], [X.slow + .4, 'vacuum', -11, { len: 1.4, fo: .3 }], [X.slow + .95, 'kick', -2, { rate: .7, wet: -5 }], [X.slow + 2.4, 'heart', -9, { len: 1.6, fo: .2, lp: 260 }], [slowH, 'kick', 0, { rate: .72, wet: -5 }], ...hit(slowH, -3, { rate: .85 }), [slowG, 'net', 0, { wet: -7, rate: .85 }], [slowG, 'sub2', -5, { len: 1, fo: .5 }], [slowG, 'cheer_l', -3, { len: 2.1, fi: .05, fo: .9, hp: 160 }],
    ...['r0', 'half', 'bra0', 'c4', 'gry'].flatMap(k => [[X[k], 'tom', -3, { rate: .8, wet: -8 }], [X[k], 'sub', -5], [X[k] + .8, 'air', -12, { peak: 1 }]]),
    ...count(12, i => [X.sec + .10 + i * .087, 'tick1', -10, { rate: 1 + i * .03 }]), ...hit(X.sec + 1.15, -2), [X.sec + 1.15, 'gold', -7], [X.run12 - .02, 'swipe', -9, { peak: 1 }], ...steps(X.run12 + .1, ph('w12', 1) + .1, 10, -8), ...hit(ph('w12', 1) + .15, -2), [ph('w12', 1) + .15, 'gold', -7], [X.cb + .25, 'air', -8, { peak: .5 }], [X.cb + .75, 'tom', -5, { wet: -8 }],
    [X.gw - .02, 'swipe', -9, { peak: 1, rate: .8 }], ...hit(ph('w14', 1), -3), [ph('w14', 1), 'metal', -9, { peak: 1, rate: .8 }], [at('w15') + .05, 'metal', -8, { peak: 1, rate: .9 }], ...hit(at('w15') + .3, -3), [ph('w15', 1) + .05, 'air', -8, { peak: .5 }], ...hit(ph('w15', 1) + .3, -4),
    ...hit(X.half + 1.45, -3), [X.half + 1.45, 'gold', -7], [X.w41 - .02, 'swipe', -9, { peak: 1, rate: .8 }], [ph('w20', 1) - .5, 'air', -7, { peak: .6, rate: .8 }], ...hit(ph('w20', 1) + .85, -2), [ph('w20', 1) + .85, 'gold', -6], [at('w21') + .05, 'air', -8, { peak: .6 }], ...hit(ph('w21', 1), -3), ...hit(ph('w22', 1), -3), [ph('w22', 1), 'gold', -7],
    [X.bra + .1, 'pop2', -7], [X.bra + .55, 'pop2', -7, { rate: 1.1 }], ...hit(ph('w24', 2), -2), [ph('w24', 2), 'gold', -6], [X.back4 - .02, 'swipe', -9, { peak: 1 }], ...count(4, i => [at('w25') + .1 + i * .16, 'pop2', -8 + i * .5, { rate: .9 + i * .08 }]), ...hit(ph('w25', 1), -4),
    [X.m79 + .05, 'heart2', -10, { len: 3.0, fo: .3, lp: 280 }], ...hit(X.m79 + .05, -2), [X.five - .02, 'swipe', -9, { peak: 1 }], ...count(5, i => [five1(i), 'pop2', -8 + i * .5, { rate: .9 + i * .07 }]), ...hit(five1(4), -5), [X.five + 1.95, 'tom', -4, { rate: 1.15, wet: -8 }], [X.five + 1.95, 'pop2', -7, { rate: 1.3 }],
    [X.run - .02, 'swipe', -8, { peak: 1 }], ...steps(X.run + .05, X.wolP2 - .08, 7, -7), [ph('w28', 1), 'gold', -7], [X.four - .02, 'swipe', -9, { peak: 1 }], ...steps(X.four + .1, X.gap - .15, 7, -10), [X.gap - .02, 'swipe', -10, { peak: 1, rate: .8 }], [at('w29') + .5, 'air', -8, { peak: .7, rate: .7 }], ...hit(m16, -1), [m16, 'gold', -5], [g1, 'metal', -8, { peak: 1, rate: .8 }], [g1, 'tom', -5, { wet: -8 }], [g1 + .42, 'metal', -7, { peak: 1, rate: .9 }], ...hit(g1 + .42, -3),
    [X.bob3 - .02, 'swipe', -9, { peak: 1 }], [ph('n13', 1), 'gold', -7], [X.b16 - .02, 'swipe', -9, { peak: 1 }], ...hit(X.b16 + 1.0, -4), [X.one - .02, 'swipe', -10, { peak: 1 }], ...hit(eins, -1), [eins, 'gold', -6], [X.head - .01, 'stop', -4], [X.head + .02, 'vacuum', -8, { len: 1.5, fo: .3 }], [X.head + .1, 'heart', -8, { len: 1.8, fo: .2, lp: 260 }], [hs, 'kick', 0, { rate: .75, wet: -5 }], ...hit(hs, -2, { rate: .85 }), [hs + .02, 'sub2', -6, { len: 1.0, fo: .5 }],
    // what if
    [X.if1, 'swipe', -6, { peak: 1, rate: .7 }], [X.if1 + .02, 'stop', -3], [X.if1 + .12, 'pop2', -7, { rate: .8 }], [at('w35') + .1, 'air', -9, { peak: .3, rate: .8 }], ...hit(at('w35') + .5, -3, { rate: .85 }), [X.if2, 'swipe', -11, { peak: 1, rate: .7 }], [X.if2 + .35, 'pop2', -6, { rate: 1.1 }], [X.if2 + 1.2, 'air', -8, { peak: .4 }], ...hit(X.wolP3, -2), [X.if3, 'swipe', -8, { peak: 1, rate: .7 }], [X.if3 + .7, 'pop2', -7, { rate: .8 }], ...hit(at('w37') + .75, -3, { rate: .85 }), [X.if4, 'swipe', -11, { peak: 1, rate: .7 }], [X.if4 + .25, 'pop2', -6, { rate: 1.1 }], [X.if4 + .8, 'air', -8, { peak: .4 }], ...hit(X.bobP4, -2), ...hit(ph('w38', 1), -2),
    ...strikeUp(P => X.real2 + P - AG, goal2), [goal2 + .3, 'pop2', -8],
    [ph('w39', 1), 'pop2', -8], [X.joy + .05, 'cheer_m', -7, { len: 3, fi: .1, fo: 1 }], [X.ney + 1.12, 'kick', 0, { wet: -6 }], [X.ney + 1.55, 'net', -4, { wet: -7 }], [X.ney + 1.5, 'cheer_m', -4, { len: 2.6, fi: .06, fo: 1 }], ...hit(X.ney + 2.0, -4), ...hit(ph('w41', 1), -4), [X.save2 + .85, 'kick', -4, { wet: -6 }], [X.save2 + 2.05, 'cloth', -6, { rate: .8 }], ...hit(X.nylP, -4),
    [X.rowc + .1, 'cheer_m', -7, { len: 3.8, fi: .2, fo: 1 }], [X.far - .02, 'swipe', -9, { peak: 1, rate: .8 }], [X.far + .3, 'air', -7, { peak: .6, rate: .8 }], ...hit(ph('w44', 1) + .55, -2), [ph('w44', 1) + .55, 'gold', -6], [X.row + .15, 'cheer_l', -6, { len: 2.8, fi: .1, fo: 1, hp: 160 }], ...hit(X.row + .15, -3),
    ...hit(ph('n18', 1), -5), ...hit(ph('n18', 2) + .55, -3), [ph('n18', 2) + .55, 'gold', -7], ...hit(at('w45') + .02, -5), ...hit(ph('w45', 1), -3), [ph('l16', 1) - .03, 'gold', -6], [ph('l16', 1) - .03, 'sub2', -6, { fo: 1.2 }], [ph('l16', 1) - .03, 'tom', -8, { rate: .85, wet: -8 }],
  ],
};

const TRK = { ...T, b16_g: dense([[-1, 43.0, -7.6], [-.3, 43.6, -6.2], [0, 44.2, -5.6], [.4, 45.2, -5.0], [.9, 46.2, -4.2], [1.4, 47.0, -3.6], [3, 47.4, -3.4]], -1, 3), runner: dense([[-1, -2, -10], [3, 38, -10]], -1, 3) };
const CAST = [...cast, C('b16_g', 'eur_std', BRA26(16, HAIR.db, { skin: sk.br }), 'B', '', { turn: 9, yaw: () => [2.6, .8] }, { ghost: true }), C('runner', 'eur_std', BRA26('', HAIR.bk, { skin: sk.br }), 'B', '', {}, { ghost: true })];
const setup = film => { base.setup(film); film.A.b16_g.f.mesh.renderOrder = 4.7; film.A.b16_g.f.pre.renderOrder = 4.6; };
export { X, inv, goal1, goal2, at, ph };
export default { ...base, name: 'norway_full', TL, sound, whips: [[X.five, 1, .8], [X.if1, 1, 1], [X.slow, 1, .8]], shots, photos: PHOTOS, tracks: TRK, cast: CAST, setup,
  over: c => { const t = c.t, h = c.hud, g = h.g;
    if (t < X.haaP) { const x = 590, q = t - h0, k = q >= 0 ? .13 * Math.exp(-q * 8) : 0; g.save(); g.translate(x, 480); g.scale(1 + k, 1 + k); g.translate(-x, -480); h.title([['ノルウェー 2–1 ブラジル', 60, '#e6edfa', 2]], 196, { x, t: 9 }); h.title([['なぜ、頭で', 150, WHITE, 2]], 410, { x, t: 9 }); h.title([['勝てた？', 230, GOLD]], 670, { x, t: 9, key: 'なぜ、頭で勝てた？' }); g.restore(); h.flash(.24 * Math.exp(-Math.max(0, q) * 12) * (q >= 0 ? 1 : 0)); }
    h.bug(1); for (const [k, n, s, e] of PARTS) if (t >= X[k] && t < X[e]) chap(c, n, s, X[k]);
    captions(c, TL, ['l16']); } };
