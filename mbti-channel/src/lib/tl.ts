import type { TypeCode } from "./brand";

export type TimedLine = {
  start: number;
  end: number;
  role: string;
  scene: string;
  phrases: { kana: string; start: number; end: number }[];
};

export type ScriptLine = {
  id: string;
  scene: string;
  role: string;
  text: string;
  disp: string[];
  cue: string;
  type?: TypeCode;
  nick?: string;
  poses?: string[];
  poseAt?: string;
  group?: number;
};

export type Timeline = {
  id: string;
  fps: number;
  durationInFrames: number;
  duration: number;
  lines: Record<string, TimedLine>;
};

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** a〜b のあいだを 0〜1 に */
export const ramp = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
export const easeOut = (p: number) => 1 - Math.pow(1 - p, 3);
export const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
/** 少し行きすぎて戻る「ぽん」 */
export const popIn = (p: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
};
