// 御見積書の部品（estimateDoc.ts）：ほかのアプリ（見積・提案書作成・チラシ作成（消耗品）・消耗品売上管理）の御見積書に使う書き方
// （宛名の敬称・お支払条件・有効期限・見出しの行・税込の行・8%・消費税の出し方・金額の四捨五入・ページの上限）。値はすべて架空（見本）
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {strFromU8, unzipSync} from 'fflate';
import {contBlock, docLayout, docTotals, estimateDocXlsx, itemTax} from '../../src/tokutei/estimateDoc.ts';
import type {EstimateDoc, EstimateItem} from '../../src/tokutei/estimateDoc.ts';
import {cellFormula, readCell} from '../../src/tokutei/xlsxEdit.ts';
import type {Files} from '../../src/tokutei/xlsxEdit.ts';

const template = (): Files => unzipSync(new Uint8Array(readFileSync(new URL('../../src/tokutei/print/mitsumori.xltx', import.meta.url))));
const SH = '見積書';
const doc = (over: Partial<EstimateDoc> = {}): EstimateDoc => ({
  name: '見本病院',
  honorific: '御中',
  quoteNo: 'M-20261202-01',
  date: '2026-12-02',
  subject: '介護用品・消耗品',
  payment: '月末締め翌月末払い',
  validity: 'お見積日より30日間',
  issuer: {company: '太陽シルバーサービス株式会社', office: '行橋営業所', manager: '見本 所長', postal: '824-0000', address: '福岡県行橋市見本1-2-3', tel: '0930-00-0000', fax: '0930-00-0001', regNo: 'T0000000000000', staff: '見本 担当'},
  items: [
    {lines: ['見本の紙おむつ M', '30枚×4袋'], qty: 2, unit: 'ケース', price: 4980, rate: '10%', note: '1枚あたり 41.5円'},
    {lines: ['見本の手袋'], qty: 3, unit: '箱', price: 333},
  ],
  notes: ['納期：ご注文から3営業日'],
  tax: 'totalFloor',
  ...over,
});
const fill = (d: EstimateDoc) => unzipSync(estimateDocXlsx(template(), d));
const many = (n: number, f: (k: number) => Partial<EstimateItem> = () => ({})): EstimateItem[] => Array.from({length: n}, (_, k) => ({lines: [`見本の品 ${k + 1}`], qty: 1, unit: '個', price: 100 + k, ...f(k)}));

test('宛名の敬称（御中）・件名・お支払条件・見積有効期限・会社の欄・備考', () => {
  const f = fill(doc());
  assert.equal(readCell(f, SH, 'A6'), '　見本病院　御中');
  assert.equal(readCell(f, SH, 'B14'), '介護用品・消耗品');
  assert.equal(readCell(f, SH, 'B17'), '月末締め翌月末払い');
  assert.equal(readCell(f, SH, 'B18'), 'お見積日より30日間');
  assert.deepEqual(['I4', 'I8', 'I9', 'I16', 'H47'].map((r) => readCell(f, SH, r)), ['№　M-20261202-01', '太陽シルバーサービス株式会社', '行橋営業所　所長　見本 所長', '担当：見本 担当', '納期：ご注文から3営業日']);
  // 書かない欄は原本のまま（お支払条件・有効期限・件名）
  const g = fill(doc({payment: undefined, validity: undefined, subject: undefined}));
  assert.deepEqual(['B14', 'B17', 'B18'].map((r) => readCell(g, SH, r)), ['', 'ご相談のうえ', '次回見積もり迄']);
  // 敬称がなければ 様
  assert.equal(readCell(fill(doc({honorific: undefined, name: '見本 花子'})), SH, 'A6'), '　見本 花子　様');
});

