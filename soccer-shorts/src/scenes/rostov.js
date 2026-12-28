// 2 July 2018, Belgium 3-2 Japan: corner kick -> goal in about 14 seconds.  Play clock 0 = the corner kick.
import tracks from '../../data/rostov.json';
import { J18, BEL, REF, GK, HAIR, sk } from './kits.js';
import { Ball, still, roll, fly, free, carry, toe, jointAt } from '../engine/ball.js';
import { reach, turn, W3, POSES, keyed } from '../engine/player.js';
import { mixCam, orbit, fit } from '../engine/film.js';
import { COL } from '../engine/hud.js';
import { clamp, lerp, sstep, ease, keys, pulse } from '../engine/util.js';
import { dense, nudge } from '../engine/track.js';
import { separate } from '../engine/separate.js';
import { plan, timeline, captions, dim, glow, shade, pop, headOf, camKeys, camPath, dive, ballFx, GOLD } from './common.js';
import { pound, clocks, all, hide, only, clearView, mid, link, metre, word, label, maybe, steps, GREY, MIN, count } from './helpers.js';

let T = { ...tracks };
T.honda = dense([[-2.4, 51.2, 38.4], [-1.4, 51.4, 37.4], [-.7, 51.8, 36.2], [-.3, 52.0, 35.2], [0, 52.05, 34.55], [.4, 51.9, 33.9], [1.1, 51.4, 32.9], [2.1, 49.8, 32.2], [4.1, 41, 30], [5.1, 35.6, 28.6], [6.1, 29.8, 26], [7.1, 23.3, 23.5], [9, 10, 18], [16.5, -14, 12]], -1, 16.5);
T.lukaku = nudge(T.lukaku, [[12.3, -39.7, .3, .4], [12.62, -41.15, .95, .4]]); T.hasebe = nudge(T.hasebe, [[12.3, -40.5, -.35, .4], [12.62, -41.95, .25, .4]]);
T = separate(T, Object.keys(T).filter(k => k !== 'BALL'), .72, { heavy: ['lukaku', 'debruyne', 'meunier', 'chadli', 'hasebe'] });
const bt = tracks.BALL; const rawBall = t => { const i = clamp((t - bt.t0) / bt.dt, 0, bt.x.length - 1) | 0; return [bt.x[i], bt.y[i]]; };
const C = (key, fig, kit, team, label, o, x) => ({ key, fig, kit, team, label, o, ...x });
// after the final whistle: Shoji on his knees, beating the turf.  Play time 100 = first picture of the film
const Q0 = 100, Q1 = Q0 + .16, BLOWS = [[Q0 + .26, 'R'], [Q0 + .98, 'R'], [Q0 + 1.72, 'B']]; const PD = pound(-3.2, 2.4, 2.05, BLOWS, Q0 + 6);
const cast = [
  C('courtois', 'gk_eur', GK(1, '#b9d6c3', HAIR.db), 'B', 'クルトワ', { acts: [] }), C('debruyne', 'eur_std', BEL(7, HAIR.gi), 'B', 'デブライネ', { acts: [{ clip: 'kick2', c: 2.92, at: 9.3, before: .16, after: .2, in: .16, out: .24 }] }),
  C('meunier', 'eur_tall', BEL(15, HAIR.db, { beard: .6 }), 'B', 'ムニエ', { acts: [{ clip: 'kick2', c: 2.92, at: 11.65, before: .2, after: .25, in: .18, out: .3 }] }), C('lukaku', 'afr_big', BEL(9, HAIR.bk, { skin: sk.dk2, beard: .3 }), 'B', 'ルカク', {}),
  C('chadli', 'eur_std', BEL(22, HAIR.bk, { skin: sk.na, beard: .35 }), 'B', 'シャドリ', { acts: [{ clip: 'kick2', c: 2.92, at: 13.12, before: .2, after: .3, in: .16, out: .4, mirror: true }] }), C('hazard', 'eur_std', BEL(10, HAIR.db, { beard: .5 }), 'B', 'アザール', {}),
  C('alder', 'eur_tall', BEL(2, HAIR.lb), 'B'), C('kompany', 'afr_std', BEL(4, '#3b2619', { skin: sk.dk2 }), 'B'), C('fellaini', 'afro_big', BEL(8, HAIR.br, { skin: sk.eu2 }), 'B'), C('witsel', 'afro_big', BEL(6, HAIR.db, { skin: sk.br }), 'B'), C('vertonghen', 'eur_mop', BEL(5, HAIR.br), 'B'),
  C('kawashima', 'gk_jpn', GK(1, '#c7ccd8', HAIR.bk, { skin: sk.jp }), 'J', '川島', { acts: [{ at: 13.36, before: .12, after: 1.6, in: .16, out: .6, roll: s => 1.12 * sstep(-.1, .42, s), y: s => .34 * Math.max(0, 1 - ((s - .16) / .28) ** 2), pose: (p, s, w) => { turn(p, 'RightArm', 0, 0, 1.9 * w); turn(p, 'LeftArm', 0, 0, -1.0 * w); turn(p, 'RightUpLeg', -.55 * w); turn(p, 'RightLeg', .8 * w); turn(p, 'LeftUpLeg', .15 * w); } }] }), C('nagatomo', 'jpn_small', J18(5, '#cfa95a'), 'J', '長友'), C('yamaguchi', 'jpn_std', J18(16), 'J', '山口'), C('hasebe', 'jpn_std', J18(17, HAIR.db), 'J', '長谷部'),
  C('shoji', 'jpn_tall', J18(3), 'J', '昌子', { acts: [keyed([[12.92, POSES.slide('Left')], [14.1, POSES.slide('Left')], [14.7, POSES.sit('Left')], [17, POSES.sit('Left')]], { in: .22, out: .4 })] }), C('yoshida', 'jpn_tall', J18(22, HAIR.db), 'J'), C('kagawa', 'jpn_small', J18(10), 'J'), C('inui', 'jpn_small', J18(14, HAIR.br), 'J'), C('honda', 'jpn_std', J18(4, HAIR.lb), 'J', '本田', { acts: [{ clip: 'kick2', c: 2.92, at: 0, before: .55, after: .5, in: .25, out: .4, mirror: true }] }), C('sakai', 'jpn_std', J18(19, HAIR.bk, { beard: .4 }), 'J'), C('osako', 'jpn_std', J18(15), 'J'),
  C('ref', 'eur_std', REF('#e9d52c'), 'R'),
  // what if ...: the same two men, making the other choice
  C('nagatomo_b', 'jpn_small', J18(5, '#cfa95a'), 'J', '長友', {}, { track: dense([[7.0, -9.1, 13.4], [7.6, -12.2, 12.8], [8.5, -17.2, 13.8], [9.3, -20.9, 14.5], [9.7, -22.7, 14.7], [10.5, -27.8, 13.9], [11.3, -33.0, 13.0], [12, -37, 12.5]], 7, 12), off: true }),
  C('hasebe_b', 'jpn_std', J18(17, HAIR.db), 'J', '長谷部', {}, { track: dense([[10.5, -28.1, -7.6], [11.3, -33.3, -6.0], [11.65, -35.7, -5.3], [12.0, -38.0, -4.7], [12.3, -39.5, -4.2], [12.6, -40.9, -3.9], [12.9, -42.0, -3.6], [13.3, -43.2, -3.2]], 10.5, 13.3), off: true }),
  C('shoji0', 'jpn_tall_fist', J18(3), 'J', '昌子', { acts: [PD.act], yaw: PD.yaw, lookW: 0 }, { track: PD.track, off: true }),
];

