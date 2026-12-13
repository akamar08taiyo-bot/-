import type { V3 } from "../lib/math";

/**
 * 1章で使う「地域の模型」の地図。
 * 大きな川（利根川・江戸川・荒川）に囲まれた低い土地を、模式的に表したもの。
 * 実際の地図をなぞったものではなく、川の並びと「皿のような地形」だけを写している。
 * 単位は「地図の目盛り」。北が -z（画面の奥）、東が +x。高さは大きく強調してある。
 */
export const RU = 4; // 地図の 1 目盛りを、3D の世界ではこの倍率で作る（ほかの場面と同じ明かり・距離で撮るため）
export const REGION = { x0: -70, x1: 70, z0: -50, z1: 50, base: -12, cutZ: 8 };

type Pt = [number, number]; // [x, z]

/** 角の点をなめらかな曲線でつなぐ */
function smoothLine(pts: Pt[], per = 10): Pt[] {
  const out: Pt[] = [];
  const f = (a: number, b: number, c: number, d: number, t: number) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < per; s++) {
      const t = s / per;
      out.push([f(p0[0], p1[0], p2[0], p3[0], t), f(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** 川の通り道 */
export const RIVER = {
  tone: smoothLine([[-70, -41], [-45, -38], [-20, -39], [5, -36], [30, -37], [46, -36], [70, -31]]),
  edo: smoothLine([[46, -36], [48, -22], [45, -8], [46, 8], [44, 24], [46, 38], [43, 50]]),
  ara: smoothLine([[-70, -14], [-58, -8], [-50, 2], [-46, 16], [-40, 30], [-36, 42], [-33, 50]]),
  naka: smoothLine([[26, -34], [24, -22], [26, -10], [22.5, 2], [22, 14], [18, 26], [14, 38], [12, 50]]),
  furu: smoothLine([[-6, -36], [-2, -24], [3, -12], [7, -2], [10, 8], [14, 18], [18, 26]]),
  kura: smoothLine([[13, -24], [15, -12], [17.5, -2], [20, 5], [22, 12]]),
};
export const BIG = [RIVER.tone, RIVER.edo, RIVER.ara];
export const INNER = [RIVER.naka, RIVER.furu, RIVER.kura];

/** 施設のある場所（春日部市。江戸川のすぐ西） */
export const SITE: Pt = [39.5, 6];

function distToLine(line: Pt[], x: number, z: number) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const ax = line[i][0];
    const az = line[i][1];
    const bx = line[i + 1][0];
    const bz = line[i + 1][1];
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz || 1;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / len2));
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (d < best) {
      best = d;
    }
  }
  return best;
}
export const distBig = (x: number, z: number) => Math.min(...BIG.map((l) => distToLine(l, x, z)));
export const distInner = (x: number, z: number) => Math.min(...INNER.map((l) => distToLine(l, x, z)));

/** 折れ線を「片方の座標 → もう片方の座標」の関数として読む（川がその向きに一方通行のとき） */
function crossAt(line: Pt[], axis: 0 | 1, v: number): number | null {
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i][axis];
    const b = line[i + 1][axis];
    if ((a <= v && v <= b) || (b <= v && v <= a)) {
      const t = b === a ? 0 : (v - a) / (b - a);
      const o = axis === 0 ? 1 : 0;
      return line[i][o] + (line[i + 1][o] - line[i][o]) * t;
    }
  }
  return null;
}
/** その緯度（z）で、川が通る x */
export const riverX = (name: keyof typeof RIVER, z: number) => crossAt(RIVER[name], 1, z);

/** 大きな川に囲まれた内側（皿の中）かどうか */
export function insideBasin(x: number, z: number) {
  const tz = crossAt(RIVER.tone, 0, x);
  const ex = crossAt(RIVER.edo, 1, z);
  const ax = crossAt(RIVER.ara, 1, z);
  return (tz === null || z > tz) && (ex === null || x < ex) && (ax === null || x > ax);
}

const sstep = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 高さの目安（強調ずみ） */
export const H = {
  levee: 6.0, // 大きな川の堤防のてっぺん
  bed: 2.6, // 大きな川の底
  bigWater: 4.3, // 大きな川の水面
  rim: 2.5, // 皿のふち（堤防の内側のすそ）
  floor: 0.5, // 皿の底
  outside: 4.4, // 皿の外側の土地
  pondMax: 1.3, // たまった水の水面（いちばん深いとき）
};

/** 皿の底の高さ（川のくぼみを入れる前） */
function floorHeight(dBig: number) {
  return H.floor + (H.rim - H.floor) * (1 - sstep(dBig, 5, 30));
}

/** 地面の高さ */
export function regionHeight(x: number, z: number) {
  const d = distBig(x, z);
  const base = insideBasin(x, z) ? floorHeight(d) : H.outside;
  let h: number;
  if (d <= 1.9) {
    h = H.bed;
  } else if (d <= 3.1) {
    h = H.bed + (H.levee - H.bed) * sstep(d, 1.9, 3.1);
  } else if (d <= 3.9) {
    h = H.levee;
  } else {
    h = base + (H.levee - base) * (1 - sstep(d, 3.9, 6.8));
  }
  // 皿の中を流れる川のくぼみ
  if (d > 5) {
    const di = distInner(x, z);
    if (di < 1.0) {
      h -= 0.75 * (1 - sstep(di, 0.35, 1.0));
    }
  }
  return h;
}

/** 皿の中の川の水面の高さ（その場所の地面より少し低い） */
export const innerWaterY = (x: number, z: number) => floorHeight(distBig(x, z)) - 0.42;

/** 地図の座標を、3D の世界の座標にする */
export const R = (x: number, y: number, z: number): V3 => [x * RU, y * RU, z * RU];
