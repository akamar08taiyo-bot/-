// 写真への書き込みの塗りつぶしのテクスチャ（木目・コルク・大理石など）。ユーザーの指示「こんな感じの塗りつぶしの選択肢をあたえる」2026-12-02
// （Excel の「図形の塗りつぶし → テクスチャ」の一覧のスクリーンショット。ベースプレートを木目で塗りたい）。
// Excel のテクスチャの絵は Microsoft のものなので使わず、このアプリの中で作る：決まった種（seed）の乱数で、つなぎ目の出ない 128×128 の絵を
// 画素で作り、PNG にする（fflate の zlibSync。ブラウザでもテストの Node でも同じ絵）。
// 画面・プレビュー・印刷（MarkLayer.tsx）は SVG の pattern、Excel（shinsei.ts の markShapeXml）は図形の「テクスチャ」と同じ blipFill の tile で敷きつめる。
// 図形には tex（テクスチャの名前）と、fill にテクスチャの平均の色（テクスチャを描けない所・前の版で開いたときの色）を持つ

import {zlibSync} from 'fflate';

/** テクスチャの絵の画素（正方形） */
export const TEX_PX = 128;
/** 紙の上（96dpi の画素）で敷きつめる1枚の大きさ。Excel の tile の倍率もこれ（128 画素の絵を 64 画素に＝50%） */
export const TEX_TILE = 64;

type RGB = [number, number, number];
type Maker = (x: number, y: number) => RGB;

/** 整数の座標から 0〜1 の決まった乱数 */
function hash(i: number, j: number, seed: number): number {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const mod = (a: number, n: number) => ((a % n) + n) % n;
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixRGB = (a: RGB, b: RGB, t: number): RGB => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** つなぎ目の出ない値のノイズ：絵の1辺に lx×ly 個の格子（端で最初に戻る） */
function noise(x: number, y: number, lx: number, ly: number, seed: number): number {
  const u = (x / TEX_PX) * lx;
  const v = (y / TEX_PX) * ly;
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [fx, fy] = [smooth(u - i), smooth(v - j)];
  const g = (a: number, b: number) => hash(mod(a, lx), mod(b, ly), seed);
  return mix(mix(g(i, j), g(i + 1, j), fx), mix(g(i, j + 1), g(i + 1, j + 1), fx), fy);
}
/** いくつかの細かさのノイズを重ねたもの（0〜1） */
function fbm(x: number, y: number, base: number, octaves: number, seed: number, stretch = 1): number {
  let [sum, amp, total, l] = [0, 1, 0, base];
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise(x, y, Math.max(1, Math.round(l / stretch)), l, seed + o * 17);
    total += amp;
    amp *= 0.5;
    l *= 2;
  }
  return sum / total;
}

/** 木目：横に流れる年輪の線（y 方向に rings 本。ノイズでゆらす）と細い繊維 */
const wood =
  (light: RGB, dark: RGB, rings: number, seed: number): Maker =>
  (x, y) => {
    const warp = fbm(x, y, 2, 3, seed) * 1.6;
    const v = (y / TEX_PX) * rings + warp;
    const s = v - Math.floor(v);
    const ring = Math.pow(Math.abs(Math.sin(s * Math.PI)), 0.35); // 線のまわりが暗い
    const fiber = noise(x, y, 4, 96, seed + 5) * 0.35 + noise(x, y, 2, 48, seed + 9) * 0.25;
    return mixRGB(dark, light, clamp01(ring * 0.75 + fiber));
  };

/** 粒の模様（コルク・砂・御影石・紙）：palette のどれかを、細かいノイズと1画素ずつの乱数で選ぶ */
const speckle =
  (base: RGB, specks: {c: RGB; p: number}[], seed: number, cloud = 0.12): Maker =>
  (x, y) => {
    const c = fbm(x, y, 4, 3, seed);
    let col: RGB = mixRGB(base, [base[0] * 0.85, base[1] * 0.85, base[2] * 0.85], c * cloud * 4);
    const r = hash(x, y, seed + 3);
    const blob = noise(x, y, 32, 32, seed + 7);
    let acc = 0;
    for (const s of specks) {
      acc += s.p;
      if (r < acc * (0.6 + blob * 0.8)) {
        col = mixRGB(col, s.c, 0.8);
        break;
      }
    }
    return col;
  };

/** 大理石：曲がった筋（sin にノイズを足す） */
const marble =
  (base: RGB, vein: RGB, seed: number): Maker =>
  (x, y) => {
    const t = (x / TEX_PX + y / TEX_PX) * 2 * Math.PI + fbm(x, y, 2, 4, seed) * 7;
    const v = Math.pow(1 - Math.abs(Math.sin(t)), 6);
    const cloud = fbm(x, y, 4, 3, seed + 11) * 0.15;
    return mixRGB(mixRGB(base, vein, cloud), vein, v * 0.85);
  };

/** 織物（キャンバス・デニム）：糸の上下と、少しのむら。twill はななめの綾織り */
const weave =
  (a: RGB, b: RGB, seed: number, twill: boolean): Maker =>
  (x, y) => {
    const on = twill ? mod(x + y, 4) < 2 : (mod(x, 4) < 2) !== (mod(y, 4) < 2); // 4 画素ごと（128 で割り切れるので、つなぎ目が出ない）
    const n = noise(x, y, 16, 16, seed) * 0.35 + hash(x, y, seed + 1) * 0.2;
    return mixRGB(on ? a : b, [255, 255, 255], (n - 0.25) * 0.4);
  };

