import { CamPose, mixPose } from "../../lib/camera";
import { clamp, easeInOut, lerp, prog, smooth, V3 } from "../../lib/math";
import { SHAFT, SHAFT_XS } from "../layout";
import { cue, shot } from "../timeline";
import type { Water } from "../types";
import type { Director } from "./index";

/**
 * 2章「入口と立坑 — 水は、どこから入るのか」。
 * 川の越流堤から水が入り、深さ約70mの立坑へ落ちていくところを、第3立坑で見せる。
 */
const pose = (p: V3, t: V3, fov = 35): CamPose => ({ p, t, fov });
export const X3 = SHAFT_XS[2]; // 第3立坑の中心
const KP = {
  weir0: pose([X3 + 20, 16, 128], [X3 + 20, -6, 0]),
  weirA: pose([X3 + 25, 2.2, 50], [X3 + 25, -3.4, 0]),
  weirB: pose([X3 + 24.5, 1.8, 46], [X3 + 24.5, -3.4, 0]),
  shaftA: pose([X3, -30, 150], [X3, -35, 0]),
  shaftB: pose([X3, -31, 144], [X3, -35, 0]),
  fiveA: pose([-240, -22, 352], [-240, -38, 0]),
  fiveB: pose([-240, -24, 344], [-240, -38, 0]),
  dropA: pose([X3 + 4, -31, 140], [X3 + 4, -36, 0]),
  dropB: pose([X3 + 4, -32, 134], [X3 + 4, -36, 0]),
};

const ramp = (t: number, t0: number, dur: number) => smooth(prog(t, t0, t0 + dur));

/** 2章の水の状態（3章の頭でも、この続きから始める） */
export function ch2Water(t: number): { water: Water; level: number } {
  const riverRise = 1.25 * ramp(t, cue("b02", 2) - 0.2, 2.4);
  const inflow = ramp(t, cue("b02", 4) - 0.3, 1.6);
  const fall = ramp(t, cue("b02", 4) + 0.5, 1.0);
  // 立坑の水位：流れ込みはじめてから、ゆっくり上がっていく
  const t0 = cue("b02", 4) + 1.2;
  const level = SHAFT.yBottom + 6 * ramp(t, t0, 6) + 6 * prog(t, shot("c2_shaft").start, shot("c2_shaft").end) + 8 * prog(t, shot("c2_five").start, shot("c2_five").end) + 4 * prog(t, shot("c2_drop").start, shot("c2_drop").end);
  const wet = t > t0;
  const tunnel = clamp((level + 55) / 9);
  return {
    level,
    water: {
      riverRise,
      inflow,
      fall,
      shaft: [tunnel > 0.02 ? Math.min(level, SHAFT.yBottom + (level + 55) * 4) : null, ...[1, 2, 3, 4].map(() => (wet ? level : null))],
      tunnel: [tunnel, tunnel, tunnel, tunnel],
      tank: 0,
      pump: 0,
    },
  };
}

export const ch2: Director = (id, t, ts, dur) => {
  const { water } = ch2Water(t);
  const debris = prog(t, cue("b03", 0) - 0.2, cue("b03", 1) + 1.3);
  const helix = easeInOut(prog(t, cue("b07", 3) - 0.3, cue("b07", 3) + 2.4));
  const depth70 = 70 * easeInOut(prog(t, cue("b04", 2) - 0.6, cue("b04", 2) + 1.0));
  const base = { water, fx: { screen: 1, debris, helix }, view: "cut" as const, lid: 1 };

  switch (id) {
    case "c2_weir": {
      const m = easeInOut(prog(ts, 0.2, 3.0));
      return { ...base, pose: m < 1 ? mixPose(KP.weir0, KP.weirA, m) : mixPose(KP.weirA, KP.weirB, smooth(prog(ts, 3.0, dur))), depth: lerp(0, 3, m) };
    }
    case "c2_shaft": {
      const m = easeInOut(prog(ts, 0, 2.6));
      return { ...base, pose: m < 1 ? mixPose(KP.weirB, KP.shaftA, m) : mixPose(KP.shaftA, KP.shaftB, smooth(prog(ts, 2.6, dur))), depth: Math.max(3, depth70) };
    }
    case "c2_five": {
      const m = easeInOut(prog(ts, 0, 2.2));
      return { ...base, pose: m < 1 ? mixPose(KP.shaftB, KP.fiveA, m) : mixPose(KP.fiveA, KP.fiveB, smooth(prog(ts, 2.2, dur))), depth: 70 };
    }
    default: {
      const m = easeInOut(prog(ts, 0, 2.2));
      return { ...base, pose: m < 1 ? mixPose(KP.fiveB, KP.dropA, m) : mixPose(KP.dropA, KP.dropB, smooth(prog(ts, 2.2, dur))), depth: 70 };
    }
  }
};
