// The long, wide version (16:9) of ferran.js: seven defenders and nobody beside Ferran; the day in New Jersey, the goal once as it happened, where everybody stood, the run to the goal, the header against it, the what-if and what was fair.  Men, ball and tracks come from ferran.js.
// Real pictures: one supporter's film of the same match (CC BY) and photographs taken at the same match (CC BY-SA 4.0).
import base, { T, DEF, ATT, MID, FAR, AREA, hero, ring, net, way, off, box18, ballPath, ghosts, cast, CROSS, HEAD, DROP, SHOT, NETT, ES, AR, SB, LINE18 } from './ferran.js';
import { mixCam, fit } from '../engine/film.js';
import { clamp, lerp, sstep, ease } from '../engine/util.js';
import { plan, timeline, captions, dim, glow, headOf, ballFx, GOLD } from './common.js';
import { WHITE, hide, clocks, word, maybe, steps, GREY, count, place, chap, spark } from './helpers.js';

const { X, TL, shot } = plan([
  // the gap in the logic, the small answer
  ['cov', 2.1, ['g01', .15]], ['cov2', 1.8], ['seven', 4.5, ['g02', .2]], ['alone', 3.7, ['g03', .15]],
  ['runF', 4.9, ['g04', .15]], ['ferP', 1.5], ['meas', 2.8, ['t05', .15]],
  // the day of the final
  ['s1', 4.3, ['g06', .4]], ['s2', 2.3, ['g07', .2]], ['s2b', 2.4], ['s3', 2.5, ['g08', .2]], ['s3b', 2.7], ['s4', 2.9, ['g09', .2]], ['s4b', 2.7], ['s5', 2.6],
  // once at real speed
  ['min', 1.9, ['g10', .2]], ['dist', 2.6, ['t10', .2]], ['once', 5.9], ['boom', 4.0],
  // 1  where everybody stood
  ['r0', 1.9], ['porP', 2.3, ['g11', .1]], ['cross', 2.6], ['mid', 4.7, ['g12', .2]], ['nicP', 1.8, ['g13', .1]], ['far', 3.2],
  // the run to the goal is right
  ['rush', 5.4, ['g16', .2]], ['fkR', 2.0], ['right', 5.2, ['g17', .2]],
  // the one on the line
  ['ferQ', 1.5, ['g14', .1]], ['line', 3.4], ['four', 4.4, ['g15', .2]],
  // 2  the ball goes the other way
  ['t0', 1.9], ['nicQ', 1.6, ['g18', .1]], ['head', 4.2], ['eye', 4.6, ['g35', .3]], ['away', 5.4, ['g19', .2]], ['keep', 4.4, ['g20', .2]], ['gap', 2.7],
  ['run13', 5.5, ['g21', .2]], ['foot', 3.5, ['g22', .3]], ['zg', 3.4, ['g36', .1]], ['zj', 2.9],
  ['who17', 4.5, ['g23', .2]], ['both', 4.2], ['slow', 7.4], ['zs', 3.0],
  // 3  what if
  ['g0', 1.9], ['if1', 3.5, ['g24', .1]], ['if2', 3.1, ['g25', .15]], ['if3', 5.6, ['g26', .15]],
  // again as it happened
  ['again', 5.9], ['after', 3.6], ['after2', 2.7],
  // fair
  ['enzQ', 2.5, ['g27', .2]], ['ten', 3.0], ['fair1', 4.1, ['g28', .2]], ['fair2', 2.7], ['fair3', 2.8],
  // the root, where to look next time, the rule
  ['ro1', 3.2, ['g29', .2]], ['ro2', 1.8, ['g30', .15]], ['ro3', 3.3], ['ro4', 2.2],
  ['nx1', 4.4, ['g31', .2]], ['nx2', 3.5, ['g32', .2]], ['lawC', 2.5, ['g33', .2]], ['lawP', 2.7], ['ask', 4.5, ['g34', .3]], ['last', 4.9, ['l16', .2]],
]);
const { at, end, ph } = timeline(TL);

// ---------------------------------------------------------------- cameras and marks
const B = (pt, az, el, o = {}) => fit(pt.map(p => (p.length > 2 ? p : [...p, 0])), az, el, { fov: 32, box: [260, 300, 1660, 880], ...o });
const SEAT = { p: [-20, -40, 20], l: [-46, 0, 0], fov: 30 }, under = (n, hud, play = 3) => shot(n, { play: () => play, cam: () => SEAT, hud });   // a real picture covers it
const nm = (c, k, s, col, o = {}) => c.hud.tag(headOf(c.A[k]), s, c.cam, { c: col, size: 46, big: 1, ...o });
const score = (c, s, o) => c.hud.score({ y: 300, x: 1330, l: 'スペイン', r: 'アルゼンチン', s, lc: '#c2202b', rc: '#6fb7e6', rs: 42, top: '', ...o });
const num = (c, v, u, t0, x, y, z, o = {}) => { const k = ease.out(clamp((c.t - t0) / .16)); if (k > 0) c.hud.num(v, u, x, y, { size: z * (1.2 - .2 * k), align: 'center', c: GOLD, ...o, a: k * (o.a ?? 1) }); };
const PARTS = [['r0', 1, '人の並び', 't0'], ['t0', 2, '逆の向き', 'g0'], ['g0', 3, 'もしも', 'again']];
const veil = (c, a, w) => { const g = c.hud.g, q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, `rgba(4,8,22,${a})`); q.addColorStop(.65, `rgba(4,8,22,${a * .8})`); q.addColorStop(1, 'rgba(4,8,22,0)'); g.fillStyle = q; g.fillRect(0, 0, w, 1080); };
const ROOM = [[-52.5, -12], [-52.5, 13], [-34.5, -12], [-34.5, 13]], CORE = [[-52.5, -9], [-52.5, 7], [-36, -9], [-36, 7]], CLOSE = [[-52.8, -9], [-52.8, 5], [-44, -9], [-44, 5]], EDGE = [[-43, -5], [-43, 9], [-33, -5], [-33, 9]];
const MIDS = ['a19', 'a2', 'a6'], OTHERS = ['wing', 'a11', 'pres', 'porro', 'cucu', 'ref', 'rodri', 'e20'];
// a measured length drawn on the grass
const ruler = (c, a, b, k, o = {}) => { if (k <= 0) return; const p = c.hud.proj(a, c.cam), e = c.hud.proj([lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2] ?? 0, b[2] ?? 0, k)], c.cam), g = c.hud.g; g.save(); g.lineWidth = o.w ?? 12; g.strokeStyle = o.c ?? GOLD; g.lineCap = 'round'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 14; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(e.x, e.y); for (const v of [p, e]) { g.moveTo(v.x, v.y - 22); g.lineTo(v.x, v.y + 22); } g.stroke(); g.restore(); };
const rings = (c, P, L, t0, step, col, o = {}) => L.forEach((n, i) => { const k = ease.back(clamp((c.t - t0 - i * step) / .22)); if (k > 0) ring(c, n, P, col, { r: 1.05 * k, fill: .4, w: .1, ...o }); });
const runs = (c, P, L, col, o = {}) => L.forEach(n => { c.fx.trail(c.A[n], CROSS, P, { c: col, a: 1, w: .26, ...o }); });
const gameCam = t => { const o = { box: [260, 300, 1660, 920] }, K = [B([[-52.5, -12], [-52.5, 21], [-30, -6], [-30, 21]], 32, 22, { box: [140, 250, 1780, 980] }), B([[-53.5, -10], [-53.5, 6], [-40, -10], [-40, 6]], 30, 18, o), B([[-54, -7.5], [-54, 3.5], [-44.5, -7.5], [-44.5, 3.5]], 24, 14, o)]; return t < -1.3 ? mixCam(K[0], K[1], ease.io(clamp((t + 2.9) / 1.6))) : mixCam(K[1], K[2], ease.io(clamp((t + 1.1) / 1.2))); };
const backCam = t => { const o = { box: [260, 320, 1660, 900] }, K = [B([[-52.5, -14], [-52.5, 20], [-31, -14], [-31, 20]], -52, 22, o), B([[-53.5, -11], [-53.5, 3], [-43, -10], [-43, 3]], -34, 13, o)]; return mixCam(K[0], K[1], ease.io(clamp((t + 2.5) / 1.6))); };

