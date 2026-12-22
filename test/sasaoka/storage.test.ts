import assert from 'node:assert/strict';
import test from 'node:test';
import {DEFAULT_LABOR, DEFAULT_PLACES, DEFAULT_STAFF, LABOR_REV, OFFICES, OLD_DEFAULT_PLACES, settingsForOffice} from '../../src/sasaoka/defaults.ts';
import {NO_SHINSEI} from '../../src/sasaoka/estimateForms.ts';
import {askPersist, cleanJobs, cleanKits, cleanLabor, cleanList, cleanMaterials, cleanSettings, withPortalOffice} from '../../src/sasaoka/storage.ts';
import {staffFull, staffShort, tesuri} from '../../src/sasaoka/util.ts';

test('営業所を選ぶと所長名も入る', () => {
  const s = settingsForOffice(cleanSettings(undefined), '行橋営業所');
  assert.equal(s.manager, '久保 匠史');
  assert.equal(s.tel, '0930-26-9640');
  assert.equal(settingsForOffice(s, '小倉営業所').manager, '森口 賢一');
  assert.ok(OFFICES.every((o) => o.manager), '所長名のない営業所がある');
});

test('所長名を入れる前に保存した設定は、保存してある営業所の所長名になる', () => {
  assert.equal(cleanSettings({officeName: '小倉営業所'}).manager, '森口 賢一');
  assert.equal(cleanSettings({officeName: '（一覧にない営業所）'}).manager, '');
  // 自分で消した・書き換えた所長名はそのまま
  assert.equal(cleanSettings({officeName: '行橋営業所', manager: ''}).manager, '');
  assert.equal(cleanSettings({officeName: '行橋営業所', manager: '久保匠史'}).manager, '久保匠史');
});

test('担当者の候補：最初は5人のフルネーム、保存したものは空・重複を除いて使う', () => {
  assert.deepEqual(DEFAULT_STAFF, ['久保 匠史', '土居 翔太', '宮村 茉莉花', '信田 裕太', '藤田 知美']);
  assert.deepEqual(cleanSettings({}).staffList, DEFAULT_STAFF);
  assert.deepEqual(cleanSettings({staffList: [' 久保 ', '', '土居', '久保', 3], rev: 4}).staffList, ['久保', '土居', '3']);
  assert.deepEqual(cleanSettings({staffList: []}).staffList, []);
  // 版4より前に保存した名字だけの候補はフルネームに（見積書に出す）。候補に足した人はそのまま
  assert.deepEqual(cleanSettings({staffList: ['久保', '土居', '宮村', '信田', '藤田', '山本'], rev: 2}).staffList, [...DEFAULT_STAFF, '山本']);
  // 版3（久保・土居だけフルネームにした版）で保存した候補も、残りの3人をフルネームに
  assert.deepEqual(cleanSettings({staffList: ['久保 匠史', '土居 翔太', '宮村', '信田', '藤田'], rev: 3}).staffList, DEFAULT_STAFF);
  // 見積書はフルネーム、請求書・一覧は名字
  assert.equal(staffFull('土居', DEFAULT_STAFF), '土居 翔太'); // 名字だけで入っている前の様邸
  assert.equal(staffFull('土居 翔太', DEFAULT_STAFF), '土居 翔太');
  assert.equal(staffFull('宮村', DEFAULT_STAFF), '宮村 茉莉花');
  assert.equal(staffFull('山本', DEFAULT_STAFF), '山本'); // 候補にない人はそのまま
  assert.equal(staffShort('土居 翔太'), '土居');
  assert.equal(staffShort('土居　翔太'), '土居');
  assert.equal(staffShort(''), '');
  assert.deepEqual(cleanList(['玄関', '玄関', ' ', 'トイレ']), ['玄関', 'トイレ']);
});

test('様邸の担当：前のバックアップ（担当なし）も読める', () => {
  const [a, b] = cleanJobs([{customer: '山田', staff: '土居'}, {customer: '佐藤'}]);
  assert.equal(a.staff, '土居');
  assert.equal(b.staff, '');
});

