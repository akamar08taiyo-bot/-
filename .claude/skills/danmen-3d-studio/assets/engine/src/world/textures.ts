import * as THREE from "three";
import { mulberry32 } from "../lib/math";

/**
 * 模様はすべてコードで描く（写真や外部の画像は使わない）。
 * どのコマを描いても同じ絵になるよう、乱数は種つきのものだけを使う。
 */

const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) {
    throw new Error("2D canvas is not available");
  }
  return { c, ctx };
};

const finish = (c: HTMLCanvasElement, repeat: boolean) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
};

/** 地層の色分け（上から順）。実際の地質ではなく、深さを伝えるための模式的な色分け。 */
export const STRATA = [
  { to: 1.5, color: "#4f3d2c", grain: "fine" },
  { to: 7, color: "#8d6c4a", grain: "fine" },
  { to: 16, color: "#a48a68", grain: "streak" },
  { to: 27, color: "#8f8b7c", grain: "streak" },
  { to: 41, color: "#c2a576", grain: "sand" },
  { to: 56, color: "#96795a", grain: "gravel" },
  { to: 72, color: "#7e6b55", grain: "sand" },
  { to: 96, color: "#5f564a", grain: "streak" },
  { to: 130, color: "#3a342d", grain: "fine" },
] as const;

