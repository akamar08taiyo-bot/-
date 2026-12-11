/* 取り込んだ資料（かけら）から、ダッシュボードのデータを組み立てる */
(function (G) {
  'use strict';
  const T = G.TaiyoImport, {S, S0, N, fyOf, fyMonths, lastName} = T.util;
  const pad = n => String(n).padStart(2, '0');
  const sum = a => a.reduce((s, v) => s + (v || 0), 0);
  const nameKey = s => S0(s).replace(/[×✕]/g, '').replace(/（/g, '(').replace(/）/g, ')');
  /* 担当の名前あわせ：「見本(太)」＝名字＋名の1字目。「見本」＝名字だけ */
  function samePerson(short, full) {
    const k = nameKey(short), m = /^(.+?)\((.+)\)$/.exec(k), f = S(full).split(' '), ln = S0(f[0]), gn = S0(f.slice(1).join(''));
    if (m) return m[1] === ln && gn.startsWith(m[2]);
    return k === ln || k === S0(full);
  }
  T.samePerson = samePerson;
  T.builders = T.builders || [];

  /* ---------- 全社（APP.CO）と途中の月（APP.LIVE11 の売上） ---------- */
  function buildCO(P, opt) {
    const reps = (P.report || []).slice().sort((a, b) => a.ym < b.ym ? -1 : 1), R = reps[reps.length - 1] || null, Tn = P.tanto || null;
    if (!R && !Tn) return {co: null, live: null};
    const fy = R ? R.fy : Tn.fy, FM = fyMonths(fy);
    // 確定した月
    let conf = [], part = null;
    if (R) { R.mym.forEach((ym, q) => { const has = Object.values(R.off).some(x => ['r', 'j', 's'].some(k => x.a[k][q])); if (!has) return; if (R.mconf[q]) conf.push(ym); else if (!part) part = {ym, at: R.mat[q], q}; }); }
    if (Tn) { const tl = Tn.months.slice(), last = tl[tl.length - 1], tPart = Tn.asOfMD && last && +last.slice(5) === Tn.asOfMD[0];
      tl.forEach(ym => { if (ym === last && tPart) { if (!conf.includes(ym) && (!part || part.ym === ym)) part = part || {ym, at: Tn.asOfMD}; } else if (!conf.includes(ym)) conf.push(ym); }); }
    conf = FM.filter(m => conf.includes(m));
    if (opt && opt.lastConf && part) { conf.push(part.ym); part = null; }
    const asOf = conf[conf.length - 1] || null, months = conf;
    const rOf = ym => reps.find(x => x.ym === ym) || null, Ra = rOf(asOf);
    const tIdx = ym => Tn ? Tn.months.indexOf(ym) : -1, rIdx = (Rx, ym) => Rx ? Rx.mym.indexOf(ym) : -1;
    const pick = (arr, idx) => idx.map(i => i < 0 ? null : (arr[i] == null ? null : arr[i]));
    // 担当
    const pplT = Tn ? Tn.ppl.filter(p => p.l !== 'その他') : [], pplR = R ? reps.flatMap(x => x.ppl.map(p => ({...p, ym: x.ym}))) : [];
    const ppl = pplT.map(p => {
      const ti = months.map(tIdx), q = {c: p.c || null, o: p.o, n: null, l: p.l, t: null, b: {}, a: {}};
      ['r', 'j', 's'].forEach(k => { q.b[k] = pick(p.b[k], ti).map(v => v || 0); q.a[k] = pick(p.a[k], ti).map(v => v || 0); });
      const full = pplR.filter(x => x.o === p.o && samePerson(p.l, x.n)); if (full.length) q.n = full[0].n.replace(' ', '　');
      else q.n = nameKey(p.l).replace(/\(.*$/, '');
      if (/[×✕]/.test(p.l)) q.x = 1;
      const od = Ra && Ra.ppl.find(x => x.o === p.o && samePerson(p.l, x.n)); if (od) q.oct = od.oct;
      return q; });
    // 営業所
    const off = {}, offs = R ? Object.keys(R.off) : [...new Set(pplT.map(p => p.o))];
    offs.forEach(o => {
      const x = R && R.off[o], ri = months.map(ym => rIdx(R, ym));
      const y = {chief: x ? x.chief : null, sub: x ? x.sub : null, staffN: x ? x.staffN : ppl.filter(p => p.o === o && !p.x).length, m3: x ? x.m3 : {r: null, j: null, s: null}, b: {}, a: {}};
      ['r', 'j', 's'].forEach(k => {
        if (x) { y.b[k] = pick(x.b[k], ri).map(v => v || 0); y.a[k] = pick(x.a[k], ri).map(v => v || 0); }
        else { const ps = ppl.filter(p => p.o === o); y.b[k] = months.map((m, i) => sum(ps.map(p => p.b[k][i]))); y.a[k] = months.map((m, i) => sum(ps.map(p => p.a[k][i]))); }
        // 売上推移にない月（担当別だけにある月）は担当の合計で補う
        months.forEach((m, i) => { if (x && ri[i] < 0) { const ps = ppl.filter(p => p.o === o); y.b[k][i] = sum(ps.map(p => p.b[k][i])); y.a[k][i] = sum(ps.map(p => p.a[k][i])); } });
      });
      const ch = ppl.find(p => p.o === o && y.chief && samePerson(y.chief, p.n || p.l)) || ppl.find(p => p.o === o && nameKey(p.l) === nameKey(y.chief || '-'));
      const sb = ppl.find(p => p.o === o && y.sub && (samePerson(y.sub, p.n || p.l) || nameKey(p.l) === nameKey(y.sub)));
      if (ch) { ch.t = '所長'; y.chiefC = ch.c; } if (sb && sb !== ch) { sb.t = '副所長'; y.subC = sb.c; }
      y.staffW = y.staffN; y.salesW = y.staffN;
      if (Ra && Ra.offMonth[o]) y.oct = Ra.offMonth[o];
      off[o] = y;
    });
    // 担当別にいない人（報告書だけ）は入れない。コードのない人は仮の番号
    let tmp = 90000; ppl.forEach(p => { if (p.c == null) p.c = ++tmp; });
    // ランキング（上位）
    const rk = {}; reps.forEach(x => { if (!x.rank) return; const map = {'特価ベッド': 'bed', '手すり': 'tesuri', '歩行器': 'hoko', '特殊寝台': 'shindai', '車いす': 'kuruma', '住宅改修': 'jk', '特定福祉用具': 'toku'};
      const fix = {}; x.rank.list.forEach(b => { const k = Object.keys(map).find(w => b.title.includes(w)); if (!k) return;
        fix[map[k]] = b.rows.map(r => { const p = ppl.find(q => q.o === r.o && (samePerson(q.l, r.n) || S0(q.n) === S0(r.n))); return [r.rk, p ? p.c : 0, r.v[0], r.v[1]]; }); });
      rk[x.ym] = {status: x.rank.status === '暫定' && x.ym === asOf ? '確定' : x.rank.status, fix, msg: x.rank.msg, v: x.v || {}, hb: x.hb || {}}; });
    const made = new Date().toISOString().slice(0, 10);
    const co = {ver: 1, fy, asOf, months, made, src: {table: R ? `${R.file}（売上推移）` : `${Tn.file}（担当別の合計）`, ppl: Tn ? Tn.file : '', oct: Ra ? `${Ra.file}（レンタル個人売上状況報告書）` : '（この月の報告書なし）', rank: R ? `${R.file}（ランキング表彰）` : '', staff: '売上推移の営業員数'}, off, ppl, rk, chk: []};
    // 途中の月
    let live = null;
    if (part) {
      const Rp = rOf(part.ym) || (R && R.mym.includes(part.ym) ? R : null), qi = Rp ? Rp.mym.indexOf(part.ym) : -1, ti = tIdx(part.ym);
      const md = part.at ? `${part.at[0]}/${part.at[1]}` : '';
      const val = (b, a) => { const o = {b: {}, a: {}}; ['r', 'j', 's'].forEach(k => { o.b[k] = b[k] || 0; o.a[k] = a[k] || 0; }); o.b.h = o.b.j + o.b.s; o.a.h = o.a.j + o.a.s; o.b.t = o.b.h + o.b.r; o.a.t = o.a.h + o.a.r; return o; };
      const uoff = {}; offs.forEach(o => { const x = Rp && Rp.off[o]; if (x && qi >= 0) uoff[o] = val({r: x.b.r[qi], j: x.b.j[qi], s: x.b.s[qi]}, {r: x.a.r[qi], j: x.a.j[qi], s: x.a.s[qi]});
        else if (ti >= 0) { const ps = pplT.filter(p => p.o === o); uoff[o] = val({r: sum(ps.map(p => p.b.r[ti])), j: sum(ps.map(p => p.b.j[ti])), s: sum(ps.map(p => p.b.s[ti]))}, {r: sum(ps.map(p => p.a.r[ti])), j: sum(ps.map(p => p.a.j[ti])), s: sum(ps.map(p => p.a.s[ti]))}); } });
      const uppl = ti >= 0 ? pplT.map(p => { const q = ppl.find(x => x.o === p.o && x.l === p.l); return {o: p.o, c: q ? q.c : null, l: p.l, ...val({r: p.b.r[ti], j: p.b.j[ti], s: p.b.s[ti]}, {r: p.a.r[ti], j: p.a.j[ti], s: p.a.s[ti]})}; }) : [];
      const label = `${+part.ym.slice(5)}月（途中${md ? '・' + md + '時点' : ''}）`;
      live = {ref: part.at ? `${part.at[0] < +part.ym.slice(5) ? +part.ym.slice(0, 4) + 1 : part.ym.slice(0, 4)}-${pad(part.at[0])}-${pad(part.at[1])}` : '', label, month: part.ym, note: `${label}の数字は途中です。確定は${asOf ? +asOf.slice(5) + '月' : '－'}まで。`,
        src: {uri: Rp ? Rp.file : (Tn ? Tn.file : ''), bed: '', tanka: '', hanbai: ''}, uri: {label, off: uoff, ppl: uppl}, bed: null, tanka: null};
    }
    return {co, live};
  }
  T.buildCO = buildCO;


  /* ---------- レンタル（RDATA）：担当別売上実績の12か月・個人予算から、選んだ営業所の分 ---------- */
  T.builders.push(function (P, opt, out) {
    const Tn = P.tanto, co = out['APP.CO']; if (!Tn) return;
    const fy = Tn.fy, FM = fyMonths(fy), asOf = co ? co.asOf : Tn.months[Tn.months.length - 1], L = FM.indexOf(asOf);
    const home = opt.office && Tn.offTbl[opt.office] ? opt.office : (Tn.offTbl['行橋'] ? '行橋' : Object.keys(Tn.offTbl)[0]);
    const cutA = a => FM.map((m, i) => i > L ? null : (a[i] == null ? 0 : a[i])), cutB = a => FM.map((m, i) => i > L ? 0 : (a[i] || 0));
    const cum = a => { let t = 0; return a.map(v => v == null ? null : (t += v)); };
    const bud = (o, nm, ty) => { const x = Tn.budget.find(b => b.o === o && !b.tot && samePerson(nm, b.name) && b.type.startsWith(ty)); return x ? x.monthly.map(v => v || 0) : null; };
    const offBudFull = (o, ty) => { const t = Tn.budget.find(b => b.o === o && b.tot && b.type.startsWith(ty)), xs = t ? [t] : Tn.budget.filter(b => b.o === o && !b.tot && b.type.startsWith(ty)); return xs.length ? FM.map((m, i) => sum(xs.map(b => b.monthly[i]))) : null; };
    const all = {}; Object.entries(Tn.offTbl).forEach(([o, x]) => { if (!x.r) return; const k = /営業部合計|営業本部合計/.test(o) ? '営業本部合計' : o; all[k] = {budget: cutB(x.r.b), actual: cutA(x.r.a)}; });
    const ot = Tn.offTbl[home] || {}, oBudY = offBudFull(home, 'レンタル') || (ot.r ? ot.r.b.map(v => v || 0) : FM.map(() => 0));
    const office = {budget: oBudY, actual: ot.r ? cutA(ot.r.a) : FM.map(() => null)}; office.budget_cum = cum(office.budget); office.actual_cum = cum(office.actual);
    const staff = Tn.ppl.filter(p => p.o === home).map(p => {
      const rb = bud(home, p.l, 'レンタル'), jb = bud(home, p.l, '住改'), sb = bud(home, p.l, '物販');
      const code = (Tn.budget.find(b => b.o === home && !b.tot && samePerson(p.l, b.name)) || {}).code || (p.c ? String(p.c) : '');
      return {staff: p.l, code, rental_budget_full_year: rb || p.bY.r.map(v => v || 0), rental: {budget: cutB(p.bY.r), actual: cutA(p.aY.r)}, jukai: {budget: cutB(p.bY.j), actual: cutA(p.aY.j)}, buppan: {budget: cutB(p.bY.s), actual: cutA(p.aY.s)}}; });
    const other = {}; [['j', '住宅改修'], ['s', '商品販売'], ['h', '販売計']].forEach(([k, n]) => { if (ot[k]) other[n] = {budget: cutB(ot[k].b), actual: cutA(ot[k].a)}; });
    const lastA = office.actual[L] || 0, fyB = sum(oBudY), done = sum(office.actual.slice(0, L + 1));
    const R = __skelR(opt);
    R.meta = Object.assign(R.meta, {office: home, fiscal_year: fy, fiscal_year_start_month: 4, months: FM, unit: '円（*_k は千円）', generated_at: new Date().toISOString().slice(0, 19), latest_month: asOf, notes: [], checks: []});
    R.meta.sources = Object.assign(R.meta.sources || {}, {kakutei_xlsx: Tn.file});
    R.rental_progress = {office, staff, other_sales_office: other, office_breakdown: {}, forecast_estimate: {method_note: '推計（資料の数字ではない）。run_rate=最新月実績×残り月数を足す / budget=残り月の予算を足す', run_rate: done + lastA * (11 - L), budget_based: done + sum(oBudY.slice(L + 1)), fy_budget: fyB}};
    R.all_offices_rental = all;
    R.budget = {personal_budget: Tn.budget.filter(b => b.o === home && !b.tot).map(b => ({code: b.code, name: lastName(b.name), type: b.type, monthly: b.monthly.map(v => v || 0), fy_total_calc: sum(b.monthly), sheet_h2_total: b.h2, sheet_fy_total: b.fy, sheet_total_mismatch: b.fy != null && b.fy !== sum(b.monthly)})), note: ''};
    out.RDATA = R;
  });
  /* RDATA の空の形（empty.js の __skel を使う。Node の試験では最小の形） */
  function __skelR(opt) { const f = (typeof window !== 'undefined' && window.__SKEL) ? window.__SKEL('RDATA') : null; return f || {meta: {sources: {}}, kaigodo: [], kyotaku: {list: [], staff_totals: [], office_total: {monthly: []}, note: ''}, contract_unit_price: {offices: {}, staff: {}, sales_bands_kyotaku: [], kyotaku_latest: []}, special_bed: {office: {fy_end_counts: {}, monthly_counts: {}, monthly_change: {}, breakdown_latest: {}}, all_offices: {}, cancel_reasons_monthly: {}, cancel_reasons_monthly_all: {}, cancel_reasons_fy_to_date: {}, notes: [], staff_latest: {}, orders_monthly_by_staff: {}, cancel_note: ''}, orders: {period: [], rows: 0, monthly_by_staff: {}, products: []}, honbu_pdf: {notes: []}}; }

  /* ---------- 全部を組み立てる ---------- */
  T.build = function (P, opt) {
    opt = opt || {};
    const out = {}, warn = [];   /* 1つの組み立てが失敗しても、ほかは続ける（できる範囲で画面に出す） */
    try { const {co, live} = buildCO(P, opt); if (co) out['APP.CO'] = co; if (live) out['APP.LIVE11'] = live; }
    catch (e) { warn.push('全社の売上：' + (e && e.message || e)); if (typeof console !== 'undefined') console.warn(e); }
    (T.builders || []).forEach(f => { try { f(P, opt, out); } catch (e) { warn.push((f.label || '組み立て') + '：' + (e && e.message || e)); if (typeof console !== 'undefined') console.warn(e); } });
    if (warn.length) out.__warn = warn;
    return out;
  };
  T.builders = T.builders || [];
})(typeof window !== 'undefined' ? window : globalThis);
