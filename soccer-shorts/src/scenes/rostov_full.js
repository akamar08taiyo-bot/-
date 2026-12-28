// The long, wide version (16:9) of rostov.js: the 14 seconds once in full, then the four forks in the road one by one.  Everything that moves comes from rostov.js; only the shots, the words and the sound are new.
import base, { T, RUN, FLY, kneel, kneelFx, PD, BLOWS, Q0, Q1, LUKA, BALL, net, blades, ATT, DEF, CY, CZ, blindCam } from './rostov.js';
import { mixCam, orbit, fit } from '../engine/film.js';
import { COL } from '../engine/hud.js';
import { clamp, lerp, sstep, ease, keys } from '../engine/util.js';
import { plan, timeline, captions, dim, glow, shade, pop, headOf, camKeys, camPath, ballFx, GOLD } from './common.js';
import { all, hide, only, clearView, clocks, mid, metre, word, label, maybe, steps, GREY, MIN, GO, NUM, count, seg } from './helpers.js';

const RED = COL.red, JP = COL.jpn, S7 = ['honda', 'kagawa', 'inui', 'shoji', 'yoshida', 'sakai', 'osako'], B3 = ['hasebe', 'yamaguchi', 'nagatomo'];
const { X, TL, shot } = plan([
  ['cover', 3.4], ['russia', 3.1, ['l100', .25]], ['two', 4.6, ['l101', .2]], ['level', 5.2, ['l102', .2]], ['watch', 4.1, ['l103', .3]],
  ['whole', 12.1], ['goal', 2.5], ['joy', 2.9], ['rewind', 1.5], ['forks', 6.3, ['l104', .3]],
  ['c1', 4.2, ['l105', .6]], ['seven', 4.8, ['l106', .15]], ['three', 3.8, ['l107', .15]], ['roll', 4.8, ['l108', .15]],
  ['c2', 3.9, ['l109', .7]], ['m38', 4.8, ['l110', .15]], ['five', 2.62, ['l111', .12]], ['wait', 3.0], ['foul', 4.7, ['l112', .3]],
  ['c3', 6.8, ['l113', .4]], ['pull', 2.8, ['l114', .15]], ['free', 5.3, ['l115', .2]], ['gap', 6.7, ['l116', .2]],
  ['c4', 5.8, ['l117', .4]], ['dummy', 2.9, ['l118', .2]], ['blind', 4.4, ['l119', .2]], ['mint', 4.0, ['l129', .3]], ['mquo', 5.85],
  ['gen', 5.7, ['l120', .4]], ['run', 5.0, ['l121', .15]], ['slide', 4.2, ['l122', .5]],
  ['again', 10.1], ['after', 2.2], ['if1', 2.8, ['l123', .15]], ['if2', 3.0],
  ['coach', 7.2, ['l124', .4]], ['knee', 4.6, ['l125', .3]], ['kawa', 2.9], ['four', 4.6, ['l126', .3]], ['men', 5.1, ['l127', .3]], ['last', 4.6, ['l128', .3]], ['outro', 7.0],
]);
const { at, end, ph } = timeline(TL);

// ---------------------------------------------------------------- cameras
const BX = [330, 230, 1590, 850], pt = (A, k, P, o) => all(A, k, P, 2.2);
const tv = P => { const x = keys([[-1.2, 41], [2, 40], [3.9, 37], [6, 24], [9.3, -6], [11.65, -29], [13.7, -42]], P), z = keys([[-1.2, 21], [4, 22], [9, 24], [13, 17]], P); return { p: [x * .78, -51, z], l: [x, keys([[-1.2, 8], [3, 3], [9, 1], [13, 0]], P), .6], fov: keys([[-1.2, 33], [3, 31], [7, 33], [11.6, 30], [13.7, 24]], P), up: -.03, sh: 30 }; };
const follow = (A, k, P, o = {}) => { const [x, y] = A[k].at(P); return { p: [x + (o.dx ?? 0), y + (o.dy ?? -8), o.z ?? 1.5], l: [x + (o.lx ?? 0), y, 1.0], fov: o.fov ?? 38, up: 0, sh: 16, ...(o.x || {}) }; };
const noRef = c => hide(c, 'ref');
const tagOf = (c, k, s, o = {}) => c.hud.tag(headOf(c.A[k]), s, c.cam, { size: 40, ...o });
const N = { courtois: 'クルトワ', debruyne: 'デブライネ', meunier: 'ムニエ', lukaku: 'ルカク', chadli: 'シャドリ', nagatomo: '長友', yamaguchi: '山口', hasebe: '長谷部', shoji: '昌子', kawashima: '川島', honda: '本田' };
const SINCE = 'コーナーキックから', STOP = { label: '時間を止めて見る', c: '#b9c8e6' };
// where the picture was taken, at the top right
const place = (c, s, k = 1) => c.hud.text(s, 1850, 92, { font: `900 36px ${GO}`, align: 'right', a: clamp(k), stroke: 7, c: '#e6edfa', lv: 1 });
// a part of the film: a huge number that shrinks into the heading at the left
const chap = (c, n, s, t0) => { const k = c.t - t0, q = ease.io5(clamp((k - .95) / .45)); if (k < 0) return; if (q < 1) { const a = clamp(k / .12) * (1 - q); c.hud.text(String(n), 960, 520, { font: `700 ${lerp(520, 420, ease.out(clamp(k / .3)))}px ${NUM}`, align: 'center', c: GOLD, a, stroke: 20, shadow: 60 }); c.hud.title([[s, 104]], 690, { t: k - .12, a: 1 - q }); } if (q > 0) c.hud.chapter(String(n), s, q, { x: 440, y: 104 }); };
const PARTS = [['c1', 1, 'クルトワの2秒', 'c2'], ['c2', 2, 'デブライネと山口', 'c3'], ['c3', 3, 'ルカクの斜めの走り', 'c4'], ['c4', 4, '触らないという選択', 'gen']];
const EV = [[0, 'コーナー'], [1.86, 'キャッチ'], [3.92, '投げる'], [9.3, 'パス'], [11.65, 'クロス'], [12.6, '通す'], [13.7, 'ゴール']];
const DIST = (() => { const S = T.debruyne, D = [[4.86, 0]]; let d = 0; for (let t = 4.86; t < 9.3; t += S.dt) { const i = Math.round((t - S.t0) / S.dt); d += Math.hypot(S.x[i + 1] - S.x[i], S.y[i + 1] - S.y[i]); D.push([t + S.dt, d]); } return P => keys(D, P); })();
const FORK = [[47, .5], [-9.5, 2], [-22, 11], [-41.3, 1]];

