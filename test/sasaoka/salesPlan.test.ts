// 売上見込み（salesPlan.ts）：住宅改修は見積書の金額、特定福祉用具は特定福祉用具のアプリのまとめ。値はすべて架空
import assert from 'node:assert/strict';
import test from 'node:test';
import {estimateTotals} from '../../src/sasaoka/calc.ts';
import {isTokuteiPerson, isWaitingEstimate, withTokuteiDone, JUTAKU_SALES_KEY, jutakuSalesMonth, jutakuSalesSummary, linkedTokutei, monthPlan, planRows, readTokuteiSales, rowSalesMonth, shiftSalesMonth, TOKUTEI_SALES_KEY, tokuteiSalesMonth, withBillMonth, withSalesMonth, withTokuteiSalesMonth, writeJutakuSalesSummary} from '../../src/sasaoka/salesPlan.ts';
import type {Job, Row} from '../../src/sasaoka/types.ts';
import {NO_RIYU} from '../../src/sasaoka/riyu.ts';

const S = {estimateRate: 0.8, estimateLaborRate: 1.5, estimateOverheadRate: 0.1, taxRate: 0.1, tokuteiSalesMonths: {} as Record<string, string>};
const blank = {code: '', maker: '', unit: '', listPrice: 0, lengthCm: 0, pieceLengthM: 0, estPrice: null, excluded: false, estText: null, estNote: null, estAmount: null};
const mat = (listPrice: number): Row => ({...blank, id: `r${listPrice}`, kind: 'material', refId: null, name: '見本の手すり', price: 0, listPrice, qty: 1});
const job = (id: string, rows: Row[], extra: Partial<Job> = {}): Job => ({
  id, month: '2026-10', customer: `見本${id}`, suffix: '様邸', staff: '見本 太郎', date: '', address: '', note: '', insuredNo: '', form: '', overhead: null, overheadTarget: null, shikiri: true,
  places: [{id: 'p', name: '玄関', rows, kind: 1, photo: 0}], createdAt: 0, updatedAt: 0, ...extra,
});
const summary = (rows: object[]) => JSON.stringify({v: 1, updatedAt: 5, rows});

test('住宅改修：見積書のある様邸だけ。税抜＝小計＋諸経費、税込＝合計。月は売上見込みの月（なければ請求する月）', () => {
  const a = job('A', [mat(30000)]);
  const b = job('B', [mat(20000)], {salesMonth: '2026-11'});
  const none = job('C', [], {places: []});
  const rows = planRows([a, b, none], S, []);
  assert.deepEqual(rows.map((r) => [r.kind, r.id, r.month]), [['jutaku', 'A', '2026-10'], ['jutaku', 'B', '2026-11']]);
  const t = estimateTotals(a, S).all;
  assert.deepEqual([rows[0].amount, rows[0].tax, rows[0].total], [t.subtotal + t.overhead, t.tax, t.total]);
  assert.equal(rows[0].name, '見本A様邸');
  assert.equal(jutakuSalesMonth({month: '2026-10', salesMonth: 'あ'}), '2026-10');
});

test('見積もり待ち：申請書の内容（項目・改修の箇所）か平面図を入れてあって、見積もりがまだの様邸は行に出す。件数・金額の合計には入れない（2026-12-09）', () => {
  const priced = job('A', [mat(30000)]);
  const place = job('B', []); // 改修の箇所（玄関）だけ
  const info = job('C', [], {places: [], shinsei: {kana: 'ミホン'} as Job['shinsei']}); // 申請書の項目だけ
  const plan = job('D', [], {places: [], planPhoto: 'data:image/png;base64,AAAA'});
  const empty = job('E', [], {places: []}); // 何も入れていない
  const emptyPlace = job('F', [], {places: [{id: 'p', name: '', rows: [], kind: 1, photo: 0}]}); // 名前も写真もない箇所だけ
  const tokuOnly = job('G', [], {places: [], shinsei: {kana: 'ミホン'} as Job['shinsei']}); // 特定福祉用具だけの様邸
  const toku = [{id: 's1', customer: '見本G', jutakuJob: 'G', staff: '', status: '見積', month: '2026-10', amount: 1000, tax: 100, total: 1100}];
  for (const [j, want] of [[priced, false], [place, true], [info, true], [plan, true], [empty, false], [emptyPlace, false], [tokuOnly, false]] as const)
    assert.equal(isWaitingEstimate(j, toku), want, j.id);
  assert.equal(isWaitingEstimate(tokuOnly, []), true); // 特定福祉用具の案件がなければ、申請書の内容のある様邸
  const rows = planRows([place, priced, info, plan, empty, emptyPlace, tokuOnly], S, toku);
  const m = monthPlan(rows, '2026-10');
  assert.deepEqual(m.jutaku.map((r) => [r.id, !!r.waiting, r.status, r.total > 0]), [['A', false, '', true], ['B', true, '見積もり待ち', false], ['C', true, '見積もり待ち', false], ['D', true, '見積もり待ち', false]]); // 金額のある行が先
  const t = estimateTotals(priced, S).all;
  assert.deepEqual(m.jutakuSum, {count: 1, amount: t.subtotal + t.overhead, tax: t.tax, total: t.total, waiting: 3, doneCount: 0, doneTotal: 0});
  assert.equal(m.all.count, 2);
  assert.equal(m.all.waiting, 3);
  assert.equal(m.all.total, t.total + toku[0].total);
  // 受注残に渡すまとめには入れない（金額がないので）
  assert.deepEqual(jutakuSalesSummary([place, priced, info], {...S, officeName: '見本営業所'}).rows.map((r) => r.id), ['A']);
});

