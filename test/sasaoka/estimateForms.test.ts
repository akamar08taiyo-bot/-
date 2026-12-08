import assert from 'node:assert/strict';
import test from 'node:test';
import {
  autoNote,
  circled,
  cutCalc,
  formForAddress,
  formLines,
  insurerForAddress,
  insurerLabel,
  jobForm,
  jobInsurer,
  lineNote,
  materialText,
  noteText,
  paginate,
  photoNumbers,
  renumberPlace,
  swapPhotoNumbers,
  placeWork,
  reiwa,
  rowUnit,
  FORM_IDS,
  formLabel,
  officeInsurer,
  estimateName,
  FORM_INFO,
  trimBlankTail,
} from '../../src/sasaoka/estimateForms.ts';
import {isBlankRow} from '../../src/sasaoka/calc.ts';
import {manualRow} from '../../src/sasaoka/rows.ts';
import type {Job, Place, Row} from '../../src/sasaoka/types.ts';

const S = {estimateRate: 0.8, estimateLaborRate: 1.5, estimateHourRate: 2500, estimateForm: 'yukuhashi'} as const;

let seq = 0;
const blank = {refId: null, code: '', maker: '', unit: '', price: 0, listPrice: 0, lengthCm: 0, pieceLengthM: 0, estPrice: null, excluded: false, estText: null, estNote: null, estAmount: null};
const mat = (name: string, listPrice: number, extra: Partial<Row> = {}): Row => ({...blank, id: `r${++seq}`, kind: 'material', name, qty: 1, listPrice, ...extra});
const lab = (price: number, qty = 1): Row => ({...blank, id: `r${++seq}`, kind: 'labor', name: '木', price, qty});
const place = (name: string, rows: Row[], extra: Partial<Place> = {}): Place => ({id: `p${++seq}`, name, rows, kind: 1, photo: 0, ...extra});

test('書式は住所の市町村から：築上町・豊前市など → 広域連合の様式、行橋市・苅田町・みやこ町 → 苅田町・行橋市・みやこ町用。分からなければ設定の書式', () => {
  assert.equal(formForAddress('福岡県京都郡みやこ町豊津1118'), 'yukuhashi'); // みやこ町は苅田町・行橋市と同じ書式
  assert.equal(formForAddress('築上郡築上町椎田'), 'kouiki');
  assert.equal(formForAddress('福岡県豊前市八屋'), 'kouiki');
  assert.equal(formForAddress('築上郡上毛町'), 'kouiki');
  assert.equal(formForAddress('築上郡吉富町'), 'kouiki');
  assert.equal(formForAddress('行橋市東大橋2-1-7'), 'yukuhashi');
  assert.equal(formForAddress('京都郡苅田町富久町'), 'yukuhashi');
  assert.equal(formForAddress('北九州市小倉南区'), 'yukuhashi'); // 北九州市の工事費見積書は苅田町・行橋市・みやこ町用と同じ表
  assert.equal(formForAddress('久留米市城南町'), 'yukuhashi'); // 久留米市（2026-11-02）の見積書は苅田町・行橋市・みやこ町と同じ
  assert.equal(formForAddress('大牟田市見本町'), null);
  assert.equal(jobForm({form: '', address: '築上町'}, S), 'kouiki');
  assert.equal(jobForm({form: 'yukuhashi', address: '築上町'}, S), 'yukuhashi'); // 選んだ書式が先
  assert.equal(jobForm({form: '', address: ''}, {estimateForm: 'kouiki'}), 'kouiki');
});

