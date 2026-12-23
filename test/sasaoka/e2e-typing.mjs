// 同期しながら申請書に入力しても、前に入れた文字が消えない・戻らない（ユーザーの「申請書で他の場所を入力したら文字が消えてしまう。絶対に修正」2026-12-23）
//   知らせが遅れて届く回線（3秒）で、欄を順に打つ。そのあいだ、もう1台が同じ様邸を直す。打った字を 50ms ごとに見る
//   特定福祉用具の納品写真（1MiB をこえる案件）も、もう1台に入る（ユーザーの「同期も上手く出来ていません」）
// usage: node e2e-typing.mjs <サイトのURL> <出力フォルダ>
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import {fakeCloud, MEMBER, useFakeFirebase} from './fakeFirebase.mjs';
import {oldList} from './more.mjs';
const [site] = process.argv.slice(2);
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];
async function open(cloud, slow = 0) {
  const ctx = await browser.newContext({locale: 'ja-JP', viewport: {width: 1366, height: 900}});
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  await useFakeFirebase(ctx, cloud);
  await ctx.addInitScript(([u, ms]) => {
    localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'}));
    localStorage.setItem('__fakeGoogleUser', JSON.stringify(u));
    localStorage.setItem('taiyo-jutaku-cloud-account', u.email);
    const f = window.fetch;
    window.fetch = async (...a) => {
      const r = await f(...a);
      if (ms && typeof a[1]?.body === 'string' && a[1].body.includes('"op":"query"')) {
        const t = await r.text();
        await new Promise((ok) => setTimeout(ok, ms));
        return new Response(t);
      }
      return r;
    };
  }, [MEMBER, slow]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => void d.accept());
  await page.goto(`${site}/jutaku-mitsumori/index.html`);
  await page.locator('[data-cloud="idle"]').first().waitFor({timeout: 40000});
  return page;
}
const newCloud = () => {
  const c = fakeCloud();
  c.handle({op: 'set', path: `members/${MEMBER.email}`, data: {email: MEMBER.email, branchName: '行橋営業所'}});
  return c;
};
async function create(p, insurer) {
  await p.getByRole('region', {name: '新規作成'}).getByRole('button', {name: `＋ ${insurer}`, exact: true}).click();
  const form = p.getByRole('form', {name: '申請書'});
  await form.waitFor();
  await form.getByLabel('被保険者氏名').fill('見本 花子');
  await p.waitForTimeout(2500);
  return form;
}
async function openJob(p) {
  const name = p.getByText(/見本 花子/).filter({visible: true}).first();
  await name.waitFor({timeout: 20000}).catch(async () => { await oldList(p); });
  await p.getByText(/見本 花子/).filter({visible: true}).first().click();
  await p.locator('[data-job-tabs]').waitFor();
}

async function typing(insurer) {
  const cloud = newCloud();
  const p = await open(cloud, 3000);
  const form = await create(p, insurer);
  const other = await open(cloud);
  await openJob(other);
  const oform = other.getByRole('form', {name: '申請書'});
  await oform.waitFor();
  const boxes = await form.locator('input[type=text], input[type=tel], input:not([type]), textarea').evaluateAll((els) =>
    els.map((e, i) => [i, e.getAttribute('aria-label') ?? '', e.offsetParent !== null && !e.disabled && !e.readOnly && !e.value]).filter((x) => x[2]));
  await form.evaluate((f) => {
    window.__want = new Map();
    window.__lost = [];
    setInterval(() => { for (const [e, v] of window.__want) if (e.isConnected && e.value !== v && document.activeElement !== e) window.__lost.push([e.getAttribute('aria-label'), v, e.value]); }, 50);
    window.__fields = [...f.querySelectorAll('input[type=text], input[type=tel], input:not([type]), textarea')];
  });
  let n = 0;
  const pick = boxes.filter(([, l]) => /電話|所有者|関係|住所|生年月日|年$|月$|日$|改修場所|メモ|担当|事業|連絡/.test(l)).slice(0, 14);
  for (const [i, label] of pick) {
    await p.evaluate((i) => window.__fields[i].focus(), i);
    await p.keyboard.type(/年|月|日/.test(label) ? '5' : /電話|連絡/.test(label) ? '0930000000' : '見本の文字', {delay: 60});
    await p.keyboard.press('Tab');
    await p.waitForTimeout(500);
    await p.evaluate((i) => { const e = window.__fields[i]; window.__want.set(e, e.value); }, i);
    if (++n === 4) await oform.getByLabel('被保険者氏名').fill('見本 花子（もう1台）');
    await p.waitForTimeout(700);
  }
  await p.waitForTimeout(8000);
  const lost = await p.evaluate(() => window.__lost);
  assert.deepEqual(lost.slice(0, 3), [], `${insurer}：打った文字が消えた・戻った`);
  assert.equal(await form.getByLabel('被保険者氏名').inputValue(), '見本 花子（もう1台）');
  // もう1台も同じ
  const val = (f) => f.locator('input[aria-label], textarea[aria-label]').evaluateAll((e) => e.map((x) => [x.getAttribute('aria-label'), x.value]));
  assert.deepEqual(await val(oform), await val(form), `${insurer}：2台の中身がちがう`);
  await p.reload();
  await form.waitFor();
  assert.deepEqual(await val(form), await val(oform), `${insurer}：読み込み直すと消えた`);
  console.log('•', insurer, `${n}つの欄を入力して、消えた文字 0・2台とも同じ・読み込み直しても残る OK`);
}

async function photos() {
  const cloud = newCloud();
  const p = await open(cloud);
  await create(p, '苅田町');
  await p.getByRole('tab', {name: '🛁 特定福祉用具申請書'}).click();
  const tk = p.frameLocator('iframe[data-tokutei]');
  await tk.getByLabel('商品名', {exact: true}).last().fill('シャワーチェア 見本A');
  const jpg = await p.evaluate(async () => {
    const c = document.createElement('canvas');
    [c.width, c.height] = [1400, 1000];
    const g = c.getContext('2d');
    const d = g.createImageData(1400, 1000);
    for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : Math.random() * 255;
    g.putImageData(d, 0, 0);
    return (await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9))).arrayBuffer().then((b) => [...new Uint8Array(b)]);
  });
  const [ch] = await Promise.all([p.waitForEvent('filechooser'), tk.locator('[data-add-photo]').first().click()]);
  await ch.setFiles([1, 2].map((n) => ({name: `${n}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(jpg)})));
  await tk.locator('[data-photo]').nth(1).waitFor({timeout: 30000});
  await p.waitForTimeout(6000);
  await p.locator('[data-cloud="idle"]').first().waitFor({timeout: 30000});
  const q = await open(cloud);
  await openJob(q);
  await q.getByRole('tab', {name: '🛁 特定福祉用具申請書'}).click();
  await q.frameLocator('iframe[data-tokutei]').locator('[data-photo]').nth(1).waitFor({timeout: 30000});
  console.log('• 納品写真2枚（1MiB をこえる案件）が、もう1台にも入る OK');
}
const r = await Promise.allSettled([typing('苅田町'), typing('福岡市'), photos()]);
for (const x of r) if (x.status === 'rejected') console.log('NG', String(x.reason?.message ?? x.reason).slice(0, 500));
await browser.close();
assert.deepEqual(errors, []);
assert.ok(r.every((x) => x.status === 'fulfilled'));
console.log('e2e-typing: all OK');
