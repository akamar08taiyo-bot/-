// 住宅改修 見積書作成：工事見積書の画面の右の「仕切単価」の欄（ユーザーの指示「この見積もりの中にも仕切り入力をできるようにしてください」2026-12-09）を確かめる：
// 部材は仕切価格・施工費は手間の仕切の合計を出す／仕切価格のない部材は「空欄」／打つと様邸の行の仕切価格になり、見積書の金額は変わらない／
// Delete で空欄・Ctrl+Z で戻る／Enter で下の行の仕切へ／仕切り計算表に同じ値／印刷には出ない／広域連合用の書式にも出る
// usage: node e2e-cost.mjs <サイトのURL> <出力フォルダ>
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import path from 'node:path';
import {cellAt, navItem, newFromList} from './more.mjs';

const [site, outDir] = process.argv.slice(2);
const log = (...a) => console.log('•', ...a);
const y = (n) => n.toLocaleString('ja-JP');
const browser = await chromium.launch();
const errors = [];
const ctx = await browser.newContext({viewport: {width: 1600, height: 1000}, locale: 'ja-JP'});
await ctx.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
page.on('dialog', (d) => d.accept());
await page.goto(`${site}/jutaku-mitsumori/index.html`);
await page.getByRole('button', {name: /サンプルで試す/}).click(); // 見本の部材リスト（木の手すりは仕切価格 10000）と取付手間
await newFromList(page, '行橋市');
await page.getByRole('tab', {name: '📋 工事見積書'}).click();

