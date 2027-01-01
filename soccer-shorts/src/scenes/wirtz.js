// 7 September 2025, World Cup qualifier in Cologne, Germany 3-1 Northern Ireland: Wirtz's free kick, minute 72.  Why does the keeper not get there?  Three white shirts stand in the gap beside the wall and hide the moment of the strike.
// Play clock 0 = the strike.  .97 goal.  Tracks measured from a supporter's film (stand behind this goal, CC BY) between -1.5 and 1.2 (data/wirtz.json); outside of that they run on evenly.
import tracks from '../../data/wirtz.json';
import { GER25, NIR25, GK, REF, HAIR, sk } from './kits.js';
import { Ball, fly, free, meet, jointAt } from '../engine/ball.js';
import { turn, W3, keyed, POSES } from '../engine/player.js';
import { mixCam, orbit, fit } from '../engine/film.js';
import { clamp, lerp, sstep, ease } from '../engine/util.js';
import { dense } from '../engine/track.js';
import { plan, timeline, captions, dim, glow, headOf, dive, ballFx, GOLD } from './common.js';
import { WHITE, PI, C, hold, clocks, hide, mid, count, arms, cheer, spark, netHit, word, label, maybe, steps, GREY } from './helpers.js';

export const KICK = 0, GOAL = .97, NETT = 1.055, SEEN = .29, GE = "#eef2ff", NI = "#8df0b4"; const LC = "#e9ecf4", RC = "#1f9a57";
const T = { ...tracks };
const still = (x, y) => dense([[-5, x, y], [5, x, y]], -5, 5);
// "what if": the wall is three men longer and closes the gap itself
const GH = { g1: [37.68, 3.33], g2: [37.58, 2.76], g3: [37.48, 2.19] }; for (const k in GH) T[k] = still(...GH[k]);
const { floored, dive: leap } = POSES, rise = (a, h) => s => h * Math.max(0, 1 - (s / a) ** 2);
const faceBall = (k, w = 1, b = 29.35, d = 5.76) => t => { const q = T[k], i = clamp((t - q.t0) / q.dt, 0, q.x.length - 1) | 0; return [Math.atan2(b - q.x[i], -(d - q.y[i])), w * (1 - sstep(.5, .9, t))]; };
// hands low in front of the body, like every wall
// flat on the ground behind the wall, head toward -y
const LIE = { roll: -1.50, j: { LeftUpLeg: [-.10, 0, -.05], RightUpLeg: [-.18, 0, .86], LeftLeg: [.14, 0, 0], RightLeg: [.30, 0, 0], LowerBack: [.06, 0, 0], LeftArm: [-.35, 0, 2.5], RightArm: [-.45, 0, 0], RightForeArm: [-.6, 0, .3], Neck: [.05, 0, -.10] } };
const WALL = { j: { LeftArm: [-.42, 0, -.10], RightArm: [-.42, 0, .10], LeftForeArm: [-.35, 0, -.62], RightForeArm: [-.35, 0, .62], Neck: [-.05, 0, 0] } };
const HOP = { j: { ...WALL.j, LeftUpLeg: [.10, 0, .03], RightUpLeg: [.10, 0, -.03], LeftLeg: [.30, 0, 0], RightLeg: [.30, 0, 0], LeftFoot: [.5, 0, 0], RightFoot: [.5, 0, 0], Neck: [-.22, 0, 0] } };
const wall = (h = .42) => [keyed([[-5, WALL], [.10, WALL], [.28, HOP], [.52, HOP], [.72, WALL], [1.1, WALL]], { in: .3, out: .5 }), { at: .38, before: .27, after: .27, in: .05, out: .05, y: rise(.27, h), pose: () => {} }];
const DUCK = k => ({ pitch: .20 * k, j: { LeftUpLeg: [-1.25 * k, 0, .14], RightUpLeg: [-1.05 * k, 0, -.14], LeftLeg: [1.55 * k, 0, 0], RightLeg: [1.45 * k, 0, 0], LeftFoot: [-.35 * k, 0, 0], RightFoot: [-.3 * k, 0, 0], LowerBack: [.62 * k, 0, 0], Spine: [.34 * k, 0, 0], Neck: [.35 * k, 0, 0], LeftArm: [-.9 * k, 0, .15], RightArm: [-.9 * k, 0, -.15], LeftForeArm: [-.8 * k, 0, 0], RightForeArm: [-.8 * k, 0, 0] } });
const SET = { pitch: .12, j: { LeftUpLeg: [-.62, 0, .18], LeftLeg: [.88, 0, 0], RightUpLeg: [-.62, 0, -.18], RightLeg: [.88, 0, 0], LowerBack: [.25, 0, 0], LeftArm: [-.35, 0, .45], RightArm: [-.35, 0, -.45] } };
const LOW = { pitch: .16, j: { LeftUpLeg: [-.85, 0, .10], LeftLeg: [1.2, 0, 0], RightUpLeg: [-.80, 0, -.40], RightLeg: [.95, 0, 0], LowerBack: [.34, 0, 0], LeftArm: [-.5, 0, .45], RightArm: [-.6, 0, -.60] } };
// both hands go to the top corner on his right;  k = how far he has tipped over
const REACH = (k, air = 0) => ({ roll: 1.36 * k, air, j: { RightUpLeg: [-.25, 0, -.06], RightLeg: [.30, 0, 0], LeftUpLeg: [-.15, 0, .22], LeftLeg: [.35, 0, 0], RightFoot: [.5, 0, 0], LeftFoot: [.5, 0, 0], LowerBack: [.04, 0, -.12], Spine: [.02, 0, -.10], RightArm: [-.15, 0, -3.02], LeftArm: [-.20, 0, 3.02], RightForeArm: [0, 0, 0], LeftForeArm: [0, 0, 0], Neck: [-.05, 0, -.15] } });
const back = (o = {}) => NIR25('', HAIR.br, o);

