/* 担当別契約単価（営業所別・担当別・居宅別・売上帯別_居宅 のシート）と、居宅別売上推移表（営業所ごとのシート）の読み取りと組み立て。
   契約単価の月がレンタルの「確定の月」なら RDATA.contract_unit_price・RDATA.co.bands に、「途中の月」なら APP.LIVE11.tanka に入れる。
   居宅別売上推移表は RDATA.kyotaku（自分の営業所の居宅の一覧・担当ごと・営業所の合計）に入れる */
(function (G) {
  'use strict';
  const T = G.TaiyoImport, {S, S0, N, fyOf, fyMonths, offShort, lastName} = T.util;
  const N0 = v => N(v) || 0;
  const pad = n => String(n).padStart(2, '0');
  const H = v => S0(v).replace(/[≪≫【】]/g, '').replace(/（/g, '(').replace(/）/g, ')');   // 見出しをそろえる
  const ci = (h, re, from = 0) => { for (let j = Math.max(0, from); j < h.length; j++) if (re.test(h[j])) return j; return -1; };
  const skel = n => (typeof window !== 'undefined' && window.__SKEL ? window.__SKEL(n) : null);
  const ymsIn = g => { const a = []; g.slice(0, 2).forEach(r => (r || []).forEach(v => { const m = /(\d{4})年\s*(\d{1,2})月/.exec(S(v)); if (m) a.push(`${m[1]}-${pad(+m[2])}`); })); return a; };
  const prevYm = ym => { const y = +ym.slice(0, 4), m = +ym.slice(5); return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`; };

  /* 使っている範囲だけの表（下に空の行がたくさんあるシートでも速く） */
  function gridUsed(ws, maxRow) {
    const X = G.XLSX; if (!ws || !ws['!ref']) return [];
    let mr = -1, mc = -1;
    for (const k of Object.keys(ws)) { if (k[0] === '!') continue; const v = ws[k] && ws[k].v; if (v == null || v === '') continue; const c = X.utils.decode_cell(k); if (c.r > mr) mr = c.r; if (c.c > mc) mc = c.c; }
    if (maxRow != null) mr = Math.min(mr, maxRow);
    const out = [];
    for (let i = 0; i <= mr; i++) { const row = []; for (let j = 0; j <= mc; j++) { const c = ws[X.utils.encode_cell({r: i, c: j})]; row.push(c ? c.v : null); } out.push(row); }
    return out;
  }
  const hdrRow = (g, res, n = 8) => { for (let i = 0; i < Math.min(n, g.length); i++) { const h = (g[i] || []).map(H); if (res.every(re => ci(h, re) >= 0)) return i; } return -1; };

  /* ---------- 担当別契約単価 ---------- */
  T.parseTanka = function (wb, name) {
    const sh = n => { const s = wb.SheetNames.find(x => S0(x) === n); return s ? gridUsed(wb.Sheets[s]) : null; };
    const gO = sh('営業所別'); if (!gO) throw new Error('「営業所別」のシートがありません');
    const ym = ymsIn(gO)[0] || (m => m ? `${m[1]}-${pad(+m[2])}` : null)(/(\d{4})年\s*(\d{1,2})月/.exec(S(name)));
    if (!ym) throw new Error('サービス提供年月が見つかりません');
    const offName = t => /^全/.test(t) ? '全合計' : offShort(t);

    // 営業所別：営業所 → 区分（介護保険・特価ベッド・民間レンタル・施設他・代理店・営業所計）→ 契約数・売上額・居宅数・ケアマネ数
    const offices = {};
    { const r0 = hdrRow(gO, [/^契約数$/, /^売上額/]); if (r0 < 0) throw new Error('「営業所別」の見出しが見つかりません');
      const h = gO[r0].map(H), cC = ci(h, /^契約数$/), cA = ci(h, /^売上額/), cK = ci(h, /^居宅数$/), cM = ci(h, /^ケアマネ数$/);
      let cur = null;
      for (let i = r0 + 1; i < gO.length; i++) { const r = gO[i] || [];
        for (let j = 0; j < cC - 1; j++) { const t = S0(r[j]); if (/営業所|合計/.test(t) && !/[≪≫]/.test(t)) { cur = offName(t); offices[cur] = offices[cur] || {}; break; } }
        const cat = H(r[cC - 1]); if (!cur || !cat || (N(r[cC]) == null && N(r[cA]) == null)) continue;
        offices[cur][cat] = {contracts: N0(r[cC]), amount: N0(r[cA]), kyotaku_count: cK >= 0 ? N(r[cK]) : null, cm_count: cM >= 0 ? N(r[cM]) : null}; } }

    // 担当別：営業所 → 担当（コード・名前）→ 区分 → 契約数・売上額（担当計・営業所計の行も）
    const staff = {}, gS = sh('担当別');
    if (gS) { const r0 = hdrRow(gS, [/^部門名$/, /^担当(者)?名$/, /^契約数$/]);
      if (r0 >= 0) { const h = gS[r0].map(H), cO = ci(h, /^部門名$/), cCd = ci(h, /^担当(者)?(ｺｰﾄﾞ|コード)$/), cN = ci(h, /^担当(者)?名$/), cC = ci(h, /^契約数$/), cA = ci(h, /^売上額/);
        for (let i = r0 + 1; i < gS.length; i++) { const r = gS[i] || [], o = offShort(r[cO]), nm = S(r[cN]), cat = H(r[cC - 1]); if (!o || !nm || !cat) continue;
          const code = cCd >= 0 ? S0(r[cCd]) : '', L = staff[o] = staff[o] || [], k = code || nm;
          let p = L.find(x => x.k === k); if (!p) { p = {k, code, name: nm, cats: {}}; L.push(p); }
          p.cats[cat] = {contracts: N0(r[cC]), amount: N0(r[cA])}; } } }

    // 居宅別：営業所 → 居宅（事業者番号・名前・担当・CM数・契約数・売上額）。担当者合計・営業所合計の行は入れない
    const kyotaku = {}, gK = sh('居宅別');
    if (gK) { const r0 = hdrRow(gK, [/^居宅事業者番号$/, /^居宅名$/, /^契約数$/]);
      if (r0 >= 0) { const h = gK[r0].map(H), cO = ci(h, /^部門名$/), cCd = ci(h, /^担当(者)?(ｺｰﾄﾞ|コード)$/), cN = ci(h, /^担当(者)?名$/), cKc = ci(h, /^居宅事業者番号$/), cKn = ci(h, /^居宅名$/), cCm = ci(h, /^CM数$/), cC = ci(h, /^契約数$/), cA = ci(h, /^売上額/);
        for (let i = r0 + 1; i < gK.length; i++) { const r = gK[i] || [], o = offShort(r[cO]), code = S0(r[cKc]), kn = S(r[cKn]); if (!o || !code || !kn || /合計/.test(kn)) continue;
          (kyotaku[o] = kyotaku[o] || []).push({code, name: kn, staff_code: cCd >= 0 ? S0(r[cCd]) : '', staff_name: S(r[cN]), cm_count: N(r[cCm]), contracts: N0(r[cC]), amount: N0(r[cA])}); } } }

    // 売上帯別_居宅：営業所 → 合計の行（今月・前月の居宅数・契約数・売上額・売上帯ごとの居宅数）と担当ごとの行
    const bands = {}, gB = sh('売上帯別_居宅');
    if (gB) { const r0 = hdrRow(gB, [/^部門名$/, /^担当名$/, /^居宅数$/, /万(以上|未満)$/]);
      if (r0 >= 0) { const h = gB[r0].map(H), cO = ci(h, /^部門名$/), cN = ci(h, /^担当名$/), cCd = ci(h, /^担当(者)?(ｺｰﾄﾞ|コード)$/), k1 = ci(h, /^居宅数$/), k2 = ci(h, /^居宅数$/, k1 + 1);
        const blk = (r, k) => { const cC = ci(h, /^契約数$/, k), cA = ci(h, /^売上額/, k), b0 = ci(h, /万(以上|未満)$/, k), bd = {};
          for (let j = b0; j >= 0 && j < h.length && /万(以上|未満)$/.test(h[j]); j++) bd[h[j]] = N0(r[j]);
          return {kyotaku: N0(r[k]), contracts: N0(r[cC]), amount: N0(r[cA]), bands: bd}; };
        for (let i = r0 + 1; i < gB.length; i++) { const r = gB[i] || [], t = S0(r[cO]), nm = S(r[cN]); if (!t || !nm) continue;
          const o = /^全|全営業部|全社/.test(t) ? '全合計' : offName(t), B = bands[o] = bands[o] || {total: null, staff: []};
          const x = {latest: blk(r, k1), prev_month: k2 >= 0 ? blk(r, k2) : null};
          if (/^合計/.test(S0(nm))) B.total = x; else B.staff.push(Object.assign({code: cCd >= 0 ? S0(r[cCd]) : '', name: nm}, x)); } } }

    if (!Object.keys(offices).length) throw new Error('「営業所別」に数字がありません');
    return {kind: 'tanka', ym, prevYm: prevYm(ym), offices, staff, kyotaku, bands, label: `${+ym.slice(0, 4)}年${+ym.slice(5)}月度`};
  };

  /* ---------- 居宅別売上推移表 ---------- */
  const KY_HEAD = [/^事業所コード$/, /^現担当者$/, /^前年3月$/];
  T.isKyotaku = wb => wb.SheetNames.slice(0, 3).some(n => hdrRow(gridUsed(wb.Sheets[n], 6), KY_HEAD, 6) >= 0);
  T.parseKyotaku = function (wb, name) {
    const fm = /(\d{4})年\s*(\d{1,2})月/.exec(S(name)), offs = {};
    const MO = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];
    let last = -1;
    wb.SheetNames.forEach(sn => {
      const g = gridUsed(wb.Sheets[sn]), r0 = hdrRow(g, KY_HEAD, 6); if (r0 < 0) return;
      const h = g[r0].map(H), c = {code: ci(h, /^事業所コード$/), name: ci(h, /^事業所$/), cm: ci(h, /^担当CM数$/), diff: ci(h, /^前年度?3月と最新月増減$/), off: ci(h, /^営業所$/), sc: ci(h, /^担当者コード$/), sn: ci(h, /^現担当者$/), pm: ci(h, /^前年3月$/)};
      const mc = MO.map(m => ci(h, new RegExp(`^${m}月$`), c.pm + 1)), tot = ci(h, /^合計$/, c.pm + 1), avg = ci(h, /^月平均$/, c.pm + 1);
      const vc = MO.map(m => ci(h, new RegExp(`^${m}月訪問回数$`))), stc = MO.map(m => ci(h, new RegExp(`^${m}月度実担当$`)));
      for (let i = r0 + 1; i < g.length; i++) { const r = g[i] || [], code = S0(r[c.code]), nm = S(r[c.name]); if (!code || !nm || /合計/.test(nm)) continue;
        const o = offShort(sn) || offShort(r[c.off]), monthly = mc.map(j => j < 0 ? null : N(r[j]));
        monthly.forEach((v, q) => { if (v && q > last) last = q; });   // 先の月の列は 0 が入っていることがあるので、0 でない月までを使う
        const visits = vc.map(j => j < 0 ? null : N(r[j]));
        (offs[o] = offs[o] || []).push({code, name: nm, cm_count: N(r[c.cm]), staff_code: S0(r[c.sc]), staff_name: S(r[c.sn]), prev_fy_march: N(r[c.pm]), monthly,
          fy_total: tot >= 0 ? N(r[tot]) : null, monthly_avg: avg >= 0 ? N(r[avg]) : null, diff_vs_prev_march: c.diff >= 0 ? N(r[c.diff]) : null,
          visits_monthly: visits.some(v => v != null) ? visits : null, mstaff: stc.map(j => j < 0 ? null : (S0(r[j]) || null))}); }
    });
    if (!Object.keys(offs).length) throw new Error('居宅の行が見つかりません');
    Object.values(offs).forEach(rs => rs.forEach(r => { const cut = a => a && a.map((v, q) => q > last ? null : v); r.monthly = cut(r.monthly); r.visits_monthly = cut(r.visits_monthly); r.mstaff = cut(r.mstaff); }));
    const fy = fm ? fyOf(+fm[1], +fm[2]) : (d => fyOf(d.getFullYear(), d.getMonth() + 1))(new Date()), months = fyMonths(fy);
    const ym = last >= 0 ? months[last] : (fm ? `${fm[1]}-${pad(+fm[2])}` : months[0]);
    return {kind: 'kyotaku', ym, fy, months, offs, label: `${fy}年度 ${+ym.slice(5)}月まで`};
  };

  /* ---------- 組み立て ---------- */
  // 担当の呼び名：担当別売上実績の担当（コードが同じ人）の呼び名にそろえる。なければ名字
  const keyer = (P, o) => { const ppl = ((P.tanto || {}).ppl || []).filter(p => p.o === o);
    return (code, nm) => { const p = code ? ppl.find(x => x.c != null && String(x.c) === String(code)) : null; if (p) return p.l;
      const s = S0(nm); if (!s) return code || ''; if (/^その他/.test(s)) return 'その他'; if (/営業所計/.test(s)) return '営業所計'; if (/^合計/.test(s)) return '合計'; return lastName(nm); }; };
  const homeOf = (out, opt) => (out.RDATA && out.RDATA.meta && out.RDATA.meta.office) || (opt && opt.office) || '行橋';
  const confOf = out => { const co = out['APP.CO']; return co && co.asOf ? co.asOf : (out.RDATA && out.RDATA.meta && out.RDATA.meta.latest_month) || null; };
  const getR = out => out.RDATA || (out.RDATA = skel('RDATA') || {meta: {sources: {}}});

  T.builders.push(Object.assign(function (P, opt, out) {
    const L = (Array.isArray(P.tanka) ? P.tanka : P.tanka ? [P.tanka] : []).slice().sort((a, b) => a.ym < b.ym ? -1 : 1); if (!L.length) return;
    const home = homeOf(out, opt), key = keyer(P, home), live = out['APP.LIVE11'], liveYm = live && live.month ? live.month : null;
    const conf = confOf(out), X = conf ? L.find(x => x.ym === conf) : L.filter(x => x.ym !== liveYm).pop();
    const staffOf = x => { const o = {}; (x.staff[home] || []).forEach(p => { const k = key(p.code, p.name), c = {}; Object.entries(p.cats).forEach(([n, v]) => { c[/担当計/.test(n) ? '担当計' : n] = v; }); o[k] = Object.assign(o[k] || {}, c); }); return o; };
    const bandsOf = x => { const o = {}; Object.entries(x.bands).forEach(([n, b]) => { if (n !== '全合計' && b.total && b.total.prev_month) o[n] = {latest: b.total.latest, prev_month: b.total.prev_month}; }); return o; };
    const bandsStaff = x => { const b = x.bands[home]; if (!b) return []; const a = b.staff.filter(s => s.prev_month).map(s => ({staff: key(s.code, s.name), latest: s.latest, prev_month: s.prev_month}));
      if (b.total && b.total.prev_month) a.push({staff: '合計', latest: b.total.latest, prev_month: b.total.prev_month}); return a; };
    if (X) {   // 確定の月
      const R = getR(out);
      R.contract_unit_price = {service_month: X.label, offices: X.offices, staff: staffOf(X), sales_bands_kyotaku: bandsStaff(X),
        kyotaku_latest: (X.kyotaku[home] || []).map(k => ({code: k.code, name: k.name, staff: key(k.staff_code, k.staff_name), cm_count: k.cm_count, contracts: k.contracts, amount: k.amount}))};
      if (R.meta) { R.meta.sources = R.meta.sources || {}; R.meta.sources.tanka_xlsx = X.file; }
      const C = out['RDATA.co'] || (out['RDATA.co'] = skel('RDATA.co') || {}); C.bands = bandsOf(X);
    }
    const Y = liveYm ? L.find(x => x.ym === liveYm) : null;
    if (Y) {   // 途中の月
      live.tanka = {label: Y.label + (/^\d{4}-\d{2}-\d{2}$/.test(live.ref || '') ? `（${+live.ref.slice(5, 7)}/${+live.ref.slice(8, 10)}時点）` : ''), service_month: Y.label, offices: Y.offices, staff_yukuhashi: staffOf(Y), bands: bandsOf(Y), bands_staff_yukuhashi: bandsStaff(Y)};
      live.src = live.src || {}; live.src.tanka = Y.file;
    }
  }, {label: '担当別契約単価'}));

  T.builders.push(Object.assign(function (P, opt, out) {
    const K = P.kyotaku; if (!K || !K.offs) return;
    const home = homeOf(out, opt), key = keyer(P, home), rows = K.offs[home]; if (!rows || !rows.length) return;
    const R = getR(out), FM = (R.meta && R.meta.months && R.meta.months.length === 12) ? R.meta.months : K.months;
    if (FM[0] !== K.months[0]) return;   // 年度がちがう資料は使わない
    const conf = confOf(out), cutQ = conf ? FM.indexOf(conf) : 11, Q = cutQ < 0 ? (conf && conf < FM[0] ? -1 : 11) : cutQ;
    const names = {}; rows.forEach(r => { if (r.staff_code) names[r.staff_code] = names[r.staff_code] || key(r.staff_code, r.staff_name); });
    ((P.tanto || {}).ppl || []).filter(p => p.o === home && p.c != null).forEach(p => { names[String(p.c)] = names[String(p.c)] || p.l; });
    const cut = a => a.map((v, q) => q <= Q ? v : null);
    const TK = Array.isArray(P.tanka) ? P.tanka : P.tanka ? [P.tanka] : [], T0 = TK.find(x => x.ym === (Q >= 0 ? FM[Q] : '')), tk = {};
    TK.forEach(x => (x.staff[home] || []).forEach(p => { if (p.code && !names[p.code]) names[p.code] = key(p.code, p.name); }));
    if (T0) (T0.kyotaku[home] || []).forEach(k => { tk[k.code] = k; });
    const fin = (o, monthly) => { const q = monthly.map((v, i) => v != null ? i : -1).filter(i => i >= 0), lq = q.length ? q[q.length - 1] : -1;
      o.monthly = monthly; o.fy_total = monthly.reduce((s, v) => s + (v || 0), 0); o.monthly_avg = q.length ? Math.floor(o.fy_total / q.length) : 0;
      o.diff_vs_prev_march = (lq >= 0 ? monthly[lq] || 0 : 0) - (o.prev_fy_march || 0); return o; };
    const cutAll = K.months.length && Q < 11 && rows.some(r => r.monthly.some((v, q) => q > Q && v != null));
    const list = rows.map(r => {
      const x = {prev_fy_march: r.prev_fy_march, monthly: cut(r.monthly), fy_total: r.fy_total, monthly_avg: r.monthly_avg, diff_vs_prev_march: r.diff_vs_prev_march, cm_count: r.cm_count,
        visits_monthly: r.visits_monthly ? cut(r.visits_monthly) : null, code: r.code, name: r.name, staff_code: r.staff_code, staff: names[r.staff_code] || key(r.staff_code, r.staff_name),
        monthly_staff: cut(r.mstaff).map(c => c ? (names[c] || c) : null)};
      if (cutAll || x.fy_total == null || x.monthly_avg == null || x.diff_vs_prev_march == null) fin(x, x.monthly);
      const t = tk[r.code]; if (t) { x.latest_contracts = t.contracts; x.latest_amount_tanka = t.amount; x.latest_cm_with_contracts = t.cm_count; }
      return x; });
    const tot = (xs, extra) => { const o = {prev_fy_march: xs.reduce((s, x) => s + (x.prev_fy_march || 0), 0), cm_count: xs.reduce((s, x) => s + (x.cm_count || 0), 0), visits_monthly: null};
      const m = FM.map((_, q) => xs.some(x => x.monthly[q] != null) ? xs.reduce((s, x) => s + (x.monthly[q] || 0), 0) : null);
      return Object.assign(fin(o, m), extra || {}); };
    const order = []; list.forEach(x => { if (x.staff_code && !order.includes(x.staff_code)) order.push(x.staff_code); });
    R.kyotaku = {list, staff_totals: order.map(c => tot(list.filter(x => x.staff_code === c), {staff: names[c] || c, staff_code: c})), office_total: tot(list),
      note: `${K.file}（${K.label}）から。介護保険レンタル分だけ（特価ベッド・民間レンタルは入らない）。${list.some(x => x.visits_monthly) ? '' : '訪問回数の列は資料では空。'}`};
    if (R.meta) { R.meta.sources = R.meta.sources || {}; R.meta.sources.kyotaku_xlsx = K.file; }
  }, {label: '居宅別売上推移表'}));
})(typeof window !== 'undefined' ? window : globalThis);
