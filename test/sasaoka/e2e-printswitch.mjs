// 特定福祉用具の2つのタブで、印刷の画面を開いたまま上の段のほかのボタンを押したとき、押したものが前に出ること
// （ユーザーの話「見積もり印刷ボタンがおせない」2026-12-25：カタログの印刷の画面を開いたまま「見積書を印刷」を押すと、見積書の印刷の画面がカタログの下に出て、何も起きないように見えた）
// usage: node e2e-printswitch.mjs <サイトのURL（tokutei/ のビルドも要る）> <出力フォルダ>。お客様・商品は架空
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import path from 'node:path';

const [site, outDir] = process.argv.slice(2);
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];
const ctx = await browser.newContext({viewport: {width: 1720, height: 920}, locale: 'ja-JP'});
await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
await ctx.addInitScript(() => {
  localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'}));
  window.print = () => (window.__printed = (window.__printed ?? 0) + 1);
});
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
await page.goto(`${site}/jutaku-mitsumori/index.html`);
await page.getByRole('region', {name: '新規作成'}).getByRole('button', {name: '＋ 苅田町', exact: true}).click();
await page.getByRole('form', {name: '申請書'}).getByLabel('被保険者氏名').fill('見本 花子');
await page.waitForTimeout(800);
const f = page.frameLocator('iframe[data-tokutei]');
const top = (name) => page.getByRole('button', {name, exact: true}).first();

/** 開いている印刷の画面は1つだけで、その見出しが title。画面のまん中でいちばん前にある（下にかくれていない） */
const front = async (title, shot) => {
  await f.locator('.print-toolbar', {hasText: title}).waitFor({timeout: 15000});
  await page.waitForTimeout(400);
  if (shot) await page.screenshot({path: path.join(outDir, shot)});
  const r = await f.locator('body').evaluate(() => {
    const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    return {n: document.querySelectorAll('.print-overlay').length, top: el?.closest('.print-overlay')?.querySelector('.print-toolbar')?.textContent ?? '（印刷の画面ではない）'};
  });
  assert.ok(r.top.includes(title), `前に出ているのは「${r.top.slice(0, 20)}」（${title} のはず）`);
  assert.equal(r.n, 1, `${title} のほかの印刷の画面が開いたまま`);
};
const close = async () => {
  await f.locator('.print-toolbar').getByRole('button', {name: '閉じる', exact: true}).click();
  await f.locator('.print-overlay').first().waitFor({state: 'detached'}); // 1回で全部閉じる（下にもう1つ残らない）
  assert.equal(await f.locator('.print-overlay').count(), 0);
};

// ---- 🏷 販売見積書：カタログ → 見積書 → カタログ → 売上伝票
await page.getByRole('tab', {name: '🏷 販売見積書'}).click();
await f.getByLabel('商品名').first().waitFor({timeout: 30000});
await page.waitForTimeout(500);
await top('🖨 カタログを印刷').click();
await front('カタログ（介援隊）');
await top('🖨 見積書を印刷').click();
await front('見積書（A4縦）', 'switch-quote.png');
await f.locator('.print-toolbar').getByRole('button', {name: /印刷する/}).click();
assert.equal(await f.locator('body').evaluate(() => window.__printed), 1);
// 紙に出るのは見積書だけ（中の枠だけを印刷するので、枠の中で見る。外の画面は印刷のとき枠をかくす）
assert.equal(await f.getByLabel('見積書の印刷', {exact: true}).count(), 1);
assert.equal(await f.locator('.cat-sheet').count(), 0);
await top('🖨 カタログを印刷').click();
await front('カタログ（介援隊）');
await close();
await top('🖨 カタログを印刷').click();
await front('カタログ（介援隊）');
await top('🧾 売上伝票を作成').click();
await f.getByRole('dialog').waitFor();
assert.equal(await f.locator('.print-overlay').count(), 0, '売上伝票の窓がカタログの下にかくれる');
await page.keyboard.press('Escape');
console.log('• 販売見積書：カタログを開いたまま 見積書を印刷・売上伝票を作成 が前に出る／逆も OK');
// お知らせも印刷の画面の下にかくれない（商品がないとき・負担割合がないとき）
await page.reload();
await f.getByLabel('商品名').first().waitFor({timeout: 30000});
await page.waitForTimeout(500);
await top('🖨 カタログを印刷').click();
await front('カタログ（介援隊）');
await page.getByRole('link', {name: '📤 販売受注簿を作成'}).click();
const toast = f.getByText(/商品がありません|負担割合を選んでください/);
await toast.waitFor();
assert.ok(await toast.evaluate((el) => {
  const z = (e) => (e ? Math.max(Number(getComputedStyle(e).zIndex) || 0, z(e.parentElement)) : 0);
  return z(el) > z(document.querySelector('.print-overlay'));
}), 'お知らせが印刷の画面の下');
await close();
console.log('• お知らせはカタログの上に出る OK');

// ---- 🛁 特定福祉用具申請書：カタログ → 申請書 → カタログ
await page.getByRole('tab', {name: '🛁 特定福祉用具申請書'}).click();
await f.getByLabel('申請書のプレビュー').first().waitFor({timeout: 30000});
await page.waitForTimeout(1500);
await top('🖨 カタログを印刷').click();
await front('カタログ（介援隊）');
await top('🖨 申請書を印刷').click();
await front('申請書（A4縦）');
// チェックは書類の名前。委任状にチェックすると、そのページが上の帯のすぐ下に出る（ユーザーの指示「特定福祉用具の場合も委任状と出す 印刷しやすいようにする」2026-12-25）
{
  const group = f.getByRole('group', {name: '印刷するページ'});
  assert.deepEqual((await group.locator('label').allInnerTexts()).map((t) => t.trim()), ['事前申請書', '支給申請書', '委任状', '写真']);
  await page.screenshot({path: path.join(outDir, 'labels-1.png')});
  await group.getByRole('checkbox', {name: '事前申請書'}).uncheck();
  await group.getByRole('checkbox', {name: '委任状'}).check();
  await page.waitForTimeout(1200);
  await page.screenshot({path: path.join(outDir, 'labels-2.png')});
  const gap = await f.locator('.print-overlay').evaluate((o) => o.querySelector('[aria-label="申請書の印刷（委任状）"]').getBoundingClientRect().top - o.querySelector('.print-toolbar').getBoundingClientRect().bottom);
  assert.ok(gap >= 0 && gap < 30, `委任状へ飛ばない ${gap}`);
  assert.equal(await f.locator('.est-sheet:not(.est-skip)').count(), 1, '印刷は委任状だけ');
  await page.setViewportSize({width: 390, height: 844});
  await page.waitForTimeout(400);
  await page.screenshot({path: path.join(outDir, 'labels-phone.png')});
  assert.equal(await f.locator('.print-overlay').evaluate((o) => o.scrollWidth <= o.clientWidth + 1), true, 'スマホで横にはみ出す');
  await page.setViewportSize({width: 1720, height: 920});
}
await top('🖨 カタログを印刷').click();
await front('カタログ（介援隊）');
await close();
console.log('• 特定福祉用具申請書：カタログ ⇔ 申請書 OK');
assert.deepEqual(errors, []);
await browser.close();
console.log('e2e-printswitch: all OK');