test('保険者：苅田町・行橋市・みやこ町は同じ書式（苅田町・行橋市・みやこ町用）、広域連合は広域連合用。選んだ保険者が先、なければ住所から', () => {
  assert.equal(insurerForAddress('京都郡苅田町富久町'), 'kanda');
  assert.equal(insurerForAddress('行橋市東大橋2-1-7'), 'yukuhashi');
  assert.equal(insurerForAddress('福岡県京都郡みやこ町豊津1118'), 'miyako');
  assert.equal(insurerForAddress('福岡県豊前市八屋'), 'kouiki');
  assert.equal(insurerForAddress('北九州市小倉南区'), 'kitakyushu');
  assert.equal(insurerForAddress('福岡県福岡市早良区'), 'fukuoka');
  assert.equal(insurerForAddress('久留米市城南町'), 'kurume');
  assert.equal(insurerForAddress('大牟田市見本町'), null);
  // 選んだ保険者で書式が決まる（住所・前に選んだ書式より先）
  assert.equal(jobForm({insurer: 'miyako', form: 'kouiki', address: '築上町'}, S), 'yukuhashi');
  assert.equal(jobForm({insurer: 'kouiki', form: '', address: '行橋市'}, S), 'kouiki');
  // 保険者を選ぶ前の見積書：住所から（書式と食い違わないとき）。広域連合用の書式なら広域連合。分からなければ ''
  assert.equal(jobInsurer({insurer: '', form: 'yukuhashi', address: '苅田町与原'}), 'kanda');
  assert.equal(jobInsurer({insurer: '', form: 'yukuhashi', address: '築上町椎田'}), ''); // 書式と住所が食い違う
  assert.equal(jobInsurer({insurer: '', form: 'kouiki', address: ''}), 'kouiki');
  assert.equal(jobInsurer({insurer: '', form: '', address: 'みやこ町'}), 'miyako');
  assert.equal(jobInsurer({insurer: '', form: 'yukuhashi', address: ''}), '');
  assert.equal(insurerLabel({insurer: 'kanda', form: 'yukuhashi', address: ''}, S), '苅田町');
  assert.equal(insurerLabel({insurer: '', form: 'yukuhashi', address: ''}, S), '苅田町・行橋市・みやこ町用'); // 分からなければ書式の名前
});

test('北九州市・福岡市の営業所：書式の名前はその市の名前（同じ書式）。ほかの営業所はそのまま（ユーザーの指示「北九州の事業所の場合は、デフォルトが北九州と広域の様式」2026-10-29）', () => {
  const kokura = {address: '福岡県北九州市小倉北区見本町1-1'};
  assert.equal(officeInsurer(kokura), 'kitakyushu');
  assert.equal(officeInsurer({address: '福岡県福岡市東区見本1-1'}), 'fukuoka');
  assert.equal(officeInsurer({address: '福岡県行橋市大字見本1'}), null);
  assert.equal(officeInsurer({}), null);
  assert.deepEqual(FORM_IDS.map((f) => formLabel(f, kokura)), ['北九州市用', '広域連合用']);
  assert.deepEqual(FORM_IDS.map((f) => formLabel(f, {address: '福岡県行橋市大字見本1'})), ['苅田町・行橋市・みやこ町用', '広域連合用']);
  assert.equal(insurerLabel({insurer: '', form: 'yukuhashi', address: ''}, {...S, ...kokura}), '北九州市用');
  assert.equal(insurerLabel({insurer: 'kanda', form: 'yukuhashi', address: ''}, {...S, ...kokura}), '苅田町'); // 選んだ保険者はそのまま
});

