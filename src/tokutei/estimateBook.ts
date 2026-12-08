// 販売見積書：いただいた会社の見積書の原本（TSS の Excel。src/tokutei/print/mitsumori.xltx）に案件を書き込む
// （ユーザーの指示「見積書の原本はこのような形にする。プレビューを見ながら入力できるようにする」2026-10-23）。
// 書く欄：宛名（A6）・見積番号（I4）・見積日（I5）・会社の欄（I8〜I16。所長印・担当印の枠の上：会社名／営業所　所長／〒／住所／TEL／FAX／登録番号／担当。設定の営業所から）・件名（B14）・
// 明細（23〜42行：品名 A・数量 F・単位 G・単価（税抜）H・金額 I＝式・税率 J・備考 K＝算出根拠）・備考（御見積合計の右の H47〜H51：見積書の備考に足す文）。
// 原本は 2026-10-25 にユーザーの指示で直した（灰色→薄い水色・会社の欄を左寄せ・TEL と FAX を別の行に・担当・明細を16行に・税率の右に備考の列。
// docs/tokutei/edit-mitsumori-template.py）。2026-11-03 にユーザーの指示「消費税については、この部分では不要の為、代わりに備考欄にする（行数を増やす）」
// 「１商品目と２商品目の間には１行開ける。３商品までは一度に入力できるようにする」で、御見積合計の右の「※※消費税について※※」の枠を備考（5行）に、
// 下の備考（58〜62行）を隠し、明細を20行に戻した（docs/tokutei/edit-mitsumori-note.py）。
// 合計・税率ごとの内訳・消費税は原本の式のまま（開いたときに Excel が計算する）。画面のプレビュー・スマホのために、式の答えも同じ計算で入れておく。
// 原本は所長の印影の画像だけ消した（アプリは誰でも開けるページなので。印の枠は残す）
// 明細が20行に入らないときは3ページまで（ユーザーの指示「ページは3ページまでいけるようにする」2026-10-25）：原本の1ページ目（1〜62行）の下に、
// 2・3ページ目（明細のつづき）を足す。題名・見積番号・見積日（1〜5行目の写し。宛名は1ページ目だけ。2026-12-08）・明細の見出し（22行目の写し）と明細の行（CONT_ROWS 行）。
// 合計・消費税・備考は1ページ目のまま（式は2・3ページ目の明細も足す）。改ページは手動、印刷の大きさは1ページ目が1枚に入る倍率（原本は「1ページに収める」）。
// 原本に書く部品（割り付け・罫線・式・続きのページ）は estimateDoc.ts（ほかのアプリの御見積書と同じ部品。2026-12-02）。ここは案件（Sale）を見積書の中身（EstimateDoc）に写す所と、
// 販売見積書だけの決まり（品名の3行・介護保険の内訳・押せる欄・保存の名前）

import {itemNote, saleTotals} from './calc.ts';
import type {Totals} from './calc.ts';
import {isOitaSale, OFFICES, oitaIssuerSettings} from './defaults.ts';
import {contBlock, estimateCapacity, estimateDocPreview, estimateDocXlsx, fillEstimateDocFiles, itemRows, layoutEntries, NOTE_COL, NOTE_ROWS} from './estimateDoc.ts';
import type {EstimateDoc, EstimateLayout, EstimateRate} from './estimateDoc.ts';
import {customerName, withoutBlankItems} from './sales.ts';
import type {PvPage} from './shinseiPreview.ts';
import type {Sale, SaleItem, Settings, TaxType} from './types.ts';
import {yen} from './util.ts';
import type {Files} from './xlsxEdit.ts';

export {CONT_ROWS, COMPACT_FROM, contBlock, ESTIMATE_ROWS, ESTIMATE_SHEET, fitScale, ITEM_GAP, itemGap, itemRows, MAX_PAGES, MIN_ITEM_ROWS, MIN_SHOWN_ROWS, NAME_PT, shownRowsOnPage1, TITLE_PT} from './estimateDoc.ts';
export type {EstimateLayout} from './estimateDoc.ts';

/** 見積書に入る商品の数（品名が3行の商品で：1ページ目 6＋つづき 13×2。4商品からは商品の間をあけないので、その割り付けで数える。品名の行が少ない商品はもっと入る） */
export const ESTIMATE_CAPACITY = estimateCapacity();
/**
 * 明細の下に介護保険の内訳（利用者負担＝自己負担額を赤字）を出すか（「自己負担額を表示」。ユーザーの指示「自己負担額を表示のオンオフっていうチェック項目を入れ」2026-10-26。
 * 初めから出す。外すと false）
 */