test('請求書の消費税：前の版の設定（様邸ごと）は「すべての様邸の合計に最後にかける」に直す', () => {
  assert.equal(cleanSettings({invoiceTaxMode: 'perJob'}).invoiceTaxMode, 'monthly');
  assert.equal(cleanSettings({}).totalTaxRounding, 'floor');
  // 新しい版で保存した設定は、選んだまま
  assert.equal(cleanSettings({invoiceTaxMode: 'perJob', rev: 2}).invoiceTaxMode, 'perJob');
  assert.equal(cleanSettings({rev: 1}).rev, 7);
});

test('見積の設定：最初は定価×0.8・諸経費10%・施工費1時間2,500円・書式は苅田町・行橋市・みやこ町用', () => {
  const s = cleanSettings({});
  assert.deepEqual([s.estimateRate, s.estimateOverheadRate, s.estimateHourRate, s.estimateForm], [0.8, 0.1, 2500, 'yukuhashi']);
  assert.equal(cleanSettings({estimateRate: '0.75'}).estimateRate, 0.75);
  assert.equal(cleanSettings({estimateForm: 'kouiki'}).estimateForm, 'kouiki');
  assert.equal(cleanSettings({estimateForm: 'x', estimateOverheadRate: -1}).estimateForm, 'yukuhashi');
  assert.equal(cleanSettings({estimateOverheadRate: -1}).estimateOverheadRate, 0);
});