test('広域連合用：施工費は 時間×2,500円、部材は メーカー 品番 品名・定価は算出根拠に', () => {
  const job: Pick<Job, 'places'> = {
    places: [
      place('屋外', [
        mat('NTディンプルパイプ', 14400, {maker: '矢崎化工', code: 'HCDT-4000 T BBR', lengthCm: 280, pieceLengthM: 4}),
        mat('NT屋外支柱', 4600, {maker: '矢崎化工', code: 'HL7-P11 T USL', qty: 4, unit: '本'}),
        lab(5000),
        lab(1000, 2),
      ]),
      place('玄関', [], {photo: 5}), // 行のない箇所は出さない
      place('トイレ', [mat('エンドキャップ', 450, {unit: '個', qty: 2}), lab(1234)], {kind: 5}),
    ],
  };
  const lines = formLines(job, S, 'kouiki');
  assert.deepEqual(
    lines.map((l) => [l.first, l.placeName, l.work, l.photo, l.mark, l.text, l.qty, l.unit, l.unitPrice, l.amount, l.listPrice, l.rate, l.cut, l.hourly]),
    [
      // 切って使う部材は「本」で書き、数量の計算（mm で 2800mm÷4000mm＝0.7）を算出根拠に出す
      [true, '屋外', '手すり取付', 1, '材', '矢崎化工 HCDT-4000 T BBR NTディンプルパイプ', 0.7, '本', 11520, 8064, 14400, 0.8, '2800mm÷4000mm＝0.7', false],
      [false, '屋外', '手すり取付', 1, '材', '矢崎化工 HL7-P11 T USL NT屋外支柱', 4, '本', 3680, 14720, 4600, 0.8, '', false],
      // 笹岡工務店の手間 5,000＋2,000＝7,000円 ×1.5＝10,500円＝4.2時間
      [false, '屋外', '手すり取付', 1, '手', '同上施工費', 4.2, '時間', 2500, 10500, 0, null, '', true],
      [true, 'トイレ', '便器取替', 2, '材', 'エンドキャップ', 2, '個', 360, 720, 450, 0.8, '', false],
      [false, 'トイレ', '便器取替', 2, '手', '同上施工費', 1, '式', 1851, 1851, 0, null, '', false], // 1,234×1.5＝1,851円。時間で割り切れない金額は1式
    ],
  );
  // 苅田町・行橋市・みやこ町用は施工費を1式で書き、改修内容は改修の種類（手すりの取り付け）。工事名称・改修内容は改修の種類だけで決まる
  const yk = formLines(job, S, 'yukuhashi');
  assert.deepEqual(yk.map((l) => [l.work, l.qty, l.unit, l.unitPrice]).slice(0, 3), [
    ['手すりの取り付け', 0.7, '本', 11520],
    ['手すりの取り付け', 4, '本', 3680],
    ['手すりの取り付け', 1, '式', 10500],
  ]);
  assert.equal(yk[3].work, '便器の取替');
  assert.equal(placeWork({kind: 2}, 'kouiki'), '段差解消');
  assert.equal(placeWork({kind: 5}, 'yukuhashi'), '便器の取替');
  assert.equal(placeWork({kind: 6}, 'kouiki'), '付帯工事');
});

test('写真番号：入れていなければ見積書に出る箇所の順番（行のない箇所は数えない）', () => {
  const job = {places: [place('玄関', [mat('手すり', 1000)]), place('廊下', []), place('トイレ', [mat('手すり', 1000)]), place('浴室', [mat('手すり', 1000)], {photo: 9})]};
  assert.deepEqual([...photoNumbers(job, S).values()], [1, 2, 9]);
  assert.equal(circled(1), '①');
  assert.equal(circled(20), '⑳');
  assert.equal(circled(21), '(21)');
});

