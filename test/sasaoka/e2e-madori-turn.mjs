// タブレットを逆さにしたときの平面図（ユーザーの指示「平面図を逆さにしたときに自動的に元に戻ってしまうので、やめてほしい」「固定かそのままひっくり返すか選べるように」
// 「玄関、和室などの文字はひっくり返して、図はそのままにする」2026-12-28）：
//   図を固定（初め）：部屋・手すりは端末の上で同じ所・同じ向き、文字だけ読める向き。逆さのまま、描く・選ぶ・動かす・大きさ・回す・移動・拡大・文字が押した所に入る
//   図も回す：今までどおり図も起きる（この端末に覚える）。縦をはさんでも・ほかのタブから戻っても同じ。印刷・Excel は変わらない。パソコンには出ない。間取りは架空
// usage: node e2e-madori-turn.mjs <サイトのURL> <出力フォルダ>
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import path from 'node:path';

const [site, outDir] = process.argv.slice(2);
const log = (...a) => console.log('•', ...a);
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];
const LAND = {width: 1180, height: 820};
const PORT = {width: 820, height: 1180};
const M = 910;

/** 端末の向きを変えられる画面。angle は開いたときの向き */
async function openPlan(options, angle = 90) {
  const ctx = await browser.newContext({viewport: LAND, hasTouch: true, locale: 'ja-JP', acceptDownloads: true, ...options});
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  await ctx.addInitScript((a) => {
    localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'}));
    window.__angle = Number(sessionStorage.getItem('angle') ?? a);
    Object.defineProperty(ScreenOrientation.prototype, 'angle', {configurable: true, get: () => window.__angle});
    window.print = () => {};
  }, angle);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_FAILED/.test(m.text()) && errors.push('console: ' + m.text()));
  page.on('dialog', (d) => d.accept());
  await page.goto(`${site}/jutaku-mitsumori/index.html`);
  await page.getByRole('button', {name: /サンプルで試す/}).click();
  await page.getByRole('cell', {name: /（サンプル）山田様邸/}).click();
  await page.getByRole('tab', {name: '📐 平面図'}).click();
  await page.locator('[data-madori-canvas] svg').waitFor();
  return {ctx, page};
}
/** 端末を回す（横→横は大きさが変わらない。縦をはさむときは size） */
const turnTo = async (page, angle, size) => {
  if (size) await page.setViewportSize(size);
  await page.evaluate((a) => {
    window.__angle = a;
    sessionStorage.setItem('angle', a);
    screen.orientation.dispatchEvent(new Event('change'));
    window.dispatchEvent(new Event('orientationchange'));
  }, angle);
  await page.waitForTimeout(250);
};
const flipped = (page) => page.locator('[data-madori-canvas] svg[data-flip]').count();
/** 図の mm → 画面の位置（逆さに見せているときも） */
const toPx = (page, x, y) =>
  page.evaluate(
    ([x, y]) => {
      const s = document.querySelector('[data-madori-canvas] svg');
      const vb = s.viewBox.baseVal;
      const r = s.getBoundingClientRect();
      const [px, py] = [((x - vb.x) * r.width) / vb.width, ((y - vb.y) * r.height) / vb.height];
      return s.hasAttribute('data-flip') ? {x: r.right - px, y: r.bottom - py} : {x: r.left + px, y: r.top + py};
    },
    [x, y],
  );
/** 画面の位置 → 図の mm */
const fromPx = (page, x, y) =>
  page.evaluate(
    ([x, y]) => {
      const s = document.querySelector('[data-madori-canvas] svg');
      const v = s.viewBox.baseVal;
      const r = s.getBoundingClientRect();
      const [px, py] = s.hasAttribute('data-flip') ? [r.right - x, r.bottom - y] : [x - r.left, y - r.top];
      return [v.x + (px * v.width) / r.width, v.y + (py * v.height) / r.height];
    },
    [x, y],
  );
