// 太陽ポータルの御見積書の部品（1つの JS：taiyo-estimate.js。window.TaiyoEstimate）。
// 特定福祉用具の販売見積書と同じ原本（src/tokutei/print/mitsumori.xltx）・同じ書き込み（src/tokutei/estimateDoc.ts）・同じ描き方（ShinseiPreview.tsx の ShinseiPages の印刷）で、
// ほかのアプリ（見積・提案書作成・チラシ作成（消耗品）の見積・消耗品売上管理）の御見積書の Excel と印刷を作る
// （ユーザーの指示「他の太陽ポータル内のアプリも、申請書アプリの見積もりの形式や幅、色合いと全く同じ形にする。最も見やすく認識がしやすいし。綺麗」2026-12-02、
// 「印刷とExcelの両方」）。ビルドは npm run build:kit（vite.kit.config.ts）→ dist-kit/taiyo-estimate.js を各アプリのリポジトリに置く。
//
// 使い方（アプリの中の JS）：
//   const doc = {name: '見本病院', honorific: '御中', quoteNo: 'M-20261202-01', date: '2026-12-02', subject: '', payment: 'ご相談のうえ', validity: 'お見積日より30日間',
//     issuer: {company, office, manager, postal, address, tel, fax, regNo, staff}, items: [{lines: ['品名'], qty: 1, unit: '箱', price: 1000, rate: '10%', note: ''}],
//     notes: ['備考の1行目'], tax: 'totalFloor', maxPages: 10};
//   TaiyoEstimate.openPrint(doc, {title: 'ファイル名', fileName: 'ファイル名.xlsx'})  // 印刷の画面（🖨 印刷する・📗 Excelで保存・閉じる）
//   TaiyoEstimate.saveXlsx(doc, 'ファイル名.xlsx')                                   // Excel を保存
//   TaiyoEstimate.xlsx(doc) → Uint8Array、TaiyoEstimate.pagesHtml(doc) → 紙の HTML、TaiyoEstimate.totals(doc) → 合計
//   TaiyoEstimate.nameSplit('社会福祉法人見本会特別養護老人ホーム見本園') → ['社会福祉法人見本会', '特別養護老人ホーム見本園']（長い宛名の自然な区切り。なければ null）

import {unzipSync} from 'fflate';
import {renderToStaticMarkup} from 'react-dom/server';
import {ShinseiPages} from '../tokutei/components/ShinseiPreview.tsx';
import {docLayout, docOverflow, docTotals, estimateCapacity, estimateDocPreview, estimateDocXlsx, nameSplit as splitName, NOTE_ROWS} from '../tokutei/estimateDoc.ts';
import type {EstimateDoc, EstimateItem, EstimateRate, EstimateTax} from '../tokutei/estimateDoc.ts';
import {centerTexts, fitTexts, refitOnFonts, strutFonts} from '../tokutei/print/fitTexts.ts';
import mitsumori from '../tokutei/print/mitsumori.xltx?inline';
import type {Files} from '../tokutei/xlsxEdit.ts';
import css from './estimate.css?inline';

export const version = __KIT_BUILD__;

/** 開いた原本（1回だけ開く。書き込むときは {...files} に書くので、原本は変わらない） */
let opened: Files | null = null;
function template(): Files {
  if (!opened) {
    const bin = atob(mitsumori.slice(mitsumori.indexOf(',') + 1));
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    opened = unzipSync(u);
  }
  return opened;
}

const RATES: EstimateRate[] = ['10%', '8%', '軽減税率8%', '非課税', '不課税'];
const TAXES: EstimateTax[] = ['lineFloor', 'lineRound', 'totalFloor', 'totalRound'];
const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));
const optStr = (v: unknown) => (v === undefined || v === null ? undefined : String(v));
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