test('見積書の項目：前のデータ（項目なし）も読める', () => {
  const [j] = cleanJobs([{customer: '山田', work: '前の工事内容', places: [{name: '玄関', rows: [{kind: 'material', excluded: true}, {kind: 'labor'}]}]}]);
  assert.deepEqual([j.insuredNo, j.form, j.overhead, j.overheadTarget], ['', '', null, null]);
  assert.deepEqual(cleanJobs([{overhead: 15911, overheadTarget: '2700'}]).map((x) => [x.overhead, x.overheadTarget]), [[15911, 2700]]);
  assert.deepEqual([j.places[0].kind, j.places[0].photo], [1, 0]);
  assert.deepEqual(j.places[0].rows.map((r) => r.excluded), [true, false]);
  const [k] = cleanJobs([{insuredNo: '0000366989', form: 'kouiki', places: [{kind: 3, photo: '2', work: '床材変更'}, {kind: 9, photo: -1}]}]);
  assert.deepEqual([k.insuredNo, k.form], ['0000366989', 'kouiki']);
  assert.deepEqual(k.places.map((p) => [p.kind, p.photo]), [
    [3, 2],
    [1, 0],
  ]);
  // 前の版の工事名称（work）は読まない（見積書の改修内容・工事名称は改修の種類から）
  assert.equal('work' in k.places[0], false);
  // 前の版の取り込みで「×1100mm×2000mm」がそのほかに入った手すりは、長さのつづきに戻す（改修の内容が2段になった。2026-10-28）
  const [tail] = cleanJobs([{places: [{kind: 1, dims: {l: '700'}, shinseiText: '×1100mm×2000mm'}, {kind: 1, dims: {l: '600'}, shinseiText: '　×600mm'}, {kind: 1, dims: {l: '600'}, shinseiText: 'ベースプレート'}, {kind: 2, dims: {w: '600'}, shinseiText: '×300mm'}]}]);
  assert.deepEqual(tail.places.map((p) => [p.dims, p.shinseiText]), [
    [{l: '700×1100×2000'}, undefined],
    [{l: '600×600'}, undefined],
    [{l: '600'}, 'ベースプレート'],
    [{w: '600'}, '×300mm'],
  ]);
  // 申請書の改修の内容を手で直した文は残す（空にしたものも、空のまま）。文字でなければ持たない
  const [w] = cleanJobs([{places: [{name: '玄関', shinseiLine: '玄関　手すりの取り付け　L=650mm'}, {name: 'トイレ', shinseiLine: ''}, {name: '浴室', shinseiLine: 3}, {name: '居室'}]}]);
  assert.deepEqual(
    w.places.map((p) => p.shinseiLine),
    ['玄関　手すりの取り付け　L=650mm', '', undefined, undefined],
  );
  assert.equal('shinseiLine' in w.places[3], false);
  // 写真の向き・大きさ：角度は 0〜360、大きさは 0.2〜1。そのまま（0°・1）や、こわれた値は持たない
  const [e] = cleanJobs([
    {
      places: [
        {name: '玄関', photoEdits: {before: {rot: 450, scale: 0.5}, after: {rot: 0, scale: 1}}},
        {name: 'トイレ', photoEdits: {after: {rot: -90, scale: 3}}},
        {name: '浴室', photoEdits: {before: 'x', after: {rot: 'a', scale: 'b'}}},
      ],
    },
  ]);
  assert.deepEqual(
    e.places.map((p) => p.photoEdits),
    [{before: {rot: 90, scale: 0.5}}, {after: {rot: 270, scale: 1}}, undefined],
  );
  // 写真への書き込み：そろえて読み（位置は 0〜1・四角形は左上→右下・色は大文字）、こわれたもの・文字のないテキストボックスは捨てる。どれもなければ持たない
  const [pm] = cleanJobs([
    {
      places: [
        {
          name: '玄関',
          photoMarks: {
            before: [
              {id: 'a', kind: 'line', x1: 0.1, y1: 0.9, x2: 1.4, y2: 0.2, line: 'ff0000', width: 2.25, dash: 'dash', end: true},
              {id: 'b', kind: 'rect', x1: 0.6, y1: 0.5, x2: 0.2, y2: 0.1, line: '', width: 1, dash: 'x', fill: '#ffff00', rot: 450},
              {id: 'c', kind: 'text', x1: 0, y1: 0, x2: 0.3, y2: 0.1, text: '  '},
              {id: 'd', kind: 'star', x1: 0, y1: 0, x2: 1, y2: 1},
            ],
            after: 'x',
          },
        },
        {name: 'トイレ', photoMarks: {before: []}},
      ],
    },
  ]);
  assert.deepEqual(pm.places[0].photoMarks, {
    before: [
      {id: 'a', kind: 'line', x1: 0.1, y1: 0.9, x2: 1, y2: 0.2, line: 'FF0000', width: 2.25, dash: 'dash', end: true, fill: '', size: 11, color: '000000'},
      {id: 'b', kind: 'rect', x1: 0.2, y1: 0.1, x2: 0.6, y2: 0.5, rot: 90, line: '', width: 1, dash: 'solid', fill: 'FFFF00', size: 11, color: '000000'},
    ],
  });
  assert.equal('photoMarks' in pm.places[1], false);
  // 申請書の項目：前のデータ（項目なし）は空。丸で囲む項目は選べる値のほかは空にする。前の版の丸（shinseiMarks）も読む
  assert.deepEqual(j.shinsei, NO_SHINSEI);
  const [m] = cleanJobs([{shinseiMarks: {gender: '女', era: '平成', care: '要介護2', renovated: 1}}]);
  assert.deepEqual(m.shinsei, {...NO_SHINSEI, gender: '女', care: '要介護2'});
  const [n] = cleanJobs([{shinsei: {kana: 'ヤマダ', birthY: 23, phone: '0930-00-0000', start: '2026-11-05', end: 'x', cost: '198000', gender: '男'}, places: [{name: '玄関', shinseiText: ' 木製手すり '}, {name: 'トイレ', shinseiText: ''}]}]);
  assert.deepEqual(n.shinsei, {...NO_SHINSEI, kana: 'ヤマダ', birthY: '23', phone: '0930-00-0000', start: '2026-11-05', cost: 198000, gender: '男'});
  assert.deepEqual(n.places.map((p) => p.shinseiText), [' 木製手すり ', undefined]); // 申請書に書く文は空なら持たない
  // 生活保護（負担割合の横のチェック）は true のときだけ残す
  assert.equal(cleanJobs([{shinsei: {welfare: true}}])[0].shinsei?.welfare, true);
  assert.ok(!('welfare' in (cleanJobs([{shinsei: {welfare: 'yes'}}])[0].shinsei ?? {})));
});

