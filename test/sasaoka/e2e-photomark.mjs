// 写真への書き込みを確かめる（ユーザーの指示「申請書の写真に書き込んで、手すりの位置や踏み台の位置など、書き込めるようにしたい。入力方法は、とにかくExcelに近づける。
// 文字の書き込み機能や、写真に棒をひく。色や長さをかえる、線の細さを調整するなど、徹底的にExcelに似せてください。」2026-10-27）。
//   写真の欄の ✏️（プレビューの写真の道具の「✏️ 書き込み」・ダブルクリックでも）で書き込みの画面。上は Excel の「図形の書式」と同じ並びのリボン。
//   矢印をドラッグで描く（Shift で 15°ずつ）→ 図形の枠線で色・太さ・点線、四角形（Shift で正方形）、テキストボックス（押すとすぐ打てる・日本語も）、
//   押して選ぶ・ドラッグで動かす・つまみで大きさ・端の○で長さ、Ctrl+C／V・Delete・Ctrl+Z／Y・Ctrl を押したままドラッグで複製、サイズの欄（cm）、回転、右クリックのメニュー。
//   閉じると写真の欄・プレビュー・印刷の写真に重なり、読み直しても残り、Excel の写真貼付用紙には Excel の図形（直線矢印コネクタ・正方形/長方形・テキスト ボックス）で入る。
//   写真を 90°回すと書き込みも一緒に回り、写真を差し替えると消える。スマホ（390px）・iPad でも描ける。
//   2026-10-29：開いたときはいつも直線（2026-11-30 から折れ線）・直線・番号・テキストは描いても道具はそのまま（続けて描く）、ほかの道具は1つ描いたら「選択」に戻る・線の端に吸い付く（L字）・折れ線・手書きのペン（長押しでまっすぐ・ぐしゃぐしゃで消す）・
//   番号（①②）・選択。線は黄色・枠囲みは茶色が初め。リボンは大きく、まん中。補強板の道具は外した（ユーザーの指示「茶色の斜線の…機能は不要」2026-10-29）。
//   写真を回すのは上の帯の「左へ回す」「右へ回す」（ユーザーの指示「写真回転がわかりづらい」2026-10-29。前は書式の欄の ↺ ↻）。
//   消しゴム（なぞった線・図形を消す。1回で戻せる）・上の「戻る」「進む」は文字付き（ユーザーの指示「消しゴム機能をつける。戻る、進むボタンはもう少しわかりやすく」2026-10-29）
//   頂点の編集（角を動かす・線の上をつかんで足す・Delete／頂点を削除で消す・Esc／✓ で終える・戻る。指でも。ユーザーの指示「エクセル　頂点の編集機能をつける」2026-10-30）
// usage: node e2e-photomark.mjs <サイトのURL> <出力フォルダ>
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {strFromU8, unzipSync} from 'fflate';
import {excelSave} from './e2eDocs.mjs';
import {waitUntil} from './more.mjs';

const [site, outDir] = process.argv.slice(2);
const log = (...a) => console.log('•', ...a);
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];
const ctx = await browser.newContext({viewport: {width: 1366, height: 900}, locale: 'ja-JP'});
await ctx.route('https://cdn.jsdelivr.net/**', (route) => route.abort()); // 写真の日付の読み取りの部品（ここでは使わない）
await ctx.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
// 写真の右下の日付（初めは入る。2026-12-16）は「なし」にして入れる：ここでは書き込みの数・形を確かめる（日付は e2e-photoadd・e2e-shinsei で確かめる）
await ctx.addInitScript(() => localStorage.setItem('taiyo-sasaoka-stamp-on', 'off'));
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|net::ERR_FAILED|jsdelivr/.test(m.text()) && errors.push('console: ' + m.text()));
page.on('dialog', (d) => d.accept());
await page.goto(`${site}/jutaku-mitsumori/index.html`);
await page.getByRole('button', {name: /サンプルで試す/}).click();
await page.getByRole('cell', {name: /（サンプル）山田様邸/}).click();
await page.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
const preview = page.getByLabel('申請書のプレビュー');
await preview.waitFor();
const photoBoard = page.getByRole('region', {name: '写真'});
await photoBoard.waitFor();

/** 部屋の写真のような絵（壁・床・ドア）をブラウザで作る（PNG） */
const makePhoto = async (w, h) =>
  Buffer.from(
    await page.evaluate(
      async ({w, h}) => {
        const c = document.createElement('canvas');
        [c.width, c.height] = [w, h];
        const g = c.getContext('2d');
        const wall = g.createLinearGradient(0, 0, 0, h * 0.7);
        wall.addColorStop(0, '#e9e4da');
        wall.addColorStop(1, '#cfc7b8');
        g.fillStyle = wall;
        g.fillRect(0, 0, w, h * 0.7);
        g.fillStyle = '#9c7a54';
        g.fillRect(0, h * 0.7, w, h * 0.3);
        g.fillStyle = '#7a5a3a';
        g.fillRect(w * 0.62, h * 0.12, w * 0.22, h * 0.58); // ドア
        g.fillStyle = '#d9b84a';
        g.fillRect(w * 0.8, h * 0.42, w * 0.02, h * 0.04);
        g.fillStyle = '#b9ad98';
        g.fillRect(w * 0.08, h * 0.62, w * 0.3, h * 0.08); // 上がりかまち
        const b = await new Promise((r) => c.toBlob(r, 'image/png'));
        return [...new Uint8Array(await b.arrayBuffer())];
      },
      {w, h},
    ),
  );
const room = await makePhoto(1600, 1200);
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), photoBoard.getByRole('button', {name: '📷 写真を選ぶ'}).click()]);
await chooser.setFiles([{name: 'genkan.png', mimeType: 'image/png', buffer: room}]);
await photoBoard.getByRole('button', {name: '①玄関 改修前', exact: true}).locator('img').waitFor();

// ---------------- 書き込みの画面を開く（写真の右上の ✏️）
// 前の版で線の太さ 3pt を覚えていた端末（v2）：色はそのまま、太さは初めの 2pt に（ユーザーの指示「デフォルトの太さは2にする」2026-10-29）
await page.evaluate(() => localStorage.setItem('taiyo-sasaoka-mark-style-v2', JSON.stringify({shape: {line: 'FFFF00', width: 3}, pen: {line: 'FFFF00', width: 4.5}})));
await photoBoard.getByRole('button', {name: '①玄関 改修前の写真を編集'}).click();
const dlg = page.getByRole('dialog', {name: '①玄関の改修前の写真に書き込む'});
await dlg.waitFor();
const ribbon = dlg.getByRole('toolbar', {name: '図形の書式'});
const stage = dlg.locator('[data-photo-stage]');
const box = async () => stage.boundingBox();
/** 写真の中の割合（0〜1）の点 → 画面の点 */
const at = async (fx, fy) => {
  const b = await box();
  return {x: b.x + b.width * fx, y: b.y + b.height * fy};
};
const dragOn = async (a, b, mods = []) => {
  const [p, q] = [await at(...a), await at(...b)];
  for (const m of mods) await page.keyboard.down(m);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(p.x + ((q.x - p.x) * i) / 8, p.y + ((q.y - p.y) * i) / 8);
  await page.mouse.up();
  for (const m of mods) await page.keyboard.up(m);
};
const clickOn = async (fx, fy, opts = {}) => {
  const p = await at(fx, fy);
  await page.mouse.click(p.x, p.y, opts);
};
const marks = () => dlg.locator('[data-photo-stage] [data-mark]');
const kinds = () => marks().evaluateAll((els) => els.map((e) => e.getAttribute('data-kind')));
/** 書き込みの画面の中の図形の線（SVG）の属性 */
const svgOf = (i, sel) => marks().nth(i).locator(sel).first().evaluate((el) => Object.fromEntries([...el.attributes].map((a) => [a.name, a.value])));

// 開いたときは折れ線（ユーザーの指示「デフォルトをこの設定にする」2026-11-30。前は直線＝「デフォルトは棒線にする」2026-10-29）。リボンは画面のまん中
const pressed = (name) => ribbon.getByRole('button', {name, exact: true}).getAttribute('aria-pressed');
assert.equal(await pressed(/^折れ線/), 'true');
assert.equal(await pressed('直線'), 'false');
// 線の太さの初めは 2pt（一覧に 2.25 はなく 2）
{
  const fmt = dlg.getByRole('complementary', {name: '書式'});
  assert.equal(await fmt.getByRole('button', {name: '線の太さ 2 pt'}).getAttribute('aria-pressed'), 'true');
  assert.equal(await fmt.getByRole('button', {name: '線の太さ 2.25 pt'}).count(), 0);
}
{
  const rb = await ribbon.locator('> div').boundingBox();
  assert.ok(Math.abs(rb.x + rb.width / 2 - 1366 / 2) < 2, `リボンはまん中 ${rb.x}+${rb.width}`);
  const fsz = await ribbon.getByRole('group', {name: '図形の挿入'}).locator('> div').last().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  assert.ok(fsz >= 13, `まとまりの名前の字 ${fsz}px`);
  const cb = await dlg.getByRole('button', {name: '閉じる', exact: true}).boundingBox();
  assert.ok(Math.abs(cb.x + cb.width / 2 - 1366 / 2) < 2, `閉じるはまん中 ${cb.x}+${cb.width}`);
}
// 矢印：ドラッグで描く（終点に矢印）。描いたら選んだまま。道具は「選択」に戻る（ユーザーの指示「横棒と数字記入、文字の場合は連続で入力できるようにする。
// 折れ線などそれ以外は、一度選択して入力し終えたら、選択なしにもどる」2026-10-29。直線・番号・テキストはそのまま）
await ribbon.getByRole('button', {name: '矢印', exact: true}).click();
assert.equal(await pressed('矢印'), 'true');
await dragOn([0.15, 0.85], [0.42, 0.55]);
assert.deepEqual(await kinds(), ['line']);
assert.equal(await pressed('矢印'), 'true'); // 線は続けて引ける（道具はそのまま。ユーザーの指示「線をひいても、連続で線をひけるようにする」2026-12-02）
assert.equal(await marks().nth(0).locator('polygon').count(), 1); // 矢印の先
assert.equal((await svgOf(0, 'line')).stroke, '#FFFF00'); // 黄色（最初の書式。ユーザーの指示「初期の色は黄色」）
// 図形の枠線 → 太さ 4.5pt・青・破線
await ribbon.getByRole('button', {name: '図形の枠線の一覧'}).click();
await page.getByRole('menu', {name: '図形の枠線'}).getByRole('menuitem', {name: '太さ'}).click();
await page.getByRole('menu', {name: '太さ'}).getByRole('menuitemradio', {name: '4.5 pt'}).click();
assert.equal(Number((await svgOf(0, 'line'))['stroke-width']).toFixed(2), (4.5 * 4 / 3).toFixed(2));
await ribbon.getByRole('button', {name: '図形の枠線の一覧'}).click();
await page.getByRole('menu', {name: '図形の枠線'}).getByRole('menuitemradio', {name: '青', exact: true}).click();
assert.equal((await svgOf(0, 'line')).stroke, '#0070C0');
await ribbon.getByRole('button', {name: '図形の枠線の一覧'}).click();
await page.getByRole('menu', {name: '図形の枠線'}).getByRole('menuitem', {name: '実線/点線'}).click();
await page.getByRole('menu', {name: '実線/点線'}).getByRole('menuitemradio', {name: '破線', exact: true}).click();
assert.ok((await svgOf(0, 'line'))['stroke-dasharray']);
log('矢印をドラッグで描く・枠線の色・太さ・破線 OK');

// 四角形（Shift で正方形）
await ribbon.getByRole('button', {name: '正方形/長方形'}).click();
await dragOn([0.06, 0.55], [0.4, 0.75], ['Shift']);
assert.deepEqual(await kinds(), ['line', 'rect']);
assert.equal(await pressed('折れ線（押すたびに角。ダブルクリック・Enter で終わる）'), 'true'); // 1つ描いたら初めの道具（折れ線）に戻る（ユーザーの指示「一度図を書き終えたらデフォルトのモードに戻るようにする」2026-12-02）
const rect = await svgOf(1, 'rect');
assert.ok(Math.abs(Number(rect.width) - Number(rect.height)) < 0.5, `正方形 ${rect.width}×${rect.height}`);
assert.equal(rect.fill, 'none'); // 塗りつぶしなし
// 枠囲み（四角形）は茶色（ユーザーの指示「枠囲みの初期データは茶色」。線の色を変えても枠囲みは別に覚える）
assert.equal(rect.stroke, '#734A2B'); // 写真の柱の木の色に近い茶色（2026-10-30）
log('四角形（Shift で正方形）OK');