/** 羊皮紙：大きなむら */
const parchment =
  (light: RGB, dark: RGB, seed: number): Maker =>
  (x, y) =>
    mixRGB(light, dark, clamp01(fbm(x, y, 2, 4, seed) * 1.4 - 0.35) * 0.8 + hash(x, y, seed) * 0.05);

export type TextureId =
  | 'wood-light'
  | 'wood'
  | 'wood-dark'
  | 'cork'
  | 'marble-white'
  | 'marble-brown'
  | 'granite'
  | 'sand'
  | 'paper'
  | 'parchment'
  | 'canvas'
  | 'denim';

/** テクスチャの一覧（塗りつぶしの「テクスチャ」に出す順。Excel の一覧と同じく4つずつ並べる） */
export const TEXTURES: {id: TextureId; name: string; make: Maker}[] = [
  {id: 'wood-light', name: '木目（明るい）', make: wood([226, 186, 128], [176, 124, 70], 5, 101)},
  {id: 'wood', name: '木目', make: wood([196, 136, 78], [128, 78, 38], 6, 202)},
  {id: 'wood-dark', name: '木目（濃い）', make: wood([122, 80, 48], [62, 38, 22], 6, 303)},
  {id: 'cork', name: 'コルク', make: speckle([196, 148, 98], [{c: [120, 78, 42], p: 0.22}, {c: [228, 190, 142], p: 0.16}], 404, 0.2)},
  {id: 'marble-white', name: '大理石（白）', make: marble([238, 238, 235], [150, 150, 152], 505)},
  {id: 'marble-brown', name: '大理石（茶）', make: marble([118, 72, 42], [214, 178, 140], 606)},
  {id: 'granite', name: '御影石', make: speckle([176, 174, 172], [{c: [58, 58, 60], p: 0.12}, {c: [226, 224, 222], p: 0.12}, {c: [176, 140, 132], p: 0.05}], 707, 0.16)},
  {id: 'sand', name: '砂', make: speckle([216, 196, 160], [{c: [176, 152, 112], p: 0.2}, {c: [240, 226, 196], p: 0.2}], 808, 0.1)},
  {id: 'paper', name: '再生紙', make: speckle([232, 228, 214], [{c: [196, 188, 170], p: 0.06}, {c: [150, 140, 120], p: 0.015}], 909, 0.08)},
  {id: 'parchment', name: '羊皮紙', make: parchment([244, 228, 188], [212, 182, 128], 1010)},
  {id: 'canvas', name: 'キャンバス', make: weave([232, 220, 194], [206, 192, 162], 1111, false)},
  {id: 'denim', name: 'デニム', make: weave([72, 98, 152], [104, 134, 186], 1212, true)},
];

const TEX_IDS = new Set<string>(TEXTURES.map((t) => t.id));
export const isTexture = (v: unknown): v is TextureId => typeof v === 'string' && TEX_IDS.has(v);
export const textureName = (id: TextureId): string => TEXTURES.find((t) => t.id === id)?.name ?? id;

/** 画素（RGBA）と平均の色 */
const made = new Map<TextureId, {rgba: Uint8Array; avg: string}>();
function pixels(id: TextureId): {rgba: Uint8Array; avg: string} {
  const hit = made.get(id);
  if (hit) return hit;
  const t = TEXTURES.find((x) => x.id === id)!;
  const rgba = new Uint8Array(TEX_PX * TEX_PX * 4);
  const sum = [0, 0, 0];
  for (let y = 0; y < TEX_PX; y++)
    for (let x = 0; x < TEX_PX; x++) {
      const c = t.make(x, y);
      const o = (y * TEX_PX + x) * 4;
      for (let i = 0; i < 3; i++) {
        const v = Math.round(Math.min(255, Math.max(0, c[i])));
        rgba[o + i] = v;
        sum[i] += v;
      }
      rgba[o + 3] = 255;
    }
  const n = TEX_PX * TEX_PX;
  const avg = sum.map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join('').toUpperCase();
  const out = {rgba, avg};
  made.set(id, out);
  return out;
}

/** テクスチャの平均の色（RRGGBB。図形の fill に入れておく色） */
export const textureColor = (id: TextureId): string => pixels(id).avg;

// ---------------------------------------------------------------- PNG

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

const pngs = new Map<TextureId, Uint8Array>();
/** テクスチャの PNG（128×128。Excel の xl/media に入れる・画面の data: URL にする） */
export function texturePng(id: TextureId): Uint8Array {
  const hit = pngs.get(id);
  if (hit) return hit;
  const {rgba} = pixels(id);
  const raw = new Uint8Array(TEX_PX * (TEX_PX * 3 + 1));
  for (let y = 0; y < TEX_PX; y++) {
    raw[y * (TEX_PX * 3 + 1)] = 0; // フィルタなし
    for (let x = 0; x < TEX_PX; x++) {
      const [s, d] = [(y * TEX_PX + x) * 4, y * (TEX_PX * 3 + 1) + 1 + x * 3];
      raw[d] = rgba[s];
      raw[d + 1] = rgba[s + 1];
      raw[d + 2] = rgba[s + 2];
    }
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, TEX_PX);
  dv.setUint32(4, TEX_PX);
  ihdr.set([8, 2, 0, 0, 0], 8); // 8bit・RGB
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlibSync(raw, {level: 9})), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  pngs.set(id, out);
  return out;
}

const urls = new Map<TextureId, string>();
/** 画面に出す data: URL（SVG の pattern の image） */
export function textureUrl(id: TextureId): string {
  const hit = urls.get(id);
  if (hit) return hit;
  const bytes = texturePng(id);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const url = `data:image/png;base64,${btoa(bin)}`;
  urls.set(id, url);
  return url;
}
