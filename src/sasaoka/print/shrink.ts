// 印刷のとき、全体をほんの少し小さくする（ユーザーの指示「印刷時、ほんの少し全体を小さくする。見積もりや申請書など全て」2026-12-13）。
// 紙のまん中を基点に、縦横とも同じ割合で縮める（プリンターの「96% で印刷」と同じ出方）。形・改行・字の並びは変えない＝役所の原本の形のまま、
// 紙のまわりの余白だけが紙の 2% ずつ（A4 縦で左右 4.2mm・上下 5.9mm）広くなる。
// もっと小さく・大きくするときは、この数字だけを変える（1 で前と同じ）。Excel の保存は変えない（原本の印刷の設定のまま）。
// 特定福祉用具のアプリ（ブランチ claude/care-insurance-auto-transfer-3z0c9n の src/tokutei/print/shrink.ts）も同じ数字にする。
export const PRINT_SHRINK = 0.96;

/**
 * 申請書・理由書（役所の様式）は、もう少し小さく（ユーザーの指示「工事見積もりがほんの少し画面いっぱいすぎる」「申請書も」2026-12-13）。
 * 紙のまん中を基点に縮めるだけ＝形・改行・字の並びは原本のまま。A4縦で紙の端から 左右 13.9mm・上下 17.4mm ほど
 */
export const SHINSEI_SHRINK = 0.92;

/**
 * 工事見積書（A4横の用紙いっぱいにした帳票）だけは、もう少し小さく
 * （ユーザーの指示「工事見積もりがほんの少し画面いっぱいすぎる」2026-12-13。96% でもまだ紙いっぱいに見えた）。
 * 紙の端から、左右 17.4mm・上下 13.9mm ほど。もっと小さく・大きくはこの数字だけ
 */
export const ESTIMATE_SHRINK = 0.92;

/** 紙のまん中を基点に縮めたあとの、紙の端からの余白（mm）。size は紙のその向きの長さ（mm）、margin は縮める前の余白（mm） */
export function shrunkMargin(size: number, margin: number): number {
  return Math.round(((size * (1 - PRINT_SHRINK)) / 2 + margin * PRINT_SHRINK) * 100) / 100;
}

/**
 * 紙の上に置いた箱（紙の左上から left・top mm の所にある）を、紙のまん中を基点に縮める書式。
 * transform で縮めるので、中の組み方（改行・字の大きさの比）は変わらない
 */
export function shrinkStyle(paperW: number, paperH: number, left: number, top: number, by = PRINT_SHRINK): {transform: string; transformOrigin: string} {
  return {transform: `scale(${by})`, transformOrigin: `${paperW / 2 - left}mm ${paperH / 2 - top}mm`};
}
