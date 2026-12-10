// 売上見込みの「住宅改修・特定福祉用具　売上表」（「🖨 印刷」＝print/PrintView.tsx の SalesPlanDoc）を Excel（.xlsx）で保存する。
// ユーザーの指示「EXCEL保存もつくる」2026-12-10（見積もり・申請書を作成する／売上見込みの上の段の「🖨 印刷」に赤い枠）。
// 中身は印刷と同じ：題名・月・発行元（会社・営業所・担当・作成日）、住宅改修・特定福祉用具・合計のまとめ（施工済・未施工、納品済・未納品）、
// 住宅改修と特定福祉用具の表（No.・お客様名・（状態）・施工済／納品済・税抜・消費税・税込と合計）。色は印刷と同じ（住宅改修＝だいだい・特定福祉用具＝青・合計＝紺）。
// 仕入（税込）・利益率は画面だけ（印刷と同じく書かない）。
// 金額は Excel の式（税込＝税抜＋消費税・合計＝SUM・まとめ＝表の合計と COUNT／COUNTIF／SUMIF）に、開いた時点の値（アプリと同じ金額）を入れる。
// 式の答えがアプリの金額と同じにならない欄は数字のまま（様邸の明細 jobXlsx.ts と同じ決まり）。A4縦・余白は様邸の明細と同じ。

import type {MonthPlan, PlanRow, PlanSums} from './salesPlan.ts';
import type {Settings} from './types.ts';
import {dateLabel, monthLabel, staffShort, todayIso, yen} from './util.ts';
import {cellRef, SheetBuilder, writeXlsx} from './xlsxWrite.ts';
import type {XEdges, XRun, XStyle} from './xlsxWrite.ts';

const MINCHO = 'BIZ UDP明朝 Medium'; // 印刷の BIZ UDP明朝にいちばん近い（jobXlsx.ts と同じ）
const MONEY = '#,##0';
const COUNT = '#,##0"件"';
const NAVY = '1E3A8A';
const MM_PER_PT = 25.4 / 72;

// 列（mm）：No.・お客様名・状態・施工済／納品済・税抜・消費税・税込（印刷の表の割合 5・33・11・9・14・12・16%）。
// 住宅改修の表は状態の列がないので、お客様名を状態の列までつなげる。本文の幅は様邸の明細と同じ 184mm
const COLS = [9, 61, 20, 17, 26, 22, 29];
const C = {no: 0, name: 1, status: 2, done: 3, amount: 4, tax: 5, total: 6} as const;

type Tone = {main: string; line: string; soft: string; ink: string};
// 印刷の色（sasaoka.css の .plan-card・.plan-sec の --main・--line・--soft・--ink）
const TONES: Record<'jutaku' | 'tokutei' | 'all', Tone> = {
  jutaku: {main: 'EA580C', line: 'FDBA74', soft: 'FFF7ED', ink: '9A3412'},
  tokutei: {main: '0369A1', line: '7DD3FC', soft: 'F0F9FF', ink: '075985'},
  all: {main: NAVY, line: NAVY, soft: 'FFFFFF', ink: NAVY},
};

const font = (size: number, more: XStyle = {}): XStyle => ({font: MINCHO, family: 1, size, ...more});
/** n 行の文字（pt）が入る行の高さ（mm） */
const rowMm = (pt: number, pad: number) => pt * 1.6 * MM_PER_PT + pad;
const box: XEdges = {l: 'thin', r: 'thin', t: 'thin', b: 'thin'};