test('写真番号の入れ替え：①勝手口・②浴室 → ①浴室・②勝手口（見積書の順番も。写真・向きは箇所と一緒に動く）', () => {
  const kat = place('勝手口', [mat('手すり', 1000)], {photos: {before: 'ph1'}, photoEdits: {before: {rot: 90, scale: 1}}});
  const roka = place('廊下', []); // 行のない箇所（写真番号なし）は動かさない
  const yoku = place('浴室', [mat('手すり', 1000)], {photos: {after: 'ph2'}});
  const names = (ps: Place[]) => photoPlacesOf(ps).map(([n, p]) => `${n}${p.name}:${p.photos?.before ?? ''}${p.photos?.after ?? ''}`);
  const photoPlacesOf = (ps: Place[]) => {
    const nos = photoNumbers({places: ps}, S);
    return ps.filter((p) => nos.has(p.id)).map((p) => [nos.get(p.id)!, p] as const).sort((a, b) => a[0] - b[0]);
  };
  const before = [kat, roka, yoku];
  assert.deepEqual(names(before), ['1勝手口:ph1', '2浴室:ph2']);
  const swapped = swapPhotoNumbers(before, kat.id, yoku.id);
  assert.deepEqual(names(swapped), ['1浴室:ph2', '2勝手口:ph1']);
  assert.deepEqual(swapped.map((p) => p.name), ['浴室', '廊下', '勝手口']); // 見積書の順番も入れ替わる
  assert.deepEqual(swapped[2].photoEdits, {before: {rot: 90, scale: 1}});
  assert.deepEqual(names(swapPhotoNumbers(swapped, yoku.id, kat.id)), names(before)); // もう一度で元どおり
  // 手で入れた写真番号（⑤と⑨）も入れ替わる。片方だけ手で入れた番号でも
  const a = place('玄関', [mat('手すり', 1000)], {photo: 5});
  const b = place('トイレ', [mat('手すり', 1000)], {photo: 9});
  assert.deepEqual(names(swapPhotoNumbers([a, b], a.id, b.id)), ['5トイレ:', '9玄関:']);
  const c = place('居室', [mat('手すり', 1000)]);
  assert.deepEqual(names([c, b]), ['1居室:', '9トイレ:']);
  assert.deepEqual(names(swapPhotoNumbers([c, b], c.id, b.id)), ['1トイレ:', '9居室:']);
  assert.equal(swapPhotoNumbers(before, kat.id, 'none'), before);
});

test('箇所の番号を選び直す：ほかの箇所の番号ならそこへ入ってあいだがずれ、順番も番号の順に動く。順番の番号は手で入れた番号をとばす', () => {
  // ユーザーの指摘「①が勝手に7番目に動いていたり、⑤が先頭にきていたりする。数字を変えることが出来たり、変えたら順番も動くようにする」（2026-12-01）
  const off = (name: string) => ({...place(name, []), estimateOff: true}); // 見積書から外した申請書だけの箇所
  const ps = [
    place('浴室', [mat('手すり', 1000)], {photo: 5}),
    place('玄関', [mat('手すり', 1000)], {photo: 2}),
    place('玄関', [mat('手すり', 1000)], {photo: 3}),
    place('トイレ', [mat('手すり', 1000)], {photo: 4}),
    place('浴室', [mat('手すり', 1000)], {photo: 6}),
    place('浴室', [mat('手すり', 1000)], {photo: 7}),
    off('玄関～道路'),
  ];
  const shown = (xs: Place[]) => {
    const nos = photoNumbers({places: xs}, S);
    return xs.filter((p) => nos.has(p.id)).map((p) => `${nos.get(p.id)}${p.name}`);
  };
  // 順番の番号（7番目）は手で入れた⑦をとばして⑧（前は⑦が2つ）
  assert.deepEqual(shown(ps), ['5浴室', '2玄関', '3玄関', '4トイレ', '6浴室', '7浴室', '8玄関～道路']);
  // 玄関～道路を①にすると先頭へ。ほかの番号はそのまま・番号の順に並ぶ
  const one = renumberPlace(ps, ps[6].id, 1, S);
  assert.deepEqual(shown(one), ['1玄関～道路', '2玄関', '3玄関', '4トイレ', '5浴室', '6浴室', '7浴室']);
  assert.equal(one[0].estimateOff, true); // 見積書から外したままの箇所
  // ほかの箇所の番号にすると、そこへ入り、あいだの箇所は1つずつずれる（⑤浴室を②に → ②浴室・③玄関・④玄関・⑤トイレ。
  // ユーザーの指示「もともと写真１にあったものは写真２に全ての内容をずらすようにする」2026-12-07。前は ②⇔⑤ の入れ替え）
  const two = renumberPlace(one, ps[0].id, 2, S);
  assert.deepEqual(shown(two), ['1玄関～道路', '2浴室', '3玄関', '4玄関', '5トイレ', '6浴室', '7浴室']);
  // ⑧を①へ（ユーザーの例「写真8を写真１にもってきたとき」）：①〜⑦は②〜⑧へ。見積書の行も箇所と一緒に動く
  const eight = [...two, place('居室', [mat('手すり', 1000)])];
  assert.deepEqual(shown(renumberPlace(eight, eight[7].id, 1, S)), ['1居室', '2玄関～道路', '3浴室', '4玄関', '5玄関', '6トイレ', '7浴室', '8浴室']);
  assert.equal(renumberPlace(eight, eight[7].id, 1, S)[0].rows.length, 1);
  // 同じ番号・番号のない箇所・ない箇所は何もしない
  assert.equal(renumberPlace(two, ps[0].id, 2, S), two);
  const empty = place('廊下', []);
  assert.equal(renumberPlace([...two, empty], empty.id, 1, S).length, 8);
  assert.deepEqual(shown(renumberPlace([...two, empty], empty.id, 1, S)), shown(two));
  // 手で入れていない番号の箇所も、選び直したあとは番号が変わらない（前の箇所を消しても）
  const auto = [place('玄関', [mat('手すり', 1000)]), place('廊下', [mat('手すり', 1000)]), place('トイレ', [mat('手すり', 1000)])];
  const moved = renumberPlace(auto, auto[2].id, 1, S);
  assert.deepEqual(shown(moved), ['1トイレ', '2玄関', '3廊下']);
  assert.deepEqual(shown(moved.filter((p) => p.name !== '玄関')), ['1トイレ', '3廊下']);
  // 消して空いた番号のあとに箇所を足しても、番号は重ならない
  assert.deepEqual(shown([...moved.filter((p) => p.name !== '玄関'), place('浴室', [mat('手すり', 1000)])]), ['1トイレ', '3廊下', '4浴室']);
});

