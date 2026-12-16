// 写真貼付用紙の枠に写真を足して並べる（ユーザーの指示「追加で写真を追加できる機能もつける」2026-10-29。北九州市の完了報告書（写真）のプレビューで、
// 改修後の枠に縦の写真が1枚入って左右が空いていた）。usePhotoActions の add・photoTile.ts・photos.ts の composeTiles：
//   1. プレビューの写真を押す → 道具の「＋ 追加」→ 縦の写真をもう1枚 → 同じ枠に横に2枚並んだ1枚の写真になる（枠の中で写真が大きく見える）。撮影日はそのまま
//   2. 写真の欄の枠の下の「＋ 写真を追加」で2枚まとめて足す（1回に並べるのは、いまの写真と足す写真の4枚まで）
//   3. Excel の写真貼付用紙にも並べた写真が入る
//   4. スマホ（390px）：道具の「＋ 追加」が画面に入る
// usage: node e2e-photoadd.mjs <サイトのURL> <出力フォルダ>
const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {strFromU8, unzipSync} from 'fflate';
import {excelSave} from './e2eDocs.mjs';
import {waitUntil} from './more.mjs';

const [site, outDir = 'e2e-out'] = process.argv.slice(2);
mkdirSync(outDir, {recursive: true});
const log = (...a) => console.log('•', ...a);
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];

/** サンプルの様邸を北九州市にして、申請書のタブを開く（plain なら行橋市のまま＝改修前と改修後を合わせない） */
async function open(opt, plain = false) {
  const ctx = await browser.newContext({...opt, locale: 'ja-JP'});
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  await ctx.addInitScript(() => localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})));
  const page = await ctx.newPage();
  // 写真の日付の読み取りの部品（jsDelivr）はテストでは読まない（読めないお知らせは除く）
  page.on('pageerror', (e) => !/jsdelivr/.test(e.message) && errors.push('pageerror: ' + e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(`${site}/jutaku-mitsumori/index.html`);
  await page.getByRole('button', {name: /サンプルで試す/}).click();
  await page.getByRole('cell', {name: /（サンプル）山田様邸/}).click();
  await page.getByRole('tab', {name: '📝 住宅改修申請書'}).click();
  const form = page.getByRole('form', {name: '申請書'});
  await form.waitFor();
  if (plain) return {ctx, page, preview: page.getByLabel('申請書のプレビュー'), board: page.getByRole('region', {name: '写真'})};
  await form.getByLabel('住所', {exact: true}).fill('福岡県北九州市小倉北区見本町1-2-3');
  await page.getByRole('button', {name: '保険者を北九州市にする'}).click();
  const preview = page.getByLabel('申請書のプレビュー');
  await preview.getByRole('group', {name: '完了報告書（写真）', exact: true}).waitFor();
  return {ctx, page, preview, board: page.getByRole('region', {name: '写真'})};
}

/** 色のついた写真（PNG）をブラウザで作る：w×h、色 */
const makePhoto = (page, w, h, color) =>
  page.evaluate(
    async ({w, h, color}) => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [w, h];
      const g = c.getContext('2d');
      g.fillStyle = color;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffffff';
      g.fillRect(w * 0.4, h * 0.1, w * 0.2, h * 0.8);
      const b = await new Promise((r) => c.toBlob(r, 'image/png'));
      return [...new Uint8Array(await b.arrayBuffer())];
    },
    {w, h, color},
  );
const file = async (page, name, w, h, color) => ({name, mimeType: 'image/png', buffer: Buffer.from(await makePhoto(page, w, h, color))});
/** 画像の大きさ（読み込みを待つ） */
const natural = (img) =>
  img.evaluate(async (el) => {
    await el.decode().catch(() => {});
    return {w: el.naturalWidth, h: el.naturalHeight, src: el.src};
  });

