// 御見積書（会社の見積書の原本 src/tokutei/print/mitsumori.xltx の形）に書く部品。案件の形（Sale）から離して、見積書に書く中身（EstimateDoc）だけを受け取る。
// 特定福祉用具の販売見積書（estimateBook.ts が Sale → EstimateDoc に写す）と、太陽ポータルのほかのアプリ（見積・提案書作成・チラシ作成（消耗品）の見積・
// 消耗品売上管理の見積書。kit/estimate.ts を1つの JS にまとめて渡す）の御見積書が、同じ原本・同じ割り付け・同じ色で出るようにするため
// （ユーザーの指示「他の太陽ポータル内のアプリも、申請書アプリの見積もりの形式や幅、色合いと全く同じ形にする。最も見やすく認識がしやすいし。綺麗」2026-12-02）。
// 割り付け・罫線・式の決まりは estimateBook.ts の説明（ユーザーの指示の日付つき）のとおり。ここに移しただけで、販売見積書の出力（Excel のバイト列）は変えない。

import {strFromU8, strToU8} from 'fflate';
import {excelDate} from './shinsei.ts';
import {sheetPreviewPages} from './shinseiPreview.ts';
import type {PvPage, Range} from './shinseiPreview.ts';
import {attrOf, cellRe, colorStyle, dropCalcChain, edgeStyle, esc, fillStyle, finishWorkbook, numFmtStyle, numOf, setCell, setStyle, sheetLayout, sheetPath, sizeCell, sizeStyle} from './xlsxEdit.ts';
import type {CellValue, Files} from './xlsxEdit.ts';

export const ESTIMATE_SHEET = '見積書';
/** 1ページ目の明細の行（23〜42行の20行） */
export const ESTIMATE_ROWS = Array.from({length: 20}, (_, i) => 23 + i);
/** 原本の明細の行（隠した行も。金額の欄の式を書く） */
const TEMPLATE_ITEM_ROWS = Array.from({length: 20}, (_, i) => 23 + i);
/** 列の数（A〜K。K は備考） */
export const LAST_COL = 11;
/** 1ページ目の終わり（原本の印刷の範囲 A1:K62） */
export const PAGE1_LAST = 62;
/**
 * 2ページ目からに写す、1ページ目の頭の行（題名・見積番号・見積日）と明細の見出しの行。
 * 宛名（6〜7行目）は1ページ目だけ（ユーザーの指示「御中と書いてある部分が1枚目と2枚目に一緒に載っていますが、これも1枚目だけで大丈夫」2026-12-08。前は 1〜7行目を写していた）
 */
const HEAD_ROWS = [1, 2, 3, 4, 5];
/** 見積日と明細の見出しの間にあける1行（原本の7行目と同じ高さの空の行。宛名をやめたあと、見積日の下の線と表の上の線がくっつかないように） */
const HEAD_GAP_ROW = 7;
/** 2ページ目からの頭の行の数（写す行＋あける1行） */
const CONT_HEAD = HEAD_ROWS.length + 1;
const ITEM_HEAD_ROW = 22;
/** 2ページ目からの明細の行の数（1ページ目と同じ高さに入るだけ。宛名のあったころの数のまま＝いっぱいのページは前と同じ所で次のページへ） */
export const CONT_ROWS = 41;
/**
 * 最後のページ（2ページ目から）で、書いた最後の行の下に見せる空の行の数（ユーザーの指示「2枚目に至った場合には、必要な分、プラス2、3行ぐらい余裕を持たせてもいい。
 * それ以外の下の部分は不要」2026-12-08）。いちばん下の1行はページの最後の行（原本の太い罫線の行）
 */
export const CONT_SPARE_ROWS = 3;
/** 販売見積書のページの数の上限（ユーザーの指示「ページは3ページまでいけるようにする」2026-10-25）。ほかのアプリは EstimateDoc.maxPages */
export const MAX_PAGES = 3;
/** 商品と商品の間の空けた行の数（3商品まで） */
export const ITEM_GAP = 1;
/** 商品の間をあけない商品の数（4商品から） */
export const COMPACT_FROM = 4;
/** 商品と商品の間にあける行の数（3商品までは ITEM_GAP、4商品からは 0） */
export const itemGap = (count: number) => (count >= COMPACT_FROM ? 0 : ITEM_GAP);
/** n 行のページに入る、品名が3行の商品の数（商品と商品の間に gap 行あける。ページの最後の商品の下はあけなくてよい） */
const fullItemsIn = (n: number, gap: number) => Math.floor((n + gap) / (3 + gap));
/** 見積書に入る商品の数（品名が3行の商品で：1ページ目 6＋つづき 13×(ページ−1)） */
export const estimateCapacity = (maxPages = MAX_PAGES) => fullItemsIn(ESTIMATE_ROWS.length, 0) + fullItemsIn(CONT_ROWS, 0) * (maxPages - 1);

/** n ページ目（2〜）の行：上の行・見出しの行・明細の行 */
export function contBlock(page: number): {top: number; head: number; rows: number[]} {
  const top = PAGE1_LAST + 1 + (page - 2) * (CONT_HEAD + 1 + CONT_ROWS);
  const head = top + CONT_HEAD;
  return {top, head, rows: Array.from({length: CONT_ROWS}, (_, i) => head + 1 + i)};
}
/** 商品の行（前から：1ページ目の20行 → 2ページ目 → …） */
export function itemRows(pages: number): number[] {
  const rows = [...ESTIMATE_ROWS];
  for (let p = 2; p <= pages; p++) rows.push(...contBlock(p).rows);
  return rows;
}
/** 1ページ目の明細の欄の商品の行（初めから3商品×（3行＋あける1行）＝12行） */
export const MIN_ITEM_ROWS = 3 * (3 + ITEM_GAP);
/** 受領委任払いの介護保険の内訳の行 */
const FULL_BELOW = 4;
/** 1ページ目に見せる明細の行の数の下限（3商品分＋受領委任払いの内訳＋あける1行＝17行） */
export const MIN_SHOWN_ROWS = MIN_ITEM_ROWS + FULL_BELOW + 1;
/** 1ページ目に見せる明細の行の数（使った行の次の1行まで。17〜20行） */
export function shownRowsOnPage1(lay: EstimateLayout, belowLines: number): number {
  if (lay.pages > 1) return ESTIMATE_ROWS.length;
  const used = lay.below >= 0 ? lay.below + belowLines : lay.areaEnd + 1;
  return Math.min(ESTIMATE_ROWS.length, Math.max(MIN_SHOWN_ROWS, used + 1));
}
/** ページの明細の行の数・そのページの初めの行（itemRows の番号） */
const pageRows = (p: number) => (p === 1 ? ESTIMATE_ROWS.length : CONT_ROWS);
const pageStart = (p: number) => (p === 1 ? 0 : ESTIMATE_ROWS.length + (p - 2) * CONT_ROWS);
/** 明細の行（itemRows の番号）のページ */
const pageOf = (i: number) => (i < ESTIMATE_ROWS.length ? 1 : 2 + Math.floor((i - ESTIMATE_ROWS.length) / CONT_ROWS));
/** 明細の行（itemRows の番号）がそのページの最後の行か（原本の太い罫線があるので、商品の区切りの線は引かない） */
const pageEnd = (i: number) => i === pageStart(pageOf(i)) + pageRows(pageOf(i)) - 1;

