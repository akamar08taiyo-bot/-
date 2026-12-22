// 全保険者×6つのタブを開いて、エラー・横のはみ出し・おかしな文字・文字の切れたボタンを探す。画面の写真も残す（目でも見る）。
// usage: node sweep.mjs <サイト> <出力フォルダ> pc|ipad|ipadv|phone|small [この時刻で開く 2027-01-31T08:10:00+09:00]
import {mkdirSync} from 'node:fs';
import {finish, insurer, INSURERS, launch, sample, SIZES, TABS} from './lib.mjs';

const [site, out, size = 'pc', at] = process.argv.slice(2);
if (!out || !SIZES[size]) throw new Error('usage: node sweep.mjs <サイト> <出力> pc|ipad|ipadv|phone|small [時刻]');
mkdirSync(out, {recursive: true});
// 時計をその時刻にする（月末・朝8時台・年度のかわり目）
const clock =
  at &&
  `{const T=new Date(${JSON.stringify(at)}).getTime()-Date.now();const D=Date;class X extends D{constructor(...a){if(a.length)super(...a);else super(D.now()+T)}static now(){return D.now()+T}};globalThis.Date=X}`;
const look = () => {
  const r = [];
  const W = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > W + 1) r.push(`横のはみ出し ${document.documentElement.scrollWidth}>${W}`);
  const bad = document.body.innerText.match(/.{0,20}(NaN|undefined|\[object|Invalid Date|null(?![a-z])).{0,20}/g);
  if (bad) r.push('おかしな文字 ' + bad.slice(0, 3).join(' / '));
  for (const e of document.querySelectorAll('button, [role=tab]')) {
    const q = e.getBoundingClientRect();
    const st = getComputedStyle(e);
    if (!q.width || !q.height || st.visibility === 'hidden' || st.overflow === 'visible' || /truncate/.test(e.className) || e.querySelector('.truncate')) continue;
    if (e.scrollWidth > e.clientWidth + 2 && e.innerText.trim()) r.push('文字の切れたボタン ' + e.innerText.trim().slice(0, 20));
  }
  return [...new Set(r)];
};

const browser = await launch();
const {page} = await sample(browser, site, SIZES[size], clock ? {init: clock} : {});
const found = [];
let n = 0;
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