// ---------------- 1〜3. パソコン
{
  const {ctx, page, preview, board} = await open({viewport: {width: 1366, height: 900}});
  // ①玄関の改修後に縦の写真を入れる（写真の欄の空いた枠を押して選ぶ）
  {
    const [ch] = await Promise.all([page.waitForEvent('filechooser'), board.getByRole('button', {name: '①玄関 改修後', exact: true}).click()]);
    await ch.setFiles([await file(page, 'after1.png', 900, 1200, '#2563eb')]);
  }
  const done = preview.getByRole('group', {name: '完了報告書（写真）', exact: true});
  const pv = done.getByRole('button', {name: '写真貼付用紙①の改修後', exact: true});
  await pv.locator('img').waitFor();
  const one = await natural(pv.locator('img'));
  assert.ok(one.h > one.w, `縦の写真 ${JSON.stringify(one)}`);
  const frameBox = await pv.boundingBox();
  const shownOne = await pv.locator('div').first().boundingBox();
  // プレビューの写真を押す → 道具の「＋ 追加」
  await pv.click();
  // 北九州市は改修後の写真が内容報告書（写真）の「改修後のイメージ図」にも出る。道具は押した完了報告書の枠だけに出る
  const tools = done.getByRole('toolbar', {name: '写真貼付用紙①の改修後の向き・大きさ'});
  await tools.waitFor();
  assert.equal(await page.getByRole('toolbar', {name: '写真貼付用紙①の改修後の向き・大きさ'}).count(), 1);
  await page.screenshot({path: path.join(outDir, 'photoadd-1-tools.png')});
  {
    const [ch] = await Promise.all([page.waitForEvent('filechooser'), tools.getByRole('button', {name: '＋ 追加'}).click()]);
    await ch.setFiles([await file(page, 'after2.png', 900, 1200, '#16a34a')]);
  }
  await page.waitForFunction((src) => document.querySelector('[aria-label="写真貼付用紙①の改修後"] img')?.src !== src, one.src, {timeout: 10000});
  const two = await natural(pv.locator('img'));
  assert.ok(two.w > two.h * 1.2, `横に2枚並んだ写真 ${JSON.stringify(two)}`);
  const shownTwo = await pv.locator('div').first().boundingBox();
  assert.ok(shownTwo.width * shownTwo.height > shownOne.width * shownOne.height * 1.6, `枠の中で大きく見える ${JSON.stringify([shownOne, shownTwo])}`);
  assert.ok(shownTwo.width <= frameBox.width + 1 && shownTwo.height <= frameBox.height + 1, '枠からはみ出さない');
  // 並べた写真の左と右の色（青・緑）
  const colors = await pv.locator('img').evaluate((el) => {
    const c = document.createElement('canvas');
    [c.width, c.height] = [el.naturalWidth, el.naturalHeight];
    const g = c.getContext('2d');
    g.drawImage(el, 0, 0);
    const at = (fx) => [...g.getImageData(Math.round(c.width * fx), Math.round(c.height * 0.5), 1, 1).data].slice(0, 3);
    return [at(0.05), at(0.95)];
  });
  assert.ok(colors[0][2] > 150 && colors[0][1] < 140, `左は青 ${colors[0]}`);
  assert.ok(colors[1][1] > 120 && colors[1][2] < 120, `右は緑 ${colors[1]}`);
  await page.keyboard.press('Escape');
  await done.screenshot({path: path.join(outDir, 'photoadd-2-two.png')});
  log('プレビューの「＋ 追加」：同じ枠に横に2枚並べる（枠の中で大きく・はみ出さない）OK');

  // 写真の欄：写真を押して「＋ 追加」で2枚 → 4枚（メイン1枚＋ほか3枚）。さらに足すと4枚までと知らせる
  // （2026-12-04 から）写真のある枠の下の「＋ 写真を追加」で（写真を選ばなくても足せる。選んでから上の「＋ 追加」はプレビューと同じ）
  {
    const [ch] = await Promise.all([page.waitForEvent('filechooser'), board.getByRole('button', {name: '①玄関 改修後に写真を追加', exact: true}).click()]);
    await ch.setFiles([await file(page, 'after3.png', 1200, 900, '#dc2626'), await file(page, 'after4.png', 1200, 900, '#9333ea')]);
  }
  await page.waitForFunction((src) => document.querySelector('[aria-label="写真貼付用紙①の改修後"] img')?.src !== src, two.src, {timeout: 10000});
  const four = await natural(pv.locator('img'));
  assert.ok(Math.abs(four.w / four.h - two.w / two.h) > 0.05, `4枚の並べ方 ${JSON.stringify([two, four])}`);
  // 並べ直した（前に並べた2枚も、もとの写真から並べた。並べた写真を1枚として並べると、前の2枚が小さくなる）：様邸の並べたもとの写真は4枚、
  // それぞれの場所のまん中が その写真の色（青・緑・赤・紫）で、1枚目（メイン）がいちばん大きい（ユーザーの指示「メインの写真は1枚必ず、その他は小さくても良い」2026-11-10。前は同じくらいの大きさの 2×2）
  await page.waitForTimeout(1200);
  const tiles = await page.evaluate(async () => {
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open('taiyo-sasaoka-shikiri', 1);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const jobs = await new Promise((res) => {
      const g = db.transaction('kv').objectStore('kv').get('jobs');
      g.onsuccess = () => res(g.result);
    });
    const place = jobs.find((x) => x.customer.includes('山田')).places.find((p) => p.name === '玄関');
    return {photo: place.photos.after, tiles: place.photoTiles?.after};
  });
  assert.equal(tiles.tiles?.ids.length, 4, JSON.stringify(tiles));
  assert.equal(tiles.tiles.of, tiles.photo);
  const centers = await pv.locator('img').evaluate((el, rects) => {
    const c = document.createElement('canvas');
    [c.width, c.height] = [el.naturalWidth, el.naturalHeight];
    const g = c.getContext('2d');
    g.drawImage(el, 0, 0);
    // まん中は白い帯なので、場所の左の端から 1割のところ
    return rects.map(([x, y, w, h]) => [...g.getImageData(Math.round(c.width * (x + w * 0.1)), Math.round(c.height * (y + h / 2)), 1, 1).data].slice(0, 3));
  }, tiles.tiles.rects);
  const hue = ([r, g, b]) => (b > 150 && r < 100 && g < 140 ? '青' : g > 120 && r < 100 && b < 120 ? '緑' : r > 180 && g < 80 && b < 80 ? '赤' : r > 110 && b > 180 && g < 80 ? '紫' : `?${r},${g},${b}`);
  assert.deepEqual(centers.map(hue), ['青', '緑', '赤', '紫']);
  const areas = tiles.tiles.rects.map(([, , w, h]) => w * four.w * h * four.h);
  assert.ok(areas.slice(1).every((a) => a <= areas[0] + 1e-6 && a > areas[0] * 0.08), `メインがいちばん大きく、ほかも見える大きさ ${areas}`);
  await done.screenshot({path: path.join(outDir, 'photoadd-3-four.png')});
  log('写真の欄の「＋ 写真を追加」：2枚まとめて足して4枚（前の2枚も、もとの写真から並べ直す）OK');

  // Excel の完了報告書（写真）にも並べた写真
  const [dl] = await Promise.all([page.waitForEvent('download'), excelSave(page)]);
  const xlsx = path.join(outDir, 'photoadd.xlsx');
  await dl.saveAs(xlsx);
  const files = unzipSync(new Uint8Array(await readFile(xlsx)));
  const media = Object.keys(files).filter((n) => /^xl\/media\//.test(n));
  // JPEG の大きさ（SOF の印）
  const jpegSize = (b) => {
    for (let i = 2; i < b.length - 9; ) {
      if (b[i] !== 0xff) return null;
      const m = b[i + 1];
      const len = (b[i + 2] << 8) | b[i + 3];
      if (m >= 0xc0 && m <= 0xc3) return {h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8]};
      i += 2 + len;
    }
    return null;
  };
  const sizes = media.map((n) => jpegSize(files[n])).filter(Boolean);
  assert.ok(sizes.some((s) => s.w === four.w && s.h === four.h), `Excel に並べた写真 ${JSON.stringify(sizes)} ${JSON.stringify(four)}`);
  assert.ok(Object.keys(files).some((n) => /drawing/.test(n) && strFromU8(files[n]).includes('<xdr:pic')), 'Excel の写真');
  log('Excel にも並べた写真 OK');

  // 写真のある枠にファイルをドロップすると、差し替えではなく足して並べる（2枚目・3枚目。ユーザーの指示「踏み台の部分など、2枚目、3枚目も添付したい時が
  // あるので、2枚目いこうもドロップしたら添付できるようにする」2026-12-02）。空いた枠へのドロップは今までどおり入れるだけ
  const dropOn = async (target, files, release = true) => {
    const dt = await page.evaluateHandle((fs) => {
      const d = new DataTransfer();
      for (const f of fs) d.items.add(new File([new Uint8Array(f.bytes)], f.name, {type: 'image/png'}));
      return d;
    }, await Promise.all(files.map(async (f) => ({name: f.name, bytes: [...f.buffer]}))));
    for (const ev of release ? ['dragenter', 'dragover', 'drop'] : ['dragenter', 'dragover']) await target.dispatchEvent(ev, {dataTransfer: dt});
  };
  const toilet = board.getByRole('button', {name: '②トイレ 改修後', exact: true});
  const tilesOf = (name) =>
    page.evaluate(async (name) => {
      const db = await new Promise((res, rej) => {
        const r = indexedDB.open('taiyo-sasaoka-shikiri', 1);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      const jobs = await new Promise((res) => {
        const g = db.transaction('kv').objectStore('kv').get('jobs');
        g.onsuccess = () => res(g.result);
      });
      const place = jobs.find((x) => x.customer.includes('山田')).places.find((p) => p.name === name);
      return {photo: place.photos?.after ?? null, n: place.photoTiles?.after?.ids.length ?? 0};
    }, name);
  await dropOn(toilet, [await file(page, 'step1.png', 1200, 900, '#2563eb')]);
  await toilet.locator('img').waitFor();
  await page.waitForTimeout(1200);
  const first = await tilesOf('トイレ');
  assert.ok(first.photo && first.n === 0, JSON.stringify(first));
  // 重ねると「ここに離す（足して並べる）」
  await dropOn(toilet, [await file(page, 'step2.png', 1200, 900, '#16a34a')], false);
  assert.match(await toilet.innerText(), /ここに離す（足して並べる）/);
  await dropOn(toilet, [await file(page, 'step2.png', 1200, 900, '#16a34a')]);
  await waitUntil(page, async (old) => {
    const r = indexedDB.open('taiyo-sasaoka-shikiri', 1);
    const db = await new Promise((res) => (r.onsuccess = () => res(r.result)));
    const jobs = await new Promise((res) => {
      const g = db.transaction('kv').objectStore('kv').get('jobs');
      g.onsuccess = () => res(g.result);
    });
    const p = jobs.find((x) => x.customer.includes('山田')).places.find((q) => q.name === 'トイレ');
    return p.photos?.after && p.photos.after !== old && p.photoTiles?.after?.ids.length === 2;
  }, first.photo, {timeout: 15000});
  // 3枚目も同じ枠に（3枚の並べた写真）
  await dropOn(toilet, [await file(page, 'step3.png', 900, 1200, '#dc2626')]);
  await waitUntil(page, async () => {
    const r = indexedDB.open('taiyo-sasaoka-shikiri', 1);
    const db = await new Promise((res) => (r.onsuccess = () => res(r.result)));
    const jobs = await new Promise((res) => {
      const g = db.transaction('kv').objectStore('kv').get('jobs');
      g.onsuccess = () => res(g.result);
    });
    return jobs.find((x) => x.customer.includes('山田')).places.find((q) => q.name === 'トイレ').photoTiles?.after?.ids.length === 3;
  }, null, {timeout: 15000});
  // 3枚は、1枚目を左に大きく・2枚目と3枚目を右に縦（ユーザーの指示「3枚目以降貼り付けた場合は、1枚は左、2枚目3枚目は、右に縦2列」2026-12-04）
  {
    // 並べ終わって保存されるまで待つ（上の waitForFunction は中が async なので、待たずに進むことがある）
    const read = () =>
      page.evaluate(async () => {
        const r = indexedDB.open('taiyo-sasaoka-shikiri', 1);
        const db = await new Promise((res) => (r.onsuccess = () => res(r.result)));
        const jobs = await new Promise((res) => {
          const g = db.transaction('kv').objectStore('kv').get('jobs');
          g.onsuccess = () => res(g.result);
        });
        return jobs.find((x) => x.customer.includes('山田')).places.find((q) => q.name === 'トイレ').photoTiles?.after?.rects ?? [];
      });
    let rects = [];
    for (let i = 0; i < 60 && rects.length !== 3; i++) {
      rects = await read();
      if (rects.length !== 3) await page.waitForTimeout(250);
    }
    assert.equal(rects.length, 3, `3枚並べた ${JSON.stringify(rects)}`);
    const [m, a, b] = rects.map(([x, y, w, h]) => ({x, y, w, h})); // [x, y, w, h]（並べた絵の中の割合）
    assert.ok(m.x < 0.01, `1枚目は左 ${JSON.stringify(rects)}`);
    assert.ok(a.x >= m.x + m.w - 0.001 && b.x >= m.x + m.w - 0.001, `2枚目・3枚目は右 ${JSON.stringify(rects)}`);
    assert.ok(b.y >= a.y + a.h - 0.001, `右の2枚は上下 ${JSON.stringify(rects)}`);
    assert.ok(m.w * m.h > a.w * a.h && m.w * m.h > b.w * b.h, '1枚目がいちばん大きい');
  }
  // 次の写真番号の空いた枠には入らない（同じ枠に足した）
  assert.equal(await board.getByRole('button', {name: '①玄関 改修後', exact: true}).locator('img').count(), 1);
  await board.screenshot({path: path.join(outDir, 'photoadd-4-drop-add.png')});
  log('写真のある枠にドロップ：差し替えずに足して並べる（2枚目・3枚目。重ねると「ここに離す（足して並べる）」）OK');
  await ctx.close();
}

// ---------------- 4. スマホ：道具の「＋ 追加」が画面に入る
{
  const {ctx, page, preview, board} = await open({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, hasTouch: true, isMobile: true});
  {
    const [ch] = await Promise.all([page.waitForEvent('filechooser'), board.getByRole('button', {name: '①玄関 改修後', exact: true}).click()]);
    await ch.setFiles([await file(page, 'after1.png', 900, 1200, '#2563eb')]);
  }
  const pv = preview.getByRole('group', {name: '完了報告書（写真）', exact: true}).getByRole('button', {name: '写真貼付用紙①の改修後', exact: true});
  await pv.locator('img').waitFor();
  await pv.scrollIntoViewIfNeeded();
  await pv.click();
  const add = preview.getByRole('group', {name: '完了報告書（写真）', exact: true}).getByRole('toolbar', {name: '写真貼付用紙①の改修後の向き・大きさ'}).getByRole('button', {name: '＋ 追加'});
  await add.waitFor();
  await add.scrollIntoViewIfNeeded();
  const b = await add.boundingBox();
  assert.ok(b.x >= 0 && b.x + b.width <= 390, `スマホで「＋ 追加」が画面に入る ${JSON.stringify(b)}`);
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= 391, '横にはみ出さない');
  await page.screenshot({path: path.join(outDir, 'photoadd-4-phone.png')});
  log('スマホ：道具の「＋ 追加」OK');
  await ctx.close();
}

// ---------------- 5. 上の「＋ 2枚目以降を追加」（「📷 写真を選ぶ」の横。ユーザーの指示「2枚目以降の写真を追加するボタン」2026-12-04）と、
// 写真の下の「✏️ 写真を編集」（前は写真の上の鉛筆のマーク。「鉛筆マークではなく、写真を編集するボタンをつくり、視覚的にわかりやすくする」2026-12-04）
{
  const {ctx, page, board} = await open({viewport: {width: 1366, height: 900}}, true);
  const top = board.getByRole('button', {name: '＋ 2枚目以降を追加', exact: true});
  const slotOf = (name) => board.getByRole('button', {name, exact: true});
  const srcOf = (name) => slotOf(name).locator('img').evaluate((el) => el.src);
  // 「📷 写真を選ぶ」のすぐ右。写真がないうちは押せない
  const [pb, tb] = [await board.getByRole('button', {name: '📷 写真を選ぶ', exact: true}).boundingBox(), await top.boundingBox()];
  assert.ok(tb.x >= pb.x + pb.width && tb.x - (pb.x + pb.width) < 24 && Math.abs(tb.y - pb.y) < 6, `写真を選ぶの右 ${JSON.stringify([pb, tb])}`);
  assert.equal(await top.isDisabled(), true);
  {
    const [ch] = await Promise.all([page.waitForEvent('filechooser'), slotOf('①玄関 改修後').click()]);
    await ch.setFiles([await file(page, 'a1.png', 900, 1200, '#2563eb')]);
  }
  await slotOf('①玄関 改修後').locator('img').waitFor();
  // 写真のある枠が1つだけ：押すとすぐ写真を選ぶ → その枠に足して並べる
  const one = await srcOf('①玄関 改修後');
  {
    const [ch] = await Promise.all([page.waitForEvent('filechooser'), top.click()]);
    await ch.setFiles([await file(page, 'a2.png', 900, 1200, '#16a34a')]);
  }
  await page.waitForFunction((src) => document.querySelector('[data-photo-board] [aria-label="①玄関 改修後"] img')?.src !== src, one, {timeout: 10000});
  // 写真のある枠が2つ：押すと「写真を足す枠を押してください」→ 押した枠に足す。やめるでやめられる
  {
    const [ch] = await Promise.all([page.waitForEvent('filechooser'), slotOf('②トイレ 改修後').click()]);
    await ch.setFiles([await file(page, 'b1.png', 900, 1200, '#dc2626')]);
  }
  await slotOf('②トイレ 改修後').locator('img').waitFor();
  const [p1, t1] = [await srcOf('①玄関 改修後'), await srcOf('②トイレ 改修後')];
  await top.click();
  const ask = page.getByRole('status', {name: '写真を足す'});
  await ask.waitFor();
  assert.equal(await top.getAttribute('aria-pressed'), 'true');
  await board.screenshot({path: path.join(outDir, 'photoadd-5-adding.png')});
  await ask.getByRole('button', {name: 'やめる'}).click();
  assert.equal(await ask.count(), 0);
  await top.click();
  {
    const [ch] = await Promise.all([page.waitForEvent('filechooser'), slotOf('②トイレ 改修後').click()]);
    await ch.setFiles([await file(page, 'b2.png', 900, 1200, '#9333ea')]);
  }
  await page.waitForFunction((src) => document.querySelector('[data-photo-board] [aria-label="②トイレ 改修後"] img')?.src !== src, t1, {timeout: 10000});
  assert.equal(await srcOf('①玄関 改修後'), p1, '押していない枠はそのまま');
  assert.equal(await ask.count(), 0);
  assert.equal(await page.getByRole('status', {name: '選んでいる写真'}).count(), 0, '足す枠を押しても写真は選ばない');
  log('上の「＋ 2枚目以降を追加」：写真のある枠が1つならすぐ・2つ以上なら押した枠に足す OK');

  // 写真のすぐ下の「✏️ 写真を編集」（ユーザーの指示「位置を変更。写真の下に、写真を編集ボタンを設置。分かりやすくする」2026-12-04：
  // 前は写真とボタンの間に撮影日の欄があった）。押すと書き込みの画面
  const edit = board.getByRole('button', {name: '①玄関 改修後の写真を編集', exact: true});
  assert.match(await edit.innerText(), /写真を編集/);
  const [sb, eb] = [await slotOf('①玄関 改修後').boundingBox(), await edit.boundingBox()];
  assert.ok(eb.y >= sb.y + sb.height - 1 && eb.y - (sb.y + sb.height) < 10 && eb.x >= sb.x - 1 && eb.x + eb.width <= sb.x + sb.width + 1, `写真のすぐ下 ${JSON.stringify([sb, eb])}`);
  assert.ok(eb.height >= 34, `押しやすい高さ ${eb.height}`);
  assert.equal(await board.getByRole('button', {name: '②トイレ 改修前の写真を編集', exact: true}).count(), 0, '写真のない枠には出さない');
  await edit.click();
  const dlg = page.getByRole('dialog', {name: '①玄関の改修後の写真に書き込む'});
  await dlg.waitFor();
  await dlg.getByRole('button', {name: '閉じる', exact: true}).click();
  await dlg.waitFor({state: 'detached'});
  // 写真の上の鉛筆のマークからも同じ画面（ユーザーの指示「写真の上の鉛筆マークでもどちらでも編集できるようにする」2026-12-04）。写真のない枠には出さない
  const pencil = board.getByRole('button', {name: '①玄関 改修後に書き込む', exact: true});
  const pb2 = await pencil.boundingBox();
  assert.ok(pb2.x >= sb.x && pb2.x + pb2.width <= sb.x + sb.width && pb2.y >= sb.y && pb2.y + pb2.height <= sb.y + sb.height, `写真の上 ${JSON.stringify([sb, pb2])}`);
  {
    const turn = await board.getByRole('button', {name: '①玄関 改修後を右に回す', exact: true}).boundingBox();
    assert.ok(pb2.x + pb2.width <= turn.x + 1, '↻ の左（重ならない）');
  }
  assert.equal(await board.getByRole('button', {name: /に書き込む$/}).count(), 2, '写真のある枠だけ');
  await pencil.click();
  await dlg.waitFor();
  await board.page().screenshot({path: path.join(outDir, 'photoadd-6-pencil.png')}).catch(() => undefined);
  await dlg.getByRole('button', {name: '閉じる', exact: true}).click();
  await dlg.waitFor({state: 'detached'});
  await board.screenshot({path: path.join(outDir, 'photoadd-6-edit.png')});
  log('写真のすぐ下の「✏️ 写真を編集」・写真の上の鉛筆のマーク OK');
  await ctx.close();
}

// ---------------- 7. 写真の日付（日付入りカメラ）（ユーザーの指示「申請書アプリのカメラは、日付入りカメラにする」「日付の色はデフォルトは赤にする。白」2026-12-14、
// 「申請書の写真入りとった時点から右下に表示されるようにする。ありなしが選べるのと、日付もいじれるようにする。（デフォルトは当日）」2026-12-16、
// 「日付のデフォルトは入った状態で、色は白、当日」2026-12-16）：日付は写真に焼き込まず、写真の右下に重ねる文字。初めから入る（白・撮影日の欄と同じ日＝なければ当日）。
// 上の段の「日付 あり／なし」「色」（この端末で覚える）。写真ごとの「📅 日付」で外す・入れる、日付の欄で直す。カメラ（iPad・スマホだけ）で撮っても同じ
{
  /** Node の側で条件を待つ（15秒まで） */
  const until = async (fn, what) => {
    const end = Date.now() + 15000;
    while (!(await fn().catch(() => false))) {
      if (Date.now() > end) throw new Error(`待っても${what}にならない`);
      await new Promise((r) => setTimeout(r, 100));
    }
  };
  /** 枠（写真の欄の写真）の日付の文字（なければ null）と、写真に対する位置・色 */
  const stampIn = (scope) =>
    scope.evaluate((el) => {
      const t = el.querySelector('[data-stamp] [data-mark-text]');
      if (!t) return null;
      const img = el.querySelector('img').getBoundingClientRect();
      const r = t.getBoundingClientRect();
      // 字そのものの右・下の端（テキストボックスの中で右にそろえている）
      const range = document.createRange();
      range.selectNodeContents(t);
      const g = range.getBoundingClientRect();
      return {text: t.textContent, color: getComputedStyle(t).color, right: (img.right - g.right) / img.width, bottom: (img.bottom - r.bottom) / img.height, left: (g.left - img.left) / img.width};
    });
  const todayLabel = (page) => page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  });
  const WHITE = 'rgb(255, 255, 255)';
  const RED = 'rgb(255, 42, 26)';

  // パソコン：カメラのボタンは出さない。上の段に「日付 あり／なし」「色 赤／白」（初めは あり・白）。ファイルから入れた写真にも初めから右下に今日の日付（白）→
  // 日付を直す → プレビュー・Excel にも → 色 → 外す → 上の段で「なし」にすると、次に入れた写真には入れない
  {
    const {ctx, page, board, preview} = await open({viewport: {width: 1366, height: 900}}, true);
    await board.getByRole('button', {name: '📷 写真を選ぶ', exact: true}).waitFor();
    assert.equal(await board.getByRole('button', {name: '📷 カメラで撮る'}).count(), 0, 'パソコンにはカメラのボタンを出さない');
    const onOff = board.getByRole('group', {name: '写真の日付'});
    const colors = board.getByRole('group', {name: '日付の色'});
    assert.equal(await onOff.getByRole('button', {name: 'あり'}).getAttribute('aria-pressed'), 'true', '初めは日付あり');
    assert.equal(await colors.getByRole('button', {name: '白'}).getAttribute('aria-pressed'), 'true', '初めは白');
    const slot = board.getByRole('button', {name: '①玄関 改修前', exact: true});
    const [ch] = await Promise.all([page.waitForEvent('filechooser'), slot.click()]);
    await ch.setFiles([await file(page, 'pc.png', 1600, 1200, '#64748b')]);
    await slot.locator('img').waitFor();
    const today = await todayLabel(page);
    await until(async () => (await stampIn(slot))?.text === today, 'ファイルから入れた写真にも初めから今日の日付');
    const toggle = board.getByRole('button', {name: '①玄関 改修前の写真に日付を入れる'});
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
    const s1 = await stampIn(slot);
    assert.ok(s1.right >= 0 && s1.right < 0.06 && s1.bottom >= 0 && s1.bottom < 0.08 && s1.left > 0.4, `写真の右下 ${JSON.stringify(s1)}`);
    assert.equal(s1.color, WHITE, '初めは白');
    // 日付を直す
    const dateBox = board.getByLabel('①玄関 改修前の写真の日付', {exact: true});
    assert.equal(await dateBox.inputValue(), await page.evaluate(() => new Date().toLocaleDateString('sv-SE')));
    await dateBox.fill('2026-12-01');
    await until(async () => (await stampIn(slot))?.text === '2026年12月1日', '日付を直すと写真の日付も');
    // 色を赤に（写真ごと）
    await board.getByRole('button', {name: /^①玄関 改修前の写真の日付の色/}).click();
    await until(async () => (await stampIn(slot))?.color === RED, '色を赤に');
    // 申請書のプレビューの写真にも同じ日付
    await until(async () => (await preview.locator('[data-stamp="2026年12月1日"]').count()) > 0, 'プレビューにも日付');
    await page.waitForTimeout(500);
    await preview.locator('[data-stamp="2026年12月1日"]').first().evaluate((el) => el.closest('[role="group"]')?.scrollIntoView({block: 'center'}));
    await page.waitForTimeout(300);
    await page.screenshot({path: path.join(outDir, 'photoadd-7-stamp-preview.png')});
    // 白に戻す
    await board.getByRole('button', {name: /^①玄関 改修前の写真の日付の色/}).click();
    await until(async () => (await stampIn(slot))?.color === WHITE, '色を白に');
    // Excel：写真の上にテキストボックス（2026年12月1日・右ぞろえ）
    const [dl] = await Promise.all([page.waitForEvent('download'), excelSave(page)]);
    const xlsx = path.join(outDir, 'photoadd-stamp.xlsx');
    await dl.saveAs(xlsx);
    const files = unzipSync(new Uint8Array(await readFile(xlsx)));
    const drawings = Object.keys(files).filter((n) => /^xl\/drawings\/drawing\d+\.xml$/.test(n)).map((n) => strFromU8(files[n]));
    const box = drawings.flatMap((d) => d.match(/<xdr:twoCellAnchor>(?:(?!<\/xdr:twoCellAnchor>).)*2026年12月1日(?:(?!<\/xdr:twoCellAnchor>).)*<\/xdr:twoCellAnchor>/gs) ?? []);
    assert.equal(box.length, 1, 'Excel に日付のテキストボックスが1つ');
    assert.match(box[0], /<a:pPr algn="r"\/>/);
    // 外す・もう一度入れる（白・日付の欄は撮影日＝当日）
    await toggle.click();
    await until(async () => (await stampIn(slot)) === null, '「📅 日付」を押すと外れる');
    assert.equal(await dateBox.count(), 0);
    await toggle.click();
    await until(async () => (await stampIn(slot))?.text === today, 'もう一度押すと今日の日付');
    assert.equal((await stampIn(slot)).color, WHITE);
    // 上の段の「なし」：次に入れた写真には日付を入れない（この端末で覚える）。入れてある写真の日付はそのまま
    await onOff.getByRole('button', {name: 'なし'}).click();
    assert.equal(await colors.isVisible(), false, '日付なしのときは色を出さない');
    const toilet = board.getByRole('button', {name: '②トイレ 改修前', exact: true});
    const [ch2] = await Promise.all([page.waitForEvent('filechooser'), toilet.click()]);
    await ch2.setFiles([await file(page, 'pc2.png', 1600, 1200, '#475569')]);
    await toilet.locator('img').waitFor();
    await page.waitForTimeout(500);
    assert.equal(await stampIn(toilet), null, '「なし」のときは日付を入れない');
    assert.equal((await stampIn(slot))?.text, today, '入れてある写真の日付はそのまま');
    assert.equal(await page.evaluate(() => localStorage.getItem('taiyo-sasaoka-stamp-on')), 'off');
    await onOff.getByRole('button', {name: 'あり'}).click();
    await page.waitForTimeout(300);
    await board.screenshot({path: path.join(outDir, 'photoadd-7-stamp-pc.png')});
    log('写真の日付：パソコンでも初めから右下に今日の日付（白）・日付を直す・色・プレビューと Excel・外す・上の段の「なし」 OK');
    await ctx.close();
  }

  // iPad：「📷 撮る」で撮ると、初めから右下に今日の日付（白）。写真そのものには焼き込まない。赤・なし も選べ、この端末で覚える
  const {ctx, page, board} = await open({viewport: {width: 1180, height: 820}, deviceScaleFactor: 1, hasTouch: true}, true);
  const onOff = board.getByRole('group', {name: '写真の日付'});
  const colors = board.getByRole('group', {name: '日付の色'});
  assert.equal(await onOff.getByRole('button', {name: 'あり'}).getAttribute('aria-pressed'), 'true', '初めは日付あり');
  assert.equal(await colors.getByRole('button', {name: '白'}).getAttribute('aria-pressed'), 'true', '初めは白');
  const today = await todayLabel(page);
  /** 写真そのもの（画像）の右下・右上の白・赤の点の数（焼き込んでいないこと。写真は灰色の地に白い縦の帯なので、帯にかからない右の端だけを見る） */
  const marked = (name) =>
    board.getByRole('button', {name, exact: true}).locator('img').evaluate(async (img) => {
      await img.decode();
      const c = document.createElement('canvas');
      [c.width, c.height] = [img.naturalWidth, img.naturalHeight];
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      let n = 0;
      for (const y0 of [0, Math.round(c.height * 0.85)]) {
        const x0 = Math.round(c.width * 0.65);
        const d = g.getImageData(x0, y0, c.width - x0, Math.round(c.height * 0.15)).data;
        for (let i = 0; i < d.length; i += 4) if ((d[i] > 200 && d[i + 1] < 90 && d[i + 2] < 90) || (d[i] > 230 && d[i + 1] > 230 && d[i + 2] > 230)) n++;
      }
      return n;
    });
  const shoot = async (name) => {
    const [ch] = await Promise.all([page.waitForEvent('filechooser'), board.getByRole('button', {name: `${name}をカメラで撮る`}).click()]);
    assert.equal(await ch.element().getAttribute('capture'), 'environment', 'カメラを開く入力');
    await ch.setFiles([await file(page, 'image.png', 1600, 1200, '#64748b')]);
    await board.getByRole('button', {name, exact: true}).locator('img').waitFor();
  };
  await shoot('①玄関 改修前');
  const before = board.getByRole('button', {name: '①玄関 改修前', exact: true});
  await until(async () => (await stampIn(before))?.text === today, '撮った写真の右下に今日の日付');
  const s1 = await stampIn(before);
  assert.ok(s1.right < 0.06 && s1.bottom < 0.08, `右下 ${JSON.stringify(s1)}`);
  assert.equal(s1.color, WHITE);
  assert.equal(await marked('①玄関 改修前'), 0, '写真そのものには焼き込まない');
  assert.equal(await board.getByRole('button', {name: '①玄関 改修前の写真に日付を入れる'}).getAttribute('aria-pressed'), 'true');
  // 赤にすると赤い日付（この端末で覚える）
  await colors.getByRole('button', {name: '赤'}).click();
  await shoot('①玄関 改修後');
  const after = board.getByRole('button', {name: '①玄関 改修後', exact: true});
  await until(async () => (await stampIn(after))?.color === RED, '赤い日付');
  assert.equal(await page.evaluate(() => localStorage.getItem('taiyo-sasaoka-stamp-color')), 'red');
  // 「なし」にすると日付を入れない（この端末で覚える）
  await onOff.getByRole('button', {name: 'なし'}).click();
  assert.equal(await colors.isVisible(), false, '日付なしのときは色を出さない');
  await shoot('②トイレ 改修前');
  await page.waitForTimeout(300);
  assert.equal(await stampIn(board.getByRole('button', {name: '②トイレ 改修前', exact: true})), null, '日付なし');
  assert.equal(await page.evaluate(() => localStorage.getItem('taiyo-sasaoka-stamp-on')), 'off');
  // 画面を撮るのは最後（Playwright の要素の画面を撮ると、そのあと「指で使う端末」の判定が外れ、カメラのボタンが隠れるため）
  await page.waitForTimeout(300);
  await board.screenshot({path: path.join(outDir, 'photoadd-7-camera.png')});
  log('日付入りカメラ：iPad で撮ると右下に今日の日付（白・赤）・焼き込まない・「なし」も選べる。パソコンには出さない OK');
  await ctx.close();
}

console.log('\nERRORS:', errors.length ? errors : 'なし');
await browser.close();
if (errors.length) process.exit(1);
