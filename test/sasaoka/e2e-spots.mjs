// 同じ部材でも手すりの所ごとに別の行（ユーザーの指示「施工費や部材を追加する際は、同じ部材を追加する場合でも、1箇所につき、部材をのせていく。
// 例えばBD-132 BD-08G 施工費2000円が2箇所ある場合は、たさずにそれぞれでこの部材を追加していく」2026-11-02）と、
// 申請書の「＋ ベースプレート」の長さ（「ベースプレートをいれる場合は、追加ボタンを押して、長さの欄にベースプレートの正確な長さをいれる、
// 入れたら、自動的に見積もりの方でも長さを汲み取り、見積金額に反映する」2026-11-02）を確かめる：
//   部材リストに BD-132（2m の手すり）・BD-08G（エンドブラケット）・BH-412（ベースプレート 2m）を取り込む（架空の価格）→
//   申請書で階段 L=2100・「＋ ベースプレート」1300 → 改修の内容は手すりの長さだけ（ベースプレートは写真に書く内容に）→
//   見積書：1か所目 BD-132・BH-412・BD-08G×2・施工費（木）、2か所目 BD-132・BD-08G×2・施工費（木）。同じ部材も別の行（足さない）。
//   ベースプレートは 1300mm÷2000mm＝0.65本 → 申請書でベースプレートを 1500 にすると 0.75本
// usage: node e2e-spots.mjs <サイトのURL> <出力フォルダ>
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import path from 'node:path';
import {cellAt, chooseLabor, clickStable, insertBelow, navItem, pickAt} from './more.mjs';

const [site, outDir] = process.argv.slice(2);
const log = (...a) => console.log('•', ...a);
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];
const ctx = await browser.newContext({viewport: {width: 1366, height: 900}, locale: 'ja-JP'});
await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
await ctx.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && !/404|Not Found|ERR_FAILED/i.test(m.text()) && errors.push('console: ' + m.text()));
page.on('dialog', (d) => d.accept());
await page.goto(`${site}/jutaku-mitsumori/index.html`);

// ---------------- 部材リスト（価格は架空）
await (await navItem(page, '📦 部材・施工費マスタ')).click();
await page.getByRole('button', {name: /メーカーの仕切り表を取り込む/}).click();
const csv =
  '品番,品名,定価,仕切単価\n' +
  'BD-132,BAUHAUS 35アッシュ丸棒 ディンプル付 Mオーク 2m,10000,6000\n' +
  'BD-08G,35エンドブラケットカバー付 ゴールド,2000,1000\n' +
  'BH-412,木製ベースプレート 120mm幅 Mブラウン 2m,8000,5000\n';
await page.locator('[role=dialog] input[type=file]').setInputFiles({name: 'mazroc.csv', mimeType: 'text/csv', buffer: Buffer.from(csv)});
await page.getByPlaceholder('例：マツ六').fill('マツ六');
await page.getByRole('button', {name: '部材リストに取り込む（3件）'}).click();
await page.getByText('新しく 3件').waitFor();
log('部材リスト OK');