test('前のデータの行・部材にも、定価・長さ・見積の単価が入る', () => {
  const [j] = cleanJobs([{customer: '山田', places: [{name: '玄関', rows: [{kind: 'material', name: '手すり', price: 3000, qty: 1}]}]}]);
  const r = j.places[0].rows[0];
  assert.deepEqual([r.listPrice, r.lengthCm, r.pieceLengthM, r.estPrice, r.unit], [0, 0, 0, null, '']);
  // 1本の長さを入れる前の行・部材は、商品名から入れる（手間の行には入れない）
  const [j2] = cleanJobs([{places: [{rows: [{kind: 'material', name: '木製手すり 35φ 4m'}, {kind: 'labor', name: '補強板 2m以下'}]}]}]);
  assert.deepEqual(j2.places[0].rows.map((x) => x.pieceLengthM), [4, 0]);
  assert.deepEqual(cleanMaterials([{name: '手すり 2000mm'}, {name: 'ブラケット'}, {name: '手すり 4m', pieceLengthM: 0}]).map((m) => m.pieceLengthM), [2, 0, 0]);
  // 前の版が「120mm幅」を1本の長さ（0.12m）と読んだ部材・行は読み直す。行は見積書の本数（1.2本）がそのままになるように使う長さも直す。
  // 手で入れた1本の長さ（商品名から読んだのと違う）はそのまま
  const plate = 'マツ六 BH-412 木製ベースプレート 120mm幅 Mブラウン 2m';
  assert.deepEqual(cleanMaterials([{name: plate, pieceLengthM: 0.12}, {name: plate, pieceLengthM: 3}]).map((m) => m.pieceLengthM), [2, 3]);
  const [j3] = cleanJobs([{places: [{rows: [{kind: 'material', name: plate, qty: 1, lengthCm: 14.4, pieceLengthM: 0.12}, {kind: 'material', name: plate, qty: 1, lengthCm: 60, pieceLengthM: 3}]}]}]);
  assert.deepEqual(j3.places[0].rows.map((x) => [x.pieceLengthM, x.lengthCm]), [[2, 240], [3, 60]]);
  const [r2] = cleanJobs([{places: [{rows: [{kind: 'material', estPrice: '9600', lengthCm: -5}]}]}])[0].places[0].rows;
  assert.deepEqual([r2.estPrice, r2.lengthCm], [9600, 0]);
  assert.deepEqual(cleanKits([{name: '一式', rows: [{kind: 'labor', name: '木', price: 1000, qty: 2}]}, 'x']).map((k) => [k.name, k.rows.length]), [['一式', 1]]);
});

test('新しい版が足した項目は消さない（前の版を開いたままのタブが保存し直しても、新しい版で入れたもの・写真の番号が残る）', () => {
  const [j] = cleanJobs([
    {
      id: 'j1',
      month: 'x',
      customer: '山田',
      caseNo: 'A-12', // この版の知らない項目
      work: '前の工事名称', // 前の版の項目は捨てる
      shinseiMarks: {gender: '女'},
      shinsei: {kana: 'ヤマダ', careFrom: '2026-04-01', newMark: '有'},
      places: [{id: 'p1', name: '玄関', work: '手すり', photoNote: ' ', photoSet: {during: 'ph-1'}, rows: [{id: 'r1', name: '手すり', qty: '2', supplier: '問屋A'}]}],
    },
  ]);
  const any = (x: object) => x as Record<string, unknown>;
  assert.equal(any(j).caseNo, 'A-12');
  assert.equal(any(j.shinsei!).newMark, '有');
  assert.deepEqual(any(j.places[0]).photoSet, {during: 'ph-1'});
  assert.equal(any(j.places[0].rows[0]).supplier, '問屋A');
  // この版の知っている項目は今までどおり整える（数は数字に、空の写真に書く内容は持たない、前の版の項目は捨てる）
  assert.deepEqual([j.places[0].rows[0].qty, j.shinsei!.kana, j.shinsei!.careFrom, j.shinsei!.gender], [2, 'ヤマダ', '2026-04-01', '']);
  assert.match(j.month, /^\d{4}-\d{2}$/);
  for (const [obj, key] of [[j, 'work'], [j, 'shinseiMarks'], [j.places[0], 'work'], [j.places[0], 'photoNote']] as const) assert.equal(key in obj, false, key);
  // そのまま保存できる形（IndexedDB に入れられる）。もう一度整えても同じ
  assert.deepEqual(cleanJobs(structuredClone([j])), [j]);
  // 部材リスト・部材＋施工費（常用）も
  assert.equal(any(cleanMaterials([{name: '手すり', supplier: '問屋A'}])[0]).supplier, '問屋A');
  const [kit] = cleanKits([{name: '一式', color: 'blue', rows: [{name: '木', memo2: 'x'}]}]);
  assert.deepEqual([any(kit).color, any(kit.rows[0]).memo2], ['blue', 'x']);
});