const sheet = page.getByRole('region', {name: '見積書', exact: true});
await sheet.waitFor();
const input = sheet.locator('textarea.sheet-input');
const cell = (key) => cellAt(sheet.locator(`[data-edit="${key}"]`).first());
const selected = () => input.getAttribute('aria-label');
const row = (text) => sheet.locator('.form-page tr[data-rows]', {hasText: text}).first();
const tds = async (text) => (await row(text).locator('td').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
const costCell = (text) => row(text).locator('td.sheet-cost');
const costKey = (text) => costCell(text).getAttribute('data-edit');
// 選んでいる欄の上には見えない入力欄があるので、その欄を選んでいるときは入力欄を押す（人が押すのと同じ）
const pick = (k) => cell(k).click({timeout: 2000}).catch(() => input.click());
const typeIn = async (k, text, end = 'Enter') => {
  await pick(k);
  await page.keyboard.type(text);
  if (end) await page.keyboard.press(end);
  await page.waitForTimeout(60);
};

await page.keyboard.type('見本 花子');
await page.keyboard.press('Enter');

// ---------------- 見出し：用紙の右の外に「仕切単価（印刷しない）」
const head = sheet.locator('th.sheet-cost-head').first();
assert.match(await head.innerText(), /仕切単価[\s\S]*印刷しない/);
{
  const paper = await sheet.locator('.form-page').first().boundingBox();
  const hb = await head.boundingBox();
  assert.ok(hb.x > paper.x + paper.width, `仕切の欄が用紙の中にある head=${hb.x} paper=${paper.x + paper.width}`);
}
log('仕切単価の欄は用紙の右の外OK');

// ---------------- 部材（部材リストから）：仕切価格を出す
await typeIn('new:work', '1', 'Tab');
await page.keyboard.type('浴室');
await page.keyboard.press('Tab');
await page.keyboard.type('手すり');
await page.keyboard.press('ArrowDown');
await page.keyboard.press('ArrowDown');
await page.keyboard.press('Tab');
await page.keyboard.type('60cm');
await page.keyboard.press('Enter');
assert.equal((await costCell('木の手すり').innerText()).trim(), y(10000));
log('部材リストの部材は仕切価格を出すOK');

// ---------------- 同上施工費（金額を打った施工費）：仕切は手間の仕切の合計
await typeIn('new:text', '同上施工費', 'Tab');
await page.keyboard.type('2000');
await page.keyboard.press('Enter');
assert.equal((await costCell('同上施工費').innerText()).trim(), y(2000));

// ---------------- リストにない部材：仕切価格は「空欄」
await typeIn('new:text', '手すりカバー', 'Tab');
await page.keyboard.type('2');
await page.keyboard.press('Tab');
await page.keyboard.type('個');
await page.keyboard.press('Enter');
const cover = (await row('手すりカバー').getAttribute('data-rows')).trim();
await typeIn(`line:${cover}:note`, '3000');
const before = await tds('手すりカバー');
assert.equal((await costCell('手すりカバー').innerText()).trim(), '');
assert.match((await costCell('手すりカバー').getAttribute('class')) ?? '', /missing/);
assert.equal(await costCell('手すりカバー').evaluate((el) => getComputedStyle(el, '::after').content), '"空欄"');
await page.screenshot({path: path.join(outDir, 'cost-1-blank.png')});
log('仕切価格のない部材は「空欄」OK');

// ---------------- 仕切を打つ：仕切単価の欄に入り、見積書の金額は変わらない。Enter で下の行（同じ列）へ
await typeIn(await costKey('木の手すり'), '9000', null);
assert.equal(await selected(), '仕切単価（印刷・Excel には出ません）');
await page.keyboard.press('Enter');
assert.equal((await costCell('木の手すり').innerText()).trim(), y(9000));
assert.equal(await selected(), '仕切単価（印刷・Excel には出ません）'); // 下の同上施工費の仕切へ
await page.keyboard.type('1500');
await page.keyboard.press('Enter');
await page.keyboard.type('1200');
await page.keyboard.press('Enter');
assert.equal((await costCell('同上施工費').innerText()).trim(), y(1500));
assert.equal((await costCell('手すりカバー').innerText()).trim(), y(1200));
assert.doesNotMatch((await costCell('手すりカバー').getAttribute('class')) ?? '', /missing/);
assert.deepEqual((await tds('手すりカバー')).slice(0, 13), before.slice(0, 13), '見積書の欄が変わった');
assert.deepEqual((await tds('同上施工費')).slice(2, 7), ['同上施工費', '1', '式', y(2000), y(2000)]);
const rail = await tds('木の手すり');
assert.deepEqual(rail.slice(3, 7), ['0.15', '本', y(16000), y(2400)]); // 見積の単価は定価×0.8 のまま
await page.screenshot({path: path.join(outDir, 'cost-2-typed.png')});
log('仕切を打つと仕切単価に入る・見積書の金額は変わらない・Enter で下へOK');

// ---------------- 文字は入れない・Delete で空欄・Ctrl+Z で戻る
await typeIn(await costKey('手すりカバー'), 'あ');
assert.equal((await costCell('手すりカバー').innerText()).trim(), y(1200));
await page.getByText('仕切は数字で入れてください').waitFor();
await pick(await costKey('手すりカバー'));
await page.keyboard.press('Delete');
assert.equal((await costCell('手すりカバー').innerText()).trim(), '');
await page.keyboard.press('ControlOrMeta+z');
assert.equal((await costCell('手すりカバー').innerText()).trim(), y(1200));
log('文字は入れない・Delete で空欄・Ctrl+Z で戻るOK');

// ---------------- 印刷の画面には出ない
await page.getByRole('button', {name: '🖨 見積書を印刷'}).first().click();
const overlay = page.locator('.print-overlay');
await overlay.waitFor();
await overlay.locator('.form-page').first().waitFor();
assert.equal(await overlay.locator('.sheet-cost, .sheet-cost-head').count(), 0);
assert.ok(!(await overlay.innerText()).includes('仕切単価'));
await page.getByRole('button', {name: /閉じる/}).first().click();
await overlay.waitFor({state: 'detached'});
log('印刷には出ないOK');

// ---------------- 広域連合用の書式にも出る（同じ仕切）
await typeIn('job:address', '福岡県築上郡築上町椎田');
await page.getByRole('button', {name: '保険者を広域連合にする'}).click();
await sheet.locator('.form-page', {hasText: '内訳書　様式'}).first().waitFor();
assert.match(await sheet.locator('th.sheet-cost-head').first().innerText(), /仕切単価/);
assert.equal((await costCell('手すりカバー').innerText()).trim(), y(1200));
assert.equal((await costCell('木の手すり').innerText()).trim(), y(9000));
{
  const paper = await sheet.locator('.form-page').first().boundingBox();
  const hb = await sheet.locator('th.sheet-cost-head').first().boundingBox();
  assert.ok(hb.x > paper.x + paper.width, '広域連合用：仕切の欄が用紙の中にある');
}
await page.screenshot({path: path.join(outDir, 'cost-3-kouiki.png')});
log('広域連合用にも出るOK');

// ---------------- 仕切り計算表も同じ値（同じ行の仕切価格）：9000×0.15本＝1350、カバー 1200×2＝2400、手間 1500
await page.waitForTimeout(600); // 自動保存を待つ
await (await navItem(page, '🧾 工務店請求書を確認する')).click();
await page.getByRole('cell', {name: '見本 花子様邸', exact: true}).click();
await page.waitForURL(/#tab=invoice&job=/);
const shikiri = await page.locator('aside table').innerText();
assert.ok(shikiri.includes(y(1350 + 2400)) && shikiri.includes(y(1500)), shikiri);
log('仕切り計算表に同じ値OK');

console.log('\nERRORS:', errors.length ? errors : 'なし');
await browser.close();
if (errors.length) process.exit(1);
