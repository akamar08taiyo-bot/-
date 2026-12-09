// 工務店請求書の様邸の明細（「🖨 この様邸の明細を印刷」の仕切り計算表。print/PrintView.tsx の JobDoc）を Excel（.xlsx）で保存する。
// ユーザーの指示（工務店請求書を確認する → 様邸の画面の「この様邸の明細を印刷」に「EXCELで抽出する 保存・印刷」2026-12-09）。
// 中身は印刷と同じ：題名・お客様・担当・施工日・請求月・住所・備考・発行元、右に①〜⑦の表、箇所ごとの明細の表（区分・品名・品番・カット・単価・数量・金額）と箇所の計。
// 色・罫線・字（BIZ UDP明朝 Medium）も印刷に合わせる。金額は Excel の式（金額＝ROUND(単価×数量)、箇所の計＝SUM、①②＝SUMIF、③〜⑦＝元の仕切り計算表の式）に、
// 開いた時点の値（アプリと同じ金額）を入れる。式の答えがアプリの金額と同じにならない欄は数字のまま。
// A4縦・余白は印刷と同じ（上下13mm・左右12mm）。箇所の表がページの境目で切れないよう、入らない箇所の前で改ページする（印刷の break-inside: avoid と同じ）。

import {cutToLength, estimateQty, isBlankRow, jobName, jobTotals, placeTotals, rounddown, roundYen, rowAmount, shikiriPrice, taxAmount, taxFormula} from './calc.ts';
import {offEstimate} from './estimateForms.ts';
import {cutLabel} from './order.ts';
import {wrapEm} from './print/fit.ts';
import {laborForText, laborOwner} from './rows.ts';
import type {Job, Row, Settings} from './types.ts';
import {dateLabel, monthLabel, staffShort, yen} from './util.ts';
import {cellRef, SheetBuilder, writeXlsx} from './xlsxWrite.ts';
import type {XEdges, XStyle} from './xlsxWrite.ts';

const MINCHO = 'BIZ UDP明朝 Medium'; // 印刷の BIZ UDP明朝にいちばん近い（Windows 10 以降にある。無い PC では Excel が近い明朝体で出す＝family 1）
const MONEY = '#,##0';
const NAVY = '1E3A8A';
const MM_PER_PT = 25.4 / 72;

// 列（mm）：印刷の明細の表の割合（区分 7%・品名 37%・品番 14%・カット 10%・単価 10%・数量 8%・金額 14%）。
// 品番の列を2つに分け、右の 7mm を①〜⑦の表の番号の列にする（①〜⑦の表は カット〜数量 が名前、金額 が金額の列）。
// 印刷の本文の幅は 186mm。Excel は列の幅を画面の点（px）に丸めて少し広くなることがあるので、184mm にして右へはみ出さないようにする
const W = 184;
const COLS = [W * 0.07, W * 0.37, W * 0.14 - 7, 7, W * 0.1, W * 0.1, W * 0.08, W * 0.14];
const C = {kind: 0, name: 1, code: 2, no: 3, cut: 4, price: 5, qty: 6, amount: 7} as const;
const LAST = COLS.length - 1;

/** 印刷できる高さ（A4 の 297mm − 上下の余白 13mm×2。倍率 96% の分は余裕に回す）。Excel は行の高さを画面の点に丸めるので、少し余裕を見る */
const PAGE_MM = (297 - 26) * 0.97;

const font = (size: number, more: XStyle = {}): XStyle => ({font: MINCHO, family: 1, size, ...more});
/** 文字が欄に何行になるか（BIZ UDP明朝の字の幅。字体が置き換わる PC でも切れないよう、使える幅は 0.93 倍で見積もる） */
const linesOf = (text: string, widthMm: number, pt: number) => (text ? wrapEm(text, ((widthMm - 3) * 0.93) / (pt * MM_PER_PT)).length : 1);
/** n 行の文字（pt）が入る行の高さ（mm）。印刷の line-height（1.45〜1.6）と上下の余白 */
const rowMm = (n: number, pt: number, pad: number, line = 1.6) => n * pt * line * MM_PER_PT + pad;

/** Excel の式の文字（" は "" にする） */
const q = (s: string) => `"${s.replace(/"/g, '""')}"`;

