/* 資料の取り込み：Excel・CSV を読み、ダッシュボードのデータの形にする。
   読み取った結果（資料ごとの「かけら」）はこの端末の中（IndexedDB）にだけ置き、外へは送らない。
   TaiyoImport.read(file) → かけら、TaiyoImport.build(かけら一式) → {DATA, 'APP.CO', ...} */
(function (G) {
  'use strict';
  const T = {};
  /* ---------- 共通 ---------- */
  const S = v => v == null ? '' : String(v).replace(/[\s　]+/g, ' ').trim();
  const S0 = v => S(v).replace(/ /g, '');
  const N = v => { if (typeof v === 'number') return isFinite(v) ? v : null; const s = S0(v).replace(/[,円]/g, ''); return s !== '' && !isNaN(+s) ? +s : null; };
  const N0 = v => N(v) || 0;
  const pad = n => String(n).padStart(2, '0');
  const ymH = (y, m) => `${y}-${pad(m)}`;
  const fyOf = (y, m) => m >= 4 ? y : y - 1;
  const fyMonths = fy => Array.from({length: 12}, (_, i) => { const m = 4 + i; return m > 12 ? ymH(fy + 1, m - 12) : ymH(fy, m); });
  const offShort = s => S0(s).replace(/営業所$/, '');
  const lastName = s => S(s).split(' ')[0].replace(/[（(].*$/, '');
  T.util = {S, S0, N, fyOf, fyMonths, offShort, lastName};

  /* シートを2次元の表（0始まり）にする。A1 から始める */
  function grid(ws) {
    const X = G.XLSX; if (!ws || !ws['!ref']) return [];
    const r = X.utils.decode_range(ws['!ref']), out = [];
    for (let i = 0; i <= r.e.r; i++) { const row = []; for (let j = 0; j <= r.e.c; j++) { const c = ws[X.utils.encode_cell({r: i, c: j})]; row.push(c ? (c.v instanceof Date ? c.v : c.v) : null); } out.push(row); }
    return out;
  }
  const sheet = (wb, re) => { const n = wb.SheetNames.find(x => re.test(x)); return n ? {name: n, g: grid(wb.Sheets[n])} : null; };
  const findCell = (g, re, maxR = g.length, maxC = 200) => { for (let i = 0; i < Math.min(maxR, g.length); i++) for (let j = 0; j < Math.min(maxC, (g[i] || []).length); j++) if (re.test(S(g[i][j]))) return [i, j]; return null; };

  /* ---------- 種類の見分け ---------- */
  T.kinds = {
    report: '売上状況報告書（ランキングのブック）',
    tanto: '営業所・担当別売上実績',
    bunrui: '販売区分・商品分類別 販売売上',
    bed: '特価ベッド契約台数',
    tanka: '担当別契約単価',
    kyotaku: '居宅別売上推移表',
    sales: '売上照会（CSV）'
  };
  function detect(wb, name) {
    const ns = wb.SheetNames.join('|');
    if (/売上推移/.test(ns) && /レンタル個人売上状況報告書/.test(ns)) return 'report';
    if (/担当別売上実績/.test(ns)) return 'tanto';
    if (/特価ベッド/.test(ns)) return 'bed';
    if (['営業所別', '担当別', '居宅別'].every(n => wb.SheetNames.some(x => S0(x) === n))) return 'tanka';
    if (T.isKyotaku && T.isKyotaku(wb)) return 'kyotaku';
    for (const n of wb.SheetNames.slice(0, 3)) { const g = grid(wb.Sheets[n]).slice(0, 8); if (g.some(r => r.some(v => /販売区分.*商品分類別/.test(S(v))))) return 'bunrui'; }
    return null;
  }
  T.detect = detect;

  /* ---------- 1) 担当別売上実績 ---------- */
  function parseTanto(wb, name) {
    const sh = sheet(wb, /^担当別売上実績/); if (!sh) throw new Error('「担当別売上実績」シートがありません');
    const g = sh.g, fy = N(g[0][0]) || null;
    const hr = g.findIndex((r, i) => i < 10 && S(r[0]) === '営業所' && /担当/.test(S(r[1])));
    if (hr < 0) throw new Error('担当別売上実績の見出しが読めません');
    const cols = [];   // 月の列：月の数字（4..3）の列＝予算、+1＝実績
    g[hr].forEach((v, j) => { const m = N(v); if (m != null && m >= 1 && m <= 12 && Number.isInteger(m) && !/累計/.test(S(v))) cols.push({m, j}); });
    if (!fy || cols.length < 12) throw new Error('担当別売上実績の月の列が読めません');
    const months = cols.map(c => c.m >= 4 ? ymH(fy, c.m) : ymH(fy + 1, c.m));
    const KEY = {'レンタル売上': 'r', '住宅改修': 'j', '商品販売': 's'};
    const ppl = [], skip = /合計|^本社売上$|^予備$|^－+$|^-+$/;
    let off = '', cur = null;
    for (let i = hr + 2; i < g.length; i++) {
      const r = g[i]; if (S(r[0])) off = offShort(r[0]);
      if (S(r[1])) { const nm = S(r[1]); cur = skip.test(S0(nm)) || !off || /合計/.test(off) ? null : {o: off, l: S0(nm), b: {r: [], j: [], s: []}, a: {r: [], j: [], s: []}}; if (cur) ppl.push(cur); }
      const k = KEY[S0(r[2])]; if (!cur || !k) continue;
      cols.forEach((c, x) => { cur.b[k][x] = N(r[c.j]); cur.a[k][x] = N(r[c.j + 1]); });
    }
    // 実績の入っている最後の月
    let last = -1; cols.forEach((c, x) => { if (ppl.some(p => ['r', 'j', 's'].some(k => p.a[k][x]))) last = x; });
    // 担当コード・名前（個人予算）
    const bs = sheet(wb, /^個人予算/); const codes = {};
    if (bs) { const h = bs.g[0].map(S0), io = h.indexOf('営業所'), ic = h.indexOf('担当コード'), inm = h.indexOf('担当名');
      bs.g.slice(1).forEach(r => { const o = offShort(r[io]), c = N(r[ic]), nm = S(r[inm]); if (o && c && nm) codes[o + '|' + lastName(nm)] = codes[o + '|' + lastName(nm)] || {c, nm}; }); }
    ppl.forEach(p => { const x = codes[p.o + '|' + p.l] || codes[p.o + '|' + p.l.replace(/[（(].*$/, '')]; if (x) p.c = x.c; });
    const asOf = (/(\d{1,2})月(\d{1,2})日時点/.exec(name || '') || []).slice(1).map(Number);
    // 営業所別売上実績（12か月の予算・実績）
    const offTbl = {}, os = sheet(wb, /^営業所別売上実績/);
    if (os) { const og = os.g, oh = og.findIndex((r, i) => i < 10 && S(r[0]) === '営業所'); const oc = [];
      if (oh >= 0) og[oh].forEach((v, j) => { const m = N(v); if (m != null && m >= 1 && m <= 12 && Number.isInteger(m)) oc.push(j); });
      const OK = {'レンタル売上': 'r', '住宅改修': 'j', '商品販売': 's', '販売計': 'h'}; let o2 = '';
      for (let i = oh + 2; oh >= 0 && i < og.length; i++) { const r = og[i]; if (S(r[0])) o2 = offShort(r[0]); const k = OK[S0(r[1])]; if (!o2 || !k) continue;
        (offTbl[o2] = offTbl[o2] || {})[k] = {b: oc.map(j => N(r[j])), a: oc.map(j => N(r[j + 1]))}; } }
    // 個人予算（12か月）
    const budget = [];
    if (bs) { const h = bs.g[0].map(S0), col = n => h.indexOf(n), mc = ['4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月', '1月', '2月', '3月'].map(col);
      bs.g.slice(1).forEach(r => { const o = offShort(r[col('営業所')]), nm = S(r[col('担当名')]), ty = S0(r[col('目標種別')]); if (!o || !nm || !ty) return;
        const isTot = /計$/.test(S0(nm)), code = S(r[col('担当コード')]); if (!isTot && !/^\d+$/.test(code)) return;
        budget.push({o, code: isTot ? '' : code, tot: isTot ? 1 : 0, name: nm, type: ty, monthly: mc.map(j => j < 0 ? null : N(r[j])), h1: N(r[col('上期計')]), h2: N(r[col('下期計')]), fy: N(r[col('年度計')])}); }); }
    return {kind: 'tanto', fy, months: months.slice(0, last + 1), monthsFY: months, ppl: ppl.map(p => ({...p, bY: p.b, aY: p.a, b: cut(p.b, last), a: cut(p.a, last)})), offTbl, budget, asOfMD: asOf.length ? asOf : null, label: `${fy}年度 ${last >= 0 ? +months[last].slice(5) + '月' : ''}まで`};
  }
  const cut = (o, last) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.slice(0, last + 1)]));

  /* ---------- 2) 売上状況報告書（ランキングのブック） ---------- */
  function periodOf(g) {   // 「2026年11月1日～2026年11月30日」
    for (let i = 0; i < Math.min(3, g.length); i++) for (const v of g[i] || []) { const m = /(\d{4})年(\d{1,2})月(\d{1,2})日[～~〜-](\d{4})年(\d{1,2})月(\d{1,2})日/.exec(S0(v)); if (m) return {y: +m[1], m: +m[2], d1: +m[3], d2: +m[6]}; }
    return null;
  }
  function parseReport(wb, name) {
    const out = {kind: 'report', off: {}, ppl: [], offMonth: {}};
    // 売上推移：所長・副所長・営業員数・前年度3月・各月の予算と実績
    const sh = sheet(wb, /^売上推移/); if (!sh) throw new Error('「売上推移」シートがありません');
    const g = sh.g, hr = g.findIndex((r, i) => i < 8 && S(r[0]) === '営業所');
    if (hr < 0) throw new Error('売上推移の見出しが読めません');
    const H = g[hr], H2 = g[hr + 1] || [];
    const mcols = []; let m3c = -1;
    H.forEach((v, j) => { const s = S0(v); if (/年度.*3月/.test(s) && S0(H2[j + 1]) === '実績') m3c = j + 1;
      const m = /^(\d{1,2})月(?:\((\d{1,2})\/(\d{1,2}))?/.exec(s); if (m && S0(H2[j]) === '予算' && !mcols.some(c => c.m === +m[1])) mcols.push({m: +m[1], at: m[2] ? [+m[2], +m[3]] : null, b: j, a: H2.findIndex((x, k) => k > j && k < j + 4 && S0(x) === '実績')}); });
    let off = null; const KEY = {'レンタル売上': 'r', '住宅改修': 'j', '商品販売': 's'};
    for (let i = hr + 2; i < g.length; i++) {
      const r = g[i], o = S0(r[0]);
      if (o) { off = /計|合計|本社|調整|^※/.test(o) ? null : offShort(o); if (off) out.off[off] = {chief: S0(r[1]).replace(/^[-－]$/, '') || null, sub: S0(r[2]).replace(/^[-－]$/, '') || null, staffN: N(r[3]), m3: {}, b: {r: [], j: [], s: []}, a: {r: [], j: [], s: []}, mm: []}; }
      const k = KEY[S0(r[5])]; if (!off || !k) continue;
      const x = out.off[off]; x.m3[k] = N(r[m3c]);
      mcols.forEach((c, q) => { x.b[k][q] = N(r[c.b]); x.a[k][q] = c.a > 0 ? N(r[c.a]) : null; x.mm[q] = c.m; });
    }
    // 年度：個人別のシートの A1（年）か、期間から
    const anyP = wb.SheetNames.find(n => /レンタル個人売上状況報告書/.test(n)), pg = anyP ? grid(wb.Sheets[anyP]) : [];
    const per = periodOf(pg) || periodOf(sheet(wb, /累計/)?.g || []);
    if (!per) throw new Error('報告書の期間（○年○月○日～）が読めません');
    out.year = per.y; out.month = per.m; out.ym = ymH(per.y, per.m); out.fy = fyOf(per.y, per.m);
    out.full = per.d1 === 1 && per.d2 === new Date(per.y, per.m, 0).getDate();
    out.mcols = mcols.map(c => c.m);
    out.mym = mcols.map(c => ymH(c.m >= 4 ? out.fy : out.fy + 1, c.m));
    /* 確定か途中か：見出しの（12/7AM）がその月の末日より後なら確定、月の中なら途中。（）がなければ確定 */
    out.mconf = mcols.map((c, q) => { if (!c.at) return true; const [y, m] = out.mym[q].split('-').map(Number), ay = c.at[0] < m ? y + 1 : y; return new Date(ay, c.at[0] - 1, c.at[1]) > new Date(y, m, 0); });
    out.mat = mcols.map(c => c.at);
    // 実績が入っている最後の月（売上推移）
    let last = -1; mcols.forEach((c, q) => { if (Object.values(out.off).some(x => ['r', 'j', 's'].some(k => x.a[k][q]))) last = q; });
    out.lastIdx = last;
    // 個人別のシート：月の明細（新規納品・回収・純増・特価ベッド・販売の利益）
    wb.SheetNames.filter(n => /レンタル個人売上状況報告書（.+）/.test(n)).forEach(n => {
      const o = /（(.+)）/.exec(n)[1], pg = grid(wb.Sheets[n]);
      const nr = pg.findIndex((r, i) => i < 8 && /項\s*目/.test(S(r[0])));
      if (nr < 0) return;
      const people = []; pg[nr].forEach((v, j) => { const s = S(v); if (j >= 3 && s && !/^[-－]+$/.test(S0(s))) people.push({n: s, j}); });
      const lab = i => { const a = [0, 1, 2].map(j => S0(pg[i][j])).filter(Boolean); return a.length ? a[a.length - 1] : ''; };
      const rowOf = (re, from = 0) => { for (let i = from; i < pg.length; i++) if (re.test(lab(i))) return i; return -1; };
      const iA = rowOf(/新規納品レンタル合計/), iNew = rowOf(/^内新規/), iFk = rowOf(/^内復活/), iJun = rowOf(/月度純増/), iB = rowOf(/回収済みレンタル合計/);
      const iBed = rowOf(/特別価格レンタル計/), iSS = rowOf(/商品販売売上額/), iSP = rowOf(/商品販売利益額/), iJS = rowOf(/住宅改修売上額/), iJP = rowOf(/住宅改修利益額/), iHS = rowOf(/^販売売上額/), iHP = rowOf(/^販売売上利益額/);
      const pair = (i, j) => i < 0 ? null : [N0(pg[i][j]), N0(pg[i][j + 1])];
      const one = (i, j) => i < 0 ? null : N(pg[i][j]);
      people.forEach(p => { const d = {nohin: pair(iA, p.j), new: pair(iNew, p.j), fk: pair(iFk, p.j), kai: pair(iB, p.j), jun: pair(iJun, p.j), bed: pair(iBed, p.j), sS: one(iSS, p.j), sP: one(iSP, p.j), jS: one(iJS, p.j), jP: one(iJP, p.j), hS: one(iHS, p.j), hP: one(iHP, p.j)};
        if (p.n === '合計') out.offMonth[o] = d; else if (p.n !== 'その他') out.ppl.push({o, n: p.n, l: lastName(p.n), oct: d}); });
    });
    out.label = `${per.y}年${per.m}月${out.full ? '' : '（途中）'}`;
    out.rank = parseRanking(wb);
    return out;
  }
  /* ランキング表彰：部門ごとの上位（順位・営業所・営業員・台数/金額） */
  function parseRanking(wb) {
    const sh = sheet(wb, /ランキング表彰/); if (!sh) return null;
    const g = sh.g, status = /暫定/.test(S(g[0] && g[0][0])) ? '暫定' : '確定';
    const msg = []; g.forEach(r => r.forEach(v => { if (/奨励金/.test(S(v))) msg.push(String(v)); }));
    const blocks = [];   // {title, r, c, cols}
    for (let i = 0; i < g.length; i++) for (let j = 0; j < (g[i] || []).length; j++) {
      const s = S(g[i][j]); if (!/^[①-⑳]/.test(s)) continue;
      const hr = i + 1, h = (g[hr] || []).slice(j, j + 6).map(S0); if (h[0] !== '順位') continue;
      blocks.push({title: s.replace(/^[①-⑳]\s*/, ''), no: s[0], r: hr, c: j, h});
    }
    const list = blocks.map(b => { const rows = [];
      for (let i = b.r + 1; i < g.length; i++) { const rk = N(g[i][b.c]); if (rk == null) { if (rows.length) break; else continue; } const o = offShort(g[i][b.c + 1]), nm = S(g[i][b.c + 2]); if (!nm) continue;
        const v = b.h.indexOf('台数') > 0 ? [N0(g[i][b.c + b.h.indexOf('台数')]), N0(g[i][b.c + b.h.indexOf('金額')])] : [0, N0(g[i][b.c + b.h.indexOf('金額')])];
        rows.push({rk, o, n: nm, v}); }
      return {title: b.title, no: b.no, rows}; });
    return {status, msg: msg[0] || '', list};
  }

  /* ---------- 読み込み ---------- */
  T.readFile = async function (file) {
    const buf = await file.arrayBuffer(), name = file.name || '';
    if (/\.csv$/i.test(name) || isCsv(buf)) return parseSalesCsv(buf, name);
    const wb = G.XLSX.read(buf, {type: 'array', cellDates: true, cellFormula: false, cellHTML: false, cellStyles: false, bookVBA: false});
    return T.readBook(wb, name);
  };
  T.readBook = function (wb, name) {
    const k = detect(wb, name); if (!k) throw new Error('どの資料か分かりませんでした');
    const P = {tanto: T.parseTanto, report: T.parseReport, bunrui: T.parseBunrui, bed: T.parseBed, tanka: T.parseTanka, kyotaku: T.parseKyotaku}[k];
    if (!P) throw new Error('この資料の読み取りは準備中です');
    const x = P(wb, name); x.kind = k; x.file = name; x.at = new Date().toISOString(); return x;
  };
  function isCsv(buf) { const b = new Uint8Array(buf.slice(0, 4)); return !(b[0] === 0x50 && b[1] === 0x4b) && !(b[0] === 0xd0 && b[1] === 0xcf); }
  function parseSalesCsv(buf, name) { if (!T.parseSales) throw new Error('この資料の読み取りは準備中です'); const x = T.parseSales(buf, name); x.kind = 'sales'; x.file = name; x.at = new Date().toISOString(); return x; }
  T.grid = grid; T.sheet = sheet; T.findCell = findCell; T.periodOf = periodOf;
  T.parseTanto = parseTanto; T.parseReport = parseReport;
  G.TaiyoImport = T;
})(typeof window !== 'undefined' ? window : globalThis);