// ---------------------------------------------------------------- shots
const shots = [
  shot('cover', { play: t => Q1 + t, look: c => only(c, 'shoji0'), cam: () => kneel(3.0, .30, 0) }),
  shot('russia', { play: () => -1, cam: () => tv(-1), hud: c => place(c, 'ロストフ　2018年7月2日', (c.tt - .1) / .2) }),
  shot('two', { play: () => -1, cam: () => tv(-1), hud: c => { place(c, '渋谷　2018年6月', (c.tt - .1) / .2); c.hud.score({ a: clamp((c.t - ph('l101', 2) + .1) / .15), y: 520, top: 'ワールドカップ 決勝トーナメント1回戦', l: 'ベルギー', r: '日本', s: '0 – 2', lc: '#c22630', rc: '#3f63d8' }); } }),
  shot('level', { mb: 3, play: t => -2.2 + t * .1, cam: c => { const k = ease.io(c.u); return mixCam({ p: [-30, -52, 33], l: [20, 6, 2], fov: 50, up: 0 }, { p: [28, -38, 15], l: [48, 14, 1], fov: 42, up: 0 }, k); }, fx: c => c.st.world.crowdU.uCheer.value.set(.5, .3),
    hud: c => { if (c.tt < 1.9) return place(c, 'ブリュッセル　2018年7月', (c.tt - .05) / .12); c.hud.score({ a: clamp((c.tt - 1.95) / .15) * (1 - sstep(X.watch - .2, X.watch, c.t)), y: 400, top: '2018年7月2日　ロストフ・ナ・ドヌー', l: 'ベルギー', r: '日本', s: '2 – 2', lc: '#c22630', rc: '#3f63d8', sub: c.t > ph('l102', 1) ? '後半ロスタイム' : undefined }); } }),
  shot('watch', { play: t => -1.5 + t * .13, cam: c => mixCam({ p: [56.0, 38.2, .9], l: [51.0, 35.9, 1.1], fov: 40, up: 0 }, { p: [55.5, 37.8, 1.0], l: [51.1, 35.3, 1.05], fov: 36, up: 0 }, c.u), fx: c => blades(c, 53, 36.4),
    hud: c => { tagOf(c, 'honda', '本田', { c: JP, t: c.tt - .3 }); const k = c.t - at('l103') - .55; if (k > 0) c.hud.title([['14秒', 230, GOLD]], 560, { x: 520, t: k }); } }),
  // once in full, at real speed, with the names of those who matter
  shot('whole', { mb: 4, shutter: .5, look: noRef, cam: (c, P) => tv(P), fx: (c, P) => { ballFx(c, { len: .3, px: 13 }); const who = P < 1.7 ? null : P < 4.2 ? 'courtois' : P < 9.4 ? 'debruyne' : 'meunier'; if (who) c.fx.ring(...c.A[who].at(P), { r: 1.1, c: RED, w: .08 }); },
    hud: (c, P) => { c.hud.clock(P, { label: SINCE, a: sstep(-.4, -.1, P) }); c.hud.steps(EV, P, 0, 13.7, { a: sstep(-.5, 0, P) }); const w = (k, a, b, col = RED) => { if (P > a && P < b) tagOf(c, k, N[k], { c: col, t: (P - a), a: 1 - sstep(b - .2, b, P), size: 36 }); }; w('honda', -.9, .3, JP); w('courtois', 1.3, 4.1); w('debruyne', 4.3, 9.6); w('yamaguchi', 7.2, 9.4, JP); w('meunier', 9.7, 11.8); } }),
  shot('goal', { mb: 6, shutter: .5, look: c => hide(c, 'ref', 'yamaguchi'), cam: (c, P) => ({ ...camPath(FLY, P), fov: 40, up: 0, sh: 26 }), fx: (c, P) => { net(c, P); c.st.world.crowdU.uCheer.value.set(.05, sstep(13.7, 13.95, P)); ballFx(c, { len: .22, a: .7 }); },
    hud: (c, P) => { const g = P >= 13.7; c.hud.clock(Math.min(P, 13.7), { label: g ? 'ゴールまで' : SINCE, c: g ? GOLD : undefined }); c.hud.steps(EV, P, 0, 13.7); if (P < 12.75) tagOf(c, 'lukaku', 'ルカク', { c: RED, size: 36 }); else if (P < 13.6) tagOf(c, 'chadli', 'シャドリ', { c: RED, size: 36, t: P - 12.75 }); c.hud.flash(.5 * Math.exp(-Math.max(0, P - 13.7) * 9) * (g ? 1 : 0)); } }),
  shot('joy', { play: () => 14, cam: () => camPath(FLY, 13.95), hud: c => { place(c, 'ブリュッセル　2018年7月', (c.tt - .05) / .12); c.hud.score({ a: clamp((c.tt - .1) / .14), y: 400, top: '後半アディショナルタイム', l: 'ベルギー', r: '日本', s: '3 – 2', lc: '#c22630', rc: '#3f63d8' }); } }),
  shot('rewind', { mb: 13, shutter: 1, cam: (c, P) => { const k = ease.io(c.u); return mixCam(tv(P), { p: [0, -58, 62], l: [0, 1, 0], fov: 50, up: 0, sh: 60 }, k); }, look: noRef, hud: (c, P) => { c.hud.clock(P, { label: '巻き戻す', c: GOLD }); c.hud.steps(EV, P, 0, 13.7); } }),
  // the whole pitch: the way of the ball and the four places
  shot('forks', { play: () => 9.3, look: c => { only(c); dim(c.film, .55); c.st.ball.visible = false; }, cam: c => mixCam({ p: [0, -58, 62], l: [0, 1, 0], fov: 50, up: 0, sh: 60 }, { p: [-2, -52, 60], l: [-1, 2, 0], fov: 50, up: 0, sh: 60 }, ease.io(c.u)),
    fx: c => { const B = c.film.ball, k = ease.io(clamp((c.tt - .1) / 2.6)), n = 70, L = count(n, i => { const p = B.pos(lerp(1.9, 13.7, i / (n - 1))); return [p[0], p[1]]; }); c.fx.path(L, { c: '#ffffff', a: .95, w: .34, grow: k, head: 2.2, dash: 0, flow: 0 }); FORK.forEach((p, i) => { const q = pop(c.t, ph('l104', 2) + i * .3, .28); if (q) { c.fx.ring(...p, { r: 4.2 * ease.back(q), c: GOLD, a: q, w: .3, fill: .35 }); c.fx.pillar(...p, { c: GOLD, h: 9, r: 1.2, a: .5 * q }); } }); },
    hud: c => FORK.forEach((p, i) => { const s = c.t - ph('l104', 2) - i * .3; if (s > 0) { c.hud.pin([...p, 0], String(i + 1), c.cam, { num: 1, size: 130, c: GOLD, t: s, dy: -40 }); c.hud.pin([...p, 0], ['クルトワ', '山口', '長友', 'ルカク'][i], c.cam, { size: 40, t: s, dy: 92 }); } }) }),

  // ---- 1  the keeper
  shot('c1', { look: c => hide(c, ...(c.tt < 2.3 ? ['ref', 'yoshida', 'kompany'] : ['ref'])), cam: (c, P) => { const [x, y] = c.A.courtois.at(Math.min(P, 3.9)); return mixCam({ p: [x - 6.2, y + CY, .95], l: [x, y + CY, CZ], fov: 29.9, up: 0, sh: 16 }, { p: [x - 8.6, y - 3.6, 2.2], l: [x, y, 1.2], fov: 36, up: 0, sh: 24 }, ease.io(clamp((c.tt - 2.35) / 1.4))); },
    fx: c => ballFx(c, { len: .3 }), hud: (c, P) => { c.hud.clock(P, { label: SINCE, a: sstep(2.3, 2.5, c.tt) }); if (c.tt > 2.5) tagOf(c, 'courtois', 'クルトワ', { c: RED, t: c.tt - 2.5 }); } }),
  shot('seven', { look: c => { noRef(c); dim(c.film, .55, [...S7, 'courtois'], sstep(0, .3, c.tt)); }, cam: c => { const f = d => fit([...pt(c.A, S7, 2.0), ...pt(c.A, ['courtois'], 2)], 196 + d, 27, { fov: 38, box: [260, 330, 1660, 830] }); return mixCam(f(8), f(-6), ease.io(c.u)); },
    fx: (c, P) => { S7.forEach((k, i) => { const q = pop(c.t, ph('l106', 1) - .35 + i * .15); if (q) c.fx.ring(...c.A[k].at(P), { r: 1.0 * ease.back(q), c: JP, a: q, w: .1, fill: .4 }); }); ballFx(c, { len: .2 }); },
    hud: (c, P) => { c.hud.clock(P, STOP); tagOf(c, 'courtois', 'クルトワ', { c: RED, size: 34 }); [...S7].sort((a, b) => c.A[a].at(P)[1] - c.A[b].at(P)[1]).forEach((k, i) => { const s = c.t - ph('l106', 1) + .35 - i * .15; if (s > 0) c.hud.pin(headOf(c.A[k], .5), String(i + 1), c.cam, { num: 1, size: 76, c: '#bfe1ff', t: s, dy: -8 }); }); } }),
  shot('three', { look: c => { noRef(c); dim(c.film, .5, [...B3, 'kawashima']); }, cam: c => { const f = az => fit([...pt(c.A, B3, 2.4), [-30, 0, 0], [30, -16, 0], [30, 22, 0]], az, 30, { fov: 42, box: [200, 330, 1720, 860] }); return mixCam(f(-12), f(12), ease.io(c.u)); },
    fx: (c, P) => { B3.forEach((k, i) => { const q = pop(c.t, ph('l107', 1) + i * .16); if (q) c.fx.ring(...c.A[k].at(P), { r: 1.5 * ease.back(q), c: JP, a: q, w: .14, fill: .4 }); }); const z = sstep(.2, .8, c.tt); c.fx.zone(-24, 0, { r: 15 * z, c: RED, a: .55 * z }); },
    hud: (c, P) => { c.hud.clock(P, STOP); B3.forEach((k, i) => tagOf(c, k, N[k], { c: JP, t: c.t - ph('l107', 1) - i * .16 })); if (c.t > ph('l107', 1) + .5) tagOf(c, 'kawashima', '川島', { c: '#dfe7f5', size: 34, t: c.t - ph('l107', 1) - .5 }); c.hud.pin([-24, 0, 0], '誰もいない', c.cam, { min: 1, size: 70, c: '#ffd9d3', t: c.tt - .6 }); } }),
  shot('roll', { mb: 3, look: noRef, cam: (c, P) => { const [x, y] = c.A.courtois.at(Math.min(P, 3.9)), b = c.film.ball.pos(P), k = sstep(3.8, 5.0, P); return mixCam({ p: [x - 7, y - 4.4, 1.5], l: [x, y, 1.1], fov: 36, up: 0, sh: 20 }, { p: [b[0] - 9, b[1] - 5.5, 2.0], l: [b[0] - .5, b[1], 1.0], fov: 38, up: 0, sh: 24 }, k); },
    fx: (c, P) => ballFx(c, { len: .4, from: P > 3.9 ? 3.9 : 0 }), hud: (c, P) => { c.hud.clock(P, { label: SINCE }); if (P < 4) tagOf(c, 'courtois', 'クルトワ', { c: RED }); else tagOf(c, 'debruyne', 'デブライネ', { c: RED, t: P - 4 }); } }),

  // ---- 2  De Bruyne and Yamaguchi
  shot('c2', { mb: 3, look: c => { noRef(c); dim(c.film, .6, ['debruyne', 'yamaguchi'], sstep(1, 1.5, c.tt)); }, cam: (c, P) => fit([...pt(c.A, ['debruyne', 'yamaguchi'], P)], lerp(222, 236, c.u), 10, { fov: 34, box: [560, 420, 1420, 850] }),
    fx: (c, P) => { ballFx(c, { len: .35 }); c.fx.ring(...c.A.debruyne.at(P), { r: .9, c: RED }); c.fx.ring(...c.A.yamaguchi.at(P), { r: .9, c: JP }); }, hud: (c, P) => { c.hud.clock(P, { label: SINCE, a: sstep(1.1, 1.4, c.tt) }); tagOf(c, 'debruyne', 'デブライネ', { c: RED, t: c.t - ph('l109', 1) }); tagOf(c, 'yamaguchi', '山口', { c: JP, t: c.t - ph('l109', 1) - .9 }); } }),
  shot('m38', { mb: 5, shutter: .5, look: c => { noRef(c); dim(c.film, .62, ['debruyne']); }, cam: (c, P) => { const [x, y] = c.A.debruyne.at(P); return { p: [x - 2 + 3 * c.u, y - lerp(15, 11, c.u), 2.6], l: [x - 2.2, y, 1.1], fov: 36, up: 0, sh: 22 }; },
    fx: (c, P) => { c.fx.trail(c.A.debruyne, 4.86, P, { c: RED, a: .9, w: .16 }); ballFx(c, { len: .4 }); }, hud: (c, P) => { c.hud.clock(P, { label: SINCE }); label(c, '運んだ距離', 1560, 210, c.tt - .1, { size: 44 }); c.hud.num(String(Math.round(DIST(P))), 'm', 1560, 400, { size: 210, align: 'center', c: GOLD, a: clamp((c.tt - .1) / .12) }); } }),
  shot('five', { look: c => { noRef(c); dim(c.film, .5, [...ATT, ...DEF]); if (c.tt > 1.1) c.A.yamaguchi.f.u.uDim.value = .3; }, cam: (c, P) => { const f = x => ({ p: [x, -45, 30], l: [-10, 0, 0], fov: 32, up: .04, sh: 36 }); return mixCam(f(-2), f(-9), ease.io(c.u)); },
    fx: (c, P) => { ballFx(c, { len: .3 }); ATT.forEach((k, i) => { const q = pop(c.t, X.five + .75 + i * .1); if (q) c.fx.ring(...c.A[k].at(P), { r: 1.3 * ease.back(q), c: RED, a: q, w: .12, fill: .4 }); }); ['nagatomo', 'hasebe'].forEach((k, i) => { const q = pop(c.t, X.five + 1.5 + i * .15); if (q) c.fx.ring(...c.A[k].at(P), { r: 1.3 * ease.back(q), c: JP, a: q, w: .12, fill: .4 }); }); },
    hud: (c, P) => { c.hud.clock(P, STOP); c.hud.no(c.tt - .45, { ...(() => { const q = c.hud.proj(headOf(c.A.yamaguchi, -.8), c.cam); return { x: q.x, y: q.y }; })(), s: 52, w: 14 }); const k = c.tt - 1.5; if (k > 0) c.hud.title([['5対2', 150, '#ffd9d3']], 330, { x: 960, t: k }); } }),
  shot('wait', { look: c => { noRef(c); c.A.yamaguchi.visible = false; }, cam: (c, P) => { const Y = c.A.yamaguchi.at(P), D = c.A.debruyne.at(P); return { p: [Y[0], Y[1], 1.68], l: [D[0], D[1], 1.05], fov: lerp(58, 46, ease.io(c.u)), up: 0, sh: 24 }; }, fx: (c, P) => { c.fx.ring(...c.A.debruyne.at(P), { r: .9, c: RED }); ballFx(c, { len: .3 }); },
    hud: (c, P) => { c.hud.pov('山口の目線', sstep(0, .15, c.tt), JP); tagOf(c, 'debruyne', 'デブライネ', { c: RED, t: c.tt - .2 }); } }),
  shot('foul', { grade: () => GREY, play: t => 8.9 + t * .02, look: c => { noRef(c); dim(c.film, .5, ['debruyne', 'yamaguchi']); }, cam: (c, P) => { const m = mid(c.A, 'debruyne', 'yamaguchi', P); return orbit([...m, 1.0], lerp(-128, -92, ease.io(c.u)), 9, 11.5, { fov: 34, up: 0 }); }, fx: (c, P) => { c.fx.ring(...c.A.debruyne.at(P), { r: .9, c: '#ffffff' }); c.fx.ring(...c.A.yamaguchi.at(P), { r: .9, c: '#ffffff' }); ballFx(c, { streak: 0 }); },
    hud: c => { maybe(c, .1, { size: 150, x: 960, y: 270 }); word(c, '反則で止めていたら', at('l112') + .1, { x: 960, y: 445, size: 84, c: GOLD }); } }),

  // ---- 3  the run across
  shot('c3', { mb: 2, look: c => { noRef(c); dim(c.film, .5, ['lukaku', 'nagatomo']); glow(c.A.lukaku, .45); }, cam: c => { const A = c.A, p = [...all(A, ['lukaku', 'nagatomo'], 7.6), ...all(A, ['lukaku', 'nagatomo'], 9.7), [-31, -3, 0]], o = { fov: 38, box: [260, 400, 1660, 850] }; return mixCam(fit(p, 84, 17, o), fit(p, 62, 24, o), ease.io(c.u)); },
    fx: (c, P) => { const L = c.A.lukaku, [x, y] = L.at(P); c.fx.ring(x, y, { r: .95, c: GOLD, dash: 5, w: .06 }); c.fx.trail(L, 7.6, P, { c: GOLD, a: .9, w: .16, flow: 1 }); c.fx.ring(...c.A.nagatomo.at(P), { r: .85, c: JP }); ballFx(c, { a: .5, streak: 0 }); },
    hud: (c, P) => { c.hud.clock(P, { label: SINCE, a: sstep(1.1, 1.4, c.tt) }); tagOf(c, 'lukaku', 'ルカク', { c: GOLD, size: 44, t: c.tt - 1.3 }); const k = c.t - ph('l113', 3); if (k > 0) c.hud.pin([...mid(c.A, 'lukaku', 'lukaku', P), 0].map((v, i) => (v + [...c.A.lukaku.at(7.6), 0][i]) / 2), '17m', c.cam, { num: 1, size: 110, c: GOLD, t: k, dy: 70 }); } }),
  shot('pull', { look: c => { noRef(c); dim(c.film, .5, ['lukaku', 'nagatomo']); glow(c.A.nagatomo, .3, JP); }, cam: (c, P) => fit(all(c.A, ['lukaku', 'nagatomo'], P), lerp(194, 208, c.u), lerp(8, 13, c.u), { fov: 34, box: [560, 330, 1420, 850] }), fx: (c, P) => { const L = c.A.lukaku.at(P), M = c.A.nagatomo.at(P); c.fx.ring(...L, { r: .85, c: GOLD, dash: 5 }); c.fx.ring(...M, { r: .8, c: JP }); c.fx.link(L, M, { c: '#ffffff', a: .95, w: .06, dash: .4, flow: 1.2 }); ballFx(c, { a: .5, streak: 0 }); },
    hud: (c, P) => { c.hud.clock(P, { label: '同じ場面を もう一度', c: '#b9c8e6' }); tagOf(c, 'lukaku', 'ルカク', { c: GOLD, dx: 90 }); tagOf(c, 'nagatomo', '長友', { c: JP, dx: -90 }); } }),
  shot('free', { play: t => 9.65 + t * .03, look: c => { noRef(c); dim(c.film, .5, ['lukaku', 'nagatomo', 'meunier']); glow(c.A.meunier, .5 * sstep(1, 1.4, c.tt), RED); if (c.tt < 2.35) c.A.nagatomo.visible = false; },
    cam: (c, P) => { const A = c.A, Q = A.nagatomo.at(9.65), L = A.lukaku.at(9.65), M = A.meunier.at(9.65), pv = (x, y, z, f) => ({ p: [Q[0] + .1, Q[1] + .1, 1.68], l: [x, y, z], fov: f, up: 0 }), F = az => fit([...all(A, ['nagatomo', 'meunier'], P), [-33, 16, 0], [-22, 22, 0]], az, 30, { fov: 38, box: [420, 330, 1560, 840] }), t0 = X.free; return camKeys([[t0, pv(L[0], L[1], 1.2, 48)], [t0 + .7, pv(L[0], L[1], 1.2, 46)], [t0 + 1.35, pv(M[0], M[1], .9, 40)], [t0 + 2.2, pv(M[0], M[1], .9, 32)], [t0 + 3.0, F(38), ease.io5], [X.gap, F(31)]], c.t, mixCam); },
    fx: (c, P) => { const Q = c.A.nagatomo.at(P), M = c.A.meunier.at(P), k = sstep(2.4, 3.0, c.tt); c.fx.ring(...c.A.lukaku.at(P), { r: .85, c: GOLD, dash: 5 }); c.fx.ring(...M, { r: .95, c: RED, w: .07, fill: .35 }); if (k > 0) { c.fx.ring(...Q, { r: .8, c: JP, a: k }); c.fx.path([Q, M], { c: '#ffffff', a: .95 * k, w: .09, dash: .8, flow: 0, grow: k }); c.fx.zone(-26.8, 16.4, { r: 6.4 * k, c: RED, a: k }); } },
    hud: (c, P) => { c.hud.pov('長友の目線', sstep(0, .12, c.tt) * (1 - sstep(2.15, 2.35, c.tt)), JP); if (c.tt < 2.35) { tagOf(c, 'lukaku', 'ルカク', { c: GOLD }); tagOf(c, 'meunier', 'ムニエ', { c: RED, t: c.tt - 1.2 }); } else { c.hud.clock(P, { ...STOP, a: sstep(2.4, 2.6, c.tt) }); tagOf(c, 'meunier', 'ムニエ', { c: RED }); tagOf(c, 'nagatomo', '長友', { c: JP, t: c.tt - 2.6 }); const k = c.t - ph('l115', 1) - .4; if (k > 0) c.hud.pin([...mid(c.A, 'nagatomo', 'meunier', P), .2], '17m', c.cam, { t: k, num: 1, size: 110, dy: -14 }); } } }),
  shot('gap', { mb: 2, look: c => { noRef(c); dim(c.film, .5, ['nagatomo', 'meunier', 'lukaku']); }, cam: c => { const A = c.A, p = [...all(A, ['nagatomo', 'meunier'], 9.8), ...all(A, ['nagatomo', 'meunier'], 11.65)], o = { fov: 38, box: [260, 360, 1660, 850] }, q = { fov: 38, box: [520, 330, 1420, 830] }; return mixCam(fit(p, 74, 24, o), fit(all(A, ['nagatomo', 'meunier'], 11.65), 40, 22, q), ease.io(clamp((c.t - ph('l116', 1)) / 1.6))); },
    fx: (c, P) => { const Q = c.A.nagatomo; c.fx.ring(...Q.at(P), { r: .95, c: JP, w: .07 }); c.fx.trail(Q, 9.6, P, { c: JP, a: .9, w: .16 }); c.fx.ring(...c.A.meunier.at(P), { r: .95, c: RED, w: .07 }); c.fx.trail(c.A.meunier, 9.6, P, { c: RED, a: .7, w: .12 }); const k = sstep(-.1, .3, c.t - ph('l116', 2)); if (k > 0) c.fx.link(Q.at(P), c.A.meunier.at(P), { c: '#ffffff', a: k, w: .08, dash: .4, grow: k }); ballFx(c, { len: .5 }); },
    hud: (c, P) => { c.hud.clock(P, { label: SINCE }); tagOf(c, 'nagatomo', '長友', { c: JP }); tagOf(c, 'meunier', 'ムニエ', { c: RED }); metre(c, 'nagatomo', 'meunier', P, '6m', { t: c.t - ph('l116', 2) - .1, size: 120, c: '#ffffff', a: c.t > ph('l116', 2) ? 1 : 0 }); } }),

  // ---- 4  the man who does not touch it
  shot('c4', { mb: 2, look: c => { noRef(c); dim(c.film, .7, ['lukaku', 'hasebe', 'meunier'], sstep(1, 1.6, c.tt)); glow(c.A.lukaku, .3); }, cam: c => camKeys([[X.c4, { p: [-29, 20.6, 2.2], l: [-36.4, 7, .9], fov: 40, up: 0 }], [X.c4 + 1.7, { p: [-30, 19.6, 2.2], l: [-37.6, 4, .9], fov: 38, up: 0 }], [X.dummy, { p: [-36.4, 9.4, 1.9], l: [-40.2, -.1, 1.0], fov: 34, up: 0 }]], c.t, mixCam),
    fx: (c, P) => { ballFx(c, { len: .5, from: 11.65 }); c.fx.ring(...c.A.lukaku.at(P), { r: .85, c: GOLD, dash: 5 }); c.fx.ring(...c.A.hasebe.at(P), { r: .8, c: JP, a: sstep(2, 2.4, c.tt) }); }, hud: (c, P) => { c.hud.clock(P, { label: SINCE, a: sstep(1.1, 1.4, c.tt) }); if (P < 11.7) tagOf(c, 'meunier', 'ムニエ', { c: RED, t: c.tt - 1.3 }); tagOf(c, 'lukaku', 'ルカク', { c: GOLD, t: c.tt - 1.7, dx: -80 }); if (c.t > ph('l117', 2)) tagOf(c, 'hasebe', '長谷部', { c: JP, t: c.t - ph('l117', 2), dx: 90 }); } }),
  shot('dummy', { look: c => { noRef(c); dim(c.film, .6, ['lukaku']); glow(c.A.lukaku, .35); }, cam: (c, P) => { const p = [lerp(-46.4, -45.9, c.u), lerp(5.4, 4.7, c.u), .62], [x, y] = c.A.lukaku.at(P); return { p, l: [-41.0, .6, .92], fov: 30, up: 0, dof: [Math.hypot(x - p[0], y - p[1]) - .3, 1.7, 7], sh: 12 }; }, fx: (c, P) => { blades(c, -43, 2.2, 10); ballFx(c, { len: .4 }); c.fx.ring(...c.A.lukaku.at(P), { r: .85, c: GOLD, dash: 5 }); },
    hud: c => { const k = c.t - ph('l118', 1); if (k > 0) { label(c, 'ボールタッチ', 1560, 230, k, { size: 46 }); c.hud.num('0', '回', 1560, 430, { size: 220, align: 'center', c: GOLD, a: clamp(k / .13) }); } } }),
  shot('blind', { look: c => { noRef(c); const k = sstep(ph('l119', 1) - .1, ph('l119', 1) + .25, c.t); dim(c.film, .42, k > 0 ? ['lukaku', 'hasebe', 'chadli'] : ['lukaku', 'hasebe']); glow(c.A.chadli, .9 * k, RED); }, cam: c => ({ ...blindCam(c.tt, 2.6), fov: 36, up: 0 }),
    fx: (c, P) => { const h = c.A.hasebe.at(P), b = c.film.ball.pos(P), Q = c.A.chadli.at(P), an = Math.atan2(b[0] - h[0], -(b[1] - h[1])); c.fx.cone(...h, an, { r: 9, half: .95, c: JP, a: .85 * sstep(.05, .4, c.tt) }); c.fx.ring(...h, { r: .75, c: JP }); c.fx.ring(...c.A.lukaku.at(P), { r: .85, c: GOLD, dash: 5 }); const k = pop(c.t, ph('l119', 1), .3); if (k) { c.fx.ring(...Q, { r: 1.05 * ease.back(k), c: RED, a: k, w: .08, fill: .4 }); c.fx.pillar(...Q, { c: RED, h: 6, a: .6 * k }); } ballFx(c, { len: .4 }); },
    hud: c => { label(c, '長谷部の視界', 960, 200, sstep(.15, .3, c.tt) * (1 - sstep(1.4, 1.6, c.tt)), { font: `800 70px ${MIN}`, c: JP, stroke: 12 }); tagOf(c, 'hasebe', '長谷部', { c: JP, size: 36, dx: 110 }); const k = c.t - ph('l119', 1); if (k > 0) tagOf(c, 'chadli', 'シャドリ', { c: RED, size: 50, t: k }); } }),

  // ---- the man who ran
  // the man who hit the cross, in his own words and with his own voice
  shot('mint', { play: () => 12.6, cam: (c, P) => tv(P), hud: c => c.hud.title([['ムニエ　2026年', 76]], 480, { x: 520, t: c.tt - .5, ez: 40 }) }),
  shot('mquo', { play: () => 12.6, cam: (c, P) => tv(P), hud: c => { c.hud.title([['「ルカクしか 見えていない」', 92, GOLD]], 820, { t: c.tt - .15, ez: 44 }); if (c.tt > 2.6) c.hud.title([['「走り込む ルカクを 見ている」', 64]], 985, { t: c.tt - 2.6, ez: 32 }); } }),

  shot('gen', { mb: 6, shutter: .5, look: c => { noRef(c); dim(c.film, .30, ['shoji']); glow(c.A.shoji, .35, JP); }, cam: (c, P) => { const [x, y] = c.A.shoji.at(P), p = [x - 3 + 2 * c.u, y - 7.2, 1.0]; clearView(c, p, 'shoji'); return { p, l: [x - 1.0, y, 1.0], fov: 32, up: 0, sh: 16 }; }, fx: (c, P) => { const [x, y] = c.A.shoji.at(P); c.fx.ring(x, y, { r: .8, c: JP, dash: 5 }); c.fx.trail(c.A.shoji, 3.9, P, { c: JP, a: .8, w: .12 }); }, hud: (c, P) => c.hud.clock(P, { label: SINCE }) }),
  shot('run', { mb: 7, shutter: .5, look: c => { noRef(c); dim(c.film, .66, ['shoji']); }, cam: (c, P) => { const [x, y] = c.A.shoji.at(P), p = [x - lerp(4.2, 2.6, c.u), y - lerp(5.0, 5.4, c.u), .8]; clearView(c, p, 'shoji'); return { p, l: [x + .1, y, 1.0], fov: 34, up: 0, dof: [5.8, 1.4, 6], sh: 14 }; }, fx: (c, P) => { const [x, y] = c.A.shoji.at(P); blades(c, x - 1.6, y - 2.3, 9); },
    hud: (c, P) => { label(c, '昌子が 戻った距離', 420, 300, c.tt - .05, { size: 46 }); c.hud.num(String(Math.round(RUN(P))), 'm', 420, 500, { size: 220, align: 'center', c: JP, a: clamp((c.tt - .05) / .12) }); } }),
  shot('slide', { mb: 4, look: c => { hide(c, 'ref', 'yamaguchi', 'lukaku', 'hasebe'); dim(c.film, .55, ['shoji', 'chadli']); }, cam: c => mixCam({ p: [-49.0, -4.9, .42], l: [-42.2, -2.9, .95], fov: 40, up: 0, dof: [6.6, 1.8, 5], sh: 12 }, { p: [-48.1, -4.6, .48], l: [-42.1, -2.85, .9], fov: 38, up: 0, dof: [6.0, 1.8, 5], sh: 12 }, ease.io(c.u)),
    fx: (c, P) => { blades(c, -45.9, -3.9, 9); const k = sstep(.2, .6, c.tt); c.fx.link(c.A.shoji.at(13.12), c.A.chadli.at(13.12), { c: '#ffffff', w: .06, a: .95 * k, dash: .3, grow: k }); c.fx.ring(...c.A.chadli.at(P), { r: .8, c: RED, a: k }); },
    hud: c => { metre(c, 'shoji', 'chadli', 13.12, '2.5m', { t: c.t - at('l122') - .3, size: 120, c: '#ffffff', dy: 40 }); tagOf(c, 'chadli', 'シャドリ', { c: RED }); tagOf(c, 'shoji', '昌子', { c: JP }); } }),
  // once more, on his heels
  shot('again', { mb: 5, shutter: .5, look: noRef, cam: (c, P) => { const g = q => c.A.shoji.at(clamp(q, 3.6, 13.0)), a = g(P - .25), b = g(P + .25), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, k = sstep(12.4, 13.6, P); const cam = mixCam({ p: [x + 6.4, y - .6, 2.3], l: [x - 12, y * .55, .9], fov: 40, up: 0 }, { p: [-34.6, -.2, 1.9], l: [-52, -2.2, 1.1], fov: 38, up: 0 }, k); clearView(c, cam.p, 'shoji', .8); return cam; },
    fx: (c, P) => { net(c, P); ballFx(c, { len: .3 }); c.st.world.crowdU.uCheer.value.set(.1, sstep(13.7, 14, P)); const [x, y] = c.A.shoji.at(P); if (P < 12.8) c.fx.ring(x, y, { r: .75, c: JP, a: .8 }); }, hud: (c, P) => { c.hud.clock(Math.min(13.7, P), { label: P < 13.7 ? SINCE : 'ゴールまで', c: P >= 13.7 ? GOLD : undefined }); if (P < 6.4) tagOf(c, 'shoji', '昌子', { c: JP, t: c.tt - .2, a: 1 - sstep(6, 6.4, P) }); } }),
  shot('after', { play: t => 14.2 + t * .6, look: c => { hide(c, 'ref', 'yamaguchi', 'lukaku'); dim(c.film, lerp(1, .5, c.u), ['shoji']); }, cam: (c, P) => { const [x, y] = c.A.shoji.at(14); return { p: [x + 5.2 - .5 * c.u, y - 3.4, .95], l: [x - 1.4, y, .6], fov: 34, up: .04, sh: 14 }; }, fx: (c, P) => net(c, P) }),

  // ---- what if
  shot('if1', { grade: () => GREY, play: t => 4.2 + t * .1, look: c => { noRef(c); dim(c.film, .5, ['debruyne']); }, cam: (c, P) => { const f = az => fit([...pt(c.A, ['debruyne', 'yamaguchi', 'nagatomo', 'hasebe'], P), [-12, 0, 0]], az, 26, { fov: 42, box: [260, 380, 1660, 850] }); return mixCam(f(-66), f(-54), c.u); }, fx: c => { const z = sstep(.3, .8, c.tt); c.fx.zone(4, 0, { r: 8 * ease.back(z), c: '#ffffff', a: z }); c.fx.pillar(4, 0, { c: '#ffffff', h: 8, a: .6 * z }); }, hud: c => { maybe(c, .02, { size: 170, y: 250 }); c.hud.pin([4, 0, 0], 'あと1人', c.cam, { min: 1, size: 84, t: c.tt - .6 }); tagOf(c, 'debruyne', 'デブライネ', { c: '#ffffff', size: 34 }); } }),
  shot('if2', { grade: () => GREY, play: t => 8.9 + t * .03, look: c => { noRef(c); dim(c.film, .5, ['debruyne', 'yamaguchi']); }, cam: (c, P) => orbit([...mid(c.A, 'debruyne', 'yamaguchi', P), 1.0], lerp(-60, -82, c.u), 10, 10, { fov: 34, up: 0 }), fx: (c, P) => c.fx.link(c.A.debruyne.at(P), c.A.yamaguchi.at(P), { c: '#ffffff', w: .07, a: .9, dash: .4 }), hud: c => { maybe(c, .02, { size: 150, y: 230 }); word(c, '反則で止めていたら', X.if2 + .25, { x: 960, y: 405, size: 84, c: GOLD }); } }),

  // ---- afterwards
  shot('coach', { play: () => -1, cam: () => tv(-1), hud: c => { const k = c.t - ph('l124', 1); place(c, '試合の日のロストフ・アリーナ', (c.tt - .1) / .2); if (k > -.1) { c.hud.title([['「スーパーカウンターを受けるとは', 88]], 420, { t: k + .05 }); c.hud.title([['予測していなかった」', 116, GOLD]], 610, { t: c.t - ph('l124', 2) + .05 }); label(c, '西野朗 監督', 960, 800, k - .3, { size: 46, lv: 1 }); } } }),
  shot('knee', { mb: 4, play: t => Q0 + .1 + Math.min(t, 5), look: c => { only(c, 'shoji0'); c.st.ball.visible = false; }, cam: c => kneel(lerp(4.4, 3.3, ease.io(c.u)), lerp(.7, .36, c.u), 0, { up: .20, sx: -.5, fov: 36 }), fx: c => { kneelFx(c); for (const [h, w] of BLOWS) for (const q of w === 'B' ? ['R', 'L'] : [w]) c.fx.burst(...PD.fist(q), c.P - h, { v: .9 }); }, hud: c => label(c, '昌子 源', 1500, 330, c.tt - .3, { font: `800 84px ${MIN}`, c: JP, stroke: 13, lv: 1 }) }),
  shot('kawa', { play: () => 13, cam: () => tv(13), hud: c => c.hud.title([['「まだ10秒ある」', 116, GOLD]], 620, { x: 560, t: c.t - ph('l125', 4) + .05 }) }),
  shot('four', { play: () => 13, cam: () => tv(13), hud: c => { place(c, 'カタール　2022年11月', (c.tt - .05) / .15); const k = ph('l126', 1); [['ドイツに 2–1', k], ['スペインに 2–1', k + .75]].forEach(([s, t], i) => c.hud.title([[s, 116, i ? GOLD : '#ffffff']], 400 + i * 220, { t: c.t - t })); } }),
  shot('men', { play: () => 13, cam: () => tv(13) }),
  shot('last', { play: t => 14.3 + t * .2, look: c => { hide(c, 'ref', 'nagatomo'); dim(c.film, lerp(.5, .10, sstep(0, .7, c.tt)), ['lukaku']); c.A.lukaku.f.u.uDim.value = .9; glow(c.A.lukaku, .7); }, cam: (c, P) => { const [x, y] = c.A.lukaku.at(P); return orbit([x, y, 1.05], lerp(20, -6, c.u), 7, lerp(8.4, 7.2, ease.out(c.u)), { fov: 32, up: 0, side: .42, sh: 14 }); }, fx: (c, P) => { const [x, y] = c.A.lukaku.at(P); c.fx.ring(x, y, { r: .95, c: GOLD, dash: 5 }); c.fx.pillar(x, y, { c: GOLD, h: 7, a: .7 }); net(c, P); },
    hud: c => { c.hud.title([['ボールの外側に', 104]], 440, { x: 660, t: c.t - at('l128') + .05 }); c.hud.title([['もう一人の主役がいる', 104, GOLD]], 650, { x: 660, t: c.t - ph('l128', 1) + .05 }); } }),
  shot('outro', { play: () => 13, cam: () => tv(13), hud: c => { c.hud.title([['あなたなら、', 84]], 330, { x: 560, t: c.tt - .2 }); c.hud.title([['どこで止めますか？', 100, GOLD]], 500, { x: 560, t: c.tt - .5 }); } }),
];

