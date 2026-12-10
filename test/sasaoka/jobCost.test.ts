// 住宅改修の仕切り金額（税込）：売上見込みの「仕入（税込）」と売上伝票発行依頼書の「仕切り金額」は同じ金額（src/sasaoka/jobCost.ts）。
// ユーザーの指示「1枚目で仕切りを入力したら、販売受注簿にも連動されるようにする」2026-12-10。値・名前はすべて架空
import assert from 'node:assert/strict';
import test from 'node:test';
import {defaultSettings} from '../../src/sasaoka/defaults.ts';
import {NO_SHINSEI} from '../../src/sasaoka/estimateForms.ts';
import {costWithoutTax, importedEstimate, salesCostOf, uriageCostOf, withJobCost} from '../../src/sasaoka/jobCost.ts';
import {planRows} from '../../src/sasaoka/salesPlan.ts';
import type {Job, Row} from '../../src/sasaoka/types.ts';
import {uriageRequest} from '../../src/sasaoka/uriage.ts';

const s = {...defaultSettings(), clientName: '見本工務店', staffList: ['見本 太郎']};
const row: Row = {id: 'r1', kind: 'material', refId: null, name: '見本の手すり', code: '', maker: '', unit: '', price: 3000, listPrice: 5000, qty: 1, lengthCm: 0, pieceLengthM: 0, estPrice: null, excluded: false, estText: null, estNote: null, estAmount: null};
const job = (extra: Partial<Job> = {}): Job => ({
  id: 'j', month: '2026-12', customer: '見本 花子', suffix: '様邸', staff: '見本 太郎', date: '', address: '福岡県行橋市見本1-2-3', note: '', insuredNo: '', form: '', overhead: null, overheadTarget: null, shikiri: true,
  places: [{id: 'p', name: '玄関', rows: [row], kind: 1, photo: 0}], createdAt: 0, updatedAt: 0,
  shinsei: {...NO_SHINSEI, care: '要介護1', burden: '1', reasonOffice: '見本居宅介護支援事業所', reasonName: '例題 一郎'},
  ...extra,
});
const choice = {customerType: 'existing' as const, billing: 'receipt' as const, issueDate: '2026-12-05'};

test('どちらで入れても両方に入る・空にすると両方消える（顧客区分などはそのまま）', () => {
  const j = withJobCost(job({uriage: {customer: 'existing', billing: 'receipt'}}), 4321);
  assert.equal(j.salesCost, 4321);
  assert.deepEqual(j.uriage, {customer: 'existing', billing: 'receipt', cost: 4321});
  const cleared = withJobCost(j, undefined);
  assert.equal('salesCost' in cleared, false);
  assert.deepEqual(cleared.uriage, {customer: 'existing', billing: 'receipt'});
  // 何も入れていない様邸に空を入れても uriage は作らない
  assert.equal('uriage' in withJobCost(job(), undefined), false);
  assert.equal(withJobCost(job(), 0).salesCost, undefined);
  assert.equal(withJobCost(job(), 1234.4).salesCost, 1234);
});

test('前の版で片方だけ入れた様邸は、もう一方の画面にもその金額', () => {
  assert.equal(salesCostOf(job({uriage: {cost: 2500}})), 2500);
  assert.equal(uriageCostOf(job({salesCost: 2600})), 2600);
  // 両方に別の金額：それぞれの画面は自分の金額
  const both = job({salesCost: 2600, uriage: {cost: 2500}});
  assert.equal(salesCostOf(both), 2600);
  assert.equal(uriageCostOf(both), 2500);
  assert.equal(salesCostOf(job()), undefined);
});

test('売上見込みの行の仕入・売上伝票の仕切りに出る', () => {
  const [r] = planRows([job({uriage: {cost: 2500}})], {...s, tokuteiSalesMonths: {}}, []);
  assert.equal(r.cost, 2500);
  const req = uriageRequest(job({salesCost: 2600}), s, choice);
  assert.equal(req.sales.items[0].cost, 2600);
});

test('工事見積書の左の仕切り（税込）の〈税抜〉：税込÷1.1 を四捨五入（売上見込みと同じ丸め）', () => {
  const rate = defaultSettings().taxRate;
  assert.equal(costWithoutTax(55000, rate), 50000);
  assert.equal(costWithoutTax(1000, rate), 909);
  assert.equal(costWithoutTax(1001, rate), 910);
});

test('ほかで作った見積書を取り込んで明細を入れた様邸か（行ごとの仕切単価の欄を出さない）', () => {
  // ユーザーの指示「他から引っ張ってきた見積もりを添付した場合にはもうその部分は表示しなくて大丈夫です。合計金額だけ手入力できるようにしててください」2026-12-10
  const doc = (kind: 'estimate' | 'shinsei', rows: boolean) => ({kind, file: 'x.xlsx', hash: kind + rows, total: null, tax: null, rows, at: 1});
  assert.equal(importedEstimate({}), false); // 自分で作った見積書
  assert.equal(importedEstimate({imported: [doc('shinsei', true)]}), false); // 申請書だけ取り込んだ
  assert.equal(importedEstimate({imported: [doc('estimate', false)]}), false); // 見積書の合計だけ（明細は入れていない）
  assert.equal(importedEstimate({imported: [doc('shinsei', true), doc('estimate', true)]}), true);
});