test('明細：品名の行・数量・単位・単価・金額の式・税率・備考。品名の2行目は次の行', () => {
  const f = fill(doc());
  assert.deepEqual(['A23', 'A24', 'F23', 'G23', 'H23', 'I23', 'J23', 'K23'].map((r) => readCell(f, SH, r)), ['見本の紙おむつ M', '30枚×4袋', '2', 'ケース', '4980', '9960', '0.1', '1枚あたり 41.5円']);
  assert.equal(cellFormula(f, SH, 'I23'), 'IF(F23*H23,F23*H23,"")');
  // 2商品なので商品の下に1行あけて次の商品（3商品までは1行あける）
  assert.deepEqual(['A26', 'F26', 'I26'].map((r) => readCell(f, SH, r)), ['見本の手袋', '3', '999']);
});

test('見出しの行：数量・単価・税率を書かない（原本の23行目の10%も消す）・次の商品と同じページ・下に区切りの線を引かない', () => {
  const items: EstimateItem[] = [{lines: ['【見本工業】'], heading: true}, ...many(5)];
  const f = fill(doc({items}));
  assert.deepEqual(['A23', 'F23', 'H23', 'I23', 'J23'].map((r) => readCell(f, SH, r)), ['【見本工業】', '', '', '', '']);
  assert.equal(readCell(f, SH, 'A24'), '見本の品 1');
  // 見出しは合計に入らない
  assert.equal(docTotals(doc({items})).subtotal, 100 + 101 + 102 + 103 + 104);
  // ページの最後に見出しだけが残らない：1ページ目の20行の最後の行に見出しが来るときは、次のページへ
  const lay = docLayout(doc({items: [...many(19), {lines: ['【見本製作所】'], heading: true}, ...many(3)], maxPages: 3}));
  assert.equal(lay.items[19].start, 20); // 2ページ目の初め
  assert.equal(lay.items[20].start, 21);
});

test('消費税の出し方：合計で切り捨て（原本の式のまま）・合計で四捨五入・行ごとに四捨五入・行ごとに切り捨て', () => {
  const items = [{lines: ['見本A'], qty: 1, price: 105}, {lines: ['見本B'], qty: 1, price: 105}, {lines: ['見本C'], qty: 1, price: 105}];
  const tax = (mode: EstimateDoc['tax']) => {
    const d = doc({items, tax: mode});
    const f = fill(d);
    return {formula: cellFormula(f, SH, 'E47'), cached: readCell(f, SH, 'E47'), total: readCell(f, SH, 'E21'), calc: docTotals(d).tax['0.1']};
  };
  // 315 × 0.1 = 31.5
  assert.deepEqual(tax('totalFloor'), {formula: 'ROUNDDOWN(C47*0.1,0)', cached: '31', total: '346', calc: 31});
  assert.deepEqual(tax('totalRound'), {formula: 'ROUND(C47*0.1,0)', cached: '32', total: '347', calc: 32});
  // 行ごと：10.5 → 11（四捨五入）×3 ＝ 33、10（切り捨て）×3 ＝ 30
  const lr = tax('lineRound');
  assert.match(lr.formula, /^SUMPRODUCT\(\(\$J\$23:\$J\$42=\$A\$53\)\*ROUND\(\$F\$23:\$F\$42\*\$H\$23:\$H\$42\*0\.1,0\)\)$/);
  assert.equal(lr.cached, '33');
  assert.equal(tax('lineFloor').cached, '30');
  assert.equal(itemTax({lines: ['x'], qty: 1, price: 105}, 'lineRound'), 11);
});

