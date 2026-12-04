// 何も入れていない様邸（blankJob.ts）：残さない・一覧に出さない（ユーザーの指示「何も入力していない場合は、保存しない」2026-12-04）
import assert from 'node:assert/strict';
import test from 'node:test';
import {isBlankJob} from '../../src/sasaoka/blankJob.ts';
import {NO_SHINSEI} from '../../src/sasaoka/estimateForms.ts';
import type {Job} from '../../src/sasaoka/types.ts';

const blank = (): Job =>
  ({
    id: 'j1',
    month: '2026-12',
    customer: '',
    suffix: '様邸',
    staff: '',
    date: '',
    estDate: '',
    address: '',
    note: '',
    insuredNo: '',
    insurer: 'kanda',
    form: 'kanda',
    overhead: null,
    overheadTarget: null,
    shikiri: false,
    places: [],
    createdAt: 1,
    updatedAt: 1,
  }) as unknown as Job;

test('作ってすぐの様邸は、何も入れていない', () => {
  assert.equal(isBlankJob(blank()), true);
});

test('担当だけ入っていても、何も入れていない（新規作成のときに自動で入るので、入力に数えない）', () => {
  assert.equal(isBlankJob({...blank(), staff: '見本 太郎'}), true);
});

test('申請書の項目が空のまま（初めの値）でも、何も入れていない', () => {
  assert.equal(isBlankJob({...blank(), shinsei: {...NO_SHINSEI}}), true);
});

test('お客様名・住所・被保険者番号・備考・改修の箇所・申請書の項目のどれかを入れたら、残す', () => {
  assert.equal(isBlankJob({...blank(), customer: '見本 花子'}), false);
  assert.equal(isBlankJob({...blank(), address: '見本町1-1'}), false);
  assert.equal(isBlankJob({...blank(), insuredNo: '0000000001'}), false);
  assert.equal(isBlankJob({...blank(), note: 'メモ'}), false);
  assert.equal(isBlankJob({...blank(), places: [{id: 'p1', name: '玄関', rows: []}]} as unknown as Job), false);
  assert.equal(isBlankJob({...blank(), shinsei: {...NO_SHINSEI, phone: '000-0000-0000'}}), false);
});

test('お客様名が空白だけなら、何も入れていない', () => {
  assert.equal(isBlankJob({...blank(), customer: '　 '}), true);
});
