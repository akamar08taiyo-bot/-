// 様邸の外の画面（一覧・売上見込み・請求書・マスタ・設定・ゴミ箱とその中のタブ）と、特定福祉用具だけを開いた画面を、sweep.mjs と同じ見方で見る。
// usage: node pages.mjs <サイト> <出力フォルダ> pc|ipad|ipadv|phone|small
import {mkdirSync} from 'node:fs';
import {finish, launch, look, open, sample, SIZES} from './lib.mjs';

const [site, out, size = 'pc'] = process.argv.slice(2);
if (!out || !SIZES[size]) throw new Error('usage: node pages.mjs <サイト> <出力> pc|ipad|ipadv|phone|small');
mkdirSync(out, {recursive: true});
const browser = await launch();
const found = [];
let n = 0;
async function see(page, name) {
  await page.waitForTimeout(500);
  n++;
  for (const x of await page.evaluate(look)) found.push(`${name} ${x}`);
  await page.screenshot({path: `${out}/${size}-${name.replace(/[^\p{L}\p{N}]+/gu, '_')}.png`, fullPage: true});
  // いちばん下まで送っても、浮いているもの（下のボタン・お知らせ）が最後の押すものをかくさない
  const hidden = await page.evaluate(async () => {
    scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((r) => setTimeout(r, 250));
    const r = [];
    for (const e of document.querySelectorAll('button, a, input, select')) {
      const q = e.getBoundingClientRect();
      if (!e.offsetParent || q.width < 5 || q.top < innerHeight - 160 || q.bottom > innerHeight || q.left < 0 || q.right > innerWidth) continue;
      const t = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2);
      const over = t?.closest('[class*=fixed]');
      if (t && !e.contains(t) && !t.contains(e) && over && !over.contains(e)) r.push((e.getAttribute('aria-label') || e.innerText).slice(0, 16));
    }
    return r;
  });
  for (const x of hidden) found.push(`${name} いちばん下で「${x}」がかくれる`);
}
/** 中のタブ（role=tab）を1つずつ */
async function inner(page, name, scope) {
  const tabs = page.locator(scope).getByRole('tab').filter({visible: true});
  for (let i = 0; i < (await tabs.count()); i++) {
    const label = (await tabs.nth(i).innerText()).replace(/\s+/g, ' ').slice(0, 14);
    await tabs.nth(i).click();
    await see(page, `${name}-${label}`);
  }
}
{
  const {page, ctx} = await sample(browser, site, SIZES[size]);
  await page.waitForFunction(() => !/サンプルの部材/.test(document.body.innerText), null, {timeout: 20000}).catch(() => {}); // 数秒で消えるお知らせ
  const nav = page.getByRole('navigation', {name: '画面'});
  await page.getByRole('button', {name: /一覧へ戻る/}).filter({visible: true}).first().click();
  await see(page, '一覧');
  const menu = async () => {
    const b = nav.getByRole('button', {name: /^☰ メニュー/});
    if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click();
    return nav.getByRole('menu', {name: 'メニュー'}).getByRole('button');
  };
  const names = (await (await menu()).allInnerTexts()).map((x) => x.trim());
  await see(page, 'メニュー');
  for (const x of names) {
    if (/バックアップ|ログ|同期|読み込み直す|使い方/.test(x)) continue;
    await (await menu()).filter({hasText: x}).first().click();
    const name = x.replace(/^[^\p{L}\p{N}]+/u, '');
    await see(page, name);
    await inner(page, name, 'main');
  }
  console.log(`住宅改修 ${names.join('・')}`);
  await ctx.close();
}
{
  const {page, ctx} = await open(browser, site, SIZES[size], {path: 'tokutei/index.html'});
  await see(page, '特定-一覧（空）');
  await page.getByRole('button', {name: '＋ 行橋市', exact: true}).click();
  await page.getByRole('textbox', {name: 'お客様名', exact: true}).fill('見本 花子');
  for (let i = 0; i < 3; i++) {
    if (i) await page.getByRole('button', {name: /商品を追加/}).filter({visible: true}).last().click();
    await page.getByLabel('商品名', {exact: true}).last().fill(`とても長い名前のシャワーチェア 肘掛け・背付き 折りたたみ 見本${i + 1}`);
  }
  await see(page, '特定-見積もり');
  await page.getByRole('tab', {name: /^📄 申請書/}).or(page.getByRole('button', {name: /^📄 申請書/})).first().click();
  await see(page, '特定-申請書');
  for (const x of [/商品マスタ/, /設定/]) {
    await page.getByRole('button', {name: x}).or(page.getByRole('tab', {name: x})).filter({visible: true}).first().click();
    await see(page, '特定-' + x.source);
  }
  await ctx.close();
}
await finish(browser, `${size} 見た画面 ${n}`, found);
