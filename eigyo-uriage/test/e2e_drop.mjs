// ドラッグ＆ドロップ・フォルダごとの取り込みの試験：node test/e2e_drop.mjs
//  ① 取り込み画面を閉じたまま、画面の上へファイルを引きずる → 画面が開く／外へ出す → 閉じる／落とす → 取り込む
//  ② フォルダを落とす（下のフォルダ・Excel でないファイル・Excel の一時ファイル・関係のない Excel・同じ資料 2 つを混ぜる）
//  ③「フォルダを選ぶ」で選ぶ
//  ④ ログイン前に落としても、ブラウザがファイルを開かない（取り込みもしない）
import fs from 'fs'; import path from 'path'; import os from 'os';
const {chromium} = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs');
const APP = path.resolve(process.env.APP_DIR || 'dist'), XL = process.env.XLSX_JS, TF = process.env.TEST_FILES;   // 試験の資料は架空のもの（リポジトリに入れない）
const FAKE = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'fakefb');
const b = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const ctx = await b.newContext({viewport: {width: 1366, height: 900}});
await ctx.addInitScript(() => { window.__FAKE = {user: null, member: null, request: null}; });
await ctx.route('**/*', r => { const u = new URL(r.request().url());
  if (u.hostname === 'localhost') { const f = path.join(APP, decodeURIComponent(u.pathname)); return fs.existsSync(f) ? r.fulfill({path: f}) : r.fulfill({status: 404, body: ''}); }
  if (u.hostname === 'www.gstatic.com') return r.fulfill({path: path.join(FAKE, path.basename(u.pathname)), contentType: 'application/javascript', headers: {'access-control-allow-origin': '*'}});
  if (/xlsx\.full\.min\.js$/.test(u.pathname)) return r.fulfill({path: XL, contentType: 'application/javascript'});
  return r.abort(); });
const page = await ctx.newPage(); const errs = [];
page.on('pageerror', e => errs.push('PAGEERR ' + e.message)); page.on('console', m => { if (m.type() === 'error' || /データ待ち/.test(m.text())) errs.push(m.type() + ' ' + m.text().slice(0, 300)); });
page.on('dialog', d => d.accept());
let fails = 0; const ok = (c, msg) => { console.log((c ? 'OK  ' : 'NG  ') + msg); if (!c) fails++; };
const names = fs.readdirSync(TF).sort();
const files = names.map(n => ({name: n, b64: fs.readFileSync(path.join(TF, n)).toString('base64')}));
// ページの中に File を作る（window.__F[名前]）
const loadFiles = async () => { await page.evaluate(fl => { window.__F = {}; for (const f of fl) { const s = atob(f.b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); window.__F[f.name] = new File([u], f.name); } }, files); };
const toastAfterReload = async nav => { await nav; await page.waitForFunction(() => window.__TAIYO_MAIN_OK, null, {timeout: 60000}); await page.waitForTimeout(800); return page.evaluate(() => (document.querySelector('.htoast') || {}).textContent || ''); };

await page.goto('http://localhost/test.html'); await page.waitForSelector('.timp', {timeout: 30000});
await page.click('[data-tclose]'); ok(!(await page.$('.timp')), '最初の取り込み画面を閉じた');
await loadFiles();

// ① 本物の DataTransfer で、閉じた画面の上へ引きずって落とす
await page.evaluate(() => { const dt = new DataTransfer(); Object.values(window.__F).forEach(f => dt.items.add(f)); window.__DT = dt;
  document.querySelector('#main').dispatchEvent(new DragEvent('dragenter', {dataTransfer: dt, bubbles: true, cancelable: true})); });
ok(!!(await page.$('.timp-back.drag')), '① 引きずると取り込み画面が開く（枠が強調）');
await page.evaluate(() => document.querySelector('.timp-back').dispatchEvent(new DragEvent('dragleave', {dataTransfer: window.__DT, bubbles: true, cancelable: true})));
ok(!(await page.$('.timp')), '① 外へ出すと閉じる');
let nav = page.waitForEvent('load', {timeout: 300000});
const prevented = await page.evaluate(() => { const m = document.querySelector('#main'), dt = window.__DT;
  m.dispatchEvent(new DragEvent('dragenter', {dataTransfer: dt, bubbles: true, cancelable: true}));
  const ev = new DragEvent('drop', {dataTransfer: dt, bubbles: true, cancelable: true}); document.querySelector('.timp-back').dispatchEvent(ev); return ev.defaultPrevented; });
