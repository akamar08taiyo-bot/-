import linesDoc from "./lines.json";
import voice from "./voice.json";

/**
 * 第1話の時刻表。
 * 尺は音声ファイルの長さ（voice.json）から自動で決まるので、原稿や声を変えても作り直せる。
 * ここには「いつ、どの行を読むか」「どこでカットが変わるか」だけを書く。絵の中身は direct.ts と各章のファイル。
 */
export const FPS = 30;

/** 各行の前に置く間（秒）。絵を見せるための「ため」。書いていない行は下の既定値。 */
const GAP: Record<string, number> = {
  // 冒頭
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
  // 1章
  a02: 1.0,
  a05: 0.9,
  // 2章
  b02: 0.9,
  b03: 1.0,
  b06: 0.8,
  // 3章
  c04: 1.0,
  // 4章
  d03: 0.9,
  d05: 1.0,
  d06: 0.9,
  d08: 0.8,
  // 5章
  e02: 0.9,
  e04: 0.9,
  e06: 1.2,
  e08: 0.9,
  // 6章
  f03: 0.9,
  // 7章
  g02: 0.9,
  g03: 1.1,
  g04: 1.0,
  // 8章
  h02: 0.9,
  h04: 1.0,
  h05: 1.2,
};
/** 同じカットの中で、行と行のあいだに置く間 */
const GAP_SAME = 0.65;
/** カットが変わるときの間 */
const GAP_CUT = 1.0;
/** 章の変わり目で、章の札を見せておく時間（新しいカットが始まってから、最初の行まで） */
export const CHAPTER_LEAD = 2.65;
/** 題字の長さ */
const TITLE_SEC = 4.0;
/** 終わりの画面を見せておく時間（最後のせりふのあと） */
export const END_SEC = 8.0;
/** カットの最後のせりふが終わってから、次のカットに切り替えるまで */
const TAIL_DEFAULT = 0.25;
const TAIL: Record<string, number> = {
  c8_end: END_SEC,
};
const tail = (shotId: string) => TAIL[shotId] ?? TAIL_DEFAULT;

export type Speaker = "narrator" | "mole";
export type Seg = { text: string; start: number; end: number };
export type TimedLine = {
  id: string;
  /** 章の番号（0 = 冒頭） */
  ch: number;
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
  linesDoc.lines.forEach((l, i) => {
    const v = voiceLines[l.id];
    if (!v) {
      throw new Error(`音声がありません: ${l.id}（npm run voice を実行してください）`);
    }
    const prev = i > 0 ? linesDoc.lines[i - 1] : null;
    let start: number;
    if (prev && prev.ch !== l.ch) {
      // 章の変わり目：前のカットを閉じ、（冒頭のあとは題字をはさんで）章の札を見せてから読みはじめる
      start = t + tail(prev.shot) + (prev.ch === 0 ? TITLE_SEC : 0) + CHAPTER_LEAD;
    } else {
      start = t + (GAP[l.id] ?? (prev && prev.shot !== l.shot ? GAP_CUT : GAP_SAME));
    }
    const end = start + v.duration;
    const shift = (s: Seg): Seg => ({ text: s.text, start: start + s.start, end: start + s.end });
    out.push({
      id: l.id,
      ch: l.ch,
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
  });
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

export type Shot = { id: string; ch: number; start: number; end: number };

/** カット割り。各カットは、前のカットの最後のせりふが終わった少しあとから始まる。 */
export const SHOTS: Shot[] = (() => {
  const shots: Shot[] = [];
  let i = 0;
  while (i < LINES.length) {
    const id = LINES[i].shot;
    let j = i;
    while (j + 1 < LINES.length && LINES[j + 1].shot === id) {
      j++;
    }
    const start = shots.length === 0 ? 0 : shots[shots.length - 1].end;
    shots.push({ id, ch: LINES[i].ch, start, end: LINES[j].end + tail(id) });
    // 冒頭の最後に題字をはさむ
    if (LINES[j].ch === 0 && (j + 1 >= LINES.length || LINES[j + 1].ch !== 0)) {
      const last = shots[shots.length - 1];
      shots.push({ id: "title", ch: 0, start: last.end, end: last.end + TITLE_SEC });
    }
    i = j + 1;
  }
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

/** 冒頭（題字の終わりまで）の長さ */
export const OPENING_SEC = shot("title").end;
export const OPENING_FRAMES = Math.ceil(OPENING_SEC * FPS);

export type Chapter = { n: number; depth: string; name: string; title: string; start: number; end: number };

/** 章の一覧と、それぞれの始まりの時刻 */
export const CHAPTERS: Chapter[] = linesDoc.chapters.map((c) => {
  const mine = SHOTS.filter((s) => s.ch === c.n && (c.n !== 0 || s.id !== "title"));
  const start = c.n === 0 ? 0 : mine[0].start;
  const end = c.n === 0 ? OPENING_SEC : mine[mine.length - 1].end;
  return { ...c, start, end };
});

export const chapter = (n: number) => CHAPTERS[n];
