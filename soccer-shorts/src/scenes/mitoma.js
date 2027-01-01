// 1 December 2022, Japan 2-1 Spain, minute 51: Mitoma keeps the ball in by 1.88 mm, and Tanaka is the one who never stops running.
// Play clock 0 = Mitoma hooks the ball back on the goal line.  -4.4 Tanaka passes to Doan.  -1.5 the low cross.  1.05 Tanaka's thigh.  1.22 in the net.
// Tracks measured from twelve stills of the broadcast between -4.4 and 1.2 (data/mitoma.json, +-0.2 to 0.4 m); outside of that they run on evenly.
import tracks from '../../data/mitoma.json';
import { J22, ESP, GK, HAIR, sk } from './kits.js';
import { Ball, roll, fly, free, carry, meet } from '../engine/ball.js';
import { turn, W3, keyed, POSES } from '../engine/player.js';
import { mixCam, orbit, fit } from '../engine/film.js';
import { clamp, lerp, sstep, ease } from '../engine/util.js';
import { dense } from '../engine/track.js';
import { separate } from '../engine/separate.js';
import { plan, timeline, captions, dim, glow, headOf, ballFx, GOLD } from './common.js';
import { WHITE, RED, JP, PI, C, hold, clocks, hide, all, count, lunge, arms, spark, netHit, word, label, maybe, steps, GREY } from './helpers.js';

export const PASS = -4.4, CTRL = -3.5, CROSS = -1.5, KEEP = -.6, HOOK = 0, KNEE = 1.05, NETT = 1.22, ES = '#ffb8a8', EDGE = -52.56, R = .11, OVER = .00188;
export const SPOTX = EDGE - R + OVER, SPOTY = -5.9; // the ball on the line: its rim reaches 1.88 mm over the outer edge, it touches the grass 10.8 cm outside
const T0 = { ...tracks };
const T = separate(T0, Object.keys(T0), .62, { heavy: ['tanaka', 'mitoma', 'rodri', 'gk', 'doan'], pairs: { 'maeda-carvajal': .56 } });
// "what if": Rodri keeps running at Tanaka's speed (5 m/s) to the place where the ball comes down
T.rodri_g = dense([[-2, -43.6, 3.6], [-1.6, -44.5, 3.3], [-1, -46.2, 3.2], [-.6, -47.3, 2.9], [-.1, -49.8, 2.6], [.36, -51.3, 2.2], [.7, -51.6, 2.0], [2, -51.7, 1.9]], -2, 2);
const { stretch, falling, slide, sit, crouch, rise, kneel, dive, floored } = POSES;
// both arms straight up, as in the still of the kick
const UPJ = { j: { LeftArm: [-.15, 0, 2.75], RightArm: [-.15, 0, -2.60], LeftForeArm: [0, 0, .15], RightForeArm: [0, 0, -.25] } }, handsUp = (a, b) => keyed([[a, UPJ], [b, UPJ]], { in: .28, out: .45, abs: 1 });
const SET = { pitch: .10, j: { LeftUpLeg: [-.75, 0, .25], LeftLeg: [1.0, 0, 0], RightUpLeg: [-.75, 0, -.25], RightLeg: [1.0, 0, 0], LowerBack: [.35, 0, 0], LeftArm: [-.4, 0, .5], RightArm: [-.4, 0, -.5] } };

const cast = [
  C('mitoma', 'jpn_std', J22(9, HAIR.bk), 'J', '三笘', { turn: 11, yaw: t => [-2.35, hold(t, -.25, .5, .35, .5)],
    acts: [lunge(HOOK, 'Left', 1.05, { before: .05, after: .04, in: .24, out: .14 }), keyed([[.10, stretch('Left', .9)], [.28, falling('Left')], [.52, slide('Left')], [.95, sit('Left')], [1.35, kneel('Right')], [3, kneel('Right')]], { in: .14, out: .5 })] }),
  C('tanaka', 'jpn_std', J22(17, HAIR.bk), 'J', '田中', { turn: 11, yaw: t => [lerp(-2.75, -2.5, sstep(-4.6, PASS, t)), hold(t, -4.7, -4.2, .3, .4)],
    acts: [{ clip: 'kick6', c: 3.42, at: PASS, before: .30, after: .30, in: .22, out: .4 }, { at: KNEE, before: .10, after: .10, in: .20, out: .30, pose: (p, s, w) => { turn(p, 'RightUpLeg', -1.05 * w, 0, 0); turn(p, 'RightLeg', .75 * w, 0, 0); turn(p, 'LowerBack', -.12 * w); turn(p, 'LeftArm', 0, 0, .7 * w); turn(p, 'RightArm', 0, 0, -.7 * w); } }, arms(2.6, { before: .9, after: 3, up: 1.3 })] }),
  C('doan', 'jpn_small', J22(8, HAIR.bl), 'J', '堂安', { turn: 12, yaw: t => [lerp(-.9, -.35, sstep(-1.9, CROSS, t)), hold(t, -1.75, -1.2, .35, .5)], acts: [{ clip: 'kick2', c: 2.93, at: CROSS, before: .34, after: .40, in: .22, out: .45 }, arms(1.2, { before: .7, after: 3, up: 1.45 })] }),
  C('maeda', 'jpn_small', J22(25, HAIR.bl), 'J', '前田', { turn: 12, acts: [keyed([[-.66, stretch('Right', 1)], [-.42, falling('Right')], [-.15, slide('Right')], [.55, slide('Right')], [1.15, sit('Right')], [3, sit('Right')]], { in: .20, out: .5 })] }),
  C('kamada', 'jpn_tall', J22(15, HAIR.bk), 'J', '鎌田', { turn: 10 }), C('ito', 'jpn_std', J22(14, HAIR.bl), 'J', '伊東', { turn: 10 }),
  C('rodri', 'eur_tall', ESP(16, HAIR.db, { beard: .3 }), 'S', 'ロドリ', { turn: 9, yaw: t => [lerp(-2.2, -2.05, sstep(-.4, .2, t)), hold(t, -.45, .30, .35, .45) * .9], acts: [handsUp(-.16, .50)] }),
  C('pau', 'eur_tall', ESP(4, HAIR.db), 'S', '4番', { turn: 9 }), C('balde', 'afr_std', ESP(14, HAIR.bk, { skin: sk.dk2, beard: .05 }), 'S', '', { turn: 10 }), C('busquets', 'eur_tall', ESP(5, HAIR.bk), 'S', '5番', { turn: 9 }),
  C('carvajal', 'eur_std', ESP(20, HAIR.db, { beard: .5 }), 'S', '', { turn: 10 }), C('olmo', 'eur_std', ESP(21, HAIR.br), 'S', '', { turn: 10, acts: [lunge(CROSS + .05, 'Left', .9)] }), C('pedri', 'eur_std', ESP(26, HAIR.db, { beard: .05, boots: '#e6d63a' }), 'S', '', {}),
  C('gavi', 'eur_std', ESP(9, HAIR.br, { beard: .05 }), 'S', '', {}), C('nico', 'afr_std', ESP(12, HAIR.bk, { skin: sk.dk2 }), 'S', '', {}),
  C('gk', 'gk_eur', GK(23, '#23262e', HAIR.bk, { num: '#c9ced8', socks2: '#23262e', shirt2: '#3a4050', beard: .7 }), 'S', 'キーパー', { crouch: .6, turn: 9, yaw: t => [lerp(PI / 2 + .5, PI / 2 - .5, sstep(-1.5, -.6, t)), 1],
    acts: [keyed([[-1.10, SET], [-.86, dive('Right', .5)], [KEEP, dive('Right', .92, .30)], [-.36, dive('Right', 1.0, .05)], [0, floored('Right')], [.55, sit('Right')], [1.15, crouch('Right')], [3, crouch('Right')]], { in: .25, out: .6 })] }),
  C('rodri_g', 'eur_tall', ESP(16, HAIR.db, { beard: .3 }), 'S', 'ロドリ', { turn: 9 }, { ghost: true }),
];

