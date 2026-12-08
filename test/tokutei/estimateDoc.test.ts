// 御見積書の部品（estimateDoc.ts）：ほかのアプリ（見積・提案書作成・チラシ作成（消耗品）・消耗品売上管理）の御見積書に使う書き方
// （宛名の敬称・お支払条件・有効期限・見出しの行・税込の行・8%・消費税の出し方・金額の四捨五入・ページの上限）。値はすべて架空（見本）
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {strFromU8, unzipSync} from 'fflate';
import {CONT_SPARE_ROWS, contBlock, docLayout, docTotals, estimateDocXlsx, itemTax, NAME_PT, NAME_TWO_PT, nameLines, nameSplit, TITLE_PT} from '../../src/tokutei/estimateDoc.ts';
import type {EstimateDoc, EstimateItem} from '../../src/tokutei/estimateDoc.ts';
import {attrOf, cellFormula, cellRe, cellStyle, readCell, sheetLayout, styleParts} from '../../src/tokutei/xlsxEdit.ts';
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

// ---- 2026-12-08 の直し（ユーザーの指示）：2ページ目の見た目・長い宛名・見出しの上下のまん中 ----
const sheetOf = (f: Files) => strFromU8(f['xl/worksheets/sheet1.xml']);
const rowTag = (xml: string, r: number) => new RegExp(`<row r="${r}"(?=[\\s/>])[^>]*>`).exec(xml)?.[0] ?? '';
const hiddenRow = (xml: string, r: number) => attrOf(rowTag(xml, r), 'hidden') === '1';
/** 欄の書式の罫線（上・下の線の種類） */
const edges = (f: Files, xml: string, ref: string) => {
  const styles = strFromU8(f['xl/styles.xml']);
  const xf = styleParts(f).xfs[Number(attrOf(cellRe(ref).exec(xml)?.[1] ?? '', 's') ?? 0)];
  const border = [...(/<borders[^>]*>([\s\S]*?)<\/borders>/.exec(styles)?.[1] ?? '').matchAll(/<border\b[^>]*?(?:\/>|>[\s\S]*?<\/border>)/g)][Number(attrOf(xf, 'borderId') ?? 0)]?.[0] ?? '';
  const edge = (name: string) => attrOf(new RegExp(`<${name}\\b[^>]*>`).exec(border)?.[0] ?? '', 'style') ?? '';
  return {top: edge('top'), bottom: edge('bottom')};
};
/** 宛名の欄（A〜E）の字を書ける幅（pt。estimateDoc.ts と同じ出し方） */
const NAME_W = (() => {
  const lay = sheetLayout(sheetOf(template()));
  return ([1, 2, 3, 4, 5].reduce((n, c) => n + lay.colW(c), 0) * 72) / 96 - 4;
})();

