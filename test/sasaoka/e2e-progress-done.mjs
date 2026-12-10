// 受注残・進捗管理の売上済 ⇔ 売上見込みの施工済・納品済（progressDone.ts。ユーザーの指示「申請書の施工済みであったり納品済みの分に関して受注残に転記したときに、
// 受注残管理表の方では売上済みや施工済みって言うふうになっていませんので、その部分も連動するようにしてください。…もし仮に受注管理表で施工済みにした場合は、
// 申請書の方でも施工済みにするようにしてください」2026-12-10）：
//   受注残が書いた分（localStorage の taiyo-progress-done-v1）を、開いたとき・受注残が書いたとき（storage）に読み、受注残のほうが新しければ施工済・納品済を合わせる。
//   このアプリで変えた施工済・納品済と時刻は、受注残に渡すまとめ（taiyo-jutaku-sales-v1）に入る。
// usage: node e2e-progress-done.mjs <サイトのURL> <出力フォルダ>（サイトは太陽ポータルと同じ形）
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import path from 'node:path';
import {navItem} from './more.mjs';

const [site, outDir] = process.argv.slice(2);
const log = (...a) => console.log('•', ...a);
const browser = await chromium.launch();
const errors = [];
const now = new Date();
const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
const job = (id, customer, i, extra = {}) => ({
  id, month, customer, suffix: '様邸', staff: '', date: '', estDate: `${month}-0${i}`, address: '', note: '', insuredNo: '0000000000', insurer: 'yukuhashi', form: 'yukuhashi',
  overhead: null, overheadTarget: null, shikiri: true,
  places: [{id: `${id}-p`, name: '玄関', kind: 1, photo: 0, rows: [{id: `${id}-r`, kind: 'material', refId: null, name: '見本の手すり', code: 'S-0000', maker: '見本', unit: '本', price: 1000, qty: 1, listPrice: 2000}]}],
  createdAt: i, updatedAt: i, ...extra,
});
// 見本一：受注残で売上済（受注残のほうが新しい）→ 施工済に。見本二：このアプリでそのあと施工済にした → 受注残の未売上は使わない
const JOBS = [job('j1', '見本一', 1), job('j2', '見本二', 2, {sekoDone: true, sekoDoneAt: 50})];
// 特定福祉用具の案件（見本）：状態は承認（まだ納品していない）
const SALE = {
  id: 's-mihon', customer: '見本 花子', staff: '', insurer: 'yukuhashi', burdenRatio: 1, payMethod: '受領委任払い', status: '承認', deliveryDate: `${month}-05`,
  items: [{id: 'i1', productId: null, name: '見本のシャワーチェア', maker: '見本', code: 'M-0000', tais: '', category: '入浴補助用具', sub: '', unit: '台', supplier: '', taxType: '10%', listPrice: 10000, cost: 0, qty: 1, discountRate: 20, unitPrice: null, reason: ''}],
  createdAt: 1, updatedAt: 1,
};
const PUSH = {v: 1, offices: {行橋営業所: {'jutaku:j1': {done: true, at: 100}, 'jutaku:j2': {done: false, at: 10}, 'tokutei:s-mihon': {done: true, at: 100}}, 苅田営業所: {'jutaku:j2': {done: false, at: 999}}}};

const ctx = await browser.newContext({viewport: {width: 1366, height: 900}, locale: 'ja-JP'});
await ctx.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
page.on('dialog', (d) => d.accept());
await page.goto(`${site}/sasaoka/index.html`);
await page.getByRole('navigation').first().waitFor();
await page.evaluate(
  ({jobs, sales, push}) =>
    Promise.all(
      [['taiyo-sasaoka-shikiri', 'jobs', jobs], ['taiyo-tokutei', 'sales', sales]].map(
        ([db, key, value]) =>
          new Promise((resolve) => {
            const req = indexedDB.open(db, 1);
            req.onupgradeneeded = () => req.result.createObjectStore('kv');
            req.onsuccess = () => {
              const tx = req.result.transaction('kv', 'readwrite');
              tx.objectStore('kv').put(value, key);
              tx.objectStore('kv').put('seed-' + Date.now(), 'stamp:' + key);
              tx.oncomplete = () => {
                req.result.close();
                resolve(null);
              };
            };
          }),
      ),
    ).then(() => localStorage.setItem('taiyo-progress-done-v1', JSON.stringify(push))),
  {jobs: JOBS, sales: [SALE], push: PUSH},
);
await page.reload();
const summary = () => page.evaluate(() => JSON.parse(localStorage.getItem('taiyo-jutaku-sales-v1') || 'null'));
const rowOf = async (id) => (await summary())?.rows.find((r) => r.id === id);

