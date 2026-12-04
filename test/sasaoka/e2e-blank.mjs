// 何も入れていない様邸は残さない・一覧に出さない（ユーザーの指示「何も入力していない場合は、保存しない」2026-12-04。blankJob.ts）：
//   新規作成 → 何も入れずに「← 一覧へ戻る」→ 一覧に行がない（前は「（お客様名なし）」の行が残った）
//   担当だけ選んで戻っても残さない（担当は新規作成のときに自動で入るので、入力に数えない。前は担当があると消さなかった）
//   新規作成のまま画面を閉じて開き直しても（消す機会がなかった空の様邸）、一覧に出さない
//   お客様名を入れた様邸は残る
// usage: node e2e-blank.mjs <サイトのURL> <出力フォルダ>
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import path from 'node:path';
import {newFromList} from './more.mjs';

const [site, outDir] = process.argv.slice(2);
const log = (...a) => console.log('•', ...a);
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];
const ctx = await browser.newContext({viewport: {width: 1366, height: 900}, locale: 'ja-JP'});
await ctx.addInitScript(() => {
  try {
    localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'}));
  } catch {
    /* about:blank では保存先がない（画面を閉じたことにするために通る） */
  }
});
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
page.on('dialog', (d) => d.accept());
const URL = `${site}/jutaku-mitsumori/index.html`;
await page.goto(URL);
await page.getByRole('button', {name: /サンプルで試す/}).click();
const sample = page.getByRole('row', {name: /（サンプル）山田様邸/});
await sample.waitFor();
const rows = () => page.locator('tbody tr').count();
const blanks = () => page.getByText('（お客様名なし）').count();
const count = async () => Number(/（(\d+)件）/.exec(await page.locator('tfoot').innerText())?.[1]);
const n0 = await rows();
const c0 = await count();
const back = async () => {
  await page.getByRole('button', {name: '← 一覧へ戻る'}).first().click();
  await page.waitForFunction(() => !location.hash.includes('job='));
  await page.waitForTimeout(900); // 自動保存（0.4秒後）
  await sample.waitFor();
};
const tab = (name) => page.getByRole('tab', {name}).click();

// ---------------- 新規作成 → 何も入れずに戻る
await newFromList(page, '苅田町');
await page.getByRole('form', {name: '申請書'}).waitFor();
await back();
assert.equal(await blanks(), 0, '何も入れていない様邸の行は残らない');
assert.equal(await rows(), n0);
assert.equal(await count(), c0);
log('新規作成 → 何も入れずに戻る：一覧に残らない OK');

// ---------------- 担当だけ選んで戻る（担当は入力に数えない）
await newFromList(page, '苅田町');
await page.getByRole('form', {name: '申請書'}).waitFor();
await tab('📋 工事見積書');
const staff = page.getByRole('combobox', {name: '担当', exact: true});
await staff.waitFor();
await staff.selectOption({index: 1});
assert.notEqual(await staff.inputValue(), '');
await page.waitForTimeout(700);
await back();
assert.equal(await blanks(), 0, '担当だけの様邸の行は残らない');
assert.equal(await rows(), n0);
log('担当だけ選んで戻る：一覧に残らない OK');

// ---------------- 最後に選んだ担当が自動で入った新しい様邸も、戻れば残らない（前はここで「（お客様名なし）」の行が残った）
await newFromList(page, '苅田町');
await page.getByRole('form', {name: '申請書'}).waitFor();
await tab('📋 工事見積書');
await staff.waitFor();
assert.notEqual(await staff.inputValue(), '', '最後に選んだ担当が自動で入る');
await back();
assert.equal(await blanks(), 0);
assert.equal(await rows(), n0);
log('担当が自動で入った新しい様邸：戻れば残らない OK');

// ---------------- 新規作成のまま開き直す（消す機会がなかった空の様邸）：一覧に出さない
await newFromList(page, '苅田町');
await page.getByRole('form', {name: '申請書'}).waitFor();
await page.waitForTimeout(900);
await page.goto('about:blank');
await page.goto(URL);
await page.getByRole('region', {name: '一覧から作成'}).getByRole('button', {name: '📋 見積書の一覧を開く'}).click();
await sample.waitFor();
assert.equal(await blanks(), 0, '閉じて残った空の様邸も一覧に出さない');
assert.equal(await rows(), n0);
assert.equal(await count(), c0);
await page.screenshot({path: path.join(outDir, 'blank-1-list.png')});
log('新規作成のまま開き直す：一覧に出さない OK');

// ---------------- お客様名を入れた様邸は残る
await newFromList(page, '苅田町');
const form = page.getByRole('form', {name: '申請書'});
await form.waitFor();
await form.getByLabel('被保険者氏名').first().fill('見本 残る');
await page.keyboard.press('Tab');
await page.waitForTimeout(700);
await back();
await page.getByRole('row', {name: /見本 残る様邸/}).waitFor();
assert.equal(await rows(), n0 + 1);
assert.equal(await blanks(), 0);
log('お客様名を入れた様邸は残る OK');

await browser.close();
console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'ERRORS: なし');
if (errors.length) process.exit(1);
