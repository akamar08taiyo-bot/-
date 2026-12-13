import { buildTimeline, LinesDoc, VoiceDoc } from "../engine/timeline";
import linesDoc from "./lines.json";
import voice from "./voice.json";

/**
 * 第1弾「地球の裏側まで、掘ってみた」の時刻表。
 * 尺は声の長さから決まる。ここには「間」の取り方だけを書く。
 */
export const END_SEC = 8;

export const TL = buildTimeline(linesDoc as LinesDoc, voice as unknown as VoiceDoc, {
  fps: 30,
  gapSame: 0.6,
  gapCut: 0.9,
  chapterLead: 2.4,
  titleSec: 4,
  gap: {
    n01: 0.6,
    m01: 0.45,
    n03: 1.3,
    m02: 0.8,
    b04: 1.2,
    b06: 1.0,
    m03: 0.5,
    m04: 0.9,
    m05: 0.6,
    e03: 1.3,
    m06: 0.6,
    f03: 1.4,
    m07: 0.9,
    m08: 0.5,
    m09: 1.0,
  },
  tail: { s_end: END_SEC, r_exit: 0.8, i_float: 0.8 },
});

export const { FPS, LINES, SHOTS, CHAPTERS, TOTAL_SEC, TOTAL_FRAMES, OPENING_SEC, line, cue, shot, shotAt, chapter } = TL;
