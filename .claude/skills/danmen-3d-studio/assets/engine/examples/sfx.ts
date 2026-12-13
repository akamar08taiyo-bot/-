import { cue, line, shot, T } from "./direct";

/**
 * 効果音を鳴らす時刻の一覧。画面の動き（Hud.tsx・direct.ts）と同じきっかけから取っている。
 * scripts/make_audio.py がこれを読んで、音を合成する。
 */
export type SfxKind =
  | "pop" // 札が出る
  | "draw" // 寸法線が伸びる
  | "hit" // 大事な数字
  | "whoosh" // 場面が変わる
  | "whoosh_long" // 大きくカメラが動く
  | "open" // 地面を取り払う
  | "boom" // 水槽の中に入る
  | "title" // 題字
  | "mole" // モグ主任がしゃべる
  | "question" // 問いかけ
  | "riser"; // 題字の前の盛り上がり

const f0 = T.floodStart + 0.3;
const c9 = cue("n09", 2);

export const SFX: { t: number; kind: SfxKind }[] = [
  { t: shot("surface").start, kind: "whoosh_long" },
  { t: cue("n04", 1) - 0.05, kind: "pop" },
  { t: cue("n04", 2) + 0.1, kind: "pop" },
  { t: line("n04").end - 0.35, kind: "pop" },
  { t: shot("approach").start, kind: "whoosh" },
  { t: cue("n05", 1) + 0.05, kind: "hit" },
  { t: T.lidOpen, kind: "open" },
  { t: cue("n06", 0) + 0.05, kind: "draw" },
  { t: cue("n06", 1) - 0.15, kind: "pop" },
  { t: cue("n06", 2) + 0.1, kind: "pop" },
  { t: shot("hall").start, kind: "boom" },
  { t: cue("n01", 0) + 0.05, kind: "draw" },
  { t: cue("n01", 1) + 0.25, kind: "pop" },
  { t: cue("n01", 2) - 0.05, kind: "hit" },
  { t: cue("n02", 1) - 0.08, kind: "title" },
  { t: line("m01").start - 0.12, kind: "mole" },
  { t: shot("ask").start, kind: "whoosh" },
  { t: cue("n03", 1) - 0.05, kind: "question" },
  { t: cue("n03", 2) - 0.05, kind: "question" },
  { t: cue("n07", 1) - 0.05, kind: "pop" },
  { t: T.pullBack, kind: "whoosh_long" },
  { t: f0, kind: "pop" },
  { t: f0 + 0.8, kind: "pop" },
  { t: f0 + 1.6, kind: "pop" },
  { t: f0 + 3.1, kind: "pop" },
  { t: f0 + 3.9, kind: "pop" },
  { t: cue("n07", 3) - 0.1, kind: "draw" },
  { t: cue("n07", 4) - 0.05, kind: "hit" },
  { t: shot("route").start, kind: "whoosh_long" },
  { t: cue("n08", 1) - 0.05, kind: "pop" },
  { t: cue("n08", 2) - 0.05, kind: "pop" },
  { t: T.shaftsStart, kind: "whoosh" },
  { t: cue("n08", 4) + 0.1, kind: "draw" },
  { t: cue("n08", 5) - 0.1, kind: "hit" },
  { t: T.answerStart, kind: "whoosh_long" },
  { t: c9 - 0.5, kind: "pop" },
  { t: c9 + 0.2, kind: "pop" },
  { t: c9 + 1.0, kind: "pop" },
  { t: shot("title").start - 1.7, kind: "riser" },
  { t: shot("title").start, kind: "title" },
];
