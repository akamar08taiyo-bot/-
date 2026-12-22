// 写真まわりを指で使うときの不具合（2026-12-22 のデバッグ。申請書・見積書作成の全体を、売上管理アプリの決まりも参考にして調べて見つけたもの）：
//   1. 携帯で写真を何枚も入れたときの「貼る順番」：写真の上をすっと上下に動かすと下の写真まで送れる（前は送れず、送ろうとすると順番が入れかわった）
//      長押しでつかんで並べ替え・そのあとの1回目のタップが効く（前は効かなかった）・つかんだまま端に寄せると送られる（指・マウス）
//   2. 北九州市（改修前・改修後に同じ写真）：改修後の枠から入れても改修前にも日付が入る。改修後に日付があっても、改修前を直すと改修後も同じ写真になる
//   3. 携帯の平面図：右下の「← 戻す｜進む →」に「📷 写真へ」がかぶさらない（左下に出る）
//   4. 特定福祉用具の納品写真を貼ってすぐほかのタブを押す：読み込みを待ってから1回で移れる。写真も残る
// usage: node e2e-phototouch.mjs <サイトのURL> <出力フォルダ>（サイトは太陽ポータルと同じ形。tokutei/ も要る）
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import path from 'node:path';

const [site, outDir = 'e2e-out'] = process.argv.slice(2);
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];
const PHONE = {viewport: {width: 390, height: 844}, deviceScaleFactor: 2, hasTouch: true, isMobile: true};

async function openSample(options) {
  const ctx = await browser.newContext({locale: 'ja-JP', ...options});
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  await ctx.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
  const page = await ctx.newPage();
  // 写真の日付を読む部品（tesseract.js）は外から読むので、ここでは読めない（読めなければ日付は読まないだけ）
  page.on('pageerror', (e) => !/tesseract|importScripts/.test(e.message) && errors.push('pageerror: ' + e.message));
  page.on('dialog', (d) => void d.accept());
  await page.goto(`${site}/jutaku-mitsumori/index.html`);
  await page.getByRole('button', {name: /サンプルで試す/}).click();
  await page.getByRole('cell', {name: /（サンプル）山田様邸/}).click();
  await page.getByRole('group', {name: '保存・印刷'}).waitFor();
  return {ctx, page};
}
/** 番号を書いた写真 n 枚 */
async function pictures(page, n) {
  const list = await page.evaluate((n) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const c = document.createElement('canvas');
      [c.width, c.height] = [640, 480];
      const g = c.getContext('2d');
      g.fillStyle = `hsl(${i * 36} 60% 60%)`;
      g.fillRect(0, 0, 640, 480);
      g.fillStyle = '#000';
      g.font = '200px sans-serif';
      g.fillText(String(i + 1), 200, 300);
      out.push(c.toDataURL('image/png').split(',')[1]);
    }
    return out;
  }, n);
  return list.map((b, i) => ({name: `p${i + 1}.png`, mimeType: 'image/png', buffer: Buffer.from(b, 'base64')}));
}
/** 「貼る順番」の画面（写真 n 枚） */
async function ordering(page, n) {
  await page.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
  await page.locator('[data-photo-board]').waitFor();
  await page.locator('input[aria-label="写真のファイル"]').setInputFiles(await pictures(page, n));
  const dlg = page.getByRole('dialog').filter({hasText: '貼る順番'});
  await dlg.waitFor();
  await page.waitForTimeout(300);
  const body = dlg.locator('div.overflow-y-auto');
  return {
    dlg,
    body,
    top: () => body.evaluate((e) => e.scrollTop),
    seq: () => dlg.locator('[data-order-card]').evaluateAll((l) => l.map((e) => Number(e.dataset.orderCard)).join()),
    mid: async (i) => {
      const r = await dlg.locator(`[data-order-card="${i}"]`).boundingBox();
      return {x: r.x + r.width / 2, y: r.y + r.height / 2};
    },
  };
}
/** 指1本：押す（hold ミリ秒待つ）→ 動かす → 止めて待つ → （もう一度動かして）離す */
async function finger(page, a, b, {hold = 0, wait = 0, then} = {}) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, p) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: p ? [p] : []});
  await send('touchStart', a);
  if (hold) await page.waitForTimeout(hold);
  for (let i = 1; i <= 8; i++) {
    await send('touchMove', {x: a.x + ((b.x - a.x) * i) / 8, y: a.y + ((b.y - a.y) * i) / 8});
    await page.waitForTimeout(16);
  }
  if (wait) await page.waitForTimeout(wait);
  const c = await then?.();
  if (c) await send('touchMove', c);
  await page.waitForTimeout(50);
  await send('touchEnd');
  await page.waitForTimeout(300);
}