// ---------------------------------------------------------------- ball
const H = { t0: 1.86, t1: 3.92 }; // Courtois: catch, release
function holdPoint(a, t) { const [x, y] = a.at(t), w = a.s(a.dyaw, t), f = [Math.sin(w), -Math.cos(w)], r = [f[1], -f[0]]; const k = keys([[H.t0, [.34, 0, 2.28]], [H.t0 + .42, [.36, .02, 1.22]], [3.25, [.36, .04, 1.18]], [3.55, [-.10, .42, .78]], [3.74, [.15, .40, .42]], [H.t1, [.95, .22, .17]]], t); return [x + f[0] * k[0] + r[0] * k[1], y + f[1] * k[0] + r[1] * k[1], k[2]]; }
function makeBall(A) {
  const S = [], P0 = toe(A.honda, 'Left', 0, { fw: .10 }); const corner = [P0[0], P0[1], .11]; S.push(still(-3, 0, corner)); const c0 = holdPoint(A.courtois, H.t0); S.push(fly(0, H.t0, corner, c0, { spin: 7, curl: -1.6 })); S.push(free(H.t0, H.t1, t => holdPoint(A.courtois, t), { spin: 0 })); const rel = holdPoint(A.courtois, H.t1);
  let t1 = 4.86; const d = A.debruyne; const probe = carry(d, 4.80, 9.3, [0, 0, .11], { tail: .34 }); t1 = probe.touches[0]; const a = toe(d, 'Right', t1); S.push(roll(H.t1, t1, [rel[0], rel[1], .12], a, .22, { hop: .10, hops: 3 })); const c = carry(d, t1 + .001, 9.3, a, { tail: .34 }); S.push(...c.segs); const pa = toe(d, 'Right', 9.3); S.push(roll(c.t, 9.3, c.end, pa, .4)); const m = toe(A.meunier, 'Right', 11.65); S.push(roll(9.3, 11.65, pa, m, .34, { curl: .7 }));
  const sh = toe(A.chadli, 'Left', 13.12); S.push(roll(11.65, 13.12, m, sh, .30)); const g = [-52.6, -2.0, .42], n = [-54.25, -1.95, .5]; S.push(roll(13.12, 13.70, sh, g, .06)); S.push(roll(13.70, 13.80, g, n, .5)); S.push(free(13.80, 20, t => { const s = t - 13.8, k = 1 - Math.exp(-s * 3.2); return [n[0] + .85 * k, n[1] + .22 * k, Math.max(.11, .5 - 4.9 * s * s)]; }));
  const B = new Ball(S); B.touch = c.touches; B.goal = 13.70; B.dummy = 12.6; return B;
}

function setup(film) {
  const A = film.A; PD.hands(A.shoji0); const k = A.courtois; const B = film.ball; // hands on the ball, then the bowling action
  k.acts.push({ at: H.t0, before: .16, after: .02, in: .22, out: .20, y: s => Math.max(0, .34 * (1 - (s / .26) ** 2)), pose: (p, s, w) => { turn(p, 'LeftArm', 0, 0, .9 * w); turn(p, 'RightArm', 0, 0, -.9 * w); } }, { at: 3.74, before: .14, after: .22, in: .22, out: .35, pose: (p, s, w) => { turn(p, 'LowerBack', .42 * w); turn(p, 'Spine', .30 * w); turn(p, 'LeftUpLeg', -.75 * w); turn(p, 'LeftLeg', .95 * w); turn(p, 'RightUpLeg', .30 * w); turn(p, 'RightLeg', .62 * w); p.root.y -= .20 * w; } });
  k.ik = [(rig, t) => { const w = Math.min(sstep(H.t0 - .34, H.t0 - .06, t), 1 - sstep(H.t1 - .02, H.t1 + .22, t)); if (w <= 0) return; const b = W3(...B.pos(t)), y = k.yaw, s = [Math.cos(y), -Math.sin(y)]; const one = sstep(3.36, 3.52, t); const L = b.clone(), R = b.clone(); L.x += s[0] * .125; L.z += s[1] * .125; R.x -= s[0] * .125 * (1 - one); R.z -= s[1] * .125 * (1 - one); if (one > 0) R.y -= .02 * one; reach(rig, 'LeftHand', L, w * (1 - one)); reach(rig, 'RightHand', R, w); }];
}

// ---------------------------------------------------------------- cuts and voice
const { X, TL, shot } = plan([
  ['face', .87, ['l00', .36]], ['open', 2.48], ['who', 3.78, ['l01', .14]], ['card', 1.8, ['r01', .06]], ['corner', 1.9], ['keeper', 2.25, ['l04', .14]],
  ['five', 2.65, ['r02', .26]], ['hero', 2.0, ['r03', .36]], ['run', 2.45, ['r04', .06]], ['pull', 1.95, ['r05', .14]], ['free', 2.6, ['r06', .32]],
  ['gap', 3.1, ['r07', .02]], ['cross', 2.3, ['r08', .06]], ['blind', 2.0, ['r09', .14]], ['dummy', 1.6, ['l13', .18]],
  ['if1', 3.85, ['r10', .08]], ['if2', 2.55, ['r11', .06]], ['moved', 2.02, ['l15', .05]],
  ['shoji', 2.2, ['r12', .1]], ['slide', 2.8], ['real', 2.45], ['net', 2.15], ['last', 2.75, ['l16', .1]], ['more', 2.3, ['r13', .1]],
]);
const { at, end, ph } = timeline(TL);

// ---------------------------------------------------------------- shots
const RED = COL.red, JP = COL.jpn, ATT = ['debruyne', 'lukaku', 'meunier', 'chadli', 'hazard'], DEF = ['nagatomo', 'yamaguchi', 'hasebe'];
const blades = (c, x, y, s = 12) => { const b = c.st.world.blades; b.visible = true; b.material.uniforms.uFocus.value.set(x, -y); b.material.uniforms.uSize.value = s; };
const net = (c, P) => { const s = P - 13.79; if (s > 0) { const u = c.st.world.nets[0].mat.uniforms; u.uHit.value.set(-54.3, .55, 1.95); u.uAmp.value = .55 * Math.exp(-s * 2.6) * Math.cos(s * 9) + .10; } };
const WIDE = (A, P, az = -74, el = 27) => fit(all(A, [...ATT, ...DEF], P, 2.6), az, el, { fov: 44, box: [90, 440, 990, 1215] });
const touches = (c, k, x, y = 330) => { if (k <= 0) return; label(c, 'ボールタッチ', x, y, k, { size: 46, c: '#dfe7f5' }); c.hud.num('0', '回', x, y + 182, { size: 190, align: 'center', c: GOLD, a: clamp(k / .13) }); };
const noRef = c => hide(c, 'ref');
const SINCE = 'コーナーキックから', STOP = { label: '時間を止めて見る', c: '#b9c8e6' };
// metres Shoji has run since the keeper let go of the ball
const RUN = (() => { const S = T.shoji, D = []; let d = 0; for (let t = 3.9; t < 14; t += S.dt) { const i = Math.round((t - S.t0) / S.dt); d += Math.hypot(S.x[i + 1] - S.x[i], S.y[i + 1] - S.y[i]); D.push([t, d]); } return P => keys(D.map(([t, v]) => [t, v]), P); })();
// the man on his knees, seen from the grass: d = distance, z = height of the camera, k = shake
const K0 = [-3.2, 2.4], KF = [Math.sin(2.05), -Math.cos(2.05)];
const kneel = (d, z, k = 0, o = {}) => ({ p: [K0[0] + KF[0] * d + KF[1] * .42, K0[1] + KF[1] * d - KF[0] * .42, z + .022 * k], l: [K0[0] + KF[0] * .55 - KF[1] * (o.sx || 0), K0[1] + KF[1] * .55 + KF[0] * (o.sx || 0), (o.lz ?? .62) + .03 * k], fov: 44, up: -.16, dof: [d - .75, 1.3, 7], sh: 12, roll: -.02 + .006 * k, ...o });
const kneelFx = c => blades(c, K0[0] + KF[0] * 1.6, K0[1] + KF[1] * 1.6, 9);
// the last two seconds in one flight: behind the runners, past the man who lets it go, behind Shoji, into the net
const FLY = [[11.7, { p: [-27.6, 2.6, 2.1], l: [-38.4, .6, 1.0], fov: 47, up: .06 }], [12.3, { p: [-31.0, 1.9, 1.95], l: [-41.2, -.4, .95], fov: 46, up: .07 }], [12.7, { p: [-33.4, .8, 1.8], l: [-43.2, -1.6, .95], fov: 46, up: .08 }], [13.12, { p: [-36.0, -.5, 1.65], l: [-44.9, -3.0, .95], fov: 46, up: .08 }], [13.95, { p: [-40.6, -2.6, 1.6], l: [-52.6, -2.0, 1.05], fov: 46, up: .08 }]];

