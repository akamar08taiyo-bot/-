// 携帯の幅（390px・360px）で、画面が横に広がらない・ボタンと欄が重ならない（2026-12-25 のデバッグ）：
//   ① 🏷 販売見積書に商品を入れると出る「売上月」が、「見積書を印刷」に重なって画面が横に広がっていた（JobHeader.tsx の3つ並べる指定）
//   ② 売上見込み・工務店請求書の月の欄が縮まず、360px の画面が横に広がっていた
// usage: node e2e-narrow.mjs <サイトのURL> <出力フォルダ>
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import {navItem, oldList} from './more.mjs';
const [site, out] = process.argv.slice(2);
const browser = await chromium.launch();
const errors = [];
for (const width of [390, 360]) {
  const ctx = await browser.newContext({locale: 'ja-JP', viewport: {width, height: 800}, isMobile: true, hasTouch: true});
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  await ctx.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => void d.accept());
  await page.goto(`${site}/jutaku-mitsumori/index.html`);
  await page.getByRole('button', {name: /サンプルで試す/}).click();
  const fits = async (name) => {
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `${width}px ${name} が横に広がらない`);
  };
  for (const name of [/売上見込みを確認する/, /工務店請求書を確認する/]) {
    await (await navItem(page, name)).click();
    await fits(name.source);
  }
  await oldList(page);
  await page.getByRole('cell', {name: /（サンプル）山田様邸/}).click();
  await page.getByRole('tab', {name: '🏷 販売見積書'}).click();
  await page.frameLocator('iframe[data-tokutei]').getByLabel('商品名', {exact: true}).last().fill('見本いす');
  const month = page.getByLabel('売上月');
  await month.waitFor();
  await fits('販売見積書');
  const label = await page.locator('label', {has: month}).boundingBox();
  for (const b of await page.getByRole('group', {name: '保存・印刷'}).getByRole('button').all()) {
    const q = await b.boundingBox();
    const w = Math.min(q.x + q.width, label.x + label.width) - Math.max(q.x, label.x);
    const h = Math.min(q.y + q.height, label.y + label.height) - Math.max(q.y, label.y);
    assert.ok(w <= 1 || h <= 1, `${width}px 売上月と「${await b.innerText()}」が重ならない`);
  }
  if (out) await page.screenshot({path: `${out}/narrow-${width}.png`});
  await ctx.close();
}
await browser.close();
assert.deepEqual(errors, []);
console.log('OK 携帯の幅で横に広がらない・重ならない');