/** 備考の行（改行で分け、空の行は詰める。5行より多いときは、5行目に残りを続けて書く） */
export function noteLines(notes: unknown): string[] {
  const list = (Array.isArray(notes) ? notes : [notes]).flatMap((n) => str(n).split(/\r?\n/)).map((x) => x.trim()).filter(Boolean);
  if (list.length <= NOTE_ROWS.length) return list;
  return [...list.slice(0, NOTE_ROWS.length - 1), list.slice(NOTE_ROWS.length - 1).join('　')];
}

/** アプリから渡された中身を整える（JS から渡すので、型のちがう値・ない値があっても落ちないように） */
export function normalize(raw: Partial<EstimateDoc> & Record<string, unknown>): EstimateDoc {
  const items: EstimateItem[] = (Array.isArray(raw.items) ? raw.items : []).map((r: Record<string, unknown>) => {
    const lines = (Array.isArray(r.lines) ? r.lines : str(r.lines).split(/\r?\n/)).map(str);
    const it: EstimateItem = {lines: lines.length ? lines : ['']};
    if (r.heading) it.heading = true;
    const qty = num(r.qty);
    if (qty !== null) it.qty = qty;
    if (r.unit !== undefined) it.unit = str(r.unit);
    const price = num(r.price);
    if (price !== null) it.price = price;
    if (RATES.includes(r.rate as EstimateRate)) it.rate = r.rate as EstimateRate;
    if (r.note !== undefined) it.note = str(r.note);
    const amount = num(r.amount);
    if (amount !== null) it.amount = amount;
    const tax = num(r.tax);
    if (tax !== null) it.tax = tax;
    if (r.included) it.included = true;
    if (r.red) it.red = true;
    if (r.mark) it.mark = true;
    return it;
  });
  const is = (raw.issuer ?? {}) as Record<string, unknown>;
  const below = raw.below as {lines?: unknown; red?: unknown} | undefined;
  return {
    name: str(raw.name),
    honorific: optStr(raw.honorific),
    quoteNo: str(raw.quoteNo),
    date: str(raw.date),
    subject: optStr(raw.subject),
    payment: optStr(raw.payment),
    validity: optStr(raw.validity),
    issuer: {company: str(is.company), office: str(is.office), manager: str(is.manager), postal: str(is.postal), address: str(is.address), tel: str(is.tel), fax: str(is.fax), regNo: str(is.regNo), staff: str(is.staff)},
    items,
    below: below && Array.isArray(below.lines) ? {lines: below.lines.map(str), red: typeof below.red === 'number' ? below.red : -1} : undefined,
    notes: noteLines(raw.notes),
    tax: TAXES.includes(raw.tax as EstimateTax) ? (raw.tax as EstimateTax) : 'lineFloor',
    roundAmount: !!raw.roundAmount,
    maxPages: Math.max(1, Math.min(20, Math.floor(num(raw.maxPages) ?? 3))),
    showTotal: raw.showTotal !== false,
  };
}

/** 御見積書の Excel（.xlsx のバイト列） */
export const xlsx = (doc: Partial<EstimateDoc>): Uint8Array => estimateDocXlsx(template(), normalize(doc as EstimateDoc & Record<string, unknown>));

/** 合計（税率ごとの金額（税抜）・消費税・小計・消費税の合計・御見積合計）。見積書の下の表・御見積合計と同じ数 */
export const totals = (doc: Partial<EstimateDoc>) => docTotals(normalize(doc as EstimateDoc & Record<string, unknown>));
/** ページの上限に入らない明細の数 */
export const overflow = (doc: Partial<EstimateDoc>) => docOverflow(normalize(doc as EstimateDoc & Record<string, unknown>));
/** 使うページの数 */
export const pageCount = (doc: Partial<EstimateDoc>) => docLayout(normalize(doc as EstimateDoc & Record<string, unknown>)).pages;
/** 備考に書けない行の数（5行より多い分。5行目に続けて書く） */
export const noteOverflow = (doc: Partial<EstimateDoc>) => {
  const list = (Array.isArray(doc.notes) ? doc.notes : [doc.notes]).flatMap((n) => str(n).split(/\r?\n/)).map((x) => x.trim()).filter(Boolean);
  return Math.max(0, list.length - NOTE_ROWS.length);
};
/** 品名が3行の明細の、入る数の目安 */
export const capacity = (maxPages = 3) => estimateCapacity(maxPages);
/** 長い宛名を2行に分けるならどこか（自然な区切りだけ。なければ null）。提案書など、部品の外の帳票の宛名にも同じ決まりを使うため */
export const nameSplit = (name: string): [string, string] | null => splitName(String(name ?? ''));

