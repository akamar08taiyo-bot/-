// A small complete film (12 s) to copy for a new one:  cp src/scenes/_template.js src/scenes/<name>.js ; cp data/_template.timeline.json data/<name>.timeline.json
// then change three things: the timeline import below, `name:` at the end, and add the scene to SC in src/main.js. With a voice, use plan() (references/scene.md) in place of X and the timeline file.
// The play here is invented; a real one reads its tracks from data/<name>.json (see references/measuring.md).
// Play clock 0 = the pass.  1.00 the shot.  1.62 goal.
import TL from '../../data/_template.timeline.json';                       // { dur, vo: [[line id, start], …] }
import { J26, NED, GK, HAIR } from './kits.js';
import { Ball, roll, fly, free, carry, meet, toe } from '../engine/ball.js';
import { orbit, fit, mixCam } from '../engine/film.js';
import { clamp, lerp, sstep, ease } from '../engine/util.js';
import { dense } from '../engine/track.js';
import { separate } from '../engine/separate.js';
import { captions, dim, glow, headOf, ballFx, GOLD } from './common.js';
import { WHITE, RED, JP, S, C, clocks, hide, all, link, metre, dist, word, cheer, spark, netHit, steps } from './helpers.js';

const PASS = 0, REC = .62, SHOT = 1.0, GOAL = 1.62;
// ---------------------------------------------------------------- who is where: [play time, x, y]
const T = separate({
  ten: dense([[-4, 20, -9], [0, 31, -7], [1, 36.5, -3.6], [3, 40, -2]], -4, 6), run: dense([[-4, 24, 9], [0, 36, 6.4], [1, 42.6, 2.6], [3, 47, .5]], -4, 6), wing: dense([[-4, 22, 26], [0, 34, 25], [3, 43, 21]], -4, 6),
  d1: dense([[-4, 33, 2], [0, 41, 1.6], [1, 44, .8], [3, 46, .8]], -4, 6), d2: dense([[-4, 34, 13], [0, 41, 11.5], [1, 44, 7.6], [3, 46, 4]], -4, 6), gk: dense([[-4, 49, .3], [0, 49.6, .4], [1, 49.4, 1.0], [2, 50.4, 2.6], [3, 50.6, 2.8]], -4, 6),
}, ['ten', 'run', 'wing', 'd1', 'd2', 'gk'], .66, { heavy: ['run'] });
const cast = [
  C('ten', 'jpn_std', J26(10, HAIR.bk), 'J', '10番', { acts: [{ clip: 'kick5', c: 2.50, at: PASS, before: .30, after: .32, in: .22, out: .4 }] }),
  C('run', 'jpn_small', J26(9, HAIR.db), 'J', '9番', { acts: [{ clip: 'kick3', c: 1.15, at: SHOT, before: .28, after: .42, in: .2, out: .5 }] }), C('wing', 'jpn_tall', J26(7, HAIR.bk), 'J', '', {}),
  C('d1', 'eur_tall', NED(4, HAIR.br), 'N', '', {}), C('d2', 'afr_std', NED(3, HAIR.bk), 'N', '', {}), C('gk', 'gk_eur', GK(1, '#5b8f3a', HAIR.br), 'N', '', { crouch: .6 }),
];
// ---------------------------------------------------------------- ball: one piece after the other, each starts where the last one ended
const NET = [53.7, -2.4, .9], p0 = [31.4, -6.6, .11], p1 = [41.0, 3.1, .11], s0 = [43.0, 2.5, .11];
function makeBall(A) { const k = carry(A.ten, -4, PASS, [20.6, -8.8], { side: 'Right' }), foot = toe(A.ten, 'Right', PASS); // the last touch of carry() comes before PASS: roll the ball on to the foot that passes
  return new Ball([...k.segs, roll(k.t, PASS, k.end, foot, .2), roll(PASS, REC, foot, p1, .3), roll(REC, SHOT, p1, s0, .2), fly(SHOT, GOAL, s0, NET, { spin: 3 }), free(GOAL, 60, t => [NET[0], NET[1], .11 + Math.max(0, .8 - 4 * (t - GOAL) ** 2)])]); }
function setup(film) { const A = film.A, B = film.ball; meet(A.ten, PASS, B.pos(PASS), { side: 'Right', w: .35 }); meet(A.run, SHOT, B.pos(SHOT), { side: 'Right', w: .3 }); }

