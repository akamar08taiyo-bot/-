#!/usr/bin/env node
// kanpeki-debug: 画面を実際に開いて「見ただけで分かる異常」を拾い、操作できる部品の一覧を出す。
// これは入口の点検と台帳づくりの道具で、機能の動作確認そのものではない（操作は references/exercise.md の手順で別に行う）。
//
//   node browser-check.cjs --url <開く URL> [--url ...] [--crawl <最大ページ数>] [--work <作業フォルダ>]
//        [--viewports desktop,mobile] [--tz Asia/Tokyo] [--at "2026-01-31T23:30:00+09:00"] [--wait <ミリ秒>]
//        [--storage-file <localStorage に入れる JSON>] [--name <結果フォルダ名>]
//
// 調べること（ページ × 画面幅ごと）:
//   コンソールのエラー・警告 / 例外 / 読み込めなかったファイル（404 等）/ 真っ白な画面 / 横にはみ出す要素 /
//   壊れた画像 / 画面に出ている NaN・undefined・Invalid Date などの文字 / ラベルの無い入力欄 /
//   スマホで勝手に拡大される小さい文字の入力欄 / ボタン・リンク・入力欄の一覧（機能の洗い出し用）/ 全体のスクリーンショット
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lib.cjs');

const args = L.parseArgs(process.argv.slice(2), {
  flags: ['help'],
  values: ['work', 'crawl', 'viewports', 'tz', 'at', 'wait', 'storage-file', 'name', 'locale'],
  multi: ['url'],
});
if (args.help || !args.url) {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 13).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(args.help ? 0 : 2);
}

function loadPlaywright() {
  const tries = [
    () => require('playwright'),
    () => require(path.join(process.cwd(), 'node_modules', 'playwright')),
    () => require('playwright-core'),
    () => require(path.join(process.cwd(), 'node_modules', 'playwright-core')),
    () => require(path.join(process.cwd(), 'node_modules', '@playwright', 'test')),
    () => { const r = L.run('npm root -g', { timeoutSec: 30 }); return require(path.join(r.stdout.trim(), 'playwright')); },
  ];
  for (const t of tries) { try { const m = t(); if (m && m.chromium) return m; } catch { /* 次を試す */ } }
  return null;
}
const pw = loadPlaywright();
if (!pw) {
  console.error([
    'Playwright が見つかりません。次のどれかで続けてください:',
    '  1) この環境に入れる:  npm i -D playwright && npx playwright install chromium',
    '  2) ほかのブラウザ操作手段（組み込みブラウザ・Chrome 連携など）で、このスクリプト冒頭の「調べること」を同じように確かめる',
    '  3) どちらも無理なら、台帳の該当行を unk にして、利用者に見てもらう手順を報告に書く',
  ].join('\n'));
  process.exit(2);
}

