import type { CamPose } from "../../lib/camera";
import { K } from "../poses";
import type { Shot } from "../timeline";
import { Direction, DRY, SKY_FOG } from "../types";
import { ch1 } from "./ch1";
import { ch2 } from "./ch2";

/** 各章の演出が返すもの。書かなかった項目は、下の既定値になる。 */
export type BodyDir = Partial<Omit<Direction, "shot" | "ts" | "dur">> & { pose: CamPose };
export type Director = (id: string, t: number, ts: number, dur: number) => BodyDir;

const todo: Director = () => ({ pose: K.wide });

const DIRECTORS: Record<number, Director> = {
  1: ch1,
  2: ch2,
  3: todo,
  4: todo,
  5: todo,
  6: todo,
  7: todo,
  8: todo,
};

/** 1章からあとの演出。章ごとのファイルにまかせ、足りない項目を既定値でうめる。 */
export function directBody(s: Shot, t: number): Direction {
  const ts = t - s.start;
  const dur = s.end - s.start;
  const base: Direction = {
    shot: s.id,
    ts,
    dur,
    scene: "site",
    pose: K.wide,
    view: "cut",
    lid: 1,
    cutGlow: 0,
    flood: 0,
    water: DRY,
    fx: {},
    depth: 0,
    gauge: 1,
    fog: { color: SKY_FOG, near: 900, far: 3000 },
    hemi: 1.15,
    sun: 1.7,
    hall: 300,
    exposure: 1,
    dim: 0,
  };
  return { ...base, ...DIRECTORS[s.ch](s.id, t, ts, dur) };
}
