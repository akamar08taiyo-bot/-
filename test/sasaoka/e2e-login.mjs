// 開いたらまず Google でログイン（ユーザーの指示「このアプリでもログインして入るようにする。タブレットでも連動できるようにする」2026-12-03。App.tsx・LoginScreen.tsx）：
//   ログインしていない端末 → ログインの画面だけ（中の画面は出ない）→ Google でログイン → まだ承認されていない → 営業所とお名前で申請 → 承認待ち
//   → 管理者が承認すると、この画面のまま自動で中に入る → 「パソコン・タブレットで同じにする」のお知らせ → 設定の合言葉へ
//   タブレット（iPad）で同じアカウント：ログインの画面 → ログイン → すぐ中に入る。開き直してもログインの画面を出さない
//   承認を確かめた端末は、通信できなくても入れる。ログアウトするとログインの画面。承認を取り消された人は入れない
// にせの Firebase（fakeFirebase.mjs）を使い、本物の Firebase にはつながない。localhost ではログインの画面を出さないので、localStorage の __forceLoginGate で出す
// usage: node e2e-login.mjs <サイトのURL> <出力フォルダ>
const {chromium, devices} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import path from 'node:path';
import {fakeCloud, useFakeFirebase} from './fakeFirebase.mjs';

const [site, outDir] = process.argv.slice(2);
const log = (...a) => console.log('•', ...a);
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];
const cloud = fakeCloud();
const NEWBIE = {uid: 'g-shinjin', email: 'shinjin@example.com', displayName: '見本 花子', providerData: [{providerId: 'google.com'}]};
const URL = `${site}/jutaku-mitsumori/index.html`;

async function context(options, {fake = true} = {}) {
  const ctx = await browser.newContext({locale: 'ja-JP', ...options});
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  if (fake) await useFakeFirebase(ctx, cloud);
  await ctx.addInitScript((u) => {
    localStorage.setItem('__forceLoginGate', '1');
    localStorage.setItem('__fakeGoogleLogin', JSON.stringify(u));
    localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'}));
  }, NEWBIE);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  return {ctx, page};
}
const nav = (p) => p.getByRole('navigation', {name: '画面'});
const screen = (p) => p.getByRole('main', {name: 'ログイン'});

// ---------------- パソコン：初めて → ログイン → 申請 → 承認されると自動で入る
const pc = await context({viewport: {width: 1366, height: 860}});
const p = pc.page;
await p.goto(URL);
await screen(p).getByRole('button', {name: 'Google でログイン'}).waitFor();
assert.equal(await nav(p).count(), 0, 'ログインするまで中の画面は出さない');
await p.screenshot({path: path.join(outDir, 'login-1-out.png')});
// 小さな画面が止められた端末（スマホの LINE の中の画面など）：別のページへ移らず、どうすればよいかを日本語で出す
// （2026-12-04 ユーザーの報告「携帯でみたらこうなった。」＝英語の白い画面で止まった）
await p.evaluate(() => localStorage.setItem('__fakePopupBlocked', '1'));
await screen(p).getByRole('button', {name: 'Google でログイン'}).click();
await screen(p).locator('[data-login-hint]').waitFor();
assert.match(await screen(p).locator('[data-login-hint]').innerText(), /Safari か Chrome でこのページを開いてください/);
assert.equal(await p.evaluate(() => window.__fakeRedirected === true), false, 'Google の画面へ移る方法（戻れない端末がある）は使わない');
assert.ok(p.url().startsWith(URL), 'このページのまま');
await p.screenshot({path: path.join(outDir, 'login-1b-blocked.png')});
await p.evaluate(() => localStorage.removeItem('__fakePopupBlocked'));
log('小さな画面が止められたときの知らせ OK');
await screen(p).getByRole('button', {name: 'Google でログイン'}).click();
await screen(p).getByText('このアカウントはまだ使えません').waitFor();
assert.match(await screen(p).innerText(), /ログイン中：shinjin@example\.com/);
assert.equal(await screen(p).getByLabel('申請する営業所').inputValue(), '行橋営業所', 'ポータルで選んだ営業所が初めから入る');
await screen(p).getByLabel('お名前').fill('見本 花子');
await screen(p).getByRole('button', {name: '利用を申請'}).click();
await screen(p).getByText(/申請しました（行橋営業所・承認待ち）/).waitFor();
assert.equal(cloud.docs.get(`accessRequests/${NEWBIE.email}`)?.data?.name, '見本 花子');
assert.equal(await nav(p).count(), 0, '承認待ちでは中に入れない');
await p.screenshot({path: path.join(outDir, 'login-2-requested.png')});
log('ログインしていない → ログインの画面だけ・申請 → 承認待ち OK');