/** 明細の割り付け：商品ごとの行（初めの行と行の数）・商品の欄の最後の行（この下に実線）・下の行（介護保険の内訳など）の初めの行（-1 は出さない・入らない）・ページの数 */
export type EstimateLayout = {items: {start: number; rows: number}[]; areaEnd: number; below: number; pages: number; gap: number};

/**
 * 明細の行の割り付け（estimateBook.ts の estimateLayout の説明のとおり）。entries は商品ごとの品名の行の数と、見出しの行か（keep：次の商品と同じページに置き、
 * 下をあけない）。below は明細の下に書く行の数。maxPages に入らない商品は items に入れない
 */
export function layoutEntries(entries: {rows: number; keep?: boolean}[], below: number, maxPages = MAX_PAGES): EstimateLayout {
  const items: {start: number; rows: number}[] = [];
  const gap = itemGap(entries.filter((e) => !e.keep).length);
  let page = 1;
  let at = 0; // そのページの中の行
  for (const [n, e] of entries.entries()) {
    const k = e.rows;
    const next = entries[n + 1];
    const need = e.keep && next ? k + next.rows : k;
    if (at + need > pageRows(page)) {
      if (page === maxPages) break;
      page++;
      at = 0;
    }
    items.push({start: pageStart(page) + at, rows: k});
    at = Math.min(pageRows(page), at + k + (e.keep ? 0 : gap));
  }
  // 最後の商品の下（下の行との間）は1行あける（ページの最後ではあけない）
  const last = items.at(-1);
  if (last) at = Math.min(pageRows(page), last.start - pageStart(page) + last.rows + ITEM_GAP);
  if (page === 1) at = Math.max(at, MIN_ITEM_ROWS);
  const areaEnd = pageStart(page) + at - 1;
  let start = -1;
  if (below > 0 && items.length) {
    if (at + below <= pageRows(page)) start = pageStart(page) + at;
    else if (page < maxPages) {
      page++;
      start = pageStart(page);
    }
  }
  return {items, areaEnd, below: start, pages: page, gap};
}

/** 税率（原本の税率の欄の一覧＝A53〜A57 と同じ分け方） */
export type EstimateRate = '10%' | '8%' | '軽減税率8%' | '非課税' | '不課税';
/** 税率の欄の値（原本の下の合計の欄が、この値で税率ごとに分ける。A53〜A57 と同じ値） */
const RATE_CELL: Record<EstimateRate, CellValue> = {'10%': 0.1, '8%': 0.08, '軽減税率8%': '軽減税率8%', 非課税: '非課税', 不課税: '不課税'};
const RATE_NUM: Record<EstimateRate, number> = {'10%': 0.1, '8%': 0.08, '軽減税率8%': 0.08, 非課税: 0, 不課税: 0};

/** 明細の1つ（品名の行・数量・単位・単価・税率・備考） */
export type EstimateItem = {
  /** 品名の行（1行以上。メーカー名／商品名／【品番】など） */
  lines: string[];
  /** 数量（なければ空欄） */
  qty?: number | null;
  /** 単位 */
  unit?: string;
  /** 単価（税抜。included のときは税込）。0・なしは空欄 */
  price?: number | null;
  /** 税率（なければ 10%） */
  rate?: EstimateRate;
  /** 備考（K の欄） */
  note?: string;
  /** 金額の答え（なければ 数量×単価） */
  amount?: number;
  /** その行の消費税の答え（なければ 金額×税率を doc.tax の決まりで丸める。included のときは 金額 − 金額÷(1＋税率) を四捨五入） */
  tax?: number;
  /** 単価・金額が税込（見積・提案書作成の「税込」の行）。合計・消費税の欄は式でなく答えを書く */
  included?: boolean;
  /** 見出しの行（カテゴリの名前など）：数量・単価・税率を書かない。次の商品と同じページに置き、下に区切りの線を引かない */
  heading?: boolean;
  /** 赤字の行（見積・提案書作成の「赤字」。値引きなど） */
  red?: boolean;
  /** マーカーの行（見積・提案書作成の「マーカー」。薄い黄色で塗る） */
  mark?: boolean;
};

/** 消費税の出し方：行ごとに切り捨て（販売見積書）・行ごとに四捨五入・税率ごとの合計で切り捨て（原本の式）・合計で四捨五入 */
export type EstimateTax = 'lineFloor' | 'lineRound' | 'totalFloor' | 'totalRound';

/** 会社の欄（所長印・担当印の枠の上） */
export type EstimateIssuer = {company?: string; office?: string; manager?: string; postal?: string; address?: string; tel?: string; fax?: string; regNo?: string; staff?: string};

/** 御見積書に書く中身 */
export type EstimateDoc = {
  /** 宛名（敬称なし）。空なら名前の所を空けておく */
  name: string;
  /** 敬称（様・御中。なければ 様） */
  honorific?: string;
  quoteNo: string;
  /** 見積日（YYYY-MM-DD。空なら空欄） */
  date: string;
  /** 件名（B14。なければ原本の空欄のまま） */
  subject?: string;
  /** お支払条件（B17。なければ原本の「ご相談のうえ」） */
  payment?: string;
  /** 見積有効期限（B18。なければ原本の「次回見積もり迄」） */
  validity?: string;
  issuer: EstimateIssuer;
  items: EstimateItem[];
  /** 明細の商品の下に書く行（介護保険の内訳など）と、赤字にする行（-1 はなし） */
  below?: {lines: string[]; red: number};
  /** 備考（御見積合計の右の5行） */
  notes: string[];
  /** 消費税の出し方（なければ行ごとに切り捨て） */
  tax?: EstimateTax;
  /** 金額を1円に四捨五入する（単価に小数のあるアプリ） */
  roundAmount?: boolean;
  /** ページの数の上限（なければ 3） */
  maxPages?: number;
  /**
   * 合計を出すか（false＝御見積合計と下の合計の表の数を空ける。明細の金額はそのまま）。チラシ作成（消耗品）の「合計金額を印刷する」・消耗品売上管理の「合計」・
   * 見積・提案書作成の「合計を表示」が初めは出さない／切りかえられるので（明細だけを渡す場面が多い）。なければ出す
   */
  showTotal?: boolean;
};

/** 備考の行（御見積合計の右の「備　　考」の下の5行。H〜K を1つにした欄） */
export const NOTE_ROWS = [47, 48, 49, 50, 51];
export const NOTE_COL = 'H';
/** 題（御　見　積　書）の文字の大きさ（pt） */
export const TITLE_PT = 26;
/** 宛名（A6）の字の大きさ（pt）。原本は 16pt */
export const NAME_PT = 20;

