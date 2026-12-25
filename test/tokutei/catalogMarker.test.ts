// カタログの印刷の黄色のマーカー（print/catalogMarker.ts）。ユーザーの指示「該当の商品とカラーの部分に黄色でマーカーをひく 間違うと大変なので、厳重に確認をおこなう」2026-12-25。
// カタログの全部の品番（977）で、マーカーの下の字がその品番・その色と同じで、ほかの品番にかからないことを確かめる
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {CATALOG, codeKey} from '../../src/tokutei/catalog.ts';
import {catalogItemPatch, parseCatalogPage} from '../../src/tokutei/catalogItems.ts';
import type {CatalogProduct, CatalogVariant, PageBox, PdfText} from '../../src/tokutei/catalogItems.ts';
import {pageRules} from '../../src/tokutei/print/catalogRules.ts';
import {isColorWord, saleVariant, variantMark} from '../../src/tokutei/print/catalogMarker.ts';

const root = new URL('../../node_modules/pdfjs-dist/', import.meta.url);
type Page = {page: number; items: PdfText[]; products: CatalogProduct[]};
const all: Promise<Page[]> = (async () => {
  const pdfjs = await import(new URL('legacy/build/pdf.mjs', root).href);
  const out: Page[] = [];
  for (const c of CATALOG) {
    const data = new Uint8Array(readFileSync(new URL(`../../public-tokutei/catalog/${c.file}`, import.meta.url)));
    const task = pdfjs.getDocument({data, cMapUrl: `${fileURLToPath(root)}cmaps/`, cMapPacked: true, verbosity: 0});
    const page = await (await task.promise).getPage(1);
    const vp = page.getViewport({scale: 1});
    const tc = await page.getTextContent();
    const items = tc.items.flatMap((i: {str?: string; transform: number[]; width: number}) => ('str' in i ? [{s: i.str!, x: i.transform[4], y: vp.height - i.transform[5], w: i.width, h: Math.abs(i.transform[3])}] : []));
    out.push({page: c.page, items, products: parseCatalogPage(items, c, await pageRules(page, pdfjs.OPS))});
    await task.destroy();
  }
  return out;
})();
const each = async (fn: (v: CatalogVariant, p: CatalogProduct, page: Page) => void) => {
  for (const page of await all) for (const p of page.products) for (const v of p.variants) fn(v, p, page);
};

const plain = (s: string) => s.normalize('NFKC').replace(/[～〜]/g, '~').replace(/\s+/g, '');
/** マーカーの下にある字（字のまん中がマーカーの中にあるもの。左から） */
function under(items: PdfText[], b: PageBox): string {
  const hit: {c: string; x: number}[] = [];
  for (const t of items) {
    const chars = [...t.s];
    const wide = (c: string) => (/[ -~｡-ﾟ]/.test(c) ? 1 : 2);
    const total = chars.reduce((n, c) => n + wide(c), 0) || 1;
    const mid = t.y - t.h * 0.36;
    let x = t.x;
    for (const c of chars) {
      const w = (t.w * wide(c)) / total;
      if (c.trim() && x + w / 2 >= b.x && x + w / 2 <= b.x + b.w && mid >= b.y && mid <= b.y + b.h) hit.push({c, x});
      x += w;
    }
  }
  return plain(hit.sort((a, d) => a.x - d.x).map((h) => h.c).join(''));
}
const apart = (a: PageBox, b: PageBox) => a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 1 || b.y + b.h <= a.y + 1;

