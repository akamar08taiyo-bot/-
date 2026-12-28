// Real photographs as moving cards.  Background, a huge name, the man and the ball lie at different depths, one slow push of the camera goes past them.
// The layers come from tools/photo.py (folder work/photo/set or PHOTO=...).  Only framing, light and colour change, never a face or a body.
//   scene.photos = [[film time in, out, id, options], ...]     two entries with the same times and a clip each = split picture
//   options:  at [x, y] = where the face (or `look`) stands on the page,  k = size (page pixels per layer pixel; layers are 1900 high),  look [x, y] = point of the photo the camera looks at;  at, k, look, light, shade may be functions of (t, u)
//             name / en / c / side 'l'|'r' / nx, ny, nz = the name (name: 0 = none; front: 1 = before the man; mid: 'main' = between that layer and the next; hor: 1 = in one line),  shade {part: 0..1} = that person stands in the dark,  fade {part: px} = his upper edge melts into the background (head cut by the photo)
//             light [x, y, r, dark] = pool of light in pixels of the original photo,  dim = how bright the background is,  gain = exposure of the people,  lift 0..1 = opens the shadows of the people without burning the bright parts,  without [parts] = left out,  tone 0..1 = colour drained,  flash = strength of the white picture at the start,  push, pan = movement,  depth {part: q},  clip = [[x, y], ...] part of the page,  hud: 1 = the graphics of the shot stay on top
import { clamp, ease, lerp, sstep } from './util.js';
import { COL } from './hud.js';
import { EN } from './en.js';
const P = {}, cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => i.decode().then(() => ok(i), no); i.onerror = () => no(new Error('no photo ' + src)); i.src = src; });
export async function loadPhotos(ids) { await Promise.all(ids.map(async id => { if (P[id]) return; const r = await fetch(`/photo/${id}.json`); if (!r.ok) throw new Error(`photo ${id} is missing: run tools/photo.py`); const m = await r.json(); if (m.clip) { m.f = await Promise.all([...Array(m.n)].map((_, i) => img(`/photo/${id}_${String(i + 1).padStart(3, '0')}.jpg`))); P[id] = m; return; } m.bg = await img(`/photo/${id}_bg.jpg`); for (const l of m.layers) l.i = await img(`/photo/${id}_${l.n}.webp`); P[id] = m; })); }
export const photosAt = (L, t) => (L || []).filter(q => t >= q[0] - 1e-4 && t < q[1] - 1e-4);
let grain = null, tmp = null, acc = null, one = null, one2 = null;
const noise = () => { if (grain) return grain; grain = cv(256, 256); const g = grain.getContext('2d'), d = g.createImageData(256, 256); let s = 7; for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = 128 + ((s / 2147483647) - .5) * 190; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); return grain; };
// vertical Japanese lettering: long vowel marks turn, small kana move up and to the right
const SMALL = 'ァィゥェォッャュョぁぃぅぇぉっゃゅょ';
export function vertical(g, s, x, y, z) { for (const ch of s) { if (ch === '・') { g.fillText(ch, x, y + z * .60); y += z * .52; continue; } g.save(); if (ch === 'ー') { g.translate(x, y + z * .5); g.rotate(Math.PI / 2); g.fillText(ch, 0, z * .36); } else { const q = SMALL.includes(ch); g.fillText(ch, x + (q ? z * .10 : 0), y + z * (q ? .76 : .86)); } g.restore(); y += z * (SMALL.includes(ch) ? .86 : 1); } return y; }
const count = s => [...s].reduce((n, c) => n + (c === '・' ? .52 : SMALL.includes(c) ? .86 : 1), 0);