const VIEWPORTS = {
  desktop: { width: 1280, height: 800, isMobile: false },
  mobile: { width: 375, height: 667, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  tablet: { width: 768, height: 1024, isMobile: true, hasTouch: true },
};
const viewports = (args.viewports || 'desktop,mobile').split(',').map((v) => v.trim()).filter(Boolean);
for (const v of viewports) if (!VIEWPORTS[v]) L.die(`分からない画面幅: ${v}（desktop / mobile / tablet）`);
const workDir = L.resolveWorkDir('.', args.work);
const outDir = path.join(workDir, 'browser', args.name || 'check');
fs.mkdirSync(outDir, { recursive: true });
const waitMs = Number(args.wait || 600);
const crawlMax = Number(args.crawl || 0);
const storage = args['storage-file'] ? JSON.parse(fs.readFileSync(args['storage-file'], 'utf8')) : null;

// ページの中で実行する点検
function inspect() {
  const vw = document.documentElement.clientWidth;
  const visible = (el) => {
    const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const text = (el) => (el.innerText || el.value || el.getAttribute('aria-label') || el.title || el.placeholder || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const bodyText = document.body ? document.body.innerText || '' : '';
  const overflowPx = Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0) - vw;
  const offenders = [];
  if (overflowPx > 1) {
    for (const el of document.querySelectorAll('body *')) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right > vw + 1 && r.width <= 4 * vw) offenders.push({ over: Math.round(r.right - vw), el: `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.className && typeof el.className === 'string' ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : ''}`, text: text(el).slice(0, 30) });
    }
    offenders.sort((a, b) => b.over - a.over);
  }
  const suspicious = [];
  for (const m of bodyText.matchAll(/(?<![A-Za-z])(NaN|undefined|Invalid Date|\[object Object\]|Infinity|null)(?![A-Za-z])/g)) {
    const i = m.index; suspicious.push(bodyText.slice(Math.max(0, i - 25), i + m[0].length + 25).replace(/\s+/g, ' '));
    if (suspicious.length >= 8) break;
  }
  const labelOf = (el) => {
    if (el.labels && el.labels.length) return el.labels[0].innerText.replace(/\s+/g, ' ').trim().slice(0, 40);
    return el.getAttribute('aria-label') || (el.getAttribute('aria-labelledby') && (document.getElementById(el.getAttribute('aria-labelledby')) || {}).innerText) || '';
  };
  const inputs = [...document.querySelectorAll('input, select, textarea')].filter(visible).map((el) => ({
    type: el.tagName === 'INPUT' ? (el.type || 'text') : el.tagName.toLowerCase(),
    label: labelOf(el) || '', placeholder: el.placeholder || '', name: el.name || el.id || '',
    fontPx: Math.round(parseFloat(getComputedStyle(el).fontSize) * 10) / 10,
  }));
  const buttons = [...document.querySelectorAll('button, [role=button], input[type=submit], input[type=button], summary')].filter(visible).map(text);
  const links = [...document.querySelectorAll('a[href]')].filter(visible).map((a) => ({ text: text(a), href: a.href }));
  const images = [...document.querySelectorAll('img')].filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map((i) => i.getAttribute('src'));
  return {
    title: document.title, lang: document.documentElement.lang || '', textLength: bodyText.trim().length,
    hasGraphics: !!document.querySelector('canvas, svg, img, video'),
    overflowPx: overflowPx > 1 ? overflowPx : 0, offenders: offenders.slice(0, 6), suspicious,
    brokenImages: images, inputs, buttons: [...new Set(buttons)].filter(Boolean), links,
    unlabeledInputs: inputs.filter((i) => !i.label && !['hidden', 'submit', 'button'].includes(i.type)).length,
    hasViewportMeta: !!document.querySelector('meta[name=viewport]'),
  };
}