test('ページ分け：箇所の行はなるべく同じページに。最後のページの下4行は合計の欄', () => {
  const lines = (counts: number[]) => counts.flatMap((n, place) => Array.from({length: n}, (_, i) => ({place, i})));
  const sizes = (pages: unknown[][]) => pages.map((p) => p.length);
  assert.deepEqual(sizes(paginate(lines([3, 4]), 18)), [7]); // 1ページに入り、下に合計の4行
  assert.deepEqual(sizes(paginate(lines([10, 4]), 18)), [14]); // ちょうど14行＋合計4行
  assert.deepEqual(sizes(paginate(lines([10, 5]), 18)), [10, 5]); // 合計の欄が空かないので、最後の箇所を合計と同じページへ
  assert.deepEqual(sizes(paginate(lines([16]), 18)), [16, 0]); // 1つの箇所でいっぱいなら合計だけのページ
  assert.deepEqual(sizes(paginate(lines([3, 12]), 14)), [3, 12, 0]); // 送っても合計が入らない箇所は送らない
  assert.deepEqual(sizes(paginate(lines([10, 9]), 14)), [10, 9]); // 2つ目の箇所は次のページへ
  assert.deepEqual(sizes(paginate(lines([20]), 14)), [14, 6]); // 1ページに入らない箇所だけ分ける
  assert.deepEqual(sizes(paginate([], 14)), [0]);
});