const scale = (page) => page.evaluate(() => { const s = document.querySelector('[data-madori-canvas] svg'); return s.getBoundingClientRect().width / s.viewBox.baseVal.width; });
const toTools = (page) => page.evaluate(() => document.querySelector('[role="toolbar"][aria-label="描く道具"]')?.scrollIntoView({block: 'start'}));
const dragPx = async (page, p, q) => {
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move((p.x + q.x) / 2, (p.y + q.y) / 2, {steps: 3});
  await page.mouse.move(q.x, q.y, {steps: 3});
  await page.mouse.up();
  await page.waitForTimeout(60);
};
const drag = async (page, a, b) => dragPx(page, await toPx(page, ...a), await toPx(page, ...b));
const click = async (page, x, y) => {
  const p = await toPx(page, x, y);
  await page.mouse.click(p.x, p.y);
};
const cat = (page, name) => page.getByRole('tab', {name, exact: true}).click();
const tool = (page, name) => page.getByRole('button', {name, exact: true}).first().click();
/** 図の文字：画面での位置（方眼のまん中から）と、起きているか */
const letters = (page) =>
  page.evaluate(() => {
    const s = document.querySelector('[data-madori-canvas] svg');
    const c = s.getBoundingClientRect();
    return [...s.querySelectorAll('g:not([opacity]):not([data-turn-handle]) text')].filter((t) => !t.closest('[data-turn-handle]')).map((t) => {
      const r = t.getBoundingClientRect();
      const m = t.getScreenCTM();
      return {t: t.textContent, x: r.left + r.width / 2 - c.left - c.width / 2, y: r.top + r.height / 2 - c.top - c.height / 2, deg: Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI) || 0};
    });
  });