test('見積もり待ちに特定福祉用具の人を出さない：申請書を取り込んだだけ・商品のない案件・同じお客様名（ユーザーの指示「携帯でみたときに、特定福祉用具購入の利用者まで見積もり待ちになっている。」2026-12-09）', () => {
  const info = {kana: 'ミホン'} as Job['shinsei'];
  const imported = (kind: 'tokutei' | 'shinsei' | 'riyu') => [{kind, file: `${kind}.xlsx`, hash: kind, total: null, tax: null, rows: false, at: 0}];
  // 特定福祉用具の申請書を取り込んだだけ（まとめのない端末＝携帯でも、様邸のデータで分かる）
  const importOnly = job('H', [], {places: [], shinsei: info, imported: imported('tokutei'), tokuteiImport: {items: [{category: '入浴補助用具', name: '見本のいす', code: '', maker: '', amount: 1000, taxIn: true}], key: 'k'}});
  // 特定福祉用具の案件はあるが商品はまだ（まとめの linked だけ）
  const linkedOnly = job('I', [], {places: [], shinsei: info});
  // 様邸とつながっていない特定福祉用具の案件と同じお客様名
  const sameName = job('J', [], {places: [], shinsei: info, customer: '見本　十郎'});
  const toku = [{id: 's9', customer: '見本 十郎', jutakuJob: '', staff: '', status: '見積', month: '2026-11', amount: 1000, tax: 100, total: 1100}];
  const linked = [{job: 'I', customer: '見本I'}];
  for (const j of [importOnly, linkedOnly, sameName]) {
    assert.equal(isTokuteiPerson(j, toku, linked), true, j.id);
    assert.equal(isWaitingEstimate(j, toku, linked), false, j.id);
  }
  // 特定福祉用具の手がかりがなければ、これまでどおり見積もり待ち
  assert.equal(isWaitingEstimate(linkedOnly, [], []), true);
  assert.equal(isWaitingEstimate(sameName, [], []), true);
  // 特定福祉用具の人でも、住宅改修の申請書・理由書を取り込んだ・理由書を入れた・改修の箇所を入れた様邸は見積もり待ち（両方ある人）
  for (const j of [
    {...importOnly, imported: [...imported('tokutei'), ...imported('shinsei')]},
    {...importOnly, imported: [...imported('tokutei'), ...imported('riyu')]},
    {...importOnly, riyu: {...NO_RIYU, body: '見本の身体状況'}},
    {...importOnly, places: [{id: 'p', name: '浴室', rows: [], kind: 1 as const, photo: 0}]},
  ])
    assert.equal(isWaitingEstimate(j, toku, linked), true);
  // 売上見込みの行：住宅改修の見積もり待ちに出ない
  const m = monthPlan(planRows([importOnly, linkedOnly, sameName], S, toku, linked), '2026-10');
  assert.deepEqual(m.jutaku, []);
  assert.equal(m.jutakuSum.waiting, 0);
  // まとめの linked を読む（こわれた行は除く）
  const t = readTokuteiSales(JSON.stringify({v: 1, updatedAt: 5, rows: [], linked: [{job: 'I', customer: ' 見本I '}, {job: '', customer: 'x'}, null, 'x']}));
  assert.deepEqual(t.linked, [{job: 'I', customer: '見本I'}]);
});

