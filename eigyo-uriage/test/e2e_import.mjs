// 取り込みの試験：node e2e_imp.mjs [w] [h]  （localhost 以外の通信は止める。Excel の部品は手元の写しを返す）
import fs from 'fs'; import path from 'path';
const {chromium} = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs');
const APP = path.resolve(process.env.APP_DIR || 'dist'), XL = process.env.XLSX_JS, TF = process.env.TEST_FILES;   // 試験の資料は架空のものを使う（リポジトリに入れない）
const W = +(process.argv[2] || 1366), H = +(process.argv[3] || 900), tag = process.argv[4] || 'pc';
const b = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const ctx = await b.newContext({viewport: {width: W, height: H}, deviceScaleFactor: 1});
await ctx.addInitScript(() => { try { localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})); } catch (e) {} });
const blocked = new Set();
await ctx.route('**/*', r => { const u = new URL(r.request().url());
  if (u.hostname === 'localhost') { const f = path.join(APP, decodeURIComponent(u.pathname)); return fs.existsSync(f) ? r.fulfill({path: f}) : r.fulfill({status: 404, body: ''}); }
  if (/xlsx\.full\.min\.js$/.test(u.pathname)) return r.fulfill({path: XL, contentType: 'application/javascript'});
  blocked.add(u.hostname); return r.abort(); });
const page = await ctx.newPage(); const errs = [];
page.on('pageerror', e => errs.push('PAGEERR ' + e.message)); page.on('console', m => { if (m.type() === 'error' || /データ待ち/.test(m.text())) errs.push(m.type() + ' ' + m.text().slice(0, 300)); });
page.on('dialog', d => d.accept());
const shot = n => page.screenshot({path: `shots/${tag}_${n}.png`});
fs.mkdirSync('shots', {recursive: true});
await page.goto('http://localhost/test.html'); await page.waitForSelector('.timp', {timeout: 30000}); await shot('1_first');
console.log('first: panel open, scrollW', await page.evaluate(() => document.documentElement.scrollWidth));
// 場所で渡すと空になる環境があるので、中身で渡す
const files = fs.readdirSync(TF).map(f => ({name: f, mimeType: /\.csv$/i.test(f) ? 'text/csv' : 'application/octet-stream', buffer: fs.readFileSync(path.join(TF, f))}));
const t0 = Date.now();
const nav = page.waitForEvent('load', {timeout: 300000});
await page.setInputFiles('.timp input[type=file]', files);
await nav; await page.waitForFunction(() => window.__TAIYO_MAIN_OK, null, {timeout: 60000});
console.log('import+reload', ((Date.now() - t0) / 1000).toFixed(1) + 's');
await page.waitForTimeout(800); await shot('2_after');
console.log('panel open after import?', await page.$('.timp') ? 'yes' : 'no', '| toast', await page.evaluate(() => (document.querySelector('.htoast') || {}).textContent || ''));
console.log('DS keys', await page.evaluate(() => Object.keys(window.__DS || {}).join(',')), '| warn', await page.evaluate(() => JSON.stringify((window.__DS || {}).__warn || [])));
if (await page.$('.timp')) { await shot('2b_panel'); await page.click('[data-tclose]'); }
for (const a of ['rental', 'eigyo', 'hanbai']) { await page.click(`#areas [data-area=${a}]`); await page.waitForTimeout(1200); await shot('3_' + a); console.log(a, 'scrollW', await page.evaluate(() => document.documentElement.scrollWidth), '| datawait cards', await page.$$eval('.empty', es => es.filter(e => /データ待ち/.test(e.textContent)).length)); }
await page.click('#btnData'); await page.waitForSelector('.timp'); await page.waitForTimeout(300); await shot('4_panel');
console.log('items', await page.$$eval('.timp .it .lb', es => es.map(e => e.textContent).join(' / ')));
console.log('ERRORS', errs.length); errs.slice(0, 30).forEach(e => console.log('  ', e));
console.log('blocked hosts', [...blocked].join(','));
await b.close();