export const showsSelfPay = (sale: Pick<Sale, 'showSelfPay' | 'items'>) => sale.showSelfPay !== false && sale.items.length > 0;

/**
 * 1つの商品の品名の行（ユーザーの指示「品名は3行で表示する。1行目：メーカー名、2行目：商品名（色まで）、3行目：【品番】品番。メーカー名や品番が空の商品は、
 * その行を詰めて表示する」2026-11-01）。メーカー名は枠や記号で囲まない。品番は末尾まで（欄に入らなければ字を小さくする＝原本の「縮小して全体を表示」）
 */
export function itemNameLines(i: Pick<SaleItem, 'maker' | 'name' | 'code'>): string[] {
  const lines = [i.maker.trim(), i.name.trim(), i.code.trim() ? `【品番】${i.code.trim()}` : ''].filter(Boolean);
  return lines.length ? lines : [''];
}

/**
 * 明細の行の割り付け（ユーザーの指示 2026-11-01「1商品の3行を1つの枠として扱う」（「商品と商品の間に空白の行は入れない」は 2026-11-03 に「１商品目と２商品目の間には１行開ける」に）
 * 「明細欄は、最初から3商品（3行×3商品＝9行分）が入る行数にする。介護保険の内訳…の行は、この9行とは別に確保する」「1〜3商品のときは、この行数のまま変えない」
 * 「4商品以上になって入りきらないときだけ、明細欄の行数を必要な分だけ増やす」「1枚に入りきらない場合は2ページ目に続け、2ページ目にも明細の見出し行を付ける」）：
 *   商品は前から置き、商品の下に1行あける（ITEM_GAP。ページの最後ではあけない）。4商品からは商品と商品の間はあけない（itemGap。最後の商品の下の1行はあける）。
 *   1つの商品の行はページをまたがない（入らなければ次のページの初めから）。
 *   1ページ目の商品の欄は少なくとも 12 行（3商品分）。
 *   介護保険の内訳（below 行）は商品の欄のすぐ下。そのページに入らなければ次のページの初めから。合計・消費税の表は1ページ目の下のまま（明細の欄の中で割り付けるので、ずれない）。
 * perItem は商品ごとの品名の行の数（itemNameLines の数）。3ページに入らない商品は items に入れない（estimateDoc.ts の layoutEntries）
 */
export const estimateLayout = (perItem: number[], below: number): EstimateLayout => layoutEntries(perItem.map((rows) => ({rows})), below);
/** 利用者負担の行（自己負担額。見積書では赤字。見積もりの画面の「自己負担額を表示」の横にも出す） */
export const userBurdenLine = (t: Pick<Totals, 'ratio' | 'userBurden'>) => `利用者負担（${t.ratio}割）　${yen(t.userBurden)}円`;
/**
 * 介護保険の内訳：明細の最後の商品の2行下から1行ずつ「介護保険（受領委任払い）」「介護保険の対象　○円」「利用者負担（1割）　○円」「保険者負担（9割）　○円」
 * （ユーザーの指示「備考欄に記載している部分を上にずらす」「行を変えて見やすくする」「この部分のみ記載する形で良い　利用者負担額の部分のみ赤字で記載する」2026-10-26。
 * 前は下の備考の欄に2行でまとめ、そのあと一度「自己負担額（1割負担）」〜「（3割負担）」の3行と「お支払いいただく金額」も書いていた）。
 * 生活保護の分（負担割合の分。「介護扶助」とは書かない）・限度額を超えた分はあるときだけ。償還払いは、いったん全額を払うことが大事なので「いったんお支払いいただく金額」と払い戻しの行も。介護保険の対象がなければ []
 */