const shots = [
  // the first picture: after the whistle
  shot('face', { play: () => Q1, cam: () => kneel(3.0, .30, 0), look: c => only(c, 'shoji0') }),      // a photo covers it
  shot('open', { mb: t => (BLOWS.some(([b]) => { const q = t + Q1 - b; return q > -.2 && q < .05; }) ? 15 : 5), shutter: .46, play: t => Q1 + t, look: c => { only(c, 'shoji0'); c.st.ball.visible = false; },
    cam: c => { const k = BLOWS.reduce((m, [h]) => { const q = c.tt + Q1 - h; return q > 0 ? m + Math.exp(-q * 9) * Math.sin(q * 62) : m; }, 0); const T = c.tt + Q1 - Q0, q = sstep(1.0, 2.6, T); return kneel(keys([[0, 3.0], [1.1, 2.76], [3.4, 2.62]], T), .30, k, { sx: .13 * sstep(.1, .9, T) + .10 * q, lz: lerp(.62, .50, q) }); },
    fx: c => { kneelFx(c); for (const [h, w] of BLOWS) for (const q of w === 'B' ? ['R', 'L'] : [w]) c.fx.burst(...PD.fist(q), c.tt + Q1 - h, { v: w === 'B' ? 1.1 : .9 }); } }),
  // who?  a dark figure with a gold edge
  shot('who', { play: t => 12.50 + t * .022, look: c => { hide(c, 'yamaguchi', 'ref'); dim(c.film, .34, ['lukaku']); shade(c.A.lukaku, .93, '#05070d'); glow(c.A.lukaku, 1.0); }, cam: c => orbit([-41.2, .55, 1.12], lerp(84, 34, ease.io(c.u)), 7, 7.6, { fov: 40, up: .28, sh: 14 }),
    fx: c => { const [x, y] = c.A.lukaku.at(c.P); c.fx.ring(x, y, { r: .8, c: GOLD, a: 1, dash: 5 }); c.fx.pillar(x, y, { c: GOLD, h: 6, a: .55 }); ballFx(c, { len: .3 }); },
    hud: c => { c.hud.tag(headOf(c.A.lukaku), '？', c.cam, { c: GOLD, size: 84, big: 1, up: 60, t: c.tt - .25 }); touches(c, c.t - ph('l01', 1), 225); } }),
  shot('card', { play: t => -1 + t * .04, cam: c => mixCam({ p: [-14, -48, 31], l: [26, 8, 5], fov: 54, up: .06 }, { p: [22, -33, 17], l: [46, 9.6, 1.6], fov: 47, up: .10 }, ease.out(c.u)), fx: c => { c.st.world.crowdU.uCheer.value.set(.55, .35); },
    hud: c => c.hud.score({ a: clamp((c.tt - .08) / .2) * (1 - sstep(X.corner - .12, X.corner, c.t)), y: 520, top: '2018年7月2日　ロストフ・ナ・ドヌー', l: 'ベルギー', r: '日本', s: '2 – 2', lc: '#c22630', rc: '#3f63d8', sub: '後半ロスタイム' }) }),
  shot('corner', { cam: (c, P) => ({ ...camKeys([[-1.0, { p: [55.7, 38.3, .95], l: [52.05, 36.15, 1.14], fov: 42, up: .16 }], [-.05, { p: [55.5, 37.9, 1.05], l: [52.25, 34.05, 1.02], fov: 43, up: .18 }], [.55, { p: [55.2, 38.2, 1.45], l: [49.7, 22, 2.2], fov: 48, up: .16 }, ease.io], [1.78, { p: [54.6, 38.3, 2.3], l: [48.4, 10, 2.1], fov: 46, up: .14 }]], P, mixCam), sh: 26 }),
    fx: (c, P) => { blades(c, 52.6, 36.2); ballFx(c, { len: .5, from: 0 }); }, hud: (c, P) => { c.hud.clock(P, { a: sstep(-.30, -.05, P), label: SINCE }); if (P < .1) c.hud.tag(headOf(c.A.honda), '本田', c.cam, { c: JP, size: 46, t: c.tt - .2, a: 1 - sstep(-.1, .1, P) }); } }),
  shot('keeper', { cam: (c, P) => { const [x, y] = c.A.courtois.at(Math.min(P, 3.9)), k = ease.io(clamp((P - 3.72) / .62)), b = c.A.debruyne.at(P); return { p: [x - lerp(7.8, 8.8, c.u), y - 5.4, lerp(1.9, 2.4, c.u)], l: [lerp(x, b[0], k * .92), lerp(y, b[1], k * .92), lerp(1.35, 1.0, k)], fov: 42, up: .14, sh: 24 }; },
    fx: (c, P) => ballFx(c, { len: .35, from: P > 3.9 ? 3.9 : 0 }), hud: (c, P) => { c.hud.clock(P, { label: SINCE }); if (P > 3.9) c.hud.tag(headOf(c.A.debruyne), 'デブライネ', c.cam, { c: RED, t: (P - 3.9) / 1.2, size: 38 }); } }),
  // five against three
  shot('five', { cam: (c, P) => { const w = WIDE(c.A, P), k = 1.16 - .16 * ease.out(c.u); return { ...w, p: w.p.map((v, i) => w.l[i] + (v - w.l[i]) * k) }; }, look: c => { noRef(c); dim(c.film, .55, [...ATT, ...DEF], sstep(0, .3, c.tt)); },
    fx: (c, P) => { ballFx(c, { len: .4, px: 13 }); ATT.forEach((k, i) => { const q = pop(c.t, ph('r02', 0) + .10 + i * .12); if (q) c.fx.ring(...c.A[k].at(P), { r: 1.3 * ease.back(q), c: RED, a: q, w: .12, fill: .4 }); }); DEF.forEach((k, i) => { const q = pop(c.t, ph('r02', 1) + .10 + i * .15); if (q) c.fx.ring(...c.A[k].at(P), { r: 1.3 * ease.back(q), c: JP, a: q, w: .12, fill: .4 }); }); },
    hud: (c, P) => { c.hud.clock(P, { label: SINCE }); ATT.forEach((k, i) => { const s = c.t - ph('r02', 0) - .10 - i * .12; if (s > 0) c.hud.pin(headOf(c.A[k], .5), String(i + 1), c.cam, { num: 1, size: 84, c: '#ffb3a8', t: s, dy: -14 }); }); DEF.forEach((k, i) => { const s = c.t - ph('r02', 1) - .10 - i * .15; if (s > 0) c.hud.pin(headOf(c.A[k], .5), String(i + 1), c.cam, { num: 1, size: 84, c: '#bfe1ff', t: s, dy: -14, dx: i ? 0 : -20 }); }); } }),
  // meet the hero
  shot('hero', { play: t => 7.60 + t * .02, look: c => { const k = sstep(.05, .7, c.tt); noRef(c); if (c.tt > .62) hide(c, 'nagatomo', 'yamaguchi', 'hasebe'); dim(c.film, .55 - .17 * k, ['lukaku'], 1); glow(c.A.lukaku, .55 * sstep(ph('r03', 0) + .45, ph('r03', 0) + .8, c.t)); },
    cam: (c, P) => { const [x, y] = c.A.lukaku.at(P), k = ease.io(c.u); return dive(WIDE(c.A, 7.6), { p: [x - lerp(1.6, 3.6, k), y - lerp(6.9, 5.6, k), 1.32], l: [x - .05, y, 1.10], fov: 36, up: .17 }, c.tt - .05, 1.15); },
    fx: (c, P) => { ballFx(c, { a: 1 - .6 * sstep(0, 1, c.tt), streak: 0 }); const q = pop(c.t, ph('r03', 0) + .68, .25), [x, y] = c.A.lukaku.at(P); if (q) { c.fx.ring(x, y, { r: .85 * ease.back(q), c: GOLD, a: q, dash: 5 }); c.fx.pillar(x, y, { c: GOLD, h: 6, a: .5 * q }); } },
    hud: c => { c.hud.clock(c.P, STOP); const k = c.t - ph('r03', 0) - .68; if (k > 0) c.hud.tag(headOf(c.A.lukaku), 'ルカク', c.cam, { c: GOLD, size: 66, big: 1, sub: 'ベルギーのFW', up: 40, t: k }); } }),
  shot('run', { look: c => { noRef(c); dim(c.film, .5, ['lukaku', 'nagatomo']); glow(c.A.lukaku, .45); }, cam: c => runCam(c.A, c.u),
    fx: (c, P) => { runFx(c, P); c.fx.text('真ん中', -29.5, -.6, { size: 3.6, ang: Math.PI, c: '#ffffff', a: .75 * sstep(ph('r04', 1), ph('r04', 1) + .3, c.t) }); ballFx(c, { a: .55, streak: 0 }); }, hud: (c, P) => { c.hud.clock(P, { label: SINCE }); c.hud.tag(headOf(c.A.lukaku), 'ルカク', c.cam, { c: GOLD, size: 44 }); } }),
  shot('pull', { look: c => { noRef(c); dim(c.film, .5, ['lukaku', 'nagatomo']); glow(c.A.lukaku, .4); glow(c.A.nagatomo, .35, JP); }, cam: (c, P) => fit(all(c.A, ['lukaku', 'nagatomo'], P), lerp(192, 206, c.u), lerp(9, 15, c.u), { fov: 38, box: [lerp(270, 210, c.u), lerp(560, 600, c.u), lerp(810, 870, c.u), 1190] }),
    fx: (c, P) => { const L = c.A.lukaku.at(P), N = c.A.nagatomo.at(P); c.fx.ring(...L, { r: .85, c: GOLD, dash: 5 }); c.fx.ring(...N, { r: .75, c: JP }); c.fx.link(L, N, { c: '#ffffff', a: .95, w: .06, dash: .4, flow: 1.2 }); c.fx.trail(c.A.lukaku, 7.6, P, { c: GOLD, a: .8 }); c.fx.trail(c.A.nagatomo, 7.6, P, { c: JP, a: .8 }); ballFx(c, { a: .5, streak: 0 }); },
    hud: (c, P) => { c.hud.clock(P, { label: '同じ場面を もう一度', c: '#b9c8e6' }); c.hud.tag(headOf(c.A.lukaku), 'ルカク', c.cam, { c: GOLD, size: 42, dx: 90 }); c.hud.tag(headOf(c.A.nagatomo), '長友', c.cam, { c: JP, size: 46, t: c.tt - .15, dx: -90 }); } }),
  // Nagatomo turns his head: the man he has left
  shot('free', { play: t => 9.65 + t * .05, look: c => { noRef(c); dim(c.film, .5, ['lukaku', 'nagatomo', 'meunier'], 1); glow(c.A.meunier, .5 * sstep(.3, .7, c.tt), RED); glow(c.A.lukaku, .25); if (c.tt < 1.42) c.A.nagatomo.visible = false; },
    cam: (c, P) => { const A = c.A, N = A.nagatomo.at(9.65), L = A.lukaku.at(9.65), M = A.meunier.at(9.65), eye = [N[0] + .1, N[1] + .1, 1.68], pv = (x, y, z, f) => ({ p: eye, l: [x, y, z], fov: f, up: .06 }), F = az => fit([...all(A, ['nagatomo', 'meunier'], P), [-33, 16, 0], [-22, 22, 0]], az, 33, { fov: 42, box: [110, 520, 970, 1200] }), t0 = X.free; return camKeys([[t0, pv(L[0], L[1], 1.25, 60)], [t0 + .25, pv(L[0], L[1], 1.25, 60)], [t0 + .70, pv(M[0], M[1], .9, 52), ease.io], [t0 + 1.25, pv(M[0], M[1], .9, 40)], [t0 + 2.0, F(38), ease.io5], [X.gap, F(33)]], c.t, mixCam); },
    fx: (c, P) => { const N = c.A.nagatomo.at(P), M = c.A.meunier.at(P), k = sstep(1.4, 1.95, c.tt); c.fx.ring(...c.A.lukaku.at(P), { r: .85, c: GOLD, dash: 5 }); if (k > 0) c.fx.ring(...N, { r: .8, c: JP, a: k }); c.fx.ring(...M, { r: .95, c: RED, w: .07, fill: .35 }); c.fx.path([N, M], { c: '#ffffff', a: .95 * k, w: .07, dash: .8, flow: 0, grow: k }); const z = sstep(ph('r06', 1) - .1, ph('r06', 1) + .4, c.t); c.fx.zone(-26.8, 16.4, { r: 6.4 * ease.back(z), c: RED, a: z }); },
    hud: (c, P) => { if (c.tt > 1.3) c.hud.clock(P, { ...STOP, a: sstep(1.3, 1.5, c.tt) }); const N = c.A.nagatomo.at(P), M = c.A.meunier.at(P), k = c.tt - 1.85; if (k > 0) c.hud.pin([(N[0] + M[0]) / 2, (N[1] + M[1]) / 2, .2], '17m', c.cam, { t: k, num: 1, size: 104, dy: -14 }); c.hud.tag(headOf(c.A.meunier), 'ムニエ', c.cam, { c: RED, size: 50, t: c.tt - .55 }); if (c.tt > 1.6) c.hud.tag(headOf(c.A.nagatomo), '長友', c.cam, { c: JP, size: 42, t: c.tt - 1.6 }); c.hud.pov('長友の目線', sstep(0, .12, c.tt) * (1 - sstep(1.25, 1.42, c.tt)), JP); if (c.tt < .4) c.hud.tag(headOf(c.A.lukaku), 'ルカク', c.cam, { c: GOLD, size: 42, a: 1 - sstep(.25, .4, c.tt) }); } }),
  // pulled one way, then the other
  shot('gap', { look: c => { noRef(c); dim(c.film, .5, ['lukaku', 'nagatomo', 'meunier', 'chadli', 'hasebe']); glow(c.A.lukaku, .3); },
    cam: c => { const A = c.A, a1 = [...all(A, ['nagatomo', 'meunier'], 9.8), ...all(A, ['nagatomo', 'meunier'], 11.1)], a2 = [...all(A, ['nagatomo', 'lukaku', 'chadli', 'hasebe'], 11.3), [-40, -9, 0]], o = { fov: 42, box: [120, 480, 960, 1200] }; return camKeys([[X.gap, fit(a1, 30, 36, o)], [X.gap + 1.35, fit(a1, 22, 40, o)], [X.gap + 2.1, fit(a2, -24, 34, o), ease.io5], [X.cross, fit(a2, -34, 32, o)]], c.t, mixCam); },
    fx: (c, P) => { const N = c.A.nagatomo, w = ph('r07', 1); c.fx.ring(...N.at(P), { r: .95, c: JP, w: .07 }); c.fx.trail(N, 9.4, P, { c: JP, a: .9, w: .16 }); if (P < 11) c.fx.path(count(16, i => N.at(P + .2 + (11.4 - P) * i / 15)), { c: JP, a: .6 * (1 - sstep(10.7, 11, P)), w: .13, dash: .9, flow: 1.2, head: 1.4 }); c.fx.ring(...c.A.meunier.at(P), { r: .95, c: RED, w: .07 }); c.fx.ring(...c.A.lukaku.at(P), { r: .95, c: GOLD, dash: 5, w: .06 }); const z = sstep(w + .1, w + .55, c.t); if (z > 0) { c.fx.ring(...c.A.chadli.at(P), { r: .95 * ease.back(z), c: RED, a: z, w: .07 }); c.fx.ring(...c.A.hasebe.at(P), { r: .95 * ease.back(z), c: JP, a: z, w: .07 }); c.fx.zone(-33.6, -4.0, { r: 5.6 * ease.back(z), c: RED, a: z }); } ballFx(c, { len: .6, px: 14 }); },
    hud: (c, P) => { c.hud.clock(P, { label: SINCE }); c.hud.tag(headOf(c.A.nagatomo), '長友', c.cam, { c: JP, size: 42 }); const z = c.t - ph('r07', 1) - .25; if (z < 0) c.hud.tag(headOf(c.A.meunier), 'ムニエ', c.cam, { c: RED, size: 38 }); if (z > 0) { c.hud.pin([-39.5, -5.5, 0], '2対1', c.cam, { t: z, size: 112, min: 1, c: '#ffd9d3' }); c.hud.tag(headOf(c.A.lukaku), 'ルカク', c.cam, { c: GOLD, size: 34, t: z }); c.hud.tag(headOf(c.A.chadli), 'シャドリ', c.cam, { c: RED, size: 34, t: z - .12, dx: 190, up: -10 }); } } }),
  shot('cross', { mb: 1, look: c => { noRef(c); dim(c.film, .7, ['lukaku', 'hasebe', 'meunier'], sstep(.4, .8, c.tt)); glow(c.A.lukaku, .3); }, cam: c => camKeys([[X.cross, { p: [-30.4, 20.4, 2.1], l: [-36.4, 6, .9], fov: 46, up: .25 }], [X.cross + .5, { p: [-31.4, 19.4, 2.2], l: [-37.9, 3, .9], fov: 44, up: .25 }], [X.blind, { p: [-36.2, 8.9, 2.0], l: [-39.6, -.3, 1.05], fov: 42, up: .14 }]], c.t, mixCam),
    fx: (c, P) => { ballFx(c, { len: .5, from: 11.65 }); c.fx.ring(...c.A.lukaku.at(P), { r: .85, c: GOLD, dash: 5 }); c.fx.ring(...c.A.hasebe.at(P), { r: .8, c: JP, a: sstep(ph('r08', 1), ph('r08', 1) + .25, c.t) }); }, hud: (c, P) => { c.hud.clock(P, { label: SINCE }); const k = c.t - ph('r08', 1); if (k > 0) c.hud.tag(headOf(c.A.hasebe), '長谷部', c.cam, { c: JP, size: 46, t: k, dx: 70 }); } }),
  shot('blind', { play: t => 12.27 + t * .05, look: c => { noRef(c); const k = sstep(ph('r09', 1) - .1, ph('r09', 1) + .25, c.t); dim(c.film, .42, k > 0 ? ['lukaku', 'hasebe', 'chadli'] : ['lukaku', 'hasebe']); glow(c.A.chadli, .9 * k, RED); glow(c.A.lukaku, .25); }, cam: c => blindCam(c.t - X.blind, X.dummy - X.blind),
    fx: (c, P) => { const h = c.A.hasebe.at(P), b = c.film.ball.pos(P), C_ = c.A.chadli.at(P), an = Math.atan2(b[0] - h[0], -(b[1] - h[1])); c.fx.cone(...h, an, { r: 9, half: .95, c: JP, a: .85 * sstep(.05, .4, c.tt) }); c.fx.ring(...h, { r: .75, c: JP }); c.fx.ring(...c.A.lukaku.at(P), { r: .85, c: GOLD, dash: 5 }); const k = pop(c.t, ph('r09', 1), .3); if (k) { c.fx.ring(...C_, { r: 1.05 * ease.back(k), c: RED, a: k, w: .08, fill: .4 }); c.fx.pillar(...C_, { c: RED, h: 6, a: .6 * k }); } ballFx(c, { len: .4 }); },
    hud: c => { label(c, '長谷部の視界', 540, 330, sstep(.15, .3, c.tt) * (1 - sstep(1.1, 1.3, c.tt)), { font: `800 74px ${MIN}`, c: JP, stroke: 12 }); const k = c.t - ph('r09', 1); if (k > 0) c.hud.tag(headOf(c.A.chadli), 'シャドリ', c.cam, { c: RED, size: 50, t: k }); if (c.tt < 1.3) c.hud.tag(headOf(c.A.hasebe), '長谷部', c.cam, { c: JP, size: 40, dx: 130 }); } }),
  shot('dummy', { look: c => { noRef(c); dim(c.film, .6, ['lukaku']); glow(c.A.lukaku, .35); }, cam: (c, P) => { const p = [lerp(-46.3, -45.9, c.u), lerp(5.2, 4.7, c.u), .62], [x, y] = c.A.lukaku.at(P); return { p, l: [-41.0, .6, .86], fov: 34, up: .10, dof: [Math.hypot(x - p[0], y - p[1]) - .3, 1.7, 9], sh: 12 }; }, fx: (c, P) => { blades(c, -43, 2.2, 10); ballFx(c, { len: .4 }); c.fx.ring(...c.A.lukaku.at(P), { r: .85, c: GOLD, dash: 5 }); }, hud: c => touches(c, c.t - ph('l13', 0) - .66, 800) }),

  // what if Nagatomo stays outside?  The same camera as before, in grey
  shot('if1', { grade: () => GREY, look: c => { hide(c, 'ref', 'nagatomo'); c.A.nagatomo_b.visible = true; dim(c.film, .62, ['lukaku', 'nagatomo_b', 'debruyne']); }, cam: c => runCam(c.A, c.u, ['lukaku', 'nagatomo_b']),
    fx: (c, P) => { const w = ph('r10', 1), z = sstep(w - .1, w + .35, c.t), N = c.A.nagatomo_b.at(P); runFx(c, P, 1 - z); c.fx.ring(...N, { r: .95, c: '#ffffff', w: .08 }); c.fx.trail(c.A.nagatomo_b, 7.4, P, { c: '#ffffff', a: .8, w: .14 }); if (z > 0) { const L = c.A.lukaku.at(P); c.fx.zone(...L, { r: 6.2 * ease.back(z), c: '#ffffff', a: z }); } ballFx(c, { a: .6, streak: 0 }); },
    hud: c => { const w = ph('r10', 1); maybe(c, .04); c.hud.tag(headOf(c.A.nagatomo_b), '長友', c.cam, { c: '#ffffff', size: 44, t: c.tt - .3 }); c.hud.tag(headOf(c.A.lukaku), 'ルカク', c.cam, { c: GOLD, size: 44 }); word(c, 'ルカクが、空く', w + .05, { y: 1190, size: 104, c: '#ff6a5c' }); c.hud.no(c.t - w - .82, { y: 800, s: 235 }); } }),
  // what if Hasebe leaves him for Chadli?
  shot('if2', { grade: () => GREY, look: c => { hide(c, 'ref', 'hasebe', 'yamaguchi'); c.A.hasebe_b.visible = true; dim(c.film, .62, ['lukaku', 'hasebe_b', 'chadli']); }, cam: (c, P) => { const [x, y] = mid(c.A, 'lukaku', 'hasebe_b', P, .42); return mixCam({ p: [-44.4, 6.0, 1.55], l: [x, y, 1.05], fov: 42, up: .14 }, { p: [-47.4, 5.2, 2.3], l: [x, y, .95], fov: 42, up: .14 }, ease.io(c.u)); },
    fx: (c, P) => { const w = end('r11'), z = sstep(w - .05, w + .3, c.t), H_ = c.A.hasebe_b.at(P), L = c.A.lukaku.at(P); c.fx.ring(...H_, { r: .8, c: '#ffffff', w: .07 }); c.fx.trail(c.A.hasebe_b, 11.4, P, { c: '#ffffff', a: .8, w: .10 }); c.fx.ring(...L, { r: .85, c: '#ffffff', dash: 5 }); if (z > 0) c.fx.zone(...L, { r: 2.0 * ease.back(z), c: '#ffffff', a: z }); ballFx(c, { len: .4 }); },
    hud: c => { const w = end('r11'); maybe(c, .02); c.hud.tag(headOf(c.A.hasebe_b), '長谷部', c.cam, { c: '#ffffff', size: 44, t: c.tt - .2 }); c.hud.tag(headOf(c.A.lukaku), 'ルカク', c.cam, { c: GOLD, size: 44 }); word(c, 'やっぱり、空く', w - .02, { y: 1190, size: 104, c: '#ff6a5c' }); c.hud.no(c.t - w - .32, { y: 800, s: 235 }); } }),
  // what the run did
  shot('moved', { play: () => 12.60, look: c => { hide(c, 'ref', 'alder', 'kompany', 'fellaini', 'witsel', 'vertonghen', 'yoshida', 'inui', 'honda', 'sakai', 'osako'); dim(c.film, .42, ['lukaku', 'nagatomo', 'hasebe', 'meunier', 'chadli']); glow(c.A.lukaku, .5); },
    cam: c => { const A = c.A, pt = [[...A.lukaku.at(8.1), 0], ...all(A, ['lukaku', 'nagatomo', 'hasebe', 'chadli', 'meunier'], 12.6), [...A.hasebe.at(9.6), 0], [-44, -9.5, 0], [-44, 18, 0]], bx = [80, 440, 1000, 1240]; return { ...mixCam(fit(pt, 0, 52, { fov: 40, box: bx }), fit(pt, 0, 60, { fov: 40, box: bx }), ease.io(c.u)), sh: 36 }; },
    fx: c => { const A = c.A, k = sstep(0, .6, c.tt), q = c.t - ph('l15', 1), j = sstep(-.35, .15, q), j2 = sstep(-.15, .35, q), z1 = sstep(.05, .4, q), z2 = sstep(.25, .6, q); if (z1 > 0) { c.fx.zone(-37.6, 15.2, { r: 4.4 * ease.back(z1), c: RED, a: z1 }); c.fx.text('空く', -36.2, 15.2, { size: 2.7, ang: Math.PI, c: '#fff', a: z1 }); } if (z2 > 0) { c.fx.zone(-39.2, -6.4, { r: 4.4 * ease.back(z2), c: RED, a: z2 }); c.fx.text('空く', -37.8, -6.4, { size: 2.7, ang: Math.PI, c: '#fff', a: z2 }); } c.fx.trail(A.lukaku, 7.6, lerp(7.8, 12.55, k), { c: GOLD, w: .24, a: 1, flow: 1.1 }); c.fx.ring(...A.lukaku.at(12.6), { r: 1.2, c: GOLD, dash: 5, w: .10, a: k }); if (j > 0) { c.fx.trail(A.nagatomo, 8.0, lerp(8.1, 11.9, j), { c: JP, w: .2, a: .95, head: 1.5 }); c.fx.ring(...A.nagatomo.at(12.6), { r: 1.1, c: JP, a: j, w: .09 }); } if (j2 > 0) c.fx.trail(A.hasebe, 9.6, lerp(9.7, 12.3, j2), { c: JP, w: .2, a: .95, head: 1.5 }); },
    hud: c => { const q = c.t - ph('l15', 1), A = c.A; c.hud.tag([...A.lukaku.at(9.0), .1], 'ルカク', c.cam, { c: GOLD, size: 46, up: 14, a: sstep(.1, .35, c.tt), dx: -150 }); if (q > 0) c.hud.tag(headOf(A.nagatomo), '長友', c.cam, { c: JP, size: 42, t: q, up: 34 }); if (q > .2) c.hud.tag([...A.hasebe.at(9.8), .1], '長谷部', c.cam, { c: JP, size: 42, t: q - .2, up: 24 }); } }),

  // eighty metres back, two and a half too few
  shot('shoji', { mb: 7, shutter: .5, look: c => { noRef(c); dim(c.film, .66, ['shoji']); }, cam: (c, P) => { const [x, y] = c.A.shoji.at(P), p = [x - lerp(3.6, 2.5, c.u), y - lerp(4.3, 4.7, c.u), .78]; clearView(c, p, 'shoji'); return { p, l: [x + .1, y, .98], fov: 41, up: .06, dof: [5.2, 1.2, 7], sh: 14 }; }, fx: (c, P) => { const [x, y] = c.A.shoji.at(P); blades(c, x - 1.6, y - 2.3, 9); },
    hud: (c, P) => { label(c, '昌子が 戻った距離', 540, 300, c.tt - .05, { size: 48 }); c.hud.num(String(Math.round(RUN(P))), 'm', 540, 500, { size: 230, align: 'center', c: JP, a: clamp((c.tt - .05) / .12) }); } }),
  shot('slide', { mb: 4, look: c => { hide(c, 'ref', 'yamaguchi', 'lukaku', 'hasebe'); dim(c.film, .55, ['shoji', 'chadli']); glow(c.A.chadli, .25, RED); }, cam: c => mixCam({ p: [-48.9, -4.7, .40], l: [-42.6, -3.0, .86], fov: 50, up: .05, dof: [6.4, 1.8, 6], sh: 12 }, { p: [-48.1, -4.5, .46], l: [-42.4, -2.95, .80], fov: 50, up: .05, dof: [5.9, 1.8, 6], sh: 12 }, ease.io(c.u)),
    fx: (c, P) => { blades(c, -45.9, -3.9, 9); const k = sstep(.02, .4, c.tt); c.fx.link(c.A.shoji.at(13.12), c.A.chadli.at(13.12), { c: '#ffffff', w: .06, a: .95 * k, dash: .3, grow: k }); c.fx.ring(...c.A.chadli.at(P), { r: .8, c: RED, a: k }); ballFx(c, { len: .15 }); },
    hud: c => { const q = c.t - end('r12') - .06, k = 1 - sstep(-.05, .15, q); metre(c, 'shoji', 'chadli', 13.12, '2.5m', { t: c.t - ph('r12', 1) - .1, size: 124, c: '#ffffff', dy: 30 }); c.hud.tag(headOf(c.A.chadli), 'シャドリ', c.cam, { c: RED, size: 42, a: k }); c.hud.tag(headOf(c.A.shoji), '昌子', c.cam, { c: JP, size: 46, a: k }); if (q > 0) { c.hud.title([['「スライディングしたけど、', 68]], 290, { t: q }); c.hud.title([['届かなかった」', 124]], 436, { t: q - .25 }); label(c, '昌子 源', 540, 592, q - .5, { size: 46 }); } } }),
  // the whole of it once more: real speed, no words.  From the stand, then down behind Shoji
  shot('real', { mb: 4, shutter: .5, look: c => noRef(c), cam: (c, P) => { const x = keys([[9.2, -15.5], [11.75, -33.5]], P, ease.lin); return { p: [lerp(x, -24, .18), -46, 16.5], l: [x + .6, 3.4, .8], fov: 37, up: .03, sh: 32 }; }, fx: c => ballFx(c, { len: .3, px: 13 }), hud: (c, P) => c.hud.clock(P, { label: SINCE }) }),
  shot('net', { mb: 6, shutter: .5, look: c => hide(c, 'ref', 'yamaguchi'), cam: (c, P) => ({ ...camPath(FLY, P), sh: 26 }), fx: (c, P) => { net(c, P); c.st.world.crowdU.uCheer.value.set(.05, sstep(13.7, 13.95, P)); ballFx(c, { len: .22, a: .7 }); },
    hud: (c, P) => { const g = P >= 13.7; c.hud.clock(Math.min(P, 13.7), { label: g ? 'ゴールまで' : SINCE, c: g ? GOLD : undefined }); c.hud.flash(.5 * Math.exp(-Math.max(0, P - 13.7) * 9) * (g ? 1 : 0)); } }),
  shot('last', { play: t => 14.3 + t * .35, look: c => { hide(c, 'ref', 'nagatomo'); dim(c.film, lerp(.5, .10, sstep(0, .7, c.tt)), ['lukaku']); c.A.lukaku.f.u.uDim.value = .9; glow(c.A.lukaku, .7); }, cam: (c, P) => { const [x, y] = c.A.lukaku.at(P); return orbit([x, y, 1.05], lerp(20, -6, c.u), 9, lerp(9.5, 8.2, ease.out(c.u)), { fov: 36, up: -.16, sh: 14 }); }, fx: (c, P) => { const [x, y] = c.A.lukaku.at(P); c.fx.ring(x, y, { r: .95, c: GOLD, dash: 5 }); c.fx.pillar(x, y, { c: GOLD, h: 7, a: .7 }); ballFx(c, { streak: 0 }); net(c, P); },
    hud: c => { c.hud.title([['ボールの外側に', 98]], 1210, { t: c.t - at('l16') + .05 }); c.hud.title([['もう一人の主役がいる', 98, GOLD]], 1390, { t: c.t - ph('l16', 1) + .05 }); } }),
  // back to the first picture: he lifts his fist again
  shot('more', { mb: 3, play: t => Q0 - (X.end - X.more) + t, look: c => { only(c, 'shoji0'); c.st.ball.visible = false; }, cam: c => { const k = ease.io(c.u); return kneel(lerp(6.2, 3.0, k), lerp(.95, .30, k), 0, { up: lerp(-.10, -.16, k) }); }, fx: kneelFx,
    hud: c => { c.hud.title([['4つの分かれ道は', 84]], 330, { t: c.t - at('r13') + .05 }); c.hud.title([['本編で', 190, GOLD]], 530, { t: c.t - ph('r13', 1) + .05 }); } }),
];
function runCam(A, u, k = ['lukaku', 'nagatomo']) { const pt = [...all(A, ['lukaku', k[1]], 7.6), ...all(A, ['lukaku', k[1]], 9.7), [-31, -3, 0], [-31, 3, 0]], o = { fov: 42, box: [110, 470, 970, 1220] }; return mixCam(fit(pt, 26, 30, o), fit(pt, 14, 36, o), u); }
function runFx(c, P, a = 1) { const L = c.A.lukaku, [x, y] = L.at(P); c.fx.ring(x, y, { r: .95, c: GOLD, dash: 5, w: .06 }); c.fx.trail(L, 7.0, P, { c: GOLD, a: .9, w: .15, flow: 1 }); const g = sstep(.15, .9, c.tt); if (g > 0 && P < 9.3) c.fx.path(count(16, i => L.at(P + .24 + (9.85 - P - .24) * i / 15)), { c: GOLD, a: .55 * g * a, w: .12, dash: .9, flow: 1.2, head: 1.3, grow: g }); }
function blindCam(t, d) { return mixCam({ p: [-43.6, 6.6, 1.5], l: [-40.4, .1, 1.15], fov: 38, up: .14 }, { p: [-46.2, 3.8, 3.3], l: [-39.6, -1.7, .8], fov: 42, up: .14 }, ease.io5(clamp(t / d))); }

