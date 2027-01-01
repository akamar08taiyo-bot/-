// 11 October 2025, World Cup qualifier in Lisbon, Portugal 1-0 Ireland: the winner in minute 90+1.  Trincao's cross, Neves's header, and the man who never touches the ball: Ramos steps to the near side and takes the centre back out of the middle.
// Play clock 0 = the cross.  1.435 the header.  1.765 goal.  Tracks measured from a supporter's film (stand behind this goal, CC BY) between -1.9 and 2.1 (data/neves.json); outside of that they run on evenly.
import tracks from '../../data/neves.json';
import { POR25, IRL25, GK, REF, HAIR, sk } from './kits.js';
import { Ball, fly, free, carry, meet, jointAt } from '../engine/ball.js';
import { turn, W3, keyed, POSES } from '../engine/player.js';
import { mixCam, orbit, fit } from '../engine/film.js';
import { clamp, lerp, sstep, ease } from '../engine/util.js';
import { dense } from '../engine/track.js';
import { separate } from '../engine/separate.js';
import { plan, timeline, captions, dim, glow, headOf, camPath, dive, ballFx, GOLD } from './common.js';
import { WHITE, PI, C, hold, clocks, hide, dist, mid, facing, count, arms, cheer, spark, netHit, word, label, maybe, steps, GREY } from './helpers.js';

export const CROSS = 0, HEAD = 1.435, GOAL = 1.765, NETT = 1.895, PO = '#ff8f7e', IE = '#9df0bd', LC = '#e0352c', RC = '#1f9a57';
const T0 = { ...tracks };
const T = separate(T0, Object.keys(T0), .62, { heavy: ['ramos', 'neves', 'collins', 'egan', 'ronaldo', 'gk'], pairs: { 'ramos-collins': .56 } });
// "what if": number 22 lets the man go and stays in the middle
T.col_g = dense([[-1.8, 42.2, .5], [-.4, 43.0, .1], [0, 43.3, -.1], [.5, 44.2, .0], [1.0, 45.2, .1], [1.5, 46.2, .1], [3, 46.8, 0]], -1.8, 3);
T.egan_g = dense([[-1.8, 42.0, 5.1], [-.2, 43.4, 4.1], [.3, 44.2, 3.1], [.7, 45.0, 1.9], [1.1, 45.9, .9], [1.5, 46.6, .4], [3, 47.0, .2]], -1.8, 3);
const { crouch } = POSES, rise = (a, h) => s => h * Math.max(0, 1 - (s / a) ** 2);
const point = (at, side, up, x = {}) => ({ at, before: 1, after: 1, in: .4, out: .4, ...x, pose: (p, s, w) => turn(p, side + 'Arm', 0, 0, (side === 'Left' ? 1 : -1) * up * w) });
const UPR = { pitch: .04, j: { LeftArm: [-.15, 0, 2.55], RightArm: [-.15, 0, -2.55], LeftForeArm: [0, 0, 0], RightForeArm: [0, 0, 0], LeftUpLeg: [-.25, 0, .05], RightUpLeg: [.15, 0, -.05], LeftLeg: [.45, 0, 0], RightLeg: [.35, 0, 0], LowerBack: [-.06, 0, 0], Neck: [-.15, 0, 0] } };
const KNEES = { pitch: .92, j: { LeftUpLeg: [-1.45, 0, .12], RightUpLeg: [-1.30, 0, -.12], LeftLeg: [1.95, 0, 0], RightLeg: [1.85, 0, 0], LeftFoot: [.9, 0, 0], RightFoot: [.9, 0, 0], LowerBack: [.25, 0, 0], Spine: [.15, 0, 0], LeftArm: [-1.1, 0, -.9], RightArm: [-1.1, 0, .9], Neck: [-.35, 0, 0] } };
const SET = { pitch: .12, j: { LeftUpLeg: [-.6, 0, .14], LeftLeg: [.85, 0, 0], RightUpLeg: [-.6, 0, -.14], RightLeg: [.85, 0, 0], LowerBack: [.25, 0, 0], LeftArm: [-.3, 0, .2], RightArm: [-.3, 0, -.2] } };
const toBall = (k, a, b, w = .8) => t => { const q = T[k], i = clamp((t - q.t0) / q.dt, 0, q.x.length - 1) | 0, e = clamp(t / HEAD), bx = lerp(33.8, 47.2, e), by = lerp(-22.5, -1.1, e); return [Math.atan2(bx - q.x[i], -(by - q.y[i])), hold(t, a, b, .4, .4) * w]; };