// テキストボックス：押すとすぐ打てる（日本語も）
await ribbon.getByRole('button', {name: 'テキスト ボックス'}).click();
await clickOn(0.45, 0.2);
await page.keyboard.type('Tesuri ');
await page.keyboard.insertText('手すり　L=800mm');
await page.keyboard.press('Shift+Enter');
await page.keyboard.insertText('H=750mm');
await page.keyboard.press('Escape'); // 打ち終わる（図形は選んだまま）
assert.deepEqual(await kinds(), ['line', 'rect', 'text']);
assert.equal(await pressed('テキスト ボックス'), 'true'); // テキストは続けて打てる（道具はそのまま。正方形/長方形は1つ描いたら「選択」に戻った）
assert.equal(await marks().nth(2).locator('[data-mark-text]').innerText(), 'Tesuri 手すり　L=800mm\nH=750mm');
// 文字の大きさ 14pt・文字の色 赤
const fs = ribbon.getByRole('textbox', {name: 'フォント サイズ'});
await fs.fill('14');
await fs.press('Enter');
assert.equal(await marks().nth(2).locator('[data-mark-text]').evaluate((el) => el.style.fontSize).then((v) => parseFloat(v) > 0), true);
/** 画面の倍率（紙の画素 → 画面の画素） */
const zoom = () => stage.evaluate((el) => el.getBoundingClientRect().width / Number(el.querySelector('[data-mark] svg').getAttribute('viewBox').split(' ')[2]));
const k = await zoom();
const textDiv = () => marks().nth(2).locator('[data-mark-text]');
assert.ok(Math.abs(parseFloat(await textDiv().evaluate((el) => el.style.fontSize)) - (14 * 4 / 3) * k) < 0.05);
await ribbon.getByRole('button', {name: '文字の色の一覧'}).click();
await page.getByRole('menu', {name: '文字の色'}).getByRole('menuitemradio', {name: '緑', exact: true}).click();
assert.equal(await textDiv().evaluate((el) => getComputedStyle(el).color), 'rgb(0, 176, 80)');
await page.screenshot({path: path.join(outDir, 'mark-01-editor.png')});
// フォント：初めはメイリオ。一覧（30）から選ぶ（ユーザーの指示「メイリオみたいなやつがデフォルトで、一応３０種類ぐらい選べるようにする」）
assert.match(await textDiv().evaluate((el) => el.style.fontFamily), /^"?メイリオ"?, "?Meiryo/);
assert.equal(await ribbon.getByRole('button', {name: 'フォント', exact: true}).innerText().then((t) => t.replace('▼', '').trim()), 'メイリオ');
await ribbon.getByRole('button', {name: 'フォント', exact: true}).click();
const fontMenu = page.getByRole('menu', {name: 'フォント'});
assert.equal(await fontMenu.getByRole('menuitemradio').count(), 30);
await fontMenu.getByRole('menuitemradio', {name: 'HG丸ｺﾞｼｯｸM-PRO'}).click();
assert.match(await textDiv().evaluate((el) => el.style.fontFamily), /^"?HG丸ｺﾞｼｯｸM-PRO"?, "?HGMaruGothicMPRO/);
log('テキストボックス（押すとすぐ打てる・日本語・改行・文字の大きさ 14pt・文字の色・フォント）OK');

// ---------------- 選ぶ・動かす・端の○で長さ
const selected = () => dlg.locator('[data-sel]').evaluateAll((els) => els.map((e) => e.getAttribute('data-sel')));
const ids = () => marks().evaluateAll((els) => els.map((e) => e.getAttribute('data-mark')));
/** 図形の線（SVG の line・rect・ellipse）の画面の四角 */
const shapeBox = (i, sel) => marks().nth(i).locator(sel).first().boundingBox();
const lineMid = async (i) => {
  const b = await shapeBox(i, 'line');
  return {x: b.x + b.width / 2, y: b.y + b.height / 2};
};
const [arrowId, rectId, textId] = await ids();
await ribbon.getByRole('button', {name: '選択', exact: true}).click(); // テキストの道具をやめる（そのままだと押した所に次のテキスト）
let m = await lineMid(0);
await page.mouse.click(m.x, m.y);
assert.deepEqual(await selected(), [arrowId]);
assert.notEqual(await ribbon.getByRole('textbox', {name: '幅'}).inputValue(), '');
const line0 = await svgOf(0, 'line');
await page.mouse.move(m.x, m.y);
await page.mouse.down();
await page.mouse.move(m.x + 40, m.y - 10, {steps: 6});
await page.mouse.up();
const line1 = await svgOf(0, 'line');
assert.ok(Math.abs((Number(line1.x1) - Number(line0.x1)) * k - 40) < 1.5 && Math.abs((Number(line1.y1) - Number(line0.y1)) * k + 10) < 1.5, '動かした');
// 端の○（終点）をドラッグで、長さ・向き（矢印の先の三角の分、線の端は少し手前）
const tip = await marks().nth(0).locator('polygon').evaluate((el) => {
  const [x, y] = el.getAttribute('points').split(' ')[0].split(',').map(Number);
  const r = el.ownerSVGElement.getBoundingClientRect();
  const s = r.width / Number(el.ownerSVGElement.getAttribute('viewBox').split(' ')[2]);
  return {x: r.left + x * s, y: r.top + y * s};
});
await page.mouse.move(tip.x, tip.y);
await page.mouse.down();
await page.mouse.move(tip.x + 60, tip.y - 30, {steps: 6});
await page.mouse.up();
const tip2 = await marks().nth(0).locator('polygon').evaluate((el) => el.getAttribute('points').split(' ')[0].split(',').map(Number));
const tipBefore = [(tip.x - (await stage.boundingBox()).x) / k, (tip.y - (await stage.boundingBox()).y) / k];
assert.ok(Math.abs(tip2[0] - tipBefore[0] - 60 / k) < 1.5 && Math.abs(tip2[1] - tipBefore[1] + 30 / k) < 1.5, '端で長さを変えた');
log('押して選ぶ・ドラッグで動かす・端の○で長さ OK');

// ---------------- コピー・貼り付け・削除・元に戻す・やり直し（Ctrl+C／V・Delete・Ctrl+Z／Y）・Ctrl を押したままドラッグで複製
await page.keyboard.press('Control+c');
await page.keyboard.press('Control+v');
assert.deepEqual(await kinds(), ['line', 'rect', 'text', 'line']);
assert.equal((await selected()).length, 1);
assert.notEqual((await selected())[0], arrowId); // 貼り付けた図形を選ぶ
await page.keyboard.press('Delete');
assert.deepEqual(await kinds(), ['line', 'rect', 'text']);
await page.keyboard.press('Control+z');
assert.deepEqual(await kinds(), ['line', 'rect', 'text', 'line']);
await page.keyboard.press('Control+y');
assert.deepEqual(await kinds(), ['line', 'rect', 'text']);
const rb = await shapeBox(1, 'rect');
const edge = {x: rb.x + 1, y: rb.y + rb.height * 0.3}; // 四角形の左の辺（まん中の○＝大きさのつまみをよけて）
await page.mouse.click(edge.x, edge.y);
assert.deepEqual(await selected(), [rectId]);
await page.keyboard.down('Control');
await page.mouse.move(edge.x, edge.y);
await page.mouse.down();
await page.mouse.move(edge.x + 60, edge.y - 20, {steps: 6});
await page.mouse.up();
await page.keyboard.up('Control');
assert.deepEqual(await kinds(), ['line', 'rect', 'text', 'rect']);
await dlg.getByRole('button', {name: '戻る', exact: true}).click(); // 上の「戻る」（Excel のクイック アクセス ツール バーの元に戻す）
assert.deepEqual(await kinds(), ['line', 'rect', 'text']);
log('コピー・貼り付け・削除・元に戻す・やり直し・Ctrl を押したままドラッグで複製 OK');

// ---------------- サイズ（高さ・幅 cm）・回転・塗りつぶし・重なりの順（右クリックのメニュー）
const tb = await marks().nth(2).locator('[data-mark-text]').boundingBox();
await page.mouse.click(tb.x + tb.width / 2, tb.y + tb.height / 2);
assert.deepEqual(await selected(), [textId]);
const width = ribbon.getByRole('textbox', {name: '幅'});
await width.fill('5');
await width.press('Enter');
assert.ok(Math.abs(Number((await svgOf(2, 'rect')).width) - (5 / 2.54) * 96) < 0.2, 'テキストボックスの幅 5cm');
assert.equal(await width.inputValue(), '5.00');
// 角のつまみを斜めに引く：テキストボックスは縦横の比のまま、文字も大きく（ユーザーの指示「斜めにも縮小、拡大できるようにする」）→ 元に戻す
{
  const handles = dlg.locator(`[data-sel="${textId}"] > circle`);
  const br = await handles.nth(7).boundingBox(); // 右下
  const before = await svgOf(2, 'rect');
  await page.mouse.move(br.x + br.width / 2, br.y + br.height / 2);
  await page.mouse.down();
  await page.mouse.move(br.x + br.width / 2 + 60, br.y + br.height / 2 + 30, {steps: 6});
  await page.mouse.up();
  const after = await svgOf(2, 'rect');
  const grow = Number(after.width) / Number(before.width);
  assert.ok(grow > 1.1, `幅 ${before.width} → ${after.width}`);
  const fsNow = Number(await ribbon.getByRole('textbox', {name: 'フォント サイズ'}).inputValue());
  assert.ok(Math.abs(fsNow - 14 * grow) <= 0.6, `文字の大きさ ${fsNow}（${grow}倍）`);
  assert.ok(Number(after.height) / Number(before.height) > 1.1, '高さも大きく');
  await page.keyboard.press('Control+z');
  assert.equal(Number(await ribbon.getByRole('textbox', {name: 'フォント サイズ'}).inputValue()), 14);
}
// 四角形を選んで、回転 → 右へ 90 度回転、塗りつぶし → 黄
await page.mouse.click(edge.x, edge.y);
await ribbon.getByRole('button', {name: '回転', exact: true}).click();
await page.getByRole('menu', {name: '回転'}).getByRole('menuitem', {name: '右へ 90 度回転'}).click();
assert.match((await svgOf(1, 'rect')).transform ?? '', /^rotate\(90 /);
await ribbon.getByRole('button', {name: '図形の塗りつぶしの一覧'}).click();
await page.getByRole('menu', {name: '図形の塗りつぶし'}).getByRole('menuitemradio', {name: '黄', exact: true}).click();
assert.equal((await svgOf(1, 'rect')).fill, '#FFFF00');
// 塗りつぶしたら、枠線も塗りつぶしと同じ色（ユーザーの指示「塗りつぶしの場合、枠の色は不要。塗りつぶしに合わせる」2026-12-04）
assert.equal((await svgOf(1, 'rect')).stroke, '#FFFF00');
// 右クリックのメニューで最背面へ（四角形がいちばん下＝最初に）
const rb2 = await shapeBox(1, 'rect');
await page.mouse.click(rb2.x + rb2.width / 2, rb2.y + rb2.height / 2, {button: 'right'});
const ctxMenu = page.getByRole('menu', {name: '右クリックのメニュー'});
assert.deepEqual((await ctxMenu.getByRole('menuitem').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()), [
  '切り取り Ctrl+X',
  'コピー Ctrl+C',
  '貼り付け Ctrl+V',
  'テキストの編集 F2',
  '最前面へ移動',
  '最背面へ移動',
  '削除 Delete',
]);
await ctxMenu.getByRole('menuitem', {name: '最背面へ移動'}).click();
assert.deepEqual(await ids(), [rectId, arrowId, textId]);
log('サイズ（幅 cm）・回転・塗りつぶし・右クリックのメニュー（最背面へ移動）OK');

// ---------------- 楕円・直線（Shift で 15°ずつ＝ほぼ水平なら水平）・Esc の順（道具 → 選ぶのをやめる → 閉じる）
await ribbon.getByRole('button', {name: '楕円'}).click();
await dragOn([0.55, 0.62], [0.75, 0.72]);
await ribbon.getByRole('button', {name: '直線', exact: true}).click();
await dragOn([0.5, 0.92], [0.95, 0.94], ['Shift']);
assert.deepEqual(await kinds(), ['rect', 'line', 'text', 'ellipse', 'line']);
const flat = await svgOf(4, 'line');
assert.equal(Number(flat.y1).toFixed(2), Number(flat.y2).toFixed(2)); // 水平
// 線の色は黄色から（はじめの矢印を青にしても、次の線は青にしない。ユーザーの指示「デフォルトの色は黄色にする」2026-12-02）
assert.equal(flat.stroke, '#FFFF00');
assert.equal(await marks().nth(4).locator('polygon').count(), 0); // 直線は矢印なし
await page.keyboard.press('Escape'); // 道具と、選ぶのをやめる
assert.deepEqual(await selected(), []);
assert.equal(await pressed('選択'), 'true');
await page.screenshot({path: path.join(outDir, 'mark-02-editor-all.png')});
await page.keyboard.press('Escape'); // 閉じる
await dlg.waitFor({state: 'detached'});
log('楕円・直線（Shift で水平）・Esc で閉じる OK');

// ---------------- 写真の欄・プレビュー・印刷の写真に重なる。読み直しても残る
const thumbMarks = () => photoBoard.getByRole('button', {name: '①玄関 改修前', exact: true}).locator('[data-mark]').count();
assert.equal(await thumbMarks(), 5);
const pvSlot = preview.getByRole('group', {name: '住改・写真 ①', exact: true});
await pvSlot.scrollIntoViewIfNeeded();
assert.equal(await pvSlot.locator('[data-mark]').count(), 5);
await pvSlot.screenshot({path: path.join(outDir, 'mark-03-preview.png')});
await page.waitForTimeout(1200); // 自動保存
await page.reload();
await page.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
await photoBoard.getByRole('button', {name: '①玄関 改修前', exact: true}).locator('img').waitFor();
assert.equal(await thumbMarks(), 5);
log('閉じると写真の欄・プレビューに重なる・読み直しても残る OK');

// ---------------- Excel：写真貼付用紙に Excel の図形で（直線矢印コネクタ・正方形/長方形・テキスト ボックス・楕円・直線コネクタ）
const [dl] = await Promise.all([page.waitForEvent('download'), excelSave(page)]);
const file = path.join(outDir, dl.suggestedFilename());
await dl.saveAs(file);
const files = unzipSync(new Uint8Array(await readFile(file)));
const wb = strFromU8(files['xl/workbook.xml']);
const wbRels = strFromU8(files['xl/_rels/workbook.xml.rels']);
const rid = /<sheet [^>]*name="住改・写真 ①"[^>]*r:id="([^"]+)"/.exec(wb)[1];
const sheetPath = 'xl/' + new RegExp(`Id="${rid}"[^>]*Target="([^"]+)"`).exec(wbRels)[1];
const drawRid = /<drawing r:id="([^"]+)"/.exec(strFromU8(files[sheetPath]))[1];
const drawPath = 'xl/drawings/' + new RegExp(`Id="${drawRid}"[^>]*Target="\\.\\./drawings/([^"]+)"`).exec(strFromU8(files[sheetPath.replace(/([^/]+)$/, '_rels/$1.rels')]))[1];
const d = strFromU8(files[drawPath]);
const anchors = [...d.matchAll(/<xdr:twoCellAnchor\b[\s\S]*?<\/xdr:twoCellAnchor>/g)].map((x) => x[0]);
const pic = anchors.findIndex((a) => a.includes('name="改修前 '));
const after = anchors.slice(pic + 1).filter((a) => /name="(直線|正方形|テキスト|楕円)/.test(a));
assert.equal(after.length, 5, '写真のすぐ上に5つの図形');
assert.deepEqual(after.map((a) => /name="([^"\d]+) \d+"/.exec(a)[1]), ['正方形/長方形', '直線矢印コネクタ', 'テキスト ボックス', '楕円', '直線コネクタ']);
const [xRect, xArrow, xText, xEllipse, xLine] = after;
assert.match(xArrow, /<a:ln w="57150"><a:solidFill><a:srgbClr val="0070C0"\/><\/a:solidFill><a:prstDash val="dash"\/><a:tailEnd type="triangle" w="med" len="med"\/><\/a:ln>/);
assert.match(xRect, /<a:xfrm rot="5400000">/);
// 黄で塗った四角は、枠線も黄（「塗りつぶしの場合、枠の色は不要。塗りつぶしに合わせる」2026-12-04。前は茶色の枠線が残った）
assert.match(xRect, /<a:solidFill><a:srgbClr val="FFFF00"\/><\/a:solidFill><a:ln w="25400"><a:solidFill><a:srgbClr val="FFFF00"\/>/); // 初めの太さ 2pt（25400 EMU）
assert.match(xText, /<xdr:cNvSpPr txBox="1"\/>/);
assert.match(xText, /sz="1400"><a:solidFill><a:srgbClr val="00B050"\/><\/a:solidFill><a:latin typeface="HG丸ｺﾞｼｯｸM-PRO"\/><a:ea typeface="HG丸ｺﾞｼｯｸM-PRO"\/><a:cs typeface="HG丸ｺﾞｼｯｸM-PRO"\/><\/a:rPr><a:t>Tesuri 手すり　L=800mm<\/a:t>/);
assert.match(xText, /<a:t>H=750mm<\/a:t>/);
assert.match(xText, /<a:spAutoFit\/>/);
assert.match(xEllipse, /prst="ellipse"/);
assert.doesNotMatch(xLine, /tailEnd|headEnd/);
log('Excel の写真貼付用紙に Excel の図形で入る OK');

// ---------------- 🖨 申請書を印刷：写真の用紙の写真にも重なる
await page.getByRole('button', {name: '🖨 申請書を印刷', exact: true}).click();
const printPages = page.getByRole('group', {name: '印刷するページ'});
// 1枚目の写真の用紙（名前は「写真①」など。行橋市は 申請書・委任状・請求書・平面図 のうしろ。様式が増えても数え直さないよう名前で探す）
const photoPage = (await printPages.locator('label').allInnerTexts()).findIndex((t) => t.trim().startsWith('写真'));
assert.ok(photoPage > 0, '印刷するページに写真の用紙がない');
await printPages.getByRole('checkbox').nth(photoPage).check();
const printed = page.locator('.print-overlay .shinsei-sheet').nth(photoPage);
await printed.scrollIntoViewIfNeeded();
assert.equal(await printed.locator('[data-mark]').count(), 5);
await printed.screenshot({path: path.join(outDir, 'mark-03b-print.png')});
await page.getByRole('button', {name: '✕ 閉じる'}).click();
await page.locator('.print-overlay').waitFor({state: 'detached'});
log('印刷の写真にも重なる OK');

// ---------------- 写真を 90°回すと書き込みも一緒に回る・写真を差し替えると消える
const normLine = async (where) =>
  where.locator('[data-mark]').nth(4).locator('line').evaluate((el) => {
    const vb = el.ownerSVGElement.getAttribute('viewBox').split(' ').map(Number);
    return ['x1', 'y1', 'x2', 'y2'].map((a, i) => Number(el.getAttribute(a)) / vb[i % 2 ? 3 : 2]);
  });
const beforeTurn = await normLine(pvSlot);
await photoBoard.getByRole('button', {name: '①玄関 改修前を右に回す'}).click();
await page.waitForTimeout(300);
const afterTurn = await normLine(pvSlot);
// 右に 90°：(x, y) → (1 − y, x)
assert.ok(Math.abs(afterTurn[0] - (1 - beforeTurn[1])) < 0.01 && Math.abs(afterTurn[1] - beforeTurn[0]) < 0.01, `回した ${beforeTurn} → ${afterTurn}`);
await pvSlot.screenshot({path: path.join(outDir, 'mark-04-preview-turned.png')});
await photoBoard.getByRole('button', {name: '①玄関 改修前', exact: true}).click();
const [chooser2] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('status', {name: '選んでいる写真'}).getByRole('button', {name: '差し替え'}).click()]);
await chooser2.setFiles([{name: 'genkan2.png', mimeType: 'image/png', buffer: room}]);
await page.waitForTimeout(800);
assert.equal(await thumbMarks(), 0);
assert.equal(await pvSlot.locator('[data-mark]').count(), 0);
log('写真を 90°回すと書き込みも回る・差し替えると消える OK');

