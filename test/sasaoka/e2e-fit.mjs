// 文字のはみ出しを出さない決まりを確かめる（ユーザーの指示「商品名などがはみ出ている。絶対にないようにルール化する。工事費見積もりなども同様に同じルール化として必ず守る」2026-11-03）。
// サンプルの様邸に長い住所を入れ、申請書（どの保険者も）・理由書・工事見積書のプレビューで、どの欄の文字も欄の外に出ていないこと
// （プレビューの欄＝data-fit・工事見積書の欄＝.fitbox。字そのものの範囲を Range で測る）。ブラウザの「最小フォントサイズ」の設定（小さい字を大きく出す）の
// まねをしても同じ（print/fitTexts.ts・print/shrinkCells.ts が出た大きさを測って縮める）。
// usage: node e2e-fit.mjs <サイトのURL> <出力フォルダ>
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
const [site, out = 'e2e-out'] = process.argv.slice(2);
let total = 0;
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const check = () => {
  const bad = [];
  const boxes = [...document.querySelectorAll('[data-fit]')].map((b) => [b, b.querySelector(':scope > [data-fit-inner]')]);
  // 工事見積書：.fitbox は欄（td）の中
  for (const f of document.querySelectorAll('.fitbox')) boxes.push([f.parentElement, f]);
  for (const [b, el] of boxes) {
    if (!el || !el.textContent.trim()) continue;
    const r = b.getBoundingClientRect();
    if (r.height < 1 || r.width < 1) continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((x) => x.width > 0 && x.height > 0);
    if (!rects.length) continue;
    const L = Math.min(...rects.map((x) => x.left)), R = Math.max(...rects.map((x) => x.right));
    const T = Math.min(...rects.map((x) => x.top)), B = Math.max(...rects.map((x) => x.bottom));
    const outside = (x) => x.left < r.left - 1 || x.right > r.right + 1 || x.top < r.top - 1.5 || x.bottom > r.bottom + 1.5;
    if (!rects.some(outside)) continue;
    // pre-wrap では行末の空白だけが欄からはみ出すことがある（みやこ町、理由書作成者）。
    // 疑わしい欄だけ、空白以外の文字が実際に枠を越えたかを測る。
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let overflow = false;
    for (let n = walker.nextNode(); n && !overflow; n = walker.nextNode()) {
      for (const match of n.textContent.matchAll(/\S+/gu)) {
        range.setStart(n, match.index);
        range.setEnd(n, match.index + match[0].length);
        if ([...range.getClientRects()].some((x) => x.width > 0 && x.height > 0 && outside(x))) {
          overflow = true;
          break;
        }
      }
    }
    // 1行の図形の文字は、Range がフォントの上下の空きまで数える。
    // 横は枠内で縦だけ疑わしい場合、基準線から実際の字の上下を再測定する。
    if (overflow && L >= r.left - 1 && R <= r.right + 1 && el.childElementCount === 0 && rects.length === 1) {
      const cs = getComputedStyle(el);
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const ink = ctx.measureText(el.textContent);
      const marker = document.createElement('span');
      marker.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
      el.append(marker);
      const base = marker.getBoundingClientRect().top;
      marker.remove();
      const scale = r.width / parseFloat(getComputedStyle(b).width);
      const top = base - ink.actualBoundingBoxAscent * scale;
      const bottom = base + ink.actualBoundingBoxDescent * scale;
      if (top < bottom && top >= r.top - 1.5 && bottom <= r.bottom + 1.5) overflow = false;
    }
    if (overflow) bad.push(`${el.textContent.trim().slice(0, 24)} box=${Math.round(r.width)}x${Math.round(r.height)} text=${Math.round(R - L)}x${Math.round(B - T)}`);
  }
  return bad;
};
// 判定の確認。横切れと縦切れを両方見つけ、十分広い欄は除く。
const probe = await browser.newPage();
await probe.setContent(`<div style="font:20px sans-serif;white-space:pre">
  <div data-fit style="width:20px;height:40px;overflow:hidden"><div data-fit-inner>横が切れる</div></div>
  <div data-fit style="width:200px;height:6px;overflow:hidden"><div data-fit-inner>縦が切れる</div></div>
  <div data-fit style="width:200px;height:40px;overflow:hidden"><div data-fit-inner>収まる</div></div>
</div>`);
assert.deepEqual((await probe.evaluate(check)).map((v) => v.split(' box=')[0]), ['横が切れる', '縦が切れる']);
await probe.close();
for (const minFont of [false, true]) {
  const ctx = await browser.newContext({viewport: {width: 1366, height: 900}, locale: 'ja-JP'});
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await ctx.addInitScript((mf) => {
    localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'}));
    if (mf) document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '[data-fit-inner] span, [data-fit-inner] div, .fitbox, .fitbox div { font-size: max(12px, 1em) !important; }'; document.head.append(s); });
  }, minFont);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => {
    throw new Error('pageerror: ' + e.message);
  });
  page.on('dialog', (d) => void d.accept());
  await page.goto(`${site}/jutaku-mitsumori/index.html`);
  await page.getByRole('button', {name: /サンプルで試す/}).click();
  await page.getByRole('cell', {name: /（サンプル）山田様邸/}).click();
  await page.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
  const form = page.getByRole('form', {name: '申請書'});
  await form.waitFor();
  await form.getByLabel('住所', {exact: true}).fill('福岡県京都郡苅田町大字見本長い地名の町一丁目二番地三号 見本ハイツ第二号棟 101');
  await page.waitForTimeout(1200);
  const tag = minFont ? '最小フォントあり' : 'ふつう';
  let seen = 0;
  for (const ins of ['kanda', 'yukuhashi', 'miyako', 'kouiki', 'kurume', 'iizuka', 'oita', 'fukuoka', 'kitakyushu']) {
    const sel = page.getByRole('combobox', {name: '保険者', exact: true});
    if (!(await sel.count())) break;
    const opts = await sel.locator('option').evaluateAll((l) => l.map((o) => o.value));
    if (!opts.includes(ins)) continue;
    await sel.selectOption(ins);
    await page.waitForTimeout(1500);
    const bad = await page.evaluate(check);
    console.log('•', tag, '申請書', ins, bad.length, bad.slice(0, 5));
    total += bad.length;
    seen++;
  }
  assert.equal(seen, 9, `申請書を ${seen} 保険者しか見ていない`);
  await page.getByRole('tab', {name: /理由書/}).first().click();
  await page.waitForTimeout(1500);
  const bad2 = await page.evaluate(check);
  console.log('•', tag, '理由書', bad2.length, bad2.slice(0, 5));
  total += bad2.length;
  await page.getByRole('tab', {name: /工事見積書/}).first().click();
  await page.waitForTimeout(1500);
  const bad3 = await page.evaluate(check);
  console.log('•', tag, '工事見積書', bad3.length, bad3.slice(0, 5));
  total += bad3.length;
  assert.ok(await page.locator('.fitbox').count() > 10, '工事見積書の欄が測れていない');
  await ctx.close();
}
await browser.close();
assert.equal(total, 0, `はみ出している欄が ${total} あります`);
console.log('OK はみ出し 0');
