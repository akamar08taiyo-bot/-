// 請求書の一覧（☑ したものだけ請求書へ・次月へ）と「📈 売上見込みを確認する」を確かめる
// （ユーザーの指示「請求書を作成する一覧については、シンプルにする。〇〇様邸、（開いてから詳細）☑︎ボックスを作成して、チェックしたものだけ、請求書にのせるようにする」
// 「請求書を作成するの横に、売上見込みを確認するとつくる。開くと住宅改修と特定福祉用具を別々に、その次の売上を集計、確認できるようにする。（税抜、税込）当然印刷も。
// ☑︎して次月に回せるようにもする」2026-10-25）：
//   請求書：〇〇様邸と ☑ だけ・☐ にすると合計と印刷から外れる・☑ で戻る・「次月へ」で次の月の請求書へ
//   売上見込み：住宅改修（見積書のある様邸）と特定福祉用具（特定福祉用具のアプリが書くまとめ。見えない枠で開いて新しくする）を別々に・税抜・税込の合計・
//   ☑ して次月に回す（請求する月・特定福祉用具のデータは変えない）・印刷・受注残・進捗管理へのリンク・スマホの幅
// usage: node e2e-sales.mjs <サイトのURL> <出力フォルダ>
//   サイトは太陽ポータルと同じ形（<サイト>/jutaku-mitsumori/index.html・<サイト>/sasaoka/index.html・<サイト>/tokutei/index.html）
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import path from 'node:path';
import {readFileSync} from 'node:fs';
import {strFromU8, unzipSync} from 'fflate';
import {navItem, oldList} from './more.mjs';