/** ファイル名：印刷（PDF）と同じ「住宅改修・特定福祉用具売上表_2026年12月.xlsx」 */
export function salesXlsxName(month: string): string {
  return `住宅改修・特定福祉用具売上表_${monthLabel(month)}`.replace(/[\\/:*?"<>|]/g, '_') + '.xlsx';
}

export function salesXlsx(month: string, plan: MonthPlan, s: Settings): {bytes: Uint8Array; fileName: string} {
  const b = new SheetBuilder();

  // ---------------------------------------------------------------- 題名（印刷の 20pt・紺）
  const title = b.row(rowMm(20, 2));
  b.put(title, 0, '住宅改修・特定福祉用具　売上表', font(20, {bold: true, color: NAVY, h: 'center'}), {}, 1, COLS.length);
  b.row(3);

  // ---------------------------------------------------------------- 左：〇〇年〇月分、右：発行元（担当は表に書かず右上にだけ。印刷と同じ）
  const staff = [...new Set([...plan.jutaku, ...plan.tokutei].map((r) => staffShort(r.staff)).filter(Boolean))].join('・');
  const from: [string, XStyle][] = [];
  if (s.company) from.push([s.company, font(10.5, {bold: true})]);
  if (s.officeName) from.push([s.officeName, font(9)]);
  if (staff) from.push([`担当　${staff}`, font(9)]);
  from.push([`作成日　${dateLabel(todayIso())}`, font(9)]);
  const headTop = b.rows.length;
  for (const [text, st] of from) {
    const r = b.row(rowMm(st.size ?? 9, 1.2));
    b.put(r, C.done, text, {...st, h: 'right', shrink: true}, {}, 1, COLS.length - C.done);
  }
  b.put(headTop, 0, `${monthLabel(month)}分`, font(15, {bold: true, color: NAVY, fill: 'EFF6FF', bc: NAVY, v: 'center'}), {l: 'medium'}, from.length, 2);
  b.row(4);

  // ---------------------------------------------------------------- 表（住宅改修・特定福祉用具）。まとめの式に使うので先に場所を決める
  // まとめ（3つの札の代わりの小さな表）：見出し＋住宅改修3行（＋見積もり待ち）＋特定福祉用具3行（＋見積もり待ち）＋合計
  const sumHead = b.row(rowMm(8.5, 2.4));
  const sumRows = {
    jutaku: [b.row(rowMm(10.5, 2.4)), b.row(rowMm(9, 2)), b.row(rowMm(9, 2))],
    jutakuWait: plan.jutakuSum.waiting > 0 ? b.row(rowMm(8.5, 2)) : -1,
    tokutei: [b.row(rowMm(10.5, 2.4)), b.row(rowMm(9, 2)), b.row(rowMm(9, 2))],
    tokuteiWait: plan.tokuteiSum.waiting > 0 ? b.row(rowMm(8.5, 2)) : -1,
    all: b.row(rowMm(11, 2.6)),
  };

  /** 表を書いて、まとめに使う範囲（明細の上・下の行、合計の行）を返す */
  const table = (label: string, rows: PlanRow[], sums: PlanSums, status: boolean, t: Tone, done: string) => {
    b.row(6);
    // 見出し：色の帯の札・件数・税込の合計（下に色の線）
    const h = b.row(rowMm(11.5, 2.4));
    const under: XEdges = {b: 'medium'};
    b.put(h, 0, label, font(11.5, {bold: true, color: 'FFFFFF', fill: t.main, bc: t.main, h: 'center'}), under, 1, 2);
    b.put(h, 2, `${sums.count}件${sums.waiting > 0 ? `・ほかに見積もり待ち ${sums.waiting}件` : ''}`, font(10, {bold: true, color: t.ink, bc: t.main, shrink: true}), under, 1, 2);
    b.put(h, C.amount, `税込 ${yen(sums.total)}円`, font(10.5, {bold: true, color: t.ink, bc: t.main, h: 'right', shrink: true}), under, 1, 3);
    b.row(1.5);
    const th = b.row(rowMm(8.5, 2.4));
    const thStyle = font(8.5, {bold: true, color: t.ink, fill: t.soft, bc: t.line, h: 'center'});
    b.put(th, C.no, 'No.', thStyle, box);
    b.put(th, C.name, 'お客様名', thStyle, box, 1, status ? 1 : 2);
    if (status) b.put(th, C.status, '状態', thStyle, box);
    b.put(th, C.done, done, thStyle, box);
    b.put(th, C.amount, '税抜', thStyle, box);
    b.put(th, C.tax, '消費税', thStyle, box);
    b.put(th, C.total, '税込', thStyle, box);
    const top = b.rows.length;
    const td = (more: XStyle = {}) => font(9, {bc: t.line, ...more});
    if (rows.length === 0) {
      const r = b.row(rowMm(9, 2.4));
      b.put(r, 0, 'この月はありません', td({h: 'center', color: '6B7280'}), box, 1, COLS.length);
    }
    rows.forEach((row, i) => {
      const r = b.row(rowMm(9, 2.6));
      const fill = row.waiting ? {fill: 'FFFBEB'} : i % 2 === 1 ? {fill: 'FAFAFA'} : {};
      b.put(r, C.no, i + 1, td({h: 'center', ...fill}), box);
      // 両方ある人の印（住宅改修の行に「特福有」・特定福祉用具の行に「住改有」。印刷と同じ色の字）
      const runs: XRun[] = [{t: row.name}];
      if (row.both) runs.push({t: `　${row.kind === 'jutaku' ? '特福有' : '住改有'}`, size: 7.5, bold: true, color: row.kind === 'jutaku' ? TONES.tokutei.main : TONES.jutaku.main});
      b.putRuns(r, C.name, runs, td({shrink: true, ...fill}), box, 1, status ? 1 : 2);
      if (status) b.put(r, C.status, row.status || null, td({h: 'center', shrink: true, ...fill}), box);
      b.put(r, C.done, row.done ? '済' : null, td({h: 'center', bold: true, color: t.ink, ...fill}), box);
      if (row.waiting) {
        b.put(r, C.amount, '見積もり待ち', td({h: 'center', size: 8.5, color: '92400E', ...fill}), box, 1, 3);
        return;
      }
      const money = td({h: 'right', numFmt: MONEY, shrink: true, ...fill});
      b.put(r, C.amount, row.amount, money, box);
      b.put(r, C.tax, row.tax, money, box);
      b.put(r, C.total, row.total, {...money, bold: true}, box, 1, 1, row.amount + row.tax === row.total ? `${cellRef(r, C.amount)}+${cellRef(r, C.tax)}` : undefined);
    });
    const bottom = b.rows.length - 1;
    // 合計（上に色の太い線）
    const foot = b.row(rowMm(9.5, 2.6));
    const footStyle = font(9.5, {bold: true, color: t.ink, fill: t.soft, bc: t.line});
    const footEdges: XEdges = {...box, t: 'medium'};
    b.put(foot, 0, '合計', {...footStyle, h: 'right'}, footEdges, 1, C.amount);
    const hasRows = rows.length > 0;
    const col = (c: number) => `${cellRef(top, c)}:${cellRef(bottom, c)}`;
    const sumOf = (c: number, key: 'amount' | 'tax' | 'total') => {
      const shown = rows.filter((r) => !r.waiting).reduce((a, r) => a + r[key], 0);
      return hasRows && shown === sums[key] ? `SUM(${col(c)})` : undefined;
    };
    const money = {...footStyle, h: 'right' as const, numFmt: MONEY, shrink: true};
    b.put(foot, C.amount, sums.amount, money, footEdges, 1, 1, sumOf(C.amount, 'amount'));
    b.put(foot, C.tax, sums.tax, money, footEdges, 1, 1, sumOf(C.tax, 'tax'));
    b.put(foot, C.total, sums.total, money, footEdges, 1, 1, sumOf(C.total, 'total'));
    return {range: hasRows ? col : null, foot, rows};
  };
  const jt = table('住宅改修', plan.jutaku, plan.jutakuSum, false, TONES.jutaku, '施工済');
  const tt = table('特定福祉用具', plan.tokutei, plan.tokuteiSum, true, TONES.tokutei, '納品済');

  // ---------------------------------------------------------------- まとめ（印刷の3つの札。住宅改修・特定福祉用具・合計）
  const head = font(8.5, {bold: true, color: NAVY, fill: 'EFF6FF', bc: '93C5FD', h: 'center'});
  b.put(sumHead, 0, '区分', head, box, 1, 2);
  b.put(sumHead, 2, '件数', head, box, 1, 2);
  b.put(sumHead, C.amount, '税抜', head, box);
  b.put(sumHead, C.tax, '消費税', head, box);
  b.put(sumHead, C.total, '税込', head, box);
  const block = (rs: number[], wait: number, label: string, sums: PlanSums, t: Tone, done: [string, string], tb: ReturnType<typeof table>) => {
    const [main, d, nd] = rs;
    const st = font(10.5, {bold: true, color: t.ink, fill: t.soft, bc: t.line});
    const money = {...st, h: 'right' as const, numFmt: MONEY, shrink: true};
    const ok = tb.range !== null;
    const rows = tb.rows.filter((r) => !r.waiting);
    // 件数＝表の税込の数（見積もり待ちは字なので数えない）。施工済・納品済＝表の「済」
    const countF = ok && rows.length === sums.count ? `COUNT(${tb.range!(C.total)})` : undefined;
    const doneF = ok && tb.rows.filter((r) => r.done).length === sums.doneCount ? `COUNTIF(${tb.range!(C.done)},"済")` : undefined;
    const doneTotalF = ok && tb.rows.filter((r) => r.done && !r.waiting).reduce((a, r) => a + r.total, 0) === sums.doneTotal && !tb.rows.some((r) => r.done && r.waiting) ? `SUMIF(${tb.range!(C.done)},"済",${tb.range!(C.total)})` : undefined;
    b.put(main, 0, label, {...st, color: 'FFFFFF', fill: t.main, bc: t.main, h: 'center'}, box, 1, 2);
    b.put(main, 2, sums.count, {...money, numFmt: COUNT}, box, 1, 2, countF);
    b.put(main, C.amount, sums.amount, money, box, 1, 1, `${cellRef(tb.foot, C.amount)}`);
    b.put(main, C.tax, sums.tax, money, box, 1, 1, `${cellRef(tb.foot, C.tax)}`);
    b.put(main, C.total, sums.total, money, box, 1, 1, `${cellRef(tb.foot, C.total)}`);
    const sub = font(9, {color: '334155', bc: t.line});
    const subMoney = {...sub, h: 'right' as const, numFmt: MONEY, shrink: true};
    const doneCountRef = cellRef(d, 2);
    const doneTotalRef = cellRef(d, C.total);
    b.put(d, 0, `　${done[0]}`, {...sub, bold: true, color: '065F46'}, box, 1, 2);
    b.put(d, 2, sums.doneCount, {...subMoney, numFmt: COUNT}, box, 1, 2, doneF);
    b.put(d, C.amount, null, sub, box, 1, 2);
    b.put(d, C.total, sums.doneTotal, {...subMoney, bold: true}, box, 1, 1, doneTotalF);
    b.put(nd, 0, `　${done[1]}`, {...sub, bold: true}, box, 1, 2);
    b.put(nd, 2, sums.count - sums.doneCount, {...subMoney, numFmt: COUNT}, box, 1, 2, `${cellRef(main, 2)}-${doneCountRef}`);
    b.put(nd, C.amount, null, sub, box, 1, 2);
    b.put(nd, C.total, sums.total - sums.doneTotal, {...subMoney, bold: true}, box, 1, 1, `${cellRef(main, C.total)}-${doneTotalRef}`);
    if (wait >= 0) {
      b.put(wait, 0, '　ほかに見積もり待ち（合計に入れていません）', font(8.5, {color: '92400E', fill: 'FFFBEB', bc: t.line, shrink: true}), box, 1, 2);
      b.put(wait, 2, sums.waiting, font(8.5, {color: '92400E', fill: 'FFFBEB', bc: t.line, h: 'right', numFmt: COUNT}), box, 1, 2);
      b.put(wait, C.amount, null, font(8.5, {fill: 'FFFBEB', bc: t.line}), box, 1, 3);
    }
  };
  block(sumRows.jutaku, sumRows.jutakuWait, '住宅改修', plan.jutakuSum, TONES.jutaku, ['施工済', '未施工'], jt);
  block(sumRows.tokutei, sumRows.tokuteiWait, '特定福祉用具', plan.tokuteiSum, TONES.tokutei, ['納品済', '未納品'], tt);
  // 合計＝住宅改修＋特定福祉用具（紺の太い線）
  const all = sumRows.all;
  const [ja, ta] = [sumRows.jutaku[0], sumRows.tokutei[0]];
  const allSt = font(11, {bold: true, color: NAVY, bc: NAVY});
  const allEdges: XEdges = {l: 'medium', r: 'medium', t: 'medium', b: 'medium'};
  const allMoney = {...allSt, h: 'right' as const, numFmt: MONEY, shrink: true};
  const plus = (c: number) => `${cellRef(ja, c)}+${cellRef(ta, c)}`;
  b.put(all, 0, '合計', {...allSt, color: 'FFFFFF', fill: NAVY, h: 'center'}, allEdges, 1, 2);
  b.put(all, 2, plan.all.count, {...allMoney, numFmt: COUNT}, allEdges, 1, 2, plus(2));
  b.put(all, C.amount, plan.all.amount, allMoney, allEdges, 1, 1, plus(C.amount));
  b.put(all, C.tax, plan.all.tax, allMoney, allEdges, 1, 1, plus(C.tax));
  b.put(all, C.total, plan.all.total, {...allMoney, size: 12}, allEdges, 1, 1, plus(C.total));

  const sheet = b.sheet({
    name: '売上表',
    cols: COLS,
    landscape: false,
    fitWidth: true, // 横は1ページに合わせる（字体のちがう PC で列が少し広くなっても、税込の列が次のページに行かないように。縦は行の数だけ何ページでも）
    center: true,
    margins: {l: 12, r: 12, t: 13, b: 13, header: 5, footer: 5},
    footer: '&C&9&P / &N',
    font: {name: 'ＭＳ Ｐゴシック', size: 11}, // 列の幅の単位（xlsxWrite.ts）。字はマスごとに BIZ UDP明朝 Medium
  });
  return {bytes: writeXlsx([sheet]), fileName: salesXlsxName(month)};
}