/** 宛名を1行で書くときの字の大きさの下限（pt）。これより小さくしないと入らない長い宛名は2行にする */
export const NAME_MIN_PT = 12;
/** 宛名を2行で書くときの字の大きさ（pt。6行目・7行目の高さ 15pt に1行ずつ入る大きさ）。長い行があるときは2行とも同じ大きさで小さくする（下限 NAME_TWO_MIN_PT） */
export const NAME_TWO_PT = 12;
export const NAME_TWO_MIN_PT = 8;
/** 宛名の欄（A〜E の5列）の字を書ける幅（pt）の、字の幅の見積もりにかける余裕（字体の置きかわる端末でも1行に入るように） */
const NAME_FIT = 0.95;
/** 法人の種類の語（宛名の頭。この語のあとの「…会」「…団」までが法人名） */
const NAME_HOUJIN = [
  '地方独立行政法人', '特定非営利活動法人', '独立行政法人', '社会福祉法人', '社会医療法人', '特定医療法人', '医療法人社団', '医療法人財団', '医療法人',
  '一般社団法人', '一般財団法人', '公益社団法人', '公益財団法人', 'NPO法人', 'ＮＰＯ法人', '学校法人', '宗教法人',
];
/**
 * 施設の種類の語のうち、名前の前に付くもの（「特別養護老人ホーム○○園」）。この語の前で分けてよい（前が法人名・会社名・ほかの施設名で終わっているときだけ）。
 * 名前の後ろに付く語（「○○病院」「○○クリニック」「○○薬局」）は入れない（「○○」と「クリニック」の間で分けてしまうので）。
 * 長い語から先に調べる（「特別養護老人ホーム」の中の「養護老人ホーム」では分けない）
 */
const NAME_FACILITY = [
  '介護付き有料老人ホーム', '介護付有料老人ホーム', '住宅型有料老人ホーム', 'サービス付き高齢者向け住宅', '地域密着型特別養護老人ホーム', '特別養護老人ホーム', '介護老人保健施設', '介護老人福祉施設',
  '養護老人ホーム', '軽費老人ホーム', '有料老人ホーム', '老人保健施設', '介護医療院', 'グループホーム', 'ケアハウス', '看護小規模多機能型居宅介護', '小規模多機能型居宅介護', '小規模多機能ホーム',
  'デイサービスセンター', 'デイケアセンター', 'デイサービス', 'デイケア', 'ショートステイ', '通所リハビリテーション', '訪問看護ステーション', 'ヘルパーステーション',
  '居宅介護支援事業所', '居宅介護支援センター', 'ケアプランセンター', '地域包括支援センター', '在宅介護支援センター', '障害者支援施設', '障がい者支援施設', '障害福祉サービス事業所',
].sort((a, b) => b.length - a.length);
/** 会社の中の大きな区切りの語（この語のあとで分けてよい。「…九州支社／福岡営業所…」「…福岡営業所／購買課」） */
const NAME_UNIT_END = ['事業本部', '事業部', '営業所', '支社', '支店', '本社', '本店', '本部'];
/** 会社の種類の語（名前のあとに付いているとき＝後株 は、この語のあとで分けてよい。「見本商事株式会社／見本センター…」。頭に付いているときは分けない） */
const NAME_COMPANY = ['株式会社', '有限会社', '合同会社', '合資会社', '合名会社'];
/** 施設の種類の語の前で分けてよい、前の部分の終わり方（法人名・会社名・自治体名） */
const NAME_UNIT_TAIL = /(?:会|団|法人|株式会社|有限会社|合同会社|組合|公社|[都道府県市区町村]|[都道府県市区町村]立)$/;

/** 1つの名前（空白なし）の、2行に分けてよい所（前から何字目のあとか）。語の途中は入れない */
function nameCuts(text: string): number[] {
  const cuts = new Set<number>();
  // 法人名の終わり（「社会福祉法人○○会」のあと）
  const h = NAME_HOUJIN.find((w) => text.startsWith(w));
  if (h) {
    const at = [...text].findIndex((ch, i) => i > h.length && (ch === '会' || ch === '団'));
    if (at > 0 && at + 1 < text.length) cuts.add(at + 1);
  }
  // 会社名のあと（後株）・会社の中の大きな区切りのあと
  for (const w of [...NAME_COMPANY, ...NAME_UNIT_END]) for (let at = text.indexOf(w); at >= 0; at = text.indexOf(w, at + 1)) if (at > 0 && at + w.length < text.length) cuts.add(at + w.length);
  // 施設の種類の語の前（前が法人名・会社名・ほかの施設名で終わっているときだけ）
  const taken: [number, number][] = []; // 見つけた語の範囲（中にある短い語では分けない）
  for (const w of NAME_FACILITY)
    for (let at = text.indexOf(w); at >= 0; at = text.indexOf(w, at + 1)) if (!taken.some(([a, b]) => at >= a && at < b)) taken.push([at, at + w.length]);
  for (const [at] of taken) {
    if (at === 0) continue;
    const before = text.slice(0, at);
    if (NAME_UNIT_TAIL.test(before) || cuts.has(at) || taken.some(([, b]) => b <= at)) cuts.add(at);
  }
  return [...cuts].sort((a, b) => a - b);
}

/**
 * 長い名前（法人名＋施設名など）を2行に分けるなら、どこで分けるか（自然な区切りのうち、2行の長さがいちばん近い所）。
 * 名前の中の空白があればそこ、なければ nameCuts（法人名のあと・支社などのあと・名前の前に付く施設の種類の語の前）。分けてよい所がなければ null。
 * 御見積書の部品を使うほかの帳票（提案書・価格改定のご案内）の宛名も、同じ決まりで分けられるように出している
 */
export function nameSplit(name: string): [string, string] | null {
  const text = name.trim();
  const cuts: [string, string][] = [];
  for (const m of text.matchAll(/[\s　]+/g)) if (m.index > 0 && m.index + m[0].length < text.length) cuts.push([text.slice(0, m.index), text.slice(m.index + m[0].length)]);
  if (!cuts.length) for (const at of nameCuts(text)) cuts.push([text.slice(0, at), text.slice(at)]);
  if (!cuts.length) return null;
  const size = ([a, b]: [string, string]) => Math.max(nameEm(a), nameEm(b));
  return cuts.reduce((x, c) => (size(c) < size(x) ? c : x));
}

/** 字の幅の見積もり（全角＝1、半角＝0.6。字の大きさの何倍か） */
const nameEm = (text: string) => [...text].reduce((n, ch) => n + (/[\u0020-\u007e\uff61-\uff9f]/.test(ch) ? 0.6 : 1), 0);