/** 地層の断面。横 128m ぶんを繰り返し、縦は地表から深さ depth m までを 1 枚で描く。 */
export function makeStrataTexture(depth = 130) {
  const W = 1024;
  const H = 1040;
  const { c, ctx } = canvas(W, H);
  const rnd = mulberry32(20261213);
  const pxPerM = H / depth;

  // 地層の境目は、ゆるく波打たせる（横方向に繰り返してもつながるよう、整数回の波だけ使う）
  const waves = STRATA.map(() => ({
    a1: 3 + rnd() * 6,
    k1: 1 + Math.floor(rnd() * 3),
    p1: rnd() * Math.PI * 2,
    a2: 1 + rnd() * 3,
    k2: 4 + Math.floor(rnd() * 5),
    p2: rnd() * Math.PI * 2,
  }));
  const boundary = (i: number, x: number) => {
    if (i < 0) {
      return 0;
    }
    const w = waves[i];
    const base = STRATA[i].to * pxPerM;
    const amp = i === 0 ? 0.25 : 1;
    return (
      base +
      amp * w.a1 * Math.sin((2 * Math.PI * w.k1 * x) / W + w.p1) +
      amp * w.a2 * Math.sin((2 * Math.PI * w.k2 * x) / W + w.p2)
    );
  };

  ctx.fillStyle = STRATA[0].color;
  ctx.fillRect(0, 0, W, H);
  STRATA.forEach((layer, i) => {
    ctx.fillStyle = layer.color;
    ctx.beginPath();
    ctx.moveTo(0, boundary(i - 1, 0));
    for (let x = 0; x <= W; x += 8) {
      ctx.lineTo(x, boundary(i - 1, x));
    }
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
  });

  const layerAt = (x: number, y: number) => {
    for (let i = 0; i < STRATA.length; i++) {
      if (y < boundary(i, x)) {
        return i;
      }
    }
    return STRATA.length - 1;
  };

  // 粒・小石・横すじ
  for (let n = 0; n < 26000; n++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const layer = STRATA[layerAt(x, y)];
    const light = rnd() > 0.5;
    ctx.fillStyle = light ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.13)";
    if (layer.grain === "gravel") {
      const r = 1.5 + rnd() * 4.5;
      ctx.beginPath();
      ctx.ellipse(x, y, r * (1 + rnd() * 0.8), r, rnd() * 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (layer.grain === "sand") {
      ctx.fillRect(x, y, 1.5 + rnd() * 1.5, 1.5 + rnd() * 1.5);
    } else if (layer.grain === "streak") {
      ctx.fillRect(x, y, 10 + rnd() * 46, 1 + rnd() * 1.2);
    } else {
      ctx.fillRect(x, y, 1 + rnd() * 2, 1 + rnd() * 2);
    }
  }

  // 境目に細い影を入れて、層をはっきりさせる
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(0,0,0,0.22)";
  for (let i = 0; i < STRATA.length - 1; i++) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const y = boundary(i, x);
      if (x === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }

  // 深いほど暗くする
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(0.55, "rgba(0,0,0,0.10)");
  g.addColorStop(0.78, "rgba(0,0,0,0.42)");
  g.addColorStop(1, "rgba(6,8,10,0.96)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  return t;
}

/** 芝・草地（16m 四方で繰り返す） */
export function makeGrassTexture(base = "#86b45c", seed = 7) {
  const S = 256;
  const { c, ctx } = canvas(S, S);
  const rnd = mulberry32(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  for (let n = 0; n < 2600; n++) {
    const x = rnd() * S;
    const y = rnd() * S;
    ctx.fillStyle = rnd() > 0.5 ? "rgba(255,255,220,0.08)" : "rgba(20,60,10,0.10)";
    ctx.fillRect(x, y, 2 + rnd() * 5, 2 + rnd() * 5);
  }
  return finish(c, true);
}

/** コンクリートの面（16m 四方で繰り返す）。型枠の継ぎ目と、うっすらした汚れ。 */
export function makeConcreteTexture(base = "#d2cbbf", seed = 11) {
  const S = 512;
  const { c, ctx } = canvas(S, S);
  const rnd = mulberry32(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  for (let n = 0; n < 5000; n++) {
    ctx.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)";
    ctx.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 6, 2 + rnd() * 6);
  }
  // 縦の水あと
  for (let n = 0; n < 40; n++) {
    const x = rnd() * S;
    const g = ctx.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, "rgba(40,36,30,0.10)");
    g.addColorStop(1, "rgba(40,36,30,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 2 + rnd() * 10, S * (0.3 + rnd() * 0.7));
  }
  // 継ぎ目（横 2m ごと、縦 4m ごと）
  ctx.strokeStyle = "rgba(40,36,30,0.28)";
  ctx.lineWidth = 2;
  const m = S / 16;
  for (let y = 0; y <= 16; y += 2) {
    ctx.beginPath();
    ctx.moveTo(0, y * m);
    ctx.lineTo(S, y * m);
    ctx.stroke();
  }
  for (let row = 0; row < 8; row++) {
    for (let x = row % 2 === 0 ? 0 : 2; x <= 16; x += 4) {
      ctx.beginPath();
      ctx.moveTo(x * m, row * 2 * m);
      ctx.lineTo(x * m, (row * 2 + 2) * m);
      ctx.stroke();
    }
  }
  return finish(c, true);
}

/** 断面図でコンクリートの切り口を表す斜線（4m 四方で繰り返す） */
export function makeHatchTexture() {
  const S = 128;
  const { c, ctx } = canvas(S, S);
  ctx.fillStyle = "#e9e4da";
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = "rgba(60,56,50,0.55)";
  ctx.lineWidth = 5;
  for (let i = -S; i < S * 2; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, S);
    ctx.lineTo(i + S, 0);
    ctx.stroke();
  }
  return finish(c, true);
}

/** 道路（長さ 32m ぶんを繰り返す）。v 方向が道幅。 */
export function makeRoadTexture() {
  const W = 512;
  const H = 128;
  const { c, ctx } = canvas(W, H);
  ctx.fillStyle = "#50555b";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#e9e6dc";
  ctx.fillRect(0, 6, W, 4);
  ctx.fillRect(0, H - 10, W, 4);
  ctx.fillStyle = "#f1c84a";
  ctx.fillRect(0, H / 2 - 2, W, 4);
  ctx.fillStyle = "#e9e6dc";
  for (let x = 0; x < W; x += 128) {
    ctx.fillRect(x, H * 0.27, 64, 3);
    ctx.fillRect(x, H * 0.73 - 3, 64, 3);
  }
  return finish(c, true);
}

/** サッカーコート（105m × 68m）を上から見た絵 */
export function makePitchTexture() {
  const px = 10; // 1m = 10px
  const W = 105 * px;
  const H = 68 * px;
  const { c, ctx } = canvas(W, H);
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#7fb556" : "#74aa4d";
    ctx.fillRect((i * W) / 14, 0, W / 14 + 1, H);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.92)";
  ctx.lineWidth = 3;
  const m = (v: number) => v * px;
  ctx.strokeRect(m(1), m(1), W - m(2), H - m(2));
  ctx.beginPath();
  ctx.moveTo(W / 2, m(1));
  ctx.lineTo(W / 2, H - m(1));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, m(9.15), 0, Math.PI * 2);
  ctx.stroke();
  // ペナルティエリアとゴールエリア
  for (const side of [0, 1]) {
    const x0 = side === 0 ? m(1) : W - m(1) - m(16.5);
    ctx.strokeRect(x0, H / 2 - m(20.16), m(16.5), m(40.32));
    const gx = side === 0 ? m(1) : W - m(1) - m(5.5);
    ctx.strokeRect(gx, H / 2 - m(9.16), m(5.5), m(18.32));
  }
  return finish(c, false);
}

/** 空（上が青、地平線に向かって白っぽく）と、簡単な雲 */
export function makeSkyTexture(top = "#7fb0d8", horizon = "#e3edf2") {
  const W = 1024;
  const H = 512;
  const { c, ctx } = canvas(W, H);
  const rnd = mulberry32(31);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top);
  g.addColorStop(0.72, horizon);
  g.addColorStop(1, horizon);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (let n = 0; n < 9; n++) {
    const cx = rnd() * W;
    const cy = H * (0.18 + rnd() * 0.4);
    const s = 26 + rnd() * 40;
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    for (let k = 0; k < 6; k++) {
      ctx.beginPath();
      ctx.ellipse(cx + (k - 2.5) * s * 0.6, cy + (rnd() - 0.5) * s * 0.25, s * (0.6 + rnd() * 0.5), s * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return finish(c, false);
}
