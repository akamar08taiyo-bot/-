// 数字・日本語の打ち込み（2026-12-25 のデバッグ）：
//   ① 遅いパソコンで、金額の欄へ Tab で移りながら続けて打っても、打った通りに入る（前は「3000」が「00」になったり、前の数字のうしろに足されたりした。ui.tsx の selectNumber）
//   ② 「今年度の残り」も、Tab で入って打つと前の数字と置きかわる
//   ③ 郵便番号・住所を全角（日本語の変換中）のまま打っても、同じ字が2回入らない（SaleEditor.tsx の composing）
// 使い方：npm run -s build:tokutei のあと  node test/tokutei/e2e-typing.mjs [出力フォルダ]

import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node22/lib/node_modules/playwright/index.mjs');
const dist = new URL('../../dist-tokutei/', import.meta.url).pathname;
const server = createServer((req, res) => {
  const file = (req.url ?? '/').split('?')[0].endsWith('/version.json') ? 'version.json' : 'index.html';
  res.writeHead(200, {'content-type': file.endsWith('.json') ? 'application/json' : 'text/html; charset=utf-8'});
  res.end(readFileSync(join(dist, file)));
});
const port = Number(process.env.E2E_PORT ?? 5207);
await new Promise((r) => server.listen(port, r));

const browser = await chromium.launch();
const errors = [];
try {
  const ctx = await browser.newContext({viewport: {width: 1366, height: 900}, locale: 'ja-JP'});
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await ctx.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => void d.accept());
  await page.goto(`http://localhost:${port}/tokutei/`);
  await page.getByRole('button', {name: '＋ 北九州市'}).first().click();
  await page.getByRole('textbox', {name: 'お客様名', exact: true}).fill('見本 花子');
  await page.getByLabel('商品名').first().fill('見本いす');
  const cdp = await ctx.newCDPSession(page);

  // ① 定価 → 割引率 → 販売単価 → 販売単価（税込）
  const first = page.getByLabel('定価', {exact: true}).first();
  for (const [slow, gap] of [[1, 60], [6, 90], [12, 45]]) {
    await cdp.send('Emulation.setCPUThrottlingRate', {rate: slow});
    for (const text of ['3000', '3111', '3222']) {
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
      const keys = []; // キーは画面の用意を待たずに届く
      for (let i = 0; i < 4; i++) {
        for (const k of [...text, 'Tab']) {
          keys.push(page.keyboard.press(k));
          await new Promise((r) => setTimeout(r, gap));
        }
      }
      await Promise.all(keys);
      await page.waitForTimeout(300);
      assert.deepEqual((await page.evaluate(() => window.__got)).slice(0, 4), [text, text, text, text], `遅さ${slow}・${gap}ms`);
    }
    console.log(`遅さ${slow}・${gap}ms ごとに打っても、打った通りの数字 OK`);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', {rate: 1});

  // ② 今年度の残り
  const rest = page.getByLabel('今年度の残り', {exact: true}).first();
  await rest.fill('60000');
  await rest.blur();
  await page.waitForTimeout(100);
  await rest.evaluate((e) => {
    const f = [...document.querySelectorAll('input,select,button,textarea')].filter((x) => x.tabIndex >= 0 && x.offsetParent);
    f[f.indexOf(e) - 1].focus();
  });
  await page.keyboard.press('Tab');
  await page.waitForTimeout(100);
  await page.keyboard.type('5000', {delay: 40});
  await page.keyboard.press('Tab');
  assert.equal(await rest.inputValue(), Number(5000).toLocaleString('ja-JP'));
  console.log('今年度の残り：Tab で入って打つと置きかわる OK');

  // ③ 郵便番号・住所（1字ずつ変換中 → 確定）
  const type = async (text) => {
    const c = [...text];
    for (let i = 1; i <= c.length; i++) {
      const t = c.slice(0, i).join('');
      await cdp.send('Input.imeSetComposition', {text: t, selectionStart: t.length, selectionEnd: t.length});
      await page.waitForTimeout(20);
    }
    await cdp.send('Input.insertText', {text});
    await page.waitForTimeout(150);
  };
  for (const tab of [null, /^📄 申請書/]) {
    if (tab) await page.getByRole('button', {name: tab}).or(page.getByRole('tab', {name: tab})).first().click();
    const zip = page.getByLabel('郵便番号', {exact: true}).first();
    const address = page.getByLabel('住所', {exact: true}).first();
    await zip.fill('');
    await address.fill('');
    await zip.fill('');
    await zip.focus();
    await type('８２４０００５');
    assert.deepEqual([await zip.inputValue(), await address.inputValue()], ['824-0005', '福岡県行橋市中央']);
    await address.focus();
    await address.press('End');
    await type('一丁目');
    assert.equal(await address.inputValue(), '福岡県行橋市中央一丁目'); // 番地はうしろに足す
    await address.fill('福岡県行橋市中央');
    await address.press('End');
    await type('福岡県行橋市行事');
    assert.deepEqual([await address.inputValue(), await zip.inputValue()], ['福岡県行橋市行事', '824-0001']); // 頭から打ち直しても2回にならない
  }
  console.log('郵便番号・住所：全角の変換中のまま打っても2回入らない OK');
  assert.deepEqual(errors, []);
  console.log('ok: 数字・日本語の打ち込み');
} finally {
  await browser.close();
  server.close();
}
