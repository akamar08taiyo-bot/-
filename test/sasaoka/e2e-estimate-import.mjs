// 見積書のタブの「見積もりを取り込む」は、今の明細に足すのではなく上書きする（ユーザーの指示「見積もりを貼り付けた場合に、もともとある内容が
// のこっている。上書きする形にする」2026-12-01。前は今の明細のうしろに足していたので、申請書から入った箇所（①玄関～道路）が取り込んだ箇所の上に残った）：
//   サンプルの見積書を Excel に保存（A）→ ①の箇所を見積書から外して保存（B）→ A を取り込むと ① が見積書に戻る（同じ写真番号の箇所に入る）・
//   取り込む前の窓に「置きかえます（上書き）」→ B を取り込むと ① は外れる（足さない）。申請書には ① が残る →
//   一覧の「📥 見積書・申請書を取り込む」に見積書（作成日だけ変えた A2）をドロップ → 同じ様邸に入れる（上書き。足さない）
//   （ユーザーの指示「見積もり・申請書を一気に取り込めるようにして下さい。見積もりなども」2026-12-02）
// usage: node e2e-estimate-import.mjs <サイトのURL> <出力フォルダ>。お客様はサンプル（架空）
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import path from 'node:path';
import {excelSave} from './e2eDocs.mjs';

const [site, outDir = 'e2e-out'] = process.argv.slice(2);
mkdirSync(outDir, {recursive: true});
const log = (...a) => console.log('•', ...a);
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];
const ctx = await browser.newContext({viewport: {width: 1366, height: 900}, locale: 'ja-JP', acceptDownloads: true});
await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
await ctx.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('dialog', (d) => void d.accept());

await page.goto(`${site}/jutaku-mitsumori/index.html`);
await page.getByRole('button', {name: /サンプルで試す/}).click();
await page.getByRole('cell', {name: /（サンプル）山田様邸/}).click();
const estimateTab = page.getByRole('tab', {name: /工事見積書/});
if ((await estimateTab.getAttribute('aria-selected')) !== 'true') await estimateTab.click();
const sheet = page.getByRole('region', {name: '見積書', exact: true});
await sheet.waitFor();
const placeCells = sheet.locator('[data-edit^="place:"][data-edit$=":name"]');
const names = () => placeCells.evaluateAll((els) => els.map((e) => e.innerText.trim()));
const save = async (file) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), excelSave(page)]);
  await dl.saveAs(file);
};
const importFile = async (file) => {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', {name: /見積もりを取り込む/}).first().click()]);
  await chooser.setFiles(file);
  const dlg = page.getByRole('dialog', {name: '見積もりを取り込む'});
  await dlg.waitFor();
  const text = await dlg.innerText();
  await dlg.getByRole('button', {name: 'この見積書に取り込む'}).click();
  await dlg.waitFor({state: 'detached'});
  await page.waitForTimeout(500);
  return text;
};

const first = await names();
assert.deepEqual(first, ['①玄関', '②トイレ']);
const fileA = path.join(outDir, 'import-A.xlsx');
const fileA2 = path.join(outDir, 'import-A2.xlsx');
const fileB = path.join(outDir, 'import-B.xlsx');
await save(fileA);
// 作成日だけ変えた同じ見積書（A2。あとで一覧から取り込む。同じファイルは「取り込み済み」になるので別のファイルにする）
const estDate = page.getByLabel('見積もり作成日');
const today = await estDate.inputValue();
await estDate.fill('2026-11-02');
await save(fileA2);
await estDate.fill(today);
// ① の箇所を見積書から外す（改修場所の欄で Delete。申請書には残る）
await placeCells.first().click();
await page.keyboard.press('Delete');
await page.waitForFunction(() => document.querySelectorAll('[data-edit^="place:"][data-edit$=":name"]').length === 1);
assert.deepEqual(await names(), ['②トイレ']);
await save(fileB);
log('見積書を Excel に保存（A）・①を外して保存（B）OK');

