// 「会社のパソコンと同期できていません」（ユーザーの指示 2026-12-23）：理由と「再試行」を出し、ネットが戻る・時間がたつと自分で同期して消える。
//   前からの様邸2件がある2台で：同期の前に端末とクラウドの控えを取る → 確かめ用の1件を作って両方向に反映 → ネットを切って2台とも直す → 戻すと両方の直しが残る
//   → 「再試行」→ 確かめ用の1件だけ消す → 前からの2件は作業前の控えと同じ
// usage: node e2e-resync.mjs <サイトのURL> <出力フォルダ>
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import path from 'node:path';
import {fakeCloud, MEMBER, useFakeFirebase} from './fakeFirebase.mjs';
const [site, out] = process.argv.slice(2);
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const cloud = fakeCloud();
cloud.handle({op: 'set', path: `members/${MEMBER.email}`, data: {email: MEMBER.email, branchName: '行橋営業所'}});
const errors = [];
async function device(viewport) {
  const ctx = await browser.newContext({locale: 'ja-JP', viewport});
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  await useFakeFirebase(ctx, cloud);
  await ctx.addInitScript((u) => {
    localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'}));
    localStorage.setItem('__fakeGoogleUser', JSON.stringify(u));
    localStorage.setItem('taiyo-jutaku-cloud-account', u.email);
    localStorage.setItem('__forceLoginGate', '1');
  }, MEMBER);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (d) => void d.accept());
  await p.goto(`${site}/jutaku-mitsumori/index.html`);
  await p.locator('[data-sync-button="idle"]').waitFor({timeout: 40000});
  return {ctx, p};
}
const read = (p, name, key) => p.evaluate(([name, key]) => new Promise((ok, no) => {
  const r = indexedDB.open(name);
  r.onerror = () => no(r.error);
  r.onsuccess = () => {
    const s = r.result.transaction('kv').objectStore('kv');
    const g = key ? s.get(key) : s.getAll();
    g.onsuccess = () => (r.result.close(), ok(g.result));
  };
}), [name, key]);
const jobs = async (p) => new Map(((await read(p, 'taiyo-sasaoka-shikiri', 'jobs')) ?? []).map((j) => [j.id, j]));
const until = async (fn, msg, ms = 20000) => { const t = Date.now(); while (!(await fn())) { if (Date.now() - t > ms) throw new Error(msg); await new Promise((r) => setTimeout(r, 200)); } };
const byName = async (p, n) => [...(await jobs(p)).values()].find((j) => j.customer === n);
async function make(p, insurer, name) {
  await p.getByRole('region', {name: '新規作成'}).getByRole('button', {name: `＋ ${insurer}`, exact: true}).click();
  await p.getByRole('form', {name: '申請書'}).getByLabel('被保険者氏名').fill(name);
  await until(() => byName(p, name), '保存されない');
}
const home = (p) => p.goto(`${site}/jutaku-mitsumori/index.html`);
const openIt = async (p, n) => {
  const id = (await byName(p, n)).id;
  await p.goto(`${site}/jutaku-mitsumori/version.json`);
  await p.goto(`${site}/jutaku-mitsumori/index.html#job=${id}&view=shinsei`);
  await p.getByRole('form', {name: '申請書'}).waitFor();
};
const idle = (p) => p.locator('[data-sync-button="idle"]').waitFor({timeout: 45000});

const A = await device({width: 1366, height: 900});
await make(A.p, '苅田町', '見本 花子');
await home(A.p);
await make(A.p, '行橋市', '見本 太郎');
await until(() => [...cloud.docs.keys()].filter((k) => k.includes('/jobs/')).length === 2, '送られない');
const B = await device({width: 1366, height: 900});
await until(async () => (await jobs(B.p)).size === 2, 'もう1台に入らない');
const before = [await jobs(A.p), await jobs(B.p)];
// 控え：B は始めるとき、クラウドに2件あった
const kept = (await read(B.p, 'taiyo-jutaku-backup'))[0];
assert.equal(kept.cloud.jobs.length, 2);
assert.ok(kept.device);
console.log('• 同期の前に、端末とクラウドの控えを取る OK');

