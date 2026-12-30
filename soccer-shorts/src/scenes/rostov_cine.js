// A film-like opening (16:9, about 16 s, nobody speaks): dark and a heartbeat, the place and the day in small letters, slow real pictures, a low slow camera, cuts that get shorter, one breath of nothing, then the title.
// Everything that moves comes from rostov.js.  To use it before a long film: the same shots and words with that film's own places (skill: references/longform.md, "film opening").
import base, { net } from './rostov.js';
import { clamp, lerp, sstep, ease } from '../engine/util.js';
import { plan, dim, ballFx, GOLD } from './common.js';
import { hide, cheer, spark, MIN, NUM } from './helpers.js';
import { en } from '../engine/en.js';

const { X, TL, shot } = plan([
  ['dark', 1.6], ['sun', 2.3], ['walk', 1.5], ['corner', 2.4], ['catch', 1.8],
  ['q1', .60], ['q2', .50], ['q3', .46], ['q4', .42], ['q5', .38], ['q6', .34], ['q7', .32], ['q8', .46],
  ['none', .85], ['title', 3.2],
]);
const BAR = 138;                                                     // 1920 x 804 = 2.39 : 1, the shape of a cinema screen
const LOOK = { sat: .62, vig: .62, grain: .040, bloom: .15 };        // little colour, dark edges, film grain
const film = (gain, x = {}) => () => ({ ...LOOK, gain, ...x });
const run = (A, k, P, o) => { const [x, y] = A[k].at(P), [x2, y2] = A[k].at(P + .4), L = Math.hypot(x2 - x, y2 - y) || 1, d = [(x2 - x) / L, (y2 - y) / L]; return { p: [x + d[0] * o.f - d[1] * o.s, y + d[1] * o.f + d[0] * o.s, o.z], l: [x + d[0] * (o.lf ?? 0), y + d[1] * (o.lf ?? 0), o.lz ?? 1.05], fov: o.fov ?? 34, up: o.up ?? 0, sh: 14, dof: [Math.hypot(o.f, o.s), o.b ?? 1.1, 9] }; };   // f metres before him, s metres beside him
const noRef = c => hide(c, 'ref');

