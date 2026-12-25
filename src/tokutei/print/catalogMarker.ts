// カタログの印刷の「🔲 枠で囲む」で、選んだ商品の品番と色（なければ大きさ・種類）の字に引く黄色のマーカーの位置
// （ユーザーの指示「枠が込みだけでなく、該当の商品とカラーの部分に黄色でマーカーをひく 間違うと大変なので、厳重に確認をおこなう」2026-12-25）。
// 決まり：カタログのページの文字（catalog/text.json）の中で、品番・色の名前と同じ字の所だけに引く。推し量って引かない。
//   品番：その商品の囲みの中の、同じ品番の字（表の行。表になければ写真・色見本の下。品番のない商品は注文番号 261-S0145 など）
//   色など：商品の一覧の名前（CatalogVariant.label）の言葉ごとに
//     ① 品番と同じ行の、同じ字。となりの行にもかかる大きさの字（まん中の行と同じ高さの「ジャスト8-12」）には引かない
//     ② ①に色がなければ、その品番の写真の下の色の名前 → 品番の右のいちばん近い同じ色の字 → 囲みの中に1か所だけの同じ色の字
//   1つに決まらない色には引かない（missing）。見積もりの商品名の色・大きさが品番と合わないとき（saleVariant の note）も引かず、画面で知らせる
// 全ページ・全品番の結果は test/tokutei/catalogMarker.test.ts と、ページの絵に重ねた目視で確かめた
import {codeKey} from '../catalog.ts';
import type {CatalogProduct, CatalogVariant, PageBox, PdfText} from '../catalogItems.ts';
import type {SaleItem} from '../types.ts';

export type VariantMark = {
  code: PageBox[];
  words: PageBox[];
  /** 引けなかった色（1つに決まらない・ページに字がない） */
  missing: string[];
};

const plain = (s: string) => s.normalize('NFKC').replace(/[～〜]/g, '~').replace(/\s+/g, '').replace(/[、,]$/, '');
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;

/** 色・柄の名前（大きさ・種類の言葉と分ける） */
const COLOR_WORD =
  /レッド|ブルー|グリーン|オレンジ|ブラウン|グレー|ホワイト|ピンク|ベージュ|アイボリー|ブラック|イエロー|ネイビー|パープル|ワイン|シルバー|ローズ|ラベンダー|ターコイズ|マゼンダ|バーガンディ|ボルドー|アンバー|オーク|クリアー|^ダーク$|ステンカラー|ブーケ|バーズアイ|カーボン|チェック|フローラル|ガーデン|すずらん|ツツジ|コスモス|かすみ草|千鳥|ひし柄|桜|花|木目|格子|柄|ストライプ|黒鳶|青墨|半透明|白×2|緑×2|^(?:NB|BK|BR|RE|JB|CL|B)$/;
export const isColorWord = (w: string) => COLOR_WORD.test(plain(w));

type Glyph = {c: string; x0: number; x1: number; y: number; h: number};
/** 1行のすき間の小さい字のつながり（字ごとの位置。半角は全角の半分の幅とみる） */
type Run = {g: Glyph[]; s: string; x0: number; x1: number; y: number; h: number};

const half = (c: string) => /[ -~｡-ﾟ]/.test(c);
function glyphs(t: PdfText): Glyph[] {
  const chars = [...t.s];
  const total = chars.reduce((n, c) => n + (half(c) ? 1 : 2), 0) || 1;
  let x = t.x;
  return chars.flatMap((c) => {
    const w = (t.w * (half(c) ? 1 : 2)) / total;
    const g = {c, x0: x, x1: x + w, y: t.y, h: t.h};
    x += w;
    return [...c.normalize('NFKC')].filter((k) => k.trim()).map((k) => ({...g, c: /[～〜]/.test(k) ? '~' : k}));
  });
}