// 管理者が承認する（受注残・進捗管理の「利用者の管理」がすること）→ この画面のまま入る（20秒ごとに確かめる）
cloud.handle({op: 'set', path: `members/${NEWBIE.email}`, data: {email: NEWBIE.email, branchId: '行橋', branchName: '行橋営業所', appId: 'solar-silver-行橋-test'}});
cloud.handle({op: 'delete', path: `accessRequests/${NEWBIE.email}`});
await nav(p).waitFor({timeout: 40000});
// 合言葉なしで自動で同期し、上の帯のまん中に「☁ 会社のパソコンと同期済み」を大きく（ユーザーの指示「タブレットと同期と大きく表示する」「合言葉なしで同期する」）
const syncBtn = p.getByRole('button', {name: /^☁ 会社のパソコンと同期済み/});
await syncBtn.waitFor({timeout: 30000});
{
  const b = await syncBtn.boundingBox();
  const fs = await syncBtn.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  assert.ok(fs >= 18, `字が大きい ${fs}`);
  assert.ok(b.x > 300 && b.x + b.width < 1366 - 200, `帯のまん中あたり ${JSON.stringify(b)}`);
  const head = await p.locator('header').first().boundingBox();
  assert.ok(head && b.y >= head.y && b.y + b.height <= head.y + head.height, '上の帯の中');
}
assert.ok(cloud.docs.has(`artifacts/taiyo-jutaku-u-${NEWBIE.uid}/public/data/meta/key`), 'アカウントの鍵を置く（合言葉なし）');
await p.screenshot({path: path.join(outDir, 'login-3-in.png')});
await syncBtn.click();
const secIn = p.getByRole('region', {name: 'スマホ・パソコンの同期'});
await secIn.getByRole('button', {name: 'この端末の同期をやめる'}).waitFor();
assert.equal(await secIn.getByLabel(/合言葉/).count(), 0, '合言葉の欄は出さない');
// もう一度押すと、前の画面に戻る（ユーザーの指示「もう一回押すともとに戻るようにする」2026-12-04）
const before = await p.evaluate(() => location.hash);
assert.equal(await syncBtn.getAttribute('aria-pressed'), 'true');
await syncBtn.click();
await secIn.waitFor({state: 'detached'});
assert.equal(await syncBtn.getAttribute('aria-pressed'), 'false');
assert.ok(!(await p.evaluate(() => location.hash)).includes('settings'), before);
await syncBtn.click();
await secIn.waitFor();
log('承認されると自動で中に入る・合言葉なしで自動で同期・上の帯に大きな「タブレットと同期済み」OK');

// 開き直すと、ログインの画面を出さずに入る
await p.reload();
await nav(p).waitFor();
assert.equal(await screen(p).count(), 0);
log('開き直すとすぐ入る OK');

// ---------------- タブレット（iPad）：同じアカウントでログイン → すぐ入る
const tab = await context({...devices['iPad (gen 7)']});
const t = tab.page;
await t.goto(URL);
await screen(t).getByRole('button', {name: 'Google でログイン'}).tap();
await nav(t).waitFor();
assert.equal(await screen(t).count(), 0);
const w = await t.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
assert.ok(w[0] <= w[1] + 1, `iPad で横にはみ出さない ${w}`);
await t.screenshot({path: path.join(outDir, 'login-4-ipad.png')});
log('タブレットで同じアカウント → すぐ入る OK');

// iPad も同じアカウントなので、何も押さずに同期する
await t.getByRole('button', {name: /^☁ 会社のパソコンと同期済み/}).waitFor({timeout: 30000});
log('iPad も何も押さずに同期（タブレットと同期済み）OK');

// ---------------- 承認を確かめた端末は、通信できなくても入れる（Firebase が読めない）
{
  const state = await tab.ctx.storageState();
  const off = await browser.newContext({...devices['iPad (gen 7)'], locale: 'ja-JP', storageState: state});
  await off.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await off.addInitScript(() => localStorage.setItem('__forceLoginGate', '1'));
  const o = await off.newPage();
  await o.goto(URL);
  await nav(o).waitFor();
  await o.waitForTimeout(1500);
  assert.equal(await screen(o).count(), 0, '通信できなくても入れる');
  await off.close();
  log('通信できなくても入れる（前に承認を確かめた端末）OK');
}

// ---------------- ログアウト → ログインの画面
await p.evaluate(() => (location.hash = ''));
const sec = p.getByRole('region', {name: 'スマホ・パソコンの同期'});
await sec.getByRole('button', {name: 'ログアウト'}).click();
await screen(p).getByRole('button', {name: 'Google でログイン'}).waitFor();
assert.equal(await nav(p).count(), 0);
log('ログアウトするとログインの画面 OK');

// ---------------- 承認を取り消された人（利用者の管理で「使えないようにする」）は、開き直すと入れない
cloud.handle({op: 'delete', path: `members/${NEWBIE.email}`});
await t.reload();
await screen(t).getByText('このアカウントはまだ使えません').waitFor();
assert.equal(await nav(t).count(), 0);
log('承認を取り消された人は入れない OK');

// ---------------- 通信できず、この端末で承認を確かめたことがない → 入れない
{
  const fresh = await context({viewport: {width: 1366, height: 860}}, {fake: false});
  await fresh.page.goto(URL);
  await screen(fresh.page).getByText(/確かめられませんでした/).waitFor();
  assert.equal(await nav(fresh.page).count(), 0);
  await fresh.ctx.close();
  log('承認を確かめたことのない端末は、通信できないと入れない OK');
}

assert.deepEqual(errors, []);
await browser.close();
console.log('e2e-login OK');