test('長い宛名の決まり（ユーザーの指示「変な区切りで2行にしたりとか絶対しない」2026-12-08）：入るなら1行。2行は、渡された改行・空白・法人名のあと・施設の種類の語の前 だけ', () => {
  const lines = (name: string) => nameLines(name, '御中', NAME_W).lines;
  // 1行に入る名前は1行（字は大きいまま。長めなら縮めて1行）
  assert.deepEqual(nameLines('見本園', '御中', NAME_W), {lines: ['　見本園　御中'], pt: NAME_PT});
  assert.deepEqual(lines('特別養護老人ホーム見本鳳寿園'), ['　特別養護老人ホーム見本鳳寿園　御中']);
  // 2つの欄（1行目・2行目）に分けて入れた名前も、1行に入るなら1行（間は全角のすき間）
  assert.deepEqual(lines('特別養護老人ホーム\n見本鳳寿園'), ['　特別養護老人ホーム　見本鳳寿園　御中']);
  // 法人名＋施設名：法人名のあと（＝施設の種類の語の前）で2行。敬称は2行目の終わり
  assert.deepEqual(nameLines('社会福祉法人見本福祉会特別養護老人ホーム見本園', '御中', NAME_W), {lines: ['　社会福祉法人見本福祉会', '　特別養護老人ホーム見本園　御中'], pt: NAME_TWO_PT});
  assert.deepEqual(lines('医療法人社団見本会介護老人保健施設見本の里'), ['　医療法人社団見本会', '　介護老人保健施設見本の里　御中']);
  assert.deepEqual(lines('見本市立特別養護老人ホーム見本荘デイサービスセンター'), ['　見本市立特別養護老人ホーム見本荘', '　デイサービスセンター　御中']);
  // 名前の後ろに付く語（病院・クリニック）の前では分けない（「…附属見本／クリニック…」にしない）。法人名のあとで分ける
  assert.deepEqual(lines('医療法人見本会見本記念病院附属見本クリニック在宅医療部'), ['　医療法人見本会', '　見本記念病院附属見本クリニック在宅医療部　御中']);
  // 会社：支社・営業所のあと、後株の会社名のあと。頭の「株式会社」のあとでは分けない
  assert.deepEqual(lines('株式会社見本コーポレーション九州支社福岡営業所購買課'), ['　株式会社見本コーポレーション九州支社', '　福岡営業所購買課　御中']);
  assert.deepEqual(lines('見本商事株式会社見本ロジスティクスセンター物流管理グループ'), ['　見本商事株式会社', '　見本ロジスティクスセンター物流管理グループ　御中']);
  // アプリが渡した改行（宛先の1行目・2行目）・名前の中の空白は、そこで分ける（ほかの所では分けない）
  assert.deepEqual(lines('社会福祉法人見本会特別養護老人ホーム\n見本園デイサービスセンター'), ['　社会福祉法人見本会特別養護老人ホーム', '　見本園デイサービスセンター　御中']);
  assert.deepEqual(lines('社会福祉法人見本福祉会　特別養護老人ホーム見本園'), ['　社会福祉法人見本福祉会', '　特別養護老人ホーム見本園　御中']);
  // 分けてよい所のない長い名前は、語の途中で分けずに1行のまま（縮めて入れる）
  assert.deepEqual(lines('グループホーム見本の家見本二番館見本三番館別館'), ['　グループホーム見本の家見本二番館見本三番館別館　御中']);
  // ほかの帳票（提案書・価格改定）の宛名に使う区切り：自然な区切りだけ（なければ null＝分けない）
  assert.deepEqual(nameSplit('社会福祉法人見本福祉会特別養護老人ホーム見本園'), ['社会福祉法人見本福祉会', '特別養護老人ホーム見本園']);
  assert.deepEqual(nameSplit('介護付き有料老人ホーム　見本の家'), ['介護付き有料老人ホーム', '見本の家']);
  assert.equal(nameSplit('グループホーム見本の家見本二番館見本三番館別館'), null);
  assert.equal(nameSplit('見本記念病院附属見本クリニック'), null);
  // 2行は同じ大きさ（長いほうの行に合わせて2行いっしょに小さく）。敬称だけの行は作らない
  const long = nameLines('医療法人見本会見本記念病院附属見本クリニック在宅医療部', '御中', NAME_W);
  assert.ok(long.pt < NAME_TWO_PT && long.pt >= 8);
  for (const n of ['社会福祉法人見本福祉会特別養護老人ホーム見本園', '見本商事株式会社見本ロジスティクスセンター物流管理グループ']) assert.ok(!/^[\s　]*御中$/.test(lines(n).at(-1) ?? ''));
});

test('長い宛名の Excel：2行は6行目・7行目に1行ずつ（折り返しにしない・同じ字の大きさ・下線は2行目の下・行の高さは原本のまま）', () => {
  const tpl = sheetOf(template());
  const f = fill(doc({name: '社会福祉法人見本福祉会特別養護老人ホーム見本園'}));
  const xml = sheetOf(f);
  assert.equal(readCell(f, SH, 'A6'), '　社会福祉法人見本福祉会');
  assert.equal(readCell(f, SH, 'A7'), '　特別養護老人ホーム見本園　御中');
  assert.ok(!xml.includes('<mergeCell ref="A6:E7"/>'));
  assert.ok(xml.includes('<mergeCell ref="A6:E6"/>') && xml.includes('<mergeCell ref="A7:E7"/>'));
  assert.equal(Number(/<mergeCells count="(\d+)">/.exec(xml)?.[1]), [...xml.matchAll(/<mergeCell ref=/g)].length);
  const [a, b] = ['A6', 'A7'].map((r) => cellStyle(f, xml, r));
  assert.deepEqual([a.size, b.size, a.wrap, b.wrap, a.shrink, b.shrink, a.vertical, b.vertical], [NAME_TWO_PT, NAME_TWO_PT, false, false, true, true, 'center', 'center']);
  assert.equal(a.font, b.font);
  assert.equal(edges(f, xml, 'A7').bottom, 'thin');
  assert.equal(edges(f, xml, 'A6').bottom, '');
  for (const r of [6, 7]) assert.equal(attrOf(rowTag(xml, r), 'ht'), attrOf(rowTag(tpl, r), 'ht'));
  // 1行の宛名は原本の結合（A6:E7）のまま
  const one = sheetOf(fill(doc()));
  assert.ok(one.includes('<mergeCell ref="A6:E7"/>') && !one.includes('<mergeCell ref="A6:E6"/>'));
  assert.equal(cellStyle(fill(doc()), one, 'A6').size, NAME_PT);
});

