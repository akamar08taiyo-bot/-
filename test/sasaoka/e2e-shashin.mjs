// 様邸の「📷 特定福祉用具写真」のタブを確かめる（ユーザーの指示「特定福祉用具写真のタブを追加で作成する」2026-12-23。平面図の右）。
// 中は特定福祉用具のアプリの納品写真だけの画面（tokutei/index.html#…&view=photo。TokuteiEditor.tsx）：
//   1. 苅田町：納品名・撮影日・写真の欄と、写真用紙のプレビューだけ（申請書の入れる所・ほかの用紙は出さない）。上の段は Excelで保存・写真を印刷・メールで送付
//      タブを押したすぐあと（枠の外）の Ctrl+V・プレビューへのドロップでも写真が入る。プレビューの撮影日を押すとその欄へ
//   2. 「🖨 写真を印刷」は写真用紙だけ。「📗 Excelで保存」は初めから特定福祉用具申請書（写真用紙のシートも入る）で、写真も入る
//   3. 特定福祉用具申請書のタブの納品写真と同じもの。読み込み直しても同じタブ・同じ写真。離れてすぐ戻っても残る
//   4. みやこ町：商品がなければその知らせ、商品2つなら写真用紙が2枚とも印刷の対象
//   5. 写真用紙のない保険者（北九州市）：知らせだけ。印刷を押しても白い紙を出さない
//   6. 携帯：横にはみ出さない・販売見積書のタブの「📷 写真へ」でこのタブへ
// usage: node e2e-shashin.mjs <サイトのURL> <出力フォルダ>
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {strFromU8, unzipSync} from 'fflate';

const [site, outDir] = process.argv.slice(2);
const log = (...a) => console.log('•', ...a);
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];
const PHOTO = '📷 特定福祉用具写真';
const PC = {viewport: {width: 1366, height: 900}};