// ---------------- プレビューの写真の道具の「✏️ 書き込み」から（ダブルクリックでも）
await pvSlot.getByRole('button', {name: '写真貼付用紙①の改修前'}).dblclick();
await dlg.waitFor();
assert.equal(await pressed(/^折れ線/), 'true'); // 開いたときはいつも折れ線
await ribbon.getByRole('button', {name: '双方向矢印'}).click();
await dragOn([0.2, 0.3], [0.8, 0.3]);
assert.equal(await marks().nth(0).locator('polygon').count(), 2); // 両端に矢印
log('プレビューの写真のダブルクリックから・前に使った道具のまま開く・双方向矢印 OK');

// ---------------- 続けて描く・L字（線の端に吸い付く）
const pt = (el) => ['x1', 'y1', 'x2', 'y2'].map((a) => Number(el[a]));
await ribbon.getByRole('button', {name: '直線', exact: true}).click();
await dragOn([0.2, 0.5], [0.5, 0.5]);
await dragOn([0.503, 0.505], [0.5, 0.8]); // 前の線の終わりの少し横から
assert.deepEqual(await kinds(), ['line', 'line', 'line']);
assert.equal(await pressed('直線'), 'true');
const [la, lb] = [pt(await svgOf(1, 'line')), pt(await svgOf(2, 'line'))];
assert.deepEqual([lb[0], lb[1]].map((v) => v.toFixed(3)), [la[2], la[3]].map((v) => v.toFixed(3)), 'L字：前の線の端につながる');
assert.equal(lb[0].toFixed(3), lb[2].toFixed(3), '縦に4°以内はまっすぐ縦');
log('直線を続けて描く・L字（線の端に吸い付く）OK');

// ---------------- 描いた線は、描く道具のままドラッグで動かせる（ユーザーの指示「ひいた線は、ドロップしたら位置を動かせるようにする」2026-10-29）。
// 描いたばかりの線（選んでいる）の上を押して動かす → 動く（長さ・向きはそのまま、線は増えない、道具は直線のまま）。戻るで戻る
{
  const before = pt(await svgOf(2, 'line'));
  await dragOn([0.5, 0.65], [0.6, 0.62]);
  assert.deepEqual(await kinds(), ['line', 'line', 'line'], '線は増えない');
  assert.equal(await pressed('直線'), 'true');
  const after = pt(await svgOf(2, 'line'));
  const b = await box();
  const [dx, dy] = [after[0] - before[0], after[1] - before[1]];
  const k = (before[3] - before[1]) / (0.3 * b.height); // 図の単位 ÷ 画面の画素（線は写真の高さの 0.3）
  assert.ok(Math.abs(dx - b.width * 0.1 * k) < 3 && Math.abs(dy + b.height * 0.03 * k) < 3, `動いた ${JSON.stringify({before, after, dx, dy, k})}`);
  assert.ok(Math.abs(after[2] - after[0] - (before[2] - before[0])) < 0.5 && Math.abs(after[3] - after[1] - (before[3] - before[1])) < 0.5, '長さ・向きはそのまま');
  await page.screenshot({path: path.join(outDir, 'mark-04b-move-line.png')});
  await dlg.getByRole('button', {name: '戻る', exact: true}).click();
  assert.deepEqual(pt(await svgOf(2, 'line')).map((v) => v.toFixed(2)), before.map((v) => v.toFixed(2)));
}
log('描いた線を描く道具のままドラッグで動かす・戻る OK');
// 縦の線を少しだけ横にずらして引ける：縦から 4°以内でも、押した所が縦の線から画面で 4画素より離れていれば斜めのまま
// （ユーザーの指示「線を横にずらす、段階調整が大きいため、微調整ができない」2026-12-02。前は長い線ほど大きく縦のままだった）→ 戻るで消す
await dragOn([0.3, 0.12], [0.32, 0.88]);
{
  const sl = pt(await svgOf(3, 'line'));
  assert.ok(Math.abs(sl[2] - sl[0]) > 0.5, `少しだけ斜めの線のまま ${sl}`);
}
await dlg.getByRole('button', {name: '戻る', exact: true}).click();
assert.deepEqual(await kinds(), ['line', 'line', 'line']);
log('縦の線を少しだけ斜めに引ける OK');

// ---------------- 折れ線（押すたびに角 → ✓ 折れ線を終える）
// 押した点には小さな丸と番号（1・2・3…）。1つ目を押しただけでも見える（ユーザーの指示「折れ線で四角をつくるとき、点をうった場所がわかるように、
// どことどこを繋ぐかわかるように小さく表示する」2026-10-30）
const polyPoints = () => dlg.locator('[data-poly-point]').evaluateAll((els) => els.map((e) => e.textContent));
await ribbon.getByRole('button', {name: /^折れ線/}).click();
for (const [i, [fx, fy]] of [
  [0.6, 0.2],
  [0.75, 0.2],
  [0.75, 0.4],
  [0.9, 0.4],
].entries()) {
  await clickOn(fx, fy);
  assert.deepEqual(await polyPoints(), Array.from({length: i + 1}, (_, j) => String(j + 1)), `折れ線の点の印 ${i + 1}`);
}
// 描いている途中の「戻る」「進む」：押した点を1つずつ戻す・やり直す（ユーザーの指示「折れ線で指示をだしているときも、戻るを押すともとにもどる。例 ③から②にもどる」2026-10-30）
{
  const before = await kinds();
  await dlg.getByRole('button', {name: '戻る', exact: true}).click();
  assert.deepEqual(await polyPoints(), ['1', '2', '3'], '戻るで ④ を戻す');
  assert.deepEqual(await kinds(), before, 'ほかの図形はそのまま');
  await dlg.getByRole('button', {name: '進む', exact: true}).click();
  assert.deepEqual(await polyPoints(), ['1', '2', '3', '4'], '進むで ④ をやり直す');
  await page.keyboard.press('Control+z');
  assert.deepEqual(await polyPoints(), ['1', '2', '3'], 'Ctrl+Z も同じ');
  await page.keyboard.press('Control+y');
  assert.deepEqual(await polyPoints(), ['1', '2', '3', '4']);
}
await page.mouse.move(0, 0); // マウスの所までの線を外して撮る
await page.screenshot({path: path.join(outDir, 'mark-04b-poly-points.png')});
// 「✓ 折れ線を終える」は写真の左上（ユーザーの指示「折れ線をおえるボタンが下にあり見えにくいので、写真の左上に設置する。動かすこともできる」2026-10-30）。
// ドラッグで動かせて（動かしただけでは終えない）、置いた所を覚える
{
  const fin = dlg.getByRole('button', {name: '✓ 折れ線を終える'});
  const [fb, sb] = [await fin.boundingBox(), await box()];
  assert.ok(Math.abs(fb.x - sb.x) < 40 && fb.y < sb.y + 60, `写真の左上 ${JSON.stringify(fb)} ${JSON.stringify(sb)}`);
  await page.mouse.move(fb.x + 10, fb.y + fb.height / 2);
  await page.mouse.down();
  await page.mouse.move(fb.x + 110, fb.y + fb.height / 2 + 80, {steps: 8});
  await page.mouse.up();
  const fb2 = await fin.boundingBox();
  assert.ok(Math.abs(fb2.x - fb.x - 100) < 2 && Math.abs(fb2.y - fb.y - 80) < 2, `ドラッグで動く ${JSON.stringify(fb)} → ${JSON.stringify(fb2)}`);
  assert.equal(await dlg.locator('[data-poly-points]').count(), 1, '動かしただけでは終えない');
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('taiyo-sasaoka-poly-button-v1'))), {x: fb2.x - sb.x, y: fb2.y - sb.y});
  await page.evaluate(() => localStorage.removeItem('taiyo-sasaoka-poly-button-v1')); // このあとのため（次に開くと初めの所）
}
await dlg.getByRole('button', {name: '✓ 折れ線を終える'}).click();
assert.equal(await dlg.locator('[data-poly-points]').count(), 0); // 終えたら印は消える
assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen']);
assert.equal((await svgOf(3, 'polyline')).points.trim().split(/\s+/).length, 4);
assert.equal((await svgOf(3, 'polyline')).stroke, '#FFFF00');
assert.equal(await pressed('折れ線（押すたびに角。ダブルクリック・Enter で終わる）'), 'true'); // 折れ線は続けて引ける（道具はそのまま。2026-12-02）
// 3つ目の点からは、はじめの点の近くを押すと閉じた形で終える（四角を折れ線で描く。Excel のフリーフォームと同じ）→ 戻るで消す
for (const [fx, fy] of [
  [0.5, 0.62],
  [0.7, 0.62],
  [0.7, 0.78],
  [0.5, 0.78],
])
  await clickOn(fx, fy);
await clickOn(0.506, 0.627); // はじめの点の少し横
assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen', 'pen']);
{
  const q = (await svgOf(4, 'polyline')).points.trim().split(/\s+/);
  assert.equal(q.length, 5, `閉じた折れ線 ${q}`);
  assert.equal(q[0], q[4], 'はじめの点へ戻って閉じる');
}
assert.equal(await dlg.locator('[data-poly-points]').count(), 0);
assert.equal(await pressed('折れ線（押すたびに角。ダブルクリック・Enter で終わる）'), 'true');
await dlg.getByRole('button', {name: '戻る', exact: true}).click();
assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen']);
// 1つ目の点まで戻すと、描くのをやめる（図形は増えない）。道具は折れ線のまま
await clickOn(0.5, 0.62);
await clickOn(0.7, 0.62);
await dlg.getByRole('button', {name: '戻る', exact: true}).click();
await dlg.getByRole('button', {name: '戻る', exact: true}).click();
assert.equal(await dlg.locator('[data-poly-points]').count(), 0);
assert.equal(await dlg.getByRole('button', {name: '✓ 折れ線を終える'}).count(), 0);
assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen']);
await ribbon.getByRole('button', {name: '選択', exact: true}).click();
log('折れ線（押した点の丸と番号・はじめの点を押すと閉じる）OK');

// ---------------- 四角（角を4つ押すだけ。4つ目で閉じる。ななめの四角も。ユーザーの指示「写真の中のような⬜︎の図をつくるときは、1角ワンタッチで⬜︎やななめ四角をつくれるように」2026-10-29）
await ribbon.getByRole('button', {name: /^四角（角を4つ/}).click();
for (const [fx, fy] of [
  [0.1, 0.12],
  [0.35, 0.08],
  [0.4, 0.38],
  [0.12, 0.42],
])
  await clickOn(fx, fy);
assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen', 'pen']);
{
  const q = (await svgOf(4, 'polyline')).points.trim().split(/\s+/);
  assert.equal(q.length, 5, `四角の角 ${q}`);
  assert.equal(q[0], q[4], '閉じている');
}
assert.equal((await svgOf(4, 'polyline')).stroke, '#FFFF00');
assert.equal(await pressed('折れ線（押すたびに角。ダブルクリック・Enter で終わる）'), 'true'); // 1つ描いたら初めの道具（折れ線）に戻る（2026-12-02）
assert.equal(await dlg.getByRole('button', {name: '✕ 四角をやめる'}).count(), 0);
await page.screenshot({path: path.join(outDir, 'mark-04c-quad.png')});
// 四角（閉じた形）は塗りつぶせる：塗りつぶしの「茶」でベースプレートの色（ユーザーの指示「ベースプレートの色茶色を加えてください」2026-12-02。
// 前は四角・折れ線は塗りつぶしの色が押せなかった）→ 戻るで戻す
{
  const brown = dlg.getByRole('button', {name: '塗りつぶし 茶', exact: true});
  assert.equal(await brown.isDisabled(), false);
  const lineBefore = (await svgOf(4, 'polyline')).stroke;
  await brown.click();
  assert.equal((await svgOf(4, 'polyline')).fill, '#734A2B');
  assert.equal((await svgOf(4, 'polyline')).stroke, '#734A2B', '枠線も塗りつぶしの色');
  await page.screenshot({path: path.join(outDir, 'mark-04c2-quad-brown.png')});
  // 茶色をさらに増やす・「自由な色」でどんな色でも（ユーザーの指示「ベースプレートの色を増やす。茶色。無限に色を変更できるようにする」2026-12-08）
  for (const name of ['こげ茶', '明るい茶', '薄い茶', 'ベージュ', '栗色', '赤茶', '黄土色', '灰色がかった茶', 'うすい木の色'])
    assert.equal(await dlg.getByRole('button', {name: `塗りつぶし ${name}`, exact: true}).count(), 1, name);
  await dlg.getByRole('button', {name: '塗りつぶし 赤茶', exact: true}).click();
  assert.equal((await svgOf(4, 'polyline')).fill, '#8A4B2A');
  await dlg.getByRole('button', {name: '戻る', exact: true}).click();
  // 自由な色：色を選ぶ窓で選んだ色で塗る。選んでいるあいだに色を動かしても、覚える色は最後の1つ。覚えた色は線の色・文字の色の並びにも出る
  const free = dlg.getByLabel('塗りつぶし 自由な色', {exact: true});
  await free.click({force: true}).catch(() => {});
  await free.fill('#6b4f3a');
  await free.fill('#7b5c44');
  assert.equal((await svgOf(4, 'polyline')).fill, '#7B5C44');
  assert.equal(await dlg.getByRole('button', {name: '塗りつぶし 自分で作った色 #7B5C44', exact: true}).getAttribute('aria-pressed'), 'true');
  assert.equal(await dlg.getByRole('button', {name: '塗りつぶし 自分で作った色 #6B4F3A', exact: true}).count(), 0, '途中の色は覚えない');
  assert.equal(await dlg.getByRole('button', {name: '線の色 自分で作った色 #7B5C44', exact: true}).count(), 1);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('taiyo-jutaku-mark-custom-colors-v1'))), ['7B5C44']);
  await page.screenshot({path: path.join(outDir, 'mark-04c2b-free-color.png')});
  await dlg.getByRole('button', {name: '戻る', exact: true}).click(); // 色を動かした分は、戻るの1回分
  assert.equal((await svgOf(4, 'polyline')).fill, '#734A2B');
  // 戻るで塗る前に（あとの「戻る」で四角を消す確かめのため、戻る・進むの並びを増やさない）
  await dlg.getByRole('button', {name: '戻る', exact: true}).click();
  assert.equal((await svgOf(4, 'polyline')).fill, 'none');
  assert.equal((await svgOf(4, 'polyline')).stroke, lineBefore, '戻るで枠線ももとの色');
  // テクスチャ（木目など。ユーザーの指示「こんな感じの塗りつぶしの選択肢をあたえる」2026-12-02＝Excel の「図形の塗りつぶし → テクスチャ」）：
  // 左の「テクスチャ」の木目 → 四角が木目の絵で敷きつめて塗られる（SVG の pattern）。上の「図形の塗りつぶし ▼」にも同じテクスチャ → 戻るで戻す
  await dlg.getByRole('button', {name: 'テクスチャ 木目', exact: true}).first().click();
  const wood = await svgOf(4, 'polyline');
  assert.match(wood.fill, /^url\(#tx/);
  // テクスチャで塗ったら枠線なし（前は茶色などの枠が残った）。そのまま「塗りつぶし なし」にすると、見えなくならないように線が戻る。線の色を選べば枠線を付けられる
  assert.equal(wood.stroke, 'none', 'テクスチャは枠線なし');
  await dlg.getByRole('button', {name: '塗りつぶし なし', exact: true}).click();
  {
    const off = await svgOf(4, 'polyline');
    assert.equal(off.fill, 'none');
    assert.match(off.stroke, /^#[0-9A-F]{6}$/i, '塗りつぶしをやめたら線が戻る');
  }
  await dlg.getByRole('button', {name: '戻る', exact: true}).click();
  assert.equal((await svgOf(4, 'polyline')).stroke, 'none');
  assert.equal(await marks().nth(4).locator('pattern image').count(), 1);
  assert.match(await marks().nth(4).locator('pattern image').getAttribute('href'), /^data:image\/png;base64,/);
  await page.screenshot({path: path.join(outDir, 'mark-04c3-quad-wood.png')});
  await ribbon.getByRole('button', {name: '図形の塗りつぶしの一覧'}).click();
  const fillMenu = page.getByRole('menu', {name: '図形の塗りつぶし'});
  assert.equal(await fillMenu.getByRole('group', {name: 'テクスチャ'}).getByRole('button').count(), 12);
  assert.equal(await fillMenu.getByRole('button', {name: 'テクスチャ 木目', exact: true}).getAttribute('aria-pressed'), 'true');
  await page.screenshot({path: path.join(outDir, 'mark-04c4-fill-menu.png')});
  await page.mouse.click(3, 3); // メニューの外を押して閉じる
  await fillMenu.waitFor({state: 'detached'});
  await dlg.getByRole('button', {name: '戻る', exact: true}).click();
  assert.equal((await svgOf(4, 'polyline')).fill, 'none');
}
// 「選択」にして、描いた四角（選んだまま）の中の、線のない所を押してドラッグ：そのまま動く（折れ線のままだと中を押すと次の線を描く。ユーザーの指示「この図形を、そのまま位置の変更をできるようにする」2026-10-29。
// 前は細い線の上を押さないとつかめず、中を押すと選ぶのが外れた）。戻るで戻る
await ribbon.getByRole('button', {name: '選択', exact: true}).click();
await clickOn(0.1, 0.12); // 四角の角を押して選び直す（道具を替えると選ぶのが外れる）
assert.equal((await selected()).length, 1);
{
  const pts0 = (await svgOf(4, 'polyline')).points.trim().split(/\s+/).map((q) => q.split(',').map(Number));
  const c = await at(0.25, 0.25); // 四角のまん中（線から離れた所）
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + 40, c.y + 30, {steps: 6});
  await page.mouse.up();
  const pts1 = (await svgOf(4, 'polyline')).points.trim().split(/\s+/).map((q) => q.split(',').map(Number));
  assert.equal(pts1.length, pts0.length);
  pts0.forEach(([x, y], i) => assert.ok(Math.abs((pts1[i][0] - x) * k - 40) < 1.5 && Math.abs((pts1[i][1] - y) * k - 30) < 1.5, `動いた ${pts0[i]} → ${pts1[i]}`));
  assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen', 'pen']); // 増えない
  assert.equal((await selected()).length, 1); // 選んだまま
  await page.screenshot({path: path.join(outDir, 'mark-04d-quad-moved.png')});
  // 枠の外（何もない所）を押すと選ぶのが外れる
  await clickOn(0.9, 0.9);
  assert.equal((await selected()).length, 0);
  await dlg.getByRole('button', {name: '戻る', exact: true}).click();
  assert.deepEqual((await svgOf(4, 'polyline')).points.trim().split(/\s+/).map((q) => q.split(',').map(Number)), pts0);
}
// 頂点の編集（Excel の「図形の編集 → 頂点の編集」。ユーザーの指示「エクセル　頂点の編集機能をつける」2026-10-30）：
// 角の黒い四角をつかむとその角だけ動く・線の上をつかんで動かすと角が増える・Delete でその角を消す・Esc で終える。戻るで1つずつ戻る
{
  const ptsOf = async () => (await svgOf(4, 'polyline')).points.trim().split(/\s+/).map((q) => q.split(',').map(Number));
  const pts0 = await ptsOf();
  const pointsBtn = ribbon.getByRole('button', {name: '頂点の編集', exact: true});
  await clickOn(0.9, 0.9);
  // 何も選んでいないときに押すと、何を選ぶかを少しのあいだ出す（ユーザーの指示「頂点を編集ボタンの操作がわかりずらい」2026-10-30。前は薄くて押せないだけだった）
  assert.match(await pointsBtn.innerText(), /頂点の編集/); // 絵だけでなく名前も
  await pointsBtn.click();
  await dlg.getByRole('status').filter({hasText: '線・折れ線・四角・手書きの線を選んでから押します'}).waitFor();
  assert.equal(await dlg.locator('[data-vertex-edit]').count(), 0);
  assert.equal(await dlg.locator('[data-points-start]').count(), 0);
  await clickOn(0.225, 0.1); // 四角の上の辺を押して選ぶ
  assert.equal((await selected()).length, 1);
  await dlg.locator('[data-points-start]').waitFor(); // 選ぶと下のまん中にも「頂点の編集」
  await pointsBtn.click();
  assert.match(await dlg.locator('[data-points-help]').innerText(), /■をドラッグで角を動かす/); // 編集のあいだは短い案内
  assert.equal(await dlg.locator('[data-points-start]').count(), 0);
  assert.equal(await pointsBtn.getAttribute('aria-pressed'), 'true');
  const edit = dlg.locator('[data-vertex-edit]');
  // 角の四角は絵だけ（押すのは下の写真の所）なので、その場所を押す
  const clickVertex = async (i) => {
    const r = await edit.locator(`[data-vertex="${i}"]`).boundingBox();
    await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  };
  assert.equal(await edit.getAttribute('data-points'), '4');
  assert.equal(await edit.locator('[data-vertex]').count(), 4);
  // 3つ目の角（右下）をつかんで動かす：その角だけが動く
  const v2 = await edit.locator('[data-vertex="2"]').boundingBox();
  await page.mouse.move(v2.x + v2.width / 2, v2.y + v2.height / 2);
  await page.mouse.down();
  await page.mouse.move(v2.x + v2.width / 2 + 50, v2.y + v2.height / 2 + 40, {steps: 6});
  await page.mouse.up();
  const pts1 = await ptsOf();
  assert.equal(pts1.length, 5);
  assert.deepEqual(pts1[0], pts1[4], '閉じたまま');
  pts0.forEach(([x, y], i) => {
    const [dx, dy] = [(pts1[i][0] - x) * k, (pts1[i][1] - y) * k];
    if (i === 2) assert.ok(Math.abs(dx - 50) < 1.5 && Math.abs(dy - 40) < 1.5, `動かした角 ${pts0[i]} → ${pts1[i]}`);
    else assert.ok(Math.abs(dx) < 0.6 && Math.abs(dy) < 0.6, `ほかの角は動かない ${i}: ${pts0[i]} → ${pts1[i]}`);
  });
  assert.equal(await edit.locator('[data-vertex="2"]').getAttribute('fill'), 'white'); // 動かした角を選んだまま
  // 上の辺のまん中をつかんで上へ：そこに角が増える（2つ目の角）
  await dragOn([0.225, 0.1], [0.225, 0.03]);
  assert.equal(await edit.getAttribute('data-points'), '5');
  assert.equal(await edit.locator('[data-vertex="1"]').getAttribute('fill'), 'white');
  await page.screenshot({path: path.join(outDir, 'mark-04e-points.png')});
  // Delete：選んだ角を消す（図形は消さない）。消すと角を選んでいないので「頂点を削除」は押せない
  await page.keyboard.press('Delete');
  assert.equal(await edit.getAttribute('data-points'), '4');
  assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen', 'pen']);
  assert.equal(await dlg.getByRole('button', {name: '頂点を削除'}).isDisabled(), true);
  // 角をつかんでから「頂点を削除」（スマホ・iPad 用のボタン）。角が3つより少なくはならない
  await clickVertex(3);
  await dlg.getByRole('button', {name: '頂点を削除'}).click();
  assert.equal(await edit.getAttribute('data-points'), '3');
  await clickVertex(0);
  await page.keyboard.press('Delete');
  assert.equal(await edit.getAttribute('data-points'), '3');
  // Esc で終える（図形は選んだまま）
  await page.keyboard.press('Escape');
  assert.equal(await edit.count(), 0);
  assert.equal(await pointsBtn.getAttribute('aria-pressed'), 'false');
  assert.equal((await selected()).length, 1);
  // 右クリックのメニューからも始められる → 「✓ 頂点の編集を終える」で終える
  const c = await at(0.225, 0.1);
  await page.mouse.click(c.x, c.y, {button: 'right'});
  await page.getByRole('menuitem', {name: '頂点の編集', exact: true}).click();
  assert.equal(await edit.count(), 1);
  await dlg.getByRole('button', {name: '✓ 頂点の編集を終える'}).click();
  assert.equal(await edit.count(), 0);
  // 戻る4回（動かす・足す・消す・消す）で元の四角
  for (let i = 0; i < 4; i++) await dlg.getByRole('button', {name: '戻る', exact: true}).click();
  assert.deepEqual(await ptsOf(), pts0);
  log('頂点の編集（動かす・足す・消す・終える・戻る）OK');
}
// 選んだ図形の右上の × で消す（ユーザーの指示「グループ化したものをバツで消せるようにする」2026-10-30。スマホには Delete のキーがない）。戻るで戻る
{
  const x = dlg.getByRole('button', {name: '選んだ図形を削除'});
  await clickOn(0.9, 0.9);
  assert.equal(await x.count(), 0); // 何も選んでいないときは出ない
  await clickOn(0.225, 0.1); // 四角の上の辺を押して選ぶ
  const xb = await x.boundingBox();
  const [qr, qt] = [await at(0.4, 0.08), await at(0.4, 0.08)].map((p, i) => (i ? p.y : p.x)); // 四角の右の端（x 0.4）・上の端（y 0.08）
  assert.ok(xb.x > qr && xb.y + xb.height < qt, `× は四角の右上の外 ${JSON.stringify(xb)} ${qr},${qt}`);
  await x.click();
  assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen']);
  assert.equal(await x.count(), 0);
  await dlg.getByRole('button', {name: '戻る', exact: true}).click();
  assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen', 'pen']);
  // いくつ選んでいても（Ctrl+A）まとめて消す → 戻る
  await clickOn(0.225, 0.1);
  await page.keyboard.press('Control+a');
  await x.click();
  assert.deepEqual(await kinds(), []);
  await dlg.getByRole('button', {name: '戻る', exact: true}).click();
  assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen', 'pen']);
  // 上の帯の「戻る」「進む」のすぐ横の「削除」でも消せる（ユーザーの指示「戻る進むのボタンの横に削除ボタン」2026-11-10）
  const top = dlg.locator('[data-top-delete]');
  await clickOn(0.9, 0.9);
  const rb = await dlg.getByRole('button', {name: '進む', exact: true}).boundingBox();
  const tb = await top.boundingBox();
  assert.ok(tb.x > rb.x + rb.width - 1 && tb.x - (rb.x + rb.width) < 12 && Math.abs(tb.y - rb.y) < 2, `削除は進むのすぐ右 ${JSON.stringify([rb, tb])}`);
  // 何も選んでいないときに押すと消しゴム：ぐしゃぐしゃになぞった図形が消える・続けて消せる・もう一度押すとやめる
  // （ユーザーの指示「削除をタップして、グジャグジャってなぞると、消せるように」2026-11-10）
  assert.equal(await top.getAttribute('aria-label'), 'なぞって削除');
  await top.click();
  assert.equal(await top.getAttribute('aria-pressed'), 'true');
  assert.equal(await pressed(/^消しゴム/), 'true');
  {
    const p0 = await at(0.21, 0.05);
    await page.mouse.move(p0.x, p0.y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) {
      const q = await at(0.21 + i * 0.004, i % 2 ? 0.11 : 0.05);
      await page.mouse.move(q.x, q.y, {steps: 3});
    }
    await page.mouse.up();
  }
  assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen'], '削除を押してなぞると消える');
  assert.equal(await top.getAttribute('aria-pressed'), 'true', '続けて消せる');
  await top.click();
  assert.equal(await top.getAttribute('aria-pressed'), 'false');
  assert.equal(await pressed(/^消しゴム/), 'false');
  await dlg.getByRole('button', {name: '戻る', exact: true}).click();
  assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen', 'pen']);
  // 選んでいるときは、その図形を消す
  await clickOn(0.225, 0.1);
  assert.equal(await top.getAttribute('aria-label'), '図形を削除');
  await top.click();
  assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen']);
  await dlg.getByRole('button', {name: '戻る', exact: true}).click();
  assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen', 'pen']);
  // 全て削除（「削除の横に全て削除を設置、一応確認する」2026-11-10）：削除のすぐ右・確かめてから全部消す・戻るで戻る
  const all = dlg.getByRole('button', {name: '書き込みを全て削除', exact: true});
  const ab = await all.boundingBox();
  const tb2 = await top.boundingBox();
  assert.ok(ab.x > tb2.x + tb2.width - 1 && ab.x - (tb2.x + tb2.width) < 12, `全て削除は削除のすぐ右 ${JSON.stringify([tb2, ab])}`);
  let asked = '';
  page.once('dialog', (d) => {
    asked = d.message();
  });
  await all.click();
  assert.match(asked, /すべて消しますか/);
  assert.deepEqual(await kinds(), []);
  await dlg.getByRole('button', {name: '戻る', exact: true}).click();
  assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen', 'pen']);
  await clickOn(0.9, 0.9);
  log('選んだ図形の右上の × ・上の帯の「削除」（選んでいないときは消しゴム）「全て削除」で消す（1つ・いくつも・戻る）OK');
}
// 少しだけ動かす：マウスは 2画素動かせば動く（前は 4画素まで動かず、とんだ。ユーザーの指示「手すりを左右に微調整しようとした場合に微調整がきかない。
// 段階が少し大きすぎる」2026-10-30）。スマホ用の ◀ ▲ ▼ ▶ はパソコンでは出さない（矢印キー）
{
  const a0 = await svgOf(0, 'line');
  const b = await box();
  const [sx, sy] = [b.x + ((Number(a0.x1) + Number(a0.x2)) / 2) * k, b.y + ((Number(a0.y1) + Number(a0.y2)) / 2) * k];
  await page.mouse.click(sx, sy);
  assert.equal((await selected()).length, 1);
  assert.equal(await dlg.locator('[data-nudge]').isVisible(), false);
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  for (let i = 1; i <= 2; i++) await page.mouse.move(sx + i, sy);
  await page.mouse.up();
  const a1 = await svgOf(0, 'line');
  const moved = (Number(a1.x1) - Number(a0.x1)) * k;
  assert.ok(Math.abs(moved - 2) < 0.3 && Number(a1.y1) === Number(a0.y1), `2画素だけ動く ${moved}`);
  await dlg.getByRole('button', {name: '戻る', exact: true}).click();
  assert.deepEqual(await svgOf(0, 'line'), a0);
  await clickOn(0.9, 0.9);
  log('少しだけ動かす（マウスは 2画素から）OK');
}
// 直線の端をつまむ（直線の道具のまま。ユーザーの指示「編集途中の線に対して、片側の頂点をつまむと、左右に微調整したりできるようにする」2026-10-30）：
// 端を押して離すと緑の輪 → ドラッグ（押した所から動かした分だけ）・矢印キーでその端だけ動く。端からすぐドラッグすると、今までどおり続けて描く（L字）
{
  await ribbon.getByRole('button', {name: '直線', exact: true}).click();
  await dragOn([0.05, 0.1], [0.05, 0.3]);
  const n0 = (await kinds()).length;
  const li = n0 - 1;
  const num = (a) => Object.fromEntries(['x1', 'y1', 'x2', 'y2'].map((key) => [key, Number(a[key])]));
  const l0 = num(await svgOf(li, 'line'));
  await clickOn(0.05, 0.3); // 下の端を押して離す
  assert.equal(await dlg.locator('[data-end-pick]').count(), 1, 'つまんだ端に緑の輪');
  assert.equal((await kinds()).length, n0, '押して離しただけでは描かない');
  // 端から少しずれた所を押してドラッグ：端はとばず、動かした分（20画素）だけ動く。もう一方の端はそのまま
  const e2 = await at(0.05, 0.3);
  await page.mouse.move(e2.x + 3, e2.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(e2.x + 3 + i * 2, e2.y);
  await page.mouse.up();
  const l1 = num(await svgOf(li, 'line'));
  assert.ok(Math.abs((l1.x2 - l0.x2) * k - 20) < 1 && Math.abs(l1.y2 - l0.y2) < 0.01 && l1.x1 === l0.x1 && l1.y1 === l0.y1, `つまんだ端だけ動く ${JSON.stringify(l0)} → ${JSON.stringify(l1)}`);
  assert.equal(await dlg.locator('[data-end-pick]').count(), 1);
  await page.keyboard.press('ArrowRight'); // 矢印キー：その端だけ 1画素
  const l2 = num(await svgOf(li, 'line'));
  assert.ok(Math.abs(l2.x2 - l1.x2 - 1) < 0.01 && l2.x1 === l1.x1, `矢印キーで端だけ ${JSON.stringify(l1)} → ${JSON.stringify(l2)}`);
  // 上の端からすぐドラッグ：続けて描く（L字）。つまむのはやめる
  await dragOn([0.05, 0.1], [0.15, 0.1]);
  assert.equal((await kinds()).length, n0 + 1);
  assert.equal(await dlg.locator('[data-end-pick]').count(), 0);
  for (let i = 0; i < 4; i++) await dlg.getByRole('button', {name: '戻る', exact: true}).click();
  assert.equal((await kinds()).length, n0 - 1);
  await ribbon.getByRole('button', {name: '選択', exact: true}).click();
  log('直線の端をつまむ（押して離すと緑の輪・その端だけドラッグ／矢印キー・すぐドラッグは続けて描く）OK');
}
// 3つ押して「✕ 四角をやめる」：描かない
await ribbon.getByRole('button', {name: /^四角（角を4つ/}).click();
for (const [fx, fy] of [
  [0.62, 0.6],
  [0.72, 0.58],
  [0.74, 0.7],
])
  await clickOn(fx, fy);
await dlg.getByRole('button', {name: '✕ 四角をやめる'}).click();
assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen', 'pen']);
// 戻る：四角を消す（このあとの確かめのため）
await dlg.getByRole('button', {name: '戻る', exact: true}).click();
assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen']);
log('四角（角を4つ押すと閉じる・途中でやめると描かない・戻る）OK');

// ---------------- ペン（手書き）・長押しでまっすぐ・ぐしゃぐしゃで消す
await ribbon.getByRole('button', {name: /^ペン/}).click();
{
  const [p, q] = [await at(0.1, 0.62), await at(0.4, 0.62)];
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(p.x + ((q.x - p.x) * i) / 12, p.y + Math.sin(i) * 12);
  await page.mouse.up();
}
assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen', 'pen']);
assert.ok((await svgOf(4, 'polyline')).points.trim().split(/\s+/).length > 4, '手書きの線');
assert.equal((await svgOf(4, 'polyline'))['stroke-linecap'], 'round');
assert.equal(await pressed('ペン（手書き。長押しでまっすぐ・ぐしゃぐしゃで消す）'), 'true'); // ペンも続けて描ける（道具はそのまま。2026-12-02）
{
  // 長押し：描いて止める（0.8秒）→ まっすぐな線に
  const [p, q] = [await at(0.1, 0.72), await at(0.45, 0.74)];
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(p.x + ((q.x - p.x) * i) / 10, p.y + ((q.y - p.y) * i) / 10 + (i % 2 ? 6 : -6));
  await page.waitForTimeout(800);
  await page.mouse.up();
}
assert.deepEqual(await kinds(), ['line', 'line', 'line', 'pen', 'pen', 'line']);
assert.equal((await svgOf(5, 'line')).stroke, '#FFFF00');
assert.equal(await pressed('ペン（手書き。長押しでまっすぐ・ぐしゃぐしゃで消す）'), 'true'); // まっすぐにしてもペンのまま
{
  // ぐしゃぐしゃ：L字の縦の線の上 → その線が消える
  const top = await at(0.5, 0.55);
  const bottom = await at(0.5, 0.75);
  await page.mouse.move(top.x - 20, top.y);
  await page.mouse.down();
  for (let i = 1; i <= 14; i++) await page.mouse.move(top.x + (i % 2 ? 20 : -20), top.y + ((bottom.y - top.y) * i) / 14);
  await page.mouse.up();
}
assert.deepEqual(await kinds(), ['line', 'line', 'pen', 'pen', 'line']);
log('ペン（手書き・長押しでまっすぐ・ぐしゃぐしゃで消す）OK');

// ---------------- 消しゴム：なぞった所の線・図形をまるごと消す（なぞり終わるまでに通ったものを1回で）→ 戻る・進む
{
  const before = await ids();
  const undoBtn = dlg.getByRole('button', {name: '戻る', exact: true});
  const redoBtn = dlg.getByRole('button', {name: '進む', exact: true});
  assert.deepEqual([await undoBtn.innerText(), await redoBtn.innerText()].map((t) => t.trim()), ['戻る', '進む']);
  await ribbon.getByRole('button', {name: /^消しゴム/}).click();
  assert.equal(await pressed(/^消しゴム/), 'true');
  // マウスを載せると消しゴムの丸
  const c = await at(0.25, 0.5);
  await page.mouse.move(c.x, c.y);
  await page.mouse.move(c.x + 2, c.y + 2);
  assert.equal(await dlg.locator('[data-eraser]').count(), 1);
  // 手書きの線（y＝0.62 のあたりの波の線）を縦になぞる
  await dragOn([0.25, 0.55], [0.25, 0.69]);
  const after = await ids();
  assert.ok(after.length < before.length && after.every((id) => before.includes(id)), `消しゴム ${before} → ${after}`);
  assert.equal(await pressed(/^消しゴム/), 'true'); // 消しゴムのまま（続けて消せる）
  await page.screenshot({path: path.join(outDir, 'mark-06a-eraser.png')});
  await undoBtn.click();
  assert.deepEqual(await ids(), before);
  await redoBtn.click();
  assert.deepEqual(await ids(), after);
  await undoBtn.click();
  assert.deepEqual(await ids(), before);
  // 何もない所をなぞっても、何も消さない（戻るの回数も増えない）
  await dragOn([0.95, 0.05], [0.97, 0.08]);
  assert.deepEqual(await ids(), before);
  assert.equal(await redoBtn.isDisabled(), false);
}
log('消しゴム（なぞった線を消す・戻る・進む）OK');

// ---------------- 四角形（枠囲み・茶色）・番号（①②）。補強板の道具はない（ユーザーの指示「茶色の斜線の…機能は不要」2026-10-29）
assert.equal(await ribbon.getByRole('button', {name: /^補強板/}).count(), 0);
await ribbon.getByRole('button', {name: '正方形/長方形'}).click();
await dragOn([0.55, 0.55], [0.75, 0.7]);
assert.equal((await kinds()).at(-1), 'rect');
assert.equal((await svgOf(5, 'rect')).stroke, '#734A2B');
await ribbon.getByRole('button', {name: /^番号/}).click();
await clickOn(0.85, 0.15);
await clickOn(0.85, 0.85);
assert.deepEqual(await marks().evaluateAll((els) => els.slice(-2).map((e) => e.querySelector('[data-mark-text]')?.textContent)), ['①', '②']);
assert.equal(await pressed(/^番号/), 'true'); // 番号は続けて置ける（道具はそのまま）
await page.screenshot({path: path.join(outDir, 'mark-06-pen-board-num.png')});
// 番号の道具のまま閉じて開き直しても、開いたときは折れ線（ユーザーの指示「デフォルトをこの設定にする」2026-11-30。前は直線・その前は最後に使った道具を覚えていた）
await dlg.getByRole('button', {name: '閉じる', exact: true}).click();
await dlg.waitFor({state: 'detached'});
await photoBoard.getByRole('button', {name: '①玄関 改修前の写真を編集'}).click();
await dlg.waitFor();
assert.equal(await pressed(/^折れ線/), 'true');
// テキストは続けて打てる：押して打つ → 別の所を押すと次のテキスト（道具はテキストのまま）
{
  const n0 = (await kinds()).length;
  await ribbon.getByRole('button', {name: 'テキスト ボックス'}).click();
  await clickOn(0.05, 0.92); // テキストボックスの幅は写真の 35%（0.05〜0.40）
  await page.keyboard.insertText('A');
  await clickOn(0.6, 0.92);
  await page.keyboard.insertText('B');
  await page.keyboard.press('Escape');
  assert.equal(await pressed('テキスト ボックス'), 'true');
  // 番号（①②）はあとから描いたテキストより前（いちばんうしろに描く＝前面。ユーザーの指示「前面におく（番号）」2026-11-01）
  assert.deepEqual(await marks().evaluateAll((els) => els.slice(-4).map((e) => e.querySelector('[data-mark-text]')?.textContent)), ['A', 'B', '①', '②']);
  assert.equal((await kinds()).length, n0 + 2);
  // このあとの確かめのため、戻るで2つのテキストを消す
  for (let i = 0; i < 6 && (await kinds()).length > n0; i++) await dlg.getByRole('button', {name: '戻る', exact: true}).click();
  assert.equal((await kinds()).length, n0);
  await ribbon.getByRole('button', {name: '選択', exact: true}).click();
}
// 塗りつぶしの丸（ユーザーの指示「図を書くときに、塗り潰しの丸を作ってください」2026-11-30）：押すと決まった大きさの正円・なぞると大きさ（横長になぞっても正円）・
// 青の塗りつぶし・続けて置ける（道具はそのまま）。図形の挿入は2段のまま（8列）
{
  const n0 = (await kinds()).length;
  const tools = ribbon.getByRole('group', {name: '図形の挿入'});
  const rows = new Set(await tools.getByRole('button').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top))));
  assert.equal(rows.size, 2, `図形の挿入は2段 ${[...rows]}`);
  await ribbon.getByRole('button', {name: /^塗りつぶしの丸/}).click();
  assert.equal(await pressed(/^塗りつぶしの丸/), 'true');
  await clickOn(0.3, 0.3);
  await dragOn([0.6, 0.2], [0.8, 0.3]);
  assert.equal(await pressed(/^塗りつぶしの丸/), 'true', '続けて置ける');
  const circles = await marks().evaluateAll((els) =>
    els.filter((e) => e.getAttribute('data-kind') === 'ellipse' && e.querySelector('ellipse')?.getAttribute('fill') !== 'none').map((e) => {
      const el = e.querySelector('ellipse');
      return {fill: el.getAttribute('fill'), rx: Number(el.getAttribute('rx')), ry: Number(el.getAttribute('ry'))};
    }),
  );
  assert.equal((await kinds()).length, n0 + 2);
  assert.equal(circles.length, 2, JSON.stringify(circles));
  for (const c of circles) {
    assert.match(c.fill, /^#0070c0$/i, '青の塗りつぶし');
    assert.ok(Math.abs(c.rx - c.ry) < 0.01, `正円 ${c.rx}×${c.ry}`);
  }
  assert.ok(circles[1].rx > circles[0].rx * 1.5, `なぞった丸は大きい ${circles[0].rx} → ${circles[1].rx}`);
  await page.screenshot({path: path.join(outDir, 'mark-03c-filled-circle.png')});
  // このあとの確かめのため、戻るで2つの丸を消す
  for (let i = 0; i < 4 && (await kinds()).length > n0; i++) await dlg.getByRole('button', {name: '戻る', exact: true}).click();
  assert.equal((await kinds()).length, n0);
  await ribbon.getByRole('button', {name: '選択', exact: true}).click();
}
log('塗りつぶしの丸（押す・なぞる・正円・青・続けて置ける）OK');
// 選択：押して選ぶ（四角形の枠）
await ribbon.getByRole('button', {name: '選択', exact: true}).click();
await clickOn(0.55, 0.62);
assert.deepEqual(await selected(), [(await ids())[5]]);
log('四角形・番号・選択（補強板の道具はない）OK');

