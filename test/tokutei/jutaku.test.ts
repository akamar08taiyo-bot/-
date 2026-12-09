import assert from 'node:assert/strict';
import test from 'node:test';
import {defaultSettings} from '../../src/tokutei/defaults.ts';
import {applyJutaku, JUTAKU_KEY, jutakuChanges, readJutaku, syncedValues} from '../../src/tokutei/jutaku.ts';
import {cleanSales} from '../../src/tokutei/storage.ts';

// 住宅改修のアプリの様邸の画面の「🛁 特定福祉用具申請書」のタブから開いたとき（ユーザーの指示「特定福祉用具アプリを出す」、2026-10-22）

const fields = {
  customer: '山田 花子',
  kana: 'ヤマダ　ハナコ',
  insuredNo: '0000366989',
  birthDate: '1948-05-06',
  gender: '女',
  zip: '824-0001',
  address: '福岡県行橋市中央1-1',
  tel: '0930-00-0000',
  careLevel: '要介護２',
  insurer: 'yukuhashi',
  burdenRatio: 2,
  careOffice: '行橋ケアプランセンター',
  careManager: '佐藤 一郎',
};

test('住宅改修からの受け渡し：開いた様邸のものだけ読む。案件に入れられない値は捨てる（要介護の全角の数字はそろえる）', () => {
  assert.equal(JUTAKU_KEY, 'taiyo-tokutei-from-jutaku-v1');
  const raw = JSON.stringify({job: 'j1', fields: {...fields, careLevel: '要介護２', insurer: 'yukuhashi'}});
  assert.deepEqual(readJutaku(raw, 'j1')?.fields, {...fields, careLevel: '要介護2'});
  assert.equal(readJutaku(raw, 'j2'), null); // ほかの様邸
  assert.equal(readJutaku('{', 'j1'), null);
  assert.equal(readJutaku(null, 'j1'), null);
  const odd = readJutaku(JSON.stringify({job: 'j1', fields: {customer: 1, careLevel: '要介護9', insurer: 'other', burdenRatio: 4, birthDate: 'S23.5.6', gender: 'X'}}), 'j1');
  assert.deepEqual(odd?.fields, {});
});

test('その様邸の案件を開く：なければ作る（保険者・お客様の情報入り）。2回目は同じ案件', () => {
  const settings = defaultSettings();
  const h = readJutaku(JSON.stringify({job: 'j1', fields}), 'j1')!;
  const first = applyJutaku([], settings, h, 1000);
  assert.equal(first.sales.length, 1);
  const sale = first.sales[0];
  assert.equal(sale.id, first.id);
  assert.deepEqual([sale.customer, sale.insurer, sale.careLevel, sale.burdenRatio, sale.careManager, sale.jutakuJob], ['山田 花子', 'yukuhashi', '要介護2', 2, '佐藤 一郎', 'j1']);
  assert.ok(sale.quoteNo); // 見積番号・見積日などは新しい案件と同じ
  const again = applyJutaku(first.sales, settings, h, 2000);
  assert.equal(again.id, first.id);
  assert.equal(again.sales, first.sales); // 変わらなければそのまま（保存し直さない）
});

test('住宅改修で変わった値だけ入れ直す。特定福祉用具で手で直した値はそのまま', () => {
  const settings = defaultSettings();
  const h1 = readJutaku(JSON.stringify({job: 'j1', fields}), 'j1')!;
  const {sales, id} = applyJutaku([], settings, h1, 1000);
  // 特定福祉用具で電話番号を直した
  const edited = sales.map((s) => (s.id === id ? {...s, tel: '090-1111-2222'} : s));
  // 住宅改修で住所と電話番号を直した
  const h2 = readJutaku(JSON.stringify({job: 'j1', fields: {...fields, address: '福岡県行橋市大橋1-1', tel: '0930-99-9999'}}), 'j1')!;
  const r = applyJutaku(edited, settings, h2, 3000);
  const s = r.sales.find((x) => x.id === id)!;
  assert.equal(s.address, '福岡県行橋市大橋1-1'); // 住宅改修で変わった
  assert.equal(s.tel, '090-1111-2222'); // ここで直した値を優先
  assert.equal(s.updatedAt, 3000);
  assert.equal(s.jutakuSync?.address, '福岡県行橋市大橋1-1');
  // 別の様邸は別の案件
  const other = applyJutaku(r.sales, settings, {job: 'j2', fields: {customer: '鈴木 次郎'}}, 4000);
  assert.equal(other.sales.length, 2);
  assert.notEqual(other.id, id);
  // 保険者が変わったら個別切り上げも合わせる（みやこ町はオン）
  assert.equal(s.perItem, false);
  const h3 = readJutaku(JSON.stringify({job: 'j1', fields: {...fields, address: '福岡県行橋市大橋1-1', tel: '0930-99-9999', insurer: 'miyako'}}), 'j1')!;
  const m = applyJutaku(r.sales, settings, h3, 5000).sales.find((x) => x.id === id)!;
  assert.deepEqual([m.insurer, m.perItem], ['miyako', true]);
});

