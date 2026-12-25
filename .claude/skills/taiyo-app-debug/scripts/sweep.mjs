// 全保険者×7つのタブを開いて、エラー・横のはみ出し・おかしな文字・文字の切れたボタン・ボタンや欄の重なりを探す。画面の写真も残す（目でも見る）。
// 特定福祉用具には商品を1つ入れてから見る（空のままだと、商品を入れたときだけ出る「売上月」が携帯ではみ出すのを見逃した。2026-12-25）
// usage: node sweep.mjs <サイト> <出力フォルダ> pc|ipad|ipadv|phone|small [この時刻で開く 2027-01-31T08:10:00+09:00]
import {mkdirSync} from 'node:fs';
import {finish, insurer, INSURERS, launch, look, sample, SIZES, TABS} from './lib.mjs';

const [site, out, size = 'pc', at] = process.argv.slice(2);
if (!out || !SIZES[size]) throw new Error('usage: node sweep.mjs <サイト> <出力> pc|ipad|ipadv|phone|small [時刻]');
mkdirSync(out, {recursive: true});
// 時計をその時刻にする（月末・朝8時台・年度のかわり目）
const clock =
  at &&
  `{const T=new Date(${JSON.stringify(at)}).getTime()-Date.now();const D=Date;class X extends D{constructor(...a){if(a.length)super(...a);else super(D.now()+T)}static now(){return D.now()+T}};globalThis.Date=X}`;
const browser = await launch();
const {page} = await sample(browser, site, SIZES[size], clock ? {init: clock} : {});
const found = [];
let n = 0;
await page.getByRole('tab', {name: TABS[2]}).click();
const product = page.frameLocator('iframe[data-tokutei]').getByLabel('商品名', {exact: true}).last();
await product.waitFor({timeout: 20000});
await product.fill('シャワーチェア 見本A');
await page.waitForTimeout(1000);
for (const ins of INSURERS) {
  await insurer(page, ins);
  for (const [i, tab] of TABS.entries()) {
    await page.getByRole('tab', {name: tab}).click();
    await page
      .waitForFunction((t) => document.querySelector('[role=tab][aria-selected=true]')?.getAttribute('aria-label') === t, tab, {timeout: 8000})
      .catch(() => found.push(`${ins} ${tab} タブが替わらない`));
    if (/🛁|🏷/u.test(tab)) {
      await page
        .waitForFunction(() => document.querySelector('iframe[data-tokutei]')?.contentDocument?.querySelector('button'), null, {timeout: 15000})
        .catch(() => found.push(`${ins} ${tab} 枠の中が出ない`));
      await page.waitForTimeout(250);
    }
    await page.waitForTimeout(350);
    n++;
    for (const f of page.frames()) for (const x of await f.evaluate(look).catch(() => [])) found.push(`${ins} ${tab}${f === page.mainFrame() ? '' : '（枠の中）'} ${x}`);
    await page.screenshot({path: `${out}/${size}-${ins}-${i + 1}.png`});
  }
}
await finish(browser, `${size} ${at ?? ''} 見た画面 ${n}`, found);
