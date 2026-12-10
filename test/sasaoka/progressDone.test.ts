// 受注残・進捗管理の売上済 ⇔ 売上見込みの施工済・納品済（progressDone.ts。ユーザーの指示「申請書で済みにした分は受注残管理表で施工済み・納品済みに。
// もし仮に受注管理表で施工済みにした場合は、申請書の方でも施工済みにする」2026-12-10）。値はすべて架空
import assert from 'node:assert/strict';
import test from 'node:test';
import {applyProgressJobs, applyProgressSettings, PROGRESS_DONE_KEY, progressWins, readProgressDone, withSekoDone} from '../../src/sasaoka/progressDone.ts';
import {jutakuSalesSummary} from '../../src/sasaoka/salesPlan.ts';
import type {Job, Row} from '../../src/sasaoka/types.ts';

const S = {estimateRate: 0.8, estimateLaborRate: 1.5, estimateOverheadRate: 0.1, taxRate: 0.1, officeName: '行橋営業所'};
const blank = {code: '', maker: '', unit: '', listPrice: 0, lengthCm: 0, pieceLengthM: 0, estPrice: null, excluded: false, estText: null, estNote: null, estAmount: null};
const row: Row = {...blank, id: 'r', kind: 'material', refId: null, name: '見本の手すり', price: 0, listPrice: 3000, qty: 1};
const job = (id: string, extra: Partial<Job> = {}): Job => ({
  id, month: '2026-12', customer: `見本${id}`, suffix: '様邸', staff: '見本 太郎', date: '', address: '', note: '', insuredNo: '', form: '', overhead: null, overheadTarget: null, shikiri: true,
  places: [{id: 'p', name: '玄関', rows: [row], kind: 1, photo: 0}], createdAt: 0, updatedAt: 0, ...extra,
});
const raw = (offices: object) => JSON.stringify({v: 1, offices});

test('受注残が書いたもの（taiyo-progress-done-v1）：この営業所の分だけ。形のちがうものは読まない', () => {
  assert.equal(PROGRESS_DONE_KEY, 'taiyo-progress-done-v1');
  const text = raw({行橋営業所: {'jutaku:A': {done: true, at: 5}, 'tokutei:t1': {done: false, at: 0}, 'x:1': {done: true, at: 1}, 'jutaku:B': {done: 'はい', at: 1}}, 苅田営業所: {'jutaku:C': {done: true, at: 1}}});
  assert.deepEqual(readProgressDone(text, '行橋営業所'), {'jutaku:A': {done: true, at: 5}, 'tokutei:t1': {done: false, at: 0}});
  assert.deepEqual(Object.keys(readProgressDone(text, '')), ['jutaku:A', 'tokutei:t1', 'jutaku:C']); // 設定の営業所が空なら全部
  assert.deepEqual(readProgressDone(null, '行橋営業所'), {});
  assert.deepEqual(readProgressDone('こわれた', '行橋営業所'), {});
});

test('どちらを使うか：変えた時刻の新しいほう。同じ時刻（前の版のデータはどちらも 0）は「済」にそろえる', () => {
  assert.equal(progressWins({done: true, at: 10}, {done: false, at: 5}), true);
  assert.equal(progressWins({done: true, at: 5}, {done: false, at: 10}), false); // このアプリでそのあと外した
  assert.equal(progressWins({done: false, at: 10}, {done: true, at: 5}), true); // 受注残で未売上に戻した
  assert.equal(progressWins({done: true, at: 0}, {done: false, at: 0}), true);
  assert.equal(progressWins({done: false, at: 0}, {done: true, at: 0}), false);
  assert.equal(progressWins({done: true, at: 10}, {done: true, at: 5}), false); // 同じなら変えない
});

test('受注残で売上済にした住宅改修の様邸を施工済にする（時刻も覚える。変えた様邸だけ updatedAt）', () => {
  const a = job('A');
  const b = job('B', {sekoDone: true, sekoDoneAt: 20});
  const c = job('C', {sekoDone: true, sekoDoneAt: 5});
  const r = applyProgressJobs([a, b, c], {'jutaku:A': {done: true, at: 10}, 'jutaku:B': {done: false, at: 10}, 'jutaku:C': {done: false, at: 10}}, 99);
  assert.deepEqual(r.keys, ['jutaku:A', 'jutaku:C']);
  assert.deepEqual(r.jobs.map((j) => [j.id, j.sekoDone, j.sekoDoneAt, j.updatedAt]), [['A', true, 10, 99], ['B', true, 20, 0], ['C', undefined, 10, 99]]);
  assert.equal(r.jobs[1], b); // 変えない様邸はそのまま
  // もう一度読んでも変わらない
  assert.deepEqual(applyProgressJobs(r.jobs, {'jutaku:A': {done: true, at: 10}}).keys, []);
  // 前の版の行（時刻なし）：施工済にそろえる
  assert.equal(applyProgressJobs([a], {'jutaku:A': {done: true, at: 0}}).jobs[0].sekoDone, true);
  assert.deepEqual(withSekoDone(withSekoDone(a, true, 3), false, 0), a);
});

test('受注残で売上済にした特定福祉用具の案件を納品済にする（設定の tokuteiDone・tokuteiDoneAt。案件の状態と同じなら手で変えた印は持たない）', () => {
  const toku = [{id: 't1', status: '承認'}, {id: 't2', status: '納品'}, {id: 't3', status: '見積'}];
  const s = {tokuteiDone: {t3: true}, tokuteiDoneAt: {t3: 50}};
  const r = applyProgressSettings(s, toku, {'tokutei:t1': {done: true, at: 10}, 'tokutei:t2': {done: false, at: 0}, 'tokutei:t3': {done: false, at: 10}, 'tokutei:t9': {done: true, at: 10}});
  assert.deepEqual(r.keys, ['tokutei:t1']); // t2 は同じ時刻で済のほう、t3 はこのアプリのほうが新しい、t9 は案件が分からない
  assert.deepEqual(r.settings, {tokuteiDone: {t3: true, t1: true}, tokuteiDoneAt: {t3: 50, t1: 10}});
  const back = applyProgressSettings(r.settings, toku, {'tokutei:t1': {done: false, at: 20}});
  assert.deepEqual(back.settings, {tokuteiDone: {t3: true}, tokuteiDoneAt: {t3: 50, t1: 20}}); // 案件の状態（承認＝まだ）に戻ったので印は消す
  assert.equal(applyProgressSettings(s, toku, {}).settings, s);
});

test('受注残に渡すまとめ：施工済・変えた時刻と、納品済を手で変えた案件・時刻', () => {
  const sum = jutakuSalesSummary([job('A', {sekoDone: true, sekoDoneAt: 12}), job('B')], {...S, tokuteiDone: {t1: true}, tokuteiDoneAt: {t1: 34}}, 7);
  assert.deepEqual(sum.rows.map((r) => [r.id, r.done, r.doneAt]), [['A', true, 12], ['B', false, 0]]);
  assert.deepEqual([sum.tokuteiDone, sum.tokuteiDoneAt], [{t1: true}, {t1: 34}]);
  assert.deepEqual([jutakuSalesSummary([], S).tokuteiDone, jutakuSalesSummary([], S).tokuteiDoneAt], [{}, {}]);
});
