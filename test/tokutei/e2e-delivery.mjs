// 納品写真の欄（ユーザーの指示「一度に複数枚一度に貼り付けれるようにする。商品名もこちらで編集できるようにする。」
// 「住宅改修同様に日付の変更もできるようにする。住宅改修の写真貼り付けと同じような形でも大丈夫です」2026-12-18）を、ブラウザで実際に操作して確かめる。
// 1. Ctrl+V で2枚を一度に（欄を選んでいなくても、欄が1つならそこへ）。撮影日（Exif）のある写真はその日、ない写真は今日の日付（白）
// 2. 日付の写っている写真は、重ねた日付を外す（読み取りの部品は手元の node_modules から。ネットにはつながない）
// 3. 「貼り付け」のボタンで、コピーした写真を全部。写真がなければお知らせ
// 4. 上の「日付 なし」なら日付を入れない。写真ごとの「📅 日付」で日付・色を直す → プレビューと Excel にも
// 5. 納品名を直す → プレビュー・Excel の写真用紙だけ。プレビューの納品名を押すとその欄へ。読み込み直しても残る
// 5b. 写真用紙の撮影日（ユーザーの指示「撮影日は、写真の日付と同じにする。変更もできるようにする」2026-12-23）：写真の日付が入る・直すと写真の日付も同じ日に・
//    空にすると書かない・プレビューの撮影日を押すとその欄へ・Excel にも。苅田町は原本どおり令和。写真に写っている日付も入る。みやこ町・広域連合に欄は出ない
// 6. みやこ町（商品ごとの用紙）：選んだ商品の欄へ貼る。欄を選ばずに貼るとお知らせ。スマホの幅で横にはみ出さない
//   npm run build:tokutei && node test/tokutei/e2e-delivery.mjs <出力フォルダ>
import assert from 'node:assert/strict';
import {mkdirSync, readFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {strFromU8, unzipSync} from 'fflate';

const {chromium} = await import(process.env.PLAYWRIGHT ?? '/opt/node-tools/node_modules/playwright/index.mjs');
const out = process.argv[2] ?? 'e2e-out';
mkdirSync(out, {recursive: true});
const dist = new URL('../../dist-tokutei/', import.meta.url).pathname;
const server = createServer((req, res) => {
  const path = (req.url ?? '/').split('?')[0];
  const file = path.endsWith('/version.json') ? 'version.json' : 'index.html';
  try {
    const body = readFileSync(join(dist, file));
    res.writeHead(200, {'content-type': file.endsWith('.json') ? 'application/json' : 'text/html; charset=utf-8'});
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
const port = Number(process.env.E2E_PORT ?? 5194);
await new Promise((r) => server.listen(port, r));

// 写真に写った日付を読む部品（tesseract.js の本体・日本語のデータ）は jsDelivr から取ってくる。テストでは手元の node_modules のファイルを返す。ほかの外への通信は止める
const NM = new URL('../../node_modules/', import.meta.url).pathname;
const browser = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const errors = [];
const today = (() => {
  const d = new Date();
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
})();
try {
  const ctx = await browser.newContext({viewport: {width: 1366, height: 900}, locale: 'ja-JP', acceptDownloads: true});
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, async (route) => {
    const m = /^https:\/\/cdn\.jsdelivr\.net\/npm\/(tesseract\.js@v[\d.]+\/dist|tesseract\.js-core@v[\d.]+|@tesseract\.js-data\/jpn\/4\.0\.0_best_int)\/([^/?]+)$/.exec(route.request().url());
    if (!m) return route.abort();
    const dir = m[1].startsWith('tesseract.js@') ? 'tesseract.js/dist' : m[1].startsWith('tesseract.js-core') ? 'tesseract.js-core' : '@tesseract.js-data/jpn/4.0.0_best_int';
    await route.fulfill({body: await readFile(NM + dir + '/' + m[2]), headers: {'access-control-allow-origin': '*', 'content-type': m[2].endsWith('.js') ? 'text/javascript' : 'application/octet-stream'}});
  });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'}));
    } catch {}
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e)));
  // 読み取りの部品が日本語のデータを読むときに出す警告は、アプリの誤りではないので数えない
  page.on('console', (m) => m.type() === 'error' && !/^Warning: Parameter not found/.test(m.text()) && errors.push('console: ' + m.text()));
  page.on('dialog', (d) => void d.accept());
  await page.goto(`http://localhost:${port}/tokutei/`);

  /** 写真（JPEG）をブラウザで作る。when があれば撮影日時（Exif の DateTimeOriginal）を入れる。stamp があれば右下に白い字で日付を写し込む */
  const jpeg = async ({color = '#6b8fb3', w = 800, h = 600, when = '', stamp = ''} = {}) => {
    const bytes = Buffer.from(
      await page.evaluate(
        async ({color, w, h, stamp}) => {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const g = c.getContext('2d');
          g.fillStyle = color;
          g.fillRect(0, 0, w, h);
          if (stamp) {
            g.fillStyle = '#e8e8e8';
            g.fillRect(100, 200, 500, 600);
            g.font = '38px "IPAGothic", "Noto Sans CJK JP", sans-serif';
            g.textAlign = 'right';
            g.fillStyle = '#222';
            g.fillText(stamp, w - 28, h - 38);
            g.fillStyle = '#fff';
            g.fillText(stamp, w - 30, h - 40);
          }
          const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
          return [...new Uint8Array(await b.arrayBuffer())];
        },
        {color, w, h, stamp},
      ),
    );
    if (!when) return bytes;
    const le16 = (n) => [n & 255, n >> 8];
    const le32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
    const subAt = 8 + 2 + 12 + 4;
    const dataAt = subAt + 2 + 12 + 4;
    const tiff = [0x49, 0x49, ...le16(42), ...le32(8), ...le16(1), ...le16(0x8769), ...le16(4), ...le32(1), ...le32(subAt), ...le32(0)];
    tiff.push(...le16(1), ...le16(0x9003), ...le16(2), ...le32(20), ...le32(dataAt), ...le32(0), ...[...when].map((ch) => ch.charCodeAt(0)), 0);
    const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
    return Buffer.concat([bytes.subarray(0, 2), Buffer.from([0xff, 0xe1, (app1.length + 2) >> 8, (app1.length + 2) & 255, ...app1]), bytes.subarray(2)]);
  };
  /** Ctrl+V と同じ貼り付け（ファイルを何枚か。エクスプローラーでコピーしたファイルと同じ）。target を選んでいなければ、何も選んでいない画面に */
  const paste = (files, target = null) =>
    page.evaluate(
      ({files, target}) => {
        const dt = new DataTransfer();
        for (const f of files) dt.items.add(new File([new Uint8Array(f.bytes)], f.name, {type: 'image/jpeg'}));
        const el = target ? document.querySelector(target) : document.body;
        if (target) el.focus();
        else document.activeElement?.blur?.();
        el.dispatchEvent(new ClipboardEvent('paste', {clipboardData: dt, bubbles: true, cancelable: true}));
      },
      {files: files.map((f) => ({...f, bytes: [...f.bytes]})), target},
    );
  const panel = page.locator('[data-delivery-photos]');
  const preview = page.getByLabel('申請書のプレビュー');
  /** 欄の写真の日付（右下の文字。なければ ''） */
  const stamps = (scope = panel) => scope.locator('[data-photo]').evaluateAll((els) => els.map((e) => e.querySelector('svg text')?.textContent ?? ''));
  const until = async (fn, msg, ms = 20000) => {
    const t0 = Date.now();
    for (;;) {
      if (await fn()) return;
      if (Date.now() - t0 > ms) throw new Error('待っても ' + msg);
      await page.waitForTimeout(150);
    }
  };

  // ---- 行橋市の案件：商品2つ（見本の名前）
  await page.getByRole('button', {name: '＋ 行橋市'}).click();
  await page.getByRole('textbox', {name: 'お客様名', exact: true}).fill('見本 花子');
  await page.getByLabel('商品名', {exact: true}).last().fill('シャワーチェア 見本A');
  await page.getByLabel('品番').last().fill('SC-01');
  await page.getByRole('button', {name: /^＋ \d+つ目の(福祉用具|商品)を追加$/}).click();
  await page.getByLabel('商品名', {exact: true}).last().fill('浴槽手すり 見本B');
  await page.getByRole('button', {name: '📄 申請書', exact: true}).click();
  await page.getByRole('tab', {name: '📄 申請書（行橋市）'}).waitFor();
  await panel.waitFor();
  // 上の「日付 あり／なし」「色 赤／白」：初めは あり・白（住宅改修と同じ）
  assert.equal(await panel.getByRole('group', {name: '写真の日付'}).getByRole('button', {name: 'あり'}).getAttribute('aria-pressed'), 'true');
  assert.equal(await panel.getByRole('group', {name: '日付の色'}).getByRole('button', {name: '白'}).getAttribute('aria-pressed'), 'true');

  // ---- 1. Ctrl+V で2枚を一度に（欄を選んでいない）。1枚目は撮影日 2026-10-05、2枚目は撮影日なし → 今日
  await paste([
    {bytes: await jpeg({when: '2026:10:05 09:30:00'}), name: 'a.jpg'},
    {bytes: await jpeg({color: '#b39b6b', w: 600, h: 800}), name: 'b.jpg'},
  ]);
  await until(async () => (await panel.locator('[data-photo]').count()) === 2, '2枚が入らない');
  assert.deepEqual(await stamps(), ['2026年10月5日', today]);
  assert.equal(await panel.getByLabel('撮影日', {exact: true}).inputValue(), '2026-10-05', '撮影日が1枚目の写真の日付にならない');
  assert.equal(await panel.locator('[data-photo] svg text').first().getAttribute('fill'), '#FFFFFF');
  await panel.getByText('2枚を用紙に配置').waitFor();
  // プレビュー（完了写真）にも写真と日付
  await until(async () => (await preview.locator('img[alt^="納品写真"]').count()) === 2, 'プレビューに写真が出ない');
  assert.equal(await preview.locator('[data-photo-stamp="2026-10-05"]').innerText(), '2026年10月5日');

  // ---- 2. 日付の写っている写真（撮影日時の情報なし）：重ねた日付は外す（読み取りに少しかかる）
  await paste([{bytes: await jpeg({w: 1200, h: 1600, color: '#7a5a3c', stamp: '2026年9月17日木曜日'}), name: 'line.jpg'}]);
  await until(async () => (await panel.locator('[data-photo]').count()) === 3, '3枚目が入らない');
  await until(async () => (await stamps())[2] === '', '写っている日付があるのに、重ねた日付が外れない', 90000);

  // ---- 3. 「貼り付け」のボタン：コピーした写真を全部（2枚）。写真がなければお知らせ
  await page.evaluate(async () => {
    const make = async (color) => {
      const c = document.createElement('canvas');
      c.width = 300;
      c.height = 200;
      const g = c.getContext('2d');
      g.fillStyle = color;
      g.fillRect(0, 0, 300, 200);
      return await new Promise((r) => c.toBlob(r, 'image/png'));
    };
    const blobs = [await make('#3a7'), await make('#a73')];
    window.__clip = blobs;
    navigator.clipboard.read = async () => window.__clip.map((b) => new ClipboardItem({'image/png': b}));
  });
  await panel.getByRole('button', {name: '貼り付け'}).click();
  await until(async () => (await panel.locator('[data-photo]').count()) === 5, '「貼り付け」で2枚が入らない');
  await page.evaluate(() => (window.__clip = []));
  await panel.getByRole('button', {name: '貼り付け'}).click();
  await page.getByText('コピーした写真がありません（Ctrl+V でも貼れます）').waitFor();
  assert.equal(await panel.locator('[data-photo]').count(), 5);

  // ---- 4. 上の「日付 なし」：次に入れる写真には日付を入れない（この端末で覚える）
  await panel.getByRole('group', {name: '写真の日付'}).getByRole('button', {name: 'なし'}).click();
  await paste([{bytes: await jpeg({color: '#999'}), name: 'c.jpg'}], '[data-photo-slot]');
  await until(async () => (await panel.locator('[data-photo]').count()) === 6, '6枚目が入らない');
  assert.equal((await stamps())[5], '');
  assert.equal(await page.evaluate(() => localStorage.getItem('taiyo-tokutei-photo-stamp-on')), 'off');
  await panel.getByRole('group', {name: '写真の日付'}).getByRole('button', {name: 'あり'}).click();
  // 写真ごとの「📅 日付」：1枚目の日付を直す・色を赤に → 欄・プレビューにも
  const first = panel.locator('[data-photo]').first();
  await first.getByLabel('写真用紙の1枚目の日付', {exact: true}).fill('2026-12-01');
  await until(async () => (await stamps())[0] === '2026年12月1日', '日付を直しても欄の写真の日付が変わらない');
  await first.getByRole('button', {name: /^写真用紙の1枚目の日付の色/}).click();
  assert.equal(await first.locator('svg text').getAttribute('fill'), '#FF2A1A');
  await preview.locator('[data-photo-stamp="2026-12-01"]').waitFor();
  assert.equal(await panel.getByLabel('撮影日', {exact: true}).inputValue(), '2026-12-01', '写真の日付を直しても撮影日が変わらない');
  assert.equal(await preview.locator('[data-photo-stamp="2026-12-01"]').evaluate((e) => getComputedStyle(e).color), 'rgb(255, 42, 26)');
  // 6枚目（日付なし）に「📅 日付」で入れる → 今日・白
  await panel.locator('[data-photo]').nth(5).getByRole('button', {name: '写真用紙の6枚目に日付を入れる'}).click();
  await until(async () => (await stamps())[5] === today, '「📅 日付」で日付が入らない');
  // 3枚目（日付の写っている写真）は日付なしのまま。右回転しても日付はそのまま
  await panel.locator('[data-photo]').first().getByRole('button', {name: '右回転'}).click();
  await until(async () => (await panel.locator('[data-photo] img').first().evaluate((i) => i.naturalWidth < i.naturalHeight)), '回らない');
  assert.equal((await stamps())[0], '2026年12月1日');

  // ---- 5. 納品名を直す（写真用紙だけ。申請書の商品名は変えない）
  const name1 = panel.getByLabel('納品名（1）');
  assert.equal(await name1.inputValue(), 'シャワーチェア 見本A');
  await name1.fill('シャワーいす');
  await until(async () => (await preview.innerText()).includes('シャワーいす、浴槽手すり 見本B'), 'プレビューの納品名が変わらない');
  // プレビューの納品名を押すと、その欄へ
  await name1.blur();
  await preview.locator('[data-pv-field="photoName"]').first().click();
  await until(async () => (await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === '納品名（1）', 'プレビューの納品名を押しても欄へ行かない');
  // 空にすると自動の名前に戻る
  const name2 = panel.getByLabel('納品名（2）');
  await name2.fill('');
  await name2.blur();
  assert.equal(await name2.inputValue(), '浴槽手すり 見本B');
  await panel.screenshot({path: join(out, 'delivery-panel-1366.png')});
  await page.locator('[data-delivery-photos]').evaluate((e) => e.scrollIntoView({block: 'start'}));
  await page.screenshot({path: join(out, 'delivery-screen-1366.png')});
  await preview.locator('[data-photo-stamp]').first().evaluate((e) => e.closest('[role="group"]')?.scrollIntoView({block: 'center'}));
  await preview.locator('[data-photo-stamp]').first().evaluate((e) => e.closest('[role="group"]').scrollIntoView({block: 'start'}));
  await preview.locator('[role="group"]').filter({has: page.locator('[data-photo-stamp]')}).first().screenshot({path: join(out, 'delivery-preview.png')});

  // Excel：写真用紙の納品名・日付のテキストボックス
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', {name: '📗 申請書をExcelで保存'}).click()]);
  const xlsx = join(out, 'delivery.xlsx');
  await file.saveAs(xlsx);
  const z = unzipSync(new Uint8Array(readFileSync(xlsx)));
  const texts = Object.keys(z).filter((k) => /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(k)).map((k) => strFromU8(z[k])).join('');
  assert.ok(texts.includes('シャワーいす、浴槽手すり 見本B'), 'Excel の納品名');
  assert.ok(texts.includes('シャワーチェア 見本A'), 'Excel の申請書の商品名はそのまま');
  const drawing = Object.keys(z).filter((k) => /^xl\/drawings\/drawing\d+\.xml$/.test(k)).map((k) => strFromU8(z[k])).find((x) => x.includes('納品写真'));
  assert.equal([...drawing.matchAll(/name="納品写真 /g)].length, 6);
  const dates = [...drawing.matchAll(/<a:t>(\d{4}年\d+月\d+日)<\/a:t>/g)].map((m) => m[1]);
  assert.deepEqual(dates, ['2026年12月1日', today, today, today, today]);
  assert.equal(Object.keys(z).filter((k) => k.startsWith('xl/media/delivery')).length, 6);

  // 読み込み直しても、写真・日付・納品名が残る
  await page.waitForTimeout(1500);
  await page.reload();
  await page.getByRole('button', {name: '📄 申請書', exact: true}).click().catch(() => undefined);
  await panel.waitFor();
  await until(async () => (await panel.locator('[data-photo]').count()) === 6, '読み込み直すと写真が消える');
  assert.equal((await stamps())[0], '2026年12月1日');
  assert.equal(await panel.getByLabel('納品名（1）').inputValue(), 'シャワーいす');

  // ---- 5b. 写真用紙の撮影日
  const day = panel.getByLabel('撮影日', {exact: true});
  const sheetDay = preview.locator('[data-pv-field="photoDay"]').first();
  /** プレビューの写真用紙に、その文字がいくつ出ているか（写真に重ねた日付も数える） */
  const onSheet = async (text) => (await preview.locator('[role="group"]').filter({has: page.locator('[data-pv-field="photoDay"]')}).first().innerText()).split(text).length - 1;
  /** 保存した Excel の完了写真の撮影日（B4。日付の数） */
  const excelDay = async (name) => {
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', {name: '📗 申請書をExcelで保存'}).click()]);
    await file.saveAs(join(out, name));
    const z = unzipSync(new Uint8Array(readFileSync(join(out, name))));
    const id = /<sheet [^>]*name="完了写真"[^>]*r:id="([^"]+)"/.exec(strFromU8(z['xl/workbook.xml']))[1];
    const path = [...strFromU8(z['xl/_rels/workbook.xml.rels']).matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${id}"`));
    const xml = strFromU8(z['xl/' + /Target="([^"]+)"/.exec(path)[1].replace(/^\/?xl\//, '')]);
    const v = /<c r="B4"[^>]*>(?:<v>(\d+)<\/v>)?/.exec(xml)?.[1];
    return v ? new Date(Date.UTC(1899, 11, 30) + Number(v) * 86400000).toISOString().slice(0, 10) : '';
  };
  assert.equal(await day.inputValue(), '2026-12-01', '読み込み直すと撮影日が変わる');
  await until(async () => (await onSheet('2026年12月1日')) === 2, '写真用紙に撮影日が出ない'); // 撮影日と1枚目の写真
  // プレビューの撮影日を押すと、その欄へ
  await sheetDay.click();
  await until(async () => (await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === '撮影日', 'プレビューの撮影日を押しても欄へ行かない');
  // 直す：重ねてある日付も同じ日に（写真に写っている日付の3枚目は重ねないまま）
  await day.fill('2026-12-24');
  await until(async () => (await stamps()).join() === ['2026年12月24日', '2026年12月24日', '', '2026年12月24日', '2026年12月24日', '2026年12月24日'].join(), '撮影日を直しても写真の日付がそろわない');
  await until(async () => (await onSheet('2026年12月24日')) === 6, '直した撮影日が写真用紙に出ない');
  assert.equal(await excelDay('delivery-day.xlsx'), '2026-12-24');
  // 空にする：撮影日だけ書かない（写真の日付はそのまま）。読み込み直しても空のまま
  await day.fill('');
  await until(async () => (await onSheet('2026年12月24日')) === 5, '空にしても撮影日が残る');
  assert.equal((await stamps())[0], '2026年12月24日');
  assert.equal(await excelDay('delivery-day-blank.xlsx'), '');
  await page.waitForTimeout(1500);
  await page.reload();
  await page.getByRole('button', {name: '📄 申請書', exact: true}).click().catch(() => undefined);
  await panel.waitFor();
  assert.equal(await day.inputValue(), '', '空にした撮影日が、読み込み直すと戻る');
  await day.fill('2026-12-24');
  // 苅田町：書き方は原本どおり令和。日付の写っている写真（「日付 なし」で入れる）でも、その日付が入る
  await page.getByLabel('保険者', {exact: true}).selectOption('kanda');
  await page.getByRole('tab', {name: '📄 申請書（苅田町）'}).waitFor();
  await panel.getByRole('group', {name: '写真の日付'}).getByRole('button', {name: 'なし'}).click();
  await paste([{bytes: await jpeg({w: 1200, h: 1600, color: '#7a5a3c', stamp: '2026年9月17日木曜日'}), name: 'line2.jpg'}]);
  await until(async () => (await day.inputValue()) === '2026-09-17', '写真に写っている日付が撮影日に入らない', 90000);
  assert.deepEqual(await stamps(), ['']);
  await until(async () => (await onSheet('令和8年9月17日')) === 1, '苅田町の撮影日が令和で出ない');
  assert.equal(await excelDay('delivery-day-kanda.xlsx'), '2026-09-17');
  await panel.getByRole('group', {name: '写真の日付'}).getByRole('button', {name: 'あり'}).click();
  // 撮影日の欄のない用紙（みやこ町・広域連合）には出さない
  await page.getByLabel('保険者', {exact: true}).selectOption('kouiki');
  await page.getByRole('tab', {name: /^📄 申請書（.*広域連合.*）$/}).waitFor();
  assert.equal(await day.count(), 0);

  // ---- 6. みやこ町：商品ごとの用紙。欄を選ばずに貼るとお知らせ。2つ目の商品の欄を選んで貼るとそこへ
  await page.getByLabel('保険者', {exact: true}).selectOption('miyako');
  await page.getByRole('tab', {name: '📄 申請書（みやこ町）'}).waitFor();
  await until(async () => (await panel.locator('[data-photo-slot]').count()) === 2, 'みやこ町の商品ごとの欄が出ない');
  await paste([{bytes: await jpeg({color: '#5a5'}), name: 'm.jpg'}]);
  await page.getByText('写真を貼る商品の欄を押してから貼り付けてください').waitFor();
  const slot2 = panel.locator('[data-photo-slot]').nth(1);
  const slot2Id = await slot2.getAttribute('data-photo-slot');
  await paste([{bytes: await jpeg({color: '#5a5'}), name: 'm1.jpg'}, {bytes: await jpeg({color: '#55a'}), name: 'm2.jpg'}], `[data-photo-slot="${slot2Id}"]`);
  await until(async () => (await slot2.locator('[data-photo]').count()) === 2, 'みやこ町の2つ目の商品に2枚が入らない');
  assert.equal(await panel.locator('[data-photo-slot]').first().locator('[data-photo]').count(), 0);
  // みやこ町の用紙の納品名（J7）：2つ目の用紙を押すと2つ目の商品の納品名へ
  assert.equal(await panel.getByLabel('納品名（1）').inputValue(), 'シャワーいす');
  await preview.locator('[data-pv-field="photoName"]').nth(1).click();
  await until(async () => (await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === '納品名（2）', 'みやこ町の2枚目の用紙の納品名を押しても2つ目の商品の欄へ行かない');
  await panel.screenshot({path: join(out, 'delivery-panel-miyako.png')});

  // ---- スマホの幅：横にはみ出さない
  await page.setViewportSize({width: 390, height: 844});
  await page.waitForTimeout(300);
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1, 'スマホの幅で横にはみ出している');
  await page.getByLabel('保険者', {exact: true}).selectOption('yukuhashi');
  await panel.waitFor();
  await until(async () => (await panel.locator('[data-photo]').count()) === 6, '行橋市に戻すと写真が出ない');
  await panel.screenshot({path: join(out, 'delivery-panel-390.png')});
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1, 'スマホの幅で横にはみ出している（行橋市）');

  assert.deepEqual(errors, []);
  console.log('ok: 納品写真（何枚も貼る・日付・撮影日・納品名・Excel・みやこ町・スマホの幅）');
} finally {
  await browser.close();
  server.close();
}