test('カタログの全部の品番で、マーカーの下の字がその品番・その色と同じ', async () => {
  let n = 0;
  let words = 0;
  const digest = createHash('sha256');
  await each((v, p, {page, items}) => {
    const tag = `p.${page} ${p.name} ${v.code} ${v.label}`;
    const m = variantMark(items, p, v);
    n++;
    words += m.words.length;
    // 品番：どれも同じ品番の字（EA4-102 だけは、紙面で「EA4-」「102」の2行に折れている）
    const codes = m.code.map((b) => under(items, b).replace(/,$/, ''));
    if (v.code === 'EA4-102') assert.deepEqual(codes, ['EA4-', '102'], tag);
    else {
      assert.ok(codes.length >= 1, `${tag}：品番に引けない`);
      for (const c of codes) assert.equal(c, plain(v.code), tag);
    }
    // 色・大きさ：カタログの一覧のその品番の言葉だけ。色の決まらない品番はない
    assert.deepEqual(m.missing, [], tag);
    const label = plain(v.label);
    const seen = m.words.map((b) => under(items, b));
    for (const w of seen) assert.ok(w && label.includes(w), `${tag}：${w}`);
    for (const c of v.label.split(/\s+/).map(plain).filter(isColorWord)) assert.ok(seen.join('').includes(c.replace(/^\(|\)$/g, '')), `${tag}：色 ${c} に引けていない（${seen.join('・')}）`);
    // 商品の囲みの中だけ
    const b = p.box!;
    for (const k of [...m.code, ...m.words]) assert.ok(k.x >= b.x - 3 && k.x + k.w <= b.x + b.w + 3 && k.y >= b.y - 3 && k.y + k.h <= b.y + b.h + 3, `${tag}：囲みの外`);
    digest.update(`${page}|${v.code}|${v.label}|${[...m.code, ...m.words].map((k) => `${Math.round(k.x)},${Math.round(k.y)},${Math.round(k.w)}`).join(' ')}\n`);
  });
  assert.equal(n, 977);
  assert.equal(words, 1016);
  // 2026-12-25 に、色が品番と別の所にある商品をページの絵に重ねて全部目で確かめたときの結果。カタログや決まりを変えて位置が変わったら、目で確かめ直してから直す
  assert.equal(digest.digest('hex').slice(0, 16), '4618d2a279a8ca20');
});

test('ほかの品番の字にはかからない', async () => {
  for (const {items, products} of await all)
    for (const p of products) {
      const marks = p.variants.map((v) => ({v, m: variantMark(items, p, v)}));
      for (const a of marks)
        for (const b of marks) {
          if (codeKey(a.v.code) === codeKey(b.v.code)) continue;
          for (const x of [...a.m.code, ...a.m.words]) for (const y of b.m.code) assert.ok(apart(x, y), `${a.v.code} のマーカーが ${b.v.code} にかかる`);
        }
    }
});

test('同じ商品の色ちがい・品番ちがいは、それぞれ自分の所に引く', async () => {
  const at = async (code: string, label = '') => {
    for (const {items, products} of await all)
      for (const p of products) for (const v of p.variants) if (v.code === code && v.label.includes(label)) return variantMark(items, p, v);
    throw new Error(code);
  };
  // p.44 安寿 ステンレス製浴槽台R：536-440 レッドと 536-441 ブルーは、すぐ上下の行
  const red = await at('536-440');
  const blue = await at('536-441');
  assert.equal(red.words.length, 1);
  assert.ok(Math.abs(red.words[0].y - red.code[0].y) < 2 && Math.abs(blue.words[0].y - blue.code[0].y) < 2);
  assert.ok(blue.code[0].y > red.code[0].y + 4 && blue.words[0].y > red.words[0].y + 4);
  // p.37 折りたたみシャワーベンチ：グリーンが2つ（FS と FU）。536-052 は FS の、536-055 は FU の緑（同じ品番の字と組）
  const fs = await at('536-052');
  const fu = await at('536-055');
  assert.ok(fs.words[0].x < 200 && fu.words[0].x > 200, `${fs.words[0].x} ${fu.words[0].x}`);
  assert.equal(fs.code.length, 2);
  // p.47 オーバルリンク：注文番号だけの商品。6色のどれも自分の色見本
  const xs = await Promise.all(['レッド', ' グリーン', 'ブルー', 'ライトグリーン', 'ピンク', 'ブラウン'].map(async (c) => (await at('261-S0145', `マットタイプM 幅38×長さ55×厚さ0.2cm${c.startsWith(' ') ? c : ` ${c}`}`)).words.at(-1)!.x));
  assert.deepEqual(xs, [...xs].sort((a, b) => a - b));
  assert.equal(new Set(xs.map(Math.round)).size, 6);
});

