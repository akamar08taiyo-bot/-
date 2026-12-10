// 工務店からいただく見積書（Excel）のいちばん右の列「元請様入り」（工務店から見た、うちへの仕切り＝うちの仕入れ価格）を、
// 見積書のタブの「見積もりを取り込む」で行ごとの仕切単価と、左の「仕切り（税込）」に入れる
// （ユーザーの指示「Excel のシートの一番右に、仕入れ価格が現状記載されている…その利用者の仕入れ価格になると思いますので、その場合は転記するようにしてください」2026-12-10）：
//   取り込む前の窓に「仕入れ（いちばん右の列）」→ 取り込むと 見積書の右の外の「仕切単価」の欄が出て、部材・施工費の仕切が入る・左の仕切り（税込）と〈税抜〉。
//   その列のない見積書（このアプリで保存した見積書）を取り込み直すと、欄は出さない・左の仕切りは手で入れたまま（前の取り込みの金額のまま）。
// usage: node e2e-import-cost.mjs <サイトのURL> <出力フォルダ>。お客様・部材・金額はみな架空
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {writeXlsx} from '../../src/sasaoka/xlsxWrite.ts';
import {excelSave} from './e2eDocs.mjs';

const [site, outDir = 'e2e-out'] = process.argv.slice(2);
mkdirSync(outDir, {recursive: true});
const log = (...a) => console.log('•', ...a);
const yen = (n) => n.toLocaleString('ja-JP'); // 金額の字（3けたごとのカンマ）
const LIST = `定価：￥${yen(5000)}`; // 架空の定価

// 工務店の見積書（苅田町・行橋市・みやこ町・北九州市の並び。右に「利用者」「元請様入り」＝行ごとの金額）
const rows = (values) => values.map((row) => ({h: 5, cells: new Map(row.map(([c, v]) => [c, {v}]))}));
const costBook = writeXlsx([{
  name: '見積書', cols: Array(15).fill(10), merges: [], breaks: [], landscape: true, font: {name: 'Calibri', size: 11},
  margins: {l: 5, r: 5, t: 5, b: 5, header: 0, footer: 0},
  rows: rows([
    [[0, '①　工事費見積書兼工事費内訳書']], [[0, '（サンプル）山田'], [2, '様邸　住宅改修']],
    [[0, '改修内容'], [1, '改修場所'], [2, '内容'], [3, '数量'], [5, '単価'], [6, '金額'], [12, '備考（定価等）'], [13, '利用者'], [14, '元請様入り']],
    [[7, '数量'], [9, '単価'], [10, '金額']],
    [[0, '手すりの取付'], [1, '玄関 ①'], [2, '見本 ブラケット'], [3, 2], [4, '個'], [5, 4000], [6, 8000], [7, 2], [8, '個'], [9, 4000], [10, 8000], [12, LIST], [13, 8000], [14, 6400]],
    [[2, '施工費'], [3, 1], [4, '式'], [5, 6000], [6, 6000], [7, 1], [8, '式'], [9, 6000], [10, 6000], [13, 6000], [14, 4800]],
    [[2, '小計'], [6, 14000], [10, 14000], [13, 14000], [14, 11200]],
    [[2, '諸経費'], [6, 1400], [10, 1400], [13, 1400], [14, 1120]],
    [[2, '消費税'], [6, 1540], [10, 1540], [13, 1540], [14, 1232]],
    [[2, '合計'], [6, 16940], [10, 16940], [13, 16940], [14, 13552]],
  ]),
}]);
const costFile = path.join(outDir, 'import-cost.xlsx');
writeFileSync(costFile, costBook);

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
const ownFile = path.join(outDir, 'import-own.xlsx');
{
  const [dl] = await Promise.all([page.waitForEvent('download'), excelSave(page)]);
  await dl.saveAs(ownFile); // このアプリで保存した見積書（元請様入りの列がない）
}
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
const costHead = sheet.locator('th.sheet-cost-head');
const costCells = () => sheet.locator('td.sheet-cost').evaluateAll((els) => els.map((e) => e.innerText.trim()).filter(Boolean));
const side = page.getByRole('toolbar', {name: '見積書の左のボタン'});
const costBox = side.getByRole('textbox', {name: '仕切り（税込）'});

// 工務店の見積書を取り込む：窓に仕入れの合計 → 行ごとの仕切単価（ブラケット1個・施工費）と左の仕切り（税込）
const text = await importFile(costFile);
assert.match(text, new RegExp(`仕入れ（いちばん右の列）\\s*税込 ${yen(13552)}円`));
await costHead.waitFor();
assert.equal(await costHead.count(), 1);
assert.deepEqual(await costCells(), [yen(3200), yen(4800)]);
assert.equal(await costBox.inputValue(), yen(13552));
assert.match(await side.innerText(), new RegExp(`税抜\\s*${yen(12320)}`));
await page.screenshot({path: path.join(outDir, 'import-cost.png')});
log('元請様入りのある見積書：窓に仕入れ・行ごとの仕切単価・左の仕切り（税込）と〈税抜〉OK');

// その列のない見積書（このアプリで保存した見積書）を取り込み直す：行ごとの欄は出さない・左の仕切りはそのまま（手で入れる所）
const text2 = await importFile(ownFile);
assert.doesNotMatch(text2, /仕入れ（いちばん右の列）/);
await page.waitForFunction(() => document.querySelectorAll('th.sheet-cost-head').length === 0);
assert.equal(await costBox.inputValue(), yen(13552));
log('元請様入りのない見積書：行ごとの欄なし・左の仕切りは今のまま OK');

await browser.close();
console.log(errors.length ? `ERRORS: ${errors.join(' / ')}` : 'e2e-import-cost OK');
process.exit(errors.length ? 1 : 0);