test('初めの値のままの項目（負担割合は未選択・保険者）は、あとで住宅改修で入れた値が入る。ここで選び直した値はそのまま', () => {
  const settings = defaultSettings();
  const {customer, kana} = fields;
  // 住宅改修で負担割合・保険者がまだ分からないときに開いた
  const first = applyJutaku([], settings, {job: 'j1', fields: {customer, kana}}, 1000);
  const made = first.sales[0];
  assert.equal(made.burdenRatio, null); // 負担割合は未選択から（2026-10-27。前は1割）
  // 住宅改修で負担割合（2割）と保険者（みやこ町）を入れてから、また開いた
  const later = applyJutaku(first.sales, settings, {job: 'j1', fields: {customer, kana, burdenRatio: 2, insurer: 'miyako'}}, 2000);
  const s = later.sales[0];
  assert.deepEqual([s.burdenRatio, s.insurer, s.perItem], [2, 'miyako', true]);
  // ここで負担割合を3割に選び直したら、住宅改修の値（2割）で戻さない
  const edited = later.sales.map((x) => ({...x, burdenRatio: 3 as const}));
  const again = applyJutaku(edited, settings, {job: 'j1', fields: {customer, kana, burdenRatio: 2, insurer: 'miyako'}}, 3000);
  assert.equal(again.sales[0].burdenRatio, 3);
  assert.equal(again.sales, edited); // 変わらなければそのまま
});

test('保存してある案件の jutakuJob・jutakuSync は読み込みで残す', () => {
  const settings = defaultSettings();
  const {sales} = applyJutaku([], settings, readJutaku(JSON.stringify({job: 'j1', fields}), 'j1')!, 1000);
  const back = cleanSales(JSON.parse(JSON.stringify(sales)));
  assert.equal(back[0].jutakuJob, 'j1');
  assert.equal(back[0].jutakuSync?.customer, '山田 花子');
  assert.equal(cleanSales([{id: 's1', customer: 'A'}])[0].jutakuJob, undefined); // 住宅改修から開いていない案件
});

test('生活保護（welfare）：住宅改修で入れたら入る。変わったときだけ入れ直し、ここで選んだ値はそのまま', () => {
  const settings = defaultSettings();
  // true・false のほかは捨てる（渡されなければ項目なし）
  assert.equal(readJutaku(JSON.stringify({job: 'j1', fields: {...fields, welfare: true}}), 'j1')?.fields.welfare, true);
  assert.equal(readJutaku(JSON.stringify({job: 'j1', fields: {...fields, welfare: 'true'}}), 'j1')?.fields.welfare, undefined);
  assert.equal('welfare' in (readJutaku(JSON.stringify({job: 'j1', fields}), 'j1')?.fields ?? {}), false);
  // 作るとき
  const made = applyJutaku([], settings, {job: 'j1', fields: {customer: '見本 花子', welfare: true}}, 1000).sales[0];
  assert.deepEqual([made.welfare, made.jutakuSync?.welfare], [true, true]);
  // 開いた案件：住宅改修で生活保護にした → 入る。住宅改修で外した → 外れる
  const first = applyJutaku([], settings, {job: 'j2', fields: {customer: '見本 太郎'}}, 1000);
  assert.equal(first.sales[0].welfare, false);
  const on = applyJutaku(first.sales, settings, {job: 'j2', fields: {customer: '見本 太郎', welfare: true}}, 2000).sales;
  assert.equal(on[0].welfare, true);
  const off = applyJutaku(on, settings, {job: 'j2', fields: {customer: '見本 太郎', welfare: false}}, 3000).sales;
  assert.equal(off[0].welfare, false);
  // ここで生活保護を選んだ → 住宅改修が前と同じ「なし」を渡しても外さない
  const edited = off.map((s) => ({...s, welfare: true}));
  const kept = applyJutaku(edited, settings, {job: 'j2', fields: {customer: '見本 太郎', welfare: false}}, 4000);
  assert.equal(kept.sales[0].welfare, true);
  assert.equal(kept.sales, edited); // 変わらなければそのまま
  // 住宅改修がまだ生活保護を渡さない版のとき（項目なし）は、ここの値のまま
  assert.equal(applyJutaku(edited, settings, {job: 'j2', fields: {customer: '見本 太郎'}}, 5000).sales[0].welfare, true);
  // 生活保護を受け取る前に作った案件（jutakuSync に welfare がない）：ここで選んでいなければ入る
  const old = first.sales.map((s) => ({...s, jutakuSync: {customer: '見本 太郎'}}));
  assert.equal(applyJutaku(old, settings, {job: 'j2', fields: {customer: '見本 太郎', welfare: true}}, 6000).sales[0].welfare, true);
  // 読み込みでも残す
  assert.equal(cleanSales(JSON.parse(JSON.stringify(on)))[0].jutakuSync?.welfare, true);
});

