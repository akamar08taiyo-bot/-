// 住宅改修申請書で箇所を消すと、うしろの箇所の番号を詰める（ユーザーの指示「住宅改修の申請書で、1.2.3.4.5まで工事があるとして、3番が不要になった場合
// 4番が3番になり、5番が4番になる。見積書などについても、同様に、4番を3番にしてずらす。他の平面図や理由書なども全て同様。」2026-12-10）：
//   ①〜⑤の箇所（番号を選び直して、手で入れた番号にしておく＝前はこの番号が残って ①②④⑤ になった）と、平面図のタブに①〜⑤の番号を置く →
//   申請書で③を消す（消す前の確かめに「平面図の③」）→ 申請書の改修の箇所・見積書の改修場所・理由書・平面図の番号が ①〜④ に詰まる。
// usage: node e2e-place-remove.mjs <サイトのURL> <出力フォルダ>。お客様・寸法はみな架空（見本の山田様邸）
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import path from 'node:path';

const [site, outDir = 'e2e-out'] = process.argv.slice(2);
mkdirSync(outDir, {recursive: true});
const log = (...a) => console.log('•', ...a);

const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];
const ctx = await browser.newContext({viewport: {width: 1366, height: 900}, locale: 'ja-JP'});
await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
await ctx.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const asked = [];
page.on('dialog', (d) => {
  asked.push(d.message());
  void d.accept();
});

await page.goto(`${site}/jutaku-mitsumori/index.html`);
await page.getByRole('button', {name: /サンプルで試す/}).click();
await page.getByRole('cell', {name: /（サンプル）山田様邸/}).click();

// ---------------- 申請書：①〜⑤の箇所
const shinseiTab = page.getByRole('tab', {name: /住宅改修申請書/});
if ((await shinseiTab.getAttribute('aria-selected')) !== 'true') await shinseiTab.click();
const form = page.getByRole('form', {name: '申請書'});
await form.waitFor();
const works = page.locator('[data-field="works"]');
const labels = () => page.getByRole('list', {name: '改修の箇所'}).getByRole('listitem').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
const before = await labels();
const add = ['廊下', '浴室', '寝室', '居間・食堂', '階段'].slice(0, 5 - before.length);
for (const name of add) {
  await works.getByRole('combobox', {name: '写真を追加する'}).selectOption({label: name});
  await page.keyboard.type('900'); // 長さ（mm）
}
const five = await labels();
assert.equal(five.length, 5, JSON.stringify(five));
assert.deepEqual(five.map((x) => x[0]), ['①', '②', '③', '④', '⑤']);
// 番号を選び直して元に戻す（どの箇所も手で入れた番号になる。取り込んだ見積書・入れ替えたあとと同じ）
const name2 = five[1].slice(1);
await page.getByRole('combobox', {name: `${name2}の番号`}).selectOption('1');
await page.waitForFunction((n) => document.querySelector('[aria-label="改修の箇所"] [role="listitem"]')?.getAttribute('aria-label') === `①${n}`, name2);
await page.getByRole('combobox', {name: `${name2}の番号`}).selectOption('2');
await page.waitForFunction((x) => [...document.querySelectorAll('[aria-label="改修の箇所"] [role="listitem"]')].map((e) => e.getAttribute('aria-label')).join() === x, five.join());
const gone = five[2].slice(1); // ③の箇所
const rest = [five[0], five[1], `③${five[3].slice(1)}`, `④${five[4].slice(1)}`];
log('申請書に①〜⑤', five.join(' '));

// ---------------- 平面図のタブ：番号①〜⑤を置く
await page.getByRole('tab', {name: '📐 平面図'}).click();
const canvas = page.locator('[data-madori-canvas] svg');
await canvas.waitFor();
const toTools = () => page.evaluate(() => document.querySelector('[role="toolbar"][aria-label="描く道具"]')?.scrollIntoView({block: 'start'}));
const art = () => canvas.evaluate((s) => s.querySelector('g:not([opacity])')?.innerHTML ?? '');
const planNumbers = async () => ((await art()).match(/[①-⑳]/g) ?? []).join('');
const click = async (x, y) => {
  await toTools();
  const p = await page.evaluate(
    ([x, y]) => {
      const s = document.querySelector('[data-madori-canvas] svg');
      const vb = s.viewBox.baseVal;
      const r = s.getBoundingClientRect();
      return {x: r.left + ((x - vb.x) * r.width) / vb.width, y: r.top + ((y - vb.y) * r.height) / vb.height};
    },
    [x, y],
  );
  await page.mouse.click(p.x, p.y);
};
const bar = page.getByRole('toolbar', {name: '描く道具'});
await toTools();
await bar.getByRole('button', {name: /番号$/}).click();
for (let i = 0; i < 5; i++) await click(910 * (1 + i), 910 * 2);
await bar.getByRole('button', {name: '番号を確定'}).click();
await page.keyboard.press('Escape');
assert.equal(await planNumbers(), '①②③④⑤');
await page.screenshot({path: path.join(outDir, 'place-remove-1-plan.png')});

// ---------------- 申請書で③を消す
await shinseiTab.click();
await form.waitFor();
await works.getByRole('button', {name: `${gone}を消す`, exact: true}).click();
await page.waitForFunction((n) => [...document.querySelectorAll('[aria-label="改修の箇所"] [role="listitem"]')].length === n, 4);
assert.equal(asked.length, 1);
assert.match(asked[0], new RegExp(`「${gone}」と、その.*寸法.*平面図の③を消します`));
assert.deepEqual(await labels(), rest);
await page.screenshot({path: path.join(outDir, 'place-remove-2-shinsei.png')});
log(`申請書で③${gone}を消す → 申請書の箇所は`, rest.join(' '));

// 見積書の改修場所も ①〜④
await page.getByRole('tab', {name: /工事見積書/}).click();
const sheet = page.getByRole('region', {name: '見積書', exact: true});
await sheet.waitFor();
const names = await sheet.locator('[data-edit^="place:"][data-edit$=":name"]').evaluateAll((els) => els.map((e) => e.innerText.trim()));
assert.deepEqual(names, rest);
await page.screenshot({path: path.join(outDir, 'place-remove-3-estimate.png')});
log('見積書の改修場所', names.join(' '));

// 理由書の④改修項目も ①〜④（⑤はない）
await page.getByRole('tab', {name: /理由書/}).click();
await page.waitForFunction((x) => document.body.innerText.includes(x), rest[3]);
const riyu = await page.evaluate(() => document.body.innerText);
assert.ok(riyu.includes(rest[2]) && !/⑤/.test(riyu), '理由書に③④・⑤はない');
log('理由書の改修項目', rest[2], rest[3]);

// 平面図の番号：③を消し、④→③・⑤→④
await page.getByRole('tab', {name: '📐 平面図'}).click();
await canvas.waitFor();
assert.equal(await planNumbers(), '①②③④');
await page.screenshot({path: path.join(outDir, 'place-remove-4-plan.png')});
log('平面図の番号 ①②③④');

assert.deepEqual(errors, []);
await browser.close();
log('OK');