/**
 * 宛名の行（ユーザーの指示「施設名が長くなった場合・2行になった場合に、変な区切りで2行にしたりは絶対しない。施設名が長くなった場合のルールにする」2026-12-08）。決まり：
 * 1. 1行に入るなら1行（字は NAME_PT。入らなければ NAME_MIN_PT まで小さくして1行）。
 * 2. それでも入らない長い宛名は2行。分ける所は、(a) アプリが渡した行の区切り（宛先の1行目・2行目＝改行）、(b) 名前の中の空白、
 *    (c) 法人名のあと・会社の支社などのあと・名前の前に付く施設の種類の語の前（nameCuts） だけ。(a) があれば (a)、なければ (b)、なければ (c)。
 *    2行の長さがいちばん近くなる所で分ける。語の途中では分けない（分けてよい所がなければ、1行のまま字を小さくする）。
 * 3. 敬称（御中・様）は最後の行の終わり。敬称だけの行は作らない。
 * 4. どの行も折り返さない（Excel でも「縮小して全体を表示」で、1行は1行のまま小さくなる）。
 * 5. 2行のときは2行とも同じ大きさ（NAME_TWO_PT。長いほうの行が入らなければ、2行いっしょに小さくする）。
 * widthPt は宛名の欄の幅（pt）。答えは行（頭に全角のすき間）と、字の大きさ（1行なら NAME_PT、2行ならその大きさ）
 */
export function nameLines(name: string, honorific: string, widthPt: number): {lines: string[]; pt: number} {
  const parts = name.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  const one = `　${parts.join('　') || '　'.repeat(8)}　${honorific}`;
  const fits = (text: string, pt: number) => nameEm(text) * pt <= widthPt * NAME_FIT;
  if (!parts.length || fits(one, NAME_MIN_PT)) return {lines: [one], pt: NAME_PT};
  // 分けてよい所（前の行・後ろの行の組）
  const cuts: [string, string][] = [];
  if (parts.length > 1) for (let k = 1; k < parts.length; k++) cuts.push([parts.slice(0, k).join('　'), parts.slice(k).join('　')]);
  else {
    const text = parts[0];
    for (const m of text.matchAll(/[\s　]+/g)) if (m.index > 0 && m.index + m[0].length < text.length) cuts.push([text.slice(0, m.index), text.slice(m.index + m[0].length)]);
    if (!cuts.length) for (const at of nameCuts(text)) cuts.push([text.slice(0, at), text.slice(at)]);
  }
  if (!cuts.length) return {lines: [one], pt: NAME_PT};
  const size = ([a, b]: [string, string]) => Math.max(nameEm(`　${a}`), nameEm(`　${b}　${honorific}`));
  const best = cuts.reduce((x, c) => (size(c) < size(x) ? c : x));
  // 2行とも同じ大きさ（長いほうの行が入る大きさ。0.5pt きざみ）
  const pt = Math.max(NAME_TWO_MIN_PT, Math.min(NAME_TWO_PT, Math.floor(((widthPt * NAME_FIT) / size(best)) * 2) / 2));
  return {lines: [`　${best[0]}`, `　${best[1]}　${honorific}`], pt};
}

/** 見積書の明細の割り付け */
export const docLayout = (doc: EstimateDoc): EstimateLayout =>
  layoutEntries(
    doc.items.map((i) => ({rows: Math.max(1, i.lines.length), keep: i.heading})),
    doc.below?.lines.length ?? 0,
    doc.maxPages ?? MAX_PAGES,
  );

/** 金額の答え（数量×単価。なければ 0） */
export const itemAmount = (i: EstimateItem, round = false): number => {
  if (i.heading) return 0;
  if (i.amount !== undefined) return i.amount;
  const a = (i.qty ?? 0) * (i.price ?? 0);
  return round ? Math.round(a) : a;
};
/** 金額を決めて渡された行で、数量×単価（の丸め）と合わないもの（Excel では式でなく金額を書く） */
const amountFixed = (i: EstimateItem, round = false): boolean => {
  if (i.heading || i.amount === undefined) return false;
  const a = (i.qty ?? 0) * (i.price ?? 0);
  return Math.abs(i.amount - (round ? Math.round(a) : a)) > 1e-6;
};
/** 浮動小数のずれ（1234.4999999 など）を除いてから丸める */
const clean = (x: number) => Math.round(x * 1e6) / 1e6;
const roundBy = (floor: boolean, x: number) => (floor ? Math.floor(clean(x)) : Math.round(clean(x)));
/** 行の消費税の答え */
export function itemTax(i: EstimateItem, mode: EstimateTax = 'lineFloor', round = false): number {
  if (i.tax !== undefined) return i.tax;
  const r = RATE_NUM[i.rate ?? '10%'];
  const a = itemAmount(i, round);
  if (!r || !a) return 0;
  if (i.included) return a - Math.round(clean(a / (1 + r)));
  return roundBy(mode === 'lineFloor' || mode === 'totalFloor', a * r);
}

/** 合計の答え（税率ごとの金額（税抜）・消費税・御見積合計）。見積書の下の表と同じ計算 */
export function docTotals(doc: EstimateDoc): {byRate: Record<'0.1' | '0.08' | '軽減税率8%' | '非課税' | '不課税', number>; tax: {'0.1': number; '0.08': number; '軽減税率8%': number}; subtotal: number; taxTotal: number; total: number} {
  const mode = doc.tax ?? 'lineFloor';
  const line = mode === 'lineFloor' || mode === 'lineRound';
  const floor = mode === 'lineFloor' || mode === 'totalFloor';
  const lay = docLayout(doc);
  const byRate = {'0.1': 0, '0.08': 0, '軽減税率8%': 0, 非課税: 0, 不課税: 0};
  const taxOf = {'0.1': 0, '0.08': 0, '軽減税率8%': 0};
  const fixed = doc.items.some((i) => i.included);
  lay.items.forEach((_, k) => {
    const i = doc.items[k];
    if (i.heading) return;
    const key = String(RATE_CELL[i.rate ?? '10%']) as keyof typeof byRate;
    const a = itemAmount(i, doc.roundAmount);
    const t = itemTax(i, mode, doc.roundAmount);
    byRate[key] += i.included ? a - t : a;
    if (key in taxOf && (line || fixed)) taxOf[key as keyof typeof taxOf] += t;
  });
  if (!line && !fixed) {
    taxOf['0.1'] = roundBy(floor, byRate['0.1'] * 0.1);
    taxOf['0.08'] = roundBy(floor, byRate['0.08'] * 0.08);
    taxOf['軽減税率8%'] = roundBy(floor, byRate['軽減税率8%'] * 0.08);
  }
  const subtotal = byRate['0.1'] + byRate['0.08'] + byRate['軽減税率8%'] + byRate['非課税'] + byRate['不課税'];
  const taxTotal = taxOf['0.1'] + taxOf['0.08'] + taxOf['軽減税率8%'];
  return {byRate, tax: taxOf, subtotal, taxTotal, total: subtotal + taxTotal};
}

/** 式の欄の保存しておく答え（式はそのまま。答えの文字は t="str"） */
function setCached(xml: string, ref: string, value: CellValue): string {
  const m = cellRe(ref).exec(xml);
  if (!m || !/<f\b/.test(m[2] ?? '')) return xml;
  const f = /<f\b[^>]*>[\s\S]*?<\/f>|<f\b[^>]*\/>/.exec(m[2] ?? '')?.[0] ?? '';
  const attrs = m[1].replace(/\st="[^"]*"/, '');
  const cell = typeof value === 'number' ? `<c r="${ref}"${attrs}>${f}<v>${value}</v></c>` : `<c r="${ref}"${attrs} t="str">${f}<v>${esc(value)}</v></c>`;
  return xml.slice(0, m.index) + cell + xml.slice(m.index + m[0].length);
}