// ---------------- 書式の欄（写真の横にいつも出す）：選んだ四角形の線の色・太さ（ユーザーの指示「線の太さや色などは空いたスペースに常時表示する」）
const panel = dlg.getByRole('complementary', {name: '書式'});
{
  const [pb, sb] = [await panel.boundingBox(), await stage.boundingBox()];
  assert.ok(pb.x + pb.width <= sb.x && pb.height > 400, `書式の欄は写真の左 ${JSON.stringify(pb)}`);
}
assert.equal(await panel.getByRole('button', {name: '線の色 茶'}).getAttribute('aria-pressed'), 'true');
await panel.getByRole('button', {name: '線の色 青'}).click();
await panel.getByRole('button', {name: '線の太さ 6 pt'}).click();
assert.equal((await svgOf(5, 'rect')).stroke, '#0070C0');
assert.equal(Number((await svgOf(5, 'rect'))['stroke-width']).toFixed(2), (8).toFixed(2));
assert.equal(await panel.getByRole('button', {name: '線の太さ 6 pt'}).getAttribute('aria-pressed'), 'true');
await panel.getByRole('button', {name: '線の種類 丸点線'}).click();
assert.ok((await svgOf(5, 'rect'))['stroke-dasharray']);
log('書式の欄（線の色・太さ・線の種類）OK');