const shots = [
  shot('dark', { play: () => -1, cam: () => ({ p: [54, 36, .3], l: [50, 33, .5] }) }),
  shot('sun', { play: () => -1, cam: () => ({ p: [54, 36, .3], l: [50, 33, .5] }) }),
  shot('walk', { play: () => -1, cam: () => ({ p: [54, 36, .3], l: [50, 33, .5] }) }),
  // the ball at the corner flag, the lens almost in the grass; the taker comes out of the blur
  shot('corner', { mb: 6, play: t => -1.25 + t * .40, look: c => { noRef(c); dim(c.film, .62, ['honda']); }, grade: film(1.45), cam: c => ({ p: [lerp(50.75, 50.95, c.u), lerp(33.35, 33.45, c.u), lerp(.17, .20, c.u)], l: [52.15, 34.75, .36], fov: 40, up: -.02, sh: 10, dof: [1.75, .9, 9] }) }),
  // two hands take it out of the air
  shot('catch', { mb: 8, play: t => 1.58 + t * .23, look: c => { noRef(c); hide(c, 'yoshida'); dim(c.film, .6, ['courtois']); }, grade: film(1.5), cam: (c, P) => { const [x, y] = c.A.courtois.at(1.86); return { p: [x - lerp(3.8, 3.4, c.u), y - 1.5, .55], l: [x, y, lerp(1.75, 1.6, c.u)], fov: 42, up: -.02, sh: 12, dof: [4.1, 1, 9] }; }, fx: c => ballFx(c, { len: .15, a: .6 }) }),
  shot('q1', { mb: 9, play: t => 3.72 + t * .55, look: noRef, grade: film(1.6), cam: (c, P) => { const [x, y] = c.A.courtois.at(3.9); return { p: [x - 4.6, y + 1.6, .42], l: [x - .5, y, 1.15], fov: 34, up: 0, sh: 14, dof: [4.7, 1, 9] }; }, fx: c => ballFx(c, { len: .3 }) }),
  shot('q2', { play: () => 5, cam: () => ({ p: [0, -30, 9], l: [0, 0, 1] }) }),
  shot('q3', { mb: 9, play: t => 7.35 + t * .8, look: noRef, grade: film(1.6), cam: (c, P) => run(c.A, 'debruyne', P, { f: 4.4, s: .9, z: .42, lz: 1.0 }), fx: c => ballFx(c, { len: .3 }) }),
  shot('q4', { play: () => 9, cam: () => ({ p: [0, -30, 9], l: [0, 0, 1] }) }),
  shot('q5', { mb: 9, play: t => 10.2 + t * .8, look: noRef, grade: film(1.6), cam: (c, P) => run(c.A, 'lukaku', P, { f: 4.2, s: -1.0, z: .40, lz: 1.05 }) }),
  shot('q6', { mb: 9, play: t => 11.52 + t * .8, look: noRef, grade: film(1.6), cam: (c, P) => run(c.A, 'meunier', 11.65, { f: 3.9, s: -1.9, z: .35, lz: .85 }), fx: (c, P) => { ballFx(c, { len: .3 }); spark(c, [...T_AT(c, 11.65), .15], (P - 11.65) / .14); } }),
  shot('q7', { mb: 9, play: t => 12.98 + t * .8, look: noRef, grade: film(1.6), cam: (c, P) => run(c.A, 'chadli', 13.12, { f: 3.6, s: 1.5, z: .30, lz: .8 }), fx: (c, P) => { ballFx(c, { len: .3 }); spark(c, [...T_AT(c, 13.12), .15], (P - 13.12) / .14); } }),
  // from inside the goal: it comes at the lens, and everything stops
  shot('q8', { mb: 14, play: t => 13.38 + t * .85, look: c => noRef(c), grade: film(1.6), cam: (c, P) => ({ p: [-54.2, -2.12, .46], l: [-46, -1.35, .85], fov: 48, up: 0, sh: 16 }), fx: (c, P) => { net(c, P); ballFx(c, { len: .35 }); } }),
  shot('none', { play: () => 14.6, cam: () => ({ p: [-54.9, -2.9, .6], l: [-46, -1.6, .95] }) }),
  // the ball in the net, all the rest is dark
  shot('title', { play: t => 14.4 + t * .1, look: c => { hide(c, 'ref'); dim(c.film, .34); cheer(c, .02, .02); }, grade: c => ({ ...LOOK, gain: 1.25 * sstep(0, .5, c.tt), sat: .5, fade: 1 - sstep(X.end - .7, X.end - .1, c.t) }), cam: c => ({ p: [lerp(-56.2, -56.6, c.u), lerp(-3.9, -4.2, c.u), .55], l: [-44, 4.5, 2.6], fov: 46, up: 0, sh: 20, dof: [2.6, .9, 9] }), fx: (c, P) => net(c, 14.4) }),
];
function T_AT(c, P) { const b = c.film.ball.pos(P); return [b[0], b[1]]; }

// real pictures.  soft = no white flash when the picture ends
const slow = (from, v, max) => t => Math.min(from + t * v, max), Q = { slam: .05, flash: 0, soft: 1, hud: 1, sat: .55, con: 1.18 };
const PHOTOS = [
  [X.sun, X.walk, 'w_sun', { time: slow(2.15, .5, 3.7), k: 1.10, look: [640, 40], push: .05, slam: 0, flash: 0, soft: 1, hud: 1, sat: .55, con: 1.14, gain: .95 }],
  [X.walk, X.corner, 'w_walk', { skip: 0, k: 1.62, look: [0, 120], push: .04, slam: 0, flash: 0, soft: 1, hud: 1, sat: .50, con: 1.14, gain: .84 }],
  [X.q2, X.q3, 'w_shib', { ...Q, skip: 1.5, gain: .78 }],
  [X.q4, X.q5, 'w_bru2', { ...Q, time: slow(.3, .8, 1.9), gain: .82 }],
];

