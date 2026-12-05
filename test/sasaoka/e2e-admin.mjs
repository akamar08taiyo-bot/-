// 「👥 利用者の管理」（ユーザーの指示「利用者の管理はここにも出す」2026-12-04。AdminPanel.tsx・cloud/admin.ts）と、同期のボタンの言葉（「タブレットと同期中」のまま止まって見えた）：
//   管理者（admins/<メール>）だけ上の帯にボタン。ふつうの人には出さない
//   申請（大分営業所を希望）→ 営業所が未登録なら承認できない → 「営業所」で大分営業所を新しく登録 → 申請の営業所が大分営業所になる → 承認
//   → members に大分営業所で書き、申請を消し、見積・提案書作成の Realtime Database の members にも写す → 「利用者」で取り消すと両方消える
//   同じ端末でもう1つタブを開くと、そのタブの同期のボタンは「☁ ほかのタブで同期中」（前は「☁ タブレットと同期中…」で止まって見えた）
// にせの Firebase（fakeFirebase.mjs）を使い、本物の Firebase にはつながない
// usage: node e2e-admin.mjs <サイトのURL> <出力フォルダ>
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import path from 'node:path';
import {fakeCloud, MEMBER, useFakeFirebase} from './fakeFirebase.mjs';

const [site, outDir] = process.argv.slice(2);
const log = (...a) => console.log('•', ...a);
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];
const cloud = fakeCloud();
const URL = `${site}/jutaku-mitsumori/index.html`;
const OTHER = {uid: 'g-futsuu', email: 'futsuu@example.com', displayName: '見本 次郎', providerData: [{providerId: 'google.com'}]};
const NEWBIE = 'shinjin@example.com';

// 管理者（見本 太郎）と、ふつうの利用者（見本 次郎）。行橋営業所は登録済み
cloud.handle({op: 'set', path: `admins/${MEMBER.email}`, data: {}});
cloud.handle({op: 'set', path: `members/${MEMBER.email}`, data: {email: MEMBER.email, name: '見本 太郎', branchId: '行橋', branchName: '行橋営業所', appId: 'solar-silver-行橋-test'}});
cloud.handle({op: 'set', path: `members/${OTHER.email}`, data: {email: OTHER.email, name: '見本 次郎', branchId: '行橋', branchName: '行橋営業所', appId: 'solar-silver-行橋-test'}});
cloud.handle({op: 'set', path: 'offices/行橋', data: {branchName: '行橋営業所', appId: 'solar-silver-行橋-test'}});
cloud.handle({op: 'set', path: `accessRequests/${NEWBIE}`, data: {email: NEWBIE, name: '見本 花子', branchName: '大分営業所', requestedAt: '2026-12-04T01:00:00.000Z'}});

const watch = (pg) => (pg.on('pageerror', (e) => errors.push('pageerror: ' + e.message)), pg);
async function context(user) {
  const ctx = await browser.newContext({locale: 'ja-JP', viewport: {width: 1366, height: 860}});
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await useFakeFirebase(ctx, cloud);
  await ctx.addInitScript((u) => {
    localStorage.setItem('__forceLoginGate', '1');
    localStorage.setItem('__fakeGoogleUser', JSON.stringify(u));
    localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'}));
  }, user);
  return ctx;
}
const nav = (p) => p.getByRole('navigation', {name: '画面'});

// ---------------- ふつうの利用者にはボタンを出さない
{
  const ctx = await context(OTHER);
  const p = watch(await ctx.newPage());
  await p.goto(URL);
  await nav(p).waitFor({timeout: 30000});
  await p.getByRole('button', {name: /^☁ 会社のパソコンと同期済み/}).waitFor({timeout: 30000});
  assert.equal(await p.locator('[data-admin-button]').count(), 0, 'ふつうの人には出さない');
  await ctx.close();
  log('ふつうの利用者には「👥 利用者の管理」を出さない OK');
}

