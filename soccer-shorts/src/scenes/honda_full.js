// The long, wide version (16:9) of honda.js: Honda's years in the country of the opponent, two goals down, the whole attack once as it happened, then the long pass, the touches, the metre and the second touch, his own words, and what became of it.  Men, ball and marks come from honda.js.
import base, { SH, T, ENDO, DROP, UCH, UCH2, OKA, HON, GET, SLIP, OSA, SHOT, GOAL, FLY, orb, M0, hero, ring, net, blast, pass, M2, SP, IF, DUO, SAID, said } from './honda.js';
import { mixCam, orbit, fit } from '../engine/film.js';
import { COL } from '../engine/hud.js';
import { clamp, lerp, sstep, ease } from '../engine/util.js';
import { plan, timeline, captions, dim, glow, headOf, camPath, ballFx, GOLD } from './common.js';
import { hide, clocks, word, label, maybe, steps, GREY, count, cheer, spark, place, chap } from './helpers.js';

const RED = COL.orange, JP = COL.jpn, WHITE = '#ffffff';
const { X, TL, shot } = plan([
  ['cover', 2.25, ['y01', .1]], ['cs', .85], ['cn', 1.4], ['where', 6.9, ['y02', .1]], ['ned', 3.5, ['y20', .1]], ['dutch', 4.8, ['y03', .1]], ['champ', 4.5, ['y04', .1]], ['qa', 6.95], ['qb', 3.9],
  ['g1', 4.6, ['y05', .15]], ['g2', 3.1, ['y06', .1]], ['g3', 3.3, ['y07', .1]], ['half', 3.9, ['y08', .1]],
  ['once', 12.9], ['boom', 2.5], ['why', 4.8, ['y09', .15]],
  ['c1', 4.4, ['h04', .8]], ['uchi', 2.1, ['h05', .15]], ['uchiP', 3.7, ['y10', .15]],
  ['c2', 3.4, ['h06', .9]], ['three', 4.0, ['y11', .15]],
  ['c3', 2.9, ['h08', .9]], ['mark', 3.3, ['h09', .1]], ['carry', 2.6, ['h10', .1]], ['men2', 2.4, ['h11', .1]], ['space', 2.9, ['h12', .1]], ['open', 3.7, ['y12', .1]], ['if1', 4.4, ['h15', .15]],
  ['c4', 3.4, ['h13', .9]], ['osaP', 1.7, ['h14', .1]], ['osa', .9], ['strike', 4.2, ['y13', .1]],
  ['again', 8.7], ['boom2', 2.4],
  ['back', 4.0, ['y14', .1]], ['quote', 9.85], ['same', 4.6, ['y15', .15]],
  ['c5', 5.9, ['y16', .8]], ['twice', 3.1, ['y17', .15]], ['joy', 2.7],
  ['s1', .85, ['y18', .05]], ['s2', .8], ['s3', .75], ['s4', 1.1], ['last', 3.3, ['l16', .2]], ['bel', 4.1, ['y21', .15]], ['ros', 4.1, ['y22', .1]], ['outro', 5.2, ['y19', .3]],
]);
const { at, end, ph } = timeline(TL);

// ---------------------------------------------------------------- cameras and marks
const START = -.4, AG = 4.35, goal1 = X.once + GOAL - START, goal2 = X.again + GOAL - AG, nm = (c, k, s, o = {}) => c.hud.tag(headOf(c.A[k]), s, c.cam, { size: 40, ...o });
const score = (c, s, o) => c.hud.score({ y: 400, l: 'オランダ', r: '日本', s, lc: '#f0621a', rc: '#3f55d8', ...o });
const sky = { p: [40, -56, 38], l: [10, 0, 0], fov: 50, up: 0, sh: 60 };
const under = (n, hud) => shot(n, { play: () => -2, cam: () => sky, hud });   // a real picture covers it
const PARTS = [['c1', 1, '45メートル', 'c2'], ['c2', 2, 'ワンタッチ', 'c3'], ['c3', 3, '1メートルのマーク', 'c4'], ['c4', 4, '2回目のタッチ', 'again'], ['c5', 5, '13年後', 's1']];
const W = (k, o) => { const { a, b, ...q } = SH[k]; return { ...q, ...o }; };      // a shot of the Short with a wide camera or other words
const TOP = (pt, az, el, o = {}) => fit(pt.map(p => [...p, 0]), az, el, { fov: 36, box: [420, 360, 1500, 900], ...o });
const WFLY = FLY.map(([t, q]) => [t, { ...q, fov: q.fov - 9 }]);
// the last seven seconds once more, from the goal: Honda comes towards the lens
const GOALFLY = [[4.35, { p: [49.0, -21.0, 3.6], l: [30.0, -31.6, 1.2], fov: 17, up: 0 }], [5.4, { p: [49.0, -19.4, 3.4], l: [31.0, -30.4, 1.1], fov: 20, up: 0 }], [6.05, { p: [49.2, -18.0, 3.2], l: [34.0, -25.0, 1.1], fov: 24, up: 0 }], [7.05, { p: [49.4, -15.6, 3.0], l: [34.6, -20.0, 1.1], fov: 27, up: 0 }], [8.2, { p: [49.6, -13.4, 2.8], l: [34.0, -15.4, 1.0], fov: 29, up: 0 }], [9.05, { p: [49.8, -11.6, 2.6], l: [35.0, -12.6, 1.0], fov: 31, up: 0 }], [10.1, { p: [50.4, -8.0, 2.4], l: [39.0, -8.8, 1.0], fov: 36, up: 0 }], [11, { p: [50.9, -5.6, 2.2], l: [40.2, -7.8, 1.1], fov: 38, up: 0 }], [11.5, { p: [50.4, -6.6, 2.2], l: [47.4, -3.6, 1.1], fov: 46, up: 0 }], [11.9, { p: [49.4, -7.4, 2.3], l: [52.6, -2.0, 1.0], fov: 46, up: 0 }], [13.1, { p: [48.4, -7.8, 2.5], l: [52.4, -1.8, 1.0], fov: 44, up: 0 }]];
const real = K => ({ mb: 5, shutter: .5, look: (c, P) => { const q = P ?? c.P, p = camPath(K, q).p; hide(c, 'ref'); for (const a of c.film.list) if (a.visible && !['uchida', 'honda', 'osako', 'okazaki', 'gk', 'endo'].includes(a.key)) { const [x, y] = a.at(q); if (Math.hypot(x - p[0], y - p[1]) < 2.8) a.visible = false; } }, cam: (c, P) => ({ ...camPath(K, P), sh: 30 }), fx: (c, P) => { net(c, P); cheer(c, .1 + .9 * sstep(GOAL, GOAL + .15, P)); ballFx(c, P > SHOT - .02 ? { len: .42, px: 22, r: .55, from: SHOT } : P < UCH ? { len: .9, px: 22, r: .6 } : { len: .3, px: 14 }); } });
const PASS = [ENDO, UCH2, OKA, HON, SLIP, OSA];
const passes = (c, P, x = 960) => { const n = PASS.filter(q => P >= q).length, k = n ? P - PASS[n - 1] : 0, a = 1 - sstep(GOAL, GOAL + .1, P); if (n) { c.hud.text('パス', x - 90, 240, { font: '900 48px "Zen Kaku Gothic New"', align: 'right', c: '#ffe9bd', a, stroke: 9 }); c.hud.num(String(n), '', x, 262, { size: 200 * (1 + .25 * Math.exp(-k * 9)), align: 'center', c: GOLD, a }); } };
const flash = (c, P) => c.hud.flash(.42 * Math.exp(-Math.max(0, P - GOAL) * 10) * (P >= GOAL ? 1 : 0));