// ---------------------------------------------------------------- play clock
const inv = clocks(shots, {
  [X.whole]: [[X.whole, -.4], [X.goal, 11.7]], [X.goal]: [[X.goal, 11.7], [X.joy, 14.2]], [X.rewind]: [[X.rewind, 13.7], [X.forks, 0]],
  [X.c1]: [[X.c1, 1.7], [X.c1 + 1.75, 1.885], [X.c1 + 2.2, 1.935], [X.seven, 3.0]], [X.seven]: [[X.seven, 1.95], [X.three, 2.10]], [X.three]: [[X.three, 2.3], [X.roll, 2.5]], [X.roll]: [[X.roll, 2.7], [ph('l108', 1) - .1, 4.1], [X.c2, 6.0]],
  [X.c2]: [[X.c2, 6.0], [X.m38, 7.7]], [X.m38]: [[X.m38, 4.86], [X.five - .35, 9.3], [X.five, 9.36]], [X.five]: [[X.five, 8.1], [X.wait, 8.2]], [X.wait]: [[X.wait, 7.7], [X.foul, 9.25]],
  [X.c3]: [[X.c3, 7.6], [X.c3 + 2.1, 7.62], [ph('l113', 3), 9.7], [X.pull, 9.72]], [X.pull]: [[X.pull, 8.0], [X.free, 9.66]], [X.gap]: [[X.gap, 9.7], [X.gap + .9, 9.8], [ph('l116', 2), 11.64], [X.c4, 11.66]],
  [X.c4]: [[X.c4, 11.3], [X.c4 + 1.3, 11.4], [X.c4 + 2.0, 11.66], [X.dummy, 12.3]], [X.dummy]: [[X.dummy, 12.32], [X.blind, 12.74]], [X.blind]: [[X.blind, 12.3], [X.gen, 12.52]],
  [X.gen]: [[X.gen, 5.2], [X.run, 9.2]], [X.run]: [[X.run, 9.4], [X.slide, 12.92]], [X.slide]: [[X.slide, 13.02], [X.slide + .7, 13.118], [X.again, 13.14]], [X.again]: [[X.again, 4.1], [X.after, 14.2]],
});