// ---------------- 申請書：階段 L=2100・「＋ ベースプレート」1300
await (await navItem(page, '📝 見積もり・申請書を作成する')).click();
await page.getByRole('region', {name: '新規作成'}).getByRole('button', {name: '＋ 行橋市', exact: true}).click();
const form = page.getByRole('form', {name: '申請書'});
await form.waitFor();
const works = form.page().locator('[data-field=\"works\"]');
await works.getByRole('combobox', {name: '写真を追加する'}).selectOption({label: '階段'});
const stair = works.getByRole('listitem', {name: '①階段'});
await page.keyboard.type('2100');
assert.equal(await stair.getByLabel('長さ（mm）').inputValue(), '2100');
// 前は「そのほか」に打っていた（ユーザーの写真）→「＋ ベースプレート」を押すと、その長さをベースプレートの欄に移す
await stair.getByRole('button', {name: '＋ そのほか'}).click();
await page.keyboard.type('ベースプレート　1200mm');
await stair.getByRole('button', {name: '＋ ベースプレート'}).click();
assert.equal(await stair.getByLabel('ベースプレート（mm）').inputValue(), '1200');
assert.equal(await stair.getByLabel('そのほか').count(), 0);
await stair.getByLabel('ベースプレート（mm）').fill('1300');
assert.equal(await stair.getByLabel('ベースプレート（mm）').inputValue(), '1300');
await page.waitForTimeout(600);
// 申請書の改修の内容には手すりの長さだけ（ユーザーの指示「手すりの長さを申請書に転記するときは、ベースプレートは不要」2026-11-05）。
// 写真に書く内容（改修前の写真の横）には「ベースプレート　L=1300mm」
const mainSheet = await page.getByLabel('申請書のプレビュー').getByRole('group', {name: '住改・受領委任払', exact: true}).innerText();
assert.ok(mainSheet.includes('①階段　手すりの取り付け　L=2100mm'), mainSheet);
assert.ok(!mainSheet.includes('ベースプレート'), '申請書の改修の内容にベースプレートが入っている');
assert.ok((await page.locator('body').innerText()).includes('ベースプレート　L=1300mm'), '写真に書く内容にベースプレートの行がない');
await page.screenshot({path: path.join(outDir, 'spots-01-shinsei.png')});
log('申請書：＋ ベースプレート 1300mm・改修の内容は手すりの長さだけ・写真に書く内容に「ベースプレート　L=1300mm」OK');

// ---------------- 見積書：1か所目
await page.getByRole('tab', {name: '📋 工事見積書'}).click();
const sheet = page.getByRole('region', {name: '見積書', exact: true});
await sheet.waitFor();
const textKey = await sheet.locator('.form-page tr', {hasText: '階段'}).first().locator('[data-edit$=":text"]').first().getAttribute('data-edit');
await cellAt(sheet.locator(`[data-edit="${textKey}"]`)).click();
const dlg = page.getByRole('dialog');
const pick = async (code, plus = 0, expectAdd = true) => {
  await dlg.getByPlaceholder(/商品名・品番で検索/).fill(code);
  const row = dlg.getByRole('row', {name: new RegExp(code)}).first();
  // 同じ部材がもう箇所にあっても「＋ 追加」（足さずに別の行）
  if (expectAdd) assert.equal(await row.getByRole('button', {name: '＋ 追加'}).count(), 1, `${code} の ＋ 追加`);
  await row.getByRole('button', {name: '＋ 追加'}).click();
  for (let i = 0; i < plus; i++) await row.getByRole('button', {name: /を1つ増やす/}).click();
  return row;
};
// 行の操作（選んでいる行の改修内容の左）と、空いた行の「部材｜施工費｜常用」（2026-11-03。前は見積書の左の「部材リストから入れる」など）。
// 選んでいる行が空いた行でなければ「＋ 挿入」で下に空いた行を入れてから。選んでいる欄の上の見えない入力欄の下にあるので force
const ops = sheet.getByRole('toolbar', {name: '行の操作'});
const pickHere = async (kind) => {
  // 「＋ 挿入」は選んでいる行の上（2026-11-03）なので、選んでいる行のすぐ下に入れるのは more.mjs の insertBelow
  if (!(await sheet.locator(`tr[data-current] [data-pick="${kind}"]`).count())) await insertBelow(sheet);
  await pickAt(sheet, kind);
};
const openMaterials = async () => {
  await pickHere('material');
  await dlg.getByRole('button', {name: /^すべて/}).click();
};
const addLabor = async (name) => {
  await chooseLabor(page, () => pickHere('labor'), name);
};
await openMaterials();
await pick('BD-132');
await pick('BH-412');
const end1 = await pick('BD-08G', 1);
assert.equal((await end1.getByLabel(/の数量$/).innerText()).trim(), '2');
await page.screenshot({path: path.join(outDir, 'spots-02-picker.png')});
await page.getByRole('button', {name: '選び終わったら閉じる'}).click();
// 閉じると、最後に入れた BD-08G の行を選んでいる → 下に空いた行を入れて「施工費」→ その同上施工費
await addLabor('木');