// ---------------- 写真を回す（書き込みも一緒に回る）
{
  const b0 = await stage.boundingBox();
  // 回すボタンは上の帯（閉じるの右）。絵と「右へ回す」の文字
  const turnR = dlg.getByRole('button', {name: '写真を右へ回す'});
  assert.equal((await turnR.innerText()).replace(/\s+/g, ''), '右へ回す');
  assert.equal(await panel.getByRole('button', {name: /回す/}).count(), 0);
  await turnR.click();
  await page.waitForFunction((r) => {
    const el = document.querySelector('[role="dialog"] [data-photo-stage]');
    const b = el?.getBoundingClientRect();
    return b && Math.abs(b.width / b.height - r) < 0.02;
  }, b0.height / b0.width);
  assert.equal(await marks().count(), 8);
  await page.screenshot({path: path.join(outDir, 'mark-07-turned.png')});
  await dlg.getByRole('button', {name: '写真を左へ回す'}).click();
  await page.waitForFunction((r) => {
    const el = document.querySelector('[role="dialog"] [data-photo-stage]');
    const b = el?.getBoundingClientRect();
    return b && Math.abs(b.width / b.height - r) < 0.02;
  }, b0.width / b0.height);
}
log('写真を回す（書き込みも一緒に）OK');

// ---------------- 写真の明るさ（ユーザーの指示「写真の明るさ調整をおこなう機能をつける」2026-12-04）：上の帯の「明るさ」→ 動かすと画面の写真だけ見本で変わる
// → 決めると明るさを焼き込んだ写真に差し替わる（書き込みはそのまま）→ 元の明るさに戻すと、もとの写真に戻る。やめると何も変えない
{
  const img = dlg.locator('[data-photo-stage] img').first();
  const src0 = await img.getAttribute('src');
  const lightBtn = dlg.getByRole('button', {name: '写真の明るさ'});
  await lightBtn.click();
  const box = dlg.getByRole('dialog', {name: '写真の明るさ'});
  await box.getByRole('button', {name: '明るくする'}).click();
  await box.getByRole('button', {name: '明るくする'}).click();
  await box.getByRole('button', {name: '明るくする'}).click();
  assert.match(await box.innerText(), /＋30/);
  assert.match(await img.evaluate((e) => e.style.filter), /brightness\(1\.3\)/);
  await page.screenshot({path: path.join(outDir, 'mark-08-light.png')});
  await box.getByRole('button', {name: 'やめる'}).click();
  assert.equal(await img.evaluate((e) => e.style.filter), '');
  assert.equal(await img.getAttribute('src'), src0);
  await lightBtn.click();
  for (let i = 0; i < 3; i++) await box.getByRole('button', {name: '明るくする'}).click();
  await box.getByRole('button', {name: '決める'}).click();
  await page.waitForFunction((s0) => {
    const el = document.querySelector('[role="dialog"] [data-photo-stage] img');
    return el && el.getAttribute('src') !== s0 && !el.style.filter;
  }, src0);
  assert.equal(await marks().count(), 8);
  // 明るくした写真の方が明るい（まん中あたりの画素の平均）
  const mean = (u) => page.evaluate(async (url) => {
    const im = new Image();
    im.src = url;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = 40; c.height = 40;
    const x = c.getContext('2d');
    x.drawImage(im, 0, 0, 40, 40);
    const d = x.getImageData(0, 0, 40, 40).data;
    let t = 0;
    for (let i = 0; i < d.length; i += 4) t += d[i] + d[i + 1] + d[i + 2];
    return t / (d.length / 4) / 3;
  }, u);
  const m0 = await mean(src0);
  const m1 = await mean(await img.getAttribute('src'));
  assert.ok(m1 > m0 * 1.15, `明るくなった ${m0} → ${m1}`);
  // もう一度開くと今の明るさ（＋30）。元の明るさに戻すと、もとの写真
  await lightBtn.click();
  assert.match(await box.innerText(), /＋30/);
  await box.getByRole('button', {name: '元の明るさ'}).click();
  await box.getByRole('button', {name: '決める'}).click();
  await page.waitForFunction((s0) => document.querySelector('[role="dialog"] [data-photo-stage] img')?.getAttribute('src') === s0, src0);
  assert.equal(await marks().count(), 8);
}
log('写真の明るさ（見本・決める・元に戻す・やめる）OK');
await dlg.getByRole('button', {name: '閉じる'}).click();
assert.equal(await pvSlot.locator('[data-mark]').count(), 8);

// ---------------- 平面図の枠：入れた図は平面図のタブの図（図に入れる下絵）になり、押すと平面図の編集画面。①②・丸・横四角・横棒・自在棒を、
// 画面のど真ん中の道具で描く（ユーザーの指示「平面図は、申請書でもつくれるし、平面図専用からもつくれる。相互転記させる」「丸の塗り潰し、横四角塗り潰し
// （大きさや形は変動できる）横棒、自在棒（線は真っ直ぐ）、文字入力はど真ん中に持ってくる」2026-11-10。前は申請書だけの図と書き込みの画面）。
// 描いたものは申請書のプレビュー・印刷・Excel（平面図の図）と、平面図のタブに出る。図を差し替えても描いたものは残る
{
  const planSlot = preview.locator('[data-plan-slot]');
  await planSlot.scrollIntoViewIfNeeded();
  const [pc] = await Promise.all([page.waitForEvent('filechooser'), planSlot.click()]);
  await pc.setFiles([{name: 'plan.png', mimeType: 'image/png', buffer: await makePhoto(1600, 1131)}]);
  await planSlot.locator('img').waitFor();
  await planSlot.click(); // 押すとすぐ平面図の編集画面
  const draw = page.locator('[data-plan-draw]');
  await draw.waitFor();
  const cv = draw.locator('[data-madori-canvas] svg');
  assert.equal(await cv.locator('image').count(), 1, '入れた図が下絵に見える');
  const bar = draw.getByRole('toolbar', {name: '描く道具'});
  // ど真ん中の5つ（丸・横四角・横棒・自在棒・文字）は道具の段のちょうどまん中
  const center = await bar.locator('[data-draw-center]');
  assert.deepEqual(await center.getByRole('button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))), ['丸（塗りつぶし）', '横四角（塗りつぶし）', '横棒', '自在棒', '文字']);
  {
    const [b, c] = [await bar.boundingBox(), await center.boundingBox()];
    assert.ok(Math.abs(c.x + c.width / 2 - (b.x + b.width / 2)) < 3, `ど真ん中 ${JSON.stringify([b, c])}`);
  }
  const at = async (fx, fy) => {
    const b = await cv.boundingBox();
    return {x: b.x + b.width * fx, y: b.y + b.height * fy};
  };
  const tap = async (fx, fy) => {
    const q = await at(fx, fy);
    await page.mouse.click(q.x, q.y);
  };
  const stroke = async (pts) => {
    const qs = [];
    for (const p of pts) qs.push(await at(...p));
    await page.mouse.move(qs[0].x, qs[0].y);
    await page.mouse.down();
    for (const q of qs.slice(1)) await page.mouse.move(q.x, q.y, {steps: 10});
    await page.mouse.up();
  };
  const art = () => cv.evaluate((s) => s.querySelector('g:not([opacity])')?.innerHTML ?? '');
  // ① ② の番号（続けて置ける）
  await bar.getByRole('button', {name: /番号$/}).click();
  await tap(0.3, 0.3);
  await tap(0.6, 0.3);
  await page.keyboard.press('Escape');
  // 丸：押すと決まった大きさ（青の塗りつぶし）・なぞると大きさ・形（だ円）
  await bar.getByRole('button', {name: '丸（塗りつぶし）'}).click();
  await tap(0.4, 0.55);
  await bar.getByRole('button', {name: '丸（塗りつぶし）'}).click();
  await stroke([[0.15, 0.6], [0.3, 0.7]]);
  // 横四角：なぞると大きさ・形（青の塗りつぶし）
  await bar.getByRole('button', {name: '横四角（塗りつぶし）'}).click();
  await stroke([[0.55, 0.6], [0.8, 0.7]]);
  // 横棒：少しななめになぞっても横にまっすぐ。自在棒：なぞった所で曲がる（コ字）
  await bar.getByRole('button', {name: '横棒', exact: true}).click();
  await stroke([[0.1, 0.85], [0.45, 0.87]]);
  await bar.getByRole('button', {name: '自在棒'}).click();
  await stroke([[0.55, 0.2], [0.55, 0.45], [0.85, 0.45], [0.85, 0.2]]);
  await page.keyboard.press('Escape');
  const h = await art();
  assert.equal((h.match(/<circle [^>]*r="75" fill="#0070c0"/g) ?? []).length, 1, '押した丸');
  assert.equal((h.match(/<ellipse [^>]*fill="#0070c0"/g) ?? []).length, 1, 'なぞった丸（だ円）');
  assert.match(h, /<rect width="\d+" height="\d+" stroke="#0070c0" stroke-width="22" fill="#0070c0"/, '横四角');
  assert.match(h, /<path d="M[\d.-]+ [\d.-]+l[\d.-]+ 0" stroke="#e01b24"/, '横棒は横にまっすぐ');
  assert.match(h, /<path d="M[\d.-]+ [\d.-]+L[\d.-]+ [\d.-]+L[\d.-]+ [\d.-]+L[\d.-]+ [\d.-]+" stroke="#e01b24"/, '自在棒はコ字');
  for (const n of ['①', '②']) assert.ok(h.includes(`>${n}<`), n);
  await page.screenshot({path: path.join(outDir, 'mark-08-plan-editor.png')});
  await draw.getByRole('button', {name: '✓ 申請書の平面図に入れる'}).click();
  await draw.waitFor({state: 'detached'});
  // プレビューの平面図の枠に、描いたものも出る（枠の図は平面図のタブの今の図）
  const shown = () => planSlot.locator('img').evaluate(async (img) => (await fetch(img.src)).text());
  await waitUntil(page, async () => {
    const img = document.querySelector('[data-plan-slot] img');
    return !!img && (await (await fetch(img.src)).text()).includes('fill="#0070c0"');
  });
  assert.ok((await shown()).includes('②'), 'プレビューの平面図に番号');
  await planSlot.screenshot({path: path.join(outDir, 'mark-09-plan-preview.png')});
  // Excel：平面図の図（描いたものも入った絵）
  const [pdl] = await Promise.all([page.waitForEvent('download'), excelSave(page)]);
  const pfile = path.join(outDir, 'plan-' + pdl.suggestedFilename());
  await pdl.saveAs(pfile);
  const pf = unzipSync(new Uint8Array(await readFile(pfile)));
  const planDrawing = Object.keys(pf).filter((k) => /^xl\/drawings\/drawing\d+\.xml$/.test(k)).map((k) => strFromU8(pf[k])).find((x) => /name="平面図 \d+"/.test(x));
  assert.ok(planDrawing, 'Excel に平面図の図');
  // 印刷：平面図の図
  await page.getByRole('button', {name: '🖨 申請書を印刷', exact: true}).click();
  const allBoxes = page.getByRole('group', {name: '印刷するページ'}).getByRole('checkbox');
  for (let i = 0; i < (await allBoxes.count()); i++) await allBoxes.nth(i).check();
  await page.locator('.print-overlay .shinsei-sheet img[src^="blob:"]').first().waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.print-overlay').waitFor({state: 'detached'});
  // 図を差し替えても、描いたもの（①②・丸・四角・手すり）は残る
  await planSlot.focus();
  await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const d = new DataTransfer();
    d.items.add(new File([bytes], 'image.png', {type: 'image/png'}));
    (document.activeElement ?? document.body).dispatchEvent(new ClipboardEvent('paste', {clipboardData: d, bubbles: true, cancelable: true}));
  }, (await makePhoto(1131, 1600)).toString('base64'));
  await waitUntil(page, async (old) => {
    const img = document.querySelector('[data-plan-slot] img');
    const t = img ? await (await fetch(img.src)).text() : '';
    return t.includes('②') && img.getAttribute('src') !== old;
  }, await planSlot.locator('img').getAttribute('src'));
}
log('平面図の枠：入れた図は平面図の下絵・押すと平面図の編集画面・ど真ん中の道具（丸・横四角・横棒・自在棒・番号）・プレビュー・Excel・印刷・差し替えても描いたものは残る OK');