// ---------------------------------------------------------------- words
const quiet = (c, s, a, z = 52, x = 150, y = 838) => { if (a <= 0) return; c.hud.text(s, x, y, { font: `700 ${z}px ${MIN}`, a, ls: 7, stroke: 0, shadow: 18, c: '#eef2fa', en: 0 }); c.hud.text(en(s), x + 2, y + 50, { font: `600 33px ${NUM}`, a: a * .85, ls: 4, stroke: 0, shadow: 14, c: '#c9d6ea', en: 0 }); };   // small, wide, no outline: like a film
const life = (t, a, b, i = .5, o = .4) => sstep(a, a + i, t) * (1 - sstep(b - o, b, t));
function over(c) {
  const h = c.hud, g = h.g, t = c.t, W = h.W, H = h.H; g.save();
  // one light for the real and the drawn pictures: cold shadows
  g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(16,74,96,.42)'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
  const black = t < X.sun ? 1 : t < X.none ? 1 - sstep(X.sun, X.sun + 1.0, t) : t < X.title ? 1 : 0; if (black) { g.globalAlpha = black; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  const dip = Math.max(0, 1 - Math.abs(t - X.corner) / .22); if (dip) { g.globalAlpha = dip; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }                 // from the real place into the match: through black
  g.fillStyle = '#000'; g.fillRect(0, 0, W, BAR); g.fillRect(0, H - BAR, W, BAR); g.restore();
  quiet(c, '2018年7月2日　ロストフ・ナ・ドヌー', life(t, .55, X.sun + 2.2));
  quiet(c, '2対2　後半アディショナルタイム', life(t, X.corner + .35, X.catch - .02, .4, .3));
  quiet(c, 'ここから、14秒。', life(t, X.catch + .2, X.q1, .3, .01), 64);
  if (t >= X.title) { const s = t - X.title, a = sstep(0, .25, s) * (1 - sstep(X.end - .6, X.end - .1, t)), k = 1 + .035 * s / 3.2; g.save(); g.translate(W / 2, 545); g.scale(k, k); g.translate(-W / 2, -545);
    h.text('ロストフの14秒', W / 2 + 14, 575, { font: `800 168px ${MIN}`, align: 'center', a, ls: 28, stroke: 0, shadow: 60, c: '#f7f4ec', en: 0 }); h.text('14 SECONDS IN ROSTOV', W / 2 + 9, 668, { font: `600 44px ${NUM}`, align: 'center', a: a * sstep(.5, 1.0, s), ls: 18, stroke: 0, shadow: 24, c: GOLD, en: 0 }); g.restore(); }
}

// ---------------------------------------------------------------- sound: a heart, a far crowd, blows on the cuts, nothing, one deep blow
const CUTS = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7'], play = (k, P, a, v) => X[k] + (P - a) / v;
const sound = { music: { f: 'v1L.wav', at: .9, duck: 7, g: [[0, -30], [1.6, -10], [X.corner, -5], [X.catch, -3], [X.q1, 1], [X.none - .05, 5], [X.none, -70], [X.title - .01, -70], [X.title, 1], [X.end - 1.0, 0], [X.end, -40]] },
  amb: [[0, -9], [X.sun, -5], [X.corner, -1], [X.q1, 2], [X.none - .05, 6], [X.none, -70], [X.title, -70], [X.title + .4, -14], [X.end, -30]], mute: [[0, 1], [X.corner, 1], [X.q1, .8], [X.q4, .1], [X.none, 0], [X.title, 1], [X.end, 1]],
  sfx: [...[.35, 1.45, 2.55, 3.65, 4.75].map((t, i) => [t, 'heart', -7 - i * .8, { wet: -14, len: 1.05, fo: .2 }]), [X.sun, 'air', -9, { lp: 900 }], [X.corner - .1, 'sub', -9, { wet: -8 }], [X.corner + .5, 'heart2', -8], [X.catch, 'heart2', -6], [X.catch + .28 / .23, 'cloth', -3, { peak: 1, rate: .7, wet: -8 }], [X.catch + .28 / .23, 'sub', -5],
    ...CUTS.map((k, i) => [X[k], 'tom', 0 + i * .8, { wet: -9 }]), ...CUTS.map((k, i) => [X[k], 'sub', -5 + i * .7]), [X.q2, 'cheer_m', -7, { len: 1.9, fi: .2, fo: .05 }], [play('q6', 11.65, 11.52, .8), 'kick', 0, { wet: -9 }], [play('q7', 13.12, 12.98, .8), 'kick', 1, { wet: -9 }], [X.none - .40, 'vacuum', -5, { peak: 0, len: .40, fo: .01 }],
    [X.title, 'sub', 6, { rate: .72, wet: -5 }], [X.title, 'tom', 3, { rate: .6, wet: -4 }], [X.title, 'reveal', -1, { wet: -8 }], [X.title + .02, 'metal', -9, { rate: .5, wet: -3 }]] };

export { X };
export default { ...base, name: 'rostov_cine', TL, sound, shots, photos: PHOTOS, whips: [], over };
