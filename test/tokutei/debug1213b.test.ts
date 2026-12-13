// 2026-12-13 のデバッグの続き：H で始まる被保険者番号と、価格表の金額のうしろの飾り
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {padInsuredNo} from '../../src/tokutei/shinsei.ts';
import {customerKey} from '../../src/tokutei/sales.ts';
import {parsePrice} from '../../src/tokutei/import/priceImport.ts';

test('被保険者番号：H で始まる番号は H を残して10けた。数字だけの番号は今までどおり', () => {
  assert.equal(padInsuredNo('H12345'), 'H000012345');
  assert.equal(padInsuredNo('ｈ000012345'), 'H000012345');
  assert.equal(padInsuredNo('12345'), '0000012345');
  assert.equal(padInsuredNo(''), '');
});

test('同じお客様の見分け：H の番号と、同じ数字の番号は別の方', () => {
  const a = customerKey({insuredNo: 'H000012345', customer: '見本 花子', birthDate: ''});
  const b = customerKey({insuredNo: '0000012345', customer: '見本 花子', birthDate: ''});
  assert.notEqual(a, b);
  assert.equal(a, customerKey({insuredNo: 'h12345', customer: '', birthDate: ''}));
});

test('価格表の金額：うしろの「-」「円(税抜)」を外して読む。税込の注記は金額にしない', () => {
  assert.equal(parsePrice('4500-'), 4500);
  assert.equal(parsePrice('4500円(税抜)'), 4500);
  assert.equal(parsePrice('4500(税込)'), null);
});