// ---------------- スマホ（390px）・iPad：リボンは横に動かせて、写真は画面の幅いっぱい
for (const [name, vp, touch] of [
  ['phone', {width: 390, height: 844}, true],
  ['ipad', {width: 1180, height: 820}, true],
]) {
  const c2 = await browser.newContext({viewport: vp, deviceScaleFactor: 2, hasTouch: touch, locale: 'ja-JP'});
  await c2.route('https://cdn.jsdelivr.net/**', (route) => route.abort());
  await c2.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
  await c2.addInitScript(() => localStorage.setItem('taiyo-sasaoka-stamp-on', 'off'));
  const p2 = await c2.newPage();
  p2.on('pageerror', (e) => errors.push(`${name} pageerror: ` + e.message));
  p2.on('dialog', (x) => x.accept());
  await p2.goto(`${site}/jutaku-mitsumori/index.html`);
  await p2.getByRole('button', {name: /サンプルで試す/}).click();
  await p2.getByRole('cell', {name: /（サンプル）山田様邸/}).click();
  await p2.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
  const board = p2.getByRole('region', {name: '写真'});
  const [ch] = await Promise.all([p2.waitForEvent('filechooser'), board.getByRole('button', {name: '📷 写真を選ぶ'}).click()]);
  await ch.setFiles([{name: 'genkan.png', mimeType: 'image/png', buffer: room}]);
  await board.getByRole('button', {name: '①玄関 改修前の写真を編集'}).click();
  const d2 = p2.getByRole('dialog', {name: '①玄関の改修前の写真に書き込む'});
  await d2.waitFor();
  // 指で使う画面は、開いたときの道具が直線（棒）。折れ線ではない（パソコンは折れ線のまま＝上のパソコンの確かめ）
  assert.equal(await d2.getByRole('button', {name: '直線', exact: true}).first().getAttribute('aria-pressed'), 'true', `${name} 開いたときは直線`);
  assert.equal(await d2.getByRole('button', {name: /^折れ線/}).first().getAttribute('aria-pressed'), 'false', `${name} 折れ線ではない`);
  const st = await d2.locator('[data-photo-stage]').boundingBox();
  assert.ok(st.width > vp.width * 0.8 || st.height > (vp.height - 200) * 0.8, `${name} 写真の大きさ ${st.width}×${st.height}`);
  assert.equal(await p2.evaluate(() => document.documentElement.scrollWidth), vp.width, `${name} 横にはみ出さない`);
  // 指で描く（矢印）
  await d2.getByRole('button', {name: '矢印', exact: true}).tap();
  const cdp = await c2.newCDPSession(p2);
  const pt = (fx, fy) => ({x: st.x + st.width * fx, y: st.y + st.height * fy});
  const touchAt = (type, p) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x: p.x, y: p.y}]});
  await touchAt('touchStart', pt(0.2, 0.8));
  for (let i = 1; i <= 6; i++) await touchAt('touchMove', pt(0.2 + (0.3 * i) / 6, 0.8 - (0.3 * i) / 6));
  await touchAt('touchEnd', pt(0.5, 0.5));
  assert.equal(await d2.locator('[data-photo-stage] [data-mark]').count(), 1, `${name} 指で矢印`);
  await p2.screenshot({path: path.join(outDir, `mark-05-${name}.png`)});
  // 描いた矢印を、矢印の道具のまま指で動かす（線の上を押して動かす）→ 元の所へ戻す
  {
    const lineAt = () => d2.locator('[data-photo-stage] [data-mark] line').first().evaluate((el) => ['x1', 'y1', 'x2', 'y2'].map((a) => Number(el.getAttribute(a))));
    const a0 = await lineAt();
    const slide = async (from, to) => {
      await touchAt('touchStart', pt(...from));
      for (let i = 1; i <= 6; i++) await touchAt('touchMove', pt(from[0] + ((to[0] - from[0]) * i) / 6, from[1] + ((to[1] - from[1]) * i) / 6));
      await touchAt('touchEnd', pt(...to));
    };
    await slide([0.35, 0.65], [0.35, 0.55]);
    const a1 = await lineAt();
    assert.equal(await d2.locator('[data-photo-stage] [data-mark]').count(), 1, `${name} 指で動かしても矢印は1本`);
    assert.ok(a1[1] < a0[1] - 5 && Math.abs(a1[0] - a0[0]) < 2, `${name} 指で矢印を動かす ${a0} → ${a1}`);
    await slide([0.35, 0.55], [0.35, 0.65]);
    const a2 = await lineAt();
    assert.ok(Math.abs(a2[1] - a0[1]) < 2, `${name} 元の所へ ${a0} → ${a2}`);
  }
  // スマホの書式の欄：「色 ▼」「太さ ▼」が横に動かさなくても見える。押すと全部の色・太さが画面の中に折り返して開き、選ぶと閉じる
  // （ユーザーの指示「携帯版 色と太さに関しては、閉じた状態でもいいので、横にスクロールせずにも表示される位置に」2026-10-29）
  if (name === 'phone') {
    const aside = d2.getByRole('complementary', {name: '書式'});
    assert.equal(await aside.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true, 'スマホの書式の欄が横にはみ出す');
    for (const label of ['線の色を選ぶ', '線の太さを選ぶ', '写真の明るさ', '写真を左へ回す', '写真を右へ回す', '閉じる']) {
      const r = await d2.getByRole('button', {name: label, exact: true}).boundingBox();
      assert.ok(r && r.x >= 0 && r.x + r.width <= vp.width, `${label} ${JSON.stringify(r)}`);
    }
    const arrow = d2.locator('[data-photo-stage] [data-mark]').first();
    await p2.waitForTimeout(800);
    await d2.getByRole('button', {name: '線の色を選ぶ'}).tap();
    const colors = d2.getByRole('group', {name: '線の色', exact: true}).getByRole('button');
    await colors.first().waitFor();
    assert.equal(await colors.count(), 21); // 茶色の濃さちがい4色（2026-12-06）と、さらに5色（2026-12-08）
    {
      // 「自由な色」もスマホの幅におさまる
      const r = await d2.getByRole('group', {name: '線の色', exact: true}).getByLabel('線の色 自由な色', {exact: true}).boundingBox();
      assert.ok(r && r.x >= 0 && r.x + r.width <= vp.width, `自由な色が画面からはみ出す ${JSON.stringify(r)}`);
    }
    for (const b of await colors.all()) {
      const r = await b.boundingBox();
      assert.ok(r.x >= 0 && r.x + r.width <= vp.width, `色が画面からはみ出す ${JSON.stringify(r)}`);
    }
    await p2.screenshot({path: path.join(outDir, `mark-05c-${name}-colors.png`), clip: {x: 0, y: 0, width: vp.width, height: 420}});
    await d2.getByRole('button', {name: '線の色 赤', exact: true}).tap();
    await d2.getByRole('group', {name: '線の色', exact: true}).waitFor({state: 'hidden', timeout: 5000}); // 選ぶと閉じる（パソコン用の欄は隠れている）
    await p2.waitForFunction(() => document.querySelector('[role="dialog"] [data-photo-stage] [data-mark] line')?.getAttribute('stroke') === '#FF0000', null, {timeout: 5000});
    await d2.getByRole('button', {name: '線の太さを選ぶ'}).tap();
    const widths = d2.getByRole('group', {name: '線の太さ', exact: true}).getByRole('button');
    await widths.first().waitFor();
    for (const b of await widths.all()) {
      const r = await b.boundingBox();
      assert.ok(r.x >= 0 && r.x + r.width <= vp.width, `太さが画面からはみ出す ${JSON.stringify(r)}`);
    }
    await p2.screenshot({path: path.join(outDir, `mark-05d-${name}-widths.png`), clip: {x: 0, y: 0, width: vp.width, height: 420}});
    await d2.getByRole('button', {name: '線の太さ 6 pt'}).tap();
    await p2.waitForFunction(() => Number(document.querySelector('[role="dialog"] [data-photo-stage] [data-mark] line')?.getAttribute('stroke-width')) > 7, null, {timeout: 5000});
    assert.equal((await d2.getByRole('button', {name: '線の太さを選ぶ'}).innerText()).replace(/\s|▼/g, ''), '6');
    assert.ok(arrow);
  }
  // 上の「戻る」「進む」：文字が見えて、画面に入る。閉じるとかさならない
  const close = await d2.getByRole('button', {name: '閉じる', exact: true}).boundingBox();
  for (const label of ['戻る', '進む']) {
    const b = d2.getByRole('button', {name: label, exact: true});
    assert.equal((await b.innerText()).trim(), label, `${name} ${label}の文字`);
    const r = await b.boundingBox();
    assert.ok(r.x >= 0 && r.x + r.width <= close.x && r.width >= 44 && r.height >= 44, `${name} ${label} ${JSON.stringify(r)} 閉じる ${JSON.stringify(close)}`);
  }
  // 指の消しゴムで矢印を消す → 戻るで戻る
  // tap() は押した結果（click）を待たないので、消しゴムに替わるのを待ってから描く。指で描いたすぐあとの tap は取りこぼすことがあるので間をあける（下の「戻る」と同じ）
  await p2.waitForTimeout(800);
  await d2.getByRole('button', {name: /^消しゴム/}).tap();
  await d2.locator('button[aria-pressed="true"][aria-label^="消しゴム"]').waitFor();
  await touchAt('touchStart', pt(0.3, 0.6));
  for (let i = 1; i <= 6; i++) await touchAt('touchMove', pt(0.3 + (0.15 * i) / 6, 0.6 + (0.1 * i) / 6));
  await touchAt('touchEnd', pt(0.45, 0.7));
  assert.equal(await d2.locator('[data-photo-stage] [data-mark]').count(), 0, `${name} 指の消しゴム`);
  assert.equal(await d2.locator('[data-eraser]').count(), 0, `${name} 指を離したら消しゴムの丸は消える`);
  // 消したすぐあと（0.3秒ほど）に押すと、テストのブラウザは2回たたいたと見て押した結果（click）を出さないことがある。人が押すくらいの間をあける
  await p2.waitForTimeout(800);
  await d2.getByRole('button', {name: '戻る', exact: true}).tap();
  await p2.waitForFunction(() => document.querySelectorAll('[role="dialog"] [data-photo-stage] [data-mark]').length === 1, null, {timeout: 5000}); // 戻る
  await p2.screenshot({path: path.join(outDir, `mark-05b-${name}-top.png`), clip: {x: 0, y: 0, width: vp.width, height: 330}});
  // 頂点の編集を指で：四角を描く → 「頂点の編集」→ 角を指でずらす → 「✓ 頂点の編集を終える」
  {
    const tapAt = async (fx, fy) => {
      await touchAt('touchStart', pt(fx, fy));
      await touchAt('touchEnd', pt(fx, fy));
      await p2.waitForTimeout(400);
    };
    await p2.waitForTimeout(800);
    await d2.getByRole('button', {name: /^四角（角を4つ/}).tap();
    await d2.locator('button[aria-pressed="true"][aria-label^="四角（角を4つ"]').waitFor();
    for (const [fx, fy] of [
      [0.55, 0.15],
      [0.8, 0.12],
      [0.82, 0.35],
      [0.57, 0.38],
    ])
      await tapAt(fx, fy);
    assert.equal(await d2.locator('[data-photo-stage] [data-mark]').count(), 2, `${name} 指で四角`);
    await d2.locator('[data-points-start]').tap(); // 選んだら下のまん中の「頂点の編集」
    const edit = d2.locator('[data-vertex-edit]');
    await edit.waitFor();
    const v0 = await edit.locator('[data-vertex="2"]').boundingBox();
    const from = {x: v0.x + v0.width / 2, y: v0.y + v0.height / 2};
    await touchAt('touchStart', from);
    for (let i = 1; i <= 6; i++) await touchAt('touchMove', {x: from.x + (30 * i) / 6, y: from.y + (24 * i) / 6});
    await touchAt('touchEnd', {x: from.x + 30, y: from.y + 24});
    const v1 = await edit.locator('[data-vertex="2"]').boundingBox();
    assert.ok(Math.abs(v1.x - v0.x - 30) < 2 && Math.abs(v1.y - v0.y - 24) < 2, `${name} 指で角を動かす ${JSON.stringify(v0)} → ${JSON.stringify(v1)}`);
    for (const loc of [d2.getByRole('button', {name: '✓ 頂点の編集を終える'}), d2.locator('[data-points-help]')]) {
      const bar = await loc.boundingBox();
      assert.ok(bar.x >= 0 && bar.x + bar.width <= vp.width, `${name} 頂点の編集の帯が画面に入る ${JSON.stringify(bar)}`);
    }
    await p2.screenshot({path: path.join(outDir, `mark-05e-${name}-points.png`)});
    await p2.waitForTimeout(800);
    await d2.getByRole('button', {name: '✓ 頂点の編集を終える'}).tap();
    await edit.waitFor({state: 'detached', timeout: 5000});
    // 指で × を押して四角を消す（矢印は残る）
    await p2.waitForTimeout(800);
    await p2.screenshot({path: path.join(outDir, `mark-05f-${name}-delete.png`)});
    await d2.getByRole('button', {name: '選んだ図形を削除'}).tap();
    await p2.waitForFunction(() => document.querySelectorAll('[role="dialog"] [data-photo-stage] [data-mark]').length === 1, null, {timeout: 5000});
    // 指で折れ線：1つ目を押しただけで点の印が出る・2つ目で 1・2 → はじめの点を押して閉じる（4つ目のあと）→ 戻る
    await p2.waitForTimeout(800);
    await d2.getByRole('button', {name: /^折れ線/}).tap();
    await d2.locator('button[aria-pressed="true"][aria-label^="折れ線"]').waitFor();
    await tapAt(0.55, 0.15);
    assert.equal(await d2.locator('[data-poly-point]').count(), 1, `${name} 1つ目の点の印`);
    for (const [fx, fy] of [
      [0.8, 0.15],
      [0.8, 0.35],
      [0.55, 0.35],
    ])
      await tapAt(fx, fy);
    assert.equal(await d2.locator('[data-poly-point]').count(), 4, `${name} 4つの点の印`);
    // 指で「戻る」：④を戻す → 「進む」で戻す
    await p2.waitForTimeout(800);
    await d2.getByRole('button', {name: '戻る', exact: true}).tap();
    await p2.waitForFunction(() => document.querySelectorAll('[data-poly-point]').length === 3, null, {timeout: 5000});
    await p2.waitForTimeout(800);
    await d2.getByRole('button', {name: '進む', exact: true}).tap();
    await p2.waitForFunction(() => document.querySelectorAll('[data-poly-point]').length === 4, null, {timeout: 5000});
    await p2.screenshot({path: path.join(outDir, `mark-05g-${name}-poly-points.png`)});
    await tapAt(0.56, 0.16); // はじめの点の近く
    await p2.waitForFunction(() => document.querySelectorAll('[role="dialog"] [data-photo-stage] [data-mark]').length === 2, null, {timeout: 5000});
    assert.equal(await d2.locator('[data-poly-points]').count(), 0, `${name} 閉じたら印は消える`);
    // 折れ線は続けて引ける（道具はそのまま。2026-12-02）ので、「選択」にしてから四角の角を押して選ぶ（このあとの動かす確かめのため）
    await p2.waitForTimeout(800);
    await d2.getByRole('button', {name: '選択', exact: true}).tap();
    await p2.waitForTimeout(800);
    await tapAt(0.55, 0.15);
    await d2.getByRole('group', {name: '少しずつ動かす'}).waitFor();
    // 少しずつ動かす ◀ ▲ ▼ ▶（スマホ・iPad だけ）：1回押すと画面の1画素ぶん（紙の1画素より小さくはしない）・押したままだと続けて動く・戻る1回で戻る
    {
      const bar = d2.getByRole('group', {name: '少しずつ動かす'});
      await bar.waitFor();
      const ptsOf = async () => (await d2.locator('[data-photo-stage] [data-mark]').nth(1).locator('polyline').first().getAttribute('points')).trim().split(/\s+/).map((q) => q.split(',').map(Number));
      const kk = await d2.locator('[data-photo-stage]').evaluate((el) => el.getBoundingClientRect().width / Number(el.querySelector('[data-mark] svg').getAttribute('viewBox').split(' ')[2]));
      const step = Math.max(1, 1 / kk);
      // 指でゆっくり 6画素ずらす：遊びの 4画素を引いた 2画素だけ動く（前は 4画素まで動かず、そこで 4画素とんだ）→ 戻る
      {
        const before = await ptsOf();
        const st = await d2.locator('[data-photo-stage]').boundingBox();
        const cx = st.x + ((before[0][0] + before[2][0]) / 2) * kk;
        const cy = st.y + ((before[0][1] + before[2][1]) / 2) * kk; // 四角の中（つまみから離れた所）
        await p2.waitForTimeout(800);
        await touchAt('touchStart', {x: cx, y: cy});
        for (let i = 1; i <= 6; i++) await touchAt('touchMove', {x: cx + i, y: cy});
        await touchAt('touchEnd', {x: cx + 6, y: cy});
        await p2.waitForTimeout(300);
        const after = await ptsOf();
        assert.ok(Math.abs((after[0][0] - before[0][0]) * kk - 2) < 0.3 && after[0][1] === before[0][1], `${name} 指で少しだけ動かす ${before[0]} → ${after[0]}`);
        await p2.waitForTimeout(800);
        await d2.getByRole('button', {name: '戻る', exact: true}).tap();
        await p2.waitForTimeout(300);
        assert.deepEqual(await ptsOf(), before);
      }
      const q0 = await ptsOf();
      await p2.waitForTimeout(800);
      await bar.getByRole('button', {name: '右へ少し動かす'}).tap();
      await p2.waitForTimeout(300);
      const q1 = await ptsOf();
      assert.ok(Math.abs(q1[0][0] - q0[0][0] - step) < 0.01 && q1[0][1] === q0[0][1], `${name} ▶ で少し ${q0[0]} → ${q1[0]}（${step}）`);
      const down = await bar.getByRole('button', {name: '下へ少し動かす'}).boundingBox();
      const c = {x: down.x + down.width / 2, y: down.y + down.height / 2};
      await touchAt('touchStart', c);
      await p2.waitForTimeout(1000);
      await touchAt('touchEnd', c);
      await p2.waitForTimeout(300);
      const q2 = await ptsOf();
      assert.ok(q2[0][1] - q1[0][1] >= 5 * step - 0.01, `${name} ▼ を押したままで続けて ${q1[0]} → ${q2[0]}`);
      for (let i = 0; i < 2; i++) {
        await p2.waitForTimeout(800);
        await d2.getByRole('button', {name: '戻る', exact: true}).tap();
      }
      await p2.waitForTimeout(300);
      assert.deepEqual(await ptsOf(), q0, `${name} 戻る2回で元の所`);
    }
    // 直線（矢印）の端をつまんで ▶：その端だけ少し動く → 戻る
    {
      const a = d2.locator('[data-photo-stage] [data-mark]').nth(0).locator('line').first();
      const num = async () => Object.fromEntries(await Promise.all(['x1', 'y1', 'x2', 'y2'].map(async (key) => [key, Number(await a.getAttribute(key))])));
      const kk = await d2.locator('[data-photo-stage]').evaluate((el) => el.getBoundingClientRect().width / Number(el.querySelector('[data-mark] svg').getAttribute('viewBox').split(' ')[2]));
      const st = await d2.locator('[data-photo-stage]').boundingBox();
      const a0 = await num();
      const scr = (x, y) => ({x: st.x + x * kk, y: st.y + y * kk});
      const tapPt = async (q) => {
        await touchAt('touchStart', q);
        await touchAt('touchEnd', q);
        await p2.waitForTimeout(400);
      };
      await p2.waitForTimeout(800);
      await tapPt(scr((a0.x1 + a0.x2) / 2, (a0.y1 + a0.y2) / 2)); // 線を選ぶ
      await tapPt(scr(a0.x1, a0.y1)); // はじめの端をつまむ
      assert.equal(await d2.locator('[data-end-pick]').count(), 1, `${name} 端をつまむ`);
      await d2.getByRole('button', {name: '右へ少し動かす'}).tap();
      await p2.waitForTimeout(300);
      const a1 = await num();
      assert.ok(Math.abs(a1.x1 - a0.x1 - Math.max(1, 1 / kk)) < 0.01 && a1.y1 === a0.y1 && Math.abs(a1.x2 - a0.x2) < 0.2 && Math.abs(a1.y2 - a0.y2) < 0.2, `${name} ▶ でつまんだ端だけ（矢印の先の線は向きで少しだけ変わる） ${JSON.stringify(a0)} → ${JSON.stringify(a1)}`);
      await p2.screenshot({path: path.join(outDir, `mark-05h-${name}-end-pick.png`)});
      await p2.waitForTimeout(800);
      await d2.getByRole('button', {name: '戻る', exact: true}).tap();
      await p2.waitForTimeout(300);
      assert.deepEqual(await num(), a0);
    }
    // 直線（縦手すり1本など）も「頂点の編集」：両端に■・■を押して選ぶまで ◀▲▼▶ は押せない・選んだ端だけ ▶・矢印キーで少しずつ・頂点を削除はない → 終える → 戻る
    // （ユーザーの指示「縦手すり一本の場合でも、頂点の編集を押すこと、片側の頂点の場所を微調節できるようにする」2026-11-10）
    {
      const a = d2.locator('[data-photo-stage] [data-mark]').nth(0).locator('line').first();
      const num = async () => Object.fromEntries(await Promise.all(['x1', 'y1', 'x2', 'y2'].map(async (key) => [key, Number(await a.getAttribute(key))])));
      const kk = await d2.locator('[data-photo-stage]').evaluate((el) => el.getBoundingClientRect().width / Number(el.querySelector('[data-mark] svg').getAttribute('viewBox').split(' ')[2]));
      const st = await d2.locator('[data-photo-stage]').boundingBox();
      const a0 = await num();
      const scr = (x, y) => ({x: st.x + x * kk, y: st.y + y * kk});
      await p2.waitForTimeout(800);
      await touchAt('touchStart', scr((a0.x1 + a0.x2) / 2, (a0.y1 + a0.y2) / 2));
      await touchAt('touchEnd', scr((a0.x1 + a0.x2) / 2, (a0.y1 + a0.y2) / 2));
      await p2.waitForTimeout(800);
      await d2.locator('[data-points-start]').tap(); // 線を選んでも下のまん中に「頂点の編集」
      const edit = d2.locator('[data-vertex-edit]');
      await edit.waitFor();
      assert.equal(await edit.getAttribute('data-points'), '2', `${name} 直線の頂点は両端の2つ`);
      assert.match(await d2.locator('[data-points-help]').innerText(), /■を押して選ぶ/);
      assert.equal(await d2.getByRole('button', {name: '頂点を削除'}).count(), 0, `${name} 直線は頂点を消さない`);
      const pad = d2.getByRole('group', {name: '少しずつ動かす'});
      assert.equal(await pad.getByRole('button', {name: '右へ少し動かす'}).isDisabled(), true, `${name} ■を選ぶまでは押せない`);
      // 終わりの端（2つ目の■）を押して選ぶ
      const v1 = await edit.locator('[data-vertex="1"]').boundingBox();
      const vc = {x: v1.x + v1.width / 2, y: v1.y + v1.height / 2};
      await touchAt('touchStart', vc);
      await touchAt('touchEnd', vc);
      await p2.waitForTimeout(400);
      assert.equal(await edit.locator('[data-vertex="1"]').getAttribute('fill'), 'white', `${name} 選んだ端は白い■`);
      await p2.waitForTimeout(800);
      await pad.getByRole('button', {name: '下へ少し動かす'}).tap();
      await p2.waitForTimeout(300);
      const a1 = await num();
      const stp = Math.max(1, 1 / kk);
      assert.ok(Math.abs(a1.y2 - a0.y2 - stp) < 0.2 && Math.abs(a1.x2 - a0.x2) < 0.2 && Math.abs(a1.x1 - a0.x1) < 0.2 && Math.abs(a1.y1 - a0.y1) < 0.2, `${name} ▼ で選んだ端だけ ${JSON.stringify(a0)} → ${JSON.stringify(a1)}`);
      await p2.keyboard.press('ArrowLeft'); // 矢印キーでも（キーボードをつないだ iPad・パソコン）
      await p2.waitForTimeout(300);
      const a2 = await num();
      assert.ok(a2.x2 < a1.x2 && Math.abs(a2.x1 - a1.x1) < 0.2, `${name} ← で選んだ端だけ ${JSON.stringify(a1)} → ${JSON.stringify(a2)}`);
      assert.equal(await edit.count(), 1, `${name} 動かしても頂点の編集のまま`);
      await p2.screenshot({path: path.join(outDir, `mark-05i-${name}-line-points.png`)});
      await p2.waitForTimeout(800);
      await d2.getByRole('button', {name: '✓ 頂点の編集を終える'}).tap();
      await edit.waitFor({state: 'detached', timeout: 5000});
      for (let i = 0; i < 2; i++) {
        await p2.waitForTimeout(800);
        await d2.getByRole('button', {name: '戻る', exact: true}).tap();
      }
      await p2.waitForTimeout(300);
      assert.deepEqual(await num(), a0, `${name} 戻る2回で元の線`);
    }
  }
  await c2.close();
}
log('スマホ（390px）・iPad：指で描ける・横にはみ出さない OK');

await browser.close();
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('OK');
