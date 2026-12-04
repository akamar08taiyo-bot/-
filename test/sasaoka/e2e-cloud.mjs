// 常時同期（cloud/。ユーザーの指示「常時同期させる」「受注残管理アプリみたいに、常時同期させる」2026-11-01）：
//   合言葉なし（ユーザーの指示「合言葉なしで同期する」2026-12-03）：同じ Google アカウントでログインした端末は自動で同期する。
//   パソコン：（同期をやめていた端末で）様邸（改修の箇所・写真・特定福祉用具の商品）を作ってから、設定のタブの「☁ 同期を始める」
//   スマホ（別の端末）：開くだけで自動で同期 → 一覧に様邸が入り、開くと箇所・写真・特定福祉用具の商品がそのまま
//   スマホで直す → パソコンの画面に、読み直さなくても入る。パソコンで新しい様邸 → スマホに入る
//   クラウドの中身は暗号だけ（お客様名が見えない）。置き場所はその人のアカウントだけ（ほかの人の端末には何も入らない）。
//   前の版で合言葉を決めて同期していた人は、その合言葉を1回だけ（ちがう合言葉では始めない）→ 次からはほかの端末も合言葉なし。同期をやめても、この端末のデータは消えない
// にせの Firebase（fakeFirebase.mjs）を使い、本物の Firebase にはつながない
// usage: node e2e-cloud.mjs <サイトのURL> <出力フォルダ>（サイトは太陽ポータルと同じ形。tokutei/ も要る）
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import path from 'node:path';
import {fakeCloud, MEMBER, useFakeFirebase} from './fakeFirebase.mjs';
import {navItem} from './more.mjs';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const [site, outDir] = process.argv.slice(2);
const log = (...a) => console.log('•', ...a);
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];
const TK = 'iframe[title="特定福祉用具 購入申請書・見積もり作成"]';
const PASS = 'みほんの合言葉2026';
const cloud = fakeCloud();
// 見本の人は管理者が承認済み（members）。承認は受注残・進捗管理の「利用者の管理」でする
cloud.handle({op: 'set', path: `members/${MEMBER.email}`, data: {email: MEMBER.email, branchId: '行橋', branchName: '行橋営業所', appId: 'solar-silver-test'}});