test('部材の内容の書き方・切って使う部材の数量の計算', () => {
  assert.equal(materialText(mat('', 0)), '材料費'); // 金額だけの行
  assert.equal(materialText(mat('手すり', 0, {lengthCm: 60})), '手すり（長さ60cm）'); // 1本の長さが分からない
  const rail = mat('手すり 4m', 20000, {lengthCm: 60, pieceLengthM: 4});
  assert.equal(materialText(rail), '手すり 4m'); // 長さの計算は内容ではなく備考・算出根拠に
  // 長さは mm で書く：60cm を 4m の手すりから → 600mm÷4000mm＝0.15
  assert.equal(cutCalc(rail), '600mm÷4000mm＝0.15');
  assert.equal(cutCalc({...rail, qty: 2}), '600mm÷4000mm×2＝0.3'); // 同じ長さを2本
  assert.equal(cutCalc({...rail, lengthCm: 130}), '1300mm÷4000mm＝0.325');
  assert.equal(cutCalc({...rail, lengthCm: 62.5, pieceLengthM: 3.6}), '625mm÷3600mm＝0.174'); // 割り切れない数量は小数3けたまで書く
  assert.equal(cutCalc({...rail, lengthCm: 0}), ''); // 規格品そのまま
  // 見積の単価を手で入れた行は、掛け率を 単価÷定価 にする（「単価の金額を変更すると…備考欄の0.8が0.7になったり」2026-10-27）
  const [line] = formLines({places: [place('玄関', [{...rail, estPrice: 15000}])]}, S, 'yukuhashi');
  assert.deepEqual([line.rate, line.unitPrice, line.amount], [0.75, 15000, 2250]);
  assert.deepEqual(autoNote(line, 'yukuhashi', 2500), ['定価20,000円（4m）×0.75', '600mm÷4000mm＝0.15']);
  // 定価×率（1円未満切り捨て）で割り切れない単価は率を書かない
  const [odd] = formLines({places: [place('玄関', [{...rail, estPrice: 15555}])]}, S, 'yukuhashi');
  assert.equal(odd.rate, null);
  assert.deepEqual(autoNote(odd, 'yukuhashi', 2500), ['定価20,000円（4m）', '600mm÷4000mm＝0.15']);
});

test('見積書だけの内容・備考・施工費の金額（右に映す見積書で直したもの）', () => {
  const rail = mat('手すり 4m', 20000, {lengthCm: 60, pieceLengthM: 4, unit: '本'});
  const cap = mat('エンドキャップ', 450, {unit: '個', qty: 2, estText: 'エンドキャップ（木口用）', estNote: '定価450円\n（税抜）'});
  const wood = {...lab(1000, 2), estText: '手すり取付費', estAmount: 2500};
  const job = {places: [place('玄関', [rail, cap, wood])]};
  const [r, c, w] = formLines(job, S, 'yukuhashi');
  // 直していなければ元の内容・備考（定価8,000円（税抜）×0.8 の形。切って使う部材はかっこに1本の長さ、2行目に長さの計算）
  assert.deepEqual([r.text, r.autoText, r.note], ['手すり 4m', '手すり 4m', null]);
  assert.deepEqual(lineNote(r, 'yukuhashi', 2500), ['定価20,000円（4m）×0.8', '600mm÷4000mm＝0.15']);
  // 直した内容・備考（改行で2行）。元の内容は autoText に残る
  assert.deepEqual([c.text, c.autoText], ['エンドキャップ（木口用）', 'エンドキャップ']);
  assert.deepEqual(lineNote(c, 'yukuhashi', 2500), ['定価450円', '（税抜）']);
  assert.deepEqual(autoNote(c, 'yukuhashi', 2500), ['定価450円（税抜）×0.8']);
  // 見積の単価を手で入れた行は 単価÷定価 の率（315円 → ×0.7。400円 → 450×0.89＝400.5 の切り捨てで ×0.89）
  const capAt = (estPrice: number) => autoNote(formLines({places: [place('玄関', [{...cap, estPrice, estNote: null}])]}, S, 'yukuhashi')[0], 'yukuhashi', 2500);
  assert.deepEqual(capAt(315), ['定価450円（税抜）×0.7']);
  assert.deepEqual(capAt(400), ['定価450円（税抜）×0.89']);
  // 1本の長さが小数でも（3.6m の手すりを 90cm）
  const rail36 = formLines({places: [place('玄関', [mat('手すり 3.6m', 18000, {lengthCm: 90, pieceLengthM: 3.6})])]}, S, 'yukuhashi')[0];
  assert.deepEqual(autoNote(rail36, 'yukuhashi', 2500), ['定価18,000円（3.6m）×0.8', '900mm÷3600mm＝0.25']);
  // 施工費のまとまり：名前と金額は最初の手間の行のもの
  assert.deepEqual([w.isWork, w.text, w.autoText, w.amount, w.manualAmount, w.rowId, w.rowIds], [true, '手すり取付費', '同上施工費', 2500, true, wood.id, [wood.id]]);
  // 広域連合用：2,500円は 1時間×2,500円 と書ける
  const k = formLines(job, S, 'kouiki');
  assert.deepEqual([k[2].qty, k[2].unit, k[2].unitPrice, k[2].amount, k[2].hourly], [1, '時間', 2500, 2500, true]);
  assert.deepEqual(lineNote(k[2], 'kouiki', 2500), ['1時間2,500円×1時間']); // 「1時間2500円×1.2時間みたいな感じ」2026-10-27
  // 算出根拠も備考と同じ書き方（定価○円（4m）×0.8、2行目に長さの計算）
  assert.deepEqual(autoNote(k[0], 'kouiki', 2500), ['定価20,000円（4m）×0.8', '600mm÷4000mm＝0.15']);
  assert.deepEqual(autoNote(k[1], 'kouiki', 2500), ['定価450円（税抜）×0.8']);
  // 介護保険の対象外の行は、算出根拠（対象工事部分の欄）は空。苅田町・行橋市・みやこ町用の備考は書く
  const ex = formLines({places: [place('玄関', [{...rail, excluded: true}])]}, S, 'kouiki')[0];
  assert.deepEqual([autoNote(ex, 'kouiki', 2500), autoNote(ex, 'yukuhashi', 2500)], [[], ['定価20,000円（4m）×0.8', '600mm÷4000mm＝0.15']]);
  // 手で直す欄の最初の文字
  assert.equal(noteText(['定価20,000円（4m）×0.8', '600mm÷4000mm＝0.15']), '定価20,000円（4m）×0.8\n600mm÷4000mm＝0.15');
});

