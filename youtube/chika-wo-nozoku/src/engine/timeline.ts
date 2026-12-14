/**
 * 時刻表を作る共通の道具。
 * 台本（lines.json）と声の長さ（voice.json）から、行・カット・章の時刻をすべて組み立てる。
 * 尺は声が決めるので、原稿や声を変えても、作り直すだけで絵が付いてくる。
 */
export type Seg = { text: string; start: number; end: number };

export type LinesDoc = {
  episode: string;
  chapters: { n: number; depth: string; name: string; title: string }[];
  lines: { id: string; ch: number; shot: string; speaker: string; caps: string[] }[];
};

export type VoiceDoc = {
  lines: Record<string, { file: string; duration: number; text: string; segs: Seg[]; caps: Seg[] }>;
};

export type TimedLine = {
  id: string;
  /** 章の番号（0 = 冒頭） */
  ch: number;
  speaker: string;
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

export type Shot = { id: string; ch: number; start: number; end: number };
export type Chapter = { n: number; depth: string; name: string; title: string; start: number; end: number };

export type TimelineOptions = {
  fps?: number;
  /** 行の前に置く間（秒）。行の id ごと。書いていない行は下の既定値 */
  gap?: Record<string, number>;
  /** 同じカットの中で、行と行のあいだに置く間 */
  gapSame?: number;
  /** カットが変わるときの間 */
  gapCut?: number;
  /** 章の変わり目で、章の札を見せておく時間 */
  chapterLead?: number;
  /** 冒頭（0 章）のあとに入れる題字の長さ。0 なら入れない */
  titleSec?: number;
  /** カットの最後のせりふが終わってから、次のカットに切り替えるまで（カットの id ごと） */
  tail?: Record<string, number>;
  tailDefault?: number;
};

export function buildTimeline(doc: LinesDoc, voice: VoiceDoc, o: TimelineOptions = {}) {
  const FPS = o.fps ?? 30;
  const gapSame = o.gapSame ?? 0.6;
  const gapCut = o.gapCut ?? 0.9;
  const chapterLead = o.chapterLead ?? 2.4;
  const titleSec = o.titleSec ?? 4;
  const tail = (id: string) => o.tail?.[id] ?? o.tailDefault ?? 0.25;

  const LINES: TimedLine[] = [];
  let t = 0;
  doc.lines.forEach((l, i) => {
    const v = voice.lines[l.id];
    if (!v) {
      throw new Error(`音声がありません: ${l.id}（声を作り直してください）`);
    }
    const prev = i > 0 ? doc.lines[i - 1] : null;
    let start: number;
    if (prev && prev.ch !== l.ch) {
      start = t + tail(prev.shot) + (prev.ch === 0 ? titleSec : 0) + chapterLead;
    } else {
      start = t + (o.gap?.[l.id] ?? (prev && prev.shot !== l.shot ? gapCut : gapSame));
    }
    const end = start + v.duration;
    const shift = (s: Seg): Seg => ({ text: s.text, start: start + s.start, end: start + s.end });
    LINES.push({ id: l.id, ch: l.ch, speaker: l.speaker, shot: l.shot, text: v.text, start, end, file: v.file, segs: v.segs.map(shift), caps: v.caps.map(shift) });
    t = end;
  });

  const line = (id: string) => {
    const l = LINES.find((x) => x.id === id);
    if (!l) {
      throw new Error(`行がありません: ${id}`);
    }
    return l;
  };

  /** 「b03 の 2 つめの区切りが始まる時刻」のように、せりふに合わせたきっかけを取る */
  const cue = (id: string, seg = 0, edge: "start" | "end" = "start") => {
    const l = line(id);
    const s = l.segs[Math.min(seg, l.segs.length - 1)];
    return edge === "start" ? s.start : s.end;
  };

  const SHOTS: Shot[] = [];
  let i = 0;
  while (i < LINES.length) {
    const id = LINES[i].shot;
    let j = i;
    while (j + 1 < LINES.length && LINES[j + 1].shot === id) {
      j++;
    }
    const start = SHOTS.length === 0 ? 0 : SHOTS[SHOTS.length - 1].end;
    SHOTS.push({ id, ch: LINES[i].ch, start, end: LINES[j].end + tail(id) });
    if (titleSec > 0 && LINES[j].ch === 0 && (j + 1 >= LINES.length || LINES[j + 1].ch !== 0)) {
      const last = SHOTS[SHOTS.length - 1];
      SHOTS.push({ id: "title", ch: 0, start: last.end, end: last.end + titleSec });
    }
    i = j + 1;
  }

  const shot = (id: string) => {
    const s = SHOTS.find((x) => x.id === id);
    if (!s) {
      throw new Error(`カットがありません: ${id}`);
    }
    return s;
  };
  const shotAt = (time: number) => SHOTS.find((s) => time < s.end) ?? SHOTS[SHOTS.length - 1];

  const TOTAL_SEC = SHOTS[SHOTS.length - 1].end;
  const TOTAL_FRAMES = Math.ceil(TOTAL_SEC * FPS);
  const OPENING_SEC = titleSec > 0 ? shot("title").end : (SHOTS.filter((s) => s.ch === 0).pop()?.end ?? 0);

  const CHAPTERS: Chapter[] = doc.chapters.map((c) => {
    const mine = SHOTS.filter((s) => s.ch === c.n && (c.n !== 0 || s.id !== "title"));
    const start = c.n === 0 ? 0 : mine[0].start;
    const end = c.n === 0 ? OPENING_SEC : mine[mine.length - 1].end;
    return { ...c, start, end };
  });

  return { FPS, LINES, SHOTS, CHAPTERS, TOTAL_SEC, TOTAL_FRAMES, OPENING_SEC, line, cue, shot, shotAt, chapter: (n: number) => CHAPTERS[n] };
}