/** ページの文字を、行ごとのつながりにする。gap：つなぐすき間（pt） */
function runsOf(items: PdfText[], gap: number): Run[] {
  const lines: PdfText[][] = [];
  for (const t of [...items].filter((x) => x.s.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const l = lines.find((o) => near(o[0].y, t.y, 1.6) && near(o[0].h, t.h, 1.2));
    if (l) l.push(t);
    else lines.push([t]);
  }
  const out: Run[] = [];
  for (const l of lines) {
    let cur: Glyph[] = [];
    const flush = () => {
      if (cur.length) out.push({g: cur, s: cur.map((g) => g.c).join(''), x0: cur[0].x0, x1: Math.max(...cur.map((g) => g.x1)), y: cur[0].y, h: Math.max(...cur.map((g) => g.h))});
      cur = [];
    };
    let end = -Infinity;
    for (const t of l.sort((a, b) => a.x - b.x)) {
      if (t.x - end > gap) flush();
      cur.push(...glyphs(t));
      end = Math.max(end, t.x + t.w);
    }
    flush();
  }
  return out;
}

const KANA = /[ァ-ヶー]/;
/** 字がひと続きか（すき間がなく同じ大きさ・同じ種類の字）。「ライトブルー」の中の「ブルー」・「536-4400」の中の「536-440」をとらないため */
function joined(a: Glyph | undefined, b: Glyph | undefined): boolean {
  if (!a || !b || b.x0 - a.x1 > 0.6 || !near(a.h, b.h, 0.3)) return false;
  if (KANA.test(a.c) && KANA.test(b.c)) return true;
  if (/[A-Za-z0-9-]/.test(a.c) && /[A-Za-z0-9-]/.test(b.c)) return true;
  return /[一-龠]/.test(a.c) && /[一-龠]/.test(b.c);
}
type Hit = {box: PageBox; x: number; y: number; h: number};
/** 色の字と、その字の上（左）にある同じ品番（写真・色見本の下の組） */
type ColorHit = {hits: Hit[]; head?: Hit};
const boxOf = (g: Glyph[]): PageBox => {
  const x = Math.min(...g.map((k) => k.x0));
  const y = Math.min(...g.map((k) => k.y - k.h * 0.82));
  return {x, y, w: Math.max(...g.map((k) => k.x1)) - x, h: Math.max(...g.map((k) => k.y + k.h * 0.1)) - y};
};
const hitOf = (g: Glyph[]): Hit => ({box: boxOf(g), x: g[0].x0, y: g[0].y, h: g[0].h});
function find(runs: Run[], word: string): Hit[] {
  const out: Hit[] = [];
  for (const r of runs)
    for (let i = r.s.indexOf(word); i >= 0; i = r.s.indexOf(word, i + 1))
      if (!joined(r.g[i - 1], r.g[i]) && !joined(r.g[i + word.length - 1], r.g[i + word.length])) out.push(hitOf(r.g.slice(i, i + word.length)));
  return out;
}
/** 2〜3行に折れた言葉（「ウォーム」の下の「グレー」、「ブリリアント」「レッド」「（メタリック）」、「EA4-」の下の「102」） */
function findFolded(runs: Run[], word: string, lines = 3): Hit[][] {
  const out: Hit[][] = [];
  // 言葉の残り rest の始まりを、上の字 above のすぐ下で探す（はじめは above なし＝どこでも）
  const step = (rest: string, above: Glyph[] | null, left: number): Hit[] | null => {
    for (const r of runs) {
      if (above && (r.y - above[0].y < 3 || r.y - above[0].y > 9 || !near(r.h, above[0].h, 0.6))) continue;
      for (let i = 0; i < r.s.length; i++) {
        if (above && !near(r.g[i].x0, above[0].x0, 5)) continue;
        if (joined(r.g[i - 1], r.g[i])) continue;
        if (r.s.startsWith(rest, i) && !joined(r.g[i + rest.length - 1], r.g[i + rest.length])) return [hitOf(r.g.slice(i, i + rest.length))];
        if (left <= 1) continue;
        for (let n = rest.length - 1; n >= 1; n--) {
          if (!r.s.startsWith(rest.slice(0, n), i) || joined(r.g[i + n - 1], r.g[i + n])) continue;
          const g = r.g.slice(i, i + n);
          const next = step(rest.slice(n), g, left - 1);
          if (next) return [hitOf(g), ...next];
        }
      }
    }
    return null;
  };
  for (const r of runs)
    for (let i = 0; i < r.s.length; i++)
      for (let n = Math.min(word.length - 1, r.s.length - i); n >= 1; n--) {
        if (!r.s.startsWith(word.slice(0, n), i) || joined(r.g[i - 1], r.g[i]) || joined(r.g[i + n - 1], r.g[i + n])) continue;
        const g = r.g.slice(i, i + n);
        const next = step(word.slice(n), g, lines - 1);
        if (next) {
          out.push([hitOf(g), ...next]);
          break;
        }
      }
  return out;
}

// カタログの字の大きさ：品番 6.7pt・表の色や大きさ 5.8pt・写真の横の字 5.3pt・注文番号 9.2pt。説明の文は 5.67pt と 7.09pt（色の名前が出てきても引かない）
const isRow = (h: Hit) => h.h >= 6.3 && h.h <= 6.95;
const isTitle = (h: Hit) => h.h >= 8.3;
const isTable = (h: Hit) => h.h >= 5.78 && h.h <= 6.95;
const isCaption = (h: Hit) => h.h >= 5.15 && h.h <= 5.45;

/** 商品の囲みの中の、1つの品番のマーカー。items はそのページの文字（loadCatalogItems） */
export function variantMark(items: PdfText[], p: CatalogProduct, v: CatalogVariant): VariantMark {
  const b = p.box;
  if (!b) return {code: [], words: [], missing: []};
  const inside = items.filter((t) => t.s.trim() && t.x + t.w / 2 >= b.x - 2 && t.x + t.w / 2 <= b.x + b.w + 2 && t.y - t.h / 2 >= b.y - 1 && t.y - t.h / 2 <= b.y + b.h + 1);
  const runs = runsOf(inside, 2.5);
  const wide = runsOf(inside, 8);
  const codesAt = (code: string): {hits: Hit[]; row: boolean} => {
    const k = plain(code);
    const all = find(runs, k);
    const rows = all.filter(isRow);
    if (rows.length) return {hits: rows, row: true};
    if (k === plain(v.orderCode) && all.some(isTitle)) return {hits: all.filter(isTitle), row: false};
    if (all.length) return {hits: all, row: false};
    const folded = findFolded(runs, k);
    return {hits: folded.length === 1 ? folded[0] : [], row: folded.length === 1 && isRow(folded[0][0])};
  };
  const own = codesAt(v.code);
  const code = own.hits.map((h) => h.box);
  if (!own.hits.length) return {code, words: [], missing: []};

  // 品番と同じ行の、その言葉（次の品番の左まで。右になければ左の「M PN-L10201A」の M）
  const allRows = p.variants.flatMap((o) => (o.code === v.code ? [] : codesAt(o.code).hits));
  const inRow = (hits: Hit[], word: string): Hit | null => {
    for (const c of hits) {
      const line = [...find(runs, word), ...find(wide, word)].filter((h) => isTable(h) && near(h.y, c.y, 1.6));
      const stop = Math.min(Infinity, ...allRows.filter((o) => near(o.y, c.y, 1.6) && o.x > c.x).map((o) => o.x));
      const from = Math.max(-Infinity, ...allRows.filter((o) => near(o.y, c.y, 1.6) && o.x < c.x).map((o) => o.x));
      const right = line.filter((h) => h.x > c.x && h.x < stop).sort((a, d) => a.x - d.x)[0];
      if (right) return right;
      const left = line.filter((h) => h.x < c.x && h.x > from && c.x - h.x <= 60).sort((a, d) => d.x - a.x)[0];
      if (left) return left;
    }
    return null;
  };
  const words: PageBox[] = [];
  const missing: string[] = [];
  const put = (to: PageBox[], h: Hit) => {
    if (!to.some((o) => near(o.x, h.box.x, 0.5) && near(o.y, h.box.y, 0.5))) to.push(h.box);
  };
  const add = (h: Hit) => put(words, h);
  // 色を写真の下（色見本の下）の字にしたときは、その上の同じ品番にも引く（どの品番の色かが見て分かるように、組で）
  const addColor = (c: ColorHit) => {
    c.hits.forEach(add);
    if (c.head) put(code, c.head);
  };
  // 名前の言葉。色の言葉が続くとき（「B ブラウン」「クラシックガーデン BK」「バーズアイ レッド」）は、つないだ字があればそれを先に
  const list = [...new Set(v.label.split(/\s+/).map(plain).filter(Boolean))];
  const colors = list.filter(isColorWord);
  const phrase = colors.length > 1 && colorAt(colors.join(''));
  if (phrase) addColor(phrase);
  // 同じ品番を使うほかの大きさ・色があるか（品番だけでは見分けられない商品）
  const twins = p.variants.filter((o) => o !== v && o.code === v.code);
  for (const w of list) {
    const color = isColorWord(w);
    if (color && phrase) continue;
    const hit = own.row ? inRow(own.hits, w) : null;
    if (hit) {
      // となりの行にもかかる字（同じ言葉の品番なのに、その行には字がない）は、この品番だけのものではないので引かない。色は引く
      const shared = !color && p.variants.some((o) => o.code !== v.code && o.label.split(/\s+/).map(plain).includes(w) && !inRow(codesAt(o.code).hits, w));
      if (!shared) add(hit);
      continue;
    }
    if (color) {
      const found = colorAt(w);
      if (found) addColor(found);
      else missing.push(w);
    } else if (twins.length) {
      // 品番が同じで大きさのちがう商品（たすけ帯の M・L、Mg ウォーカーの S・M）：表の字の中に1か所だけならそこ
      const found = [...find(runs, w), ...find(wide, w)].filter(isTable).filter((h, i, all) => all.findIndex((o) => near(o.x, h.x, 0.5) && near(o.y, h.y, 0.5)) === i);
      if (found.length === 1) add(found[0]);
      else if (!twins.every((o) => o.label.split(/\s+/).map(plain).includes(w))) missing.push(w);
    }
  }
  return {code, words, missing};

  function colorAt(w: string): ColorHit | null {
    const ok = (h: Hit) => isTable(h) || isCaption(h);
    const c = own.hits[0];
    const heads = [...find(runs, plain(v.code)).filter(isCaption), ...own.hits.filter((h) => isCaption(h) || own.hits.length > 1)].filter((h, i, all) => all.findIndex((o) => near(o.x, h.x, 0.5) && near(o.y, h.y, 0.5)) === i);
    const flat = find(runs, w).filter(ok);
    if (!flat.length) flat.push(...find(wide, w).filter(ok));
    const groups: Hit[][] = [...flat.map((h) => [h]), ...(flat.length ? [] : findFolded(runs, w).filter((g) => g.every(ok)))];
    if (!groups.length) {
      // 写真の品番のすぐ下の、説明と同じ大きさの字（「MP2000-300」の下の「グリップ」「ボール白×2」）
      for (const h of heads) {
        const g = findFolded(runs, w).filter((o) => o.every((k) => k.h >= 5.15 && k.h <= 5.9) && near(o[0].x, h.x, 2) && o[0].y - h.y > 2 && o[0].y - h.y <= 9);
        if (g.length === 1) return {hits: g[0], head: h};
      }
      // 品番の終わりの記号の決まり（ラフィーネの「B：ブラウン、V：パープル、BE：ベージュ、A：ブルーを表しています。」）：その品番の記号の色
      const mark = plain(v.code).match(/\d([A-Z]{1,2})$/)?.[1];
      for (const r of mark ? runs.filter((o) => o.s.includes('を表しています')) : []) {
        const m = new RegExp(`(?:^|[^A-Z])${mark}:(?=${w}(?:、|を表しています))`).exec(r.s);
        if (m) return {hits: [hitOf(r.g.slice(m.index + m[0].length, m.index + m[0].length + w.length))]};
      }
      return null;
    }
    if (own.row) {
      // 品番のすぐ下（同じ左の位置）の色
      const under = groups.filter((g) => isTable(g[0]) && near(g[0].x, c.x, 3) && g[0].y - c.y > 2 && g[0].y - c.y <= 9);
      if (under.length === 1 && !allRows.some((o) => near(o.x, c.x, 12) && o.y > c.y && o.y < under[0][0].y)) return {hits: under[0]};
    }
    // その品番の写真の下（色見本の下）の色の名前
    for (const h of heads) {
      const far = (g: Hit[]) => Math.abs(g[0].y - h.y) + Math.abs(g[0].x - h.x);
      const g = groups.filter((o) => isCaption(o[0]) && o[0].y - h.y > 2 && o[0].y - h.y <= 16 && near(o[0].x, h.x, 14)).sort((a, d) => far(a) - far(d));
      if (g.length) return {hits: g[0], head: h};
    }
    if (groups.length === 1) return {hits: groups[0]};
    // 表の中の、何行かにかかる色の字：品番の右のいちばん近い字（2つが同じくらい近ければ決めない）
    if (own.row) {
      const g = groups.filter((o) => isTable(o[0]) && o[0].x > c.x && o[0].x - c.x <= 120 && near(o[0].y, c.y, 24)).sort((a, d) => Math.abs(a[0].y - c.y) - Math.abs(d[0].y - c.y));
      if (g.length === 1 || (g.length > 1 && Math.abs(g[1][0].y - c.y) - Math.abs(g[0][0].y - c.y) > 3)) return {hits: g[0]};
    }
    // 色見本の並び（同じ行に、この商品のほかの色の名前が3つ以上）にある色。写真の「カラー：ライトグリーン」より、こちらを正とする
    const others = [...new Set(p.variants.flatMap((o) => o.label.split(/\s+/).map(plain)).filter((o) => o !== w && isColorWord(o)))];
    const swatch = groups.filter((g) => others.filter((o) => find(runs, o).some((h) => isCaption(h) && near(h.y, g[0].y, 1))).length >= 3);
    if (swatch.length === 1) return {hits: swatch[0]};
    // 写真の品番の右どなり（同じ高さ）の色：あいだにほかの品番がなく、1つだけのとき
    for (const h of heads) {
      const g = groups.filter((o) => isCaption(o[0]) && o[0].x > h.x && o[0].x - h.x <= 70 && near(o[0].y, h.y, 5));
      const between = p.variants.some((o) => o.code !== v.code && find(runs, plain(o.code)).some((k) => near(k.y, h.y, 8) && k.x > h.x && k.x < (g[0]?.[0].x ?? 0)));
      if (g.length === 1 && !between) return {hits: g[0], head: h};
    }
    return null;
  }
}

export type MarkItem = Pick<SaleItem, 'code' | 'name' | 'variantLabel'>;
/** variant：マーカーを引く品番（null＝引かない）。codeOnly：色・大きさが分からないので品番だけに引く。note：画面の知らせ */
export type SaleVariant = {product: CatalogProduct; variant: CatalogVariant | null; codeOnly: boolean; note: string};

/** よくある色の名前（その商品のカタログにない色が商品名に書いてあるのを見つけるため） */
const COLORS = ['レッド', 'ブルー', 'グリーン', 'オレンジ', 'ブラウン', 'グレー', 'ホワイト', 'ピンク', 'ベージュ', 'アイボリー', 'ブラック', 'イエロー', 'ネイビー', 'パープル', 'シルバー', 'ボルドー', 'ワインレッド', 'ライトグリーン', 'ライトブルー', 'ダークブラウン'];
/** 商品名に漢字だけで書いた色（「… 青」「（赤色）」）。カタログの色の名前を足して見くらべる。「赤チェック」「グリップボール白×2」はカタログの名前そのものなので読まない */
const KANJI_COLORS: Record<string, string> = {赤: 'レッド', 青: 'ブルー', 緑: 'グリーン', 茶: 'ブラウン', 灰: 'グレー', 白: 'ホワイト', 黒: 'ブラック', 黄: 'イエロー', 紺: 'ネイビー', 紫: 'パープル', 銀: 'シルバー', 桃: 'ピンク'};
const kanjiColors = (s: string) => [...s.matchAll(/(?:^|[\s(/【])([赤青緑茶灰白黒黄紺紫銀桃])色?(?=$|[\s)/】])/g)].map((m) => ` ${KANJI_COLORS[m[1]]}`).join('');
const bare = (s: string) => plain(s).replace(/^\(|\)$/g, '');
const wordsOf = (label: string) => [...new Set(label.split(/\s+/).map(bare).filter(Boolean))];
const kindOf = (c: string | undefined) => (!c ? '' : KANA.test(c) ? 'kana' : /[A-Za-z0-9.-]/.test(c) ? 'ascii' : /[一-龠]/.test(c) ? 'kanji' : '');
/** 文の中にその言葉があるか。長い言葉の一部（「ライトグリーン」の中の「グリーン」）は数えない */
function hasWord(text: string, w: string): boolean {
  for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) {
    const a = kindOf(text[i - 1]);
    const b = kindOf(text[i + w.length]);
    if ((!a || a !== kindOf(w[0])) && (!b || b !== kindOf(w.at(-1)))) return true;
  }
  return false;
}

