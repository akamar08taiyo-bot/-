// 工務店請求書の様邸の明細（仕切り計算表）の Excel（jobXlsx.ts）。印刷（PrintView.tsx の JobDoc）と同じ中身・同じ金額で、式を計算し直しても同じ答えになるか
import assert from 'node:assert/strict';
import test from 'node:test';
import {strFromU8, unzipSync} from 'fflate';
import {jobTotals, placeTotals, rowAmount} from '../../src/sasaoka/calc.ts';
import {defaultSettings} from '../../src/sasaoka/defaults.ts';
import {jobXlsx, jobXlsxName} from '../../src/sasaoka/jobXlsx.ts';
import type {Job, Place, Row} from '../../src/sasaoka/types.ts';
import {yen} from '../../src/sasaoka/util.ts';

let seq = 0;
const blank = {refId: null, code: '', maker: '', unit: '', price: 0, listPrice: 0, lengthCm: 0, pieceLengthM: 0, estPrice: null, excluded: false, estText: null, estNote: null, estAmount: null};
const mat = (name: string, price: number, extra: Partial<Row> = {}): Row => ({...blank, id: `r${++seq}`, kind: 'material', name, qty: 1, price, ...extra});
const lab = (price: number, qty = 1): Row => ({...blank, id: `r${++seq}`, kind: 'labor', name: '木', price, qty});
const place = (name: string, rows: Row[], extra: Partial<Place> = {}): Place => ({id: `p${++seq}`, name, rows, kind: 1, photo: 0, ...extra});
const S = {...defaultSettings(), clientName: '見本工務店', company: '見本株式会社', officeName: '見本営業所', manager: '見本 太郎'};

function job(extra: Partial<Job> = {}): Job {
  return {
    id: 'j1',
    month: '2026-12',
    customer: '見本 花子',
    suffix: '様邸',
    staff: '見本 次郎',
    date: '2026-12-05',
    address: '見本県見本市1-2-3',
    note: '玄関の段差あり',
    insuredNo: '',
    form: '',
    overhead: null,
    overheadTarget: null,
    shikiri: true,
    places: [
      place('トイレ', [
        mat('手すり（丸棒）', 9001, {code: 'BD-134', lengthCm: 60, pieceLengthM: 4}), // 0.15本 → 1350.15 → 1350
        lab(3333), // すぐ上の部材の施工費（小さく「手すり（丸棒） BD-134 の施工費」）
        mat('', 0), // 空白の行は出さない
        mat('ブラケット', 777, {code: 'BR-1', qty: 3}),
      ]),
      place('玄関', [mat('木の手すり', 9000, {lengthCm: 100, pieceLengthM: 3})]), // 1m÷3m：数量 0.333…、金額 3000
      place('申請書だけ', [], {estimateOff: true}), // 見積書から外した箇所は出さない
      place('浴室', []), // 入力なし
    ],
    createdAt: 0,
    updatedAt: 0,
    ...extra,
  };
}