// ---------------------------------------------------------------- shots
const shots = [
  under('cover'),
  shot('cs', W('strike', { play: t => SHOT + (t - .42) * .60, cam: c => ({ p: [34.45 - c.tt * .3, -11.55 - c.tt * .2, .60], l: [40.3, -5.3, 1.0], fov: 40, up: 0, sh: 14, dof: [6.2, .8, 7] }) })),
  shot('cn', W('net', { play: t => GOAL + (t - .30) * .80, cam: c => ({ p: [53.15, 3.0 - c.tt * .3, 1.9], l: [54.3, -3.9, 1.25], fov: 48, up: 0, sh: 16 }) })),
  under('where', c => place(c, 'ゲンク（ベルギー）　2026年の映像', c.tt / .2)),
  under('ned', c => { place(c, 'オランダのサポーター　2026年', 1); if (c.t > ph('y20', 2)) c.hud.title([['準優勝国', 170, GOLD]], 330, { x: 960, t: c.t - ph('y20', 2) + .05 }); }),
  under('dutch', c => { const k = c.t - ph('y03', 2); place(c, 'オランダの 古巣で　2019年の映像', 1); if (k > 0) c.hud.num('21', '歳', 1500, 500, { size: 330, align: 'center', c: GOLD, a: clamp(k / .14) }); }),
  under('champ', c => { place(c, '本田圭佑　2019年の映像', 1); const a = c.t < ph('y04', 1), k = c.t - (a ? at('y04') + 1.0 : ph('y04', 1) + .9); c.hud.title([[a ? '2部 降格' : '優勝', a ? 130 : 210, a ? WHITE : GOLD]], 330, { x: 1480, t: k }); }),
  under('qa', c => { place(c, '本田圭佑　2部に落ちた日々を語る', 1); said(c, c.tt, [[.2, '「2部で プレーする」', WHITE], [2.6, '「ショックだった」', WHITE], [4.9, '「受け入れ られなかった」', GOLD]], { x: 960, y: 900, size: 96 }); }),
  under('qb', c => { place(c, '本田圭佑　2019年の映像', 1); said(c, c.tt, [[.1, '「みんなが 一つになって」', WHITE], [1.5, '「いいプレーをして」', WHITE], [2.75, '「優勝したんだ」', GOLD]], { x: 960, y: 900, size: 96 }); }),
  under('g1', c => { if (c.t > ph('y05', 2) - .1) score(c, '1 – 0', { x: 560, a: clamp((c.t - ph('y05', 2) + .1) / .14), top: '前半12分' }); }),
  under('g2', c => { if (c.t > ph('y06', 1)) score(c, '2 – 0', { a: clamp((c.t - ph('y06', 1)) / .14), top: '前半39分　ロッベン' }); place(c, 'ゲンクの スタジアム　2026年の映像', 1); }),
  under('g3', c => { if (c.t > ph('y07', 1)) score(c, '2 – 1', { x: 560, a: clamp((c.t - ph('y07', 1)) / .14), top: '前半44分　大迫勇也' }); }),
  under('half', c => { c.hud.title([['遠藤', 190, GOLD]], 400, { x: 560, t: c.t - at('y08') - .55 }); c.hud.title([['香川', 190, JP]], 690, { x: 560, t: c.t - at('y08') - 1.15 }); }),
  shot('once', { ...real(WFLY), play: t => START + t, hud: (c, P) => { passes(c, P); flash(c, P); if (P < 1.6) nm(c, 'endo', '遠藤', { c: JP, size: 46, big: 1, t: c.tt - .1 }); if (P > 3.3 && P < 5.2) nm(c, 'uchida', '内田', { c: GOLD, size: 46, big: 1, t: P - 3.3 }); if (P > 9.7 && P < 11) nm(c, 'honda', '本田', { c: GOLD, size: 54, big: 1, t: P - 9.7 }); } }),
  under('boom', c => { score(c, '2 – 2', { y: 800, a: clamp((c.tt - .25) / .14), top: '後半15分　本田圭佑' }); place(c, 'ゲンクの スタジアム　2026年の映像', 1); }),
  under('why', c => { if (c.t < ph('y09', 1)) c.hud.title([['おかしい', 170, WHITE]], 480, { x: 560, t: c.t - at('y09') }); else c.hud.title([['なぜ、', 100, '#e6edfa']], 400, { x: 560, t: c.t - ph('y09', 1) + .05 }), c.hud.title([['フリー？', 210, GOLD]], 690, { x: 560, t: c.t - ph('y09', 2) + .05 }); }),

  // ---- 1  the long pass
  shot('c1', W('long', { play: 0, cam: (c, P) => ({ ...camPath([[-.75, { p: [-18.9, 15.6, 2.0], l: [-9.6, 8.0, 1.2], fov: 34, up: 0 }], [-.04, { p: [-17.6, 14.7, 2.1], l: [-8.2, 7.4, 1.3], fov: 34, up: 0 }], [.6, { p: [-9.6, 9.2, 5.6], l: [3.6, -5.4, 4.6], fov: 38, up: 0 }], [1.5, { p: [2.6, -5.0, 10.4], l: [14.4, -18.4, 4.0], fov: 38, up: 0 }], [2.8, { p: [13.6, -19.0, 7.6], l: [22.6, -28.2, .9], fov: 36, up: 0 }]], P), sh: 40 }), hud: (c, P) => { const k = ease.io(clamp((P - ENDO) / (DROP - ENDO - .55))); if (P > ENDO) c.hud.num(String(Math.round(45 * k)), 'm', 960, 330, { size: 260, align: 'center', c: k > .98 ? GOLD : WHITE, a: clamp((P - ENDO) / .2) }); else nm(c, 'endo', '遠藤', { c: JP, size: 56, big: 1, t: c.t - at('h04') }); } })),
  shot('uchi', W('uchi', { play: t => 2.72 + t * .62, cam: (c, P) => { const m = c.A.uchida.at(P); return { p: [m[0] - 5.3 + .4 * c.tt, m[1] - 5.6 + .3 * c.tt, 1.0], l: [m[0] + .55, m[1] - .45, 1.0], fov: 32, up: 0, sh: 24 }; } })),
  under('uchiP', c => { c.hud.title([[c.t < ph('y10', 2) ? 'ミスをした' : '内田篤人', 160, c.t < ph('y10', 2) ? WHITE : GOLD]], 500, { x: 560, t: c.t - (c.t < ph('y10', 2) ? ph('y10', 1) : ph('y10', 2) - .05) }); }),

  // ---- 2  one touch each
  shot('c2', W('one', { play: 0, cam: (c, P) => ({ ...camPath([[4.6, { p: [23.6, -38.0, 3.2], l: [30.4, -31.4, .9], fov: 40, up: 0 }], [5.28, { p: [27.0, -38.3, 3.0], l: [32.6, -28.0, .9], fov: 40, up: 0 }], [6.1, { p: [28.2, -35.0, 2.9], l: [35.0, -23.4, .9], fov: 40, up: 0 }], [7.1, { p: [29.0, -29.4, 2.5], l: [35.2, -19.7, 1.0], fov: 40, up: 0 }], [7.6, { p: [29.1, -28.2, 2.4], l: [35.2, -19.2, 1.0], fov: 40, up: 0 }]], P), sh: 26 }), hud: (c, P) => { for (const [k, s, t0, col] of [['uchida', '内田', UCH2, GOLD], ['okazaki', '岡崎', OKA, JP], ['honda', '本田', HON, JP]]) if (P > t0 - .42) nm(c, k, s, { c: col, size: P > t0 ? 64 : 48, big: 1, t: P - t0 + .42, dx: k === 'uchida' ? -60 : 70 }); } })),
  shot('three', { play: 0, mb: 2, look: c => { dim(c.film, .5, ['uchida', 'okazaki', 'honda']); hide(c, 'ref'); }, cam: c => mixCam(TOP([[27, -34.5], [27, -17.5], [40, -17.5], [40, -34.5]], -100, 42), TOP([[27, -34.5], [27, -17.5], [40, -17.5], [40, -34.5]], -84, 50), ease.io(c.u)),
    fx: (c, P) => { const B = c.film.ball, L = [B.pos(UCH2), B.k1, B.h1, B.g1]; [[UCH2, OKA], [OKA, HON], [HON, GET]].forEach(([p, q], i) => { if (P > p) c.fx.path([L[i], L[i + 1]], { c: i ? JP : GOLD, a: .95, w: .2, head: .9, grow: clamp((P - p) / (q - p)) }); }); [[UCH2, 'uchida', GOLD], [OKA, 'okazaki', JP], [HON, 'honda', JP]].forEach(([t0, k, col]) => { blast(c, P, t0, B.pos(t0), col); if (P > t0 - .2) ring(c, k, P, col, { r: 1.0, fill: .3 }); }); ballFx(c, { len: .3, r: .5, px: 20 }); },
    hud: (c, P) => { for (const [k, s, t0, col] of [['uchida', '内田', UCH2, GOLD], ['okazaki', '岡崎', OKA, JP], ['honda', '本田', HON, JP]]) nm(c, k, s, { c: col, size: 48, big: 1, t: P - t0 + .3, dx: k === 'uchida' ? -60 : 70 }); if (P > UCH2) c.hud.num(clamp(P - UCH2, 0, HON - UCH2).toFixed(1), '秒', 1560, 330, { size: 220, align: 'center', c: P >= HON ? GOLD : WHITE, a: clamp((P - UCH2) / .1) }); } }),

  // ---- 3  the metre
  shot('c3', W('stop', { play: 0, cam: c => { const e = ease.io(clamp(c.tt / 2.7)); return { ...orb(lerp(-125, -12, e), lerp(12.4, 8.2, e), lerp(2.4, 1.35, e), lerp(42, 34, e)), sh: 20 }; }, look: c => { dim(c.film, lerp(.70, .42, sstep(.8, 1.3, c.tt)), ['honda', 'n5']); glow(c.A.honda, .08, JP); hide(c, 'ref', 'okazaki', 'n15', 'lens', 'uchida'); }, grade: c => ({ sat: lerp(1, .55, sstep(.9, 1.3, c.tt)) }), hud: c => { const k = c.t - at('h08') - .5; if (k > 0) word(c, '一時停止', at('h08') + .5, { y: 300, size: 120, a: 1 - sstep(1.0, 1.3, k) }); } })),
  shot('mark', W('mark', { cam: c => (c.t < NEAR ? { ...orb(lerp(-12, 5, ease.io(c.u * 1.8)), lerp(8.2, 7.4, ease.io(c.u * 1.8)), 1.35, 34), sh: 16 } : { ...TOP(DUO, lerp(-60, -44, ease.io(clamp((c.t - NEAR) / 1.8))), 40, { box: [560, 420, 1360, 860] }), sh: 16 }), look: c => { dim(c.film, .42, ['honda', 'n5']); glow(c.A.honda, .08, JP); hide(c, 'ref', 'okazaki', 'n15', 'lens', 'uchida'); }, fx: (c, P) => { ring(c, 'honda', P, JP); ring(c, 'n5', P, RED, { a: clamp((c.t - at('h09') - .55) / .2) }); const q = c.t - ph('h09', 1); if (q > -.05) c.fx.link(c.A.honda.at(P), c.A.n5.at(P), { c: WHITE, w: .10, a: clamp((q + .05) / .2) }); ballFx(c, { len: .02 }); }, hud: (c, P) => { const q = c.t - ph('h09', 1), a = 1 - sstep(-.15, 0, q); nm(c, 'honda', '本田', { c: JP, size: 56, big: 1, dx: 90, a }); nm(c, 'n5', 'マーク', { c: '#ffb48c', size: 52, big: 1, t: c.t - at('h09') - .60, dx: -90, a }); const k = ease.out(clamp((q - .30) / .16)); if (k > 0) c.hud.num('1', 'm', 420, 460, { size: 380 - 60 * k, align: 'center', c: GOLD, a: k }); } })),
  shot('carry', W('carry', { play: 0, cam: (c, P) => ({ ...camPath([[7.4, { p: [30.4, -26.8, 1.9], l: [33.4, -17.2, .9], fov: 36, up: 0 }], [8.2, { p: [30.2, -22.8, 1.8], l: [33.9, -12.6, .9], fov: 36, up: 0 }], [9.0, { p: [29.4, -18.4, 1.7], l: [33.6, -8.2, .9], fov: 36, up: 0 }]], P), sh: 24 }), hud: c => nm(c, 'uchida', '内田', { c: GOLD, size: 60, big: 1, t: c.t - at('h10') - .40, dx: -70 }) })),
  shot('men2', W('men2', { play: t => 8.12 + t * .37, cam: c => mixCam(TOP(M2, -82, 34), TOP(M2, -93, 41), ease.io(c.u)), hud: (c, P) => { nm(c, 'uchida', '内田', { c: GOLD, size: 50, big: 1, dx: -70 }); nm(c, 'honda', '本田', { c: JP, size: 46, dx: 60 }); const q = ease.out(clamp((c.t - at('h11') - .55) / .16)); if (q > 0) c.hud.num('2', '人', 1560, 400, { size: 340 - 60 * q, align: 'center', c: RED, a: q }); } })),
  shot('space', W('space', { play: t => 9.74 + t * .115, cam: c => mixCam(TOP(SP, -98, 38), TOP(SP, -87, 45), ease.io(c.u)), hud: (c, P) => { nm(c, 'honda', '本田', { c: JP, size: 54, big: 1, dx: -70 }); const k = ease.out(clamp((c.t - ph('h12', 1) - .02) / .16)); if (k > 0) c.hud.num('4', 'm', 1560, 400, { size: 360 - 60 * k, align: 'center', c: GOLD, a: k }); } })),
  shot('open', { play: t => 10.08 + t * .04, mb: 3, look: c => { dim(c.film, .44, ['honda']); glow(c.A.honda, .2); hide(c, 'ref', 'lens', 'okazaki', 'uchida', 'n6'); }, cam: c => { const h = c.A.honda.at(10.1), az = lerp(-150, -55, ease.io(c.u)), r = lerp(9.5, 7.6, c.u) , e = az * Math.PI / 180; return { p: [h[0] + r * Math.cos(e), h[1] + r * Math.sin(e), lerp(3.6, 1.9, c.u)], l: [h[0], h[1], 1.0], fov: 34, up: 0, sh: 16 }; }, fx: (c, P) => { hero(c, 'honda', P, { h: 7 }); c.fx.ring(...c.A.honda.at(P), { r: 4 * ease.out(clamp(c.tt / .6)), c: GOLD, w: .10, fill: .3 }); ballFx(c, { len: .1 }); }, hud: c => { nm(c, 'honda', '本田', { c: GOLD, size: 64, big: 1, dx: 80 }); word(c, '一番 自由', ph('y12', 2) + .02, { x: 480, y: 300, size: 140, c: GOLD }); } }),
  shot('if1', W('if1', { cam: c => mixCam(TOP(IF, -80, 32), TOP(IF, -92, 39), ease.io(c.u)), hud: (c, P) => { maybe(c, .05, { x: 1600, y: 260, size: 150 }); pass(c, P, clamp((c.tt - 1.45) / .85), 1 - sstep(.16, .30, c.t - ph('h15', 1))); const q = c.t - ph('h15', 1) - .30; if (q > 0) { const U = c.A.uchida.at(P), H = c.A.honda.at(P), m = c.hud.proj([lerp(U[0], H[0], .62), lerp(U[1], H[1], .62), .1], c.cam); c.hud.no(q, { x: m.x, y: m.y, s: 66, w: 21 }); } nm(c, 'uchida', '内田', { c: GOLD, size: 50, big: 1, t: c.tt - .3, dx: -70 }); nm(c, 'honda', '本田', { c: WHITE, size: 50, big: 1, t: c.tt - .45, dx: -70 }); nm(c, 'n15', 'マーク', { c: '#ff8a4a', size: 46, big: 1, t: c.t - ph('h15', 1) + .02, dx: 40 }); } })),

  // ---- 4  the second touch
  shot('c4', W('gap', { play: 0, cam: (c, P) => ({ ...camPath([[8.5, { p: [27.2, -17.2, 1.8], l: [34.6, -11.4, .95], fov: 40, up: 0 }], [9.3, { p: [28.4, -15.8, 1.75], l: [36.6, -9.8, .95], fov: 40, up: 0 }], [10.5, { p: [32.6, -13.6, 1.8], l: [42.2, -6.6, 1.0], fov: 36, up: 0 }]], P), sh: 24 }), hud: c => nm(c, 'osako', '大迫', { c: JP, size: 60, big: 1, t: c.t - ph('h13', 1) + .1, dx: 70 }) })),
  under('osaP', c => c.hud.title([['大迫勇也', 170, JP]], 500, { x: 560, t: c.t - at('h14') + .05 })),
  shot('osa', W('osa', { play: t => 10.36 + t * .46, cam: c => ({ p: [36.3 + .3 * c.tt, -14.0, 1.35], l: [41.5, -7.7, .95], fov: 34, up: 0, sh: 18 }) })),
  shot('strike', { play: 0, mb: 6, shutter: .45, look: c => { hide(c, 'ref', 'n5', 'n6', 'uchida', 'n8'); dim(c.film, .7, ['honda', 'gk']); glow(c.A.honda, .10); }, cam: (c, P) => ({ ...camPath([[10.6, { p: [32.8, -13.6, 1.0], l: [39.4, -8.4, .95], fov: 38, up: 0 }], [11, { p: [33.6, -12.6, .8], l: [40.4, -8.2, .95], fov: 38, up: 0 }], [11.3, { p: [34.2, -12.2, 1.2], l: [44.0, -6.2, .95], fov: 36, up: 0 }], [11.8, { p: [35.2, -11.8, 1.8], l: [49.6, -3.6, .95], fov: 32, up: 0 }], [12.3, { p: [35.8, -11.6, 2.0], l: [50.6, -3.0, .95], fov: 31, up: 0 }]], P), sh: 16 }), fx: (c, P) => { hero(c, 'honda', P, { h: 0, a: .8 }); ballFx(c, { len: .2, from: SHOT }); spark(c, [...c.film.ball.s0.slice(0, 2), .15], (P - SHOT) / .12); blast(c, P, SHOT, c.film.ball.s0); net(c, P); }, hud: c => { word(c, '2回目', at('y13') + .5, { x: 1500, y: 280, size: 130, a: c.t < ph('y13', 1) ? 1 : 0 }); word(c, '左足', ph('y13', 1), { x: 1500, y: 280, size: 150, c: GOLD }); } }),

  // ---- everything once more, from the goal
  shot('again', { ...real(GOALFLY), play: t => AG + t, hud: (c, P) => { passes(c, P, 1500); flash(c, P); } }),
  under('boom2', c => { score(c, '2 – 2', { y: 800, a: clamp((c.tt - .15) / .14), top: '後半15分　本田圭佑' }); place(c, 'ゲンクの スタジアム　2026年の映像', 1); }),
  under('back', c => place(c, '本田圭佑　2019年の映像', 1)),
  under('quote', c => { place(c, '本田圭佑　オランダでの優勝を語る', 1); said(c, c.tt, SAID, { x: 960, y: 900, size: 104 }); }),
  shot('same', { play: () => 11.02, mb: 2, look: c => { dim(c.film, .42, ['endo', 'uchida', 'okazaki', 'honda', 'osako']); hide(c, 'ref'); }, cam: c => { const pt = [[-14, 13], [-14, -34], [53, -34], [53, 13]], f = (az, el) => TOP(pt, az, el, { box: [260, 330, 1660, 900] }); return mixCam(f(-104, 46), f(-84, 56), ease.io(c.u)); },
    fx: c => { const B = c.film.ball, L = [B.e0, B.u0, B.k1, B.h1, B.pos(SLIP), B.o1, B.s0], n = LINE(c.t); L.slice(0, 6).forEach((p, i) => { const to = i === 0 ? L[1] : L[i + 1], q = i === 3 ? B.g1 : to; if (n > i) c.fx.path([i === 1 ? B.pos(UCH2) : p, q], { c: i % 2 ? JP : GOLD, a: 1, w: .42, head: 1.5, grow: clamp((n - i) / .8) }); }); if (c.t > ph('y15', 2)) c.fx.path([B.s0, [52.5, -2]], { c: WHITE, a: 1, w: .5, head: 1.8, grow: clamp((c.t - ph('y15', 2)) / .3) }); }, hud: c => { const n = Math.min(6, Math.floor(LINE(c.t)) + (LINE(c.t) > 0 ? 1 : 0)); if (n > 0) c.hud.num(String(n), '本', 960, 290, { size: 230, align: 'center', c: n === 6 ? GOLD : WHITE }); } }),

  // ---- 5  thirteen years later
  under('c5', c => { if (c.t > ph('y16', 1)) place(c, 'ダラス　2026年6月14日', 1); if (c.t > ph('y16', 2)) score(c, '2 – 2', { a: clamp((c.t - ph('y16', 2)) / .14), top: '2026年ワールドカップ' }); }),
  under('twice', c => { place(c, 'ダラス　2026年6月14日', 1); c.hud.title([[c.t < ph('y17', 1) ? '2度 リードされ' : '2度 追いついた', 130, c.t < ph('y17', 1) ? WHITE : GOLD]], 330, { t: c.t - (c.t < ph('y17', 1) ? at('y17') : ph('y17', 1)) + .05 }); }),
  under('joy', c => place(c, 'ダラス　2026年6月14日', 1)),

  // ---- who made it
  ...[['s1', '遠藤が 蹴り', GOLD], ['s2', '内田が 走り', GOLD]].map(([k, s, col]) => under(k, c => c.hud.title([[s, 150, col]], 560, { x: 560, t: c.tt + .02 }))),
  shot('s3', { play: t => OKA - .16 + t * .35, mb: 5, look: c => { dim(c.film, .6, ['okazaki']); hide(c, 'ref', 'n15', 'uchida'); }, cam: c => { const m = c.A.okazaki.at(OKA); return { p: [m[0] - 4.4, m[1] - 4.2, 1.1], l: [m[0] - 1.3, m[1] + 1.0, 1.0], fov: 34, up: 0, sh: 14 }; }, fx: (c, P) => { ballFx(c, { len: .3 }); blast(c, P, OKA, c.film.ball.k1, GOLD); }, hud: c => c.hud.title([['岡崎が 落とし', 150, GOLD]], 330, { x: 1280, t: c.tt + .02 }) }),
  under('s4', c => c.hud.title([['大迫が 置いた', 150, GOLD]], 560, { x: 560, t: c.tt + .02 })),
  under('last', c => { c.hud.title([['ボールの外側に', 110]], 420, { x: 600, t: c.t - at('l16') + .05 }); c.hud.title([['もう一人の主役がいる', 100, GOLD]], 600, { x: 600, t: c.t - ph('l16', 1) + .05 }); }),
  under('bel', c => { if (c.t > ph('y21', 2)) c.hud.score({ y: 400, x: 1440, l: 'ベルギー', r: '日本', s: '2 – 3', lc: '#d8323c', rc: '#3f55d8', a: clamp((c.t - ph('y21', 2)) / .14), top: '2013年11月19日' }); }),
  under('ros', c => { if (c.t > ph('y22', 2) - .1) c.hud.title([['ロストフ', 210, GOLD]], 500, { x: 560, t: c.t - ph('y22', 2) + .1 }); }),
  under('outro', c => { c.hud.title([['あなたの 日本一綺麗なゴールは？', 88, '#e6edfa']], 400, { t: c.t - at('y19') + .05 }); c.hud.title([['コメントで教えてください', 110, GOLD]], 605, { t: c.t - ph('y19', 2) + .05 }); }),
];
const NEAR = ph('h09', 1) - .06, LINE = t => (t - X.same - .35) / .42;