test('平面図の図（Job.planPhoto。写真と同じ番号）：読み直しても残る。文字でない値・空は持たない。もう一度整えても同じ', () => {
  const [a, b, c] = cleanJobs([
    {id: 'j1', customer: '見本', planPhoto: 'ph-plan', places: [{id: 'p1', name: '玄関', photos: {before: 'ph-1'}}]},
    {id: 'j2', customer: '見本', planPhoto: 12},
    {id: 'j3', customer: '見本', planPhoto: ''},
  ]);
  assert.equal(a.planPhoto, 'ph-plan');
  assert.deepEqual(a.places[0].photos, {before: 'ph-1'});
  assert.equal('planPhoto' in b, false);
  assert.equal('planPhoto' in c, false);
  assert.deepEqual(cleanJobs(structuredClone([a])), [a]);
});

test('平面図の図への書き込み（Job.planMarks）：図があれば読み直しても残る。図がない・書き込みが空なら持たない', () => {
  const mark = {id: 'm1', kind: 'ellipse', x1: 0.1, y1: 0.1, x2: 0.2, y2: 0.2, line: 'FF0000', width: 2.25, dash: 'solid', fill: '', text: '①', size: 14, color: 'FF0000'};
  const [a, b, c] = cleanJobs([
    {id: 'j1', customer: '見本', planPhoto: 'ph-plan', planMarks: [mark]},
    {id: 'j2', customer: '見本', planMarks: [mark]},
    {id: 'j3', customer: '見本', planPhoto: 'ph-plan', planMarks: []},
  ]);
  assert.equal(a.planMarks?.length, 1);
  assert.equal(a.planMarks?.[0].text, '①');
  assert.equal('planMarks' in b, false);
  assert.equal('planMarks' in c, false);
  assert.deepEqual(cleanJobs(structuredClone([a])), [a]);
});

test('月のない様邸はこの端末の日付の月（日本の1日の朝9時前も、その月）。保険者番号は全角の数字も読む', (t) => {
  const tz = process.env.TZ;
  process.env.TZ = 'Asia/Tokyo';
  t.mock.timers.enable({apis: ['Date'], now: Date.parse('2026-11-01T05:00:00+09:00')});
  try {
    assert.deepEqual(cleanJobs([{customer: '山田'}, {month: '2026-09'}]).map((j) => j.month), ['2026-11', '2026-09']);
  } finally {
    t.mock.timers.reset();
    if (tz === undefined) delete process.env.TZ;
    else process.env.TZ = tz;
  }
  assert.equal(cleanJobs([{shinsei: {insurerNo: '４００１２３'}}])[0].shinsei!.insurerNo, '400123');
});

test('笹岡工務店の請求書に入れるか：前の版の様邸は入れる。見積書作成アプリで入れないままの見積書は入れない', () => {
  assert.equal(cleanJobs([{id: 'a'}])[0].shikiri, true);
  assert.equal(cleanJobs([{id: 'a', shikiri: true}])[0].shikiri, true);
  assert.equal(cleanJobs([{id: 'a', shikiri: false}])[0].shikiri, false);
});