const cast = [
  C('wirtz', 'eur_std', GER25(17, HAIR.br, { beard: .08 }), 'G', 'ヴィルツ', { turn: 11, yaw: t => [lerp(1.75, 1.30, sstep(-.5, -.05, t)), hold(t, -.35, .40, .4, .4)], acts: [{ clip: 'kick2', c: 2.93, at: KICK, before: .42, after: .46, in: .24, out: .5 }, arms(3.0, { before: 1, after: 3, up: 1.4 })] }),
  C('gor', 'eur_std', GER25(8, HAIR.db), 'G', '8番', { turn: 9, yaw: t => [-1.35, 1 - sstep(.1, .5, t)], acts: [keyed([[-.50, DUCK(0)], [-.12, DUCK(.45)], [.22, DUCK(.9)], [.52, DUCK(.35)], [.8, DUCK(0)]], { in: .1, out: .3 })] }),
  C('nine', 'eur_tall', GER25(9, HAIR.bl, { boots: '#e9ebee', scale: .99 }), 'G', '9番', { turn: 8, yaw: t => [-1.38, 1 - sstep(.45, .9, t)] }),
  C('rud', 'afr_std', GER25(2, HAIR.bk, { skin: sk.dk, beard: .6, scale: 1.02 }), 'G', 'リュディガー', { turn: 8, yaw: () => [-1.40, 1], acts: [keyed([[-.42, DUCK(0)], [-.02, DUCK(.30)], [.36, DUCK(1)], [.62, DUCK(.55)], [.95, DUCK(0)]], { in: .1, out: .3 })] }),
  C('gl1', 'eur_std', GER25('', HAIR.br), 'G', '', {}), C('gl2', 'afr_std', GER25('', HAIR.bk, { skin: sk.br }), 'G', '', {}), C('run', 'eur_std', GER25('', HAIR.db), 'G', '', {}), C('stand', 'eur_std', GER25('', HAIR.db), 'G', '', { yaw: () => [1.35, 1] }), C('tah', 'afr_std', GER25(4, HAIR.bk, { skin: sk.dk2 }), 'G', '', { yaw: () => [1.5, 1] }), C('kim', 'eur_std', GER25(6, HAIR.lb), 'G', '', { yaw: () => [1.7, 1] }),
  C('price', 'eur_std', NIR25(14, HAIR.br), 'N', '', { yaw: faceBall('price'), acts: wall(.38) }), C('four', 'eur_tall', NIR25(4, HAIR.db, { scale: .99 }), 'N', '', { yaw: faceBall('four'), acts: wall(.42) }), C('mcn', 'eur_std', NIR25(17, HAIR.lb, { scale: 1.02 }), 'N', '', { yaw: faceBall('mcn'), acts: wall(.42) }), C('brad', 'eur_std', NIR25(2, HAIR.br), 'N', '', { yaw: faceBall('brad'), acts: wall(.40) }),
  C('lie', 'eur_std', NIR25('', HAIR.db, { boots: '#e23a34' }), 'N', '', { yaw: () => [-PI / 2, 1], acts: [keyed([[-9, LIE], [9, LIE]], { in: .01, out: .01, abs: 1 })] }),
  C('dev', 'eur_std', NIR25(15, HAIR.db), 'N', '', { yaw: faceBall('dev') }),
  C('hume', 'eur_std', NIR25(5, HAIR.br), 'N', '', { turn: 10, yaw: t => [-1.25, 1 - sstep(.1, .4, t)], acts: [keyed([[-5, DUCK(.5)], [-.5, DUCK(.5)], [-.1, DUCK(.95)], [.12, DUCK(.80)], [.40, DUCK(.25)], [.6, DUCK(0)]], { in: .1, out: .25 })] }),
  C('na', 'eur_std', back(), 'N', '', { yaw: faceBall('na', .8) }), C('nb', 'eur_std', back({ hair: HAIR.db }), 'N', '', { yaw: faceBall('nb', .8) }), C('n19', 'eur_std', NIR25(19, HAIR.br), 'N', '', { yaw: faceBall('n19') }),
  C('gk', 'gk_eur', GK(1, '#ee4a5c', HAIR.db, { shirt2: '#b8202f', shorts: '#d22a3a', socks: '#d22a3a', socks2: '#a81c2a', num: '#ffffff', glove: '#f0f2c8', boots: '#eceb9c', beard: .3 }), 'N', '', { crouch: .6, yaw: t => [-1.85, 1],
    acts: [keyed([[-5, SET], [.20, SET], [.46, LOW], [.70, REACH(.24)], [.86, REACH(.50, .22)], [.97, REACH(.62, .36)], [1.16, REACH(.84, .30)], [1.40, leap('Right', 1.0, .06)], [1.62, floored('Right')], [6, floored('Right')]], { in: .22, out: .6 })] }),
  C('ref', 'eur_std', REF('#e8d83a'), 'R', '', { yaw: () => [1.3, 1] }),
  ...Object.keys(GH).map((k, i) => C(k, i % 2 ? 'eur_tall' : 'eur_std', NIR25([7, 10, 20][i], [HAIR.db, HAIR.br, HAIR.lb][i]), 'N', '', { yaw: () => [-1.42, 1], acts: wall(.40) }, { ghost: true })),
];
const ghosts = Object.keys(GH), THREE = ['gor', 'nine', 'rud'], FOUR = ['price', 'four', 'mcn', 'brad'];

// ---------------------------------------------------------------- ball: measured path (103 km/h, over the wall at 2.46 m, under the bar)
const B0 = [29.35, 5.76, .11], V = [26.438, -4.292, 9.779], ACC = [-5.305, 2.342, -17.798], JRK = 6.445, at3 = s => B0.map((v, i) => v + V[i] * s + .5 * ACC[i] * s * s + (i === 2 ? JRK * s * s * s / 6 : 0));
const G = at3(GOAL), NET = [54.35, G[1] + .22, 2.02];
function makeBall() {
  const B = new Ball([free(-60, KICK, () => B0, { spin: 0 }), { ...free(KICK, GOAL, t => at3(t - KICK), { spin: 7 }), air: true }, fly(GOAL, NETT, G, NET, { spin: 3 }),
    free(NETT, 60, t => { const s = t - NETT, u = 1 - Math.exp(-s * 3); return [NET[0] - .5 * u, NET[1] + .12 * u, .11 + Math.max(0, NET[2] - .11 - 4.4 * s * s)]; })]); return B;
}
function setup(film) { const A = film.A; meet(A.wirtz, KICK, film.ball.pos(KICK), { side: 'Right', w: .30 }); for (const k of ghosts) { A[k].f.mesh.renderOrder = 4.7; A[k].f.pre.renderOrder = 4.6; } }

// ---------------------------------------------------------------- the seat of the supporter who filmed it, at the strike (single picture, +-0.1 m)
const CAM = { C: [98.429, 7.129, 25.904], D: [-.89964, -.1192, -.42004], roll: -.00735, f: 4222.9 };
const seat = (crop, box, W, H) => { const s = box[2] / crop[2], f = CAM.f * s; return { p: CAM.C, l: CAM.C.map((v, i) => v + CAM.D[i] * 60), fov: 2 * Math.atan(H / 2 / f) * 180 / PI, roll: CAM.roll, side: ((960 - crop[0]) * s + box[0] - W / 2) / (W / 2), up: (H / 2 - ((540 - crop[1]) * s + box[1])) / (H / 2), sh: 40, near: 30 }; };
// drawing on the frozen real picture: everything that is not grass stays in front of the lines
const onReal = (c, cam, [x, y, w, h], draw) => { c.film.setCam(c.cam, cam); const g = c.hud.g, K = g.getTransform().a, X = Math.round(x * K), Y = Math.round(y * K), ww = Math.round(w * K), hh = Math.round(h * K), I = g.getImageData(X, Y, ww, hh), d = I.data; for (let i = 0; i < d.length; i += 4) { const r = d[i], e = d[i + 1], b = d[i + 2]; d[i + 3] = 255 * clamp((e - Math.max(r, b) - 8) / 14); }
  const m = onReal.m ||= document.createElement('canvas'), q = onReal.q ||= document.createElement('canvas'); for (const v of [m, q]) if (v.width !== ww || v.height !== hh) { v.width = ww; v.height = hh; } m.getContext('2d').putImageData(I, 0, 0); const o = q.getContext('2d'); o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, ww, hh); o.setTransform(K, 0, 0, K, -x * K, -y * K); draw(o, p => c.hud.proj(p, c.cam)); o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'destination-in'; o.drawImage(m, 0, 0); g.drawImage(q, x, y, w, h); };