/** 見積もりの1つの商品が、カタログのどの品番・色か。品番がカタログになければ null */
export function saleVariant(item: MarkItem, products: CatalogProduct[]): SaleVariant | null {
  const key = codeKey(item.code);
  if (!key) return null;
  const product = products.find((p) => p.variants.some((v) => codeKey(v.code) === key));
  if (!product) return null;
  // 空白で区切った言葉のまま見る（つなぐと「FS」「レッド」の切れ目がなくなる）。商品の名前の中の色・大きさは数えない
  const norm = (s: string) => s.normalize('NFKC').replace(/[～〜]/g, '~').replace(/\s+/g, ' ').trim();
  const head = norm(product.name);
  const full = norm(item.name);
  const typed = `${full.startsWith(head) ? full.slice(head.length) : full} ${norm(item.variantLabel ?? '')}`;
  const text = typed + kanjiColors(typed);
  const same = product.variants.filter((v) => codeKey(v.code) === key);
  let variant: CatalogVariant | null = same[0];
  if (same.length > 1) {
    // 同じ品番で色・大きさのちがう商品（261-S0145 の6色など）：名前の言葉が全部入っているもの。いちばん言葉の多いもの1つに決まるときだけ
    const fit = same.map((v) => ({v, n: wordsOf(v.label).length, ok: wordsOf(v.label).every((w) => hasWord(text, w))})).filter((x) => x.ok && x.n);
    const most = Math.max(0, ...fit.map((x) => x.n));
    const best = fit.filter((x) => x.n === most);
    variant = best.length === 1 ? best[0].v : null;
    if (!variant) return {product, variant: same[0], codeOnly: true, note: `${same[0].code}：色・種類を確かめてください`};
  }
  // 品番と、商品名に書いてある色・大きさの食い違い（品番は 536-440 のレッドなのに、名前がブルー）
  const own = wordsOf(variant.label);
  const others = [
    ...new Set([
      ...product.variants.flatMap((v) => wordsOf(v.label)).filter((w) => !own.includes(w)),
      ...(own.some(isColorWord) ? COLORS.filter((w) => !own.some((o) => o.includes(w))) : []),
    ]),
  ];
  // この品番の色（大きさ）が全部書いてあれば、ほかの言葉があっても食い違いとはしない
  const told = (color: boolean) => {
    const mine = own.filter((o) => isColorWord(o) === color);
    return mine.length > 0 && mine.every((o) => hasWord(text, o));
  };
  const wrong = others.some((w) => w.length > 1 && hasWord(text, w) && !told(isColorWord(w)));
  if (wrong) return {product, variant: null, codeOnly: false, note: `マーカーなし：品番 ${variant.code} は「${variant.label}」です`};
  return {product, variant, codeOnly: false, note: ''};
}