export function insuranceLines(sale: Sale, t: Totals): string[] {
  if (t.covered <= 0) return [];
  // 負担割合を選んでいなければ、割合で決まる行（利用者負担・介護扶助・保険者負担・払い戻し）は出さない
  // （ユーザーの指示「（負担割合を選ぶまで自己負担額は）出さない」2026-10-27）
  const out = [`介護保険（${sale.payMethod}）`, `介護保険の対象　${yen(t.covered)}円`];
  if (t.ratioSet) {
    out.push(userBurdenLine(t));
    // 生活保護のときの負担割合の分は「生活保護（1割）」と書く（ユーザーの指示「生活保護のときは、介護扶助という文言は不要」、見積書からも「外します」2026-10-28）
    if (t.aid > 0) out.push(`生活保護（${t.ratio}割）　${yen(t.aid)}円`);
    out.push(`保険者負担（${10 - t.ratio}割）　${yen(t.insurerBurden)}円`);
  }
  if (t.excess > 0) out.push(`限度額を超えた分　${yen(t.excess)}円`);
  if (sale.payMethod === '償還払い') out.push(`いったんお支払いいただく金額　${yen(t.total)}円`, ...(t.ratioSet ? [`（あとで保険者から ${yen(t.insurerBurden)}円が払い戻されます）`] : []));
  return out;
}
/** 明細の商品の下に書く行（介護保険の内訳）と、赤字にする行（利用者負担）。出さない・商品がなければ [] */
export function belowItemLines(sale: Sale, s: Settings): {lines: string[]; red: number} {
  if (!showsSelfPay(sale)) return {lines: [], red: -1};
  const t = saleTotals(sale, s);
  const lines = insuranceLines(sale, t);
  return {lines, red: lines.indexOf(userBurdenLine(t))};
}
const belowCount = (sale: Sale, s: Settings) => belowItemLines(sale, s).lines.length;
/** 案件の明細の割り付け（estimateLayout） */
export const saleLayout = (sale: Sale, s: Settings): EstimateLayout => estimateLayout(sale.items.map((i) => itemNameLines(i).length), belowCount(sale, s));
/** 見積書の備考に書ける行の数（御見積合計の右の「備　　考」の下の5行。前は下の 60〜62行の3行。2026-11-03） */
export const ESTIMATE_NOTE_LINES = NOTE_ROWS.length;
/** 件名（原本は空欄） */
export const ESTIMATE_SUBJECT = '特定福祉用具の購入';

/** 見積書のプレビューで押すと案件の画面のその入れる所へ行く欄 */
export type EstimateField = 'customer' | 'quoteNo' | 'estimateDate' | 'staff' | 'items' | 'selfPay' | 'note';
export const ESTIMATE_LABEL: Record<EstimateField, string> = {
  customer: 'お客様名',
  quoteNo: '見積番号',
  estimateDate: '見積日',
  staff: '担当',
  items: '商品',
  selfPay: '自己負担額',
  note: '見積書の備考に足す文',
};
/** 押せる欄（明細は入っている行と、次に入る1行。自己負担額の行） */
const links = (sale: Sale, s: Settings): [EstimateField, string[]][] => {
  const lay = saleLayout(sale, s);
  const pages = lay.pages;
  const n = belowCount(sale, s);
  const rows = itemRows(pages);
  const tops = [1, ...Array.from({length: pages - 1}, (_, i) => contBlock(i + 2).top)];
  // 商品の行（品名の行のどれも）と、商品の欄の次の商品の行（あけた1行の下。押すと商品を足す所へ）
  const used = lay.items.flatMap((it) => Array.from({length: it.rows}, (_, j) => it.start + j));
  const last = lay.items.at(-1);
  const next = last ? last.start + last.rows + lay.gap : 0;
  const itemIdx = [...used, ...(next < rows.length && next <= lay.areaEnd ? [next] : [])];
  return [
    ['customer', ['A6']], // 宛名は1ページ目だけ
    ['quoteNo', tops.map((t) => `I${t + 3}`)],
    ['estimateDate', tops.map((t) => `I${t + 4}`)],
    ['staff', ['I16']],
    ['items', itemIdx.flatMap((k) => ['A', 'F', 'G', 'H', 'I', 'J', 'K'].map((c) => `${c}${rows[k]}`))],
    ['selfPay', lay.below >= 0 ? rows.slice(lay.below, lay.below + n).map((r) => `A${r}`) : []],
    ['note', NOTE_ROWS.map((r) => `${NOTE_COL}${r}`)],
  ];
};

/** 税率の欄の分け方（このアプリの 8% は軽減税率。原本の A53〜A57 の「軽減税率8%」） */
const RATE: Record<TaxType, EstimateRate> = {'10%': '10%', '8%': '軽減税率8%', 非課税: '非課税'};

/** 備考の行：見積書の備考に足す文（5行まで。介護保険の内訳は明細の下へ移した＝insuranceLines。2026-10-26） */
const noteLines = (sale: Pick<Sale, 'note'>) => sale.note.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
export const estimateNotes = (sale: Pick<Sale, 'note'>): string[] => noteLines(sale).slice(0, NOTE_ROWS.length);