const cast = [
  C('ramos', 'eur_std', POR25(9, HAIR.bk, { scale: 1.02, beard: .45 }), 'P', 'ラモス', { turn: 10, yaw: toBall('ramos', .25, 1.6, .7) }),
  C('neves', 'eur_std', POR25(21, HAIR.db, { beard: .6, boots: '#d8dade' }), 'P', 'ネヴェス', { turn: 11, yaw: t => [lerp(.98, 1.2, sstep(.9, HEAD, t)), hold(t, .3, 2.0, .5, .5)],
    acts: [{ clip: 'jump16b', c: 2.10, at: HEAD - .02, before: .36, after: .26, in: .20, out: .34, y: rise(.34, .24), lean: () => .16, pose: (p, s, w) => { const snap = sstep(-.12, .03, s), back = sstep(-.34, -.12, s) * (1 - snap); turn(p, 'LowerBack', .10 * snap * w); turn(p, 'Spine', (-.22 * back + .28 * snap) * w); turn(p, 'Neck', (-.14 * back + .18 * snap) * w); turn(p, 'LeftArm', 0, 0, .50 * w); turn(p, 'RightArm', 0, 0, -.60 * w); } }, arms(3.0, { before: .7, after: 3, up: 1.5 })] }),
  C('ronaldo', 'eur_tall', POR25(7, HAIR.bk, { scale: 1.01, boots: '#ef6aa0', beard: .1 }), 'P', 'ロナウド', { turn: 10 }),
  C('trincao', 'eur_std', POR25(16, HAIR.db), 'P', 'トリンコン', { turn: 11, yaw: t => [2.62, hold(t, -.5, .35, .35, .45)], acts: [{ clip: 'kick2', c: 2.93, mirror: true, at: CROSS, before: .40, after: .44, in: .24, out: .5 }] }),
  C('bernardo', 'eur_mop', POR25(10, HAIR.db), 'P', '', {}), C('dias', 'eur_tall', POR25(3, HAIR.db), 'P', '', {}), C('semedo', 'afr_std', POR25(2, HAIR.bk, { skin: sk.dk2 }), 'P', '', {}), C('back', 'afr_std', POR25(13, HAIR.bk, { skin: sk.dk2 }), 'P', '', {}),
  C('collins', 'eur_tall', IRL25(22, HAIR.lb, { scale: 1.02 }), 'I', 'コリンズ', { turn: 10, yaw: t => [-1.0, hold(t, -.3, 1.7, .5, .4) * .7] }),
  C('egan', 'eur_std', IRL25(5, HAIR.db), 'I', 'イーガン', { turn: 10, acts: [point(.95, 'Right', 1.2, { before: .55, after: .30 })] }),
  C('oshea', 'eur_tall', IRL25(4, HAIR.db), 'I', '', { turn: 10, yaw: toBall('oshea', -.5, 1.9) }), C('cullen', 'eur_std', IRL25(6, HAIR.db), 'I', '6番', { turn: 10, yaw: toBall('cullen', -.5, 1.9, .7) }),
  C('out', 'eur_std', IRL25(18, HAIR.br), 'I', '', {}), C('last', 'eur_std', IRL25('', HAIR.br), 'I', '', {}), C('mid', 'afr_std', IRL25(20, HAIR.bk, { skin: sk.br }), 'I', '', {}), C('closer', 'eur_std', IRL25('', HAIR.db), 'I', '', {}), C('w2', 'eur_std', IRL25('', HAIR.br), 'I', '', {}), C('w3', 'eur_std', IRL25('', HAIR.db), 'I', '', {}),
  C('gk', 'gk_eur', GK(1, '#1f9be0', HAIR.lb, { shirt2: '#0e6fae', socks2: '#0e6fae', num: '#0b3f66', glove: '#d9e84a', boots: '#e8642f', beard: .2 }), 'I', 'ケレハー', { crouch: .5, yaw: t => [lerp(-1.25, -1.45, sstep(.8, 1.4, t)), hold(t, -1.5, 9, .5, .5)],
    acts: [keyed([[1.08, SET], [1.30, UPR], [1.62, UPR], [1.90, SET], [2.12, KNEES], [6, KNEES]], { in: .25, out: .6 }), { at: 1.49, before: .24, after: .20, in: .05, out: .05, y: rise(.26, .34), pose: () => {} }] }),
  C('ref', 'eur_std', REF('#1b1d24'), 'R', '', {}),
  C('col_g', 'eur_tall', IRL25(22, HAIR.lb), 'I', '', { turn: 10, yaw: () => [-1.0, .8] }, { ghost: true }), C('egan_g', 'eur_std', IRL25(5, HAIR.db), 'I', '', { turn: 10 }, { ghost: true }),
];

// ---------------------------------------------------------------- ball: measured path (top 3.3 m, 61 km/h after the header), touched by the real forehead
const G = [52.5, -3.0, 2.0], NET = [54.45, -3.66, 1.72];
function makeBall(A) {
  const S = [], c0 = carry(A.trincao, -1.8, CROSS, [33.8, -22.5], { side: 'Left' }); S.push(...c0.segs);
  const h = jointAt(A.neves, 'Head', HEAD), y = A.neves.s(A.neves.dyaw, HEAD), f = [Math.sin(y), -Math.cos(y)], h1 = [h[0] + f[0] * .20, h[1] + f[1] * .20, h[2] + .16];
  S.push(fly(CROSS, HEAD, [...c0.end.slice(0, 2), .13], h1, { spin: 5, k: .06, g: .86 }), fly(HEAD, GOAL, h1, G, { spin: 3, k: .04 }), fly(GOAL, NETT, G, NET, { spin: 2 }));
  S.push(free(NETT, 60, t => { const s = t - NETT, u = 1 - Math.exp(-s * 3); return [NET[0] - .4 * u, NET[1] + .2 * u, .11 + Math.max(0, NET[2] - .11 - 4.4 * s * s)]; }));
  const B = new Ball(S); B.h1 = h1; B.c0 = c0.end; return B;
}
const ghosts = ['col_g', 'egan_g'];
function setup(film) { const A = film.A, B = film.ball; meet(A.trincao, CROSS, B.pos(CROSS), { side: 'Left', w: .35 }); for (const k of ghosts) { A[k].f.mesh.renderOrder = 4.7; A[k].f.pre.renderOrder = 4.6; } }

// ---------------------------------------------------------------- the seat of the supporter who filmed it, at play time 1.08 (tools/measure/pitchcam.py, +-0.1 m)
const CAM = { C: [90.444, 4.583, 13.340], D: [-.95332, -.20438, -.22227], roll: -.003, f: 4206.7 }, FROZEN = 1.08;
// the camera for a part [x, y, w, h] of the 1920 x 1080 picture that stands at box [x, y, w, h] on a page of W x H
const seat = (crop, box, W, H) => { const s = box[2] / crop[2], f = CAM.f * s; return { p: CAM.C, l: CAM.C.map((v, i) => v + CAM.D[i] * 42), fov: 2 * Math.atan(H / 2 / f) * 180 / PI, roll: CAM.roll, side: ((960 - crop[0]) * s + box[0] - W / 2) / (W / 2), up: (H / 2 - ((540 - crop[1]) * s + box[1])) / (H / 2), sh: 40, near: 24 }; };
// drawing on the frozen real picture: everything that is not grass stays in front of the lines
const onReal = (c, cam, [x, y, w, h], draw) => { c.film.setCam(c.cam, cam); const g = c.hud.g, K = g.getTransform().a, X = Math.round(x * K), Y = Math.round(y * K), ww = Math.round(w * K), hh = Math.round(h * K), I = g.getImageData(X, Y, ww, hh), d = I.data; for (let i = 0; i < d.length; i += 4) { const r = d[i], e = d[i + 1], b = d[i + 2]; d[i + 3] = 255 * clamp((e - Math.max(r, b) - 8) / 14); }
  const m = onReal.m ||= document.createElement('canvas'), q = onReal.q ||= document.createElement('canvas'); for (const v of [m, q]) if (v.width !== ww || v.height !== hh) { v.width = ww; v.height = hh; } m.getContext('2d').putImageData(I, 0, 0); const o = q.getContext('2d'); o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, ww, hh); o.setTransform(K, 0, 0, K, -x * K, -y * K); draw(o, p => c.hud.proj(p, c.cam)); o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'destination-in'; o.drawImage(m, 0, 0); g.drawImage(q, x, y, w, h); };