// ---------------------------------------------------------------- play clock of the moving shots
const inv = clocks(shots, {
  [X.corner]: [[X.corner, -1.0], [X.corner + 1.15, 0], [X.keeper, .85]], [X.keeper]: [[X.keeper, 1.72], [X.five, 4.34]], [X.five]: [[X.five, 5.7], [X.hero, 7.58]], [X.run]: [[X.run, 7.66], [X.pull, 9.5]], [X.pull]: [[X.pull, 7.95], [X.free, 9.66]],
  [X.gap]: [[X.gap, 9.8], [X.gap + 1.9, 11.15], [X.cross, 11.30]], [X.cross]: [[X.cross, 11.36], [X.cross + .34, 11.66], [X.blind, 12.27]], [X.dummy]: [[X.dummy, 12.38], [X.if1, 12.80]],
  [X.if1]: [[X.if1, 7.9], [X.if1 + 2.4, 9.62], [X.if2, 9.70]], [X.if2]: [[X.if2, 11.9], [X.if2 + 1.5, 12.46], [X.moved, 12.52]], [X.shoji]: [[X.shoji, 10.62], [X.slide, 12.92]], [X.slide]: [[X.slide, 13.05], [X.slide + .7, 13.118], [X.real, 13.14]], [X.real]: [[X.real, 9.27], [X.net, 11.72]], [X.net]: [[X.net, 11.78], [X.last, 13.93]],
});