test('単位：部材リストに単位のない既製品の手すり（TOTO のインテリア・バーなど）は「本」。部品・単位を入れたものはそのまま', () => {
  const bar = mat('インテリア・バーF Lタイプ ホワイト', 18700, {maker: 'TOTO', code: 'TS136GLY66#NW1'});
  assert.equal(rowUnit(bar), '本');
  assert.equal(formLines({places: [place('トイレ', [bar])]}, S, 'yukuhashi')[0].unit, '本');
  assert.equal(rowUnit(mat('木製手すり 35φ 600mm', 4800)), '本');
  assert.equal(rowUnit(mat('φ34屋外手すりパイプ', 14000)), '本');
  assert.equal(rowUnit(mat('手すりブラケット', 2100)), ''); // 手すりの部品
  assert.equal(rowUnit(mat('インテリア・バー用エンドキャップ', 450)), '');
  assert.equal(rowUnit(mat('手すりカバー', 500)), '');
  assert.equal(rowUnit(mat('φ34エンドブラケット', 5000, {unit: '個'})), '個'); // 単位があればそれ
  assert.equal(rowUnit({...bar, unit: 'セット'}), 'セット');
  assert.equal(rowUnit(mat('手すり 4m', 20000, {lengthCm: 60, pieceLengthM: 4, unit: '個'})), '本'); // 切って使う部材は本
});

test('空白の行：何も入っていない部材の行（見積書の「＋」で入れた行）は、内容も数量・単価・金額も出さない。行の数には入る', () => {
  const blank = manualRow('material', {qty: 1});
  assert.equal(isBlankRow(blank), true);
  assert.equal(isBlankRow({...blank, name: 'エンドキャップ'}), false);
  assert.equal(isBlankRow({...blank, price: 300}), false);
  assert.equal(isBlankRow({...blank, estText: '養生'}), false);
  assert.equal(isBlankRow(manualRow('labor')), false);
  const lines = formLines({places: [place('玄関', [mat('手すり', 9000), blank, mat('ブラケット', 2100)])]}, S, 'yukuhashi');
  assert.deepEqual(lines.map((l) => [l.text, l.blank, l.amount]), [['手すり', false, 7200], ['', true, 0], ['ブラケット', false, 1680]]);
  assert.deepEqual(lineNote(lines[1], 'yukuhashi', 2500), []);
});