const ringOn = (o, P, [x, y], col, k, r = .85, w = 7) => { if (k <= 0) return; o.save(); o.globalAlpha = Math.min(1, k); o.beginPath(); for (let i = 0; i <= 48; i++) { const a = i / 48 * 2 * PI, q = P([x + r * k * Math.cos(a), y + r * k * Math.sin(a), 0]); i ? o.lineTo(q.x, q.y) : o.moveTo(q.x, q.y); } o.closePath(); o.fillStyle = col + '66'; o.fill(); o.lineWidth = w; o.strokeStyle = col; o.stroke(); o.restore(); };
const lineOn = (o, P, a, b, col, k, w = 8) => { if (k <= 0) return; const q = P([...a, 0]), r = P([lerp(a[0], b[0], k), lerp(a[1], b[1], k), 0]); o.save(); o.lineCap = 'round'; o.lineWidth = w; o.strokeStyle = col; o.beginPath(); o.moveTo(q.x, q.y); o.lineTo(r.x, r.y); o.stroke(); o.restore(); };
// where everybody stands in that picture, read straight off it (metres)
const SPOT = { oshea: [44.95, -4.2], collins: [45.2, -2.1], cullen: [39.6, -1.55], out: [37.45, 3.8], egan: [46.5, 2.95], gk: [50.1, -.45], ramos: [44.65, -2.85], neves: [46.0, -.25], ronaldo: [46.5, 4.45] };
const MIDDLE = ['oshea', 'collins', 'cullen', 'out', 'egan'], FRONT3 = ['ramos', 'neves', 'ronaldo'];

// ---------------------------------------------------------------- cuts and voice, laid on the beats of the music (one beat = 0.632 s)
const b = .632, { X, TL, shot } = plan([
  ['cov', 3 * b, ['p01', .08]], ['pk', 2 * b], ['mob', 3 * b],
  ['won', 2 * b, ['q01', .04]], ['ramP', 3 * b], ['fz', 3 * b], ['dive', 3 * b],
  ['late', 5 * b, ['q02', .25]], ['two', 8 * b, ['q03', .15]],
  ['cnt', 9 * b, ['p15', .06]], ['cen', 7 * b, ['q04', .10]],
  ['step', 7 * b, ['p19', .10]], ['drag', 9 * b, ['q05', .10]], ['ronP', 2 * b, ['p21', .06]], ['far', 3 * b], ['gap', 6 * b, ['q06', .30]], ['run', 4 * b, ['p25', .06]], ['nevP', 3 * b], ['head', 4 * b],
  ['if1', 5 * b, ['q07', .12]], ['if2', 6 * b, ['p28', .12]],
  ['real', 6 * b], ['joy', 6 * b],
  ['fair', 5 * b, ['q08', .10]], ['fist', 4 * b], ['next', 8 * b, ['p37', .15]],
  ['law', 6 * b, ['p38', .12]], ['last', 5 * b, ['l16', .12]], ['loop', b],
]);
const { at, end, ph } = timeline(TL);

const BOX = [0, 470, 1080, 1020], CROP = [990, 170, 900, 850], SEAT = seat(CROP, BOX, 1080, 1920), SCAN = .5;
const veil = (c, a, y) => { const g = c.hud.g, G = g.createLinearGradient(0, 0, 0, y); G.addColorStop(0, `rgba(4,8,22,${a})`); G.addColorStop(.7, `rgba(4,8,22,${a * .8})`); G.addColorStop(1, 'rgba(4,8,22,0)'); g.fillStyle = G; g.fillRect(0, 0, c.hud.W, y); };
const place = (c, s, a = 1) => c.hud.text(s, 77, 1590, { font: '900 40px "Zen Kaku Gothic New"', c: '#e6edfa', a, lv: 1 });
const net = (c, P) => netHit(c, P - GOAL - .08, 1, NET, .5);
const ring = (c, k, P, col, o = {}) => c.fx.ring(...c.A[k].at(P), { r: .9, c: col, w: .08, ...o });
const hero = (c, k, P, o = {}) => { const [x, y] = c.A[k].at(P); c.fx.ring(x, y, { r: 1.0, c: GOLD, dash: 5, w: .08, a: o.a ?? 1 }); if (o.h !== 0) c.fx.pillar(x, y, { c: GOLD, h: o.h ?? 6, a: (o.pa ?? .55) * (o.a ?? 1) }); };
const score = (c, a, s, sub, o = {}) => c.hud.score({ a, y: 480, top: '2025年10月　ワールドカップ欧州予選', l: 'ポルトガル', r: 'アイルランド', s, lc: LC, rc: RC, rs: 47, sub, ...o });
// from behind this goal, like the supporter: what is left in the real picture is left in 3D
const BEHIND = (pt, az, el, o = {}) => fit(pt.map(p => (p.length > 2 ? p : [...p, 0])), az, el, { fov: 36, box: [70, 660, 1010, 1330], ...o });
const feet = (A, ks, P) => ks.map(k => A[k].at(P));
const midline = (c, k, o = {}) => k > 0 && c.fx.path([[52.4, 0], [lerp(52.4, 36.4, k), 0]], { c: WHITE, w: .10, dash: .8, a: .9, ...o });
const ghost = (c, k) => { const g = c.A[k]; g.visible = true; g.f.u.uGhost.value.set(.5, 1, .7, .12); g.f.u.uAlpha.value = 1; glow(g, .25, IE); };
const far = c => hide(c, 'ref', 'back', 'dias', 'semedo', 'closer', 'w2', 'w3');

