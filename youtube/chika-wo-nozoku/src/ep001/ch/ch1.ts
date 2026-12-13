import { CamPose, mixPose } from "../../lib/camera";
import { easeInOut, lerp, prog, smooth, V3 } from "../../lib/math";
import { R } from "../regionMap";
import { cue, shot } from "../timeline";
import { SKY_FOG } from "../types";
import type { Director } from "./index";

/**
 * 1章「地上 — なぜ、ここに造ったのか」。
 * 地域の模型（大きな川に囲まれた、皿のような土地）で、水がたまる理由と、江戸川へ逃がす理由を見せる。
 */
const pose = (p: V3, t: V3, fov = 35): CamPose => ({ p, t, fov });
const KP = {
  map0: pose(R(0, 132, 148), R(0, 0, -2)),
  map1: pose(R(0, 122, 136), R(0, 0, -3)),
  cutA: pose(R(-4, 21, 114), R(-4, 0.5, 8)),
  cutB: pose(R(-4, 19.5, 110), R(-4, 0.5, 8)),
  rainA: pose(R(-2, 50, 104), R(-2, 0, -4)),
  rainB: pose(R(-2, 47, 99), R(-2, 0, -4)),
  townA: pose(R(11, 60, 80), R(9, 0, -9)),
  townB: pose(R(11, 52, 70), R(9, 0, -9)),
  edoA: pose(R(30, 44, 74), R(34, 2, -6)),
  edoB: pose(R(32, 40, 68), R(36, 2, -6)),
  crossA: pose(R(26, 9, 64), R(26, -1.5, 8)),
  crossB: pose(R(26, 8, 60), R(26, -1.5, 8)),
};

const ramp = (t: number, t0: number, dur: number) => smooth(prog(t, t0, t0 + dur));

export const ch1: Director = (id, t, ts, dur) => {
  const k = ts / dur;
  const S = (s: string) => shot(s);

  // ---- 地域の模型の状態（時刻から決まる） ----
  const pulse = 0.82 + 0.18 * Math.sin(t * 5);
  const riversOut = 1 - ramp(t, S("c1_rivers").end - 0.3, 0.6);
  const surround = ramp(t, cue("a02", 4) - 0.1, 0.4);
  const big = (seg: number) => ramp(t, cue("a02", seg) - 0.1, 0.4) * riversOut * lerp(1, pulse, surround);
  const edoLater = ramp(t, cue("a07", 3) - 0.3, 0.5) * (0.75 + 0.25 * Math.sin(t * 4));
  const cut = easeInOut(prog(t, S("c1_dish").start + 0.35, S("c1_dish").start + 2.0));
  const rain1 = ramp(t, cue("a04", 4) - 0.3, 0.9) * (1 - ramp(t, S("c1_town").start - 0.2, 1.4));
  const rain2 = ramp(t, cue("a06", 4) - 0.3, 0.8) * (1 - ramp(t, S("c1_edo").start + 0.4, 2.2)) * 0.8;
  const pond = ramp(t, cue("a04", 5) - 0.2, 3.2) * (1 - ramp(t, S("c1_town").start, 2.6));
  const town = lerp(0.12, 1, ramp(t, cue("a06", 1) - 0.25, 3.4));
  const swell = Math.max(0.55 * ramp(t, cue("a04", 5), 2.5), ramp(t, cue("a06", 5) - 0.2, 0.9)) * (id === "c1_edo" ? 0.85 + 0.15 * Math.sin(t * 6) : 1);
  const inner = ramp(t, cue("a04", 0) - 0.1, 0.5) * (1 - 0.4 * ramp(t, cue("a04", 4), 1));

  const raining = Math.max(rain1, rain2);
  const base = {
    scene: "region" as const,
    depth: 0,
    gauge: 1,
    fog: { color: SKY_FOG, near: 1100, far: 3400 },
    sun: lerp(1.7, 1.0, raining),
    hemi: lerp(1.15, 1.0, raining),
    exposure: lerp(1, 0.93, raining),
    fx: { region: { tone: big(1), edo: Math.max(big(2), edoLater), ara: big(3), inner, swell, cut, rain: raining, pond, town } },
  };

  switch (id) {
    case "c1_rivers":
      return { ...base, pose: mixPose(KP.map0, KP.map1, smooth(k)) };
    case "c1_dish": {
      const m = easeInOut(prog(ts, 0.2, 2.8));
      return { ...base, pose: m < 1 ? mixPose(KP.map1, KP.cutA, m) : mixPose(KP.cutA, KP.cutB, smooth(prog(ts, 2.8, dur))) };
    }
    case "c1_rain": {
      const m = easeInOut(prog(ts, 0, 2.4));
      return { ...base, pose: m < 1 ? mixPose(KP.cutB, KP.rainA, m) : mixPose(KP.rainA, KP.rainB, smooth(prog(ts, 2.4, dur))) };
    }
    case "c1_town": {
      const m = easeInOut(prog(ts, 0, 2.2));
      return { ...base, pose: m < 1 ? mixPose(KP.rainB, KP.townA, m) : mixPose(KP.townA, KP.townB, smooth(prog(ts, 2.2, dur))) };
    }
    case "c1_edo": {
      const m = easeInOut(prog(ts, 0, 2.2));
      return { ...base, pose: m < 1 ? mixPose(KP.townB, KP.edoA, m) : mixPose(KP.edoA, KP.edoB, smooth(prog(ts, 2.2, dur))) };
    }
    default: {
      // c1_cross：切り口を正面から見る
      const m = easeInOut(prog(ts, 0, 2.0));
      return { ...base, pose: m < 1 ? mixPose(KP.edoB, KP.crossA, m) : mixPose(KP.crossA, KP.crossB, smooth(prog(ts, 2.0, dur))) };
    }
  }
};