/** ファイル名：印刷（PDF）と同じ「笹岡工務店仕切り計算表_見本 花子様.xlsx」（ファイル名に使えない字は _） */
export function jobXlsxName(job: Job, s: Settings): string {
  return `${s.clientName}仕切り計算表_${jobName(job)}`.replace(/[\\/:*?"<>|]/g, '_') + '.xlsx';
}

/** 数量の表示：整数は3けたごとの区切り、小数は 切って使う部材は3けた・ほかは2けたまで（印刷の num(…, 3)・num(…)） */
const qtyFmt = (n: number, cut: boolean) => (Number.isInteger(n) ? MONEY : cut ? '#,##0.0##' : '#,##0.0#');

export function jobXlsx(job: Job, s: Settings): {bytes: Uint8Array; fileName: string} {
  const b = new SheetBuilder();
  const t = jobTotals(job, s);
  const rate = String(s.rate);
  let pageY = 0; // いまのページの上からの高さ（mm）
  const row = (h: number) => {
    pageY += h;
    return b.row(h);
  };

  // ---------------------------------------------------------------- 題名（17pt・ネイビー・下に青い線）
  const title = row(rowMm(1, 17, 2));
  b.put(title, 0, `${s.clientName}仕切り計算表`, font(17, {bold: true, color: NAVY, h: 'center', v: 'top'}), {b: 'medium'}, 1, COLS.length);
  // 下の線の色（印刷の #3b82f6）。結合したマスの書式は同じ（put は全部のマスに同じ書式を入れる）
  for (const cell of b.rows[title].cells.values()) cell.s = {...cell.s, bc: '3B82F6'};
  row(5);

  // ---------------------------------------------------------------- 左：お客様・担当・施工日など、右：①〜⑦
  const summary: [string, string, number, boolean][] = [
    ['①', '部材代合計', t.material, false],
    ['②', '取付手間合計', t.labor, false],
    ['③', `部材上乗せ（①×${rate}）`, t.markup, false],
    ['④', `諸経費（①＋②＋③）×${rate}`, t.overhead, false],
    ['⑤', `消費税　${taxFormula(s)}`, t.tax, false],
    ['⑥', '税抜合計', t.subtotal, true],
    ['⑦', '税込合計', t.total, true],
  ];
  const info: [string, string][] = [];
  if (job.date) info.push(['施工日', dateLabel(job.date)]);
  info.push(['請求月', `${monthLabel(job.month)}分`]);
  if (job.address) info.push(['住所', job.address]);
  if (job.note) info.push(['備考', job.note]);
  const issuer = [s.company, s.officeName, s.manager && `所長 ${s.manager}`].filter(Boolean).join('　');
  const infoW = COLS[C.name] + COLS[C.code] - 6; // 印刷の左の欄と①〜⑦の表のあいだは 6mm
  type Left = {h: number; put: (r: number) => void};
  const left: Left[] = [
    {
      h: rowMm(1, 15, 1),
      put: (r) => {
        b.put(r, 0, jobName(job), font(15, {bold: true, shrink: true, v: 'bottom'}), {b: 'thin'}, 1, 2);
        for (const c of [0, 1]) b.rows[r].cells.get(c)!.s = {...b.rows[r].cells.get(c)!.s, bc: NAVY};
        if (job.staff) b.putRuns(r, C.code, [{t: '担当　', size: 10.5}, {t: staffShort(job.staff), size: 10.5, bold: true}], font(10.5, {shrink: true, v: 'bottom'}));
      },
    },
    ...info.map(([k, v]): Left => {
      const n = linesOf(v, infoW, 9);
      return {
        h: rowMm(n, 9, 1),
        put: (r) => {
          b.put(r, 0, k, font(9, {bold: true, color: NAVY, v: 'top'}));
          b.put(r, C.name, v, font(9, {v: 'top', wrap: n > 1}), {}, 1, 2);
        },
      };
    }),
    {h: rowMm(1, 8.5, 2), put: (r) => b.put(r, 0, issuer, font(8.5, {color: '4B5563', v: 'bottom', shrink: true}), {}, 1, 3)},
  ];
  const SUM_H = rowMm(1, 9.5, 2.4); // ①〜⑦の1行（9.5pt・上下の余白 1mm）
  const head = Math.max(summary.length, left.length);
  const sumTop = b.rows.length;
  for (let i = 0; i < head; i++) {
    const r = row(Math.max(i < summary.length ? SUM_H : 0, left[i]?.h ?? 0));
    left[i]?.put(r);
  }

  // ---------------------------------------------------------------- 箇所ごとの明細の表
  const line: XEdges = {l: 'thin', r: 'thin', t: 'thin', b: 'thin'};
  const td = (more: XStyle = {}): XStyle => font(9, {bc: 'BFDBFE', ...more});
  let first = -1; // 明細のはじめの行（①②の SUMIF の範囲）
  let lastRow = -1;
  const places = job.places.filter((p) => !offEstimate(p));
  for (const place of places) {
    const pt = placeTotals(place);
    const name = place.name || '箇所';
    const rows = place.rows.map((r, i) => ({r, owner: laborOwner(place.rows, i)})).filter(({r}) => !isBlankRow(r));
    const nameLines = (r: Row, owner: Row | null) => linesOf(r.name || (r.kind === 'labor' ? '工事' : '部材'), COLS[C.name], 9) + (owner ? linesOf(laborForText(owner), COLS[C.name], 7.5) : 0);
    const itemH = (r: Row, owner: Row | null) => Math.max(rowMm(1, 9, 2.4), rowMm(nameLines(r, owner), 9, 2.4, 1.45), rowMm(linesOf(r.code, COLS[C.code] + COLS[C.no], 8), 8, 2.4, 1.45));
    const NAME_H = rowMm(1, 11, 1);
    const TH_H = rowMm(1, 8.5, 2.4);
    const FOOT_H = rowMm(1, 9, 2.4);
    const blockH = NAME_H + TH_H + (rows.length ? rows.reduce((h, x) => h + itemH(x.r, x.owner), 0) : FOOT_H) + FOOT_H;
    // 箇所の前のすき間（印刷の margin-top 5mm）。入らなければ、すき間のあとで改ページ（箇所の表を次のページのはじめから）
    row(5);
    if (pageY + blockH > PAGE_MM && pageY > 5) {
      b.pageBreak();
      pageY = 0;
    }
    const nr = row(NAME_H);
    b.put(nr, 0, `【${name}】`, font(11, {bold: true, color: NAVY, v: 'bottom'}), {}, 1, COLS.length);
    const th = row(TH_H);
    const thStyle = font(8.5, {bold: true, color: NAVY, fill: 'DBEAFE', bc: '93C5FD', h: 'center'});
    b.put(th, C.kind, '区分', thStyle, line);
    b.put(th, C.name, '品名', thStyle, line);
    b.put(th, C.code, '品番', thStyle, line, 1, 2);
    b.put(th, C.cut, 'カット', thStyle, line);
    b.put(th, C.price, '単価', thStyle, line);
    b.put(th, C.qty, '数量', thStyle, line);
    b.put(th, C.amount, '金額', thStyle, line);
    const top = b.rows.length;
    rows.forEach(({r, owner}, i) => {
      const h = itemH(r, owner);
      if (pageY + h > PAGE_MM) {
        b.pageBreak();
        pageY = 0;
      }
      const at = row(h);
      // 縞（偶数の行を薄い青）。区分の欄は部材＝黄・手間＝青（元の仕切り計算表の色）
      const fill = i % 2 === 1 ? {fill: 'F8FBFF'} : {};
      b.put(at, C.kind, r.kind === 'labor' ? '手間' : '部材', td({size: 8.5, bold: true, h: 'center', fill: r.kind === 'labor' ? 'B3E5FC' : 'FFF59D'}), line);
      const label = r.name || (r.kind === 'labor' ? '工事' : '部材');
      if (owner) b.putRuns(at, C.name, [{t: `${label}\n`}, {t: laborForText(owner), size: 7.5, color: '6B7280'}], td({wrap: true, ...fill}), line);
      else b.put(at, C.name, label, td({wrap: true, ...fill}), line);
      b.put(at, C.code, r.code || null, td({size: 8, wrap: true, ...fill}), line, 1, 2);
      b.put(at, C.cut, cutLabel(r) || null, td({h: 'center', shrink: true, ...fill}), line);
      const price = shikiriPrice(r);
      const qty = cutToLength(r) ? estimateQty(r) : Number.isFinite(r.qty) ? r.qty : 0;
      b.put(at, C.price, price, td({h: 'right', numFmt: MONEY, shrink: true, ...fill}), line);
      b.put(at, C.qty, qty, td({h: 'right', numFmt: qtyFmt(qty, cutToLength(r)), shrink: true, ...fill}), line);
      const amount = rowAmount(r);
      // 金額＝ROUND(単価×数量)。答えがアプリの金額と違う行（割り切れない長さなど）は数字のまま
      const same = roundYen(price * qty) === amount;
      b.put(at, C.amount, amount, td({h: 'right', numFmt: MONEY, shrink: true, ...fill}), line, 1, 1, same ? `ROUND(${cellRef(at, C.price)}*${cellRef(at, C.qty)},0)` : undefined);
    });
    if (!rows.length) {
      const at = row(FOOT_H);
      b.put(at, 0, '（入力なし）', td({h: 'center', color: '9CA3AF'}), line, 1, COLS.length);
    }
    const bottom = b.rows.length - 1;
    // 箇所の計：「トイレ 計（部材 〇〇・手間 〇〇）」と金額。Excel で単価・数量を直すと計算し直される
    const foot = row(FOOT_H);
    const footStyle = td({bold: true, fill: 'EFF6FF'});
    const range = (c: number) => `${cellRef(top, c)}:${cellRef(bottom, c)}`;
    const sumIf = (k: string) => `SUMIF(${range(C.kind)},${q(k)},${range(C.amount)})`;
    const text = `${name} 計（部材 ${yen(pt.material)}・手間 ${yen(pt.labor)}）`;
    b.put(foot, 0, text, {...footStyle, h: 'right', shrink: true}, line, 1, LAST, `${q(`${name} 計（部材 `)}&TEXT(${sumIf('部材')},"#,##0")&${q('・手間 ')}&TEXT(${sumIf('手間')},"#,##0")&${q('）')}`);
    b.put(foot, C.amount, pt.total, {...footStyle, h: 'right', numFmt: MONEY, shrink: true}, line, 1, 1, `SUM(${range(C.amount)})`);
    if (first < 0) first = top;
    lastRow = foot;
  }

  // ---------------------------------------------------------------- ①〜⑦（太い黒の罫線。⑥⑦は色付け）
  const sumRef = (i: number) => cellRef(sumTop + i, C.amount);
  const span = (c: number) => `${cellRef(first, c)}:${cellRef(lastRow, c)}`;
  const shown = places.flatMap((p) => p.rows);
  const material = shown.filter((r) => r.kind !== 'labor').reduce((a, r) => a + rowAmount(r), 0);
  const labor = shown.filter((r) => r.kind === 'labor').reduce((a, r) => a + rowAmount(r), 0);
  const sums = first >= 0 && material === t.material && labor === t.labor; // ①②＝明細の部材・手間の金額の合計（SUMIF）
  const [m1, m2, m3, m4, m5, m6] = [0, 1, 2, 3, 4, 5].map(sumRef);
  const tax = {
    floor: `ROUNDDOWN(${m6}*${s.taxRate},0)`,
    ceil: `ROUNDUP(${m6}*${s.taxRate},0)`,
    round: `ROUND(${m6}*${s.taxRate},0)`,
    original: `IF(${m6}>0,ROUND(${m6}*${s.taxRate},0)-1,ROUND(${m6}*${s.taxRate},0))`,
  }[s.taxMode];
  // 式の答え（アプリと同じ計算）。アプリの金額と違う欄は数字だけにする
  const check = [
    t.material,
    t.labor,
    rounddown(t.material * s.rate),
    rounddown((t.material + t.labor + t.markup) * s.rate),
    taxAmount(t.subtotal, s.taxRate, s.taxMode),
    t.material + t.labor + t.markup + t.overhead,
    t.subtotal + t.tax,
  ];
  const formulas = [
    sums ? `SUMIF(${span(C.kind)},"部材",${span(C.amount)})` : undefined,
    sums ? `SUMIF(${span(C.kind)},"手間",${span(C.amount)})` : undefined,
    `ROUNDDOWN(${m1}*${s.rate},0)`,
    `ROUNDDOWN((${m1}+${m2}+${m3})*${s.rate},0)`,
    tax,
    `${m1}+${m2}+${m3}+${m4}`,
    `${m6}+${m5}`,
  ];
  const box: XEdges = {l: 'medium', r: 'medium', t: 'medium', b: 'medium'};
  summary.forEach(([no, label, value, strong], i) => {
    const r = sumTop + i;
    const st = font(9.5, {bold: strong, bc: '1F2937'});
    b.put(r, C.no, no, {...st, h: 'center'}, box);
    b.put(r, C.cut, label, {...st, shrink: true, ...(strong ? {fill: '9DC3E6'} : {})}, box, 1, 3);
    b.put(r, C.amount, value, {...st, h: 'right', numFmt: MONEY, shrink: true, ...(strong ? {fill: 'DBEAF7'} : {})}, box, 1, 1, check[i] === value ? formulas[i] : undefined);
  });

  const sheet = b.sheet({
    name: '仕切り計算表',
    cols: COLS,
    landscape: false,
    scale: 96, // 見積書（estimateXlsx.ts）と同じく少し縮める：パソコン・プリンターで列の幅が少し広くなっても、右の「金額」の列が次のページに行かないように
    center: true,
    margins: {l: 12, r: 12, t: 13, b: 13, header: 5, footer: 5},
    font: {name: 'ＭＳ Ｐゴシック', size: 11}, // 列の幅の単位（xlsxWrite.ts）。字はマスごとに BIZ UDP明朝 Medium
  });
  return {bytes: writeXlsx([sheet]), fileName: jobXlsxName(job, s)};
}
