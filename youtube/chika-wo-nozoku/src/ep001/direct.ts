import { CamPose, mixPose } from "../lib/camera";
import { clamp, easeInOut, easeOut, lerp, prog, smooth } from "../lib/math";
import { directBody } from "./ch";
import { K } from "./poses";
import { cue, shot, SHOTS, TOTAL_SEC } from "./timeline";
import { DARK_FOG, Direction, SKY_FOG, waterFromFlood } from "./types";

export * from "./timeline";
export type { Direction } from "./types";

/**
 * 第1話の演出台本。
 * 「いま何秒か」から、カメラの位置・地面の開き具合・水の量・深さメーターの値を決める。
 * 冒頭（題字まで）はこのファイル、1章からあとは ch/ の各ファイルに書いてある。
 */

// ---- 演出のきっかけ（秒）。音声の区切りから取る ----
export const T = {
  /** 地面を取り払う */
  lidOpen: shot("cut").start + 0.15,
  /** 全体を見渡す引きの絵に切り替える（「あふれそうな川の水を…」） */
  pullBack: cue("n07", 2) - 0.35,
  /** 水が流れ込みはじめる */
  floodStart: cue("n07", 2) + 0.4,
  /** トンネルに沿って進みはじめる */
  trackStart: cue("n08", 1) - 0.2,
  /** 立坑 5 本を見渡す（「そして…」） */
  shaftsStart: cue("n08", 3) - 0.2,
  /** しめくくり（「ふたつの答えは…」）で、全体を見渡す絵まで引く */
  answerStart: shot("answer").start,
};

/** 水の入り具合。全体を見渡す絵で流れ込みはじめ、そのまま最後まで満ちている。 */
function floodAt(t: number) {
  return smooth(prog(t, T.floodStart, shot("name").end + 1.2));
}

export function direct(time: number): Direction {
  const t = clamp(time, 0, TOTAL_SEC - 0.0001);
  const s = SHOTS.find((x) => t >= x.start && t < x.end) ?? SHOTS[SHOTS.length - 1];
  const ts = t - s.start;
  const dur = s.end - s.start;
  const k = ts / dur;

  // 1章からあとは、章ごとのファイルにまかせる
  if (s.ch > 0) {
    return directBody(s, t);
  }

  const flood = floodAt(t);
  const base = {
    shot: s.id,
    ts,
    dur,
    scene: "site" as const,
    lid: 1,
    cutGlow: 0,
    flood,
    water: waterFromFlood(flood),
    fx: {},
    gauge: 1,
    fog: { color: SKY_FOG, near: 900, far: 3000 },
    hemi: 1.15,
    sun: 1.7,
    hall: 300,
    exposure: 1,
    dim: 0,
  };
  const inside = { fog: { color: DARK_FOG, near: 45, far: 300 }, hemi: 0.34, sun: 0, hall: 330 };

  switch (s.id) {
    case "surface": {
      const pose = mixPose(K.air0, K.air1, smooth(k));
      return { ...base, pose, view: "surface", lid: 0, gauge: 0, depth: 0, fog: { color: SKY_FOG, near: 520, far: 2100 } };
    }
    case "approach": {
      const pose = mixPose(K.air1, K.low, easeInOut(k));
      return {
        ...base,
        pose,
        view: "surface",
        lid: 0,
        cutGlow: easeOut(prog(ts, dur * 0.4, dur * 0.75)),
        gauge: easeOut(prog(ts, dur * 0.3, dur * 0.6)),
        depth: 0,
        fog: { color: SKY_FOG, near: 520, far: 2100 },
      };
    }
    case "cut": {
      const move = easeInOut(prog(ts, 0.35, 4.3));
      const drift = smooth(prog(ts, 4.3, dur));
      const pose = move < 1 ? mixPose(K.low, K.cut, move) : mixPose(K.cut, K.cut2, drift);
      const lid = easeInOut(prog(t, T.lidOpen, T.lidOpen + 1.4));
      return { ...base, pose, view: "cut", lid, cutGlow: 1 - prog(ts, 0.6, 1.6), depth: 22 * easeInOut(prog(ts, 0.9, 4.0)) };
    }
    case "hall": {
      const pose = mixPose(K.hall0, K.hall1, smooth(k));
      return { ...base, ...inside, pose, view: "inside", depth: 22 };
    }
    case "name": {
      // 断面の絵からそのまま少し引いて名前を出し、「あふれそうな川の水を…」で全体が見えるところまで引く
      const a = T.pullBack - s.start;
      let pose: CamPose;
      if (ts < a) {
        pose = mixPose(K.cut2, K.name1, easeInOut(ts / a));
      } else {
        const m = easeInOut(prog(ts, a, a + 2.6));
        pose = m < 1 ? mixPose(K.name1, K.wide, m) : mixPose(K.wide, K.wide2, smooth(prog(ts, a + 2.6, dur)));
      }
      return { ...base, pose, view: "cut", depth: 22 };
    }
    case "route": {
      const a = T.trackStart - s.start;
      const b = T.shaftsStart - s.start;
      let pose: CamPose;
      let depth: number;
      if (ts < a) {
        const m = easeInOut(ts / a);
        pose = mixPose(K.wide2, K.route1, m);
        depth = lerp(22, 50, m);
      } else if (ts < b) {
        pose = mixPose(K.route1, K.route2, smooth((ts - a) / (b - a)));
        depth = 50;
      } else {
        const m = easeInOut(prog(ts, b, b + 2.2));
        pose = m < 1 ? mixPose(K.route2, K.shafts, m) : mixPose(K.shafts, K.shafts2, smooth(prog(ts, b + 2.2, dur)));
        depth = lerp(50, 70, easeInOut(prog(t, cue("n08", 4) - 0.1, cue("n08", 4) + 1.5)));
      }
      return { ...base, pose, view: "cut", depth };
    }
    case "ask": {
      // 柱に寄って、問いを出す
      const pose = mixPose(K.q0, K.q1, smooth(k));
      return { ...base, ...inside, pose, view: "inside", depth: 22 };
    }
    case "answer": {
      // 立坑の絵から、全体が見えるところまで引く
      const m = easeInOut(prog(ts, 0, 1.9));
      const pose = m < 1 ? mixPose(K.shafts2, K.end0, m) : mixPose(K.end0, K.end1, smooth(prog(ts, 1.9, dur)));
      // メーターはいったん地上に戻り、「地下70メートルまで」に合わせて 0 → 22 → 50 → 70 と降りていく
      const c = cue("n09", 2);
      const up = 70 * (1 - easeInOut(prog(ts, 0.15, 1.5)));
      const down =
        22 * easeInOut(prog(t, c - 0.9, c - 0.4)) + 28 * easeInOut(prog(t, c - 0.2, c + 0.4)) + 20 * easeInOut(prog(t, c + 0.6, c + 1.2));
      return { ...base, pose, view: "cut", depth: up + down };
    }
    default: {
      // タイトル：最後の絵のまま、ゆっくり寄り続ける
      const pose = mixPose(K.end1, K.end2, smooth(k));
      return { ...base, pose, view: "cut", depth: 70, gauge: 1 - prog(ts, 0, 0.5) };
    }
  }
}