test('両方ある人：同じ月に住宅改修と特定福祉用具があれば、それぞれの行に印（both）。様邸から作った案件か、同じお客様名（2026-12-09）', () => {
  const a = job('A', [mat(30000)], {customer: '見本　一郎'});
  const b = job('B', [mat(30000)], {customer: '見本 二郎'});
  const c = job('C', [mat(30000)], {customer: '見本 三郎'});
  const sale = (id: string, customer: string, jutakuJob: string, month = '2026-10') => ({id, customer, jutakuJob, staff: '', status: '見積', month, amount: 1000, tax: 100, total: 1100});
  const toku = [sale('s1', '別の名前', 'A'), sale('s2', '見本 二郎', ''), sale('s3', '見本 三郎', '', '2026-11'), sale('s4', '見本 四郎', '')];
  const m = monthPlan(planRows([a, b, c], S, toku), '2026-10');
  assert.deepEqual(m.jutaku.map((r) => [r.id, !!r.both]), [['A', true], ['C', false], ['B', true]].sort((x, y) => m.jutaku.findIndex((r) => r.id === x[0]) - m.jutaku.findIndex((r) => r.id === y[0])));
  assert.deepEqual(Object.fromEntries(m.tokutei.map((r) => [r.id, !!r.both])), {s1: true, s2: true, s4: false}); // s3 は次の月なので、この月の見本三郎には印なし
});

test('施工済・納品済：チェックした行の件数と税込を合計に出す。特定福祉用具は、手で変えていなければ状態（納品・集金）から（2026-12-09）', () => {
  const a = {...job('A', [mat(30000)]), sekoDone: true as const};
  const b = job('B', [mat(20000)]);
  const sale = (id: string, status: string) => ({id, customer: id, jutakuJob: '', staff: '', status, month: '2026-10', amount: 1000, tax: 100, total: 1100});
  const toku = [sale('s1', '見積'), sale('s2', '納品'), sale('s3', '集金'), sale('s4', '納品')];
  const m = monthPlan(planRows([a, b], {...S, tokuteiDone: {s1: true, s4: false}}, toku), '2026-10');
  assert.deepEqual(m.jutaku.map((r) => [r.id, !!r.done]), [['A', true], ['B', false]]);
  assert.deepEqual([m.jutakuSum.doneCount, m.jutakuSum.doneTotal], [1, estimateTotals(a, S).all.total]);
  assert.deepEqual(Object.fromEntries(m.tokutei.map((r) => [r.id, !!r.done])), {s1: true, s2: true, s3: true, s4: false});
  assert.deepEqual([m.tokuteiSum.doneCount, m.tokuteiSum.doneTotal, m.tokuteiSum.count], [3, 3300, 4]);
  // 状態と同じに戻したら覚えない
  assert.deepEqual(withTokuteiDone({s1: true}, toku[0], false), {});
  assert.deepEqual(withTokuteiDone({}, toku[1], false), {s2: false});
  assert.deepEqual(withTokuteiDone({s2: false}, toku[1], true), {});
});

test('特定福祉用具：まとめを読む（こわれていれば空）。次月に回した月はこのアプリの設定。住宅改修の様邸から作った案件はその様邸を開く', () => {
  assert.equal(TOKUTEI_SALES_KEY, 'taiyo-tokutei-sales-v1');
  assert.deepEqual(readTokuteiSales('{'), {rows: [], linked: [], updatedAt: 0});
  assert.deepEqual(readTokuteiSales(null).rows, []);
  const t = readTokuteiSales(summary([
    {id: 's1', customer: '見本 花子', jutakuJob: 'A', staff: '', status: '承認', month: '2026-10', amount: 39040, tax: 3904, total: 42944},
    {id: 's2', customer: '', jutakuJob: '', staff: '', status: '見積', month: '2026-10', amount: 1000, tax: 100, total: 1100},
    {id: '', month: '2026-10'},
    {id: 's3', month: 'こわれた'},
  ]));
  assert.deepEqual(t.rows.map((r) => r.id), ['s1', 's2']);
  const rows = planRows([job('A', [mat(30000)])], {...S, tokuteiSalesMonths: {s2: '2026-11'}}, t.rows);
  const toku = rows.filter((r) => r.kind === 'tokutei');
  assert.deepEqual(toku.map((r) => [r.name, r.month, r.jobId, r.status]), [['見本 花子様', '2026-10', 'A', '承認'], ['（お客様名未入力）様', '2026-11', '', '見積']]);
  const oct = monthPlan(rows, '2026-10');
  assert.equal(oct.jutaku.length, 1);
  assert.equal(oct.tokutei.length, 1);
  assert.equal(oct.tokuteiSum.total, 42944);
  assert.equal(oct.all.total, oct.jutakuSum.total + 42944);
  assert.equal(oct.all.amount, oct.jutakuSum.amount + 39040);
  assert.equal(monthPlan(rows, '2026-11').tokuteiSum.total, 1100);
});

