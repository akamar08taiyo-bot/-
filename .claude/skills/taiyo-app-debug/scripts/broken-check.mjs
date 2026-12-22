// 保存したデータの一部がこわれていても開けるか：サンプルの様邸の値を4つずつ、でたらめなもの（null・配列・大きすぎる数など）に替えて開き直し、4つのタブを開く。
// 1回目は何もこわさない（ここで NG なら道具の方を疑う）。同じ種なら毎回同じこわし方。
// usage: node broken-check.mjs <サイト> [種 1] [回数 12]
import {errors, finish, launch, sample, SIZES} from './lib.mjs';

const [site, seed0 = '1', times = '12'] = process.argv.slice(2);
let seed = Number(seed0);
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const app = `${site}/jutaku-mitsumori`;
const browser = await launch();
const {page} = await sample(browser, site, SIZES.pc);
await page.waitForTimeout(900); // 自動保存を待つ

/** この端末の保存場所（kv）を読む・書く */
const kv = (op, key, value) =>
  page.evaluate(
    ([op, key, value]) =>
      new Promise((ok, ng) => {
        const q = indexedDB.open('taiyo-sasaoka-shikiri');
        q.onerror = () => ng(q.error);
        q.onsuccess = () => {
          const t = q.result.transaction('kv', 'readwrite');
          const r = op === 'get' ? t.objectStore('kv').get(key) : t.objectStore('kv').put(value, key);
          t.oncomplete = () => (q.result.close(), ok(op === 'get' ? r.result : null));
          t.onerror = () => ng(t.error);
        };
      }),
    [op, key, value],
  );
const base = {jobs: await kv('get', 'jobs'), settings: await kv('get', 'settings')};
if (!base.jobs?.length) throw new Error('サンプルの様邸が保存されていない');
const paths = (v, p = []) => (v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [[...p, k], ...paths(x, [...p, k])]) : []);
const BAD = [null, 0, -1, 'x', '', [], {}, [null], true, 999999999];

async function tour() {
  await page.getByRole('button', {name: /見積書の一覧を開く/}).click({timeout: 6000});
  await page.getByRole('main').getByText(/山田様邸/).first().click({timeout: 3000});
  await page.getByRole('group', {name: '保存・印刷'}).waitFor({timeout: 4000});
  for (const t of ['📝 住宅改修申請書', '📋 工事見積書', '📄 理由書', '📐 平面図']) {
    await page.getByRole('tab', {name: t}).click({timeout: 3000});
    await page.waitForTimeout(120);
  }
  return (await page.evaluate(() => document.body.innerText.match(/.{0,15}(NaN|undefined|\[object|Infinity).{0,15}/)))?.[0] ?? '';
}
const found = [];
for (let i = 0; i <= Number(times); i++) {
  const data = structuredClone(base);
  const key = rnd() < 0.8 ? 'jobs' : 'settings';
  const how = [];
  for (let k = 0; k < (i ? 4 : 0); k++) {
    // お客様名はこわさない（一覧から様邸を探せなくなる。道具のつごう）。箇所の一覧がまるごと数や文字になる形も、
    // その様邸だけ一覧に出なくなるが、実際には起きないので見送った（2026-12-22）
    const list = paths(data[key]).filter((p) => !['id', 'customer', 'places'].includes(p.at(-1)));
    const p = list[Math.floor(rnd() * list.length)];
    const o = p?.slice(0, -1).reduce((x, n) => x?.[n], data[key]);
    if (!o || typeof o !== 'object') continue;
    o[p.at(-1)] = BAD[Math.floor(rnd() * BAD.length)];
    how.push(`${p.join('.')}=${JSON.stringify(o[p.at(-1)])}`);
  }
  const before = errors.length;
  await page.goto(`${app}/version.json`); // アプリを閉じてから書きかえる
  await kv('put', key, data[key]);
  await page.goto(`${app}/index.html`);
  const r = await tour().catch((e) => '開けない：' + e.message.split('\n')[0]);
  if (r || errors.length > before) found.push(`${i ? how.join(' ') : '（何もこわしていない）'} → ${r || errors[before]}`);
  await page.goto(`${app}/version.json`);
  await kv('put', key, base[key]);
}
await finish(browser, `こわれたデータ ${times}回（種 ${seed0}）`, found);
