// 保存場所（IndexedDB）の接続がブラウザに切られたあとに直した値も、保存される（iPad・iPhone で画面を裏に回したあとなど。2026-12-25 のデバッグ）。
//   前は切れた接続を持ったままで、読み込み直すまで保存がみな失敗し、直した内容が消えた（src/tokutei/idb.ts）
// 使い方：npm run -s build:tokutei のあと  node test/tokutei/e2e-dbclose.mjs [出力フォルダ]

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
const port = Number(process.env.E2E_PORT ?? 5208);
await new Promise((r) => server.listen(port, r));

const browser = await chromium.launch();
const errors = [];
try {
  for (const notice of [true, false]) {
    const ctx = await browser.newContext({viewport: {width: 1180, height: 820}, hasTouch: true, locale: 'ja-JP'});
    await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
    await ctx.addInitScript(() => {
      localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'}));
      const open = IDBFactory.prototype.open;
      const dbs = [];
      IDBFactory.prototype.open = function (...a) {
        const r = open.apply(this, a);
        r.addEventListener('success', () => dbs.push(r.result));
        return r;
      };
      // ブラウザが切ったのと同じにする（notice＝close の知らせも出す）
      window.__cut = (notice) => {
        const list = dbs.splice(0);
        for (const db of list) {
          db.close();
          if (notice) db.dispatchEvent(new Event('close'));
        }
        return list.length;
      };
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => void d.accept());
    await page.goto(`http://localhost:${port}/tokutei/`);
    await page.getByRole('button', {name: '＋ 行橋市'}).first().click();
    const name = page.getByRole('textbox', {name: 'お客様名', exact: true});
    await name.fill('見本 花子');
    await page.waitForTimeout(1500);
    assert.ok((await page.evaluate((n) => window.__cut(n), notice)) > 0, '切る接続がある');
    await name.fill('見本 一郎');
    await name.blur();
    await page.waitForTimeout(1500);
    assert.doesNotMatch(await page.locator('body').innerText(), /保存できません/);
    await page.reload();
    await page.getByText('見本 一郎').first().waitFor({timeout: 8000});
    await ctx.close();
  }
  assert.deepEqual(errors, []);
  console.log('OK 保存場所の接続が切れても保存される');
} finally {
  await browser.close();
  server.close();
}