ok(prevented, '① 落としたときブラウザがファイルを開かない');
let t = await toastAfterReload(nav); ok(t === `取り込みました（${names.length}件）`, `① 取り込んだ：${t}`);

// ② フォルダを落とす（まねのフォルダ。下のフォルダ・ほかのファイルを混ぜる）
await loadFiles();
const junkXlsx = await page.evaluate(() => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['メモ'], [1]]), 'Sheet1'); return Array.from(XLSX.write(wb, {type: 'array', bookType: 'xlsx'})); }).catch(() => null);
nav = page.waitForEvent('load', {timeout: 300000});
await page.evaluate(junk => {
  const F = window.__F, fe = f => ({isFile: true, isDirectory: false, name: f.name, file: okf => okf(f)});
  const de = (name, ch) => ({isFile: false, isDirectory: true, name, createReader: () => { let done = false; return {readEntries: okf => { if (done) okf([]); else { done = true; okf(ch); } }}; }});
  const ks = Object.keys(F), tan = ks.find(k => /担当別/.test(k));
  const nov = ks.filter(k => !/12月_/.test(k)).map(k => fe(F[k])), dec = ks.filter(k => /12月_/.test(k)).map(k => fe(F[k]));
  dec.push(fe(new File([F[tan]], tan)));   // 同じ資料をもう 1 つ（同じ時点）
  const extra = [fe(new File(['x'], 'メモ.pdf')), fe(new File(['x'], '~$売上状況報告書.xlsx'))];
  if (junk) extra.push(fe(new File([new Uint8Array(junk)], '関係のない表.xlsx')));
  const root = de('資料', [de('11月', nov), de('12月', dec), ...extra]);
  const dt = {types: ['Files'], files: [], items: [{kind: 'file', webkitGetAsEntry: () => root}], dropEffect: 'none'};
  const ev = new Event('drop', {bubbles: true, cancelable: true}); Object.defineProperty(ev, 'dataTransfer', {value: dt}); document.querySelector('#main').dispatchEvent(ev);
}, junkXlsx);
t = await toastAfterReload(nav);
const skip = 2 + (junkXlsx ? 1 : 0) + 1;
ok(t === `取り込みました（${names.length}件。ほかの ${skip}件は飛ばしました）`, `② フォルダごと：${t}`);

// ③「フォルダを選ぶ」
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdrop-')); fs.mkdirSync(path.join(dir, 'sub'));
names.forEach((n, i) => fs.copyFileSync(path.join(TF, n), path.join(dir, i % 2 ? 'sub' : '', n))); fs.writeFileSync(path.join(dir, 'readme.txt'), 'x');
await page.click('#btnData'); await page.waitForSelector('.timp');
ok(!!(await page.waitForSelector('[data-tpickd]', {state: 'visible', timeout: 5000}).catch(() => null)), '③「フォルダを選ぶ」がある');
nav = page.waitForEvent('load', {timeout: 300000});
await page.setInputFiles('.timp input.tdir', dir);
t = await toastAfterReload(nav); ok(t === `取り込みました（${names.length}件。ほかの 1件は飛ばしました）`, `③ フォルダを選ぶ：${t}`);
fs.rmSync(dir, {recursive: true, force: true});
const items = await page.evaluate(async () => { const r = indexedDB.open('taiyo_eigyo_uriage'); const d = await new Promise(res => { r.onsuccess = () => res(r.result); }); return new Promise(res => { const q = d.transaction('kv').objectStore('kv').get('index'); q.onsuccess = () => res(Object.keys(q.result || {}).length); }); });
ok(items === names.length, `③ 取り込んだ資料の数 ${items}`);

// ④ ログイン前（本番の index.html・まねのログイン）に落とす
await page.goto('http://localhost/index.html'); await page.waitForSelector('#tgLogin');
const r4 = await page.evaluate(() => { const dt = new DataTransfer(); dt.items.add(new File(['x'], 'a.csv'));
  const ev = new DragEvent('drop', {dataTransfer: dt, bubbles: true, cancelable: true}); document.body.dispatchEvent(ev); return {prevented: ev.defaultPrevented, panel: !!document.querySelector('.timp')}; });
ok(r4.prevented && !r4.panel, '④ ログイン前は、落としてもブラウザが開かず、取り込みもしない');

ok(errs.length === 0, 'エラー ' + errs.length + (errs.length ? '：' + errs.slice(0, 3).join(' | ') : ''));
await b.close();
console.log(fails ? `NG ${fails}件` : 'すべて OK'); process.exit(fails ? 1 : 0);
