/* 特価ベッド契約台数（特価ベッド・解約理由報告）の読み取りと組み立て */
(function (G) {
  'use strict';
  const T = G.TaiyoImport, {S, S0, N, fyOf, fyMonths, offShort} = T.util;
  const pad = n => String(n).padStart(2, '0');
  const ymOf = v => v instanceof Date ? `${v.getFullYear()}-${pad(v.getMonth() + 1)}` : (/^(\d{4})[-/](\d{1,2})/.exec(S(v)) || []).slice(1).map((x, i) => i ? pad(x) : x).join('-') || null;
  const REASONS = ['保険へ', '入所', '入院', '死亡', 'ADL向上', '購入', '機種交換（不具合）', '転居', '退所', '他社との入替', '本人拒否', '他営業所へ移動', 'その他', '計'];
  const reasonKey = s => { const t = S0(s).replace(/\n/g, ''); if (/保険/.test(t)) return '保険へ'; if (/逝去|死亡/.test(t)) return '死亡'; if (/ADL|不要/.test(t)) return 'ADL向上'; if (/機種交換/.test(t)) return '機種交換（不具合）'; if (/他営業所/.test(t)) return '他営業所へ移動'; if (/他社/.test(t)) return '他社との入替'; return REASONS.find(r => t === r || t.startsWith(r)) || null; };
  const B_OFF = /^(小倉|小倉南|八幡西|八幡東|福岡南|福岡西|福岡東|壱岐|行橋|田川|飯塚|久留米|大分|大牟田|佐賀|長崎|大村|熊本|熊本北)$|営業所$/;
  T.parseBed = function (wb, name) {
    const sh = T.sheet(wb, /^特価ベッド/); if (!sh) throw new Error('「特価ベッド」シートがありません');
    const g = sh.g, hr = g.findIndex((r, i) => i < 8 && r.some(v => S0(v) === '営業所'));
    const oc = g[hr].findIndex(v => S0(v) === '営業所');
    // 列：年度末（3月）と各月の「契約台数」列。次の列が増減
    const cols = []; g[hr].forEach((v, j) => { const ym = ymOf(v); if (ym && j > oc && j < g[hr].length) cols.push({ym, j}); });
    const fyEnd = cols.filter(c => c.ym.endsWith('-03') && cols.filter(x => x.ym === c.ym).length === 1 && cols.indexOf(c) < cols.findIndex(x => !x.ym.endsWith('-03') || x.ym > c.ym && false) || c.ym.endsWith('-03') && c.j < (cols.find(x => !x.ym.endsWith('-03')) || {j: 1e9}).j);
    const mon = cols.filter(c => !fyEnd.includes(c) && S0(g[hr + 1][c.j]).includes('契約'));
    const bk = g[hr].findIndex(v => /特別価格レンタルベッド/.test(S0(v))), bk2 = g[hr + 1] ? g[hr + 1].map(S0) : [];
    const off = {};
    for (let i = hr + 2; i < g.length; i++) { const o = S0(g[i][oc]); if (!o || /^※/.test(o)) { if (Object.keys(off).length) break; continue; }
      const k = /営業部合計/.test(o) ? '営業部合計' : offShort(o);
      const x = {fy_end_counts: {}, monthly_counts: {}, monthly_change: {}, breakdown_latest: {}};
      fyEnd.forEach(c => { x.fy_end_counts[c.ym] = N(g[i][c.j]); });
      mon.forEach(c => { const v = N(g[i][c.j]), d = N(g[i][c.j + 1]); x.monthly_counts[c.ym] = v; x.monthly_change[c.ym] = d; });
      if (bk > 0) { const v = j => N(g[i][j]); x.breakdown_latest = {'特価_合計': v(bk), '特価_非JIS2・3M': v(bk + 1), '特価_JIS2・3M': v(bk + 2), '特価_プリモレット': v(bk + 3), '介護保険_プリモレット': v(bk + 4), 'プリモレット_合計': v(bk + 5)}; }
      off[k] = x; }
    // 台数が入っている最後の月（0 や空は入っていない）
    const filled = mon.filter(c => Object.entries(off).some(([o, x]) => !/部/.test(o) && x.monthly_counts[c.ym]));
    const lastYm = filled.length ? filled[filled.length - 1].ym : null;
    mon.forEach(c => { if (!lastYm || c.ym > lastYm) Object.values(off).forEach(x => { x.monthly_counts[c.ym] = null; x.monthly_change[c.ym] = null; }); });
    const at = (() => { for (const r of g.slice(0, 2)) for (const v of r) if (v instanceof Date && v.getHours && (v.getHours() || v.getMinutes())) return v; return null; })();
    const notes = []; g.forEach(r => r.forEach(v => { const s = S(v); if (/^※/.test(s) && !notes.includes(s)) notes.push(s); }));
    // 解約理由報告：累計（営業所×理由）と月ごと
    const cs = T.sheet(wb, /解約理由/), cancelFy = {}, cancelM = {};
    if (cs) { const c = cs.g;
      const h1 = c.findIndex((r, i) => i < 10 && S0(r[0]) === '項目');
      if (h1 >= 0) { const rc = []; c[h1].forEach((v, j) => { const k = reasonKey(v); if (k && j > 0) rc.push({k, j}); });
        for (let i = h1 + 1; i < c.length; i++) { const o = S0(c[i][0]); if (!o) break; if (o === '計') { cancelFy['計'] = Object.fromEntries(rc.map(x => [x.k, N(c[i][x.j]) || 0])); break; } cancelFy[offShort(o)] = Object.fromEntries(rc.map(x => [x.k, N(c[i][x.j]) || 0])); } }
      // 月ごと：「保険へ」で始まる14列の組が3か月ずつ並ぶ段（段の上の行に月の日付）。4つめの組（四半期など）は月が続かないので読まない
      const addM = (ym, k) => { let [y, m] = ym.split('-').map(Number); m += k; while (m > 12) { m -= 12; y++; } return `${y}-${pad(m)}`; };
      c.forEach((r, h2) => { if (h2 <= h1 + 5 || S0(r[1]) !== '保険へ' || r.filter(v => S0(v) === '保険へ').length < 2 || !c[h2 + 1] || !B_OFF.test(offShort(c[h2 + 1][0]))) return;
        const starts = []; r.forEach((v, j) => { if (S0(v) === '保険へ') starts.push(j); });
        const lab = c[h2 - 1] || [], m0 = ymOf(lab[starts[0]]); if (!m0) return;
        starts.forEach((j0, q) => { const ym = ymOf(lab[j0]); if (!ym || ym !== addM(m0, q)) return; const keys = []; for (let j = j0; j < j0 + 14; j++) { const k = reasonKey(c[h2][j]); if (k) keys.push({k, j}); }
          for (let i = h2 + 1; i < c.length; i++) { const o = S0(c[i][0]); if (!o || /構成比/.test(o)) break; const row = Object.fromEntries(keys.map(x => [x.k, N(c[i][x.j]) || 0]));
            const ok = o === '計' ? '計' : offShort(o); (cancelM[ok] = cancelM[ok] || {})[ym] = row; } }); });
    }
    // 入っていない月（台数の最後の月より後）は消す
    return {kind: 'bed', off, lastYm, asOfDate: at ? at.toISOString().slice(0, 10) : null, notes, cancelFy, cancelM, label: lastYm ? `${+lastYm.slice(5)}月まで` : ''};
  };
  T.builders.push(function (P, opt, out) {
    const B = P.bed; if (!B) return;
    const R = out.RDATA || (out.RDATA = (typeof window !== 'undefined' && window.__SKEL ? window.__SKEL('RDATA') : {meta: {}}));
    const co = out['APP.CO'], asOf = co ? co.asOf : B.lastYm, home = R.meta && R.meta.office ? R.meta.office : (opt.office || '行橋');
    const cutTo = (x, to) => { const y = JSON.parse(JSON.stringify(x)); ['monthly_counts', 'monthly_change'].forEach(k => Object.keys(y[k]).forEach(m => { if (to && m > to) y[k][m] = null; })); return y; };
    const all = {}; Object.entries(B.off).forEach(([o, x]) => { all[o] = cutTo(x, asOf); });
    const cm = {}; Object.entries(B.cancelM).forEach(([o, x]) => { if (o === '計') return; cm[o] = x; });
    R.special_bed = Object.assign(R.special_bed || {}, {office: all[home] || {fy_end_counts: {}, monthly_counts: {}, monthly_change: {}, breakdown_latest: {}}, all_offices: all, cancel_reasons_monthly: cm[home] || {}, cancel_reasons_monthly_all: cm,
      cancel_reasons_fy_to_date: Object.fromEntries(Object.entries(B.cancelFy).filter(([o]) => o !== '計')), notes: B.notes, cancel_note: `${B.file}（${B.asOfDate || ''}時点）`});
    R.special_bed.staff_latest = R.special_bed.staff_latest || {}; R.special_bed.orders_monthly_by_staff = R.special_bed.orders_monthly_by_staff || {};
    if (R.meta) { R.meta.sources = R.meta.sources || {}; R.meta.sources.tokka_xlsx = B.file; }
    // 途中の月の台数
    const L = out['APP.LIVE11'];
    if (L && B.lastYm === L.month) {
      const offices = {}, cancel = {}; Object.entries(B.off).forEach(([o, x]) => { if (/部/.test(o)) return; offices[o] = {cnt: x.monthly_counts[L.month], chg: x.monthly_change[L.month], breakdown: x.breakdown_latest}; });
      Object.entries(B.cancelM).forEach(([o, x]) => { if (o !== '計' && x[L.month]) cancel[o] = x[L.month]; });
      L.bed = {label: L.label, offices, cancel, notes: B.notes}; L.src.bed = B.file;
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
