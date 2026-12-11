/* 販売の明細：売上照会（CSV）と、売上状況報告書の中の「TMP販売」（全営業所の販売明細）から、
   販売の画面のデータ（DATA.kb・DATA.sales・DATA.facs・DATA.ex・DATA.rep.monthly、APP.staffSales）を作る。
   区分（①〜⑤）は TMP販売 の商品分類・販売分類・販売内容から、会社の集計表（販売区分・商品分類別）と同じ決め方で付ける。
   売上照会には分類の列がないので、同じ伝票が TMP販売 にあればそれを使い、なければ商品・お客様の辞書と負担割合から推しはかる。 */
(function (G) {
  'use strict';
  const T = G.TaiyoImport, {S, S0, N, fyOf, offShort, lastName} = T.util;
  const nz = s => String(s == null ? '' : s).normalize('NFKC').replace(/\s/g, '');
  const pad = n => String(n).padStart(2, '0');
  const DAY = 864e5;
  /* 日付 → 'YYYY/MM/DD'（Excel の通し番号・Date・'26/12/15'・'2026/12/15'） */
  function dateOf(v) {
    if (v instanceof Date) { const t = Math.round((v.getTime() - v.getTimezoneOffset() * 6e4) / DAY) * DAY, d = new Date(t); return `${d.getUTCFullYear()}/${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}`; }
    if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * DAY)); return `${d.getUTCFullYear()}/${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}`; }
    const m = /^(\d{2,4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/.exec(S0(v)); if (!m) return '';
    const y = +m[1] < 100 ? 2000 + +m[1] : +m[1]; return `${y}/${pad(+m[2])}/${pad(+m[3])}`;
  }
  const dnum = s => Math.round(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / DAY);   // 'YYYY/MM/DD' → 日の通し番号
  const fyStart = s => { const y = +s.slice(0, 4), m = +s.slice(5, 7); return `${m >= 4 ? y : y - 1}/04/01`; };

  /* ---------- 1) 売上照会（CSV） ---------- */
  function decode(buf) {
    const u8 = new Uint8Array(buf);
    for (const enc of ['shift_jis', 'utf-8']) { try { const t = new TextDecoder(enc, {fatal: enc === 'utf-8'}).decode(u8); if (/売上番号|売上日/.test(t.slice(0, 2000))) return t.replace(/^﻿/, ''); } catch (e) {} }
    return new TextDecoder('utf-8').decode(u8).replace(/^﻿/, '');
  }
  function csvRows(t) {
    const out = []; let row = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) { const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f); out.push(row); row = []; f = ''; } else if (c !== '\r') f += c; }
    if (f || row.length) { row.push(f); out.push(row); }
    return out;
  }
  const SALES_COLS = ['slip', 'd', 'cust', 'cname', 'tanto', 'total', 'burden', 'name', 'model', 'maker', 'qty', 'unit', 'price', 'amt', 'gp', 'sup', 'supName', 'cost'];
  T.parseSales = function (buf, name) {
    const R = csvRows(decode(buf)); if (R.length < 2) throw new Error('売上照会の CSV が空です');
    const H = R[0].map(nz), col = n => H.indexOf(nz(n));
    const want = {slip: '売上番号', d: '売上日', cust: 'お客様番号', cname: 'お客様名', tanto: '営業担当名', total: '伝票合計', burden: 'お客様負担（税抜）', name: '商品名', model: '型式', maker: 'メーカー名', qty: '数量', unit: '単位名', price: '単価', amt: '金額', gp: '粗利額', sup: '仕入先コード', supName: '仕入先名', cost: '仕入単価'};
    const ix = {}; for (const k in want) ix[k] = col(want[k]);
    if (ix.slip < 0 || ix.d < 0 || ix.name < 0 || ix.amt < 0) throw new Error('売上照会の CSV の列（売上番号・売上日・商品名・金額）が見つかりません');
    const NUM = new Set(['total', 'burden', 'qty', 'price', 'amt', 'gp', 'cost']), rows = [];
    let from = '9999', to = '';
    for (const r of R.slice(1)) {
      if (!r.length || (r.length === 1 && !r[0])) continue;
      const d = dateOf(r[ix.d]); if (!d) continue;
      rows.push(SALES_COLS.map(k => ix[k] < 0 ? (NUM.has(k) ? 0 : '') : k === 'd' ? d : NUM.has(k) ? (N(r[ix[k]]) || 0) : S(r[ix[k]])));
      if (d < from) from = d; if (d > to) to = d;
    }
    if (!rows.length) throw new Error('売上照会の CSV に明細がありません');
    return {cols: SALES_COLS, rows, from, to, label: `${from}〜${to}（${rows.length.toLocaleString('ja-JP')}行）`};
  };

  /* ---------- 2) 報告書の TMP販売（全営業所・その月の販売明細） ---------- */
  const TMP_COLS = ['o', 'tc', 'tn', 'cust', 'cname', 'd', 'slip', 'code', 'name', 'model', 'sup', 'c1', 'c2', 'c3', 'supName', 'kam', 'qty', 'unit', 'price', 'amt', 'cost', 'gp', 'hb', 'hoho', 'naiyo', 'kg', 'facName', 'hin'];
  const TMP_H = ['部門名', '担当コード', '担当名', 'お客様番号', 'お客様名', '売上日', '売上伝票番号', '商品コード', '商品名', '型式', '仕入先コード', '商品分類名１', '商品分類名２', '商品分類名３', '仕入_略称名', '科目名', '数量', '単位名', '販売単価', '販売金額(税抜)', '仕入単価', '粗利額', '販売分類名', '販売方法', '販売内容', '要介護度', '病院施設名', '販売品目名'];
  function readTmp(wb) {
    const n = wb.SheetNames.find(x => /^TMP販売/.test(x)); if (!n) return null;
    const g = T.grid(wb.Sheets[n]); if (g.length < 2) return null;
    const H = g[0].map(nz), ix = TMP_H.map(h => H.indexOf(nz(h)));
    if (ix[6] < 0 || ix[19] < 0) return null;
    const NUM = new Set(['qty', 'price', 'amt', 'cost', 'gp']), rows = [];
    let to = '';
    for (const r of g.slice(1)) {
      if (!r || r[ix[6]] == null) continue;
      const x = TMP_COLS.map((k, i) => { const v = ix[i] < 0 ? null : r[ix[i]];
        return k === 'd' ? dateOf(v) : k === 'o' ? offShort(v) : NUM.has(k) ? (N(v) || 0) : k === 'slip' || k === 'cust' || k === 'tc' || k === 'code' || k === 'sup' ? S0(v) : S(v); });
      if (!x[5]) continue; rows.push(x); if (x[5] > to) to = x[5];
    }
    return rows.length ? {cols: TMP_COLS, rows, to} : null;
  }
  const baseReport = T.parseReport;
  T.parseReport = function (wb, name) { const x = baseReport(wb, name); try { x.tmp = readTmp(wb); } catch (e) { x.tmp = null; x.tmpErr = String(e.message || e); } return x; };

  /* ---------- 3) 区分の決め方 ---------- */
  /* ③の内訳：TMP販売の 商品分類名１|商品分類名２ → 福祉・医療機器／食品／住宅改修部材（2026年11月・12月の会社の集計表に合わせて決めた） */
  const FUKU = new Set(['車いす|電動車いす', 'その他|その他', '歩行補助つえ|歩行補助杖・杖', '入浴関連|シャワーチェア', '入浴関連|浴槽台', 'トイレ関連|ポータブルトイレ', '入浴関連|浴槽手すり', '看護・介護|医療機器', '認知症老人徘徊感知機器|その他', '歩行器|歩行器', '歩行補助つえ|歩行関連その他', '歩行関連|歩行補助杖・杖', '車いす|介助式車いす', '衣類|サポーター・コルセット', '日常生活支援|生活自助具', '体位変換器|体位変換クッション', '認知症老人徘徊感知機器|徘徊・見守り用具', '入浴関連|シャワーキャリー・水回り車いす', '車いす|自走式車いす', '特殊寝台|その他ベッド', '手すり|室内用手すり', '入浴関連|バスボード', '特殊寝台付属品|サイドレール', '入浴関連|すのこ', '特殊寝台付属品|マットレス', '特殊寝台付属品|テーブル', 'トイレ関連|防災グッズ', '特殊寝台|3Mベッド', '日常生活支援|徘徊・見守り用具']);
  const BUZAI = new Set(['住宅関連|住宅改修部材', '住宅関連・踏台|玄関台・踏台', '住宅関連・踏台|住宅改修部材']);
  const careOf = f => { const m = /\((要[^)]*)\)/.exec(f.hb), kg = m ? m[1] : f.kg; return /要支援/.test(kg) ? '要支援１・２' : /要介護[12]/.test(kg) ? '要介護１・２' : /要介護/.test(kg) ? '要介護３・４・５' : ''; };
  const whoOf = f => /給付/.test(f.hb) ? '給付' : /法人|施設|病院/.test(f.hb) ? '法人' : '個人';
  const hbMid = f => { const m = /^施設・病院\((個人|法人)\)$/.exec(f.hb); return m ? `施設・病院（${m[1]}）` : /^一般(個人|法人)$/.test(f.hb) ? f.hb : /給付/.test(f.hb) ? '給付' : /法人/.test(f.hb) ? '一般法人' : '一般個人'; };
  const insOf = f => f.hoho === '介護保険' || /保険\(/.test(f.hb);
  /* f：{naiyo, hoho, hb, c1, c2, c3, kam, kg, hin}（すべて nz した文字）→ [区分 0〜4, 内訳, 小分け] */
  function kbClass(f) {
    const ins = insOf(f);
    if (f.naiyo === '住宅改修' || /^住宅改修個人/.test(f.hb)) return ins ? [0, '介護保険', careOf(f) || '要介護１・２'] : [0, '介護保険外', whoOf(f)];
    if (/^福祉用具購入/.test(f.hb) || f.hin || f.c3 === '特定福祉用具') return ins ? [1, '介護保険', careOf(f) || '要介護１・２'] : [1, '介護保険外', whoOf(f)];
    if (f.c2 === '紙おむつ' || /紙おむつ/.test(f.hb)) { const m = hbMid(f); return [3, m, m]; }
    if (/玄関マット/.test(f.hb)) return [2, '玄関マット・モップ・芳香剤リース', '法人'];
    if (f.kam === '住宅改造') return [2, '住宅改修部材販売', '工務店'];
    if (/^消耗品/.test(f.c3) && !/食品/.test(f.c2)) { const m = hbMid(f); return [4, m, m]; }
    const k = f.c1 + '|' + f.c2;
    if (/食品/.test(f.c2)) return [2, '食品販売', whoOf(f)];
    if (BUZAI.has(k)) return [2, '住宅改修部材販売', '工務店'];
    if (FUKU.has(k)) return [2, '福祉・医療機器販売', whoOf(f)];
    return [2, 'その他一般福祉用具販売', whoOf(f)];
  }
  T.kbClass = kbClass;
  /* アプリの商品分類（施設の発注書・消耗品の分析）。cons＝消耗品（発注書に載せる） */
  const APPCAT = {'ポリ袋(ゴミ袋)': 'ゴミ袋・ポリ袋', 'ペーパータオル': 'ペーパータオル・キッチンペーパー', 'トイレットペーパー': 'トイレットペーパー・ティッシュ', '手袋・キャップ': '使い捨て手袋',
    '手指消毒剤': '消毒・ハンドソープ', '消臭・消毒・除菌': '消毒・ハンドソープ', 'おしり拭き': 'おしりふき・ウェットタオル', '衣類用洗剤': '洗濯用洗剤・漂白剤', 'シャンプー・ボディーソープ・保湿剤': 'ボディソープ・シャンプー',
    '台所用洗剤': '台所用洗剤・漂白剤', 'マスク': 'マスク・エプロン', 'エアマスク': 'マスク・エプロン', 'エプロン・ケアガウン': 'マスク・エプロン', '掃除用洗剤': 'トイレ・浴室用洗剤', '紙おむつ': '紙おむつ・尿とりパッド',
    '食品(介護用・一般・飲み物)等': '食品・栄養補助・とろみ', 'からだ拭き・おしぼり': 'おしりふき・ウェットタオル', '口腔ケア': '口腔ケア', 'トイレ消臭剤・処理袋': '日用品・その他', '文房具類': '日用品・その他'};
  function appCat(f, name, amt) {
    const nm = nz(name);
    if (!nm || /^※/.test(nm) || (!amt && !f.c1 && !f.c2 && !f.c3)) return {cat: 'メモ行（商品ではない）', cons: false};
    if (f.c3 === '特殊コード' || /^(送料|運賃|配送料)/.test(nm)) return {cat: /送料|運賃|配送/.test(nm) ? '送料' : /工賃|取付|設置/.test(nm) ? '工賃' : 'サービス・作業費（商品ではない）', cons: false};
    if (/リースマット/.test(f.c2) || /マット.*(レンタル|リース)|モップ.*(レンタル|リース)/.test(nm)) return {cat: 'マット・モップ等の定期交換（リース・レンタル）', cons: false};
    if (f.naiyo === '住宅改修' || f.kam === '住宅改造' || /^住宅関連/.test(f.c1) || f.c2 === '住宅改修部材') return {cat: '住宅改修（部材・工事）', cons: false};
    if (/ユニフォーム/.test(f.c2)) return {cat: 'ユニフォーム（消耗品ではない）', cons: false};
    if (/^消耗品/.test(f.c3) || f.c2 === '紙おむつ' || APPCAT[f.c2] && !f.c3) return {cat: APPCAT[f.c2] || (/看護|医療/.test(f.c1 + f.c2) ? '医療・看護用品' : '日用品・その他'), cons: true};
    if (/車いす|歩行|つえ|杖/.test(f.c1)) return {cat: '備品・部品（車いす・歩行器など）', cons: false};
    if (/入浴|トイレ/.test(f.c1)) return {cat: '備品・単発商品（入浴・トイレ用具など）', cons: false};
    if (/寝台|体位|リフト|排泄/.test(f.c1)) return {cat: '備品・単発商品（ベッド・機器など）', cons: false};
    if (/健康|認知症|看護|日常生活|その他/.test(f.c1)) return {cat: '備品・単発商品（機器・器具）', cons: false};
    if (/衣類|食事/.test(f.c1)) return {cat: '単発商品（衣類・介護用品・食器など）', cons: false};
    return {cat: '未分類', cons: false};
  }
  T.appCat = appCat;
  /* 辞書にない商品：名前から分類を推しはかる */
  function kwGuess(name) {
    const n = nz(name), g = (c1, c2, c3, kam) => ({c1, c2, c3: c3 || '', kam: kam || '', code: '', jk: 0, guess: true});
    if (/おむつ|オムツ|尿とり|パッド|リハビリパンツ|テープ止|フラットタイプ/.test(n)) return g('トイレ関連', '紙おむつ', '消耗品');
    if (/手袋|グローブ/.test(n)) return g('看護・介護', '手袋・キャップ', '消耗品');
    if (/トイレットペーパー|トイレットティ|ティッシュ|ティシュー/.test(n)) return g('トイレ関連', 'トイレットペーパー', '消耗品');
    if (/ペーパータオル|キッチンペーパー|ハンドタオル/.test(n)) return g('トイレ関連', 'ペーパータオル', '消耗品');
    if (/ゴミ袋|ごみ袋|ポリ袋|ポリバッグ/.test(n)) return g('その他', 'ポリ袋(ゴミ袋)', '消耗品');
    if (/おしり|ウェット|清拭|からだ拭き|おしぼり/.test(n)) return g('トイレ関連', 'おしり拭き', '消耗品');
    if (/ハンドソープ|消毒|アルコール|除菌|消臭/.test(n)) return g('消臭・消毒・除菌', '消臭・消毒・除菌', '消耗品');
    if (/食器|台所|キッチン|ジョイ|キュキュット/.test(n) && /洗剤|ブリーチ|漂白/.test(n)) return g('洗剤', '台所用洗剤', '消耗品');
    if (/トイレ|浴室|バス|マジックリン|洗浄剤/.test(n) && /洗剤|洗浄/.test(n)) return g('洗剤', '掃除用洗剤', '消耗品');
    if (/洗剤|柔軟|ソフター|ブリーチ|漂白|ハイター/.test(n)) return g('洗剤', '衣類用洗剤', '消耗品');
    if (/シャンプー|ボディソープ|ボディーソープ|リンス|保湿/.test(n)) return g('入浴関連', 'シャンプー・ボディーソープ・保湿剤', '消耗品');
    if (/マスク|エプロン|ガウン/.test(n)) return g('看護・介護', 'マスク', '消耗品');
    if (/とろみ|トロミ|ゼリー|栄養|ムース|飲料/.test(n)) return g('食事関連', '食品(介護用・一般・飲み物)等', '消耗品(期限有)');
    if (/口腔|歯ブラシ|スポンジブラシ/.test(n)) return g('食事関連', '口腔ケア', '消耗品');
    if (/^(送料|運賃|配送料)/.test(n)) return g('その他', 'その他', '特殊コード');
    if (/住宅改修|工賃|工事|施工|取付/.test(n)) return g('住宅関連', '住宅改修部材', '', '住宅改造');
    if (/手すり|手摺|段差|踏台|ベースプレート/.test(n)) return g('住宅関連', '住宅改修部材');
    if (/ポータブルトイレ|シャワーチェア|シャワーベンチ|浴槽台|入浴台|バスボード|浴槽手すり|すのこ/.test(n)) return g('入浴関連', 'シャワーチェア', '特定福祉用具');
    if (/車いす|車椅子|歩行器|杖|ステッキ|シルバーカー/.test(n)) return g('車いす', '介助式車いす');
    return g('', '', '');
  }
  const CUSTP = /株式会社|有限会社|\(株\)|\(有\)|㈱|㈲|医療法人|社会福祉法人|合同会社|社団|財団|NPO|生協|組合|会社/;
  const FACP = /ホーム|病院|クリニック|医院|センター|苑|園|荘|ハウス|施設|デイ|サービス|グループ|ケア|館|寮|の家|ステーション|事業所|学校|保育/;
  const guessHb = cname => { const n = nz(cname); return FACP.test(n) ? '施設・病院(法人)' : CUSTP.test(n) ? '一般法人' : '一般個人'; };

  /* ---------- 4) 組み立て ---------- */
  const TM = (r, c) => { const o = {}; c.forEach((k, i) => { o[k] = r[i]; }); return o; };
  const pkOf = (name, model) => nz(name) + '|' + nz(model);
  function dicts(P) {
    const tmps = (P.report || []).filter(x => x.tmp && x.tmp.rows).sort((a, b) => a.tmp.to < b.tmp.to ? -1 : 1);
    const prod = new Map(), cust = new Map(), slip = new Map(), all = [];
    tmps.forEach(x => x.tmp.rows.forEach(r => { const t = TM(r, x.tmp.cols); all.push(t);
      t.f = {naiyo: nz(t.naiyo), hoho: nz(t.hoho), hb: nz(t.hb), c1: nz(t.c1), c2: nz(t.c2), c3: nz(t.c3), kam: nz(t.kam), kg: nz(t.kg), hin: nz(t.hin)};
      t.pk = pkOf(t.name, t.model);
      let p = prod.get(t.pk); if (!p) prod.set(t.pk, p = {c1: t.f.c1, c2: t.f.c2, c3: t.f.c3, kam: t.f.kam, code: t.code, n: 0, jkN: 0, hinN: 0});
      p.n++; if (t.f.naiyo === '住宅改修') p.jkN++; if (t.f.hin) p.hinN++; p.jk = p.jkN / p.n;
      if (t.cust) { const hb = /^(福祉用具購入|住宅改修個人|紙おむつ給付)/.test(t.f.hb) ? '' : t.f.hb, c = cust.get(t.cust) || {}; if (hb) c.hb = hb; if (t.f.kg) c.kg = t.f.kg; c.o = t.o; cust.set(t.cust, c); }
      const k = t.o + '|' + t.slip; (slip.get(k) || slip.set(k, []).get(k)).push(t);
    }));
    return {prod, cust, slip, all, tmps};
  }
  function featOfCsv(r, D, home, jkSlip) {
    const pk = pkOf(r.name, r.model), tm = D.slip.get(home + '|' + r.slip), line = tm ? tm.find(x => x.pk === pk) : null;
    const pd = line ? Object.assign({}, line.f, {code: line.code, jk: 0}) : D.prod.get(pk) || kwGuess(r.name);
    if (line) return {f: line.f, code: line.code, src: 'slip'};
    const base = tm && tm[0], cu = D.cust.get(r.cust);
    let f;
    if (base) f = {naiyo: base.f.naiyo, hoho: base.f.hoho, hb: base.f.hb, kg: base.f.kg, hin: ''};
    else {
      let hb = cu && cu.hb || guessHb(r.cname); const kg = cu && cu.kg || '';
      const naiyo = jkSlip && jkSlip.has(r.slip) ? '住宅改修' : '販売';
      /* 介護保険：お客様の負担が1〜3割。住宅改修は償還払い（いったん全額）もあるので、介護度が分かっている個人のお客様も保険とみる */
      const ins = (r.burden > 0 && r.total > 0 && r.burden < r.total * 0.45) || (naiyo === '住宅改修' && /要/.test(kg) && !/法人/.test(hb));
      const goods = !/^消耗品|特殊コード/.test(pd.c3) && pd.c2 !== '紙おむつ' && r.amt !== 0;
      if (ins && naiyo === '住宅改修') hb = `住宅改修個人保険(${kg})`; else if (ins && (/^特定福祉用具/.test(pd.c3) || goods)) hb = `福祉用具購入保険(${kg})`;
      f = {naiyo, hoho: ins ? '介護保険' : '一般販売', hb, kg, hin: ''};
    }
    return {f: Object.assign(f, {c1: pd.c1 || '', c2: pd.c2 || '', c3: pd.c3 || '', kam: pd.kam || ''}), code: pd.code || '', src: base ? 'slipHead' : pd.guess ? 'guess' : 'dict'};
  }
  /* 担当の名前から営業所（売上照会の担当が TMP販売 でいちばん多く出る営業所） */
  function homeOf(rows, D, opt) {
    const cnt = {}, nm = new Map(); D.all.forEach(t => { nm.set(nz(t.tn), t.o); });
    rows.forEach(r => { const o = nm.get(nz(r.tanto)); if (o) cnt[o] = (cnt[o] || 0) + 1; });
    const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
    return best ? best[0] : (opt.office || '行橋');
  }
  const KUBUN = ['①住宅改修', '②特定福祉用具', '③一般福祉用具', '④紙おむつ', '⑤消耗品'];
  const EXCAT = c2 => /ポータブルトイレ|便座/.test(c2) ? '腰掛便座・ポータブルトイレ' : /シャワー/.test(c2) ? 'シャワーチェア・入浴用いす' : /浴槽台/.test(c2) ? '浴槽台' : /スロープ/.test(c2) ? 'スロープ' : /杖|つえ/.test(c2) ? '杖' : /浴槽手すり/.test(c2) ? '浴槽手すり' : /入浴|すのこ|バスボード/.test(c2) ? '入浴補助用具' : 'その他';
  const CARES = ['要介護1', '要介護2', '要介護3', '要介護4', '要介護5', '要支援1', '要支援2', 'その他', '介護保険外（個人）', '法人', '給付（障害者など）'];
  const careIdx = (f, ins) => { if (!ins) { const w = whoOf(f); return CARES.indexOf(w === '給付' ? '給付（障害者など）' : w === '法人' ? '法人' : '介護保険外（個人）'); }
    const m = /\((要[^)]*)\)/.exec(f.hb), kg = (m ? m[1] : f.kg).replace(/[１-５]/g, c => '１２３４５'.indexOf(c) + 1); const i = CARES.indexOf(kg); return i < 0 ? 7 : i; };
  const idx = arr => { const m = new Map(); return {get: k => { let i = m.get(k); if (i == null) { i = arr.length; arr.push(k); m.set(k, i); } return i; }}; };

  T.builders.push(function (P, opt, out) {
    const SP = P.sales, D = dicts(P);
    if (!SP && !D.all.length) return;
    const DA = out.DATA || (out.DATA = (G.__SKEL ? G.__SKEL('DATA') : {}));
    /* 明細の行をそろえる：売上照会（あれば）＋ 売上照会より新しい TMP販売 の行（同じ営業所） */
    const csv = SP ? SP.rows.map(r => TM(r, SP.cols)) : [];
    const home = csv.length ? homeOf(csv, D, opt) : (opt.office || '行橋');
    const L = [];
    /* 住宅改修の伝票：商品名に「住宅改修」、単位「式」で介護保険（負担1〜3割）、または辞書で住宅改修の商品 → 伝票ごと住宅改修 */
    const jkSlip = new Set(); csv.forEach(r => { const pd = D.prod.get(pkOf(r.name, r.model)), ins = r.burden > 0 && r.total > 0 && r.burden < r.total * 0.45;
      const cu = D.cust.get(r.cust), corp = /法人/.test(cu && cu.hb || guessHb(r.cname));
      if (/住宅改修/.test(nz(r.name)) || (pd && pd.jk > 0.5 && !corp) || (nz(r.unit) === '式' && ins && !(pd && /^特定福祉用具/.test(pd.c3)))) jkSlip.add(r.slip); });
    csv.forEach(r => { const x = featOfCsv(r, D, home, jkSlip); L.push({slip: r.slip, d: r.d, cust: r.cust, cname: r.cname, tanto: r.tanto, name: r.name, model: r.model, maker: r.maker || r.supName, unit: S(r.unit).normalize('NFKC'), qty: r.qty, price: r.price, cost: r.cost, amt: r.amt, gp: r.gp, sup: r.supName, f: x.f, code: x.code, src: x.src}); });
    const csvTo = SP ? SP.to : '', seen = new Set(csv.map(r => r.slip));
    D.all.filter(t => t.o === home && t.d > csvTo && !seen.has(t.slip)).forEach(t => L.push({slip: t.slip, d: t.d, cust: t.cust, cname: t.cname, tanto: t.tn, name: t.name, model: t.model, maker: t.supName, unit: S(t.unit).normalize('NFKC'), qty: t.qty, price: t.price, cost: t.cost, amt: t.amt, gp: t.gp, sup: t.supName, f: t.f, code: t.code, src: 'tmp'}));
    if (!L.length) return;
    L.forEach(x => { const c = kbClass(x.f); x.k = c[0]; x.mid = c[1]; x.sm = c[2]; const a = appCat(x.f, x.name, x.amt); x.cat = a.cat; x.cons = a.cons; x.t = lastName(x.tanto) || '（なし）'; x.dn = dnum(x.d); });
    const made = L.reduce((m, x) => x.d > m ? x.d : m, '');
    const d0 = `${+fyStart(made).slice(0, 4) - 3}/04/01`, cutD = `${+made.slice(0, 4) - 3}${made.slice(4)}`, n0 = dnum(d0), cutN = dnum(cutD);
    const W = L.filter(x => x.d >= d0);
    /* 担当の並び（売上の多い順） */
    const tAmt = {}; W.forEach(x => { tAmt[x.t] = (tAmt[x.t] || 0) + x.amt; });
    const tantos = Object.keys(tAmt).sort((a, b) => tAmt[b] - tAmt[a]), ti = t => tantos.indexOf(t);
    /* お客様の種類：TMP販売の販売分類 → なければ名前から */
    const custType = new Map(); W.forEach(x => { if (custType.has(x.cust)) return; const c = D.cust.get(x.cust); custType.set(x.cust, c && c.hb || guessHb(x.cname)); });
    /* ---- 施設（消耗品を買っている法人・施設のお客様） ---- */
    const fc = new Map();
    W.forEach(x => { const ty = custType.get(x.cust) || ''; if (!x.cons || x.dn < cutN || /個人$|給付/.test(ty) && !/施設/.test(ty)) return; const o = fc.get(x.cust) || {cust: x.cust, name: x.cname, amt: 0, ts: {}}; o.amt += x.amt; o.ts[x.t] = (o.ts[x.t] || 0) + x.amt; fc.set(x.cust, o); });
    const facL = [...fc.values()].filter(o => o.amt > 0).sort((a, b) => b.amt - a.amt), facI = new Map(facL.map((o, i) => [o.cust, i]));
    const SPRODS = [], spI = new Map(), MONTHS = [];
    for (let y = +d0.slice(0, 4), m = 4; `${y}/${pad(m)}` <= made.slice(0, 7); m++) { if (m > 12) { m = 1; y++; } MONTHS.push(`${y}/${pad(m)}`); }
    const mi = new Map(MONTHS.map((m, i) => [m, i]));
    const sp = x => { const k = (x.code || nz(x.name)) + '|' + nz(x.unit) + '|' + nz(x.model); let i = spI.get(k); if (i == null) { i = SPRODS.length; spI.set(k, i); SPRODS.push([x.code || '', x.name, x.model, x.unit, x.cons ? x.cat : '対象外：' + x.cat, x.cons ? 1 : 0, x.maker || '']); } return i; };
    const sLines = [], agg = new Map(), items = facL.map(() => new Map());
    W.forEach(x => { const fi = facI.get(x.cust); if (fi == null) return; const p = sp(x), t = ti(x.t), m = mi.get(x.d.slice(0, 7));
      sLines.push([fi, x.dn - n0, p, t, x.qty, x.price, x.cost, x.amt, x.gp, +x.slip || x.slip]);
      const k = fi + '|' + m + '|' + p + '|' + t, a = agg.get(k) || [fi, m, p, t, 0, 0, 0, 0]; a[4] += x.qty; a[5] += x.amt; a[6] += x.gp; a[7]++; agg.set(k, a);
      const it = items[fi].get(p) || {p, x, n: 0, qty: 0, nall: 0, first: x.d, last: x.d, lastX: x}; it.nall++; if (x.dn >= cutN) { it.n++; it.qty += x.qty; } if (x.d < it.first) it.first = x.d; if (x.d >= it.last) { it.last = x.d; it.lastX = x; } items[fi].set(p, it); });
    DA.made = made; DA.cutoff = cutD;
    DA.sales = {months: MONTHS, tantos, prods: SPRODS, cols: ['施設', '月', '商品', '担当', '数量', '金額', '粗利', '行数'], rows: [...agg.values()], lines: sLines,
      lcols: ['施設', `日（${d0}からの日数）`, '商品', '担当', '数量', '販売単価', '仕切り（仕入単価）', '金額', '粗利', '伝票番号'], d0};
    DA.facs = facL.map((o, fi) => { const t = Object.entries(o.ts).sort((a, b) => b[1] - a[1])[0][0];
      const its = [...items[fi].values()].sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : -1)).map((it, k) => { const x = it.lastX, pr = SPRODS[it.p], ok = !!pr[5];
        const st = ok && it.n > 0 ? '掲載' : '除外', why = !ok ? pr[4].replace(/^対象外：/, '') : it.n > 0 ? '' : `直近3年間に発注なし（最終 ${it.last}）`;
        return {id: (pr[0] || nz(pr[1])) + '|' + pr[3] + '|' + pr[2], st, why, cat: ok ? pr[4] : '', name: pr[1], spec: pr[2], per: null, case: /ケース/.test(pr[3]), unit: pr[3], price: x.price, cost: x.cost, n: it.n, qty: it.qty, nall: it.nall, last: it.last, first: it.first, codes: pr[0] || '', ok, acc: '', fp: ok ? [10, 10] : null, fs: ok ? [10, 10] : null, fq: ok ? [10, 10] : null, p: [it.p]}; });
      return {key: o.name, name: o.name, addr: '', tel: '', rep: '営業担当：' + t, lot: [], note: '', acc: o.cust, items: its, fi: {name: [11.5, 11.5], addr: [9.5, 9.5], tel: [9.5, 9.5]}, tanto: t}; });
    /* ---- 売上明細のすべて（区分つき） ---- */
    const labels = [], li = idx(labels), KP = [], kpI = new Map(), custs = [], ci = idx(custs);
    const kp = x => { const k = nz(x.name) + '|' + nz(x.model) + '|' + nz(x.unit); let i = kpI.get(k); if (i == null) { i = KP.length; kpI.set(k, i); KP.push([x.name, x.model, x.maker || '', x.unit]); } return i; };
    DA.kb = {d0, kubun: KUBUN.slice(), labels, tantos, prods: KP, cols: ['day', 'kubun', 'mid', 'small', 'cat', 'tanto', 'cust', 'amt', 'gp', 'qty', 'slip', 'prod', 'fac', 'reg'],
      rows: W.map(x => [x.dn - n0, x.k, li.get(x.mid), li.get(x.sm), li.get(x.cat), ti(x.t), ci.get(x.cust), x.amt, x.gp, x.qty, +x.slip || 0, kp(x), facI.has(x.cust) ? facI.get(x.cust) : -1, x.dn - n0]),
      note: '売上照会の明細のすべて。区分は報告書の販売明細（TMP販売）の分類から、会社の集計表（販売区分・商品分類別 販売売上）と同じ決め方で付けています（TMP販売にない伝票は、商品・お客様・負担の割合から推しはかっています）。',
      src: {csv: SP ? SP.file || '' : '', tmp: D.tmps.map(x => x.file), lines: W.length, bySrc: W.reduce((o, x) => (o[x.src] = (o[x.src] || 0) + 1, o), {})}};
    /* ---- 住宅改修・特定福祉用具（介護保険） ---- */
    const EP = [], epI = new Map(), ep = (k, a, b, c, d) => { const key = k + '|' + a + '|' + b; let i = epI.get(key); if (i == null) { i = EP.length; epI.set(key, i); EP.push([k, a, b, c, d]); } return i; };
    const exRows = [];
    W.forEach(x => { if (x.k === 0) exRows.push([0, x.dn - n0, +x.slip || 0, ci.get(x.cust), ti(x.t), careIdx(x.f, insOf(x.f)), ep(0, x.sup || '（仕入先なし）', '', '', '住宅改修'), x.qty, x.amt, x.gp]);
      else if (x.k === 1 && x.mid === '介護保険') exRows.push([1, x.dn - n0, +x.slip || 0, ci.get(x.cust), ti(x.t), careIdx(x.f, true), ep(1, x.name, x.model, x.maker || '', EXCAT(x.f.c2)), x.qty, x.amt, x.gp]); });
    DA.ex = {d0, tantos, cares: CARES.slice(), prods: EP, cols: ['kind', 'day', 'slip', 'cust', 'tanto', 'care', 'prod', 'qty', 'amt', 'gp'], rows: exRows,
      note: '住宅改修＝販売内容「住宅改修」。特定福祉用具＝販売分類「福祉用具購入保険（介護保険）」。住宅改修は仕入先〔工務店〕で集計。'};
    /* ---- 施設別 月別売上（消耗品・紙おむつ） ---- */
    const lastFull = (() => { const y = +made.slice(0, 4), m = +made.slice(5, 7), end = new Date(Date.UTC(y, m, 0)).getUTCDate(); return +made.slice(8) >= end ? made.slice(0, 7) : (m === 1 ? `${y - 1}/12` : `${y}/${pad(m - 1)}`); })();
    const fy = fyOf(+lastFull.slice(0, 4), +lastFull.slice(5)), FM = Array.from({length: 12}, (_, i) => { const m = 4 + i; return m > 12 ? `${fy + 1}/${pad(m - 12)}` : `${fy}/${pad(m)}`; });
    const upto = FM.indexOf(lastFull), pS = `${fy - 1}/04`, pE = `${fy}/03`;
    const zero = () => ({prev: 0, m: Array(12).fill(0)}), KN = {3: '紙おむつ', 4: '消耗品'}, rowsM = new Map(), sub = {}, tot = {'消耗品': zero(), '紙おむつ': zero(), '合計': zero()};
    W.forEach(x => { const kind = KN[x.k]; if (!kind) return; const ym = x.d.slice(0, 7); let i = FM.indexOf(ym); const prev = ym >= pS && ym <= pE; if (i > upto) i = -1; if (i < 0 && !prev) return;
      const key = x.cust + '|' + kind; const r = rowsM.get(key) || Object.assign(zero(), {code: +x.cust || x.cust, name: x.cname, kind, ts: {}}); rowsM.set(key, r);
      const s = sub[x.t] = sub[x.t] || {'消耗品': zero(), '紙おむつ': zero(), '合計': zero()};
      [r, s[kind], s['合計'], tot[kind], tot['合計']].forEach(o => { if (prev) o.prev += x.amt; else o.m[i] += x.amt; }); if (!prev) r.ts[x.t] = (r.ts[x.t] || 0) + x.amt; else r.ts[x.t] = (r.ts[x.t] || 0) + x.amt * 1e-6; });
    const fin = (o, nul) => { o.prevAvg = Math.round(o.prev / 12); o.cum = o.m.slice(0, upto + 1).reduce((a, b) => a + b, 0); o.avg = upto >= 0 ? Math.round(o.cum / (upto + 1)) : 0; if (nul) o.m = o.m.map((v, i) => i > upto ? null : v); return o; };
    const facM = [...rowsM.values()].map(r => { fin(r, true); r.t = Object.entries(r.ts).sort((a, b) => b[1] - a[1])[0][0]; delete r.ts; return r; }).filter(r => r.prev || r.cum).sort((a, b) => b.cum - a.cum || b.prev - a.prev);
    facM.forEach((r, i) => { r.no = i + 1; });
    Object.values(sub).forEach(s => Object.values(s).forEach(o => fin(o))); Object.values(tot).forEach(o => fin(o));
    DA.rep = DA.rep || {office: home + '営業所', hanbai: null, monthly: null};
    DA.rep.office = DA.rep.office || home + '営業所';
    DA.rep.monthly = {title: `${fy}年度 施設別 月別売上（消耗品・紙おむつ）`, fy: `${fy}年度`, fyPrev: `${fy - 1}年度`, months: FM, upto, note: `売上照会の明細から（${lastFull} まで）。金額は円（税抜）。`, fac: facM, sub, total: tot};
    out.__salesInfo = {home, made, lines: W.length, facs: facL.length, bySrc: DA.kb.src.bySrc};
  });

  /* ---------- 5) 担当別の販売（全営業所・TMP販売の月） ---------- */
  T.builders.push(function (P, opt, out) {
    const D = dicts(P); if (!D.all.length) return;
    const byM = {}; D.all.forEach(t => { const ym = t.d.slice(0, 7).replace('/', '-'); (byM[ym] = byM[ym] || []).push(t); });
    const months = Object.keys(byM).sort(), part = {};
    months.forEach(ym => { const mx = byM[ym].reduce((m, t) => t.d > m ? t.d : m, ''), y = +ym.slice(0, 4), m = +ym.slice(5), end = new Date(Date.UTC(y, m, 0)).getUTCDate(); if (+mx.slice(8) < end) part[ym] = `${m}/${+mx.slice(8)}時点`; });
    const add = (a, i, v) => { a[i] = (a[i] || 0) + v; };
    const mObj = () => ({k: {}, facS: new Set(), custS: new Set(), fs: [0, 0], cs: [0, 0], tot: [0, 0], shohin: 0, slips: {}});
    const staff = {}, office = {};
    D.all.forEach(t => { const ym = t.d.slice(0, 7).replace('/', '-'), c = kbClass(t.f), kn = KUBUN[c[0]], corp = /法人/.test(t.f.hb) && !/個人/.test(t.f.hb);
      const s = staff[t.tc] = staff[t.tc] || {name: t.tn, office: t.o, m: {}, _t: {}, _s: {}, _f: {}, _fi: {}, _kf: {}, cat: {}};
      const o = office[t.o] = office[t.o] || {m: {}, staff: new Set()}; o.staff.add(t.tc);
      [s.m[ym] = s.m[ym] || mObj(), o.m[ym] = o.m[ym] || mObj()].forEach(m => { const k = m.k[kn] = m.k[kn] || [0, 0, 0, 0]; k[1] += t.qty; k[2] += t.amt; k[3] += t.gp; (m.slips[kn] = m.slips[kn] || {})[t.slip] = ((m.slips[kn] || {})[t.slip] || 0) + t.amt;
        add(m.tot, 0, t.amt); add(m.tot, 1, t.gp); if (c[0] > 0) m.shohin += t.amt; if (corp) { add(m.fs, 0, t.amt); add(m.fs, 1, t.gp); if (t.amt > 0) m.facS.add(t.cust); } else { add(m.cs, 0, t.amt); add(m.cs, 1, t.gp); if (t.amt > 0) m.custS.add(t.cust); } });
      const c1 = t.c1 || '（なし）'; s.cat[c1] = s.cat[c1] || [0, 0]; s.cat[c1][0] += t.amt; s.cat[c1][1] += t.gp;
      if (c[0] === 1) { const k = t.name + '|' + t.model, x = s._t[k] = s._t[k] || [t.name, t.model, 0, 0, 0, 0]; x[2] += t.qty; x[3] += t.amt; x[4] += t.gp; x[5]++; }
      if (c[0] >= 3) { const k = t.name + '|' + t.model, x = s._s[k] = s._s[k] || [t.name, t.model, KUBUN[c[0]], 0, 0, 0]; x[3] += t.qty; x[4] += t.amt; x[5] += t.gp; }
      if (corp) { const x = s._f[t.cname] = s._f[t.cname] || [t.cname, 0, 0, new Set(), new Set(), '']; x[1] += t.amt; x[2] += t.gp; x[3].add(t.slip); x[4].add(t.pk); if (t.d > x[5]) x[5] = t.d; const fi = s._fi[t.cname] = s._fi[t.cname] || {}; const y = fi[t.name] = fi[t.name] || [t.name, 0, 0]; y[1] += t.qty; y[2] += t.amt; }
      else if (t.facName) { const x = s._kf[t.facName] = s._kf[t.facName] || [t.facName, 0, 0, new Set(), new Set()]; x[1] += t.amt; x[2] += t.gp; x[3].add(t.cust); x[4].add(t.slip); } });
    const finM = m => { const k = {}; for (const kn of KUBUN) if (m.k[kn]) { const v = m.k[kn]; v[0] = Object.values(m.slips[kn]).filter(a => a > 0).length; k[kn] = v; } return {k, fac: m.facS.size, cust: m.custS.size, fs: m.fs, cs: m.cs, tot: m.tot, shohin: m.shohin}; };
    const top = (o, f, n) => Object.values(o).sort((a, b) => f(b) - f(a)).slice(0, n);
    for (const code in staff) { const s = staff[code];
      for (const ym in s.m) s.m[ym] = finM(s.m[ym]);
      s.toku = top(s._t, x => x[3], 30); s.shohin = top(s._s, x => x[4], 30);
      const fl = Object.values(s._f).filter(x => x[1] > 0); s.facN = fl.length;
      s.facs = fl.sort((a, b) => b[1] - a[1]).slice(0, 30).map(x => [x[0], x[1], x[2], x[3].size, x[4].size, x[5].replace(/\//g, '-')]);
      s.facItems = {}; s.facs.slice(0, 10).forEach(f => { s.facItems[f[0]] = top(s._fi[f[0]], x => x[2], 10); });
      s.kfac = Object.values(s._kf).sort((a, b) => b[1] - a[1]).slice(0, 15).map(x => [x[0], x[1], x[2], x[3].size, x[4].size]);
      ['_t', '_s', '_f', '_fi', '_kf'].forEach(k => delete s[k]); }
    for (const o in office) { for (const ym in office[o].m) office[o].m[ym] = finM(office[o].m[ym]); office[o].staff = [...office[o].staff]; }
    const made = D.all.reduce((m, t) => t.d > m ? t.d : m, '').replace(/\//g, '-');
    out['APP.staffSales'] = {src: '売上状況報告書の販売明細（TMP販売）' + D.tmps.map(x => x.file).join('・'), made, months, part, kubun: KUBUN.slice(),
      doc: {'m.k': '区分ごとの [件数(プラスの伝票の数), 数量, 売上(税抜), 粗利]', 'm.tot': '販売合計 [売上, 粗利]（①〜⑤）', 'm.shohin': '商品販売＝②〜⑤の売上', 'm.fac': '売った施設（法人の口座）の数', 'm.cust': '個人のお客様の人数', 'm.fs': '法人の口座への [売上, 粗利]', 'm.cs': '個人への [売上, 粗利]'},
      staff, office, chk: {rows: D.all.length, skipped: {}}};
  });
})(typeof window !== 'undefined' ? window : globalThis);