test('税率：8%（軽減でない）は 0.08 の行で、行ごとのときは E48 の式も行ごと。非課税・不課税は消費税なし', () => {
  const items: EstimateItem[] = [
    {lines: ['見本A'], qty: 1, price: 1000, rate: '8%'},
    {lines: ['見本B'], qty: 1, price: 1000, rate: '軽減税率8%'},
    {lines: ['見本C'], qty: 1, price: 1000, rate: '非課税'},
    {lines: ['見本D'], qty: 1, price: 1000, rate: '不課税'},
  ];
  const f = fill(doc({items, tax: 'lineRound'}));
  assert.deepEqual(['J23', 'J24', 'J25', 'J26'].map((r) => readCell(f, SH, r)), ['0.08', '軽減税率8%', '非課税', '不課税']);
  assert.match(cellFormula(f, SH, 'E48'), /^SUMPRODUCT\(\(\$J\$23:\$J\$42=\$A\$54\)/);
  assert.deepEqual(['C48', 'C49', 'C50', 'C51', 'E48', 'E49', 'E46', 'E21'].map((r) => readCell(f, SH, r)), ['1000', '1000', '1000', '1000', '80', '80', '160', '4160']);
});

test('税込の行：単価・金額は税込のまま、合計の表は答え（税抜と消費税に分けた数）。見出しは「金額（税込）」', () => {
  const items: EstimateItem[] = [{lines: ['見本A'], qty: 1, price: 1100, included: true}, {lines: ['見本B'], qty: 2, price: 550, included: true}];
  const d = doc({items, tax: 'lineRound'});
  const f = fill(d);
  assert.equal(readCell(f, SH, 'I22'), '金額（税込）');
  assert.deepEqual(['C47', 'E47', 'C46', 'E46', 'E21'].map((r) => readCell(f, SH, r)), ['2000', '200', '2000', '200', '2200']);
  assert.equal(cellFormula(f, SH, 'C47'), ''); // 式ではなく答え
  assert.equal(cellFormula(f, SH, 'E21'), 'C46+E46');
  assert.equal(docTotals(d).total, 2200);
  // 税込と税抜がまざるときは「金額」
  assert.equal(readCell(fill(doc({items: [...items, {lines: ['見本C'], qty: 1, price: 100}]})), SH, 'I22'), '金額');
});

test('金額の四捨五入（単価に小数のあるアプリ）：式は ROUND(数量×単価)', () => {
  const f = fill(doc({items: [{lines: ['見本'], qty: 3, price: 12.5}], roundAmount: true}));
  assert.equal(cellFormula(f, SH, 'I23'), 'IF(F23*H23,ROUND(F23*H23,0),"")');
  assert.equal(readCell(f, SH, 'I23'), '38');
});

test('ページの上限：maxPages までつづきのページを足す（ページの番号・印刷の範囲・合計の式もつづきの明細まで）', () => {
  const d = doc({items: many(120), maxPages: 5}); // 1行の品が 20＋41＋41＋18
  const lay = docLayout(d);
  assert.equal(lay.pages, 4);
  assert.equal(lay.items.length, 120);
  const f = fill(d);
  assert.equal(readCell(f, SH, 'A4'), '1／4');
  assert.equal(readCell(f, SH, `A${contBlock(4).top + 3}`), '4／4（明細のつづき）');
  assert.match(strFromU8(f['xl/workbook.xml']), new RegExp(`\\$A\\$1:\\$K\\$${contBlock(4).rows.at(-1)}`));
  assert.match(cellFormula(f, SH, 'C47'), new RegExp(`SUMIF\\(\\$J\\$${contBlock(4).rows[0]}:`));
  assert.equal(readCell(f, SH, 'C46'), String(docTotals(d).subtotal));
  // 上限（3ページ）を超える分は入れない
  assert.equal(docLayout(doc({items: many(150)})).items.length, 20 + 41 + 41);
});

test('合計を出さない（showTotal: false）：御見積合計と合計の表の数は空（式もなし）。明細の金額はそのまま', () => {
  const f = fill(doc({showTotal: false}));
  for (const r of ['E21', 'C46', 'E46', 'C47', 'E47', 'C50']) {
    assert.equal(readCell(f, SH, r), '', r);
    assert.equal(cellFormula(f, SH, r), '', r);
  }
  assert.equal(readCell(f, SH, 'I23'), '9960');
  assert.equal(readCell(fill(doc()), SH, 'E21'), String(docTotals(doc()).total));
});

test('小数の単価・金額は小数2けたまで（#,##0.00）。整数はそのまま（#,##0）', () => {
  const f = fill(doc({items: [{lines: ['見本'], qty: 3, price: 99.5}, {lines: ['見本2'], qty: 2, price: 100}]}));
  const fmt = (ref: string) => {
    const xml = strFromU8(f['xl/worksheets/sheet1.xml']);
    const st = new RegExp(`<c r="${ref}"[^>]*?\\ss="(\\d+)"`).exec(xml)?.[1];
    const xfs = [...(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(strFromU8(f['xl/styles.xml']))?.[1] ?? '').matchAll(/<xf\b[^>]*/g)].map((m) => m[0]);
    return /numFmtId="(\d+)"/.exec(xfs[Number(st)] ?? '')?.[1];
  };
  assert.equal(fmt('H23'), '4');
  assert.equal(fmt('I23'), '4');
  assert.notEqual(fmt('H25'), '4');
  assert.equal(readCell(f, SH, 'I23'), '298.5');
});

test('赤字の行・マーカーの行：その商品の行の A〜K の字を赤・地を薄い黄色に', () => {
  const f = fill(doc({items: [{lines: ['値引き'], qty: 1, price: -500, red: true}, {lines: ['おすすめ', '2行目'], qty: 1, price: 100, mark: true}, ...many(2)]}));
  const xml = strFromU8(f['xl/worksheets/sheet1.xml']);
  const styles = strFromU8(f['xl/styles.xml']);
  const xfs = [...(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? '').matchAll(/<xf\b[^>]*/g)].map((m) => m[0]);
  const fonts = [...(/<fonts\b[^>]*>([\s\S]*?)<\/fonts>/.exec(styles)?.[1] ?? '').matchAll(/<font\b[\s\S]*?<\/font>|<font\b[^>]*\/>/g)].map((m) => m[0]);
  const fills = [...(/<fills\b[^>]*>([\s\S]*?)<\/fills>/.exec(styles)?.[1] ?? '').matchAll(/<fill\b[\s\S]*?<\/fill>|<fill\b[^>]*\/>/g)].map((m) => m[0]);
  const xf = (ref: string) => xfs[Number(new RegExp(`<c r="${ref}"[^>]*?\\ss="(\\d+)"`).exec(xml)?.[1])] ?? '';
  for (const ref of ['A23', 'H23', 'K23']) assert.match(fonts[Number(/fontId="(\d+)"/.exec(xf(ref))?.[1])] ?? '', /FFFF0000/, ref);
  for (const ref of ['A24', 'A25', 'I24', 'K25']) assert.match(fills[Number(/fillId="(\d+)"/.exec(xf(ref))?.[1])] ?? '', /FFFFF59D/, ref);
  assert.doesNotMatch(fonts[Number(/fontId="(\d+)"/.exec(xf('A26'))?.[1])] ?? '', /FFFF0000/);
});

test('税込の行があるときは、2ページ目からの明細の見出しも「金額」', () => {
  const f = fill(doc({items: many(40, (k) => ({included: k === 0})), maxPages: 3}));
  assert.equal(readCell(f, SH, 'I22'), '金額');
  assert.equal(readCell(f, SH, `I${contBlock(2).head}`), '金額');
});

test('金額・消費税を決めて渡された行（販売受注簿で打った合計など）は、Excel を開いても印刷と同じ金額（式でなく金額を書く。2026-12-03 のデバッグ）', () => {
  const items: EstimateItem[] = [
    {lines: ['見本A'], qty: 2, unit: '台', price: 4545, amount: 9091, tax: 909},
    {lines: ['送料'], qty: 1, unit: '式', price: 500},
  ];
  const d = doc({items, tax: 'lineFloor'});
  const f = fill(d);
  const tot = docTotals(d);
  assert.equal(tot.total, 10550); // 9,091＋909＋500＋50
  // 金額の欄：決めた行は式なしの金額、ふつうの行は式
  assert.equal(cellFormula(f, SH, 'I23') ?? '', '');
  assert.equal(readCell(f, SH, 'I23'), '9091');
  assert.match(cellFormula(f, SH, 'I24') ?? '', /F24\*H24/);
  // 消費税の欄も答え（式だと開いたときに 9,090×10% で計算し直してずれた）
  assert.equal(cellFormula(f, SH, 'E47') ?? '', '');
  assert.equal(readCell(f, SH, 'E47'), String(tot.tax['0.1']));
  // 決めていない見積書は今までどおり式
  const g = fill(doc({tax: 'lineFloor'}));
  assert.match(cellFormula(g, SH, 'E47') ?? '', /SUMPRODUCT/);
});