test('受注残・進捗管理に渡すまとめ（taiyo-jutaku-sales-v1）：見積書のある様邸だけ。金額は売上見込みと同じ、事業所名は理由書の作成者の事業所、営業所は設定', () => {
  const a = job('A', [mat(30000)], {staff: '見本 次郎', salesMonth: '2026-11', shinsei: {reasonOffice: ' 見本地域包括支援センター ', reasonName: '見本 三郎'} as Job['shinsei']});
  const none = job('C', []);
  const sum = jutakuSalesSummary([a, none], {...S, officeName: '行橋営業所'}, 7);
  assert.equal(sum.updatedAt, 7);
  const t = estimateTotals(a, S).all;
  assert.deepEqual(sum.rows, [{id: 'A', customer: '見本A', staff: '見本 次郎', careOffice: '見本地域包括支援センター', careManager: '見本 三郎', month: '2026-11', amount: t.subtotal + t.overhead, tax: t.tax, total: t.total, office: '行橋営業所', done: false, doneAt: 0}]);
  // 理由書の作成者がなければ事業所名は空
  assert.equal(jutakuSalesSummary([job('B', [mat(10000)])], {...S, officeName: '行橋営業所'}).rows[0].careOffice, '');
  // 書く（仕切・利益は入れない）
  const store = new Map<string, string>();
  writeJutakuSalesSummary([a], {...S, officeName: '行橋営業所'}, {setItem: (k, v) => void store.set(k, v)});
  assert.equal(JUTAKU_SALES_KEY, 'taiyo-jutaku-sales-v1');
  assert.equal(JSON.parse(store.get(JUTAKU_SALES_KEY) ?? '{}').rows.length, 1);
  assert.ok(!/price|cost|profit|shikiri/i.test(store.get(JUTAKU_SALES_KEY) ?? ''));
});

test('一覧の売上月（ユーザーの指示「何月分かっていうのを簡単に切り替えができるように一覧表の中で…受注残に飛ばすときにも、その月の該当の月の受注残に含める」2026-10-26）', () => {
  const toku = (id: string, jutakuJob: string, month: string) => ({id, customer: '見本', jutakuJob, staff: '', status: '見積', month, amount: 1000, tax: 100, total: 1100});
  const tokutei = [toku('s1', 'A', '2026-10'), toku('s2', 'B', '2026-12'), toku('s3', '', '2026-10')];
  const a = job('A', [mat(30000)]); // 住宅改修の見積書と特定福祉用具の案件
  const b = job('B', []); // 特定福祉用具だけ
  const c = job('C', [], {salesMonth: '2026-11'}); // 申請書だけ
  // 住宅改修の見積書があれば様邸の売上見込みの月。特定福祉用具だけの様邸はその案件の月（このアプリで変えた月があればそちら）
  assert.equal(rowSalesMonth(a, tokutei, S), '2026-10');
  assert.equal(rowSalesMonth(b, tokutei, S), '2026-12');
  assert.equal(rowSalesMonth(b, tokutei, {tokuteiSalesMonths: {s2: '2027-01'}}), '2027-01');
  assert.equal(rowSalesMonth(c, tokutei, S), '2026-11');
  // ずらす：様邸の月（一覧・請求する月）と売上月を一緒に動かし、この様邸の特定福祉用具の案件も同じ月に（ほかの様邸の案件は動かさない）。
  // 売上月は請求する月と同じなら持たない（ユーザーの話「請求月と販売月は基本的には同じです。まれに違うことがあります」）
  const r = shiftSalesMonth(a, tokutei, S, 1, 9);
  assert.deepEqual([r.job.month, r.job.salesMonth, r.job.updatedAt], ['2026-11', undefined, 9]);
  assert.deepEqual(r.tokuteiMonths, {s1: '2026-11'});
  assert.deepEqual(shiftSalesMonth(b, tokutei, S, -1).tokuteiMonths, {s2: '2026-11'});
  assert.equal(shiftSalesMonth(b, tokutei, S, -1).job.month, '2026-11');
  // 売上月を請求する月とちがう月にしてあれば、そのちがいのまま両方を動かす
  assert.deepEqual([shiftSalesMonth(c, tokutei, S, 1).job.month, shiftSalesMonth(c, tokutei, S, 1).job.salesMonth], ['2026-11', '2026-12']);
  // 売上月を直す：請求する月と同じにしたら持たない（請求する月を変えると一緒に変わる）
  assert.equal(withSalesMonth(a, '2026-12').salesMonth, '2026-12');
  assert.equal(withSalesMonth(c, '2026-10').salesMonth, undefined);
  assert.equal(jutakuSalesMonth({...withSalesMonth(a, '2026-10'), month: '2026-11'}), '2026-11');
  // 請求する月を変える（請求書の「次月へ」・請求する月の欄）：売上月が同じなら一緒に、ちがう月にしてあればそのまま、同じになったら持たない
  assert.deepEqual([withBillMonth(a, '2026-11').month, jutakuSalesMonth(withBillMonth(a, '2026-11'))], ['2026-11', '2026-11']);
  assert.equal(jutakuSalesMonth(withBillMonth(c, '2026-12')), '2026-11');
  assert.equal(withBillMonth(c, '2026-11').salesMonth, undefined);
  assert.equal(shiftSalesMonth(job('D', [], {month: '2026-12'}), [], S, 1).job.month, '2027-01');
  // 受注残に渡すまとめ：住宅改修の月はずらした月、特定福祉用具はこのアプリで変えた月（tokuteiMonths）
  const sum = jutakuSalesSummary([r.job], {...S, officeName: '行橋営業所', tokuteiSalesMonths: {s1: '2026-11', x: 'こわれた'}});
  assert.equal(sum.rows[0].month, '2026-11');
  assert.deepEqual(sum.tokuteiMonths, {s1: '2026-11'});
});

