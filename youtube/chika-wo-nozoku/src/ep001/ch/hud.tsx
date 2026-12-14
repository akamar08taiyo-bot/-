import type React from "react";
import { ch1Hud } from "./ch1.hud";
import { ch2Hud } from "./ch2.hud";
import type { ChapterHud, HudCtx } from "./ctx";

const HUDS: Record<number, ChapterHud> = {
  1: ch1Hud,
  2: ch2Hud,
};

/** 1章からあとの、画面の上にのせる図や札 */
export function bodyHud(ch: number, c: HudCtx): React.ReactNode[] {
  const f = HUDS[ch];
  return f ? f(c) : [];
}