// ---------------------------------------------------------------- film: X = where each shot starts
const X = { hook: 0, card: 2.0, play: 4.0, stop: 6.4, goal: 9.2, end: TL.dur };
const shots = [
  // 1. three seconds that make people ask why
  S(X.hook, X.card, { play: t => .80 + t * .55, mb: 4, look: c => glow(c.A.run, .1), cam: (c, P) => ({ p: [36.6, 4.6, .6], l: [43.4, 1.9, 1.0], fov: 46, up: .02, sh: 16 }), fx: (c, P) => { ballFx(c, { len: .2 }); spark(c, [43.0, 2.5, .15], (P - SHOT) / .12); } }),
  // 2. where and when (the score card)
  S(X.card, X.play, { play: t => -3 + t * .2, cam: c => mixCam({ p: [0, -46, 26], l: [30, 4, 0], fov: 46, up: .06 }, { p: [8, -38, 20], l: [32, 3, 0], fov: 44, up: .06 }, ease.io(c.u)), hud: c => c.hud.score({ a: clamp((c.t - X.card - .2) / .3), y: 560, top: '大会名　試合名', l: '日本', r: '相手', s: '0 – 0', lc: '#3f7ff0', rc: '#f0852f', sub: '後半10分' }) }),
  // 3. the play itself, from the front
  S(X.play, X.stop, { play: 0, mb: 3, look: c => dim(c.film, .7, ['ten', 'run']), cam: (c, P) => fit(all(c.A, ['ten', 'run'], P), 20, 22, { fov: 38, box: [140, 620, 940, 1260] }), fx: (c, P) => { c.fx.ring(...c.A.run.at(P), { r: .85, c: GOLD, dash: 5 }); ballFx(c, {}); }, hud: (c, P) => c.hud.tag(headOf(c.A.run), '9番', c.cam, { c: GOLD, size: 60, big: 1 }) }),
  // 4. time stands still: dark around, one number, one reason
  S(X.stop, X.goal, { play: t => -.02 + t * .004, look: c => { dim(c.film, .4, ['run', 'd1']); glow(c.A.run, .18); }, cam: (c, P) => fit(all(c.A, ['run', 'd1'], P), lerp(-70, -40, ease.io(c.u)), 12, { fov: 36, box: [170, 640, 910, 1230] }), fx: (c, P) => { c.fx.ring(...c.A.run.at(P), { r: .85, c: GOLD, dash: 5 }); c.fx.ring(...c.A.d1.at(P), { r: .8, c: RED }); link(c, 'run', 'd1', P, { c: WHITE }); }, hud: (c, P) => { metre(c, 'run', 'd1', P, dist(c.A, 'run', 'd1', P).toFixed(1) + 'm', { t: c.tt - .4, c: WHITE }); word(c, '見ていなかった', X.stop + 1.2, { y: 480, size: 120, c: GOLD }); } }),
  // 5. and once more at full speed
  S(X.goal, X.end, { play: t => .9 + t, mb: 4, cam: (c, P) => ({ p: [60.4 - c.u * .5, .3, 2.6], l: [50.4, lerp(-.7, -.4, ease.io(c.u)), 1.85], fov: 50, up: .04, sh: 18 }), fx: (c, P) => { netHit(c, P - GOAL, 1, NET, .5); cheer(c, .1 + .9 * sstep(GOAL, GOAL + .15, P)); ballFx(c, { len: .24 }); }, grade: c => ({ fade: 1 - sstep(X.end - .3, X.end - .03, c.t) }) }),
];
const PL = { [X.play]: [[X.play, -1.4], [X.stop, -.02]] }, inv = clocks(shots, PL); // film time -> play time; inv(X.play, -1) = when play time -1 is on screen

// ---------------------------------------------------------------- sound: [film time, effect, dB, options]
const shot1 = X.hook + (SHOT - .80) / .55, shot2 = X.goal + SHOT - .9, goal = X.goal + GOAL - .9;
const sound = { music: { f: 'none.mp3', at: 0, duck: 7, g: [[0, 0]] }, amb: [[0, 2], [X.stop - .1, 0], [X.stop + .1, -12], [X.goal, 0], [goal, 7], [X.end, -10]], mute: [[0, 0], [X.stop, 0], [X.stop + .1, 1], [X.goal, .2], [goal, 0], [X.end, 1]],
  sfx: [[0, 'reveal', -2], [shot1, 'kick', 0, { wet: -6 }], [X.card, 'air', -7, { peak: 1 }], ...steps(X.play, X.stop - .1, 9, -12), [X.stop - .02, 'stop', -3], [X.stop + .4, 'pop2', -8], [X.stop + 1.2, 'tom', -3, { wet: -8 }], [X.goal, 'go', -9], [shot2, 'kick', 1, { wet: -6 }], [goal, 'net', 0, { wet: -7 }], [goal, 'cheer_l', 0, { len: 3, fo: 1.5 }]] };
export { X, inv };
export default { name: '_template', sound, tracks: T, cast, face: () => [52, 0], ball: makeBall, setup, world: { home: ['#1f49b5', '#eef1f7', '#173a94'], away: ['#e8742a', '#f0c08a', '#c4551a'] }, shots,
  over: (c, P) => { const h = c.hud; if (c.t < X.card) h.title([['題名は', 112, WHITE, 2], ['ここに入れる', 150, GOLD]], 330, { t: c.t + .6, lh: 178 }); else h.bug(sstep(X.card, X.card + .3, c.t)); captions(c, TL); } };