const ringOn = (o, P, [x, y], col, k, r = .85, w = 7) => { if (k <= 0) return; o.save(); o.globalAlpha = Math.min(1, k); o.beginPath(); for (let i = 0; i <= 48; i++) { const a = i / 48 * 2 * PI, q = P([x + r * k * Math.cos(a), y + r * k * Math.sin(a), 0]); i ? o.lineTo(q.x, q.y) : o.moveTo(q.x, q.y); } o.closePath(); o.fillStyle = col + '66'; o.fill(); o.lineWidth = w; o.strokeStyle = col; o.stroke(); o.restore(); };
const spotOn = (c, cam, p, r, col, k, w = 8) => { if (k <= 0) return; c.film.setCam(c.cam, cam); const q = c.hud.proj(p, c.cam), g = c.hud.g; g.save(); g.globalAlpha = Math.min(1, k); g.lineWidth = w; g.strokeStyle = col; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 12; g.beginPath(); g.arc(q.x, q.y, r * (1.5 - .5 * Math.min(1, k)), 0, 2 * PI); g.stroke(); g.restore(); return q; };

// ---------------------------------------------------------------- what the keeper sees
const EYE = [51.52, -.70, 1.58], GAP = [37.62, 3.15];
const eye = (o = {}) => ({ p: EYE, l: [37.6, 3.20, 1.42], fov: 27, up: .02, near: .3, sh: 22, ...o });

// ---------------------------------------------------------------- cuts and voice, laid on the beats of the music (one beat = 0.632 s)
const b = .632, { X, TL, shot } = plan([
  ['cov', 4 * b, ['u01', .08]], ['hand', 4 * b],
  ['why', 3 * b, ['v03', .05]], ['eye0', 3 * b], ['fz', 3 * b, ['v04', .10]], ['dive', 5 * b],
  ['ami', 4 * b, ['u03', .12]], ['dist', 5 * b], ['wallR', 3 * b, ['v12', .12]], ['wall', 5 * b], ['win', 8 * b, ['u05', .15]],
  ['three', 7 * b, ['v18', .20]], ['num', 3 * b, ['v19', .06]], ['rudP', 3 * b], ['eye', 6 * b, ['v21', .25]], ['nosee', 4 * b, ['v22', .10]],
  ['strike', 6 * b, ['v26', .15]], ['seen', 4 * b, ['v28', .20]], ['seenR', 2 * b], ['fly', 6 * b, ['u07', .15]],
  ['if1', 4 * b, ['u08', .12]], ['if2', 6 * b],
  ['real', 7 * b], ['joy', 7 * b],
  ['fair', 4 * b, ['u09', .10]], ['save', 3 * b], ['next', 6 * b, ['u10', .15]],
  ['law', 7 * b, ['v41', .12]], ['last', 5 * b, ['l16', .12]], ['loop', b],
]);
const { at, end, ph } = timeline(TL);

const BOX = [0, 480, 1080, 900], CROP = [435, 30, 1110, 925], SEAT = seat(CROP, BOX, 1080, 1920), SCAN = .5;
const SQ = [0, 470, 1080, 1098], HSEAT = seat([495, 165, 900, 915], SQ, 1080, 1920), FSEAT = seat([562.5, 67.5, 900, 915], SQ, 1080, 1920), WSEAT = seat([832.5, 105, 900, 915], SQ, 1080, 1920);
// heads and feet in the real picture of the wall (half a second before the strike)
const WT = -.44, head = (c, n, z = 1.95) => [...c.A[n].at(WT), z];
const veil = (c, a, y) => { const g = c.hud.g, G = g.createLinearGradient(0, 0, 0, y); G.addColorStop(0, `rgba(4,8,22,${a})`); G.addColorStop(.7, `rgba(4,8,22,${a * .8})`); G.addColorStop(1, 'rgba(4,8,22,0)'); g.fillStyle = G; g.fillRect(0, 0, c.hud.W, y); };
const net = (c, P) => netHit(c, P - GOAL - .05, 1, NET, .5);
const ring = (c, k, P, col, o = {}) => c.fx.ring(...c.A[k].at(P), { r: .9, c: col, w: .08, ...o });
const score = (c, a, s, sub, o = {}) => c.hud.score({ a, y: 480, top: '2025年9月　ワールドカップ欧州予選', l: 'ドイツ', r: '北アイルランド', s, lc: LC, rc: RC, rs: 40, sub, ...o });
// from behind this goal, like the supporter: what is left in the real picture is left in 3D
const BEHIND = (pt, az, el, o = {}) => fit(pt.map(p => (p.length > 2 ? p : [...p, 0])), az, el, { fov: 36, box: [70, 660, 1010, 1330], ...o });
const sight = (c, k, o = {}) => k > 0 && c.fx.path([[51.5, -.7], [lerp(51.5, B0[0], k), lerp(-.7, B0[1], k)]], { c: WHITE, w: .12, dash: .8, a: .95, ...o });
const ghost = (c, k, a = 1) => { const g = c.A[k]; g.visible = true; g.f.u.uGhost.value.set(.5, 1, .7, .12); g.f.u.uAlpha.value = a; glow(g, .22, NI); };
const far = c => hide(c, 'ref', 'stand', 'tah', 'kim', 'gl1', 'gl2', 'run', 'na', 'nb');
const lit = (c, ks, k, col = GE) => { for (const n of ks) glow(c.A[n], k, col); };
const WIN3 = [[36.6, 1.7], [36.6, 5.3], [38.8, 1.7], [38.8, 5.3], [37, 3.3, 2.1]];
const clock = (c, s, o = {}) => c.hud.num(s.toFixed(1), '秒', 540, 440, { size: 300, align: 'center', c: GOLD, ...o });

