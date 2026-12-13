// 2026-12-13 のデバッグで直した所の確かめ（見本＝架空のデータ）
import assert from 'node:assert/strict';
import test from 'node:test';
import {isBlankJob} from '../../src/sasaoka/blankJob.ts';
import {NO_SHINSEI} from '../../src/sasaoka/estimateForms.ts';
import {lengthParts} from '../../src/sasaoka/lengthText.ts';
import {parseDate} from '../../src/sasaoka/sheetEdit.ts';
import {insuredBoxes, padInsuredNo} from '../../src/sasaoka/shinsei.ts';
import {cleanSettings} from '../../src/sasaoka/storage.ts';
import {mergeValue} from '../../src/sasaoka/sync.ts';
import type {Job} from '../../src/sasaoka/types.ts';

test('まとめるとき、項目の順番がちがうだけのものは「同じ」と見る（こちらで消した行が戻らない）', () => {
  // 前に読んだもの（画面で作った順）と、向こうが保存したもの（読み直した順）は、中身が同じでも項目の順番がちがう
  const base = [{id: 'a', name: '手すり', qty: 1}, {id: 'b', name: 'ブラケット', qty: 2}];
  const mine = [{id: 'a', name: '手すり', qty: 1}]; // こちらで b を消した
  const theirs = [{qty: 1, name: '手すり', id: 'a'}, {qty: 2, id: 'b', name: 'ブラケット'}]; // 向こうは何も変えていない
  assert.deepEqual(mergeValue(base, mine, theirs), mine);
  // 向こうが本当に直していれば残す
  const edited = [{qty: 1, name: '手すり', id: 'a'}, {qty: 3, id: 'b', name: 'ブラケット'}];
  assert.equal(mergeValue(base, mine, edited).length, 2);
});

test('設定：この版の知らない項目（新しい版が足した設定）を読み直しても消さない', () => {
  const s = cleanSettings({...cleanSettings({}), futureField: 'あたらしい設定'}) as unknown as Record<string, unknown>;
  assert.equal(s.futureField, 'あたらしい設定');
  assert.deepEqual(cleanSettings(cleanSettings({})), cleanSettings({}));
});

test('取り込んだ見積書の合計・仕入だけの様邸は「空の様邸」ではない（一覧に出す・戻っても消さない）', () => {
  const j: Job = {
    id: 'j1', month: '2026-12', customer: '', suffix: '様邸', staff: '', date: '', address: '', note: '', insuredNo: '',
    insurer: 'yukuhashi', form: 'yukuhashi', overhead: null, overheadTarget: null, shikiri: false, places: [], shinsei: {...NO_SHINSEI}, createdAt: 1, updatedAt: 1,
  };
  assert.equal(isBlankJob(j), true);
  assert.equal(isBlankJob({...j, salesCost: 100}), false);
  assert.equal(isBlankJob({...j, uriage: {cost: 100}}), false);
  assert.equal(isBlankJob({...j, imported: [{}] as unknown as Job['imported']}), false);
});

test('被保険者番号：H で始まる番号は H を残す。数字だけの番号は今までどおり', () => {
  assert.equal(padInsuredNo('H12345678'), 'H012345678');
  assert.equal(padInsuredNo('ｈ１２３４５６７８９'), 'H123456789');
  assert.deepEqual(insuredBoxes('H123456789'), ['H', '1', '2', '3', '4', '5', '6', '7', '8', '9']);
  assert.equal(padInsuredNo('12345'), '0000012345');
  assert.deepEqual(insuredBoxes('12345').join(''), '0000012345');
});

test('長さの欄：「600×2」は2本、「600×85」「1300×90」の2つめは幅（同じ長さを何十回もくり返さない）', () => {
  assert.deepEqual(lengthParts('600×2'), ['600', '600']);
  assert.deepEqual(lengthParts('600×85'), ['600', '85']);
  assert.deepEqual(lengthParts('1300×90'), ['1300', '90']);
});

test('作成日：その月にない日（2/31）は読めない扱い。うるう年の 2/29 は読む', () => {
  assert.equal(parseDate('2026/2/31'), null);
  assert.equal(parseDate('2026/2/28'), '2026-02-28');
  assert.equal(parseDate('2028/2/29'), '2028-02-29');
  assert.equal(parseDate('2027/2/29'), null);
});