/** 新しい様邸（見本 花子）を作り、特定福祉用具申請書のタブで商品を入れる */
async function newJob(insurer, items = [], opt = PC) {
  const ctx = await browser.newContext({...opt, locale: 'ja-JP', acceptDownloads: true});
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  await ctx.addInitScript(() => {
    localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'}));
    window.print = () => (window.__printed = (window.__printed ?? 0) + 1);
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('dialog', (d) => void d.accept());
  await page.goto(`${site}/jutaku-mitsumori/index.html`);
  await page.getByRole('region', {name: '新規作成'}).getByRole('button', {name: `＋ ${insurer}`, exact: true}).click();
  await page.getByRole('form', {name: '申請書'}).waitFor();
  await page.keyboard.type('みほん　はなこ');
  await page.keyboard.press('Enter');
  await page.keyboard.type('見本 花子');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);
  const tk = page.frameLocator('iframe[data-tokutei]');
  for (const [i, name] of items.entries()) {
    if (!i) await go(page, '🛁 特定福祉用具申請書');
    else await tk.getByRole('button', {name: /^＋ \d+つ目の(福祉用具|商品)を追加$/}).click();
    await tk.getByLabel('商品名', {exact: true}).last().fill(name);
  }
  return {ctx, page, tk, panel: tk.getByRole('region', {name: '納品写真'}), preview: tk.getByLabel('写真用紙のプレビュー')};
}
const go = async (page, name) => {
  await page.getByRole('tab', {name}).click();
  await page.getByRole('tab', {name, selected: true}).waitFor();
};
/** n 枚の写真を、where（'outside'＝住宅改修の画面、'preview'＝枠の中の写真用紙）に貼る・落とす */
const give = (page, where, n) =>
  page.evaluate(
    async ({where, n}) => {
      const w = where === 'outside' ? window : document.querySelector('iframe[data-tokutei]').contentWindow;
      const dt = new w.DataTransfer();
      for (let i = 0; i < n; i++) {
        const c = document.createElement('canvas');
        [c.width, c.height] = [600, 800];
        const g = c.getContext('2d');
        g.fillStyle = `hsl(${40 + i * 90} 40% 60%)`;
        g.fillRect(0, 0, 600, 800);
        const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
        dt.items.add(new w.File([b], `${where}${i}.jpg`, {type: 'image/jpeg'}));
      }
      if (where === 'outside') document.activeElement.dispatchEvent(new ClipboardEvent('paste', {clipboardData: dt, bubbles: true, cancelable: true}));
      else {
        const el = w.document.querySelector('[aria-label="写真用紙のプレビュー"]');
        const over = new w.DragEvent('dragover', {dataTransfer: dt, bubbles: true, cancelable: true});
        el.dispatchEvent(over);
        if (!over.defaultPrevented) throw new Error('プレビューに落とせない（ブラウザが写真を開いてしまう）');
        el.dispatchEvent(new w.DragEvent('drop', {dataTransfer: dt, bubbles: true, cancelable: true}));
      }
    },
    {where, n},
  );
const until = async (page, fn, msg) => {
  const t0 = Date.now();
  while (!(await fn())) {
    if (Date.now() - t0 > 15000) throw new Error('待っても ' + msg);
    await page.waitForTimeout(100);
  }
};
const noOverflow = async (page, name) => {
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${name} 横にはみ出す`);
  assert.ok((await page.evaluate(() => { const d = document.querySelector('iframe[data-tokutei]').contentDocument.documentElement; return d.scrollWidth - d.clientWidth; })) <= 0, `${name} 枠の中が横にはみ出す`);
};

// ---------------- 1〜3. 苅田町（パソコン）
async function kanda() {
  const {ctx, page, tk, panel, preview} = await newJob('苅田町', ['シャワーチェア 見本A']);
  // 平面図の右（いちばん右）
  assert.equal(await page.locator('[data-job-tabs] [role=tab]').last().getAttribute('aria-label'), PHOTO);
  await go(page, PHOTO);
  assert.match(page.url(), /view=shashin/);
  await panel.waitFor();
  await preview.getByRole('group').first().waitFor();
  assert.equal(await panel.getByLabel('納品名', {exact: true}).inputValue(), 'シャワーチェア 見本A');
  assert.equal(await tk.getByRole('form', {name: '申請書に入れる所'}).count(), 0);
  assert.equal(await preview.getByRole('group').count(), 1, '写真用紙のほかのページも出ている');
  assert.match(await preview.innerText(), /納品確認写真用紙/);
  // 写真だけなので、見積もり・申請／商品マスタ／設定 と 介護保険証の欄（Ctrl+V を取ってしまう）は出さない
  assert.equal(await tk.getByRole('button', {name: '📦 商品マスタ'}).isVisible(), false);
  assert.equal(await page.getByRole('button', {name: /介護保険証から/}).count(), 0);
  // 上の段
  assert.deepEqual((await page.getByRole('group', {name: '保存・印刷'}).locator('button').allInnerTexts()).map((t) => t.trim()), ['📗 Excelで保存', '🖨 写真を印刷']);
  assert.deepEqual((await page.getByRole('group', {name: 'そのほかの操作'}).locator('button, a').allInnerTexts()).map((t) => t.trim()), ['✉ メールで送付']);
  // タブを押したすぐあとの Ctrl+V（枠の外）で2枚、プレビューに落として1枚
  await give(page, 'outside', 2);
  await until(page, async () => (await panel.locator('[data-photo]').count()) === 2, 'タブを押したすぐあとの Ctrl+V で写真が入らない');
  assert.equal(await page.getByRole('dialog').count(), 0);
  await give(page, 'preview', 1);
  await until(page, async () => (await preview.locator('img[alt^="納品写真"]').count()) === 3, 'プレビューに落とした写真が入らない');
  // プレビューの撮影日を押すと、その欄へ。直すとプレビューにも
  await preview.locator('[data-pv-field="photoDay"]').first().click();
  const day = panel.getByLabel('撮影日', {exact: true});
  await until(page, () => day.evaluate((e) => e === e.ownerDocument.activeElement), '撮影日の欄に移らない');
  await day.fill('2026-12-01');
  await until(page, async () => (await preview.innerText()).includes('令和8年12月1日'), 'プレビューの撮影日が変わらない');
  await noOverflow(page, '苅田町');
  await page.screenshot({path: path.join(outDir, 'shashin-1-kanda.png')});
  log('苅田町：写真の欄と写真用紙だけ・枠の外の Ctrl+V・プレビューへのドロップ・撮影日 OK');

  // 🖨 写真を印刷：写真用紙1枚だけ（ページを選ぶ欄は出ない）
  await page.getByRole('button', {name: '🖨 写真を印刷'}).click();
  await tk.getByText('写真用紙（A4縦）').waitFor();
  assert.equal(await tk.locator('.print-root .est-sheet').count(), 1);
  assert.equal(await tk.locator('.print-root .est-skip').count(), 0);
  assert.equal(await tk.locator('.print-root img[alt^="納品写真"]').count(), 3);
  await tk.getByRole('button', {name: '🖨 印刷する'}).click();
  assert.equal(await page.frame({url: /tokutei\/index\.html/}).evaluate(() => window.__printed), 1);
  await tk.getByRole('button', {name: '閉じる'}).click();
  // 📗 Excelで保存：初めは特定福祉用具申請書（写真用紙はその Excel のシート）
  await page.getByRole('button', {name: '📗 Excelで保存'}).click();
  const dlg = page.getByRole('dialog', {name: 'Excelで保存'});
  assert.equal(await dlg.getByRole('checkbox', {name: /^特定福祉用具申請書/}).isChecked(), true);
  assert.equal(await dlg.getByRole('checkbox', {checked: true}).count(), 1);
  const [dl] = await Promise.all([page.waitForEvent('download'), dlg.getByRole('button', {name: /保存/}).last().click()]);
  const file = path.join(outDir, 'shashin.xlsx');
  await dl.saveAs(file);
  const z = unzipSync(readFileSync(file));
  assert.match(strFromU8(z['xl/workbook.xml']), /name="完了写真"/);
  assert.ok(Object.keys(z).filter((k) => /^xl\/media\/.*\.jpe?g$/.test(k)).length >= 3, 'Excel に写真が入らない');
  log('写真用紙だけの印刷・Excel（写真3枚）OK');

  // 申請書のタブの納品写真と同じもの。離れてすぐ戻っても、読み込み直しても残る
  await panel.getByLabel('納品名', {exact: true}).fill('シャワーいす');
  await go(page, '🛁 特定福祉用具申請書');
  await until(page, async () => (await panel.locator('[data-photo]').count()) === 3, '申請書のタブに写真が出ない');
  assert.equal(await panel.getByLabel('納品名', {exact: true}).inputValue(), 'シャワーいす');
  await go(page, PHOTO);
  await until(page, async () => (await panel.locator('[data-photo]').count()) === 3, 'タブを戻ると写真がない');
  await page.reload();
  await page.getByRole('tab', {name: PHOTO, selected: true}).waitFor();
  await until(page, async () => (await panel.locator('[data-photo]').count()) === 3, '読み込み直すと写真がない');
  assert.equal(await panel.getByLabel('撮影日', {exact: true}).inputValue(), '2026-12-01');
  log('申請書のタブと同じ写真・タブの行き来・読み込み直し OK');
  await ctx.close();
}

// ---------------- 4. みやこ町（商品ごとの写真用紙）
async function miyako() {
  const {ctx, page, tk, panel, preview} = await newJob('みやこ町');
  await go(page, PHOTO);
  await tk.getByText('商品を入力すると、写真用紙が出ます').waitFor();
  await page.getByRole('button', {name: '🖨 写真を印刷'}).click();
  await tk.getByText('商品がありません').waitFor();
  assert.equal(await tk.locator('.print-root').count(), 0);
  await ctx.close();
  const two = await newJob('みやこ町', ['シャワーチェア 見本A', '浴槽手すり 見本B']);
  await go(two.page, PHOTO);
  await until(two.page, async () => (await two.preview.getByRole('group').count()) === 2, '写真用紙が2枚出ない');
  assert.equal(await two.panel.locator('[data-photo-slot]').count(), 2);
  // どの商品の写真か分からない Ctrl+V は知らせる
  await give(two.page, 'outside', 1);
  await two.tk.getByText('写真を貼る商品の欄を押してから貼り付けてください').waitFor();
  await two.page.getByRole('button', {name: '🖨 写真を印刷'}).click();
  const boxes = two.tk.getByRole('group', {name: '印刷するページ'}).getByRole('checkbox');
  await boxes.first().waitFor();
  assert.equal(await boxes.count(), 2);
  assert.deepEqual([await boxes.nth(0).isChecked(), await boxes.nth(1).isChecked()], [true, true]);
  await two.page.screenshot({path: path.join(outDir, 'shashin-2-miyako.png')});
  await two.ctx.close();
  log('みやこ町：商品がないときの知らせ・商品2つで写真用紙2枚とも印刷 OK');
}

// ---------------- 5. 写真用紙のない保険者
async function none() {
  const {ctx, page, tk} = await newJob('北九州市', ['シャワーチェア 見本A']);
  await go(page, PHOTO);
  await tk.getByText('この保険者に写真用紙はありません').waitFor();
  await page.getByRole('button', {name: '🖨 写真を印刷'}).click();
  await until(page, async () => (await tk.getByText('この保険者に写真用紙はありません').count()) === 2, '印刷を押しても知らせが出ない');
  assert.equal(await tk.locator('.print-root').count(), 0);
  await ctx.close();
  log('写真用紙のない保険者：知らせだけ・白い紙を出さない OK');
}

// ---------------- 6. 携帯
async function phone() {
  const {ctx, page, panel, preview} = await newJob('行橋市', ['シャワーチェア 見本A'], {viewport: {width: 390, height: 844}, deviceScaleFactor: 2, hasTouch: true, isMobile: true});
  await go(page, '🏷 販売見積書');
  await page.getByRole('group', {name: '保存・印刷'}).waitFor();
  await page.getByRole('button', {name: '写真の欄へ'}).first().click();
  await page.getByRole('tab', {name: PHOTO, selected: true}).waitFor();
  await panel.waitFor();
  await until(page, async () => (await panel.boundingBox()).y < 300, '「📷 写真へ」で納品写真の欄が見えない');
  await give(page, 'outside', 2);
  await until(page, async () => (await preview.locator('img[alt^="納品写真"]').count()) === 2, '写真用紙に写真が出ない');
  await noOverflow(page, '携帯');
  await page.screenshot({path: path.join(outDir, 'shashin-3-phone.png')});
  await ctx.close();
  log('携帯：販売見積書の「📷 写真へ」でこのタブへ・横にはみ出さない OK');
}

await Promise.all([kanda(), miyako(), none(), phone()]);
assert.deepEqual(errors, []);
await browser.close();
console.log('e2e-shashin: all OK');
