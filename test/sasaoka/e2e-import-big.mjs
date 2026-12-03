// 一覧の「📥 見積書・申請書を取り込む」を大きく出す（ユーザーの指示「見積もり・申請書などの、添付ボタンは大きく表示する」2026-12-03）：
//   広い画面（1600px から）は一覧の左の縦長の枠（一覧の表は 1200px より狭くならない・下に送っても見える）、それより狭い画面（1366・スマホ）は一覧の上の横いっぱいの枠。
//   押す・ドロップで取り込める（窓が出る）。上の段には小さなボタンを出さない。横にはみ出さない
// usage: node e2e-import-big.mjs <サイトのURL> <出力フォルダ>
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';

const {importFiles} = await import('./importFixture.ts');
const [site, outDir] = process.argv.slice(2);
const log = (...a) => console.log('•', ...a);
const fx = importFiles();
const dir = path.join(outDir, 'import-big-files');
mkdirSync(dir, {recursive: true});
const paths = fx.files.map((f) => {
  const p = path.join(dir, f.name);
  writeFileSync(p, f.bytes);
  return p;
});
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}, ignoreDefaultArgs: ['--hide-scrollbars']});
const errors = [];
for (const [name, viewport] of [['1920', {width: 1920, height: 1000}], ['1600', {width: 1600, height: 900}], ['1536', {width: 1536, height: 900}], ['1366', {width: 1366, height: 900}], ['390', {width: 390, height: 844}]]) {
  const ctx = await browser.newContext({viewport, locale: 'ja-JP'});
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await ctx.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !/404|Not Found|ERR_FAILED|net::/i.test(m.text()) && errors.push('console: ' + m.text()));
  page.on('dialog', (d) => d.accept());
  await page.goto(`${site}/jutaku-mitsumori/index.html`);
  await page.getByRole('region', {name: '一覧から作成'}).waitFor();
  await page.locator('input[aria-label="取り込むファイル"]').setInputFiles(paths);
  const dlg = page.getByRole('dialog');
  await dlg.waitFor();
  await dlg.getByRole('button', {name: /^取り込む（\d+件）$/}).click();
  await dlg.waitFor({state: 'detached'});
  const big = page.getByRole('button', {name: '見積書・申請書を取り込む', exact: true});
  await big.waitFor();
  assert.equal(await big.count(), 1); // 上の段に小さなボタンは残さない
  await page.getByRole('cell', {name: '見本様邸', exact: true}).waitFor();
  const table = page.locator('table').first();
  const b = await big.boundingBox();
  const t = await table.boundingBox();
  const wrap = await page.locator('table').first().locator('xpath=..').boundingBox();
  if (viewport.width >= 1600) {
    assert.ok(b.x + b.width <= t.x, `左にある ${JSON.stringify(b)} ${JSON.stringify(t)}`);
    assert.ok(b.height >= 250, `縦長 ${b.height}`);
    assert.ok(b.width >= 200, `幅 ${b.width}`);
    // 「見積書・申請書を」「取り込む」で2行（言葉の途中で折れない）
    const words = await big.evaluate((el) => [...el.querySelectorAll('span.whitespace-nowrap')].map((w) => [w.textContent, w.getClientRects().length, Math.round(w.getBoundingClientRect().top), Math.round(w.getBoundingClientRect().right)]));
    const box = await big.evaluate((el) => Math.round(el.getBoundingClientRect().right));
    for (const [w, rects, , right] of words) {
      assert.equal(rects, 1, `「${w}」が折れている`);
      assert.ok(right <= box, `「${w}」が枠からはみ出す`);
    }
    assert.ok(words[1][2] > words[0][2], '「取り込む」は2行目');
    assert.ok(wrap.width >= 1200, `一覧の幅 ${wrap.width}`);
    assert.ok(Math.abs(b.y - t.y) < 4, `一覧と同じ高さから ${b.y} ${t.y}`);
    // 一覧の見出しは1行のまま（左の枠で表が狭くなって折れない）
    const heads = await page.locator('thead th').evaluateAll((els) => els.filter((e) => e.innerText.trim()).map((e) => [e.innerText.trim(), e.getBoundingClientRect().height]));
    for (const [h, height] of heads) assert.ok(height < 50, `見出し「${h}」が折れている ${height}`);
  } else {
    assert.ok(b.y + b.height <= t.y, `上にある ${JSON.stringify(b)} ${JSON.stringify(t)}`);
    assert.ok(b.width >= wrap.width - 2, `横いっぱい ${b.width} ${wrap.width}`);
    assert.ok(b.height >= 80, `高さ ${b.height}`);
  }
  const fontSize = await big.evaluate((el) => parseFloat(getComputedStyle(el.querySelector('span span:last-child')).fontSize));
  assert.ok(fontSize >= 18, `字の大きさ ${fontSize}`);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
  await page.screenshot({path: path.join(outDir, `import-big-${name}.png`)});
  // 押すとファイルを選ぶ（input が押される）
  const chooser = page.waitForEvent('filechooser');
  await big.click();
  await (await chooser).setFiles(paths.slice(0, 1));
  await dlg.waitFor();
  await dlg.getByRole('button', {name: 'やめる'}).click();
  await dlg.waitFor({state: 'detached'});
  await ctx.close();
  log(`${name}px：${viewport.width >= 1600 ? '一覧の左に縦長の大きな枠' : '一覧の上に横いっぱいの大きな枠'}・押すと選べる OK`);
}
await browser.close();
console.log('ERRORS:', errors.length ? errors.join('\n') : 'なし');
assert.deepEqual(errors, []);
