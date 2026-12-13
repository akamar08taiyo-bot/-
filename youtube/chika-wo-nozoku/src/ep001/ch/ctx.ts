import type React from "react";
import type { P2 } from "../../hud/Callout";
import type { V3 } from "../../lib/math";
import type { Direction } from "../types";

/** 各章の「画面の上にのせる図や札」を作るときに渡すもの */
export type HudCtx = {
  d: Direction;
  time: number;
  /** 3D の点が、画面のどこに映るか */
  P: (p: V3) => P2;
  /** いま、そのカットかどうか */
  is: (id: string) => boolean;
  /** まばたき（0 か 1） */
  blink: number;
};
export type ChapterHud = (c: HudCtx) => React.ReactNode[];