// ---------------------------------------------------------------- play clock
const inv = clocks(shots, {
  [X.c1]: [[X.c1, -.75], [X.c1 + 1.5, -.05], [X.c1 + 1.6, ENDO], [X.uchi, 2.9]], [X.c2]: [[X.c2, 4.5], [X.c2 + .9, 5.15], [X.three, 7.6]], [X.three]: [[X.three, 5.25], [at('y11') + .2, UCH2 - .01], [ph('y11', 2) + .35, HON], [X.c3, 7.5]],
  [X.c3]: [[X.c3, 6.95], [X.c3 + .9, 7.12], [X.mark, 7.14]], [X.carry]: [[X.carry, 7.45], [X.men2, 9.0]], [X.c4]: [[X.c4, 8.6], [X.c4 + 1.0, SLIP], [X.osaP, 10.5]], [X.strike]: [[X.strike, 10.66], [ph('y13', 1) - .1, SHOT], [ph('y13', 1) + 1.1, GOAL], [X.again, 12.0]],
});

// ---------------------------------------------------------------- the real pictures (credits: data/photos.json, data/clips.json)
const V = { push: .03, slam: .03, flash: .35, hud: 1, top: .4, topTo: .3 }, MEN = { hor: 1, flash: .5, hud: 1, name: 0, colour: .27, con: 1.10, blur: 5, dim: .42, push: .05, gain: 1.0 }, Q = { ...V, push: 0, top: .2 };
const PHOTOS = [
  [0, X.cs, 'honda4', { ...MEN, at: [1420, 420], k: .60, push: .07, slam: .04, flash: 0, colour: .7, gain: 1.25, dim: .55, blur: 12 }],
  [X.where, ph('y02', 2) - .1, 'g_open', V], [ph('y02', 2) - .1, X.ned, 'g_stand', V], [X.ned, X.dutch, 'k_ned', { ...V, gain: .85, speed: .95 }],
  [X.dutch, X.champ, 'h_walk', { ...V, speed: .84 }], [X.champ, X.qa, 'h_run', V], [X.qa, X.qb, 'h_qa', Q], [X.qb, X.g1, 'h_run2', V],
  [X.g1, X.g2, 'uchida', { ...MEN, at: [1420, 420], k: .56, colour: .12, gain: .9 }], [X.g2, X.g3, 'g_stand', { ...V, skip: 3.8, gain: .62 }], [X.g3, X.half, 'osako', { ...MEN, at: [1420, 420], k: .62, colour: .5 }], [X.half, X.once, 'endo', { ...MEN, at: [1420, 420], k: .54, colour: .5 }],
  [X.boom, X.why, 'g_roar', { ...V, speed: .9 }], [X.why, X.c1, 'honda', { ...MEN, at: [1420, 420], k: .60, sat: .7 }],
  [X.uchiP, X.c2, 'uchida', { ...MEN, at: [1420, 420], k: .56 }], [X.osaP, X.osa, 'osako', { ...MEN, at: [1420, 420], k: .62 }],
  [X.boom2, X.back, 'g_end', { ...V, skip: .2 }], [X.back, X.quote, 'h_stair', { ...V, speed: .98 }], [X.quote, X.same, 'h_quote', Q],
  [X.c5, ph('y16', 1) - .1, 'k_walk', V], [ph('y16', 1) - .1, X.twice, 'k_flag', V], [X.twice, ph('y17', 1) - .05, 'k_ned', { ...V, skip: 1.2 }], [ph('y17', 1) - .05, X.joy, 'k_goal', { ...V, skip: 1.2 }], [X.joy, X.s1, 'k_joy', V],
  [X.s1, X.s2, 'endo', { ...MEN, at: [1420, 420], k: .54 }], [X.s2, X.s3, 'uchida', { ...MEN, at: [1420, 420], k: .56 }], [X.s4, X.last, 'osako', { ...MEN, at: [1420, 420], k: .62 }],
  [X.last, X.bel, 'pair', { ...MEN, at: [1440, 420], k: .60 }], [X.bel, X.ros, 'w_luk', { ...V, time: t => Math.min(t * .33, 1.3), push: 0, name: 0 }], [X.ros, X.outro, 'shoji', { ...MEN, at: [1420, 420], k: .60 }],
  [X.outro, X.end + .1, 'g_end', { ...V, skip: 2.7, gain: .6 }],
];

