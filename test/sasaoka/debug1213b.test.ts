// 2026-12-13 のデバッグの続き：数字の読み取り（+・小数点始まり・△）と、価格表の金額のうしろの飾り
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseNum} from '../../src/sasaoka/sheetEdit.ts';
import {parsePrice} from '../../src/sasaoka/priceImport.ts';

test('数字：+500・.5・△500・▲500 も読む', () => {
  assert.equal(parseNum('+500'), 500);
  assert.equal(parseNum('.5'), 0.5);
  assert.equal(parseNum('-.5'), -0.5);
  assert.equal(parseNum('△500'), -500);
  assert.equal(parseNum('▲1200円'), -1200);
  assert.equal(parseNum('2本'), 2);
  assert.equal(parseNum('abc'), null);
  assert.equal(parseNum('1.2.3'), null);
});

test('価格表の金額：うしろの「-」「円(税抜)」「(税別)」を外して読む。税込の注記・品番は金額にしない', () => {
  assert.equal(parsePrice('4500-'), 4500);
  assert.equal(parsePrice('4500.-'), 4500);
  assert.equal(parsePrice('4500円(税抜)'), 4500);
  assert.equal(parsePrice('4500（税別）'), 4500);
  assert.equal(parsePrice('4500(税込)'), null);
  assert.equal(parsePrice('BD-134'), null);
  assert.equal(parsePrice('35-2'), null);
});