test('見積もりの商品（品番・名前）から、その品番・色を選ぶ。食い違うときは引かずに知らせる', async () => {
  const products = (await all).flatMap((p) => p.products);
  let swapped = 0;
  await each((v, p) => {
    // カタログから入れた商品は、どれもその品番・その色
    const patch = catalogItemPatch(p, v, {category: '', sub: '', maker: ''} as Parameters<typeof catalogItemPatch>[2], 20);
    const r = saleVariant({code: patch.code!, name: patch.name!}, products)!;
    assert.equal(r.variant, v, `${v.code} ${v.label} → ${r.variant?.label}`);
    assert.ok(!r.codeOnly && !r.note, `${v.code}：${r.note}`);
    // 名前が商品名だけ・空なら、品番のとおり（色ちがいが同じ品番のときだけ、品番だけに引いて知らせる）
    const twins = p.variants.filter((o) => codeKey(o.code) === codeKey(v.code)).length > 1;
    for (const name of [p.name, '']) {
      const q = saleVariant({code: v.code, name}, products)!;
      assert.equal(q.codeOnly, twins);
      assert.equal(!!q.note, twins);
    }
    // 名前にほかの品番の色が書いてあるときは引かない
    const colors = (l: string) => l.split(/\s+/).filter(isColorWord).join(' ');
    for (const o of p.variants) {
      if (codeKey(o.code) === codeKey(v.code) || !colors(o.label) || !colors(v.label) || colors(o.label) === colors(v.label)) continue;
      swapped++;
      const q = saleVariant({code: v.code, name: `${p.name} ${o.label}`}, products)!;
      assert.ok(q.note && (q.variant === null || q.codeOnly), `${v.code} ${v.label} に ${o.label} の名前`);
    }
  });
  assert.ok(swapped > 3000, String(swapped));
  // 手で打った名前：全角・メーカー名つき・商品マスタの色の欄
  const name = '安寿 ステンレス製浴槽台R すべり止めシートタイプ';
  const pick = (item: {code: string; name: string; variantLabel?: string}) => saleVariant(item, products);
  assert.equal(pick({code: '５３６－４４０', name: `${name}　10cm　レッド`})?.variant?.code, '536-440');
  assert.equal(pick({code: '536-440', name: `${name} ピンク`})?.variant, null); // カタログのこの商品にない色
  assert.equal(pick({code: '536-440', name, variantLabel: 'ブルー'})?.variant, null);
  assert.equal(pick({code: '261-S0145', name: 'すべり止めマット オーバルリンク マットタイプM 幅38×長さ55×厚さ0.2cm ライトグリーン'})?.variant?.label.endsWith(' ライトグリーン'), true);
  // 品番の横棒が別の記号（Mac の「−」、貼り付けた「–」「—」）でも同じ品番。商品名の色を漢字だけで書いても食い違いに気づく
  for (const d of ['−', '–', '—', '‑', 'ー', '']) assert.equal(pick({code: `536${d}440`, name})?.variant?.code, '536-440', d);
  for (const c of ['青', '青色', '（青）', '（緑色）']) assert.equal(pick({code: '536-440', name: `${name} ${c}`})?.variant, null, c);
  for (const c of ['赤', '（赤色）']) assert.equal(pick({code: '536-440', name: `${name} ${c}`})?.variant?.code, '536-440', c);
  assert.equal(pick({code: '', name}), null);
  assert.equal(pick({code: '999-999', name}), null);
});
