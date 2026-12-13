// 印刷のとき、全体をほんの少し小さくする（print/shrink.ts。ユーザーの指示「印刷時、ほんの少し全体を小さくする。見積もりや申請書など全て」2026-12-13）
import assert from 'node:assert/strict';
import test from 'node:test';
import {PRINT_SHRINK, shrinkStyle} from '../../src/tokutei/print/shrink.ts';

test('印刷は紙のまん中を基点に、ほんの少し小さく（96%。transform なので形・改行は変えない）', () => {
  assert.equal(PRINT_SHRINK, 0.96);
  // 見積書（A4縦。紙の余白は原本の左 17mm・上 14mm）：箱の左上から見た紙のまん中は 88mm・134.5mm
  assert.deepEqual(shrinkStyle(210, 297, 17, 14), {transform: 'scale(0.96)', transformOrigin: '88mm 134.5mm'});
  // 申請書（紙の余白 6mm）
  assert.equal(shrinkStyle(210, 297, 6, 6).transformOrigin, '99mm 142.5mm');
});