const [site, outDir] = process.argv.slice(2);
const log = (...a) => console.log('•', ...a);
const browser = await chromium.launch({ignoreDefaultArgs: ['--hide-scrollbars'], env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}}); // 日本語のファイル名で保存されるように（e2e-settings と同じ）
const errors = [];
const watch = (p, name) => {
  p.on('pageerror', (e) => errors.push(`${name} pageerror: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && errors.push(`${name} console: ${m.text()}`));
  p.on('dialog', (d) => d.accept());
};
const now = new Date();
const ym = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const month = ym(now);
const nextMonth = ym(new Date(now.getFullYear(), now.getMonth() + 1, 1));
const yenOf = (t) => Number(t.replace(/[^\d]/g, ''));

// 見本の様邸（名前・番号は見本だけ）。見本一・見本二は請求書に入れる、見本三は見積書はあるが請求書に入れない（☐）
const job = (id, customer, i, shikiri) => ({
  id,
  month,
  customer,
  suffix: '様邸',
  staff: '',
  date: '',
  estDate: `${month}-0${i}`,
  address: '',
  note: '',
  insuredNo: '0000000000',
  insurer: 'yukuhashi',
  form: 'yukuhashi',
  overhead: null,
  overheadTarget: null,
  shikiri,
  places: [
    {
      id: `${id}-p`,
      name: '玄関',
      kind: 1,
      photo: 0,
      rows: [{id: `${id}-r`, kind: 'material', refId: null, name: '見本の手すり', code: 'S-0000', maker: '見本', unit: '本', price: 1000 * i, qty: 1, listPrice: 2000 * i}],
    },
  ],
  createdAt: i,
  updatedAt: i,
});
// 見本四：改修の箇所（浴室）だけ入れてあり、見積もりはまだ（売上見込みに「見積もり待ち」で出る。合計には入れない。ユーザーの指示 2026-12-09）
const WAITING = {...job('j4', '見本四', 4, false), places: [{id: 'j4-p', name: '浴室', kind: 1, photo: 0, rows: []}]};
// 見本五・見本六：特定福祉用具の人（住宅改修の見積もり待ちに出さない。ユーザーの指示「携帯でみたときに、特定福祉用具購入の利用者まで見積もり待ちになっている。」2026-12-09）。
// 見本五は特定福祉用具の申請書を取り込んだだけ（🛁 のタブをまだ開いていない＝特定福祉用具の案件がない）。見本六は特定福祉用具の案件はあるが商品がまだ（まとめの linked だけ）
const TOKU_IMPORT = {
  ...job('j5', '見本五', 5, false),
  places: [],
  shinsei: {kana: 'ミホンゴ', care: '要介護1'},
  imported: [{kind: 'tokutei', file: '見本五.xlsx', hash: 'h5', total: null, tax: null, rows: false, at: 5}],
  tokuteiImport: {items: [{category: '入浴補助用具', name: '見本のいす', code: '', maker: '', amount: 1000, taxIn: true}], key: 'h5'},
};
const TOKU_LINKED = {...job('j6', '見本六', 6, false), places: [], shinsei: {kana: 'ミホンロク', care: '要支援2'}};
const JOBS = [job('j1', '見本一', 1, true), job('j2', '見本二', 2, true), job('j3', '見本三', 3, false), WAITING, TOKU_IMPORT, TOKU_LINKED];
// 特定福祉用具のアプリの案件（見本）：定価 10,000円の2割引き×1（税抜 8,000円・税込 8,800円）。納品日がこの月
const SALE = {
  id: 's-mihon',
  customer: '見本 花子',
  staff: '久保 匠史',
  insurer: 'yukuhashi',
  burdenRatio: 1,
  payMethod: '受領委任払い',
  status: '納品',
  deliveryDate: `${month}-05`,
  items: [{id: 'i1', productId: null, name: '見本のシャワーチェア', maker: '見本', code: 'M-0000', tais: '', category: '入浴補助用具', sub: '', unit: '台', supplier: '', taxType: '10%', listPrice: 10000, cost: 0, qty: 1, discountRate: 20, unitPrice: null, reason: ''}],
  createdAt: 1,
  updatedAt: 1,
};
// 見本六の特定福祉用具の案件（様邸から開いた。商品はまだ）
const SALE_LINKED = {...SALE, id: 's-roku', customer: '見本六', jutakuJob: 'j6', status: '見積', deliveryDate: '', items: []};
const seed = (page) =>
  page.evaluate(
    ({jobs, sales}) =>
      Promise.all(
        [
          ['taiyo-sasaoka-shikiri', 'jobs', jobs],
          ['taiyo-tokutei', 'sales', sales],
        ].map(
          ([db, key, value]) =>
            new Promise((resolve) => {
              const req = indexedDB.open(db, 1);
              req.onupgradeneeded = () => req.result.createObjectStore('kv');
              req.onsuccess = () => {
                const tx = req.result.transaction('kv', 'readwrite');
                tx.objectStore('kv').put(value, key);
                tx.objectStore('kv').put('seed-' + Date.now(), 'stamp:' + key);
                tx.oncomplete = () => {
                  req.result.close();
                  resolve(null);
                };
              };
            }),
        ),
      ),
    {jobs: JOBS, sales: [SALE, SALE_LINKED]},
  );
const noOverflow = async (page, what) => {
  const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  assert.ok(sw <= cw, `${what}：横にはみ出している（${sw} > ${cw}）`);
};

const ctx = await browser.newContext({viewport: {width: 1366, height: 900}, locale: 'ja-JP'});
await ctx.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
// 本番の通信はしない（同じサイトの中だけ）
await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
const page = await ctx.newPage();
watch(page, '請求書');
await page.goto(`${site}/sasaoka/index.html`);
await page.getByRole('navigation').waitFor();
await seed(page);
await page.reload();
const nav = page.getByRole('navigation');
const main = page.locator('main');
const nameCell = (name) => page.getByRole('cell', {name, exact: true});
const box = (name) => page.getByRole('checkbox', {name: `${name}を請求書に入れる`});
const footer = () => main.getByText(/^ご請求金額（税込）/).innerText();
const checkedCount = () => main.locator('tbody input[type=checkbox]:checked').count();

// ---------------- 請求書の一覧：〇〇様邸と ☑ だけ（☐ の見本三も出す）
await nameCell('見本一様邸').waitFor();
const heads = (await main.locator('thead th').allInnerTexts()).map((t) => t.trim());
assert.deepEqual(heads, ['請求書', 'No.', 'お客様名', '金額（税抜）', '']);
assert.equal(await main.locator('tbody tr').count(), 3);
assert.equal(await box('見本一様邸').isChecked(), true);
assert.equal(await box('見本二様邸').isChecked(), true);
assert.equal(await box('見本三様邸').isChecked(), false);
const f1 = await footer();
assert.equal(await checkedCount(), 2);
// 一覧の下はご請求金額だけ（件数・税抜合計・消費税と説明は出さない。ユーザーの指示「上記の説明の部分は不要になります」2026-10-26）
assert.equal(await main.getByText(/請求書に入れる \d+件|税抜合計|消費税 [\d,]+円|すべての様邸の合計に消費税率|様邸ごとの消費税の合計/).count(), 0);
await page.screenshot({path: path.join(outDir, 'sales-01-invoice-list.png'), fullPage: true});

// ☐ にすると合計と印刷から外れる。☑ で戻る
const total = (t) => yenOf(/ご請求金額（税込） ([\d,]+)円/.exec(t)[1]);
await box('見本二様邸').uncheck();
await page.waitForFunction(() => document.querySelectorAll('main tbody input[type=checkbox]:checked').length === 1);
const f2 = await footer();
assert.ok(total(f2) < total(f1), `☐ にしても合計が減らない：${f1} → ${f2}`);
await box('見本三様邸').check();
await page.waitForFunction(() => document.querySelectorAll('main tbody input[type=checkbox]:checked').length === 2);
await page.getByRole('button', {name: '🖨 請求書を印刷'}).click();
const printed = await page.locator('.print-root').innerText();
assert.ok(printed.includes('見本一') && printed.includes('見本三') && !printed.includes('見本二'), '請求書の印刷に ☑ の様邸だけが出ていない');
await page.getByRole('button', {name: '✕ 閉じる'}).click();
await box('見本二様邸').check();
log('請求書の一覧：〇〇様邸と ☑・☐ で合計と印刷から外れる・☑ で戻るOK');

// 様邸の名前を押すと様邸の画面（詳細）
await nameCell('見本一様邸').click();
await page.getByRole('heading', {level: 1, name: '見本一様邸'}).waitFor();
await (await navItem(page, /請求書を確認する/)).click();
await nameCell('見本一様邸').waitFor();

// 「次月へ」→ 次の月の請求書に（☑ のまま）
await page.getByRole('button', {name: '見本一様邸を次月に回す'}).click();
await nameCell('見本一様邸').waitFor({state: 'detached'});
await page.getByRole('button', {name: '次の月'}).click();
await nameCell('見本一様邸').waitFor();
assert.equal(await box('見本一様邸').isChecked(), true);
await page.getByRole('button', {name: '前の月'}).click();
await nameCell('見本二様邸').waitFor();
log('「次月へ」で次の月の請求書へOK');

// ---------------- 売上見込み：住宅改修と特定福祉用具を別々に
await (await navItem(page, '📈 売上見込みを確認する')).click();
const jutaku = page.getByRole('region', {name: '住宅改修', exact: true});
const tokutei = page.getByRole('region', {name: '特定福祉用具', exact: true});
await jutaku.getByRole('button', {name: /見本二様邸/}).waitFor();
// 特定福祉用具のまとめは、見えない枠で開いた特定福祉用具のアプリが書く（storage のできごとで読み直す）
await tokutei.getByRole('button', {name: /見本 花子様/}).waitFor({timeout: 20000});
const names = (region) => region.locator('li > button').evaluateAll((els) => els.map((e) => e.firstChild?.textContent?.trim() ?? '')); // 名前（うしろの状態・担当を除く）
assert.deepEqual(await names(jutaku), [...['見本三様邸', '見本二様邸'].sort((a, b) => a.localeCompare(b, 'ja')), '見本四様邸']); // 見本一は次の月に回した。見積もり待ち（見本四）は下
const waitingRow = jutaku.locator('li', {hasText: '見本四様邸'});
assert.match(await waitingRow.innerText(), /見積もり待ち/);
assert.match(await waitingRow.innerText(), /金額はまだありません/);
assert.doesNotMatch(await waitingRow.innerText(), /税込/);
assert.match(await jutaku.innerText(), /見積もり待ち 1件（合計に入れていません）/);
// 特定福祉用具の人（見本五・見本六）は住宅改修の見積もり待ちに出ない（上の名前の並びにもない）。商品のない案件は特定福祉用具にも出さない
assert.equal(await page.getByText(/見本[五六]/).count(), 0);
assert.match(await page.evaluate(() => localStorage.getItem('taiyo-tokutei-sales-v1')), /"linked":\[[^\]]*"j6"/);
// 両方ある人の印：この見本には同じ人がいないので出ない（出るほうは単体テスト salesPlan.test.ts）
assert.equal(await page.getByText('特福有', {exact: true}).count() + (await page.getByText('住改有', {exact: true}).count()), 0);
// 住宅改修の行には、見積書の一覧と同じボタン（印刷・Excel・複製・削除。ユーザーの指示「売上見込みを確認するのなかに、これをいれる」2026-12-09）。
// 特定福祉用具の行にも同じボタン（ユーザーの指示「特定福祉用具も同様につくる」2026-12-11。下で確かめる）
const ops = jutaku.getByRole('group', {name: '見本二様邸の操作'});
assert.deepEqual((await ops.getByRole('button').allInnerTexts()).map((t) => t.trim()), ['🖨 印刷', '📗 Excel保存', '複製', '削除']);
{
  const tOps = tokutei.getByRole('group', {name: '見本 花子様の操作'});
  assert.deepEqual((await tOps.getByRole('button').allInnerTexts()).map((t) => t.trim()), ['🖨 印刷', '📗 Excel保存', '複製', '削除']);
  // ボタンは住宅改修の行と同じ右の端にそろう
  const right = async (g) => (await g.boundingBox()).x + (await g.boundingBox()).width;
  assert.ok(Math.abs((await right(tOps)) - (await right(ops))) < 2, '特定福祉用具の行のボタンが住宅改修の行のボタンとそろっていない');
  await page.screenshot({path: path.join(outDir, 'sales-02e-tokutei-buttons.png')});
  // 🖨 印刷：特定福祉用具の見積書の印刷の画面（特定福祉用具のアプリ）を画面いっぱいに重ねる。中の「閉じる」・Esc で売上見込みに戻る
  const printFrame = page.frameLocator('iframe[title="特定福祉用具の見積書の印刷"]');
  await tOps.getByRole('button', {name: '🖨 印刷'}).click();
  await printFrame.getByLabel('見積書の印刷', {exact: true}).waitFor({timeout: 20000});
  await printFrame.getByRole('button', {name: '🖨 印刷する'}).waitFor();
  assert.match(await printFrame.locator('.print-root').innerText(), /見本のシャワーチェア/);
  await page.screenshot({path: path.join(outDir, 'sales-02f-tokutei-print.png')});
  await printFrame.getByRole('button', {name: '閉じる', exact: true}).click();
  await page.locator('iframe[title="特定福祉用具の見積書の印刷"]').waitFor({state: 'detached'});
  await tOps.getByRole('button', {name: '🖨 印刷'}).click();
  await printFrame.getByLabel('見積書の印刷', {exact: true}).waitFor({timeout: 20000});
  await page.keyboard.press('Escape');
  await page.locator('iframe[title="特定福祉用具の見積書の印刷"]').waitFor({state: 'detached'});
  // 📗 Excel保存：特定福祉用具の販売見積書の Excel（特定福祉用具のアプリが作ったもの）を保存
  const [tdl] = await Promise.all([page.waitForEvent('download'), tOps.getByRole('button', {name: '📗 Excel保存'}).click()]);
  assert.match(tdl.suggestedFilename(), /見本.*\.xlsx$/);
  const tbook = unzipSync(new Uint8Array(readFileSync(await tdl.path())));
  assert.ok(Object.values(tbook).some((b) => strFromU8(b).includes('見本のシャワーチェア')), 'Excel に商品名がない');
  await page.getByText(`Excel ファイル「${tdl.suggestedFilename()}」を保存しました（ダウンロードのフォルダに入ります）`).first().waitFor();
  // 複製 → 写し（状態は見積・売上の月は今月）が一覧に足される（開かない）。写しを削除（確かめの窓は受ける）で元どおり
  await tOps.getByRole('button', {name: '複製'}).click();
  await page.getByText('複製しました', {exact: true}).first().waitFor();
  const copyRow = tokutei.locator('li', {hasText: '見積'});
  await copyRow.waitFor({timeout: 10000});
  assert.equal(await tokutei.locator('li').count(), 2);
  assert.match(await copyRow.innerText(), /税込 8,800円/);
  await copyRow.getByRole('button', {name: '削除'}).click();
  await copyRow.waitFor({state: 'detached', timeout: 10000});
  assert.equal(await tokutei.locator('li').count(), 1);
  assert.match(await tokutei.locator('li').innerText(), /納品/); // もとの案件は残る
  log('特定福祉用具の行のボタン（印刷・Excel・複製・削除）OK');
}
// 🖨 印刷：その様邸の見積書の印刷の画面
await ops.getByRole('button', {name: '🖨 印刷'}).click();
await page.getByRole('button', {name: '✕ 閉じる'}).waitFor();
assert.ok((await page.locator('body').innerText()).includes('見本二'));
await page.getByRole('button', {name: '✕ 閉じる'}).click();
// 📗 Excel：見積書の Excel を保存
const [dl] = await Promise.all([page.waitForEvent('download'), ops.getByRole('button', {name: '📗 Excel保存'}).click()]);
assert.ok(dl);
await page.getByText(/Excel ファイル「.*見本二.*\.xlsx」を保存しました/).first().waitFor();
// 複製 → 複製した様邸（〇〇（コピー）様邸）が開く。売上見込みに戻ると行が増えている → 削除（ゴミ箱へ）で元どおり
await ops.getByRole('button', {name: '複製'}).click();
await (await navItem(page, '📈 売上見込みを確認する')).click();
await jutaku.getByRole('button', {name: /見本二（コピー）様邸/}).first().waitFor();
await jutaku.getByRole('group', {name: '見本二（コピー）様邸の操作'}).getByRole('button', {name: '削除'}).click();
await jutaku.getByRole('button', {name: /見本二（コピー）様邸/}).first().waitFor({state: 'detached'});
// 金額は名前のすぐ右（ユーザーの指示「金額を左にずらす」2026-12-09）：画面のまん中より左から始まり、1行（折り返さない）
for (const b of await jutaku.locator('li > span.whitespace-nowrap').evaluateAll((els) => els.map((e) => ({x: e.getBoundingClientRect().left, h: e.getBoundingClientRect().height})))) assert.ok(b.x < 683 && b.h < 32, JSON.stringify(b));
// iPad の横（1000px ほど）でも、名前・金額・ボタンが1行に入る（行の高さで確かめる）
await page.setViewportSize({width: 1000, height: 800});
await page.waitForTimeout(200);
for (const h of await jutaku.locator('li').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) assert.ok(h < 60, `iPad の幅で行が折り返している（高さ ${h}）`);
await noOverflow(page, 'iPad の幅の売上見込み');
await page.screenshot({path: path.join(outDir, 'sales-02c-plan-1000.png')});
// 仕入金額を入れて利益率が出ている行も、iPad の幅で1行
await page.getByRole('textbox', {name: '見本二様邸の仕入金額'}).fill('100');
await page.getByRole('textbox', {name: '見本二様邸の仕入金額'}).press('Enter');
await page.getByLabel('見本二様邸の利益率').waitFor();
for (const h of await jutaku.locator('li').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) assert.ok(h < 72, `iPad の幅で、利益率のある行が折り返している（高さ ${h}）`); // 利益率は欄の下に小さく出るので、その行だけ少し高い
await noOverflow(page, 'iPad の幅の売上見込み（利益率あり）');
await page.screenshot({path: path.join(outDir, 'sales-02d-plan-1000-cost.png')});
// タブレットの幅：上の段のボタンが縦に積まれず（前は右の列が細く縮んで大きな空白ができた）、行のボタン・欄の位置がそろい、仕入金額の末尾が切れない
// （ユーザーの指摘「タブレットでみたら行の空白がある。きっちり整列させる」2026-12-25）
for (const width of [820, 1000, 1024, 1080, 1112, 1180, 1194, 1280, 1366]) {
  await page.setViewportSize({width, height: 800});
  await page.waitForTimeout(150);
  const bar = await page.getByRole('group', {name: '売上見込みの印刷・Excel・受注残'}).evaluate((g) => {
    const box = (e) => e.getBoundingClientRect();
    const mid = (e) => box(e).top + box(e).height / 2;
    const [bar, main] = [g.parentElement, g.parentElement.children[0]];
    const kids = [...g.children];
    return {
      spread: Math.max(...kids.map(mid)) - Math.min(...kids.map(mid)),
      blank: box(bar).height - (box(g).top > box(main).top + 20 ? box(main).height + box(g).height + 8 : Math.max(box(main).height, box(g).height)),
      tall: Math.max(...kids.map((k) => box(k).height)),
      left: box(g).top > box(main).top + 20 ? box(g).left - box(main).left : 0,
    };
  });
  assert.ok(bar.spread < 2 && Math.abs(bar.blank) < 2 && bar.tall < 60 && Math.abs(bar.left) < 1, `上の段がそろっていない（${width}px） ${JSON.stringify(bar)}`);
  const cols = await jutaku.locator('li').evaluateAll((els) => els.filter((e) => e.querySelector('input[aria-label$="の仕入金額"]')).map((e) => [...e.querySelectorAll('label, input[aria-label$="の仕入金額"], [role=group]')].map((x) => Math.round(x.getBoundingClientRect().left))));
  for (const c of cols) assert.deepEqual(c, cols[0], `行の列がそろっていない（${width}px）`);
  if (width >= 1000) for (const h of await jutaku.locator('li').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) assert.ok(h < 72, `行が折り返している（${width}px・高さ ${h}）`);
  const cost = page.getByRole('textbox', {name: '見本三様邸の仕入金額'});
  const fit = await cost.evaluate((el, value) => {
    const css = getComputedStyle(el);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `16px ${css.fontFamily}`; // iPad は 16px
    return {text: ctx.measureText(value).width, room: el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)};
  }, width < 1100 || width >= 1360 ? '888,888' : '8,888,888');
  assert.ok(fit.text <= fit.room, `仕入金額の末尾が切れる（${width}px） ${JSON.stringify(fit)}`);
  // 100万円をこえても「円」が施工済の欄にかくれず、1行のまま（前はタブレットで「円」がかくれた）
  if (width >= 1024) {
    const big = await jutaku.getByRole('listitem').filter({hasText: '見本二様邸'}).evaluate((li) => {
      const copy = li.cloneNode(true);
      li.after(copy);
      const [ex, inc] = copy.querySelectorAll('span.whitespace-nowrap > span');
      ex.textContent = '税抜 1,086,400円';
      inc.textContent = '税込 1,195,040円';
      const out = {hidden: inc.getBoundingClientRect().right - copy.querySelector('label').getBoundingClientRect().left, h: copy.getBoundingClientRect().height};
      copy.remove();
      return out;
    });
    assert.ok(big.hidden <= 0 && big.h < 72, `100万円をこえる行（${width}px） ${JSON.stringify(big)}`);
  }
  await noOverflow(page, `${width}px の売上見込み`);
  if (width === 1024) await page.screenshot({path: path.join(outDir, 'sales-02e-plan-1024.png')});
}
log('タブレットの幅：上の段・行の列がそろう・仕入金額が切れない OK');
await page.getByRole('textbox', {name: '見本二様邸の仕入金額'}).fill('');
await page.getByRole('textbox', {name: '見本二様邸の仕入金額'}).press('Enter');
await page.getByLabel('見本二様邸の利益率').waitFor({state: 'detached'});
await page.setViewportSize({width: 1366, height: 900});
log('住宅改修の行のボタン（申請書・印刷・Excel・複製・削除）OK');
assert.deepEqual(await names(tokutei), ['見本 花子様']);
// 行に担当の名前は出さない（ユーザーの指示「ここの担当名は不要」2026-12-09）
assert.ok(!(await tokutei.locator('li').innerText()).includes('久保'));
assert.match(await tokutei.locator('li').innerText(), /納品/);
const tokuText = await tokutei.innerText();
assert.match(tokuText, /税抜 8,000円/);
assert.match(tokuText, /税込 8,800円/);
// 合計＝住宅改修＋特定福祉用具（税込・税抜とも）
const sums = page.getByRole('region', {name: '合計', exact: true});
const cards = await sums.locator(':scope > div').allInnerTexts();
const inc = cards.map((t) => yenOf(/税込 ([\d,]+)円/.exec(t)[1]));
const exc = cards.map((t) => yenOf(/税抜 ([\d,]+)円/.exec(t)[1]));
assert.equal(inc[2], inc[0] + inc[1]);
assert.equal(exc[2], exc[0] + exc[1]);
assert.equal(inc[1], 8800);
assert.match(cards[0], /住宅改修\s*2件/); // 見積もり待ちは件数に入れない
assert.match(cards[0], /ほかに見積もり待ち 1件/);
assert.match(cards[2], /合計\s*3件/);
// 住宅改修の行の金額を足すと住宅改修の合計
const rowInc = (await jutaku.locator('li').allInnerTexts()).filter((t) => /税込/.test(t)).map((t) => yenOf(/税込 ([\d,]+)円/.exec(t)[1]));
assert.equal(rowInc.reduce((a, b) => a + b, 0), inc[0]);
// 施工済・納品済のチェック欄 → 上の合計に 施工済／未施工・納品済／未納品 の件数と税込（ユーザーの指示 2026-12-09）
const jDone = page.locator('dl[aria-label="住宅改修の施工済"]');
const tDone = page.locator('dl[aria-label="特定福祉用具の納品済"]');
const flat = async (l) => (await l.innerText()).replace(/\s+/g, ' ');
assert.match(await flat(jDone), /施工済\s0件\s0円\s未施工\s2件/);
assert.match(await flat(tDone), new RegExp(`納品済 1件 ${(8800).toLocaleString('en-US')}円 未納品 0件 0円`)); // 状態が「納品」の案件は初めから納品済
await page.getByRole('checkbox', {name: '見本二様邸を施工済にする'}).check();
const two = yenOf(/税込 ([\d,]+)円/.exec(await jutaku.locator('li', {hasText: '見本二様邸'}).innerText())[1]);
assert.match(await flat(jDone), new RegExp(['施工済', '1件', `${two.toLocaleString('en-US')}円`, '未施工', '1件', `${(inc[0] - two).toLocaleString('en-US')}円`].join(' ')));
assert.equal(await jutaku.locator('li', {hasText: '見本四様邸'}).getByRole('checkbox', {name: /施工済/}).count(), 0); // 見積もり待ちにはない
// 仕入金額（住宅改修だけ・任意）：入れたときだけ、横に利益率（ユーザーの指示「住宅改修のみ、仕入金額を入力する欄をつくる（任意で）
// 仕入れ金額を入力したときのみ、仕入金額の横に利益率が表示されるようにする」2026-12-09）
{
  const li2 = jutaku.locator('li', {hasText: '見本二様邸'});
  const cost = page.getByRole('textbox', {name: '見本二様邸の仕入金額'});
  assert.equal(await cost.inputValue(), '');
  assert.equal(await page.getByLabel('見本二様邸の利益率').count(), 0); // 入れるまで利益率は出さない
  assert.equal(await jutaku.getByRole('textbox', {name: '見本四様邸の仕入金額'}).count(), 0); // 見積もり待ちにはない
  assert.equal(await tokutei.getByRole('textbox', {name: /仕入金額/}).count(), 0); // 特定福祉用具にはない
  // 仕入は税込で入れ、利益率は税込の売上から（ユーザーの指示「仕入れ（税込）にする」2026-12-09）
  const ex = yenOf(/税込 ([\d,]+)円/.exec(await li2.innerText())[1]);
  const half = Math.round(ex / 2);
  await cost.fill(String(half));
  await cost.press('Enter');
  assert.equal((await page.getByLabel('見本二様邸の利益率').innerText()).replace(/\s+/g, ''), `利益率${(Math.round(((ex - half) / ex) * 1000) / 10).toFixed(1)}%`);
  for (let i = 0; i < 30 && (await cost.inputValue()) !== half.toLocaleString('en-US'); i++) await page.waitForTimeout(50);
  assert.equal(await cost.inputValue(), half.toLocaleString('en-US')); // 入れたあとは3けたごとのカンマ
  // 1366px でも、利益率の出ている行のボタンが次の行に落ちない
  assert.ok((await li2.evaluate((e) => e.getBoundingClientRect().height)) < 60, '利益率のある行が折り返している');
  await page.screenshot({path: path.join(outDir, 'sales-07-cost.png')});
  await page.waitForTimeout(800);
  await page.reload();
  await (await navItem(page, '📈 売上見込みを確認する')).click();
  await page.getByRole('textbox', {name: '見本二様邸の仕入金額'}).waitFor();
  assert.equal(await page.getByRole('textbox', {name: '見本二様邸の仕入金額'}).inputValue(), half.toLocaleString('en-US')); // 読み直しても残る
  // 売上伝票発行依頼書の仕切り金額にも同じ金額（ユーザーの指示「1枚目で仕切りを入力したら、販売受注簿にも連動されるようにする」2026-12-10）。
  // 窓で直すと、売上見込みの仕入も同じ金額になる
  await jutaku.getByRole('button', {name: /見本二様邸/}).click();
  await page.getByRole('tab', {name: '📋 工事見積書'}).click();
  // 工事見積書の左（📖 矢崎化工の下）の「仕切り（税込）」にも同じ金額、下に〈税抜〉（ユーザーの指示「仕切りとは、合計金額、税込み仕切りのことです。
  // 〈〉で税抜の金額も表示する」2026-12-10）。この様邸は自分で作った見積書なので、右の外の行ごとの「仕切単価」の欄も出る（「やっぱり前の仕切りの形で、大丈夫です」2026-12-10）
  const side = page.getByRole('toolbar', {name: '見積書の左のボタン'});
  const box = side.getByRole('textbox', {name: '仕切り（税込）'});
  const exTax = side.getByLabel('仕切りの税抜の金額');
  const jp = (n) => n.toLocaleString('ja-JP');
  const exOf = (n) => `〈税抜 ${jp(Math.round(n / 1.1))}円〉`;
  await box.waitFor();
  assert.equal(await page.locator('.est-sheet th.sheet-cost-head').count(), 1);
  assert.equal(await box.inputValue(), jp(half));
  assert.equal((await exTax.innerText()).trim(), exOf(half));
  {
    const yb = await side.getByRole('button', {name: '矢崎化工のカタログから選ぶ'}).boundingBox();
    const bb = await box.boundingBox();
    const paper = await page.locator('.est-sheet .form-page').first().boundingBox();
    assert.ok(bb.y > yb.y + yb.height && bb.x + bb.width < paper.x, `仕切りの欄の位置 ${JSON.stringify({bb, yb, paper})}`);
  }
  await box.scrollIntoViewIfNeeded();
  await page.screenshot({path: path.join(outDir, 'sales-08-sheet-cost.png')});
  log('工事見積書の左の仕切り（税込）・〈税抜〉OK');
  await page.getByRole('button', {name: '🧾 売上伝票を作成'}).click();
  const uriage = page.getByRole('dialog', {name: '🧾 売上伝票発行依頼書'});
  const slipCost = uriage.getByRole('textbox', {name: '伝票の仕切り金額'});
  assert.equal(await slipCost.inputValue(), String(half));
  const third = Math.round(ex / 3);
  await slipCost.fill(String(third));
  await uriage.getByRole('button', {name: '閉じる', exact: true}).last().click();
  await uriage.waitFor({state: 'detached'});
  // 画面は少しあとで描き直すので、その値になるまで待ってから確かめる
  const boxIs = async (want) => {
    for (let i = 0; i < 40 && (await box.inputValue()) !== want; i++) await page.waitForTimeout(50);
    assert.equal(await box.inputValue(), want);
  };
  await boxIs(jp(third)); // 窓で直すと左の欄も
  // 左の欄で入れる：打っているあいだも〈税抜〉、Enter で入る。Ctrl+Z／Ctrl+Y で戻す・やり直す（見積書のほかの欄と同じ）
  const quarter = Math.round(ex / 4);
  await box.fill(String(quarter));
  assert.equal((await exTax.innerText()).trim(), exOf(quarter));
  await box.press('Enter');
  await boxIs(jp(quarter));
  await page.keyboard.press('Control+z');
  await boxIs(jp(third));
  await page.keyboard.press('Control+y');
  await boxIs(jp(quarter));
  await page.waitForTimeout(600);
  await page.getByRole('button', {name: '🧾 売上伝票を作成'}).click();
  assert.equal(await slipCost.inputValue(), String(quarter));
  await uriage.getByRole('button', {name: '閉じる', exact: true}).last().click();
  await uriage.waitFor({state: 'detached'});
  await page.waitForTimeout(600);
  await (await navItem(page, '📈 売上見込みを確認する')).click();
  await page.getByRole('textbox', {name: '見本二様邸の仕入金額'}).waitFor();
  assert.equal(await page.getByRole('textbox', {name: '見本二様邸の仕入金額'}).inputValue(), quarter.toLocaleString('en-US'));
  log('仕入金額・売上伝票発行依頼書の仕切り金額・工事見積書の左の仕切りは同じ金額（どこで入れても）OK');
  // 空にすると利益率も消える（売上伝票の仕切り金額も消える。jobCost.test.ts）
  await page.getByRole('textbox', {name: '見本二様邸の仕入金額'}).fill('');
  await page.getByRole('textbox', {name: '見本二様邸の仕入金額'}).press('Enter');
  await page.getByLabel('見本二様邸の利益率').waitFor({state: 'detached'});
  log('住宅改修の仕入金額（任意）→ 利益率・読み直しても残る・空にすると消える OK');
}
await page.getByRole('checkbox', {name: '見本 花子様を納品済にする'}).uncheck();
assert.match(await flat(tDone), /納品済 0件 0円 未納品 1件/);
await page.getByRole('checkbox', {name: '見本 花子様を納品済にする'}).check();
assert.match(await flat(tDone), /納品済 1件/);
log('施工済・納品済のチェックと合計OK');
assert.equal(await page.getByRole('link', {name: '📋 受注残に転記する'}).getAttribute('href'), 'https://akamar08taiyo-bot.github.io/solar-silver-progress-app/login-test.html');
// 印刷・受注残のボタンは上の段のまん中（ユーザーの指示「位置を少し中央にずらす」2026-10-28。前は右の端）
//   1366px では左の月の欄・次月に回すにかぶらない所まで（まん中から 100px 以内）、ユーザーの画面の幅（1600px）ではちょうどまん中
const midOf = () =>
  page.getByRole('group', {name: '売上見込みの印刷・Excel・受注残'}).evaluate((g) => {
    const b = g.parentElement.getBoundingClientRect();
    const kids = [...g.children].map((c) => c.getBoundingClientRect());
    const left = Math.max(...[...g.parentElement.children[0].children].map((c) => c.getBoundingClientRect().right));
    return {kids: (Math.min(...kids.map((k) => k.left)) + Math.max(...kids.map((k) => k.right))) / 2, row: (b.left + b.right) / 2, gap: Math.min(...kids.map((k) => k.left)) - left, top: Math.max(...kids.map((k) => k.top)) - b.top};
  });
let mid = await midOf();
//   「◀ 前月に戻す」を足して（ef78d1c）左の段が広くなった分、1366px ではまん中から 110px ほど右（左の段にはかぶらない＝gap > 0）。
//   「📗 Excel保存」を足して（2026-12-10）170px ほど右。1行のまま・左の段にはかぶらない
await page.screenshot({path: path.join(outDir, 'sales-02a-plan-1366-top.png')});
assert.ok(Math.abs(mid.kids - mid.row) < 190 && mid.gap > 0 && mid.top < 10, JSON.stringify(mid));
await page.setViewportSize({width: 1600, height: 900});
await page.waitForTimeout(200);
mid = await midOf();
// 1600px：まん中から 50px ほど右（左の段が 1fr より広いので、Excel保存を足して少し右へ。2026-12-10）
assert.ok(Math.abs(mid.kids - mid.row) < 60 && mid.top < 10, JSON.stringify(mid));
await page.screenshot({path: path.join(outDir, 'sales-02b-plan-1600.png')});
await page.setViewportSize({width: 1366, height: 900});
await page.screenshot({path: path.join(outDir, 'sales-02-plan-1366.png'), fullPage: true});
await noOverflow(page, '売上見込み');
log('売上見込み：住宅改修と特定福祉用具を別々に・税抜・税込の合計・受注残へのリンクOK');

// 印刷
await page.getByRole('group', {name: '売上見込みの印刷・Excel・受注残'}).getByRole('button', {name: '🖨 印刷'}).click();
const planPrint = await page.locator('.print-root').innerText();
for (const s of ['住宅改修・特定福祉用具　売上表', '作成日', '住宅改修', '特定福祉用具', '見本二', '見本三', '見本四', '見積もり待ち', '見本 花子', (8800).toLocaleString('en-US')]) assert.ok(planPrint.includes(s), `売上見込みの印刷に「${s}」がない`);
assert.ok(!planPrint.includes('見本一'), '次の月に回した見本一が印刷に出ている');
// 担当は表の列にせず、右上にだけ書く（ユーザーの指示「印刷表に担当は、不要。右上に担当を記載のみ」2026-12-09）
assert.equal(await page.locator('.print-root table.items th', {hasText: '担当'}).count(), 0);
assert.match(await page.locator('.print-root .plan-head .from').innerText(), /担当\s*久保/);
await page.locator('.print-root .sheet').screenshot({path: path.join(outDir, 'sales-03b-sheet.png')});
await page.screenshot({path: path.join(outDir, 'sales-03-plan-print.png'), fullPage: true});
await page.getByRole('button', {name: '✕ 閉じる'}).click();
log('売上見込みの印刷OK');

// 📗 Excel保存（ユーザーの指示「EXCEL保存もつくる」2026-12-10）：印刷の横。印刷と同じ「住宅改修・特定福祉用具　売上表」。金額は式＋開いた時点の値
{
  const group = page.getByRole('group', {name: '売上見込みの印刷・Excel・受注残'});
  assert.deepEqual((await group.getByRole('button').allInnerTexts()).map((t) => t.trim()), ['🖨 印刷', '📗 Excel保存']);
  const [xl] = await Promise.all([page.waitForEvent('download'), group.getByRole('button', {name: '📗 Excel保存'}).click()]);
  const label = `${Number(month.slice(0, 4))}年${Number(month.slice(5))}月`;
  assert.equal(xl.suggestedFilename(), `住宅改修・特定福祉用具売上表_${label}.xlsx`);
  const xlPath = path.join(outDir, 'sales.xlsx');
  await xl.saveAs(xlPath);
  const sheet = strFromU8(unzipSync(readFileSync(xlPath))['xl/worksheets/sheet1.xml']);
  for (const want of ['住宅改修・特定福祉用具　売上表', `${label}分`, '作成日', '担当　久保', '区分', '住宅改修', '特定福祉用具', '施工済', '未施工', '納品済', '未納品', '見本二', '見本三', '見本四', '見本 花子', '見積もり待ち', '合計']) assert.ok(sheet.includes(want), `売上見込みの Excel に「${want}」がない`);
  assert.ok(!sheet.includes('見本一'), '次の月に回した見本一が Excel に出ている');
  assert.ok(!sheet.includes('仕入'), '仕入は画面だけ（印刷と同じく Excel にも書かない）');
  // 合計の税込（画面の合計の札と同じ）＝住宅改修＋特定福祉用具の式。表の合計は SUM、まとめの件数は COUNT、施工済は COUNTIF・SUMIF
  const allTotal = yenOf((await page.getByRole('region', {name: '合計', exact: true}).locator('> div').nth(2).locator('div').nth(1).innerText()).replace(/^.*税込/, ''));
  assert.ok(allTotal > 0);
  assert.match(sheet, new RegExp(`<f>G\\d+\\+G\\d+</f><v>${allTotal}</v>`), '合計の税込の式');
  for (const f of ['SUM\\(G\\d+:G\\d+\\)', 'COUNT\\(G\\d+:G\\d+\\)', 'COUNTIF\\(D\\d+:D\\d+,&quot;済&quot;\\)', 'SUMIF\\(D\\d+:D\\d+,&quot;済&quot;,G\\d+:G\\d+\\)']) assert.match(sheet, new RegExp(`<f>${f}</f>`), f);
  await page.getByText(`「住宅改修・特定福祉用具売上表_${label}.xlsx」を保存しました`).waitFor();
  log('売上見込みの Excel保存（印刷の横・印刷と同じ売上表・式と開いた時点の値）OK');
}

// ☑ して次月に回す（見本二・見本 花子）→ この月から消え、次の月に出る。請求する月は変えない
const moveBtn = page.getByRole('button', {name: /次月に回す ▶/});
assert.equal(await moveBtn.isDisabled(), true);
await page.getByRole('checkbox', {name: '見本二様邸を選ぶ'}).check();
await page.getByRole('checkbox', {name: '見本 花子様を選ぶ'}).check();
assert.match(await moveBtn.innerText(), /（2件）/);
await moveBtn.click();
await jutaku.getByRole('button', {name: /見本二様邸/}).waitFor({state: 'detached'});
await tokutei.getByRole('button', {name: /見本 花子様/}).waitFor({state: 'detached'});
assert.deepEqual(await names(jutaku), ['見本三様邸', '見本四様邸']);
await page.getByRole('button', {name: '次の月'}).click();
await tokutei.getByRole('button', {name: /見本 花子様/}).waitFor();
assert.deepEqual(await names(jutaku), ['見本一様邸', '見本二様邸']);
log('☑ して次月に回すOK');
// ◀ 前月に戻す（2026-12-03）：次の月で ☑ して戻すと前の月に出る。たしかめたら、もう一度次月に回して、このあとの確かめを同じにする
const backBtn = page.getByRole('button', {name: /◀ 前月に戻す/});
assert.equal(await backBtn.isDisabled(), true);
await page.getByRole('checkbox', {name: '見本二様邸を選ぶ'}).check();
await page.getByRole('checkbox', {name: '見本 花子様を選ぶ'}).check();
assert.match(await backBtn.innerText(), /（2件）/);
await backBtn.click();
await tokutei.getByRole('button', {name: /見本 花子様/}).waitFor({state: 'detached'});
assert.deepEqual(await names(jutaku), ['見本一様邸']);
await page.getByRole('button', {name: '前の月'}).click();
await tokutei.getByRole('button', {name: /見本 花子様/}).waitFor();
assert.ok((await names(jutaku)).includes('見本二様邸'));
await page.getByRole('checkbox', {name: '見本二様邸を選ぶ'}).check();
await page.getByRole('checkbox', {name: '見本 花子様を選ぶ'}).check();
await moveBtn.click();
await tokutei.getByRole('button', {name: /見本 花子様/}).waitFor({state: 'detached'});
await page.getByRole('button', {name: '次の月'}).click();
await tokutei.getByRole('button', {name: /見本 花子様/}).waitFor();
assert.deepEqual(await names(jutaku), ['見本一様邸', '見本二様邸']);
log('☑ して前月に戻すOK');

// 読み直しても残る（住宅改修は様邸に、特定福祉用具はこのアプリの設定に覚える）
await page.waitForTimeout(1200);
await page.reload();
await (await navItem(page, '📈 売上見込みを確認する')).click();
await page.getByRole('button', {name: '次の月'}).click();
await jutaku.getByRole('button', {name: /見本二様邸/}).waitFor();
await tokutei.getByRole('button', {name: /見本 花子様/}).waitFor({timeout: 20000});
// 請求する月は変わらない（見本二は今月の請求書のまま）
await (await navItem(page, /請求書を確認する/)).click();
await nameCell('見本二様邸').waitFor();
log('読み直しても次月に回したまま・請求する月は変わらないOK');

// 特定福祉用具の行を押すと、住宅改修の行と同じ、様邸のタブの画面（販売見積書のタブ）で開く（ユーザーの指示「特定福祉用具のこちらから開いた場合も、
// 住宅改修と同様のタブを表示する」「同じお客様名の様邸があればその様邸につないで開く。なければ、その名前で新しい様邸を作ってつなぐ」2026-12-09。
// 前は、特定福祉用具のアプリでじかに作った案件は、特定福祉用具のアプリを新しいタブで開いていた）。見本 花子の様邸はないので、新しく作ってつなぐ
await (await navItem(page, '📈 売上見込みを確認する')).click(); // 売上見込みの月は次の月のまま
const pagesBefore = ctx.pages().length;
await tokutei.getByRole('button', {name: /見本 花子様/}).click();
await page.getByRole('heading', {level: 1, name: '見本 花子様邸'}).waitFor();
await page.getByRole('tab', {name: '🏷 販売見積書', selected: true}).waitFor();
assert.equal(ctx.pages().length, pagesBefore); // 新しいタブは開かない
const inner = page.frameLocator('iframe[data-tokutei]');
await inner.getByLabel('商品名').first().waitFor({timeout: 20000});
assert.equal(await inner.getByLabel('商品名').first().inputValue(), '見本のシャワーチェア'); // 新しい案件ではなく、もとの案件
await page.waitForTimeout(1500); // 特定福祉用具の保存を待つ
const readSales = () =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open('taiyo-tokutei', 1);
        req.onsuccess = () => {
          const get = req.result.transaction('kv').objectStore('kv').get('sales');
          get.onsuccess = () => resolve(get.result.map((x) => ({id: x.id, customer: x.customer, job: x.jutakuJob ?? ''})));
        };
      }),
  );
const linkedJob = new URL(page.url()).hash.match(/job=([^&]+)/)[1];
assert.deepEqual(await readSales(), [{id: 's-mihon', customer: '見本 花子', job: linkedJob}, {id: 's-roku', customer: '見本六', job: 'j6'}]); // 案件は増えない・様邸とつながった（見本六の案件はそのまま）
await page.screenshot({path: path.join(outDir, 'sales-06-tokutei-open.png')});
// もう一度 売上見込みから開いても、同じ様邸・同じ案件（様邸も案件も増えない）
await (await navItem(page, '📈 売上見込みを確認する')).click();
await tokutei.getByRole('button', {name: /見本 花子様/}).click();
await page.getByRole('heading', {level: 1, name: '見本 花子様邸'}).waitFor();
assert.equal(new URL(page.url()).hash.match(/job=([^&]+)/)[1], linkedJob);
await inner.getByLabel('商品名').first().waitFor({timeout: 20000});
await page.waitForTimeout(1000);
assert.equal((await readSales()).length, 2); // 見本 花子・見本六
log('特定福祉用具の行から、様邸のタブの画面（販売見積書）で開く・様邸を作ってつなぐ・案件は増えない OK');

// ---------------- メインの一覧は売上見込みの画面（ユーザーの指示「現在売上見込みで表示されている画面そのものを、メインの画面におく」
// 「一覧を売上見込みに置きかえる」2026-12-09）：入口の「📋 見積書の一覧を開く」で出る。上に ← 戻る・＋ 新規作成 ▼・📥 取り込む。
// これまでの表の一覧は「☰ メニュー ▼」の「📋 見積書の一覧」から
await (await navItem(page, '📝 見積もり・申請書を作成する')).click();
await (await navItem(page, '📝 見積もり・申請書を作成する')).click(); // もう一度押すと入口へ
await page.getByRole('region', {name: '一覧から作成'}).getByRole('button', {name: '📋 見積書の一覧を開く'}).click();
await page.getByRole('region', {name: '住宅改修', exact: true}).waitFor();
for (const name of ['← 戻る', /^＋ 新規作成/, '📥 取り込む', '📋 受注残に転記する']) assert.equal(await page.getByRole('main').getByRole(name === '📋 受注残に転記する' ? 'link' : 'button', {name}).filter({visible: true}).count(), 1, String(name));
assert.equal(await page.getByRole('textbox', {name: '見積書を探す'}).count(), 0); // 表の一覧ではない
await page.screenshot({path: path.join(outDir, 'sales-08-main-list.png')});
// 行の名前を押すと様邸が開き、← 一覧へ戻る で同じ画面（売上見込みの形の一覧）に戻る
await page.getByRole('region', {name: '住宅改修', exact: true}).locator('li > button').first().click();
await page.getByRole('heading', {level: 1}).waitFor();
await page.getByRole('button', {name: '← 一覧へ戻る'}).click();
await page.getByRole('region', {name: '住宅改修', exact: true}).waitFor();
// これまでの表の一覧はメニューから。← 戻る でメインの一覧へ
await oldList(page);
await page.getByRole('main').getByRole('button', {name: '← 戻る'}).click();
await page.getByRole('region', {name: '住宅改修', exact: true}).waitFor();
// ← 戻る で入口（新規作成・一覧から作成）へ
await page.getByRole('main').getByRole('button', {name: '← 戻る'}).click();
await page.getByRole('region', {name: '新規作成'}).waitFor();
log('メインの一覧＝売上見込みの画面（戻る・新規作成・取り込む付き）・表の一覧はメニューから OK');

// ---------------- スマホの幅
const phone = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, locale: 'ja-JP', hasTouch: true, isMobile: true});
await phone.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
await phone.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
const sp = await phone.newPage();
watch(sp, 'スマホ');
await sp.goto(`${site}/sasaoka/index.html`);
await sp.getByRole('navigation').waitFor();
await seed(sp);
await sp.reload();
await sp.getByRole('cell', {name: '見本二様邸', exact: true}).waitFor();
await noOverflow(sp, 'スマホ 請求書の一覧');
await sp.screenshot({path: path.join(outDir, 'sales-04-invoice-390.png'), fullPage: true});
await (await navItem(sp, '📈 売上見込みを確認する')).click();
await sp.getByRole('region', {name: '特定福祉用具', exact: true}).getByRole('button', {name: /見本 花子様/}).waitFor({timeout: 20000});
// 名前は1行（金額は次の行へ回る）
for (const h of await sp.locator('section li > button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) assert.ok(h < 30, `名前が折り返している（高さ ${h}）`);
await noOverflow(sp, 'スマホ 売上見込み');
await sp.screenshot({path: path.join(outDir, 'sales-05-plan-390.png'), fullPage: true});
// 行の中に空いた段がない：金額と「施工済」が同じ段、仕入の欄とボタンが同じ段（ユーザーの指示「携帯でみたときに、空白をなくし上につめる」2026-12-27。
// 前はボタンだけ下の段で、仕入の右が空いていた。仕入の欄も狭く、10万円台の末尾が切れた）。100万円をこえる行・見積もり待ちの行も
{
  const list = sp.getByRole('region', {name: '住宅改修', exact: true});
  const cost = sp.getByRole('textbox', {name: '見本二様邸の仕入金額'});
  await cost.fill('188888');
  await cost.press('Enter');
  await sp.getByLabel('見本二様邸の利益率').waitFor();
  for (const width of [360, 375, 390, 412, 430, 480, 540, 600, 640, 700, 767]) {
    await sp.setViewportSize({width, height: 844});
    await sp.waitForTimeout(150);
    for (const amount of ['税抜 185,673円/税込 204,240円', '税抜 1,086,400円/税込 1,195,040円']) {
      const rows = await list.locator('li').evaluateAll((els, [ex, inc]) => els.map((li) => {
        const price = [...li.querySelectorAll('span.whitespace-nowrap > span')];
        const kept = price.map((e) => [e.textContent, e.className]);
        // 100万円からの字の大きさは金額で決まるので、100万円の行と同じクラスにする
        if (price.length === 2) {
          price[0].textContent = ex;
          price[1].textContent = inc;
          if (inc.length > 11) {
            price[0].className = price[0].className.replace('max-[389px]:text-xs', 'max-md:text-[11px]');
            price[1].className = price[1].className.replace('max-[389px]:text-[15px]', 'max-[389px]:text-[13px]');
          }
        }
        const box = (e) => e.getBoundingClientRect();
        const over = (a, b) => Math.min(box(a).bottom, box(b).bottom) - Math.max(box(a).top, box(b).top); // 縦の重なり（同じ段なら正）
        const [done, input, ops] = [li.querySelector('label:has([aria-label$="にする"])'), li.querySelector('input[aria-label$="の仕入金額"]'), li.querySelector('[role=group]')];
        const waiting = !input;
        const left = waiting ? [...li.querySelectorAll('span')].find((e) => e.textContent === '金額はまだありません') : input;
        const out = {
          name: li.querySelector('button').textContent,
          price: waiting ? 1 : over(price[1], done),
          ops: over(left, ops),
          touch: box(ops).left - box(left).right,
          cut: waiting ? 0 : input.scrollWidth - input.clientWidth,
          right: Math.round(box(li).right - box(ops).right),
          lines: [...ops.children].every((b) => Math.abs(box(b).top - box(ops.children[0]).top) < 2),
          h: Math.round(box(li).height),
        };
        price.forEach((e, i) => ([e.textContent, e.className] = kept[i]));
        return out;
      }), amount.split('/'));
      for (const r of rows) assert.ok(r.price > 0 && r.ops > 0 && r.touch >= 4 && r.cut <= 0 && r.right <= 14 && r.lines && r.h <= 130, `携帯の行に空いた段がある（${width}px・${amount}） ${JSON.stringify(r)}`);
    }
    await noOverflow(sp, `${width}px の売上見込み`);
    if (width === 390) await list.screenshot({path: path.join(outDir, 'sales-05b-rows-390.png')});
  }
  // 拡大表示の iPhone（320px）は、施工済の右に仕入の欄（ボタンは次の段）。切れない・はみ出さない
  await sp.setViewportSize({width: 320, height: 640});
  await sp.waitForTimeout(150);
  assert.ok(await cost.evaluate((el) => el.scrollWidth <= el.clientWidth), '320px で仕入金額が切れる');
  await noOverflow(sp, '320px の売上見込み');
  await cost.fill('');
  await cost.press('Enter');
  await sp.getByLabel('見本二様邸の利益率').waitFor({state: 'detached'});
  await sp.setViewportSize({width: 390, height: 844});
}
log('スマホの幅（横にはみ出さない・行に空いた段がない・仕入金額が切れない）OK');

// ---------------- 同じ月に住宅改修と特定福祉用具の両方がある人の印：住宅改修の行に「特福有」、特定福祉用具の行に「住改有」
// （ユーザーの指示「特福有。住改有。の間違えでした」2026-12-09。前は「特福」「住改」）
{
  const both = await browser.newContext({viewport: {width: 1366, height: 900}, locale: 'ja-JP'});
  await both.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
  await both.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  const bp = await both.newPage();
  watch(bp, '両方ある人');
  await bp.goto(`${site}/sasaoka/index.html`);
  await bp.getByRole('navigation').waitFor();
  await bp.evaluate(
    ({jobs, sale}) =>
      Promise.all(
        [
          ['taiyo-sasaoka-shikiri', 'jobs', jobs],
          ['taiyo-tokutei', 'sales', [sale]],
        ].map(
          ([db, key, value]) =>
            new Promise((resolve) => {
              const req = indexedDB.open(db, 1);
              req.onupgradeneeded = () => req.result.createObjectStore('kv');
              req.onsuccess = () => {
                const tx = req.result.transaction('kv', 'readwrite');
                tx.objectStore('kv').put(value, key);
                tx.objectStore('kv').put('seed-' + Date.now(), 'stamp:' + key);
                tx.oncomplete = () => {
                  req.result.close();
                  resolve(null);
                };
              };
            }),
        ),
      ),
    {jobs: [job('j5', '見本 花子', 5, true)], sale: SALE},
  );
  await bp.reload();
  await bp.getByRole('navigation').waitFor();
  await (await navItem(bp, '📈 売上見込みを確認する')).click();
  const jRow = bp.getByRole('region', {name: '住宅改修', exact: true}).locator('li', {hasText: '見本 花子様邸'});
  const tRow = bp.getByRole('region', {name: '特定福祉用具', exact: true}).locator('li', {hasText: '見本 花子様'});
  await jRow.getByLabel('特定福祉用具あり').waitFor({timeout: 20000});
  assert.equal((await jRow.getByLabel('特定福祉用具あり').innerText()).trim(), '特福有');
  assert.equal((await tRow.getByLabel('住宅改修あり').innerText()).trim(), '住改有');
  await bp.screenshot({path: path.join(outDir, 'sales-06-both.png')});
  await both.close();
  log('両方ある人の印：住宅改修の行に「特福有」・特定福祉用具の行に「住改有」OK');
}

await browser.close();
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'ERRORS: なし');
if (errors.length) process.exit(1);