// 確かめ用の1件：A → B、B → A
await home(A.p);
await make(A.p, '苅田町', '確認用 一郎');
await until(() => byName(B.p, '確認用 一郎'), 'A → B に入らない');
await openIt(B.p, '確認用 一郎');
await idle(B.p);
const f = (d) => d.p.getByRole('form', {name: '申請書'});
await f(B).getByLabel('住所', {exact: true}).fill('福岡県見本市1');
await until(async () => (await byName(A.p, '確認用 一郎')).address === '福岡県見本市1', 'B → A に入らない');
console.log('• 確かめ用の1件が両方向に反映 OK');

// ネットを切る（A のブラウザごと）→ 2台とも直す → 戻す
await A.ctx.setOffline(true);
const bad = A.p.locator('[data-sync-button="offline"]');
await bad.getByText('ネットにつながっていません').waitFor({timeout: 5000});
await A.p.getByRole('button', {name: '再試行'}).waitFor();
await A.p.screenshot({path: path.join(out, 'resync-offline.png')});
await f(A).getByLabel('被保険者氏名').fill('確認用 一郎（切れている間）');
await f(B).getByLabel('住所', {exact: true}).fill('福岡県見本市2');
await A.p.waitForTimeout(3000);
await A.ctx.setOffline(false);
await idle(A.p);
for (const d of [A, B]) await until(async () => { const j = await byName(d.p, '確認用 一郎（切れている間）'); return j?.address === '福岡県見本市2'; }, '切れている間の直しが片方消えた');
assert.equal(await A.p.getByRole('button', {name: '再試行'}).count(), 0);
console.log('• ネットを切る → 理由と再試行 → 戻すと自動で消え、2台の直しが両方残る OK');

// クラウドが失敗する → 「再試行」／自動でやり直す
cloud.offline = true;
await f(A).getByLabel('住所', {exact: true}).fill('福岡県見本市3');
await bad.waitFor();
cloud.offline = false;
await A.p.getByRole('button', {name: '再試行'}).click();
await idle(A.p);
await until(async () => (await byName(B.p, '確認用 一郎（切れている間）'))?.address === '福岡県見本市3', '再試行で送られない');
cloud.offline = true;
await f(A).getByLabel('住所', {exact: true}).fill('福岡県見本市4');
await bad.waitFor();
cloud.offline = false;
await idle(A.p); // 何もしない
await until(async () => (await byName(B.p, '確認用 一郎（切れている間）'))?.address === '福岡県見本市4', '自動で送られない');
console.log('• 「再試行」・自動のやり直しで、できなかった間の入力が送られる OK');

// 確かめ用の1件だけ消す
const id = (await byName(A.p, '確認用 一郎（切れている間）')).id;
await A.p.goto(`${site}/jutaku-mitsumori/version.json`);
await A.p.evaluate((id) => new Promise((ok) => { const r = indexedDB.open('taiyo-sasaoka-shikiri'); r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'); const s = t.objectStore('kv'); const g = s.get('jobs'); g.onsuccess = () => { s.put(g.result.filter((j) => j.id !== id), 'jobs'); s.put('test', 'stamp:jobs'); }; t.oncomplete = () => (r.result.close(), ok()); }; }), id);
await home(A.p);
await idle(A.p);
await until(async () => (await jobs(B.p)).size === 2, 'B から消えない');
// 空の欄はアプリが保存のたびに足すので、入っている中身だけを比べる（消えた・変わった・増えたものがない）
const filled = (v) => (Array.isArray(v) ? v.map(filled) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, filled(x)]).filter(([, x]) => x !== null && x !== '' && x !== undefined && !(typeof x === 'object' && !Object.keys(x).length)).sort()) : v);
for (const [n, d] of [A, B].entries()) assert.deepEqual(filled(Object.fromEntries(await jobs(d.p))), filled(Object.fromEntries(before[n])), '前からの様邸が変わった');
console.log('• 確かめ用の1件だけ消え、前からの2件は作業前と同じ OK');
assert.deepEqual(errors, []);
await browser.close();
console.log('e2e-resync: all OK');