async function context(options, login = true, user = MEMBER, stoppedFirst = false) {
  const ctx = await browser.newContext({locale: 'ja-JP', acceptDownloads: true, ...options});
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await useFakeFirebase(ctx, cloud);
  await ctx.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
  // 承認済みの見本の人で Google にログインしている端末（login が false なら、ログインしていない端末）
  if (login) await ctx.addInitScript(([u, st]) => { if (!sessionStorage.getItem('__seededLogin')) { localStorage.setItem('__fakeGoogleUser', JSON.stringify(u)); localStorage.setItem('taiyo-jutaku-cloud-account', u.email); if (st) localStorage.setItem('taiyo-jutaku-cloud-stopped', '1'); sessionStorage.setItem('__seededLogin', '1'); } }, [user, stoppedFirst]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('dialog', (d) => void d.accept());
  return {ctx, page};
}

/** 上のタブ（見積もり・申請書を作成する・設定など。ボタン） */
const goTab = async (p, name) => {
  await (await navItem(p, name)).click();
  // 様邸を開いたまま見積もりへ戻ると、帯は様邸のタブ（App.tsx の JobTabs）になる。そのときはタブが出るのを待つ
  const nav = p.getByRole('navigation', {name: '画面'});
  await nav
    .locator('button[aria-current="page"]', {hasText: name.replace(/^\S+ /, '')})
    .filter({visible: true})
    .or(name.includes('見積もり') ? nav.locator('[data-job-tabs]') : nav.locator('[data-none]'))
    .first()
    .waitFor();
};

/** 見積もり・申請書を作成するの「📋 見積書の一覧を開く」 */
async function openList(p) {
  await goTab(p, '📝 見積もり・申請書を作成する');
  const open = p.getByRole('region', {name: '一覧から作成'}).getByRole('button', {name: '📋 見積書の一覧を開く'});
  if (await open.count()) await open.click();
}

/** 同期が始まるのを待つ（同期をやめていた端末なら、設定のタブの「☁ 同期を始める」を押す） */
async function startSync(p) {
  await goTab(p, '⚙ 設定');
  const sec = p.getByRole('region', {name: 'スマホ・パソコンの同期'});
  const btn = sec.getByRole('button', {name: '☁ 同期を始める'});
  await btn.or(p.locator('[data-cloud="idle"]')).first().waitFor({timeout: 30000});
  if (await btn.count()) await btn.click();
  await p.locator('[data-cloud="idle"]').waitFor({timeout: 30000});
}

// ---------------- ログインと承認：ログインしていない端末は同期しない → ログイン → 申請 → 承認されたら自動で同期
{
  const out = await context({viewport: {width: 1366, height: 900}}, false);
  const op = out.page;
  await op.addInitScript(() => localStorage.setItem('__fakeGoogleLogin', JSON.stringify({uid: 'g-new', email: 'shinki@example.com', displayName: '見本 新人', providerData: [{providerId: 'google.com'}]})));
  const reqs = [];
  op.on('request', (r) => /gstatic\.com\/firebasejs|fake-firestore/.test(r.url()) && reqs.push(r.url()));
  await op.goto(`${site}/jutaku-mitsumori/index.html`);
  await goTab(op, '⚙ 設定');
  const sec = op.getByRole('region', {name: 'スマホ・パソコンの同期'});
  await sec.getByRole('button', {name: 'Google でログイン'}).waitFor({timeout: 20000});
  await op.waitForTimeout(1000);
  assert.deepEqual(reqs, [], 'まだ使っていない端末は Firebase を読まない（ボタンを押すまで）');
  assert.equal(await sec.getByLabel('合言葉').count(), 0, 'ログインしていなければ合言葉の欄を出さない');
  assert.equal(await op.locator('[data-cloud]').count(), 0, 'ログインしていなければ同期しない');
  await sec.getByRole('button', {name: 'Google でログイン'}).click();
  await sec.getByRole('button', {name: '利用を申請'}).waitFor({timeout: 20000});
  assert.equal(await sec.getByLabel('合言葉').count(), 0, '承認されていなければ合言葉の欄を出さない');
  assert.equal(await sec.getByLabel('申請する営業所').inputValue(), '行橋営業所', 'ポータルで選んだ営業所が初めから入る');
  await sec.getByLabel('お名前').fill('見本 新人');
  await sec.getByRole('button', {name: '利用を申請'}).click();
  await sec.getByText(/承認待ち/).waitFor({timeout: 20000});
  assert.equal(cloud.docs.get('accessRequests/shinki@example.com')?.data.branchName, '行橋営業所');
  await op.screenshot({path: path.join(outDir, 'cloud-0-requested.png')});
  // 管理者が承認した（受注残・進捗管理の「利用者の管理」がすることのまね）
  cloud.handle({op: 'set', path: 'members/shinki@example.com', data: {email: 'shinki@example.com', branchId: '行橋', branchName: '行橋営業所', appId: 'solar-silver-test'}});
  cloud.handle({op: 'delete', path: 'accessRequests/shinki@example.com'});
  await sec.getByRole('button', {name: '⟳ 確かめる'}).click();
  await op.locator('[data-cloud="idle"]').waitFor({timeout: 30000});
  assert.equal(await sec.getByLabel(/合言葉/).count(), 0, '合言葉はいらない');
  assert.ok(await sec.getByText('ログイン中：shinki@example.com').isVisible());
  assert.ok(cloud.docs.has('artifacts/taiyo-jutaku-u-g-new/public/data/meta/key'), 'アカウントの鍵を置く');
  // ログアウトすると、同期は止まって、ログインのボタンに戻る
  await sec.getByRole('button', {name: 'ログアウト'}).click();
  await sec.getByRole('button', {name: 'Google でログイン'}).waitFor({timeout: 20000});
  await out.ctx.close();
  cloud.handle({op: 'delete', path: 'members/shinki@example.com'});
  for (const k of [...cloud.docs.keys()]) if (k.startsWith('artifacts/taiyo-jutaku-u-g-new/')) cloud.docs.delete(k);
  log('ログイン → 申請（承認待ち）→ 承認で自動で同期（合言葉なし）→ ログアウトで戻る。ログイン・承認がなければ同期しない');
}

// ---------------- パソコン：様邸を作ってから同期を始める
const pc = await context({viewport: {width: 1366, height: 900}}, true, MEMBER, true); // 同期をやめていた端末
let p = pc.page;
await p.goto(`${site}/jutaku-mitsumori/index.html`);
await p.getByRole('region', {name: '新規作成'}).getByRole('button', {name: '＋ 行橋市', exact: true}).click();
const form = p.getByRole('form', {name: '申請書'});
await form.waitFor();
await p.keyboard.type('みほん　しちろう');
await p.keyboard.press('Enter');
await p.keyboard.type('見本 七郎');
await p.keyboard.press('Enter');
const works = form.page().locator('[data-field=\"works\"]');
await works.getByRole('combobox', {name: '写真を追加する'}).selectOption({label: '玄関'});
await p.keyboard.type('600');
await p.keyboard.press('Tab');
const png = Buffer.from(
  await p.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 800;
    c.height = 600;
    const g = c.getContext('2d');
    g.fillStyle = '#2e86c1';
    g.fillRect(0, 0, 800, 600);
    const b = await new Promise((r) => c.toBlob(r, 'image/png'));
    return [...new Uint8Array(await b.arrayBuffer())];
  }),
);
const board = p.getByRole('region', {name: '写真'});
const [chooser] = await Promise.all([p.waitForEvent('filechooser'), board.getByRole('button', {name: '📷 写真を選ぶ'}).click()]);
await chooser.setFiles([{name: '玄関.png', mimeType: 'image/png', buffer: png}]);
await board.getByRole('button', {name: '①玄関 改修前', exact: true}).locator('img').waitFor({timeout: 20000});
await p.getByRole('tab', {name: '🛁 特定福祉用具申請書'}).click();
const tk = p.frameLocator(TK);
await tk.getByLabel('種目').first().selectOption('歩行補助つえ', {timeout: 30000});
await tk.getByLabel('商品名').last().fill('見本の多点杖');
await p.waitForTimeout(1200);
await p.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
await p.getByRole('tab', {name: '📝 住宅改修申請書', selected: true}).waitFor();
await p.waitForTimeout(800);
// 同期していない端末は、上の段に ☁ を出さない・クラウドに何も送らない
assert.equal(await p.locator('[data-cloud]').count(), 0);
assert.equal([...cloud.docs.keys()].filter((k) => k.startsWith('artifacts/')).length, 0); // 承認の登録（members）のほかは何もない
await startSync(p);
await p.screenshot({path: path.join(outDir, 'cloud-1-pc-settings.png')});
// クラウドに様邸・特定福祉用具の案件・まとまり・写真。中身は暗号（お客様名・商品名が見えない）
for (let i = 0; i < 40 && ![...cloud.docs.keys()].some((k) => k.includes('/photos/')); i++) await p.waitForTimeout(250);
const paths = [...cloud.docs.keys()].filter((k) => !/^(members|accessRequests)\//.test(k)); // 承認の登録は別
const where = (c) => paths.filter((k) => new RegExp(`/public/data/${c}/`).test(k)).length;
assert.equal(where('jobs'), 1, paths.join('\n'));
assert.equal(where('sales'), 1);
assert.ok(where('keys') >= 2, paths.join('\n')); // 保存したことのあるまとまり（初めの部材リストなど、まだ保存していないものはどの端末も同じ）
assert.equal(where('photos'), 1);
assert.ok(
  paths.every((k) => k.startsWith(`artifacts/taiyo-jutaku-u-${MEMBER.uid}/public/data/`)),
  '置き場所は artifacts/taiyo-jutaku-u-<その人のアカウント>/public/data/（本人だけ）',
);
const dump = JSON.stringify(paths.map((k) => cloud.docs.get(k)));
for (const t of ['見本', '七郎', 'ミホン', '多点杖', '玄関']) assert.ok(!dump.includes(t), `クラウドに「${t}」が見える`);
log('パソコン：同期を始める（クラウドは空）→ 様邸・特定福祉用具・まとまり・写真を暗号にして送る OK');

// ---------------- スマホ：同じアカウントで開くだけ（合言葉なし）→ 様邸・写真・特定福祉用具が入る
const phone = await context({
  viewport: {width: 390, height: 844},
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
});
const s = phone.page;
await s.goto(`${site}/jutaku-mitsumori/index.html`);
await s.getByRole('region', {name: '新規作成'}).waitFor();
await s.locator('[data-cloud="idle"]').waitFor({timeout: 30000}); // 何も押さずに同期
await startSync(s);
await s.screenshot({path: path.join(outDir, 'cloud-2-phone-settings.png')});
await openList(s);
const sRow = s.getByRole('row').filter({has: s.getByRole('cell', {name: '見本 七郎様邸', exact: true})});
await sRow.waitFor({timeout: 30000});
await sRow.getByRole('cell', {name: '見本 七郎様邸', exact: true}).click();
await s.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
const sForm = s.getByRole('form', {name: '申請書'});
await sForm.waitFor();
assert.equal(await sForm.page().locator('[data-field=\"works\"]').getByRole('listitem', {name: '①玄関'}).getByLabel('長さ（mm）').inputValue(), '600');
await s.getByRole('region', {name: '写真'}).getByRole('button', {name: '①玄関 改修前', exact: true}).locator('img').waitFor({timeout: 30000});
await s.getByRole('tab', {name: '🛁 特定福祉用具申請書'}).click();
const sTk = s.frameLocator(TK);
await sTk.getByLabel('商品名').first().waitFor({timeout: 30000});
assert.equal(await sTk.getByLabel('商品名').first().inputValue(), '見本の多点杖');
await s.screenshot({path: path.join(outDir, 'cloud-3-phone-job.png')});
log('スマホ：同じアカウントで開くだけで同期（合言葉なし）→ 様邸・箇所・写真・特定福祉用具の商品がそのまま入る OK');

// ---------------- スマホで直す → パソコンの画面に読み直さずに入る（パソコンは様邸の申請書を開いたまま）
await goTab(p, '📝 見積もり・申請書を作成する');
await p.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
await p.getByRole('form', {name: '申請書'}).getByLabel('被保険者氏名').waitFor();
await s.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
await s.getByRole('tab', {name: '📝 住宅改修申請書', selected: true}).waitFor();
await sForm.getByLabel('被保険者氏名').fill('見本 七郎（スマホで直した）');
await sForm.getByLabel('被保険者氏名').press('Tab');
const pcName = p.getByRole('form', {name: '申請書'}).getByLabel('被保険者氏名');
for (let i = 0; i < 120 && (await pcName.inputValue()) !== '見本 七郎（スマホで直した）'; i++) await p.waitForTimeout(250);
assert.equal(await pcName.inputValue(), '見本 七郎（スマホで直した）');
log('スマホで直す → パソコンの画面に読み直さなくても入る OK');

// ---------------- パソコンで新しい様邸 → スマホの一覧に入る
await goTab(p, '📝 見積もり・申請書を作成する');
await p.getByRole('region', {name: '新規作成'}).getByRole('button', {name: '＋ 行橋市', exact: true}).click();
await p.getByRole('form', {name: '申請書'}).waitFor();
await p.keyboard.type('みほん　はちろう');
await p.keyboard.press('Enter');
await p.keyboard.type('見本 八郎');
await p.keyboard.press('Enter');
await p.waitForTimeout(600);
await openList(s);
await s
  .getByRole('row')
  .filter({has: s.getByRole('cell', {name: '見本 八郎様邸', exact: true})})
  .waitFor({timeout: 30000});
assert.match(await s.locator('[data-cloud]').innerText(), /☁ 同期済み/);
await s.screenshot({path: path.join(outDir, 'cloud-4-phone-list.png')});
log('パソコンで新しい様邸 → スマホの一覧に入る OK');

// ---------------- 前の版で合言葉を決めて同期していた人：その合言葉を1回だけ（ちがう合言葉では始めない）→ ほかの端末は合言葉なし
{
  const MAE = {uid: 'g-mae', email: 'mae@example.com', displayName: '見本 前田', providerData: [{providerId: 'google.com'}]};
  cloud.handle({op: 'set', path: `members/${MAE.email}`, data: {email: MAE.email, branchId: '行橋', branchName: '行橋営業所', appId: 'solar-silver-test'}});
  // 前の版が置いた合言葉の確かめ（meta/check）：合言葉から作った鍵で決まった文を暗号にしたもの（cloud/crypto.ts と同じ作り方）
  const te = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', te.encode(PASS.normalize('NFKC').trim()), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: te.encode('taiyo-jutaku-cloud/v1'), iterations: 310000}, base, 384));
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: te.encode('meta/check')}, key, te.encode('taiyo-jutaku-check-v1')));
  const sealed = new Uint8Array([1, ...iv, ...body]);
  cloud.handle({op: 'set', path: `artifacts/taiyo-jutaku-u-${MAE.uid}/public/data/meta/check`, data: {v: {__b: Buffer.from(sealed).toString('base64')}}});
  const again = await context({viewport: {width: 1280, height: 860}}, true, MAE);
  const ap = again.page;
  await ap.goto(`${site}/jutaku-mitsumori/index.html`);
  await goTab(ap, '⚙ 設定');
  const sec2 = ap.getByRole('region', {name: 'スマホ・パソコンの同期'});
  await sec2.getByText(/合言葉を覚えていれば/).waitFor({timeout: 30000});
  await sec2.getByLabel('合言葉').fill('ちがう合言葉ですよ');
  await sec2.getByRole('button', {name: '☁ 同期を始める'}).click();
  await ap.getByText(/合言葉がちがいます/).first().waitFor({timeout: 30000});
  await sec2.getByLabel('合言葉').fill(PASS);
  await sec2.getByRole('button', {name: '☁ 同期を始める'}).click();
  await ap.getByRole('dialog', {name: '同期を始める'}).getByRole('button', {name: '同期を始める'}).click();
  await ap.locator('[data-cloud="idle"]').waitFor({timeout: 30000});
  assert.ok(cloud.docs.has(`artifacts/taiyo-jutaku-u-${MAE.uid}/public/data/meta/key`), '合言葉の鍵をアカウントの鍵として置く');
  await again.ctx.close();
  // 次の端末は合言葉なしで
  const next = await context({viewport: {width: 1280, height: 860}}, true, MAE);
  await next.page.goto(`${site}/jutaku-mitsumori/index.html`);
  await next.page.locator('[data-cloud="idle"]').waitFor({timeout: 30000});
  await next.ctx.close();
  log('前の版の合言葉の人：1回だけ合言葉（ちがう合言葉では始めない）→ ほかの端末は合言葉なしで同期 OK');

  // ---- 前の版で合言葉を決めて同期していたパソコン（アカウントの鍵がクラウドにない）→ スマホは合言葉を待って止まっていた
  //      （2026-12-04 ユーザーの報告「携帯で見たときに同期されていません」）。パソコンで開くと自動でアカウントの鍵にのりかえ、スマホも合言葉なしで同期する
  const KYU = {uid: 'g-kyu', email: 'kyu@example.com', displayName: '見本 九郎', providerData: [{providerId: 'google.com'}]};
  cloud.handle({op: 'set', path: `members/${KYU.email}`, data: {email: KYU.email, branchId: '行橋', branchName: '行橋営業所', appId: 'solar-silver-test'}});
  const KSP = `artifacts/taiyo-jutaku-u-${KYU.uid}/public/data`;
  cloud.handle({op: 'set', path: `${KSP}/meta/check`, data: {v: {__b: Buffer.from(sealed).toString('base64')}}});
  const oldPc = await context({viewport: {width: 1280, height: 860}}, true, KYU);
  const op2 = oldPc.page;
  await op2.goto(`${site}/jutaku-mitsumori/index.html`);
  await goTab(op2, '⚙ 設定');
  const sec3 = op2.getByRole('region', {name: 'スマホ・パソコンの同期'});
  await sec3.getByLabel('合言葉').fill(PASS);
  await sec3.getByRole('button', {name: '☁ 同期を始める'}).click();
  await op2.getByRole('dialog', {name: '同期を始める'}).getByRole('button', {name: '同期を始める'}).click();
  await op2.locator('[data-cloud="idle"]').waitFor({timeout: 30000});
  await goTab(op2, '📝 見積もり・申請書を作成する');
  await op2.getByRole('region', {name: '新規作成'}).getByRole('button', {name: '＋ 行橋市', exact: true}).click();
  await op2.getByRole('form', {name: '申請書'}).waitFor();
  await op2.keyboard.type('みほん　くろう');
  await op2.keyboard.press('Enter');
  await op2.keyboard.type('見本 九郎');
  await op2.keyboard.press('Enter');
  const jobDocs = () => [...cloud.docs.keys()].filter((k) => k.startsWith(`${KSP}/jobs/`));
  for (let i = 0; i < 120 && jobDocs().length === 0; i++) await op2.waitForTimeout(250);
  await op2.waitForTimeout(2500);
  // 前の版のまま（この端末の鍵はアカウントの鍵の印がない・クラウドにアカウントの鍵がない）にする
  await op2.evaluate(
    () =>
      new Promise((res, rej) => {
        const r = indexedDB.open('taiyo-jutaku-cloud', 1);
        r.onsuccess = () => {
          const t = r.result.transaction('config', 'readwrite');
          const st = t.objectStore('config');
          const g = st.get('config');
          g.onsuccess = () => {
            const c = g.result;
            delete c.acct;
            st.put(c, 'config');
          };
          t.oncomplete = () => res(undefined);
          t.onerror = () => rej(t.error);
        };
        r.onerror = () => rej(r.error);
      }),
  );
  cloud.handle({op: 'delete', path: `${KSP}/meta/key`});
  const oldVer = jobDocs().map((k) => cloud.docs.get(k)?.ver ?? JSON.stringify(cloud.docs.get(k)));
  // スマホ：合言葉を待って止まる（前のまま）
  const ph = await context({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true}, true, KYU);
  const pp = ph.page;
  await pp.goto(`${site}/jutaku-mitsumori/index.html`);
  await goTab(pp, '⚙ 設定');
  await pp.getByRole('region', {name: 'スマホ・パソコンの同期'}).getByText(/その端末（パソコンなど）でこのアプリを一度開くと/).waitFor({timeout: 30000});
  // パソコンで開く → 自動でのりかえ（新しい鍵を置き、様邸を送り直す）
  const pc3 = oldPc;
  await pc3.page.reload();
  for (let i = 0; i < 160 && !cloud.docs.has(`${KSP}/meta/key`); i++) await pc3.page.waitForTimeout(250);
  assert.ok(cloud.docs.has(`${KSP}/meta/key`), 'パソコンがアカウントの鍵を置く');
  await pc3.page.locator('[data-cloud="idle"]').waitFor({timeout: 30000});
  for (let i = 0; i < 120 && same(oldVer, jobDocs().map((k) => cloud.docs.get(k)?.ver ?? JSON.stringify(cloud.docs.get(k)))); i++) await pc3.page.waitForTimeout(250);
  // スマホ：画面に戻ると（1分ごとにも）確かめ直して、合言葉なしで同期を始める
  await pp.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await pp.locator('[data-cloud="idle"]').waitFor({timeout: 30000});
  await openList(pp);
  await pp.getByRole('row').filter({has: pp.getByRole('cell', {name: '見本 九郎様邸', exact: true})}).first().waitFor({timeout: 30000});
  await pp.screenshot({path: path.join(outDir, 'cloud-5-phone-after-rekey.png')});
  await pc3.ctx.close();
  await ph.ctx.close();
  log('前の版の合言葉のパソコン → 開くとアカウントの鍵にのりかえ → スマホも合言葉なしで同期 OK');
}