// ---------------------------------------------------------------- ball: foot to foot, then the line, then over the keeper to the man who kept running
const NET = [-53.78, 1.62, 1.80], DOWN = [-51.95, 2.05, .80];
function makeBall(A) {
  const s0 = A.tanaka.at(-5.6), c0 = carry(A.tanaka, -5.6, PASS, [s0[0] - .5, s0[1]], { side: 'Right' }), c1 = carry(A.doan, CTRL, CROSS, [-37.25, 15.0], { side: 'Right' });
  const S = [free(-20, -5.6, () => [s0[0] - .5, s0[1], R]), ...c0.segs, roll(PASS, CTRL, c0.end, [-37.25, 15.0], .35), ...c1.segs];
  const mouth = [-50.35, -1.0, .32], spot = [SPOTX, SPOTY, R];
  S.push(roll(CROSS, KEEP, c1.end, mouth, .20, { hop: .22, hops: 2 }), roll(KEEP, HOOK, mouth, spot, .18, { hop: .16, hops: 2 }));
  // the curl takes it round the near post; 1.6 m high on the way, as in the still at +0.6
  S.push(fly(HOOK, KNEE, spot, DOWN, { g: .86, k: .05, curl: -.62, spin: 3 }), fly(KNEE, NETT, DOWN, NET, { k: 0, spin: 2 }));
  S.push(free(NETT, 40, t => { const s = t - NETT, u = 1 - Math.exp(-s * 2.4); return [NET[0] - .32 * u, NET[1] - .15 * u, R + Math.max(0, NET[2] - R - 4.2 * s * s)]; }), free(40, 60, () => [-52.30, SPOTY, R]), free(60, 80, () => spot));
  const B = new Ball(S.sort((x, y) => x.t0 - y.t0)); Object.assign(B, { c0: c0.end, c1: c1.end, mouth, spot }); return B;
}
function setup(film) {
  const A = film.A, B = film.ball; meet(A.tanaka, PASS, B.pos(PASS), { side: 'Right', w: .4 }); meet(A.doan, CROSS, B.pos(CROSS), { side: 'Right', w: .4 }); meet(A.mitoma, HOOK, B.spot, { side: 'Left', w: .5, fw: .10 }); meet(A.tanaka, KNEE, DOWN, { joint: 'RightLeg', w: .5 });
  A.rodri_g.f.mesh.renderOrder = 4.7; A.rodri_g.f.pre.renderOrder = 4.6;
}

// ---------------------------------------------------------------- cuts and voice, laid on the beats of the music (132 a minute)
const b = 60 / 132, { X, TL, shot } = plan([
  ['cov', 4 * b, ['t61', .08]], ['line0', 5 * b], ['ease', 6 * b, ['t62', .12]], ['tanP', 2 * b], ['tanR', 3 * b],
  ['when', 5 * b], ['chk', 4 * b, ['t12', .10]], ['ball', 5 * b], ['top', 10 * b, ['t14', .10]],
  ['red', 3 * b, ['t16', .12]], ['box', 8 * b],
  ['mitP', 3 * b, ['t22', .06]], ['mitR', 8 * b], ['hook', 5 * b, ['t64', .10]], ['rodP', 2 * b], ['rod', 5 * b],
  ['sec', 9 * b, ['t26', .12]], ['tanQ', 2 * b, ['t28', .06]], ['six', 5 * b], ['beh', 9 * b, ['t29', .10]], ['pass', 10 * b, ['t30', .10]],
  ['if0', 2 * b, ['t32', .12]], ['if1', 6 * b], ['if2', 8 * b, ['t33', .02]],
  ['real', 9 * b], ['again', 7 * b], ['chk2', 3 * b],
  ['fair', 5 * b, ['t35', .10]], ['fair2', 5 * b], ['win', 6 * b],
  ['next', 10 * b, ['t40', .15]], ['lawP', 3 * b, ['t42', .10]], ['lawR', 7 * b], ['last', 8 * b, ['l16', .12]], ['loop', 2 * b],
]);
const { at, end, ph } = timeline(TL);

const veil = (c, a, y) => { const g = c.hud.g, G = g.createLinearGradient(0, 0, 0, y); G.addColorStop(0, `rgba(4,8,22,${a})`); G.addColorStop(.7, `rgba(4,8,22,${a * .8})`); G.addColorStop(1, 'rgba(4,8,22,0)'); g.fillStyle = G; g.fillRect(0, 0, c.hud.W, y); };
const place = (c, s, a = 1) => c.hud.text(s, 77, 1590, { font: '900 40px "Zen Kaku Gothic New"', c: '#e6edfa', a, lv: 1 });
const net = (c, P) => netHit(c, P - NETT, 0, NET, .55);
const ring = (c, k, P, col, o = {}) => c.fx.ring(...c.A[k].at(P), { r: .9, c: col, w: .08, ...o });
const hero = (c, k, P, o = {}) => { const [x, y] = c.A[k].at(P); c.fx.ring(x, y, { r: 1.0, c: GOLD, dash: 5, w: .08, a: o.a ?? 1 }); if (o.h !== 0) c.fx.pillar(x, y, { c: GOLD, h: o.h ?? 6, a: (o.pa ?? .55) * (o.a ?? 1) }); };
const score = (c, a, s, sub, o = {}) => c.hud.score({ a, y: 480, top: '2022年12月1日　カタール', l: '日本', r: 'スペイン', s, lc: '#2a4fb0', rc: '#c2202b', sub, ...o });
const nobody = c => { for (const a of c.film.list) a.visible = false; };
const tag = (c, k, s, col, o = {}) => c.hud.tag(headOf(c.A[k]), s, c.cam, { c: col, size: 58, big: 1, ...o });
// the goal mouth and the penalty area seen from behind the attack (0) round to the side of the television camera (-90)
const VIEW = (pt, az, el, o = {}) => fit(pt.map(p => (p.length > 2 ? p : [...p, 0])), az, el, { fov: 36, box: [70, 640, 1010, 1330], ...o });
const REDS = ['rodri', 'pau', 'busquets'], DEF = ['gk', 'balde', 'pau', 'rodri', 'busquets', 'carvajal', 'olmo', 'pedri', 'gavi', 'nico'], ATT = ['mitoma', 'maeda', 'tanaka', 'kamada', 'ito', 'doan'];
// length of a man's way between two play times
const way = (a, t0, t1) => { let L = 0, p = a.at(t0); for (let i = 1; i <= 40; i++) { const q = a.at(lerp(t0, t1, i / 40)); L += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; } return L; };
const abreast = (c, k, P, col, a, y0 = .2, y1 = 9) => { const [x] = c.A[k].at(P); if (a > 0) c.fx.path([[x, y0], [x, lerp(y0, y1, a)]], { c: col, w: .12, dash: .5, a: .95 }); };
const line = (x0, x1, y, k, o = {}) => c => k > 0 && c.fx.path([[x0, y], [lerp(x0, x1, k), y]], { c: GOLD, w: .2, a: 1, ...o });
// the sheet that stands on the outer edge of the line: the ball is out only when all of it is behind
const sheet = (c, k, h = .34) => { if (k > 0) c.fx.curtain([EDGE, SPOTY - .75], [EDGE, lerp(SPOTY - .75, SPOTY + .75, k)], { c: GOLD, h, a: .55 }); };
// the sliver of the ball that still covers the line, seen from straight above
const lens = (c, k) => { if (k <= 0) return; const g = c.hud.g, h = Math.sqrt(2 * R * OVER - OVER * OVER), P = [], n = 24; for (let i = 0; i <= n; i++) { const y = lerp(-h, h, i / n); P.push(c.hud.proj([SPOTX + Math.sqrt(R * R - y * y), SPOTY + y, R], c.cam)); } for (const y of [h, -h]) P.push(c.hud.proj([EDGE, SPOTY + y, 0], c.cam)); g.save(); g.globalAlpha = k; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fillStyle = GOLD; g.fill(); g.lineWidth = 4; g.strokeStyle = '#7a4a00'; g.stroke(); g.restore(); };
const LOW = { p: [-52.98, -7.9, .30], l: [-52.60, SPOTY, .12], fov: 17, up: .02, near: .05, sh: 2 }, LINE = { p: [-52.50, -8.0, .62], l: [-52.58, SPOTY, .08], fov: 17, up: .02, near: .05, sh: 2 };
const OVERHEAD = (fov, dx = 0, dy = 0) => ({ p: [EDGE + dx, SPOTY + dy, 3.0], l: [EDGE + dx, SPOTY + dy, 0], fov, up: 0, north: PI / 2, near: .05, sh: 2 });

