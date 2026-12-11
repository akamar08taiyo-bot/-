/* 営業報告管理：売上状況報告書（売上推移の所長・副所長・営業部の並び、個人別の氏名）と担当別売上実績（担当コード）から、
   営業所・営業部・担当者の一覧（APP.eigyoSeed の offices・bu・staff）を作る。目標・月報などの入力は画面で入れる */
(function (G) {
  'use strict';
  const T = G.TaiyoImport, {S, offShort, lastName} = T.util;
  T.builders.push(function (P, opt, out) {
    const R = (P.report || []).slice().sort((a, b) => a.ym < b.ym ? -1 : 1).pop(); if (!R || !R.off) return;
    const base = G.__SKEL ? G.__SKEL('APP.eigyoSeed') : {};
    const seed = Object.assign({ver: 1, staff: [], offices: [], bu: [], budget: {}, budgetOffice: {}, goals: {}, monthly: {}, sheets: {}, officeMonthly: {}, officeNendo: {}, shuho: {}, fixes: []}, base || {});
    const offs = [], bu = [];
    let pend = [];
    Object.keys(R.off).forEach(o => { if (/営業部$/.test(o)) { bu.push(o); pend.forEach(x => offs.push({name: x, bu: o})); pend = []; } else pend.push(o); });
    pend.forEach(x => offs.push({name: x, bu: ''}));
    const codes = {}; ((P.tanto || {}).ppl || []).forEach(p => { if (p.c) codes[p.o + '|' + p.l] = String(p.c); });
    const staff = [];
    offs.forEach(({name: o}) => { const x = R.off[o] || {}, rank = l => l === x.chief ? 0 : l === x.sub ? 1 : 2;
      (R.ppl || []).filter(p => p.o === o && p.n && !/その他/.test(p.n)).sort((a, b) => rank(a.l) - rank(b.l)).forEach((p, i) => {
        staff.push({id: codes[o + '|' + p.l] || `${o}-${i + 1}`, name: S(p.n).replace(' ', '　'), title: ['所長', '副所長', '一般'][rank(p.l)], office: o}); }); });
    seed.offices = offs; seed.bu = bu; seed.staff = staff; seed.asOf = R.at ? R.at.slice(0, 10) : seed.asOf; seed.fy = R.fy || seed.fy;
    out['APP.eigyoSeed'] = seed;
  });
})(typeof window !== 'undefined' ? window : globalThis);
