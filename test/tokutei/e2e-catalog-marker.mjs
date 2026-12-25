// カタログの印刷の「🔲 枠で囲む」で、品番と色に黄色のマーカーを引く（ユーザーの指示「枠が込みだけでなく、該当の商品とカラーの部分に黄色でマーカーをひく
// 間違うと大変なので、厳重に確認をおこなう」2026-12-25）。位置そのものは catalogMarker.test.ts（全品番）。ここは画面と印刷：
//   引いた所の絵が黄色で字が読める・印刷（PDF）にも出る（背景のグラフィックがオフでも）・選んで消す／戻す・商品を変えると前の枠とマーカーが残らない・
//   品番と色が合わないと引かずに知らせる・あとからチェックしたページにも付く・スマホの幅
//   npm run build:tokutei && node test/tokutei/e2e-catalog-marker.mjs <出力フォルダ>
import assert from 'node:assert/strict';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';

const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
const out = process.argv[2] ?? 'e2e-out';
mkdirSync(out, {recursive: true});
const dist = new URL('../../dist-tokutei/', import.meta.url).pathname;
const server = createServer((req, res) => {
  const path = (req.url ?? '/').split('?')[0];
  const catalog = /\/catalog\/([\w.-]+\.(?:pdf|json|jpg))$/.exec(path);
  const file = catalog ? join('catalog', catalog[1]) : path.endsWith('/version.json') ? 'version.json' : 'index.html';
  try {
    const body = readFileSync(join(dist, file));
    res.writeHead(200, {'content-type': file.endsWith('.json') ? 'application/json' : file.endsWith('.jpg') ? 'image/jpeg' : file.endsWith('.pdf') ? 'application/pdf' : 'text/html; charset=utf-8'});
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
const port = Number(process.env.E2E_PORT ?? 5197);
await new Promise((r) => server.listen(port, r));
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];
const STOOL = '安寿 ステンレス製浴槽台R すべり止めシートタイプ';
/** 画面の四角（割合）を、カタログの pt に */
const PT = {w: 595.276, h: 841.89};
const boxes = (page, sel = '[data-marker]', sheet = 0) =>
  page
    .locator('.cat-sheet')
    .nth(sheet)
    .locator(sel)
    .evaluateAll((xs, pt) => xs.map((r) => ({x: (Number(r.getAttribute('x')) / 100) * pt.w, y: (Number(r.getAttribute('y')) / 100) * pt.h, w: (Number(r.getAttribute('width')) / 100) * pt.w, h: (Number(r.getAttribute('height')) / 100) * pt.h})), PT);
const text = JSON.parse(readFileSync(join(dist, 'catalog/text.json'), 'utf8'));
/** その四角の中にまん中がある字のかたまり（ページの文字から。アプリの計算とは別に確かめる） */
const wordsIn = (file, b) => text[file].filter(([s, x, y, w, h]) => s.trim() && x + w / 2 >= b.x && x + w / 2 <= b.x + b.w && y - h * 0.36 >= b.y && y - h * 0.36 <= b.y + b.h).map(([s]) => s.trim()).join('');
const count = (page, n, sel = '[data-marker]') => page.waitForFunction(([s, k]) => document.querySelectorAll(`.cat-sheet ${s}`).length === k, [sel, n], {timeout: 30000});

async function open(ctx) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('dialog', (d) => void d.accept());
  await page.goto(`http://localhost:${port}/tokutei/`);
  await page.getByRole('button', {name: '＋ 行橋市'}).click();
  await page.getByRole('textbox', {name: 'お客様名', exact: true}).fill('見本 花子');
  return page;
}
const item = async (page, name, code) => {
  await page.getByLabel('商品名').last().fill(name);
  await page.getByLabel('品番').last().fill(code);
};
async function print(page, no) {
  await page.locator('aside').getByRole('button', {name: '🖨 カタログを印刷'}).click();
  await page.getByRole('group', {name: '印刷するページ'}).waitFor();
  await page.waitForFunction((p) => [...document.querySelectorAll('[aria-label="印刷するページ"] input')].some((x) => x.checked && x.parentElement.textContent.startsWith(p)), `p.${no}`, {timeout: 60000});
}
const loaded = (page) => page.waitForFunction(() => document.querySelectorAll('.cat-mark-box img').length > 0 && [...document.querySelectorAll('.cat-sheet img')].every((i) => i.complete && i.naturalWidth > 1000), null, {timeout: 60000});
const toggle = (page) => page.getByRole('button', {name: '🔲 枠で囲む'}).filter({visible: true});
const close = (page) => page.locator('.print-overlay').getByRole('button', {name: '閉じる', exact: true}).click();

try {
  const ctx = await browser.newContext({viewport: {width: 1366, height: 900}, locale: 'ja-JP'});
  const page = await open(ctx);
  // ---- 品番 536-440 のレッド：品番とその行の「レッド」だけ
  await item(page, `${STOOL} 10cm レッド`, '536-440');
  await print(page, 44);
  await toggle(page).click(); // 絵が読める前に押しても、読めたら付く
  await loaded(page);
  await count(page, 2);
  await count(page, 1, '[data-mark]');
  const red = await boxes(page);
  assert.deepEqual(red.map((b) => wordsIn('kaientai-p044.pdf', b)), ['536-440', 'レッド']);
  assert.ok(Math.abs(red[0].y + red[0].h - red[1].y - red[1].h) < 2, '品番と色が同じ行でない');
  const frame = (await boxes(page, '[data-mark]'))[0];
  for (const b of red) assert.ok(b.x > frame.x && b.x + b.w < frame.x + frame.w && b.y > frame.y && b.y + b.h < frame.y + frame.h, 'マーカーが枠の外');
  assert.equal(await page.getByRole('alert').count(), 0);
  // 枠・マーカーを重ねる箱が、絵と同じ縦横の比（ちがうと、絵は箱の中で小さくなって枠・マーカーが上下にずれる）。画面・印刷とも
  const ratio = () => page.evaluate(() => [...document.querySelectorAll('.cat-mark-box')].map((b) => {
    const r = b.getBoundingClientRect();
    const i = b.querySelector('img');
    const v = b.querySelector('.cat-marker-layer').getBoundingClientRect();
    return {off: Math.abs(r.width / r.height - i.naturalWidth / i.naturalHeight), svg: Math.abs(v.top - r.top) + Math.abs(v.height - r.height) + Math.abs(v.width - r.width)};
  }));
  for (const media of ['print', 'screen']) {
    await page.emulateMedia({media});
    for (const r of await ratio()) assert.ok(r.off < 0.001 && r.svg < 0.5, `${media}：枠の箱と絵の大きさがちがう ${JSON.stringify(r)}`);
  }
  await page.screenshot({path: join(out, 'marker-screen.png')});

  // ---- 印刷：黄色が出て字が読める。「背景のグラフィック」がオフでも同じ。隣の行（536-441 ブルー）は黄色くない
  await page.emulateMedia({media: 'print'});
  for (const bg of [true, false]) {
    const name = `marker-${bg ? 'bg' : 'nobg'}`;
    writeFileSync(join(out, `${name}.pdf`), await page.pdf({preferCSSPageSize: true, printBackground: bg}));
    execFileSync('pdftoppm', ['-r', '200', '-png', '-f', '1', '-l', '1', join(out, `${name}.pdf`), join(out, name)]);
    const res = JSON.parse(
      execFileSync('python3', [
        '-I',
        '-c',
        `
import sys, json
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB'); W, H = im.size; px = im.load()
yellow = [(x, y) for y in range(int(H * .1), int(H * .25)) for x in range(int(W * .09), int(W * .22)) if px[x, y][0] > 235 and px[x, y][1] > 215 and px[x, y][2] < 170]
xs = [p[0] for p in yellow]; ys = [p[1] for p in yellow]
box = (min(xs), min(ys), max(xs) + 1, max(ys) + 1)
ink = lambda y: sum(1 for x in range(box[0], box[0] + int(W * .035)) if sum(px[x, y]) < 330)
dark = sum(ink(y) for y in range(box[1], box[3]))
# 品番の字がマーカーの上下のふちにかからない（ずれていない）
edge = ink(box[1]) + ink(box[3] - 1)
im.crop((box[0] - 60, box[1] - 120, box[2] + 330, box[3] + 200)).resize(((box[2] - box[0] + 390) * 2, (box[3] - box[1] + 320) * 2)).save(sys.argv[2])
print(json.dumps({'n': len(yellow), 'l': box[0] / W * 100, 't': box[1] / H * 100, 'r': box[2] / W * 100, 'b': box[3] / H * 100, 'dark': dark, 'edge': edge}))
`,
        join(out, `${name}-1.png`),
        join(out, `${name}-crop.png`),
      ]).toString(),
    );
    console.log('印刷の黄色（紙に対する %）', bg ? '背景あり' : '背景なし', JSON.stringify(res));
    assert.ok(res.n > 800, '印刷に黄色がない');
    assert.ok(res.dark > 200, 'マーカーの下の字が読めない');
    assert.equal(res.edge, 0, 'マーカーが字からずれている');
    assert.ok(res.b - res.t < 1.6, `黄色が1行より高い（${(res.b - res.t).toFixed(2)}%）`);
  }
  await page.emulateMedia({media: 'screen'});

  // ---- 選んで消す・Ctrl+Z で戻す・手で枠を足す
  await page.getByRole('button', {name: 'マーカー 2'}).click();
  await page.getByRole('button', {name: 'マーカーを消す'}).click();
  await count(page, 1);
  await page.keyboard.press('Control+z');
  await count(page, 2);
  await page.getByRole('button', {name: 'マーカー 1'}).click();
  await page.keyboard.press('Delete');
  await count(page, 1);
  await count(page, 1, '[data-mark]');
  await page.keyboard.press('Control+z');
  const area = await page.locator('.cat-mark-box').first().boundingBox();
  await page.mouse.move(area.x + area.width * 0.55, area.y + 300);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width * 0.8, area.y + 420, {steps: 5});
  await page.mouse.up();
  await count(page, 2, '[data-mark]');
  await count(page, 2);
  // 閉じて開き直しても、同じ商品なら枠もマーカーも残る（2重に付かない）
  await close(page);
  await print(page, 44);
  await loaded(page);
  await count(page, 2, '[data-mark]');
  await count(page, 2);
  await toggle(page).click();
  await page.waitForTimeout(800);
  assert.equal(await page.locator('.cat-sheet [data-marker]').count(), 2);
  assert.equal(await page.locator('.cat-sheet [data-mark]').count(), 2);
  await close(page);

  // ---- 商品を 536-441 ブルーに変える：前のレッドの枠・マーカーは残らず、ブルーに引く
  await item(page, `${STOOL} 10cm ブルー`, '536-441');
  await print(page, 44);
  await loaded(page);
  assert.equal(await page.locator('.cat-sheet [data-marker], .cat-sheet [data-mark]').count(), 0);
  await toggle(page).click();
  await count(page, 2);
  assert.deepEqual((await boxes(page)).map((b) => wordsIn('kaientai-p044.pdf', b)), ['536-441', 'ブルー']);
  await count(page, 1, '[data-mark]');
  await close(page);

  // ---- 品番はブルーなのに名前がレッド：引かずに知らせる（枠だけ）
  await item(page, `${STOOL} 10cm レッド`, '536-441');
  await print(page, 44);
  await loaded(page);
  await toggle(page).click();
  await count(page, 1, '[data-mark]');
  await page.getByRole('alert').filter({hasText: '⚠ マーカーなし：品番 536-441 は「10cm ブルー」です'}).waitFor();
  assert.equal(await page.locator('.cat-sheet [data-marker]').count(), 0);
  await page.screenshot({path: join(out, 'marker-mismatch.png')});
  await close(page);

  // ---- 2つの商品・色が写真の下にある商品（p.37 536-052 FS グリーン）・注文番号だけの商品（p.47）。ページをあとからチェックしても付く
  await item(page, '安寿 折りたたみシャワーベンチ FS グリーン', '536-052');
  await page.getByRole('button', {name: /^＋ \d+つ目の(福祉用具|商品)を追加$/}).click();
  await item(page, 'すべり止めマット オーバルリンク マットタイプM 幅38×長さ55×厚さ0.2cm ライトグリーン', '261-S0145');
  await print(page, 37);
  await loaded(page);
  const group = page.getByRole('group', {name: '印刷するページ'});
  const p47 = group.getByRole('checkbox', {name: /^p\.47/});
  if (!(await p47.count())) await group.getByRole('button', {name: /＋ ほかのページ/}).click();
  await p47.uncheck();
  await toggle(page).click();
  await count(page, 3);
  assert.deepEqual((await boxes(page)).map((b) => wordsIn('kaientai-p037.pdf', b)), ['536-052', '536-052', 'グリーン']);
  await p47.check();
  await loaded(page);
  await page.waitForFunction(() => document.querySelectorAll('.cat-sheet').length === 2 && document.querySelectorAll('.cat-sheet')[1].querySelectorAll('[data-marker]').length === 4, null, {timeout: 30000});
  const mat = (await boxes(page, '[data-marker]', 1)).map((b) => wordsIn('kaientai-p047.pdf', b));
  assert.equal(mat[0], '261-S0145');
  assert.equal(mat[1], 'マットタイプM');
  assert.match(mat[2], /^幅38×長さ55×厚さ0\.2cm$/);
  assert.equal(mat[3], 'ライトグリーン');
  assert.equal(await page.getByRole('alert').count(), 0);
  await page.locator('.cat-sheet').nth(0).screenshot({path: join(out, 'marker-p37.png')});
  await page.locator('.cat-sheet').nth(1).screenshot({path: join(out, 'marker-p47.png')});
  await close(page);
  await ctx.close();

  // ---- スマホの幅（390px）：引ける・横にはみ出さない
  const phone = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'ja-JP'});
  const sp = await open(phone);
  await item(sp, `${STOOL} 10cm レッド`, '536-440');
  const printBtn = sp.getByRole('button', {name: '🖨 カタログを印刷'}).filter({visible: true});
  await printBtn.first().click();
  await sp.getByRole('group', {name: '印刷するページ'}).waitFor();
  await loaded(sp);
  await toggle(sp).click();
  await count(sp, 2);
  assert.ok((await sp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1);
  await sp.screenshot({path: join(out, 'marker-phone.png')});
  assert.deepEqual(errors, []);
  console.log('ok: 品番と色の黄色のマーカー（画面・印刷・消す／戻す・商品の変更・食い違いの知らせ・あとから足したページ・スマホ）');
} finally {
  await browser.close();
  server.close();
}