const shots = [
  shot('cov', { play: () => .8 }), shot('pk', { play: () => .8 }), shot('mob', { play: () => .8 }), shot('won', { play: () => .8 }), shot('ramP', { play: () => .8 }),
  // ---- the same picture, real and then in 3D from the same seat
  shot('fz', { play: () => FROZEN, cam: () => SEAT, hud: c => { const k = ease.back(clamp((c.tt - .35) / .3)); if (c.tt < 3 * b - .02) { onReal(c, SEAT, BOX, (o, P) => ringOn(o, P, SPOT.ramos, GOLD, k, 1.0, 9)); c.hud.tag([...SPOT.ramos, 2.15], 'ラモス', c.cam, { c: GOLD, size: 60, big: 1, t: c.tt - .45 }); } } }),
  shot('dive', { play: t => FROZEN - .5 * ease.io(clamp((t - 1.0) / .9)), mb: 3, look: c => { const k = sstep(.5, 1.1, c.tt); far(c); dim(c.film, lerp(1, .42, k), ['ramos']); glow(c.A.ramos, .18 * k); }, cam: (c, P) => { const to = BEHIND([[41, -6], [41, 4.5], [52.5, -5], [52.5, 5]], 0, 42), d = 1.25; return c.tt >= d ? to : { ...dive(SEAT, to, c.tt, d), near: Math.max(.2, 24 - 40 * ease.io5(c.tt / d)) }; }, fx: (c, P) => { const k = sstep(.6, 1.1, c.tt); hero(c, 'ramos', P, { a: k, h: 7, pa: .8 }); }, hud: c => c.hud.tag(headOf(c.A.ramos), 'ラモス', c.cam, { c: GOLD, size: 58, big: 1, t: c.tt - .9 }) }),
  // ---- minute 90+1, still 0-0
  shot('late', { play: () => -1, hud: c => { veil(c, .55, 760); score(c, clamp((c.tt - .1) / .14), '0 – 0', '90+1分', { y: 520 }); } }),
  shot('two', { play: t => -.55 + t * .10, mb: 2, look: c => { const k = sstep(.5, 1.0, c.t - ph('q03', 1) + .5); far(c); dim(c.film, lerp(.95, .42, k), ['collins', 'egan']); for (const n of ['collins', 'egan']) glow(c.A[n], .10 * k, IE); }, cam: (c, P) => { const pt = [...feet(c.A, ['collins', 'egan'], .2), [40, -5], [52.5, -4.2], [52.5, 5.6]]; return mixCam(BEHIND(pt, 8, 26), BEHIND(pt, -4, 44), ease.io(clamp(c.tt / 2.6))); },
    fx: (c, P) => { const k = ease.back(clamp((c.t - ph('q03', 1) - .1) / .3)), A = c.A.collins.at(P), B = c.A.egan.at(P); for (const n of ['collins', 'egan']) if (k > 0) ring(c, n, P, IE, { r: 1.05 * k, fill: .35, w: .11 }); c.fx.path([A, B], { c: WHITE, w: .16, a: clamp(k), grow: ease.out(clamp((c.t - ph('q03', 1) - .5) / .5)) }); }, hud: (c, P) => { const q = c.t - ph('q03', 1) - .95; if (q > 0) c.hud.pin([...mid(c.A, 'collins', 'egan', P), .1], '？', c.cam, { size: 130, c: GOLD, t: q, bg: 'rgba(5,10,24,.72)' }); } }),
  // ---- counted on the real picture
  shot('cnt', { play: () => FROZEN, cam: () => SEAT, hud: c => { const t1 = ph('p15', 1), t2 = ph('p15', 2), q = i => ease.back(clamp((c.t - t1 - .1 - i * .17) / .22)), r = i => ease.back(clamp((c.t - t2 - .1 - i * .17) / .22)); onReal(c, SEAT, BOX, (o, P) => { MIDDLE.forEach((n, i) => ringOn(o, P, SPOT[n], IE, q(i), .8, 7)); ringOn(o, P, SPOT.gk, '#7fd0ff', q(6), .8, 7); FRONT3.forEach((n, i) => ringOn(o, P, SPOT[n], GOLD, r(i), .8, 8)); });
    const n = clamp(Math.floor((c.t - t1 - .1) / .17) + 1, 0, 5), m = clamp(Math.floor((c.t - t2 - .1) / .17) + 1, 0, 3); if (n > 0) c.hud.num(String(n), '人', 300, 430, { size: 250, align: 'center', c: IE }); if (c.t > t1 + 1.3) label(c, '＋キーパー', 300, 510, c.t - t1 - 1.3, { size: 46, c: '#9fdcff' }); if (m > 0) { c.hud.text('対', 560, 400, { font: '800 84px "Shippori Mincho B1"', align: 'center', stroke: 10 }); c.hud.num(String(m), '人', 800, 430, { size: 250, align: 'center', c: GOLD }); } } }),
  // ---- number 22 stands exactly in the middle
  shot('cen', { play: t => -.5 + t * .10, mb: 2, look: c => { const k = sstep(.4, 1.2, c.tt); far(c); dim(c.film, lerp(1, .42, k), ['collins', 'ramos']); glow(c.A.collins, .14 * k, IE); }, cam: (c, P) => { const pt = [[40.5, -4.4], [40.5, 4.4], [52.5, -4.6], [52.5, 4.6]]; return mixCam(BEHIND(pt, 14, 20), BEHIND(pt, 0, 46), ease.io(clamp(c.tt / 2.6))); }, fx: (c, P) => { const k = ease.io(clamp((c.t - ph('q04', 1) + .1) / .7)); midline(c, k); for (const s of [-1, 1]) { const e = ease.io(clamp((c.t - ph('q04', 1) - .5) / .45)); if (e > 0) c.fx.path([[52.45, 0], [52.45, s * 3.6 * e]], { c: GOLD, w: .22, a: 1 }); } ring(c, 'collins', P, IE, { r: 1.1, fill: .4, w: .12, a: sstep(.2, .6, c.tt) }); },
    hud: (c, P) => { c.hud.tag(headOf(c.A.collins), '22番', c.cam, { c: IE, size: 60, big: 1, t: c.tt - .4 }); word(c, 'ど真ん中', ph('q04', 1) + .75, { y: 410, size: 170, c: GOLD }); } }),
  // ---- Ramos steps to the near side
  shot('step', { play: 0, mb: 4, look: c => { far(c); dim(c.film, .48, ['ramos', 'collins']); glow(c.A.ramos, .18); }, cam: (c, P) => { const pt = [[40.6, -6.2], [40.6, 2.8], [50.4, -6.4], [50.4, 3]]; return mixCam(BEHIND(pt, -14, 34), BEHIND(pt, 6, 44), ease.io(c.u)); }, fx: (c, P) => { hero(c, 'ramos', P, { h: 6 }); c.fx.trail(c.A.ramos, -.25, P, { c: GOLD, a: .95, w: .22 }); const q = ease.io(clamp((c.t - ph('p19', 1) - .5) / .5)), [x, y] = c.A.ramos.at(P); if (q > 0) c.fx.path([[x, y - .9], [lerp(x, x + .6, q), lerp(y - .9, y - 2.9, q)]], { c: GOLD, w: .30, a: .95, head: 1.1 }); },
    hud: (c, P) => { c.hud.tag(headOf(c.A.ramos), 'ラモス', c.cam, { c: GOLD, size: 60, big: 1, t: c.tt - .15 }); word(c, '手前へ', ph('p19', 1) + .62, { y: 420, size: 190, c: GOLD }); } }),
  // ---- and number 22 goes with him
  shot('drag', { play: 0, mb: 4, look: c => { far(c); dim(c.film, .46, ['ramos', 'collins']); glow(c.A.ramos, .10); glow(c.A.collins, .14, IE); }, cam: (c, P) => { const pt = [[41.6, -5.0], [41.6, 2.6], [50.6, -5.2], [50.6, 2.8]]; return mixCam(BEHIND(pt, 8, 30), BEHIND(pt, 0, 56), ease.io(clamp(c.tt / 3.4))); }, fx: (c, P) => { const [x, y] = c.A.collins.at(P), q = ease.io(clamp((c.t - ph('q05', 2) + .15) / .45)); midline(c, sstep(0, .5, c.tt)); hero(c, 'ramos', P, { h: 0 }); ring(c, 'collins', P, IE, { r: 1.05, fill: .35, w: .11 }); c.fx.trail(c.A.collins, -.35, P, { c: IE, a: .95, w: .24 }); if (q > 0) for (const [u, v] of [[[x + 1.5, 0], [x + 1.5, y * q]], [[x + 1.2, 0], [x + 1.8, 0]], [[x + 1.2, y * q], [x + 1.8, y * q]]]) c.fx.path([u, v], { c: GOLD, w: .20, a: 1 }); },
    hud: (c, P) => { c.hud.tag(headOf(c.A.collins), '22番', c.cam, { c: IE, size: 58, big: 1, t: c.tt - .2, dx: 70 }); const k = ease.out(clamp((c.t - ph('q05', 2)) / .16)); if (k > 0) c.hud.num('2.5', 'm', 540, 470, { size: 380 - 60 * k, align: 'center', c: GOLD, a: k }); } }),
  // ---- Ronaldo on the far side, number 5 with him
  shot('ronP', { play: () => .2 }),
  shot('far', { play: t => .55 + t * .22, mb: 3, look: c => { far(c); dim(c.film, .46, ['ronaldo', 'egan']); glow(c.A.ronaldo, .12, PO); glow(c.A.egan, .12, IE); }, cam: (c, P) => { const pt = [[43, 1.6], [43, 6.6], [49.5, 1.4], [49.5, 6.8]]; return mixCam(BEHIND(pt, -16, 26), BEHIND(pt, 2, 38), ease.io(c.u)); }, fx: (c, P) => { ring(c, 'ronaldo', P, PO, { r: 1.0, fill: .3, w: .1 }); ring(c, 'egan', P, IE, { r: 1.0, fill: .35, w: .1 }); c.fx.path([c.A.ronaldo.at(P), c.A.egan.at(P)], { c: WHITE, w: .16, a: sstep(.3, .6, c.tt) }); }, hud: c => { c.hud.tag(headOf(c.A.ronaldo), 'ロナウド', c.cam, { c: PO, size: 56, big: 1, t: c.tt - .1, dx: 60 }); word(c, '離れられない', X.far + .55, { y: 420, size: 128 }); } }),
  // ---- five metres
  shot('gap', { play: t => 1.02 + t * .04, mb: 2, look: c => { far(c); dim(c.film, .38, ['collins', 'egan', 'ramos', 'ronaldo']); for (const n of ['collins', 'egan']) glow(c.A[n], .12, IE); }, cam: (c, P) => { const pt = [[42, -4.6], [42, 5.4], [52.5, -4.4], [52.5, 5.2]]; return mixCam(BEHIND(pt, 0, 34), BEHIND(pt, 0, 60), ease.io(clamp(c.tt / 2.2))); }, fx: (c, P) => { const A = c.A.collins.at(P), B = c.A.egan.at(P), g = ease.io(clamp((c.t - at('q06') - .15) / .8)), z = ease.back(clamp((c.t - ph('q06', 1) - .25) / .4)); for (const n of ['collins', 'egan']) ring(c, n, P, IE, { r: 1.05, fill: .4, w: .12 }); c.fx.ring(...c.A.ramos.at(P), { r: .85, c: GOLD, w: .07 }); c.fx.ring(...c.A.ronaldo.at(P), { r: .85, c: PO, w: .07 }); if (g > 0) c.fx.path([A, [lerp(A[0], B[0], g), lerp(A[1], B[1], g)]], { c: WHITE, w: .24, a: 1 }); if (z > 0) c.fx.zone(46.2, .35, { r: 1.9 * z, c: GOLD, a: .9 }); },
    hud: (c, P) => { const k = ease.out(clamp((c.t - ph('q06', 1)) / .16)); if (k > 0) c.hud.num('5', 'm', 540, 470, { size: 430 - 70 * k, align: 'center', c: GOLD, a: k }); } }),
  // ---- Neves runs into it
  shot('run', { play: 0, mb: 6, look: c => { hide(c, 'back', 'dias', 'semedo'); dim(c.film, .62, ['neves', 'collins', 'egan']); glow(c.A.neves, .14, PO); }, cam: (c, P) => { const [x, y] = c.A.neves.at(P); return { p: [x - 5.4, y + 2.6 - .3 * c.tt, 1.5], l: [x + 2.4, y - .8, 1.15], fov: 44, up: -.04, sh: 18 }; }, fx: (c, P) => { ring(c, 'neves', P, GOLD, { dash: 5 }); c.fx.trail(c.A.neves, -.9, P, { c: GOLD, a: .95, w: .18 }); ballFx(c, { len: .25, r: .5, px: 22 }); } }),
  shot('nevP', { play: () => .8 }),
  shot('head', { play: 0, mb: 6, shutter: .42, look: c => { hide(c, 'ref', 'cullen', 'mid', 'bernardo', 'back', 'dias', 'semedo'); dim(c.film, .74, ['neves', 'gk']); }, cam: (c, P) => { const [x, y] = c.A.neves.at(clamp(P, 1.0, 1.7)); return { p: [44.2 + .15 * c.tt, 3.0 - .2 * c.tt, 1.35], l: [x + .9, y - .15, 1.95], fov: 42, up: -.06, sh: 14 }; }, fx: (c, P) => { net(c, P); ballFx(c, { len: .16 }); spark(c, c.film.ball.h1, (P - HEAD) / .12); } }),
  // ---- what if number 22 had stayed?
  shot('if1', { grade: () => GREY, play: t => -.3 + .22 * t, look: c => { far(c); hide(c, 'collins'); dim(c.film, .5, ['ramos', 'neves', 'col_g']); ghost(c, 'col_g'); }, cam: (c, P) => { const pt = [[41, -5], [41, 4], [52.5, -4.6], [52.5, 4.6]]; return mixCam(BEHIND(pt, -6, 34), BEHIND(pt, 0, 46), ease.io(c.u)); }, fx: (c, P) => { midline(c, 1, { a: .6 }); ring(c, 'col_g', P, IE, { r: 1.15 * ease.back(clamp((c.tt - .3) / .3)), fill: .45, w: .12 }); }, hud: (c, P) => { maybe(c, .05); c.hud.tag(headOf(c.A.col_g), '22番', c.cam, { c: IE, size: 62, big: 1, t: c.tt - .4, dx: 90 }); } }),
  shot('if2', { grade: () => GREY, play: t => .55 + .18 * t, look: c => { far(c); hide(c, 'collins'); dim(c.film, .42, ['ramos', 'col_g']); ghost(c, 'col_g'); glow(c.A.ramos, .3 * sstep(.4, .8, c.tt), PO); }, cam: (c, P) => { const pt = [[42, -6.4], [42, 2.4], [51.5, -6.2], [51.5, 2.6]]; return mixCam(BEHIND(pt, -4, 36), BEHIND(pt, 8, 46), ease.io(c.u)); }, fx: (c, P) => { const A = c.A.ramos.at(P), B = c.A.col_g.at(P), q = ease.io(clamp((c.t - at('p28') - .6) / .6)); ring(c, 'col_g', P, IE, { r: 1.0, w: .08 }); ring(c, 'ramos', P, GOLD, { r: 1.3 * ease.back(clamp((c.t - at('p28') - .3) / .3)), fill: .5, w: .13 }); if (q > 0) c.fx.path([A, [lerp(A[0], B[0], q), lerp(A[1], B[1], q)]], { c: WHITE, w: .14, dash: .6, a: .9 }); }, hud: (c, P) => { c.hud.tag(headOf(c.A.ramos), 'ラモス', c.cam, { c: GOLD, size: 66, big: 1, t: c.t - at('p28') - .3, dx: -60 }); if (c.t < ph('p28', 1)) maybe(c, -1); word(c, '一人になる', ph('p28', 1) + .05, { y: 420, size: 168, c: GOLD }); } }),
  // ---- the goal at real speed, nobody speaks
  shot('real', { play: () => 3, hud: c => { const t = c.tt - 3.5; c.hud.flash(.3 * Math.exp(-Math.max(0, t) * 11) * (t >= 0 ? 1 : 0)); } }), shot('joy', { play: () => 3, hud: c => score(c, clamp((c.tt - .1) / .14), '1 – 0', '90+1分　ネヴェス', { y: 430 }) }),
  shot('fair', { play: () => 3, hud: c => place(c, '後半　ロナウドのPK', clamp(c.tt / .15)) }), shot('fist', { play: () => 3, hud: c => { const q = c.t - ph('q08', 2); word(c, 'あと少し', ph('q08', 2), { y: 400, size: 165, c: GOLD }); } }),
  shot('next', { play: () => 3, hud: c => { veil(c, .55, 720); word(c, 'クロスの前に', at('p37') + .9, { y: 300, size: 120 }); word(c, 'フォワードを見る', ph('p37', 1) + .1, { y: 480, size: 126, c: GOLD }); } }),
  shot('law', { play: () => 3 }), shot('last', { play: () => 3 }), shot('loop', { play: () => 3 }),
];
const inv = clocks(shots, {
  [X.step]: [[X.step, -.25], [X.step + 1.6, .05], [X.drag, 1.15]],
  [X.drag]: [[X.drag, -.35], [X.drag + 1.0, -.15], [X.drag + 3.6, HEAD - .06], [X.ronP, HEAD]],
  [X.run]: [[X.run, .10], [X.nevP, 1.18]],
  [X.head]: [[X.head, 1.06], [X.head + .85, HEAD], [X.head + 1.45, HEAD + .10], [X.if1, 1.98]],
});
// ---------------------------------------------------------------- real footage and photographs (credits: data/clips.json, data/photos.json)
const MEN = { colour: .9, dim: .38, blur: 7, con: 1.06 };
const LIVE = { push: .03, slam: .04, flash: .35, hud: 1, top: .30, topTo: .4, gain: 1.04, sat: 1.02 };
const TALL = { ...LIVE, box: [0, 285, 1080, 1350], edge: 150, foot: 150, wall: 1, back: .42 };
const FZ = { ...LIVE, box: BOX, edge: 90, foot: 90, wall: 1, back: .42, push: 0, slam: 0, top: 0 };
const COVER = { ...LIVE, box: [0, 590, 1080, 1920], edge: 260, foot: 0, wall: 1, back: .40, top: .62, topTo: .40, flash: 0, slam: 0 };
const PHOTOS = [
  [0, X.pk, 'pt_ron', { ...COVER, time: t => 1.25 + t * .8 }],
  [X.pk, X.mob, 'pt_pk', { ...TALL, time: t => 1.05 + t }],
  [X.mob, X.won, 'pt_kel', { ...TALL, time: t => 1.1 + t * 1.1 }],
  [X.won, X.ramP, 'pt_goal', { ...TALL, time: t => 2.62 + t * .85 }],
  [X.ramP, X.fz, 'ramos', { ...MEN, at: [560, 900], k: .96, name: 'ラモス', c: GOLD, hor: 1, nz: 230, nx: 540, ny: 400, ez: 80, push: .06, nt: .22 }],
  [X.fz, X.dive, 'pt_fz', { ...FZ, flash: .3, scan: SCAN, time: t => lerp(.55, 1.0, clamp(t / .35)) }],
  [X.late, X.two, 'pt_flags', { ...LIVE, top: .5, topTo: .5 }],
  [X.cnt, X.cen, 'pt_fz', { ...FZ, flash: .3, time: () => 1.0 }],
  [X.ronP, X.far, 'pt_ron', { ...LIVE, box: [0, 260, 1080, 1920], edge: 200, foot: 0, wall: 1, back: .4, time: t => 2.1 + t, name: 'ロナウド', hor: 1, nz: 190, nx: 540, ny: 320, ez: 74, top: .55, topTo: .32 }],
  [X.nevP, X.head, 'neves', { ...MEN, at: [560, 900], k: .92, name: 'ネヴェス', c: WHITE, hor: 1, nz: 200, nx: 540, ny: 400, ez: 80, push: .06 }],
  [X.real, X.joy, 'pt_goal', { ...TALL, time: t => t }],
  [X.joy, X.fair, 'pt_run', { ...TALL, time: t => .1 + t }],
  [X.fair, X.fist, 'pt_kel', { ...TALL, time: t => .1 + t * 1.05 }],
  [X.fist, X.next, 'pt_goal', { ...TALL, time: t => Math.min(3.06, 2.5 + t * .42), look: [620, 700], k: t => lerp(1.0, 1.35, ease.io(clamp(t / 1.6))), push: 0 }],
  [X.next, X.law, 'pt_c1', { ...TALL, time: t => Math.min(2.9, t * .58) }],
  [X.law, X.last, 'pt_end', { ...LIVE, top: .45, time: t => .1 + t }],
  [X.last, X.loop, 'ramos2', { ...MEN, colour: .55, at: [540, 1040], k: .92, name: 0, dim: .28, blur: 12, push: .05, slam: .05, hud: 1 }],
  [X.loop, X.end, 'pt_ron', { ...COVER, flash: .4, time: t => .8 + t * .7 }],
];
export const SH = Object.fromEntries(Object.keys(X).filter(k => k !== 'end').map(k => [k, shots.find(s => s.a === X[k])]));
export { X, inv, G, NET, T, CAM, FROZEN, seat, onReal, ringOn, lineOn, SPOT, MIDDLE, FRONT3, BEHIND, hero, ring, net, feet, midline, ghost, far, cast, makeBall, setup };
const hit = (t, g = -4, o = {}) => [[t, 'tom', g, { wet: -8, ...o }], [t, 'sub', g - 3]], KICK = X.real + 1.62, HIT = X.real + 3.055, WIN = X.real + 3.5, pkK = X.pk + .36, pkS = X.pk + .60;
const c5 = i => ph('p15', 1) + .1 + i * .17, c3 = i => ph('p15', 2) + .1 + i * .17, mid0 = ph('q04', 1) + .75, near0 = ph('p19', 1) + .62, m25 = ph('q05', 2), m5 = ph('q06', 1), heads = X.head + .85;
const sound = {
  // v6p.wav = the piece up to the goal at real speed, silence, its great lift exactly when the ball is in the net (tools/music.py --join)
  music: { f: 'v6p.wav', at: 0, from: 0, duck: 7, g: [[0, 1], [X.ramP, 0], [X.cnt, 0], [X.gap, -1], [m5, 1], [X.run, -1], [X.head - .05, -3], [X.head + .1, -9], [X.if1, -9], [X.if1 + .2, -7], [X.real - .5, -9], [X.real - .02, -60], [WIN - .03, -60], [WIN - .005, .8], [X.joy + 1, 0], [X.fair, -1], [X.fair + .3, -4], [X.next, -1], [X.law, 0], [X.end - .5, 1], [X.end, -8]] },
  amb: [[0, 2], [X.pk, 3], [pkS, 7], [X.mob, 6], [X.won, 3], [X.ramP - .05, 2], [X.ramP + .1, -11], [X.fz, -4], [X.dive, -8], [X.late - .05, -8], [X.late + .1, 1], [X.two, -6], [X.cnt, -4], [X.cen, -8], [X.step, -7], [X.ronP, -4], [X.far, -8], [X.gap, -10], [X.run, -5], [X.nevP, -11], [X.head, -12], [heads, -6], [X.if1 + .1, -17], [X.real - .1, -17], [X.real + .03, 1], [KICK, 2], [HIT, 4], [WIN, 6], [WIN + .25, 8], [X.joy, 6], [X.fair - .1, 3], [X.fair + .15, -5], [X.fist, -7], [X.next, -3], [X.law, -3], [X.last - .05, -6], [X.last + .15, -13], [X.loop - .1, -10], [X.loop + .05, 2], [X.end, 1]],
  mute: [[0, 0], [X.ramP - .02, 0], [X.ramP + .1, .9], [X.fz, .4], [X.dive, .6], [X.late, 0], [X.two, .5], [X.cnt, .5], [X.cen, .6], [X.ronP, .3], [X.far, .6], [X.gap, .85], [X.run, .4], [X.nevP, .9], [X.head, .9], [X.if1 + .1, 1], [X.real - .05, 1], [X.real + .02, 0], [X.fair, .3], [X.fist, .7], [X.next, .2], [X.law, .2], [X.last, .9], [X.loop - .05, .9], [X.loop + .05, 0], [X.end, 0]],
  sfx: [
    [0, 'cheer_m', -6, { len: 1.7, fi: .01, fo: .5, hp: 160 }], [.02, 'sub', -6], [0.02, 'tom', -5, { wet: -8 }], [.9, 'heart2', -10, { len: 1.1, fo: .2, lp: 280 }], [X.pk - .02, 'swipe', -9, { peak: 1 }], [pkK, 'kick', 1, { wet: -6 }], [pkS, 'cloth', -3, { rate: 1.2 }], ...hit(pkS, -2), [pkS + .03, 'gasp', -4], [pkS + .1, 'groan1', -6, { len: 2.4, fo: .8 }], [X.mob - .02, 'swipe', -12, { peak: 1 }],
    [X.won - .02, 'swipe', -9, { peak: 1 }], [X.won + .05, 'cheer_m', -7, { len: 1.3, fi: .05, fo: .5 }], [X.ramP - .02, 'shutter', -2], ...hit(X.ramP, -3), [ph('q01', 2), 'gold', -6], [X.fz - .02, 'swipe', -10, { peak: 1 }], [X.fz + .35, 'stop', -5], [X.fz + .42, 'pop2', -7], [X.dive - SCAN - .01, 'scan', -5], [X.dive + .05, 'air', -7, { peak: .6 }], [X.dive + 1.0, 'tom', -6, { wet: -8 }], [X.dive + 1.0, 'gold', -9],
    [X.late - .02, 'swipe', -9, { peak: 1 }], [X.late + .1, 'pop', -7], ...hit(ph('q02', 1), -4), [X.two - .02, 'swipe', -10, { peak: 1, rate: .8 }], [X.two + .2, 'air', -10, { peak: .6, rate: .8 }], [ph('q03', 1) + .12, 'pop2', -7], [ph('q03', 1) + .24, 'pop2', -8, { rate: 1.12 }], [ph('q03', 1) + .5, 'metal', -10, { peak: 1, rate: .9 }], ...hit(ph('q03', 1) + .97, -4),
    [X.cnt - .02, 'swipe', -9, { peak: 1 }], ...count(5, i => [c5(i), 'pop2', -7 + i * .4, { rate: .9 + i * .07 }]), [ph('p15', 1) + 1.3, 'pop', -9], ...count(3, i => [c3(i), 'pop2', -6 + i * .4, { rate: 1.15 + i * .09 }]), ...hit(c3(2), -4), [X.cen - .02, 'swipe', -10, { peak: 1, rate: .8 }], [X.cen + .2, 'air', -9, { peak: .6, rate: .8 }], [ph('q04', 1), 'metal', -9, { peak: 1, rate: .85 }], ...hit(mid0, -2), [mid0, 'gold', -7],
    [X.step - .02, 'swipe', -8, { peak: 1 }], [X.step + .15, 'kick', -6, { rate: .9, wet: -6 }], ...steps(X.step + .5, X.step + 3.9, 9, -9), ...hit(near0, -2), [near0, 'gold', -7], [X.drag - .02, 'swipe', -9, { peak: 1, rate: .8 }], ...steps(X.drag + .9, X.drag + 3.6, 8, -10), [ph('q05', 1) + .2, 'air', -8, { peak: .7, rate: .8 }], [m25 - .15, 'metal', -9, { peak: 1, rate: .85 }], ...hit(m25, -1), [m25, 'gold', -6],
    [X.ronP - .02, 'shutter', -3], ...hit(X.ronP, -4), [X.far - .02, 'swipe', -9, { peak: 1 }], [X.far + .35, 'pop2', -8], ...hit(X.far + .55, -4), [X.gap - .02, 'swipe', -10, { peak: 1, rate: .8 }], [at('q06') + .3, 'air', -8, { peak: .7, rate: .7 }], ...hit(m5, -1), [m5, 'gold', -5], [m5 + .3, 'metal', -9, { peak: 1, rate: .9 }],
    [X.run - .02, 'swipe', -8, { peak: 1 }], ...steps(X.run + .1, X.nevP - .1, 7, -6), [X.nevP - .02, 'shutter', -2], ...hit(X.nevP, -4), [X.head - .01, 'stop', -5], [X.head + .02, 'vacuum', -9, { len: .8, fo: .2 }], [heads, 'kick', 0, { rate: .75, wet: -5 }], ...hit(heads, -2, { rate: .85 }), [heads + .5, 'cloth', -5, { rate: 1.2 }], [X.if1 - .55, 'net', -3, { wet: -8, rate: .9 }],
    [X.if1, 'swipe', -6, { peak: 1, rate: .7 }], [X.if1 + .02, 'stop', -3], [X.if1 + .3, 'pop2', -6, { rate: .8 }], [ph('q07', 1), 'air', -10, { peak: .4, rate: .8 }], [X.if2 - .02, 'swipe', -11, { peak: 1, rate: .7 }], [at('p28') + .3, 'pop2', -6, { rate: 1.1 }], ...hit(ph('p28', 1) + .05, -2, { rate: .9 }),
    // the goal at real speed
    [X.real - .02, 'swipe', -9, { peak: 1 }], ...steps(X.real + .5, KICK - .1, 5, -13), [KICK, 'kick', 2, { wet: -5 }], [KICK + .1, 'air', -8, { peak: .4 }], [HIT - .5, 'gasp', -8], [HIT, 'kick', 0, { rate: .78, wet: -5 }], [HIT, 'tom', -6, { wet: -8 }], [WIN + .02, 'net', 1, { wet: -7 }], [WIN, 'sub2', -3, { fo: .8 }], [WIN + .01, 'cheer_l', 1, { fo: 2.2, len: 4.6, hp: 160 }], [WIN + .5, 'cheer_m', -4, { fo: 1.6 }], [X.joy + .1, 'pop', -9],
    [X.fair - .02, 'swipe', -9, { peak: 1 }], [X.fist - .02, 'swipe', -10, { peak: 1 }], ...hit(ph('q08', 2), -3), [X.fist + 1.0, 'heart', -9, { len: 1.3, fo: .3, lp: 260 }], [X.next - .02, 'swipe', -9, { peak: 1 }], ...hit(at('p37') + .9, -4), ...hit(ph('p37', 1) + .1, -3), [ph('p37', 1) + .1, 'gold', -8],
    [X.law - .02, 'swipe', -12, { peak: 1 }], [X.law + .05, 'cheer_m', -10, { len: 3.4, fi: .4, fo: 1 }], [X.last - .02, 'shutter', -3], ...hit(X.last, -4), ...hit(ph('l16', 1), -2), [ph('l16', 1), 'gold', -5], [X.loop - .02, 'swipe', -9, { peak: 1 }],
  ],
};
export default { name: 'neves', TL, sound, whips: [[X.step, 1, .8], [X.if1, 1, 1.1]], photos: PHOTOS, tracks: T, cast, face: t => { const k = [[-1, 33.8, -22.5], [0, 33.8, -22.5], [.6, 37.7, -11.5], [HEAD, 47.1, -1.1], [GOAL, 52.5, -3]]; let i = 0; while (i < k.length - 2 && t > k[i + 1][0]) i++; const u = clamp((t - k[i][0]) / (k[i + 1][0] - k[i][0])); return [lerp(k[i][1], k[i + 1][1], u), lerp(k[i][2], k[i + 1][2], u)]; }, ball: makeBall, setup, world: { home: ['#b3202a', '#d8352c', '#14503c'], away: ['#b3202a', '#1b8a4c', '#e7e2d8'] }, shots,
  over: (c, P) => { const t = c.t, h = c.hud;
    if (t < X.pk || t >= X.loop) { h.title([['ポルトガル 1–0 アイルランド', 62, '#e6edfa', 2]], 150, { t: 9 }); h.title([['ロナウドのPK失敗', 120, WHITE]], 340, { t: 9 }); h.title([['なぜ、勝てた？', 158, GOLD]], 560, { t: 9, ez: 60 }); }
    else if (t < X.last) h.bug(sstep(X.pk, X.pk + .3, t));
    if (t >= X.last && t < X.loop) { const m = ph('l16', 1); h.title([['ボールの外側に', 112]], 330, { t: t - at('l16') + .05, ez: 44 }); h.title([['もう一人の主役がいる', 100, GOLD]], 520, { t: t - m + .05, ez: 44 }); }
    captions(c, TL, ['l16', ...(t < X.pk ? ['p01#0'] : [])]); } };