// ---------------- 1. 貼る順番（携帯・指）
async function orderByFinger() {
  const {ctx, page} = await openSample(PHONE);
  const o = await ordering(page, 10);
  const box = await o.body.boundingBox();
  await finger(page, {x: box.x + 100, y: box.y + box.height - 60}, {x: box.x + 100, y: box.y + 60});
  await page.waitForTimeout(400);
  assert.ok((await o.top()) > 100, '写真の上を上へ動かしても、下の写真まで送れない');
  assert.equal(await o.seq(), '0,1,2,3,4,5,6,7,8,9', '送っただけなのに順番が入れかわった');
  await page.screenshot({path: path.join(outDir, 'phototouch-1-order.png')});
  // 長押しでつかみ、下の端に寄せて送ってから、最後の写真の所で離す
  await o.body.evaluate((e) => (e.scrollTop = 0));
  await page.waitForTimeout(200);
  const a = await o.mid(0);
  await finger(page, a, {x: a.x, y: box.y + box.height - 30}, {hold: 450, wait: 1500, then: () => o.mid(9)});
  assert.equal(await o.seq(), '1,2,3,4,5,6,7,8,9,0', '長押しでつかんで、最後の写真の所へ動かせない');
  // 並べ替えたあとの1回目のタップが効く
  const card = o.dlg.locator('[data-order-card="9"]');
  assert.equal(await card.getAttribute('aria-pressed'), 'false');
  await card.tap();
  assert.equal(await card.getAttribute('aria-pressed'), 'true', '並べ替えたあとの1回目のタップが効かない');
  await ctx.close();
  // 画面に入る枚数なら、長押しなしですぐつかめる（今までどおり）
  const few = await openSample(PHONE);
  const p = await ordering(few.page, 3);
  await finger(few.page, await p.mid(0), await p.mid(1));
  assert.equal(await p.seq(), '1,0,2', '3枚のとき、すぐにつかんで並べ替えられない');
  await p.dlg.locator('[data-order-card="2"]').tap();
  assert.equal(await p.dlg.locator('[data-order-card="2"]').getAttribute('aria-pressed'), 'true');
  await few.ctx.close();
}
// ---------------- 1. 貼る順番（パソコン・マウス）：つかんだまま下の端に寄せると送られる
async function orderByMouse() {
  const {ctx, page} = await openSample({viewport: {width: 1000, height: 520}});
  const o = await ordering(page, 10);
  const box = await o.body.boundingBox();
  const a = await o.mid(0);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x, box.y + box.height - 20, {steps: 8});
  await page.waitForTimeout(1800);
  const last = await o.mid(9);
  await page.mouse.move(last.x, last.y, {steps: 3});
  await page.mouse.up();
  assert.equal(await o.seq(), '1,2,3,4,5,6,7,8,9,0', 'マウスで端に寄せても送られない');
  assert.equal(await o.dlg.locator('[aria-pressed="true"]').count(), 0, 'ドラッグしただけで押したことになった');
  await ctx.close();
}
// ---------------- 2. 北九州市の改修前・改修後の日付
async function kitakyushu() {
  const {ctx, page} = await openSample({viewport: {width: 1366, height: 900}});
  await page.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
  await page.getByRole('combobox', {name: '保険者', exact: true}).selectOption('kitakyushu');
  const board = page.locator('[data-photo-board]');
  const [first, second] = await pictures(page, 2);
  const drop = (label, f) =>
    board.getByRole('button', {name: label, exact: true}).evaluate((el, d) => {
      const dt = new DataTransfer();
      dt.items.add(new File([Uint8Array.from(atob(d), (c) => c.charCodeAt(0))], 'x.png', {type: 'image/png'}));
      for (const ev of ['dragenter', 'dragover', 'drop']) el.dispatchEvent(new DragEvent(ev, {dataTransfer: dt, bubbles: true, cancelable: true}));
    }, f.buffer.toString('base64'));
  const seen = (label) => board.getByRole('button', {name: label, exact: true}).evaluate((e) => [e.querySelector('img')?.src ?? '', e.querySelector('[data-stamp]')?.dataset.stamp ?? '']);
  await page.waitForTimeout(400);
  await drop('①玄関 改修後', first);
  await board.getByRole('button', {name: '①玄関 改修後', exact: true}).locator('[data-stamp]').waitFor();
  const [b1, a1] = [await seen('①玄関 改修前'), await seen('①玄関 改修後')];
  assert.ok(b1[0] && b1[0] === a1[0], '改修前にも同じ写真が入らない');
  assert.ok(b1[1] && b1[1] === a1[1], `改修前に日付が入らない ${b1[1]}`);
  await drop('①玄関 改修前', second);
  await page.waitForFunction((src) => document.querySelector('[data-photo-board] [aria-label="①玄関 改修前"] img')?.src !== src, b1[0]);
  await page.waitForTimeout(400);
  const [b2, a2] = [await seen('①玄関 改修前'), await seen('①玄関 改修後')];
  assert.equal(a2[0], b2[0], '改修前を直しても、改修後が前の写真のまま');
  assert.ok(b2[1] && a2[1], '日付が消えた');
  assert.equal(await page.getByRole('button', {name: /改修前を複製/}).count(), 0, '同じ写真なのに「改修前を複製」が出る');
  await ctx.close();
}
// ---------------- 3. 携帯の平面図：「← 戻す｜進む →」に「📷 写真へ」がかぶさらない
async function madori() {
  for (const viewport of [{width: 390, height: 844}, {width: 360, height: 740}, {width: 820, height: 1180}]) {
    const {ctx, page} = await openSample({...PHONE, viewport});
    await page.getByRole('tab', {name: '📐 平面図'}).click();
    const swipe = page.locator('[data-swipe-undo]');
    await swipe.waitFor();
    await page.getByText(/^サンプルの部材/).waitFor({state: 'detached'}); // 画面の下のお知らせ（数秒で消える）がなくなってから
    await swipe.evaluate((e) => window.scrollBy(0, e.getBoundingClientRect().bottom - window.innerHeight + 40));
    await page.waitForTimeout(400);
    const at = await swipe.evaluate((e) => {
      const r = e.getBoundingClientRect();
      return [0.1, 0.5, 0.9].map((k) => e.contains(document.elementFromPoint(r.left + r.width * k, r.top + r.height / 2)));
    });
    assert.equal(await page.locator('[data-photo-fab]').count(), 1, `${viewport.width}px：「写真へ」が出ていない`);
    assert.deepEqual(at, [true, true, true], `${viewport.width}px：「戻す・進む」に何かがかぶさっている`);
    if (viewport.width === 390) await page.screenshot({path: path.join(outDir, 'phototouch-3-madori.png')});
    await ctx.close();
  }
}
// ---------------- 4. 納品写真を読み込んでいる間にほかのタブを押す
async function tokuteiTab() {
  const {ctx, page} = await openSample({viewport: {width: 1366, height: 900}});
  await page.getByRole('tab', {name: '🛁 特定福祉用具申請書'}).click();
  const tk = page.frameLocator('iframe[data-tokutei]');
  const slot = tk.locator('[data-photo-slot]').first();
  await slot.waitFor();
  await slot.evaluate(async (el) => {
    const dt = new DataTransfer();
    for (let i = 0; i < 4; i++) {
      const c = document.createElement('canvas');
      [c.width, c.height] = [3000, 2200];
      const g = c.getContext('2d');
      for (let k = 0; k < 400; k++) {
        g.fillStyle = `hsl(${(k * 47) % 360} 60% 60%)`;
        g.fillRect((k * 397) % 3000, (k * 211) % 2200, 300, 300);
      }
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95));
      dt.items.add(new File([blob], `a${i}.jpg`, {type: 'image/jpeg'}));
    }
    el.focus();
    el.dispatchEvent(new ClipboardEvent('paste', {clipboardData: dt, bubbles: true, cancelable: true}));
  });
  await tk.locator('[data-photo-slot][aria-busy="true"]').first().waitFor();
  const other = page.getByRole('tab', {name: '📝 住宅改修申請書'});
  await other.click();
  await page.waitForFunction(() => document.querySelector('[role=tab][aria-selected=true]')?.getAttribute('aria-label') === '📝 住宅改修申請書', null, {timeout: 2600});
  assert.equal(await page.getByText(/保存を確認できません/).count(), 0);
  await page.getByRole('tab', {name: '🛁 特定福祉用具申請書'}).click();
  await tk.locator('[data-photo-slot] [data-photo]').nth(3).waitFor();
  await ctx.close();
}

// たがいに別の画面（保存場所も別）なので、2つずつ同時に
await Promise.all([orderByFinger(), kitakyushu()]);
await Promise.all([orderByMouse(), madori()]);
await tokuteiTab();
assert.deepEqual(errors, []);
await browser.close();
console.log('OK 貼る順番・北九州市の日付・平面図の戻す・納品写真のタブ替え');