// ---------------- 2か所目：同じ BD-132・BD-08G×2・施工費（木）を、1か所目に足さずに別の行で
await openMaterials();
await pick('BD-132');
const end2 = await pick('BD-08G', 1);
assert.equal((await end2.getByLabel(/の数量$/).innerText()).trim(), '2');
await page.getByRole('button', {name: '選び終わったら閉じる'}).click();
await addLabor('木');
await page.waitForTimeout(500);

const rows = (await sheet.locator('.form-page tr').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
const kinds = rows
  .map((t) => (t.includes('BD-132') ? 'BD-132' : t.includes('BH-412') ? 'BH-412' : t.includes('BD-08G') && !t.includes('施工費') ? 'BD-08G' : /同上施工費/.test(t) ? '施工費' : ''))
  .filter(Boolean);
assert.deepEqual(kinds, ['BD-132', 'BH-412', 'BD-08G', '施工費', 'BD-132', 'BD-08G', '施工費'], rows.join('\n'));
const ends = rows.filter((t) => t.includes('BD-08G') && !t.includes('施工費'));
assert.equal(ends.length, 2, ends.join('\n'));
assert.ok(ends.every((t) => /ゴールド 2 1,600 3,200 /.test(t)), ends.join('\n')); // どちらも 2個（足して 4個の1行にしない）
await page.screenshot({path: path.join(outDir, 'spots-03-estimate.png'), fullPage: true});
log('見積書：同じ部材・施工費を、手すりの所ごとに別の行 OK');

// ---------------- ベースプレートの数量：1300mm÷2000mm＝0.65 → 申請書で 1500 にすると 0.75
const plateText = async () => rows2().then((rs) => rs.find((t) => t.includes('BH-412')) ?? '');
const rows2 = async () => (await sheet.locator('.form-page tr').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
assert.ok((await plateText()).includes('0.65'), await plateText());
assert.ok((await plateText()).includes('1300mm÷2000mm＝0.65'), await plateText());
await page.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
await form.waitFor();
await stair.getByLabel('ベースプレート（mm）').fill('1500');
await page.waitForTimeout(600);
await page.getByRole('tab', {name: '📋 工事見積書'}).click();
await sheet.waitFor();
assert.ok((await plateText()).includes('0.75'), await plateText());
log('見積書のベースプレート：申請書の長さ 1300mm→0.65本、1500mm→0.75本 OK');

// ---------------- 申請書に入れた箇所を見積書から消す：申請書には残す（ユーザーの指示「申請書も連動して消す機能はやめる」2026-11-11。
// 前は「申請書からも削除してよいですか？」と聞いた）。玄関 L=600 の手すりを見積書で ✕ → 聞かずに見積書から外れる → 申請書の玄関は残り、「見積書に入れる」で戻る
await page.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
await form.waitFor();
await works.getByRole('combobox', {name: '写真を追加する'}).selectOption({label: '玄関'});
await page.keyboard.type('600');
const entrance = works.getByRole('listitem', {name: /^②玄関/});
assert.equal(await entrance.getByLabel('長さ（mm）').inputValue(), '600');
await page.waitForTimeout(600);
await page.getByRole('tab', {name: '📋 工事見積書'}).click();
await sheet.waitFor();
const entranceRow = () => sheet.locator('.form-page tr', {hasText: '玄関'}).first();
await cellAt(entranceRow().locator('[data-edit$=":text"]').first()).click();
await openMaterials();
await pick('BD-132');
await page.getByRole('button', {name: '選び終わったら閉じる'}).click();
assert.ok((await entranceRow().innerText()).includes('BD-132'));
await cellAt(entranceRow().locator('[data-edit$=":text"]').first()).click({timeout: 2000}).catch(() => sheet.locator('textarea.sheet-input').click()); // 選んでいる欄は上の入力欄を押す
await ops.getByRole('button', {name: '✕ 削除'}).click(); // 行の「削除」（選んでいる行の改修内容の左。2026-11-03）
await page.waitForTimeout(300);
assert.equal(await page.getByRole('dialog').count(), 0); // 聞かない
assert.equal(await sheet.locator('.form-page tr', {hasText: '玄関'}).count(), 0); // 見積書から外れる（空きの行も残さない）
await page.screenshot({path: path.join(outDir, 'spots-04-delete-estimate.png')});
await page.waitForTimeout(600);
await page.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
await form.waitFor();
assert.equal(await entrance.getByLabel('長さ（mm）').inputValue(), '600'); // 申請書の玄関は残る（番号も②のまま）
assert.equal(await works.getByRole('listitem', {name: '①階段'}).count(), 1);
await entrance.scrollIntoViewIfNeeded();
await page.screenshot({path: path.join(outDir, 'spots-05-shinsei-kept.png')});
// 「見積書に入れる」：見積書に戻る（空きの行。そこに部材・施工費を入れる）
await entrance.getByRole('button', {name: '玄関を見積書に入れる'}).click();
assert.equal(await entrance.getByRole('button', {name: '玄関を見積書に入れる'}).count(), 0);
await page.waitForTimeout(600);
await page.getByRole('tab', {name: '📋 工事見積書'}).click();
await sheet.waitFor();
assert.ok((await sheet.locator('.form-page tr', {hasText: '玄関'}).count()) > 0);
log('見積書の削除で申請書の箇所は消えない・「見積書に入れる」で戻る OK');

// ---------------- 「見積書へ連動」を外すと、申請書で足した箇所・長さは見積書に入らない（ユーザーの指示「申請書を入力したら、見積もりへ連動する機能も
// オン、オフ切り替えできるようにする」2026-11-11）
await page.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
await form.waitFor();
const link = works.getByRole('checkbox', {name: '見積書へ連動'});
assert.equal(await link.isChecked(), true); // 初めはオン
await link.uncheck();
await works.getByRole('combobox', {name: '写真を追加する'}).selectOption({label: '廊下'});
await page.keyboard.type('900');
const hall = works.getByRole('listitem', {name: /^③廊下/});
assert.equal(await hall.getByLabel('長さ（mm）').inputValue(), '900');
assert.equal(await hall.getByRole('button', {name: '廊下を見積書に入れる'}).count(), 1);
// 連動しないあいだは、見積書にある階段の長さを変えても見積書の手すりの長さは変わらない
await stair.getByLabel('長さ（mm）').fill('2400');
await page.waitForTimeout(600);
await page.screenshot({path: path.join(outDir, 'spots-06-link-off.png')});
await page.getByRole('tab', {name: '📋 工事見積書'}).click();
await sheet.waitFor();
assert.equal(await sheet.locator('.form-page tr', {hasText: '廊下'}).count(), 0);
const railText = async () => (await sheet.locator('.form-page tr', {hasText: 'BD-132'}).first().innerText()).replace(/\s+/g, ' ');
assert.ok((await railText()).includes('2100mm'), await railText());
// 戻す：オンにして、廊下と階段の長さを元に（このあとの確かめは階段・玄関のまま）
await page.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
await form.waitFor();
await link.check();
await hall.getByRole('button', {name: /廊下を消す/}).click(); // 長さが入っているので確かめてから消す（dialog は accept）
await stair.getByLabel('長さ（mm）').fill('2100');
await page.waitForTimeout(600);
assert.equal(await works.getByRole('listitem', {name: /廊下/}).count(), 0);
log('「見積書へ連動」のオン・オフ OK');

// ---------------- 金額の欄も直せる・欄にマウスを乗せるとどこの欄か出る（ユーザーの指示「一度入った金額のところを、もう修正できるように…
// 各セルに移ったときに、どこのセルの修正をしているかというセルの上にマウスを乗せたら分かるように」2026-11-02）
await page.getByRole('tab', {name: '📋 工事見積書'}).click();
await sheet.waitFor();
const laborRow = sheet.locator('.form-page tr', {hasText: '同上施工費'}).first();
const laborAmount = laborRow.locator('[data-edit$=":amount"]');
await laborAmount.hover();
const laborTitle = await laborAmount.getAttribute('title');
assert.match(laborTitle ?? '', /^①階段 ／ 同上施工費（.+） ／ 金額$/, laborTitle);
await laborAmount.click();
const barLabel = sheet.getByLabel('選んでいる欄', {exact: true});
assert.equal(await barLabel.getAttribute('title'), laborTitle);
assert.equal((await barLabel.innerText()).replace(/\s+/g, ''), laborTitle.replace(/\s+/g, '')); // 上の段の左にも同じ名前
await page.keyboard.type('5000');
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
assert.ok(/ 5,000 /.test(` ${(await laborRow.innerText()).replace(/\s+/g, ' ')} `), await laborRow.innerText());
const railRow = sheet.locator('.form-page tr', {hasText: 'BD-132'}).first();
const railAmount = railRow.locator('[data-edit$=":amount"]');
await railAmount.hover();
assert.match((await railAmount.getAttribute('title')) ?? '', /^①階段 ／ .*BD-132.* ／ 金額$/);
const railPrice = railRow.locator('[data-edit$=":price"]');
await railPrice.hover();
assert.match((await railPrice.getAttribute('title')) ?? '', /^①階段 ／ .*BD-132.* ／ 単価$/);
await railAmount.click();
await page.keyboard.type('9999');
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
assert.ok(/ 9,999 /.test(` ${(await railRow.innerText()).replace(/\s+/g, ' ')} `), await railRow.innerText());
await railAmount.click();
await sheet.getByLabel('選んでいる欄', {exact: true}).scrollIntoViewIfNeeded();
await page.mouse.wheel(0, -60);
await page.waitForTimeout(200);
await page.screenshot({path: path.join(outDir, 'spots-05-amount.png')});
// 部材の内容（品名）を Delete で消すと、その部材の行がなくなる（前は品名だけ消えて「材料費」と数量・単価が残った。ユーザーの指摘 2026-11-02）。Ctrl+Z で戻る
const before132 = await sheet.locator('.form-page tr', {hasText: 'BD-132'}).count();
await railRow.locator('[data-edit$=":text"]').click();
await page.keyboard.press('Delete');
await page.waitForTimeout(200);
assert.equal(await sheet.locator('.form-page tr', {hasText: 'BD-132'}).count(), before132 - 1);
assert.equal(await sheet.locator('.form-page td', {hasText: /^材料費$/}).count(), 0);
await page.keyboard.press('ControlOrMeta+z');
await page.waitForTimeout(200);
assert.equal(await sheet.locator('.form-page tr', {hasText: 'BD-132'}).count(), before132);
log('部材の内容を Delete で消すと行ごとなくなる（「材料費」が残らない）・Ctrl+Z で戻る OK');
// スマホの幅でも、選んでいる欄の名前で上の段が横にはみ出さない
await page.setViewportSize({width: 390, height: 844});
await page.waitForTimeout(300);
assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390);
await sheet.getByLabel('選んでいる欄', {exact: true}).scrollIntoViewIfNeeded();
await page.screenshot({path: path.join(outDir, 'spots-06-amount-phone.png')});
log(`金額の欄を直す（施工費 5,000・部材 9,999）・マウスを乗せると「${laborTitle}」OK`);

assert.deepEqual(errors, []);
await browser.close();
console.log('ALL OK');