type Cell = {v?: number | string; f?: string; s: number};
function open(bytes: Uint8Array) {
  const files = unzipSync(bytes);
  const xml = (p: string) => strFromU8(files[p]);
  const sheet = xml('xl/worksheets/sheet1.xml');
  const styles = xml('xl/styles.xml');
  const unesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const cells = new Map<string, Cell>();
  for (const m of sheet.matchAll(/<c r="([A-Z]+\d+)"(?: s="(\d+)")?(?: t="(\w+)")?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const [, ref, s, t, inner = ''] = m;
    const f = /<f>([\s\S]*?)<\/f>/.exec(inner)?.[1];
    const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
    const text = [...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join('');
    cells.set(ref, {s: Number(s ?? 0), f: f && unesc(f), v: t === 'inlineStr' ? unesc(text) : t === 'str' ? unesc(v ?? '') : v !== undefined ? Number(v) : undefined});
  }
  return {sheet, styles, cells, text: (ref: string) => cells.get(ref)?.v};
}

/** Excel と同じように数の式を計算する（SUM・SUMIF・ROUND・ROUNDDOWN・ROUNDUP・IF・四則） */
function evaluate(cells: Map<string, Cell>, ref: string): number | string {
  const c = cells.get(ref);
  if (!c) return 0;
  if (!c.f || typeof c.v === 'string') return c.v ?? 0; // 文字の式（箇所の計）は開いた時点の文字
  const col = (a: string) => [...a].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  const name = (n: number) => (n > 26 ? String.fromCharCode(64 + Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26));
  const R = (a: string, b: string) => {
    const [, ca, ra] = /([A-Z]+)(\d+)/.exec(a)!;
    const [, cb, rb] = /([A-Z]+)(\d+)/.exec(b)!;
    const out: (number | string)[] = [];
    for (let r = Number(ra); r <= Number(rb); r++) for (let k = col(ca); k <= col(cb); k++) out.push(evaluate(cells, `${name(k)}${r}`));
    return out;
  };
  const clean = (x: number) => Math.round(x * 1e6) / 1e6;
  const fns = {
    R,
    V: (r: string) => evaluate(cells, r),
    SUM: (...a: (number | (number | string)[])[]) => a.flat().reduce<number>((s, x) => s + (typeof x === 'number' ? x : 0), 0),
    SUMIF: (k: (number | string)[], crit: string, v: (number | string)[]) => k.reduce<number>((s, x, i) => s + (x === crit && typeof v[i] === 'number' ? (v[i] as number) : 0), 0),
    ROUND: (x: number) => Math.sign(x) * Math.floor(Math.abs(clean(x)) + 0.5),
    ROUNDDOWN: (x: number) => Math.trunc(clean(x)),
    ROUNDUP: (x: number) => Math.sign(x) * Math.ceil(Math.abs(clean(x))),
    IF: (c: boolean, a: number, b: number) => (c ? a : b),
  };
  const expr = c.f
    .replace(/([A-Z]+\d+):([A-Z]+\d+)/g, 'R("$1","$2")')
    .replace(/(?<!")\b([A-Z]+\d+)\b(?!")/g, 'V("$1")')
    .replace(/,0\)/g, ')');
  return Function(...Object.keys(fns), `return ${expr}`)(...Object.values(fns));
}

test('様邸の明細の Excel：印刷と同じ題名・お客様・担当・①〜⑦・箇所ごとの明細', () => {
  const j = job();
  const {bytes, fileName} = jobXlsx(j, S);
  assert.equal(fileName, '見本工務店仕切り計算表_見本 花子様邸.xlsx');
  assert.equal(jobXlsxName({...j, customer: 'a/b'}, S), '見本工務店仕切り計算表_a_b様邸.xlsx');
  const x = open(bytes);
  assert.equal(x.text('A1'), '見本工務店仕切り計算表');
  // 左：お客様・担当（名字だけ）・施工日・請求月・住所・備考・発行元
  assert.equal(x.text('A3'), '見本 花子様邸');
  assert.equal(x.text('C3'), '担当　見本');
  assert.deepEqual([4, 5, 6, 7].map((r) => [x.text(`A${r}`), x.text(`B${r}`)]), [
    ['施工日', '2026年12月5日'],
    ['請求月', '2026年12月分'],
    ['住所', '見本県見本市1-2-3'],
    ['備考', '玄関の段差あり'],
  ]);
  assert.equal(x.text('A8'), '見本株式会社　見本営業所　所長 見本 太郎');
  // 右：①〜⑦（番号・名前・金額）。金額はアプリの仕切り計算表と同じ
  const t = jobTotals(j, S);
  const sums = [3, 4, 5, 6, 7, 8, 9].map((r) => [x.text(`D${r}`), x.text(`E${r}`), x.text(`H${r}`)]);
  assert.deepEqual(sums, [
    ['①', '部材代合計', t.material],
    ['②', '取付手間合計', t.labor],
    ['③', `部材上乗せ（①×${S.rate}）`, t.markup],
    ['④', `諸経費（①＋②＋③）×${S.rate}`, t.overhead],
    ['⑤', `消費税　⑥×${S.taxRate}－1`, t.tax],
    ['⑥', '税抜合計', t.subtotal],
    ['⑦', '税込合計', t.total],
  ]);
  // 箇所：【トイレ】・見出し・明細（空白の行は出さない）・計
  const row = (r: number) => 'ABCEFGH'.split('').map((c) => x.text(`${c}${r}`) ?? '');
  const at = (text: string) => [...x.cells].find(([, c]) => c.v === text)?.[0];
  const toilet = Number(at('【トイレ】')!.slice(1));
  assert.deepEqual(row(toilet + 1), ['区分', '品名', '品番', 'カット', '単価', '数量', '金額']);
  const [p1, p2] = j.places;
  assert.deepEqual(row(toilet + 2), ['部材', '手すり（丸棒）', 'BD-134', '600mm', 9001, 0.15, rowAmount(p1.rows[0])]);
  assert.deepEqual(row(toilet + 3), ['手間', '木\n手すり（丸棒） BD-134 の施工費', '', '', 3333, 1, 3333]);
  assert.deepEqual(row(toilet + 4), ['部材', 'ブラケット', 'BR-1', '', 777, 3, rowAmount(p1.rows[3])]);
  const pt = placeTotals(p1);
  assert.equal(x.text(`A${toilet + 5}`), `トイレ 計（部材 ${yen(pt.material)}・手間 ${yen(pt.labor)}）`);
  assert.equal(x.text(`H${toilet + 5}`), pt.total);
  const genkan = Number(at('【玄関】')!.slice(1));
  assert.deepEqual(row(genkan + 2).slice(0, 4), ['部材', '木の手すり', '', '1000mm']);
  assert.equal(x.text(`H${genkan + 2}`), rowAmount(p2.rows[0]));
  assert.equal(at('【申請書だけ】'), undefined); // 見積書から外した箇所は出さない
  const bath = Number(at('【浴室】')!.slice(1));
  assert.equal(x.text(`A${bath + 2}`), '（入力なし）');
  assert.equal(x.text(`A${bath + 3}`), '浴室 計（部材 0・手間 0）');
});

test('様邸の明細の Excel：金額は式（ROUND・SUM・SUMIF・元の仕切り計算表の③〜⑦）で、計算し直してもアプリと同じ', () => {
  for (const taxMode of ['original', 'floor', 'ceil', 'round'] as const) {
    const s = {...S, taxMode};
    const j = job();
    const x = open(jobXlsx(j, s).bytes);
    const formulas = [...x.cells].filter(([, c]) => c.f);
    assert.ok(formulas.length >= 10, `式が少ない ${formulas.length}`);
    for (const [ref, c] of formulas) {
      if (typeof c.v === 'string') continue; // 箇所の計の文字（TEXT）は下で見る
      assert.equal(evaluate(x.cells, ref), c.v, `${ref} ${c.f}`);
    }
    const t = jobTotals(j, s);
    assert.deepEqual([3, 4, 5, 6, 7, 8, 9].map((r) => x.text(`H${r}`)), [t.material, t.labor, t.markup, t.overhead, t.tax, t.subtotal, t.total]);
    assert.match(x.cells.get('H3')!.f!, /^SUMIF\(A\d+:A\d+,"部材",H\d+:H\d+\)$/);
    assert.match(x.cells.get('H4')!.f!, /^SUMIF\(A\d+:A\d+,"手間",H\d+:H\d+\)$/);
  }
  // 割り切れない長さ（1m÷3m）の行も、ROUND(単価×数量) の答えがアプリと同じなら式
  const x = open(jobXlsx(job(), S).bytes);
  const genkan = Number([...x.cells].find(([, c]) => c.v === '【玄関】')![0].slice(1));
  const cell = x.cells.get(`H${genkan + 2}`)!;
  assert.equal(cell.f, `ROUND(F${genkan + 2}*G${genkan + 2},0)`);
  // 箇所の計の文字も式（Excel で単価・数量を直すと変わる）
  const toilet = Number([...x.cells].find(([, c]) => c.v === '【トイレ】')![0].slice(1));
  assert.match(x.cells.get(`A${toilet + 5}`)!.f!, /^"トイレ 計（部材 "&TEXT\(SUMIF\(.+"部材".+\),"#,##0"\)&"・手間 "&TEXT\(SUMIF\(.+"手間".+\),"#,##0"\)&"）"$/);
});

test('様邸の明細の Excel：A4縦・印刷と同じ余白・字は BIZ UDP明朝 Medium・色（部材＝黄・手間＝青・見出し）', () => {
  const x = open(jobXlsx(job(), S).bytes);
  assert.match(x.sheet, /<pageSetup paperSize="9" scale="96" orientation="portrait"\/>/);
  assert.match(x.sheet, /<printOptions horizontalCentered="1"\/>/);
  assert.match(x.sheet, /<pageMargins left="0.472" right="0.472" top="0.512" bottom="0.512"/);
  assert.match(x.styles, /<name val="BIZ UDP明朝 Medium"\/><family val="1"\/>/);
  for (const c of ['FFF59D', 'B3E5FC', 'DBEAFE', 'EFF6FF', '9DC3E6', 'DBEAF7']) assert.ok(x.styles.includes(`<fgColor rgb="FF${c}"/>`), c);
  // 施工費の下の小さな部材の名前は、1つのマスの中の小さな灰色の字（印刷の code-sub）
  assert.match(x.sheet, /<r><rPr><sz val="7.5"\/><color rgb="FF6B7280"\/><rFont val="BIZ UDP明朝 Medium"\/>/);
});

test('様邸の明細の Excel：箇所が多いときは、箇所の表の途中ではなく箇所の前で改ページ', () => {
  const places = Array.from({length: 14}, (_, i) => place(`箇所${i + 1}`, [mat('手すり', 1000, {code: 'A-1'}), lab(500), mat('ブラケット', 200, {qty: 2}), lab(300)]));
  const x = open(jobXlsx(job({places}), S).bytes);
  const breaks = [...x.sheet.matchAll(/<brk id="(\d+)"/g)].map((m) => Number(m[1]));
  assert.ok(breaks.length >= 1, '改ページがない');
  for (const r of breaks) {
    // 改ページの次の行（1から数えて r+1）が【箇所】の名前
    assert.match(String(x.text(`A${r + 1}`)), /^【箇所\d+】$/, `改ページ ${r} のあとが箇所の名前ではない`);
  }
});