// ---------------------------------------------------------------- sound
const strikeUp = (R, g, far) => [...(far ? [[R(ENDO), 'kick', 1, { wet: -6 }], [R(.5), 'air', -8, { peak: .4 }], [R(DROP), 'kick', -11, { rate: .7 }], ...steps(R(3.2), R(4.3), 3, -12)] : []), [R(UCH), 'kick', -7, { rate: .8 }], [R(UCH), 'cloth', -8], ...steps(R(4.7), R(5.2), 2, -12), [R(UCH2), 'kick', -1, { wet: -7 }], [R(OKA), 'kick', -2, { rate: 1.1, wet: -7 }], [R(HON), 'kick', -2, { rate: 1.15, wet: -7 }], [R(GET), 'kick', -9, { rate: 1.2 }], ...steps(R(7.75), R(8.95), 5, -12), [R(8.7), 'gasp', -12], [R(SLIP), 'kick', 0, { wet: -6 }], [R(OSA), 'kick', -2, { rate: 1.1, wet: -7 }], [R(SHOT), 'kick', 3, { wet: -5 }], [R(SHOT) + .03, 'sand', -11], [R(11.5), 'cloth', -4, { rate: 1.5 }], [g + .06, 'net', 1, { wet: -7 }], [g, 'sub2', -3, { fo: .8 }], [g + .01, 'cheer_l', 1, { fo: 2.0, len: 4.0, hp: 160 }]];
const hit = (t, g = -4, o = {}) => [[t, 'tom', g, { wet: -8, ...o }], [t, 'sub', g - 3]];
const REAL = [X.where, ph('y02', 2) - .1, X.ned, X.dutch, X.champ, X.qa, X.qb, X.g2, X.back, X.quote, X.c5, ph('y16', 1) - .1, X.twice, ph('y17', 1) - .05, X.joy, X.bel, X.outro], FACE = [X.g1, X.g3, X.half, X.why, X.uchiP, X.osaP, X.s1, X.s2, X.s4, X.last, X.ros], sk = inv(X.strike, SHOT), oneM = ph('h09', 1) + .30, fourM = ph('h12', 1) + .02;
const sound = {
  music: { f: 'v5L.wav', at: 0, duck: 6, g: [[0, 0], [X.where, -2], [X.qa - .1, -4], [X.qa, -20], [X.g1 - .05, -20], [X.g1, -5], [X.half, -3], [X.once - .4, -10], [X.once, -60], [goal1 - .03, -60], [goal1, 1], [X.why, -4], [X.c1, -2], [X.c3 + .9, -3], [X.c3 + 1.0, -13], [oneM, -6], [X.carry, -2], [X.if1 - .05, -3], [X.if1 + .15, -10], [X.c4, -2], [X.again - .3, -8], [X.again, -60], [goal2 - .03, -60], [goal2, 1], [X.back, -5], [X.quote - .1, -21], [X.same - .02, -21], [X.same, -3], [X.c5, 0], [X.s1, -1], [X.last, -3], [X.bel, -3], [X.end - .5, -1], [X.end, -12]] },
  amb: [[0, 2], [X.where - .05, 2], [X.where, -3], [X.dutch, -12], [X.qa, -20], [X.qb, -16], [X.g1, -11], [X.g2, -4], [X.g3, -10], [X.once - .1, -10], [X.once, 1], [goal1, 5], [goal1 + .25, 8], [X.why - .05, 3], [X.why + .15, -12], [X.c1, -5], [X.uchiP, -11], [X.c2, -5], [X.three, -11], [X.c3, -5], [X.c3 + .95, -18], [X.carry, -6], [X.space, -12], [X.if1, -17], [X.c4, -5], [X.osaP, -11], [X.osa, -6], [X.again - .05, -6], [X.again + .05, 1], [goal2, 5], [goal2 + .25, 8], [X.back - .05, 3], [X.back + .15, -13], [X.quote, -20], [X.same, -12], [X.c5, -5], [X.twice, -1], [ph('y17', 1), 4], [X.joy, 7], [X.s1 - .05, 4], [X.s1 + .1, -10], [X.last, -13], [X.bel, -12], [X.outro, -2], [X.end, -10]],
  mute: [[0, 0], [X.where, .2], [X.dutch, .8], [X.g1, .9], [X.once - .1, .8], [X.once, 0], [X.why, .1], [X.why + .1, .9], [X.c1, .4], [X.c3 + .9, .4], [X.c3 + 1, 1], [X.carry, .4], [X.space, .9], [X.if1, 1], [X.c4, .3], [X.again, 0], [X.back, .1], [X.back + .1, .9], [X.c5, .3], [X.joy, 0], [X.s1, .9], [X.outro, .3], [X.end, .6]],
  sfx: [
    [.02, 'cheer_l', -6, { len: 2, fi: .01, fo: .5, hp: 160 }], [.02, 'sub', -7], [1.5, 'vacuum', -12, { len: .7, fo: .05 }], [X.cs + .42, 'kick', 1, { wet: -6 }], ...hit(X.cs + .42, -4), [X.cs + .42, 'gold', -6], [X.cn + .3, 'net', 0, { wet: -8 }], ...hit(X.cn + .3, -3), [X.cn + .3, 'cheer_l', -2, { len: 1.9, fo: .8, hp: 160 }], ...REAL.map(t => [t - .04, 'swipe', -13, { peak: 1, rate: .9 }]), ...FACE.flatMap(t => [[t - .02, 'shutter', -5], [t, 'sub', -10]]),
    [X.where + .1, 'cheer_m', -9, { len: 4, fi: .3, fo: 1.2 }], [ph('y20', 2), 'gold', -8], ...hit(ph('y03', 2), -4), [ph('y03', 2), 'gold', -8], ...hit(ph('y04', 1) + .9, -3), [ph('y04', 1) + .9, 'gold', -6], [X.qa + .05, 'honda_qa', 2], [X.qb + .05, 'honda_qb', 2],
    ...hit(ph('y05', 2) - .1, -5), [ph('y05', 2) - .1, 'groan1', -10], ...hit(ph('y06', 1), -4), [ph('y06', 1), 'groan2', -10], ...hit(ph('y07', 1), -4), [ph('y07', 1), 'cheer_m', -8, { len: 2, fo: .8 }],
    ...strikeUp(P => X.once + P - START, goal1, 1), ...strikeUp(P => X.again + P - AG, goal2, 0), [X.boom + .25, 'pop2', -7], [X.boom2 + .15, 'pop2', -8], ...hit(ph('y09', 2), -3),
    ...['c1', 'c2', 'c3', 'c4', 'c5'].flatMap(k => [[X[k], 'tom', -3, { rate: .8, wet: -8 }], [X[k], 'sub', -5], [X[k] + .8, 'air', -12, { peak: 1 }]]), [inv(X.c1, ENDO), 'kick', 0, { wet: -6 }], [inv(X.c1, ENDO) + .06, 'air', -6, { peak: .2, rate: 1.2 }], ...count(9, i => [inv(X.c1, ENDO) + .2 + i * .19, 'tick1', -11, { rate: 1 + i * .04 }]), ...hit(inv(X.c1, 2.35), -4), ...steps(X.uchi + .1, X.uchiP - .1, 9, -9), ...hit(ph('y10', 2), -3), [ph('y10', 2), 'gold', -6],
    ...[UCH2, OKA, HON].flatMap((p, i) => [[inv(X.c2, p), 'kick', -2, { rate: 1 + .1 * i, wet: -8 }], ...hit(inv(X.c2, p), -7), [inv(X.three, p), 'kick', -5, { rate: 1 + .1 * i, wet: -8 }], [inv(X.three, p), 'pop2', -9, { rate: 1 + .12 * i }]]), ...hit(inv(X.three, HON), -4),
    [X.c3 + .95, 'stop', -2], [X.c3 + .97, 'vacuum', -8, { len: 1.0, fo: .4 }], ...hit(oneM, -2), [oneM, 'gold', -6], ...steps(X.carry + .06, X.men2 - .1, 8, -10), [inv(X.carry, GET), 'kick', -8, { rate: 1.2 }], ...hit(at('h11') + .55, -3), [at('h12') + .55, 'air', -6, { peak: .5, rate: .7 }], ...hit(fourM, -1), [fourM, 'gold', -5], [X.open, 'air', -8, { peak: .6, rate: .8 }], ...hit(ph('y12', 2), -3), [ph('y12', 2), 'gold', -6],
    [X.if1, 'swipe', -5, { peak: 1, rate: .7 }], [X.if1 + .06, 'tom', -6, { rate: .7, wet: -8 }], [ph('h15', 1) + .30, 'metal', -7, { peak: 1, rate: .8 }], [ph('h15', 1) + .42, 'metal', -5, { peak: 1, rate: .7 }],
    [inv(X.c4, SLIP), 'kick', 0, { wet: -6 }], [inv(X.c4, SLIP) + .05, 'air', -6, { peak: .2, rate: 1.2 }], [X.osa + (OSA - 10.36) / .46, 'kick', -1, { rate: 1.15, wet: -7 }], [X.strike + .1, 'heart2', -9, { len: 2.0, fo: .2, lp: 300 }], [sk, 'kick', 2, { wet: -5 }], ...hit(sk, -3), [sk, 'gold', -6], [inv(X.strike, GOAL) + .05, 'net', 0, { wet: -7 }], [inv(X.strike, GOAL), 'cheer_m', -7, { len: 1.2, fo: .4 }],
    [X.quote + .1, 'honda_q', 2], ...count(6, i => [X.same + .35 + i * .42, 'pop2', -8, { rate: .9 + i * .08 }]), ...hit(ph('y15', 2), -2), [ph('y15', 2), 'gold', -4], ...hit(ph('y16', 2), -3), [ph('y17', 1), 'cheer_l', -2, { len: 4.2, fo: 1.4 }], ...hit(ph('y17', 1), -3),
    ...['s1', 's2', 's3', 's4'].map((k, i) => [X[k] + .03, 'tom', -2, { rate: 1 - i * .04, wet: -8 }]), [ph('l16', 1), 'gold', -6], [ph('l16', 1), 'sub2', -6, { fo: 1.2 }], ...hit(ph('y21', 2), -4), ...hit(ph('y22', 2), -3), [ph('y19', 2), 'sub', -9],
  ],
};