test('販売見積書の売上月（ユーザーの指示「特定福祉用具に関しても、売上を10月にいれるのか、11月にするのかを選択できるようにする。仕入れの月は不要」2026-10-28）', () => {
  const toku = (id: string, jutakuJob: string, month: string) => ({id, customer: '見本', jutakuJob, staff: '', status: '見積', month, amount: 1000, tax: 100, total: 1100});
  const tokutei = [toku('s1', 'A', '2026-10'), toku('s2', 'B', '2026-10')];
  const linked = linkedTokutei('A', tokutei);
  assert.deepEqual(linked.map((r) => r.id), ['s1']);
  // 直していない（前からの）案件は、これまでどおり案件の月（納品日など）
  assert.equal(tokuteiSalesMonth(linked[0], S), '2026-10');
  // 11月にする：この様邸の案件だけ。売上見込み・一覧・受注残に渡す月もその月
  const nov = withTokuteiSalesMonth({}, linked, '2026-11');
  assert.deepEqual(nov, {s1: '2026-11'});
  const set = {...S, tokuteiSalesMonths: nov};
  assert.deepEqual(planRows([], set, tokutei).map((r) => [r.id, r.month]), [['s1', '2026-11'], ['s2', '2026-10']]);
  assert.equal(monthPlan(planRows([], set, tokutei), '2026-11').tokuteiSum.total, 1100);
  assert.equal(rowSalesMonth(job('A', []), tokutei, set), '2026-11');
  assert.deepEqual(jutakuSalesSummary([], {...set, officeName: '行橋営業所'}).tokuteiMonths, {s1: '2026-11'});
  // 案件の月に戻したら持たない（納品日を変えると一緒に変わる）。ほかの案件の月はそのまま
  assert.deepEqual(withTokuteiSalesMonth({s1: '2026-11', s2: '2026-12'}, linked, '2026-10'), {s2: '2026-12'});
  // 空・こわれた月は何もしない
  assert.deepEqual(withTokuteiSalesMonth({s1: '2026-11'}, linked, ''), {s1: '2026-11'});
  // 住宅改修の様邸の月（請求する月・売上月）は変えない
  const a = job('A', [mat(30000)]);
  assert.equal(planRows([a], set, tokutei).find((r) => r.kind === 'jutaku')?.month, '2026-10');
});

test('利益率：仕入金額を入れたときだけ（税抜の売上から）', async () => {
  const {profitRate} = await import('../../src/sasaoka/salesPlan.ts');
  assert.equal(profitRate(1000, undefined), null);
  assert.equal(profitRate(1000, 0), null);
  assert.equal(profitRate(0, 500), null);
  assert.equal(profitRate(1000, 700), 30);
  assert.equal(profitRate(3000, 2000), 33.3);
  assert.equal(profitRate(1000, 1200), -20);
});
