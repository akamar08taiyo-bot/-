import { CamPose, mixPose } from "../lib/camera";
import { clamp, easeInOut, easeOut, lerp, prog, smooth } from "../lib/math";
import type { View } from "./World";
import linesDoc from "./lines.json";
import voice from "./voice.json";

/**
 * 第1話・冒頭の演出台本。
 * 「いま何秒か」から、カメラの位置・地面の開き具合・水の量・深さメーターの値を決める。
 * 尺は音声ファイルの長さ（voice.json）から自動で決まるので、原稿や声を変えても作り直せる。
 */
export const FPS = 30;

/** 各行の前に置く間（秒）。絵を見せるための「ため」。 */
const GAP: Record<string, number> = {
  n01: 0.45,
  n02: 0.5,
  m01: 0.75,
  n03: 0.7,
  n04: 0.7,
  n05: 0.5,
  n06: 1.7,
  n07: 0.6,
  n08: 0.75,
  n09: 1.0,
};
const TITLE_SEC = 4.0;

export type Speaker = "narrator" | "mole";
export type Seg = { text: string; start: number; end: number };
export type TimedLine = {
  id: string;
  speaker: Speaker;
  shot: string;
  text: string;
  start: number;
  end: number;
  file: string;
  /** 読点ごとの細かい区切り（演出のきっかけ用）。時刻は動画の頭からの秒 */
  segs: Seg[];
  /** 字幕 1 枚ごと。時刻は動画の頭からの秒 */
  caps: Seg[];
};

type VoiceLine = { file: string; duration: number; text: string; segs: Seg[]; caps: Seg[] };
const voiceLines = voice.lines as Record<string, VoiceLine>;

export const LINES: TimedLine[] = (() => {
  const out: TimedLine[] = [];
  let t = 0;
  for (const l of linesDoc.lines) {
    const v = voiceLines[l.id];
    if (!v) {
      throw new Error(`音声がありません: ${l.id}（scripts/tts.py を実行してください）`);
    }
    const start = t + (GAP[l.id] ?? 0.5);
    const end = start + v.duration;
    const shift = (s: Seg): Seg => ({ text: s.text, start: start + s.start, end: start + s.end });
    out.push({
      id: l.id,
      speaker: l.speaker as Speaker,
      shot: l.shot,
      text: v.text,
      start,
      end,
      file: v.file,
      segs: v.segs.map(shift),
      caps: v.caps.map(shift),
    });
    t = end;
  }
  return out;
})();

export const line = (id: string) => {
  const l = LINES.find((x) => x.id === id);
  if (!l) {
    throw new Error(`行がありません: ${id}`);
  }
  return l;
};

/** 「n03 の 2 つめの区切りが始まる時刻」のように、せりふに合わせたきっかけを取る */
export const cue = (id: string, seg = 0, edge: "start" | "end" = "start") => {
  const l = line(id);
  const s = l.segs[Math.min(seg, l.segs.length - 1)];
  return edge === "start" ? s.start : s.end;
};

export type Shot = { id: string; start: number; end: number };

/** カット割り。各カットは、前のカットの最後のせりふが終わった少しあとから始まる。 */
export const SHOTS: Shot[] = (() => {
  const ids: string[] = [];
  for (const l of LINES) {
    if (ids[ids.length - 1] !== l.shot) {
      ids.push(l.shot);
    }
  }
  const shots: Shot[] = [];
  ids.forEach((id, i) => {
    const mine = LINES.filter((l) => l.shot === id);
    const start = i === 0 ? 0 : shots[i - 1].end;
    const end = mine[mine.length - 1].end + 0.25;
    shots.push({ id, start, end });
  });
  const last = shots[shots.length - 1];
  shots.push({ id: "title", start: last.end, end: last.end + TITLE_SEC });
  return shots;
})();

export const shot = (id: string) => {
  const s = SHOTS.find((x) => x.id === id);
  if (!s) {
    throw new Error(`カットがありません: ${id}`);
  }
  return s;
};

export const TOTAL_SEC = SHOTS[SHOTS.length - 1].end;
export const TOTAL_FRAMES = Math.ceil(TOTAL_SEC * FPS);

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

// ---- カメラの要所（位置 p / 注視点 t / 画角 fov）----
const FOV = 35;
const K = {
  air0: { p: [178, 152, 338], t: [0, 0, 0], fov: FOV },
  air1: { p: [112, 98, 255], t: [0, 0, 8], fov: FOV },
  low: { p: [0, 27, 152], t: [0, -2, 0], fov: FOV },
  cut: { p: [-6, -9, 216], t: [-6, -22, 0], fov: FOV },
  cut2: { p: [-6, -10, 204], t: [-6, -22, 0], fov: FOV },
  hall0: { p: [-70, -20.3, 3], t: [30, -14, -3], fov: 42 },
  hall1: { p: [-44, -20, 1], t: [60, -13.4, -1], fov: 42 },
  name1: { p: [-20, 50, 268], t: [-20, -16, 0], fov: FOV },
  wide: { p: [-91, 132, 640], t: [-91, -22, 0], fov: FOV },
  wide2: { p: [-91, 127, 622], t: [-91, -22, 0], fov: FOV },
  route1: { p: [-131, -40, 204], t: [-131, -48, 0], fov: FOV },
  route2: { p: [-262, -40, 204], t: [-262, -48, 0], fov: FOV },
  shafts: { p: [-266, -22, 344], t: [-266, -38, 0], fov: FOV },
  shafts2: { p: [-266, -24, 336], t: [-266, -38, 0], fov: FOV },
  q0: { p: [-27, -20.7, -1], t: [2, -12.5, -9.75], fov: 42 },
  q1: { p: [-17.5, -21, -3.6], t: [2, -9.5, -9.75], fov: 42 },
  end0: { p: [-91, 132, 640], t: [-91, -22, 0], fov: FOV },
  end1: { p: [-91, 126, 618], t: [-91, -22, 0], fov: FOV },
  end2: { p: [-91, 123, 606], t: [-91, -22, 0], fov: FOV },
} satisfies Record<string, CamPose>;

export type Direction = {
  shot: string;
  /** カットが始まってからの秒数と、カットの長さ */
  ts: number;
  dur: number;
  pose: CamPose;
  view: View;
  lid: number;
  cutGlow: number;
  flood: number;
  /** 深さメーターの値（m）と、表示の濃さ */
  depth: number;
  gauge: number;
  fog: { color: string; near: number; far: number };
  hemi: number;
  sun: number;
  hall: number;
  exposure: number;
};

const SKY_FOG = "#dfe9ee";
const DARK_FOG = "#07090c";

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

  const base = {
    shot: s.id,
    ts,
    dur,
    lid: 1,
    cutGlow: 0,
    flood: floodAt(t),
    gauge: 1,
    fog: { color: SKY_FOG, near: 900, far: 3000 },
    hemi: 1.15,
    sun: 1.7,
    hall: 300,
    exposure: 1,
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