// options that may change with time are functions of (seconds since the start, 0..1)
const val = (v, t, u) => (typeof v === 'function' ? v(t, u) : v);
// a real moving picture (tools/clip.py).  box [x, y, w, h] = its place on the page (behind it the same picture, large, dark and out of focus),  look [x, y] = the point of the picture that keeps its place while it grows,  k = size (1 = fills the box),  speed, skip = seconds,  time = t => second of the clip (slow motion: two pictures are blended),  top = darkness of the upper part (under a title), topTo = where it ends (0..1 of the page),  gain, sat, push, slam as for photos,  edge = px over which it melts into its own dark copy at the top (220),  bare: 1 = nothing behind the box (two boxes at once = split picture),  foot = the same at the lower edge (200, 0 = none),  con = contrast
function moving(g, W, H, m, t, d, o) {
  const u = clamp(t / d), q = clamp((o.time ? o.time(t) : t * (o.speed ?? 1) + (o.skip ?? 0)) * m.fps + .001, 0, m.n - 1), i0 = Math.floor(q), im = m.f[i0], im2 = o.time && q - i0 > .02 ? m.f[Math.min(m.n - 1, i0 + 1)] : null, [x, y, w, h] = o.box || [0, 0, W, H], z = (1 + (o.slam ?? .10) * Math.exp(-t * 17)) * (1 + (o.push ?? .04) * u) * (val(o.k, t, u) ?? 1), s = Math.max(w / m.w, h / m.h) * z, [lx, ly] = val(o.look, t, u) || [m.w / 2, m.h / 2], fx = Math.max(0, m.w - w / s), fy = Math.max(0, m.h - h / s), sx = clamp(lx / m.w) * fx, sy = clamp(ly / m.h) * fy;
  const box = o.box, low = y + h < H - 4, e = box ? o.edge ?? (y > 0 ? 220 : 0) : 0, ft = low ? o.foot ?? 200 : 0, K = g.getTransform().a;
  if (box && !o.bare) { const S = Math.max(W / m.w, H / m.h) * 1.12; g.filter = `blur(${44 * K}px) brightness(.36) saturate(.85)`; g.drawImage(im, (W - m.w * S) / 2, (H - m.h * S) / 2, m.w * S, m.h * S); g.filter = 'none'; }
  { // the sharp picture; in a box it melts into its own dark, blurred copy at the upper and lower edge: no line across the page
    const c = one2 || (one2 = cv(1, 1)), cw = Math.ceil(w * K), ch = Math.ceil(h * K); if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; } const q2 = c.getContext('2d'); q2.setTransform(1, 0, 0, 1, 0, 0); q2.globalCompositeOperation = 'source-over'; q2.clearRect(0, 0, cw, ch); q2.setTransform(K, 0, 0, K, -x * K, -y * K); q2.imageSmoothingQuality = 'high';
    q2.filter = `brightness(${val(o.gain, t, u) ?? .92}) saturate(${o.sat ?? .92}) contrast(${o.con ?? 1.08})`; q2.drawImage(im, x - sx * s, y - sy * s, m.w * s, m.h * s); if (im2) { q2.globalAlpha = q - i0; q2.drawImage(im2, x - sx * s, y - sy * s, m.w * s, m.h * s); q2.globalAlpha = 1; } q2.filter = 'none';
    if (e || ft) { q2.globalCompositeOperation = 'destination-in'; const G = q2.createLinearGradient(0, y, 0, y + h), k0 = e / h, k1 = 1 - ft / h, soft = v => v * v * (3 - 2 * v); for (let i = 0; i <= 8; i++) { G.addColorStop(k0 * i / 8, `rgba(0,0,0,${e ? soft(i / 8) : 1})`); G.addColorStop(k1 + (1 - k1) * i / 8, `rgba(0,0,0,${ft ? soft(1 - i / 8) : 1})`); } q2.fillStyle = G; q2.fillRect(x, y, w, h); q2.globalCompositeOperation = 'source-over'; }
    g.drawImage(c, x, y, cw / K, ch / K); }
  const [bx, by, bw, bh] = box && !o.bare ? [0, 0, W, H] : [x, y, w, h];   // the darkness for the words lies over the whole page, else the box shows as a line
  g.save(); g.beginPath(); g.rect(bx, by, bw, bh); g.clip();
  if (o.top) { const T = g.createLinearGradient(0, 0, 0, H * (o.topTo ?? .46)); T.addColorStop(0, `rgba(4,8,22,${o.top})`); T.addColorStop(.62, `rgba(4,8,22,${o.top * .72})`); T.addColorStop(1, 'rgba(4,8,22,0)'); g.fillStyle = T; g.fillRect(bx, by, bw, bh); }
  const G = g.createLinearGradient(0, H * .62, 0, H); G.addColorStop(0, 'rgba(4,8,22,0)'); G.addColorStop(1, 'rgba(4,8,22,.62)'); g.fillStyle = G; g.fillRect(bx, by, bw, bh); g.restore();
}
function card(g, W, H, id, t, d, o) {
  if (P[id].clip) return moving(g, W, H, P[id], t, d, o);
  const m = P[id], u = clamp(t / d), px = p => [(p[0] + (m.pad ? m.pad[0] : 0)) * m.k, (p[1] + (m.pad ? m.pad[1] : 0)) * m.k], F0 = o.face ? px(o.face) : m.face, f = o.look ? px(val(o.look, t, u)) : F0, at = val(o.at, t, u) || [W / 2, H * .34], k = val(o.k, t, u) ?? 1.2, push = o.push ?? .055, slam = o.slam ?? .15, z = q => (1 + slam * q * Math.exp(-t * 17)) * (1 + push * q * u), pan = o.pan || [16, 0];
  const D = { bg: .8, ...(o.depth || {}) }, dep = n => D[n] ?? (n === 'ball' ? 1.05 : 1), pos = (q, zq) => [at[0] + (F0[0] - f[0]) * k * q - F0[0] * k * zq + pan[0] * q * (u - .5), at[1] + (F0[1] - f[1]) * k * q - F0[1] * k * zq + pan[1] * q * (u - .5)]; // page position of the photo's corner for a layer at depth q
  g.save(); if (o.clip) { g.beginPath(); o.clip.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.clip(); }
  const bx = o.clip ? [Math.min(...o.clip.map(p => p[0])), Math.min(...o.clip.map(p => p[1])), Math.max(...o.clip.map(p => p[0])), Math.max(...o.clip.map(p => p[1]))] : [0, 0, W, H];
  { // the background always fills the page
    const q = D.bg, zb = z(.45), fx = f[0], fy = f[1], s = o.bk ?? Math.max(k * zb, (at[0] - bx[0]) / fx, (bx[2] - at[0]) / (m.w - fx), (at[1] - bx[1]) / fy, (bx[3] - at[1]) / (m.h - fy)), c = at.map((v, i) => v + ((F0[i] - f[i]) * q - F0[i]) * s + pan[i] * .35 * (u - .5)), x = Math.min(bx[0], Math.max(bx[2] - m.w * s, c[0])), y = Math.min(bx[1], Math.max(bx[3] - m.h * s, c[1]));
    const lit = o.dim ?? (m.layers.length ? .60 : .85), blur = o.blur ?? (m.layers.length ? 5 : 0); g.filter = `brightness(${lit}) saturate(${o.sat ?? .82}) contrast(1.06)${blur ? ` blur(${blur}px)` : ''}`; g.drawImage(m.bg, x, y, m.w * s, m.h * s); g.filter = 'none';
    const G = g.createLinearGradient(0, bx[1], 0, bx[3]); G.addColorStop(0, `rgba(5,11,30,${o.top ?? .62})`); G.addColorStop(.42, 'rgba(6,14,38,.16)'); G.addColorStop(1, 'rgba(4,8,22,.55)'); g.fillStyle = G; g.fillRect(bx[0], bx[1], bx[2] - bx[0], bx[3] - bx[1]); }
  // the name stands behind the man (front: 1 = before him)
  const name = o.name ?? m.name, en = o.en ?? m.en, title = () => { if (!name) return;
    const a = ease.out((t - (o.nt ?? 0)) / .10); if (a <= 0) return; const zoom = 1 + .10 * Math.exp(-Math.max(0, t - .03) * 13), gold = o.c && o.c !== COL.white, enOn = en && EN.mode;
    if (o.hor) { const hz = o.nz ?? 200, hx = (o.nx ?? W / 2) + pan[0] * .62 * (u - .5), hy = o.ny ?? 420; g.save(); g.globalAlpha = a; g.translate(hx, hy); g.scale(zoom, zoom); g.textAlign = 'center'; g.font = `800 ${hz}px "Shippori Mincho B1"`; g.fillStyle = o.c || COL.white; g.shadowColor = 'rgba(2,5,14,.6)'; g.shadowBlur = 40; g.fillText(name, 0, 0); if (enOn) { const ez = o.ez ?? 70; g.font = `700 ${ez}px "Barlow Condensed"`; g.letterSpacing = ez * .08 + 'px'; g.fillStyle = gold ? '#ffe3ae' : COL.en; g.fillText(en, 0, ez * 1.12); } g.restore(); return; }
    const n = count(name), nz = o.nz ?? Math.min(430, 1000 / n), left = (o.side || 'l') === 'l', q = zoom, nx = (o.nx ?? (left ? nz * .56 : W - nz * .56)) + pan[0] * .62 * (u - .5), ny = o.ny ?? 250;
    g.save(); g.globalAlpha = a; g.translate(nx, ny); g.scale(q, q); g.textAlign = 'center'; g.font = `800 ${nz}px "Shippori Mincho B1"`; g.fillStyle = o.c || COL.white; g.shadowColor = 'rgba(2,5,14,.6)'; g.shadowBlur = 40; vertical(g, name, 0, 0, nz); g.restore();
    if (enOn) { g.save(); g.globalAlpha = a * .92; const ez = o.ez ?? 78; g.font = `700 ${ez}px "Barlow Condensed"`; g.letterSpacing = ez * .06 + 'px'; g.fillStyle = gold ? '#ffe3ae' : COL.en; g.shadowColor = 'rgba(2,5,14,.6)'; g.shadowBlur = 20; g.translate(left ? nx + nz * .5 + ez * .30 : nx - nz * .5 - ez * .30, ny + nz * .10); g.rotate(Math.PI / 2); g.textAlign = 'left'; g.fillText(en, 0, left ? 0 : ez * .72); g.restore(); } };
  if (!o.front && !o.mid) title();
  // the people, then the ball in front of them
  const sh = val(o.shade, t, u) || {}, fade = o.fade || {};
  for (const l of m.layers) { const q = dep(l.n), zq = z(q === 1 ? 1 : 1 + (q - 1) * 3), [x0, y0] = pos(q, zq), s = k * zq, x = x0 + l.x * s, y = y0 + l.y * s, w = l.w * s, h = l.h * s; if (o.without && o.without.includes(l.n)) continue;
    let im = l.i; const A = sh[l.n] || 0, fd = fade[l.n]; if (A || fd || o.light) { // light and shadow, on the cut-out only
      const c = one || (one = cv(1, 1)); c.width = l.w; c.height = l.h; const e = c.getContext('2d'); e.drawImage(l.i, 0, 0, l.w, l.h); e.globalCompositeOperation = 'source-atop';
      if (A) { e.fillStyle = `rgba(4,9,26,${A})`; e.fillRect(0, 0, l.w, l.h); }
      if (o.light) { const [lx, ly, r, dark = .72] = val(o.light, t, u), [X, Y] = px([lx, ly]), R = r * m.k, G = e.createRadialGradient(X - l.x, Y - l.y, R * .35, X - l.x, Y - l.y, R); G.addColorStop(0, 'rgba(4,8,22,0)'); G.addColorStop(1, `rgba(4,8,22,${dark})`); e.fillStyle = G; e.fillRect(0, 0, l.w, l.h); }
      if (fd) { const y1 = px([0, fd])[1] - l.y, y2 = px([0, 0])[1] - l.y, G = e.createLinearGradient(0, y2, 0, y1); G.addColorStop(0, 'rgba(0,0,0,1)'); G.addColorStop(1, 'rgba(0,0,0,0)'); e.globalCompositeOperation = 'destination-out'; e.fillStyle = G; e.fillRect(0, 0, l.w, y1); }
      e.globalCompositeOperation = 'source-over'; im = c; }
    g.save(); g.shadowColor = 'rgba(1,3,10,.72)'; g.shadowBlur = o.shadow ?? 46; g.shadowOffsetX = o.sx ?? 0; g.shadowOffsetY = 8; if (o.gain) g.filter = `brightness(${val(o.gain, t, u)}) contrast(1.06)`; g.drawImage(im, x, y, w, h); if (o.lift) { g.shadowColor = 'transparent'; g.globalCompositeOperation = 'screen'; g.globalAlpha = val(o.lift, t, u); g.drawImage(im, x, y, w, h); } g.restore(); if (o.mid === l.n) title(); }
  if (o.tone) { g.save(); g.globalCompositeOperation = 'saturation'; g.globalAlpha = val(o.tone, t, u); g.fillStyle = '#808080'; g.fillRect(bx[0], bx[1], bx[2] - bx[0], bx[3] - bx[1]); g.restore(); }
  if (o.front) title(); g.restore();
}
// everything that is on at film time t
export function drawPhotos(hud, L, t) {
  const g = hud.g, W = hud.W, H = hud.H, w = hud.c.width, h = hud.c.height; tmp = tmp && tmp.width === w && tmp.height === h ? tmp : cv(w, h); acc = acc && acc.width === w && acc.height === h ? acc : cv(w, h);
  const T = t - L[0][0], n = T < .16 ? 7 : 1, A = acc.getContext('2d'), G = tmp.getContext('2d'); A.setTransform(1, 0, 0, 1, 0, 0);
  for (let j = 0; j < n; j++) { const s = n > 1 ? ((j + .5) / n - .5) * .62 / 30 : 0; G.setTransform(1, 0, 0, 1, 0, 0); G.globalAlpha = 1; G.fillStyle = '#050a18'; G.fillRect(0, 0, w, h); G.setTransform(hud.k, 0, 0, hud.k, 0, 0); G.imageSmoothingQuality = 'high'; for (const [a, b, id, o = {}] of L) card(G, W, H, id, Math.max(0, t + s - a), b - a, o); A.globalAlpha = 1 / (j + 1); A.drawImage(tmp, 0, 0); } A.globalAlpha = 1;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(acc, 0, 0); g.setTransform(hud.k, 0, 0, hud.k, 0, 0);
  for (const [, , , o = {}] of L) if (o.line) { const [x0, y0, x1, y1] = o.line; g.strokeStyle = COL.gold; g.lineWidth = 9; g.shadowColor = 'rgba(255,190,70,.7)'; g.shadowBlur = 26 * hud.k; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.shadowColor = 'transparent'; }
  // a band of light crosses once, then edges fall off, grain on top
  { const q = clamp(T / .55), x = lerp(-W * .7, W * 1.5, ease.out(q)), a = .30 * (1 - q); if (a > .01) { const G2 = g.createLinearGradient(x - 260, 0, x + 260, 190); G2.addColorStop(0, 'rgba(255,255,255,0)'); G2.addColorStop(.5, `rgba(255,246,226,${a})`); G2.addColorStop(1, 'rgba(255,255,255,0)'); g.globalCompositeOperation = 'screen'; g.fillStyle = G2; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; } }
  { const q = g.createRadialGradient(W / 2, H * .42, Math.min(W, H) * .52, W / 2, H * .45, Math.max(W, H) * .66); q.addColorStop(0, 'rgba(2,4,12,0)'); q.addColorStop(1, 'rgba(2,4,12,.62)'); g.fillStyle = q; g.fillRect(0, 0, W, H); }
  { const N = noise(), f = Math.round(t * 30), ox = (f * 97) % 256, oy = (f * 61) % 256; g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = .13; g.fillStyle = g.createPattern(N, 'repeat'); g.translate(-ox, -oy); g.fillRect(0, 0, W + 256, H + 256); g.restore(); }
  g.restore(); hud.shade(1); hud.flash((L[0][3]?.flash ?? .95) * Math.exp(-T * 26));
}
