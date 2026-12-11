/* 販売区分・商品分類別 販売売上（営業所ごとのシート）の読み取りと組み立て */
(function (G) {
  'use strict';
  const T = G.TaiyoImport, {S, S0, N, fyOf, offShort, lastName} = T.util;
  const pad = n => String(n).padStart(2, '0');
  const r1 = v => v == null || isNaN(v) ? null : Math.round(v * 10) / 10;
  const k1 = v => v == null ? 0 : Math.round(v / 1000);
  const pc = v => { const n = N(v); return n == null ? null : r1(n * 100); };
  function offSheet(g, name) {
    const hdrs = []; g.forEach((r, i) => { if (S0(r[1]) === '販売区分' && S0(r[4]) === '件数') hdrs.push(i); });
    if (!hdrs.length) return null;
    const names = [], rows = [];
    hdrs.forEach((h, bi) => {
      const nr = g[h - 1] || [], cols = [];
      for (let j = 4; j < Math.min(nr.length + 5, 40); j += 5) { if (S0(g[h][j]) !== '件数') break; const nm = S(nr[j]) || S(nr[j + 2]) || S(nr[j + 1]); const code = /^\d+$/.test(S0(nr[j])) ? S0(nr[j]) : ''; const nn = code ? S(nr[j + 2]) || S(nr[j + 1]) : nm; if (nn) cols.push({j, nm: /営業所計/.test(nn) ? '営業所計' : nn, code}); }
      const end = hdrs[bi + 1] || g.length;
      const bodyRows = []; for (let i = h + 1; i < end; i++) { const lab = [1, 2, 3].map(j => S(g[i][j])); const lv = lab.findIndex(Boolean); if (lv < 0) continue; bodyRows.push({i, l: lab[lv].replace(/\s+/g, ''), lv}); if (/^合計$/.test(S0(lab[lv]))) break; }
      cols.forEach(c => {
        const vals = bodyRows.map(b => { const r = g[b.i]; return [N(r[c.j]) || 0, k1(N(r[c.j + 1])), pc(r[c.j + 2]), k1(N(r[c.j + 3])), pc(r[c.j + 4])]; });
        const zero = vals.every(v => !v[0] && !v[1]);
        if (c.nm !== '営業所計' && zero && /その他/.test(c.nm)) return;
        names.push({nm: c.nm, code: c.code, vals, rows: bodyRows});
      });
    });
    const base = names[0]; if (!base) return null;
    const out = {names: names.map(n => n.nm === '営業所計' ? n.nm : lastName(n.nm)), codes: names.map(n => n.code), rows: base.rows.map((b, k) => ({l: b.l.replace(/^合計$/, '合計'), lv: b.lv, v: names.map(n => n.vals[k] || [0, 0, null, 0, null])}))};
    // 商品分類別売上ランキング（右側）：題の行（「①住宅改修」など）の次の行が「順位」
    const rank = [];
    for (let i = 0; i < g.length; i++) for (let j = 30; j < (g[i] || []).length; j++) {
      if (S0(g[i][j]) !== '順位' || S0(g[i][j + 1]) !== '分類名２') continue;
      const t = g[i - 1] || [], title = S(t[j]).replace(/\s+/g, '　').replace(/特定具駆使用具/, '特定福祉用具');
      const v = [N(t[j + 2]) || 0, k1(N(t[j + 3])), pc(t[j + 4]), k1(N(t[j + 5])), pc(t[j + 6])], items = [];
      for (let k = i + 1; k < g.length; k++) { const rk = N(g[k][j]); if (rk == null) break; items.push({rk, name: S(g[k][j + 1]), n: N(g[k][j + 2]) || 0, s: k1(N(g[k][j + 3])), sh: pc(g[k][j + 4]) || 0, g: k1(N(g[k][j + 5])), r: pc(g[k][j + 6]) || 0, rk2: N(g[k][j + 7])}); }
      rank.push({name: title, v, items});
    }
    out.rank = rank; return out;
  }
  T.parseBunrui = function (wb, name) {
    const offs = {}; let ym = null, upd = null, fy = null, mo = null;
    wb.SheetNames.forEach(n => { const g = T.grid(wb.Sheets[n]); const t = (g[0] || []).map(S).join(' ');
      const m = /(\d{4})年度\s*(\d{1,2})月/.exec(t); if (!m || !/販売区分.*商品分類別/.test(t)) return;
      fy = +m[1]; mo = +m[2]; const o = /【\s*(.+?)\s*】/.exec(t); const key = o ? offShort(o[1]) : n;
      if (!upd) { const d = (g[0] || []).find(v => v instanceof Date); if (d) upd = d; }
      const x = offSheet(g, n); if (x) offs[key] = x; });
    if (!Object.keys(offs).length) throw new Error('販売区分・商品分類別の表が読めません');
    const y = mo >= 4 ? fy : fy + 1; ym = `${y}-${pad(mo)}`;
    const ud = upd ? `${upd.getFullYear()}/${pad(upd.getMonth() + 1)}/${pad(upd.getDate())}` : '';
    const part = upd && upd.getFullYear() === y && upd.getMonth() + 1 === mo ? `途中・${upd.getMonth() + 1}/${upd.getDate()}時点` : '';
    return {kind: 'bunrui', ym, month: mo, fy, upd: ud, part, offs, label: `${fy}年度 ${mo}月${part ? '（' + part + '）' : ''}`};
  };
  T.builders.push(function (P, opt, out) {
    const L = (P.bunrui || []).slice().sort((a, b) => a.ym < b.ym ? -1 : 1), B = L[L.length - 1]; if (!B) return;
    const D = out.DATA || (out.DATA = (typeof window !== 'undefined' && window.__SKEL ? window.__SKEL('DATA') : {rep: null}));
    const home = opt.office && B.offs[opt.office] ? opt.office : (B.offs['行橋'] ? '行橋' : Object.keys(B.offs)[0]), x = B.offs[home];
    D.rep = D.rep || {office: home + '営業所', hanbai: null, monthly: null};
    D.rep.office = home + '営業所';
    const mk = (b, y) => ({rank: y.rank, title: `${b.fy}年度 ${b.month}月　販売区分・商品分類別 販売売上`, ym: `${b.fy}年度 ${b.month}月`, key: b.ym, upd: b.upd, names: y.names, note: '件数：住宅改修＝売上伝票数、特定福祉用具販売（介護保険）＝顧客名数、紙おむつと消耗品＝顧客コード数、左記以外の販売＝売上伝票内の商品明細数。売上額・利益額は千円。', rows: y.rows, part: b.part, src: b.file});
    D.rep.hanbai = mk(B, x);
    // 月ごとの表（確定の月と途中の月）。画面は見ている月に合う表を使う
    D.rep.hanbaiAll = L.filter(b => b.offs[home]).map(b => mk(b, b.offs[home]));
  });
})(typeof window !== 'undefined' ? window : globalThis);
