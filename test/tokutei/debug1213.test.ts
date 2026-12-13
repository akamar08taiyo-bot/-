// 2026-12-13 のデバッグで直した所の確かめ（見本＝架空のデータ）
import assert from 'node:assert/strict';
import test from 'node:test';
import {defaultSettings} from '../../src/tokutei/defaults.ts';
import {blankItem, newSale} from '../../src/tokutei/sales.ts';
import {salesSummary} from '../../src/tokutei/salesSummary.ts';
import {cleanSettings} from '../../src/tokutei/storage.ts';
import {mergeValue} from '../../src/tokutei/sync.ts';

test('まとめるとき、項目の順番がちがうだけのものは「同じ」と見る（こちらで消した商品が戻らない）', () => {
  const base = [{id: 'a', name: '見本の商品A', qty: 1}, {id: 'b', name: '見本の商品B', qty: 1}];
  const mine = [{id: 'a', name: '見本の商品A', qty: 1}];
  const theirs = [{qty: 1, name: '見本の商品A', id: 'a'}, {qty: 1, id: 'b', name: '見本の商品B'}];
  assert.deepEqual(mergeValue(base, mine, theirs), mine);
});

test('設定：この版の知らない項目（新しい版が足した設定）を読み直しても消さない', () => {
  const s = cleanSettings({...defaultSettings(), futureField: 'あたらしい設定'}) as unknown as Record<string, unknown>;
  assert.equal(s.futureField, 'あたらしい設定');
});

test('売上のまとめ：種目だけ選んだ・何も入れていない商品の欄だけの案件は出さない（0円の行を出さない）', () => {
  const S = defaultSettings();
  const s = newSale([], S, 'yukuhashi');
  const one = blankItem(S);
  const blankOnly = {...s, customer: '見本　花子', items: [{...one, category: '入浴補助用具' as never}]};
  assert.equal(salesSummary([blankOnly], S).rows.length, 0);
});