export { X, inv, goal1, goal2 };
export default { ...base, name: 'honda_full', TL, sound, whips: [[X.cs, 1, 1], [X.men2, 1, .7], [X.if1, 1, 1]], shots, photos: PHOTOS,
  over: c => { const t = c.t, h = c.hud, g = h.g; if (t < X.where) { const x = 600, bump = (q, y, f) => { const z = q < 0 ? 1 : 1 + .14 * Math.exp(-q * 9); g.save(); g.translate(x, y); g.scale(z, z); g.translate(-x, -y); f(); g.restore(); }, r = t - X.cn - .3; h.title([['なぜ、本田はフリーだった？', 64, '#e6edfa', 3]], 196, { x, t: 9 }); bump(t - X.cs - .42, 370, () => h.title([['日本一綺麗な', 150]], 410, { x, t: 9 })); bump(r, 640, () => h.title([['ゴール', 250, GOLD]], 700, { x, t: 9, key: '日本一綺麗なゴール' })); h.flash(.3 * Math.exp(-Math.max(0, r) * 12) * (r >= 0 ? 1 : 0)); } h.bug(1);
    for (const [k, n, s, e] of PARTS) if (t >= X[k] && t < X[e]) chap(c, n, s, X[k]); captions(c, TL, ['y01', 'l16', 'y19', 'y17', ...(t >= X.qa ? ['y04'] : []), ...(t >= X.quote ? ['y14'] : [])]); } };
