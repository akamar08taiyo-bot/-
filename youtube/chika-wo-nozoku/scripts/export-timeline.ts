/**
 * 演出台本（direct.ts）から、音づくり用の時刻表（timeline.json）を書き出す。
 * 使い方: npx tsx scripts/export-timeline.ts
 */
import { writeFileSync } from "node:fs";
import { direct, FPS, LINES, SHOTS, T, TOTAL_FRAMES, TOTAL_SEC } from "../src/ep001/direct";
import { SFX } from "../src/ep001/sfx";

const depth: number[] = [];
const flood: number[] = [];
for (let f = 0; f < TOTAL_FRAMES; f++) {
  const d = direct(f / FPS);
  depth.push(Math.round(d.depth * d.gauge * 100) / 100);
  flood.push(Math.round(d.flood * 1000) / 1000);
}

const out = {
  fps: FPS,
  total: TOTAL_SEC,
  frames: TOTAL_FRAMES,
  shots: SHOTS,
  cues: T,
  lines: LINES.map((l) => ({ id: l.id, speaker: l.speaker, start: l.start, end: l.end, file: l.file })),
  sfx: SFX,
  depth,
  flood,
};
writeFileSync("src/ep001/timeline.json", JSON.stringify(out) + "\n");
console.log(`timeline: ${TOTAL_SEC.toFixed(2)}s, ${SFX.length} sfx -> src/ep001/timeline.json`);