test('住宅改修へ返す（⇔）：開いたときは住宅改修で空の項目に、ここで入れた値だけ。そのあとは直した項目だけ', () => {
  // ユーザーの指示「特定福祉用具の申請書を入力した場合であっても、住宅改修申請書、理由書、見積もりなどに、名前や住所なども転記されるようにする。⇔」2026-10-26
  const settings = defaultSettings();
  const given = {customer: '', kana: '', insuredNo: '', birthDate: '', gender: '' as const, zip: '', address: '', tel: '', careLevel: '', careOffice: '', careManager: ''};
  const h = {job: 'j1', fields: given};
  const sale = applyJutaku([], settings, h, 1000).sales[0];
  // 作ったままなら返さない（負担割合1割・保険者などの初めの値も返さない）
  assert.deepEqual(jutakuChanges(sale, null, given), {});
  // ここでお客様名・住所を入れてあれば、開いたときに返す（住宅改修で入っている項目は返さない）
  const typed = {...sale, customer: '見本 次郎', address: '見本町1-1', tel: '0930-00-0000', burdenRatio: 3 as const};
  assert.deepEqual(jutakuChanges(typed, null, {...given, tel: '0930-11-1111'}), {customer: '見本 次郎', address: '見本町1-1', burdenRatio: 3});
  // 開いたあとは、前に返した値から変わった項目だけ（空にしたら空を返す）
  const sent = syncedValues(typed);
  assert.deepEqual(jutakuChanges({...typed, kana: 'ミホン　ジロウ', address: ''}, sent, given), {kana: 'ミホン　ジロウ', address: ''});
  assert.deepEqual(jutakuChanges(typed, sent, given), {});
});

