import assert from 'node:assert/strict';
import test from 'node:test';
import {formLines, NO_SHINSEI, photoNumbers, renumberPlace} from '../../src/sasaoka/estimateForms.ts';
import {numberItems} from '../../src/sasaoka/madori/model.ts';
import type {Madori, MItem} from '../../src/sasaoka/madori/model.ts';
import {closePlaceGap, planHasNumber, removePlace, withMovedNumbers} from '../../src/sasaoka/placeRemove.ts';
import {deleteLine, removePlaceFromEstimate} from '../../src/sasaoka/sheetEdit.ts';
import {riyuValues} from '../../src/sasaoka/riyu.ts';
import {workItems} from '../../src/sasaoka/shinsei.ts';
import type {Job, PhotoMark, Place, Row} from '../../src/sasaoka/types.ts';

// 見本（架空）の様邸。金額は数えない（番号だけを見る）
const S = {estimateRate: 0.8, estimateLaborRate: 1.5, estimateHourRate: 2500, estimateOverheadRate: 0.1, taxRate: 0.1, estimateForm: 'yukuhashi'} as const;
let seq = 0;
const blank = {refId: null, code: '', maker: '', unit: '本', price: 0, listPrice: 0, lengthCm: 0, pieceLengthM: 0, estPrice: null, excluded: false, estText: null, estNote: null, estAmount: null};
const mat = (name: string): Row => ({...blank, id: `r${++seq}`, kind: 'material', name, qty: 1});
const place = (name: string, extra: Partial<Place> = {}): Place => ({id: `p${++seq}`, name, rows: [mat('手すり')], kind: 1, photo: 0, ...extra});
const num = (extra: Partial<MItem>): MItem => ({id: `m${++seq}`, kind: 'num', x: 0, y: 0, w: 0, h: 0, ...extra});
const text = (t: string): PhotoMark => ({id: `t${++seq}`, kind: 'text', x1: 0, y1: 0, x2: 0.1, y2: 0.1, line: '', width: 1, dash: 'solid', fill: '', text: t, size: 12, color: 'FF0000'});
const madori = (items: MItem[]): Madori => ({module: 910, snap: 2, floors: [{id: 'f1', name: '1階', items}], showDims: false, showArea: false, optRev: 2, updatedAt: 1} as Madori);
const job = (places: Place[], extra: Partial<Job> = {}): Job => ({
  id: 'j1', month: '2026-12', customer: '見本　花子', suffix: '様邸', staff: '', date: '', address: '福岡県行橋市中央1-1', note: '', insuredNo: '',
  insurer: 'yukuhashi', form: 'yukuhashi', overhead: null, overheadTarget: null, shikiri: false, places, shinsei: {...NO_SHINSEI}, createdAt: 1, updatedAt: 1, ...extra,
});
const shown = (j: Pick<Job, 'places'>) => {
  const nos = photoNumbers(j, S);
  return j.places.filter((p) => nos.has(p.id)).map((p) => `${nos.get(p.id)}${p.name}`);
};