/**
 * 案件を見積書の中身にする：宛名（「様」まで打っても「様様」にしない）・見積番号・見積日・会社の欄（設定の営業所。空の欄は defaults.ts の OFFICES の値、なければ原本の値。大分市の申請は
 * 大分の営業所。担当は大分市の申請では書かない）・件名・明細（何も入れていない商品の欄は書かない。品名は メーカー名／商品名／【品番】の行（itemNameLines）、数量・単位・単価・税率・
 * 備考＝算出根拠は品名の1行目。単価のない品目は単価を空に）・介護保険の内訳（明細の下。利用者負担は赤字）・備考（5行まで）。消費税は商品（行）ごとに切り捨てて足す
 * （calc.ts の lineOf・DESIGN.md 4.2。画面の合計・介護保険の対象・申請書の購入金額・販売受注簿と同じ。原本の式は税率ごとの合計に1回だけ切り捨てで、1円単位の単価の商品が
 * 2つ以上あると御見積合計だけ1円多くなった＝2026-11-08 のデバッグ）
 */
export function saleDoc(all: Sale, settings: Settings): EstimateDoc {
  const oita = isOitaSale(all);
  const s = oita ? oitaIssuerSettings(settings) : settings;
  const sale = withoutBlankItems(all);
  const t = saleTotals(sale, s);
  const office = OFFICES.find((o) => o.name === s.officeName.trim());
  const of = (v: string, d: string | undefined) => v.trim() || d || '';
  return {
    name: customerName(sale),
    honorific: '様',
    quoteNo: sale.quoteNo,
    date: sale.estimateDate,
    subject: ESTIMATE_SUBJECT,
    issuer: {
      company: s.company,
      office: s.officeName,
      manager: of(s.manager, office?.manager).replace(/\s+/, '　'),
      postal: of(s.postal, office?.postal),
      address: of(s.address, office?.address),
      tel: of(s.tel, office?.tel),
      fax: of(s.fax, office?.fax),
      regNo: s.regNo,
      staff: oita ? '' : sale.staff,
    },
    items: t.lines.map((l) => ({
      lines: itemNameLines(l.item),
      qty: Math.round(l.item.qty * 100) / 100,
      unit: l.item.unit || '個',
      price: l.unitPrice,
      rate: RATE[l.item.taxType],
      note: itemNote(l),
      amount: l.amount,
      tax: l.tax,
    })),
    below: belowItemLines(sale, s),
    notes: estimateNotes(sale),
    tax: 'lineFloor',
  };
}

/** 原本（開いたもの）の写しに案件を書く。書いたブック（files をそのまま書きかえる） */
export function fillEstimateFiles(files: Files, all: Sale, settings: Settings): void {
  fillEstimateDocFiles(files, saleDoc(all, settings));
}

/** 販売見積書の Excel（.xlsx のバイト列） */
export function fillEstimate(template: Files, sale: Sale, s: Settings): Uint8Array {
  return estimateDocXlsx(template, saleDoc(sale, s));
}

/** 販売見積書のプレビュー（1〜3枚）。原本はそのまま（{...template} に書く）なので、打つたびに呼んでよい */
export function estimatePreview(template: Files, all: Sale, s: Settings): PvPage<EstimateField>[] {
  const sale = withoutBlankItems(all); // 何も入れていない商品の欄は出さない（Excel と同じ）
  return estimateDocPreview(template, saleDoc(sale, s), links(sale, s));
}

/**
 * 保存する名前（ユーザーの指示「保存のときの名前は、〇〇様 販売見積書 とする」2026-10-26。前は「御見積書_〇〇様」）：「山田 花子様 販売見積書」。
 * 名前の中のすき間（全角・半角）は半角1つに。お客様名がなければ「販売見積書」。Excel は .xlsx を付け、印刷の PDF（PrintView の題名）も同じ名前
 */
export function estimateBaseName(sale: Pick<Sale, 'customer'>): string {
  const name = sale.customer.replace(/\s+/g, ' ').trim().replace(/\s*様$/, '').replace(/[\\/:*?"<>|]/g, '_');
  return name ? `${name}様 販売見積書` : '販売見積書';
}
export const estimateFileName = (sale: Pick<Sale, 'customer'>): string => `${estimateBaseName(sale)}.xlsx`;

/** 3ページの明細に入らない商品の数 */
export const estimateOverflow = (sale: Sale) => Math.max(0, sale.items.length - estimateLayout(sale.items.map((i) => itemNameLines(i).length), 0).items.length);
/** 介護保険の内訳（介護保険の対象・利用者負担・保険者負担の行）が3ページに入らないか。商品で3ページ目の最後まで埋まると、前は内訳が黙って消えた（2026-11-17 のコードの読み直し） */
export const estimateBelowLost = (all: Sale, s: Settings): boolean => {
  const sale = withoutBlankItems(all);
  return sale.items.length > 0 && belowCount(sale, s) > 0 && saleLayout(sale, s).below < 0;
};

/** 備考の3行に入らない行の数 */
export const estimateNoteOverflow = (sale: Pick<Sale, 'note'>) => Math.max(0, noteLines(sale).length - NOTE_ROWS.length);
