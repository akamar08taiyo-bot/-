// 住宅改修申請書の「白紙に戻す」と、理由書の「理由書を取り込む」（ユーザーの指示「住宅改修申請書のほうにも、白紙に戻すボタンを設置する」
// 「理由書を取り込むボタンも設置する」2026-12-09）：
//   サンプルの様邸 → 📝 住宅改修申請書の上の段に「白紙に戻す」（いつも出ている）→ 押すと申請書の日付が消え、お客様名・見積書の明細は残る
//   📄 理由書 → 1366px は上の段の右の端、1920px は左の余白の大きな欄に「理由書を取り込む」→ 見積書の Excel は理由書ではないと知らせる →
//   見本の理由書の Excel を選ぶと確かめの窓（お客様名がちがう知らせ）→ 取り込むと身体状況などがファイルの内容になる。データはどれも見本
// usage: node e2e-riyu-import.mjs <サイトのURL> <出力フォルダ>
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';

const {importFiles} = await import('./importFixture.ts');
const [site, outDir] = process.argv.slice(2);
const log = (...a) => console.log('•', ...a);
const dir = path.join(outDir, 'riyu-import-files');
mkdirSync(dir, {recursive: true});
const file = (name) => {
  const f = importFiles().files.find((x) => x.name === name);
  const p = path.join(dir, name);
  writeFileSync(p, f.bytes);
  return p;
};
const riyuFile = file('見本花子様住宅改修理由書.xlsx');
const estimateFile = file('見本花子様住宅改修見積書.xlsx');

const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];
const ctx = await browser.newContext({viewport: {width: 1366, height: 900}, locale: 'ja-JP'});
await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
await ctx.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && !/404|Not Found|ERR_FAILED|net::/i.test(m.text()) && errors.push('console: ' + m.text()));
const dialogs = [];
page.on('dialog', (d) => {
  dialogs.push(d.message());
  void d.accept();
});
await page.goto(`${site}/jutaku-mitsumori/index.html`);
await page.getByRole('button', {name: /サンプルで試す/}).click();
await page.getByRole('row', {name: /（サンプル）山田様邸/}).getByRole('cell', {name: /山田様邸/}).first().click();
await page.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
const form = page.getByRole('form', {name: '申請書'});
await form.waitFor();

// ---------------------------------------------------------------- 住宅改修申請書の白紙に戻す
const others = page.getByRole('group', {name: 'そのほかの操作'});
const blank = others.getByRole('button', {name: '白紙に戻す', exact: true});
await blank.waitFor();
assert.ok(await blank.isVisible(), '住宅改修申請書の上の段に「白紙に戻す」がない');
const end = form.getByLabel(/^(完了予定日|完成予定日|完成日)$/);
await end.first().fill('2026-12-20');
const customer = await form.getByRole('textbox', {name: '被保険者氏名'}).inputValue();
await page.getByRole('tab', {name: '📋 工事見積書'}).click();
await page.locator('table').first().waitFor();
const sheetBefore = await page.locator('table').first().innerText();
assert.ok(/\d/.test(sheetBefore));
await page.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
await form.waitFor();
await blank.click();
await page.getByText('申請書を白紙に戻しました').waitFor();
assert.ok(dialogs.at(-1)?.includes('お客様の情報と見積書の明細は残ります'), dialogs.at(-1));
assert.equal(await form.getByRole('textbox', {name: '被保険者氏名'}).inputValue(), customer, 'お客様名は残る');
assert.equal(await end.first().inputValue(), '', '完了予定日は消える');
await page.getByRole('tab', {name: '📋 工事見積書'}).click();
await page.locator('table').first().waitFor();
assert.equal(await page.locator('table').first().innerText(), sheetBefore, '見積書の明細は残る');
await page.screenshot({path: path.join(outDir, 'riyu-import-01-shinsei-blank.png')});
log('住宅改修申請書の白紙に戻す：お客様名・見積書の明細は残り、完了予定日は消える OK');

// ---------------------------------------------------------------- 理由書を取り込む（1366px：上の段の右の端）
await page.getByRole('tab', {name: '📄 理由書'}).click();
const riyu = page.getByRole('form', {name: '理由書'});
await riyu.waitFor();
const drop = page.getByRole('button', {name: '理由書を取り込む'});
await drop.waitFor();
assert.equal(await drop.count(), 1);
await page.evaluate(() => scrollTo(0, 0));
await page.screenshot({path: path.join(outDir, 'riyu-import-02a-header.png'), clip: {x: 0, y: 0, width: 1366, height: 260}});
const input = page.locator('input[type=file][accept=".xlsx"]');
// 見積書の Excel は理由書ではない
await input.setInputFiles(estimateFile);
await page.getByText(/は理由書ではありません/).waitFor();
assert.equal(await page.getByRole('dialog').count(), 0);
// 理由書の Excel
await riyu.getByRole('textbox', {name: '利用者の身体状況'}).fill('前の身体状況');
await riyu.getByRole('textbox', {name: '介護状況'}).fill('前の介護状況');
await input.setInputFiles(riyuFile);
const dlg = page.getByRole('dialog', {name: '理由書を取り込む'});
await dlg.waitFor();
const text = await dlg.innerText();
for (const s of ['見本花子様住宅改修理由書.xlsx', '見本 花子様の理由書', '上書き', '現在の「']) assert.ok(text.includes(s), `${s} がない：${text}`);
await page.screenshot({path: path.join(outDir, 'riyu-import-02-confirm.png')});
await dlg.getByRole('button', {name: 'この理由書に取り込む'}).click();
await dlg.waitFor({state: 'detached'});
await page.getByText('理由書を取り込みました').waitFor();
assert.equal(await riyu.getByRole('textbox', {name: '利用者の身体状況'}).inputValue(), '右片麻痺がある。'); // ファイルに書いてある項目は上書き
assert.equal(await riyu.getByRole('textbox', {name: '介護状況'}).inputValue(), '前の介護状況'); // ファイルで空の項目は今のまま
await page.screenshot({path: path.join(outDir, 'riyu-import-03-done.png')});
log('理由書を取り込む（1366px）：理由書でないファイルは知らせる・確かめの窓・書いてある項目は上書き・空の項目は今のまま OK');

// ---------------------------------------------------------------- 広い画面は左の余白の大きな欄
await page.setViewportSize({width: 1920, height: 1000});
await page.waitForTimeout(300);
const big = page.getByRole('button', {name: '理由書を取り込む'});
await big.waitFor();
assert.equal(await big.count(), 1);
const box = await big.boundingBox();
const formBox = await riyu.boundingBox();
assert.ok(box.x + box.width <= formBox.x, `大きな欄が理由書の左の余白にない：${JSON.stringify(box)} ${JSON.stringify(formBox)}`);
assert.ok(box.height > 300, `大きな欄が小さい：${box.height}`);
await page.screenshot({path: path.join(outDir, 'riyu-import-04-wide.png')});
log('理由書を取り込む（1920px）：左の余白の大きな欄 OK');

assert.deepEqual(errors, []);
await browser.close();
log('done');
