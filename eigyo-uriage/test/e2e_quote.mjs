// 商品検索（あいまい検索・ジャンル）と見積書づくり（今の施設・新しい施設・表にない商品）の試験
// APP_DIR=dist XLSX_JS=… TEST_FILES=（架空の資料のフォルダ） node test/e2e_quote.mjs [w] [h] [tag]
// 資料の中身は表に出さない（数と OK/NG だけを出す）。localhost 以外の通信は止める。
import fs from 'fs'; import path from 'path';
const {chromium} = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs');
const APP = path.resolve(process.env.APP_DIR || 'dist'), XL = process.env.XLSX_JS, TF = process.env.TEST_FILES;
const W = +(process.argv[2] || 1366), H = +(process.argv[3] || 900), tag = process.argv[4] || 'pc';
const b = await chromium.launch({env: {...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8'}});
const ctx = await b.newContext({viewport: {width: W, height: H}, deviceScaleFactor: 1, acceptDownloads: true});
await ctx.addInitScript(() => { try { localStorage.setItem('taiyo_portal_session', JSON.stringify({office: '行橋営業所'})); } catch (e) {} });
await ctx.route('**/*', r => { const u = new URL(r.request().url());
  if (u.hostname === 'localhost') { const f = path.join(APP, decodeURIComponent(u.pathname)); return fs.existsSync(f) ? r.fulfill({path: f}) : r.fulfill({status: 404, body: ''}); }
  if (/xlsx\.full\.min\.js$/.test(u.pathname)) return r.fulfill({path: XL, contentType: 'application/javascript'});
  return r.abort(); });
const page = await ctx.newPage(); const errs = [];
page.on('pageerror', e => errs.push('PAGEERR ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ' ' + m.text().slice(0, 300)); });
page.on('dialog', d => d.accept());
fs.mkdirSync('shots', {recursive: true});
const shot = n => page.screenshot({path: `shots/q_${tag}_${n}.png`});
let ng = 0; const ok = (c, m) => { console.log((c ? 'OK ' : 'NG ') + m); if (!c) ng++; };

await page.goto('http://localhost/test.html'); await page.waitForSelector('.timp', {timeout: 30000});
const files = fs.readdirSync(TF).map(f => ({name: f, mimeType: 'application/octet-stream', buffer: fs.readFileSync(path.join(TF, f))}));
const nav = page.waitForEvent('load', {timeout: 300000});
await page.setInputFiles('.timp input[type=file]', files);
await nav; await page.waitForFunction(() => window.__TAIYO_MAIN_OK, null, {timeout: 60000});
await page.waitForTimeout(600);
if (await page.$('.timp')) await page.click('[data-tclose]');
await page.click('#areas [data-area=hanbai]'); await page.waitForTimeout(600);

// 1) トップのブロックから商品検索・見積書へ
await page.click('.blk[data-blk=search]'); await page.waitForSelector('#pdSq'); await page.waitForTimeout(300);
ok(await page.$('#pdSg') && await page.$('#pdQb'), 'ジャンルの選択と「見積書をつくる」が出る');
const genres = await page.$$eval('#pdSg option', os => os.map(o => o.value).filter(Boolean));
ok(genres.length > 0, `ジャンルの選択肢 ${genres.length} 個`);

// 2) あいまい検索（正規化の決まり）
const rows = async () => page.$$eval('#pdSearch tr[data-pp]', t => t.length);
const typeQ = async q => { await page.fill('#pdSq', q); await page.waitForTimeout(250); return rows(); };
// 商品名の一部（カタカナ2文字）を、表の1行目から取り、半角・ひらがなに変えても同じ数が当たるか
await page.selectOption('#pdSg', genres[0]); await page.waitForTimeout(300);
const g0 = await rows(); ok(g0 > 0, `ジャンルだけで絞り込み：${g0} 商品`);
const name0 = await page.$eval('#pdSearch tr[data-pp] td:nth-child(2)', td => td.textContent);
await page.selectOption('#pdSg', ''); await page.waitForTimeout(200);
const kana = (name0.match(/[ァ-ヶー]{2,}/) || [''])[0].replace(/ー/g, '').slice(0, 2);
if (kana) {
  const a = await typeQ(kana);
  const hira = kana.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  const half = await page.evaluate(k => { const m = {'ア':'ｱ','イ':'ｲ','ウ':'ｳ','エ':'ｴ','オ':'ｵ','カ':'ｶ','キ':'ｷ','ク':'ｸ','ケ':'ｹ','コ':'ｺ','サ':'ｻ','シ':'ｼ','ス':'ｽ','セ':'ｾ','ソ':'ｿ','タ':'ﾀ','チ':'ﾁ','ツ':'ﾂ','テ':'ﾃ','ト':'ﾄ','ナ':'ﾅ','ニ':'ﾆ','ヌ':'ﾇ','ネ':'ﾈ','ノ':'ﾉ','ハ':'ﾊ','ヒ':'ﾋ','フ':'ﾌ','ヘ':'ﾍ','ホ':'ﾎ','マ':'ﾏ','ミ':'ﾐ','ム':'ﾑ','メ':'ﾒ','モ':'ﾓ','ヤ':'ﾔ','ユ':'ﾕ','ヨ':'ﾖ','ラ':'ﾗ','リ':'ﾘ','ル':'ﾙ','レ':'ﾚ','ロ':'ﾛ','ワ':'ﾜ','ン':'ﾝ'};
    return [...k].map(c => m[c] || c.normalize('NFD').replace(/[゙]/, '').replace(/[ァ-ヶ]/, x => m[x] ? m[x] + 'ﾞ' : x)).join(''); }, kana);
  const bh = await typeQ(hira), bz = await typeQ(half), bs = await typeQ(' ' + kana + '　');
  ok(a > 0, `カタカナの一部で ${a} 商品`); ok(bh === a, `ひらがなでも同じ数（${bh}）`); ok(bz === a, `半角カナでも同じ数（${bz}）`); ok(bs === a, `前後の空白・全角空白は気にしない（${bs}）`);
  const two = await typeQ(kana + ' ' + kana.slice(0, 1)); ok(two > 0 && two <= a, `空白で区切ると全部を含むもの（${two}）`);
  const none = await typeQ(kana + ' 存在しない言葉ＸＹＺ'); ok(none === 0, 'どれにも当たらない言葉を足すと 0');
} else ok(false, 'カタカナの商品名が見つからない');
// 固定の例：「エコ」で「エルヴェール　エコスマート」に当たる（正規化の関数で確かめる。資料にない名前でも決まりは同じ）
const fx = await page.evaluate(() => { const h = window.__TAIYO_HITQ; return h ? [h('エコ', 'エルヴェール　エコスマート'), h('えこ', 'エルヴェール　エコスマート'), h('ｴｺ', 'エルヴェール　エコスマート'), h('エルベール', 'エルヴェール　エコスマート'), h('エコ ロール', 'エルヴェール　エコスマート'), h('ＥＣＯ', 'eco-smart')] : null; });
ok(fx && fx.slice(0, 4).every(x => x === true) && fx[4] === false && fx[5] === true, `決まりの例（エコ／えこ／ｴｺ／エルベール → 当たる、「エコ ロール」→ 当たらない、ＥＣＯ→eco）: ${JSON.stringify(fx)}`);

// 3) 見積書：表の［＋］で2品、表にない商品を1品
await typeQ(''); await page.selectOption('#pdSg', genres[0]); await page.waitForTimeout(300);
const btns = await page.$$('#pdSearch button[data-sqa]');
await btns[0].click(); await page.waitForTimeout(150);
await (await page.$$('#pdSearch button[data-sqa]'))[1].click(); await page.waitForTimeout(150);
ok(await page.$$eval('#pdQb .qb-chip', c => c.length) === 2, '［＋］で2品が選ばれる');
ok(await page.$$eval('#pdSearch button.qb-on', c => c.length) === 2, '選んだ行は ✓ になる');
ok(!!(await page.$('#pdSearch')) && !(await page.$('[data-pdgo]')), '行を開かずに選べる（商品情報へ移らない）');
await page.click('[data-qba=manual]'); await page.waitForSelector('#qbmName');
await page.fill('#qbmName', '試験用の新しい商品'); await page.fill('#qbmSpec', '10枚入'); await page.fill('#qbmUnit', '袋'); await page.fill('#qbmCost', '８０'); await page.fill('#qbmPrice', '1,000');
await page.press('#qbmPrice', 'Enter'); await page.waitForTimeout(150);
ok(await page.$$eval('#pdQb .qb-chip', c => c.length) === 3, '表にない商品を手で入れられる（Enter）');
await shot('1_picked');

// 4) 新しい施設：名前がないと止まる → 名前を入れて作る
await page.selectOption('#pdQbTo', ''); await page.waitForTimeout(100);
await page.fill('#pdQbNew', ''); await page.click('[data-qba=make]'); await page.waitForTimeout(150);
ok(/名前/.test(await page.$eval('#pdQbMsg', m => m.textContent)) && !(await page.$('.q-ov .q-dlg')), '新しい施設の名前がないと作らない');
await page.fill('#pdQbNew', '試験の新しい施設'); await page.click('[data-qba=make]'); await page.waitForSelector('.q-ov .q-dlg');
const ed = await page.evaluate(() => ({h2: document.querySelector('.q-ov h2').textContent, to: document.querySelector('.q-ov [data-qf=to]').value, back: !!document.querySelector('.q-ov [data-q=back]'),
  np: [...document.querySelectorAll('.q-ov input[data-qn]')].map(i => i.value), ref: document.querySelectorAll('.q-ov .q-sub').length}));
ok(/通常/.test(ed.h2), '新しい施設は通常の見積書の入力にすぐ入る'); ok(ed.to === '試験の新しい施設', '宛先に施設の名前が入る'); ok(!ed.back, '新しい施設では「種類を選び直す」を出さない');
ok(ed.np.length === 3 && ed.np[2] === '1000', `手入力の単価が見積単価に入る（${ed.np[2]}）`);
ok(ed.np.slice(0, 2).every(v => v !== ''), '選んだ商品は参考単価が見積単価に入っている');
await page.fill('.q-ov input[data-qq="0"]', '3'); await page.waitForTimeout(100);
const e0 = await page.evaluate(() => ({vm: document.querySelector('#qValidM').value, vh: document.querySelector('#qValid').hidden, tax: (document.querySelector('.q-ov input[name=qtax]:checked') || {}).value, fx: document.querySelector('.q-ov textarea[data-qf=fixed]').value}));
ok(e0.vm === 'next' && e0.vh, `有効期限の初めは「次回お見積りまで」（日付の欄は隠れる）`);
ok(e0.tax === 'ex' && /税抜/.test(e0.fx), `書面の価格の初めは税抜（決まった文も税抜）`);
await page.click('.q-ov input[name=qtax][value=in]'); await page.waitForTimeout(100);
const e1 = await page.evaluate(() => ({fx: document.querySelector('.q-ov textarea[data-qf=fixed]').value, tot: document.querySelector('#qTot').textContent}));
ok(/税込/.test(e1.fx) && /税込/.test(e1.tot), '作る画面で税込にすると、決まった文と下の合計も税込に');
await page.click('.q-ov input[name=qtax][value=ex]'); await page.waitForTimeout(100);
// 納品場所・お支払い条件（初めの値・直せる）と、通常の見積でも仕切りを変えられる
const e2 = await page.evaluate(() => ({pl: document.querySelector('.q-ov input[data-qf=place]').value, py: document.querySelector('.q-ov input[data-qf=pay]').value, ck: [...document.querySelectorAll('.q-ov input[data-qk]')].map(i => i.value),
  dl: [...document.querySelectorAll('#qPlaceL option, #qPayL option')].length}));
ok(e2.pl === '御指定場所' && e2.py === '別途ご相談' && e2.dl >= 4, `納品場所・お支払い条件の初め（新しい施設）：${e2.pl}／${e2.py}（候補 ${e2.dl}）`);
ok(e2.ck.length === 3, `通常の見積でも仕切りの欄がある（${e2.ck.length} 行）`);
await page.fill('.q-ov input[data-qk="2"]', 'あ'); await page.click('.q-ov h2'); await page.waitForTimeout(150);
ok(await page.$eval('.q-ov input[data-qk="2"]', i => i.classList.contains('q-bad')) && /仕切り/.test(await page.$eval('#qMsg', m => m.textContent)), '仕切りに数字でないものを入れると知らせる');
await page.fill('.q-ov input[data-qk="2"]', '600'); await page.click('.q-ov h2'); await page.waitForTimeout(150);
const e3 = await page.evaluate(() => ({m: document.querySelector('.q-ov input[data-qm="2"]').value, kn: document.querySelector('.q-ov [data-qkn="2"]').textContent, bad: document.querySelector('.q-ov input[data-qk="2"]').classList.contains('q-bad')}));
ok(!e3.bad && e3.m === '40.0' && /登録/.test(e3.kn), `仕切りを 600 にすると利益率が変わる（単価 1000 → ${e3.m}%・下に「${e3.kn}」）`);
await page.fill('.q-ov input[data-qm="2"]', '50'); await page.click('.q-ov h2'); await page.waitForTimeout(150);
ok(await page.$eval('.q-ov input[data-qn="2"]', i => i.value) === '1200', '利益率 50% を入れると、変えた仕切り 600 から単価 1200 を逆算');
const k0 = await page.$eval('.q-ov input[data-qk="0"]', i => i.value);
if (k0 !== '') { const c0 = Math.round(+k0.replace(/,/g, '') * 2), rd = () => page.evaluate(() => document.querySelector('.q-ov input[data-qm="0"]').value + '|' + document.querySelector('.q-ov [data-qr0="0"]').textContent), r0a = await rd();
  await page.fill('.q-ov input[data-qk="0"]', String(c0)); await page.click('.q-ov h2'); await page.waitForTimeout(150);
  const r0b = await rd(); ok(r0a !== r0b, `登録のある商品も仕切りを変えると利益率が変わる（${r0a} → ${r0b}）`);
  await page.fill('.q-ov input[data-qk="0"]', ''); await page.click('.q-ov h2'); await page.waitForTimeout(150);
  ok(await rd() === r0a && await page.$eval('.q-ov input[data-qk="0"]', i => i.placeholder) !== '', '仕切りを空にすると登録の仕切りに戻る（薄い字で登録の仕切り）');
} else ok(true, '（仕切りの登録がない商品だけ）');
await page.fill('.q-ov input[data-qf=place]', '貴施設 1階倉庫'); await page.waitForTimeout(50);
await shot('2_edit');
await page.click('.q-ov [data-q=make]'); await page.waitForSelector('.q-ov .q-sheet');
const view = await page.evaluate(() => ({h2: document.querySelector('.q-ov h2').textContent, sheet: document.querySelector('.q-ov .q-sheet').textContent}));
ok(/Q-\d{8}-\d\d/.test(view.h2), `見積書が保存される（${view.h2.replace(/^見積書\s*/, '')}）`);
ok(view.sheet.includes('試験の新しい施設') && view.sheet.includes('試験用の新しい商品'), '書面に新しい施設と手入力の商品が出る');
ok(!/仕切り|利益率/.test(view.sheet), '書面に仕切り・利益率は出ない');
const gt = await page.evaluate(() => { const d = document.querySelector('.q-ov .quote-doc'), g = d && d.querySelector('.grand-total'), st = d && d.querySelector('.stamps');
  return g ? {inLeft: !!g.closest('.doc-header .left'), dy: Math.abs(g.getBoundingClientRect().bottom - st.getBoundingClientRect().bottom), bg: getComputedStyle(g.querySelector('.label')).backgroundColor, bgA: getComputedStyle(g).backgroundColor, bgB: getComputedStyle(g.querySelector('.amount')).backgroundColor, k: d.getBoundingClientRect().width / d.offsetWidth * 96 / 25.4, sb: [...d.querySelectorAll('.stamp .sb')].map(e => { const q = e.getBoundingClientRect(); return [q.width, q.height]; })} : null; });
ok(gt && gt.inLeft, '御見積金額は宛先の列の下（左）に出る');
ok(gt && gt.dy < 1, `御見積金額と印の枠の下の端がそろう（差 ${gt ? gt.dy.toFixed(2) : '-'}px）`);
ok(gt && gt.bg === 'rgb(221, 238, 249)', `御見積金額の見出しの所は水色（${gt ? gt.bg : '-'}）`);
ok(gt && gt.sb.length === 2 && gt.sb.every(([w, h]) => Math.abs(w - h) < .6 && Math.abs(w / gt.k - 20) < .3) && Math.abs(gt.sb[0][0] - gt.sb[1][0]) < .6 && Math.abs(gt.sb[0][1] - gt.sb[1][1]) < .6,
  `所長印・担当印の押す所は同じ大きさの 20mm 角（${gt ? gt.sb.map(([w, h]) => (w / gt.k).toFixed(1) + '×' + (h / gt.k).toFixed(1)).join('・') : '-'}mm）`);
ok(gt && gt.bgA === 'rgb(255, 255, 255)' && /rgba\(0, 0, 0, 0\)|transparent|rgb\(255, 255, 255\)/.test(gt.bgB), `金額の所は白（${gt ? gt.bgA + ' / ' + gt.bgB : '-'}）`);
{ const tc = await page.evaluate(() => { const r = [];
    for (const f of ['std', 'simple', 'list', 'cmp', 'yoko']) { document.querySelector(`.q-ov label.q-fo:has(input[value="${f}"]) input`).click();
      const t = document.querySelector('.q-ov .quote-doc .title'), b = t.getBoundingClientRect(), cs = getComputedStyle(t), rg = document.createRange(); rg.selectNodeContents(t);
      const rs = [...rg.getClientRects()], gl = Math.min(...rs.map(x => x.left)), sc = b.width / t.offsetWidth, gr = Math.max(...rs.map(x => x.right)) - (parseFloat(cs.letterSpacing) || 0) * sc;   // 最後の字の後ろの字間は除く（スマホは紙を縮めて出すので倍率をかける）
      const inL = b.left + (parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth)) * sc, inR = b.right - (parseFloat(cs.paddingRight) + parseFloat(cs.borderRightWidth)) * sc;
      r.push([f, (((gl - inL) - (inR - gr)) / sc).toFixed(1)]); }
    document.querySelector('.q-ov label.q-fo:has(input[value="std"]) input').click(); return r; });
  ok(tc.every(([, d]) => Math.abs(d) < 2), `題「御見積書」は帯の中で中央（左右の空きの差 ${tc.map(([f, d]) => f + ' ' + d + 'px').join('・')}）`); }
const doc = () => page.evaluate(() => { const d = document.querySelector('.q-ov .quote-doc'), th = [...d.querySelectorAll('.items-table thead th')].map(t => t.textContent), n = s => +String(s).replace(/[^\d.]/g, '');
  const ip = th.findIndex(t => /^単価/.test(t)), ia = th.findIndex(t => /^金額/.test(t)), td = [...d.querySelector('.items-table tbody tr').children].map(x => x.textContent);
  return {th, price: n(td[ip]), amt: n(td[ia]), tb: [...d.querySelectorAll('.tax-breakdown .tax-row')].map(r => [r.children[0].textContent, n(r.children[1].textContent)]),
    gl: d.querySelector('.grand-total .label').textContent, ga: n(d.querySelector('.grand-total .amount').textContent), valid: d.querySelector('.terms-table-sm').textContent.replace(/\s+/g, ' ').trim(), rem: (d.querySelector('.bottom-remarks-text') || {}).textContent || ''}; });
const ex = await doc();
ok(ex.gl === '御見積金額　合計（税抜）' && ex.ga === ex.tb[0][1] && ex.tb[0][0] === '小計（税抜）', `初めは税抜：御見積金額は小計（税抜）と同じ（${ex.ga}）`);
ok(ex.th.some(t => /単価[\s\S]*税抜/.test(t)) && /税抜/.test(ex.rem), '税抜のときは列の見出し・備考の文も税抜');
ok(/次回お見積りまで/.test(ex.valid), `有効期限は「次回お見積りまで」（${ex.valid}）`);
ok(/納品場所\s*貴施設 1階倉庫/.test(ex.valid) && /お支払い条件\s*別途ご相談/.test(ex.valid), '書面の条件の表に納品場所・お支払い条件が出る');
{ const L = (JSON.parse(await page.evaluate(() => localStorage.getItem('taiyo_eigyo_uriage_v1'))).mod.quote.list || []).slice(-1)[0] || {}, it = (L.items || [])[2] || {};
  ok(L.place === '貴施設 1階倉庫' && L.pay === '別途ご相談' && it.cost === 600 && it.price === 1200, `保存：納品場所・お支払い条件・変えた仕切り（${it.cost}）・単価（${it.price}）`); }
ok(ex.tb[1][1] === Math.floor(ex.tb[0][1] * .1) && ex.tb[2][1] === ex.tb[0][1] + ex.tb[1][1], '税抜：消費税＝小計×10%（切り捨て）、合計＝小計＋消費税');
await shot('3_view');
const dl = page.waitForEvent('download'); await page.click('.q-ov [data-q=xlsx]'); const d = await dl;
ok(/^御見積書_Q-\d{8}-\d\d_試験の新しい施設\.xlsx$/.test(d.suggestedFilename()), `Excel で保存できる（${d.suggestedFilename()}）`);
{ const {createRequire} = await import('module'), X = createRequire(import.meta.url)(path.resolve(XL)), fp = path.join('shots', `q_${tag}.xlsx`); await d.saveAs(fp);
  const ws = X.read(fs.readFileSync(fp), {type: 'buffer', cellFormula: true, cellStyles: true}).Sheets['御見積書'], at = v => Object.keys(ws).find(k => k[0] !== '!' && ws[k].v === v), rc = k => X.utils.decode_cell(k);
  const L = at('御見積金額　合計（税抜）'), S = at('担当印'), A = L && X.utils.encode_cell({r: rc(L).r + 1, c: 0});
  ok(L && S && rc(L).c === 0 && rc(L).r === rc(S).r + 2 && ws[A] && /^[A-Z]+\d+$/.test(ws[A].f || ''), 'Excel も御見積金額は左の列の下（印の枠の下の2行・金額は式）');
  const C = at('所長印'), mg = (ws['!merges'] || []).filter(m => m.s.r === rc(S).r + 1 && m.e.r === rc(S).r + 3), cw = i => (ws['!cols'][i] || {}).width * 10 * 25.4 / 96;   // 列幅（字）→ mm（Excel の決まり：ピクセル＝幅×数字の幅 10px）
  const wd = m => { let t = 0; for (let i = m.s.c; i <= m.e.c; i++) t += cw(i); return t; }, ht = [1, 2, 3].reduce((a, k) => a + (((ws['!rows'] || [])[rc(S).r + k] || {}).hpt || 0), 0);
  { const P = at('納品場所　貴施設 1階倉庫'), Y = at('お支払い条件　別途ご相談'), V = at('見積有効期限　次回お見積りまで');
    ok(P && Y && V && rc(P).r === rc(V).r + 1 && rc(Y).r === rc(P).r + 1 && rc(Y).r < rc(L).r, `Excel の条件の表にも納品場所・お支払い条件（有効期限の下・御見積金額より上：${[V, P, Y].join('・')}）`); }
  ok(C && mg.length === 2 && mg.every(m => Math.abs(wd(m) - 20) < .1) && mg[0].e.c - mg[0].s.c === mg[1].e.c - mg[1].s.c && Math.abs(ht - 56.7) < .3, `Excel の所長印・担当印も 20mm 角（幅 ${mg.map(wd).map(v => v.toFixed(1)).join('・')}mm／高さ ${(ht / 72 * 25.4).toFixed(1)}mm）`); }
// 4b) 見る画面で税込に切り替える（その見積に残る。印刷・Excel も同じ）
await page.click('.q-ov input[name=qtax][value=in]'); await page.waitForTimeout(200);
const inn = await doc(), T = inn.tb[2] ? inn.tb[2][1] : NaN, tx = Math.floor(T * 10 / 110);
ok(inn.price === Math.floor(Math.round(ex.price * 110 * 100) / 10000) && inn.amt === inn.price * 3, `税込：単価＝税抜×1.1（切り捨て）${ex.price}→${inn.price}、金額＝数量×税込単価`);
ok(T === inn.amt && inn.tb[0][0] === '税抜金額' && inn.tb[1][1] === tx && inn.tb[0][1] === T - tx && inn.gl === '御見積金額　合計（税込）' && inn.ga === T, `税込：合計＝金額の合計 ${T}、消費税＝合計×10/110（切り捨て）${tx}、税抜金額＝合計−消費税、御見積金額は合計（税込）`);
ok(inn.th.some(t => /単価[\s\S]*税込/.test(t)) && inn.th.some(t => /金額[\s\S]*税込/.test(t)) && /税込/.test(inn.rem) && !/税抜です/.test(inn.rem), '税込のときは列の見出し・備考の文も税込');
{ const dl2 = page.waitForEvent('download'); await page.click('.q-ov [data-q=xlsx]'); const d2 = await dl2;
  const {createRequire} = await import('module'), X = createRequire(import.meta.url)(path.resolve(XL)), fp = path.join('shots', `q_${tag}_in.xlsx`); await d2.saveAs(fp);
  const ws = X.read(fs.readFileSync(fp), {type: 'buffer', cellFormula: true}).Sheets['御見積書'], at = v => Object.keys(ws).find(k => k[0] !== '!' && ws[k].v === v), rc = k => X.utils.decode_cell(k);
  const L = at('御見積金額　合計（税込）'), A = L && ws[X.utils.encode_cell({r: rc(L).r + 1, c: 0})], S = at('税抜金額'), hd = Object.keys(ws).filter(k => k[0] !== '!' && /^単価/.test(String(ws[k].v)));
  const tr = S && rc(S).r, tc = S && Object.keys(ws).filter(k => k[0] !== '!' && rc(k).r === tr + 1 && typeof ws[k].v === 'number').map(k => ws[k]);
  ok(L && A && A.v === T && S && hd.length && hd.every(k => /税込/.test(ws[k].v)) && tc && tc.length === 1 && /INT\(ROUND\(/.test(tc[0].f || '') && tc[0].v === tx, `Excel も税込（御見積金額 ${A ? A.v : '-'}・消費税は式 ${tc && tc[0] ? tc[0].f : '-'}）`); }
await page.click('.q-ov [data-q=close]'); await page.waitForTimeout(200);

// 5) 作った見積書の一覧（この画面）・保存（読み直しても残る）
await page.click('[data-qba=list]'); await page.waitForTimeout(150);
ok(await page.$$eval('#pdQb [data-qbl=open]', x => x.length) === 1, '作った見積書の一覧に出る');
await page.reload(); await page.waitForFunction(() => window.__TAIYO_MAIN_OK, null, {timeout: 60000}); await page.waitForTimeout(500);
if (await page.$('.timp')) await page.click('[data-tclose]');
ok(await page.$('#pdQb') && await page.$$eval('#pdQb .qb-chip', c => c.length) === 3, '読み直しても選んだ商品が残る');
ok(await page.$$eval('#pdQb [data-qbl=open]', x => x.length) === 1, '読み直しても見積書が残る');
await page.click('#pdQb [data-qbl=open]'); await page.waitForSelector('.q-ov .q-sheet');
ok((await doc()).gl === '御見積金額　合計（税込）', '読み直しても、その見積は税込のまま');
await page.click('.q-ov input[name=qtax][value=ex]'); await page.waitForTimeout(200);
{ const b2 = await doc(); ok(b2.gl === '御見積金額　合計（税抜）' && b2.price === ex.price && /税抜です/.test(b2.rem), '税抜に戻すと元の単価・決まった文に戻る'); }
await page.click('.q-ov [data-q=close]');

// 6) 今の施設あて：種類を選ぶ → 通常 → 選んだ商品が入る
const fk = await page.$$eval('#pdQbTo option', os => (os.find(o => o.value) || {}).value || '');
if (fk) {
  await page.selectOption('#pdQbTo', fk); await page.waitForTimeout(150);
  ok(!(await page.$('#pdQbNew')), '今の施設を選ぶと名前の欄は消える');
  await page.click('[data-qba=make]'); await page.waitForSelector('.q-ov .q-pick');
  await page.click('.q-ov [data-q=normal]'); await page.waitForSelector('.q-ov input[data-qn]');
  const n2 = await page.$$eval('.q-ov input[data-qn]', x => x.length), v2 = await page.$$eval('.q-ov input[data-qn]', x => x.map(i => i.value));
  ok(n2 === 3, `今の施設あてでも3品が入る（${n2}）`); ok(v2[2] === '1000', '種類を選んでも手入力の単価は残る');
  { const pp = await page.evaluate(() => [document.querySelector('.q-ov input[data-qf=place]').value, document.querySelector('.q-ov input[data-qf=pay]').value]);
    ok(pp[0] === '御指定場所' && pp[1] === '従来通り', `今の施設の初めは ${pp.join('／')}`); }
  await page.click('.q-ov [data-q=back]'); await page.click('.q-ov [data-q=normal]'); await page.waitForSelector('.q-ov input[data-qn]');
  ok((await page.$$eval('.q-ov input[data-qn]', x => x.map(i => i.value)))[2] === '1000', '種類を選び直しても初めの単価に戻る');
  await page.click('.q-ov [data-q=close]');
} else ok(false, '施設がない');

// 7) 外す・空にする
await page.click('#pdQb [data-qbx="2"]'); await page.waitForTimeout(100);
ok(await page.$$eval('#pdQb .qb-chip', c => c.length) === 2, '×で外せる');
await page.click('[data-qba=clear]'); await page.waitForTimeout(150);
ok(await page.$$eval('#pdQb .qb-chip', c => c.length) === 0 && await page.$$eval('#pdSearch button.qb-on', c => c.length) === 0, '空にすると表の ✓ も消える');

// 8) トップの「＋ 見積書を作成」から「全商品から探す」へ
await page.click('.crumb [data-go=top], .crumb .back').catch(() => {}); await page.waitForTimeout(400);
const act = await page.$('#main .acts [data-act=quote]');
if (act) { await act.click(); await page.waitForSelector('.qp'); await page.click('.qp [data-qp=search]'); await page.waitForSelector('#pdQb'); ok(true, '「＋ 見積書を作成」から全商品の検索へ移れる'); }
else ok(false, 'トップに「＋ 見積書を作成」がない');
console.log('scrollW', await page.evaluate(() => document.documentElement.scrollWidth), 'W', W);
console.log('ERRORS', errs.length); errs.slice(0, 20).forEach(e => console.log('  ', e));
console.log(ng ? `NG ${ng} 件` : 'すべて OK');
await b.close();
process.exit(ng || errs.length ? 1 : 0);