// A を取り込む：今の明細（②トイレ）に足すのではなく置きかえる。① は同じ写真番号の箇所（申請書に残っていた①玄関）に戻る
const text = await importFile(fileA);
assert.match(text, /今の見積書の明細は、取り込む見積書の内容に置きかえます（上書き）/);
assert.deepEqual(await names(), first);
await sheet.screenshot({path: path.join(outDir, 'estimate-import-1.png')});
log('A を取り込む：上書き（②トイレは1つだけ・①玄関が戻る）・窓に「置きかえます（上書き）」OK');
// 取り込んだ見積書には商品ごとの仕切がないので、右の外の行ごとの「仕切単価」の欄は出さない。左の「仕切り（税込）」の合計だけ手で入れる
// （ユーザーの指示「他から引っ張ってきた見積もりを添付した場合にはもうその部分は表示しなくて大丈夫です。合計金額だけ手入力できるようにしててください」2026-12-10）
const costHead = sheet.locator('th.sheet-cost-head');
const costBox = page.getByRole('toolbar', {name: '見積書の左のボタン'}).getByRole('textbox', {name: '仕切り（税込）'});
assert.equal(await costHead.count(), 0);
assert.equal(await sheet.locator('td.sheet-cost').count(), 0);
await costBox.waitFor();
log('取り込んだ見積書：行ごとの仕切単価の欄は出さない・左の仕切り（税込）はある OK');

// B を取り込む：① は見積書から外れる（前は B の箇所がうしろに足された）
await importFile(fileB);
assert.deepEqual(await names(), ['②トイレ']);
// 申請書には ①玄関 が残る
await page.getByRole('tab', {name: /住宅改修申請書/}).click();
const form = page.getByRole('form', {name: '申請書'});
await form.waitFor();
// 改修の箇所は写真の所にだけある（ユーザーの指示「二つを一本化する 下の赤枠の方を活かす。」2026-12-04）
assert.ok((await page.locator('[data-field="works"] [data-place]').getByLabel('改修場所').evaluateAll((xs) => xs.map((x) => x.value))).includes('玄関'));
await page.screenshot({path: path.join(outDir, 'estimate-import-2-shinsei.png')});
log('B を取り込む：①は見積書から外れる（足さない）・申請書には残る OK');

// 一覧の「📥 見積書・申請書を取り込む」にドロップ：同じ方の様邸に入れる。見積書は上書き（②トイレの後ろに足さない）
await page.getByRole('button', {name: '← 一覧へ戻る'}).click();
const listDrop = page.getByRole('button', {name: '見積書・申請書を取り込む', exact: true});
await listDrop.waitFor();
const bytes = (await import('node:fs')).readFileSync(fileA2).toString('base64');
const dt = await page.evaluateHandle((b64) => {
  const d = new DataTransfer();
  d.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'import-A2.xlsx', {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  return d;
}, bytes);
await listDrop.dispatchEvent('dragover', {dataTransfer: dt});
await listDrop.dispatchEvent('drop', {dataTransfer: dt});
const plan = page.getByRole('dialog', {name: '📥 申請書・見積書・理由書の取り込み'});
await plan.waitFor();
assert.match(await plan.getByRole('combobox', {name: '入れる様邸'}).locator('option:checked').innerText(), /（サンプル）山田様邸に入れる/);
assert.match(await plan.innerText(), /見積書の明細は、取り込む見積書に置きかえます（上書き/);
await page.screenshot({path: path.join(outDir, 'estimate-import-3-list.png')});
await plan.getByRole('button', {name: '取り込む（1件）'}).click();
await plan.waitFor({state: 'detached'});
await page.getByRole('cell', {name: /（サンプル）山田様邸/}).click();
if ((await estimateTab.getAttribute('aria-selected')) !== 'true') await estimateTab.click();
await sheet.waitFor();
assert.deepEqual(await names(), first);
assert.equal(await page.getByRole('cell', {name: /（サンプル）山田様邸/}).count(), 0); // 様邸は増えない
log('一覧の「見積書・申請書を取り込む」にドロップ → 同じ様邸に入れる・見積書は上書き OK');

// 申請書のタブで箇所の番号を選び直す：②トイレを①に → ①トイレ・②玄関（入れ替わり、順番も番号の順。見積書も同じ）
// （ユーザーの指示「①が勝手に7番目に動いていたり、⑤が先頭にきていたりする。数字を変えることが出来たり、変えたら順番も動くようにする」2026-12-01）
await page.getByRole('tab', {name: /住宅改修申請書/}).click();
await form.waitFor();
const items = form.page().getByRole('list', {name: '改修の箇所'}).getByRole('listitem');
assert.deepEqual(await items.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))), ['①玄関', '②トイレ']);
await form.page().getByRole('combobox', {name: 'トイレの番号'}).selectOption('1');
await page.waitForFunction(() => [...document.querySelectorAll('[aria-label="改修の箇所"] [role="listitem"]')].map((e) => e.getAttribute('aria-label')).join() === '①トイレ,②玄関');
await page.screenshot({path: path.join(outDir, 'estimate-import-4-renumber.png')});
await estimateTab.click();
await sheet.waitFor();
assert.deepEqual(await names(), ['①トイレ', '②玄関']);
log('申請書のタブで番号を選び直す → 入れ替わり・順番も番号の順（見積書も）OK');