const MM = 96 / 25.4;
/** 原本の印刷の余白（左 17mm・右 10mm・上 14mm・下 8mm）の内側（特定福祉用具の PrintView と同じ） */
const INNER = {w: (210 - 17 - 10) * MM, h: (297 - 14 - 8) * MM};
const A4_WIDTH_PX = 210 * MM;
const NONE = new Set<string>();
const escHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]!);

/** 書式を1回だけページに入れる（入れたあとは最後に動かす：アプリの @page などより後ろに） */
function ensureCss(): void {
  let el = document.getElementById('taiyo-estimate-css');
  if (!el) {
    el = document.createElement('style');
    el.id = 'taiyo-estimate-css';
    el.textContent = css;
  }
  document.head.appendChild(el);
}

/** 御見積書の紙（1ページずつ .tse-sheet。A4縦の原寸）の HTML */
export function pagesHtml(doc: Partial<EstimateDoc>): string {
  const pages = estimateDocPreview(template(), normalize(doc as EstimateDoc & Record<string, unknown>));
  // 1枚に収まる大きさ（紙の余白の内側。プレビューの紙の余白の分もふくめて。2ページ目からも1ページ目と同じ大きさ）
  const page = pages[0];
  const scale = page ? Math.min(INNER.w / (page.width + 36), INNER.h / (page.height + 36)) : 1;
  return pages
    .map(
      (p, i) =>
        `<div class="tse-sheet" aria-label="${i === 0 ? '御見積書の印刷' : `御見積書の印刷（${i + 1}ページ目）`}">${renderToStaticMarkup(
          <ShinseiPages pages={[p]} missing={NONE} active={null} label={() => ''} onOpen={() => undefined} title="御見積書" print fixedScale={scale} />,
        )}</div>`,
    )
    .join('');
}

/** 字の幅を測って欄に収める（描いたあと・字体を読み終えたあと） */
export function fit(root: ParentNode): () => void {
  // 収めたあと、上下中央の欄の字を欄のまん中に（字体によって字が行の箱の上寄り・下寄りにあるので。centerTexts）
  const run = () => {
    strutFonts(root);
    fitTexts(root);
    centerTexts(root);
  };
  run();
  return refitOnFonts(run);
}