// where the ball lies, unseen
const quest = (c, t, p = [29.35, 5.76, .5]) => { const k = ease.back(clamp(t / .25)); if (k <= 0) return; const q = c.hud.proj(p, c.cam), g = c.hud.g; g.save(); g.globalAlpha = Math.min(1, k); g.lineWidth = 10; g.strokeStyle = GOLD; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 16; g.beginPath(); g.arc(q.x, q.y, 96 * k, 0, 2 * PI); g.stroke(); g.restore(); c.hud.text('？', q.x, q.y + 48, { font: '900 140px "Zen Kaku Gothic New"', align: 'center', c: GOLD, stroke: 12 }); };
// the gap between the last man of the wall and the next one, as a window
const pane = (c, k, P) => { if (k <= 0) return; const A = c.A.brad.at(P), D = c.A.dev.at(P), a = [A[0] + .05, A[1] - .30], d = [D[0] + .05, D[1] + .30], z1 = .08, z2 = lerp(.08, 1.85, k), q = [[...a, z1], [...a, z2], [...d, z2], [...d, z1]].map(p => c.hud.proj(p, c.cam)), g = c.hud.g; g.save(); g.beginPath(); q.forEach((v, i) => (i ? g.lineTo(v.x, v.y) : g.moveTo(v.x, v.y))); g.closePath(); g.fillStyle = 'rgba(255,196,70,.26)'; g.fill(); g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = GOLD; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 10; g.stroke(); g.restore(); };

// the slowed clip (3 x) of the flight: seconds of the clip, and the play clock that belongs to it
const flyC = t => Math.min(3.45, .24 + t * .96), flyP = t => flyC(t) / 3 - .12, flyT = P => X.fly + ((P + .12) * 3 - .24) / .96;

