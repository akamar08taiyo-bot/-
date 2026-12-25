// 写真の下の寸法と申請書の改修の内容の寸法がちがう（ユーザーの指摘 2026-12-25「写真を入れ替えたりするとき」）：
//   寸法のちがう箇所の写真を押して入れ替えると「場所・寸法も一緒に／写真だけ」を聞く → どちらでも、写真の下・写真貼付用紙・申請書の改修の内容が同じ寸法 → 読み直しても残る
//   寸法が同じ箇所どうしは、聞かずに入れ替える。スマホの幅ではみ出さない。お客様は架空
// usage: node e2e-photodims.mjs <サイトのURL> <出力フォルダ>
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import path from 'node:path';
const [site, out] = process.argv.slice(2);
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];
const ctx = await browser.newContext({viewport: {width: 1366, height: 900}, locale: 'ja-JP'});
await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
await ctx.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
await page.goto(`${site}/jutaku-mitsumori/index.html`);
await page.getByRole('region', {name: '新規作成'}).getByRole('button', {name: '＋ 苅田町', exact: true}).click();
await page.getByRole('form', {name: '申請書'}).getByLabel('被保険者氏名').fill('見本 花子');
const board = page.getByRole('region', {name: '写真'});
for (const [name, mm] of [['トイレ', '600'], ['浴室', '800'], ['玄関', '800']]) {
  await board.getByLabel('写真を追加する', {exact: true}).selectOption(name);
  await board.getByRole('listitem').last().locator('input[data-dim]').first().fill(mm);
}
const slot = (label) => board.getByRole('button', {name: label, exact: true});
const image = async (color) => Buffer.from(await page.evaluate(async (color) => {
  const c = document.createElement('canvas');
  c.width = 1200; c.height = 900;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 1200, 900);
  return [...new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/png'))).arrayBuffer())];
}, color));
for (const [label, color] of [['①トイレ 改修前', '#c0392b'], ['②浴室 改修前', '#2471a3'], ['③玄関 改修前', '#1e8449']]) {
  const [ch] = await Promise.all([page.waitForEvent('filechooser'), slot(label).click()]);
  await ch.setFiles({name: 'p.png', mimeType: 'image/png', buffer: await image(color)});
  await slot(label).locator('img').waitFor();
}
/** 番号ごとの [箇所, 写真の下の長さ, 写真]。写真貼付用紙・申請書の改修の内容の寸法も同じかを確かめる */
const state = async () => {
  await page.waitForTimeout(900);
  const cards = await board.getByRole('listitem').evaluateAll((els) => els.map((el) => {
    const size = /L=(\d+)mm/.exec(el.querySelector('[aria-label$="改修前の写真に書く内容"]').textContent)?.[1];
    return [el.getAttribute('aria-label'), size, el.querySelector('input[data-dim]').value, el.querySelector('[data-photo-slot] img')?.src ?? ''];
  }));
  const body = await page.locator('body').innerText();
  for (const [label, size, input] of cards) {
    assert.equal(size, input);
    const lines = [...body.matchAll(new RegExp(`${label}　手すりの[^\\n]*?L=(\\d+)mm`, 'g'))].map((m) => m[1]);
    assert.ok(lines.length > 0 && lines.every((x) => x === size), `${label} 写真の下 ${size}・申請書 ${lines}`);
  }
  const notes = [...body.matchAll(/手すり　L=(\d+)mm/g)].map((m) => m[1]);
  for (const [, size] of cards) assert.ok(notes.includes(size));
  return cards.map(([label, size, , src]) => [label, size, src]);
};
const [t, y, g] = await state();
assert.deepEqual([t.slice(0, 2), y.slice(0, 2), g.slice(0, 2)], [['①トイレ', '600'], ['②浴室', '800'], ['③玄関', '800']]);

// 場所・寸法も一緒に
const ask = page.getByRole('dialog', {name: '写真を入れ替えます'});
await slot('①トイレ 改修前').click();
await slot('②浴室 改修前').click();
await ask.getByText('①トイレ　手すり　L=600mm').waitFor();
await page.screenshot({path: path.join(out, 'photodims-ask.png')});
await ask.getByRole('button', {name: '場所・寸法も一緒に入れ替える'}).click();
await ask.waitFor({state: 'detached'});
assert.deepEqual(await state(), [['①浴室', '800', y[2]], ['②トイレ', '600', t[2]], g]);
console.log('• 場所・寸法も一緒に入れ替える：写真の下・写真貼付用紙・申請書が同じ寸法 OK');

// やめる → 変わらない。写真だけ → 寸法は番号の箇所のまま
await slot('①浴室 改修前').click();
await slot('②トイレ 改修前').click();
await page.keyboard.press('Escape');
await ask.waitFor({state: 'detached'});
assert.equal((await state())[0][2], y[2]);
await slot('②トイレ 改修前').click();
await ask.getByRole('button', {name: '写真だけ入れ替える'}).click();
assert.deepEqual(await state(), [['①浴室', '800', t[2]], ['②トイレ', '600', y[2]], g]);
console.log('• やめる・写真だけ入れ替える OK');

// 寸法が同じ箇所どうしは聞かない
await slot('①浴室 改修前').click();
await slot('③玄関 改修前').click();
assert.equal(await ask.count(), 0);
const last = await state();
assert.deepEqual([last[0][2], last[2][2]], [g[2], t[2]]);
await page.reload();
await board.waitFor();
assert.deepEqual((await state()).map((x) => x.slice(0, 2)), last.map((x) => x.slice(0, 2)));
console.log('• 寸法が同じなら聞かずに入れ替える・読み直しても残る OK');

// スマホの幅
await page.setViewportSize({width: 390, height: 844});
await slot('①浴室 改修前').click();
await slot('②トイレ 改修前').click();
await ask.waitFor();
assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
await page.screenshot({path: path.join(out, 'photodims-phone.png')});
assert.deepEqual(errors, []);
await browser.close();
console.log('e2e-photodims: all OK');