// ---------------------------------------------------------------- real photographs of this very match (work/photo, sources in data/photos.json)
const LUKA = [712, 78], BALL = [591, 490], name = ph('r03', 0) + .68;
const PHOTOS = [
  [0, X.open, 'shoji', { at: [560, 1010], k: 1.75, name: 0, shade: { luka: .70 }, dim: .40, sat: .5, tone: .72, push: .12, slam: .05, flash: 0, fade: { luka: 30 } }],
  [X.card, X.corner, 'ros_arena', { box: [0, 770, 1080, 640], k: 1.06, look: [560, 300], skip: .62, push: .03, slam: .05, gain: .98, sat: 1.05, hud: 1 }],   // the arena on the evening of the match, filmed by a passer-by
  [ph('l04', 1), X.five, 'debruyne', { at: [700, 590], k: 1.2, nz: 186, ny: 250 }],
  [name, X.run, 'shoji', { look: LUKA, face: LUKA, at: [850, 610], k: 1.5, name: 'ルカク', en: 'LUKAKU', c: GOLD, nz: 300, ny: 236, shade: { main: .80, ball: .72 }, fade: { luka: 34 }, dim: .36, front: 1 }],
  [ph('r05', 0) - .02, ph('r05', 0) + .74, 'nagatomo', { at: [710, 660], k: 1.05, nz: 380 }],
  [ph('r06', 0) + .42, ph('r06', 1), 'meunier', { at: [700, 800], k: 1.12, nz: 232, ny: 240 }],
  [ph('r08', 1) - .02, ph('r08', 1) + .74, 'hasebe', { at: [400, 700], k: 1.12, hor: 1, nz: 230, nx: 690, ny: 420 }],
  [ph('r12', 1) - .86, X.slide, 'shoji', { at: [700, 760], k: 1.22, nz: 330, ny: 240, shade: { luka: .66 }, fade: { luka: 34 } }],
  [X.last, X.more, 'shoji', { face: LUKA, name: 0, push: .02, slam: .06, fade: { luka: 34 }, depth: { bg: .7, ball: 1.12, main: 1.03, luka: .97 }, dim: .34, hud: 1,
    look: t => { const q = ease.io5((t - .75) / 1.35); return [lerp(BALL[0], LUKA[0], q), lerp(BALL[1], LUKA[1], q)]; }, at: t => { const q = ease.io5((t - .75) / 1.35); return [lerp(540, 830, q), lerp(800, 640, q)]; }, k: t => lerp(1.95, 1.62, ease.io5((t - .75) / 1.35)),
    shade: t => { const q = ease.io((t - .85) / .9); return { luka: lerp(.86, 0, q), main: lerp(.62, .84, q), ball: lerp(0, .62, q) }; } }],
  [X.more, X.end, 'ros_flag', { box: [0, 660, 1080, 972], time: t => .08 + t * .47, k: t => lerp(1.10, 1.02, ease.out(t / 2.3)), push: 0, slam: .05, gain: .98, sat: 1.08, hud: 1 }],   // the flag over the Shibuya crossing, June 2018
];
// ---------------------------------------------------------------- sound: every cue hangs on a shot, a spoken word or a moment of play
// The music starts with the big title and strikes again every 5.055 s; its last strike is the goal.  Before the goal there is no music at all.
const kick = inv(X.corner, 0), caught = inv(X.keeper, 1.86), thrown = inv(X.keeper, 3.92), crossed = inv(X.cross, 11.65), slow = inv(X.slide, 13.117), pass2 = inv(X.real, 9.30), cross2 = inv(X.real, 11.65), shotT = inv(X.net, 13.12), goalT = inv(X.net, 13.70);
const n1 = ph('r02', 0), n2 = ph('r02', 1), quote = end('r12') + .06, free1 = ph('r10', 1), free2 = end('r11'), no1 = free1 + .82, no2 = free2 + .32, STRIKE = 50.65;
const sound = {
  music: { f: 'v1a.mp3', at: goalT - STRIKE, duck: 7, g: [[0, -1.5], [X.who - .1, -1.5], [X.who + .2, -4], [X.card - .15, -4], [X.card + .1, -1], [X.hero - .05, -1], [X.hero + .2, -2.5], [X.slide, -2], [X.slide + .8, -6], [X.real - .5, -8], [X.real - .02, -60], [goalT - .03, -60], [goalT - .005, 2], [X.last, 1], [X.end, 1]] },
  amb: [[0, -8], [X.open - .04, -8], [X.open + .04, 4], [X.who - .1, 3], [X.who + .15, -9], [X.card - .12, -9], [X.card + .2, 1], [X.five, 0], [X.hero - .05, -1], [X.hero + .1, -12], [X.run - .1, -12], [X.run + .15, -4], [X.free - .05, -4], [X.free + .12, -11], [X.gap - .1, -11], [X.gap + .12, -4], [X.cross, 0], [X.blind - .05, 1], [X.blind + .1, -13], [X.dummy - .1, -13], [X.dummy + .1, -5], [X.if1 - .05, -4], [X.if1 + .1, -17], [X.moved, -14], [X.shoji - .1, -14], [X.shoji + .1, -4], [X.slide - .05, -3], [X.slide + .15, -13], [X.real - .12, -13], [X.real + .02, 4], [goalT, 4], [goalT + .3, 6], [X.last - .1, 4], [X.last + .3, -11], [X.more - .1, -11], [X.more + .8, -2], [X.end, 4]],
  mute: [[0, .9], [X.open - .02, .9], [X.open + .05, .15], [1.6, .2], [1.9, .8], [X.who, .9], [X.card - .1, 1], [X.card + .1, 0], [X.hero - .02, 0], [X.hero + .1, 1], [X.run - .05, 1], [X.run + .1, .5], [X.free, .6], [X.free + .1, 1], [X.gap - .05, 1], [X.gap + .1, .3], [X.cross, 0], [X.blind - .02, 0], [X.blind + .08, 1], [X.shoji - .05, 1], [X.shoji + .1, .4], [X.slide, .5], [X.slide + .1, 1], [X.real - .05, 1], [X.real + .02, 0], [X.last - .02, 0], [X.last + .2, 1], [X.more, 1], [X.end, .15]],
  sfx: [
    ...PHOTOS.slice(1).filter(p => p[0] !== X.last && !p[2].startsWith('ros_')).flatMap(([t]) => [[t - .02, 'shutter', -3], [t, 'sub', -9]]), [X.card, 'sub', -9],
    // three blows on the grass
    ...BLOWS.flatMap(([b, w], i) => { const t = X.open + b - Q1, g = [0, 1, 3][i]; return [[t, 'tom', -5 + g, { rate: .72, wet: -9 }], [t, 'sub', -4 + g], [t + .01, 'sand', -6 + g, { rate: .75, len: .5 }], [Math.max(0, t - .16), 'cloth', -11, { rate: .75 }]]; }), [.02, 'shutter', -4], [.03, 'sub', -9], [.12, 'heart2', -9, { len: .75, fo: .2, lp: 300 }], [.45, 'vacuum', -15, { len: .45, fo: .05 }], [X.open + .1, 'reveal', -5], [X.open + 1.56, 'gold', -13],
    // rewind, and the dark figure
    [X.who, 'swipe', -5, { peak: 1, rate: .85 }], [X.who - .12, 'tape1', -9, { len: .5, fo: .2 }], [X.who + .02, 'stop', -2], [X.who + .35, 'heart2', -9, { len: 2.7, fo: .5, lp: 300 }], [X.who + .25, 'gold', -12], [ph('l01', 1) + .02, 'tom', -6, { wet: -9 }], [ph('l01', 1) + .02, 'sub', -7],
    [X.card - .02, 'go', -12], [X.card + .12, 'pop2', -10], [X.card + .3, 'pop', -12],
    [kick - .62, 'steps', -12], [kick - .3, 'steps', -10], [kick, 'kick', 0, { wet: -7 }], [kick + .06, 'sand', -15, { rate: .8 }], [caught, 'tom', -7, { rate: .85, lp: 900 }], [caught + .05, 'gasp', -14], [thrown, 'cloth', -7, { rate: .8 }], [thrown + .06, 'kick', -17, { rate: .7 }],
    [X.five, 'swipe', -10, { peak: 1, rate: .8 }], ...[0, 1, 2, 3, 4].map(i => [n1 + .10 + i * .12, 'pop', -8, { rate: 1 + i * .06, pan: (i - 2) * .15 }]), ...[0, 1, 2].map(i => [n2 + .10 + i * .15, 'pop2', -7, { rate: .9 - i * .05, pan: (1 - i) * .2 }]),
    [X.hero - .02, 'stop', 0], [X.hero + .85, 'air', -10, { peak: 1 }], [ph('r03', 0) + .68, 'gold', -5], [ph('r03', 0) + .68, 'sub', -5],
    [X.run, 'swipe', -6, { peak: 1 }], [X.run - .1, 'go', -14], ...steps(X.run + .15, X.pull - .1, 6, -10), [ph('r04', 1), 'tom', -10], [X.pull, 'swipe', -13, { peak: 1 }], ...steps(X.pull + .15, X.free - .1, 6, -8, { rate: .85 }), [at('r05') + .75, 'pop2', -9],
    [X.free, 'swipe', -6, { peak: 1, rate: .8 }], [X.free - .01, 'stop', -3], [X.free + .5, 'swipe', -9, { peak: 1, rate: .7 }], [X.free + 1.65, 'air', -8, { peak: 1 }], [ph('r06', 1), 'sub', -4], [X.free + 1.87, 'pop2', -8], [X.free + 1.92, 'tick1', -14],
    [X.gap - .05, 'go', -15], ...steps(X.gap + .1, X.gap + 1.5, 5, -13), [X.gap + 1.75, 'air', -9, { peak: 1 }], [ph('r07', 1) + .28, 'sub', -4], [ph('r07', 1) + .28, 'tom', -8, { wet: -8 }],
    [crossed, 'kick', -1, { wet: -8 }], [crossed + .05, 'sand', -13, { rate: .9 }], [crossed + .15, 'gasp', -13, { rate: .9 }], ...steps(X.cross + .9, X.blind - .1, 4, -10),
    [X.blind - .02, 'stop', 1], [X.blind + .1, 'heart', -8, { len: 1.8, fo: .3, lp: 260 }], [ph('r09', 1), 'arena', -5, { peak: 1, wet: -10 }], [ph('r09', 1), 'sub', -4], [ph('r09', 1) + .03, 'tom', -7, { wet: -8 }],
    [X.dummy - .08, 'go', -10], ...steps(X.dummy + .1, X.if1 - .3, 3, -9), [ph('l13', 0) + .66, 'tom', -5, { wet: -7 }], [ph('l13', 0) + .66, 'gold', -10],
    // what if: air drawn out of the room, then the cross in two strokes
    [X.if1, 'swipe', -5, { peak: 1, rate: .7 }], [X.if1 + .02, 'stop', -1], [X.if1 + .06, 'tom', -6, { rate: .7, wet: -8 }], [X.if1 + 1.3, 'vacuum', -15, { peak: 1, fo: .6 }], [free1 + .02, 'pop2', -8, { rate: .8 }], ...[no1, no2].flatMap(t => [[t, 'metal', -7, { peak: 1, rate: .8 }], [t + .13, 'metal', -5, { peak: 1, rate: .7 }], [t + .13, 'sub', -5]]),
    [X.if2, 'swipe', -6, { peak: 1, rate: .7 }], [X.if2 + .04, 'tom', -8, { rate: .7, wet: -8 }], [free2, 'pop2', -8, { rate: .8 }],
    [X.moved, 'air', -9, { peak: 1 }], [ph('l15', 1) + .1, 'pop2', -9], [ph('l15', 1) + .3, 'pop2', -9, { rate: .92 }], [ph('l15', 1) + .1, 'sub', -9],
    [X.shoji, 'swipe', -5, { peak: 1 }], ...steps(X.shoji + .1, X.slide - .1, 9, -7, { rate: .85 }), [X.slide - .25, 'sand', -5, { rate: .6 }], [X.slide - .02, 'stop', 1], [ph('r12', 1) + .1, 'pop2', -8], [slow, 'kick', -9, { rate: .55, wet: -6, lp: 1200 }], [quote, 'heart2', -10, { len: 1.4, fo: .3, lp: 300 }], [quote + .25, 'tom', -9, { rate: .8, wet: -8 }],
    // real speed: only the stadium and the ball
    [X.real - .1, 'swipe', -8, { peak: 1 }], [pass2 + .02, 'kick', -3, { wet: -8, rate: .95 }], [cross2, 'kick', -2, { wet: -7 }], [cross2 + .1, 'gasp', -10], ...steps(X.net + .15, shotT - .1, 6, -8), [shotT - .32, 'sand', -6, { rate: .8 }], [shotT, 'kick', 3, { wet: -5 }], [shotT + .04, 'sand', -11], [goalT + .09, 'net', 1, { wet: -7 }], [goalT, 'sub2', -4, { fo: .8 }], [goalT + .05, 'cheer_l', 0, { fo: .6, len: 3.2, hp: 160 }], [goalT + .25, 'groan1', -8], [goalT + .4, 'cheer_m', -8, { len: 3, fo: .8 }],
    [X.last, 'stop', -4], [X.last + .3, 'air', -12, { peak: 1 }], [ph('l16', 1), 'gold', -4], [ph('l16', 1), 'sub', -8],
    [X.more, 'air', -12, { peak: 1 }], [ph('r13', 1), 'tom', -7, { wet: -8 }], [ph('r13', 1), 'gold', -9], [X.more + .05, 'cloth', -3, { rate: .5 }], [X.more + .85, 'cloth', -4, { rate: .45 }], [X.more + 1.6, 'cloth', -5, { rate: .5 }], [X.more + .1, 'cheer_m', -14, { len: 2.1, fi: .3, fo: .5, lp: 2600 }],
  ],
};