test('担当（ユーザーの指示「受注残に入れるとき当然担当名のところ、紐付けて」2026-10-26）：住宅改修の様邸の担当が入る。空なら案件の担当のまま。ここで選び直した担当はそのまま', () => {
  const settings = {...defaultSettings(), staffList: ['見本 太郎', '見本 次郎', '見本 三郎']};
  // 作るとき：住宅改修の担当（なければ担当者の候補の1人目）
  const made = applyJutaku([], settings, {job: 'j1', fields: {customer: '見本 花子', staff: '見本 次郎'}}, 1000);
  assert.equal(made.sales[0].staff, '見本 次郎');
  assert.equal(applyJutaku([], settings, {job: 'j2', fields: {customer: '見本 花子', staff: ''}}, 1000).sales[0].staff, '見本 太郎');
  assert.equal(applyJutaku([], settings, {job: 'j3', fields: {customer: '見本 花子'}}, 1000).sales[0].staff, '見本 太郎');
  // 住宅改修で担当を変えた → 入れ直す。空にしても消さない
  let r = applyJutaku(made.sales, settings, {job: 'j1', fields: {customer: '見本 花子', staff: '見本 三郎'}}, 2000);
  assert.equal(r.sales[0].staff, '見本 三郎');
  assert.equal(applyJutaku(r.sales, settings, {job: 'j1', fields: {customer: '見本 花子', staff: ''}}, 3000).sales[0].staff, '見本 三郎');
  // ここで選び直した担当は、住宅改修の担当が変わっていなければそのまま
  const picked = r.sales.map((s) => ({...s, staff: '見本 太郎'}));
  assert.equal(applyJutaku(picked, settings, {job: 'j1', fields: {customer: '見本 花子', staff: '見本 三郎'}}, 4000).sales[0].staff, '見本 太郎');
  // 前の版で作った案件（受け取った担当がない）：作ったときの担当（1人目）のままなら入る。選び直してあればそのまま
  const old = {...r.sales[0], staff: '見本 太郎', jutakuSync: {customer: '見本 花子'}};
  assert.equal(applyJutaku([old], settings, {job: 'j1', fields: {customer: '見本 花子', staff: '見本 次郎'}}, 5000).sales[0].staff, '見本 次郎');
  assert.equal(applyJutaku([{...old, staff: '見本 三郎'}], settings, {job: 'j1', fields: {customer: '見本 花子', staff: '見本 次郎'}}, 5000).sales[0].staff, '見本 三郎');
  // 住宅改修へ返す：開いたときは送らない（1人目の担当を住宅改修の担当にしない）。ここで選び直したら送る
  const sale = made.sales[0];
  assert.deepEqual(jutakuChanges({...sale, staff: '見本 太郎'}, null, {customer: '見本 花子', staff: ''}), {});
  assert.deepEqual(jutakuChanges({...sale, staff: '見本 太郎'}, syncedValues(sale), null), {staff: '見本 太郎'});
});

test('住宅改修で取り込んだ特定福祉用具の申請書の福祉用具（2026-10-29）：案件に福祉用具がまだなければ入れる。同じものは2回入れない・ここで入れた福祉用具は上書きしない', () => {
  const settings = defaultSettings();
  const items = [
    {category: '入浴補助用具', name: 'シャワーチェア 見本A', code: 'SC-01', maker: '見本工業', amount: 28160, taxIn: true},
    {category: '', name: '浴槽手すり 見本B', code: '', maker: '', amount: 12640, taxIn: false},
    {category: '', name: '', code: '', maker: '', amount: 100, taxIn: true}, // 名前のない行は捨てる
  ];
  const h = readJutaku(JSON.stringify({job: 'j1', fields, items, itemsKey: 'k1'}), 'j1')!;
  assert.equal(h.items?.length, 2);
  const first = applyJutaku([], settings, h, 1000);
  const sale = first.sales[0];
  assert.equal(sale.jutakuItems, 'k1');
  assert.deepEqual(
    sale.items.map((i) => [i.name, i.code, i.maker, i.category, i.sub, i.unitPrice, i.qty]),
    [
      ['シャワーチェア 見本A', 'SC-01', '見本工業', '入浴補助用具', '入浴用いす', 25600, 1], // 税込 28,160円 → 税抜 25,600円
      ['浴槽手すり 見本B', '', '', '入浴補助用具', '浴槽用手すり', 12640, 1], // 税抜の金額はそのまま。種目は商品名から
    ],
  );
  // 読み込んでも残る・同じ目印はもう入れない（消しても戻さない）
  const saved = cleanSales(JSON.parse(JSON.stringify(first.sales)))[0];
  assert.equal(saved.jutakuItems, 'k1');
  const emptied = {...saved, items: []};
  assert.equal(applyJutaku([emptied], settings, h, 2000).sales[0].items.length, 0);
  // 前からある案件：福祉用具があれば入れない（目印だけ残す）、なければ入れる
  const own = {...saved, jutakuItems: undefined, items: saved.items.slice(0, 1)};
  const r = applyJutaku([own], settings, {...h, itemsKey: 'k2'}, 3000).sales[0];
  assert.deepEqual([r.items.length, r.jutakuItems], [1, 'k2']);
  const none = applyJutaku([{...emptied, jutakuItems: undefined}], settings, {...h, itemsKey: 'k3'}, 3000).sales[0];
  assert.deepEqual([none.items.length, none.jutakuItems], [2, 'k3']);
  // 福祉用具のない受け渡し（前の版の住宅改修）は今までどおり
  assert.equal(readJutaku(JSON.stringify({job: 'j1', fields}), 'j1')?.items, undefined);
});