/** 赤い手すり・選んだ枠などの画面での四角 */
const box = (page, sel) => page.locator(`[data-madori-canvas] svg ${sel}`).first().boundingBox();
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}：${a} と ${b}`);
/** 保存された図の部品（IndexedDB の様邸） */
const saved = async (page) => {
  await page.waitForTimeout(900);
  return page.evaluate(async () => {
    const dbs = await indexedDB.databases();
    for (const {name} of dbs) {
      const db = await new Promise((ok, no) => { const q = indexedDB.open(name); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
      for (const st of db.objectStoreNames) {
        const all = await new Promise((ok) => { const q = db.transaction(st).objectStore(st).getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => ok([]); });
        for (const v of all.flat()) {
          const jobs = Array.isArray(v?.jobs) ? v.jobs : Array.isArray(v) ? v : [v];
          const j = jobs.find((x) => x?.madori?.floors?.[0]?.items?.length);
          if (j) { db.close(); return JSON.parse(JSON.stringify(j.madori.floors[0].items)); }
        }
      }
      db.close();
    }
    return null;
  });
};

/** 架空の間取り */
async function draw(page) {
  await toTools(page);
  for (const [name, a, b] of [
    ['和室', [0, 0], [4 * M, 3 * M]],
    ['玄関', [4 * M, 0], [6 * M, 2 * M]],
    ['廊下', [4 * M, 2 * M], [6 * M, 3 * M]],
    ['K', [0, 3 * M], [3 * M, 6 * M]],
    ['浴室', [3 * M, 3 * M], [6 * M, 6 * M]],
  ]) {
    await cat(page, '部屋');
    await page.locator('[data-madori-palette]').getByRole('button', {name, exact: true}).click();
    await drag(page, a, b);
    await click(page, -600, -600); // 選んだ部屋を外す（つまみをつかまないように）
  }
  await tool(page, '全体');
  await cat(page, '家具');
  await page.locator('[data-madori-palette]').getByRole('button', {name: '冷蔵庫', exact: true}).click();
  await click(page, 400, 5.4 * M);
  await page.getByRole('button', {name: /① 番号/}).click();
  await click(page, 5.6 * M, 1.4 * M);
  await page.getByRole('button', {name: '番号を確定'}).click();
  await page.getByRole('button', {name: /^横棒/}).first().click();
  await drag(page, [4.2 * M, 1.8 * M], [5.4 * M, 1.8 * M]);
  await page.getByLabel('寸法', {exact: true}).check();
  await page.getByLabel('広さ（帖）').check();
  await page.getByRole('button', {name: '文字', exact: true}).click();
  await click(page, 6.5 * M, 4 * M);
  await page.getByLabel('図に打つ文字').fill('見本のメモ');
  await page.keyboard.press('Enter');
  await page.getByRole('button', {name: '↖ 選ぶ・動かす'}).click();
  await click(page, -600, 7 * M);
  await page.waitForTimeout(150);
}

// ---------------- 1. 図を固定（初め）
{
  const {ctx, page} = await openPlan();
  await draw(page);
  await page.getByText(/^サンプルの部材/).waitFor({state: 'detached'});
  const before = await letters(page);
  const rail0 = await box(page, 'path[stroke="#e01b24"]');
  const wall0 = await box(page, 'g:not([opacity]) rect[stroke="#203a55"]');
  const items0 = await saved(page);
  assert.ok(before.length >= 14 && items0.length === 9, `架空の間取り ${before.length} ${items0?.length}`);
  assert.equal(await flipped(page), 0);
  await page.screenshot({path: path.join(outDir, 'turn-1-normal.png')});

  await turnTo(page, 270);
  assert.equal(await flipped(page), 1, '逆さにしても図が起き直る');
  assert.equal(await page.getByRole('radio', {name: '図を固定'}).getAttribute('aria-checked'), 'true');
  const cv = await page.locator('[data-madori-canvas] svg').boundingBox();
  const mirror = (b) => ({x: cv.x * 2 + cv.width - b.x - b.width, y: cv.y * 2 + cv.height - b.y - b.height});
  for (const [sel, b0] of [['path[stroke="#e01b24"]', rail0], ['g:not([opacity]) rect[stroke="#203a55"]', wall0]]) {
    const b1 = await box(page, sel);
    near(b1.x, mirror(b0).x, 1.5, sel);
    near(b1.y, mirror(b0).y, 1.5, sel);
  }
  const after = await letters(page);
  assert.deepEqual(after.map((x) => x.t), before.map((x) => x.t));
  after.forEach((a, i) => {
    const b = before[i];
    assert.equal(a.deg, b.deg, `「${a.t}」の字が読める向きでない（${b.deg}° → ${a.deg}°）`);
  });
  // 文字は端末の上の同じ所で向きだけ変わる。名前と広さの2行は、上下の順（名前が上）を保つ
  for (const [i, a] of after.entries()) if (!/帖|^(和室|玄関|廊下|K|浴室)$/.test(a.t)) {
    near(a.x, -before[i].x, 4, `「${a.t}」の横の位置`);
    near(a.y, -before[i].y, 4, `「${a.t}」の縦の位置`);
  }
  const [w, wa] = [after.find((x) => x.t === '和室'), after[after.findIndex((x) => x.t === '和室') + 1]];
  assert.ok(/帖/.test(wa.t) && wa.y > w.y, '部屋の名前の下に広さ');
  assert.ok(w.x > 0 && before.find((x) => x.t === '和室').x < 0, '和室は画面の反対側（端末の上では同じ所）');
  assert.deepEqual(await saved(page), items0, '逆さにしただけで図の中身は変わらない');
  await page.screenshot({path: path.join(outDir, 'turn-2-fixed.png')});
  log('図を固定：部屋・手すりは端末の上の同じ所、文字だけ読める向き（部屋・広さ・寸法・番号・メモ・冷蔵庫）');

  // ---- 逆さのまま操作（図の外にも描けるように引く）
  await tool(page, '縮小');
  await tool(page, '縮小');
  // 部屋を描く：画面の左上から右下へなぞった所に入る
  await cat(page, '部屋');
  await page.locator('[data-madori-palette]').getByRole('button', {name: 'トイレ', exact: true}).click();
  const [p, q] = [await toPx(page, 8 * M, 2 * M), await toPx(page, 6 * M, 0)];
  assert.ok(p.x < q.x && p.y < q.y);
  await dragPx(page, p, q);
  let list = await saved(page);
  const wc = list.at(-1);
  assert.deepEqual([wc.type, wc.x, wc.y, wc.w, wc.h], ['トイレ', 6 * M, 0, 2 * M, 2 * M], '画面でなぞった所に部屋が入らない');
  // ↻ のつまみは画面の上の側。角のつまみで大きさ、中をつかんで動かす
  const [th, sb] = [await page.locator('[data-turn-handle] circle').boundingBox().catch(() => null), await toPx(page, 7 * M, 2 * M)];
  assert.ok(th && th.y + th.height < sb.y && Math.abs(th.x + th.width / 2 - sb.x) < 2, `回すつまみが画面の上の側にない ${JSON.stringify([th, sb])}`);
  await drag(page, [8 * M, 2 * M], [8.5 * M, 2.5 * M]);
  list = await saved(page);
  assert.deepEqual([list.at(-1).x, list.at(-1).y, list.at(-1).w, list.at(-1).h], [6 * M, 0, 2.5 * M, 2.5 * M], '角のつまみ');
  const k = await scale(page);
  const g0 = await toPx(page, 7 * M, 1.6 * M);
  await dragPx(page, g0, {x: g0.x - 2 * M * k, y: g0.y + M * k}); // 画面の左へ2マス・下へ1マス
  list = await saved(page);
  near(list.at(-1).x, 8 * M, 20, '画面の左へ＝図の右へ');
  near(list.at(-1).y, -M, 20, '画面の下へ＝図の上へ');
  // 微調整の →・矢印キー →：画面の右へ
  const x0 = list.at(-1).x;
  await page.getByRole('button', {name: '右へ 10mm 動かす'}).click();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  list = await saved(page);
  assert.deepEqual([x0 - list.at(-1).x, list.at(-1).y > -M - 20], [20, true], '微調整・矢印キーは画面の向き');
  for (let i = 0; i < 5; i++) await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  assert.deepEqual((await saved(page)).map((x) => x.id), items0.map((x) => x.id), '戻すで元どおり');
  log('逆さのまま：描く・角のつまみ・動かす・微調整・矢印キー・戻す');

  // 名前の位置の矢印
  await click(page, 1 * M, 0.5 * M);
  const nm = async () => (await letters(page)).find((x) => x.t === '和室');
  const n0 = await nm();
  await page.getByRole('button', {name: '名前を右へ'}).click();
  await page.getByRole('button', {name: '名前を下へ'}).click();
  const n1 = await nm();
  assert.ok(n1.x > n0.x + 2 && n1.y > n0.y + 2, '名前の位置の矢印は画面の向き');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Escape');

  // 文字：押した所から右へ入る。打ち直しても左上は動かない
  await page.getByRole('button', {name: '文字', exact: true}).click();
  const tp = await toPx(page, 8.5 * M, 5 * M);
  await page.mouse.click(tp.x, tp.y);
  const ta = page.getByLabel('図に打つ文字');
  const tb = await ta.boundingBox();
  assert.ok(Math.abs(tb.x - tp.x) < 12 && Math.abs(tb.y - tp.y) < 12, `入力欄が押した所にない ${JSON.stringify([tb, tp])}`);
  await ta.fill('段差あり');
  await page.keyboard.press('Enter');
  const memo = async (t) => page.locator('[data-madori-canvas] svg text', {hasText: t}).boundingBox();
  const m1 = await memo('段差あり');
  assert.ok(Math.abs(m1.x - tp.x) < 6 && Math.abs(m1.y - tp.y) < 8, `文字が押した所に入らない ${JSON.stringify([m1, tp])}`);
  await page.mouse.dblclick(m1.x + m1.width / 2, m1.y + m1.height / 2);
  const tb2 = await ta.boundingBox();
  assert.ok(Math.abs(tb2.x - m1.x) < 12 && Math.abs(tb2.y - m1.y) < 12, `打ち直しの欄が文字の所にない ${JSON.stringify([tb2, m1])}`);
  await ta.fill('段差あり（見本）');
  await page.keyboard.press('Enter');
  const m2 = await memo('段差あり（見本）');
  assert.ok(Math.abs(m2.x - m1.x) < 6 && Math.abs(m2.y - m1.y) < 4, `打ち直すと文字がずれる ${JSON.stringify([m1, m2])}`);
  await page.keyboard.press('Escape');
  // 部屋の名前の入力欄は名前の所
  await page.getByRole('button', {name: '↖ 選ぶ・動かす'}).click();
  const bath = await toPx(page, 4.5 * M, 4.5 * M);
  await page.mouse.dblclick(bath.x, bath.y);
  const rb = await ta.boundingBox();
  assert.ok(Math.abs(rb.x + rb.width / 2 - bath.x) < 6 && Math.abs(rb.y + rb.height / 2 - bath.y) < 14, `部屋の名前の欄 ${JSON.stringify([rb, bath])}`);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.screenshot({path: path.join(outDir, 'turn-3-edited.png')});
  log('逆さのまま：文字は押した所から右へ・打ち直しても動かない・部屋の名前の欄');

  // 動かす・拡大：何もない所を指でドラッグ・2本の指・ホイール・スクロールバー・−＋
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: pts.map(([x, y], id) => ({x, y, id}))});
  const at = async () => toPx(page, 0, 0);
  let o0 = await at();
  const free = await toPx(page, -500, 7 * M);
  await touch('touchStart', [[free.x, free.y]]);
  for (let i = 1; i <= 6; i++) await touch('touchMove', [[free.x - i * 10, free.y + i * 6]]);
  await touch('touchEnd', []);
  await page.waitForTimeout(80);
  let o1 = await at();
  near(o1.x - o0.x, -60, 2, '指で動かす（横）');
  near(o1.y - o0.y, 36, 2, '指で動かす（縦）');
  const mid = {x: cv.x + cv.width / 2, y: cv.y + cv.height / 2};
  const k0 = await scale(page);
  const anchor = await fromPx(page, mid.x + 60, mid.y);
  await touch('touchStart', [[mid.x, mid.y], [mid.x + 120, mid.y]]);
  for (let i = 1; i <= 6; i++) await touch('touchMove', [[mid.x - i * 10, mid.y], [mid.x + 120 + i * 10, mid.y]]);
  await touch('touchEnd', []);
  await page.waitForTimeout(80);
  near((await scale(page)) / k0, 2, 0.1, '2本の指で拡大');
  const an = await toPx(page, ...anchor);
  near(an.x, mid.x + 60, 3, '2本の指のまん中が動かない（横）');
  near(an.y, mid.y, 3, '2本の指のまん中が動かない（縦）');
  const w0 = {x: mid.x + 150, y: mid.y - 100};
  const wp = await fromPx(page, w0.x, w0.y);
  const k1 = await scale(page);
  await page.mouse.move(w0.x, w0.y);
  await page.mouse.wheel(0, -200);
  await page.waitForTimeout(80);
  const w1 = await toPx(page, ...wp);
  assert.ok((await scale(page)) > k1 * 1.2, 'ホイールで拡大');
  near(w1.x, w0.x, 2, 'ホイールの拡大はマウスの所を中心に');
  near(w1.y, w0.y, 2, 'ホイールの拡大はマウスの所を中心に');
  o0 = await at();
  await page.evaluate(() => scrollBy(0, 60)); // 下のスクロールバーが画面に入るように
  for (const axis of ['x', 'y']) {
    const t = await page.locator(`[data-scroll-thumb="${axis}"]`).boundingBox();
    const [a, b] = [{x: t.x + t.width / 2, y: t.y + t.height / 2}, {x: t.x + t.width / 2 + (axis === 'x' ? -30 : 0), y: t.y + t.height / 2 + (axis === 'y' ? -30 : 0)}];
    o0 = await at();
    await dragPx(page, a, b);
    o1 = await at();
    assert.ok(o1[axis] > o0[axis] + 10, `スクロールバー（${axis}）：つまみを左・上へ動かすと、図は右・下へ ${o0[axis]} → ${o1[axis]}`);
  }
  log('逆さのまま：指で動かす・2本の指・ホイール・スクロールバー');

  // 縦をはさんで回しても、見ていた所・大きさのまま（すぐ戻ったとき）
  const vb = () => page.evaluate(() => { const v = document.querySelector('[data-madori-canvas] svg').viewBox.baseVal; return [v.x, v.y, v.width, v.height].map(Math.round); });
  const v0 = await vb();
  await turnTo(page, 0, PORT);
  assert.equal(await flipped(page), 0, '縦は起きている');
  await page.screenshot({path: path.join(outDir, 'turn-4-portrait.png')});
  await turnTo(page, 90, LAND);
  assert.equal(await flipped(page), 0, '初めの横に戻すと起きている');
  assert.deepEqual(await vb(), v0, '縦をはさんで回しても見ていた所のまま');
  await turnTo(page, 0, PORT);
  await turnTo(page, 270, LAND);
  assert.equal(await flipped(page), 1, '縦をはさんでも逆さと分かる');
  assert.deepEqual(await vb(), v0);
  // 縦でも逆さ（180°）にすれば図はそのまま
  await turnTo(page, 180, PORT);
  assert.equal(await flipped(page), 1);
  await turnTo(page, 270, LAND);
  await tool(page, '全体');

  // 印刷・Excel は、逆さにしていないときと同じ
  const sheet = async () => {
    await page.getByRole('button', {name: '🖨 平面図を印刷'}).click();
    const h = await page.locator('.madori-page').first().innerHTML();
    await page.getByRole('button', {name: '✕ 閉じる'}).click();
    return h;
  };
  const down = await sheet();
  assert.ok(down.includes('和室') && !down.includes('rotate(180'), '印刷の字は回さない');
  await turnTo(page, 90);
  assert.equal(await sheet(), down, '印刷は逆さにしても同じ');
  await turnTo(page, 270);

  // ほかのタブから戻っても逆さのまま（端末を回していなければ）。離れているあいだに回していたら起きている
  const go = async (name) => {
    await page.getByRole('tab', {name}).click();
    await page.waitForTimeout(200);
  };
  await go('📄 理由書');
  await go('📐 平面図');
  assert.equal(await flipped(page), 1, 'ほかのタブから戻ると図が起きてしまう');
  await go('📄 理由書');
  await turnTo(page, 90);
  await turnTo(page, 270);
  await turnTo(page, 90);
  await go('📐 平面図');
  assert.equal(await flipped(page), 0, '離れているあいだに回したら、いまの向きで起きている');
  await turnTo(page, 270);
  assert.equal(await flipped(page), 1);

  // ---------------- 2. 図も回す：今までどおり（図も文字も起きる）。この端末に覚える
  await page.getByRole('radio', {name: '図も回す'}).click();
  assert.equal(await flipped(page), 0);
  const upd = await letters(page);
  assert.ok(upd.find((x) => x.t === '和室').x < 0 && upd.every((x) => x.deg === 0 || Math.abs(x.deg) === 90), '図も回す＝起きた図');
  await page.screenshot({path: path.join(outDir, 'turn-5-follow.png')});
  await turnTo(page, 90);
  await turnTo(page, 270);
  assert.equal(await flipped(page), 0, '図も回すなら、逆さにしても起き直る');
  await page.waitForTimeout(900);
  await page.reload();
  await page.locator('[data-madori-canvas] svg').waitFor();
  assert.equal(await page.getByRole('radio', {name: '図も回す'}).getAttribute('aria-checked'), 'true', '選んだほうを覚える');
  await page.getByRole('radio', {name: '図を固定'}).click();
  await turnTo(page, 90);
  assert.equal(await flipped(page), 1, '開いたときの向き（270）から見て逆さ');
  log('縦をはさんでも同じ所・印刷は同じ・タブから戻っても逆さのまま・図も回すは今までどおりで覚える');
  await ctx.close();
}

// ---------------- 3. 選ぶ所は空いている所に入る（描く道具の段の高さが変わらない・ほかの物に重ならない）
{
  const {ctx, page} = await openPlan({}, 0);
  for (const [width, height] of [[1180, 820], [1080, 810], [1133, 744], [1366, 1024], [820, 1180], [744, 1133], [1024, 768], [1600, 1000]]) {
    await page.setViewportSize({width, height});
    await page.waitForTimeout(120);
    const r = await page.evaluate(() => {
      const bar = document.querySelector('[role="toolbar"][aria-label="描く道具"]');
      const picks = [...document.querySelectorAll('[data-turn-mode]')].filter((e) => e.offsetParent);
      const with1 = bar.getBoundingClientRect().height;
      const q = picks[0]?.getBoundingClientRect();
      const b = bar.getBoundingClientRect();
      const inside = !!q && q.left >= b.left && q.right <= b.right && q.bottom <= b.bottom;
      const over = [...bar.querySelectorAll('button, label')].filter((e) => !e.closest('[data-turn-mode]') && e.offsetParent).filter((e) => { const o = e.getBoundingClientRect(); return Math.min(o.right, q.right) - Math.max(o.left, q.left) > 1 && Math.min(o.bottom, q.bottom) - Math.max(o.top, q.top) > 1; }).map((e) => e.textContent);
      for (const p of picks) p.style.display = 'none';
      const without = bar.getBoundingClientRect().height;
      for (const p of picks) p.style.display = '';
      return {n: picks.length, with1, without, inside, over};
    });
    assert.deepEqual([r.n, r.with1, r.inside, r.over], [1, r.without, true, []], `${width}px：${JSON.stringify(r)}`);
  }
  await ctx.close();
  log('選ぶ所は1つだけ・どの幅でも段の高さはそのまま');
}

// ---------------- 4. パソコン・携帯の縦：選ぶ所を出さない。パソコンは向きが変わっても何もしない
for (const [name, options] of [['パソコン', {viewport: {width: 1366, height: 768}, hasTouch: false}], ['携帯', {viewport: {width: 390, height: 844}, isMobile: true}]]) {
  const {ctx, page} = await openPlan(options, 0);
  assert.equal(await page.getByRole('radio', {name: '図を固定'}).count(), 0, `${name}に出ている`);
  if (name === 'パソコン') {
    await turnTo(page, 180);
    assert.equal(await flipped(page), 0);
  }
  await ctx.close();
}
log('パソコン・携帯の縦には選ぶ所を出さない');
assert.deepEqual(errors, []);
await browser.close();
console.log('ALL OK');