// ---------------- 管理者
const ctx = await context(MEMBER);
const p = watch(await ctx.newPage());
await p.goto(URL);
await nav(p).waitFor({timeout: 30000});
await p.getByRole('button', {name: /^☁ 会社のパソコンと同期済み/}).waitFor({timeout: 30000});
// 申請が1件来ている：ボタンに「申請 1件」（ユーザーの指示「申請が来ている事を分かるようにする」2026-12-04）。同期のボタンの下
const open = p.locator('[data-admin-button]');
await p.locator('[data-admin-button="1"]').waitFor({timeout: 15000});
assert.match(await open.innerText(), /利用者の管理[\s\S]*申請 1件/);
assert.equal(await open.getAttribute('aria-label'), '利用者の管理（申請が1件来ています）');
{
  const b = await open.boundingBox();
  const head = await p.locator('header').first().boundingBox();
  assert.ok(head && b.y >= head.y && b.y + b.height <= head.y + head.height, '上の帯の中');
  const sync = await p.getByRole('button', {name: /^☁ 会社のパソコンと同期済み/}).boundingBox();
  assert.ok(b.y >= sync.y + sync.height - 1, `同期のボタンの下 ${JSON.stringify([sync, b])}`);
  assert.ok(Math.abs(b.x + b.width / 2 - (sync.x + sync.width / 2)) < 4, '同期のボタンの真下（まん中をそろえる）');
  const tabs = await p.getByRole('navigation', {name: '画面'}).boundingBox();
  assert.ok(b.y + b.height <= tabs.y + 1, 'タブの段に重ならない');
}
await p.screenshot({path: path.join(outDir, 'admin-0-badge.png')});
await open.click();
const dlg = p.getByRole('dialog', {name: '利用者の管理'});
await dlg.waitFor();
const req = dlg.locator(`[data-admin-request="${NEWBIE}"]`);
await req.getByText('見本 花子').waitFor();
assert.match(await req.innerText(), /希望：大分営業所/);
assert.equal(await req.getByLabel('見本 花子の営業所').inputValue(), '', '大分営業所はまだ登録していない');
await p.screenshot({path: path.join(outDir, 'admin-1-request.png')});
await req.getByRole('button', {name: '承認'}).click();
await p.getByText('営業所を選んでください（なければ「営業所」で登録）').waitFor();
assert.ok(!cloud.docs.has(`members/${NEWBIE}`), '営業所なしでは承認しない');
log('申請の一覧・営業所が未登録なら承認しない OK');

// 「営業所」で大分営業所を新しく登録
await dlg.getByRole('button', {name: /^営業所/}).click();
await dlg.getByLabel('登録する営業所').selectOption('大分営業所');
assert.equal(await dlg.getByLabel('データ').inputValue(), 'new');
await dlg.getByRole('button', {name: '登録', exact: true}).click();
await p.getByText('大分営業所 を登録しました').waitFor();
const oita = cloud.docs.get('offices/大分')?.data;
assert.equal(oita?.branchName, '大分営業所');
assert.match(oita?.appId ?? '', /^solar-silver-大分-[0-9a-z]+$/);
await dlg.getByText('大分営業所', {exact: true}).waitFor();
assert.equal(await dlg.getByLabel('登録する営業所').locator('option', {hasText: '大分営業所'}).count(), 0, '登録した営業所は選ぶ欄から消える');
await p.screenshot({path: path.join(outDir, 'admin-2-office.png')});
log('営業所：大分営業所を新しく登録 OK');

// 申請に戻ると大分営業所が入っている → 承認
await dlg.getByRole('button', {name: /^申請/}).click();
await assert.doesNotReject(() => p.waitForFunction(() => document.querySelector('[aria-label="見本 花子の営業所"]')?.value === '大分', null, {timeout: 5000}));
await req.getByRole('button', {name: '承認'}).click();
await p.getByText('見本 花子 さんを承認しました').waitFor();
const m = cloud.docs.get(`members/${NEWBIE}`)?.data;
assert.equal(m?.branchName, '大分営業所');
assert.equal(m?.branchId, '大分');
assert.equal(m?.appId, oita.appId, '大分営業所のデータの置き場所');
assert.equal(m?.approvedBy, MEMBER.email);
assert.ok(!cloud.docs.has(`accessRequests/${NEWBIE}`), '申請は消える');
assert.deepEqual(cloud.rtdb.get('members/shinjin@example,com'), {office: '大分', name: '見本 花子', email: NEWBIE}, '見積・提案書作成の Realtime Database にも写す');
await dlg.getByText('申請はありません').waitFor();
// 承認したら、ボタンの件数も消える
await p.locator('[data-admin-button="0"]').waitFor({timeout: 10000});
assert.equal(await open.getAttribute('aria-label'), '利用者の管理');
log('申請の営業所が大分営業所になり、承認 → members・Realtime Database OK');

// 利用者：取り消し
await dlg.getByRole('button', {name: /^利用者/}).click();
await dlg.getByText('見本 花子・大分営業所').waitFor();
await p.screenshot({path: path.join(outDir, 'admin-3-members.png')});
p.once('dialog', (d) => d.accept());
await dlg.getByText('見本 花子・大分営業所').locator('xpath=../..').getByRole('button', {name: '使えないようにする'}).click();
await p.getByText('取り消しました').waitFor();
assert.ok(!cloud.docs.has(`members/${NEWBIE}`));
assert.ok(!cloud.rtdb.has('members/shinjin@example,com'));
log('利用者の取り消し → members・Realtime Database から消える OK');
await dlg.getByRole('button', {name: '閉じる'}).click();

// ---------------- 同じ端末のもう1つのタブ：同期はほかのタブがしている
const p2 = watch(await ctx.newPage());
await p2.goto(URL);
await nav(p2).waitFor({timeout: 30000});
await p2.getByRole('button', {name: '☁ ほかのタブで同期中'}).waitFor({timeout: 15000});
await p2.screenshot({path: path.join(outDir, 'admin-4-othertab.png')});
log('もう1つのタブの同期のボタン：「☁ ほかのタブで同期中」 OK');

await browser.close();
console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'ERRORS: なし');
if (errors.length) process.exit(1);