// 開いたら：見本一は施工済に（特定福祉用具の案件は、特定福祉用具のまとめが届いてから）
await page.getByText('受注残・進捗管理で売上済・未売上にした 1件を、施工済・納品済に合わせました').waitFor({timeout: 10000});
await page.waitForFunction(() => JSON.parse(localStorage.getItem('taiyo-jutaku-sales-v1') || 'null')?.rows.find((r) => r.id === 'j1')?.done === true);
assert.deepEqual([(await rowOf('j1')).done, (await rowOf('j1')).doneAt], [true, 100]);
assert.deepEqual([(await rowOf('j2')).done, (await rowOf('j2')).doneAt], [true, 50]); // このアプリのほうが新しい（苅田営業所の分は読まない）
// 売上見込み：見えない枠で特定福祉用具のアプリがまとめを書く → 納品済に合わせる
await (await navItem(page, '📈 売上見込みを確認する')).click();
await page.getByRole('checkbox', {name: '見本 花子様を納品済にする'}).waitFor({timeout: 15000});
await page.getByText('受注残・進捗管理で売上済・未売上にした 1件を、施工済・納品済に合わせました').first().waitFor({timeout: 15000});
await page.waitForFunction(() => JSON.parse(localStorage.getItem('taiyo-jutaku-sales-v1') || 'null')?.tokuteiDone?.['s-mihon'] === true);
assert.equal(await page.getByRole('checkbox', {name: '見本 花子様を納品済にする'}).isChecked(), true);
assert.equal(await page.getByRole('checkbox', {name: '見本一様邸を施工済にする'}).isChecked(), true);
assert.equal(await page.getByRole('checkbox', {name: '見本二様邸を施工済にする'}).isChecked(), true);
assert.equal((await summary()).tokuteiDoneAt['s-mihon'], 100);
await page.screenshot({path: path.join(outDir, 'progress-done-1.png')});
log('受注残の売上済 → 施工済・納品済（時刻の新しいほう・営業所ごと）OK');

// このアプリで施工済を外す → まとめに未施工と変えた時刻（受注残はこれで未売上に戻す）
const before = Date.now();
await page.getByRole('checkbox', {name: '見本一様邸を施工済にする'}).uncheck();
await page.waitForFunction(() => JSON.parse(localStorage.getItem('taiyo-jutaku-sales-v1') || 'null')?.rows.find((r) => r.id === 'j1')?.done === false);
assert.ok((await rowOf('j1')).doneAt >= before);
// 古い受注残の分（時刻 100）を読み直しても、施工済には戻らない
await page.evaluate(() => window.dispatchEvent(new Event('focus')));
await page.waitForTimeout(500);
assert.equal(await page.getByRole('checkbox', {name: '見本一様邸を施工済にする'}).isChecked(), false);
// 受注残（別のタブ）でそのあと売上済にした → storage のできごとで施工済に
await page.evaluate((at) => {
  const v = JSON.stringify({v: 1, offices: {行橋営業所: {'jutaku:j1': {done: true, at}}}});
  localStorage.setItem('taiyo-progress-done-v1', v);
  window.dispatchEvent(new StorageEvent('storage', {key: 'taiyo-progress-done-v1'}));
}, Date.now() + 1000);
await page.waitForFunction(() => JSON.parse(localStorage.getItem('taiyo-jutaku-sales-v1') || 'null')?.rows.find((r) => r.id === 'j1')?.done === true);
assert.equal(await page.getByRole('checkbox', {name: '見本一様邸を施工済にする'}).isChecked(), true);
// 読み直しても、施工済と時刻は残る
await page.waitForTimeout(800);
await page.reload();
await (await navItem(page, '📈 売上見込みを確認する')).click();
await page.getByRole('checkbox', {name: '見本一様邸を施工済にする'}).waitFor();
assert.equal(await page.getByRole('checkbox', {name: '見本一様邸を施工済にする'}).isChecked(), true);
assert.ok((await rowOf('j1')).doneAt > before);
log('施工済を外す → まとめに時刻・受注残で売上済（新しい）→ 施工済・読み直しても残る OK');

assert.deepEqual(errors, []);
await browser.close();
console.log('e2e-progress-done OK');
