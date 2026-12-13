// 印刷のとき、全体をほんの少し小さくする（print/shrink.ts。ユーザーの指示「印刷時、ほんの少し全体を小さくする。見積もりや申請書など全て」2026-12-13）
import assert from 'node:assert/strict';
import test from 'node:test';
import {ESTIMATE_SHRINK, PRINT_SHRINK, shrinkStyle, shrunkMargin} from '../../src/sasaoka/print/shrink.ts';

test('印刷は紙のまん中を基点に、ほんの少し小さく（96%）', () => {
  assert.equal(PRINT_SHRINK, 0.96);
  assert.equal(ESTIMATE_SHRINK, 0.92); // 工事見積書だけ、もう少し小さく
  // 余白のない紙（工事見積書・平面図）：紙の 2% ずつあく
  assert.equal(shrunkMargin(210, 0), 4.2);
  assert.equal(shrunkMargin(297, 0), 5.94);
  // 請求書・発注書など（余白 11mm・11mm・12mm）：上 16.5mm・左右 14.76mm・下 17.46mm
  assert.deepEqual([shrunkMargin(297, 11), shrunkMargin(210, 11), shrunkMargin(297, 12)], [16.5, 14.76, 17.46]);
  // 余白の内側（紙 − 余白×2）が、ちょうど PRINT_SHRINK 倍になる＝1枚に入る行・改行は前と同じ
  for (const [size, m] of [
    [210, 11],
    [297, 11],
    [210, 6],
    [297, 6],
  ]) {
    assert.ok(Math.abs(size - 2 * shrunkMargin(size, m) - (size - 2 * m) * PRINT_SHRINK) < 0.03, `${size} ${m}`);
  }
});

test('帳票を入れた箱は、紙のまん中を基点に transform で縮める（形・改行は変えない）', () => {
  // 申請書（A4縦・紙の余白 6mm）：箱の左上から見た紙のまん中は 99mm・142.5mm
  assert.deepEqual(shrinkStyle(210, 297, 6, 6), {transform: 'scale(0.96)', transformOrigin: '99mm 142.5mm'});
  // 理由書（A4横）
  assert.equal(shrinkStyle(297, 210, 6, 6).transformOrigin, '142.5mm 99mm');
});