test('印刷・Excel：明細の終わりに残った空白の行は数えない（合計だけの2ページ目を出さない。2026-12-08）。あいだの空白の行・箇所のはじめの行は残す', () => {
  const blank = () => manualRow('material', {qty: 1});
  const per = FORM_INFO.yukuhashi.perPage;
  const items = Array.from({length: 7}, (_, i) => mat(`部材${i + 1}`, 1000));
  const lines = formLines({places: [place('玄関', [...items.slice(0, 3), blank(), ...items.slice(3), ...Array.from({length: 9}, blank)])]}, S, 'yukuhashi');
  assert.equal(lines.length, 17);
  assert.equal(paginate(lines, per).length, 2); // そのままだと合計が2ページ目に送られる
  const cut = trimBlankTail(lines);
  assert.equal(cut.length, 8); // 7行＋あいだの空白の1行
  assert.equal(cut[3].blank, true);
  assert.equal(paginate(cut, per).length, 1);
  // 空白の行だけの箇所は、はじめの行（箇所の名前が出る）を残す
  const two = trimBlankTail(formLines({places: [place('玄関', items), place('トイレ', [blank(), blank()])]}, S, 'yukuhashi'));
  assert.deepEqual(two.slice(7).map((l) => [l.placeName, l.first]), [['トイレ', true]]);
  assert.equal(trimBlankTail(cut), cut); // 切るものがなければそのまま
});

test('令和の年月日', () => {
  assert.deepEqual(reiwa('2026-10-19'), {y: 8, m: 10, d: 19});
  assert.equal(reiwa(''), null);
});

test('見積書の品名から大文字の英字だけのシリーズ名（BAUHAUS など4字以上）を外す。メーカー名（TOTO・LIXIL）・品番・色の略号は残す（2026-11-03 の指示）', () => {
  assert.equal(estimateName('BAUHAUS 35アッシュ丸棒 ディンプル付 φ35×2000mm Mオーク'), '35アッシュ丸棒 ディンプル付 φ35×2000mm Mオーク');
  assert.equal(estimateName('ＢＡＵＨＡＵＳ　丸棒'), '丸棒'); // 全角も
  assert.equal(estimateName('TOTO インテリア・バー'), 'TOTO インテリア・バー');
  assert.equal(estimateName('LIXIL 手すり'), 'LIXIL 手すり');
  assert.equal(estimateName('HDD7-4000 T LBR ディンプル'), 'HDD7-4000 T LBR ディンプル');
  const r = {id: 'r', kind: 'material' as const, refId: null, name: 'BAUHAUS セパレートブラケット', code: 'BD-01G', maker: 'マツ六', unit: '個', price: 0, qty: 1, listPrice: 1350, lengthCm: 0, pieceLengthM: 0, estPrice: null, excluded: false, estText: null, estNote: null, estAmount: null};
  assert.equal(materialText(r), 'マツ六 BD-01G セパレートブラケット');
});

test('大分の外部見積は申請書だけの箇所を表示せず、見積明細がある箇所を表示する', () => {
  const applicationOnly = place('浴室', [manualRow('material', {slot: 'rail'})]);
  const imported = place('玄関', [mat('取り込んだ部材', 1000)]);
  const draft = {places: [applicationOnly], insurer: 'oita' as const};
  for (const all of [true, false]) {
    assert.deepEqual(formLines(draft, S, 'yukuhashi', {all}), []);
    assert.deepEqual(formLines({...draft, insurer: 'yukuhashi'}, {...S, officeName: '大分営業所'}, 'yukuhashi', {all}), []);
    assert.equal(formLines({...draft, insurer: 'yukuhashi'}, S, 'yukuhashi', {all})[0].placeName, '浴室');
    const lines = formLines({...draft, places: [applicationOnly, imported]}, S, 'yukuhashi', {all});
    assert.deepEqual(lines.map((line) => line.placeName), ['玄関']);
  }
});