const shots = [
  shot('cov', { play: () => -1 }),
  // ---- the ball nearly out, and his foot
  shot('line0', { play: 0, mb: 4, shutter: .5, look: c => { hide(c, 'carvajal', 'maeda', 'gk', 'rodri_g'); dim(c.film, .74, ['mitoma']); }, cam: c => mixCam({ p: [-56.2, -10.4, .75], l: [-52.0, -6.1, .85], fov: 42, up: -.02, near: .08, sh: 10 }, { p: [-55.4, -9.5, .45], l: [-52.2, -6.05, .72], fov: 40, up: -.02, near: .08, sh: 10 }, ease.io(c.u)), fx: (c, P) => { spark(c, c.film.ball.spot, (P - HOOK) / .10); } }),
  // ---- one second: the red shirts ease off, one man runs
  shot('ease', { play: 0, mb: 3, look: c => { hide(c, 'olmo', 'pedri', 'gavi', 'nico', 'ito', 'balde'); dim(c.film, .46, [...REDS, 'tanaka']); for (const n of REDS) glow(c.A[n], .08, ES); glow(c.A.tanaka, .16); }, cam: c => { const pt = [[-52.5, -6.8], [-52.5, 9.5], [-42, -3], [-42, 11]]; return mixCam(VIEW(pt, -24, 34), VIEW(pt, -4, 50), ease.io(c.u)); },
    fx: (c, P) => { for (const n of REDS) { ring(c, n, P, ES, { r: 1.0, fill: .35, w: .1 }); c.fx.trail(c.A[n], -.6, P, { c: ES, a: .95, w: .20 }); } hero(c, 'tanaka', P, { h: 6 }); c.fx.trail(c.A.tanaka, -.6, P, { c: GOLD, a: 1, w: .30 }); ballFx(c, { len: .3, r: .5, px: 20 }); }, hud: c => { word(c, '足が ゆるむ', ph('t62', 1) + .05, { y: 420, size: 150, c: ES }); } }),
  shot('tanP', { play: () => .2 }),
  shot('tanR', { play: 0, mb: 6, look: c => { hide(c, 'olmo', 'pedri', 'balde', 'pau'); dim(c.film, .62, ['tanaka']); glow(c.A.tanaka, .10); }, cam: (c, P) => { const [x, y] = c.A.tanaka.at(P); return { p: [x + 5.0, y + 2.3, 1.5], l: [x - 2.2, y - 1.3, 1.10], fov: 44, up: -.04, sh: 18 }; }, fx: (c, P) => { hero(c, 'tanaka', P, { h: 0 }); c.fx.trail(c.A.tanaka, -1.2, P, { c: GOLD, a: .95, w: .18 }); ballFx(c, { len: .25, r: .5, px: 22 }); } }),
  // ---- when it was
  shot('when', { play: () => -1, hud: c => { veil(c, .55, 760); score(c, clamp((c.tt - .1) / .14), '1 – 1', '後半6分', { y: 520 }); } }),
  // ---- the rule: all of the ball has to be behind the line
  shot('chk', { play: () => 70, hud: c => place(c, '本物の映像　ゴールの確認中', clamp(c.tt / .15)) }),
  shot('ball', { play: t => (t < .9 ? 50 : 70), mb: 2, look: c => { nobody(c); c.film.st.S.uCalm.value = .70; }, cam: c => mixCam(LOW, LINE, ease.io(c.u)), fx: c => sheet(c, ease.io(clamp((c.tt - .2) / .6))), hud: c => word(c, 'まだ 外ではない', ph('t12', 1) + .25, { y: 420, size: 132, c: GOLD }) }),
  shot('top', { play: () => 70, mb: 2, look: c => { nobody(c); c.film.st.S.uCalm.value = .66; }, cam: c => { const k = ease.io(clamp((c.tt - .05) / 1.25)), z = ease.io(clamp((c.t - ph('t14', 1) + .15) / 1.3)); return c.tt < 1.30 ? mixCam({ ...LINE, fov: 17 }, { ...OVERHEAD(11), north: undefined, p: [EDGE, SPOTY - .02, 3.0] }, k) : OVERHEAD(11 * Math.pow(1.55 / 11, z)); },
    hud: c => { lens(c, clamp((c.t - ph('t14', 1) - .75) / .4)); const k = ease.out(clamp((c.t - ph('t14', 1) - .55) / .16)); if (k > 0) { c.hud.num('2', 'mm', 540, 470, { size: 400 - 60 * k, align: 'center', c: GOLD, a: k }); } word(c, '足らずの 重なり', ph('t14', 2) - .1, { y: 620, size: 92 }); } }),
  // ---- ten against six
  shot('red', { play: () => -1, hud: c => place(c, 'この試合の 前半　本物の映像', clamp(c.tt / .15)) }),
  shot('box', { play: t => -.64 + t * .012, mb: 2, look: c => { dim(c.film, .55, [...DEF, ...ATT]); }, cam: c => { const pt = [[-52.5, -9.5], [-52.5, 19], [-36, -9.5], [-36, 19]]; return mixCam(VIEW(pt, 6, 40, { box: [40, 640, 1040, 1330] }), VIEW(pt, 0, 56, { box: [40, 640, 1040, 1330] }), ease.io(clamp(c.tt / 2.4))); },
    fx: (c, P) => { const t1 = Math.max(X.box + .05, ph('t16', 1)), t2 = ph('t16', 2); c.fx.poly([[-52.5, -20.16], [-36, -20.16], [-36, 20.16], [-52.5, 20.16]], { c: WHITE, a: .10 }); DEF.forEach((n, i) => { const k = ease.back(clamp((c.t - t1 - i * .11) / .2)); if (k > 0) ring(c, n, P, ES, { r: 1.15 * k, fill: .5, w: .14 }); }); ATT.forEach((n, i) => { const k = ease.back(clamp((c.t - t2 - .05 - i * .13) / .2)); if (k > 0) ring(c, n, P, JP, { r: 1.15 * k, fill: .5, w: .14 }); }); },
    hud: c => { const t1 = Math.max(X.box + .05, ph('t16', 1)), t2 = ph('t16', 2), n = clamp(Math.floor((c.t - t1) / .11) + 1, 0, 10), m = clamp(Math.floor((c.t - t2 - .05) / .13) + 1, 0, 6); if (n > 0) c.hud.num(String(n), '人', 290, 430, { size: 250, align: 'center', c: ES }); if (n > 0) label(c, 'スペイン', 290, 520, c.t - t1, { size: 48, c: ES }); if (m > 0) { c.hud.text('対', 560, 400, { font: '800 84px "Shippori Mincho B1"', align: 'center', stroke: 10 }); c.hud.num(String(m), '人', 810, 430, { size: 250, align: 'center', c: JP }); label(c, '日本', 810, 520, c.t - t2, { size: 48, c: JP }); } } }),
  // ---- Mitoma comes from the other side
  shot('mitP', { play: () => -1 }),
  shot('mitR', { play: 0, mb: 4, look: c => { hide(c, 'olmo', 'pedri'); dim(c.film, .46, ['mitoma']); glow(c.A.mitoma, .16, JP); }, cam: c => { const pt = [[-27.5, -22], [-52.5, -9], [-52.5, 5], [-32, -2]]; return mixCam(VIEW(pt, 28, 34), VIEW(pt, 12, 46), ease.io(c.u)); }, fx: (c, P) => { ring(c, 'mitoma', P, JP, { r: 1.1, fill: .35, dash: 5, w: .1 }); c.fx.trail(c.A.mitoma, PASS, P, { c: JP, a: 1, w: .34 }); ballFx(c, { len: .4, r: .6, px: 22 }); },
    hud: (c, P) => { tag(c, 'mitoma', '三笘', JP, { t: c.tt - .1, dx: 60 }); const L = way(c.A.mitoma, PASS, P); if (c.t > ph('t22', 1) + .4) c.hud.num(String(Math.min(28, Math.round(L))), 'm', 540, 470, { size: 330, align: 'center', c: GOLD }); } }),
  // ---- the kick, stopped; Rodri's arms
  shot('hook', { play: 0, mb: 5, shutter: .45, look: c => { hide(c, 'gk'); dim(c.film, .70, ['mitoma', 'maeda']); }, cam: c => ({ ...mixCam({ p: [-48.2, -10.6, 1.5], l: [-52.0, -6.1, .75], fov: 42, up: 0 }, { p: [-49.0, -10.2, 1.1], l: [-52.3, -6.1, .65], fov: 36, up: 0 }, ease.io(c.u)), sh: 12 }), fx: (c, P) => { ballFx(c, { len: .2, r: .3, px: 16 }); spark(c, c.film.ball.spot, (P - HOOK + .01) / .06); }, hud: c => { c.hud.flash(.35 * Math.exp(-Math.max(0, c.tt - STOP) * 12) * (c.tt >= STOP ? 1 : 0)); } }),
  shot('rodP', { play: () => 0 }),
  shot('rod', { play: 0, mb: 4, look: c => { hide(c, 'gk', 'carvajal', 'olmo', 'pedri', 'ito', 'maeda', 'mitoma'); dim(c.film, .58, ['rodri', 'tanaka']); glow(c.A.rodri, .06, ES); }, cam: c => ({ ...mixCam({ p: [-54.2, -2.4, 1.25], l: [-48.4, 3.15, 1.35], fov: 44, up: .02 }, { p: [-53.6, -2.0, 1.25], l: [-48.6, 3.0, 1.40], fov: 42, up: .02 }, ease.io(c.u)), sh: 16 }), fx: (c, P) => { ring(c, 'rodri', P, ES, { r: 1.0, fill: .3 }); hero(c, 'tanaka', P, { h: 0, a: sstep(.6, 1, c.tt) }); }, hud: c => { tag(c, 'rodri', 'ロドリ', ES, { t: c.tt - .05 }); word(c, '両手が あがる', ph('t64', 1) + .85, { y: 420, size: 146, c: ES }); } }),
  // ---- how far each of them gets in that second
  shot('sec', { play: 0, mb: 3, look: c => { hide(c, 'olmo', 'pedri', 'gavi', 'nico', 'ito', 'balde', 'pau', 'busquets', 'kamada'); dim(c.film, .42, ['rodri', 'tanaka']); glow(c.A.rodri, .10, ES); }, cam: c => { const pt = [[-52.5, -4.5], [-52.5, 8.5], [-44.5, -4.5], [-44.5, 8.5]], o = { box: [60, 830, 1020, 1430] }; return mixCam(VIEW(pt, -16, 44, o), VIEW(pt, 0, 60, o), ease.io(c.u)); }, fx: (c, P) => { ring(c, 'rodri', -.6, ES, { r: .5, w: .07 }); ring(c, 'rodri', P, ES, { r: .95, fill: .45, w: .11 }); c.fx.trail(c.A.rodri, -.6, P, { c: ES, a: 1, w: .30 }); ring(c, 'tanaka', P, GOLD, { r: .9, w: .07 }); },
    hud: (c, P) => { tag(c, 'rodri', 'ロドリ', ES, { t: c.tt - .2, dx: 60 }); const k = ease.out(clamp((c.t - ph('t26', 1) - .9) / .16)); label(c, '約1秒で', 540, 200, c.t - ph('t26', 0) - .5, { size: 56 }); if (k > 0) c.hud.num('3', 'm', 540, 520, { size: 430 - 70 * k, align: 'center', c: ES, a: k }); } }),
  shot('tanQ', { play: () => 0 }),
  shot('six', { play: 0, mb: 4, look: c => { hide(c, 'olmo', 'pedri', 'gavi', 'nico', 'ito', 'balde', 'pau', 'busquets', 'kamada'); dim(c.film, .42, ['rodri', 'tanaka']); glow(c.A.tanaka, .16); }, cam: c => { const pt = [[-52.5, -4.5], [-52.5, 8.5], [-44.5, -4.5], [-44.5, 8.5]], o = { box: [60, 830, 1020, 1430] }; return mixCam(VIEW(pt, 0, 60, o), VIEW(pt, 10, 50, o), ease.io(c.u)); }, fx: (c, P) => { ring(c, 'rodri', -.6, ES, { r: .5, w: .07 }); ring(c, 'rodri', P, ES, { r: .9, w: .09 }); c.fx.trail(c.A.rodri, -.6, P, { c: ES, a: .9, w: .24 }); ring(c, 'tanaka', -.6, GOLD, { r: .5, w: .07 }); hero(c, 'tanaka', P, { h: 5 }); c.fx.trail(c.A.tanaka, -.6, P, { c: GOLD, a: 1, w: .36 }); },
    hud: c => { const k = ease.out(clamp((c.tt - .25) / .16)); if (k > 0) { c.hud.num('6', 'm', 740, 520, { size: 500 - 70 * k, align: 'center', c: GOLD, a: k }); c.hud.num('3', 'm', 260, 500, { size: 250, align: 'center', c: ES, a: k }); label(c, '田中', 740, 610, c.tt - .3, { size: 50, c: GOLD }); label(c, 'ロドリ', 260, 610, c.tt - .3, { size: 50, c: ES }); } } }),
  // ---- behind him, level, in front of him
  shot('beh', { play: 0, mb: 2, look: c => { hide(c, 'olmo', 'pedri', 'gavi', 'nico', 'ito', 'balde', 'pau', 'busquets', 'kamada', 'carvajal', 'maeda', 'gk'); dim(c.film, .46, ['rodri', 'tanaka']); glow(c.A.tanaka, .12); glow(c.A.rodri, .08, ES); }, cam: c => mixCam(SIDE(-70, 26, -47.5, -40.5), SIDE(-90, 44, -46.8, -40.6), ease.io(clamp(c.tt / 2.4))), fx: (c, P) => { ring(c, 'rodri', P, ES, { r: .9, fill: .35 }); hero(c, 'tanaka', P, { h: 0 }); const k = ease.io(clamp((c.t - ph('t29', 1) + .2) / .5)), q = ease.io(clamp((c.t - ph('t29', 1) - .35) / .4)), x0 = c.A.rodri.at(P)[0], x1 = c.A.tanaka.at(P)[0]; abreast(c, 'rodri', P, ES, k); abreast(c, 'tanaka', P, GOLD, k); if (q > 0) c.fx.path([[x0, 5.3], [lerp(x0, x1, q), 5.3]], { c: WHITE, w: .2, a: 1 }); },
    hud: c => { tag(c, 'rodri', 'ロドリ', ES, { t: c.tt - .2, dx: -40 }); tag(c, 'tanaka', '田中', GOLD, { t: c.tt - .1, dx: 110 }); const k = ease.out(clamp((c.t - ph('t29', 1) - .55) / .16)); if (k > 0) c.hud.num('2.5', 'm', 330, 470, { size: 350 - 60 * k, align: 'center', c: GOLD, a: k }); if (k > 0) label(c, 'うしろ', 330, 560, c.t - ph('t29', 1) - .6, { size: 54 }); } }),
  shot('pass', { play: 0, mb: 4, look: c => { hide(c, 'olmo', 'pedri', 'gavi', 'nico', 'ito', 'balde', 'pau', 'busquets', 'kamada', 'carvajal', 'maeda', 'gk'); dim(c.film, .46, ['rodri', 'tanaka']); glow(c.A.tanaka, .16); }, cam: c => mixCam(SIDE(-90, 44, -46.8, -40.6), SIDE(-96, 50, -53.2, -46.8), ease.io(clamp(c.tt / 2.5))), fx: (c, P) => { ring(c, 'rodri', P, ES, { r: .9, fill: .35 }); hero(c, 'tanaka', P, { h: 5 }); c.fx.trail(c.A.tanaka, -1.6, P, { c: GOLD, a: .9, w: .2 }); abreast(c, 'rodri', P, ES, 1); abreast(c, 'tanaka', P, GOLD, 1); ballFx(c, { len: .3, r: .5, px: 22 }); },
    hud: c => { tag(c, 'rodri', 'ロドリ', ES, { dx: -40, a: 1 - sstep(.9, 1.2, c.tt) }); const t2 = ph('t30', 2); if (c.t < ph('t30', 1) + .1) word(c, '並ぶ', ph('t30', 0) + .95, { y: 440, size: 220, c: WHITE }); else { const k = ease.out(clamp((c.t - t2) / .16)); if (k > 0) { c.hud.num('1', 'm', 540, 470, { size: 430 - 70 * k, align: 'center', c: GOLD, a: k }); label(c, '前へ', 540, 570, c.t - t2 - .1, { size: 60, c: GOLD }); } } } }),
  // ---- if Rodri had kept running
  shot('if0', { grade: () => GREY, play: () => -.6, hud: c => maybe(c, .05) }),
  shot('if1', { grade: () => GREY, play: 0, mb: 3, look: c => { ghosts(c); }, cam: c => mixCam(IFC(-20, 30), IFC(0, 44), ease.io(c.u)), fx: (c, P) => { ring(c, 'rodri_g', P, GOLD, { r: 1.0, fill: .35, dash: 5 }); ifPath(c, P); }, hud: c => { maybe(c, 9); tag(c, 'rodri_g', 'ロドリ', GOLD, { t: c.tt - .2, dx: 60 }); } }),
  shot('if2', { grade: () => GREY, play: 0, mb: 3, look: c => { ghosts(c); }, cam: c => mixCam(IFC(0, 44), IFC(8, 54), ease.io(c.u)), fx: (c, P) => { ring(c, 'rodri_g', P, GOLD, { r: 1.0 + .25 * sstep(.2, .4, P), fill: .45, dash: 5 }); ifPath(c, P); ring(c, 'tanaka', P, WHITE, { r: .9 }); ballFx(c, { len: .3, r: .5, px: 22 }); }, hud: c => { maybe(c, 9); tag(c, 'rodri_g', 'ロドリ', GOLD, { dx: 60 }); word(c, 'ボールより 先', ph('t33', 1) + .15, { y: 560, size: 130, c: GOLD }); } }),
  // ---- the goal at real speed, nobody speaks; then once more from behind the net
  shot('real', { play: t => -2.35 + t, mb: 4, look: c => { hide(c, 'nico', 'gavi'); dim(c.film, .92, []); }, cam: c => { const o = { box: [40, 620, 1040, 1420] }, K = [VIEW([[-42.5, 16.5], [-53.5, -1], [-43.5, 1], [-53, 8]], -40, 20, o), VIEW([[-53.8, -6.8], [-53.5, 4.4], [-48.5, -6.6], [-48.5, 6.4]], -28, 15, o), VIEW([[-54.2, -2.6], [-54.2, 4.6], [-50, -2.2], [-50, 5]], -20, 12, o)], t = c.tt; return t < 1.9 ? mixCam(K[0], K[1], ease.io(clamp((t - .75) / 1.1))) : mixCam(K[1], K[2], ease.io(clamp((t - 2.35) / .9))); }, fx: (c, P) => { net(c, P); ballFx(c, { len: .16 }); if (P > NETT) { const k = sstep(NETT, NETT + .3, P); c.st.world.crowdU.uCheer.value.set(.12 + .9 * k, .12 + .9 * k); } }, hud: (c, P) => { const t = P - NETT; c.hud.flash(.3 * Math.exp(-Math.max(0, t) * 11) * (t >= 0 ? 1 : 0)); } }),
  shot('again', { play: 0, mb: 5, shutter: .45, look: c => { hide(c, 'olmo', 'pedri', 'ito', 'nico', 'gavi'); dim(c.film, .74, ['tanaka', 'mitoma', 'rodri']); glow(c.A.tanaka, .08); }, cam: c => ({ ...mixCam({ p: [-58.8, -1.2, 1.9], l: [-51.4, -3.0, .9], fov: 46, up: 0 }, { p: [-57.4, 3.4, 1.5], l: [-51.4, 2.1, 1.15], fov: 44, up: 0 }, ease.io(clamp(c.tt / 2.0))), sh: 16 }), fx: (c, P) => { net(c, P); hero(c, 'tanaka', P, { h: 0, a: .9 }); ballFx(c, { len: .22, r: .3, px: 16 }); spark(c, DOWN, (P - KNEE) / .10); } }),
  shot('chk2', { play: () => 3, hud: c => { place(c, '本物の映像　ゴールの確認中', clamp(c.tt / .15)); word(c, '確認中', X.chk2 + .25, { y: 400, size: 190 }); } }),
  // ---- the first decision was no goal
  shot('fair', { play: () => 3, hud: c => place(c, 'スペインの客席　本物の映像', clamp(c.tt / .15)) }),
  shot('fair2', { play: () => 3, hud: c => { place(c, '判定を待つ 選手たち', clamp(c.tt / .15)); word(c, 'ノーゴール？', ph('t35', 2) + .5, { y: 420, size: 150, c: ES }); } }),
  shot('win', { play: () => 3, hud: c => { score(c, clamp((c.tt - .1) / .14), '2 – 1', '後半6分　田中碧', { y: 430 }); place(c, '試合後の大画面　日本が1位', clamp((c.tt - .4) / .15)); } }),
  shot('next', { play: () => 3, hud: c => { place(c, 'この試合　客席からの映像', clamp(c.tt / .15)); word(c, '外へ 出そうな時', ph('t40', 1) - .05, { y: 325, size: 120 }); word(c, 'ゴール前を 見る', ph('t40', 2) + .05, { y: 505, size: 132, c: GOLD }); } }),
  // ---- the legs that did not stop
  shot('lawP', { play: () => 0 }),
  shot('lawR', { play: 0, mb: 5, shutter: .45, look: c => { hide(c, 'gk', 'carvajal', 'maeda', 'mitoma', 'olmo', 'pedri', 'ito'); dim(c.film, .60, ['tanaka']); glow(c.A.tanaka, .12); }, cam: c => ({ ...mixCam({ p: [-54.0, -.6, .95], l: [-50.4, 3.0, .95], fov: 44, up: .02 }, { p: [-53.9, .2, .80], l: [-51.2, 2.8, 1.0], fov: 46, up: .02 }, ease.io(c.u)), sh: 12 }), fx: (c, P) => { hero(c, 'tanaka', P, { h: 0 }); c.fx.trail(c.A.tanaka, -1.2, P, { c: GOLD, a: .95, w: .16 }); ballFx(c, { len: .2, r: .3, px: 16 }); spark(c, DOWN, (P - KNEE) / .10); }, hud: c => word(c, '止まらない', ph('t42', 1) + .1, { y: 420, size: 170, c: GOLD }) }),
  shot('last', { play: () => 3 }), shot('loop', { play: () => 3 }),
];
function SIDE(az, el, x0, x1) { return VIEW([[x0, 1.4], [x0, 8], [x1, 1.4], [x1, 8]], az, el, { box: [60, 600, 1020, 1270] }); }
function IFC(az, el) { return VIEW([[-52.5, -6.8], [-52.5, 6], [-46.5, -6], [-46.5, 7.2]], az, el, { box: [60, 760, 1020, 1400] }); }
function ghosts(c) { hide(c, 'rodri', 'olmo', 'pedri', 'gavi', 'nico', 'ito', 'balde', 'pau', 'busquets', 'kamada', 'carvajal', 'maeda', 'gk'); const g = c.A.rodri_g; g.visible = true; g.f.u.uGhost.value.set(1, .82, .35, .12); g.f.u.uAlpha.value = 1; glow(g, .25); dim(c.film, .46, ['tanaka', 'mitoma', 'rodri_g']); }
function ifPath(c, P) { const B = c.film.ball, L = count(24, (i, n) => B.pos(lerp(HOOK, KNEE, i / (n - 1)))); c.fx.ring(DOWN[0], DOWN[1], { r: .7, c: WHITE, w: .09, fill: .25 }); c.fx.path(L.map(p => p.slice(0, 2)), { c: WHITE, w: .12, dash: .5, a: .8 }); c.fx.trail(c.A.rodri_g, -.6, P, { c: GOLD, a: 1, w: .26 }); }
const STOP = 1.35;
const inv = clocks(shots, {
  [X.line0]: [[X.line0, -.24], [X.line0 + 1.55, 0], [X.ease, .09]],
  [X.ease]: [[X.ease, -.6], [X.ease + .5, -.5], [X.tanP, .6]],
  [X.tanR]: [[X.tanR, .05], [X.when, .80]],
  [X.mitR]: [[X.mitR, PASS], [X.mitR + .2, PASS + .1], [X.hook - .3, -.08], [X.hook, -.02]],
  [X.hook]: [[X.hook, -.42], [X.hook + STOP, 0], [X.rodP, .004]],
  [X.rod]: [[X.rod, -.32], [X.rod + 1.0, -.04], [X.sec, .10]],
  [X.sec]: [[X.sec, -.6], [X.sec + 1.0, -.55], [X.sec + 3.0, .6], [X.tanQ, .62]],
  [X.six]: [[X.six, -.6], [X.six + 1.0, .6], [X.beh, .63]],
  [X.beh]: [[X.beh, -1.66], [X.pass, -1.54]],
  [X.pass]: [[X.pass, -1.54], [X.pass + .9, -.06], [X.pass + 1.7, .04], [X.pass + 2.6, .6], [X.if0, .64]],
  [X.if1]: [[X.if1, -.6], [X.if1 + .8, -.52], [X.if2, -.06]],
  [X.if2]: [[X.if2, -.06], [X.if2 + 1.9, .38], [X.real, .72]],
  [X.again]: [[X.again, -.10], [X.again + 1.9, .86], [X.again + 2.7, KNEE + .06], [X.chk2, 1.36]],
  [X.lawR]: [[X.lawR, .02], [X.lawR + 2.5, .92], [X.last, KNEE + .05]],
});
// ---------------------------------------------------------------- real footage and photographs (credits: data/clips.json, data/photos.json)
const MEN = { colour: .9, dim: .38, blur: 7, con: 1.06 };
const LIVE = { push: .03, slam: .04, flash: .35, hud: 1, top: .30, topTo: .4, gain: 1.0, sat: 1.02 };
const TALL = { ...LIVE, box: [0, 285, 1080, 1350], edge: 150, foot: 150, wall: 1, back: .42 };
const BAND = { ...LIVE, box: [0, 430, 1080, 1060], edge: 110, foot: 110, wall: 1, back: .42, top: 0, topTo: 0 };
const FAN = { ...LIVE, box: [215, 470, 650, 692], edge: 0, foot: 0, wall: 1, back: .40, top: 0, topTo: 0, push: .02 };
const PHOTOS = [
  [0, X.line0, 'mitoma', { ...MEN, at: [560, 1000], k: 1.24, gain: 1.3, lift: .2, name: 0, hud: 1, push: .06, slam: 0, flash: 0, foot: 420 }],
  [X.tanP, X.tanR, 'tanaka_b', { ...MEN, at: [560, 860], k: .90, name: '田中碧', c: GOLD, hor: 1, nz: 250, nx: 540, ny: 420, ez: 80, push: .06 }],
  [X.when, X.chk, 'q_anthem', { ...LIVE, top: .5, topTo: .5 }],
  [X.chk, X.ball, 'e_check', { ...BAND, time: t => Math.min(.5, t * .28), push: .05 }],
  [X.red, X.box, 'q_maeda', { ...TALL, time: t => .6 + t }],
  [X.mitP, X.mitR, 'mitoma', { ...MEN, at: [560, 900], k: 1.10, name: '三笘', c: JP, hor: 1, nz: 290, nx: 540, ny: 430, ez: 84, push: .06 }],
  [X.rodP, X.rod, 'rodri_b', { ...MEN, at: [560, 860], k: 1.05, name: 'ロドリ', c: WHITE, hor: 1, nz: 250, nx: 540, ny: 400, ez: 80, push: .05 }],
  [X.tanQ, X.six, 'tanaka_c', { ...MEN, at: [560, 920], k: .70, name: '田中碧', c: GOLD, hor: 1, nz: 250, nx: 540, ny: 420, ez: 80, push: .06 }],
  [X.if0, X.if1, 'rodri_c', { ...MEN, colour: .15, at: [560, 900], k: 1.05, name: 0, hud: 1, push: .05 }],
  [X.chk2, X.fair, 'e_check', { ...BAND, time: t => Math.min(.5, .1 + t * .28), push: .05 }],
  [X.fair, X.fair2, 'm_up_s', { ...FAN, time: t => 3.2 + t * .41 }],
  [X.fair2, X.win, 'e_bibs', { ...BAND, time: t => .2 + t }],
  [X.win, X.next, 'e_table', { ...BAND, box: [0, 690, 1080, 720], time: t => .8 + t }],
  [X.next, ph('t40', 2) - .02, 'e_fans', { ...BAND, box: [0, 690, 1080, 720], time: t => .6 + t }], [ph('t40', 2) - .02, X.lawP, 'e_att', { ...BAND, box: [0, 690, 1080, 720], time: t => Math.min(1.72, .15 + t * .62) }],
  [X.lawP, X.lawR, 'tanaka_b', { ...MEN, at: [560, 860], k: .98, name: 0, hud: 1, push: .06 }],
  [X.last, X.loop, 'tanaka_a', { ...MEN, colour: .55, at: [540, 1040], k: .95, name: 0, dim: .28, blur: 12, push: .05, slam: .05, hud: 1 }],
  [X.loop, X.end, 'mitoma', { ...MEN, at: [560, 1010], k: 1.16, name: 0, hud: 1, push: .04, flash: .4, foot: 420 }],
];
export const SH = Object.fromEntries(Object.keys(X).filter(k => k !== 'end').map(k => [k, shots.find(s => s.a === X[k])]));
export { X, inv, NET, DOWN, T, VIEW, SIDE, IFC, LOW, LINE, OVERHEAD, REDS, DEF, ATT, hero, ring, net, way, abreast, sheet, ghosts, ifPath, nobody, cast, makeBall, setup };
const hit = (t, g = -4, o = {}) => [[t, 'tom', g, { wet: -8, ...o }], [t, 'sub', g - 3]], KICK = X.line0 + 1.55, WIN = X.real + 2.35 + NETT, HK = X.real + 2.35, TH = X.real + 2.35 + KNEE, CR = X.real + .85, mm = ph('t14', 1) + .55, arm = ph('t64', 1) + .85, m3 = ph('t26', 1) + .9, m25 = ph('t29', 1) + .55, m1 = ph('t30', 2), d1 = Math.max(X.box + .05, ph('t16', 1)), d2 = ph('t16', 2) + .05;
const sound = {
  // v4m.wav = the piece up to the "what if", silence, its hardest strike exactly when the ball is in the net (tools/music.py --join)
  music: { f: 'v4m.wav', at: 0, from: 0, duck: 7, g: [[0, 1], [X.line0, 0], [X.when, 0], [X.ball, -2], [mm - .1, -3], [mm, 0], [X.red, 0], [X.mitR, 1], [X.hook, 0], [X.hook + STOP - .02, -1], [X.hook + STOP + .05, -12], [X.rod, -9], [X.sec, -2], [X.six, 1], [X.beh, -2], [X.pass, 0], [X.if0 - .05, 0], [X.if0 + .15, -7], [X.real - .5, -9], [X.real - .02, -60], [WIN - .03, -60], [WIN - .005, .8], [X.again, -1], [X.chk2 - .05, -2], [X.chk2 + .1, -13], [X.win - .1, -12], [X.win, 1], [X.next, -1], [X.lawP, 0], [X.end - .5, 1], [X.end, -8]] },
  amb: [[0, 1], [X.line0, -3], [KICK, 2], [X.ease, -5], [X.tanP, -9], [X.tanR, -5], [X.when, 2], [X.chk, 1], [X.ball, -9], [X.top, -13], [X.red - .05, -12], [X.red + .05, 1], [X.box, -6], [X.mitP, -9], [X.mitR, -4], [X.hook, -5], [X.hook + STOP, -16], [X.rodP, -13], [X.rod, -9], [X.sec, -8], [X.tanQ, -10], [X.six, -8], [X.beh, -9], [X.pass, -6], [X.if0, -14], [X.if1, -17], [X.real - .1, -17], [X.real + .03, 1], [CR, 2], [HK, 4], [WIN, 6], [WIN + .25, 8], [X.again, 3], [X.chk2 - .05, 1], [X.chk2 + .1, -3], [X.fair, -2], [X.fair2, -3], [X.win - .05, -3], [X.win + .05, 5], [X.next, -2], [X.lawP, -8], [X.lawR, -5], [X.last - .05, -6], [X.last + .15, -13], [X.loop, -6], [X.end, 1]],
  mute: [[0, .5], [X.line0, .3], [KICK, 0], [X.ease, .5], [X.tanP, .9], [X.tanR, .4], [X.when, 0], [X.chk, 0], [X.ball, .8], [X.top, .95], [X.red, 0], [X.box, .6], [X.mitP, .8], [X.mitR, .4], [X.hook, .3], [X.hook + STOP, 1], [X.rodP, .9], [X.rod, .6], [X.sec, .7], [X.pass, .5], [X.if0, 1], [X.real - .05, 1], [X.real + .02, 0], [X.again, .5], [X.chk2, .2], [X.win, 0], [X.next, .2], [X.lawP, .8], [X.lawR, .5], [X.last, .9], [X.loop, .5], [X.end, 0]],
  sfx: [
    [0, 'cheer_m', -8, { len: 1.5, fi: .01, fo: .5, hp: 160 }], [.02, 'sub', -6], [.02, 'tom', -5, { wet: -8 }], [X.line0 - .02, 'swipe', -8, { peak: 1 }], [X.line0 + .1, 'vacuum', -9, { len: 1.3, fo: .2 }], [KICK, 'kick', 1, { rate: .9, wet: -6 }], ...hit(KICK, -3), [KICK + .05, 'gasp', -6],
    [X.ease - .02, 'swipe', -9, { peak: 1, rate: .8 }], [X.ease + .2, 'air', -9, { peak: .6, rate: .8 }], ...hit(ph('t62', 1) + .05, -4), [X.tanP - .02, 'shutter', -2], ...hit(X.tanP, -3), [X.tanP, 'gold', -7], [X.tanR - .02, 'swipe', -8, { peak: 1 }], ...steps(X.tanR + .1, X.when - .1, 6, -6),
    [X.when - .02, 'swipe', -9, { peak: 1 }], [X.when + .1, 'pop', -7], ...hit(X.when + .12, -3), [X.chk - .02, 'swipe', -9, { peak: 1 }], [X.chk + .1, 'pop2', -8], [X.ball - .02, 'swipe', -10, { peak: 1 }], [X.ball + .2, 'metal', -9, { peak: 1, rate: .8 }], ...hit(ph('t12', 1) + .25, -4), [X.top - .02, 'swipe', -11, { peak: 1, rate: .7 }], [X.top + .1, 'air', -7, { peak: .7, rate: .7 }], [ph('t14', 1) - .1, 'vacuum', -9, { len: .7, fo: .15 }], ...hit(mm, -1), [mm, 'gold', -5], [mm + .2, 'metal', -10, { peak: 1, rate: 1.1 }], [ph('t14', 2) - .1, 'pop', -9],
    [X.red - .02, 'swipe', -9, { peak: 1 }], [X.box - .02, 'swipe', -10, { peak: 1, rate: .8 }], ...count(10, i => [d1 + i * .11, 'pop2', -8 + i * .2, { rate: .85 + i * .04 }]), ...count(6, i => [d2 + i * .13, 'pop2', -7 + i * .3, { rate: 1.15 + i * .07 }]), ...hit(d2 + .65, -4),
    [X.mitP - .02, 'shutter', -2], ...hit(X.mitP, -3), [X.mitR - .02, 'swipe', -8, { peak: 1 }], ...steps(X.mitR + .1, X.hook - .3, 12, -8), [ph('t22', 1) + .4, 'pop', -8], [X.hook - .35, 'tom', -5, { wet: -8 }], [X.hook - .02, 'swipe', -9, { peak: 1 }], ...steps(X.hook + .1, X.hook + 1.1, 3, -8), [X.hook + STOP, 'kick', 1, { rate: .85, wet: -5 }], [X.hook + STOP + .03, 'stop', -2], ...hit(X.hook + STOP, -3),
    [X.rodP - .02, 'shutter', -3], ...hit(X.rodP, -4), [X.rod - .02, 'swipe', -10, { peak: 1, rate: .8 }], [X.rod + .3, 'cloth', -6], ...hit(arm, -3), [X.sec - .02, 'swipe', -10, { peak: 1, rate: .8 }], [X.sec + 1.1, 'air', -9, { peak: .7, rate: .8 }], ...hit(m3, -3), [m3, 'pop2', -6, { rate: .9 }], [X.tanQ - .02, 'shutter', -3], ...hit(X.tanQ, -4), [X.six - .02, 'swipe', -9, { peak: 1 }], ...hit(X.six + .25, -1), [X.six + .25, 'gold', -5], ...steps(X.six + .1, X.six + 1.0, 5, -7),
    [X.beh - .02, 'swipe', -10, { peak: 1, rate: .8 }], [ph('t29', 1) - .2, 'metal', -10, { peak: 1, rate: .85 }], ...hit(m25, -3), [X.pass + .05, 'air', -8, { peak: .5 }], ...steps(X.pass + .1, X.pass + .9, 6, -7), ...hit(ph('t30', 0) + .95, -4), ...steps(X.pass + 1.8, X.pass + 2.6, 4, -8), ...hit(m1, -1), [m1, 'gold', -5],
    [X.if0 - .01, 'shutter', -4, { rate: .8 }], [X.if0, 'swipe', -6, { peak: 1, rate: .7 }], [X.if0 + .02, 'stop', -4], [X.if1 - .02, 'swipe', -11, { peak: 1, rate: .7 }], ...steps(X.if1 + .8, X.if2 + 1.8, 6, -11), ...hit(ph('t33', 1) + .15, -3, { rate: .9 }),
    // the goal at real speed: the cross, the hook, the thigh, the net
    [X.real - .02, 'swipe', -9, { peak: 1 }], ...steps(X.real + .1, CR - .1, 4, -12), [CR, 'kick', 1, { wet: -5 }], [CR + .1, 'air', -8, { peak: .4 }], [CR + .5, 'gasp', -7], [HK, 'kick', 0, { rate: .85, wet: -5 }], [TH, 'kick', -3, { rate: .7, wet: -5 }], [WIN + .02, 'net', 1, { wet: -7 }], [WIN, 'sub2', -3, { fo: .8 }], [WIN + .01, 'cheer_l', 1, { fo: 2.0, len: 3.6, hp: 160 }], [WIN + .4, 'cheer_m', -4, { fo: 1.6 }],
    [X.again - .02, 'swipe', -10, { peak: 1 }], [X.again + .25, 'kick', -4, { rate: .7, wet: -5 }], [inv(X.again, KNEE), 'kick', -2, { rate: .6, wet: -5 }], ...hit(inv(X.again, KNEE), -4), [inv(X.again, NETT), 'net', -4, { wet: -7, rate: .8 }], [X.chk2 - .02, 'swipe', -9, { peak: 1, rate: .8 }], [X.chk2 + .05, 'stop', -3], ...hit(X.chk2 + .25, -3, { rate: .8 }), [X.chk2 + .4, 'heart', -6, { len: 1.3, fo: .2, lp: 300 }],
    [X.fair - .02, 'swipe', -10, { peak: 1 }], [X.fair + .5, 'heart2', -9, { len: 1.6, fo: .3, lp: 280 }], [X.fair2 - .02, 'swipe', -10, { peak: 1 }], ...hit(ph('t35', 2) + .5, -4), [X.win - .02, 'swipe', -8, { peak: 1 }], [X.win + .02, 'cheer_l', -1, { fo: 1.4, len: 3.2, hp: 160 }], [X.win + .1, 'pop', -6], ...hit(X.win + .1, -1), [X.win + .1, 'gold', -6],
    [X.next - .02, 'swipe', -9, { peak: 1 }], ...hit(ph('t40', 1) - .05, -4), ...hit(ph('t40', 2) + .05, -3), [ph('t40', 2) + .05, 'gold', -8], [X.lawP - .02, 'shutter', -3], ...hit(X.lawP, -4), [X.lawR - .02, 'swipe', -9, { peak: 1 }], ...steps(X.lawR + .2, X.lawR + 2.5, 7, -7), ...hit(ph('t42', 1) + .1, -2), [inv(X.lawR, KNEE), 'kick', -3, { rate: .7, wet: -5 }],
    [X.last - .02, 'shutter', -3], ...hit(X.last, -4), ...hit(ph('l16', 1), -2), [ph('l16', 1), 'gold', -5], [X.loop - .02, 'swipe', -9, { peak: 1 }],
  ],
};
export default { name: 'mitoma', TL, sound, whips: [[X.mitR, -1, .8], [X.if1, 1, 1.1]], photos: PHOTOS, tracks: T, cast, face: t => { const k = [[-4.4, -30.6, 8.2], [-3.5, -37, 14], [-1.5, -43.6, 14.6], [-.6, -50.3, -1], [0, -52.6, -5.9], [1.05, -51.9, 2], [3, -53.6, 1.6]]; let i = 0; while (i < k.length - 2 && t > k[i + 1][0]) i++; const u = clamp((t - k[i][0]) / (k[i + 1][0] - k[i][0])); return [lerp(k[i][1], k[i + 1][1], u), lerp(k[i][2], k[i + 1][2], u)]; }, ball: makeBall, setup, world: { home: ['#1f49b5', '#eef1f7', '#173a94'], away: ['#c4212c', '#f0c53a', '#a81a25'] }, shots,
  over: (c, P) => { const t = c.t, h = c.hud;
    if (t < X.ease || t >= X.loop) { h.title([['日本 2–1 スペイン', 62, '#e6edfa', 2]], 150, { t: 9 }); h.title([['三笘の1ミリ', 176, WHITE]], 350, { t: 9 }); h.title([['なぜ、点になった？', 110, GOLD]], 556, { t: 9, ez: 54 }); }
    else if (t < X.last) h.bug(sstep(X.ease, X.ease + .3, t));
    if (t >= X.last && t < X.loop) { const m = ph('l16', 1); h.title([['ボールの外側に', 112]], 330, { t: t - at('l16') + .05, ez: 44 }); h.title([['もう一人の主役がいる', 100, GOLD]], 520, { t: t - m + .05, ez: 44 }); }
    captions(c, TL, ['l16', ...(t < X.ease ? ['t61#0'] : [])]); } };
