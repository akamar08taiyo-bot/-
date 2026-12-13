import { clamp, easeOut, easeOutBack, prog } from "../lib/math";

/** t0 から dur 秒かけて 0 → 1（なめらかに現れる） */
export const appear = (t: number, t0: number, dur = 0.3) => easeOut(prog(t, t0, t0 + dur));

/** t0 から dur 秒かけて 0 → 1（少し行きすぎてから戻る、はずむ出方） */
export const pop = (t: number, t0: number, dur = 0.34) => (t < t0 ? 0 : easeOutBack(prog(t, t0, t0 + dur)));

/** t0 で現れ、t1 で消える。0〜1 の濃さ */
export const vis = (t: number, t0: number, t1: number, fadeIn = 0.28, fadeOut = 0.22) =>
  clamp(appear(t, t0, fadeIn) * (1 - prog(t, t1 - fadeOut, t1)));

export const shadowText = "0 3px 0 rgba(0,0,0,0.55), 0 0 22px rgba(0,0,0,0.55)";
