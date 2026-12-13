// 印刷のとき、全体をほんの少し小さくする（ユーザーの指示「印刷時、ほんの少し全体を小さくする。見積もりや申請書など全て」2026-12-13）。
// 紙のまん中を基点に、縦横とも同じ割合で縮める（プリンターの「96% で印刷」と同じ出方）。形・改行・字の並びは変えない＝原本の形のまま、
// 紙のまわりの余白だけが紙の 2% ずつ（A4 縦で左右 4.2mm・上下 5.9mm）広くなる。
// もっと小さく・大きくするときは、この数字だけを変える（1 で前と同じ）。Excel の保存は変えない（原本の印刷の設定のまま）。
// 住宅改修のアプリ（ブランチ claude/jutaku-google-login の src/sasaoka/print/shrink.ts）も同じ数字にする。
export const PRINT_SHRINK = 0.96;

/**
 * 紙の上に置いた箱（紙の左上から left・top mm の所にある）を、紙のまん中を基点に縮める書式。
 * transform で縮めるので、中の組み方（改行・字の大きさの比）は変わらない
 */
export function shrinkStyle(paperW: number, paperH: number, left: number, top: number): {transform: string; transformOrigin: string} {
  return {transform: `scale(${PRINT_SHRINK})`, transformOrigin: `${paperW / 2 - left}mm ${paperH / 2 - top}mm`};
}