test('発注書で直したところ：前のデータ（なし）は null。直した数・消した行・足した行を読み直せる（前にあった備考は捨てる）', () => {
  assert.equal(cleanJobs([{id: 'j'}])[0].order, null);
  const [j] = cleanJobs([
    {
      id: 'j',
      order: {
        qty: {'bar:a': 2, 'qty:b': '3', bad: 'x', neg: -1},
        removed: ['qty:c', 4],
        added: [{key: 'add:1', name: 'ブラケット', code: 'BR-1', unit: '個', qty: 2, price: 500}, {name: '鍵のない行'}],
        supplier: 'ケアマックス',
        date: '2026-10-20',
        note: '午前中に納品', // 前の版の備考。発注書に出さなくなったので読み込まない
      },
    },
  ]);
  assert.deepEqual(j.order?.qty, {'bar:a': 2, 'qty:b': 3});
  assert.deepEqual(j.order?.removed, ['qty:c']);
  assert.deepEqual(
    j.order?.added.map((l) => [l.key.startsWith('add:'), l.name, l.qty]),
    [
      [true, 'ブラケット', 2],
      [true, '鍵のない行', 1],
    ],
  );
  assert.deepEqual([j.order?.supplier, j.order?.date], ['ケアマックス', '2026-10-20']);
  assert.ok(j.order && !('note' in j.order));
});

test('保険者：前のデータ（なし）は住所・書式から入れる。選んだものはそのまま', () => {
  const [a, b, c, d, e] = cleanJobs([
    {id: 'a', form: 'yukuhashi', address: '行橋市中央1-1'},
    {id: 'b', form: 'kouiki', address: ''},
    {id: 'c', form: 'yukuhashi', address: ''},
    {id: 'd', insurer: 'miyako', form: 'yukuhashi', address: '行橋市'},
    {id: 'e', insurer: 'other', form: '', address: '苅田町'},
  ]);
  assert.deepEqual([a.insurer, b.insurer, c.insurer, d.insurer, e.insurer], ['yukuhashi', 'kouiki', '', 'miyako', 'kanda']);
});

test('取付手間の見積の単価：踏台 木 は 2,000円（ユーザーの指示）。前の版の設定は laborRev が 0（読み込んだあと、空のままの見積の単価を直す）', () => {
  assert.equal(DEFAULT_LABOR.find((l) => l.id === 'l07')?.estPrice, 2000);
  assert.equal(cleanSettings(undefined).laborRev, LABOR_REV); // 新しく始めたときは最新（マスタも最初から 2,000）
  assert.equal(cleanSettings({officeName: '行橋営業所'}).laborRev, 0); // 前の版で保存した設定
  assert.equal(cleanSettings({laborRev: LABOR_REV}).laborRev, LABOR_REV);
  // 前の版で保存したマスタは、見積の単価の空欄（null）をそのまま読む（直すのは App.tsx で一度だけ）
  assert.equal(cleanLabor([{id: 'l07', name: '踏台 木', price: 1500, estPrice: null}])[0].estPrice, null);
  assert.equal(cleanLabor([{id: 'l07', name: '踏台 木', price: 1500}])[0].estPrice, 2000); // 見積の単価の項目がなければマスタの初期値
});

test('「手摺」ではなく「手すり」（ユーザーの指示）：施工費の初期値・前の版の設定は tesuri が false（読み込んだあと、保存してある名前を一度だけ直す）', () => {
  assert.deepEqual(['安寿框手摺', '木製手摺り 4m', '手摺 I型', '手すり', 'L型手すり'].map(tesuri), ['安寿框手すり', '木製手すり 4m', '手すり I型', '手すり', 'L型手すり']);
  assert.equal(DEFAULT_LABOR.find((l) => l.id === 'l17')?.name, '安寿框手すり');
  assert.ok(!DEFAULT_LABOR.some((l) => l.name.includes('手摺')));
  assert.equal(cleanSettings({officeName: '行橋営業所'}).tesuri, false); // 前の版で保存した設定
  assert.equal(cleanSettings({tesuri: true}).tesuri, true);
});