/** 式の欄にする（原本で式のない明細の行の金額の欄。書式は今の欄のまま、なければ style） */
function setFormula(xml: string, ref: string, formula: string, value: CellValue, style: string | undefined): string {
  if (!cellRe(ref).test(xml)) xml = setCell(xml, ref, '', style);
  const m = cellRe(ref).exec(xml)!;
  const s = /\ss="\d+"/.exec(m[1])?.[0] ?? (style !== undefined ? ` s="${style}"` : '');
  const v = typeof value === 'number' ? `<v>${value}</v>` : `<v>${esc(value)}</v>`;
  const cell = `<c r="${ref}"${s}${typeof value === 'number' ? '' : ' t="str"'}><f>${esc(formula)}</f>${v}</c>`;
  return xml.slice(0, m.index) + cell + xml.slice(m.index + m[0].length);
}

/** 原本（開いたもの）の写しに見積書の中身を書く（files をそのまま書きかえる） */
export function fillEstimateDocFiles(files: Files, doc: EstimateDoc): void {
  const path = sheetPath(files, ESTIMATE_SHEET);
  let xml = strFromU8(files[path]);
  const tpl = xml; // 書く前の原本のシート（2ページ目からの行の書式の元）
  const put = (ref: string, v: CellValue) => {
    xml = setCell(xml, ref, v);
  };
  // 宛名は左に詰めず、全角のすき間1つあける。名前が空なら名前の所は空けておく（手で書けるように）。長い宛名の決まりは nameLines
  const nameLay = sheetLayout(xml);
  const nameW = ([1, 2, 3, 4, 5].reduce((n, c) => n + nameLay.colW(c), 0) * 72) / 96 - 4;
  const nm = nameLines(doc.name, doc.honorific ?? '様', nameW);
  const nameStyle = numOf(attrOf(cellRe('A6').exec(xml)?.[1] ?? '', 's'), 0);
  put('A6', nm.lines[0]);
  if (nm.lines.length === 1) {
    // 宛名の字は原本（16pt）より2段大きく（長い名前は原本どおり縮めて入れる）。宛名は1ページ目だけ
    xml = setStyle(xml, 'A6', String(sizeStyle(files, nameStyle, NAME_PT)));
  } else {
    // 2行：6行目と7行目に1行ずつ（結合 A6:E7 を A6:E6・A7:E7 に分ける）。折り返しにはしない（Excel が字体のちがいで変な所で折り返さないように、
    // どちらの行も「縮小して全体を表示」の1行）。7行目は原本の下線（下の罫線）を残す
    const two = sizeStyle(files, nameStyle, nm.pt);
    xml = setStyle(xml, 'A6', String(two));
    xml = setCell(xml, 'A7', nm.lines[1], String(edgeStyle(files, two, {bottom: 'thin'})));
    if (xml.includes('<mergeCell ref="A6:E7"/>')) {
      xml = xml.replace('<mergeCell ref="A6:E7"/>', '<mergeCell ref="A6:E6"/><mergeCell ref="A7:E7"/>');
      xml = xml.replace(/<mergeCells count="(\d+)">/, (_, n: string) => `<mergeCells count="${Number(n) + 1}">`);
    }
  }
  put('I4', `№　${doc.quoteNo.trim()}`);
  // 見積日が空なら空欄に（原本に残っていた日付を出さない）
  put('I5', excelDate(doc.date) || '');
  // 会社の欄（原本の I〜K の結合。長いときは縮めて入れる）。空の欄は原本の値のまま
  const is = doc.issuer;
  const v = (x: string | undefined) => (x ?? '').trim();
  if (v(is.company)) put('I8', v(is.company));
  if (v(is.office)) put('I9', [v(is.office), v(is.manager) && `所長　${v(is.manager)}`].filter(Boolean).join('　'));
  if (v(is.postal)) put('I11', `〒${v(is.postal)}`);
  if (v(is.address)) put('I12', v(is.address));
  if (v(is.tel)) put('I13', `TEL：${v(is.tel)}`);
  if (v(is.fax)) put('I14', `FAX：${v(is.fax)}`);
  if (v(is.regNo)) put('I15', `登録番号：${v(is.regNo)}`);
  put('I16', v(is.staff) ? `担当：${v(is.staff)}` : '');
  if (doc.subject !== undefined) put('B14', doc.subject);
  if (doc.payment !== undefined) put('B17', doc.payment);
  if (doc.validity !== undefined) put('B18', doc.validity);
  // 明細の品名の欄の書式は、どの行も1行目と同じにする（いちばん下の行は下の罫線がちがうのでそのまま）
  for (const c of ['A', 'B', 'C', 'D', 'E']) {
    const st = /\ss="(\d+)"/.exec(cellRe(`${c}${ESTIMATE_ROWS[0]}`).exec(xml)?.[1] ?? '')?.[1];
    if (st) for (const r of ESTIMATE_ROWS.slice(1, -1)) xml = setStyle(xml, `${c}${r}`, st);
  }
  // 2ページ目から（明細のつづき）を足す（1ページ目の頭の行は、番号・日付を書いたあとの写し）
  const lay = docLayout(doc);
  const pages = lay.pages;
  const below = doc.below ?? {lines: [], red: -1};
  if (pages > 1) xml = addContinuation(xml, tpl, pages);
  const rows = itemRows(pages);
  // 1ページ目の明細は、使った行の次の1行まで見せて、その下の行は隠す
  const shown = shownRowsOnPage1(lay, below.lines.length);
  for (const r of ESTIMATE_ROWS.slice(shown)) xml = hideRow(xml, r);
  // 最後のページ（2ページ目から）は、書いた行と、その下の空の行を CONT_SPARE_ROWS 行だけ見せて、残りの空の行は隠す
  // （ユーザーの指示「2枚目は必要な分だけ。プラス2、3行ぐらい余裕を持たせてもいい。それ以外の下の部分は不要」2026-12-08）。
  // 見せる最後の1行はページの最後の行（原本の太い罫線の行）にして、表の下の太い線は残す。行の高さ・列の幅は変えない（隠すだけ）。
  // 途中のページ（3ページのうちの2ページ目など）はいっぱいなので隠さない
  if (pages > 1) {
    const lastItem = lay.items.at(-1);
    const written = lay.below >= 0 ? lay.below + below.lines.length - 1 : lastItem ? lastItem.start + lastItem.rows - 1 : -1; // 書いた最後の行（itemRows の番号）
    const last = pageStart(pages) + CONT_ROWS - 1;
    for (let k = Math.max(written + CONT_SPARE_ROWS, pageStart(pages)); k < last; k++) xml = hideRow(xml, rows[k]);
    // つづきのページの表の下の太い線：原本は数量〜備考（F〜K）の下の線を次の行（43行目）の上の線で引いているので、
    // 写した最後の行には下の線がなかった。品名の欄（A〜E）と同じ太さの線を下に引く
    for (let p = 2; p <= pages; p++) {
      const r = contBlock(p).rows.at(-1)!;
      for (const c of ['F', 'G', 'H', 'I', 'J', 'K']) {
        const m = cellRe(`${c}${r}`).exec(xml);
        if (m) xml = setStyle(xml, `${c}${r}`, String(edgeStyle(files, numOf(attrOf(m[1], 's'), 0), {bottom: 'medium'})));
      }
      // つづきのページの表の上の太い線：原本は見出しの品名〜単価（A〜H）の上の線を、上の行（21行目の御見積合計の枠）の下の線で引いているので、
      // 写した見出しには上の線がなかった（宛名を写していたころは宛名の下線で半分かくれていた）。金額〜備考（I〜K）と同じ太さの線を上に引く
      const h = contBlock(p).head;
      for (const c of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']) {
        const m = cellRe(`${c}${h}`).exec(xml);
        if (m) xml = setStyle(xml, `${c}${h}`, String(edgeStyle(files, numOf(attrOf(m[1], 's'), 0), {top: 'medium'})));
      }
    }
  }
  // 明細の金額の欄は、どの行もふつうの式にする（隠した行も）
  const amountStyle = /\ss="(\d+)"/.exec(cellRe('I26').exec(xml)?.[1] ?? '')?.[1];
  const amountF = (r: number) => (doc.roundAmount ? `IF(F${r}*H${r},ROUND(F${r}*H${r},0),"")` : `IF(F${r}*H${r},F${r}*H${r},"")`);
  for (const r of new Set([...TEMPLATE_ITEM_ROWS, ...rows])) xml = setFormula(xml, `I${r}`, amountF(r), '', amountStyle);
  // 明細：品名の行と、数量・単位・単価・金額・税率・備考は品名の1行目にそろえる
  lay.items.forEach((it, k) => {
    const i = doc.items[k];
    const r = rows[it.start];
    (i.lines.length ? i.lines : ['']).forEach((text, j) => put(`A${rows[it.start + j]}`, text));
    // 見出しの行は数量・単位・単価・税率・備考を空に（原本の23行目の税率には 10% が入っている）
    if (i.heading) {
      for (const c of ['F', 'G', 'H', 'J', 'K']) put(`${c}${r}`, '');
      return;
    }
    put(`F${r}`, i.qty === undefined || i.qty === null ? '' : i.qty);
    put(`G${r}`, i.unit ?? '');
    put(`H${r}`, i.price || '');
    put(`J${r}`, RATE_CELL[i.rate ?? '10%']);
    put(`K${r}`, i.note ?? '');
    const amount = itemAmount(i, doc.roundAmount);
    xml = setFormula(xml, `I${r}`, amountF(r), amount || '', amountStyle);
    // 金額を決めて渡された行（販売受注簿で打った合計金額など）で、数量×単価と合わないときは式でなく金額を書く。
    // 式のままだと Excel が開いたときに計算し直して、印刷・受注簿と金額がずれた（2026-12-03 のデバッグ）
    if (amountFixed(i, doc.roundAmount)) put(`I${r}`, amount);
    // 単価・金額に小数があるときは小数2けたまで出す（原本の #,##0 だと 99.5 が 100 に見えた）
    for (const [c, n] of [['H', i.price ?? 0], ['I', amount]] as [string, number][]) {
      if (Number.isInteger(Math.round(n * 1e6) / 1e6)) continue;
      const m = cellRe(`${c}${r}`).exec(xml);
      if (m) xml = setStyle(xml, `${c}${r}`, String(numFmtStyle(files, numOf(attrOf(m[1], 's'), 0), 4)));
    }
  });
  // 赤字の行・マーカーの行（品名のどの行も、A〜K の欄）
  lay.items.forEach((it, k) => {
    const i = doc.items[k];
    if (!i.red && !i.mark) return;
    for (let j = 0; j < it.rows; j++)
      for (const c of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K']) {
        const ref = `${c}${rows[it.start + j]}`;
        if (!cellRe(ref).test(xml)) xml = setCell(xml, ref, '');
        let st = numOf(attrOf(cellRe(ref).exec(xml)![1], 's'), 0);
        if (i.red) st = colorStyle(files, st, 'FFFF0000');
        if (i.mark) st = fillStyle(files, st, 'FFFFF59D');
        xml = setStyle(xml, ref, String(st));
      }
  });
  // 商品の区切りは実線（1つの商品の中の行の間・商品とあけた行の間は原本の細い点線のまま。ページの最後の行は原本の太い線のまま）。
  // 商品の欄の終わり（下の行との境）も実線。見出しの行の下は引かない
  const frameEnd = (it: {start: number; rows: number}, k: number) => {
    const gap = it.start + it.rows - 1 + (k === lay.items.length - 1 ? ITEM_GAP : lay.gap);
    return pageOf(gap) === pageOf(it.start) ? gap : it.start + it.rows - 1;
  };
  const ends = lay.items.flatMap((it, k) => (doc.items[k].heading ? [] : [frameEnd(it, k)]));
  const cut = new Set([...ends, lay.areaEnd].filter((k) => k >= 0 && k < rows.length && !pageEnd(k)));
  for (const k of cut) {
    for (const c of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K']) {
      for (const [ref, edges] of [
        [`${c}${rows[k]}`, {bottom: 'thin'}],
        [`${c}${rows[k + 1]}`, {top: 'thin'}],
      ] as [string, {top?: string; bottom?: string}][]) {
        const m = cellRe(ref).exec(xml);
        if (m) xml = setStyle(xml, ref, String(edgeStyle(files, numOf(attrOf(m[1], 's'), 0), edges)));
      }
    }
  }
  // 商品の欄のすぐ下から下の行（介護保険の内訳など）を1行ずつ。red の行は赤字。品名の欄に文で（合計には入らない）
  const self = lay.below;
  if (self >= 0)
    below.lines.forEach((text, k) => {
      const ref = `A${rows[self + k]}`;
      put(ref, text);
      if (k === below.red) xml = setStyle(xml, ref, String(colorStyle(files, numOf(attrOf(cellRe(ref).exec(xml)?.[1] ?? '', 's'), 0), 'FFFF0000')));
    });
  // 備考
  NOTE_ROWS.forEach((r, k) => put(`${NOTE_COL}${r}`, doc.notes[k] ?? ''));
  // 2ページ目からの明細も足す（税率ごとの合計の式）
  if (pages > 1) {
    for (const ref of ['C47', 'C48', 'C49', 'C50', 'C51']) {
      const m = cellRe(ref).exec(xml);
      const f = /<f>([^<]*)<\/f>/.exec(m?.[2] ?? '')?.[1];
      if (!m || !f) continue;
      const crit = /SUMIF\(\$J\$23:\$J\$42,([A-Z]+\d+),/.exec(f)?.[1];
      if (!crit) continue;
      const more = Array.from({length: pages - 1}, (_, i) => contBlock(i + 2).rows).map((rs) => `+SUMIF($J$${rs[0]}:$J$${rs.at(-1)},${crit},$I$${rs[0]}:$I$${rs.at(-1)})`);
      xml = xml.slice(0, m.index) + m[0].replace(`<f>${f}</f>`, `<f>${f}${esc(more.join(''))}</f>`) + xml.slice(m.index + m[0].length);
    }
  }
  // 消費税：行ごと（lineFloor・lineRound）は、行ごとの 数量×単価×税率 の切り捨て（四捨五入）の合計の式（金額の欄は空の行が "" なので、数量・単価の欄でかける）。
  // 合計で四捨五入（totalRound）は原本の ROUNDDOWN を ROUND に。合計で切り捨て（totalFloor）は原本の式のまま
  const mode = doc.tax ?? 'lineFloor';
  const blocks: [number, number][] = [
    [ESTIMATE_ROWS[0], ESTIMATE_ROWS[ESTIMATE_ROWS.length - 1]],
    ...Array.from({length: pages - 1}, (_, i): [number, number] => {
      const rs = contBlock(i + 2).rows;
      return [rs[0], rs[rs.length - 1]];
    }),
  ];
  const fn = mode === 'lineFloor' ? 'ROUNDDOWN' : 'ROUND';
  const lineTax = (crit: string, rate: string) => blocks.map(([a, b]) => `SUMPRODUCT(($J$${a}:$J$${b}=${crit})*${fn}($F$${a}:$F$${b}*$H$${a}:$H$${b}*${rate},0))`).join('+');
  const tot = docTotals(doc);
  const has8 = lay.items.some((_, k) => !doc.items[k].heading && doc.items[k].rate === '8%');
  // 行の金額・消費税を決めて渡された行があるときは、行ごとの消費税は式（数量×単価×税率）で出せないので答えを書く
  const taxFixed = lay.items.some((_, k) => {
    const i = doc.items[k];
    return !i.heading && (amountFixed(i, doc.roundAmount) || (i.tax !== undefined && i.tax !== itemTax({...i, tax: undefined, amount: undefined}, mode, doc.roundAmount)));
  });
  if ((mode === 'lineFloor' || mode === 'lineRound') && taxFixed) {
    put('E47', tot.tax['0.1']);
    if (has8) put('E48', tot.tax['0.08']);
    put('E49', tot.tax['軽減税率8%']);
  } else if (mode === 'lineFloor' || mode === 'lineRound') {
    xml = setFormula(xml, 'E47', lineTax('$A$53', '0.1'), tot.tax['0.1'], undefined);
    if (has8) xml = setFormula(xml, 'E48', lineTax('$A$54', '0.08'), tot.tax['0.08'], undefined);
    xml = setFormula(xml, 'E49', lineTax('$A$55', '0.08'), tot.tax['軽減税率8%'], undefined);
  } else if (mode === 'totalRound') {
    xml = setFormula(xml, 'E47', 'ROUND(C47*0.1,0)', tot.tax['0.1'], undefined);
    xml = setFormula(xml, 'E48', 'ROUND(C48*0.08,0)', tot.tax['0.08'], undefined);
    xml = setFormula(xml, 'E49', 'ROUND(C49*0.08,0)', tot.tax['軽減税率8%'], undefined);
  }
  // 式の答え（税率ごとの合計・消費税・御見積合計）
  const answers: [string, number][] = [
    ['C47', tot.byRate['0.1']],
    ['C48', tot.byRate['0.08']],
    ['C49', tot.byRate['軽減税率8%']],
    ['C50', tot.byRate['非課税']],
    ['C51', tot.byRate['不課税']],
    ['E47', tot.tax['0.1']],
    ['E48', tot.tax['0.08']],
    ['E49', tot.tax['軽減税率8%']],
    ['C46', tot.subtotal],
    ['E46', tot.taxTotal],
  ];
  // 税込の行（金額の欄が税込）があるときは、合計の表は式でなく答えを書く（税込の金額は税率ごとの SUMIF では税抜に分けられないので）。見出しも「金額」に
  if (lay.items.some((_, k) => doc.items[k].included)) {
    for (const [ref, n] of answers) put(ref, n);
    const label = lay.items.every((_, k) => doc.items[k].heading || doc.items[k].included) ? '金額（税込）' : '金額';
    put('I22', label);
    for (let p = 2; p <= pages; p++) put(`I${contBlock(p).head}`, label); // 2ページ目からの明細の見出しも
  }
  for (const [ref, n] of [...answers, ['E21', tot.total] as [string, number]]) xml = setCached(xml, ref, n);
  // 合計を出さない：御見積合計と合計の表の数を空ける（式も消す。開いても数が出ないように）
  if (doc.showTotal === false) for (const ref of ['E21', 'C46', 'E46', 'C47', 'C48', 'C49', 'C50', 'C51', 'E47', 'E48', 'E49']) put(ref, '');
  files[path] = strToU8(xml);
  // 題の「御　見　積　書」は少し大きく（原本は 22pt。D1:I2 の結合に入る大きさ）
  sizeCell(files, ESTIMATE_SHEET, 'D1', TITLE_PT);
  // 2ページ目からの題も1ページ目と同じ大きさに（写した行は原本の 22pt のままで、1枚目と2枚目の字が違って見えた。ユーザーの指示「1枚目に合わせる」2026-12-08）
  for (let p = 2; p <= pages; p++) sizeCell(files, ESTIMATE_SHEET, `D${contBlock(p).top}`, TITLE_PT);
  if (pages > 1) setPrintArea(files, pages);
  dropCalcChain(files);
}

/** 行を隠す（<row> に hidden="1"） */
function hideRow(xml: string, r: number): string {
  return xml.replace(new RegExp(`<row r="${r}"(?=[\\s/>])([^>]*?)(/?)>`), (m, attrs: string, close: string) => (/\shidden="1"/.test(attrs) ? m : `<row r="${r}" hidden="1"${attrs}${close}>`));
}

/** 行の XML（自分で閉じている行も） */
const rowRe = (r: number) => new RegExp(`<row r="${r}"(?=[\\s/>])[^>]*?(?:/>|>[\\s\\S]*?</row>)`);

/** 行を写す（行の番号と、欄の番地の行の番号を替える） */
function copyRow(rowXml: string, from: number, to: number): string {
  return rowXml.replace(new RegExp(`(<row r=")${from}(")`), `$1${to}$2`).replace(new RegExp(`(<c r="[A-Z]+)${from}(")`, 'g'), `$1${to}$2`);
}

/** 原本の明細の1行（値・式なし。書式だけ）。品名の欄は1行目の書式、いちばん下の行は原本の42行目の書式（下の太い罫線） */
function blankItemRow(template: string, r: number, last: boolean): string {
  const src = last ? 42 : 24;
  const row = rowRe(src).exec(template)?.[0] ?? '';
  const head = /^<row\b[^>]*>/.exec(row)?.[0] ?? `<row r="${src}">`;
  const style = (c: string, rr: number) => /\ss="(\d+)"/.exec(cellRe(`${c}${rr}`).exec(template)?.[1] ?? '')?.[1];
  const cells = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'].map((c) => {
    // 品名の欄（A〜E）はいちばん下の行のほかは 23行目の書式、金額の欄（I）は 26行目（式のある行）の書式
    const s = style(c, !last && 'ABCDE'.includes(c) ? 23 : c === 'I' && !last ? 26 : src);
    return `<c r="${c}${r}"${s !== undefined ? ` s="${s}"` : ''}/>`;
  });
  return `${head.replace(new RegExp(`r="${src}"`), `r="${r}"`)}${cells.join('')}</row>`;
}

