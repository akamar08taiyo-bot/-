// 保存場所（IndexedDB）の接続がブラウザに切られたあとに直した値も、保存される（iPad・iPhone で画面を裏に回したあとなど。2026-12-25 のデバッグ）。
//   前は切れた接続を持ったままで、読み込み直すまで保存がみな失敗し、直した内容が消えた（src/sasaoka/idb.ts）
// usage: node e2e-dbclose.mjs <サイトのURL> <出力フォルダ>
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import {oldList} from './more.mjs';
const [site] = process.argv.slice(2);
const browser = await chromium.launch();
const errors = [];
for (const notice of [true, false]) {
  const ctx = await browser.newContext({locale: 'ja-JP', viewport: {width: 1180, height: 820}, hasTouch: true});
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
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
  await page.goto(`${site}/jutaku-mitsumori/index.html`);
  await page.getByRole('button', {name: /サンプルで試す/}).click();
  const form = page.getByRole('form', {name: '申請書'});
  const toForm = async () => {
    await page.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
    await form.waitFor();
  };
  const open = async () => {
    await oldList(page);
    await page.getByRole('cell', {name: /（サンプル）山田様邸/}).click();
    await toForm();
  };
  await open();
  await page.waitForTimeout(1500);
  assert.ok((await page.evaluate((n) => window.__cut(n), notice)) > 0, '切る接続がある');
  const tel = form.getByLabel('電話番号').first();
  await tel.fill('0930000001');
  await tel.blur();
  await page.waitForTimeout(1500);
  assert.doesNotMatch(await page.locator('body').innerText(), /保存できません/);
  await page.reload();
  await open();
  assert.equal((await tel.inputValue()).replace(/\D/g, ''), '0930000001', `切れたあとに直した電話番号が残る（知らせ${notice ? 'あり' : 'なし'}）`);
  await ctx.close();
}
await browser.close();
assert.deepEqual(errors, []);
console.log('OK 保存場所の接続が切れても保存される');