test('箇所の候補は写真の用紙の改修箇所の名前（ユーザーの指示）。前の版の初期値のままなら新しい候補に、自分で直した候補はそのまま', () => {
  assert.deepEqual(cleanSettings(undefined).placePresets, DEFAULT_PLACES);
  assert.deepEqual(cleanSettings({rev: 4, placePresets: OLD_DEFAULT_PLACES}).placePresets, DEFAULT_PLACES);
  assert.deepEqual(cleanSettings({rev: 4, placePresets: ['玄関', '自分の箇所']}).placePresets, ['玄関', '自分の箇所', '勝手口']); // 版7で勝手口を足す
  // 版7（2026-12-02）：前の初期値（勝手口なし）にも自分で直した候補にも、勝手口を最後に足す。版7からは消したら消えたまま
  assert.deepEqual(cleanSettings({rev: 6, placePresets: DEFAULT_PLACES.slice(0, -1)}).placePresets, DEFAULT_PLACES);
  assert.deepEqual(cleanSettings({rev: 6, placePresets: ['勝手口', '玄関']}).placePresets, ['勝手口', '玄関']);
  assert.deepEqual(cleanSettings({rev: 7, placePresets: ['玄関']}).placePresets, ['玄関']);
  assert.deepEqual(cleanSettings({rev: 5, placePresets: OLD_DEFAULT_PLACES}).placePresets, OLD_DEFAULT_PLACES); // 新しい版で選び直したもの
});

test('売上月（salesMonth）：請求する月とちがうときだけ持つ（同じなら請求する月と一緒に変わる。ユーザーの話「請求月と販売月は基本的には同じです。まれに違うことがあります」）', () => {
  const [same, apart, bad] = cleanJobs([
    {id: 'a', month: '2026-11', salesMonth: '2026-11', places: []},
    {id: 'b', month: '2026-11', salesMonth: '2026-12', places: []},
    {id: 'c', month: '2026-11', salesMonth: 'あ', places: []},
  ]);
  assert.equal('salesMonth' in same, false);
  assert.equal(apart.salesMonth, '2026-12');
  assert.equal('salesMonth' in bad, false);
});

test('請求先：前の版の初期値「笹岡工務店」は空にする（版6。ユーザーの指示「笹岡に絞らず、工務店の請求書にいれるに変更」2026-11-03）。版6で入れた名前・ほかの名前はそのまま', () => {
  assert.equal(cleanSettings({clientName: '笹岡工務店', rev: 5}).clientName, '');
  assert.equal(cleanSettings({clientName: '笹岡工務店'}).clientName, '');
  assert.equal(cleanSettings({clientName: '笹岡工務店', rev: 6}).clientName, '笹岡工務店'); // 設定で入れ直した
  assert.equal(cleanSettings({clientName: '見本工務店', rev: 5}).clientName, '見本工務店');
});

test('askPersist：まだなら頼む・もう守られていれば頼まない・Firefox と使えないブラウザでは頼まない', async () => {
  const real = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const fake = (persisted: boolean, ua = 'Mozilla/5.0 (iPhone) Safari/605.1.15') => {
    const calls: string[] = [];
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {userAgent: ua, storage: {persisted: async () => (calls.push('persisted'), persisted), persist: async () => (calls.push('persist'), true)}},
    });
    return calls;
  };
  try {
    let calls = fake(false);
    assert.equal(await askPersist(), true);
    assert.deepEqual(calls, ['persisted', 'persist']);
    calls = fake(true);
    assert.equal(await askPersist(), true);
    assert.deepEqual(calls, ['persisted']);
    calls = fake(false, 'Mozilla/5.0 (Windows NT 10.0; rv:140.0) Gecko/20100101 Firefox/140.0');
    assert.equal(await askPersist(), false);
    assert.deepEqual(calls, ['persisted']);
    Object.defineProperty(globalThis, 'navigator', {configurable: true, value: {userAgent: 'x'}});
    assert.equal(await askPersist(), false);
  } finally {
    if (real) Object.defineProperty(globalThis, 'navigator', real);
  }
});