test('申請書の箇所を消すと、うしろの番号を詰める：①〜⑤で③を消すと④→③・⑤→④（見積書・写真貼付用紙・理由書・平面図も）', () => {
  // ユーザーの指示「1.2.3.4.5まで工事があるとして、3番が不要になった場合 4番が3番になり、5番が4番になる。見積書などについても、同様に、
  // 4番を3番にしてずらす。他の平面図や理由書なども全て同様。」（2026-12-10）
  const ps = ['玄関', '廊下', 'トイレ', '浴室', '居室'].map((n) => place(n));
  // 番号を選び直した・取り込んだあとの箇所（手で入れた番号＝photo を持つ）。前はこの番号が残り ①②④⑤ になった
  const pinned = renumberPlace(renumberPlace(ps, ps[4].id, 1, S), ps[4].id, 5, S);
  assert.deepEqual(shown({places: pinned}), ['1玄関', '2廊下', '3トイレ', '4浴室', '5居室']);
  assert.ok(pinned.every((p) => p.photo > 0));
  const plan = madori([num({place: ps[0].id}), num({n: 2}), num({n: 3}), num({}), num({n: 5}), {...num({}), kind: 'rail', place: ps[2].id}]);
  const before = job(pinned, {madori: plan, planMarks: [text('①'), text('③'), text('④'), text('⑤'), {...text('メモ')}]});
  // ④は置いた順の自動の番号
  const order = (m: Madori, j: Job) => {
    const nums = numberItems(m.floors, (id) => photoNumbers(j, S).get(id));
    return m.floors[0].items.filter((it) => it.kind === 'num').map((it) => nums.get(it.id));
  };
  assert.deepEqual(order(plan, before), [1, 2, 3, 4, 5]);
  assert.equal(planHasNumber(before, ps[2].id, S), true);

  const after = removePlace(before, ps[2].id, S);
  assert.deepEqual(shown(after), ['1玄関', '2廊下', '3浴室', '4居室']);
  // 見積書の改修場所の①②も同じ番号（formLines の photo）
  assert.deepEqual(formLines(after, S, 'yukuhashi').filter((l) => l.first).map((l) => `${l.photo}${l.placeName}`), ['1玄関', '2廊下', '3浴室', '4居室']);
  // 申請書の改修の内容（写真貼付用紙・平面図の下の欄も同じ workItems）
  assert.deepEqual(workItems(after, S).map((w) => w.line.split('　')[0]), ['①玄関', '②廊下', '③浴室', '④居室']);
  // 理由書の④改修項目（①玄関・②廊下…）
  const riyu = JSON.stringify(riyuValues(after, S, '2026-12-10'));
  assert.ok(riyu.includes('③浴室') && riyu.includes('④居室') && !riyu.includes('⑤') && !riyu.includes('トイレ'), riyu);
  // 平面図のタブの番号：③は消え、④→③・⑤→④（手で決めた番号も自動の番号も）。①は箇所につないだまま。手すりの棒はそのまま
  const items = after.madori!.floors[0].items;
  assert.equal(items.length, 5);
  assert.deepEqual(order(after.madori!, after), [1, 2, 3, 4]);
  assert.equal(items[0].place, ps[0].id);
  assert.equal(items.at(-1)!.kind, 'rail');
  // 申請書の平面図の枠の書き込み：③は消え、④→③・⑤→④。番号でない文字はそのまま
  assert.deepEqual(after.planMarks!.map((m) => m.text), ['①', '③', '④', 'メモ']);
  assert.equal(planHasNumber(after, ps[3].id, S), true);
});

test('自動の番号の箇所・まざった番号・番号のない箇所・同じ番号が2つ・ない箇所', () => {
  // 自動の番号（手で入れていない）だけ：今までどおり詰まる
  const ps = ['玄関', '廊下', 'トイレ'].map((n) => place(n));
  assert.deepEqual(shown(removePlace(job(ps), ps[0].id, S)), ['1廊下', '2トイレ']);
  // 手で入れた番号と自動の番号がまざっていても続く
  const mixed = [place('玄関'), place('廊下', {photo: 2}), place('トイレ'), place('浴室', {photo: 4})];
  assert.deepEqual(shown({places: mixed}), ['1玄関', '2廊下', '3トイレ', '4浴室']);
  assert.deepEqual(shown(removePlace(job(mixed), mixed[1].id, S)), ['1玄関', '2トイレ', '3浴室']);
  // 番号のない箇所（行も申請書の内容もない）を消しても、ほかの番号は変わらない
  const none = place('廊下', {rows: []});
  const withNone = [place('玄関', {photo: 1}), none, place('浴室', {photo: 2})];
  assert.deepEqual(shown(removePlace(job(withNone), none.id, S)), ['1玄関', '2浴室']);
  // 同じ番号の箇所がもう1つあれば、番号は詰めない（その番号はまだある）
  const twin = [place('玄関', {photo: 1}), place('玄関', {photo: 2}), place('廊下', {photo: 2}), place('浴室', {photo: 3})];
  assert.deepEqual(shown(removePlace(job(twin), twin[1].id, S)), ['1玄関', '2廊下', '3浴室']);
  // ない箇所は何もしない
  const j = job(ps);
  assert.equal(removePlace(j, 'no-such', S), j);
  // まだ残っているときは closePlaceGap は何もしない
  assert.equal(closePlaceGap(j, j, ps[0].id, S), j);
  // 番号の書き込みが (21) 以上でも詰める
  const many = Array.from({length: 22}, (_, i) => place(`箇所${i + 1}`));
  const big = removePlace(job(many, {planMarks: [text('(21)'), text('(22)'), text('⑳')]}), many[0].id, S);
  assert.deepEqual(big.planMarks!.map((m) => m.text), ['⑳', '(21)', '⑲']);
  assert.equal(shown(big).at(-1), '21箇所22');
});