(async () => {
  const launchOpts = {};
  const exe = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || process.env.CHROME_PATH;
  if (exe) launchOpts.executablePath = exe;
  let browser;
  try { browser = await pw.chromium.launch(launchOpts); } catch (e) {
    console.error(`ブラウザを起動できません: ${e.message.split('\n')[0]}\n  npx playwright install chromium を試すか、ほかのブラウザ操作手段で同じ項目を確かめてください。`);
    process.exit(2);
  }
  const report = { when: new Date().toISOString(), tz: args.tz || 'Asia/Tokyo', at: args.at || null, pages: [] };
  const queue = args.url.map((u) => ({ url: u, from: '(指定)' }));
  const seen = new Set();
  const origins = new Set(args.url.map((u) => new URL(u).origin));
  const norm = (u) => { try { const x = new URL(u); return x.origin + x.pathname.replace(/\/index\.html$/, '/') + x.search + (x.hash.startsWith('#/') || x.hash.startsWith('#!') ? x.hash : ''); } catch { return null; } };

  while (queue.length) {
    const item = queue.shift();
    const key = norm(item.url);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const pageRec = { url: item.url, from: item.from, views: {} };
    for (const vp of viewports) {
      const v = VIEWPORTS[vp];
      const ctx = await browser.newContext({
        viewport: { width: v.width, height: v.height }, isMobile: v.isMobile, hasTouch: !!v.hasTouch,
        deviceScaleFactor: v.deviceScaleFactor || 1, timezoneId: args.tz || 'Asia/Tokyo', locale: args.locale || 'ja-JP',
      });
      const page = await ctx.newPage();
      if (args.at && page.clock) await page.clock.install({ time: new Date(args.at) });
      if (storage) await ctx.addInitScript((data) => { try { for (const [k, val] of Object.entries(data)) localStorage.setItem(k, typeof val === 'string' ? val : JSON.stringify(val)); } catch (e) { /* 使えない環境 */ } }, storage);
      const rec = { consoleErrors: [], consoleWarnings: [], pageErrors: [], failedRequests: [], badResponses: [] };
      page.on('console', (m) => {
        const t = m.type(); const loc = m.location(); const line = `${m.text().slice(0, 400)}${loc && loc.url ? `  (${loc.url.split('/').slice(-2).join('/')}:${loc.lineNumber})` : ''}`;
        if (t === 'error') rec.consoleErrors.push(line); else if (t === 'warning') rec.consoleWarnings.push(line);
      });
      page.on('pageerror', (e) => rec.pageErrors.push(`${e.message}\n${(e.stack || '').split('\n').slice(1, 4).join('\n')}`));
      page.on('requestfailed', (r) => rec.failedRequests.push(`${r.method()} ${r.url()} — ${r.failure() ? r.failure().errorText : ''}`));
      page.on('response', (r) => { if (r.status() >= 400) rec.badResponses.push(`${r.status()} ${r.url()}`); });
      try {
        const resp = await page.goto(item.url, { waitUntil: 'load', timeout: 30000 });
        rec.status = resp ? resp.status() : null;
        await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
        await page.waitForTimeout(waitMs);
        Object.assign(rec, await page.evaluate(inspect));
        const slug = `${key.replace(/^https?:\/\//, '').replace(/[^A-Za-z0-9]+/g, '_').slice(0, 70)}-${vp}`;
        rec.screenshot = path.join(outDir, `${slug}.png`);
        await page.screenshot({ path: rec.screenshot, fullPage: true }).catch((e) => { rec.screenshot = `撮れませんでした: ${e.message.split('\n')[0]}`; });
        if (crawlMax && seen.size + queue.length < crawlMax) {
          for (const l of rec.links || []) {
            const k = norm(l.href);
            if (k && origins.has(new URL(l.href).origin) && !seen.has(k) && !queue.some((qi) => norm(qi.url) === k) && seen.size + queue.length < crawlMax) queue.push({ url: l.href, from: item.url });
          }
        }
      } catch (e) {
        rec.loadError = e.message.split('\n')[0];
      }
      // 要確認の整理（favicon が無いだけの 404 は、使う人が困らないので「気づき」に回す）
      const isFav = (s) => /favicon\.ico/.test(s);
      const favMissing = rec.badResponses.some(isFav) || rec.consoleErrors.some(isFav);
      rec.badResponses = rec.badResponses.filter((s) => !isFav(s));
      rec.consoleErrors = rec.consoleErrors.filter((s) => !isFav(s));
      const issues = [];
      if (rec.loadError) issues.push(`開けない: ${rec.loadError}`);
      const dead = !!(rec.status && rec.status >= 400);
      if (dead) {
        // ページそのものが無いとき: 原因は「そこへ飛ばしたリンク」。同じ 404 を別の言い方で数えない
        issues.push(`ページ自体が ${rec.status}${item.from && item.from !== '(指定)' ? `（${item.from} にあるリンクの行き先。リンクの書き方が公開先の置き場所と合っていない可能性）` : ''}`);
        const own = (t) => t.includes(item.url) || t.includes(item.url.replace(/^https?:\/\/[^/]+/, '').slice(1));
        rec.badResponses = rec.badResponses.filter((t) => !own(t));
        rec.consoleErrors = rec.consoleErrors.filter((t) => !/status of 4\d\d|status of 5\d\d/.test(t));
      }
      if (rec.pageErrors.length) issues.push(`例外 ${rec.pageErrors.length} 件: ${rec.pageErrors[0].split('\n')[0]}`);
      if (rec.consoleErrors.length) issues.push(`コンソールのエラー ${rec.consoleErrors.length} 件: ${rec.consoleErrors[0]}`);
      if (rec.badResponses.length) issues.push(`読み込めないファイル ${rec.badResponses.length} 件: ${rec.badResponses.slice(0, 3).join(' ; ')}`);
      if (rec.failedRequests.length) issues.push(`失敗した通信 ${rec.failedRequests.length} 件: ${rec.failedRequests[0]}`);
      if (!rec.loadError && rec.textLength === 0 && !rec.hasGraphics) issues.push('画面が真っ白（文字も絵も無い）');
      if (rec.overflowPx) issues.push(`横に ${rec.overflowPx}px はみ出す: ${(rec.offenders || []).slice(0, 3).map((o) => `${o.el}(+${o.over}px)`).join(', ')}`);
      if (rec.suspicious && rec.suspicious.length) issues.push(`画面に不自然な文字: ${rec.suspicious.slice(0, 3).map((s) => `「…${s}…」`).join(' ')}`);
      if (rec.brokenImages && rec.brokenImages.length) issues.push(`壊れた画像 ${rec.brokenImages.length} 個: ${rec.brokenImages.slice(0, 3).join(', ')}`);
      if (!dead && vp === 'mobile' && rec.hasViewportMeta === false) issues.push('viewport の指定が無い（スマホで極小表示になる）');
      if (vp === 'mobile' && (rec.inputs || []).some((i) => i.fontPx < 16 && !['checkbox', 'radio', 'range', 'file', 'color'].includes(i.type))) issues.push(`入力欄の文字が 16px 未満（iPhone でタップ時に勝手に拡大される）: ${rec.inputs.filter((i) => i.fontPx < 16).length} 個`);
      const notices = [];
      if (favMissing) notices.push('favicon.ico が無い（タブの小さな絵が出ないだけ）');
      if (rec.consoleWarnings.length) notices.push(`警告 ${rec.consoleWarnings.length} 件: ${rec.consoleWarnings[0]}`);
      if (rec.unlabeledInputs) notices.push(`ラベルの無い入力欄 ${rec.unlabeledInputs} 個`);
      rec.issues = issues; rec.notices = notices;
      pageRec.views[vp] = rec;
      await ctx.close();
    }
    report.pages.push(pageRec);
  }
  await browser.close();

  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  let total = 0;
  console.log(`時刻帯: ${report.tz}${report.at ? ` / 時計を固定: ${report.at}` : ''} / 画面幅: ${viewports.join(', ')}`);
  for (const p of report.pages) {
    console.log(`\n■ ${p.url}`);
    for (const vp of viewports) {
      const r = p.views[vp];
      total += r.issues.length;
      console.log(`  [${vp}] ${r.issues.length ? `要確認 ${r.issues.length} 件` : '見た目上の異常なし'}  題「${r.title || ''}」 文字数 ${r.textLength == null ? '-' : r.textLength}  画像: ${r.screenshot || '-'}`);
      for (const i of r.issues) console.log(`      ! ${i}`);
      for (const n of r.notices) console.log(`      · ${n}`);
    }
    const first = p.views[viewports[0]];
    if (first && !first.loadError) {
      console.log(`  操作できる部品（機能の洗い出しに使う）:`);
      console.log(`    ボタン ${first.buttons.length}: ${first.buttons.slice(0, 40).join(' / ')}`);
      console.log(`    入力欄 ${first.inputs.length}: ${first.inputs.slice(0, 40).map((i) => `${i.label || i.placeholder || i.name || '(無名)'}〈${i.type}〉`).join(' / ')}`);
      const inner = first.links.filter((l) => { try { return origins.has(new URL(l.href).origin); } catch { return false; } });
      console.log(`    リンク ${first.links.length}（うち同じサイト内 ${inner.length}）: ${first.links.slice(0, 25).map((l) => l.text || l.href).join(' / ')}`);
    }
  }
  console.log(`\n合計: ${report.pages.length} ページ × ${viewports.length} 幅、要確認 ${total} 件。詳細: ${path.join(outDir, 'report.json')}`);
  console.log('注意: これは「開いただけ」の点検。ボタンを押す・入力する・保存して読み直す確認は別に行う（references/exercise.md）。スクリーンショットは必ず自分の目で見る。');
})().catch((e) => { console.error(e); process.exit(1); });