/** 2ページ目から（明細のつづき）を足す：頭の行（1〜5行目の写し。宛名は写さない）・あける1行・見出し（22行目の写し）・明細の行。結合・入力の規則・改ページ・印刷の倍率も */
function addContinuation(xml: string, tpl: string, pages: number): string {
  // 原本の63行目より下（空の行）は消す
  xml = xml.replace(/<row r="(\d+)"(?=[\s/>])[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g, (m, r: string) => (Number(r) > PAGE1_LAST ? '' : m));
  const merges: string[] = [];
  const valid: string[] = [];
  let add = '';
  for (let p = 2; p <= pages; p++) {
    const {top, head, rows} = contBlock(p);
    for (const [k, r] of HEAD_ROWS.entries()) {
      const row = rowRe(r).exec(xml)?.[0];
      if (row) add += copyRow(row, r, top + k);
    }
    // 見積日と見出しの間の空の行（原本の7行目の高さだけ写す。欄・罫線は写さない）
    const gapHead = /^<row\b[^>]*?(?=\/?>)/.exec(rowRe(HEAD_GAP_ROW).exec(tpl)?.[0] ?? '')?.[0] ?? `<row r="${HEAD_GAP_ROW}"`;
    add += `${gapHead.replace(new RegExp(`r="${HEAD_GAP_ROW}"`), `r="${top + HEAD_ROWS.length}"`)}/>`;
    add += copyRow(rowRe(ITEM_HEAD_ROW).exec(tpl)?.[0] ?? '', ITEM_HEAD_ROW, head);
    rows.forEach((r, i) => (add += blankItemRow(tpl, r, i === rows.length - 1)));
    merges.push(`D${top}:I${top + 1}`, `I${top + 3}:K${top + 3}`, `I${top + 4}:K${top + 4}`, `A${head}:E${head}`, ...rows.map((r) => `A${r}:E${r}`));
    valid.push(`J${rows[0]}:J${rows.at(-1)}`);
  }
  xml = xml.replace('</sheetData>', `${add}</sheetData>`);
  // ページの番号（1ページ目の左上と、つづきの左上）
  xml = setCell(xml, 'A4', `1／${pages}`);
  for (let p = 2; p <= pages; p++) xml = setCell(xml, `A${contBlock(p).top + 3}`, `${p}／${pages}（明細のつづき）`);
  // 結合・入力の規則（税率の一覧）・使っている範囲
  const all = [...xml.matchAll(/<mergeCell ref="[^"]+"\/>/g)].length + merges.length;
  xml = xml.replace(/<mergeCells count="\d+">/, `<mergeCells count="${all}">`).replace('</mergeCells>', `${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`);
  xml = xml.replace(/(<dataValidation\b[^>]*\ssqref=")J23:J42"/, `$1J23:J42 ${valid.join(' ')}"`);
  const last = contBlock(pages).rows.at(-1)!;
  xml = xml.replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:K${last}"/>`);
  // 印刷：手動の改ページ（1ページに収めるをやめる。Excel は「1ページに収める」だと手動の改ページを使わない）・1ページ目が1枚に入る倍率
  const breaks = Array.from({length: pages - 1}, (_, i) => (i === 0 ? PAGE1_LAST : contBlock(i + 1).rows.at(-1)!)); // 前のページの終わり
  xml = xml.replace(/<pageSetUpPr fitToPage="1"\/>/, '<pageSetUpPr fitToPage="0"/>');
  xml = xml.replace(/(<pageSetup\b[^>]*\sscale=")\d+"/, `$1${fitScale(tpl)}"`);
  xml = xml.replace(/(<pageSetup\b[^>]*\/>)/, `$1<rowBreaks count="${breaks.length}" manualBreakCount="${breaks.length}">${breaks.map((b) => `<brk id="${b}" max="16383" man="1"/>`).join('')}</rowBreaks>`);
  return xml;
}

/** 原本の1ページ目（1〜62行・A〜K列）が A4 縦の余白の内側に入る倍率（%。原本の「1ページに収める」と同じ大きさ） */
export function fitScale(tpl: string): number {
  const lay = sheetLayout(tpl);
  const m = /<pageMargins\b[^>]*>/.exec(tpl)?.[0] ?? '';
  const inch = (name: string, d: number) => numOf(attrOf(m, name), d) * 96;
  const pageW = (210 / 25.4) * 96 - inch('left', 0.7) - inch('right', 0.7);
  const pageH = (297 / 25.4) * 96 - inch('top', 0.75) - inch('bottom', 0.75);
  let w = 0;
  for (let c = 1; c <= LAST_COL; c++) w += lay.colW(c);
  let h = 0;
  for (let r = 1; r <= PAGE1_LAST; r++) h += lay.rowH(r);
  return Math.floor(Math.min(pageW / w, pageH / h) * 100);
}

/** 印刷の範囲を最後のページの下まで */
function setPrintArea(files: Files, pages: number) {
  const last = contBlock(pages).rows.at(-1)!;
  const wb = strFromU8(files['xl/workbook.xml']);
  files['xl/workbook.xml'] = strToU8(wb.replace(/(<definedName name="_xlnm\.Print_Area"[^>]*>[^<!]*!\$A\$1:\$K\$)\d+/, `$1${last}`));
}

/** 御見積書の Excel（.xlsx のバイト列） */
export function estimateDocXlsx(template: Files, doc: EstimateDoc): Uint8Array {
  const files: Files = {...template};
  fillEstimateDocFiles(files, doc);
  return finishWorkbook(files);
}

/** 御見積書のプレビュー（1ページずつ）。原本はそのまま（{...template} に書く）なので、打つたびに呼んでよい。links はプレビューを押すとその入れる所へ行く欄 */
export function estimateDocPreview<F extends string>(template: Files, doc: EstimateDoc, links: [F, string[]][] = []): PvPage<F>[] {
  const files: Files = {...template};
  fillEstimateDocFiles(files, doc);
  const pages = docLayout(doc).pages;
  const ranges: (Range | null)[] = [pages > 1 ? [1, 1, LAST_COL, PAGE1_LAST] : null];
  for (let p = 2; p <= pages; p++) ranges.push([1, contBlock(p).top, LAST_COL, contBlock(p).rows.at(-1)!]);
  return sheetPreviewPages(files, template, ESTIMATE_SHEET, links, ranges);
}

/** maxPages に入らない商品の数 */
export const docOverflow = (doc: EstimateDoc) => Math.max(0, doc.items.length - docLayout({...doc, below: undefined}).items.length);