test('見積書で名前のない箇所の行を全部消して箇所ごと消えたときも、うしろの番号を詰める。申請書に残る箇所は番号をそのまま', () => {
  const ps = [place('玄関', {photo: 1}), place('', {photo: 2}), place('浴室', {photo: 3})];
  const gone = deleteLine(job(ps), ps[1].rows[0].id);
  assert.deepEqual(gone.places.map((p) => p.name), ['玄関', '浴室']);
  assert.deepEqual(shown(gone), ['1玄関', '2浴室']);
  // 名前のある箇所は見積書から外すだけ（申請書に残る＝番号もそのまま。見積書は①③）
  const kept = removePlaceFromEstimate(job(ps), ps[0].id);
  assert.deepEqual(shown(kept), ['1玄関', '2', '3浴室']);
});

test('箇所の番号を動かすと、平面図の番号（つないでいない番号・書き込みの①②…）も箇所と一緒に動く', () => {
  // 2026-12-13 のデバッグ：①玄関 ②浴室 ③トイレ で トイレを①にすると、箇所は ①トイレ ②玄関 ③浴室 になるのに、図の番号は ①②③ のままで、
  // 図の玄関の所の ① が「トイレ」を指した
  const ps = ['玄関', '浴室', 'トイレ'].map((n) => place(n));
  const plan = madori([num({x: 100}), num({x: 5000, n: 2}), num({x: 9000, n: 3}), num({x: 1, place: ps[1].id})]);
  const before = job(ps, {madori: plan, planMarks: [text('①'), text('②'), text('③'), text('メモ')]});
  const after = withMovedNumbers(before, renumberPlace(before.places, ps[2].id, 1, S), S);
  assert.deepEqual(shown(after), ['1トイレ', '2玄関', '3浴室']);
  const nums = numberItems(after.madori!.floors[0] ? after.madori!.floors : [], (id) => photoNumbers(after, S).get(id));
  // 図の玄関の所（x=100）は ②、浴室の所（x=5000）は ③、トイレの所（x=9000）は ①。浴室につないだ番号は箇所の番号（③）のまま
  assert.deepEqual(after.madori!.floors[0].items.map((it) => [it.x, nums.get(it.id)]), [[100, 2], [5000, 3], [9000, 1], [1, 3]]);
  assert.equal(after.madori!.floors[0].items[3].place, ps[1].id);
  assert.deepEqual(after.planMarks!.map((m) => m.text), ['②', '③', '①', 'メモ']);
  // 番号が変わらないときは図に手を付けない
  assert.equal(withMovedNumbers(before, before.places, S), before);
  const same = withMovedNumbers(before, before.places.map((p) => ({...p})), S);
  assert.equal(same.madori, before.madori);
  assert.equal(same.planMarks, before.planMarks);
});

test('行を全部消したら、手で入れた諸経費も消す（あとで行を入れたら、また自動の諸経費）', () => {
  const p = place('玄関');
  const j = job([p], {overhead: 5000, overheadTarget: 3000});
  const gone = deleteLine(j, p.rows[0].id);
  assert.equal(gone.overhead, null);
  assert.equal(gone.overheadTarget, null);
  // 行が残っているうちは、そのまま
  const two = place('浴室');
  const kept = deleteLine(job([p, two], {overhead: 5000}), p.rows[0].id);
  assert.equal(kept.overhead, 5000);
});
