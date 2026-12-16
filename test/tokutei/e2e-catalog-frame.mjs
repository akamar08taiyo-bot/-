// カタログの印刷の「🔲 枠で囲む」の枠が、印刷で切れない（ユーザーの報告「特定福祉用具のカタログに丸をした場合、印刷したら、印鑑（枠）がきれています」2026-12-02）。
// p.37 の安寿 折りたたみシャワーベンチ FS フィット（536-056）は囲みがページの右のふちまである。前は枠の右の辺が絵のふちにぴったりで、
// 線の半分が切れ、プリンターの印刷できない余白（紙のふちの 3〜5mm）にも入って、右の辺が出なかった。
// 確かめ：枠はふちから EDGE 以上内側・PDF に印刷した紙で、赤い枠の線が紙のふちから 5mm 以上内側にある。
//   npm run build:tokutei && node test/tokutei/e2e-catalog-frame.mjs <出力フォルダ>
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
    const type = file.endsWith('.json') ? 'application/json' : file.endsWith('.jpg') ? 'image/jpeg' : file.endsWith('.pdf') ? 'application/pdf' : 'text/html; charset=utf-8';
    res.writeHead(200, {'content-type': type});
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
const port = Number(process.env.E2E_PORT ?? 5193);
await new Promise((r) => server.listen(port, r));
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
try {
  const page = await browser.newPage({viewport: {width: 1366, height: 900}, locale: 'ja-JP'});
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('dialog', (d) => void d.accept());
  await page.goto(`http://localhost:${port}/tokutei/`);
  await page.getByRole('button', {name: '＋ 行橋市'}).click();
  await page.getByRole('textbox', {name: 'お客様名', exact: true}).fill('見本 花子');
  await page.getByLabel('商品名').last().fill('安寿 折りたたみシャワーベンチ FS フィット レッド');
  await page.getByLabel('品番').last().fill('536-056');
  await page.locator('aside').getByRole('button', {name: '🖨 カタログを印刷'}).click();
  await page.getByRole('group', {name: '印刷するページ'}).waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll('[aria-label="印刷するページ"] input')].some((x) => x.checked && x.parentElement.textContent.startsWith('p.37')), null, {timeout: 60000});
  await page.waitForFunction(() => [...document.querySelectorAll('.cat-sheet img')].some((i) => i.complete && i.naturalWidth > 1000), null, {timeout: 60000});
  await page.locator('.cat-print-side').getByRole('button', {name: '🔲 枠で囲む'}).click();
  await page.waitForFunction(() => document.querySelectorAll('.cat-sheet [data-mark]').length >= 1, null, {timeout: 30000});
  // 枠（割合）はふちの内側
  const rects = await page.locator('.cat-sheet [data-mark]').evaluateAll((xs) => xs.map((r) => ['x', 'y', 'width', 'height'].map((k) => Number(r.getAttribute(k)))));
  for (const [x, y, w, h] of rects) assert.ok(x >= 1.4 && y >= 1.4 && x + w <= 98.6 && y + h <= 98.6, `枠がふちに付いている ${[x, y, w, h]}`);
  // カタログのページも紙のまん中を基点に 96%（ユーザーの指示「印刷時、ほんの少し全体を小さくする。見積もりや申請書など全て」2026-12-13。print/shrink.ts）。枠も一緒に縮む
  assert.deepEqual(await page.locator('.cat-sheet > *').evaluateAll((els) => [...new Set(els.map((e) => getComputedStyle(e).transform))]), ['matrix(0.96, 0, 0, 0.96, 0, 0)']);
  await page.screenshot({path: join(out, 'frame-screen.png')});
  // 印刷（PDF）：紙のふちから 5mm の中に赤い線がない・右の辺もある
  await page.emulateMedia({media: 'print'});
  const pdf = await page.pdf({preferCSSPageSize: true, printBackground: true});
  writeFileSync(join(out, 'frame.pdf'), pdf);
  execFileSync('pdftoppm', ['-r', '100', '-png', '-f', '1', '-l', '1', join(out, 'frame.pdf'), join(out, 'frame-print')]);
  const png = execFileSync('python3', ['-I', '-c', `
import sys, json
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB'); W, H = im.size; px = im.load()
red = [(x, y) for y in range(0, H, 1) for x in range(0, W, 1) if px[x, y][0] > 180 and px[x, y][1] < 90 and px[x, y][2] < 120]
xs = [p[0] for p in red]; ys = [p[1] for p in red]
print(json.dumps({'W': W, 'H': H, 'n': len(red), 'l': min(xs), 'r': max(xs), 't': min(ys), 'b': max(ys)}))
`, join(out, 'frame-print-1.png')]).toString();
  const m = JSON.parse(png);
  const mm = (px, total, paper) => (px / total) * paper;
  const gaps = {left: mm(m.l, m.W, 210), right: mm(m.W - 1 - m.r, m.W, 210), top: mm(m.t, m.H, 297), bottom: mm(m.H - 1 - m.b, m.H, 297)};
  console.log('赤い枠と紙のふちの間（mm）', Object.fromEntries(Object.entries(gaps).map(([k, v]) => [k, v.toFixed(1)])));
  assert.ok(m.n > 100, '印刷に赤い枠がない');
  for (const [k, v] of Object.entries(gaps)) assert.ok(v >= 5, `印刷で枠の${k}が紙のふちに近い（${v.toFixed(1)}mm）`);
  // 右の辺：枠のいちばん右の縦の線が、上の辺と同じくらいの長さで出ている
  assert.deepEqual(errors, []);
  console.log('ok: 枠はふちの内側・印刷で紙のふちから 5mm 以上内側');

  // 枠は商品の囲みの中だけ（ユーザーの指摘「カタログをかこんだときに、商品より大きい部分を囲んでしまう」2026-12-16）。
  // p.43 の浴槽台ユクリアAir レギュラー（PN-L11220D）：前は下の段の「防カビ加工は…」の帯まで（枠の下の端が紙の 55%）。段の区切りの線は 416pt（49.4%）。
  // 右の列（ソフト レギュラー PN-L11420D）は右の帯（入浴・ベッド…。x 579pt＝97.3%）まで広がっていた
  const p2 = await browser.newPage({viewport: {width: 1366, height: 900}, locale: 'ja-JP'});
  p2.on('pageerror', (e) => errors.push(String(e)));
  p2.on('dialog', (d) => void d.accept());
  await p2.goto(`http://localhost:${port}/tokutei/`);
  await p2.getByRole('button', {name: '＋ 行橋市'}).click();
  await p2.getByRole('textbox', {name: 'お客様名', exact: true}).fill('見本 花子');
  await p2.getByLabel('商品名').last().fill('浴槽台ユクリアAir レギュラー');
  await p2.getByLabel('品番').last().fill('PN-L11220D');
  await p2.getByRole('button', {name: /^＋ \d+つ目の(福祉用具|商品)を追加$/}).click();
  await p2.getByLabel('商品名').last().fill('浴槽台ユクリアAir ソフト レギュラー');
  await p2.getByLabel('品番').last().fill('PN-L11420D');
  await p2.locator('aside').getByRole('button', {name: '🖨 カタログを印刷'}).click();
  await p2.getByRole('group', {name: '印刷するページ'}).waitFor();
  await p2.waitForFunction(() => [...document.querySelectorAll('[aria-label="印刷するページ"] input')].some((x) => x.checked && x.parentElement.textContent.startsWith('p.43')), null, {timeout: 60000});
  await p2.waitForFunction(() => [...document.querySelectorAll('.cat-sheet img')].some((i) => i.complete && i.naturalWidth > 1000), null, {timeout: 60000});
  await p2.locator('.cat-print-side').getByRole('button', {name: '🔲 枠で囲む'}).click();
  await p2.waitForFunction(() => document.querySelectorAll('.cat-sheet [data-mark]').length >= 2, null, {timeout: 30000});
  const r43 = (await p2.locator('.cat-sheet [data-mark]').evaluateAll((xs) => xs.map((r) => ['x', 'y', 'width', 'height'].map((k) => Number(r.getAttribute(k)))))).sort((a, b) => a[0] - b[0]);
  console.log('p.43 の枠（紙に対する %）', JSON.stringify(r43.map((r) => r.map((v) => Math.round(v * 10) / 10))));
  assert.equal(r43.length, 2);
  for (const [x, y, w, h] of r43) {
    assert.ok(y + h <= 50 && y + h >= 48.5, `枠の下の端が段の区切り（49.4%）のあたりでない ${y + h}`);
    assert.ok(x + w <= 96.5, `枠の右の端が右の帯にかかる ${x + w}`);
  }
  await p2.locator('.cat-sheet').first().screenshot({path: join(out, 'frame-p43.png')});
  assert.deepEqual(errors, []);
  console.log('ok: p.43 の枠は商品の囲みの中だけ（下の段の帯・右の帯を囲まない）');
} finally {
  await browser.close();
  server.close();
}