test('見積書から外した箇所（estimateOff）は行がないときだけ持つ・申請書から見積書へ連動しない（shinseiLink: false）は持つ', () => {
  // 2026-11-11（申請書も連動して消す機能はやめる・見積書へ連動のオン・オフ）
  const [j] = cleanJobs([{customer: '見本', shinseiLink: false, places: [{name: '玄関', estimateOff: true}, {name: 'トイレ', estimateOff: true, rows: [{kind: 'material', name: '手すり'}]}]}]);
  assert.equal(j.shinseiLink, false);
  assert.deepEqual(j.places.map((p) => p.estimateOff), [true, undefined]);
  const [on] = cleanJobs([{customer: '見本', shinseiLink: true, places: [{name: '玄関', estimateOff: 'yes'}]}]);
  assert.deepEqual([on.shinseiLink, on.places[0].estimateOff], [undefined, undefined]);
});

test('担当の初めの値：最後に選んだ担当を設定に覚え、新規作成に入れる（候補から外した名前は空。2026-11-12）', async () => {
  // ユーザーの指示「担当名は一度入力したら、次から同じ名前がデフォルトにする」
  const {defaultStaff} = await import('../../src/sasaoka/lastStaff.ts');
  const s = cleanSettings({staffList: ['見本 太郎', '見本 花子'], lastStaff: '見本 花子'});
  assert.equal(s.lastStaff, '見本 花子');
  assert.equal(defaultStaff(s), '見本 花子');
  assert.equal(defaultStaff({...s, staffList: ['見本 太郎']}), '');
  assert.equal(cleanSettings({lastStaff: 3}).lastStaff, undefined);
});

test('ポータルで別の営業所を選んで開いても、前の営業所の請求書の担当者・振込先は消えない（営業所ごとに覚える。2026-12-03 のデバッグ）', () => {
  const store = new Map<string, string>();
  const g = globalThis as {localStorage?: unknown};
  const had = g.localStorage;
  g.localStorage = {getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v)};
  try {
    const open = (office: string, s: ReturnType<typeof cleanSettings>) => {
      store.set('taiyo_portal_session', JSON.stringify({office}));
      // 保存して読み直す（cleanSettings で officeProfiles が残ること）
      return cleanSettings(JSON.parse(JSON.stringify(withPortalOffice(s))));
    };
    const a = {...settingsForOffice(cleanSettings(undefined), '行橋営業所'), person: '見本 一郎', bank: '見本銀行 本店 普通 0000000 見本'};
    const b = open('小倉営業所', a);
    assert.equal(b.officeName, '小倉営業所');
    assert.equal(b.person, ''); // 小倉営業所の担当者はまだない
    assert.equal(b.bank, '');
    const b2 = {...b, person: '見本 二郎'};
    const back = open('行橋営業所', b2);
    assert.equal(back.officeName, '行橋営業所');
    assert.deepEqual([back.person, back.bank], ['見本 一郎', '見本銀行 本店 普通 0000000 見本']);
    assert.equal(open('小倉営業所', back).person, '見本 二郎');
    // 同じ営業所なら何も変えない
    assert.equal(open('行橋営業所', back).person, '見本 一郎');
    // 設定で直した電話番号・住所は、開き直しても戻らない（空の欄だけ登録の値で埋める。ユーザーの答え「お願いします」2026-12-03）
    const edited = {...back, tel: '0930-00-0000', address: ''};
    const again = open('行橋営業所', edited);
    assert.equal(again.tel, '0930-00-0000');
    assert.equal(again.address, settingsForOffice(back, '行橋営業所').address);
    // 別の営業所に切り替えて戻っても、直した電話番号は残る
    assert.equal(open('行橋営業所', open('小倉営業所', again)).tel, '0930-00-0000');
    assert.equal(open('小倉営業所', again).tel, settingsForOffice(again, '小倉営業所').tel);
  } finally {
    g.localStorage = had;
  }
});

test('写真番号がこわれて大きすぎる数になっていたら番号なしにする（番号を選ぶ欄を作れず、様邸の画面が出なくなっていた）', () => {
  const [j] = cleanJobs([{places: [{photo: 1e20}, {photo: 999999999}, {photo: 12}, {photo: 99}]}]);
  assert.deepEqual(j.places.map((p) => p.photo), [0, 0, 12, 99]);
});