// ---------------------------------------------------------------- the real pictures
const LK = [712, 78], real = (max, fps) => t => Math.floor(Math.min(t, max) * fps + .01) / fps;
const PHOTOS = [
  [0, X.russia, 'shoji', { at: [1390, 560], k: .80, name: 0, shade: { luka: .62 }, dim: .42, sat: .55, tone: .62, push: .06, slam: .03, flash: 0, fade: { luka: 40 }, rim: { luka: 150 }, top: .5, hud: 1 }],
  [X.russia, X.two, 'w_walk', { push: .03, slam: .03, flash: .35, hud: 1 }],
  [X.two, X.level, 'w_shib', { push: .03, slam: .03, flash: .35, hud: 1, gain: .8 }],
  [X.level, X.level + 1.9, 'w_bru2', { push: .03, slam: .03, flash: .35, hud: 1, sat: .9, gain: .8 }],
  [X.joy, X.rewind, 'w_bru', { push: .02, slam: .05, flash: .35, hud: 1, sat: 1.1, con: 1.15 }],
  [X.c1, X.c1 + 2.2, 'w_cou', { scan: .45, time: real(1.02, 25), name: 0, push: 0, slam: .03, flash: .35, sat: .8, gain: t => .92 - .30 * (1 - sstep(.9, 1.3, t)) * 0, hud: 1 }],
  [X.roll, X.roll + 1.1, 'w_cou2', { time: real(.88, 25), push: .02, slam: .03, flash: .3, sat: .8 }],
  [ph('l108', 1) - .05, ph('l108', 1) + 1.25, 'debruyne', { name: 'デブライネ', at: [1240, 430], k: .92, hor: 1, nz: 150, nx: 520, ny: 560, flash: .5 }],
  [X.c3 + 1.28, X.c3 + 2.62, 'w_luk', { name: 'ルカク', en: 'LUKAKU', c: GOLD, time: real(1.34, 25), hor: 1, nz: 190, nx: 1420, ny: 560, push: .03, slam: .04, flash: .45, gain: .95 }],
  [X.pull, X.pull + .95, 'nagatomo', { at: [1240, 450], k: .84, hor: 1, nz: 180, nx: 520, ny: 560, flash: .5 }],
  [ph('l115', 0) + 1.15, ph('l115', 1) - .05, 'w_meu', { name: 'ムニエ', en: 'MEUNIER', time: real(1.7, 25), hor: 1, nz: 190, nx: 1420, ny: 560, push: .03, slam: .04, flash: .45 }],
  [ph('l117', 2) - .02, ph('l117', 2) + 1.0, 'hasebe', { at: [1200, 420], k: .74, hor: 1, nz: 170, nx: 480, ny: 560, flash: .5 }],
  [X.dummy, X.dummy + 1.0, 'w_luk2', { name: 0, scan: .3, time: t => .45 + Math.floor(t * 25 + .01) / 25, push: .03, slam: .04, flash: .35, gain: .9 }],
  [ph('l119', 1) + .3, ph('l119', 1) + 1.75, 'w_cha', { name: 'シャドリ', en: 'CHADLI', scan: .35, time: t => .5 + Math.floor(t * 25 + .01) / 25, hor: 1, nz: 150, nx: 390, ny: 560, push: .03, slam: .04, flash: .45 }],
  [X.mint, X.mquo, 'w_mei', { time: t => Math.floor(Math.min(t * .72, 2.86) * 25 + .01) / 25, push: .05, slam: .03, flash: .3, hud: 1 }],
  [X.mquo, X.gen, 'w_meq', { push: .03, slam: .0, flash: 0, hud: 1 }],
  [ph('l120', 2) - .1, X.run, 'shoji', { at: [1270, 520], k: .82, hor: 1, nz: 210, nx: 500, ny: 590, shade: { luka: .66 }, fade: { luka: 46 }, rim: { luka: 150 }, push: .04, slam: .06, flash: .5 }],
  [X.after + .5, X.if1, 'w_bru3', { push: .03, slam: .04, flash: .3, hud: 1, sat: 1.05 }],
  [ph('l124', 1) - .1, X.knee, 'w_sun', { push: .04, slam: 0, flash: 0, hud: 1, time: t => .05 + t * .8, gain: .8 }],
  [X.coach, ph('l124', 1) - .1, 'w_out', { push: .03, slam: .03, flash: .35, hud: 1, speed: .46, time: t => .05 + t * .46, gain: .62 }],
  [X.kawa, X.four, 'kawashima', { at: [1360, 430], k: .84, name: 0, flash: .5, hud: 1 }],
  [X.four + 1.95, X.men, 'w_doha2', { time: t => Math.min(t * .92, 2.4), push: .04, slam: .05, flash: .4, hud: 1, gain: .75 }],
  [X.four, X.four + 1.95, 'w_doha', { time: t => Math.min(t * .75, 1.45), push: .04, slam: .05, flash: .4, hud: 1, gain: .75 }],
  [X.men, X.last, 'shoji', { face: LK, name: 0, push: .02, slam: .05, fade: { luka: 46 }, rim: { luka: 150 }, depth: { bg: .7, ball: 1.08, main: 1.02, luka: .98 }, dim: .34, flash: .4, k: .86,
    look: t => { const q = ease.io5((t - 1.9) / 1.2); return [lerp(LK[0], BALL[0], q), lerp(LK[1], BALL[1] - 190, q)]; }, at: t => { const q = ease.io5((t - 1.9) / 1.2); return [lerp(1200, 1000, q), lerp(420, 560, q)]; }, shade: t => { const q = ease.io((t - 2.1) / .8); return { luka: lerp(0, .78, q), main: lerp(.84, 0, q), ball: lerp(.6, 0, q) }; } }],
  [X.outro, X.end + .1, 'shoji', { at: [1390, 560], k: .80, name: 0, shade: { luka: .62 }, dim: .42, sat: .55, tone: .62, push: .05, slam: .03, flash: .3, fade: { luka: 40 }, rim: { luka: 150 }, top: .5, hud: 1 }],
];

