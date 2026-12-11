/* 営業売上管理：起動のしかたと、資料の取り込み
   ① ログイン（Google アカウント。受注残・進捗管理と同じ登録＝Firestore の members/<メールアドレス>。承認も受注残・進捗管理の「利用者の管理」で行う）
   ② この端末に取り込んだ資料（IndexedDB）を読む
   ③ 画面（id="mainCode" の本体）を動かす
   資料（Excel・CSV）はこの端末の中だけで読み、外へは送らない。ほかの人・ほかの端末には届かない。 */
(function () {
  'use strict';
  const BUILD = '__BUILD__';   // 組み立てた時刻（version.json と同じ）。新しい版が出たら「⟳ 読み込み直す」を出す
  const TEST = !!window.__TAIYO_TEST;   // 試験のときだけ：本番の Firebase につながず、ログインを飛ばす
  const PORTAL = 'https://akamar08taiyo-bot.github.io/taiyo-portal/';
  const HOME = '行橋';   // この画面の「自分の営業所」（営業所トップ・施設別売上管理などは行橋営業所のつくり）
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const offShort = s => String(s == null ? '' : s).replace(/[\s　]+/g, '').replace(/営業所$/, '');
  const LS = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const LSs = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
  const SS = k => { try { const v = sessionStorage.getItem(k); sessionStorage.removeItem(k); return v; } catch (e) { return null; } };
  const SSs = (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) {} };
  const css = t => { const s = document.createElement('style'); s.textContent = t; document.head.appendChild(s); };

  /* ---------- この端末の中の置き場所（IndexedDB） ---------- */
  const DBN = 'taiyo_eigyo_uriage', ST = 'kv';
  let dbp = null;
  const idb = () => dbp || (dbp = new Promise((res, rej) => {
    const q = indexedDB.open(DBN, 1);
    q.onupgradeneeded = () => q.result.createObjectStore(ST);
    q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
  }));
  const tx = (mode, f) => idb().then(d => new Promise((res, rej) => {
    const t = d.transaction(ST, mode), r = f(t.objectStore(ST));
    t.oncomplete = () => res(r ? r.result : undefined); t.onerror = t.onabort = () => rej(t.error);
  }));
  const kv = {
    get: k => tx('readonly', s => s.get(k)),
    put: (k, v) => tx('readwrite', s => s.put(v, k)),
    del: k => tx('readwrite', s => s.delete(k)),
    clear: () => tx('readwrite', s => s.clear())
  };

  /* ---------- 資料の種類（取り込み画面の並び） ---------- */
  const KINDS = [
    ['report', '売上状況報告書'],
    ['tanto', '営業所・担当別売上実績'],
    ['bunrui', '販売区分・商品分類別 販売売上'],
    ['bed', '特価ベッド契約台数'],
    ['tanka', '担当別契約単価'],
    ['kyotaku', '居宅別売上推移表'],
    ['sales', '売上照会（CSV）']
  ];
  const KNAME = Object.fromEntries(KINDS);
  const KEEP = {report: 12, bunrui: 12, tanka: 12};   // 月ごとの資料は 12 か月分まで残す（古いものから消す）
  const pkey = x => 'piece:' + x.kind + (KEEP[x.kind] ? ':' + (x.ym || '') : '');
  const metaOf = x => ({kind: x.kind, ym: x.ym || '', label: x.label || '', file: x.file || '', at: x.at || ''});
  const getIndex = async () => { const i = await kv.get('index'); return i && typeof i === 'object' ? i : {}; };

  async function rebuild(idx) {   // 取り込んだ資料を全部組み立て直して、画面のデータ（built）にする
    const P = {report: [], bunrui: [], tanka: []};
    for (const k of Object.keys(idx)) { const x = await kv.get(k); if (!x) continue; if (KEEP[x.kind]) P[x.kind].push(x); else P[x.kind] = x; }
    Object.keys(KEEP).forEach(k => P[k].sort((a, b) => String(a.ym).localeCompare(String(b.ym))));
    const B = Object.keys(idx).length ? window.TaiyoImport.build(P, {office: HOME}) : null;
    if (B) { B.__at = new Date().toISOString(); await kv.put('built', B); } else await kv.del('built');
    return B;
  }

  /* ---------- Excel を読む部品（SheetJS）。使うときだけ読み込む ---------- */
  let xlp = null;
  const ensureXLSX = () => xlp || (xlp = new Promise((res, rej) => {
    if (window.XLSX) return res();
    const srcs = ['https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js', 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'];
    const next = i => { if (i >= srcs.length) { xlp = null; return rej(new Error('Excel を読む部品を読み込めませんでした。通信を確かめて、もう一度お試しください。')); }
      const s = document.createElement('script'); s.src = srcs[i]; s.onload = () => window.XLSX ? res() : next(i + 1); s.onerror = () => { s.remove(); next(i + 1); }; document.head.appendChild(s); };
    next(0);
  }));

  /* ---------- 取り込み画面 ---------- */
  css(`
.timp-back{position:fixed;inset:0;background:rgba(15,23,42,.38);z-index:99990;display:flex;align-items:flex-start;justify-content:center;padding:56px 16px 16px;overflow:auto;box-sizing:border-box}
.timp{background:#fff;color:#1c2430;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.25);width:100%;max-width:760px;padding:18px 20px 16px;box-sizing:border-box;font-size:14px}
.timp h2{margin:0;font-size:19px;color:#1f3864}
.timp .th{display:flex;align-items:center;gap:10px;margin-bottom:12px}.timp .th h2{flex:1}
.timp button{font:inherit;border:1px solid #9aa9bf;background:#fff;color:#1f3864;border-radius:8px;padding:6px 14px;cursor:pointer;white-space:nowrap}
.timp button:hover{background:#f1f5fb}.timp button:disabled{opacity:.5;cursor:default}
.timp .drop{border:2px dashed #9aa9bf;border-radius:12px;padding:18px 14px;text-align:center;background:#f8fafc;display:flex;flex-direction:column;align-items:center;gap:10px}
.timp .drop.on{background:#e8f0fb;border-color:#1f3864}
.timp .drop .pick{background:#e3edf9;border-color:#b9cbe4;font-weight:700;padding:9px 22px;font-size:15px}
.timp .drop .dt{color:#4b5563;font-size:13px}
.timp .drop .pk{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
.timp-back.drag .timp{outline:3px solid #1f3864;outline-offset:4px}
.timp .msg .sk{color:#6b7280}
.timp .msg{margin:12px 0 0;font-size:13.5px;line-height:1.6}.timp .msg:empty{display:none}
.timp .msg .ok{color:#1f3864}.timp .msg .ng{color:#b42318;font-weight:700}
.timp .kinds{margin-top:14px;border-top:1px solid #e5e7eb}
.timp .kd{display:grid;grid-template-columns:210px 1fr;gap:4px 12px;padding:9px 2px;border-bottom:1px solid #e5e7eb;align-items:start}
.timp .kd .kn{font-weight:700;padding-top:4px}
.timp .kd .none{color:#9ca3af;padding-top:4px}
.timp .it{display:grid;grid-template-columns:1fr auto;align-items:center;gap:4px 10px;padding:3px 0}
.timp .it .lb{font-weight:700;margin-right:8px}.timp .it .sub{color:#6b7280;font-size:12px;word-break:break-all}
.timp .it button{padding:3px 10px;font-size:12.5px}
.timp .tf{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px}
.timp .tf .who{flex:1;color:#4b5563;font-size:12.5px;word-break:break-all}
.timp .busy{display:inline-block;width:14px;height:14px;border:2px solid #b9cbe4;border-top-color:#1f3864;border-radius:50%;animation:timpr .8s linear infinite;vertical-align:-2px;margin-right:6px}
@keyframes timpr{to{transform:rotate(360deg)}}
header.top button.hlink.himp .hil{margin-left:2px}
.taiyo-portal-back{display:inline-flex;align-items:center;height:34px;padding:0 12px;border-radius:8px;background:#fff;color:#334155;border:1px solid #cbd5e1;font-size:13px;font-weight:700;text-decoration:none;white-space:nowrap;box-sizing:border-box}
.taiyo-portal-back:hover{background:#f1f5f9}.taiyo-portal-back .tps{display:none}
@media (max-width:1499px){.taiyo-portal-back .tpl{display:none}.taiyo-portal-back .tps{display:inline}}
@media print{.taiyo-portal-back{display:none !important}}
@media (max-width:600px){.timp-back{padding:16px}.timp{padding:14px 14px 12px}.timp .kd{grid-template-columns:1fr}header.top button.hlink.himp .hil{display:none}}
@media (hover:none){.timp .drop .dt,.timp .drop .pickd{display:none}}
@media print{.timp-back{display:none !important}}
.empty .timp-go{margin-left:10px}
`);
  let panel = null, busy = false, lastRes = null;
  const fmtAt = s => { const d = new Date(s); return isNaN(d) ? '' : `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

  async function drawPanel(msgHtml) {
    if (!panel) return;
    const idx = await getIndex().catch(() => ({}));
    const by = {}; Object.entries(idx).forEach(([k, m]) => (by[m.kind] = by[m.kind] || []).push([k, m]));
    const rows = KINDS.map(([k, n]) => {
      const L = (by[k] || []).sort((a, b) => String(b[1].ym).localeCompare(String(a[1].ym)));
      return `<div class="kd"><div class="kn">${esc(n)}</div><div>${L.length ? L.map(([pk, m]) => `<div class="it"><div><span class="lb">${esc(m.label || '—')}</span><span class="sub">${esc(m.file)}　${esc(fmtAt(m.at))}</span></div><button type="button" data-tdel="${esc(pk)}"${busy ? ' disabled' : ''}>消す</button></div>`).join('') : '<div class="none">—</div>'}</div></div>`;
    }).join('');
    const who = window.__TAIYO_MEMBER && window.__TAIYO_MEMBER.email ? `ログイン中：${esc(window.__TAIYO_MEMBER.email)}` : '';
    panel.querySelector('.tb').innerHTML = `
      <div class="drop" data-tdrop="1"><div class="pk"><button type="button" class="pick" data-tpick="1"${busy ? ' disabled' : ''}>ファイルを選ぶ</button>${DIR_OK ? `<button type="button" class="pickd" data-tpickd="1"${busy ? ' disabled' : ''}>フォルダを選ぶ</button>` : ''}</div><div class="dt">ここにファイルやフォルダをまとめて入れても取り込めます</div></div>
      <div class="msg" role="status">${msgHtml != null ? msgHtml : resHtml(lastRes)}</div>
      <div class="kinds">${rows}</div>
      <div class="tf"><span class="who">${who}${who && window.__TAIYO_SIGNOUT ? ' <button type="button" data-tout="1">ログアウト</button>' : ''}</span>${Object.keys(idx).length ? `<button type="button" data-tclr="1"${busy ? ' disabled' : ''}>すべて消す</button>` : ''}</div>`;
  }
  const resHtml = R => !R ? '' : R.map(r => r.ok ? `<div class="ok">✓ ${esc(KNAME[r.kind] || r.kind)}　${esc(r.label || '')}（${esc(r.name)}）</div>` : r.skip ? `<div class="sk">– ${esc(r.name)}：${esc(r.msg)}</div>` : `<div class="ng">× ${esc(r.name)}：${esc(r.msg)}</div>`).join('');

  function openPanel() {
    if (panel) return;
    const back = document.createElement('div'); back.className = 'timp-back';
    back.innerHTML = `<div class="timp" role="dialog" aria-modal="true" aria-label="資料の取り込み"><div class="th"><h2>資料の取り込み</h2><button type="button" data-tclose="1">閉じる</button></div><div class="tb"></div><input type="file" multiple accept=".xlsx,.xlsm,.xls,.csv" style="display:none"><input type="file" multiple webkitdirectory class="tdir" style="display:none"></div>`;
    document.body.appendChild(back); panel = back;
    const inp = back.querySelector('input[type=file]'), dir = back.querySelector('input.tdir');
    back.addEventListener('click', async e => {
      const t = e.target;
      if (t === back || t.closest('[data-tclose]')) { if (!busy) closePanel(); return; }
      if (t.closest('[data-tpick]')) { inp.value = ''; inp.click(); return; }
      if (t.closest('[data-tpickd]')) { dir.value = ''; dir.click(); return; }
      const d = t.closest('[data-tdel]'); if (d && !busy) { await delPiece(d.dataset.tdel); return; }
      if (t.closest('[data-tclr]') && !busy) { await clearAll(); return; }
      if (t.closest('[data-tout]') && window.__TAIYO_SIGNOUT) { if (confirm('ログアウトしますか？')) window.__TAIYO_SIGNOUT(); }
    });
    inp.addEventListener('change', () => { const fs = [...inp.files]; if (fs.length && !busy) importFiles(fs); });
    dir.addEventListener('change', () => { const fs = [...dir.files]; if (fs.length && !busy) importFiles(fs); });
    document.addEventListener('keydown', escKey);
    drawPanel();
  }
  const escKey = e => { if (e.key === 'Escape' && panel && !busy) closePanel(); };
  function closePanel() { if (panel) panel.remove(); panel = null; autoOpened = false; document.removeEventListener('keydown', escKey); }

  /* ---------- ドラッグ＆ドロップ：画面のどこに落としても取り込む（取り込み画面が閉じていても開く）。フォルダごとでもよい ---------- */
  const DIR_OK = (() => { try { return 'webkitdirectory' in document.createElement('input'); } catch (e) { return false; } })();
  let ready = false, dragN = 0, autoOpened = false;
  const hasFiles = e => { const t = e.dataTransfer && e.dataTransfer.types; return !!t && [...t].includes('Files'); };
  const dropOn = on => { if (!panel) return; panel.classList.toggle('drag', on); const z = panel.querySelector('.drop'); if (z) z.classList.toggle('on', on); };
  document.addEventListener('dragenter', e => { if (!hasFiles(e)) return; e.preventDefault(); if (!ready || busy) return;
    dragN++; if (!panel) { openPanel(); autoOpened = true; } dropOn(true); });
  document.addEventListener('dragover', e => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = ready && !busy ? 'copy' : 'none'; });
  document.addEventListener('dragleave', e => { if (!hasFiles(e) || !ready) return; dragN = Math.max(0, dragN - 1);
    if (!dragN) { dropOn(false); if (autoOpened && !busy) closePanel(); } });
  document.addEventListener('drop', e => { if (!hasFiles(e)) return; e.preventDefault(); dragN = 0; autoOpened = false; dropOn(false);   // 落としたファイルをブラウザが開いてしまわないように止める
    if (!ready || busy) return; filesFromDrop(e.dataTransfer).then(fs => { if (!panel) openPanel(); importFiles(fs); }); });
  // 落としたものの中のフォルダを開いて、ファイルを集める（下のフォルダも。多すぎるときは 1000 件まで）
  function filesFromDrop(dt) {
    const plain = [...(dt.files || [])];
    const ents = [...(dt.items || [])].map(i => i.kind === 'file' && i.webkitGetAsEntry ? i.webkitGetAsEntry() : null).filter(Boolean);
    if (!ents.some(x => x.isDirectory)) return Promise.resolve(plain);
    const out = [];
    const walk = (ent, depth) => new Promise(res => {
      if (out.length >= 1000) return res();
      if (ent.isFile) return ent.file(f => { out.push(f); res(); }, () => res());
      if (!ent.isDirectory || depth > 6) return res();
      const r = ent.createReader(), all = [];
      const rd = () => r.readEntries(es => { if (!es.length) { all.reduce((p, x) => p.then(() => walk(x, depth + 1)), Promise.resolve()).then(res); return; } all.push(...es); rd(); }, () => res());
      rd();
    });
    return ents.reduce((p, x) => p.then(() => walk(x, 0)), Promise.resolve()).then(() => out);
  }
  window.TaiyoImportUI = {open: openPanel};

  // 取り込むファイル：Excel・CSV だけ（Excel が開いている間の「~$」のファイルや、隠しファイルは飛ばす）
  const isTarget = f => { const n = String(f && f.name || ''); return /\.(xlsx|xlsm|xls|csv)$/i.test(n) && !/^(~\$|\.)/.test(n); };
  const pad2 = v => Array.isArray(v) ? v.map(n => String(n).padStart(2, '0')).join('-') : String(v == null ? '' : v);
  const newer = x => x.kind === 'tanto' ? ((x.months || []).slice(-1)[0] || '') + '|' + pad2(x.asOfMD) : x.kind === 'bed' ? (x.lastYm || '') + '|' + (x.asOfDate || '') : x.kind === 'sales' ? String(x.to || '') : String(x.ym || '');
  async function importFiles(all) {
    if (busy) return;
    busy = true; const R = []; lastRes = null;
    const step = t => drawPanel(`<span class="busy"></span>${esc(t)}`);
    const files = all.filter(isTarget), other = all.length - files.length;
    if (other) R.push({ok: false, skip: true, n: other, name: `ほかのファイル ${other}件`, msg: 'Excel・CSV ではないので飛ばしました'});
    try {
      if (!files.length) throw new Error('取り込める Excel・CSV のファイルがありませんでした');
      const needX = files.some(f => !/\.csv$/i.test(f.name || ''));
      if (needX) { await step('準備中…'); await ensureXLSX(); }
      const idx = await getIndex(), got = {};   // got：この回に入れた資料（同じ資料が何度も来たら、新しいほうを残す）
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        await step(`読み取り中（${i + 1}/${files.length}）：${f.name}`);
        await new Promise(r => setTimeout(r, 30));   // 画面に「読み取り中」を出してから重い処理に入る
        try {
          const x = await window.TaiyoImport.readFile(f);
          x.file = f.name; x.at = new Date().toISOString();
          const pk = pkey(x), nw = newer(x);
          if (got[pk] && got[pk].nw > nw) { R.push({ok: false, skip: true, n: 1, name: f.name, msg: `同じ資料の新しいほう（${got[pk].name}）を使いました`}); continue; }
          if (got[pk]) { const j = R.findIndex(r => r.ok && r.name === got[pk].name); if (j >= 0) R[j] = {ok: false, skip: true, n: 1, name: got[pk].name, msg: `同じ資料の新しいほう（${f.name}）を使いました`}; }
          await kv.put(pk, x); idx[pk] = metaOf(x); got[pk] = {nw, name: f.name};
          R.push({ok: true, name: f.name, kind: x.kind, label: x.label});
        } catch (e) { const m = (e && e.message) || String(e);
          R.push(/どの資料か分かりません/.test(m) ? {ok: false, skip: true, n: 1, name: f.name, msg: '取り込む資料ではないので飛ばしました'} : {ok: false, name: f.name, msg: m}); }
      }
      for (const k of Object.keys(KEEP)) {   // 月ごとの資料は新しい 12 か月分だけ
        const ks = Object.keys(idx).filter(p => idx[p].kind === k).sort((a, b) => String(idx[b].ym).localeCompare(String(idx[a].ym)));
        for (const p of ks.slice(KEEP[k])) { await kv.del(p); delete idx[p]; }
      }
      await kv.put('index', idx);
      if (R.some(r => r.ok)) {
        await step('画面に反映しています…');
        await rebuild(idx);
        SSs('taiyo_eigyo_uriage_res', JSON.stringify(R));
        location.reload(); return;
      }
    } catch (e) { R.push({ok: false, name: '取り込み', msg: (e && e.message) || String(e)}); }
    busy = false; lastRes = R; drawPanel();
  }
  async function delPiece(pk) {
    const idx = await getIndex(), m = idx[pk]; if (!m) return;
    if (!confirm(`「${KNAME[m.kind] || m.kind}　${m.label}」を消しますか？`)) return;
    busy = true; drawPanel('<span class="busy"></span>画面に反映しています…');
    try { await kv.del(pk); delete idx[pk]; await kv.put('index', idx); await rebuild(idx); SSs('taiyo_eigyo_uriage_res', '[]'); location.reload(); }
    catch (e) { busy = false; lastRes = [{ok: false, name: '消す', msg: (e && e.message) || String(e)}]; drawPanel(); }
  }
  async function clearAll() {
    if (!confirm('取り込んだ資料を、すべて消しますか？')) return;
    busy = true; drawPanel('<span class="busy"></span>消しています…');
    try { await kv.clear(); SSs('taiyo_eigyo_uriage_res', '[]'); location.reload(); }
    catch (e) { busy = false; lastRes = [{ok: false, name: '消す', msg: (e && e.message) || String(e)}]; drawPanel(); }
  }

  function addHeaderButton() {
    const hdr = document.querySelector('header.top'); if (!hdr || hdr.querySelector('.himp')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'hlink himp'; b.id = 'btnData';
    b.innerHTML = '📥<span class="hil">資料の取り込み</span>'; b.title = '資料の取り込み';
    b.onclick = openPanel; hdr.appendChild(b);
  }
  function addPortalLink() {   // 上の帯のいちばん右（⚙ 設定 のとなり）
    const hdr = document.querySelector('header.top'); if (!hdr || hdr.querySelector('.taiyo-portal-back')) return;
    const a = document.createElement('a'); a.className = 'taiyo-portal-back'; a.href = PORTAL; a.title = '業務アプリポータルへ戻る';
    a.innerHTML = '←<span class="tpl"> 業務アプリポータルへ戻る</span><span class="tps"> ポータル</span>'; hdr.appendChild(a);
  }
  const toast = msg => { const t = document.createElement('div'); t.className = 'htoast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 4200); };

  /* ---------- 新しい版のお知らせ ---------- */
  let vAt = 0;
  function checkVersion() {   /* 開いたとき・画面に戻ったとき（1分に1回まで）。ほかのポータルのアプリと同じ version.json の build */
    if (TEST || !/^https?:$/.test(location.protocol) || Date.now() - vAt < 60000) return; vAt = Date.now();
    fetch('version.json?t=' + Date.now(), {cache: 'no-store'}).then(r => r.ok ? r.json() : null).then(v => {
      if (!v || typeof v.build !== 'string' || v.build === BUILD) return;
      const hdr = document.querySelector('header.top'); if (!hdr || hdr.querySelector('.hnew')) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'hlink hnew'; b.textContent = '⟳ 読み込み直す'; b.title = '新しい版があります';
      b.onclick = () => location.reload(); hdr.appendChild(b);
    }).catch(() => {});
  }

  /* ---------- ログイン（受注残・進捗管理と同じ） ---------- */
  const FB = 'https://www.gstatic.com/firebasejs/10.14.1/';
  const FB_CONFIG = {apiKey: 'AIzaSyCpONyN6JE1_Xa08vjb2YJ_vwYQhKFQTng', authDomain: 'jyutyu-fc9f9.firebaseapp.com', projectId: 'jyutyu-fc9f9', storageBucket: 'jyutyu-fc9f9.firebasestorage.app', messagingSenderId: '1021858690729', appId: '1:1021858690729:web:eb0e263f8f27fe7aaf5bb8', measurementId: 'G-J7H2P8J3CY'};
  const MCACHE = 'taiyo_eigyo_uriage_member';   // 2回目からすぐ開けるよう、最後に確かめた登録を覚える（裏で確かめ直す）
  const OFFICE_NAMES = ['小倉営業所', '小倉南営業所', '八幡西営業所', '八幡東営業所', '行橋営業所', '田川営業所', '飯塚営業所', '福岡南営業所', '福岡西営業所', '福岡東営業所', '久留米営業所', '大牟田営業所', '佐賀営業所', '長崎営業所', '大村営業所', '壱岐営業所', '熊本営業所', '熊本北営業所', '大分営業所'];
  const JP_NAME_RE = /[぀-ヿ㐀-鿿豈-﫿]/;
  css(`
.tgate{position:fixed;inset:0;z-index:99995;background:#f1f5f9;display:flex;align-items:center;justify-content:center;padding:24px 16px;box-sizing:border-box;overflow:auto;font:14px -apple-system,BlinkMacSystemFont,sans-serif;color:#1c2430}
.tgate .gc{background:#fff;border:1px solid #e2e8f0;border-radius:22px;box-shadow:0 12px 32px rgba(15,23,42,.12);width:100%;max-width:420px;padding:30px 26px 22px;box-sizing:border-box}
.tgate h1{margin:0 0 10px;text-align:center;font-size:22px;color:#1f3864}
.tgate h2{margin:0 0 10px;text-align:center;font-size:19px;color:#1f3864}
.tgate p{margin:0 0 18px;text-align:center;line-height:1.7;font-weight:700;color:#475569;font-size:13.5px}
.tgate button{font:inherit;cursor:pointer}
.tgate .gb{display:block;width:100%;border:1px solid #b9cbe4;background:#e3edf9;color:#1f3864;font-weight:700;font-size:16px;padding:13px 0;border-radius:12px}
.tgate .gb:hover{background:#d4e3f6}.tgate .gb:disabled{opacity:.6;cursor:default}
.tgate .gw{display:block;width:100%;border:1px solid #cbd5e1;background:#fff;color:#334155;font-weight:700;padding:11px 0;border-radius:12px;margin-top:10px}
.tgate .gl{display:block;width:100%;border:0;background:none;color:#64748b;font-size:12px;font-weight:700;text-decoration:underline;margin-top:12px}
.tgate .ge{margin-top:12px;color:#b42318;font-size:12.5px;font-weight:700;text-align:center;line-height:1.6}.tgate .ge:empty{display:none}
.tgate label{display:block;font-weight:700;font-size:13px;color:#334155;margin:0 0 4px}
.tgate select,.tgate input{width:100%;box-sizing:border-box;font:inherit;font-weight:700;border:1px solid #cbd5e1;background:#f8fafc;border-radius:10px;padding:10px 12px;margin-bottom:14px}
.tgate .gi{background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:10px 14px;margin:0 0 14px;font-weight:700;line-height:1.7;word-break:break-all}
.tgate .gm{color:#64748b;font-size:12px;font-weight:700;word-break:break-all;margin:-6px 0 14px}
.tgate .gback{text-align:center;margin-top:16px}.tgate .gback a{color:#64748b;font-size:12px;font-weight:700}
`);
  let gate = null;
  const gateShow = html => {
    if (!gate) { gate = document.createElement('div'); gate.className = 'tgate'; document.body.appendChild(gate); }
    gate.innerHTML = `<div class="gc">${html}<div class="gback"><a href="${PORTAL}">← 業務アプリポータルへ戻る</a></div></div>`;
    return gate;
  };
  const gateHide = () => { if (gate) gate.remove(); gate = null; };

  function login() {
    return new Promise(resolve => {
      gateShow('<h1>営業売上管理</h1><p>確認中…</p>');
      Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]).then(([A, U, F]) => {
        const app = A.initializeApp(FB_CONFIG), auth = U.getAuth(app), db = F.getFirestore(app);
        U.setPersistence(auth, U.browserLocalPersistence).catch(() => {});
        const prov = new U.GoogleAuthProvider(); prov.setCustomParameters({prompt: 'select_account'});
        window.__TAIYO_SIGNOUT = () => { LSs(MCACHE, null); U.signOut(auth).catch(() => {}); };
        let started = false, offM = null, offR = null;
        const start = m => { if (started) return; started = true; gateHide(); resolve(m); };
        const restart = () => location.reload();
        const readCache = email => { try { const c = JSON.parse(LS(MCACHE) || 'null'); return c && c.email === email && c.office ? c : null; } catch (e) { return null; } };

        const showLogin = () => {
          const g = gateShow('<h1>営業売上管理</h1><p>Google アカウントでログインしてください。<br>使えるのは、管理者が登録したアカウントだけです。</p><button type="button" class="gb" id="tgLogin">Google でログイン</button><div class="ge" id="tgErr" role="alert"></div>');
          const b = g.querySelector('#tgLogin'), er = g.querySelector('#tgErr');
          b.onclick = async () => {
            er.textContent = ''; b.disabled = true; b.textContent = 'ログイン中…';
            try { await U.signInWithPopup(auth, prov); }
            catch (e) { const c = String(e && e.code || '');
              if (/popup-blocked/.test(c)) er.textContent = 'ログインの小さな画面が止められました。ブラウザの「ポップアップを許可」にしてから、もう一度押してください。';
              else if (/popup-closed|cancelled-popup/.test(c)) er.textContent = '';
              else if (/unauthorized-domain/.test(c)) er.textContent = 'このサイトはまだログインの許可がありません。管理者に連絡してください（Firebase の「承認済みドメイン」）。';
              else er.textContent = 'ログインできませんでした。もう一度お試しください。'; }
            b.disabled = false; b.textContent = 'Google でログイン';
          };
        };
        const showRequest = (u, failed) => {
          if (offR) return;
          const draw = req => {
            if (started) return;   // 承認されて開いたあとに届いた申請の知らせは使わない
            if (failed) {
              const g = gateShow('<p style="color:#b42318">登録の確認ができませんでした。通信を確かめて、開き直してください。</p><button type="button" class="gl" id="tgOut">別のアカウントでログインする</button>');
              g.querySelector('#tgOut').onclick = () => U.signOut(auth).catch(() => {}); return;
            }
            if (req === undefined) { gateShow('<h1>営業売上管理</h1><p>確認中…</p>'); return; }
            if (req) {
              const g = gateShow(`<h2>申請しました（承認待ち）</h2><p>管理者が承認すると、この画面のまま自動で開きます。</p><div class="gi"><div>営業所：${esc(req.branchName)}</div><div>お名前：${esc(req.name)}</div><div>アカウント：${esc(u.email)}</div></div><button type="button" class="gw" id="tgCancel">申請を取り下げる</button><button type="button" class="gl" id="tgOut">別のアカウントでログインする</button>`);
              g.querySelector('#tgCancel').onclick = () => F.deleteDoc(F.doc(db, 'accessRequests', u.email)).catch(() => {});
              g.querySelector('#tgOut').onclick = () => U.signOut(auth).catch(() => {});
              return;
            }
            let office = ''; try { office = (JSON.parse(LS('taiyo_portal_session') || 'null') || {}).office || ''; } catch (e) {}
            const nm0 = JP_NAME_RE.test(u.displayName || '') ? u.displayName : '';
            const g = gateShow(`<h2>利用の申請</h2><p>このアカウントはまだ使えません。営業所とお名前を選んで申請してください。管理者が承認すると使えるようになります。</p>
              <label for="tgOff">営業所</label><select id="tgOff"><option value="">営業所を選択してください</option>${OFFICE_NAMES.map(n => `<option${n === office ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
              <label for="tgName">お名前（漢字のフルネーム）</label><input id="tgName" value="${esc(nm0)}" placeholder="例：見本 太郎" autocomplete="name" lang="ja">
              <div class="gm">アカウント：${esc(u.email)}</div>
              <button type="button" class="gb" id="tgReq">利用を申請</button><div class="ge" id="tgErr" role="alert"></div>
              <button type="button" class="gl" id="tgOut">別のアカウントでログインする</button>`);
            const er = g.querySelector('#tgErr'), sb = g.querySelector('#tgReq');
            g.querySelector('#tgOff').onchange = g.querySelector('#tgName').oninput = () => { er.textContent = ''; };
            sb.onclick = async () => {
              const br = g.querySelector('#tgOff').value, nm = g.querySelector('#tgName').value.trim();
              if (!br) { er.textContent = '営業所を選んでください'; return; }
              if (!nm) { er.textContent = 'お名前を入れてください'; return; }
              if (!JP_NAME_RE.test(nm)) { er.textContent = 'お名前は漢字のフルネームで入れてください（例：見本 太郎）'; return; }
              sb.disabled = true; er.textContent = '';
              try { await F.setDoc(F.doc(db, 'accessRequests', u.email), {email: u.email, name: nm.slice(0, 50), branchName: br, requestedAt: new Date().toISOString()}); }
              catch (e) { er.textContent = '申請できませんでした。もう一度お試しください。'; sb.disabled = false; }
            };
            g.querySelector('#tgOut').onclick = () => U.signOut(auth).catch(() => {});
          };
          draw(undefined);
          if (failed) { draw(null); return; }
          offR = F.onSnapshot(F.doc(db, 'accessRequests', u.email), s => draw(s.exists() ? s.data() : null), () => draw(null));
        };

        U.onAuthStateChanged(auth, async u => {
          if (offM) { offM(); offM = null; } if (offR) { offR(); offR = null; }
          if (u && (!(u.providerData || []).some(p => p && p.providerId === 'google.com') || !u.email)) { await U.signOut(auth).catch(() => {}); return; }
          if (!u) { if (started) restart(); else showLogin(); return; }
          const c = readCache(u.email); if (c) start(c); else gateShow('<h1>営業売上管理</h1><p>確認中…</p>');
          offM = F.onSnapshot(F.doc(db, 'members', u.email), s => {
            const m = s.exists() ? s.data() : null;
            if (m && m.appId && m.branchId) {
              const v = {email: u.email, name: String(m.name || ''), office: offShort(m.branchName || m.branchId), branchName: String(m.branchName || '')};
              LSs(MCACHE, JSON.stringify(v)); if (offR) { offR(); offR = null; } start(v);
            } else { LSs(MCACHE, null); if (started) restart(); else showRequest(u); }
          }, e => {
            if (String(e && e.code || '') === 'permission-denied') { LSs(MCACHE, null); if (started) restart(); else showRequest(u); }
            else if (!started) showRequest(u, true);   // 通信の失敗：覚えた登録があればそのまま使う（上で開いている）
          });
        });
      }).catch(() => {
        const g = gateShow('<h1>営業売上管理</h1><p style="color:#b42318">ログインの部品を読み込めませんでした。通信を確かめて、開き直してください。</p><button type="button" class="gw" id="tgRe">開き直す</button>');
        g.querySelector('#tgRe').onclick = () => location.reload();
      });
    });
  }

  /* ---------- 起動 ---------- */
  function runMain() {
    const src = document.getElementById('mainCode'); if (!src) return;
    const s = document.createElement('script'); s.textContent = src.textContent; document.body.appendChild(s);
  }
  async function boot() {
    const member = TEST ? (window.__TAIYO_MEMBER || {office: HOME, name: '', email: ''}) : await login();
    window.__TAIYO_MEMBER = member;
    let built = null;
    try { built = await kv.get('built'); } catch (e) { console.warn('IndexedDB', e); }
    window.__DS = built || {};
    addHeaderButton(); ready = true;
    try { runMain(); } catch (e) { console.error(e); }
    addPortalLink();
    const res = SS('taiyo_eigyo_uriage_res');
    if (!window.__TAIYO_MAIN_OK) { openPanel(); drawPanel('<div class="ng">画面を作れませんでした。取り込んだ資料を消して、取り込み直してください。</div>'); }
    else if (!built) openPanel();   // 初めて（資料がまだない）
    else if (res) { let R = []; try { R = JSON.parse(res) || []; } catch (e) {}
      const ng = R.filter(r => !r.ok && !r.skip), w = (built.__warn || []), okN = R.filter(r => r.ok).length, skN = R.filter(r => r.skip).reduce((t, r) => t + (r.n || 1), 0);
      if (ng.length || w.length) { lastRes = R.concat(w.map(m => ({ok: false, name: '組み立て', msg: m}))); openPanel(); }
      else if (R.length) toast(okN ? `取り込みました（${okN}件${skN ? `。ほかの ${skN}件は飛ばしました` : ''}）` : '取り込みました'); }
    setTimeout(checkVersion, 2000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkVersion(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