const WHIPS = [[X.who, 1, 1.3], [X.run, -1, .8], [X.free, 1, .9], [X.if1, 1, 1.1], [X.if2, -1, .8], [X.shoji, 1, 1]];
export default { name: 'rostov', TL, sound, whips: WHIPS, tracks: T, cast, face: (t, a) => rawBall(t), ball: makeBall, setup, world: { home: ['#1c3f9e', '#23479f', '#e8ecf4'], away: ['#b0242c', '#caa02c', '#e8ecf4'] }, shots,
photos: PHOTOS,
  over: (c, P) => { const t = c.t, h = c.hud, q = t - X.open; if (t < X.who) { h.title([['日本中が、言葉を失った', 58, '#e6edfa', 3]], 214, { t: t + .3 }); h.title([['ロストフの', 124, '#ffffff', 8]], 366, { t: t - .14 }); h.title([['14秒', 270, GOLD]], 606, { t: q - .10 }); h.title([['なぜ、止められなかった？', 70]], 730, { t: q - 1.56 }); for (const [b] of BLOWS) h.flash(.16 * Math.exp(-Math.max(0, q + Q1 - b) * 14) * (q + Q1 >= b && q >= 0 ? 1 : 0)); }
    else if (t < X.last) h.bug(sstep(X.who, X.who + .3, t)); captions(c, TL, ['l00', 'l16', 'r13', 'r10#1']); } };