// 白紙に戻す → 前に取り込んだ同じファイルを、もう一度取り込める（一から入る）
// （ユーザーの指示「白紙の戻すボタンを設置」「自ら削除して、再度見積もりを添付するときは、一から添付できるようにする。全て削除しても添付できない」2026-12-07）
await page.getByRole('button', {name: '白紙に戻す', exact: true}).click();
await page.getByText('見積書を白紙に戻しました').first().waitFor();
assert.deepEqual(await names(), []);
await costHead.waitFor(); // 白紙に戻したあとは自分で作る見積書：行ごとの仕切単価の欄が出る
assert.equal(await costHead.count(), 1);
const again = await importFile(fileA);
assert.doesNotMatch(again, /取り込み済み/);
assert.deepEqual(await names(), ['①玄関', '②トイレ']);
assert.match(await sheet.innerText(), /ブラケット/);
assert.equal(await costHead.count(), 0); // 取り込み直したので、また出さない
log('白紙に戻す → 仕切単価の欄が出る → 同じ見積書をもう一度取り込める（欄は出さない）OK');

// 複製した様邸（もとの様邸に取り込んだファイルの目印も写る）でも、白紙に戻してから同じ見積書を取り込める
// （ユーザーの指摘「一度削除してしまったため、2回目に申請書を作成しようとすると、見積もりの添付ができないので、できるようにする」2026-12-07。前は「取り込み済み」で止めた）
// 複製は一覧から（様邸の画面の「その他 ▼」は 2026-12-09 になくした）
await page.getByRole('button', {name: '← 一覧へ戻る'}).click();
await page.getByRole('row', {name: /（サンプル）山田様邸/}).getByRole('button', {name: '複製', exact: true}).click();
if (!(await page.getByRole('heading', {level: 1, name: /コピー/}).count())) await page.getByRole('cell', {name: /コピー/}).first().click();
await page.getByRole('heading', {name: /コピー/}).first().waitFor();
if ((await estimateTab.getAttribute('aria-selected')) !== 'true') await estimateTab.click();
await sheet.waitFor();
await page.getByRole('button', {name: '白紙に戻す', exact: true}).click();
await page.getByText('見積書を白紙に戻しました').first().waitFor();
assert.deepEqual(await names(), []);
const copy = await importFile(fileA);
assert.match(copy, /にも取り込んであります/);
assert.deepEqual(await names(), ['①玄関', '②トイレ']);
log('複製した様邸でも、同じ見積書を取り込める OK');

console.log('\nERRORS:', errors.length ? errors : 'なし');
await browser.close();
if (errors.length) process.exit(1);