// ---------------- ほかの人（別のアカウント）の端末には入らない。同期をやめても、この端末のデータは消えない
const OTHER = {uid: 'g-tanin', email: 'tanin@example.com', displayName: '見本 他人', providerData: [{providerId: 'google.com'}]};
cloud.handle({op: 'set', path: `members/${OTHER.email}`, data: {email: OTHER.email, branchId: '行橋', branchName: '行橋営業所', appId: 'solar-silver-test'}});
const other = await context({viewport: {width: 1280, height: 860}}, true, OTHER);
const o = other.page;
await o.goto(`${site}/jutaku-mitsumori/index.html`);
await o.getByRole('region', {name: '新規作成'}).waitFor();
await startSync(o); // ほかの人のアカウントなら別の置き場所
await openList(o);
await o.waitForTimeout(1500);
assert.equal(await o.getByRole('cell', {name: '見本 七郎様邸', exact: true}).count(), 0);
assert.ok([...cloud.docs.keys()].some((k) => k.startsWith(`artifacts/taiyo-jutaku-u-${OTHER.uid}/`)));
await goTab(s, '⚙ 設定');
const sec = s.getByRole('region', {name: 'スマホ・パソコンの同期'});
await sec.getByRole('button', {name: 'この端末の同期をやめる'}).click();
await s.getByRole('dialog', {name: 'この端末の同期をやめますか？'}).getByRole('button', {name: '同期をやめる'}).click();
await sec.getByRole('button', {name: '☁ 同期を始める'}).waitFor();
assert.equal(await s.locator('[data-cloud]').count(), 0);
// 開き直しても、やめた端末は自動では始めない
await s.reload();
await s.getByRole('region', {name: '新規作成'}).or(s.getByRole('navigation', {name: '画面'})).first().waitFor();
await s.waitForTimeout(1500);
assert.equal(await s.locator('[data-cloud]').count(), 0);
await openList(s);
await s
  .getByRole('row')
  .filter({has: s.getByRole('cell', {name: '見本 八郎様邸', exact: true})})
  .waitFor();
log('ほかの人のアカウントの端末には入らない・同期をやめてもこの端末のデータは残る・開き直しても自動では始めない OK');

await browser.close();
console.log(errors.length ? `\nERRORS:\n${errors.join('\n')}` : '\nERRORS: なし');
if (errors.length) process.exit(1);