test('保険者番号（insurerNo。2026-10-29）も受け取る：住宅改修で選んだ・介護保険証から読んだ番号', () => {
  const h = readJutaku(JSON.stringify({job: 'j1', fields: {...fields, insurer: 'kouiki', insurerNo: '402149'}}), 'j1')!;
  assert.equal(h.fields.insurerNo, '402149');
  assert.equal(applyJutaku([], defaultSettings(), h, 1).sales[0].insurerNo, '402149');
});

// 2026-11-08 のデバッグで見つけて直したこと（値は架空）
test('住宅改修から受け取る福祉用具：歩行器・多点杖は非課税（÷1.1 しない）・税込から税抜は1円もずらさない', async () => {
  const {itemsFromJutaku} = await import('../../src/tokutei/jutaku.ts');
  const {lineOf} = await import('../../src/tokutei/calc.ts');
  const S = defaultSettings();
  const got = itemsFromJutaku(
    [
      {category: '歩行補助つえ', name: '見本 四点杖', code: '', maker: '', amount: 10000, taxIn: true},
      {category: '入浴補助用具', name: '見本 シャワーチェア', code: '', maker: '', amount: 3000, taxIn: true},
    ],
    S,
  );
  assert.deepEqual(got.map((i) => [i.taxType, lineOf(i, S).total]), [['非課税', 10000], ['10%', 3000]]); // 前は 9,091円（読み直すと非課税）・2,999円
});

test('住宅改修の保険者でこのアプリに様式のないもの（飯塚市など）は「そのほか」（前は1つめの保険者＝行橋市になった）', () => {
  const h = readJutaku(JSON.stringify({job: 'j9', fields: {...fields, insurer: 'iizuka'}}), 'j9')!;
  assert.equal(h.fields.insurer, 'other');
  assert.equal(applyJutaku([], defaultSettings(), h, 1000).sales[0].insurer, 'other');
});

test('adopt：じかに作った案件を様邸につなぐ（新しい案件は作らない・ここで入れた値はそのまま・空の項目だけ入る）', () => {
  const settings = defaultSettings();
  const made = applyJutaku([], settings, readJutaku(JSON.stringify({job: 'jx', fields}), 'jx')!, 1000).sales[0];
  // このアプリでじかに作った案件（様邸とつながっていない）。電話番号は入れてあり、住所は空
  const {jutakuJob: _j, jutakuSync: _s, ...plain} = made;
  const own = {...plain, id: 's-own', customer: '見本 花子', tel: '090-1111-2222', address: ''};
  const h = readJutaku(JSON.stringify({job: 'j9', adopt: 's-own', fields: {customer: '見本 花子', tel: '', address: '福岡県行橋市見本1-1'}}), 'j9')!;
  assert.equal(h.adopt, 's-own');
  const r = applyJutaku([own], settings, h, 5000);
  assert.equal(r.sales.length, 1);
  assert.equal(r.id, 's-own');
  const s = r.sales[0];
  assert.deepEqual([s.jutakuJob, s.tel, s.address, s.careManager], ['j9', '090-1111-2222', '福岡県行橋市見本1-1', own.careManager]);
  // もう一度開いても同じ案件・増えない
  const again = applyJutaku(r.sales, settings, h, 6000);
  assert.deepEqual([again.sales.length, again.id], [1, 's-own']);
  // 開いたとき、住宅改修で空の項目（電話番号）は住宅改修へ送る
  assert.equal(jutakuChanges(again.sales[0], null, h.fields).tel, '090-1111-2222');
  // adopt の案件がなければ、これまでどおり（その様邸の案件を作る）
  const none = applyJutaku([], settings, {...h, adopt: 'nai'}, 7000);
  assert.deepEqual([none.sales.length, none.sales[0].jutakuJob], [1, 'j9']);
  // 同じ様邸に案件が2つあるとき、adopt の案件を開く（新しいほうではなく）
  const two = applyJutaku([{...s, id: 's-new', updatedAt: 9000}, s], settings, h, 9500);
  assert.equal(two.id, 's-own');
});
