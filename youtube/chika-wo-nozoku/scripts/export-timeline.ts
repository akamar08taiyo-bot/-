/**
 * 演出台本（direct.ts）から、音づくり用の時刻表（timeline.json）を書き出す。
 * あわせて、章の始まりの時刻（説明欄のチャプター用）を表示する。
 * 使い方: npx tsx scripts/export-timeline.ts
 */
import { writeFileSync } from "node:fs";
import { CHAPTERS, direct, FPS, LINES, OPENING_SEC, SHOTS, T, TOTAL_FRAMES, TOTAL_SEC } from "../src/ep001/direct";
import { SHAFT } from "../src/ep001/layout";
import { SFX } from "../src/ep001/sfx";
import type { Water } from "../src/ep001/types";

/** 水の総量の目安（0〜1 くらい）。この値の変わり方から、水の音の大きさを決める */
function waterAmount(w: Water) {
  const shaft = w.shaft.reduce<number>((a, lv) => a + (lv === null ? 0 : (lv - SHAFT.yBottom) / 50), 0) / 5;
  const tunnel = w.tunnel.reduce((a, b) => a + b, 0) / 4;
  return (w.riverRise / 1.9) * 0.15 + shaft * 0.3 + tunnel * 0.15 + (w.tank / 5.5) * 0.2 + w.pump * 0.1 + w.inflow * 0.1;
}

const depth: number[] = [];
const flood: number[] = [];
const scene: string[] = [];
for (let f = 0; f < TOTAL_FRAMES; f++) {
  const d = direct(f / FPS);
  depth.push(Math.round(d.depth * d.gauge * 100) / 100);
  flood.push(Math.round((d.scene === "site" ? waterAmount(d.water) : (d.fx.region?.pond ?? 0) * 0.5) * 1000) / 1000);
  scene.push(d.scene);
}

const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

const out = {
  fps: FPS,
  total: TOTAL_SEC,
  frames: TOTAL_FRAMES,
  opening: OPENING_SEC,
  shots: SHOTS,
  chapters: CHAPTERS,
  cues: T,
  lines: LINES.map((l) => ({ id: l.id, ch: l.ch, speaker: l.speaker, start: l.start, end: l.end, file: l.file })),
  sfx: SFX,
  depth,
  flood,
};
writeFileSync("src/ep001/timeline.json", JSON.stringify(out) + "\n");
console.log(`timeline: ${TOTAL_SEC.toFixed(2)}s (${mmss(TOTAL_SEC)}), ${TOTAL_FRAMES} frames, ${SFX.length} sfx -> src/ep001/timeline.json`);
for (const c of CHAPTERS) {
  console.log(`  ${mmss(c.start)}  ${String(c.n)}  ${c.name}  ${(c.end - c.start).toFixed(1)}s`);
}