const shots = [
  under('cov'), under('cov2'),
  shot('seven', { play: t => CROSS - .03 + t * .012, mb: 2, look: c => { off(c, ...OTHERS); dim(c.film, .55, [...DEF, ...ATT]); }, cam: c => mixCam(B(ROOM, 6, 34), B(ROOM, 0, 46), ease.io(c.u)),
    fx: (c, P) => { c.fx.poly(AREA, { c: WHITE, a: .07 }); rings(c, P, DEF, ph('g02', 1) + .05, .11, AR); rings(c, P, ATT, ph('g02', 2) + .05, .2, ES); },
    hud: c => { const n = clamp(Math.floor((c.t - ph('g02', 1) - .05) / .11) + 1, 0, 7), m = clamp(Math.floor((c.t - ph('g02', 2) - .05) / .2) + 1, 0, 3); if (n > 0) c.hud.num(String(n), '人', 1380, 290, { size: 230, align: 'center', c: AR }); if (m > 0) c.hud.num(String(m), '人', 540, 290, { size: 230, align: 'center', c: ES }); } }),
  shot('alone', { play: t => CROSS + .02 + t * .01, mb: 2, look: c => { off(c, ...OTHERS); dim(c.film, .46, ['ferran', 'a17']); glow(c.A.ferran, .14); }, cam: c => mixCam(B(CORE, -4, 40), B(EDGE, -14, 32), ease.io(clamp(c.tt / 1.6))),
    fx: (c, P) => { DEF.forEach(n => ring(c, n, P, AR, { a: .5 })); hero(c, 'ferran', P, { h: 6 }); const z = sstep(ph('g03', 1) - .2, ph('g03', 1) + .3, c.t); if (z > 0) c.fx.zone(...c.A.ferran.at(P), { r: 3.3 * ease.back(z), c: GOLD, a: .55 }); }, hud: c => { nm(c, 'ferran', 'フェラン', GOLD, { t: c.tt - .2, dx: 60 }); word(c, 'だれも いない', ph('g03', 1) + .1, { x: 1400, y: 320, size: 120, c: GOLD }); } }),
  shot('runF', { play: 0, mb: 4, look: c => { off(c, ...OTHERS); dim(c.film, .5, [...DEF, ...ATT]); glow(c.A.ferran, .14); }, cam: c => mixCam(B(ROOM, 0, 40), B(CORE, -16, 34), ease.io(c.u)),
    fx: (c, P) => { runs(c, P, ['a26', ...MIDS], AR); runs(c, P, ['merino', 'nico'], ES); for (const n of ['a26', ...MIDS]) ring(c, n, P, AR, { r: .8 }); hero(c, 'ferran', P, { h: 6 }); ballFx(c, { len: .3 }); }, hud: c => { nm(c, 'ferran', 'フェラン', GOLD, { t: c.t - ph('g04', 1), dx: 60 }); word(c, '残った 1人', ph('g04', 2) - .05, { x: 1400, y: 320, size: 130, c: GOLD }); } }),
  under('ferP'),
  shot('meas', { play: () => CROSS, mb: 2, look: c => { off(c); dim(c.film, .5, []); }, cam: c => mixCam(B([[-53, -17], [-53, 26], [-25, -17], [-25, 26]], 0, 44), B([[-53, -17], [-53, 26], [-25, -17], [-25, 26]], 6, 62), ease.io(c.u)), fx: (c, P) => { const L = [...DEF, 'a11', 'pres']; rings(c, P, L, X.meas + .15, .06, AR); rings(c, P, [...ATT, 'porro', 'wing', 'rodri', 'e20', 'cucu'], X.meas + .3, .06, ES); }, hud: c => word(c, '全員の位置を 測る', ph('t05', 0) + .5, { y: 250, size: 110, c: GOLD }) }),
  under('s1', c => place(c, '2026年7月19日　ニュージャージー', clamp(c.tt / .15))), under('s2', c => score(c, '0 – 0', { a: clamp((c.t - ph('g07', 0) - .8) / .14), x: 960, y: 330, sub: '' })), under('s2b', c => { place(c, '会場の大画面　メッシ', clamp(c.tt / .15)); num(c, '0', '本', ph('g07', 2) - .05, 1735, 560, 190, { c: AR }); }),
  under('s3', c => place(c, 'スペイン側の客席', clamp(c.tt / .15))), under('s3b', c => word(c, '止め続けた', ph('g08', 2) + .1, { x: 1440, y: 330, size: 130, c: AR })),
  under('s4', c => place(c, '会場の大画面　2枚目の警告', clamp(c.tt / .15))), under('s4b', c => num(c, '10', '人', ph('g09', 2) + .25, 560, 745, 300, { c: AR })), under('s5', c => place(c, '延長の 途中', clamp(c.tt / .15))),
  // ---- once at real speed
  shot('min', { play: () => -3.9, mb: 2, look: c => { off(c); dim(c.film, .6, []); }, cam: c => mixCam(gameCam(-4), B([[-52.5, -13], [-52.5, 23], [-28, -13], [-28, 25]], 46, 30), c.u * .5), hud: c => num(c, '106', '分', ph('g10', 0) + .55, 960, 420, 330) }),
  shot('dist', { play: () => -3.9, mb: 2, look: c => { off(c); dim(c.film, .8, ['ferran', 'porro']); }, cam: () => gameCam(-3.9), fx: (c, P) => { hero(c, 'ferran', P, { h: 5, a: sstep(.3, .6, c.tt) }); ring(c, 'porro', P, ES, { r: 1.1, fill: .35, dash: 5, a: sstep(.8, 1.1, c.tt) }); ballFx(c, { len: .2, r: .5, px: 20 }); }, hud: c => { nm(c, 'ferran', 'フェラン', GOLD, { t: c.tt - .3, dx: 60 }); nm(c, 'porro', 'ポロ', ES, { t: c.tt - .8, dx: -50 }); } }),
  shot('once', { play: t => -3.9 + t, mb: 4, look: c => { off(c); dim(c.film, .94, []); }, cam: (c, P) => gameCam(P), fx: (c, P) => { net(c, P); ballFx(c, { len: .16 }); }, hud: (c, P) => { if (P > NETT) c.hud.flash(.5 * Math.exp(-(P - NETT) * 9)); } }),
  under('boom', c => { score(c, '1 – 0', { a: clamp((c.tt - .15) / .14), x: 960, y: 880, sub: '延長 106分　フェラン' }); }),
  // ---- 1  where everybody stood
  shot('r0', { play: () => CROSS - .3, mb: 2, look: c => { off(c); dim(c.film, .55, []); }, cam: c => mixCam(B([[-52.5, -16], [-52.5, 24], [-28, -16], [-28, 24]], 30, 30), B([[-52.5, -14], [-52.5, 24], [-28, -14], [-28, 24]], 22, 34), c.u) }),
  under('porP'),
  shot('cross', { play: 0, mb: 5, shutter: .45, look: c => { off(c, 'rodri', 'e20', 'cucu', 'ref'); dim(c.film, .6, ['porro', 'pres']); }, cam: c => mixCam({ p: [-26.4, 22.0, 1.9], l: [-33.5, 16.0, 1.1], fov: 34, up: -.03, near: .08, sh: 18 }, { p: [-26.9, 21.6, 1.7], l: [-34.5, 14.5, 1.5], fov: 34, up: -.03, near: .08, sh: 18 }, ease.io(c.u)), fx: (c, P) => { ballFx(c, { len: .16 }); ring(c, 'porro', P, ES, {}); } }),
  shot('mid', { play: t => CROSS - .02 + t * .012, mb: 2, look: c => { off(c, ...OTHERS); dim(c.film, .46, ['merino', ...MIDS]); glow(c.A.merino, .1); }, cam: c => mixCam(B(CORE, 4, 32), B([[-47, -5], [-47, 8], [-38, -5], [-38, 8]], -18, 24), ease.io(clamp(c.tt / 1.8))),
    fx: (c, P) => { ring(c, 'merino', P, ES, { r: 1.0, fill: .4 }); rings(c, P, MIDS, ph('g12', 2) + .05, .2, AR); }, hud: c => { nm(c, 'merino', 'メリーノ', ES, { t: c.t - ph('g12', 1) - .1, dx: -60 }); num(c, '3', '人', ph('g12', 2) + .1, 1480, 360, 280, { c: AR }); } }),
  under('nicP'),
  shot('far', { play: t => CROSS + t * .012, mb: 2, look: c => { off(c, ...OTHERS); dim(c.film, .46, ['nico', 'a26']); glow(c.A.nico, .08); }, cam: c => mixCam(B(CORE, 0, 34), B([[-48, -13], [-48, -1], [-39, -13], [-39, -1]], 14, 26), ease.io(clamp(c.tt / 1.6))), fx: (c, P) => { ring(c, 'nico', P, ES, { r: 1.0, fill: .4 }); rings(c, P, ['a26'], ph('g13', 2) + .05, .2, AR); }, hud: c => { nm(c, 'nico', 'ニコ', ES, { t: c.tt - .1, dx: -60 }); num(c, '1', '人', ph('g13', 2) + .1, 1480, 360, 280, { c: AR }); } }),
  shot('rush', { play: 0, mb: 4, look: c => { off(c, ...OTHERS, 'a5'); dim(c.film, .5, [...MIDS, 'merino']); MIDS.forEach(n => glow(c.A[n], .08, AR)); }, cam: c => mixCam(B([[-51, -5], [-51, 8], [-39, -5], [-39, 8]], -48, 22), B([[-51, -4], [-51, 7], [-40, -4], [-40, 7]], -66, 24), ease.io(c.u)),
    fx: (c, P) => { runs(c, P, MIDS, AR); for (const n of MIDS) ring(c, n, P, AR, { r: .9, fill: .3 }); ballFx(c, { len: .3 }); }, hud: c => num(c, '5', 'm', ph('g16', 2) + .25, 1560, 340, 300, { c: AR }) }),
  under('fkR', c => place(c, 'この試合　客席からの映像', clamp(c.tt / .15))),
  shot('right', { play: 0, mb: 3, look: c => { off(c, ...OTHERS); dim(c.film, .5, ['gk', 'a26', ...MIDS]); }, cam: c => mixCam(B(ROOM, 8, 44), B([[-53, -10], [-53, 8], [-40, -10], [-40, 8]], 2, 54), ease.io(c.u)),
    fx: (c, P) => { const k = ease.io(clamp((c.t - ph('g17', 1)) / .5)); if (k > 0) c.fx.poly([[-52.5, -7.5], [-46, -7.5], [-46, 7.5], [-52.5, 7.5]], { c: AR, a: .22 * k }); for (const n of ['gk', 'a26', ...MIDS]) { const [x, y] = c.A[n].at(P), q = ease.out(clamp((c.t - ph('g17', 1) - .2) / .4)); ring(c, n, P, AR, { r: .85, fill: .3 }); if (q > 0 && n !== 'gk') c.fx.arrow([x - .7, y], [x - .7 - 2.0 * q, y], { c: AR, w: .26, a: 1 }); } }, hud: c => word(c, '正しい 動き', ph('g17', 0) + .1, { x: 1540, y: 300, size: 110, c: AR }) }),
  // ---- the one on the line
  under('ferQ'),
  shot('line', { play: t => CROSS - .05 + t * .016, mb: 2, look: c => { off(c, 'cucu', 'ref', 'e20', 'rodri'); dim(c.film, .5, ['ferran', 'a17']); glow(c.A.ferran, .14); }, cam: c => mixCam(B([[-52.5, -14], [-52.5, 21], [-32, -14], [-32, 21]], 0, 42), B(EDGE, -8, 28), ease.io(clamp((c.tt - .2) / 1.5))), fx: (c, P) => { c.fx.poly(AREA, { c: WHITE, a: .07 }); box18(c, ease.io(clamp((c.t - ph('g14', 1) + .2) / .7))); hero(c, 'ferran', P, { h: 6 }); }, hud: c => { nm(c, 'ferran', 'フェラン', GOLD, { t: c.tt - .2, dx: 60 }); word(c, '線の上', ph('g14', 2) - .05, { x: 1600, y: 270, size: 140, c: GOLD }); } }),
  shot('four', { play: t => CROSS + .01 + t * .01, mb: 2, look: c => { off(c, ...OTHERS); dim(c.film, .5, ['ferran', 'a17']); glow(c.A.ferran, .12); glow(c.A.a17, .08, AR); }, cam: c => mixCam(B(EDGE, -8, 28), B([[-38.5, -3.4], [-38.5, 6], [-32.5, -3.4], [-32.5, 6]], 8, 40), ease.io(c.u)), fx: (c, P) => { ring(c, 'a17', P, AR, { r: 1.0, fill: .35 }); hero(c, 'ferran', P, { h: 0 }); const a = c.A.ferran.at(P), b = c.A.a17.at(P); ruler(c, [...a, .03], [...b, .03], ease.io(clamp((c.t - ph('g15', 0) - .7) / .5))); }, hud: c => { nm(c, 'a17', '17番', AR, { t: c.tt - .3, dx: -50 }); nm(c, 'ferran', 'フェラン', GOLD, { t: c.tt - .1, dx: 60 }); num(c, '4', 'm', ph('g15', 1) - .05, 1660, 330, 290); } }),
  // ---- 2  the ball goes the other way
  shot('t0', { play: () => HEAD - .25, mb: 2, look: c => { off(c, ...OTHERS); dim(c.film, .55, ['nico', 'gk']); }, cam: c => mixCam(B(CLOSE, 30, 16), B(CLOSE, 20, 18), c.u) }),
  under('nicQ'),
  shot('head', { play: 0, mb: 5, shutter: .45, look: c => { off(c, ...OTHERS, 'a6', 'a2', 'a19', 'merino', 'a5', 'a17'); dim(c.film, .66, ['nico', 'gk']); }, cam: c => mixCam({ p: [-46.4, 1.6, 1.5], l: [-49.5, -4.6, 1.5], fov: 38, up: -.02, near: .08, sh: 12 }, { p: [-46.0, 1.0, 1.35], l: [-49.0, -4.8, 1.3], fov: 38, up: -.02, near: .08, sh: 12 }, ease.io(c.u)), fx: (c, P) => { ballFx(c, { len: .14 }); spark(c, c.film.ball.h1, (P - HEAD) / .12); }, hud: c => { const q = ph('g18', 2); word(c, '打たない', Math.max(X.head + .05, ph('g18', 1) + .1), { x: 1440, y: 320, size: 130, a: 1 - sstep(q - .05, q + .1, c.t) }); word(c, 'うしろへ', q + .25, { x: 1440, y: 320, size: 150, c: GOLD }); } }),
  shot('eye', { play: t => HEAD - .10 + t * .012, mb: 2, look: c => { off(c, ...OTHERS, 'a26', 'a6', 'a2', 'a19', 'merino', 'a5', 'a17', 'ferran'); dim(c.film, .6, ['nico', 'gk']); }, cam: c => mixCam({ p: [-44.4, -7.6, 2.3], l: [-50.2, -4.5, .62], fov: 40, up: -.02, near: .08, sh: 12 }, { p: [-43.8, -5.8, 2.5], l: [-50.2, -4.5, .62], fov: 38, up: -.02, near: .08, sh: 12 }, ease.io(c.u)), fx: (c, P) => { ring(c, 'nico', P, ES, { r: .7, fill: .3 }); ring(c, 'gk', P, '#8ff0a6', { r: .7, fill: .3 }); ballFx(c, { len: .1 }); }, hud: (c, P) => { const a = c.A.nico.at(P), b = c.A.gk.at(P); ruler(c, [...a, .03], [...b, .03], ease.io(clamp((c.t - ph('g35', 1)) / .6))); num(c, '2.5', 'm', ph('g35', 2), 1480, 340, 260); } }),
  shot('away', { play: 0, mb: 3, look: c => { off(c, ...OTHERS, 'a5'); dim(c.film, .46, [...MIDS, 'gk', 'nico', 'ferran']); MIDS.forEach(n => glow(c.A[n], .08, AR)); }, cam: c => mixCam(B([[-53, -10], [-53, 7], [-37.5, -10], [-37.5, 7]], 0, 48), B([[-53, -9], [-53, 6], [-38.5, -9], [-38.5, 6]], -10, 58), ease.io(c.u)),
    fx: (c, P) => { for (const n of MIDS) { const [x, y] = c.A[n].at(P), k = ease.out(clamp((c.t - ph('g19', 2) + .1) / .4)); ring(c, n, P, AR, { r: .8, fill: .3 }); if (k > 0) c.fx.arrow([x - .7, y], [x - .7 - 2.1 * k, y], { c: AR, w: .28, a: 1 }); } const k = ease.io(clamp((c.t - ph('g19', 1) + .2) / .7)); if (k > 0) c.fx.arrow([-49.6, -4.2], [lerp(-49.6, -44.6, k), lerp(-4.2, -5.9, k)], { c: GOLD, w: .42, a: 1 }); hero(c, 'ferran', P, { h: 4, a: .8 }); ballFx(c, { len: .3 }); }, hud: c => word(c, '逆 向き', ph('g19', 3) - .05, { x: 1440, y: 320, size: 160, c: GOLD }) }),
  shot('keep', { play: 0, mb: 3, look: c => { off(c, ...OTHERS, 'a5', 'a17', 'ferran'); dim(c.film, .5, ['gk', 'nico']); glow(c.A.gk, .1, '#8ff0a6'); }, cam: c => mixCam(B([[-53, -8], [-53, 5], [-46.5, -8], [-46.5, 5]], 10, 30), B([[-53, -8], [-53, 5], [-46.5, -8], [-46.5, 5]], -4, 46), ease.io(c.u)), fx: (c, P) => { c.fx.trail(c.A.gk, CROSS, P, { c: '#8ff0a6', a: 1, w: .24 }); ring(c, 'gk', P, '#8ff0a6', { r: .9, fill: .35 }); ballFx(c, { len: .25 }); }, hud: c => num(c, '4', 'm', ph('g20', 1) + .5, 1670, 330, 280, { c: '#8ff0a6' }) }),
  shot('gap', { play: t => DROP + .02 + t * .02, mb: 2, look: c => { off(c, ...OTHERS); dim(c.film, .5, ['ferran']); glow(c.A.ferran, .16); }, cam: c => mixCam(B([[-53, -10], [-53, 7], [-38.5, -10], [-38.5, 7]], -6, 60), B([[-53, -10], [-53, 7], [-38.5, -10], [-38.5, 7]], 0, 74), ease.io(c.u)), fx: (c, P) => { [...MIDS, 'gk', 'a26'].forEach(n => ring(c, n, P, AR, { r: .8 })); const z = ease.back(clamp((c.tt - .3) / .4)); if (z > 0) c.fx.zone(-45.6, -5.0, { r: 2.9 * z, c: GOLD, a: .6 }); hero(c, 'ferran', P, { h: 0 }); }, hud: c => word(c, '空いた 場所', X.gap + .5, { x: 1540, y: 330, size: 124, c: GOLD }) }),
  shot('run13', { play: 0, mb: 4, look: c => { off(c, ...OTHERS.filter(n => n !== 'porro')); dim(c.film, .5, ['ferran']); glow(c.A.ferran, .16); }, cam: c => mixCam(B([[-50, -9], [-50, 6], [-34, -9], [-34, 6]], -30, 28), B([[-51, -9], [-51, 4], [-37, -9], [-37, 4]], -52, 22), ease.io(c.u)), fx: (c, P) => { const z = 1 - sstep(-.5, -.1, P); c.fx.zone(-45.6, -5.0, { r: 2.7, c: GOLD, a: .5 * z }); c.fx.trail(c.A.ferran, CROSS, P, { c: GOLD, a: 1, w: .32 }); hero(c, 'ferran', P, { h: 5 }); ballFx(c, { len: .25 }); ring(c, 'a17', P, AR, {}); }, hud: (c, P) => { nm(c, 'ferran', 'フェラン', GOLD, { t: c.tt - .1, dx: 60 }); if (c.t > ph('g21', 1)) c.hud.num(String(Math.min(13, Math.round(way(c.A.ferran, CROSS, P)))), 'm', 1480, 350, { size: 300, align: 'center', c: GOLD, a: clamp((c.t - ph('g21', 1)) / .15) }); } }),
  shot('foot', { play: 0, mb: 6, shutter: .42, look: c => { off(c, ...OTHERS, 'nico', 'a26', 'a5', 'a6'); dim(c.film, .74, ['ferran', 'gk']); }, cam: c => mixCam({ p: [-41.6, -8.4, 1.5], l: [-48.4, -3.9, .75], fov: 36, up: -.03, near: .08, sh: 14 }, { p: [-42.0, -7.9, 1.5], l: [-49.0, -3.3, .95], fov: 34, up: -.03, near: .08, sh: 14 }, ease.io(c.u)), fx: (c, P) => { net(c, P); ballFx(c, { len: .14 }); spark(c, SB, P / .12); }, hud: (c, P) => { word(c, '左足', ph('g22', 0) + .05, { x: 1560, y: 300, size: 150, c: GOLD }); if (P > NETT) c.hud.flash(.5 * Math.exp(-(P - NETT) * 9)); } }),
  under('zg', c => place(c, 'その瞬間　スペイン側の客席', clamp(c.tt / .15))), under('zj'),
  shot('who17', { play: 0, mb: 3, look: c => { off(c, ...OTHERS); dim(c.film, .5, ['a17', 'ferran']); glow(c.A.a17, .1, AR); }, cam: c => mixCam(B([[-50, -9], [-50, 6], [-33.5, -9], [-33.5, 6]], 10, 40), B([[-50, -9], [-50, 6], [-33.5, -9], [-33.5, 6]], 0, 56), ease.io(c.u)), fx: (c, P) => { c.fx.trail(c.A.a17, CROSS, P, { c: AR, a: 1, w: .32 }); c.fx.trail(c.A.ferran, CROSS, P, { c: GOLD, a: .5, w: .2 }); ring(c, 'a17', P, AR, { r: 1.0, fill: .4 }); ring(c, 'ferran', P, GOLD, { dash: 5 }); ballFx(c, { len: .25 }); }, hud: c => { nm(c, 'a17', '17番', AR, { t: c.tt - .1, dx: -50 }); num(c, '5', 'm', ph('g23', 1) + .3, 1670, 330, 280, { c: AR }); } }),
  shot('both', { play: 0, mb: 3, look: c => { off(c, ...OTHERS); dim(c.film, .5, ['a17', 'ferran']); }, cam: c => mixCam(B([[-49, -9], [-49, 6], [-34, -9], [-34, 6]], 0, 76), B([[-49, -9], [-49, 6], [-34, -9], [-34, 6]], 0, 84), c.u), fx: (c, P) => { c.fx.trail(c.A.a17, CROSS, P, { c: AR, a: 1, w: .32 }); c.fx.trail(c.A.ferran, CROSS, P, { c: GOLD, a: 1, w: .32 }); ring(c, 'a17', P, AR, { r: 1.0, fill: .4 }); ring(c, 'ferran', P, GOLD, { r: 1.0, fill: .4 }); }, hud: c => { num(c, '13', 'm', X.both + 1.9, 440, 420, 260); num(c, '5', 'm', X.both + 2.3, 1480, 420, 260, { c: AR }); } }),
  shot('slow', { play: 0, mb: 5, shutter: .5, look: c => { off(c, ...OTHERS); dim(c.film, .8, ['ferran', 'nico', 'gk']); }, cam: c => { const k = ease.io(clamp((c.tt - .8) / 4.4)); return mixCam({ p: [-44.0, -14.6, 2.0], l: [-49.6, -4.6, 1.5], fov: 34, up: -.02, near: .08, sh: 14 }, { p: [-40.6, -11.6, 1.7], l: [-47.8, -3.9, 1.0], fov: 36, up: -.02, near: .08, sh: 14 }, k); }, fx: (c, P) => { net(c, P); ballFx(c, { len: .16 }); spark(c, c.film.ball.h1, (P - HEAD) / .12); spark(c, SB, P / .12); }, hud: (c, P) => { if (P > NETT) c.hud.flash(.5 * Math.exp(-(P - NETT) * 9)); } }),
  under('zs', c => place(c, 'ゴールの 直後', clamp(c.tt / .15))),
  // ---- 3  what if 17 had gone with him
  under('g0'),
  shot('if1', { grade: () => GREY, play: 0, mb: 3, look: c => ghosts(c), cam: c => mixCam(B([[-49, -8], [-49, 6], [-34, -8], [-34, 6]], -8, 38), B([[-50, -8.5], [-50, 4], [-37, -8.5], [-37, 4]], -18, 34), ease.io(c.u)), fx: (c, P) => { ring(c, 'a17_g', P, GOLD, { r: 1.0, fill: .35, dash: 5 }); c.fx.trail(c.A.a17_g, CROSS, P, { c: GOLD, a: .9, w: .2 }); ring(c, 'ferran', P, ES, {}); }, hud: c => { maybe(c, .05, { x: 1480, y: 320 }); nm(c, 'a17_g', '17番', GOLD, { t: c.tt - .3, dx: -50 }); } }),
  shot('if2', { grade: () => GREY, play: 0, mb: 3, look: c => ghosts(c), cam: c => mixCam(B([[-53, -8], [-53, 3.5], [-43, -8], [-43, 3.5]], 14, 24), B([[-53, -8], [-53, 3.5], [-43.5, -8], [-43.5, 3.5]], 24, 28), ease.io(c.u)), fx: (c, P) => { ring(c, 'a17_g', P, GOLD, { r: 1.0, fill: .4, dash: 5 }); ring(c, 'ferran', P, ES, {}); const k = ease.io(clamp((c.tt - .5) / .6)); if (k > 0) { const q = c.A.a17_g.at(P); c.fx.path([SB.slice(0, 2), [lerp(SB[0], q[0] + .35, k), lerp(SB[1], q[1] - .1, k)]], { c: WHITE, w: .16, dash: .5, a: .9 }); } }, hud: c => word(c, '打ちにくい', ph('g25', 1) - .1, { x: 350, y: 620, size: 112 }) }),
  shot('if3', { grade: () => GREY, play: 0, mb: 2, look: c => { ghosts(c); dim(c.film, .6, ['rodri', 'e20']); const k = sstep(ph('g26', 1), ph('g26', 1) + .3, c.t); glow(c.A.rodri, .14 * k); glow(c.A.e20, .14 * k); }, cam: c => mixCam(B([[-50, -8], [-50, 8], [-38, -8], [-38, 8]], 0, 38), B([[-50, -11], [-50, 13], [-27, -11], [-27, 13]], 0, 44), ease.io(clamp(c.tt / 1.5))), fx: (c, P) => { box18(c, 1, { a: .6 }); ring(c, 'a17_g', P, GOLD, { r: .9, dash: 5 }); ['e20', 'rodri'].forEach((n, i) => { const k = ease.back(clamp((c.t - ph('g26', 2) - i * .25) / .25)); if (k > 0) { ring(c, n, P, ES, { r: 1.2 * k, fill: .45, w: .12 }); c.fx.zone(...c.A[n].at(P), { r: 3.6 * k, c: ES, a: .5 }); } }); }, hud: c => { nm(c, 'e20', '20番', ES, { t: c.t - ph('g26', 2), dx: -50 }); nm(c, 'rodri', '16番', ES, { t: c.t - ph('g26', 2) - .25, dx: 50 }); num(c, '2', '人', ph('g26', 2) + .25, 1520, 340, 280, { c: ES }); } }),
  shot('again', { play: t => -3.1 + t, mb: 5, look: c => { off(c); dim(c.film, .94, []); }, cam: (c, P) => backCam(P), fx: (c, P) => { net(c, P); ballFx(c, { len: .18 }); }, hud: (c, P) => { if (P > NETT) c.hud.flash(.5 * Math.exp(-(P - NETT) * 9)); } }),
  under('after', c => place(c, '試合が 終わった瞬間', clamp(c.tt / .15))), under('after2', c => place(c, '試合後の スタジアム', clamp(c.tt / .15))),
  // ---- fair
  under('enzQ', c => word(c, '10人 対 11人', ph('g27', 1) - .1, { x: 560, y: 430, size: 130, c: AR })),
  shot('ten', { play: t => CROSS + t * .012, mb: 2, look: c => { off(c); dim(c.film, .5, [...DEF, 'a11', 'pres']); }, cam: c => mixCam(B([[-53, -12], [-53, 25], [-32, -12], [-32, 25]], 6, 40), B([[-53, -12], [-53, 25], [-32, -12], [-32, 25]], 0, 50), c.u), fx: (c, P) => rings(c, P, [...DEF, 'a11', 'pres'], X.ten + .1, .05, AR), hud: c => word(c, '1人 少ない', X.ten + .5, { x: 1440, y: 300, size: 130, c: AR }) }),
  shot('fair1', { play: 0, mb: 3, look: c => { off(c, ...OTHERS); dim(c.film, .5, [...DEF, ...ATT]); }, cam: c => mixCam(B(ROOM, 24, 30), B(ROOM, 12, 38), ease.io(c.u)), fx: (c, P) => { for (const n of DEF) ring(c, n, P, AR, { r: .9, fill: .3 }); for (const n of ATT) ring(c, n, P, ES, { r: .9, fill: .3 }); ballFx(c, { len: .25 }); }, hud: c => { const q = ph('g28', 2); word(c, 'ミスとは 言えない', ph('g28', 0) + .4, { x: 1500, y: 250, size: 90, a: 1 - sstep(q - .1, q + .05, c.t) }); num(c, '100', '分すぎ', q + .05, 1560, 330, 220, { c: AR }); } }),
  under('fair2', c => place(c, '試合後の 表彰式', clamp(c.tt / .15))), under('fair3', c => place(c, '夕方の スタジアム', clamp(c.tt / .15))),
  under('ro1', c => word(c, '途中から 出た', ph('g29', 1), { x: 560, y: 700, size: 110, c: GOLD })), under('ro2'), under('ro3', c => place(c, '試合後　金の紙ふぶき', clamp(c.tt / .15))), under('ro4', c => place(c, '優勝した スペイン', clamp(c.tt / .15))),
  under('nx1', c => { place(c, 'この試合　客席からの映像', clamp(c.tt / .15)); word(c, 'うしろを 見る', ph('g31', 2) - .05, { x: 960, y: 268, size: 96, c: GOLD }); }),
  shot('nx2', { play: 0, mb: 3, look: c => { off(c, ...OTHERS); dim(c.film, .46, ['ferran']); glow(c.A.ferran, .16); }, cam: c => mixCam(B(ROOM, -4, 36), B(CORE, -12, 30), ease.io(c.u)), fx: (c, P) => hero(c, 'ferran', P, { h: 7 }), hud: c => word(c, '走らない 1人', ph('g32', 1) - .1, { x: 1400, y: 320, size: 130, c: GOLD }) }),
  under('lawC'), under('lawP'),
  shot('ask', { play: t => CROSS + .05 + t * .015, mb: 2, look: c => { off(c, ...OTHERS); dim(c.film, .46, ['ferran', 'a17']); glow(c.A.ferran, .12); glow(c.A.a17, .1, AR); }, cam: c => mixCam(B(EDGE, 20, 20), B([[-40, -3.5], [-40, 7], [-33, -3.5], [-33, 7]], 30, 16), ease.io(c.u)), fx: (c, P) => { ring(c, 'a17', P, AR, { r: 1.1, fill: .45 }); hero(c, 'ferran', P, { h: 5 }); }, hud: c => { nm(c, 'a17', '17番', AR, { t: c.tt - .2, dx: -50 }); nm(c, 'ferran', 'フェラン', GOLD, { t: c.tt - .5, dx: 60 }); word(c, 'あなたなら？', ph('g34', 0) + .2, { x: 440, y: 760, size: 120, c: WHITE }); } }),
  under('last', c => { word(c, 'ボールの外側に', ph('l16', 0), { x: 560, y: 430, size: 84 }); word(c, 'もう一人の主役がいる', ph('l16', 1), { x: 560, y: 590, size: 88, c: GOLD }); }),
];
const inv = clocks(shots, {
  [X.runF]: [[X.runF, CROSS - .05], [X.runF + .4, CROSS + .02], [X.runF + 3.8, HEAD - .05], [X.ferP, HEAD + .05]],
  [X.cross]: [[X.cross, CROSS - .55], [X.cross + .9, CROSS], [X.cross + 1.3, CROSS + .05], [X.mid, CROSS + .45]],
  [X.rush]: [[X.rush, CROSS], [X.rush + .7, CROSS + .08], [X.rush + 4.2, HEAD], [X.fkR, HEAD + .04]], [X.right]: [[X.right, CROSS + .2], [X.ferQ, HEAD - .05]],
  [X.head]: [[X.head, -1.60], [X.head + 1.5, HEAD], [X.head + 1.95, HEAD + .05], [X.eye, DROP - .04]], [X.away]: [[X.away, HEAD], [X.away + 1.2, HEAD + .12], [X.keep, DROP - .06]], [X.keep]: [[X.keep, CROSS], [X.keep + .6, CROSS + .1], [X.keep + 3.2, HEAD], [X.gap, HEAD + .06]],
  [X.run13]: [[X.run13, CROSS], [X.run13 + 1.0, CROSS + .45], [X.run13 + 4.7, -.10], [X.foot, -.06]], [X.foot]: [[X.foot, -.40], [X.foot + 1.3, 0], [X.foot + 1.8, .05], [X.foot + 2.5, NETT], [X.zg, .80]],
  [X.who17]: [[X.who17, CROSS], [X.who17 + .5, CROSS + .1], [X.both - .6, 0], [X.both, .02]], [X.both]: [[X.both, CROSS], [X.both + 2.4, 0], [X.slow, .03]],
  [X.slow]: [[X.slow, -1.75], [X.slow + 1.6, HEAD], [X.slow + 2.0, HEAD + .04], [X.slow + 4.6, -.04], [X.slow + 5.2, .03], [X.slow + 6.0, NETT], [X.zs, 1.0]],
  [X.if1]: [[X.if1, CROSS], [X.if1 + .5, CROSS + .1], [X.if2, -.7]], [X.if2]: [[X.if2, -.6], [X.if2 + 1.5, -.04], [X.if3, .03]], [X.if3]: [[X.if3, -.06], [X.again, .03]],
  [X.fair1]: [[X.fair1, CROSS - .6], [X.fair2, HEAD - .1]], [X.nx2]: [[X.nx2, CROSS + .1], [X.lawC, HEAD - .15]],
});
// ---------------------------------------------------------------- real footage and photographs (credits: data/clips.json, data/photos.json)
const MEN = { hor: 1, flash: .5, hud: 1, name: 0, colour: .95, con: 1.05, blur: 7, dim: .42, push: .05, gain: 1 }, NM = { nz: 150, nx: 560, ny: 520, ez: 64, nt: .1 };
const FAN = { push: .02, slam: .03, flash: .35, hud: 1, gain: 1.02, sat: 1.02, box: [360, 165, 1200, 675], edge: 0, foot: 0, wall: 1, back: .40, top: 0, topTo: 0 };
const PHOTOS = [
  [0, X.cov2, 'ferran', { ...MEN, at: [1440, 590], k: .72, flash: 0, slam: 0 }], [X.cov2, X.seven, 'z_goal', { ...FAN, box: [1030, 240, 832, 468], time: t => .75 + t }],
  [X.ferP, X.meas, 'ferran_k', { ...MEN, at: [1420, 520], k: .60, name: 'フェラン', c: GOLD, ...NM }],
  [X.s1, X.s2, 'z_flags', { ...FAN, time: t => .1 + t }], [X.s2, X.s2b, 'z_warm', { ...FAN, time: t => .5 + t }], [X.s2b, X.s3, 'z_messi', { ...FAN, time: t => Math.min(2.3, t) }], [X.s3, X.s3b, 'z_miss', { ...FAN, time: t => .5 + t }], [X.s3b, X.s4, 'dibu', { name: 0, push: .05, slam: .04, flash: .5, hud: 1, top: .3, topTo: .4 }],
  [X.s4, X.s4b, 'z_enzo', { ...FAN, time: t => .2 + t }], [X.s4b, X.s5, 'enzo', { ...MEN, at: [1420, 470], k: .62, name: 'エンソ', c: AR, ...NM, ny: 300 }], [X.s5, X.min, 'z_wait', { ...FAN, time: t => .3 + t }],
  [X.boom, X.r0, 'z_joy', { ...FAN, time: t => .05 + t }],
  [X.porP, X.cross, 'porro', { ...MEN, at: [1420, 470], k: .60, name: 'ポロ', c: WHITE, ...NM }], [X.nicP, X.far, 'nico', { ...MEN, at: [1420, 560], k: .60, name: 'ニコ', c: WHITE, ...NM, without: ['main'] }],
  [X.fkR, X.right, 'z_fk', { ...FAN, time: t => .1 + t }], [X.ferQ, X.line, 'ferran_k', { ...MEN, at: [1420, 470], k: .54, name: 0 }], [X.nicQ, X.head, 'nico', { ...MEN, at: [1420, 560], k: .56, name: 0, without: ['main'] }],
  [X.zg, X.zj, 'z_goal', { ...FAN, time: t => .05 + t }], [X.zj, X.who17, 'z_joy', { ...FAN, time: t => 1.1 + t }], [X.zs, X.g0, 'ferran', { ...MEN, at: [1440, 590], k: .78, name: 'フェラン', c: GOLD, ...NM }],
  [X.g0, X.if1, 'z_wide', { ...FAN, sat: .1, time: t => .1 + t }], [X.after, X.after2, 'z_full', { ...FAN, time: t => .2 + t }], [X.after2, X.enzQ, 'z_after', { ...FAN, time: t => .5 + t }],
  [X.enzQ, X.ten, 'enzo', { ...MEN, at: [1420, 470], k: .56, name: 0 }], [X.fair2, X.fair3, 'z_line', { ...FAN, time: t => .3 + t }], [X.fair3, X.ro1, 'z_out', { ...FAN, time: t => .1 + t }],
  [X.ro1, X.ro2, 'ferran', { ...MEN, at: [1440, 560], k: .58, name: 'フェラン', c: GOLD, ...NM, ny: 430 }], [X.ro2, X.ro3, 'nico', { ...MEN, at: [1420, 560], k: .60, name: 'ニコ', c: WHITE, ...NM, ny: 480, without: ['main'] }], [X.ro3, X.ro4, 'z_cup', { ...FAN, time: t => t }], [X.ro4, X.nx1, 'z_squad', { ...FAN, time: t => .12 + t * .55 }],
  [X.nx1, X.nx2, 'z_fk', { ...FAN, time: t => Math.min(3.75, t * .85) }], [X.lawC, X.lawP, 'z_cup', { ...FAN, time: t => 1.15 + t }], [X.lawP, X.ask, 'champs', { push: .05, slam: .04, flash: .5, hud: 1, top: .2, topTo: .3 }],
  [X.last, X.end + .1, 'ferran_k', { ...MEN, at: [1420, 470], k: .56, colour: .7, dim: .30, push: .06 }],
];
const sound = { music: null, sfx: [], amb: [[0, 0]] };
export { X, inv, at, ph };
export default { ...base, name: 'ferran_full', TL, sound, whips: [[X.runF, -1, .8], [X.if1, 1, 1.1], [X.slow, 1, .8]], shots, photos: PHOTOS, tracks: T, cast,
  over: c => { const t = c.t, h = c.hud;
    if (t < X.seven) { veil(c, .78, 1250); const x = 560; h.title([['スペイン 1–0 アルゼンチン', 56, '#e6edfa', 2]], 196, { x, t: 9 }); h.title([['守備陣 7人', 130, WHITE]], 400, { x, t: 9 }); h.title([['なぜ、空いた？', 128, GOLD]], 640, { x, t: 9, ez: 54 }); }
    h.bug(1); for (const [k, n, s, e] of PARTS) if (t >= X[k] && t < X[e]) chap(c, n, s, X[k]);
    captions(c, TL, ['l16', ...(t < X.seven ? ['g01#0'] : [])]); } };