const shots = [
  shot('cov', { play: () => .9 }),
  // the hand and the ball in the real picture
  shot('hand', { play: () => .9, hud: c => { const k = ease.back(clamp((c.tt - 1.05) / .25)); spotOn(c, HSEAT, [52.4, 2.5, 2.1], 92, GOLD, k); if (c.tt > 1.05) c.hud.num('30', 'cm', 540, 450, { size: 270 + 60 * (1 - clamp((c.tt - 1.05) / .16)), align: 'center', c: GOLD, a: clamp((c.tt - 1.05) / .1) }); } }),
  shot('why', { play: () => 0, cam: () => SEAT, hud: c => { } }),
  shot('eye0', { play: t => -.25 + .05 * t, mb: 2, look: c => { hide(c, 'gk'); dim(c.film, .62, THREE); lit(c, THREE, .05); }, cam: c => eye({ fov: lerp(30, 27, ease.io(c.u)) }), hud: c => word(c, '見えない', X.eye0 + .35, { y: 420, size: 190, c: GOLD }) }),
  // ---- the same picture, real and then in 3D from the same seat
  shot('fz', { play: () => 0, cam: () => SEAT, hud: c => { const q = i => ease.back(clamp((c.tt - .45 - i * .22) / .24)); if (c.tt < 3 * b - .02) { onReal(c, SEAT, BOX, (o, P) => THREE.forEach((n, i) => ringOn(o, P, c.A[n].at(0), GOLD, q(i), .55, 7))); spotOn(c, SEAT, [37.05, 3.3, 1.0], 78, GOLD, q(3)); if (c.tt > 1.1) label(c, 'この三人', 840, 560, c.tt - 1.1, { size: 74, c: GOLD }); } } }),
  shot('dive', { play: t => -.02 - .25 * ease.io(clamp((t - 1) / 1)), mb: 3, look: c => { const k = sstep(.5, 1.1, c.tt); dim(c.film, lerp(1, .45, k), THREE); lit(c, THREE, .07 * k); if (k > .5) far(c); }, cam: (c, P) => { const to = { ...BEHIND(WIN3, 14, 16, { fov: 30 }) }, d = 1.4; return c.tt >= d ? mixCam(to, BEHIND(WIN3, 4, 12, { fov: 30 }), ease.io(clamp((c.tt - d) / 1.8))) : { ...dive(SEAT, to, c.tt, d), near: Math.max(.2, 30 - 50 * ease.io5(c.tt / d)) }; },
    fx: (c, P) => { const k = i => ease.back(clamp((c.tt - 1.1 - i * .15) / .3)); THREE.forEach((n, i) => k(i) > 0 && ring(c, n, P, GOLD, { r: .48 * k(i), fill: .35, w: .07 })); }, hud: c => word(c, '三人', X.dive + 1.5, { y: 430, size: 210, c: GOLD }) }),
  // ---- minute 69: 2-1;  then the place of the free kick
  shot('ami', { play: () => -1, hud: c => score(c, clamp((c.tt - .1) / .14), '2 – 1', '後半24分　アミリ', { y: 430 }) }),
  shot('dist', { play: t => -1.5 + .2 * t, mb: 2, look: c => { dim(c.film, .6, ['wirtz']); hide(c, 'ref'); }, cam: c => mixCam({ p: [78, 9, 22], l: [41, 2.4, 0], fov: 46, sh: 40, near: 1 }, { p: [72, -4, 27], l: [41.5, 1.8, 0], fov: 46, sh: 40, near: 1 }, ease.io(c.u)), fx: (c, P) => { const k = ease.io(clamp((c.t - ph('u03', 2) + .1) / .7)); c.fx.ring(B0[0], B0[1], { r: .7, c: GOLD, w: .1 }); if (k > 0) c.fx.path([[B0[0], B0[1]], [lerp(B0[0], 52.4, k), lerp(B0[1], 0, k)]], { c: GOLD, w: .24, a: 1, head: 1.2 }); }, hud: c => { const q = c.t - ph('u03', 2) - .55; if (q > 0) c.hud.num('24', 'm', 540, 450, { size: 360 - 60 * ease.out(clamp(q / .16)), align: 'center', c: GOLD, a: clamp(q / .1) }); } }),
  // ---- the wall: four, and one on the ground behind them
  shot('wallR', { play: () => WT, cam: () => WSEAT, hud: c => { const q = i => ease.back(clamp((c.t - at('v12') - .06 - i * .14) / .2)), u = c.t - ph('v12', 1); onReal(c, WSEAT, SQ, (o, P) => { FOUR.forEach((n, i) => ringOn(o, P, c.A[n].at(WT), NI, q(3 - i), .55, 7)); ringOn(o, P, [38.75, 4.3], GOLD, ease.back(clamp(u / .25)), 1.15, 9); }); const n = clamp(Math.floor((c.t - at('v12') - .06) / .14) + 1, 0, 4); if (n > 0) c.hud.num(String(n), '人', 540, 430, { size: 250, align: 'center', c: NI }); [...FOUR].reverse().forEach((m, i) => { const k = q(i), v = c.hud.proj(head(c, m, 2.12), c.cam); if (k > 0) c.hud.text(String(i + 1), v.x, v.y, { font: `700 ${56 * k}px "Barlow Condensed"`, align: 'center', c: NI, stroke: 9 }); }); if (u > .12) { const v = c.hud.proj([38.75, 4.3, 0], c.cam); label(c, '＋1人', v.x, v.y + 100, u - .12, { size: 66, c: GOLD }); } } }),
  shot('wall', { play: t => -1.2 + .1 * t, mb: 2, look: c => { hide(c, 'ref', 'stand', 'tah', 'kim', 'run', ...THREE); dim(c.film, .55, ['lie', ...FOUR]); glow(c.A.lie, .22 * sstep(0, .4, c.tt), NI); }, cam: c => { const A = [[37.2, 2.9], [37.2, 6.9], [39.6, 2.9], [39.6, 6.9], [38.5, 4.9, 2.2]]; return mixCam(BEHIND(A, 24, 16, { fov: 30 }), BEHIND(A, 10, 30, { fov: 30 }), ease.io(c.u)); }, fx: (c, P) => FOUR.forEach(n => ring(c, n, P, NI, { r: .46, fill: .35, w: .07 })),
    hud: c => { if (c.t < ph('v12', 2)) c.hud.tag([38.7, 4.3, .55], 'ねて ふさぐ', c.cam, { c: NI, size: 58, big: 1, t: c.tt - .15 }); word(c, '下も ふさぐ', ph('v12', 2) + .05, { y: 420, size: 140, c: NI }); } }),
  // ---- the gap between the wall and the next man: the keeper's window
  shot('win', { play: t => -1.2 + .05 * t, mb: 2, look: c => { far(c); hide(c, 'lie', ...THREE); dim(c.film, .6, ['gk']); glow(c.A.gk, .08, '#ff9aa6'); }, cam: c => { const a = [[28, 6.6], [28, 4.6], [53, 2.6], [53, -3.4]], z = [[35.6, .9], [35.6, 5.3], [40.2, .9], [40.2, 5.3]]; return mixCam(mixCam(BEHIND(a, 22, 22), BEHIND(a, 4, 34), ease.io(clamp(c.tt / 2))), BEHIND(z, 6, 24, { fov: 32 }), ease.io(clamp((c.t - ph('u05', 1) + .1) / 1.0))); }, fx: (c, P) => { sight(c, ease.io(clamp((c.t - ph('u05', 2) + 1.9) / .9))); },
    hud: (c, P) => { pane(c, ease.io(clamp((c.t - ph('u05', 1) - .25) / .4)), P); word(c, 'せまい窓', ph('u05', 1) + .5, { y: 420, size: 176, c: GOLD }); c.hud.tag(headOf(c.A.gk), 'キーパー', c.cam, { c: '#ffb3bb', size: 56, big: 1, t: c.tt - .3 }); } }),
  // ---- and three white shirts stand in it
  shot('three', { play: t => -1.3 + .1 * t, mb: 2, look: c => { far(c); hide(c, 'lie'); dim(c.film, .5, [...THREE, 'gk']); THREE.forEach((n, i) => { const k = clamp((c.t - ph('v18', 1) - i * .28) / .2); c.A[n].visible = k > 0; glow(c.A[n], .10 + .5 * (1 - k)); }); }, cam: c => { const z = [[35.8, 1.1], [35.8, 5.1], [39.8, 1.1], [39.8, 5.1], [37, 3, 2]]; return mixCam(BEHIND(z, 10, 24, { fov: 32 }), BEHIND(z, -6, 14, { fov: 32 }), ease.io(c.u)); }, fx: (c, P) => { sight(c, 1, { a: .7 }); THREE.forEach((n, i) => { const k = ease.back(clamp((c.t - ph('v18', 1) - i * .28) / .3)); if (k > 0) ring(c, n, P, GOLD, { r: .48 * k, fill: .4, w: .07 }); }); }, hud: c => word(c, '白いシャツ 三人', ph('v18', 1) + .75, { y: 420, size: 122, c: GOLD }) }),
  // the same three in the real picture: 8 and 9 can be read on their backs
  shot('num', { play: () => WT, cam: () => WSEAT, hud: c => { const t = c.tt; onReal(c, WSEAT, SQ, (o, P) => THREE.forEach((n, i) => ringOn(o, P, c.A[n].at(WT), GOLD, ease.back(clamp((t - .1 - i * .5) / .25)), .5, 7))); c.hud.tag(head(c, 'gor', 2.1), '8番', c.cam, { c: GOLD, size: 72, big: 1, t: t - .12, dx: -110 }); c.hud.tag(head(c, 'nine', 2.1), '9番', c.cam, { c: GOLD, size: 72, big: 1, t: t - .66, dx: 70 }); } }),
  shot('rudP', { play: () => -1 }),
  // ---- through the keeper's eyes
  shot('eye', { play: t => -1.9 + .12 * t, mb: 3, look: c => { const k = clamp(c.tt / 2.1); far(c); c.A.gk.visible = k < .80; dim(c.film, .66, [...THREE, 'gk']); lit(c, THREE, .05); }, cam: c => { const a = { p: [56.6, -2.6, 3.3], l: [40, 3.0, 1.0], fov: 40, near: .3, sh: 26 }; return mixCam(a, eye(), ease.io5(clamp((c.tt - .3) / 1.9))); }, hud: c => { const k = hold(c.tt, .2, 1.7, .2, .2); if (k > 0) label(c, 'キーパーの目', 540, 420, k, { size: 110, c: GOLD, a: k }); } }),
  shot('nosee', { play: t => -1.15 + .12 * t, mb: 2, look: c => { far(c); hide(c, 'gk'); dim(c.film, .66, THREE); lit(c, THREE, .05); }, cam: c => eye({ fov: lerp(27, 21, ease.io(c.u)), l: [37.6, lerp(3.2, 3.35, ease.io(c.u)), 1.25] }), hud: c => { quest(c, c.t - at('v22') - .1); word(c, '見えない', ph('v22', 0) + .5, { y: 420, size: 190, c: GOLD }); } }),
  // ---- the strike: still nothing
  shot('strike', { play: 0, mb: 4, look: c => { far(c); hide(c, 'gk'); dim(c.film, .72, [...THREE, 'wirtz']); }, cam: c => eye({ fov: 24, l: [37.6, 3.35, 1.45] }), hud: (c, P) => { if (P >= -.01) { const q = c.t - ph('v26', 1); c.hud.flash(.35 * Math.exp(-Math.max(0, c.t - inv(X.strike, 0)) * 9)); word(c, 'まだ 見えない', ph('v26', 1) + .1, { y: 420, size: 140, c: GOLD }); } else label(c, 'けった 瞬間…', 540, 420, c.tt - .1, { size: 92 }); } }),
  shot('seen', { play: 0, mb: 4, look: c => { far(c); hide(c, 'gk'); dim(c.film, .72, [...THREE]); }, cam: c => { const k = ease.io(clamp((c.tt - .8) / 1.6)); return eye({ fov: 24, l: [37.6, lerp(3.35, 3.55, k), lerp(1.45, 2.0, k)] }); }, fx: (c, P) => { ballFx(c, { len: .10, r: .3, px: 26 }); }, hud: (c, P) => { const q = c.t - inv(X.seen, SEEN + .005), B = c.film.ball.pos(P); if (q > -.02) { c.hud.pin([B[0], B[1], B[2] + .1], '', c.cam, { size: 1, a: 0 }); const g = c.hud.g, v = c.hud.proj(B, c.cam), k = ease.back(clamp(q / .25)); g.save(); g.lineWidth = 9; g.strokeStyle = GOLD; g.beginPath(); g.arc(v.x, v.y, 62 * k, 0, 2 * PI); g.stroke(); g.restore(); } const k = c.t - ph('v28', 1) - .15; if (k > 0) c.hud.num('0.3', '秒', 540, 450, { size: 340 + 60 * (1 - clamp(k / .16)), align: 'center', c: GOLD, a: clamp(k / .1) }); } }),
  // the same moment in the real picture: the ball comes out above the wall
  shot('seenR', { play: () => .30, hud: c => { spotOn(c, FSEAT, at3(.30), 74, GOLD, ease.back(clamp((c.tt - .1) / .25))); c.hud.num('0.3', '秒', 540, 430, { size: 270, align: 'center', c: GOLD }); } }),
  // ---- one second from foot to goal: the real picture, slowed down, with a clock
  shot('fly', { play: () => 3, hud: c => clock(c, clamp(Math.floor(flyP(c.tt) * 10 + .3) / 10, 0, 1)) }),
  // ---- what if the wall were longer?
  shot('if1', { grade: () => GREY, play: t => -1.2 + .1 * t, mb: 2, look: c => { far(c); hide(c, 'dev', 'hume', ...THREE); dim(c.film, .55, [...FOUR, ...ghosts]); ghosts.forEach((n, i) => { if (c.tt > .7 + i * .22) ghost(c, n); }); }, cam: c => { const z = [[36, .9], [36, 6.4], [39.6, .9], [39.6, 6.4], [38, 4, 2]]; return mixCam(BEHIND(z, -16, 26, { fov: 32 }), BEHIND(z, 4, 18, { fov: 32 }), ease.io(c.u)); }, fx: (c, P) => ghosts.forEach((n, i) => { const k = ease.back(clamp((c.tt - .7 - i * .22) / .3)); if (k > 0) ring(c, n, P, NI, { r: .48 * k, fill: .45, w: .08 }); }), hud: c => maybe(c, .05) }),
  shot('if2', { grade: () => GREY, play: t => -.8 + .14 * t, mb: 3, look: c => { far(c); hide(c, 'gk', 'dev', 'hume', ...THREE); dim(c.film, .7, [...FOUR, ...ghosts]); ghosts.forEach(n => ghost(c, n)); }, cam: c => eye({ fov: lerp(27, 23, ease.io(c.u)) }), hud: c => { quest(c, c.t - ph('u08', 2) + .25); word(c, '自分の壁で 見えない', ph('u08', 2) - .1, { y: 420, size: 108, c: GOLD }); } }),
  // ---- the goal at real speed, nobody speaks
  shot('real', { play: () => 3, hud: c => { const t = c.tt - 2.41; c.hud.flash(.3 * Math.exp(-Math.max(0, t) * 11) * (t >= 0 ? 1 : 0)); } }), shot('joy', { play: () => 3, hud: c => score(c, clamp((c.tt - .1) / .14), '3 – 1', '後半27分　ヴィルツ', { y: 430 }) }),
  // ---- thirty centimetres
  shot('fair', { play: t => lerp(.80, GOAL - .005, ease.out(clamp(t / 1.1))), mb: 4, look: c => { far(c); hide(c, ...THREE, ...FOUR, 'lie', 'dev', 'hume', 'n19'); dim(c.film, .85, ['gk']); }, cam: c => ({ p: [lerp(48.2, 48.7, ease.io(c.u)), lerp(4.6, 4.2, ease.io(c.u)), 1.5], l: [52.1, 2.05, 1.85], fov: 46, up: .03, sh: 12 }), fx: (c, P) => { ballFx(c, { len: .12, r: .35 }); }, hud: (c, P) => { const q = c.tt - 1.15; if (q > 0) { const H = handAt3(c, P), b3 = c.film.ball.pos(P), d3 = Math.hypot(...b3.map((v, i) => v - H[i])), h = c.hud.proj(H, c.cam), B = c.hud.proj(b3.map((v, i) => v + (H[i] - v) * .11 / d3), c.cam), g = c.hud.g, k = ease.io(clamp(q / .3)); g.save(); g.lineCap = 'round'; g.lineWidth = 12; g.strokeStyle = GOLD; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 14; g.beginPath(); g.moveTo(h.x, h.y); g.lineTo(lerp(h.x, B.x, k), lerp(h.y, B.y, k)); g.stroke(); g.restore(); c.hud.num('30', 'cm', 540, 430, { size: 330 - 40 * clamp(q / .16), align: 'center', c: GOLD, a: clamp(q / .1) }); } } }),
  shot('save', { play: () => 3, hud: c => word(c, 'みごと', ph('u09', 1) + .6, { y: 430, size: 180, c: GOLD }) }),
  shot('next', { play: () => 3, hud: c => { veil(c, .5, 620); word(c, '壁の横を 見る', ph('u10', 1) + .1, { y: 430, size: 140, c: GOLD }); } }),
  shot('law', { play: () => 3 }), shot('last', { play: () => 3 }), shot('loop', { play: () => 3 }),
];
const handAt3 = (c, P) => jointAt(c.A.gk, 'RightHand', P).map((v, i) => v + [0, .09, .06][i]);
const inv = clocks(shots, {
  [X.strike]: [[X.strike, -.75], [ph('v26', 1) - .15, 0], [X.seen, .07]],
  [X.seen]: [[X.seen, .07], [ph('v28', 1) + .05, SEEN], [X.seenR, SEEN + .03]],
});
// ---------------------------------------------------------------- real footage and photographs (credits: data/clips.json, data/photos.json)
const MEN = { colour: .9, dim: .38, blur: 7, con: 1.06 };
const LIVE = { push: .03, slam: .04, flash: .35, hud: 1, top: .30, topTo: .4, gain: 1.04, sat: 1.02 };
const TALL = { ...LIVE, box: SQ, edge: 120, foot: 120, wall: 1, back: .42 };
const FZ = { ...LIVE, box: BOX, edge: 80, foot: 80, wall: 1, back: .42, push: 0, slam: 0, top: 0 };
const COVER = { ...LIVE, box: [0, 660, 1080, 1098], edge: 200, foot: 120, wall: 1, back: .42, top: .55, topTo: .36, flash: 0, slam: 0 };
const KT = 405.72 - 404.72; // the strike in the frozen clip
const PHOTOS = [
  [0, X.hand, 'wt_cov', { ...COVER, time: t => .55 + t * .40 }],
  [X.hand, X.why, 'wt_hand', { ...TALL, push: 0, slam: 0, time: t => Math.min(.76, .05 + t * .72) }],
  [X.why, X.eye0, 'wt_fz', { ...FZ, time: t => Math.min(KT, .10 + t * .62) }],
  [X.fz, X.dive, 'wt_fz', { ...FZ, flash: .3, scan: SCAN, time: () => KT }],
  [X.ami, X.dist, 'wt_amiri', { ...TALL, time: t => .12 + t }],
  [X.wallR, X.wall, 'wt_wall', { ...TALL, push: 0, slam: 0, top: .15, time: t => .30 + t * .18 }],
  [X.num, X.rudP, 'wt_wall', { ...TALL, push: 0, slam: 0, top: .15, time: t => .40 + t * .12 }],
  [X.rudP, X.eye, 'rudiger', { ...MEN, at: [560, 900], k: .98, name: 'リュディガー', c: GOLD, hor: 1, nz: 150, nx: 540, ny: 380, ez: 72, push: .06, nt: .18 }],
  [X.seenR, X.fly, 'wt_fly', { ...TALL, push: 0, slam: 0, time: t => 1.20 + t * .08 }],
  [X.fly, X.if1, 'wt_fly', { ...TALL, push: 0, slam: 0, time: flyC }],
  [X.real, X.joy, 'wt_goal', { ...TALL, time: t => .08 + t }],
  [X.joy, X.fair, 'wt_joy', { ...TALL, time: t => .9 + t }],
  [X.save, X.next, 'wt_hand', { ...TALL, push: 0, time: t => Math.min(.9, .0 + t * .5) }],
  [X.next, X.law, 'wt_other', { ...TALL, time: t => .1 + t }],
  [X.law, X.last, 'wt_flags', { ...TALL, time: t => Math.min(3.85, .05 + t * .85) }],
  [X.last, X.loop, 'wirtzb', { ...MEN, colour: .6, at: [540, 1060], k: .92, name: 0, dim: .28, blur: 12, push: .05, slam: .05, hud: 1 }],
  [X.loop, X.end, 'wt_cov', { ...COVER, flash: .4, time: t => .3 + t * .4 }],
];
export const SH = Object.fromEntries(Object.keys(X).filter(k => k !== 'end').map(k => [k, shots.find(s => s.a === X[k])]));
export { X, inv, G, NET, B0, T, CAM, EYE, GAP, eye, seat, onReal, ringOn, spotOn, BEHIND, ring, net, sight, ghost, far, lit, cast, makeBall, setup, handAt3, ghosts, THREE, FOUR, at3, WT, head, LC, RC };
const hit = (t, g = -4, o = {}) => [[t, 'tom', g, { wet: -8, ...o }], [t, 'sub', g - 3]], KT2 = X.real + 1.44, WIN = X.real + 2.41, k0 = inv(X.strike, 0), see0 = inv(X.seen, SEEN), flyK = flyT(0), flyG = flyT(GOAL), three = i => ph('v18', 1) + i * .28, w4 = i => at('v12') + .06 + i * .14, win0 = ph('u05', 1) + .3;
const sound = {
  // v5w.wav = the piece up to the goal at real speed, silence, its great lift exactly when the ball is in the net (tools/music.py --join)
  music: { f: 'v5w.wav', at: 0, from: 0, duck: 7, g: [[0, 1], [X.why, 0], [X.ami, 0], [X.three, 0], [X.eye, -1], [X.nosee, -3], [X.strike, -4], [k0 - .05, -5], [k0 + .05, -12], [X.fly, -8], [X.if1, -7], [X.real - .5, -9], [X.real - .02, -60], [WIN - .03, -60], [WIN - .005, .8], [X.joy + 1, 0], [X.fair, -1], [X.fair + .3, -4], [X.next, -1], [X.law, 0], [X.end - .5, 1], [X.end, -8]] },
  amb: [[0, 3], [X.hand, 4], [X.hand + 1, 6], [X.why, 1], [X.eye0 - .05, 0], [X.eye0 + .1, -12], [X.fz, -4], [X.dive, -8], [X.ami - .05, -6], [X.ami + .1, 3], [X.dist, -6], [X.wallR, -3], [X.wall, -8], [X.three, -9], [X.num, -5], [X.rudP, -11], [X.eye, -12], [X.strike, -14], [k0, -10], [X.seen, -13], [X.fly, -3], [flyG, 2], [X.if1 + .1, -17], [X.real - .1, -17], [X.real + .03, 0], [KT2, 2], [WIN, 6], [WIN + .25, 8], [X.joy, 6], [X.fair - .1, 3], [X.fair + .15, -9], [X.save, -3], [X.next, -3], [X.law, -1], [X.last - .05, -6], [X.last + .15, -13], [X.loop - .1, -10], [X.loop + .05, 2], [X.end, 1]],
  mute: [[0, 0], [X.why - .05, 0], [X.why + .1, .3], [X.eye0, .9], [X.fz, .4], [X.dive, .6], [X.ami - .05, .5], [X.ami + .05, 0], [X.dist, .5], [X.wallR, .3], [X.wall, .6], [X.num, .4], [X.rudP, .9], [X.eye, .8], [X.strike, .95], [X.fly, .5], [flyG, .2], [X.if1 + .1, 1], [X.real - .05, 1], [X.real + .02, 0], [X.fair, .5], [X.fair + .2, .8], [X.save, .2], [X.law, .1], [X.last, .9], [X.loop - .05, .9], [X.loop + .05, 0], [X.end, 0]],
  sfx: [
    [0, 'cheer_m', -5, { len: 2.6, fi: .01, fo: .8, hp: 160 }], [.02, 'sub', -6], [.02, 'tom', -5, { wet: -8 }], [X.hand - .02, 'swipe', -9, { peak: 1 }], [X.hand + .1, 'air', -7, { peak: .5 }], ...hit(X.hand + 1.02, -2), [X.hand + 1.05, 'gold', -7], [X.hand + 1.02, 'stop', -5],
    [X.why - .02, 'swipe', -9, { peak: 1 }], [X.why + 1.5, 'stop', -5], [X.eye0 - .02, 'vacuum', -10, { len: .7, fo: .2 }], ...hit(X.eye0 + .35, -3), [X.eye0 + .3, 'heart', -9, { len: 1.4, fo: .3, lp: 260 }], [X.fz - .02, 'swipe', -10, { peak: 1 }], ...count(3, i => [X.fz + .48 + i * .22, 'pop2', -7 + i * .5, { rate: 1 + i * .09 }]), [X.dive - SCAN - .01, 'scan', -5], [X.dive + .05, 'air', -7, { peak: .6 }], ...hit(X.dive + 1.5, -3), [X.dive + 1.5, 'gold', -8],
    [X.ami - .02, 'swipe', -9, { peak: 1 }], [X.ami + .1, 'pop', -7], [X.ami + .9, 'kick', -2, { wet: -6 }], [X.ami + 1.5, 'cheer_m', -6, { len: 1.3, fi: .1, fo: .4, hp: 160 }], [X.dist - .02, 'swipe', -10, { peak: 1, rate: .8 }], [ph('u03', 2) - .1, 'metal', -9, { peak: 1, rate: .85 }], ...hit(ph('u03', 2) + .55, -3),
    [X.wallR - .02, 'swipe', -10, { peak: 1, rate: .8 }], ...count(4, i => [w4(i), 'pop2', -7 + i * .5, { rate: .95 + i * .08 }]), ...hit(w4(3), -5), [ph('v12', 1) + .15, 'pop', -6], [X.wall - .02, 'swipe', -10, { peak: 1, rate: .8 }], [X.wall + .1, 'air', -10, { peak: .6, rate: .8 }], ...hit(ph('v12', 2) + .05, -4),
    [X.win - .02, 'swipe', -9, { peak: 1 }], [win0 - .35, 'air', -9, { peak: .7, rate: .8 }], [win0, 'metal', -9, { peak: 1, rate: .9 }], ...hit(win0 + .2, -2), [win0 + .2, 'gold', -7],
    [X.three - .02, 'swipe', -10, { peak: 1 }], ...count(3, i => [three(i), 'tom', -5 + i, { wet: -8, rate: 1 - i * .05 }]), ...count(3, i => [three(i), 'pop2', -6 + i * .5, { rate: 1 + i * .1 }]), ...hit(three(2) + .2, -1), [X.num - .02, 'swipe', -10, { peak: 1 }], [X.num + .17, 'pop', -7], [X.num + .77, 'pop', -7, { rate: 1.1 }], [X.rudP - .02, 'shutter', -2], ...hit(X.rudP, -3),
    [X.eye - .02, 'swipe', -10, { peak: 1, rate: .8 }], [X.eye + .5, 'air', -6, { peak: .7, rate: .7 }], [X.eye + 2.1, 'sub', -6], [X.eye + 2.2, 'heart', -8, { len: 1.7, fo: .3, lp: 260 }], [at('v22') + .1, 'pop', -7], ...hit(at('v22') + .55, -3), [X.nosee + 1.2, 'heart', -8, { len: 1.3, fo: .3, lp: 260 }],
    [X.strike - .02, 'vacuum', -9, { len: .9, fo: .2 }], ...steps(X.strike + .3, k0 - .15, 4, -10), [k0, 'kick', 1, { rate: .8, wet: -5 }], ...hit(k0, -3, { rate: .85 }), [ph('v26', 1) + .1, 'pop2', -8, { rate: .8 }], [X.seen + .05, 'air', -8, { peak: .6, rate: .7 }], [see0, 'stop', -4], [see0 + .02, 'gold', -4], ...hit(ph('v28', 1) + .15, -2), [X.seenR - .02, 'shutter', -3],
    [X.fly - .02, 'swipe', -9, { peak: 1 }], [flyK, 'kick', -1, { rate: .85, wet: -6 }], [flyK + .2, 'air', -6, { peak: .8, rate: .7 }], ...count(9, i => [flyT(.1 + i * .1), 'tick1', -9 + i * .3]), [flyT(.78), 'cloth', -4, { rate: 1.1 }], [flyG + .03, 'net', -2, { wet: -7, rate: .9 }], ...hit(flyG, -3),
    [X.if1, 'swipe', -6, { peak: 1, rate: .7 }], [X.if1 + .02, 'stop', -3], ...count(3, i => [X.if1 + .7 + i * .22, 'pop2', -6, { rate: .8 + i * .06 }]), [X.if2 - .02, 'swipe', -11, { peak: 1, rate: .7 }], [ph('u08', 2) - .25, 'pop', -7], ...hit(ph('u08', 2) - .1, -3, { rate: .9 }),
    // the free kick at real speed, nobody speaks
    [X.real - .02, 'swipe', -9, { peak: 1 }], ...steps(X.real + .5, KT2 - .1, 4, -14), [KT2, 'kick', 3, { wet: -5 }], [KT2 + .1, 'air', -8, { peak: .7 }], [KT2 + .5, 'gasp', -8], [WIN + .02, 'net', 1, { wet: -7 }], [WIN, 'sub2', -3, { fo: .8 }], [WIN + .01, 'cheer_l', 1, { fo: 2.2, len: 4.8, hp: 160 }], [WIN + .5, 'cheer_m', -4, { fo: 1.6 }], [X.joy + .1, 'pop', -9],
    [X.fair - .02, 'vacuum', -9, { len: .7, fo: .2 }], [X.fair + 1.1, 'stop', -4], ...hit(X.fair + 1.15, -2), [X.fair + 1.15, 'gold', -5], [X.save - .02, 'swipe', -10, { peak: 1 }], [X.save + .1, 'groan1', -9, { len: 1.5, fo: .6 }], ...hit(ph('u09', 1) + .6, -5), [X.next - .02, 'swipe', -9, { peak: 1 }], ...hit(ph('u10', 1) + .1, -3), [ph('u10', 1) + .1, 'gold', -8],
    [X.law - .02, 'swipe', -12, { peak: 1 }], [X.law + .05, 'cheer_m', -9, { len: 3.8, fi: .4, fo: 1 }], [X.last - .02, 'shutter', -3], ...hit(X.last, -4), ...hit(ph('l16', 1), -2), [ph('l16', 1), 'gold', -5], [X.loop - .02, 'swipe', -9, { peak: 1 }],
  ],
};
export default { name: 'wirtz', TL, sound, whips: [[X.if1, 1, 1.1]], photos: PHOTOS, tracks: T, cast, face: t => (t < 0 ? [B0[0], B0[1]] : at3(Math.min(t, 1)).slice(0, 2)), ball: makeBall, setup, world: { home: ['#e9ebf0', '#c9ccd6', '#8f95a6'], away: ['#e9ebf0', '#1b8a4c', '#d9dbe2'] }, shots,
  over: c => { const t = c.t, h = c.hud;
    if (t < X.hand || t >= X.loop) { h.title([['ドイツ 3–1 北アイルランド', 62, '#e6edfa', 2]], 138, { t: 9 }); h.title([['ヴィルツのFK', 146, WHITE]], 346, { t: 9 }); h.title([['なぜ、届かない？', 124, GOLD]], 550, { t: 9, ez: 60 }); }
    else if (t < X.last) h.bug(sstep(X.hand, X.hand + .3, t));
    if (t >= X.last && t < X.loop) { const m = ph('l16', 1); h.title([['ボールの外側に', 112]], 330, { t: t - at('l16') + .05, ez: 44 }); h.title([['もう一人の主役がいる', 100, GOLD]], 520, { t: t - m + .05, ez: 44 }); }
    captions(c, TL, ['l16', ...(t < X.hand ? ['u01#0'] : [])]); } };
