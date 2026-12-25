// 遅いパソコンで、数字の欄（施工費の単価の表）へ Tab で移りながら続けて打っても、打った通りに入る（2026-12-25 のデバッグ。
//   前は欄に入って次の描画のあとに前の数字を選んでいたので、「3000」が「00」になったり、前の数字のうしろに足されたりした。components/ui.tsx の selectNumber）
// usage: node e2e-number.mjs <サイトのURL> <出力フォルダ>
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import {navItem} from './more.mjs';
const [site] = process.argv.slice(2);
const browser = await chromium.launch();
const errors = [];
const ctx = await browser.newContext({locale: 'ja-JP', viewport: {width: 1366, height: 900}});
await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
await ctx.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => void d.accept());
await page.goto(`${site}/jutaku-mitsumori/index.html`);
await page.getByRole('button', {name: /サンプルで試す/}).click();
await (await navItem(page, /部材・施工費マスタ/)).click();
await page.getByRole('tab', {name: /^施工費（/}).click();
const cdp = await ctx.newCDPSession(page);
for (const [slow, gap] of [[1, 60], [6, 90], [12, 45]]) {
  await cdp.send('Emulation.setCPUThrottlingRate', {rate: slow});
  for (const text of ['3000', '3111', '3222']) {
    const first = page.getByLabel(/(?<!見積)の単価$/).first();
    await page.evaluate(() => document.activeElement?.blur());
    await page.waitForTimeout(100);
    await first.focus();
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      window.__got = [];
      window.__off?.();
      const f = (e) => window.__got.push(e.target.value);
      document.addEventListener('focusout', f, true);
      window.__off = () => document.removeEventListener('focusout', f, true);
    });
    // 仕切りの単価 → 見積の単価 → メモ の3つに、間をあけずに打つ（キーは画面の用意を待たずに届く）
    const keys = [];
    for (let i = 0; i < 3; i++) {
      for (const k of [...text, 'Tab']) {
        keys.push(page.keyboard.press(k));
        await new Promise((r) => setTimeout(r, gap));
      }
    }
    await Promise.all(keys);
    await page.waitForTimeout(300);
    assert.deepEqual((await page.evaluate(() => window.__got)).slice(0, 2), [text, text], `遅さ${slow}・${gap}ms`);
  }
  console.log(`• 遅さ${slow}・${gap}ms ごとに打っても、打った通りの数字 OK`);
}
await browser.close();
assert.deepEqual(errors, []);
console.log('e2e-number: all OK');
