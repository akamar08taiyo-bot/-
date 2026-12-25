// 申請書アプリの点検の道具の共通の部品。架空のサンプルの様邸（「サンプルで試す」）だけを使い、外のサイトにはつながない。
const {chromium: engine} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
// 日本語のファイル名が「download」にならないように
export const launch = () => engine.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});

export const SIZES = {
  pc: {viewport: {width: 1366, height: 768}},
  ipad: {viewport: {width: 1180, height: 820}, hasTouch: true},
  ipadv: {viewport: {width: 820, height: 1180}, hasTouch: true},
  phone: {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true},
  small: {viewport: {width: 360, height: 740}, hasTouch: true, isMobile: true},
};
/** 住宅改修の保険者（SHINSEI のキー） */
export const INSURERS = ['kanda', 'yukuhashi', 'miyako', 'kouiki', 'kurume', 'iizuka', 'oita', 'fukuoka', 'kitakyushu'];
export const TABS = ['📝 住宅改修申請書', '📋 工事見積書', '🛁 特定福祉用具申請書', '🏷 販売見積書', '📄 理由書', '📐 平面図', '📷 特定福祉用具写真'];
/** 画面で起きたエラー（文字の読み取りの部品は外から読むので、ここでは読めない。それは数えない） */
export const errors = [];

/** 画面を開く。init はページより先に動かすもの */
export async function open(browser, site, options, {path = 'jutaku-mitsumori/index.html', init} = {}) {
  const ctx = await browser.newContext({...options, locale: 'ja-JP', timezoneId: 'Asia/Tokyo'});
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'}));
    } catch {}
    window.print = () => {};
  });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const note = (s) => !/tesseract|importScripts|ERR_FAILED|Failed to load resource/.test(s) && !errors.includes(s) && errors.push(s);
  page.on('pageerror', (e) => note('pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && note('console: ' + m.text().slice(0, 300)));
  page.on('dialog', (d) => void d.accept());
  await page.goto(`${site}/${path}`);
  return {ctx, page};
}
/** サンプルの様邸を開いたところまで */
export async function sample(browser, site, options, more) {
  const r = await open(browser, site, options, more);
  await r.page.getByRole('button', {name: /サンプルで試す/}).click();
  await r.page.getByRole('cell', {name: /（サンプル）山田様邸/}).click();
  await r.page.getByRole('group', {name: '保存・印刷'}).waitFor();
  return r;
}
export async function insurer(page, key) {
  await page.getByRole('tab', {name: TABS[0]}).click();
  await page.getByRole('combobox', {name: '保険者', exact: true}).selectOption(key);
  await page.waitForTimeout(500);
}
/** 画面の中で動かす（evaluate に渡す）：横のはみ出し・おかしな文字・文字の切れたボタン・押すものどうしの重なり */
export const look = () => {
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
  // 押すものどうしの重なり（中に入っているもの・浮いているもの・見えない所のものは除く）
  const floats = (e) => {
    for (let p = e; p; p = p.parentElement) if (/fixed|absolute|sticky/.test(getComputedStyle(p).position)) return true;
    return false;
  };
  // 送って見る枠の中は、見えている所だけ
  const seen = (e) => {
    const {left, top, right, bottom} = e.getBoundingClientRect();
    const q = {left, top, right, bottom};
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).overflow === 'visible') continue;
      const c = p.getBoundingClientRect();
      q.left = Math.max(q.left, c.left);
      q.top = Math.max(q.top, c.top);
      q.right = Math.min(q.right, c.right);
      q.bottom = Math.min(q.bottom, c.bottom);
    }
    return q;
  };
  const list = [...document.querySelectorAll('button, [role=tab], a, select, input:not([type=checkbox]):not([type=radio]):not([type=file])')]
    .filter((e) => e.offsetParent && !floats(e))
    .map((e) => [e, seen(e)])
    .filter(([, q]) => q.right - q.left > 4 && q.bottom - q.top > 4);
  const name = (e) => (e.getAttribute('aria-label') || e.innerText || e.tagName).trim().slice(0, 16);
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const [[a, p], [b, q]] = [list[i], list[j]];
      if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 3 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3 && !a.contains(b) && !b.contains(a)) r.push(`重なり「${name(a)}」と「${name(b)}」`);
    }
  return [...new Set(r)];
};
/** 番号を書いた写真 n 枚（setInputFiles に渡す） */
export async function pictures(page, n, w = 640, h = 480) {
  const list = await page.evaluate(
    ([n, w, h]) =>
      Array.from({length: n}, (_, i) => {
        const c = document.createElement('canvas');
        [c.width, c.height] = [w, h];
        const g = c.getContext('2d');
        g.fillStyle = `hsl(${i * 36} 60% 60%)`;
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#000';
        g.font = `${Math.round(h * 0.4)}px sans-serif`;
        g.fillText(String(i + 1), w * 0.3, h * 0.65);
        return c.toDataURL('image/png').split(',')[1];
      }),
    [n, w, h],
  );
  return list.map((b, i) => ({name: `p${i + 1}.png`, mimeType: 'image/png', buffer: Buffer.from(b, 'base64')}));
}
/** 指1本で a から b へ。hold＝押したまま待つ時間（長押し） */
export async function finger(page, a, b, {hold = 0, steps = 8} = {}) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, p) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: p ? [p] : []});
  await send('touchStart', a);
  if (hold) await page.waitForTimeout(hold);
  for (let i = 1; i <= steps; i++) {
    await send('touchMove', {x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps});
    await page.waitForTimeout(16);
  }
  await send('touchEnd');
}
/** 終わり：所見とエラーを出し、あれば終わりのコード 1 */
export async function finish(browser, title, found) {
  await browser.close();
  const all = [...new Set([...found, ...errors])];
  console.log(`${all.length ? 'NG' : 'OK'} ${title} 所見 ${all.length}`);
  for (const x of all) console.log('  - ' + x);
  process.exit(all.length ? 1 : 0);
}