/** el の中に御見積書の紙を描く（画面のプレビュー用。大きさは el の zoom などで） */
export function renderInto(el: HTMLElement, doc: Partial<EstimateDoc>): void {
  ensureCss();
  el.innerHTML = pagesHtml(doc);
  fit(el);
}

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** ファイル名に使えない字を _ に */
// 空白はそのまま（全角の空白を半角にしない。アプリの今のファイル名と同じに）
export const safeName = (name: string) => name.replace(/[\\/:*?"<>|]/g, '_').trim();

/** Excel を保存する（ダウンロード） */
export function saveXlsx(doc: Partial<EstimateDoc>, fileName: string): void {
  const bytes = xlsx(doc);
  const name = safeName(fileName || '御見積書').replace(/(\.xlsx)?$/i, '.xlsx');
  const url = URL.createObjectURL(new Blob([bytes], {type: XLSX_TYPE}));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/* eslint-disable @typescript-eslint/no-explicit-any */
/** アプリの中の html2canvas・jsPDF（アプリが持っているものを渡す。この JS には入れない） */
export type PdfLibs = {html2canvas: (el: HTMLElement, opt?: Record<string, unknown>) => Promise<HTMLCanvasElement>; jsPDF: new (opt?: Record<string, unknown>) => any};

/**
 * PDF を保存する（ダウンロード）。印刷と同じ紙（原本の印刷の余白の内側に、1ページずつ）を絵にして A4縦の PDF に。
 * CSS の zoom は html2canvas が描けないので、紙を原寸（倍率 1）で描いてから絵にして、PDF の上で印刷と同じ大きさ・位置に置く
 */
export async function pdf(doc: Partial<EstimateDoc>, fileName: string, libs: PdfLibs, opt: {quality?: number; pixelRatio?: number} = {}): Promise<void> {
  ensureCss();
  const pages = estimateDocPreview(template(), normalize(doc as EstimateDoc & Record<string, unknown>));
  const first = pages[0];
  if (!first) return;
  const scale = Math.min(INNER.w / (first.width + 36), INNER.h / (first.height + 36));
  // 作っているあいだは「PDF を作っています」を上に重ねる（絵にする紙はその下）
  const veil = document.createElement('div');
  veil.className = 'tse-veil';
  veil.textContent = 'PDF を作っています…';
  const box = document.createElement('div');
  box.className = 'tse-capture';
  box.innerHTML = pages
    .map((p) => `<div class="tse-sheet tse-cap">${renderToStaticMarkup(<ShinseiPages pages={[p]} missing={NONE} active={null} label={() => ''} onOpen={() => undefined} title="御見積書" print fixedScale={1} />)}</div>`)
    .join('');
  // html2canvas は字の高さの位置（ベースライン）を、body に一時的に置く 1px の <img> で測る。Tailwind の書式（img { display:block }）のアプリだと
  // その <img> が次の行に回り、PDF の字が下にずれて罫線に重なった（見積・提案書作成で見つけた）。絵にしているあいだだけ、その <img> を行の中に戻す
  const fixImg = document.createElement('style');
  fixImg.textContent = 'body > div > img[width="1"][height="1"] { display: inline !important; }';
  document.head.appendChild(fixImg);
  document.body.append(box, veil);
  try {
    strutFonts(box);
    fitTexts(box);
    await document.fonts?.ready;
    fitTexts(box);
    centerTexts(box);
    // html2canvas は SVG を絵にするとき、<g> の線の色・太さを中の線に受け継がない（二重線＝題の下の線が消えた）・SVG の枠の外を切る（紙のいちばん下の線が消えた）ので、
    // 絵にする写しだけ、線に色・太さを書き、SVG の枠を少し広げる（印刷の紙はそのまま）
    for (const g of Array.from(box.querySelectorAll<SVGGElement>('svg g[stroke]')))
      for (const l of Array.from(g.querySelectorAll('line'))) {
        if (!l.getAttribute('stroke')) l.setAttribute('stroke', g.getAttribute('stroke') ?? '#000');
        if (!l.getAttribute('stroke-width')) l.setAttribute('stroke-width', g.getAttribute('stroke-width') ?? '1');
      }
    for (const svg of Array.from(box.querySelectorAll<SVGSVGElement>('svg'))) {
      svg.setAttribute('width', String(Number(svg.getAttribute('width')) + 4));
      svg.setAttribute('height', String(Number(svg.getAttribute('height')) + 4));
    }
    const out = new libs.jsPDF({unit: 'mm', format: 'a4', orientation: 'portrait'});
    const sheets = Array.from(box.querySelectorAll<HTMLElement>('.tse-cap [role="group"]'));
    for (const [i, el] of sheets.entries()) {
      const canvas = await libs.html2canvas(el, {scale: (opt.pixelRatio ?? 3) * scale, backgroundColor: '#ffffff', logging: false, useCORS: true});
      if (i > 0) out.addPage();
      const w = (el.offsetWidth * scale) / MM;
      const h = (el.offsetHeight * scale) / MM;
      // 原本の印刷の余白（左 17mm・上 14mm）の所に、印刷と同じ大きさで
      out.addImage(canvas.toDataURL('image/jpeg', opt.quality ?? 0.92), 'JPEG', 17, 14, w, h);
    }
    out.save(safeName(fileName || '御見積書').replace(/(\.pdf)?$/i, '.pdf'));
  } finally {
    box.remove();
    veil.remove();
    fixImg.remove();
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export type PrintOptions = {
  /** ページの題名（PDF に保存するときのファイル名の元。閉じると元に戻す） */
  title?: string;
  /** 上の帯の見出し */
  label?: string;
  /** 📗 Excelで保存 のファイル名（onExcel がないとき） */
  fileName?: string;
  /** 📗 Excelで保存 を押したとき（なければ saveXlsx。false なら出さない） */
  onExcel?: (() => void) | false;
  /** 開いたらすぐ印刷の画面を出す */
  autoPrint?: boolean;
  /** 閉じたとき */
  onClose?: () => void;
};

/**
 * 印刷の画面（特定福祉用具の見積書の印刷と同じ：上の帯に 🖨 印刷する・📗 Excelで保存・閉じる、その下に A4縦の紙を画面の幅に合わせて縮めて見せる。印刷は原寸）。
 * ブラウザの印刷で、そのまま紙・PDF にできる。閉じる関数を返す
 */
export function openPrint(doc: Partial<EstimateDoc>, opt: PrintOptions = {}): () => void {
  ensureCss();
  document.getElementById('taiyo-estimate-print')?.remove();
  const ov = document.createElement('div');
  ov.id = 'taiyo-estimate-print';
  ov.className = 'tse-overlay';
  ov.setAttribute('role', 'dialog');
  ov.setAttribute('aria-label', '御見積書の印刷');
  const excel = opt.onExcel === false ? '' : '<button type="button" class="tse-btn tse-excel" data-tse="excel">📗 Excelで保存</button>';
  // 紙の余白は 0（見積書の紙の中に原本の余白がある）。アプリの書式の @page が後ろにあると負けて紙が縮んだので、いちばん後ろ（body の終わりのこの画面の中）にも書く
  ov.innerHTML = `<style>@media print{@page{size:A4 portrait;margin:0}}</style><div class="tse-toolbar"><span class="tse-title">${escHtml(opt.label ?? '御見積書（A4縦）')}</span><button type="button" class="tse-btn tse-print" data-tse="print">🖨 印刷する</button>${excel}<button type="button" class="tse-btn tse-close" data-tse="close">閉じる</button></div><div class="tse-root">${pagesHtml(doc)}</div>`;
  document.body.appendChild(ov);
  const root = ov.querySelector<HTMLElement>('.tse-root')!;
  const zoom = () => {
    root.style.zoom = String(Math.min(1, Math.max(0.3, (window.innerWidth - 16) / A4_WIDTH_PX)));
  };
  zoom();
  const stopFit = fit(root);
  const before = document.title;
  if (opt.title) document.title = safeName(opt.title);
  const close = () => {
    stopFit();
    window.removeEventListener('resize', zoom);
    window.removeEventListener('keydown', onKey);
    ov.remove();
    document.title = before;
    opt.onClose?.();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
  };
  window.addEventListener('resize', zoom);
  window.addEventListener('keydown', onKey);
  ov.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-tse]')?.dataset.tse;
    if (act === 'print') window.print();
    else if (act === 'close') close();
    else if (act === 'excel') {
      if (opt.onExcel) opt.onExcel();
      else saveXlsx(doc, opt.fileName || opt.title || '御見積書');
    }
  });
  (ov.querySelector('[data-tse="print"]') as HTMLButtonElement | null)?.focus();
  if (opt.autoPrint) setTimeout(() => window.print(), 400);
  return close;
}