test('2ページ目（ユーザーの指示 2026-12-08）：題は1枚目と同じ大きさ・宛名なし・空の行は書いた行の下に3行だけ・行の高さと列の幅は1枚目と同じ・見出しの上に線', () => {
  const tpl = sheetOf(template());
  const d = doc({name: '特別養護老人ホーム見本園', items: many(23)}); // 1行の品が 20＋3
  const f = fill(d);
  const xml = sheetOf(f);
  const {top, head, rows} = contBlock(2);
  // 題は1枚目と同じ字の大きさ・同じ行の高さ
  assert.equal(cellStyle(f, xml, `D${top}`).size, TITLE_PT);
  assert.equal(cellStyle(f, xml, 'D1').size, TITLE_PT);
  for (const k of [0, 1, 2, 3, 4]) assert.equal(attrOf(rowTag(xml, top + k), 'ht'), attrOf(rowTag(tpl, 1 + k), 'ht'), `${top + k}行目の高さ`);
  // 宛名は1枚目だけ（2枚目は、見積日の下に原本の7行目と同じ高さの空の1行）
  assert.equal(readCell(f, SH, 'A6'), '　特別養護老人ホーム見本園　御中');
  assert.ok(!xml.slice(xml.indexOf(`<row r="${top}"`)).includes('見本園'));
  assert.equal(attrOf(rowTag(xml, top + 5), 'ht'), attrOf(rowTag(tpl, 7), 'ht'));
  assert.ok(!xml.includes(`<mergeCell ref="A${top + 5}:E${top + 6}"/>`));
  // 見出しの行：1枚目と同じ高さ・同じ字。上下はまん中。上の線は A〜K の全部に太い線（1枚目は上の合計の欄の線があるので、2枚目は自分で引く）
  assert.equal(attrOf(rowTag(xml, head), 'ht'), attrOf(rowTag(tpl, 22), 'ht'));
  for (const c of ['A', 'F', 'G', 'H', 'I', 'J', 'K']) {
    assert.equal(readCell(f, SH, `${c}${head}`), readCell(f, SH, `${c}22`));
    assert.equal(cellStyle(f, xml, `${c}${head}`).vertical, 'center');
    assert.equal(cellStyle(f, xml, `${c}22`).vertical, 'center');
    assert.equal(cellStyle(f, xml, `${c}${head}`).size, cellStyle(f, xml, `${c}22`).size);
  }
  for (const c of 'ABCDEFGHIJK') assert.equal(edges(f, xml, `${c}${head}`).top, 'medium', `${c}${head} の上の線`);
  // 明細の行：書いた3行＋空の3行だけ見せる。残りは隠す（いちばん下の行は表の下の太い線のために見せる）。高さは1枚目の明細の行と同じ
  const shown = rows.filter((r) => !hiddenRow(xml, r));
  assert.deepEqual(shown, [...rows.slice(0, 3 + CONT_SPARE_ROWS - 1), rows.at(-1)]);
  assert.equal(shown.length, 3 + CONT_SPARE_ROWS);
  for (const r of rows) assert.equal(attrOf(rowTag(xml, r), 'ht'), attrOf(rowTag(tpl, 23), 'ht'), `${r}行目の高さ`);
  for (const c of 'FGHIJK') assert.equal(edges(f, xml, `${c}${rows.at(-1)}`).bottom, 'medium');
  // 列の幅は原本のまま（1枚目も2枚目も同じ列）。1枚目の行は隠さない
  assert.equal(/<cols>[\s\S]*?<\/cols>/.exec(xml)?.[0], /<cols>[\s\S]*?<\/cols>/.exec(tpl)?.[0]);
  for (let r = 1; r <= 62; r++) assert.equal(hiddenRow(xml, r), hiddenRow(tpl, r), `${r}行目`);
  // 2枚目がいっぱいのときは隠さない。3枚のときは、まん中のページは隠さず、最後のページだけ
  const full = sheetOf(fill(doc({items: many(20 + 41)})));
  assert.ok(rows.every((r) => !hiddenRow(full, r)));
  const three = sheetOf(fill(doc({items: many(20 + 41 + 2)})));
  assert.ok(rows.every((r) => !hiddenRow(three, r)));
  const r3 = contBlock(3).rows;
  assert.deepEqual(r3.filter((r) => !hiddenRow(three, r)), [...r3.slice(0, 2 + CONT_SPARE_ROWS - 1), r3.at(-1)]);
});
