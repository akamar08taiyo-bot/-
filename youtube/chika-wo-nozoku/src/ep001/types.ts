import type { CamPose } from "../lib/camera";
import { clamp, lerp } from "../lib/math";
import { SHAFT } from "./layout";

/** surface = 地上の街 / cut = 地面を切った断面 / inside = 調圧水槽の中 */
export type View = "surface" | "cut" | "inside";

/** 水の状態（模式）。どこに、どれだけ水があるか。 */
export type Water = {
  /** 川の水位の上がり（m）。0 がふだんの水位 */
  riverRise: number;
  /** 立坑 5 本それぞれの水面の高さ（y）。null は空 */
  shaft: (number | null)[];
  /** トンネル 4 区間それぞれの満ち具合 0〜1（上流側から満ちる） */
  tunnel: number[];
  /** 調圧水槽の水深（m） */
  tank: number;
  /** ポンプ → 江戸川の排水の進み具合 0〜1 */
  pump: number;
  /** 流入口から立坑へ落ちる水 0〜1（第2〜第5立坑） */
  fall: number;
  /** 越流堤を越えて流入水路に入る水 0〜1 */
  inflow: number;
};

export const DRY: Water = { riverRise: 0, shaft: [null, null, null, null, null], tunnel: [0, 0, 0, 0], tank: 0, pump: 0, fall: 0, inflow: 0 };

const smoothstep = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** 冒頭の「全体に水が満ちていく」動き。0〜1 の 1 つの値から、川 → 立坑 → トンネル → 水槽 → ポンプの順に満たす。 */
export function waterFromFlood(flood: number): Water {
  if (flood <= 0.001) {
    return { ...DRY, riverRise: 1.9 * smoothstep(flood, 0, 0.2) };
  }
  const riverRise = 1.9 * smoothstep(flood, 0, 0.2);
  const level = lerp(SHAFT.yBottom, -20.5, smoothstep(flood, 0.3, 0.78));
  return {
    riverRise,
    shaft: [0, 1, 2, 3, 4].map(() => level),
    tunnel: [0, 1, 2, 3].map((i) => clamp(clamp(flood / 0.34) * 4 - (3 - i))),
    tank: 5.5 * smoothstep(flood, 0.7, 1),
    pump: smoothstep(flood, 0.82, 1),
    fall: riverRise > 1.2 ? 1 : 0,
    inflow: 0,
  };
}

/** 章ごとの小道具への指示。書いていないものは「出さない」。 */
export type Fx = {
  /** 流入口のスクリーン（格子）の見え具合 */
  screen?: number;
  /** 流れてくるゴミの進み具合 0〜1（1 でスクリーンに引っかかって止まる） */
  debris?: number;
  /** 壁に沿って回りながら落ちる水（ドロップシャフト）の進み具合 0〜1。第3・第5立坑 */
  helix?: number;
  /** ポンプを光らせる 0〜1（4 台それぞれ） */
  pumpGlow?: number[];
  /** 地域の模型（1章）への指示 */
  region?: RegionFx;
};

export type RegionFx = {
  /** 大きな川 3 本の光り具合（利根川・江戸川・荒川） */
  tone: number;
  edo: number;
  ara: number;
  /** 皿の中を流れる川の光り具合 */
  inner: number;
  /** 皿の中の川の、水かさの増え具合 0〜1 */
  swell: number;
  /** 手前を切って断面を見せる 0〜1 */
  cut: number;
  /** 雨の強さ 0〜1 */
  rain: number;
  /** 皿にたまった水の深さ 0〜1 */
  pond: number;
  /** 街の広がり 0〜1（0 は田畑、1 は家と道路） */
  town: number;
};

export type Direction = {
  shot: string;
  /** カットが始まってからの秒数と、カットの長さ */
  ts: number;
  dur: number;
  /** site = 施設の模型 / region = 地域の模型（1章） */
  scene: "site" | "region";
  pose: CamPose;
  view: View;
  lid: number;
  cutGlow: number;
  /** 冒頭の水の入り具合 0〜1（音づくりにも使う） */
  flood: number;
  water: Water;
  fx: Fx;
  /** 深さメーターの値（m）と、表示の濃さ */
  depth: number;
  gauge: number;
  fog: { color: string; near: number; far: number };
  hemi: number;
  sun: number;
  hall: number;
  exposure: number;
  /** 3D の絵を暗くして、上に図を重ねる 0〜1 */
  dim: number;
};

export const SKY_FOG = "#dfe9ee";
export const DARK_FOG = "#07090c";

/** 水槽の中に入ったときの明かり */
export const INSIDE = { fog: { color: DARK_FOG, near: 45, far: 300 }, hemi: 0.34, sun: 0, hall: 330 };