// ---------------------------------------------------------------- sound
const kick = inv(X.whole, 0), cat = inv(X.whole, 1.86), thr = inv(X.whole, 3.92), pas = inv(X.whole, 9.3), crs = inv(X.whole, 11.65), sho = inv(X.goal, 13.12), GO1 = inv(X.goal, 13.7), pas2 = inv(X.again, 9.3), crs2 = inv(X.again, 11.65), sho2 = inv(X.again, 13.12), GO2 = inv(X.again, 13.7);
const hitGoal = (s, g) => [[s, 'kick', 3, { wet: -5 }], [s + .04, 'sand', -11], [g + .09, 'net', 1, { wet: -7 }], [g, 'sub2', -4, { fo: .8 }], [g + .05, 'cheer_l', -1, { fo: .8, len: 3.4, hp: 160 }], [g + .25, 'groan1', -8]];
const quiet = [[X.whole, X.goal], [X.goal, X.joy], [X.again, X.after]];
const sound = {
  music: { f: 'v1L.wav', at: 0, duck: 6, g: [[0, -2], [X.watch, -3], [X.whole - .4, -8], [X.whole, -60], [X.joy, -60], [X.rewind, -5], [X.mint, -5], [X.mquo - .3, -10], [X.mquo, -17], [X.gen - .2, -17], [X.gen, -4], [X.slide, -4], [X.again - .4, -8], [X.again, -60], [X.after, -60], [X.if1, -4], [X.last, -1], [X.end, 0]] },
  amb: [[0, -12], [X.level - .1, -12], [X.level + .3, -2], [X.watch, -8], [X.whole - .1, -4], [X.whole, 3], [GO1, 4], [GO1 + .3, 6], [X.rewind, -8], [X.forks, -16], [X.c1 + 2, -9], [X.c2, -9], [X.foul - .05, -8], [X.foul + .1, -18], [X.c3, -9], [X.mint - .1, -9], [X.mint, -26], [X.gen - .1, -26], [X.gen, -8], [X.again - .1, -8], [X.again, 3], [GO2, 4], [GO2 + .3, 5], [X.after, 2], [X.if1, -18], [X.coach, -16], [X.outro, -14], [X.end, -20]],
  mute: [[0, .8], [X.level, 0], [X.watch, .7], [X.whole - .05, .7], [X.whole, 0], [X.rewind, 0], [X.rewind + .2, 1], [X.c1 + 2, .5], [X.again - .05, .6], [X.again, 0], [X.after, .2], [X.if1, 1], [X.end, 1]],
  sfx: [
    [.02, 'sub', -6], [.05, 'reveal', -7], [1.2, 'gold', -12], ...[X.russia, X.two, X.joy, X.coach, X.four].map(t => [t - .04, 'swipe', -12, { peak: 1, rate: .9 }]), [ph('l101', 2), 'pop2', -9], [X.level + 1.9, 'sub', -9], [X.level + 1.95, 'pop', -9], [X.watch, 'stop', -5], [at('l103') + .55, 'tom', -5, { wet: -8 }], [at('l103') + .55, 'gold', -10], [X.watch + .4, 'heart2', -10, { len: 3.2, fo: .5, lp: 300 }],
    [kick, 'kick', 0, { wet: -7 }], [cat, 'tom', -9, { rate: 1.2, lp: 1200 }], [cat + .05, 'gasp', -12], [thr, 'cloth', -9], [pas, 'kick', -4, { wet: -8 }], [crs, 'kick', -2, { wet: -7 }], [crs + .1, 'gasp', -9], ...hitGoal(sho, GO1),
    [X.mquo, 'meunier_q', 3],
    [X.rewind, 'tape1', -6, { len: 1.3, fo: .3 }], [X.rewind + .05, 'swipe', -8, { rate: .7 }], [X.forks, 'stop', -4], [X.forks + .1, 'air', -11, { peak: 1 }], ...count(4, i => [ph('l104', 2) + i * .3, 'pop2', -6, { rate: 1 + i * .08 }]), [ph('l104', 2), 'sub', -8],
    ...['c1', 'c2', 'c3', 'c4'].flatMap(k => [[X[k], 'tom', -3, { rate: .8, wet: -8 }], [X[k], 'sub', -5], [X[k] + .95, 'air', -12, { peak: 1 }]]),
    [X.c1 + .94, 'tom', -7, { rate: 1.1, lp: 1400 }], [X.c1 + .96, 'cloth', -9], [X.c1 + 1.74, 'scan', -5], ...count(7, i => [ph('l106', 1) - .35 + i * .15, 'pop', -9, { rate: 1 + i * .05 }]), ...count(3, i => [ph('l107', 1) + i * .16, 'pop2', -8, { rate: .9 - i * .05 }]), [inv(X.roll, 3.92), 'cloth', -8, { rate: .8 }],
    ...PH(), ...steps(X.c2 + 1.2, X.m38 - .1, 8, -13), ...steps(X.m38 + .1, X.five - .3, 17, -11), [X.five - .35, 'kick', -7, { wet: -8 }], [X.five + .45, 'metal', -9, { rate: .8 }], [X.five + 1.5, 'tom', -6, { wet: -8 }], [X.wait, 'swipe', -9, { peak: 1, rate: .8 }], [X.wait + .1, 'heart', -10, { len: 2.7, fo: .3, lp: 260 }], [X.foul, 'stop', -2], [X.foul + .1, 'tom', -7, { rate: .7, wet: -8 }],
    ...steps(X.c3 + 2.2, X.pull - .6, 9, -12), [ph('l113', 3), 'pop2', -7], [X.free, 'swipe', -8, { peak: 1, rate: .8 }], [X.free + .9, 'air', -10, { peak: 1 }], [X.free + 2.6, 'air', -9, { peak: 1 }], [ph('l115', 1) + .4, 'pop2', -7], ...steps(X.gap + 1, ph('l116', 2), 9, -10), [ph('l116', 2) + .1, 'sub', -5], [ph('l116', 2) + .1, 'tom', -8, { wet: -8 }],
    [inv(X.c4, 11.65), 'kick', -3, { wet: -8 }], [X.dummy, 'stop', -4], [ph('l118', 1), 'tom', -5, { wet: -7 }], [ph('l118', 1), 'gold', -10], [X.blind + .1, 'heart', -9, { len: 2, fo: .3, lp: 260 }], [ph('l119', 1), 'arena', -6, { peak: 1, wet: -10 }], [ph('l119', 1), 'sub', -5],
    ...steps(X.gen + .1, ph('l120', 2) - .2, 15, -11, { rate: .85 }), ...steps(X.run + .1, X.slide - .1, 18, -9, { rate: .85 }), [X.slide - .25, 'sand', -5, { rate: .6 }], [X.slide, 'stop', -1], [at('l122') + .3, 'pop2', -7], [X.slide + .7, 'kick', -10, { rate: .55, lp: 1200 }],
    ...steps(X.again + .1, sho2 - .5, 34, -10, { rate: .88 }), [pas2, 'kick', -9, { wet: -7 }], [crs2, 'kick', -6, { wet: -7 }], [crs2 + .1, 'gasp', -11], [sho2 - .3, 'sand', -5, { rate: .8 }], ...hitGoal(sho2, GO2),
    [X.if1, 'swipe', -6, { peak: 1, rate: .7 }], [X.if1 + .03, 'tom', -7, { rate: .7, wet: -8 }], [X.if2, 'swipe', -7, { peak: 1, rate: .7 }], [X.if2 + .04, 'tom', -8, { rate: .7, wet: -8 }], [ph('l124', 1), 'heart2', -11, { len: 2.4, fo: .4, lp: 300 }],
    ...BLOWS.map(([h], i) => [X.knee + h - Q0 - .1, 'tom', -8 + i, { rate: .72, wet: -9 }]), [ph('l125', 4), 'gold', -8], [ph('l125', 4), 'sub', -8], [ph('l126', 1), 'pop2', -8], [ph('l126', 1) + .75, 'gold', -8], [X.four + .1, 'cheer_m', -10, { len: 3.8, fi: .3, fo: 1 }], [X.last, 'air', -12, { peak: 1 }], [ph('l128', 1), 'gold', -5], [ph('l128', 1), 'sub', -8], [X.outro + .5, 'sub', -9],
  ],
};
function PH() { return PHOTOS.filter(p => ['debruyne', 'nagatomo', 'meunier', 'hasebe', 'kawashima'].includes(p[2]) || (p[2] === 'shoji' && p[0] > 1)).flatMap(([t]) => [[t - .02, 'shutter', -6], [t, 'sub', -11]]); }

export default { ...base, name: 'rostov_full', TL, sound, whips: [[X.rewind, 1, 1], [X.c2, -1, .8], [X.c3, 1, .8], [X.if1, 1, 1]], shots, photos: PHOTOS,
  over: c => { const t = c.t, h = c.hud; if (t < X.russia) { h.title([['ロストフの', 124, '#ffffff', 8]], 330, { x: 600, t: 9 }); h.title([['14秒', 300, GOLD]], 620, { x: 600, t: 9 }); h.title([['なぜ、止められなかった？', 74]], 850, { x: 600, t: 9, ez: 40 }); } h.bug(1);
    for (const [k, n, s, e] of PARTS) if (t >= X[k] && t < X[e]) chap(c, n, s, X[k]); captions(c, TL, ['l128', 'l124#1', 'l125#2']); } };
