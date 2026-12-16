import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {strFromU8, unzipSync, zipSync} from 'fflate';
import {estimateTotals} from '../../src/sasaoka/calc.ts';
import {estimateXlsx} from '../../src/sasaoka/estimateXlsx.ts';
import {DEFAULT_PLACES, defaultSettings, OFFICES, settingsForOffice} from '../../src/sasaoka/defaults.ts';
import {MARK_INFO, NO_SHINSEI} from '../../src/sasaoka/estimateForms.ts';
import {areaInsurerNo, INSURER_AREAS, insurerNoOf} from '../../src/sasaoka/insurerNumbers.ts';
import {ageOn, boxLabels, checkBoxes, cityRest, fillShinsei, flowLines, placeCounts, fixedPitch, hangLines, hangPrefixes, indentOf, lengthsShown, splitNumber, fukuokaInsurerNo, fukuokaWard, insurerCheckDigit, fitLinesSize, insuredBoxes, kindNamesOf, NOTE_GAP, NOTE_INSET, oneRowPt, padInsuredNo, parseWorkLine, photoDay, photoNoteLayout, photoNoteLines, photoNotePt, photoNoteText, photoPlacement, placeBox, planPlacement, rangeBox, readShinsei, SHINSEI, sheetLayout, sheetWanted, shinseiCare, shinseiCost, styleParts, shinseiFileName, shinseiKinds, shinseiMarkKeys, sheetLines, shinseiPhotos, shinseiValues, shinseiWorks, workItems, workText} from '../../src/sasaoka/shinsei.ts';
import {KK_CELLS} from '../../src/sasaoka/shinsei/kitakyushuCells.ts';
import {NO_RIYU, shinseiBookValues} from '../../src/sasaoka/riyu.ts';
import {printLabels, shinseiPreview} from '../../src/sasaoka/shinseiPreview.ts';
import type {PvPage} from '../../src/sasaoka/shinseiPreview.ts';
import {cleanSettings} from '../../src/sasaoka/storage.ts';
import {cleanMarks, stampMark} from '../../src/sasaoka/photoMarks.ts';
import {TEXTURES, textureColor, texturePng} from '../../src/sasaoka/textures.ts';
import type {Insurer, Job, PhotoMark, Place, Row, ShinseiInfo, ShinseiMarks} from '../../src/sasaoka/types.ts';

const RATES = {estimateRate: 0.8, estimateLaborRate: 1.5, estimateOverheadRate: 0.1, taxRate: 0.1};
const blank = {code: '', maker: '', unit: '', price: 0, listPrice: 0, lengthCm: 0, pieceLengthM: 0, estPrice: null, excluded: false, estText: null, estNote: null, estAmount: null};
let seq = 0;
const mat = (name: string, extra: Partial<Row> = {}): Row => ({...blank, id: `r${++seq}`, kind: 'material', refId: null, name, qty: 1, listPrice: 10000, ...extra});
const lab = (price: number): Row => ({...blank, id: `r${++seq}`, kind: 'labor', refId: null, name: '木', price, qty: 1});
const place = (name: string, rows: Row[], extra: Partial<Place> = {}): Place => ({id: `p${++seq}`, name, rows, kind: 1, photo: 0, ...extra});

const job = (extra: Partial<Job> = {}): Job => ({
  id: 'j1',
  month: '2026-10',
  customer: '山田 太郎',
  suffix: '様邸',
  staff: '久保 匠史',
  date: '',
  address: '福岡県京都郡苅田町富久町1-1',
  note: '',
  insuredNo: '0000366989',
  insurer: 'kanda',
  form: 'yukuhashi',
  overhead: null,
  overheadTarget: null,
  shikiri: true,
  places: [
    place('浴室', [mat('木の手すり 35φ 4m', {lengthCm: 60, pieceLengthM: 4}), lab(2000)]),
    place('廊下', []), // 行のない箇所は見積書に出ないので書かない
    place('玄関', [mat('木の手すり 35φ 4m', {lengthCm: 40, pieceLengthM: 4}), mat('木の手すり 35φ 4m', {lengthCm: 60, pieceLengthM: 4, qty: 2})], {photo: 5}),
    place('トイレ', [mat('段差解消スロープ')], {kind: 2}),
  ],
  createdAt: 1,
  updatedAt: 1,
  ...extra,
});

const KANDA = new Uint8Array(readFileSync(new URL('../../src/sasaoka/shinsei/kanda.xltx', import.meta.url)));
const YUKUHASHI = new Uint8Array(readFileSync(new URL('../../src/sasaoka/shinsei/yukuhashi.xltx', import.meta.url)));
const MIYAKO = new Uint8Array(readFileSync(new URL('../../src/sasaoka/shinsei/miyako.xltx', import.meta.url)));
const KOUIKI = new Uint8Array(readFileSync(new URL('../../src/sasaoka/shinsei/kouiki.xltx', import.meta.url)));
const FUKUOKA = new Uint8Array(readFileSync(new URL('../../src/sasaoka/shinsei/fukuoka.xltx', import.meta.url)));
const KITAKYUSHU = new Uint8Array(readFileSync(new URL('../../src/sasaoka/shinsei/kitakyushu.xltx', import.meta.url)));
const KURUME = new Uint8Array(readFileSync(new URL('../../src/sasaoka/shinsei/kurume.xltx', import.meta.url)));
const IIZUKA = new Uint8Array(readFileSync(new URL('../../src/sasaoka/shinsei/iizuka.xltx', import.meta.url)));
const OITA = new Uint8Array(readFileSync(new URL('../../src/sasaoka/shinsei/oita.xltx', import.meta.url)));

/** シート名 → そのシートの XML */
function sheets(bytes: Uint8Array): {files: Record<string, Uint8Array>; byName: Map<string, string>} {
  const files = unzipSync(bytes);
  const wb = strFromU8(files['xl/workbook.xml']);
  const rels = strFromU8(files['xl/_rels/workbook.xml.rels']);
  const byName = new Map<string, string>();
  for (const m of wb.matchAll(/<sheet [^>]*name="([^"]*)"[^>]*r:id="([^"]+)"/g)) {
    const target = new RegExp(`Id="${m[2]}"[^>]*Target="([^"]+)"`).exec(rels)?.[1] ?? '';
    byName.set(m[1], strFromU8(files[`xl/${target}`]));
  }
  return {files, byName};
}
const cell = (xml: string, ref: string) => new RegExp(`<c r="${ref}"[^>]*?(?:/>|>([\\s\\S]*?)</c>)`).exec(xml)?.[0] ?? '';
/** 欄の文字（inlineStr）。空なら '' */
const txt = (xml: string, ref: string) => (/<t[^>]*>([\s\S]*?)<\/t>/.exec(cell(xml, ref))?.[1] ?? '').replace(/&#10;/g, '\n');
/** 欄の文字（原本の共有の文字も）。原本の字を確かめるとき */
const stxt = (files: Record<string, Uint8Array>, xml: string, ref: string) => {
  const c = cell(xml, ref);
  if (!/\st="s"/.test(c)) return txt(xml, ref);
  const i = Number(/<v>(\d+)<\/v>/.exec(c)?.[1] ?? -1);
  const si = [...strFromU8(files['xl/sharedStrings.xml']).matchAll(/<si>([\s\S]*?)<\/si>/g)][i]?.[1] ?? '';
  return [...si.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((t) => t[1]).join('').replace(/&#10;/g, '\n');
};
const digitsOf = (xml: string, refs: string[]) => refs.map((r) => txt(xml, r)).join('');
const row = (col: string, n: number, r: number) => Array.from({length: n}, (_, i) => {
  const c = [...col].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) + i;
  const name = (k: number): string => (k <= 0 ? '' : name(Math.floor((k - 1) / 26)) + String.fromCharCode(65 + ((k - 1) % 26)));
  return `${name(c)}${r}`;
});

test('改修の内容・箇所及び規模：「①浴室　手すりの取り付け　L=600mm」（写真番号・改修場所・改修の種類の名前・寸法。手すりの長さは入れなければ見積書の使う長さ）', () => {
  assert.deepEqual(shinseiWorks(job(), RATES), ['①浴室　手すりの取り付け　L=600mm', '⑤玄関　手すりの取り付け　L=400mm×600mm×600mm', '③トイレ　段差の解消']);
  assert.deepEqual(insuredBoxes('0000366989'), [...'0000366989']);
  assert.deepEqual(insuredBoxes('３６６９８９'), [...'0000366989']); // 全角でもよい。足りなければ右に寄せ、空いた左のマスは 0
  assert.deepEqual(insuredBoxes('12345'), [...'0000012345']);
  assert.deepEqual(insuredBoxes(''), Array(10).fill('')); // 番号がなければ空のまま
  // 番号の欄で確定したとき：右に詰めて空いた左は 0（数字がなければ打ったまま、10けたより長ければ数字のまま）
  assert.deepEqual(['366989', '３６６９８９', ' 0000366989 ', '12-345', '', '未定', '123456789012'].map((v) => padInsuredNo(v)), ['0000366989', '0000366989', '0000366989', '0000012345', '', '未定', '123456789012']);
  assert.equal(shinseiFileName(SHINSEI.kanda!, job(), '2026-10-21'), '山田太郎様住宅改修申請書.xlsx'); // ユーザーの指示「山田花子様住宅改修申請書」
  // 改修の種類ごと（住宅改修内訳明細書の行）：申請書と同じ書き方。写真番号 → 改修場所（写真貼付用紙）
  const kinds = shinseiKinds(job(), RATES);
  assert.equal(kinds.length, 6);
  assert.deepEqual(kinds[0], {places: '浴室・玄関', works: ['①浴室　手すりの取り付け　L=600mm', '⑤玄関　手すりの取り付け　L=400mm×600mm×600mm']});
  assert.deepEqual(kinds[1], {places: 'トイレ', works: ['③トイレ　段差の解消']});
  assert.deepEqual(kinds.slice(2), [0, 0, 0, 0].map(() => ({places: '', works: []})));
  assert.deepEqual(shinseiPhotos(job(), RATES), {1: '浴室', 5: '玄関', 3: 'トイレ'});
  // 長さは見積書の切って使う部材の使う長さ（補強板・ベースプレートはのぞく）。段差の解消・床材の変更などは種類の名前
  const more = job({
    places: [
      place('廊下', [
        mat('BAUHAUS 35アッシュ丸棒 ディンプル付 φ35×4000mm Mオーク', {code: 'BD-134', lengthCm: 160, pieceLengthM: 4}),
        mat('木製ベースプレート 120mm幅', {code: 'BH-422', lengthCm: 170, pieceLengthM: 4}),
        mat('35コーナーブラケット', {code: 'BD-13G'}),
      ]),
      place('玄関', [mat('木製踏台 DX 1段 15')], {kind: 2}),
      place('浴室', [mat('インテリア・バーF Lタイプ ホワイト', {code: 'TS136GLU66'})]),
      place('居室', [mat('クッションフロア')], {kind: 3}),
    ],
  });
  assert.deepEqual(
    shinseiKinds(more, RATES).map((k) => k.works),
    [['①廊下　手すりの取り付け　L=1600mm', '③浴室　手すりの取り付け'], ['②玄関　段差の解消'], ['④居室　床材の変更'], [], [], []],
  );
  // 申請書のタブで入れた寸法（ユーザーの指示）：手すりは長さ（見積書の長さより先）・高さ（任意）、段差の解消は「W600mm D350mm H150mm」。そのほかは次の行
  const sized = job({
    places: [
      place('玄関', [mat('木の手すり 35φ 4m', {lengthCm: 60, pieceLengthM: 4})], {dims: {l: '800', h: '750'}}),
      place('屋外', [mat('木製踏台 DX 1段 15')], {kind: 2, dims: {w: '600', d: '350', h: '150'}}),
      place('トイレ', [mat('L型手すり')], {dims: {l: '６００，８５０mm'}, shinseiText: '木製'}), // 全角・区切り・mm を打っても
      place('浴室', [mat('段差解消スロープ')], {kind: 2, dims: {w: '700'}}),
    ],
  });
  assert.deepEqual(shinseiWorks(sized, RATES), [
    '①玄関　手すりの取り付け　L=800mm H=750mm',
    '②屋外　段差の解消　W600mm D350mm H150mm',
    '③トイレ　手すりの取り付け　L=600mm×850mm',
    '　　　　 木製', // そのほかは次の行に、改修の種類（手すりの取り付け）の頭にそろえて下げる（ＭＳ Ｐゴシックの幅で「③トイレ　」と同じ幅。2026-10-30）
    '④浴室　段差の解消　W700mm',
  ]);
  assert.deepEqual(shinseiKinds(sized, RATES)[1].works, ['②屋外　段差の解消　W600mm D350mm H150mm', '④浴室　段差の解消　W700mm']); // 内訳明細書も同じ
  // 「1,600」は3けた区切り（長さ1つ）、「600,850」は長さ2つ
  assert.deepEqual(shinseiWorks(job({places: [place('廊下', [mat('L型手すり')], {dims: {l: '1,600'}}), place('居室', [mat('L型手すり')], {dims: {l: '600,850'}})]}), RATES), ['①廊下　手すりの取り付け　L=1600mm', '②居室　手すりの取り付け　L=600mm×850mm']);
  // cm・m で打った数は mm に。前に打った「L=」「H=」は外す（「L=60cmmm」「L=L=600mm」にしない）
  const dims = (d: Place['dims'], kind = 1) => workText({kind, rows: [], dims: d});
  assert.equal(dims({l: '60cm', h: '80cm'}), '手すりの取り付け　L=600mm H=800mm');
  assert.equal(dims({l: '0.6m', h: 'H=８００ｍｍ'}), '手すりの取り付け　L=600mm H=800mm');
  assert.equal(dims({l: 'L=600'}), '手すりの取り付け　L=600mm');
  assert.equal(dims({l: '60 cm×85cm'}), '手すりの取り付け　L=600mm×850mm');
  assert.equal(dims({l: '60×85cm'}), '手すりの取り付け　L=600mm×850mm'); // 単位が最後にだけあれば全部 cm
  assert.equal(dims({l: '６０センチ'}), '手すりの取り付け　L=600mm');
  assert.equal(dims({w: '60cm', d: 'D350', h: '15 cm'}, 2), '段差の解消　W600mm D350mm H150mm');
  assert.equal(dims({l: '600〜700mm'}), '手すりの取り付け　L=600〜700mm'); // 数でないものは打ったまま（うしろの mm は外す）
});

test('苅田町の申請書：事前申請書の氏名・住所・被保険者番号（10マス）・改修の内容に入れる。ほかのシート・欄は原本のまま', () => {
  const out = fillShinsei(KANDA, SHINSEI.kanda!, shinseiValues(job(), RATES));
  const {files, byName} = sheets(out);
  const orig = sheets(KANDA);
  // シートは15枚のまま（消さない）。テンプレートはふつうのブックにする
  assert.deepEqual([...byName.keys()], [...orig.byName.keys()]);
  assert.equal(byName.size, 15);
  assert.match(strFromU8(files['[Content_Types].xml']), /spreadsheetml\.sheet\.main\+xml/);
  assert.match(strFromU8(files['xl/workbook.xml']), /<calcPr fullCalcOnLoad="1"/);
  const pre = byName.get('事前申請書')!;
  assert.match(cell(pre, 'J7'), /^<c r="J7" s="233" t="inlineStr"><is><t xml:space="preserve">山田 太郎<\/t><\/is><\/c>$/);
  assert.match(cell(pre, 'J11'), /福岡県京都郡苅田町富久町1-1/);
  assert.equal([...'XYZ'].map((c) => cell(pre, `${c}6`)).concat(['AA6', 'AG6'].map((r) => cell(pre, r))).map((c) => /<t[^>]*>(\d)<\/t>/.exec(c)?.[1]).join(''), '00009');
  assert.equal(txt(pre, 'J14'), '①浴室　手すりの取り付け　L=600mm\n⑤玄関　手すりの取り付け　L=400mm×600mm×600mm\n③トイレ　段差の解消');
  assert.match(cell(pre, 'J14'), /L=600mm&#10;⑤玄関/); // 改行は &#10;（LibreOffice・スマホのプレビューでも改行する）
  // 事後申請書は事前申請書を参照する式。保存しておく答えも同じにする（スマホのプレビュー用）
  const post = byName.get('事後申請書')!;
  assert.match(cell(post, 'I7'), /<f>事前申請書!J7<\/f><v>山田 太郎<\/v>/);
  assert.match(cell(post, 'AF6'), /<f>事前申請書!AG6<\/f><v>9<\/v>/);
  // 転記した欄のほかは原本と同じ（式・図形・平面図・写真・承諾書・委任状のシート）
  const changed = Object.keys(files).filter((k) => strFromU8(files[k]) !== strFromU8(orig.files[k] ?? new Uint8Array()));
  // 平面図（sheet6）は表題の氏名と、下の空いた所の工事内容のテキストボックス（drawing4）。
  // 事前申請書・事後申請書の図形（drawing1・2）は元号の丸（選んでいなければ昭和。ユーザーの指示「昭和がデフォルトにする」）。
  // 写真番号①③⑤の写真の用紙（sheet7・9・11）は、改修箇所・実施した工事種類の□（その写真番号の箇所を■）。
  // 委任状（sheet5。特定福祉用具と同じ委任状）は委任者の住所だけ（2026-10-27）
  assert.deepEqual(changed.sort(), [
    '[Content_Types].xml',
    'xl/drawings/drawing1.xml',
    'xl/drawings/drawing2.xml',
    'xl/drawings/drawing4.xml',
    'xl/workbook.xml',
    'xl/worksheets/sheet1.xml',
    'xl/worksheets/sheet11.xml',
    'xl/worksheets/sheet2.xml',
    'xl/worksheets/sheet5.xml',
    'xl/worksheets/sheet6.xml',
    'xl/worksheets/sheet7.xml',
    'xl/worksheets/sheet9.xml',
  ]);
  const proxy = byName.get('委任状')!;
  assert.equal(txt(proxy, 'A32'), '　　　　委任者　住　所　　福岡県京都郡苅田町富久町1-1');
  assert.equal(txt(proxy, 'A36'), txt(orig.byName.get('委任状')!, 'A36')); // 氏名は自筆（原本のまま）
  assert.equal(txt(byName.get('平面図  (2)')!, 'C2'), '山田 太郎');
  const legend = strFromU8(files['xl/drawings/drawing4.xml']);
  assert.match(legend, /<xdr:cNvSpPr txBox="1"\/>/);
  assert.deepEqual([...legend.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]), ['①浴室　手すりの取り付け　L=600mm', '⑤玄関　手すりの取り付け　L=400mm×600mm×600mm', '③トイレ　段差の解消']);
  const strip = (x: string) => x.replace(/<c r="[A-Z]+\d+"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g, '');
  assert.equal(strip(pre), strip(orig.byName.get('事前申請書')!)); // 欄のほか（罫線・結合・印刷の範囲など）はそのまま
});

test('苅田町の原本：事後申請書の被保険者番号（事前申請書を参照する式）に、前の方の番号の数字が残っていない（式の値はどれも 0）', () => {
  const xml = sheets(KANDA).byName.get('事後申請書')!;
  const cached = ['W', 'X', 'Y', 'Z', 'AA', 'AB', 'AC', 'AD', 'AE', 'AF'].map((c) => /<v>([^<]*)<\/v>/.exec(cell(xml, `${c}6`))?.[1]);
  assert.deepEqual(cached, Array(10).fill('0'));
});

test('苅田町の写真の用紙：改修箇所・実施した工事種類の□は、その写真番号の箇所・改修の種類を■に（一覧にない場所は「■勝手口」）。撮影日も書く', () => {
  const j = job({places: [...job().places, place('勝手口', [mat('L型手すり')], {photoDates: {before: '2026-10-01', after: '2026-11-20'}})]});
  const {files, byName} = sheets(fillShinsei(KANDA, SHINSEI.kanda!, shinseiValues(j, RATES)));
  const strings = [...strFromU8(files['xl/sharedStrings.xml']).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    [...m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((t) => t[1].replace(/\r\n/g, '\n')).join(''),
  );
  // 欄の文字（共有の文字か、書いた文字）
  const text = (xml: string, ref: string) => {
    const shared = new RegExp(`<c r="${ref}"[^>]*t="s"[^>]*><v>(\\d+)</v>`).exec(xml)?.[1];
    return shared === undefined ? txt(xml, ref) : strings[Number(shared)];
  };
  const byNo = new Map([...byName].filter(([name]) => name.startsWith('1 ')).map(([, xml]) => [text(xml, 'G42').replace('写真番号', ''), xml]));
  assert.equal(byNo.size, 9);
  const at = (no: string, ref: string) => text(byNo.get(no)!, ref);
  // ①浴室（手すり）・③トイレ（段差の解消）・④勝手口（一覧にない）・⑤玄関
  assert.equal(at('①', 'B2'), '□廊下　□階段　□台所　□居間・食堂　□寝室　□洗面・脱衣室　■浴室　□トイレ\n□玄関　□玄関～道路　□その他（　　　）');
  assert.ok(at('①', 'B4').startsWith('■手すりの取り付け　□(2)段差の解消　□(3)'));
  assert.ok(at('③', 'B2').includes('■トイレ') && at('③', 'B2').split('■').length === 2);
  assert.ok(at('③', 'B4').startsWith('□手すりの取り付け　■(2)段差の解消　□(3)'));
  assert.ok(at('④', 'B2').endsWith('□玄関　□玄関～道路　■勝手口'));
  assert.ok(at('⑤', 'B2').includes('■玄関　□玄関～道路'));
  // 撮影日（改修前 D6・改修後 D23）。日付のない写真番号も、写真番号の順で最初に入っている日付（一覧の改修前日付・改修後日付）
  assert.deepEqual([at('④', 'D6'), at('④', 'D23')], ['令和8年10月1日', '令和8年11月20日']);
  assert.deepEqual([at('①', 'D6'), at('①', 'D23')], ['令和8年10月1日', '令和8年11月20日']);
  // 箇所のない写真番号の用紙（②⑥〜⑨）は原本のまま
  assert.ok(at('②', 'B4').startsWith('🔳手すりの取り付け　□(2)段差の解消　□(3)'));
  assert.ok(at('②', 'B2').includes('□その他（　　　）'));
  assert.ok(!strings.some((s) => s.includes('手摺')));
});

test('改修前日付・改修後日付：入っていなければ改修前は当日・改修後は空（原本のまま）。写真の日付が入っていれば、写真番号の順で最初の日付', () => {
  // ユーザーの指示「改修前は当日デフォルト」「改修後はデフォルト空白」「日付入り写真を添付した場合は、その日付に合わせて自動入力（優先）」（2026-10-22）
  const plain = job();
  assert.deepEqual([photoDay(plain, RATES, 'before', '2026-10-22'), photoDay(plain, RATES, 'after', '2026-10-22')], ['2026-10-22', '']);
  const v = shinseiValues(plain, RATES, '2026-10-22');
  assert.deepEqual(Object.values(v.photoDates ?? {}), [{before: '2026-10-22'}, {before: '2026-10-22'}, {before: '2026-10-22'}]);
  const {byName} = sheets(fillShinsei(KANDA, SHINSEI.kanda!, v));
  const first = [...byName].find(([name]) => name === '1 ')![1];
  assert.equal(txt(first, 'D6'), '令和8年10月22日');
  assert.ok(!/<c r="D23"[^>]*t="(?:inlineStr|str)"/.test(first)); // 改修後は書かない（原本のまま）
  // ⑤玄関の写真の日付（改修前 9月17日）が入っていれば、それが一覧の改修前日付（当日より写真の日付）。写真の日付のないほかの写真番号もその日
  const places = plain.places.map((p) => (p.name === '玄関' ? {...p, photoDates: {before: '2026-09-17'}} : p));
  const dated = job({places});
  assert.deepEqual([photoDay(dated, RATES, 'before', '2026-10-22'), photoDay(dated, RATES, 'after', '2026-10-22')], ['2026-09-17', '']);
  assert.ok(Object.values(shinseiValues(dated, RATES, '2026-10-22').photoDates ?? {}).every((d) => d.before === '2026-09-17' && !d.after));
});

test('箇所の候補（箇所を足す・改修場所の候補）は、苅田町の写真の用紙の改修箇所の□の名前と同じ（その他は名前を打つ）', () => {
  const xml = strFromU8(unzipSync(KANDA)['xl/sharedStrings.xml']);
  const text = [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)]
    .map((m) => [...m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((t) => t[1]).join(''))
    .find((t) => t.includes('□廊下'))!;
  const labels = boxLabels(text);
  assert.equal(labels.at(-1)?.replace(/[（）\s　]/g, ''), 'その他');
  // 最後の「勝手口」は□にない（その他の所に「■勝手口」と書く。ユーザーの指示「勝手口もリストに加える」2026-12-02）
  assert.deepEqual(DEFAULT_PLACES, [...labels.slice(0, -1), '勝手口']);
  // どの候補も、その写真の用紙の□に当たる（勝手口は当たらない＝その他）
  assert.deepEqual(DEFAULT_PLACES.map((name) => placeBox(labels, name)), [...labels.slice(0, -1).map((_, i) => i), null]);
});

test('みやこ町の写真の用紙の撮影日：原本の「撮影日」のうしろに日付（改修前 D7・改修後 D32）。日付のない写真番号もほかの写真と同じ日。広域連合は書かない', () => {
  const j = job({insurer: 'miyako', places: [...job().places, place('勝手口', [mat('L型手すり')], {photoDates: {before: '2026-10-01', after: '2026-11-20'}})]});
  const {files, byName} = sheets(fillShinsei(MIYAKO, SHINSEI.miyako!, shinseiValues(j, RATES)));
  const strings = [...strFromU8(files['xl/sharedStrings.xml']).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    [...m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((t) => t[1]).join(''),
  );
  const text = (xml: string, ref: string) => {
    const shared = new RegExp(`<c r="${ref}"[^>]*t="s"[^>]*><v>(\\d+)</v>`).exec(xml)?.[1];
    return shared === undefined ? txt(xml, ref) : strings[Number(shared)];
  };
  // ①浴室（撮影日なし）は④勝手口（撮影日あり）と同じ日
  assert.deepEqual([1, 4].map((n) => byName.get(`写真 (${n})`)!).map((xml) => [text(xml, 'R4'), text(xml, 'D7'), text(xml, 'D32')]), [
    ['①', '撮影日　令和8年10月1日', '撮影日　令和8年11月20日'],
    ['④', '撮影日　令和8年10月1日', '撮影日　令和8年11月20日'],
  ]);
  // 日付を入れていなければ、改修前は当日・改修後は原本のまま（「撮影日」だけ）
  const none = sheets(fillShinsei(MIYAKO, SHINSEI.miyako!, shinseiValues(job({insurer: 'miyako'}), RATES, '2026-10-22'))).byName.get('写真 (1)')!;
  assert.deepEqual([text(none, 'D7'), text(none, 'D32')], ['撮影日　令和8年10月22日', '撮影日']);
  // 広域連合の写真貼付用紙には撮影日の欄がないので書かない（A7:S8 は「改　　修　　前」の結合の欄）
  assert.ok(!SHINSEI.kouiki!.sheets.some((x) => x.photoPlace?.dates));
});

test('みやこ町・広域連合の写真貼付用紙の改修の種別：その写真番号の箇所の改修の種類を楕円で囲む（原本に残っていた前の申請の丸は消す。箇所のない用紙は丸なし）', () => {
  for (const insurer of ['miyako', 'kouiki'] as const) {
    const v = shinseiValues(job({insurer}), RATES);
    assert.deepEqual(v.photoKinds, {1: 1, 3: 2, 5: 1}); // 浴室①は手すり・トイレ③は段差の解消・玄関⑤は手すり（②④は箇所なし）
    const {files, byName} = sheets(fillShinsei(TEMPLATES[insurer], SHINSEI[insurer]!, v));
    const strings = [...strFromU8(files['xl/sharedStrings.xml']).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
      [...m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((t) => t[1]).join(''),
    );
    const photoSheets = SHINSEI[insurer]!.sheets.filter((x) => x.photoPlace?.kindCircles);
    assert.equal(photoSheets.length, insurer === 'miyako' ? 4 : 10);
    for (const sheet of photoSheets) {
      const xml = byName.get(sheet.sheet)!;
      const no = (strings[Number(/<c r="R4"[^>]*t="s"[^>]*><v>(\d+)<\/v>/.exec(xml)?.[1])] ?? '').charCodeAt(0) - 0x2460 + 1; // 原本の写真番号（①〜⑤）
      const lay = sheetLayout(xml);
      const path = drawingPath(files, sheet.sheet);
      // 楕円のまん中がある種別の欄（1〜6。どれでもなければ 0）
      const kinds = (path ? anchorsOf(strFromU8(files[path])) : [])
        .filter((a) => /prst="ellipse"/.test(a))
        .map((a) => {
          const {from, to} = anchorOf(a);
          const [cx, cy] = [(posPx(from[0], from[1], lay.colW) + posPx(to[0], to[1], lay.colW)) / 2, (posPx(from[2], from[3], lay.rowH) + posPx(to[2], to[3], lay.rowH)) / 2];
          return (
            sheet.photoPlace!.kindCircles!.findIndex((r) => {
              const b = rangeBox(lay, r);
              return cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h;
            }) + 1
          );
        });
      assert.deepEqual(kinds, v.photoKinds![no] ? [v.photoKinds![no]] : [], `${insurer} ${sheet.sheet}（${no}）`);
    }
  }
});

test('改修の内容が10箇所・12箇所でも欄からはみ出さない：入らなければ文字を小さくする（申請書の欄・式で同じ内容を出す欄・内訳明細書の行・平面図）', () => {
  const NAMES = ['玄関', '上がり框', '廊下', '階段', 'トイレ', '浴室', '脱衣所', '洗面所', '居室', '寝室', '台所', '勝手口'];
  const many = (n: number, insurer: Insurer = 'kanda') => job({insurer, places: NAMES.slice(0, n).map((name) => place(name, [mat('L型手すり')], {dims: {l: '600×850', h: '800'}}))});
  // 欄の文字の大きさ（pt）と、欄の大きさ（画素）
  const sizeOf = (files: Record<string, Uint8Array>, xml: string, ref: string) => {
    const st = strFromU8(files['xl/styles.xml']);
    const list = (outer: string, inner: string) => [...(new RegExp(`<${outer}\\b[^>]*>([\\s\\S]*?)</${outer}>`).exec(st)?.[1] ?? '').matchAll(new RegExp(`<${inner}\\b[^>]*?(?:/>|>[\\s\\S]*?</${inner}>)`, 'g'))].map((m) => m[0]);
    const xf = list('cellXfs', 'xf')[Number(/\ss="(\d+)"/.exec(cell(xml, ref))?.[1] ?? 0)];
    const font = list('fonts', 'font')[Number(/fontId="(\d+)"/.exec(xf)?.[1] ?? 0)];
    return Number(/<sz val="([\d.]+)"/.exec(font)?.[1]);
  };
  const fits = (files: Record<string, Uint8Array>, xml: string, ref: string, lines: number) => {
    const box = rangeBox(sheetLayout(xml), ref);
    const px = (sizeOf(files, xml, ref) * 4) / 3;
    return px * 1.2 + (lines - 1) * px * 1.25 <= box.h + 0.5; // Excel の行の高さ（1行は字の 1.2 倍）
  };
  const orig = sheets(KANDA);
  for (const n of [3, 10, 12]) {
    const {files, byName} = sheets(fillShinsei(KANDA, SHINSEI.kanda!, shinseiValues(many(n), RATES)));
    const pre = byName.get('事前申請書')!;
    const post = byName.get('事後申請書')!;
    assert.equal(txt(pre, 'J14').split('\n').length, n);
    assert.ok(fits(files, pre, 'J14', n), `事前申請書 ${n}箇所`);
    assert.ok(fits(files, post, 'I14', n), `事後申請書 ${n}箇所`); // =事前申請書!J14 の式の欄も
    const base = sizeOf(orig.files, orig.byName.get('事前申請書')!, 'J14');
    // 入るときは原本の大きさのまま（1行ずつ欄の幅に入るかは、はみ出さない側に数えるので、長めの行「L=600mm×850mm H=800mm」だと 1pt だけ小さくなる）
    if (n === 3) assert.ok(sizeOf(files, pre, 'J14') >= base - 1 && sizeOf(files, pre, 'J14') <= base, `3箇所 ${sizeOf(files, pre, 'J14')}pt`);
    else assert.ok(sizeOf(files, pre, 'J14') < base && sizeOf(files, pre, 'J14') >= 5, `${n}箇所 ${sizeOf(files, pre, 'J14')}pt`);
    // 平面図の工事内容の枠（12pt。入らなければ小さく）
    const legend = strFromU8(files['xl/drawings/drawing4.xml']);
    assert.match(legend, /sz="\d+"/);
  }
  // 行橋市の申請書の欄・みやこ町の内訳明細書の改修の種類の行（12箇所とも手すり＝①の行に12行）
  const yk = sheets(fillShinsei(YUKUHASHI, SHINSEI.yukuhashi!, shinseiValues(many(12, 'yukuhashi'), RATES)));
  assert.ok(fits(yk.files, yk.byName.get('住改・受領委任払')!, 'F14', 12));
  const my = sheets(fillShinsei(MIYAKO, SHINSEI.miyako!, shinseiValues(many(12, 'miyako'), RATES)));
  assert.ok(fits(my.files, my.byName.get('住宅改修内訳明細書')!, 'K14', 12));
  // 1つの箇所は2行にしない（ユーザーの指示「改修の内容・箇所及び規模では、一つの項目、例 廊下 で2行にならないようにする」2026-10-26）：
  // 欄の幅より長い行は、1行で入る大きさにする（前は折り返して「mm」だけ次の行に出ていた）。1箇所だけでも
  const base0 = sizeOf(orig.files, orig.byName.get('事前申請書')!, 'J14');
  for (const places of [
    [place('玄関から廊下にかけて（上がり框の横）', [mat('L型手すり')], {dims: {l: '600×1800', h: '800'}}), place('廊下', [mat('I型手すり')], {dims: {l: '3600', h: '800'}})],
    [place('玄関から廊下にかけて（上がり框の横）', [mat('L型手すり')], {dims: {l: '600×1800', h: '800'}})],
  ]) {
    const lf = sheets(fillShinsei(KANDA, SHINSEI.kanda!, shinseiValues(job({insurer: 'kanda', places}), RATES)));
    for (const [name, ref] of [['事前申請書', 'J14'], ['事後申請書', 'I14']] as const) {
      const xml = lf.byName.get(name)!;
      const pt = sizeOf(lf.files, xml, ref);
      const lines = txt(lf.byName.get('事前申請書')!, 'J14').split('\n');
      assert.ok(pt < base0, `${name} ${places.length}箇所 ${pt}pt`);
      // 折り返しの数え方は申請書の計算と同じ（半角 0.55・全角 1 の幅。はみ出さない側に数える）
      const em = (t: string) => [...t].reduce((k, ch) => k + (/[ -~｡-ﾟ]/.test(ch) ? 0.55 : 1), 0);
      const w = rangeBox(sheetLayout(xml), ref).w;
      assert.ok(lines.every((l) => (em(l) * pt * 4) / 3 <= w - 6), `${name} ${places.length}箇所：${pt}pt で1行ずつ欄の幅に入る`);
    }
  }
  // 1箇所だけのときは字を大きく 11pt（ユーザーの指示「１箇所しかないときは、もう少し文字を大きくする」「これぐらいの大きさ」2026-12-03。前は原本の大きさのまま）
  {
    const short = sheets(fillShinsei(KANDA, SHINSEI.kanda!, shinseiValues(job({insurer: 'kanda', places: [place('廊下', [mat('I型手すり')], {dims: {l: '3600', h: '800'}})]}), RATES)));
    assert.equal(sizeOf(short.files, short.byName.get('事前申請書')!, 'J14'), 11);
    const yuku = sheets(fillShinsei(YUKUHASHI, SHINSEI.yukuhashi!, shinseiValues(job({insurer: 'yukuhashi', places: [place('浴室', [mat('I型手すり')], {dims: {l: '700'}})]}), RATES)));
    const ws = SHINSEI.yukuhashi!.sheets[0];
    if (ws.works) assert.equal(sizeOf(yuku.files, yuku.byName.get(ws.sheet)!, ws.works), 11);
  }
  // 大きさの決め方：入るときは base、入らなければ 0.5pt ずつ小さく（長い行は折り返した行数で数える。oneRow なら1行ずつ折り返さずに入る大きさ）
  assert.equal(fitLinesSize(['あ'], 300, 100, 11), 11);
  assert.ok(fitLinesSize(['あ'.repeat(40)], 300, 100, 11, 4.5, true) < fitLinesSize(['あ'.repeat(40)], 300, 100, 11));
  assert.equal(fitLinesSize(Array(12).fill('①玄関　手すりの取り付け'), 300, 126, 11), 6);
  assert.ok(fitLinesSize(['①玄関　手すりの取り付け　L=600×850mm H=800mm　とても長い説明の文がつづく'], 120, 40, 11) < 11);
});

test('長い住所・改修場所・氏名も欄の中に全部見せる：原本で1行の欄は折り返さず、縮小して全体を表示（はみ出せる欄は小さく）。短い値は原本のまま（「勝手な改行…は行わない」2026-12-08）', () => {
  // 欄の書式：文字の大きさ（pt）・折り返し・縮小して全体を表示
  const styleOf = (files: Record<string, Uint8Array>, xml: string, ref: string) => {
    const st = strFromU8(files['xl/styles.xml']);
    const list = (outer: string, inner: string) => [...(new RegExp(`<${outer}\\b[^>]*>([\\s\\S]*?)</${outer}>`).exec(st)?.[1] ?? '').matchAll(new RegExp(`<${inner}\\b[^>]*?(?:/>|>[\\s\\S]*?</${inner}>)`, 'g'))].map((m) => m[0]);
    const s = /\ss="(\d+)"/.exec(cell(xml, ref))?.[1] ?? '0';
    const xf = list('cellXfs', 'xf')[Number(s)];
    const font = list('fonts', 'font')[Number(/fontId="(\d+)"/.exec(xf)?.[1] ?? 0)];
    return {s, size: Number(/<sz val="([\d.]+)"/.exec(font)?.[1]), wrap: /wrapText="1"/.test(xf), shrink: /shrinkToFit="1"/.test(xf)};
  };
  const longPlace = '玄関から廊下にかけて（上がり框の横）';
  const longJob = (insurer: Insurer, address: string) =>
    job({insurer, address, customer: '見本長谷川原　美千代子', places: [place(longPlace, [mat('L型手すり')])]});
  // みやこ町：承認届出書の住所（I9:V9。原本は1行の欄）は1行のまま縮小して全体を表示。式で同じ住所を出す欄（支給申請書など）も収める
  const my = sheets(fillShinsei(MIYAKO, SHINSEI.miyako!, shinseiValues(longJob('miyako', '福岡県京都郡みやこ町犀川大坂1234番地5　見本コーポ犀川第三203号室'), RATES)));
  const myMain = styleOf(my.files, my.byName.get('住宅改修承認届出書')!, 'I9');
  assert.ok(myMain.shrink && !myMain.wrap, JSON.stringify(myMain));
  let copies = 0;
  for (const [name, xml] of my.byName) {
    for (const m of xml.matchAll(/<c r="([A-Z]+\d+)"[^>]*?><f>([^<]*)<\/f>/g)) {
      if (!/^IF\((?:住宅改修承認届出書!)?I9=/.test(m[2])) continue; // =IF(I9="","",I9)・=IF(住宅改修承認届出書!I9="","",…)
      const st = styleOf(my.files, xml, m[1]);
      assert.ok(st.wrap || st.shrink || st.size < 11, `${name}!${m[1]} ${JSON.stringify(st)}`);
      copies++;
    }
  }
  assert.ok(copies > 0);
  // 写真の用紙の改修箇所（B5:B6。原本は1行の欄）も折り返さない
  assert.deepEqual([styleOf(my.files, my.byName.get('写真 (1)')!, 'B5').wrap, styleOf(my.files, my.byName.get('写真 (1)')!, 'B5').shrink], [false, true]);
  // 広域連合：承認申請書の住所（J10:W10。1行の高さ）は縮小して全体を表示（折り返さない）
  const ko = sheets(fillShinsei(KOUIKI, SHINSEI.kouiki!, shinseiValues(longJob('kouiki', '福岡県築上郡築上町大字椎田1234番地56　見本レジデンス椎田南第一101号'), RATES)));
  assert.deepEqual([styleOf(ko.files, ko.byName.get('様式第2号（住宅改修承認申請書）')!, 'J10').shrink, styleOf(ko.files, ko.byName.get('様式第2号（住宅改修承認申請書）')!, 'J10').wrap], [true, false]);
  // 行橋市：写真添付用紙の改修場所（E4。結合していない欄で、となりの空いた欄へはみ出して見える）は、はみ出せる幅に入る大きさに
  const yk = sheets(fillShinsei(YUKUHASHI, SHINSEI.yukuhashi!, shinseiValues(longJob('yukuhashi', '福岡県行橋市中央1-1'), RATES)));
  const e4 = styleOf(yk.files, yk.byName.get('住改・写真 ①')!, 'E4');
  assert.ok(!e4.shrink && !e4.wrap && e4.size < 11 && e4.size >= 8, JSON.stringify(e4));
  // 短い住所は原本の書式のまま
  const short = sheets(fillShinsei(KOUIKI, SHINSEI.kouiki!, shinseiValues(longJob('kouiki', '福岡県築上郡築上町椎田1-1'), RATES)));
  const orig = sheets(KOUIKI);
  assert.equal(styleOf(short.files, short.byName.get('様式第2号（住宅改修承認申請書）')!, 'J10').s, styleOf(orig.files, orig.byName.get('様式第2号（住宅改修承認申請書）')!, 'J10').s);
  // プレビューも同じ（縮小の欄は画面の幅で縮める・折り返しの欄は折り返す）
  const pv = shinseiPreview(unzipSync(KOUIKI), SHINSEI.kouiki!, shinseiValues(longJob('kouiki', '福岡県築上郡築上町大字椎田1234番地56　見本レジデンス椎田南第一101号'), RATES));
  assert.equal(pv.find((p) => p.sheet === '様式第2号（住宅改修承認申請書）')?.texts.find((t) => t.ref === 'J10')?.shrink, true);
  const pvMy = shinseiPreview(unzipSync(MIYAKO), SHINSEI.miyako!, shinseiValues(longJob('miyako', '福岡県京都郡みやこ町犀川大坂1234番地5　見本コーポ犀川第三203号室'), RATES));
  assert.equal(pvMy.find((p) => p.sheet === '住宅改修承認届出書')?.texts.find((t) => t.ref === 'I9')?.shrink, true);
});

test('改修箇所の□の一覧：同じ名前・言いかえ・名前に入っている項目に■。一覧にない場所は「その他」の所を「■名前」に', () => {
  const list = '□廊下　□階段　□台所　□居間・食堂　□寝室　□洗面・脱衣室　□浴室　□トイレ\r\n□玄関　◻︎玄関～道路　□その他（　　　）';
  const labels = boxLabels(list);
  assert.deepEqual(labels, ['廊下', '階段', '台所', '居間・食堂', '寝室', '洗面・脱衣室', '浴室', 'トイレ', '玄関', '玄関～道路', 'その他（　　　）']);
  assert.deepEqual(
    ['廊下', '洗面所', '脱衣所', 'リビング', '2階廊下', '屋外・アプローチ', '玄関', '玄関～道路', '勝手口', '上がり框', '居室', '', 'その他'].map((n) => placeBox(labels, n)),
    [0, 5, 5, 3, 0, 9, 8, 9, null, null, null, null, null],
  );
  assert.equal(checkBoxes(list, 9), '□廊下　□階段　□台所　□居間・食堂　□寝室　□洗面・脱衣室　□浴室　□トイレ\n□玄関　■玄関～道路　□その他（　　　）');
  assert.equal(checkBoxes(list, null, '勝手口'), '□廊下　□階段　□台所　□居間・食堂　□寝室　□洗面・脱衣室　□浴室　□トイレ\n□玄関　□玄関～道路　■勝手口');
  assert.equal(checkBoxes('🔳手すりの取り付け　□(2)段差の解消', 1), '□手すりの取り付け　■(2)段差の解消');
});

test('行橋市の申請書：住改・受領委任払の氏名・住所・被保険者番号（10マス）・改修の内容。読み戻すと同じ', () => {
  const v = shinseiValues(job({insurer: 'yukuhashi', address: '福岡県行橋市中央1-1'}), RATES);
  const out = fillShinsei(YUKUHASHI, SHINSEI.yukuhashi!, v);
  const {byName} = sheets(out);
  assert.equal(byName.size, 15); // 請求書（2026-11-12 に足した）も
  const main = byName.get('住改・受領委任払')!;
  assert.match(cell(main, 'F5'), /山田 太郎/);
  assert.match(cell(main, 'F11'), /福岡県行橋市中央1-1/);
  assert.match(cell(main, 'Z7'), /<t[^>]*>0<\/t>/);
  assert.match(cell(main, 'AI7'), /<t[^>]*>9<\/t>/);
  assert.match(cell(main, 'F14'), /①浴室　手すりの取り付け　L=600mm/);
  // 写真添付用紙の工事種類（M4）：その写真番号の箇所の改修の種類（原本の1枚目の「手すり取り付け」は消した）。箇所のない写真番号の用紙は空
  assert.match(cell(byName.get('住改・写真 ①')!, 'M4'), /<t[^>]*>手すりの取り付け<\/t>/);
  assert.match(cell(byName.get('住改・写真③')!, 'M4'), /<t[^>]*>段差の解消<\/t>/);
  assert.doesNotMatch(cell(byName.get('住改・写真②')!, 'M4'), /<t|<v/);
  // 書き込んだ申請書から読む（申請書から見積書を作るとき）。どの保険者の申請書かはシートで見分ける。うしろの文は書いたまま（全角のすき間も）
  const places = [
    {photo: 1, name: '浴室', kind: 1, text: '手すりの取り付け　L=600mm'},
    {photo: 5, name: '玄関', kind: 1, text: '手すりの取り付け　L=400mm×600mm×600mm'},
    {photo: 3, name: 'トイレ', kind: 2, text: '段差の解消'},
  ];
  assert.deepEqual(readShinsei(out), {insurer: 'yukuhashi', name: v.name, address: v.address, insuredNo: v.insuredNo, places, info: {}});
  assert.equal(readShinsei(fillShinsei(KANDA, SHINSEI.kanda!, v))?.insurer, 'kanda');
  // そのほかは次の行に下げて書き、読み戻すと前の行のつづき（「そのほかの部分の記載は、行替えして表示するようにする」2026-10-26）
  const extra = shinseiValues(job({insurer: 'yukuhashi', places: [place('廊下', [mat('L型手すり')], {dims: {l: '2400'}, shinseiText: 'ベースプレート　L=2400mm'})]}), RATES);
  assert.deepEqual(extra.works, ['①廊下　手すりの取り付け　L=2400mm', '　　　　ベースプレート　L=2400mm']); // 「①廊下　」と同じ幅だけ下げる
  const back = fillShinsei(YUKUHASHI, SHINSEI.yukuhashi!, extra);
  assert.match(cell(sheets(back).byName.get('住改・受領委任払')!, 'F14'), /①廊下　手すりの取り付け　L=2400mm(&#10;|\n)　　　　ベースプレート　L=2400mm/);
  assert.deepEqual(readShinsei(back)?.places, [{photo: 1, name: '廊下', kind: 1, text: '手すりの取り付け　L=2400mm　ベースプレート　L=2400mm'}]);
  // 原本のまま（何も書いていない）なら空
  for (const [insurer, bytes] of [['kanda', KANDA], ['miyako', MIYAKO], ['kouiki', KOUIKI]] as const) {
    assert.deepEqual(readShinsei(bytes), {insurer, name: '', address: '', insuredNo: '', places: [], info: {}});
  }
  // 申請書でない Excel は null
  assert.equal(readShinsei(estimateXlsx(job(), defaultSettings(), '2026-10-21').bytes), null);
  assert.equal(readShinsei(new Uint8Array([1, 2, 3])), null);
});

test('改修の内容はいつも自動の文（寸法・そのほかから作る）：前の版で手で直した文（Place.shinseiLine）が残っていても使わない（ユーザーの指示「申請書に書く内容という部分はなくす」2026-10-26）', () => {
  const base = job();
  const at = (i: number, extra: Partial<Place>) => job({places: base.places.map((p, k) => (k === i ? {...p, ...extra} : p))});
  const auto = shinseiWorks(base, RATES);
  assert.deepEqual(auto, ['①浴室　手すりの取り付け　L=600mm', '⑤玄関　手すりの取り付け　L=400mm×600mm×600mm', '③トイレ　段差の解消']);
  for (const extra of [{shinseiLine: '浴室　手すりの取り付け　L=650mm　木製 '}, {shinseiLine: '  '}, {shinseiLine: ''}]) {
    const old = at(0, extra);
    assert.deepEqual(shinseiWorks(old, RATES), auto);
    assert.deepEqual(shinseiKinds(old, RATES), shinseiKinds(base, RATES));
    assert.equal(txt(sheets(fillShinsei(KANDA, SHINSEI.kanda!, shinseiValues(old, RATES))).byName.get('事前申請書')!, 'J14').split('\n')[0], '①浴室　手すりの取り付け　L=600mm');
  }
  assert.deepEqual(
    workItems(base, RATES).map((w) => [w.photo, w.line]),
    [
      [1, '①浴室　手すりの取り付け　L=600mm'],
      [5, '⑤玄関　手すりの取り付け　L=400mm×600mm×600mm'],
      [3, '③トイレ　段差の解消'],
    ],
  );
});

test('改修の内容の1行から、写真番号・改修場所・改修の種類を読む', () => {
  assert.deepEqual(parseWorkLine('①浴室　手すりの取付　長さ60cm'), {photo: 1, name: '浴室', kind: 1, text: '手すりの取付　長さ60cm'});
  assert.deepEqual(parseWorkLine('①玄関　手すり取り付け　L=600㎜'), {photo: 1, name: '玄関', kind: 1, text: '手すり取り付け　L=600㎜'}); // このアプリの書き方
  assert.deepEqual(parseWorkLine('③トイレ　スロープ設置'), {photo: 3, name: 'トイレ', kind: 2, text: 'スロープ設置'});
  assert.deepEqual(parseWorkLine('(3) 玄関 段差の解消'), {photo: 3, name: '玄関', kind: 2, text: '段差の解消'});
  assert.deepEqual(parseWorkLine('（４）居室　床材の変更'), {photo: 4, name: '居室', kind: 3, text: '床材の変更'});
  assert.deepEqual(parseWorkLine('⑫トイレ　便器の取替'), {photo: 12, name: 'トイレ', kind: 5, text: '便器の取替'});
  assert.deepEqual(parseWorkLine('廊下 手摺取付'), {photo: 0, name: '廊下', kind: 1, text: '手摺取付'});
  // 改修場所のうしろに写真番号（広域連合の内訳明細書の書き方）。改修の種類の行に書いてあれば、その種類。うしろの文は申請書の文として残す（書いたまま）
  assert.deepEqual(parseWorkLine('玄関① 木製L字手すり L=600×850㎜ H=850mm'), {photo: 1, name: '玄関', kind: 1, text: '木製L字手すり L=600×850㎜ H=850mm'});
  assert.deepEqual(parseWorkLine('玄関② 木製踏台'), {photo: 2, name: '玄関', kind: 2, text: '木製踏台'}); // 踏台は段差の解消
  assert.deepEqual(parseWorkLine('玄関②\u3000木製踏台L=400×600mm  H=170mm', 2), {photo: 2, name: '玄関', kind: 2, text: '木製踏台L=400×600mm H=170mm'});
});

test('みやこ町の申請書：承認届出書の氏名・住所・番号（ほかのシートは式で同じ）、支給申請書の氏名、内訳明細書の改修の種類の行、平面図・写真', () => {
  const v = shinseiValues(job({insurer: 'miyako', address: '福岡県京都郡みやこ町勝山1-1'}), RATES);
  const out = fillShinsei(MIYAKO, SHINSEI.miyako!, v);
  const {files, byName} = sheets(out);
  const orig = sheets(MIYAKO);
  assert.deepEqual([...byName.keys()], [...orig.byName.keys()]); // 12枚のまま
  const top = byName.get('住宅改修承認届出書')!;
  assert.deepEqual([txt(top, 'I5'), txt(top, 'I9'), digitsOf(top, row('W', 10, 4))], ['山田 太郎', '福岡県京都郡みやこ町勝山1-1', '0000366989']);
  const pay = byName.get('住宅改修費支給申請書(受領委任払用)')!;
  assert.equal(txt(pay, 'J6'), '山田 太郎'); // 式でない欄なので書く
  // 承認届出書を参照する式（=IF(承認届出書!W4="","",承認届出書!W4)）の答えも同じにする（スマホのプレビュー用）
  assert.match(cell(pay, 'X5'), /<f>IF\(住宅改修承認届出書!W4="","",住宅改修承認届出書!W4\)<\/f><v>0<\/v>/);
  assert.match(cell(pay, 'AG5'), /<v>9<\/v>/);
  assert.match(cell(pay, 'J10'), /<v>福岡県京都郡みやこ町勝山1-1<\/v>/);
  const detail = byName.get('住宅改修内訳明細書')!;
  assert.match(cell(detail, 'I6'), /<v>山田 太郎<\/v>/);
  assert.deepEqual([txt(detail, 'D15'), txt(detail, 'K14'), txt(detail, 'D17'), txt(detail, 'K16'), txt(detail, 'K18')], [
    '浴室・玄関',
    '①浴室　手すりの取り付け　L=600mm\n⑤玄関　手すりの取り付け　L=400mm×600mm×600mm',
    'トイレ',
    '③トイレ　段差の解消',
    '',
  ]);
  assert.equal(txt(byName.get('平面図')!, 'A1'), '山田 太郎　邸　平面図');
  // 写真（1）〜（4）：原本の写真番号（①〜④）の改修場所。写真番号のない②④は空
  assert.deepEqual([1, 2, 3, 4].map((n) => txt(byName.get(`写真 (${n})`)!, 'B5')), ['浴室', '', 'トイレ', '']);
  assert.deepEqual([1, 2, 3, 4].map((n) => txt(byName.get(`写真 (${n})`)!, 'B4') + digitsOf(byName.get(`写真 (${n})`)!, row('D', 10, 4))), Array(4).fill('山田 太郎0000366989'));
  // 承諾書・理由書は原本のまま
  const changed = Object.keys(files).filter((k) => strFromU8(files[k]) !== strFromU8(orig.files[k] ?? new Uint8Array()));
  assert.ok(!changed.some((k) => /sheet(4|5|11|12)\.xml$/.test(k)), changed.join(' '));
  assert.deepEqual(readShinsei(out), {insurer: 'miyako', name: '山田 太郎', address: '福岡県京都郡みやこ町勝山1-1', insuredNo: '0000366989', info: {}, places: [
    {photo: 1, name: '浴室', kind: 1, text: '手すりの取り付け　L=600mm'},
    {photo: 5, name: '玄関', kind: 1, text: '手すりの取り付け　L=400mm×600mm×600mm'},
    {photo: 3, name: 'トイレ', kind: 2, text: '段差の解消'},
  ]});
});

test('広域連合（築上町など）の申請書：承認申請書・支給申請書（受領委任払用）・内訳明細書（別紙）・平面図・写真貼付用紙10枚', () => {
  const v = shinseiValues(job({insurer: 'kouiki', address: '福岡県築上郡築上町椎田1-1'}), RATES);
  const out = fillShinsei(KOUIKI, SHINSEI.kouiki!, v);
  const {files, byName} = sheets(out);
  const orig = sheets(KOUIKI);
  assert.deepEqual([...byName.keys()], [...orig.byName.keys()]); // 25枚のまま
  for (const name of ['様式第2号（住宅改修承認申請書）', '様式第7号（住宅改修費支給申請書（受領委任払用）']) {
    const x = byName.get(name)!;
    // 住所は2行目（J10）。1行目（J9）は〒と郵便番号で、入れていなければ原本のまま（空）
    assert.deepEqual([txt(x, 'J6'), txt(x, 'J9'), txt(x, 'J10'), digitsOf(x, row('X', 10, 7))], ['山田 太郎', '', '福岡県築上郡築上町椎田1-1', '0000366989'], name);
  }
  const b = byName.get('様式第2号別紙（住宅改修内訳明細書）')!;
  assert.deepEqual([txt(b, 'I6'), digitsOf(b, row('W', 10, 7)), txt(b, 'D15'), txt(b, 'K14'), txt(b, 'D17'), txt(b, 'K16')], [
    '山田 太郎',
    '0000366989',
    '浴室・玄関',
    '①浴室　手すりの取り付け　L=600mm\n⑤玄関　手すりの取り付け　L=400mm×600mm×600mm',
    'トイレ',
    '③トイレ　段差の解消',
  ]);
  assert.equal(txt(byName.get('平面図 (2)')!, 'A1'), '　山田 太郎　様　邸　平面図');
  // 写真貼付用紙：原本の写真番号（①①②②③③④④⑤⑤）ごとの改修場所。番号は10マス
  const photoSheets = SHINSEI.kouiki!.sheets.filter((x) => x.photoPlace).map((x) => byName.get(x.sheet)!);
  assert.equal(photoSheets.length, 10);
  assert.deepEqual(photoSheets.map((x) => txt(x, 'B5')), ['浴室', '浴室', '', '', 'トイレ', 'トイレ', '', '', '玄関', '玄関']);
  assert.ok(photoSheets.every((x) => txt(x, 'B4') === '山田 太郎' && digitsOf(x, row('D', 10, 4)) === '0000366989'));
  // 償還払い用・取下げ・承諾書・理由書は原本のまま
  const changed = Object.keys(files).filter((k) => strFromU8(files[k]) !== strFromU8(orig.files[k] ?? new Uint8Array()));
  assert.ok(!changed.some((k) => /sheet(19|2[0-5])\.xml$/.test(k)), changed.join(' '));
  assert.deepEqual(readShinsei(out), {insurer: 'kouiki', name: '山田 太郎', address: '福岡県築上郡築上町椎田1-1', insuredNo: '0000366989', info: {}, places: [
    {photo: 1, name: '浴室', kind: 1, text: '手すりの取り付け　L=600mm'},
    {photo: 5, name: '玄関', kind: 1, text: '手すりの取り付け　L=400mm×600mm×600mm'},
    {photo: 3, name: 'トイレ', kind: 2, text: '段差の解消'},
  ]});
});

/** シートの図形のファイルの場所（xl/drawings/drawing1.xml）。図形のないシートは '' */
/** シートのファイルの名前（xl/worksheets/sheet1.xml） */
function sheetPath(files: Record<string, Uint8Array>, sheet: string): string {
  const wb = strFromU8(files['xl/workbook.xml']);
  const rels = strFromU8(files['xl/_rels/workbook.xml.rels']);
  const rid = [...wb.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]).find((t) => /name="([^"]*)"/.exec(t)?.[1] === sheet)?.match(/r:id="([^"]+)"/)?.[1];
  return `xl/${new RegExp(`Id="${rid}"[^>]*Target="([^"]+)"`).exec(rels)?.[1]}`;
}
function drawingPath(files: Record<string, Uint8Array>, sheet: string): string {
  const path = sheetPath(files, sheet);
  const drawingId = /<drawing r:id="([^"]+)"/.exec(strFromU8(files[path]))?.[1];
  if (!drawingId) return '';
  const sheetRels = strFromU8(files[path.replace(/([^/]+)$/, '_rels/$1.rels')]);
  const target = new RegExp(`<Relationship [^>]*Id="${drawingId}"[^>]*Target="\\.\\./drawings/([^"]+)"`).exec(sheetRels)?.[1];
  return `xl/drawings/${target}`;
}
/** 図形のファイルの図形（1つずつ。twoCellAnchor・oneCellAnchor など） */
const anchorsOf = (d: string) => [...d.matchAll(/<xdr:(twoCellAnchor|oneCellAnchor|absoluteAnchor)\b[\s\S]*?<\/xdr:\1>/g)].map((m) => m[0]);
/** 図形の置き場所（from・to の [列, 列の中の位置, 行, 行の中の位置]。0始まり） */
const anchorOf = (a: string) => {
  const n = [...a.matchAll(/<xdr:(?:col|colOff|row|rowOff)>(\d+)</g)].map((m) => Number(m[1]));
  return {from: n.slice(0, 4), to: n.slice(4, 8)};
};
/** 置き場所の列（行）の番号と、その中の位置（EMU）→ シートの左上からの画素 */
const posPx = (n: number, off: number, size: (i: number) => number) => Array.from({length: n}, (_, i) => size(i + 1)).reduce((a, b) => a + b, 0) + off / 9525;

/** シートの楕円の図形（from・to の [列, 列の中の位置, 行, 行の中の位置]。0始まり） */
function ellipses(bytes: Uint8Array, sheet: string): {from: number[]; to: number[]}[] {
  const files = unzipSync(bytes);
  const path = drawingPath(files, sheet);
  if (!path) return [];
  return anchorsOf(strFromU8(files[path]))
    .filter((a) => /prst="ellipse"/.test(a))
    .map(anchorOf);
}
const marksOf = (m: Partial<ShinseiMarks>): ShinseiMarks => ({gender: '', era: '', care: '', renovated: '', ...m});
const TEMPLATES: Record<Insurer, Uint8Array> = {kanda: KANDA, yukuhashi: YUKUHASHI, miyako: MIYAKO, kouiki: KOUIKI, fukuoka: FUKUOKA, kitakyushu: KITAKYUSHU, kurume: KURUME, iizuka: IIZUKA, oita: OITA};

test('申請書の丸：選んだ性別・元号・要介護状態区分・改修状況を楕円で囲む（苅田町は事前申請書と事後申請書の両方）。選ばなければ囲まない', () => {
  assert.deepEqual(shinseiMarkKeys('kanda'), ['gender', 'era', 'care']);
  assert.deepEqual(shinseiMarkKeys('yukuhashi'), ['gender', 'era', 'care']);
  assert.deepEqual(shinseiMarkKeys('miyako'), ['gender', 'renovated']);
  assert.deepEqual(shinseiMarkKeys('kouiki'), ['gender', 'renovated']);
  // 苅田町：生年月日（昭）・性別（女）は9行目、要介護状態区分（要介護２）は12行目。文字の位置から計算した場所
  const kd = fillShinsei(KANDA, SHINSEI.kanda!, shinseiValues(job({shinsei: {...NO_SHINSEI, ...marksOf({gender: '女', era: '昭和', care: '要介護2'})}}), RATES));
  assert.deepEqual(ellipses(kd, '事前申請書'), [
    {from: [15, 37386, 8, 19050], to: [16, 123111, 8, 285750]},
    {from: [28, 69056, 8, 19050], to: [29, 173831, 8, 285750]},
    {from: [17, 885825, 11, 38100], to: [20, 27813, 11, 266700]},
  ]);
  assert.equal(ellipses(kd, '事後申請書').length, 3);
  // 元号は選んでいなければ昭和（保存する値は空のまま）。選んだらその元号
  assert.equal(shinseiValues(job(), RATES).marks.era, '昭和');
  assert.equal(shinseiValues(job(), RATES).texts.era, '昭和');
  assert.equal(shinseiValues(job({shinsei: {...NO_SHINSEI, era: '大正'}}), RATES).marks.era, '大正');
  // 選ばなければ、元号の昭和だけを囲む（ユーザーの指示「昭和がデフォルトにする」）。ほかの図形は原本のまま（前の申請の丸は原本から消してある）
  assert.deepEqual(ellipses(fillShinsei(KANDA, SHINSEI.kanda!, shinseiValues(job(), RATES)), '事前申請書'), [{from: [15, 37386, 8, 19050], to: [16, 123111, 8, 285750]}]);
  // 保険者・項目・値のどれでも：値の欄の行に1つ。左の値ほど左（申請書に並んでいる順）。元号のほかは、選ばなくても出る昭和の丸を数えない
  for (const insurer of ['kanda', 'yukuhashi', 'miyako', 'kouiki'] as const) {
    for (const sheet of SHINSEI[insurer]!.sheets.filter((x) => x.marks)) {
      if (sheet.marks!.some((m) => !('key' in m))) continue; // いつも同じものを囲む欄（福岡市）は別のテスト
      const base = new Set(ellipses(fillShinsei(TEMPLATES[insurer], SHINSEI[insurer]!, shinseiValues(job(), RATES)), sheet.sheet).map((e) => JSON.stringify(e)));
      for (const mark of sheet.marks!) {
        if (!('key' in mark)) continue;
        const row = Number(/\d+$/.exec(mark.cell)![0]) - 1;
        let last = [-1, 0];
        for (const value of MARK_INFO[mark.key].options) {
          const out = fillShinsei(TEMPLATES[insurer], SHINSEI[insurer]!, shinseiValues(job({shinsei: {...NO_SHINSEI, ...marksOf({[mark.key]: value})}}), RATES));
          const mine = ellipses(out, sheet.sheet).filter((e) => e.from[2] <= row + 1 && e.to[2] >= row && (mark.key === 'era' || !base.has(JSON.stringify(e))));
          assert.equal(mine.length, 1, `${insurer} ${sheet.sheet} ${mark.cell} ${value}`);
          const at = mine[0].from;
          assert.ok(at[0] > last[0] || (at[0] === last[0] && at[1] > last[1]), `${insurer} ${sheet.sheet} ${value} が前の値より右にない`);
          last = at;
        }
      }
    }
  }
});

test('申請書の丸：図形のないシート（行橋市の申請書・みやこ町の支給申請書）には図形のファイルを足す。もとの図形は残す', () => {
  const marks = marksOf({gender: '男', era: '大正', care: '要支援1', renovated: '有'});
  const yk = unzipSync(fillShinsei(YUKUHASHI, SHINSEI.yukuhashi!, shinseiValues(job({insurer: 'yukuhashi', shinsei: {...NO_SHINSEI, ...marks}}), RATES)));
  const sheet1 = strFromU8(yk['xl/worksheets/sheet1.xml']);
  const rid = /<drawing r:id="(rId\d+)"\/><\/worksheet>$|<drawing r:id="(rId\d+)"\/><(?:legacyDrawing|tableParts|extLst)/.exec(sheet1);
  assert.ok(rid, '住改・受領委任払のシートに <drawing> がない');
  const rels = strFromU8(yk['xl/worksheets/_rels/sheet1.xml.rels']);
  const target = new RegExp(`Id="${rid[1] ?? rid[2]}" Type="[^"]*/drawing" Target="\\.\\./drawings/(drawing\\d+\\.xml)"`).exec(rels)?.[1];
  assert.ok(target && yk[`xl/drawings/${target}`], rels);
  assert.match(strFromU8(yk['[Content_Types].xml']), new RegExp(`PartName="/xl/drawings/${target}" ContentType="application/vnd\\.openxmlformats-officedocument\\.drawing\\+xml"`));
  assert.equal((strFromU8(yk[`xl/drawings/${target}`]).match(/prst="ellipse"/g) ?? []).length, 3);
  // 行橋市の要支援は「要支援　１・２」の数字を囲む（数字1字の幅より大きく）
  const yb = fillShinsei(YUKUHASHI, SHINSEI.yukuhashi!, shinseiValues(job({insurer: 'yukuhashi', shinsei: {...NO_SHINSEI, ...marks}}), RATES));
  assert.equal(ellipses(yb, '住改・受領委任払').length, 3);
  // みやこ町：承認届出書は原本の図形（受領委任払いの丸など2つ）に足す。支給申請書は図形を作る
  const my = fillShinsei(MIYAKO, SHINSEI.miyako!, shinseiValues(job({insurer: 'miyako', shinsei: {...NO_SHINSEI, ...marks}}), RATES));
  assert.equal(ellipses(my, '住宅改修承認届出書').length, 2 + 2);
  assert.equal(ellipses(my, '住宅改修費支給申請書(受領委任払用)').length, 2);
  const d1 = strFromU8(unzipSync(my)['xl/drawings/drawing1.xml']);
  const ids = [...d1.matchAll(/<xdr:cNvPr [^>]*\bid="(\d+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, '図形の番号が重なっている');
  // 広域連合：承認申請書・支給申請書の性別・改修状況
  const kk = fillShinsei(KOUIKI, SHINSEI.kouiki!, shinseiValues(job({insurer: 'kouiki', shinsei: {...NO_SHINSEI, ...marks}}), RATES));
  for (const name of ['様式第2号（住宅改修承認申請書）', '様式第7号（住宅改修費支給申請書（受領委任払用）']) assert.equal(ellipses(kk, name).length, 2, name);
});

test('内訳明細書の②〜⑥の行も、①の行と同じ折り返しの書式にする（①②ごとに1行で見えるように）', () => {
  const two = job({
    insurer: 'kouiki',
    places: [place('玄関', [mat('段差解消スロープ')], {kind: 2}), place('勝手口', [mat('木製踏台 DX 1段 15')], {kind: 2})],
  });
  const style = (xml: string, ref: string) => /\ss="(\d+)"/.exec(cell(xml, ref))?.[1];
  for (const [insurer, name] of [['kouiki', '様式第2号別紙（住宅改修内訳明細書）'], ['miyako', '住宅改修内訳明細書']] as const) {
    const out = sheets(fillShinsei(TEMPLATES[insurer], SHINSEI[insurer]!, shinseiValues({...two, insurer}, RATES))).byName.get(name)!;
    const orig = sheets(TEMPLATES[insurer]).byName.get(name)!;
    assert.equal(txt(out, 'K16'), '①玄関　段差の解消\n②勝手口　段差の解消');
    assert.equal(style(out, 'K16'), style(orig, 'K14'), insurer); // 左上にそろえて折り返す
    assert.equal(style(out, 'D17'), style(orig, 'D15'), insurer);
    assert.equal(style(out, 'K18'), style(orig, 'K18'), insurer); // 書かない行は原本のまま
  }
});

/** 申請書の画面で入れる項目（見本） */
const INFO: ShinseiInfo = {
  ...NO_SHINSEI,
  kana: 'ヤマダ　タロウ',
  era: '昭和',
  birthY: '23',
  birthM: '5',
  birthD: '6',
  gender: '男',
  care: '要介護2',
  renovated: '無',
  zip: '800-0300',
  phone: '0930-00-0000',
  owner: '山田 太郎',
  relation: '本人',
  reasonOffice: '見本居宅介護支援事業所',
  reasonName: '見本 花子',
  start: '2026-11-05',
  end: '2026-11-20',
};
const yenText = (n: number) => n.toLocaleString('en-US');

test('申請書の画面で入れた項目：苅田町は事前申請書の フリガナ・生年月日・〒・電話番号・住宅の所有者・本人との関係・完了予定日・改修予定費用（事後申請書は式で同じ）。着工予定日は空白。読み戻せる', () => {
  const j = job({shinsei: INFO});
  const cost = shinseiCost(j, RATES)!;
  assert.ok(cost > 0); // 見積書の介護保険対象分の合計（税込）
  const out = fillShinsei(KANDA, SHINSEI.kanda!, shinseiValues(j, RATES));
  const {byName} = sheets(out);
  const pre = byName.get('事前申請書')!;
  assert.deepEqual(
    ['J6', 'J9', 'J10', 'AB11', 'J13', 'W13', 'Y16', 'J17'].map((r) => txt(pre, r)),
    ['ヤマダ　タロウ', '明　・　大　・　昭　23年5月6日生', '〒800-0300', '0930-00-0000', '山田 太郎', '本人との関係（本人）', '令和8年11月20日', `${yenText(cost)}円`],
  );
  // 着工予定日（Y15）は書かない（ユーザーの指示「申請書の着工予定日は空白にする」）。着工の日を入れてあっても原本のまま
  assert.equal(cell(pre, 'Y15'), cell(sheets(KANDA).byName.get('事前申請書')!, 'Y15'));
  const post = byName.get('事後申請書')!;
  assert.match(cell(post, 'I6'), /<f>事前申請書!J6<\/f><v>ヤマダ　タロウ<\/v>/);
  assert.match(cell(post, 'I9'), /<v>明　・　大　・　昭　23年5月6日生<\/v>/);
  assert.match(cell(post, 'V13'), /<v>本人との関係（本人）<\/v>/);
  // 生年月日を書いても、元号の丸は書いた文字の「昭」を囲む（事前・事後とも）
  assert.equal(ellipses(out, '事前申請書').length, 3);
  assert.deepEqual(readShinsei(out)?.info, {kana: 'ヤマダ　タロウ', birthY: '23', birthM: '5', birthD: '6', zip: '800-0300', phone: '0930-00-0000', owner: '山田 太郎', relation: '本人', end: '2026-11-20'});
  // 何も入れていなければ原本の文字のまま（「本人との関係（　　　）」「明　・　大　・　昭   年月日生」）
  const blank = sheets(fillShinsei(KANDA, SHINSEI.kanda!, shinseiValues(job(), RATES))).byName.get('事前申請書')!;
  const orig = sheets(KANDA).byName.get('事前申請書')!;
  for (const r of ['J6', 'J9', 'J10', 'AB11', 'J13', 'W13', 'Y15', 'Y16']) assert.equal(cell(blank, r), cell(orig, r), r);
});

test('申請書の画面で入れた項目：行橋市（〒のうしろ・数の欄の改修予定費用）・みやこ町（支給申請書の日付の欄・式の答えは数）・広域連合（承認と支給の申請書・別紙のフリガナ）', () => {
  const j = job({shinsei: INFO});
  const cost = shinseiCost(j, RATES)!;
  // 行橋市：改修予定費用は数（表示形式 #,##0 の欄）
  const yk = sheets(fillShinsei(YUKUHASHI, SHINSEI.yukuhashi!, shinseiValues({...j, insurer: 'yukuhashi'}, RATES))).byName.get('住改・受領委任払')!;
  assert.deepEqual(['F4', 'F9', 'G10', 'Y10', 'F13', 'V13', 'AB18'].map((r) => txt(yk, r)), ['ヤマダ　タロウ', '明・大・昭　23年5月6日生', '800-0300', '0930-00-0000', '山田 太郎', '本人との関係（本人）', '令和8年11月20日']);
  assert.equal(cell(yk, 'AB16'), cell(sheets(YUKUHASHI).byName.get('住改・受領委任払')!, 'AB16')); // 着工予定日は空白（原本のまま）
  assert.match(cell(yk, 'F20'), new RegExp(`^<c r="F20" s="\\d+"><v>${cost}</v></c>$`));
  // みやこ町：承認届出書。支給申請書・内訳明細書は式で同じ（改修費用の式の答えは数）。支給申請書の着工日・完成日は Excel の日付
  const m = sheets(fillShinsei(MIYAKO, SHINSEI.miyako!, shinseiValues({...j, insurer: 'miyako'}, RATES))).byName;
  const top = m.get('住宅改修承認届出書')!;
  assert.deepEqual(['I4', 'I7', 'I8', 'Z9', 'I10', 'N11', 'N12'].map((r) => txt(top, r)), ['ヤマダ　タロウ', '昭和　23年5月6日生', '〒800-0300', '0930-00-0000', '山田 太郎　　　　本人との関係（本人）', '見本居宅介護支援事業所', '見本 花子']);
  assert.match(cell(top, 'I23'), new RegExp(`<v>${cost}</v>`));
  const pay = m.get('住宅改修費支給申請書(受領委任払用)')!;
  assert.equal(txt(pay, 'AA10'), '0930-00-0000');
  assert.match(cell(pay, 'J16'), /<v>46331<\/v>/); // 2026年11月5日
  assert.match(cell(pay, 'X16'), /<v>46346<\/v>/);
  assert.match(cell(pay, 'J18'), new RegExp(`^<c r="J18" s="\\d+"><f>[^<]*</f><v>${cost}</v></c>$`)); // =IF(承認届出書!I23…) の答え（数）
  assert.match(cell(pay, 'J5'), /<v>ヤマダ　タロウ<\/v>/);
  assert.match(cell(pay, 'J8'), /<v>昭和　23年5月6日生<\/v>/);
  assert.match(cell(pay, 'J11'), /<v>山田 太郎　　　　本人との関係（本人）<\/v>/);
  assert.match(cell(m.get('住宅改修内訳明細書')!, 'I5'), /<v>ヤマダ　タロウ<\/v>/);
  // 広域連合：承認申請書（様式第2号）・支給申請書（様式第7号）・別紙
  const g = sheets(fillShinsei(KOUIKI, SHINSEI.kouiki!, shinseiValues({...j, insurer: 'kouiki'}, RATES))).byName;
  const two = g.get('様式第2号（住宅改修承認申請書）')!;
  // 郵便番号は住所の欄の1行目（J9）。住所は2行目（J10）
  assert.deepEqual(['J5', 'J8', 'J9', 'J11', 'O13', 'O14', 'J22'].map((r) => txt(two, r)), ['ヤマダ　タロウ', '昭和　23年5月6日生', '〒800-0300', '山田 太郎　　　　本人との関係（本人）', '見本居宅介護支援事業所', '見本 花子', `${yenText(cost)}円`]);
  const seven = g.get('様式第7号（住宅改修費支給申請書（受領委任払用）')!;
  assert.deepEqual(['J5', 'J8', 'J9', 'AA10', 'J11', 'X12', 'X14', 'J16', 'J18'].map((r) => txt(seven, r)), [
    'ヤマダ　タロウ',
    '昭和　23年5月6日生',
    '〒800-0300',
    '0930-00-0000',
    '山田 太郎　　　　本人との関係（本人）',
    '令和8年11月5日',
    '令和8年11月20日',
    yenText(cost),
    '見本居宅介護支援事業所　見本 花子',
  ]);
  assert.equal(txt(g.get('様式第2号別紙（住宅改修内訳明細書）')!, 'I5'), 'ヤマダ　タロウ');
  // 読み戻す（様式第7号の「事業所名　氏名」はすき間だけの区切りなので読まない。様式第2号から読む）
  const back = readShinsei(fillShinsei(KOUIKI, SHINSEI.kouiki!, shinseiValues({...j, insurer: 'kouiki'}, RATES)))!;
  assert.deepEqual(back.info, {kana: 'ヤマダ　タロウ', era: '昭和', birthY: '23', birthM: '5', birthD: '6', zip: '800-0300', owner: '山田 太郎', relation: '本人', reasonOffice: '見本居宅介護支援事業所', reasonName: '見本 花子', phone: '0930-00-0000', start: '2026-11-05', end: '2026-11-20'});
});

test('申請書から先に作る：見積書の行がない箇所（空白の行だけ）も写真番号と改修の内容の行が出る。寸法は入れたもの。改修費用は手で入れた金額、見積書も手入力もなければ書かない', () => {
  const blankRow: Row = {...blank, id: 'b1', kind: 'material', refId: null, name: '', qty: 0};
  const only = job({
    places: [place('玄関', [blankRow], {dims: {l: '600×850', h: '850'}}), place('トイレ', [{...blankRow, id: 'b2'}]), place('浴室', [{...blankRow, id: 'b3'}], {kind: 2})],
    shinsei: {...NO_SHINSEI, kana: 'ヤマダ'},
  });
  assert.deepEqual(shinseiWorks(only, RATES), ['①玄関　手すりの取り付け　L=600mm×850mm H=850mm', '②トイレ　手すりの取り付け', '③浴室　段差の解消']);
  assert.equal(shinseiCost(only, RATES), null);
  const pre = sheets(fillShinsei(KANDA, SHINSEI.kanda!, shinseiValues(only, RATES))).byName.get('事前申請書')!;
  assert.equal(txt(pre, 'J17'), '　　円'.replace('　　円', txt(sheets(KANDA).byName.get('事前申請書')!, 'J17'))); // 原本のまま
  const manual = job({...only, shinsei: {...NO_SHINSEI, cost: 180000}});
  assert.equal(shinseiCost(manual, RATES), 180000);
  assert.equal(txt(sheets(fillShinsei(KANDA, SHINSEI.kanda!, shinseiValues(manual, RATES))).byName.get('事前申請書')!, 'J17'), '180,000円');
  // 見積書の使う長さより、入れた長さが先
  assert.deepEqual(shinseiWorks(job({places: [place('浴室', [mat('木の手すり 35φ 4m', {lengthCm: 60, pieceLengthM: 4})], {dims: {l: '650', h: '750'}})]}), RATES), ['①浴室　手すりの取り付け　L=650mm H=750mm']);
});

test('改修の種類の名前は保険者の様式の言葉（北九州市「手すり取付」・福岡市「手すりの取付け」。ほかは「手すりの取り付け」。2026-10-29 の指示）', () => {
  const places = [place('浴室', [mat('木の手すり 35φ 4m', {lengthCm: 60, pieceLengthM: 4})]), place('トイレ', [mat('見本の床材', {})], {kind: 3}), place('居室', [mat('見本の引き戸', {})], {kind: 4})];
  const works = (insurer: Insurer) => shinseiWorks(job({places, insurer}), RATES);
  assert.deepEqual(works('kitakyushu'), ['①浴室　手すり取付　L=600mm', '②トイレ　床材等の変更', '③居室　引き戸等への扉の取替え']);
  assert.deepEqual(works('fukuoka'), ['①浴室　手すりの取付け　L=600mm', '②トイレ　床又は通路面の材料変更', '③居室　引き戸等への扉の取替え']);
  for (const insurer of ['kanda', 'yukuhashi', 'miyako', 'kouiki'] as Insurer[]) assert.deepEqual(works(insurer), ['①浴室　手すりの取り付け　L=600mm', '②トイレ　床材の変更', '③居室　扉の取替'], insurer);
  // 写真に書く内容は、改修の種類の名前を書かない（どの保険者でも長さだけ。2026-11-01 の指示「手すりの取り付けなどの項目の名前はいらない」）
  assert.deepEqual(photoNoteLines(places[0]), ['手すり　L=600mm']); // 「手すり　L=600mm」（ユーザーの指示 2026-11-03）
  assert.deepEqual(photoNoteLines(places[1]), []); // 寸法のない種類は自動の文なし（写真は枠いっぱい）
});

/** 範囲（'A7:H22'）→ [左の列, 上の行, 右の列, 下の行]（0始まり） */
const cellsOf = (range: string) => {
  const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(range)!;
  const col = (c: string) => [...c].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
  return [col(m[1]), Number(m[2]) - 1, col(m[3]), Number(m[4]) - 1];
};

test('そのほかの行は改修の種類の頭にそろえて下げる：欄の字体がＭＳ Ｐゴシックならその幅、等幅（行橋市のＭＳ 明朝・平面図の游ゴシック）なら字数で', () => {
  // ユーザーの指示「手すりの取り付けとベースプレートがある場合…上下の位置を合わせる（ベースプレート位置を右にずらし、手すりの取り付けの位置に合わせる）」2026-10-30
  assert.equal(indentOf('②トイレ　'), '　　　　 '); // ＭＳ Ｐゴシックの「トイレ」は全角より狭い
  assert.equal(indentOf('②トイレ　', true), '　　　　　');
  assert.equal(indentOf('①2階廊下　', true), '　　　　　 '); // 半角は全角の半分
  assert.equal(fixedPitch('ＭＳ 明朝'), true);
  assert.equal(fixedPitch('游ゴシック'), true);
  for (const f of ['ＭＳ Ｐゴシック', 'ＭＳ Ｐ明朝', 'BIZ UDP明朝 Medium', 'Meiryo UI', '']) assert.equal(fixedPitch(f), false, f);
  assert.deepEqual(hangLines(['②トイレ　手すりの取り付け', '　　　　 ベースプレート', '③玄関　段差の解消'], true), ['②トイレ　手すりの取り付け', '　　　　　ベースプレート', '③玄関　段差の解消']);
  assert.deepEqual(hangPrefixes(['②トイレ　手すりの取り付け', '　　　　 ベースプレート', '　ちがう下げ方']), [null, '②トイレ　', null]);
  const toilet = (insurer: Insurer) => job({insurer, places: [place('トイレ', [mat('L型手すり')], {dims: {l: '800'}, shinseiText: 'ベースプレート　L=800mm'})]});
  const head = '①トイレ　手すりの取り付け　L=800mm';
  const kanda = shinseiValues(toilet('kanda'), RATES);
  assert.deepEqual(kanda.works, [head, '　　　　 ベースプレート　L=800mm']);
  assert.equal(txt(sheets(fillShinsei(KANDA, SHINSEI.kanda!, kanda)).byName.get('事前申請書')!, 'J14'), `${head}\n　　　　 ベースプレート　L=800mm`); // ＭＳ Ｐゴシック
  const yuku = shinseiValues(toilet('yukuhashi'), RATES);
  const {files: yukuFiles, byName: yukuSheets} = sheets(fillShinsei(YUKUHASHI, SHINSEI.yukuhashi!, yuku));
  assert.equal(txt(yukuSheets.get('住改・受領委任払')!, 'F14'), `${head}\n　　　　　ベースプレート　L=800mm`); // ＭＳ 明朝
  const sheet = SHINSEI.yukuhashi!.sheets.find((x) => x.legend?.box)!;
  const box = anchorsOf(strFromU8(yukuFiles[drawingPath(yukuFiles, sheet.sheet)])).find((a) => /<xdr:cNvSpPr txBox="1"\/>/.test(a) && a.includes(head))!;
  assert.deepEqual([...box.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]), [head, '　　　　　ベースプレート　L=800mm']); // 平面図の工事内容（游ゴシック）
  // 読み戻すと前の行のつづき（どちらの下げ方でも）
  assert.deepEqual(readShinsei(fillShinsei(YUKUHASHI, SHINSEI.yukuhashi!, yuku))?.places, [{photo: 1, name: 'トイレ', kind: 1, text: '手すりの取り付け　L=800mm　ベースプレート　L=800mm'}]);
});

test('平面図：空いた所に工事内容（申請書の改修の内容と同じ行）を書く（平面図そのものは Excel で描く）。箇所がなければ書かない', () => {
  const lines = ['①浴室　手すりの取り付け　L=600mm', '⑤玄関　手すりの取り付け　L=400mm×600mm×600mm', '③トイレ　段差の解消'];
  for (const insurer of ['kanda', 'yukuhashi', 'kouiki'] as const) {
    const sheet = SHINSEI[insurer]!.sheets.find((x) => x.legend?.box)!;
    const files = unzipSync(fillShinsei(TEMPLATES[insurer], SHINSEI[insurer]!, shinseiValues(job({insurer}), RATES)));
    const anchors = anchorsOf(strFromU8(files[drawingPath(files, sheet.sheet)]));
    const box = anchors.filter((a) => /<xdr:cNvSpPr txBox="1"\/>/.test(a) && a.includes(lines[0]));
    assert.equal(box.length, 1, insurer);
    assert.deepEqual([...box[0].matchAll(/<a:p>[\s\S]*?<a:t>([^<]*)<\/a:t>[\s\S]*?<\/a:p>/g)].map((m) => m[1]), lines, insurer);
    assert.match(box[0], /<a:noFill\/><a:ln w="9525"><a:noFill\/><\/a:ln>/); // 線・塗りなし
    assert.doesNotMatch(box[0], /Overflow="clip"/); // 行が多くても隠さない
    // 置き場所：原本の空いた所（前の申請の平面図で工事内容を書いていた所）
    const [c1, r1, c2, r2] = cellsOf(sheet.legend!.box!);
    const {from, to} = anchorOf(box[0]);
    assert.deepEqual([from[0], from[2]], [c1, r1], insurer);
    assert.ok(to[0] <= c2 + 1 && to[2] <= r2 + 1, `${insurer} ${to}`);
    // 図形の番号（cNvPr の id）は重ならない
    const ids = [...anchors.join('').matchAll(/<xdr:cNvPr\b[^>]*\sid="(\d+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, insurer);
    // 箇所がなければ足さない（原本の図形のまま）
    const none = unzipSync(fillShinsei(TEMPLATES[insurer], SHINSEI[insurer]!, shinseiValues(job({insurer, places: []}), RATES)));
    const orig = unzipSync(TEMPLATES[insurer]);
    const path = drawingPath(none, sheet.sheet);
    assert.equal(path ? strFromU8(none[path]) : '', path ? strFromU8(orig[path]) : '', insurer);
  }
  // みやこ町は平面図の下の欄（M48。折り返しの書式）に1行ずつ
  const my = sheets(fillShinsei(MIYAKO, SHINSEI.miyako!, shinseiValues(job({insurer: 'miyako'}), RATES))).byName.get('平面図')!;
  assert.equal(txt(my, 'M48'), lines.join('\n'));
  // 苅田町・行橋市の平面図の表題：C2 に氏名（「様邸　平面図」は原本の AC2）
  assert.equal(txt(sheets(fillShinsei(YUKUHASHI, SHINSEI.yukuhashi!, shinseiValues(job({insurer: 'yukuhashi'}), RATES))).byName.get('平面図  (2)')!, 'C2'), '山田 太郎');
});

test('写真貼付用紙：写真番号の用紙の改修前・改修後の枠の中に写真を貼る（縦横の比はそのまま・Excel で動かせる）。用紙のない番号・広域連合の2枚目には貼らない', () => {
  const jpeg = (n: number) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, n, 0xff, 0xd9]); // 写真のファイルはそのまま入る
  const photoImages = {1: {before: {bytes: jpeg(1), w: 1600, h: 1200}, after: {bytes: jpeg(2), w: 900, h: 1600}}, 5: {before: {bytes: jpeg(3), w: 1200, h: 1200}}, 7: {after: {bytes: jpeg(4), w: 10, h: 10}}};
  // 浴室①・玄関⑤に写真（トイレ③はなし。写真番号⑦の箇所はない）。みやこ町の写真の用紙は④まで
  const expected: Record<Insurer, string[]> = {
    kanda: ['1 :before:1', '1 :after:2', '1  (5):before:3'],
    yukuhashi: ['住改・写真 ①:before:1', '住改・写真 ①:after:2', '住改・写真④ (3):before:3'],
    miyako: ['写真 (1):before:1', '写真 (1):after:2'],
    kouiki: ['写真貼付用紙:before:1', '写真貼付用紙:after:2', '写真貼付用紙 (5):before:3'],
    // 福岡市：施工前と施工後は別の用紙・1枚に写真番号2つ（⑤は施工前の3枚目の上）
    fukuoka: ['写真貼付台紙（事前）:before:1', '写真貼付台紙（完了）:after:2', '写真貼付台紙（事前） (3):before:3'],
    // 北九州市：内容報告書（改修前）は1枚に写真番号1つ（⑤は5枚目）、完了報告書（改修後）は1枚に2つ。
    // 改修後の写真は内容報告書の「改修後のイメージ図」にも貼る（改修前と同じ写真に線を書き込んだもの。photoPair.ts）
    kitakyushu: ['内容報告書（写真）:before:1', '内容報告書（写真）:after:2', '完了報告書（写真）:after:2', '内容報告書（写真） (5):before:3'],
    // 久留米市：市の「完成後の状態を確認できる書類」（工事箇所ごとに1枚。工事前・工事後の写真。⑤は5枚目。2026-11-12）
    kurume: ['完成後の状態を確認できる書類①:before:1', '完成後の状態を確認できる書類①:after:2', '完成後の状態を確認できる書類⑤:before:3'],
    // 飯塚市：事前申請用（改修前だけ）と支給申請用（改修前・改修後）の両方に。⑤は5枚目
    iizuka: ['事前写真①:before:1', '事前写真⑤:before:3', '支給写真①:before:1', '支給写真①:after:2', '支給写真⑤:before:3'],
    // 大分市：行橋市の原本と同じ工事写真添付用紙
    oita: ['住改・写真 ①:before:1', '住改・写真 ①:after:2', '住改・写真④ (3):before:3'],
  };
  for (const insurer of ['kanda', 'yukuhashi', 'miyako', 'kouiki', 'fukuoka', 'kitakyushu', 'kurume', 'iizuka', 'oita'] as const) {
    const files = unzipSync(fillShinsei(TEMPLATES[insurer], SHINSEI[insurer]!, {...shinseiValues(job({insurer}), RATES), photoImages}));
    const got: string[] = [];
    const entries = SHINSEI[insurer]!.sheets.filter((x) => x.photoPlace);
    for (const sheet of entries.filter((x, i) => entries.findIndex((y) => y.sheet === x.sheet) === i)) {
      const path = drawingPath(files, sheet.sheet);
      if (!path) continue;
      const d = strFromU8(files[path]);
      const relsPath = path.replace(/([^/]+)$/, '_rels/$1.rels');
      const rels = files[relsPath] ? strFromU8(files[relsPath]) : '';
      for (const a of anchorsOf(d).filter((x) => x.includes('<xdr:pic>'))) {
        const rid = /<a:blip r:embed="([^"]+)"/.exec(a)![1];
        const target = new RegExp(`<Relationship [^>]*Id="${rid}"[^>]*Type="[^"]*/image"[^>]*Target="\\.\\./media/([^"]+)"`).exec(rels)?.[1];
        assert.ok(target?.endsWith('.jpeg'), `${insurer} ${sheet.sheet} ${rid}`);
        const bytes = files[`xl/media/${target}`];
        // どちらの枠か：写真の左上・右下が枠の中
        const {from, to} = anchorOf(a);
        const slot = (['before', 'after'] as const).find((k) =>
          entries.some((e) => {
            if (e.sheet !== sheet.sheet || !e.photoPlace![k]) return false;
            const [c1, r1, c2, r2] = cellsOf(e.photoPlace![k]!);
            return from[0] >= c1 && from[2] >= r1 && to[0] <= c2 && to[2] <= r2;
          }),
        );
        got.push(`${sheet.sheet}:${slot}:${bytes[4]}`);
        // 縦横の比はそのまま（1600×1200 → 4:3、900×1600、1200×1200）・比を変えない設定
        const [cx, cy] = /<a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(a)!.slice(1).map(Number);
        const img = Object.values(photoImages).flatMap((x) => Object.values(x)).find((x) => x.bytes[4] === bytes[4])!;
        assert.ok(Math.abs(cx / cy - img.w / img.h) < 0.01, `${insurer} ${cx}/${cy}`);
        assert.match(a, /<a:picLocks noChangeAspect="1"\/>/);
      }
      if (d.includes('<xdr:pic>')) assert.match(d.match(/<xdr:wsDr\b[^>]*>/)![0], /xmlns:r="http:\/\/schemas\.openxmlformats\.org\/officeDocument\/2006\/relationships"/);
      const ids = [...d.matchAll(/<xdr:cNvPr\b[^>]*\sid="(\d+)"/g)].map((m) => m[1]);
      assert.equal(new Set(ids).size, ids.length, `${insurer} ${sheet.sheet}`);
    }
    assert.deepEqual(got.sort(), [...expected[insurer]].sort(), insurer);
    assert.match(strFromU8(files['[Content_Types].xml']), /<Default Extension="jpeg" ContentType="image\/jpeg"\/>/);
    assert.ok(readShinsei(zipSync(files)), insurer); // 開き直せる（読み戻せる）
  }
  // 向き・大きさ（ユーザーの指示「写真の方向転換」「角を持って縮小・拡大」）：写真の図形を回す前の四角に置いて rot だけ回す。
  // 回したあとの写真が枠に収まる大きさ（縦横の比はそのまま）、縮めた写真は小さく（まん中はそのまま）
  const edited = {1: {before: {...photoImages[1].before, edit: {rot: 90, scale: 1}}, after: {...photoImages[1].after, edit: {rot: 0, scale: 0.5}}}};
  const ef = unzipSync(fillShinsei(KOUIKI, SHINSEI.kouiki!, {...shinseiValues(job({insurer: 'kouiki'}), RATES), photoImages: edited}));
  const kSheet = SHINSEI.kouiki!.sheets.find((x) => x.photoPlace)!;
  const pics = anchorsOf(strFromU8(ef[drawingPath(ef, kSheet.sheet)!])).filter((x) => x.includes('<xdr:pic>'));
  const ext = (a: string) => /<a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(a)!.slice(1).map(Number);
  const [rotated, small] = pics;
  assert.match(rotated, /<a:xfrm rot="5400000">/);
  assert.doesNotMatch(small, /rot="/);
  const [rw, rh] = ext(rotated);
  assert.ok(Math.abs(rw / rh - 1600 / 1200) < 0.01); // 回す前の形（1600×1200）のまま
  const unedited = anchorsOf(strFromU8(unzipSync(fillShinsei(KOUIKI, SHINSEI.kouiki!, {...shinseiValues(job({insurer: 'kouiki'}), RATES), photoImages}))[drawingPath(ef, kSheet.sheet)!])).filter((x) => x.includes('<xdr:pic>'));
  const [ow, oh] = ext(unedited[1]);
  const [sw, sh] = ext(small);
  assert.ok(Math.abs(sw - ow / 2) <= 2 && Math.abs(sh - oh / 2) <= 2, `${sw}×${sh} / ${ow}×${oh}`);
  // 回した写真の外側の四角（高さ＝回す前の幅）は、改修前の枠の高さに収まる
  const [c1, r1, c2, r2] = cellsOf(kSheet.photoPlace!.before!);
  const {from, to} = anchorOf(rotated);
  assert.ok(from[2] >= r1 && to[2] <= r2 + 1, `${from} ${to} / ${r1}-${r2}`);
  assert.ok(c1 >= 0 && c2 >= c1);
  // Excel は 90°回した図形の置き場所（from・to）を、まん中で 90°回した四角（縦横を入れかえた四角）で持つ：置き場所の幅＝回す前の高さ、高さ＝回す前の幅。まん中は同じ
  const lay = sheetLayout(strFromU8(ef[sheetPath(ef, kSheet.sheet)]));
  const [ax1, ay1, ax2, ay2] = [posPx(from[0], from[1], lay.colW), posPx(from[2], from[3], lay.rowH), posPx(to[0], to[1], lay.colW), posPx(to[2], to[3], lay.rowH)];
  const [ox, oy] = /<a:off x="(-?\d+)" y="(-?\d+)"\/>/.exec(rotated)!.slice(1).map((v) => Number(v) / 9525);
  assert.ok(Math.abs(ax2 - ax1 - rh / 9525) < 1 && Math.abs(ay2 - ay1 - rw / 9525) < 1, `置き場所が縦横を入れかえた四角でない ${[ax1, ay1, ax2, ay2]} / ${rw}×${rh}`);
  assert.ok(Math.abs((ax1 + ax2) / 2 - (ox + rw / 9525 / 2)) < 1 && Math.abs((ay1 + ay2) / 2 - (oy + rh / 9525 / 2)) < 1, '置き場所のまん中が写真のまん中でない');
  // 写真がなければ、写真のファイル・図形は足さない
  const plain = unzipSync(fillShinsei(KOUIKI, SHINSEI.kouiki!, shinseiValues(job({insurer: 'kouiki'}), RATES)));
  assert.ok(!Object.keys(plain).some((k) => k.startsWith('xl/media/') && !unzipSync(KOUIKI)[k]));
  assert.doesNotMatch(strFromU8(plain['[Content_Types].xml']), /Extension="jpeg"/);
});

test('写真の用紙の写真の横（下）に書く欄：縦の写真はまん中に・写真の右に書く欄、横の写真・写真のない枠は写真が上・書く欄は下で中央ぞろえ（ユーザーの指示「写真をめいいっぱいにしない」「画像を上に、画像の下に寸法」）', () => {
  const frame = {x: 0, y: 0, w: 600, h: 300};
  const lines = ['手すりの取り付け　L=800mm H=600mm', 'ベースプレート　L=800mm'];
  // 書くことがなければ枠いっぱい（前と同じ）
  assert.deepEqual(photoNoteLayout(frame, {w: 900, h: 1600}, []), {photo: frame, note: null, align: 'left'});
  // 縦の写真：枠の高さに合わせた写真の幅をまん中に、写真の右の空いた所を書く欄に（ユーザーの指示「縦型の写真の場合は、中央に…その右側に長さ」2026-10-29）
  const tall = photoNoteLayout(frame, {w: 900, h: 1600}, lines);
  assert.ok(Math.abs(tall.photo.w - (((300 - 8) * 900) / 1600 + 8)) < 0.01, JSON.stringify(tall));
  assert.ok(Math.abs(tall.photo.x + tall.photo.w / 2 - 300) < 0.01, JSON.stringify(tall)); // まん中
  assert.ok(tall.note && Math.abs(tall.note.x - (tall.photo.x + tall.photo.w)) < 0.01 && Math.abs(tall.note.x + tall.note.w - 600) < 0.01 && tall.note.w > 100 && tall.note.h === 300 && tall.photo.h === 300);
  assert.equal(tall.align, 'left');
  // 横の写真：上に写真、その下に NOTE_GAP あけて書く欄（あけた分もふくめて枠の高さの 16〜32%）。文字は中央ぞろえ
  // （ユーザーの指示「写真と文字の位置を少しだけずらす。（文字をもう少し下にする）」2026-10-25。前は写真のすぐ下）
  const wide = photoNoteLayout(frame, {w: 1600, h: 1200}, lines);
  assert.ok(wide.note && wide.photo.y === 0 && wide.note.w === 600 && wide.note.h + NOTE_GAP >= 48 && wide.note.h + NOTE_GAP <= 96, JSON.stringify(wide));
  assert.ok(Math.abs(wide.note.y - wide.photo.h - NOTE_GAP) < 0.01 && Math.abs(wide.photo.h + NOTE_GAP + wide.note.h - 300) < 0.01);
  assert.equal(wide.align, 'center');
  assert.ok(NOTE_GAP >= 6 && NOTE_GAP <= 12); // 少しだけ（字の半行ほど）
  // 枠より横に長い写真は、写真の高さまでが写真の所で、書く欄は NOTE_GAP あけたその下から（余った高さは書く欄に）
  const pano = photoNoteLayout(frame, {w: 3200, h: 1000}, lines);
  assert.ok(Math.abs(pano.photo.h - ((600 - 8) * 1000) / 3200 - 8) < 0.01 && pano.note!.y === pano.photo.h + NOTE_GAP && pano.note!.y + pano.note!.h === 300, JSON.stringify(pano));
  // 横の写真を 90°回すと縦の写真と同じ（縦の写真の右の書く欄は、あけない）。写真のない枠は下に書く欄
  const turned = photoNoteLayout(frame, {w: 1600, h: 900, rot: 90}, lines);
  assert.ok(Math.abs(turned.photo.w - tall.photo.w) < 0.01 && turned.note!.y === 0);
  const none = photoNoteLayout(frame, null, lines);
  assert.ok(none.photo.y === 0 && none.note!.y === none.photo.h + NOTE_GAP && none.note!.y > 200);
  // 写真の下の端から書く欄の文字の上まで：写真の余白（4画素）＋あけた分＋書く欄の上の余白。前の 7画素より NOTE_GAP 下。どれも枠の中
  for (const [size, l] of [[{w: 1600, h: 1200}, wide], [{w: 3200, h: 1000}, pano]] as const) {
    const pic = photoPlacement(l.photo, size.w, size.h);
    assert.ok(Math.abs(l.note!.y + NOTE_INSET.y - (pic.y + pic.h) - (7 + NOTE_GAP)) < 0.01, JSON.stringify([pic, l.note]));
    assert.ok(l.note!.y + l.note!.h <= frame.y + frame.h + 1e-9 && pic.y + pic.h <= l.photo.y + l.photo.h);
  }
  // 低い枠・行の多い書く欄でも、書く欄はなくならず、字は入る大きさ（6pt まで小さく）
  const many = photoNoteLayout({x: 0, y: 0, w: 600, h: 120}, {w: 1600, h: 1200}, [...lines, ...lines, ...lines]);
  assert.ok(many.note!.h > 20 && many.note!.y + many.note!.h === 120 && photoNotePt(many.note!, [...lines, ...lines, ...lines]) >= 6, JSON.stringify(many));
  // 書く内容：自動の文（寸法だけ。手すりは長さと高さ、段差の解消は W・D・H）のあとに、手で足した行（空の行は書かない）
  // （ユーザーの指示「手すりの取り付けなどの項目の名前はいらない。Ｌ＝600mmのみでよい」2026-11-01・「ここは長さと高さどちらも表示する」2026-12-02）
  assert.deepEqual(photoNoteLines({kind: 1, rows: [], dims: {l: '800', h: '600'}, photoNote: 'ベースプレート　L=800mm\n\n 補強板 '}), ['手すり　L=800mm H=600mm', 'ベースプレート　L=800mm', '補強板']);
  assert.deepEqual(photoNoteLines({kind: 1, rows: [], dims: {h: '850'}}), ['手すり　H=850mm']); // 高さだけでも
  assert.deepEqual(photoNoteLines({kind: 2, rows: [], dims: {w: '600', d: '350', h: '150'}}), ['W600mm D350mm H150mm']);
  assert.deepEqual(photoNoteLines({kind: 1, rows: [], dims: {l: '400×600'}, shinseiText: '見本の補足'}), ['手すり　L=400mm×600mm', '見本の補足']);
});

test('写真の用紙（Excel）：改修前の写真の横（上）の書く欄に、自動の文と手で足した行をテキストボックスで書き、写真は残りの所に。改修後は写真を枠いっぱい。写真のない写真番号にも書く', () => {
  const jpeg = (n: number) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, n, 0xff, 0xd9]);
  const j = job({insurer: 'kanda', places: job().places.map((p, i) => (i === 0 ? {...p, photoNote: 'ベースプレート　L=800mm'} : p))});
  // 浴室①：改修前は縦の写真（900×1600）、改修後は横の写真（1600×1200）
  const files = unzipSync(fillShinsei(KANDA, SHINSEI.kanda!, {...shinseiValues(j, RATES), photoImages: {1: {before: {bytes: jpeg(1), w: 900, h: 1600}, after: {bytes: jpeg(2), w: 1600, h: 1200}}}}));
  const anchors = anchorsOf(strFromU8(files[drawingPath(files, '1 ')!]));
  const isNote = (a: string) => /name="改修[前後]の説明 \d+"/.test(a); // 足した書く欄（原本のテキストボックスとは名前で分ける）
  const boxes = anchors.filter(isNote);
  const pics = anchors.filter((a) => a.includes('<xdr:pic>'));
  // 書く欄は改修前の枠だけ（ユーザーの指示「改修後には入れる必要はありません。改修前の時に、工務店さんの方に…内容を伝える時に、見やすく分かりやすく伝えるもの」）
  assert.equal(boxes.length, 1);
  assert.match(boxes[0], /name="改修前の説明 \d+"/);
  // 改修の種類の名前は書かない（用紙の「実施した工事種類」の■で分かる。ユーザーの指示「手すりの取り付けなどの項目の名前はいらない」2026-11-01）
  assert.deepEqual([...boxes[0].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]), ['手すり　L=600mm', 'ベースプレート　L=800mm']);
  // 字体は原本のテキストボックスと同じテーマの本文の字体（書かないと明朝などで出る）
  assert.match(boxes[0], /<xdr:style>.*<a:fontRef idx="minor">.*<\/xdr:style><xdr:txBody>/);
  const sheet = SHINSEI.kanda!.sheets.find((x) => x.sheet === '1 ')!;
  const inFrame = (a: string, k: 'before' | 'after') => {
    const [c1, r1, c2, r2] = cellsOf(sheet.photoPlace![k]!);
    const {from, to} = anchorOf(a);
    return from[0] >= c1 && from[2] >= r1 && to[0] <= c2 + 1 && to[2] <= r2 + 1; // 枠の右・下の端まで（終わりは次の欄の始まり）
  };
  const [bp, ap] = (['before', 'after'] as const).map((k) => pics.find((a) => inFrame(a, k))!);
  assert.ok(inFrame(boxes[0], 'before'));
  // 改修前の縦の写真は書く欄の左（書く欄の始まりの列は、写真の終わりの列より右か同じ）
  assert.ok(anchorOf(boxes[0]).from[0] >= anchorOf(bp).to[0] - 1, `${JSON.stringify(anchorOf(bp))} ${JSON.stringify(anchorOf(boxes[0]))}`);
  // 改修後の写真は、書く欄なしで枠いっぱい（前と同じ置き方）
  const lay = sheetLayout(strFromU8(files[sheetPath(files, '1 ')]));
  const full = photoPlacement(rangeBox(lay, sheet.photoPlace!.after!), 1600, 1200);
  const [ox, oy, cx, cy] = /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(ap)!.slice(1).map((n) => Number(n) / 9525);
  assert.ok(Math.abs(ox - full.x) < 1 && Math.abs(oy - full.y) < 1 && Math.abs(cx - full.w) < 1 && Math.abs(cy - full.h) < 1, `${[ox, oy, cx, cy]} / ${JSON.stringify(full)}`);
  // 写真のない写真番号（⑤玄関）にも、改修前の枠の下に書く欄（自動の文だけ。中央ぞろえ）。改修後の枠には書かない
  const five = anchorsOf(strFromU8(files[drawingPath(files, '1  (5)')!])).filter(isNote);
  assert.equal(five.length, 1);
  assert.match(five[0], /name="改修前の説明 \d+"/);
  assert.deepEqual([...five[0].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]), ['手すり　L=400mm×600mm×600mm']);
  assert.match(five[0], /<a:p><a:pPr algn="ctr"\/>/);
  // 画面のプレビュー（photoImages なし）では書かない（画面は枠に重ねて描く）
  const pv = unzipSync(fillShinsei(KANDA, SHINSEI.kanda!, shinseiValues(j, RATES)));
  assert.ok(!anchorsOf(strFromU8(pv[drawingPath(pv, '1 ')!] ?? new Uint8Array())).some(isNote));
});

test('写真への書き込み（Excel）：写真のすぐ上に Excel の図形で。位置は写真の見えている四角の中の割合のとおり（直線は向きを flipH・flipV、回した四角形は置き場所の縦横を入れかえ）', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 7, 0xff, 0xd9]);
  const base = {line: 'FF0000', width: 2.25, dash: 'solid', fill: '', size: 11, color: '000000'} as const;
  const marks: PhotoMark[] = [
    {...base, id: 'a', kind: 'line', x1: 0.1, y1: 0.9, x2: 0.6, y2: 0.2, end: true, dash: 'sysDot', line: '0070C0', width: 4.5},
    {...base, id: 'b', kind: 'rect', x1: 0.2, y1: 0.3, x2: 0.6, y2: 0.5, rot: 90, fill: 'FFFF00'},
    {...base, id: 'c', kind: 'text', x1: 0.5, y1: 0.05, x2: 0.95, y2: 0.25, text: '手すり L=800mm\n\nH=750 <&>', size: 14, color: '00B050', bold: true, fill: 'FFFFFF', line: ''},
    {...base, id: 'd', kind: 'ellipse', x1: 0.7, y1: 0.6, x2: 0.9, y2: 0.8},
  ];
  const j = job({insurer: 'kanda'});
  const files = unzipSync(fillShinsei(KANDA, SHINSEI.kanda!, {...shinseiValues(j, RATES), photoImages: {1: {before: {bytes: jpeg, w: 1600, h: 1200, marks}}}}));
  const anchors = anchorsOf(strFromU8(files[drawingPath(files, '1 ')!]));
  const at = anchors.findIndex((a) => a.includes('<xdr:pic>'));
  const shapes = anchors.slice(at + 1, at + 5);
  assert.deepEqual(shapes.map((a) => /name="([^"]+?) \d+"/.exec(a)![1]), ['直線矢印コネクタ', '正方形/長方形', 'テキスト ボックス', '楕円']);
  const [line, rect, text, ellipse] = shapes;
  // 写真の見えている四角（Excel の写真と同じ計算）
  const sheet = SHINSEI.kanda!.sheets.find((x) => x.sheet === '1 ')!;
  const lay = sheetLayout(strFromU8(files[sheetPath(files, '1 ')]));
  const parts = photoNoteLayout(rangeBox(lay, sheet.photoPlace!.before!), {w: 1600, h: 1200}, photoNoteLines(j.places[0]));
  const vb = photoPlacement(parts.photo, 1600, 1200);
  const xf = (a: string) => /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(a)!.slice(1).map((n) => Number(n) / 9525);
  const close = (got: number[], want: number[]) => assert.ok(got.every((v, i) => Math.abs(v - want[i]) < 0.5), `${got} / ${want}`);
  // 直線：始点（左下）→ 終点（右上）なので上下を反転（flipV）。四角は始点・終点を囲む四角
  close(xf(line), [vb.x + 0.1 * vb.w, vb.y + 0.2 * vb.h, 0.5 * vb.w, 0.7 * vb.h]);
  assert.match(line, /<xdr:cxnSp macro=""><xdr:nvCxnSpPr>/);
  assert.match(line, /<a:xfrm flipV="1">/);
  assert.match(line, /<a:prstGeom prst="straightConnector1">/);
  assert.match(line, /<a:ln w="57150" cap="rnd"><a:solidFill><a:srgbClr val="0070C0"\/><\/a:solidFill><a:prstDash val="sysDot"\/><a:tailEnd type="triangle" w="med" len="med"\/><\/a:ln>/);
  // 回した四角形：xfrm は回す前の四角、置き場所（from・to）は縦横を入れかえた四角
  close(xf(rect), [vb.x + 0.2 * vb.w, vb.y + 0.3 * vb.h, 0.4 * vb.w, 0.2 * vb.h]);
  assert.match(rect, /<a:xfrm rot="5400000">/);
  assert.match(rect, /<a:solidFill><a:srgbClr val="FFFF00"\/><\/a:solidFill><a:ln w="28575"><a:solidFill><a:srgbClr val="FF0000"\/>/);
  const {from, to} = anchorOf(rect);
  const [fx, fy, tx, ty] = [posPx(from[0], from[1], lay.colW), posPx(from[2], from[3], lay.rowH), posPx(to[0], to[1], lay.colW), posPx(to[2], to[3], lay.rowH)];
  close([tx - fx, ty - fy], [0.2 * vb.h, 0.4 * vb.w]);
  // テキストボックス：段落ごと（空の行も）・大きさ・色・太字・文字の高さに合わせる・枠線なし。& < > は書けるように
  assert.match(text, /<xdr:cNvSpPr txBox="1"\/>/);
  assert.match(text, /<a:noFill\/><\/a:ln>|<a:ln><a:noFill\/><\/a:ln>/);
  assert.deepEqual([...text.matchAll(/<a:p>(.*?)<\/a:p>/g)].map((m) => /<a:t>([^<]*)<\/a:t>/.exec(m[1])?.[1] ?? ''), ['手すり L=800mm', '', 'H=750 &lt;&amp;&gt;']);
  assert.match(text, /<a:rPr lang="ja-JP" altLang="en-US" sz="1400" b="1"><a:solidFill><a:srgbClr val="00B050"\/><\/a:solidFill><\/a:rPr>/);
  assert.match(text, /anchor="t"><a:spAutoFit\/><\/a:bodyPr>/);
  assert.match(text, /<a:fontRef idx="minor">/);
  assert.match(ellipse, /prst="ellipse"/);
  assert.doesNotMatch(ellipse, /<xdr:txBody>/); // 文字のない図形には文字の欄を書かない
  // 図形の番号は重ならない
  const ids = [...strFromU8(files[drawingPath(files, '1 ')!]).matchAll(/<xdr:cNvPr\b[^>]*\sid="(\d+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
});

test('写真の日付（日付入りカメラ）を Excel に：写真の右下のテキストボックス（右ぞろえ・1行・赤い太字。白は灰色のふち）', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 7, 0xff, 0xd9]);
  const j = job({insurer: 'kanda'});
  const out = (color: 'red' | 'white') => {
    const files = unzipSync(fillShinsei(KANDA, SHINSEI.kanda!, {...shinseiValues(j, RATES), photoImages: {1: {after: {bytes: jpeg, w: 1600, h: 1200, marks: [stampMark('2026-12-16', color)]}}}}));
    const anchors = anchorsOf(strFromU8(files[drawingPath(files, '1 ')!]));
    const at = anchors.findIndex((a) => a.includes('<xdr:pic>'));
    return {files, pic: anchors[at], box: anchors[at + 1]};
  };
  const {files, pic, box} = out('red');
  assert.match(box, /name="テキスト ボックス \d+"/);
  assert.deepEqual([...box.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]), ['2026年12月16日']);
  assert.match(box, /<a:pPr algn="r"\/>/);
  assert.match(box, /wrap="none"/);
  assert.match(box, / b="1"><a:solidFill><a:srgbClr val="FF2A1A"\/>/);
  // 写真の見えている四角の右下（右と下の端が写真の右・下の端の近く）
  const xf = (a: string) => /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(a)!.slice(1).map((n) => Number(n) / 9525);
  const [px, py, pw, ph] = xf(pic);
  const [bx, by, bw, bh] = xf(box);
  assert.ok(bx >= px && by >= py && bx + bw <= px + pw + 0.5 && by + bh <= py + ph + 0.5, `${[bx, by, bw, bh]} / ${[px, py, pw, ph]}`);
  assert.ok(px + pw - (bx + bw) < pw * 0.05 && py + ph - (by + bh) < ph * 0.05, `右下 ${[bx, by, bw, bh]} / ${[px, py, pw, ph]}`);
  assert.ok(bx > px + pw * 0.3);
  void files;
  assert.match(out('white').box, /<a:ln w="6350"><a:solidFill><a:srgbClr val="404040"\/><\/a:solidFill><\/a:ln><a:solidFill><a:srgbClr val="FFFFFF"\/>/);
});

test('手書きの線・補強板（Excel）：Excel のフリーフォーム（custGeom）で。手書きの線は点をつなぎ端と角を丸く、補強板は四角と斜めの線', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 7, 0xff, 0xd9]);
  const base = {width: 3, dash: 'solid', fill: '', size: 11, color: '000000'} as const;
  const marks: PhotoMark[] = [
    {...base, id: 'p', kind: 'pen', x1: 0.1, y1: 0.1, x2: 0.5, y2: 0.3, line: 'FFFF00', pts: [[0, 0], [0.5, 1], [1, 0.2]]},
    {...base, id: 'b', kind: 'board', x1: 0.6, y1: 0.6, x2: 0.9, y2: 0.8, line: '996633', width: 2.25, pts: [[0, 1], [1, 0]], rot: 90},
    {...base, id: 't', kind: 'text', x1: 0.1, y1: 0.6, x2: 0.4, y2: 0.7, line: '', fill: 'FFFFFF', color: 'FF0000', text: '①\n\n手すり', font: 'メイリオ'},
  ];
  const j = job({insurer: 'kanda'});
  const files = unzipSync(fillShinsei(KANDA, SHINSEI.kanda!, {...shinseiValues(j, RATES), photoImages: {1: {before: {bytes: jpeg, w: 1600, h: 1200, marks}}}}));
  const anchors = anchorsOf(strFromU8(files[drawingPath(files, '1 ')!]));
  const at = anchors.findIndex((a) => a.includes('<xdr:pic>'));
  const [pen, board] = anchors.slice(at + 1, at + 3);
  assert.match(pen, /name="フリーフォーム \d+"/);
  assert.match(board, /name="補強板 \d+"/);
  const ext = (a: string) => /<a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(a)!.slice(1).map(Number);
  const [pw, ph] = ext(pen);
  const paths = (a: string) => [...a.matchAll(/<a:path ([^>]*)>(.*?)<\/a:path>/g)].map((m) => ({attr: m[1], pts: [...m[2].matchAll(/<a:pt x="(\d+)" y="(\d+)"\/>/g)].map((q) => [Number(q[1]), Number(q[2])])}));
  const pp = paths(pen);
  assert.equal(pp.length, 1);
  assert.match(pp[0].attr, new RegExp(`w="${pw}" h="${ph}" fill="none"`));
  assert.deepEqual(pp[0].pts, [[0, 0], [Math.round(0.5 * pw), ph], [pw, Math.round(0.2 * ph)]]);
  assert.match(pen, /<a:noFill\/><a:ln w="38100" cap="rnd"><a:solidFill><a:srgbClr val="FFFF00"\/><\/a:solidFill><a:round\/><\/a:ln>/);
  // 補強板：四角（閉じた形）と斜めの線（左下 → 右上）。回した図形は xfrm に rot
  const [bw, bh] = ext(board);
  const bp = paths(board);
  assert.deepEqual(bp.map((x) => x.pts), [
    [[0, 0], [bw, 0], [bw, bh], [0, bh]],
    [[0, bh], [bw, 0]],
  ]);
  assert.match(board, /<a:close\/><\/a:path>/);
  assert.match(board, /<a:xfrm rot="5400000">/);
  assert.match(board, /<a:ln w="28575"><a:solidFill><a:srgbClr val="996633"\/>/);
  // 文字のフォント（Excel のフォントの名前のまま。空の行も同じフォント）
  const text = anchors[at + 3];
  assert.match(text, /<a:rPr lang="ja-JP" altLang="en-US" sz="1100"><a:solidFill><a:srgbClr val="FF0000"\/><\/a:solidFill><a:latin typeface="メイリオ"\/><a:ea typeface="メイリオ"\/><a:cs typeface="メイリオ"\/><\/a:rPr><a:t>①<\/a:t>/);
  assert.match(text, /<a:endParaRPr lang="ja-JP" altLang="en-US" sz="1100"><a:latin typeface="メイリオ"\/><a:ea typeface="メイリオ"\/><a:cs typeface="メイリオ"\/><\/a:endParaRPr>/);
});

test('塗りつぶしのテクスチャ（Excel）：四角（閉じた形）・長方形を木目で塗ると、テクスチャの PNG を1回だけ入れて敷きつめる（blipFill の tile）', () => {
  // ユーザーの指示「こんな感じの塗りつぶしの選択肢をあたえる」（2026-12-02。Excel の「図形の塗りつぶし → テクスチャ」）
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 7, 0xff, 0xd9]);
  const base = {width: 2, dash: 'solid', size: 11, color: '000000', line: 'FFFF00'} as const;
  const quad: [number, number][] = [[0, 0], [1, 0.1], [0.9, 1], [0.1, 0.9], [0, 0]];
  const marks: PhotoMark[] = [
    {...base, id: 'q', kind: 'pen', x1: 0.1, y1: 0.1, x2: 0.5, y2: 0.3, fill: textureColor('wood'), tex: 'wood', pts: quad},
    {...base, id: 'r', kind: 'rect', x1: 0.6, y1: 0.6, x2: 0.9, y2: 0.8, fill: textureColor('wood'), tex: 'wood'},
    {...base, id: 'o', kind: 'pen', x1: 0.1, y1: 0.5, x2: 0.4, y2: 0.6, fill: textureColor('wood'), tex: 'wood', pts: [[0, 0], [1, 1]]}, // 開いた線は塗らない
  ];
  const j = job({insurer: 'kanda'});
  const files = unzipSync(fillShinsei(KANDA, SHINSEI.kanda!, {...shinseiValues(j, RATES), photoImages: {1: {before: {bytes: jpeg, w: 1600, h: 1200, marks}}}}));
  const drawing = drawingPath(files, '1 ')!;
  const anchors = anchorsOf(strFromU8(files[drawing]));
  const at = anchors.findIndex((a) => a.includes('<xdr:pic>'));
  const [q, r, o] = anchors.slice(at + 1, at + 4);
  const blip = /<a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="(rId\d+)"\/><a:srcRect\/><a:tile tx="0" ty="0" sx="50000" sy="50000" flip="none" algn="tl"\/><\/a:blipFill>/;
  const [rq, rr] = [blip.exec(q)?.[1], blip.exec(r)?.[1]];
  assert.ok(rq && rr && rq === rr, `${q}\n${r}`); // 同じテクスチャは同じ絵
  assert.doesNotMatch(q, /fill="none">/); // 四角の線の形も塗る
  assert.match(o, /<a:noFill\/>/);
  const rels = strFromU8(files[drawing.replace(/([^/]+)$/, '_rels/$1.rels')]);
  const target = new RegExp(`Id="${rq}"[^>]*Target="\\.\\./media/(image\\d+\\.png)"`).exec(rels)?.[1];
  assert.ok(target, rels);
  assert.deepEqual(files[`xl/media/${target}`], texturePng('wood'));
  assert.match(strFromU8(files['[Content_Types].xml']), /<Default Extension="png" ContentType="image\/png"\/>/);
  // PNG（128×128・RGB）。同じテクスチャはいつも同じ絵・平均の色
  const png = texturePng('wood');
  assert.deepEqual([...png.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(new DataView(png.buffer, png.byteOffset).getUint32(16), 128);
  assert.match(textureColor('wood'), /^[0-9A-F]{6}$/);
  assert.equal(TEXTURES.length, 12);
  // 書き込みをそろえるとき：塗れる図形で色があるときだけテクスチャを残す
  const cleaned = cleanMarks(marks);
  assert.deepEqual(cleaned.map((m) => m.tex ?? ''), ['wood', 'wood', '']);
  assert.equal(cleanMarks([{...marks[1], tex: 'nothing'}])[0].tex, undefined);
});

test('平面図の図：表題と工事内容のあいだの範囲に、縦横の比のまま・範囲に収まるだけ大きく貼る（図形のいちばんうしろ）。図がなければ貼らない（4つの保険者）', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 0xff, 0xd9]); // 写真のファイルはそのまま入る
  for (const insurer of ['kanda', 'yukuhashi', 'miyako', 'kouiki'] as const) {
    const map = SHINSEI[insurer]!;
    const sheet = map.sheets.find((x) => x.plan)!;
    assert.ok(sheet?.legend, insurer); // 工事内容を書く平面図のシート
    for (const [w, h] of [
      [1600, 1131], // A4 横の図
      [1131, 1600], // A4 縦の図
      [40, 30], // 小さい図も範囲いっぱいに（ただし範囲より大きくしない）
    ]) {
      const files = unzipSync(fillShinsei(TEMPLATES[insurer], map, {...shinseiValues(job({insurer}), RATES), planImage: {bytes: jpeg, w, h}}));
      const path = drawingPath(files, sheet.sheet);
      const anchors = anchorsOf(strFromU8(files[path]));
      const pics = anchors.filter((a) => a.includes('<xdr:pic>'));
      assert.equal(pics.length, 1, insurer);
      assert.equal(anchors[0], pics[0], `${insurer}：図は図形のいちばんうしろ（工事内容・あとから描く線が上に出る）`);
      assert.match(pics[0], /<xdr:cNvPr id="\d+" name="平面図 \d+"\/>/);
      assert.match(pics[0], /<a:picLocks noChangeAspect="1"\/>/);
      // 写真のファイルとつながり
      const rid = /<a:blip r:embed="([^"]+)"/.exec(pics[0])![1];
      const rels = strFromU8(files[path.replace(/([^/]+)$/, '_rels/$1.rels')]);
      const media = new RegExp(`Id="${rid}"[^>]*Type="[^"]*/image"[^>]*Target="\\.\\./media/([^"]+)"`).exec(rels)?.[1];
      assert.deepEqual(files[`xl/media/${media}`], jpeg, insurer);
      assert.match(strFromU8(files['[Content_Types].xml']), /<Default Extension="jpeg" ContentType="image\/jpeg"\/>/);
      // 位置と大きさ：画面のプレビューと同じ計算（planPlacement）。範囲の中・縦横の比はそのまま
      const lay = sheetLayout(strFromU8(files[sheetPath(files, sheet.sheet)]));
      const frame = rangeBox(lay, sheet.plan!);
      const want = planPlacement(frame, w, h);
      const [ox, oy, cx, cy] = /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(pics[0])!.slice(1).map((n) => Number(n) / 9525);
      assert.ok(Math.abs(ox - want.x) < 0.01 && Math.abs(oy - want.y) < 0.01 && Math.abs(cx - want.w) < 0.01 && Math.abs(cy - want.h) < 0.01, `${insurer} ${[ox, oy, cx, cy]}`);
      assert.ok(Math.abs(cx / cy - w / h) < 0.01, insurer);
      assert.ok(ox >= frame.x && oy >= frame.y && ox + cx <= frame.x + frame.w + 0.01 && oy + cy <= frame.y + frame.h + 0.01, insurer);
      assert.ok(Math.abs(cx - (frame.w - 8)) < 0.01 || Math.abs(cy - (frame.h - 8)) < 0.01, `${insurer}：範囲いっぱいでない`);
      const {from, to} = anchorOf(pics[0]);
      const [c1, r1, c2, r2] = cellsOf(sheet.plan!);
      assert.ok(from[0] >= c1 && from[2] >= r1 && to[0] <= c2 + 1 && to[2] <= r2 + 1, `${insurer} ${from} ${to}`);
      // 図形の番号は重ならない
      const ids = [...anchors.join('').matchAll(/<xdr:cNvPr\b[^>]*\sid="(\d+)"/g)].map((m) => m[1]);
      assert.equal(new Set(ids).size, ids.length, insurer);
      // 範囲は表題の下・工事内容（テキストボックス・みやこ町は下の欄）の上（重ならない）
      const title = rangeBox(lay, sheet.name!);
      const legend = rangeBox(lay, sheet.legend!.box ?? sheet.legend!.cell!);
      assert.ok(frame.y >= title.y + title.h && frame.y + frame.h <= legend.y, `${insurer} ${JSON.stringify([title, frame, legend])}`);
      assert.ok(readShinsei(zipSync(files)), insurer); // 開き直せる
    }
    // 図がなければ足さない（原本の図形のまま。工事内容だけ）
    const plain = unzipSync(fillShinsei(TEMPLATES[insurer], map, shinseiValues(job({insurer}), RATES)));
    assert.ok(!anchorsOf(strFromU8(plain[drawingPath(plain, sheet.sheet)])).some((a) => a.includes('<xdr:pic>')), insurer);
  }
  // 範囲は平面図のシートだけ（写真貼付用紙・様式には平面図の範囲はない）
  for (const insurer of ['kanda', 'yukuhashi', 'miyako', 'kouiki'] as const) assert.equal(SHINSEI[insurer]!.sheets.filter((x) => x.plan).length, 1);
});

test('平面図の図への書き込み（Excel）：図のすぐ上に Excel の図形で（①②の番号・線。位置は図の見えている四角の中の割合のとおり。4つの保険者）', () => {
  // ユーザーの指示「平面図に①②の番号・線などを書き込める」（2026-10-29）
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 0xff, 0xd9]);
  const base = {line: 'FF0000', width: 2.25, dash: 'solid', fill: '', size: 14, color: 'FF0000'} as const;
  const marks: PhotoMark[] = [
    {...base, id: 'n1', kind: 'ellipse', x1: 0.1, y1: 0.1, x2: 0.16, y2: 0.18, text: '①'},
    {...base, id: 'l1', kind: 'line', x1: 0.2, y1: 0.5, x2: 0.7, y2: 0.5},
  ];
  for (const insurer of ['kanda', 'yukuhashi', 'miyako', 'kouiki'] as const) {
    const map = SHINSEI[insurer]!;
    const sheet = map.sheets.find((x) => x.plan)!;
    const files = unzipSync(fillShinsei(TEMPLATES[insurer], map, {...shinseiValues(job({insurer}), RATES), planImage: {bytes: jpeg, w: 1600, h: 1131, marks}}));
    const anchors = anchorsOf(strFromU8(files[drawingPath(files, sheet.sheet)]));
    assert.ok(anchors[0].includes('<xdr:pic>'), insurer); // 図はいちばんうしろのまま
    assert.deepEqual(anchors.slice(1, 3).map((a) => /name="([^"]+?) \d+"/.exec(a)![1]), ['楕円', '直線コネクタ'], insurer); // 書き込みは図のすぐ上
    assert.match(anchors[1], /<a:t>①<\/a:t>/);
    const lay = sheetLayout(strFromU8(files[sheetPath(files, sheet.sheet)]));
    const vb = planPlacement(rangeBox(lay, sheet.plan!), 1600, 1131);
    const [ox, oy, cx] = /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(anchors[2])!.slice(1).map((n) => Number(n) / 9525);
    assert.ok(Math.abs(ox - (vb.x + 0.2 * vb.w)) < 0.5 && Math.abs(oy - (vb.y + 0.5 * vb.h)) < 0.5 && Math.abs(cx - 0.5 * vb.w) < 0.5, `${insurer} ${[ox, oy, cx]}`);
    const ids = [...anchors.join('').matchAll(/<xdr:cNvPr\b[^>]*\sid="(\d+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, insurer);
    assert.ok(readShinsei(zipSync(files)), insurer);
  }
});

/** 欄の字の大きさと太字（styles.xml の書式から） */
const fontOf = (files: Record<string, Uint8Array>, xml: string, ref: string) => {
  const {fonts, xfs} = styleParts(files);
  const s = Number(/\ss="(\d+)"/.exec(cell(xml, ref))?.[1] ?? 0);
  const font = fonts[Number(/fontId="(\d+)"/.exec(xfs[s])?.[1] ?? 0)];
  return {size: Number(/<sz val="([\d.]+)"/.exec(font)?.[1]), bold: /<b\/>/.test(font), name: /<name val="([^"]+)"/.exec(font)?.[1]};
};

test('□の一覧の欄を1行ずつに：苅田町の写真の用紙の実施した工事種類（B4）は、原本の2行がそれぞれ1行に入る 9.5pt（行の高さ・欄の大きさは原本のまま）。改修箇所（B2）は 11pt のまま。長い改修場所は小さく', () => {
  // ユーザーの指示「申請書の枠が込みの部分が無駄に行替えがされているため、修正する」（2026-10-25）：B4 の2行が欄の幅を数文字こえて、Excel で「…床材の変」「更」の4行になっていた
  const w = 675; // B4:H4 の幅（画素）
  const line1 = '■手すりの取り付け　□(2)段差の解消　□(3)滑り防止及び移動の円滑化のための床材の変更';
  const line2 = '□(4)引戸等への扉の取替　□(5)洋式便器等への便器の取替　□(6)その他(1)～(5)に付帯する工事';
  // 原本の 11pt の太字では入らない（Excel でも折り返した）。9.5pt なら2行とも入る。太字でなければ少し大きくても入る
  assert.ok(oneRowPt([line1], w, 11, true) < 11 && oneRowPt([line2], w, 11, true) < 11);
  assert.equal(oneRowPt([line1, line2], w, 11, true), 9.5);
  assert.ok(oneRowPt([line1, line2], w, 11, false) >= 9.5);
  // 改修箇所の1行目（全角40字）は 11pt の太字で入る。入らないほど長ければ 6pt まで
  assert.equal(oneRowPt(['□廊下　□階段　□台所　□居間・食堂　□寝室　□洗面・脱衣室　□浴室　□トイレ'], w, 11, true), 11);
  assert.equal(oneRowPt(['あ'.repeat(200)], w, 11, true), 6);
  // 原本（9枚の写真の用紙）：B4 は 9.5pt の太字（字体は原本のまま）、B2 は 11pt。欄の大きさ（行の高さ）は原本のまま
  const orig = unzipSync(KANDA);
  const kandaSheets = SHINSEI.kanda!.sheets.filter((x) => x.photoPlace);
  assert.equal(kandaSheets.length, 9);
  for (const sheet of kandaSheets) {
    const xml = strFromU8(orig[sheetPath(orig, sheet.sheet)]);
    assert.deepEqual(fontOf(orig, xml, 'B4'), {size: 9.5, bold: true, name: 'HGSｺﾞｼｯｸM'}, sheet.sheet);
    assert.deepEqual(fontOf(orig, xml, 'B2'), {size: 11, bold: true, name: 'HGSｺﾞｼｯｸM'}, sheet.sheet);
    const lay = sheetLayout(xml);
    assert.deepEqual([rangeBox(lay, 'B4').w, rangeBox(lay, 'B4').h, rangeBox(lay, 'B2').h], [w, 70, 70], sheet.sheet);
  }
  // 書いた申請書：どの改修の種類を■にしても1行ずつ入る（9.5pt のまま。■と□は同じ幅）
  for (const kind of [1, 2, 3, 4, 5, 6]) {
    const j = job({insurer: 'kanda', places: [place('浴室', [mat('木の手すり 35φ 4m', {lengthCm: 60, pieceLengthM: 4})], {kind})]});
    const files = unzipSync(fillShinsei(KANDA, SHINSEI.kanda!, shinseiValues(j, RATES)));
    const xml = strFromU8(files[sheetPath(files, '1 ')]);
    const lines = txt(xml, 'B4').split('\n');
    assert.equal(lines.length, 2);
    assert.equal(lines[kind <= 3 ? 0 : 1].includes('■'), true, `${kind}`);
    assert.equal(fontOf(files, xml, 'B4').size, 9.5, `${kind}`);
    assert.equal(oneRowPt(lines, w, 9.5, true), 9.5, `${kind}`);
  }
  // 一覧にない長い改修場所（「■名前」）で改修箇所の2行目が入らなければ、その欄だけ小さく（行の高さは原本のまま）
  const long = '勝手口から車庫までの屋外通路と物置前の段差のある所と駐車場の間の通路';
  const lf = unzipSync(fillShinsei(KANDA, SHINSEI.kanda!, shinseiValues(job({insurer: 'kanda', places: [place(long, [mat('手すり')])]}), RATES)));
  const lx = strFromU8(lf[sheetPath(lf, '1 ')]);
  const b2 = txt(lx, 'B2').split('\n');
  assert.ok(b2[1].includes(`■${long}`), b2[1]);
  const pt = fontOf(lf, lx, 'B2').size;
  assert.ok(pt < 11 && oneRowPt(b2, w, pt, true) === pt, `${pt}`);
  assert.equal(fontOf(lf, lx, 'B4').size, 9.5);
});

/** XML が整った形か（開きと閉じのタグが合っている）。合わなければその所 */
function xmlProblem(xml: string): string {
  const stack: string[] = [];
  for (const m of xml.replace(/<\?[\s\S]*?\?>/g, '').matchAll(/<(\/?)([\w:.-]+)((?:\s+[\w:.-]+="[^"]*")*)\s*(\/?)>|<|>/g)) {
    if (m[0] === '<' || m[0] === '>') return `ばらの ${m[0]}（${m.index}）`;
    if (m[4]) continue;
    if (!m[1]) stack.push(m[2]);
    else if (stack.pop() !== m[2]) return `</${m[2]}>（${m.index}）`;
  }
  return stack.length ? `閉じていない <${stack.at(-1)}>` : '';
}

test('写真・平面図に Excel で描く図形・線のはじめの形（原本のテーマ）：図形は茶色の太い枠線（6pt・塗りなし）、線は黄色の少し細い線（2.25pt）（4つの保険者）', () => {
  // ユーザーの指示「写真の線の細さをデフォルトの線を補足する。デフォルトの色は枠が込みの場合は、茶色、横棒のみの場合は黄色がデフォルトにする」（2026-10-25）：
  // Excel で図形（四角・丸）を描くと茶色の太い枠、線を描くと黄色の線。線は「少し細い」（ユーザーの答え。茶色の太い枠の中に引く線）
  for (const insurer of ['kanda', 'yukuhashi', 'miyako', 'kouiki'] as const) {
    for (const [label, bytes] of [
      ['原本', TEMPLATES[insurer]],
      ['書いた申請書', fillShinsei(TEMPLATES[insurer], SHINSEI[insurer]!, shinseiValues(job({insurer}), RATES))],
    ] as const) {
      const theme = strFromU8(unzipSync(bytes)['xl/theme/theme1.xml']);
      assert.equal(xmlProblem(theme), '', `${insurer} ${label}`);
      assert.equal((theme.match(/<a:objectDefaults\b/g) ?? []).length, 1);
      // 置き場所：themeElements のうしろ、extraClrSchemeLst の前（DrawingML の決まった順）
      assert.match(theme, /<\/a:themeElements><a:objectDefaults>[\s\S]*<\/a:objectDefaults><a:extraClrSchemeLst\/>/, `${insurer} ${label}`);
      const od = /<a:objectDefaults>([\s\S]*?)<\/a:objectDefaults>/.exec(theme)![1];
      const sp = /^<a:spDef>([\s\S]*?)<\/a:spDef><a:lnDef>([\s\S]*?)<\/a:lnDef>$/.exec(od);
      assert.ok(sp, `${insurer}：spDef・lnDef の順`);
      const [spDef, lnDef] = [sp[1], sp[2]];
      // spPr・bodyPr・lstStyle・style の順（CT_DefaultShapeDefinition）
      for (const d of [spDef, lnDef]) assert.match(d, /^<a:spPr>[\s\S]*<\/a:spPr><a:bodyPr\b[^>]*\/><a:lstStyle\/><a:style><a:lnRef\b[\s\S]*<\/a:lnRef><a:fillRef\b[\s\S]*<\/a:fillRef><a:effectRef\b[\s\S]*<\/a:effectRef><a:fontRef\b[\s\S]*<\/a:fontRef><\/a:style>$/);
      // 図形：塗りなし（写真が透ける）・茶色の 6pt（76200 EMU）の枠線
      assert.match(spDef, /^<a:spPr><a:noFill\/><a:ln w="76200"[^>]*><a:solidFill><a:srgbClr val="993300"\/><\/a:solidFill>/);
      // 線：黄色の少し細い 2.25pt（28575 EMU。端は丸く）。図形の枠より細い
      assert.match(lnDef, /^<a:spPr><a:ln w="28575" cap="rnd"[^>]*><a:solidFill><a:srgbClr val="FFFF00"\/><\/a:solidFill>/);
    }
  }
  // 調べ方の確かめ：閉じていないタグは見つける
  assert.notEqual(xmlProblem('<a:x><a:y></a:x>'), '');
});

test('印刷：A4 から少しはみ出す原本のシート（広域連合の様式・苅田町の事後申請書・行橋市の平面図・みやこ町の支給申請書）は「1ページに合わせる」にする。入るシート・改ページのある理由書はそのまま', () => {
  const fitted = (bytes: Uint8Array, name: string) => {
    const {byName} = sheets(bytes);
    return /<pageSetUpPr\b[^>]*fitToPage="1"/.test(byName.get(name)!) && /<pageSetup\b[^>]*fitToWidth="1"[^>]*fitToHeight="1"/.test(byName.get(name)!);
  };
  const k = fillShinsei(KOUIKI, SHINSEI.kouiki!, shinseiValues(job({insurer: 'kouiki', form: 'kouiki'}), RATES));
  for (const name of ['様式第2号（住宅改修承認申請書）', '様式第7号（住宅改修費支給申請書（受領委任払用）', '様式第2号別紙（住宅改修内訳明細書）', '写真貼付用紙']) assert.ok(fitted(k, name), name);
  const kanda = fillShinsei(KANDA, SHINSEI.kanda!, shinseiValues(job({insurer: 'kanda'}), RATES));
  assert.ok(fitted(kanda, '事後申請書'));
  const y = fillShinsei(YUKUHASHI, SHINSEI.yukuhashi!, shinseiValues(job({insurer: 'yukuhashi'}), RATES));
  assert.ok(fitted(y, '平面図  (2)')); // 平面図は印刷の範囲を表題〜工事内容にして「1ページに合わせる」（2026-12-03。下のテスト）
  assert.equal(fitted(y, '住改・受領委任払'), false); // 原本の倍率で入る
});

// ---------------------------------------------------------------- 福岡市（2026-10-29。様式第21号・第22号の2・写真貼付台紙。架空の見本 山田 太郎）
const FUKUOKA_S = {...RATES, company: '太陽シルバーサービス株式会社', officeName: '福岡西営業所', manager: '見本 次郎', postal: '814-0000', address: '福岡県福岡市早良区見本1-1', tel: '092-000-0000'};
const fukuokaJob = (extra: Partial<Job> = {}) =>
  job({
    insurer: 'fukuoka',
    address: '福岡県福岡市早良区小田部1丁目2-3',
    shinsei: {...NO_SHINSEI, kana: 'ヤマダ タロウ', birthY: '15', birthM: '3', birthD: '15', phone: '092-111-2222', owner: '山田 太郎', relation: '本人', start: '2026-11-02', end: '2026-11-05'},
    ...extra,
  });

test('福岡市：保険者番号は区ごと（4013＋区の番号＋検証番号）。住所の区とそのうしろ', () => {
  assert.equal(insurerCheckDigit('40647'), 0); // 広域連合の様式の 406470
  assert.equal(insurerCheckDigit('40133'), 1); // 福岡市の記載例（中央区）401331
  const nos = ['東区', '博多区', '中央区', '南区', '西区', '城南区', '早良区'].map((w) => fukuokaInsurerNo(`福岡市${w}見本1-1`));
  assert.deepEqual(nos, ['401315', '401323', '401331', '401349', '401356', '401364', '401372']);
  assert.equal(fukuokaInsurerNo('福岡県京都郡苅田町富久町1-1'), '');
  assert.deepEqual(fukuokaWard('福岡県福岡市 城南区 七隈1-1'), {ward: '城南', street: '七隈1-1'});
});

test('福岡市：申請書（様式第21号）・完了届出書（第22号の2）に書く。改修の内容は種類ごとの行に箇所を並べ、書かない種類は「－」。丸は元号・在宅・受領委任払を利用する', () => {
  const out = fillShinsei(FUKUOKA, SHINSEI.fukuoka!, shinseiValues(fukuokaJob(), FUKUOKA_S));
  const {byName} = sheets(out);
  const a = byName.get('様式第21号')!;
  const at = (ref: string) => txt(a, ref);
  assert.equal(at('E6'), 'ヤマダ タロウ');
  assert.equal(at('E7'), '山田 太郎');
  assert.equal(['P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y'].map((c) => cell(a, `${c}8`).match(/<v>(\d)<\/v>|<t[^>]*>(\d)<\/t>/)?.slice(1).find(Boolean) ?? '').join(''), '0000366989');
  // 保険者番号：原本の 4013 のうしろに早良区の 72
  assert.deepEqual(['X6', 'Y6'].map((r) => cell(a, r).match(/<v>(\d)<\/v>|<t[^>]*>(\d)<\/t>/)?.slice(1).find(Boolean)), ['7', '2']);
  assert.deepEqual([at('H9'), at('J9'), at('L9')], ['15', '3', '15']);
  // 手すりの取付け：浴室①・玄関⑤を1行に（「手すりの取り付け」は行の見出しなので書かない）。段差の解消：トイレ③。ほかは「－」
  assert.match(at('G11'), /^①浴室/);
  assert.match(at('G11'), /⑤玄関/);
  assert.doesNotMatch(at('G11'), /手すりの取り付け/);
  assert.match(at('G12'), /^③トイレ/);
  assert.deepEqual([at('G13'), at('G14'), at('G15')], ['－', '－', '－']);
  assert.equal(at('G16'), '山田 太郎');
  assert.match(at('O16'), /本人との続柄　（　本人$/);
  assert.match(at('G18'), /^[\d,]+円$/);
  assert.equal(at('G19'), '太陽シルバーサービス株式会社　福岡西営業所');
  assert.deepEqual([at('E25'), at('N25'), at('P25'), at('L26')], ['早良', '早良', '小田部1丁目2-3', '山田 太郎']);
  assert.match(at('O27'), /092-111-2222/);
  assert.doesNotMatch(at('Q17'), /\d/); // 着工予定日は原本のまま（書かない）
  assert.equal(ellipses(out, '様式第21号').length, 3); // 元号（昭）・在宅・１．利用する
  // 完了届出書：改修施工者（受任者）＝設定の会社・営業所、着工日・完成日（令和）、代表者は「所長　氏名」（名称に営業所があるので）。振込先は書かない
  const b = byName.get('完了届出書（受領委任用)')!;
  const bt = (ref: string) => txt(b, ref);
  assert.equal(bt('F16'), '太陽シルバーサービス株式会社　福岡西営業所');
  assert.deepEqual([bt('P16'), bt('V16'), bt('X16'), bt('P17'), bt('V17'), bt('X17')], ['令和　8', '11', '2', '令和　8', '11', '5']);
  assert.deepEqual([bt('F27'), bt('F28'), bt('E29'), bt('P29')], ['814-0000', '福岡県福岡市早良区見本1-1', '太陽シルバーサービス株式会社　福岡西営業所', '所長　見本 次郎']);
  assert.match(bt('O28'), /092-000-0000/);
  assert.equal(bt('E31'), '');
  assert.equal(ellipses(out, '完了届出書（受領委任用)').length, 1); // 元号だけ
  // 写真貼付台紙：浴室①は施工前の1枚目の上、玄関⑤は3枚目の上（「■玄関・道路までの通路」）、トイレ③は2枚目の上（「■便所」）
  const p1 = byName.get('写真貼付台紙（事前）')!;
  assert.equal(txt(p1, 'D3'), '山田 太郎');
  assert.match(txt(p1, 'N6'), /■浴室/);
  assert.match(txt(p1, 'D6'), /□玄関/);
  assert.match(txt(byName.get('写真貼付台紙（事前） (3)')!, 'D6'), /■玄関・道路までの通路/);
  assert.match(txt(byName.get('写真貼付台紙（事前） (2)')!, 'D7'), /■便所/);
  // 原本の頭の空白（字下げ）はそのまま（前は消えて■が□の並びより左にずれた）
  assert.equal(txt(byName.get('写真貼付台紙（事前） (2)')!, 'D7'), '　　■便所');
  assert.equal(txt(p1, 'D6'), '　　□玄関・道路までの通路');
  assert.match(txt(byName.get('写真貼付台紙（完了）')!, 'N6'), /■浴室/);
  // 一覧にない場所は「■その他（勝手口）」
  const other = sheets(fillShinsei(FUKUOKA, SHINSEI.fukuoka!, shinseiValues(fukuokaJob({places: [place('勝手口', [mat('手すり')])]}), FUKUOKA_S))).byName.get('写真貼付台紙（事前）')!;
  assert.match(txt(other, 'F7'), /^■その他（勝手口/);
  // 読み戻せる（一覧の「📥 取り込む」）：保険者・氏名・住所（区から）・番号・箇所
  const back = readShinsei(out)!;
  assert.equal(back.insurer, 'fukuoka');
  assert.equal(back.name, '山田 太郎');
  assert.equal(back.address, '福岡市早良区小田部1丁目2-3');
  assert.equal(back.insuredNo, '0000366989');
  assert.deepEqual(
    back.places.map((p) => [p.photo, p.name, p.kind]),
    [
      [1, '浴室', 1],
      [5, '玄関', 1],
      [3, 'トイレ', 2],
    ],
  );
});

// ---------------------------------------------------------------- 北九州市（2026-10-29。市の Word の様式から作った原本。架空の見本 山田 太郎）
const KK_S = {...RATES, company: '太陽シルバーサービス株式会社', officeName: '小倉営業所', manager: '見本 次郎', postal: '802-0000', address: '福岡県北九州市小倉北区見本1-1', tel: '093-000-0000'};
const kkJob = (extra: Partial<Job> = {}) =>
  job({
    insurer: 'kitakyushu',
    address: '福岡県北九州市小倉北区見本町2-3',
    staff: '見本 三郎',
    shinsei: {...NO_SHINSEI, kana: 'ヤマダ タロウ', zip: '802-0001', phone: '093-111-2222', owner: '山田 太郎', relation: '本人', start: '2026-11-02', end: '2026-11-05', burden: '1'},
    ...extra,
  });

test('北九州市：支給申請書の上の「事業者番号」は、施工業者に選んだ営業所の事業所番号（営業所ごとに違う。ユーザーの答え「事業者番号は営業所毎」2026-11-12）', () => {
  const bizOf = (builderKey: string) => {
    const {files, byName} = sheets(fillShinsei(KITAKYUSHU, SHINSEI.kitakyushu!, shinseiValues(kkJob(), {...KK_S, builderKey})));
    const sheet = byName.get('支給申請書')!;
    return txt(sheet, KK_CELLS.shikyu.biz) || stxt(files, sheet, KK_CELLS.shikyu.biz);
  };
  const kk = ['小倉営業所', '小倉南営業所', '八幡東営業所', '八幡西営業所'];
  const nos = kk.map(bizOf);
  assert.deepEqual(nos, kk.map((n) => OFFICES.find((o) => o.name === n)!.jigyoshoNo));
  assert.equal(new Set(nos).size, kk.length); // 4つの営業所で別々の番号
  for (const n of nos) assert.match(n, /^\d{10}$/);
  // 一覧にない施工業者（元請けなど）は空
  assert.equal(bizOf('見本工務店'), '');
});

test('北九州市：内容報告書（写真）の改修の内容は大きな字でまん中（入らなければ小さく）（2026-10-29 の指示）', () => {
  const out = fillShinsei(KITAKYUSHU, SHINSEI.kitakyushu!, shinseiValues(kkJob(), KK_S));
  const {files, byName} = sheets(out);
  const n1 = byName.get('内容報告書（写真）')!;
  const memo = KK_CELLS.naiyo.memo0;
  assert.ok(fontOf(files, n1, memo).size >= 12, String(fontOf(files, n1, memo).size));
  const {xfs} = styleParts(files);
  const xf = xfs[Number(/\ss="(\d+)"/.exec(cell(n1, memo))?.[1] ?? 0)];
  assert.match(xf, /horizontal="center"/);
  assert.doesNotMatch(xf, /vertical="top"/);
  // 長い改修の内容（そのほかの行を足す）は、1行ずつ欄の幅に入る大きさに小さくする
  const long = kkJob();
  long.places = long.places.map((p, i) => (i === 0 ? {...p, photoNote: 'ベースプレート　L=600mm 下地補強の木材を壁の中に入れて固定する（見本の長い文）'} : p));
  const n1l = sheets(fillShinsei(KITAKYUSHU, SHINSEI.kitakyushu!, shinseiValues(long, KK_S))).byName;
  const {files: lf} = sheets(fillShinsei(KITAKYUSHU, SHINSEI.kitakyushu!, shinseiValues(long, KK_S)));
  assert.ok(fontOf(lf, n1l.get('内容報告書（写真）')!, memo).size < 14);
});

test('平面図は要項で要る保険者だけ（ユーザーの指示「住宅改修の要項をみて、もし平面図がいらない場合は、申請書一式の中から外す」2026-10-29）', () => {
  // 北九州市：事前届出書の添付書類は 理由書・見積書・改修前の写真・改修後のイメージ図（内容報告書（写真）の下の欄）・承諾書 → 平面図は外す
  assert.ok(!SHINSEI.kitakyushu!.sheets.some((s) => s.plan || /平面図/.test(s.sheet)));
  const {byName} = sheets(fillShinsei(KITAKYUSHU, SHINSEI.kitakyushu!, shinseiValues(kkJob(), KK_S)));
  assert.ok(![...byName.keys()].some((n) => /平面図/.test(n)), [...byName.keys()].join(','));
  assert.match(txt(byName.get('内容報告書（写真）')!, 'A1') + [...byName.get('内容報告書（写真）')!.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((m) => m[1]).join(''), /改修後のイメージ図/);
  // ほかの保険者は要る：福岡市（チェックシートの「改修概要が分かる図面」）・広域連合（説明用シートの「平面図…を添付」）・
  // 苅田町・行橋市（申請書の注「見積書及び設計書…を添付」）・みやこ町（添付書類の「平面図（施行前後）」）
  for (const key of ['kanda', 'yukuhashi', 'miyako', 'kouiki', 'fukuoka'] as const) {
    assert.equal(SHINSEI[key]!.sheets.filter((s) => s.plan).length, 1, key);
  }
});

test('北九州市：郵便番号・電話番号は様式の「－」の前と後ろに分ける（区切りがなければ郵便番号は3けたと4けた、電話番号は最初の欄に全部）', () => {
  assert.deepEqual(splitNumber('802-0001', 2, true), ['802', '0001']);
  assert.deepEqual(splitNumber('８０２０００１', 2, true), ['802', '0001']);
  assert.deepEqual(splitNumber('093-111-2222', 3), ['093', '111', '2222']);
  assert.deepEqual(splitNumber('090－1234－5678', 3), ['090', '1234', '5678']);
  // 空白・かっこで区切って打った番号も分ける
  assert.deepEqual(splitNumber('0930 22 1234', 3), ['0930', '22', '1234']);
  assert.deepEqual(splitNumber('0930(22)1234', 3), ['0930', '22', '1234']);
  assert.deepEqual(splitNumber('(0930)22-1234', 3), ['0930', '22', '1234']);
  assert.deepEqual(splitNumber('0930 22 1234', 2), ['0930', '22-1234']);
  assert.deepEqual(splitNumber('0931112222', 3), ['0931112222', '', '']);
  assert.deepEqual(splitNumber('093-111-2222', 2), ['093', '111-2222']);
  assert.deepEqual(splitNumber('093-2222', 3), ['093', '2222', '']);
  assert.deepEqual(splitNumber('', 3), ['', '', '']);
});

test('北九州市：事前届出書（提出用・通知用）に書く。改修の種類と箇所の□を■（一覧にない箇所は「その他」に名前）、住宅の状況は■持家、施工予定業者は設定の会社・営業所', () => {
  const kk = kkJob({places: [...job().places, place('勝手口', [mat('手すり')])]});
  const v = shinseiValues(kk, KK_S);
  const out = fillShinsei(KITAKYUSHU, SHINSEI.kitakyushu!, v);
  const {byName} = sheets(out);
  for (const [name, c] of [['事前届出書', KK_CELLS.todoke], ['事前届出書（通知用）', KK_CELLS.notice]] as const) {
    const s = byName.get(name)!;
    const at = (ref: string) => txt(s, ref);
    assert.equal(at(c.name), '山田 太郎', name);
    assert.deepEqual([at(c.zipA), at(c.zipB), at(c.address)], ['802', '0001', '福岡県北九州市小倉北区見本町2-3'], name);
    assert.deepEqual([at(c.telA), at(c.telB), at(c.telC)], ['093', '111', '2222'], name);
    // ハイフンなしで保存した電話番号も、市外局番・市内局番・4けたに分けて書く（tel.ts。ユーザーの指示「ハイフンなしで入力してもよい。自動でハイフンをいれる」2026-11-05）
    const bare = sheets(fillShinsei(KITAKYUSHU, SHINSEI.kitakyushu!, shinseiValues({...kk, shinsei: {...kk.shinsei!, phone: '0931112222'}}, KK_S))).byName.get(name)!;
    assert.deepEqual([txt(bare, c.telA), txt(bare, c.telB), txt(bare, c.telC)], ['093', '111', '2222'], name);
    const no = [c.no0, c.no1, c.no2, c.no3, c.no4, c.no5, c.no6, c.no7, c.no8, c.no9].map((r) => cell(s, r).match(/<v>(\d)<\/v>|<t[^>]*>(\d)<\/t>/)?.slice(1).find(Boolean) ?? '');
    assert.equal(no.join(''), '0000366989', name);
    assert.match(at(c.mochiie), /^■持家/, name);
    assert.deepEqual([at(c.owner), at(c.relation)], ['山田 太郎', '本人'], name);
    // 手すり取付：浴室①・玄関⑤・勝手口（一覧にないので「■その他（勝手口）」）。段差の解消：トイレ③。ほかの種類は原本のまま（□）
    assert.match(at(c.kinds[0]), /^■手すり取付/, name);
    assert.match(at(c.kinds[1]), /^■段差の解消/, name);
    assert.equal(at(c.kinds[2]), '□床材等の変更', name); // 書かない（原本のまま）
    assert.match(at(c.places[0]), /^■玄関・屋外　□廊下・階段　■浴室　□トイレ/, name);
    assert.match(at(c.places2[0]), /^□洗面脱衣室　■その他（/, name);
    assert.equal(at(c.other0), '勝手口', name);
    assert.match(at(c.places[1]), /□浴室　■トイレ/, name);
    assert.equal(at(c.places2[1]), '□洗面脱衣室　□その他（', name); // その他はなし（原本のまま）
    // 所在地は郵便番号と住所の1行（原本の小さな「〒」「-」の欄に分けて書くと、郵便番号だけ小さく上にずれて見えた。ユーザーの指摘 2026-10-29）
    assert.deepEqual([at(c.builder), at(c.builderRep), at(c.builderAddress), at(c.manager)], ['太陽シルバーサービス株式会社　小倉営業所', '所長　見本 次郎', '〒802-0000　福岡県北九州市小倉北区見本1-1', '見本 三郎'], name);
    assert.deepEqual([at(c.builderTelA), at(c.builderTelB), at(c.builderTelC)], ['093', '000', '0000'], name);
    // 工事費見積金額①は介護保険の対象分（市の記入例）、支給予定金額は ①×90／100（1割負担。限度額20万円まで）
    assert.equal(at(c.cost), shinseiCost(kk, KK_S)!.toLocaleString('en-US'), name);
    assert.equal(at(c.benefit), v.texts.benefitYen, name);
    assert.ok(Number(v.texts.benefitYen.replace(/,/g, '')) > 0);
  }
  // 洋式便器・付帯工事：種類の□だけ（便器）、付帯工事は具体的な工事内容に改修の内容の行
  const extra = kkJob({places: [place('トイレ', [mat('洋式便器')], {kind: 5}), place('玄関', [mat('下地補強')], {kind: 6})]});
  const t2 = sheets(fillShinsei(KITAKYUSHU, SHINSEI.kitakyushu!, shinseiValues(extra, KK_S))).byName.get('事前届出書')!;
  assert.match(txt(t2, KK_CELLS.todoke.kinds[4]), /^■洋式便器等へ/);
  assert.match(txt(t2, KK_CELLS.todoke.kinds[5]), /^■付帯工事/);
  assert.match(txt(t2, KK_CELLS.todoke.detail), /^②玄関/);
  assert.doesNotMatch(txt(t2, KK_CELLS.todoke.detail), /付帯工事/);
});

test('北九州市：支給申請書（受領委任払用）・写真の報告書に書く。委任の欄の被保険者氏名は自署なので書かない。読み戻せる', () => {
  const out = fillShinsei(KITAKYUSHU, SHINSEI.kitakyushu!, shinseiValues(kkJob(), KK_S));
  const {byName} = sheets(out);
  const s = byName.get('支給申請書')!;
  const c = KK_CELLS.shikyu;
  const at = (ref: string) => txt(s, ref);
  assert.deepEqual([at(c.kana), at(c.name)], ['ヤマダ タロウ', '山田 太郎']);
  assert.deepEqual([at(c.startY), at(c.startM), at(c.startD), at(c.endY), at(c.endM), at(c.endD)], ['8', '11', '2', '8', '11', '5']);
  assert.deepEqual([at(c.zip), at(c.address), at(c.telA), at(c.telB)], ['802-0001', '福岡県北九州市小倉北区見本町2-3', '093', '111-2222']);
  assert.match(at(c.cost), /^[\d,]+$/);
  assert.match(at(c.benefit), /^[\d,]+$/);
  assert.deepEqual([at(c.builder), at(c.builder2), at(c.builderRep), at(c.builderRep2)], ['太陽シルバーサービス株式会社　小倉営業所', '太陽シルバーサービス株式会社　小倉営業所', '所長　見本 次郎', '所長　見本 次郎']);
  assert.deepEqual([at(c.builderAddress), at(c.builderTel)], ['〒802-0000　福岡県北九州市小倉北区見本1-1', '093-000-0000']);
  assert.equal(at(c.biz), '4070403227'); // 上の事業者番号の欄＝施工業者（小倉営業所）の事業所番号（2026-11-11）
  // 内容報告書：写真番号①（1枚目）＝浴室・改修の内容、③（3枚目）＝トイレ、⑤（5枚目）＝玄関。完了報告書：1枚に①②、③は2枚目の上
  const n = KK_CELLS.naiyo;
  const n1 = byName.get('内容報告書（写真）')!;
  assert.deepEqual([txt(n1, n.name), txt(n1, n.insured), txt(n1, n.place0)], ['山田 太郎', '0000366989', '浴室']);
  // 改修の内容の欄は改修の種類の名前も書く（用紙に種類の□がない。写真の横に書く内容とはちがう）。名前は北九州市の様式の言葉（事前届出書の「□手すり取付」。2026-10-29）
  assert.equal(txt(n1, n.memo0), '手すり取付　L=600mm');
  assert.equal(txt(byName.get('内容報告書（写真） (3)')!, n.place0), 'トイレ');
  assert.equal(txt(byName.get('内容報告書（写真） (5)')!, n.place0), '玄関');
  assert.equal(txt(byName.get('内容報告書（写真） (2)')!, n.place0), '');
  const k = KK_CELLS.kanryo;
  assert.deepEqual([txt(byName.get('完了報告書（写真）')!, k.place0), txt(byName.get('完了報告書（写真） (2)')!, k.place0), txt(byName.get('完了報告書（写真） (3)')!, k.place0)], ['浴室', 'トイレ', '玄関']);
  const back = readShinsei(out)!;
  assert.equal(back.insurer, 'kitakyushu');
  assert.equal(back.name, '山田 太郎');
  assert.equal(back.insuredNo, '0000366989');
});

test('北九州市の原本：Word の様式から作ったシート（事前届出書2枚・支給申請書の表と裏・内容報告書10枚・完了報告書5枚。平面図はない）。どのシートも A4 の1ページ・枠線なし', () => {
  const {files, byName} = sheets(KITAKYUSHU);
  assert.deepEqual([...byName.keys()].slice(0, 5), ['事前届出書', '事前届出書（通知用）', '支給申請書', '支給申請書（裏）', '内容報告書（写真）']);
  assert.equal(byName.size, 19);
  for (const [name, xml] of byName) {
    assert.match(xml, /<pageSetup[^>]*paperSize="9"/, name);
    assert.match(xml, /<pageSetUpPr[^>]*fitToPage="1"/, name);
    assert.match(xml, /showGridLines="0"/, name);
  }
  // 写真番号の欄：内容報告書は①〜⑩、完了報告書は①②〜⑨⑩
  const naiyo = Array.from({length: 10}, (_, k) => txt(byName.get(`内容報告書（写真）${k ? ` (${k + 1})` : ''}`)!, KK_CELLS.naiyo.photo0)).join('');
  assert.equal(naiyo, '①②③④⑤⑥⑦⑧⑨⑩');
  const kanryo = Array.from({length: 5}, (_, k) => byName.get(`完了報告書（写真）${k ? ` (${k + 1})` : ''}`)!).map((x) => txt(x, KK_CELLS.kanryo.photo0) + txt(x, KK_CELLS.kanryo.photo1)).join('');
  assert.equal(kanryo, '①②③④⑤⑥⑦⑧⑨⑩');
  // 原本は Word の様式の文字だけ（記入例・前の申請の名前は入っていない）
  for (const [name, xml] of byName) assert.doesNotMatch(xml, /太郎|花子|記入例|記載例/, name);
  assert.ok(!Object.keys(files).some((k) => k.startsWith('xl/media/')));
});

test('保険者番号（ユーザーの指示「広域連合の場合は、築上町・豊前市・上毛町・吉富町…それぞれ保険者番号が違うため、保険者を選択できる項目を」2026-10-29）：住所の市町村・区から。選んだ番号が先', () => {
  assert.equal(areaInsurerNo('kouiki', '福岡県豊前市大字八屋1-1'), '402149');
  assert.equal(areaInsurerNo('kouiki', '福岡県築上郡上毛町大字見本1'), '406462');
  assert.equal(areaInsurerNo('kouiki', '築上郡吉富町見本1'), '406421');
  assert.equal(areaInsurerNo('kouiki', '福岡県築上郡築上町見本1'), '406470');
  assert.equal(areaInsurerNo('kouiki', '福岡県田川郡川崎町見本1'), '406058');
  assert.equal(areaInsurerNo('kouiki', ''), '406470'); // 分からなければ原本の番号（築上町）
  assert.equal(areaInsurerNo('kitakyushu', '福岡県北九州市八幡東区見本1-1'), '401083');
  assert.equal(areaInsurerNo('kitakyushu', '北九州市小倉南区見本1'), '401075');
  assert.equal(areaInsurerNo('kitakyushu', '行橋市中央1-1'), '');
  assert.equal(areaInsurerNo('fukuoka', '中央区天神1-1'), '401331');
  assert.equal(areaInsurerNo('yukuhashi', ''), '402131');
  assert.equal(areaInsurerNo('miyako', ''), '406256');
  assert.equal(areaInsurerNo('kanda', ''), '406215');
  assert.equal(insurerNoOf('kouiki', '福岡県豊前市八屋1', '406421'), '406421'); // 選んだ番号（保険証の番号）が先
  assert.equal(insurerNoOf('kouiki', '福岡県豊前市八屋1', '4064'), '402149'); // 6けたでなければ住所から
  assert.equal(insurerNoOf('kitakyushu', '北九州市小倉北区見本1', '406462'), '401067'); // ほかの保険者（広域連合）の番号は使わない
  assert.equal(insurerNoOf('kitakyushu', '北九州市小倉北区見本1', '999999'), '999999'); // 一覧にない番号（保険証の番号）はそのまま（前の 442012 は大分市を足して一覧に入った）
  // 福岡市の区の番号は、4013＋区の番号＋検証番号と同じ。どの番号も6けため（検証番号）が合う
  for (const a of INSURER_AREAS.fukuoka) assert.equal(fukuokaInsurerNo(`福岡市${a.name}見本1`), a.no);
  for (const list of Object.values(INSURER_AREAS)) for (const a of list) assert.equal(insurerCheckDigit(a.no.slice(0, 5)), Number(a.no[5]), `${a.name} ${a.no}`);
});

const KOUIKI_PHOTO_NAMES = ['写真貼付用紙', ...[6, 2, 7, 3, 8, 4, 9, 5, 10].map((n) => `写真貼付用紙 (${n})`)];
test('広域連合・みやこ町の写真貼付用紙の施工業者名は「太陽シルバーサービス㈱」と営業所の2行。広域連合の施工業者・受任者の名・所在地・電話は申請書の営業所（田川は田川営業所）', () => {
  // ユーザーの指示「綺麗に2行にする。例 太陽シルバーサービス（株）／行橋営業所」2026-11-05。原本は「太陽シルバーサービス株式会社　行橋営業所」の1行（欄の幅で3行に切れた）
  const yk = {...RATES, ...settingsForOffice(defaultSettings(), '行橋営業所'), company: '太陽シルバーサービス株式会社'};
  const chikujo = sheets(fillShinsei(KOUIKI, SHINSEI.kouiki!, shinseiValues(job({insurer: 'kouiki', address: '福岡県築上郡築上町椎田1-1'}), yk))).byName;
  for (const name of KOUIKI_PHOTO_NAMES) assert.equal(txt(chikujo.get(name)!, 'P6'), '太陽シルバーサービス㈱\n行橋営業所', name);
  assert.equal(txt(chikujo.get('様式第2号（住宅改修承認申請書）')!, 'O16'), '太陽シルバーサービス株式会社　行橋営業所');
  const miyako = sheets(fillShinsei(MIYAKO, SHINSEI.miyako!, shinseiValues(job({insurer: 'miyako', address: '福岡県京都郡みやこ町見本1'}), yk))).byName;
  for (const n of [1, 2, 3, 4]) assert.equal(txt(miyako.get(`写真 (${n})`)!, 'P6'), '太陽シルバーサービス㈱\n行橋営業所');
  // 田川市のお客様（広域連合）：田川営業所の名・所在地・電話（原本に書いてあった行橋営業所のままにしない）
  const tagawa = sheets(fillShinsei(KOUIKI, SHINSEI.kouiki!, shinseiValues(job({insurer: 'kouiki', address: '福岡県田川市見本1-1'}), yk))).byName;
  const o = OFFICES.find((x) => x.name === '田川営業所')!;
  const a = tagawa.get('様式第2号（住宅改修承認申請書）')!;
  assert.deepEqual([txt(a, 'O16'), txt(a, 'O17'), txt(a, 'O18')], ['太陽シルバーサービス株式会社　田川営業所', o.address, o.tel]);
  const b = tagawa.get('様式第7号（住宅改修費支給申請書（受領委任払用）')!;
  assert.deepEqual([txt(b, 'N27'), txt(b, 'N28'), txt(b, 'N29')], [o.address, '太陽シルバーサービス株式会社　田川営業所', o.tel]);
  const c = tagawa.get('様式第2号別紙（住宅改修内訳明細書）')!;
  assert.deepEqual([txt(c, 'I9'), txt(c, 'I10')], [o.address, '太陽シルバーサービス株式会社　田川営業所']);
  for (const name of KOUIKI_PHOTO_NAMES) assert.equal(txt(tagawa.get(name)!, 'P6'), '太陽シルバーサービス㈱\n田川営業所', name);
  // 2行が欄に入る：折り返しの書式・行の高さ×2行に入る字の大きさ
  const files = sheets(fillShinsei(KOUIKI, SHINSEI.kouiki!, shinseiValues(job({insurer: 'kouiki', address: '福岡県築上郡築上町椎田1-1'}), yk))).files;
  const {fonts, xfs} = styleParts(files);
  const photo = chikujo.get('写真貼付用紙')!;
  const xf = xfs[Number(/\ss="(\d+)"/.exec(cell(photo, 'P6'))?.[1] ?? 0)];
  assert.match(xf, /wrapText="1"/);
  const size = Number(/<sz val="([\d.]+)"/.exec(fonts[Number(/fontId="(\d+)"/.exec(xf)?.[1] ?? 0)])?.[1]);
  const ht = Number(new RegExp('<row r="6"[^>]*\\sht="([\\d.]+)"').exec(photo)?.[1] ?? 0);
  assert.ok(size > 0 && size * 1.25 * 2 <= ht + 0.5, `${size}pt × 2行 > ${ht}pt`);
});

test('行橋市・苅田町・みやこ町は別営業所の設定でも行橋営業所の原本を使う', () => {
  const yk = settingsForOffice(defaultSettings(), '行橋営業所');
  const kk = settingsForOffice(defaultSettings(), '小倉営業所');
  for (const [insurer, template, sheet] of [
    ['yukuhashi', YUKUHASHI, '住改・受領委任払'],
    ['kanda', KANDA, '委任状'],
    ['miyako', MIYAKO, '住宅改修承認届出書'],
  ] as const) {
    const j = job({insurer});
    const read = (s: typeof yk) => sheets(fillShinsei(template, SHINSEI[insurer]!, shinseiValues(j, s))).byName.get(sheet);
    assert.equal(read(kk), read(yk), insurer);
  }
});

test('広域連合の申請書（様式第2号・第7号・第2号別紙）の保険者番号のマス：原本の 406470 を、選んだ・住所の市町村の番号で書きかえる', () => {
  const j = job({insurer: 'kouiki', address: '福岡県豊前市大字八屋1-1'});
  const digits = (bytes: Uint8Array, name: string, cols: string[]) => {
    const sh = sheets(bytes).byName.get(name)!;
    return cols.map((c) => cell(sh, `${c}5`).match(/<v>(\d)<\/v>|<t[^>]*>(\d)<\/t>/)?.slice(1).find(Boolean) ?? '').join('');
  };
  const AB = ['AB', 'AC', 'AD', 'AE', 'AF', 'AG'];
  const AA = ['AA', 'AB', 'AC', 'AD', 'AE', 'AF'];
  const out = fillShinsei(KOUIKI, SHINSEI.kouiki!, shinseiValues(j, RATES));
  assert.equal(digits(out, '様式第2号（住宅改修承認申請書）', AB), '402149');
  assert.equal(digits(out, '様式第7号（住宅改修費支給申請書（受領委任払用）', AB), '402149');
  assert.equal(digits(out, '様式第2号別紙（住宅改修内訳明細書）', AA), '402149');
  const picked = fillShinsei(KOUIKI, SHINSEI.kouiki!, shinseiValues({...j, shinsei: {...NO_SHINSEI, insurerNo: '406462'}}, RATES));
  assert.equal(digits(picked, '様式第2号（住宅改修承認申請書）', AB), '406462');
});

test('原本の図形の大きさ（a:ext の cx・cy）はどれも数（前は北九州市の原本の文字の枠が cy="left" で、Excel で開くと修復になるおそれがあった。2026-10-29）', () => {
  for (const [key, bytes] of Object.entries(TEMPLATES)) {
    for (const [name, data] of Object.entries(unzipSync(bytes))) {
      if (!/^xl\/drawings\/drawing\d+\.xml$/.test(name)) continue;
      const bad = [...strFromU8(data).matchAll(/<a:ext\s[^>]*\bc[xy]="[^"]*"[^>]*>/g)].map((m) => m[0]).filter((e) => !/^<a:ext cx="\d+" cy="\d+"\/>$/.test(e));
      assert.deepEqual(bad, [], `${key} ${name}`);
    }
  }
});

test('写真に書く内容：1行に入らない行は、きりのいい所（空白）で2行に（字の途中で折り返さない）・入れば1行のまま・上下のまん中（ユーザーの指示「1行で入力できない場合は…きりのいいところで2行にする」「上下中央揃えにする」）', () => {
  // 縦の写真の右の狭い欄（幅 160 画素）
  const narrow = {x: 0, y: 0, w: 160, h: 300};
  const a = photoNoteText(narrow, ['手すりの取り付け　L=400mm×600mm']);
  assert.deepEqual(a.lines, ['手すりの取り付け', 'L=400mm×600mm']);
  assert.equal(a.pt, 10.5); // 分ければ入るので小さくしない
  const b = photoNoteText(narrow, ['手すりの取り付け　L=600mm H=800mm', 'ベースプレート　L=800mm']);
  assert.deepEqual(b.lines, ['手すりの取り付け', 'L=600mm H=800mm', 'ベースプレート', 'L=800mm']);
  // 広い欄は1行のまま
  assert.deepEqual(photoNoteText({x: 0, y: 0, w: 400, h: 60}, ['手すりの取り付け　L=400mm×600mm']).lines, ['手すりの取り付け　L=400mm×600mm']);
  // 分けると小さくすれば入る欄：小さくして分ける
  const small = photoNoteText({x: 0, y: 0, w: 110, h: 300}, ['手すりの取り付け　L=400mm×600mm']);
  assert.ok(small.pt < 10.5 && small.pt >= 6, JSON.stringify(small));
  assert.deepEqual(small.lines, ['手すりの取り付け', 'L=400mm×600mm']);
  // 小さくしても入らない（とても狭い）ときも、分けたうえで前と同じく折り返す
  assert.deepEqual(photoNoteText({x: 0, y: 0, w: 70, h: 300}, ['手すりの取り付け　L=400mm×600mm']).lines, ['手すりの取り付け', 'L=400mm×600mm']);
});

test('委任状（苅田町・行橋市）：受任者の欄（会社名・営業所・所長名の3行）は C14:H18 の縦の中央。長い委任者の住所は下線（G 列）の右の端までに入る大きさ', () => {
  // ユーザーの指示「委任状の部分…社長名であったりだとか、もろもろはみ出しの部分などがありました」（2026-11-02）：
  // 3行の 12pt の欄（C15:H17 の3行）は Excel でぎりぎりで、所長名の行が欄の下で切れることがあった・長い住所が下線を越えて表の右の線まで伸びた
  const long = '福岡県京都郡苅田町大字与原1234番地56　見本ハイツ苅田南第二ビル301号室';
  for (const [insurer, bytes] of [['kanda', KANDA], ['yukuhashi', YUKUHASHI]] as const) {
    const {files, byName} = sheets(fillShinsei(bytes, SHINSEI[insurer]!, shinseiValues(job({insurer, address: long}), RATES)));
    const proxy = byName.get('委任状')!;
    assert.match(proxy, /<mergeCell ref="C14:H18"\/>/, insurer);
    assert.doesNotMatch(proxy, /C15:H17/, insurer);
    // 印刷は「1ページに合わせる」（表の右の線が2枚目に分かれないように）
    assert.match(proxy, /<pageSetUpPr fitToPage="1"\/>/, insurer);
    assert.match(proxy, /<pageSetup fitToWidth="1" fitToHeight="1"/, insurer);
    // 文字（共有の文字）は C14 に移し、C15 は書式だけ
    const shared = [...strFromU8(files['xl/sharedStrings.xml']).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => [...m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((t) => t[1]).join(''));
    assert.match(shared[Number(/<v>(\d+)<\/v>/.exec(cell(proxy, 'C14'))?.[1])], /^\u3000太陽シルバーサービス株式会社/, insurer);
    assert.doesNotMatch(cell(proxy, 'C15'), /<v>/, insurer);
    const {xfs} = styleParts(files);
    assert.match(xfs[Number(/\ss="(\d+)"/.exec(cell(proxy, 'C14'))?.[1])], /vertical="center"[^>]*wrapText="1"/, insurer);
    // 住所：A〜G 列の幅に入る（どの字体でも入るよう全角1・半角0.5で数えて）
    const text = txt(proxy, 'A32');
    assert.ok(text.endsWith(long), insurer);
    const lay = sheetLayout(proxy);
    const width = rangeBox(lay, 'A32:G32').w;
    const pt = fontOf(files, proxy, 'A32').size;
    const em = [...text].reduce((n, ch) => n + (/[ -~]/.test(ch) ? 0.5 : 1), 0);
    assert.ok(pt < 11 && (em * pt * 4) / 3 <= width, `${insurer} ${pt}pt ${em}em ${width}px`);
    // 短い住所は原本の大きさのまま
    const short = sheets(fillShinsei(bytes, SHINSEI[insurer]!, shinseiValues(job({insurer, address: '福岡県行橋市中央1-2-3'}), RATES)));
    assert.equal(fontOf(short.files, short.byName.get('委任状')!, 'A32').size, 11, insurer);
  }
});

test('北九州市の支給申請書：委任の欄の事業者名は、右の注記「※署名（自署）の場合は押印する必要はありません」の手前まで（重ならない）。代表者は「所長　氏名」', () => {
  const {byName, files} = sheets(KITAKYUSHU);
  const xml = byName.get('支給申請書')!;
  assert.match(xml, /<mergeCell ref="AA64:BU64"\/>/);
  // 注記（図形）の左の端は BV 列（73 列目＝0 始まり）。事業者名の欄の右の端（BU）はその手前
  const drawing = Object.entries(files).find(([k, v]) => k.startsWith('xl/drawings/drawing') && /※署名（自署）/.test(strFromU8(v)));
  assert.ok(drawing);
  const anchor = strFromU8(drawing[1]).split(/<xdr:twoCellAnchor\b/).find((a) => a.includes('※署名（自署）')) ?? '';
  assert.equal(Number(/<xdr:from><xdr:col>(\d+)<\/xdr:col>/.exec(anchor)?.[1]), 73);
});

// ---------------------------------------------------------------- 久留米市（2026-11-02。いただいた住宅改修事前承認申請書・支給申請書（第2号様式）の原本。架空の見本 山田 太郎）
const KR_S = {...RATES, company: '太陽シルバーサービス株式会社', officeName: '久留米営業所', manager: '見本 次郎', postal: '830-0000', address: '福岡県久留米市見本1-1', tel: '0942-00-0000'};
const krJob = (extra: Partial<Job> = {}) =>
  job({
    insurer: 'kurume',
    address: '福岡県久留米市見本町2-3',
    places: [
      place('浴室', [mat('木の手すり')]),
      place('トイレ', [mat('木の手すり')]),
      place('トイレ', [mat('木の手すり')]),
      place('玄関', [mat('段差解消スロープ')], {kind: 2}),
    ],
    shinsei: {...NO_SHINSEI, kana: 'ヤマダ タロウ', birthY: '15', birthM: '3', birthD: '15', zip: '830-0001', phone: '0942-11-2222', owner: '山田 太郎', relation: '本人', reasonOffice: '見本居宅介護支援事業所', reasonName: '見本 花子', burden: '1', start: '2026-11-10', end: '2026-11-12'},
    ...extra,
  });

test('久留米市：改修場所と箇所の数（全角）・年齢・住所の「久留米市」のうしろ', () => {
  assert.equal(placeCounts(['トイレ', '洗面所', '洗面所']), 'トイレ１箇所、洗面所２箇所');
  assert.equal(placeCounts([]), '');
  assert.equal(ageOn('昭和', '15', '3', '15', '2026-11-02'), '86');
  assert.equal(ageOn('昭和', '15', '11', '3', '2026-11-02'), '85'); // 誕生日の前の日
  assert.equal(ageOn('昭和', '１５', '3', '15', '2026-11-02'), '86'); // 全角
  assert.equal(ageOn('昭和', '元', '12', '28', '2026-11-02'), '99'); // 昭和元年＝1926年
  assert.equal(ageOn('', '15', '3', '15', '2026-11-02'), '');
  assert.equal(ageOn('昭和', '', '3', '15', '2026-11-02'), '');
  assert.equal(cityRest('福岡県久留米市見本町2-3', 'kurume'), '見本町2-3');
  assert.equal(cityRest('久留米市 見本町2-3', 'kurume'), '見本町2-3');
  assert.equal(cityRest('福岡県うきは市見本1', 'kurume'), 'うきは市見本1'); // 市の名前で始まらなければそのまま
});

test('久留米市：設定の会社の電話がハイフンなしでも「℡（市外局番）…－…」に分けて書く', () => {
  const out = fillShinsei(KURUME, SHINSEI.kurume!, shinseiValues(krJob(), {...KR_S, tel: '0942000000'}));
  assert.equal(txt(sheets(out).byName.get('事前承認申請書')!, 'AN15'), '℡（0942）00－0000');
});

test('久留米市：事前承認申請書・支給申請書に書く（記入例のとおり。申請者の氏名は手書きなので書かない）', () => {
  const out = fillShinsei(KURUME, SHINSEI.kurume!, shinseiValues(krJob(), KR_S));
  const {byName} = sheets(out);
  for (const [name, r] of [['事前承認申請書', 0], ['支給申請書', 3]] as const) {
    const a = byName.get(name)!;
    const at = (ref: string) => txt(a, ref);
    const R = (col: string, row: number) => at(`${col}${row + r}`);
    assert.equal(name === '事前承認申請書' ? at('J3') : at('J4'), 'ヤマダ タロウ', name);
    assert.equal(name === '事前承認申請書' ? at('J4') : at('J6'), '山田 太郎', name);
    // 被保険者番号：1つおきの列のマス
    const noRow = name === '事前承認申請書' ? 5 : 6;
    assert.equal(['AN', 'AP', 'AR', 'AT', 'AV', 'AX', 'AZ', 'BB', 'BD', 'BF'].map((c) => at(`${c}${noRow}`)).join(''), '0000366989', name);
    assert.equal(R('J', name === '事前承認申請書' ? 6 : 5), ' 明・大・昭　15年3月15日（86歳）', name);
    assert.match(name === '事前承認申請書' ? at('J7') : at('J10'), /〒830-0001$/, name);
    assert.equal(name === '事前承認申請書' ? at('Q8') : at('P11'), '見本町2-3', name);
    // 所有者・続柄・施工業者（設定の会社・営業所）と電話
    assert.deepEqual([R('J', 10), R('AN', 10)].map((v, i) => (i === 0 ? v : v)), name === '事前承認申請書' ? ['山田 太郎', '本人'] : [at('J13'), at('AN13')].length ? [R('J', 10), R('AN', 10)] : []);
    assert.equal(name === '事前承認申請書' ? at('J10') : at('J13'), '山田 太郎', name);
    assert.equal(name === '事前承認申請書' ? at('AN10') : at('AN13'), '本人', name);
    assert.equal(R('AN', 12), '太陽シルバーサービス株式会社　久留米営業所', name);
    assert.equal(R('AN', 15), '℡（0942）00－0000', name);
    // 改修の内容：種類の□を■、下の「（　）」に改修場所と箇所の数（トイレは2箇所）。書かない種類は原本のまま
    assert.equal(R('J', 13), ' ■ 手すりの取り付け', name); // 原本の頭の空白（字下げ）は残す
    assert.equal(R('J', 14), '　　（浴室１箇所、トイレ２箇所）', name);
    assert.equal(R('J', 15), ' ■ 段差の解消', name);
    assert.equal(R('J', 16), '　　（玄関１箇所）', name);
    assert.equal(R('J', 18), '', name); // □床または通路面… は共有の文字のまま（書きかえない）
    // 着工予定日・完成予定日（令和）、介護支援専門員等・理由書作成者は「同左：■」、費用は見積書の合計、負担割合は1割に■
    assert.deepEqual([at(name === '事前承認申請書' ? 'AN20' : 'AN23'), at(name === '事前承認申請書' ? 'AN22' : 'AN25')], ['令和8年11月10日', '令和8年11月12日'], name);
    assert.deepEqual([at(name === '事前承認申請書' ? 'J24' : 'J27'), at(name === '事前承認申請書' ? 'J27' : 'J30')], ['見本居宅介護支援事業所', '見本 花子'], name);
    assert.equal(at(name === '事前承認申請書' ? 'AI29' : 'AI32'), '同左 ： ■ （上記記載は不要）', name);
    assert.match(at(name === '事前承認申請書' ? 'J30' : 'J33'), /^[\d,]+$/, name);
    assert.equal(at(name === '事前承認申請書' ? 'J30' : 'J33'), shinseiCost(krJob(), KR_S).toLocaleString('ja-JP'), name);
    const burden = name === '事前承認申請書' ? ['BA30', 'BA31', 'BA32'] : ['AZ33', 'AZ34', 'AZ35'];
    assert.deepEqual(burden.map(at), ['■', '', ''], name); // 2割・3割は原本の □ のまま
    // 元号（昭）と、支給申請書は（支払方法）の「２．受領委任払い」（ユーザーの答え「久留米　支払い　受領委任払い」2026-11-03）
    assert.equal(ellipses(out, name).length, name === '支給申請書' ? 2 : 1, name);
    // 支払い方法は「■ 受領委任払い」（償還払いは □ のまま）
    assert.equal(at(name === '事前承認申請書' ? 'AN17' : 'AN20'), ' ■ 受領委任払い（取扱登録事業者のみ）', name);
    assert.equal(R('AN', name === '事前承認申請書' ? 16 : 19), '', name);
  }
  // 申請者：事前承認申請書は住所（「久留米市」のうしろ）と電話番号だけ。支給申請書は「※本人自書」なので電話番号だけ
  const pre = byName.get('事前承認申請書')!;
  assert.equal(txt(pre, 'V41'), '見本町2-3');
  assert.equal(txt(pre, 'AS44'), '0942-11-2222');
  const post = byName.get('支給申請書')!;
  assert.equal(txt(post, 'AS46'), '0942-11-2222');
  // 平面図の氏名・写真の用紙（行橋市の原本と同じ）
  assert.equal(txt(byName.get('平面図')!, 'C2'), '山田 太郎');
});

test('久留米市：委任状（受領委任払用）・請求書・委任状（提出用）・写真の用紙に書く（日付・委任者の氏名・口座は手で）', () => {
  const j = krJob({staff: '見本 三郎', places: [place('浴室', [mat('木の手すり')], {photo: 1}), place('玄関', [mat('段差解消スロープ')], {kind: 2, photo: 2})]});
  const v = shinseiValues(j, KR_S);
  const out = fillShinsei(KURUME, SHINSEI.kurume!, v);
  const {files, byName} = sheets(out);
  const benefit = Number(v.texts.benefitYen.replace(/,/g, ''));
  assert.ok(benefit > 0);
  // 委任状（受領委任払用）：受任者（設定の会社・営業所・所長、住所・電話）、保険給付額、委任者の住所（「久留米市」のうしろ）。氏名は書かない
  const p = byName.get('委任状（受領委任払用）')!;
  assert.equal(txt(p, 'AA6'), '〒830-0000　福岡県久留米市見本1-1');
  assert.deepEqual(['AH10', 'AM10', 'AP10'].map((r) => txt(p, r)), ['0942', '00', '0000']);
  assert.equal(txt(p, 'AA17'), '太陽シルバーサービス株式会社　久留米営業所\n所長　見本 次郎');
  assert.equal(txt(p, 'L38'), benefit.toLocaleString('en-US'));
  assert.equal(txt(p, 'AF49'), '見本町2-3');
  assert.doesNotMatch(p, /山田 太郎/);
  // 請求書：金額のマスは右に寄せて頭に￥、〒のマス、住所・氏名（法人名と代表者名）・電話、件名の被保険者氏名
  const c = byName.get('請求書')!;
  const cells = ['R8', 'Z8', 'AH8', 'AQ8', 'BA8', 'BL8', 'BT8', 'BZ8', 'CH8', 'CO8', 'CW8'].map((r) => txt(c, r));
  const yen = `￥${benefit}`;
  assert.deepEqual(cells, [...Array(11 - yen.length).fill(''), ...yen]);
  assert.equal(['AD19', 'AF19', 'AL19', 'AV19', 'BC19', 'BG19', 'BM19'].map((r) => txt(c, r)).join(''), '8300000');
  assert.equal(txt(c, 'Z24'), '福岡県久留米市見本1-1');
  assert.equal(txt(c, 'Z30'), '太陽シルバーサービス株式会社　久留米営業所　所長　見本 次郎');
  assert.deepEqual(['X34', 'AJ34', 'AX34'].map((r) => txt(c, r)), ['0942', '00', '0000']);
  assert.equal(txt(c, 'AO43'), '山田 太郎');
  // 委任状（提出用）：来庁する人（担当）・事業所・所在地・連絡先・委任者の住所。住宅改修費事前承認申請・支給申請の2つに丸
  const t = byName.get('委任状（提出用）')!;
  assert.deepEqual(['N6', 'N11', 'N16', 'N20', 'K39'].map((r) => txt(t, r)), ['見本 三郎', '太陽シルバーサービス株式会社　久留米営業所', '〒830-0000　福岡県久留米市見本1-1', '0942-00-0000', '福岡県久留米市見本町2-3']);
  assert.equal(ellipses(out, '委任状（提出用）').length, 2);
  assert.equal(txt(t, 'N43'), ''); // 委任者の氏名は自署
  // 写真の用紙：写真番号①は浴室（手すり）、②は玄関（段差）。氏名・フリガナ・番号・工事箇所・工事の種類の■。写真番号のない用紙は原本のまま
  const ph = (n: string) => byName.get(`完成後の状態を確認できる書類${n}`)!;
  assert.deepEqual([txt(ph('①'), 'C5'), txt(ph('①'), 'D4'), ['F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'].map((col) => txt(ph('①'), `${col}4`)).join('')], ['山田 太郎', 'ヤマダ タロウ', '0000366989']);
  assert.equal(txt(ph('①'), 'C6'), '工事箇所　：　浴室');
  assert.match(txt(ph('①'), 'B8'), /^■手すりの取付け　　□段差の解消/);
  assert.equal(txt(ph('②'), 'C6'), '工事箇所　：　玄関');
  assert.match(txt(ph('②'), 'B8'), /^□手すりの取付け　　■段差の解消/);
  assert.equal(stxt(files, ph('③'), 'C6'), '工事箇所　：');
  assert.match(stxt(files, ph('③'), 'B8'), /^□手すりの取付け　　□段差の解消/);
  // 承諾書（賃貸用）・確約書は白紙のまま（アプリは書かない）。承諾書２（賃貸以外用）も、住宅の所有者が本人なら白紙
  assert.doesNotMatch(byName.get('承諾書（賃貸用）')!, /山田|久留米営業所/);
  assert.deepEqual(['W14', 'S26', 'M32', 'S32'].map((r) => txt(byName.get('承諾書（賃貸以外用）')!, r)), ['', '', '', '']);
  // 所有者が本人でないとき：被保険者の氏名・住宅の所在地・箇所（改修場所の名前を1行ずつ）・内容（改修の内容の行）
  const v2 = {...v, texts: {...v.texts, owner: '見本 花子', relation: '子'}};
  const s2 = sheets(fillShinsei(KURUME, SHINSEI.kurume!, v2)).byName.get('承諾書（賃貸以外用）')!;
  assert.deepEqual(['W14', 'S26', 'M32'].map((r) => txt(s2, r)), ['山田 太郎', v.address, '浴室\n玄関']);
  assert.equal(txt(s2, 'S32'), v.works.join('\n'));
  assert.doesNotMatch(byName.get('確約書')!, /山田|久留米営業所/);
});

test('久留米市：理由書の作成者を入れていなければ「同左」も書かない・負担割合は選んだ割合だけ■・生年月日がなければ年齢も書かない', () => {
  const j = krJob();
  const v = shinseiValues({...j, shinsei: {...j.shinsei!, reasonOffice: '', reasonName: '', burden: '3', birthY: ''}}, KR_S);
  const a = sheets(fillShinsei(KURUME, SHINSEI.kurume!, v)).byName.get('事前承認申請書')!;
  assert.equal(txt(a, 'AI29'), '');
  assert.deepEqual(['BA30', 'BA31', 'BA32'].map((r) => txt(a, r)), ['', '', '■']);
  assert.doesNotMatch(txt(a, 'J6'), /歳/);
});

// ユーザーの答え「登録番号を設定で入れる（初めは空）」（2026-11-03）：受領委任払い取扱事業所登録番号は設定の久留米市の登録番号（8けた）を右に寄せて
test('久留米市：受領委任払い取扱事業所登録番号は設定の登録番号を右の8マスに（左の2マスは斜線のまま。なければ空）', () => {
  const COLS = ['AN', 'AP', 'AR', 'AT', 'AV', 'AX', 'AZ', 'BB', 'BD', 'BF'];
  const boxes = (s: typeof KR_S & {entrustRegNo?: string}) => {
    const {byName} = sheets(fillShinsei(KURUME, SHINSEI.kurume!, shinseiValues(krJob(), s)));
    return [COLS.map((c) => txt(byName.get('事前承認申請書')!, `${c}18`) || '_').join(''), COLS.map((c) => txt(byName.get('支給申請書')!, `${c}21`) || '_').join('')];
  };
  assert.deepEqual(boxes({...KR_S, entrustRegNo: '12345678'}), ['__12345678', '__12345678']);
  assert.deepEqual(boxes({...KR_S, entrustRegNo: '１２３４ ５６７８'}), ['__12345678', '__12345678']); // 全角・すき間も
  assert.deepEqual(boxes(KR_S), ['__________', '__________']);
  assert.deepEqual(boxes({...KR_S, entrustRegNo: ''}), ['__________', '__________']);
});

test('久留米市の登録番号の設定：初めは空・前に保存した設定にもない・入れた番号は残る', () => {
  assert.equal(defaultSettings().entrustRegNo ?? '', '');
  assert.equal(cleanSettings({officeName: '行橋営業所'}).entrustRegNo ?? '', '');
  assert.equal(cleanSettings({officeName: '行橋営業所', entrustRegNo: '12345678'}).entrustRegNo, '12345678');
  assert.equal(settingsForOffice({...defaultSettings(), entrustRegNo: '12345678'}, '久留米営業所').entrustRegNo, '12345678'); // 営業所を替えても消さない
});

test('久留米市の原本：事前承認申請書・支給申請書・委任状（受領委任払用）・請求書・委任状（提出用）・平面図・写真の用紙8枚・承諾書（賃貸用）・承諾書（賃貸以外用）・確約書。前の申請の名残りがない', () => {
  const {files, byName} = sheets(KURUME);
  assert.deepEqual([...byName.keys()], [
    '事前承認申請書',
    '支給申請書',
    '委任状（受領委任払用）',
    '請求書',
    '委任状（提出用）',
    '平面図',
    ...[...'①②③④⑤⑥⑦⑧'].map((n) => `完成後の状態を確認できる書類${n}`),
    '承諾書（賃貸用）',
    '承諾書（賃貸以外用）',
    '確約書',
  ]);
  // 委任状・請求書は市の Word の様式（第6号様式・第7号様式）と同じ字・同じ並び（2026-12-14 に原本から作り直した）
  const at = (name: string, ref: string) => stxt(files, byName.get(name)!, ref);
  const P = '委任状（受領委任払用）';
  assert.deepEqual(['A1', 'O4', 'M7', 'K21', 'K23'].map((r) => at(P, r)), ['第６号様式（第１１条関係）', '（介護保険住宅改修費受領委任払用）', '所　在　地', '名称及び代表', '者氏名']);
  assert.deepEqual(['K27', 'K30', 'K34'].map((r) => at(P, r)), ['１　居宅介護(介護予防)住宅改修費の請求に関すること。', '２　居宅介護(介護予防)住宅改修費の受領に関すること。', '３　居宅介護(介護予防)住宅改修費の手続きに関すること。']);
  assert.deepEqual(['H50', 'E56'].map((r) => at(P, r)), ['委任者　住　所　久留米市', '久留米市長　あて']);
  assert.deepEqual(['A1', 'Q39', 'V45'].map((r) => at('請求書', r)), ['第７号様式（第１１条関係）', '介護保険 居宅介護(介護予防)住宅改修費', '被保険者氏名：']);
  assert.deepEqual(['B1', 'P6', 'L27', 'L30'].map((r) => at('承諾書（賃貸以外用）', r)), ['住宅改修承諾書２（賃貸以外用）', '住宅改修の承諾書', '所在地', '箇所・部位']);
  assert.deepEqual(['L29', 'L31'].map((r) => at('委任状（提出用）', r)), ['・ 居宅介護(介護予防)住宅改修費事前承認申請', '・ 居宅介護(介護予防)住宅改修費支給申請']);
  // 書く欄は空（受任者・保険給付額・委任者の住所、請求書の金額・〒・住所・氏名、提出用の来庁する人・事業所）
  for (const ref of ['AA6', 'AH10', 'AM10', 'AP10', 'AA17', 'L38', 'AF49']) assert.equal(at(P, ref), '', ref);
  for (const ref of ['R8', 'CW8', 'AD19', 'Z24', 'Z30', 'AO43']) assert.equal(at('請求書', ref), '', ref);
  for (const ref of ['W14', 'S26', 'M32', 'S32']) assert.equal(at('承諾書（賃貸以外用）', ref), '', ref);
  for (const ref of ['N6', 'N11', 'N16', 'N20', 'K39']) assert.equal(at('委任状（提出用）', ref), '', ref);
  // 写真の用紙：写真番号（原本にない欄。工事箇所の行の右）・工事箇所の見出し・工事の種類の□。氏名・フリガナの欄は空
  for (const n of '①②③④⑤⑥⑦⑧') {
    const name = `完成後の状態を確認できる書類${n}`;
    assert.equal(at(name, 'M6'), `写真番号${n}`, n);
    assert.equal(at(name, 'C6'), '工事箇所　：', n);
    assert.match(at(name, 'B8'), /^□手すりの取付け.*□便器の取替え$/, n);
    assert.deepEqual([at(name, 'C5'), at(name, 'D4')], ['', ''], n);
  }
  const shared = strFromU8(files['xl/sharedStrings.xml']);
  assert.match(shared, /住宅改修事前承認申請書/);
  assert.match(shared, /住宅改修費支給申請書/);
  // 書く欄は空（被保険者氏名・フリガナ・番号のマス）
  for (const ref of ['J3', 'J4', 'AN5', 'BF5']) assert.equal(txt(byName.get('事前承認申請書')!, ref), '', ref);
  assert.equal(areaInsurerNo('kurume', '福岡県久留米市見本町2-3'), '402032');
});

// ---------------------------------------------------------------- 2026-11-12 にいただいた様式（みやこ町の委任状・行橋市の請求書・福岡市の承諾書。架空の見本）
const ADD_S = {...RATES, company: '太陽シルバーサービス株式会社', officeName: '見本営業所', manager: '見本 次郎', postal: '800-0000', address: '福岡県見本市見本1-1', tel: '0930-00-0000'};

test('みやこ町の委任状（受領委任払い用）：受任者（事業所）・保険給付額・委任者の住所。氏名・日付は書かない。プレビューは内訳明細書のうしろ', () => {
  const j = job({insurer: 'miyako', address: '福岡県京都郡みやこ町見本1-2', shinsei: {...NO_SHINSEI, burden: '1'}});
  const v = shinseiValues(j, ADD_S);
  const {files, byName} = sheets(fillShinsei(MIYAKO, SHINSEI.miyako!, v));
  // Excel のシートの並びは支給申請書のうしろ。原本のほかのシートはそのまま
  assert.deepEqual([...byName.keys()].slice(0, 4), ['住宅改修承認届出書', '住宅改修費支給申請書(受領委任払用)', '委任状', '住宅改修内訳明細書']);
  const p = byName.get('委任状')!;
  assert.equal(txt(p, 'Z8'), '〒824-0043　福岡県行橋市大字流末1327番地');
  assert.equal(txt(p, 'AF10'), '0930-26-9640');
  assert.equal(txt(p, 'Z17'), '太陽シルバーサービス株式会社　行橋営業所\n所長　久保 匠史');
  assert.match(txt(p, 'M29'), /^[\d,]+$/);
  assert.equal(txt(p, 'M29'), v.texts.benefitYen);
  assert.equal(txt(p, 'V39'), '福岡県京都郡みやこ町見本1-2');
  assert.doesNotMatch(p, /山田 太郎/); // 委任者の氏名は自署
  assert.equal(stxt(files, p, 'A1'), '様式第６号（第９条関係）');
  assert.equal(stxt(files, p, 'B3'), '委　　任　　状');
  assert.match(p, /<mergeCell ref="B3:AP3"\/>/);
  const preview = shinseiPreview(unzipSync(MIYAKO), SHINSEI.miyako!, v).find((page) => page.sheet === '委任状');
  assert.ok(preview);
  const title = preview.texts.find((text) => text.ref === 'B3');
  assert.ok(title);
  assert.equal(title.align, 'center');
  const horizontal = preview.lines.filter((line) => line.y1 === line.y2 && line.y1 > title.y + title.h);
  const top = horizontal.filter((line) => line.y1 === Math.min(...horizontal.map((edge) => edge.y1)));
  assert.ok(top.length > 0);
  const tableCenter = (Math.min(...top.map((line) => line.x1)) + Math.max(...top.map((line) => line.x2))) / 2;
  assert.ok(Math.abs(title.x + title.w / 2 - tableCenter) < 1);
  assert.equal(SHINSEI.miyako!.sheets.findIndex((x) => x.sheet === '委任状'), SHINSEI.miyako!.sheets.findIndex((x) => x.sheet === '住宅改修内訳明細書') + 1);
});

test('行橋市の請求書（事業所が請求する）：事業所名・住所・代表者名・担当・請求内容・公費負担額＝保険給付額・個人負担額・総合計', () => {
  const j = job({insurer: 'yukuhashi', staff: '見本 三郎', address: '福岡県行橋市見本1-1', shinsei: {...NO_SHINSEI, burden: '1'}});
  const v = shinseiValues(j, ADD_S);
  const {files, byName} = sheets(fillShinsei(YUKUHASHI, SHINSEI.yukuhashi!, v));
  assert.deepEqual([...byName.keys()].slice(0, 3), ['住改・受領委任払', '委任状', '請求書']);
  const c = byName.get('請求書')!;
  // 宛名「行橋市長　工　藤　政　宏　様」（市の原本の字）は A5:O5 より1割ほど長いので「縮小して全体を表示」。
  // 事業所名・住所の欄は原本では印刷の範囲（A:AE）より1列広い（T8:AF8）ので、AE までに（2026-11-17。ユーザーの「します」）
  assert.match(c, /<mergeCell ref="T8:AE8"\/>/);
  assert.match(c, /<mergeCell ref="T9:AE9"\/>/);
  const a5 = Number(/<c r="A5" s="(\d+)"/.exec(c)?.[1]);
  const xfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(new TextDecoder().decode(files['xl/styles.xml']))![1].match(/<xf\b[\s\S]*?(?:\/>|<\/xf>)/g)!;
  assert.match(xfs[a5], /shrinkToFit="(?:true|1)"/);
  assert.deepEqual(['T8', 'T9', 'T10', 'T11'].map((r) => txt(c, r)), ['太陽シルバーサービス株式会社　行橋営業所', '福岡県行橋市大字流末1327番地', '所長　久保 匠史', '見本 三郎']);
  assert.equal(txt(c, 'I21'), '介護保険住宅改修費（山田 太郎　様）');
  const yen = (r: string) => Number(txt(c, r).replace(/,/g, ''));
  const cost = shinseiCost(j, ADD_S);
  assert.ok(cost > 0);
  assert.equal(yen('I23'), Number(v.texts.benefitYen.replace(/,/g, '')));
  assert.equal(yen('I27'), cost);
  assert.equal(yen('I23') + yen('I25'), yen('I27')); // 公費＋個人＝総合計
  // 負担割合を選んでいなければ金額は書かない（事業所・請求内容は書く）
  const none = sheets(fillShinsei(YUKUHASHI, SHINSEI.yukuhashi!, shinseiValues({...j, shinsei: {...NO_SHINSEI}}, ADD_S))).byName.get('請求書')!;
  assert.deepEqual(['I23', 'I25', 'I27'].map((r) => txt(none, r)), ['', '', '']);
  assert.equal(txt(none, 'T8'), '太陽シルバーサービス株式会社　行橋営業所');
});

test('福岡市の承諾書：住宅の所有者が本人でないときだけ書いてプレビューに出す（区・申請者氏名・申請者住所）', () => {
  const base = job({insurer: 'fukuoka', address: '福岡県福岡市早良区見本1-2-3'});
  const other = {...base, shinsei: {...NO_SHINSEI, owner: '見本 花子', relation: '長女'}};
  const self = {...base, shinsei: {...NO_SHINSEI, owner: '山田 太郎', relation: '本人'}};
  // 決まり：本人との関係が「本人」以外。関係がなければ所有者の名前が被保険者とちがうとき
  const want = (owner: string, relation: string) => sheetWanted({when: 'ownerOther'}, {name: '山田 太郎', texts: {...shinseiValues(base, ADD_S).texts, owner, relation}});
  assert.deepEqual([want('見本 花子', '長女'), want('山田 太郎', '本人'), want('見本 花子', ''), want('山田　太郎', ''), want('', '')], [true, false, true, false, false]);
  assert.equal(sheetWanted({}, shinseiValues(base, ADD_S)), true);
  const a = sheets(fillShinsei(FUKUOKA, SHINSEI.fukuoka!, shinseiValues(other, ADD_S))).byName.get('承諾書')!;
  assert.deepEqual(['D10', 'P25', 'F29'].map((r) => txt(a, r)), ['早良', '山田 太郎', '福岡県福岡市早良区見本1-2-3']);
  assert.doesNotMatch(a, /見本 花子/); // 所有者の欄は所有者が書く
  const b = sheets(fillShinsei(FUKUOKA, SHINSEI.fukuoka!, shinseiValues(self, ADD_S))).byName.get('承諾書')!;
  assert.deepEqual(['D10', 'P25', 'F29'].map((r) => txt(b, r)), ['', '', '']); // 本人の持ち家なら白紙のまま
  const forms = (j: Job) => shinseiPreview(unzipSync(FUKUOKA), SHINSEI.fukuoka!, shinseiValues(j, ADD_S)).filter((p) => p.kind === 'form').map((p) => p.sheet);
  assert.deepEqual(forms(other), ['様式第21号', '完了届出書（受領委任用)', '承諾書']);
  assert.deepEqual(forms(self), ['様式第21号', '完了届出書（受領委任用)']);
});

// ---------------------------------------------------------------- 飯塚市（2026-11-02。いただいた事前承認願書・支給申請書・写真添付用紙・承諾書・請求書（受領委任払用）。架空の見本 山田 太郎）
const IZ_S = {...RATES, company: '太陽シルバーサービス株式会社', officeName: '飯塚営業所', manager: '見本 次郎', postal: '820-0000', address: '福岡県飯塚市見本1-1', tel: '0948-00-0000'};
const izJob = (extra: Partial<Job> = {}) =>
  job({
    insurer: 'iizuka',
    address: '福岡県飯塚市見本町2-3',
    places: [place('浴室', [mat('木の手すり')], {photo: 1}), place('勝手口', [mat('木の手すり')], {photo: 2}), place('トイレ', [mat('段差解消スロープ')], {kind: 2, photo: 3})],
    shinsei: {...NO_SHINSEI, kana: 'ヤマダ タロウ', birthY: '15', birthM: '3', birthD: '15', gender: '男', zip: '820-0001', phone: '0948-11-2222', owner: '山田 太郎', relation: '本人', reasonOffice: '見本居宅介護支援事業所', reasonName: '見本 花子', burden: '1', renovated: '無', start: '2026-11-10', end: '2026-11-12'},
    ...extra,
  });

test('飯塚市：事前承認願書・支給申請書・承諾書・請求書に書く（委任の欄の氏名は自署なので書かない）', () => {
  const j = izJob();
  const out = fillShinsei(IIZUKA, SHINSEI.iizuka!, shinseiValues(j, IZ_S));
  const {byName} = sheets(out);
  const a = byName.get('事前承認願書')!;
  const at = (ref: string) => txt(a, ref);
  assert.deepEqual([at('F7'), at('F8')], ['ヤマダ タロウ', '山田 太郎']);
  assert.equal(['S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', 'AA', 'AB'].map((c) => at(`${c}9`)).join(''), '0000366989');
  assert.deepEqual([at('J10'), at('L10'), at('N10')], ['15', '3', '15']);
  assert.deepEqual([at('G11'), at('G12'), at('P13')], ['820-0001', '福岡県飯塚市見本町2-3', '0948-11-2222']);
  assert.deepEqual([at('F14'), at('S14')], ['山田 太郎', '本人']);
  // 改修内容：手すりの取付（F16）・段差の解消（J16）を■。床（N16）・便器（F17）・引き戸（N17）は原本の□のまま
  assert.deepEqual([at('F16'), at('J16')], ['■', '■']);
  for (const ref of ['N16', 'F17', 'N17']) assert.equal(at(ref), '', ref);
  // 住宅の種類は■個人住宅・現在の状況は■在宅
  assert.deepEqual([at('W12'), at('W15')], ['■', '■']);
  assert.equal(at('S18'), shinseiCost(j, IZ_S).toLocaleString('ja-JP')); // 介護保険対象分
  assert.deepEqual([at('H20'), at('R20')], ['見本居宅介護支援事業所', '見本 花子']);
  assert.deepEqual([at('F21'), at('J21'), at('L21'), at('S21'), at('W21'), at('Z21')], ['令和8', '11', '10', '令和8', '11', '12']);
  assert.equal(at('G24'), '福岡県飯塚市見本町2-3'); // 委任者の住所（氏名は自署）
  assert.deepEqual([at('G31'), at('G32'), at('U32'), at('G33')], ['〒820-0000　福岡県飯塚市見本1-1', '太陽シルバーサービス株式会社　飯塚営業所', '0948-00-0000', '所長　見本 次郎']);
  assert.equal(ellipses(out, '事前承認願書').length, 3); // 元号・性別・住宅改修の利用（無）
  const b = byName.get('支給申請書')!;
  const bt = (ref: string) => txt(b, ref);
  assert.deepEqual([bt('D3'), bt('D4'), bt('E7'), bt('E8'), bt('S9')], ['ヤマダ タロウ', '山田 太郎', '820-0001', '福岡県飯塚市見本町2-3', '0948-11-2222']);
  assert.deepEqual([bt('D10'), bt('D11'), bt('D12'), bt('D13'), bt('D14'), bt('P11')], ['■', '■', '', '', '', '■']);
  assert.deepEqual([bt('D16'), bt('S16')], ['令和8年11月10日', '令和8年11月12日']);
  assert.equal(bt('F19'), '福岡県飯塚市見本町2-3');
  assert.equal(bt('G25'), '太陽シルバーサービス株式会社　飯塚営業所');
  // 承諾書：被保険者の住所・氏名
  assert.deepEqual([txt(byName.get('承諾書')!, 'D10'), txt(byName.get('承諾書')!, 'D12')], ['福岡県飯塚市見本町2-3', '山田 太郎']);
  // 請求書：Ａ 支給対象額・Ｂ 保険給付分（9割。1円未満切捨）・Ｃ 本人負担分（Ａ－Ｂ）。請求金額は Ｂ
  const c = byName.get('請求書')!;
  const ct = (ref: string) => txt(c, ref);
  const covered = Math.min(estimateTotals(j, IZ_S).target.total, 200000);
  const share = Math.ceil(covered / 10);
  assert.deepEqual([ct('D17'), ct('U14'), ct('U17')], [covered.toLocaleString('en-US'), (covered - share).toLocaleString('en-US'), share.toLocaleString('en-US')]);
  assert.equal(ct('J9'), `￥${(covered - share).toLocaleString('en-US')}　円也`);
  assert.equal(['R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', 'AA'].map((col) => ct(`${col}11`)).join(''), '0000366989');
});

test('飯塚市：写真添付用紙（事前申請用・支給申請用）の改修場所・工事種別の□を■、一覧にない場所は「■その他（勝手口」、撮影日', () => {
  const out = fillShinsei(IIZUKA, SHINSEI.iizuka!, shinseiValues(izJob(), IZ_S));
  const {byName} = sheets(out);
  const pre1 = byName.get('事前写真①')!;
  assert.match(txt(pre1, 'Q1'), /^■/); // 浴室
  assert.equal(txt(pre1, 'E1'), '□　廊下'); // 改修場所の□は全部書き直す（その箇所だけ■）
  assert.match(txt(pre1, 'E3'), /■/); // ①手すりの取付
  assert.equal(txt(pre1, 'I3'), '');
  assert.match(txt(pre1, 'J5'), /^令和\d+年\d+月\d+日$/); // 改修前の撮影日（当日）
  const pre2 = byName.get('事前写真②')!;
  assert.match(txt(pre2, 'K2'), /■　その他（勝手口$/);
  const pre3 = byName.get('事前写真③')!;
  assert.match(txt(pre3, 'S1'), /^■/); // トイレ
  assert.match(txt(pre3, 'I3'), /^■/); // ②段差の解消
  assert.equal(txt(pre3, 'E3'), '');
  assert.match(txt(byName.get('支給写真①')!, 'Q1'), /^■/);
  assert.equal(txt(byName.get('事前写真④')!, 'E1'), ''); // 箇所のない用紙は原本のまま（共有の文字）
});

// 飯塚市の内訳書（ユーザーの答え「内訳書はいります」2026-11-03。いただいた 6788.xls の様式）
test('飯塚市の内訳書：見積書の明細を1行ずつ（改修場所・種類の番号、（材）、数量・単価・金額、写真番号、介護保険対象）と小計〜合計。使わない行は隠す', () => {
  const j = izJob({places: [...izJob().places.slice(0, 2), place('トイレ', [mat('段差解消スロープ', {excluded: true})], {kind: 2, photo: 3})]});
  const out = fillShinsei(IIZUKA, SHINSEI.iizuka!, shinseiValues(j, IZ_S));
  const {byName} = sheets(out);
  const u = byName.get('内訳書')!;
  const at = (ref: string) => txt(u, ref);
  const num = (ref: string) => Number(/<v>([^<]*)<\/v>/.exec(cell(u, ref))?.[1] ?? NaN);
  const lines = sheetLines(j, IZ_S);
  assert.equal(lines.length, 3 + 4);
  assert.deepEqual([at('B6'), at('C6'), at('I6'), at('J6')], ['⑦浴室', '①手すり', '①', '①手すり']);
  assert.match(at('D6'), /^（材）/);
  assert.deepEqual([num('E6'), num('G6'), num('H6'), num('K6'), num('M6')], [1, 8000, 8000, 1, 8000]); // 定価10,000円×0.8
  assert.equal(at('B7'), '⑩勝手口'); // 一覧にない場所は ⑩その他
  // 介護保険の対象外の行は、左記のうち介護保険対象工事の欄を空ける
  assert.deepEqual([at('B8'), at('C8'), at('J8'), cell(u, 'M8').includes('<v>')], ['⑧トイレ', '②段差解消', '', false]);
  const t = estimateTotals(j, IZ_S);
  assert.deepEqual(['D9', 'D10', 'D11', 'D12'].map(at), ['小計', '諸経費', '消費税', '合計']);
  assert.deepEqual([num('H9'), num('H12'), num('M9'), num('M12')], [t.all.subtotal, t.all.total, t.target.subtotal, t.target.total]);
  assert.equal(at('K3'), '施工業者名\n太陽シルバーサービス株式会社　飯塚営業所');
  // 1ページ（15行）に入るので、21行目からは隠す（印刷・プレビューに出さない）
  const rowTag = (r: number) => new RegExp(`<row\\b[^>]*\\br="${r}"[^>]*>`).exec(u)?.[0] ?? '';
  assert.doesNotMatch(rowTag(20), /hidden="1"/);
  assert.match(rowTag(21), /hidden="1"/);
  assert.match(rowTag(65), /hidden="1"/);
  // 16行（12か所＋小計〜合計）なら2ページ分（6〜35行）を見せる
  const many = izJob({places: Array.from({length: 12}, (_, i) => place(`廊下${i + 1}`, [mat('木の手すり')], {photo: i + 1}))});
  const u2 = sheets(fillShinsei(IIZUKA, SHINSEI.iizuka!, shinseiValues(many, IZ_S))).byName.get('内訳書')!;
  const tag2 = (r: number) => new RegExp(`<row\\b[^>]*\\br="${r}"[^>]*>`).exec(u2)?.[0] ?? '';
  assert.equal(txt(u2, 'D21'), '合計');
  assert.doesNotMatch(tag2(35), /hidden="1"/);
  assert.match(tag2(36), /hidden="1"/);
  // 見積書に行がなければ書かない（申請書だけの様邸）
  assert.deepEqual(sheetLines(izJob({places: [place('浴室', [])]}), IZ_S), []);
});

test('飯塚市の内訳書：明細が60行（4ページ）に入りきらなくても、最後の行は小計・諸経費・消費税・合計（明細の方を削る）', () => {
  const huge = izJob({places: Array.from({length: 70}, (_, i) => place(`廊下${i + 1}`, [mat('木の手すり')], {photo: (i % 5) + 1}))});
  const lines = sheetLines(huge, IZ_S);
  assert.equal(lines.length, 70 + 4);
  const u = sheets(fillShinsei(IIZUKA, SHINSEI.iizuka!, shinseiValues(huge, IZ_S))).byName.get('内訳書')!;
  const num = (ref: string) => Number(/<v>([^<]*)<\/v>/.exec(cell(u, ref))?.[1] ?? NaN);
  // 6〜65行が使える60行：明細56行＋小計〜合計（62〜65行）
  assert.deepEqual(['D62', 'D63', 'D64', 'D65'].map((r) => txt(u, r)), ['小計', '諸経費', '消費税', '合計']);
  const t = estimateTotals(huge, IZ_S);
  assert.deepEqual([num('H62'), num('H64'), num('H65')], [t.all.subtotal, t.all.tax, t.all.total]);
  assert.match(txt(u, 'D61'), /^（材）/);
});

test('飯塚市の原本：16枚（事前承認願書・承諾書・内訳書・平面図・事前写真①〜⑤・支給申請書・支給写真①〜⑤・請求書）。書く欄は空', () => {
  const {byName} = sheets(IIZUKA);
  assert.deepEqual([...byName.keys()], ['事前承認願書', '承諾書', '内訳書', '平面図', '事前写真①', '事前写真②', '事前写真③', '事前写真④', '事前写真⑤', '支給申請書', '支給写真①', '支給写真②', '支給写真③', '支給写真④', '支給写真⑤', '請求書']);
  for (const ref of ['F7', 'F8', 'S9', 'G12']) assert.equal(txt(byName.get('事前承認願書')!, ref), '', ref);
  assert.equal(areaInsurerNo('iizuka', '福岡県飯塚市見本町2-3'), '402057');
});

// ---------------------------------------------------------------- 大分市（2026-11-04。いただいた支給申請兼施工承認申請書・委任状・理由書（表・裏）。架空の見本 山田 太郎）
const OT_S = {...RATES, company: '太陽シルバーサービス株式会社', officeName: '大分営業所', manager: '見本 次郎', postal: '870-0000', address: '大分県大分市見本1-1', tel: '097-000-0000'};
const otJob = (extra: Partial<Job> = {}) =>
  job({
    insurer: 'oita',
    staff: '見本 三郎',
    address: '大分県大分市見本町2-3',
    places: [place('浴室', [mat('木の手すり')], {photo: 1}), place('勝手口', [mat('木の手すり')], {photo: 2}), place('トイレ', [mat('段差解消スロープ', {excluded: true})], {kind: 2, photo: 3})],
    shinsei: {...NO_SHINSEI, kana: 'ヤマダ タロウ', birthY: '15', birthM: '3', birthD: '15', care: '要介護2', careFrom: '2026-04-01', careTo: '2028-03-31', phone: '097-111-2222', owner: '山田 太郎', relation: '本人', reasonOffice: '見本居宅介護支援事業所', reasonName: '見本 花子', renovated: '無', start: '2026-11-10', end: '2026-11-12'},
    riyu: {
      ...NO_RIYU,
      checkDate: '2026-10-20',
      madeDate: '2026-10-25',
      tel: '097-333-4444',
      housing: '持ち家',
      body: '見本の文。'.repeat(14),
      care: '見本の介護状況。',
      wish: '見本の願い。',
      equipment: {手すり: {before: true, after: true}, スロープ: {after: true}, 腰掛便座: {before: true}},
      equipmentOther: [{name: '見本の用具', before: false, after: true}],
    },
    ...extra,
  });

/** 欄の文字（共有の文字＝原本のままの欄も、書いた文字も） */
function cellTexts(files: Record<string, Uint8Array>): (xml: string, ref: string) => string {
  const strings = [...strFromU8(files['xl/sharedStrings.xml']).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    [...m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((t) => t[1].replace(/&#10;/g, '\n').replace(/\r\n/g, '\n')).join(''),
  );
  return (xml, ref) => {
    const shared = new RegExp(`<c r="${ref}"[^>]*t="s"[^>]*><v>(\\d+)</v>`).exec(xml)?.[1];
    return shared === undefined ? txt(xml, ref) : strings[Number(shared)];
  };
}

test('大分市：支給申請兼施工承認申請書に書く（改修の内容は種類ごとの行に箇所・施工者・着工予定・完成予定、費用は見積額・対象分・対象外分。申請者の氏名は自署）', () => {
  const j = otJob();
  const out = fillShinsei(OITA, SHINSEI.oita!, shinseiBookValues(j, OT_S));
  const {files, byName} = sheets(out);
  const text = cellTexts(files);
  const a = byName.get('支給申請兼施工承認申請書')!;
  const at = (ref: string) => text(a, ref);
  assert.deepEqual([at('L3'), at('L4')], ['ヤマダ タロウ', '　山田 太郎']);
  assert.equal(digitsOf(a, ['AP', 'AQ', 'AR', 'AS', 'AT', 'AU', 'AV', 'AW', 'AX', 'AY'].map((c) => `${c}3`)), '0000366989');
  assert.equal(at('L7'), '明･大･昭　　15年　3月　15日生');
  assert.equal(at('AG7'), '要支援 (　　）　･　要介護 (　２　）');
  assert.equal(at('L9'), '令和8年4月1日　～　令和10年3月31日');
  assert.deepEqual([at('L11'), at('AO11'), at('L13'), at('AN13')], ['大分県大分市見本町2-3', '097-111-2222', '　山田 太郎', '本人']);
  assert.equal(at('AN2'), '　　　□償還　　　　■受領委任'); // 原本で■受領委任
  // 改修の内容：手すりの取付け（17行）・段差の解消（19行）に箇所と施工者・予定日。ほかの種類は「－」で、予定日の欄は原本のまま
  assert.deepEqual([at('O17'), at('O19'), at('O21'), at('O27')], ['①浴室　②勝手口', '③トイレ', '－', '－']); // 欄の幅に入るだけ1行に並べる（packKindCells）
  // 施工者の欄はせまいので「㈱」と営業所は次の行（はみ出しの検査 e2e-fit で 3px はみ出していた）
  for (const r of [17, 19]) assert.deepEqual([at(`Z${r}`), at(`AJ${r}`), at(`AQ${r}`)], ['太陽シルバーサービス㈱\n大分営業所', ' R8・11・10', ' R8・11・12'], `${r}行`);
  assert.deepEqual([at('Z21'), at('AJ21')], ['', ' R　   ・　　　・']);
  const t = estimateTotals(j, OT_S);
  assert.ok(t.all.total > t.target.total && t.target.total > 0); // トイレの段差解消スロープは対象外
  assert.deepEqual([at('L29'), at('AB29'), at('AR29')], [`${t.all.total.toLocaleString('en-US')}円`, `${t.target.total.toLocaleString('en-US')}円`, `${(t.all.total - t.target.total).toLocaleString('en-US')}円`]);
  assert.deepEqual([at('M39'), at('AN40'), at('AR40')], ['大分県大分市見本町2-3', '097-111-2222', '']); // 申請者の住所・電話（氏名は自署）
  assert.equal(at('M60'), '見本居宅介護支援事業所');
  assert.equal(at('M61'), '担当者氏名（　見本 花子　）　　連絡先（　097-333-4444　）');
  assert.equal(at('M63'), '太陽シルバーサービス株式会社　大分営業所');
  assert.equal(at('M64'), '担当者氏名（　見本 三郎　）　　連絡先（　097-504-8001　）');
  // 足した丸は元号（昭）だけ（原本の印の丸3つはそのまま）
  assert.equal(ellipses(out, '支給申請兼施工承認申請書').length - ellipses(OITA, '支給申請兼施工承認申請書').length, 1);
  const circles = ellipses(out, '支給申請兼施工承認申請書');
  assert.ok(circles.some(({from}) => from[0] === 29 && from[2] === 38));
  assert.ok(circles.every(({from}) => from[0] < 51)); // 用紙右外の原本の丸は削除済み

  // 連絡先を入れていなければ「（　－　－　）」のすき間のまま
  const noTel = sheets(fillShinsei(OITA, SHINSEI.oita!, shinseiBookValues(otJob({riyu: {...NO_RIYU}}), OT_S))).byName.get('支給申請兼施工承認申請書')!;
  assert.equal(txt(noTel, 'M61'), '担当者氏名（　見本 花子　）　　連絡先（　　　　　－　　　　－　　　　　）');
  // 改修費用見積額は見積書の合計（手で入れた金額があればそれ）
  assert.equal(shinseiCost(j, OT_S), t.all.total);
});

test('大分市：手すりの箇所が5つでも、改修箇所及び規模の欄（1行の高さ）からはみ出さない：折り返して欄に入る大きさにする（ユーザーの指摘「申請書からはみ出ています」2026-11-05）', () => {
  const places = [['玄関', '600'], ['廊下', '2000'], ['浴室', '800'], ['洗面・脱衣室', '900'], ['トイレ', '1200']].map(([n, l], i) => place(n, [mat('木の手すり')], {photo: i + 1, dims: {l}}));
  const out = fillShinsei(OITA, SHINSEI.oita!, shinseiBookValues(otJob({places}), OT_S));
  const {files, byName} = sheets(out);
  const a = byName.get('支給申請兼施工承認申請書')!;
  const text = cellTexts(files)(a, 'O17');
  for (const w of ['①玄関', '②廊下', '③浴室', '④洗面・脱衣室', '⑤トイレ　L=1200mm']) assert.ok(text.includes(w), `${w}：${text}`);
  const lines = text.split('\n');
  assert.ok(lines.length >= 2, text);
  const {fonts, xfs} = styleParts(files);
  const xf = xfs[Number(/\ss="(\d+)"/.exec(cell(a, 'O17'))?.[1] ?? 0)];
  assert.match(xf, /horizontal="left"/);
  assert.match(xf, /vertical="top"/);
  assert.deepEqual(lines.flatMap((line) => line.match(/L=\d+mm/g) ?? []),
    ['L=600mm', 'L=2000mm', 'L=800mm', 'L=900mm', 'L=1200mm']);
  const preview = shinseiPreview(unzipSync(OITA), SHINSEI.oita!, shinseiBookValues(otJob({places}), OT_S));
  const previewCell = preview.find((p) => p.sheet === '支給申請兼施工承認申請書')?.texts.find((t) => t.ref === 'O17');
  assert.equal(previewCell?.align, 'left');
  assert.equal(previewCell?.valign, 'top');
  assert.equal(previewCell?.explicitLines, true);
  assert.equal(previewCell?.runs.map((run) => run.text).join(''), text);
  assert.match(xf, /wrapText="1"/); // 行を分けて見せる（前は折り返さない＋縮小で、1行にとても小さく、または欄の外へ）
  assert.doesNotMatch(xf, /shrinkToFit="1"/);
  const size = Number(/<sz val="([\d.]+)"/.exec(fonts[Number(/fontId="(\d+)"/.exec(xf)?.[1] ?? 0)])?.[1]);
  // 欄の高さ（17・18行の結合）に行の数ぶん入る大きさ
  const rowHt = (r: number) => Number(new RegExp(`<row r="${r}"[^>]*\\sht="([\\d.]+)"`).exec(a)?.[1] ?? 13.5);
  const box = rowHt(17) + (/<mergeCell ref="O17:[A-Z]+18"/.test(a) ? rowHt(18) : 0);
  assert.ok(size * 1.25 * lines.length <= box + 0.5, `${size}pt × ${lines.length}行 > ${box}pt`);
});

test('大分市：委任状（生年月日・住所、受任者は会社・所長と住所、工事業者と住宅改修の申請を丸。氏名は自署）と理由書（表）（理由書のタブの項目も）', () => {
  const out = fillShinsei(OITA, SHINSEI.oita!, shinseiBookValues(otJob(), OT_S));
  const {files, byName} = sheets(out);
  const text = cellTexts(files);
  const p = byName.get('委任状')!;
  assert.equal(txt(p, 'C4'), ''); // 被保険者の氏名は自署
  assert.match(txt(p, 'C5'), /昭和　 15年　 3月　 15日$/); // 年・月・日の前は全角＋半角（2けたの月・日でも欄に入る）
  assert.deepEqual([txt(p, 'C6'), txt(p, 'C22'), txt(p, 'C23')], ['大分県大分市見本町2-3', '太陽シルバーサービス株式会社　大分営業所　所長　山下 厚', '〒870-0953　大分県大分市下郡東1-4-35']);
  assert.equal(txt(p, 'H2'), ''); // 日付は書かない
  assert.equal(ellipses(out, '委任状').length - ellipses(OITA, '委任状').length, 3); // 元号（昭和）・住宅改修費支給申請兼施工承認（変更）申請・工事業者
  const r = byName.get('理由書（表）')!;
  const at = (ref: string) => text(r, ref);
  assert.equal(at('B3'), '□償還　■受領委任');
  assert.deepEqual([at('L4'), at('W4'), at('H5'), at('H6'), at('U8')], ['令和8年10月20日', '令和8年10月25日', '見本居宅介護支援事業所', '見本 花子', 'Tel　097-333-4444']);
  assert.deepEqual([at('L10'), at('R10')], ['■', '□']); // 資格を入れていなければ介護支援専門員
  assert.deepEqual([at('H12'), at('H13'), at('W12'), at('W13'), at('Z15')], ['ヤマダ タロウ', '山田 太郎', '要介護（　２　） ・  要支援（　　）', 'R8・4・1～R10・3・31', '15年3月15日']);
  assert.equal(digitsOf(r, ['H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q'].map((c) => `${c}15`)), '0000366989');
  assert.deepEqual([at('H16'), at('Y16'), at('H18')], ['　大分市見本町2-3', '山田 太郎', '本人']);
  assert.deepEqual([at('J19'), at('P19'), at('V19')], ['■', '□', '□']); // 持ち家
  // 福祉用具：手すり（改修前・改修後）・スロープ（改修後）・腰掛便座（改修前）・その他（改修後）
  assert.deepEqual([at('H30'), at('I30'), at('R26'), at('S26'), at('AB26'), at('AC26'), at('H26')], ['■', '■', '□', '■', '■', '□', '□']);
  assert.deepEqual([at('T30'), at('AB30'), at('AC30')], ['●その他（見本の用具）', '□', '■']);
  // 利用者の身体状況（4行）：欄の幅ずつに分ける。つなぐと元の文
  const body = [32, 33, 34, 35].map((n) => at(`B${n}`));
  assert.ok(body[0] && body[1], body.join('|'));
  assert.equal(body.join(''), '見本の文。'.repeat(14));
  assert.deepEqual([at('B37'), at('B42')], ['見本の介護状況。', '見本の願い。']);
  assert.equal(ellipses(out, '理由書（表）').length - ellipses(OITA, '理由書（表）').length, 2); // 元号（Ｓ）・過去の住宅改修費支給申請（無）
  // 資格を入れたら「その他（　）」に書いて■。住宅が借家なら民営借家
  const o = sheets(fillShinsei(OITA, SHINSEI.oita!, shinseiBookValues(otJob({riyu: {...NO_RIYU, qualification: '見本の資格', housing: '借家'}}), OT_S)));
  const other = o.byName.get('理由書（表）')!;
  const ot = (ref: string) => cellTexts(o.files)(other, ref);
  assert.deepEqual([ot('L10'), ot('R10'), ot('S10'), ot('V19'), ot('J19')], ['□', '■', 'その他（見本の資格）', '■', '□']);
  // 理由書（裏）は原本のまま（介護支援専門員が書く）
  assert.match(text(byName.get('理由書（裏）')!, 'B5'), /改善しようとしている生活動作/);
});

test('大分市の原本：申請書・委任状・理由書（表・裏）・写真の用紙8枚。書く欄は空・受領委任に■', () => {
  const {files, byName} = sheets(OITA);
  const text = cellTexts(files);
  assert.deepEqual([...byName.keys()].slice(0, 4), ['支給申請兼施工承認申請書', '委任状', '理由書（表）', '理由書（裏）']);
  assert.equal(byName.size, 12);
  const a = byName.get('支給申請兼施工承認申請書')!;
  for (const ref of ['L3', 'L4', 'L11', 'AO11', 'AR11', 'L13', 'AN13', 'M39', 'AN40', 'AR40', 'M60', 'M63']) assert.equal(text(a, ref), '', ref);
  assert.match(text(a, 'AN2'), /■受領委任/);
  for (const ref of ['C4', 'C6', 'C22', 'C23']) assert.equal(text(byName.get('委任状')!, ref), '', ref);
  assert.equal(text(byName.get('理由書（表）')!, 'H16'), '　大分市');
  assert.equal(text(byName.get('理由書（表）')!, 'B3'), '□償還　■受領委任');
  // 全角の空白で折り返しの位置を作っていた見出しは改行で区切る（Excel 以外の字体で崩れて、はみ出していた）
  assert.equal(text(a, 'Z7'), '要介護状態\n区分等');
  assert.equal(text(a, 'K46'), '銀行\u3000・\u3000金庫\n組合\u3000・\u3000農協');
  const back = byName.get('理由書（裏）')!;
  assert.equal(text(back, 'N5'), '④改修項目\n（改修箇所）');
  assert.equal(text(back, 'B31').split('\n')[4], '□出入り口の出入（扉の開閉を含む）');
  assert.ok(text(back, 'N9').split('\n').every((l) => !/\u3000{2,}(?![\u3000）])/.test(l.replace(/（\u3000+）/g, ''))), text(back, 'N9'));
  assert.equal(areaInsurerNo('oita', '大分県大分市見本町2-3'), '442012');
  assert.deepEqual(kindNamesOf({insurer: 'oita'}), ['手すりの取付け', '段差の解消', '床材の変更', '引き戸等への扉の取替え', '洋式便器等への便器の取替え', '付帯工事']);
  assert.equal(cityRest('大分県大分市見本町2-3', 'oita'), '見本町2-3');
});

test('文を欄の幅で行に分ける（理由書（表）の身体状況など）：全角で数え、「、。」は行の頭にしない・改行はそのまま', () => {
  assert.deepEqual(flowLines('あいうえおかきくけこ', 4), ['あいうえ', 'おかきく', 'けこ']);
  assert.deepEqual(flowLines('あいう。えお', 3), ['あいう。', 'えお']);
  assert.deepEqual(flowLines('あい\nうえ', 10), ['あい', 'うえ']);
  assert.deepEqual(flowLines('ab12', 1.2), ['ab', '12']); // 半角は 0.55 字
});

test('長さの書き方：1本ずつ mm を付ける「L=400mm×600mm」・「600×2」は 600mm を2本・欄に見せる形（ユーザーの答え「変えます」2026-11-04）', () => {
  const place = (l: string, plateLength?: string) => ({kind: 1, rows: [], dims: {l}, ...(plateLength ? {plateLength} : {})}) as unknown as Place;
  assert.equal(workText(place('400×600')), '手すりの取り付け　L=400mm×600mm');
  assert.equal(workText(place('400mm×600mm')), '手すりの取り付け　L=400mm×600mm'); // 欄に mm 付きで入っていても同じ
  assert.equal(workText(place('600×2')), '手すりの取り付け　L=600mm×600mm'); // 前は「L=600mm×2mm」
  assert.equal(workText(place('600mm×2本')), '手すりの取り付け　L=600mm×600mm'); // 前は「L=600mm×2本mm」（見積書は前から 600mm を2本と読んでいた）
  assert.equal(workText(place('600+1800')), '手すりの取り付け　L=600mm×1800mm'); // 見積書と同じく「+」も区切り
  assert.equal(workText(place('60cm')), '手すりの取り付け　L=600mm');
  assert.equal(workText(place('600', '800×800')), '手すりの取り付け　L=600mm'); // ベースプレートは申請書に書かない（2026-11-05）
  assert.equal(lengthsShown('400×600'), '400mm×600mm');
  assert.equal(lengthsShown('600×1800×900'), '600mm×1800mm×900mm');
  assert.equal(lengthsShown('600'), '600'); // 1本は欄の右の「mm」
  assert.equal(lengthsShown(''), '');
  assert.equal(lengthsShown('約600×800'), '約600×800'); // 数でない字は打ったまま
});

test('印刷の画面のページの名前（1枚目・2枚目ではなく、申請書・委任状・写真① など。8つの保険者の原本のシートの名前）', () => {
  // ユーザーの指示「ただ1枚目、2枚目と記載するのではなく、申請書、委任状、写真①　写真②のようにわかりやすくする」2026-11-04
  const pg = (sheet: string, kind: PvPage['kind'] = 'form', photo = 0, slots: number[] = []): PvPage => ({sheet, kind, photo, photoSlots: slots.map((n) => ({photo: n})) as PvPage['photoSlots']}) as PvPage;
  assert.deepEqual(printLabels([pg('事前申請書'), pg('委任状'), pg('平面図  (2)', 'plan'), pg('1 ', 'photo', 1, [1, 1]), pg('1  (3)', 'photo', 2, [2, 2])]), ['事前申請書', '委任状', '平面図', '写真①', '写真②']);
  assert.deepEqual(printLabels([pg('住改・受領委任払'), pg('委任状'), pg('住改・写真 ①', 'photo', 1)]), ['申請書', '委任状', '写真①']);
  assert.deepEqual(printLabels([pg('住宅改修承認届出書'), pg('住宅改修費支給申請書(受領委任払用)'), pg('住宅改修内訳明細書')]), ['承認届出書', '支給申請書', '内訳明細書']);
  assert.deepEqual(printLabels([pg('様式第2号（住宅改修承認申請書）'), pg('様式第7号（住宅改修費支給申請書（受領委任払用）'), pg('様式第2号別紙（住宅改修内訳明細書）')]), ['承認申請書', '支給申請書', '内訳明細書']);
  assert.deepEqual(printLabels([pg('様式第21号'), pg('完了届出書（受領委任用)'), pg('写真貼付台紙（事前）', 'photo', 1, [1, 2]), pg('写真貼付台紙（完了）', 'photo', 1, [1, 2])]), ['支給申請書', '完了届出書', '写真①②（事前）', '写真①②（完了）']);
  assert.deepEqual(printLabels([pg('事前届出書'), pg('事前届出書（通知用）'), pg('支給申請書'), pg('内容報告書（写真）', 'photo', 1), pg('完了報告書（写真）', 'photo', 1, [1, 2]), pg('内容報告書（写真） (2)', 'photo', 2)]), [
    '事前届出書',
    '事前届出書（通知用）',
    '支給申請書',
    '写真①（内容報告書）',
    '写真①②（完了報告書）',
    '写真②（内容報告書）',
  ]);
  assert.deepEqual(printLabels([pg('事前承認願書'), pg('承諾書'), pg('内訳書'), pg('支給申請書'), pg('請求書'), pg('事前写真①', 'photo', 1), pg('支給写真①', 'photo', 1)]), ['事前承認願書', '承諾書', '内訳書', '支給申請書', '請求書', '写真①（事前）', '写真①（支給）']);
  assert.deepEqual(printLabels([pg('事前承認申請書'), pg('住宅改修理由書（1ページ）'), pg('住宅改修理由書（2ページ）')]), ['事前承認申請書', '理由書（1ページ）', '理由書（2ページ）']);
  assert.deepEqual(printLabels([pg('支給申請兼施工承認申請書'), pg('委任状'), pg('理由書（表）'), pg('理由書（裏）'), pg('住改・写真 ①', 'photo', 1)]), ['申請書', '委任状', '理由書（表）', '理由書（裏）', '写真①']);
  // 久留米市：受領委任払用と提出用の2つの委任状は名前で分ける（「委任状（1）（2）」にしない）・確約書はシートの名前のまま
  assert.deepEqual(printLabels([pg('支給申請書'), pg('委任状（受領委任払用）'), pg('請求書'), pg('委任状（提出用）'), pg('完成後の状態を確認できる書類①', 'photo', 1), pg('承諾書（賃貸用）'), pg('確約書')]), ['支給申請書', '委任状', '請求書', '委任状（提出用）', '写真①', '承諾書', '確約書']);
  // 同じ名前が2つ（同じ写真番号の用紙が2枚など）は（1）（2）
  assert.deepEqual(printLabels([pg('写真', 'photo', 1), pg('写真 (2)', 'photo', 1)]), ['写真①（1）', '写真①（2）']);
});

test('事業所番号・受領委任契約番号のマス：申請書の営業所の番号（田川市・田川郡は田川営業所の 4071901971・受領委任契約番号は空。原本は行橋営業所の番号のまま。ユーザーの指示 2026-11-05）', () => {
  const box = (bytes: Uint8Array, name: string, start: string, row: number) => {
    const sh = sheets(bytes).byName.get(name)!;
    const at = (c: string) => cell(sh, `${c}${row}`).match(/<v>(\d)<\/v>|<t[^>]*>(\d)<\/t>/)?.slice(1).find(Boolean) ?? '';
    const n0 = [...start].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
    const col = (n: number): string => (n > 26 ? col(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26));
    return Array.from({length: 10}, (_, i) => at(col(n0 + i))).join('');
  };
  const A = '様式第2号（住宅改修承認申請書）';
  const B = '様式第7号（住宅改修費支給申請書（受領委任払用）';
  const yk = {...RATES, ...settingsForOffice(defaultSettings(), '行橋営業所')};
  assert.equal(OFFICES.find((o) => o.name === '田川営業所')?.jigyoshoNo, '4071901971');
  // 田川市のお客様：田川営業所の番号。受領委任契約番号は分からないので空のマス（ユーザーの答え「今はわからないので空白にしてください」2026-11-05。
  // 前は原本の行橋営業所の 2012 のままだった）
  const tagawa = fillShinsei(KOUIKI, SHINSEI.kouiki!, shinseiValues(job({insurer: 'kouiki', address: '福岡県田川市見本1-1'}), yk));
  assert.equal(box(tagawa, A, 'X', 21), '4071901971');
  assert.equal(box(tagawa, B, 'T', 32), '4071901971');
  assert.equal(box(tagawa, A, 'AD', 20).slice(0, 4), '');
  assert.equal(box(tagawa, B, 'Z', 31).slice(0, 4), '');
  // 築上町のお客様（行橋営業所のまま）：行橋営業所の番号・受領委任契約番号 2012
  const chikujo = fillShinsei(KOUIKI, SHINSEI.kouiki!, shinseiValues(job({insurer: 'kouiki', address: '福岡県築上郡築上町椎田1-1'}), yk));
  assert.equal(box(chikujo, A, 'X', 21), '4072601802');
  assert.equal(box(chikujo, B, 'T', 32), '4072601802');
  assert.equal(box(chikujo, A, 'AD', 20).slice(0, 4), '2012');
  assert.equal(box(chikujo, B, 'Z', 31).slice(0, 4), '2012');
  assert.equal(OFFICES.find((o) => o.name === '田川営業所')?.juryoNo, undefined);
  // 飯塚営業所で開いた広域連合（嘉麻市など。営業所は設定のまま）：飯塚営業所の番号
  const iz = {...RATES, ...settingsForOffice(defaultSettings(), '飯塚営業所')};
  assert.equal(box(fillShinsei(KOUIKI, SHINSEI.kouiki!, shinseiValues(job({insurer: 'kouiki', address: '福岡県嘉麻市見本1'}), iz)), A, 'X', 21), '4071804183');
  // 一覧にない営業所の名前：ほかの営業所の番号を書かない（空のマス）
  assert.equal(box(fillShinsei(KOUIKI, SHINSEI.kouiki!, shinseiValues(job({insurer: 'kouiki', address: '福岡県嘉麻市見本1'}), {...yk, officeName: '見本営業所'})), A, 'X', 21), '');
  // 行橋市の受領委任払の申請書（事業者番号 Z4:AI4）
  const ykh = fillShinsei(TEMPLATES.yukuhashi, SHINSEI.yukuhashi!, shinseiValues(job({insurer: 'yukuhashi', address: '福岡県行橋市見本1'}), yk));
  assert.equal(box(ykh, '住改・受領委任払', 'Z', 4), '4072601802');
});

// 2026-11-08 のデバッグで見つけて直したこと（値は架空）
test('申請書の改修費用を手で入れたら、支給予定金額・委任状の保険給付額もその金額から（限度額20万円まで。苅田町・行橋市は見積書の対象外の分を引く）', () => {
  const S2 = settingsForOffice(defaultSettings(), '行橋営業所');
  const j = (insurer: string, cost: number | null) =>
    ({id: 'j', month: '2026-10', customer: '見本 花子', suffix: '様邸', staff: '', date: '', address: '', note: '', insuredNo: '0000000001', insurer, form: 'yukuhashi', overhead: null, overheadTarget: null, shikiri: true, places: [], shinsei: {...NO_SHINSEI, burden: '1', cost}, createdAt: 1, updatedAt: 1}) as never;
  assert.deepEqual([shinseiCare(j('kitakyushu', 150000), S2).covered, shinseiCare(j('kitakyushu', 150000), S2).benefit], [150000, 135000]); // 前は見積書がないので 0
  assert.equal(shinseiCare(j('iizuka', 250000), S2).benefit, 180000);
  assert.equal(shinseiCare(j('kitakyushu', null), S2).benefit, 0); // 入れていなければ見積書から（見積書もなければ 0）
  assert.equal(shinseiValues(j('kitakyushu', 150000), S2).texts.benefitYen, '135,000');
});

// ユーザーの指示「施工業者名は、太陽シルバーサービス株　行橋、小倉南、小倉、八幡東、八幡西にする。それぞれリストから選択、追加もできる。
// 事業者番号もわかっていると思うので入力」2026-11-11
test('施工業者：選んだ営業所を申請書の施工者の欄と事業者番号のマスに書く（北九州市の事前届出書・支給申請書）。選ばなければ区の営業所', () => {
  const S = settingsForOffice(defaultSettings(), '行橋営業所');
  const read = (j: Job) => sheets(fillShinsei(KITAKYUSHU, SHINSEI.kitakyushu!, shinseiValues(j, S))).byName;
  const c = KK_CELLS.todoke;
  // 数字のマスは数（<v>）で書く
  const digit = (xml: string, r: string) => cell(xml, r).match(/<v>(\d)<\/v>|<t[^>]*>(\d)<\/t>/)?.slice(1).find(Boolean) ?? '';
  const biz = (xml: string, k: {biz0: string; biz1: string; biz2: string; biz3: string; biz4: string; biz5: string; biz6: string; biz7: string; biz8: string; biz9: string} = c) =>
    [k.biz0, k.biz1, k.biz2, k.biz3, k.biz4, k.biz5, k.biz6, k.biz7, k.biz8, k.biz9].map((r) => digit(xml, r)).join('');
  // 選んでいない：小倉北区のお客様は小倉営業所（2026-11-05 の決まりのまま）
  const auto = read(kkJob());
  assert.equal(txt(auto.get('事前届出書')!, c.builder), '太陽シルバーサービス株式会社　小倉営業所');
  assert.equal(biz(auto.get('事前届出書')!), '4070403227');
  assert.equal(biz(auto.get('事前届出書（通知用）')!, KK_CELLS.notice), '4070403227');
  // 行橋営業所を選ぶ：名称・所長・事業者番号・支給申請書の上の事業者番号の欄も行橋営業所
  const yk = read(kkJob({shinsei: {...kkJob().shinsei!, builderOffice: '行橋営業所'}}));
  const t = yk.get('事前届出書')!;
  assert.equal(txt(t, c.builder), '太陽シルバーサービス株式会社　行橋営業所');
  assert.equal(txt(t, c.builderRep), `所長　${OFFICES.find((o) => o.name === '行橋営業所')!.manager}`);
  assert.equal(biz(t), '4072601802');
  assert.equal(txt(yk.get('支給申請書')!, KK_CELLS.shikyu.biz), '4072601802');
  // 八幡西営業所
  const yw = read(kkJob({shinsei: {...kkJob().shinsei!, builderOffice: '八幡西営業所'}}));
  assert.equal(biz(yw.get('事前届出書')!), '4070704269');
});

test('施工業者：足した営業所（会社名・事業者番号も）を書く。選べる一覧は 行橋・小倉南・小倉・八幡東・八幡西 と区の営業所・足した営業所', async () => {
  const {builderChoices} = await import('../../src/sasaoka/shinseiOffice.ts');
  assert.deepEqual(builderChoices('小倉営業所'), ['行橋営業所', '小倉南営業所', '小倉営業所', '八幡東営業所', '八幡西営業所']);
  assert.deepEqual(builderChoices('大分営業所', [{name: '見本営業所', jigyoshoNo: '', postal: '', address: '', tel: '', manager: ''}]), ['行橋営業所', '小倉南営業所', '小倉営業所', '八幡東営業所', '八幡西営業所', '大分営業所', '見本営業所']);
  const added = {name: '見本営業所', company: '見本建設株式会社', jigyoshoNo: '0000000001', postal: '800-0000', address: '福岡県北九州市見本区1-1', tel: '093-000-1111', manager: '見本 四郎'};
  // 設定に残る（読み直しても消えない。同じ名前は1つ・名前のないものは捨てる・番号は数字だけ）
  const S = cleanSettings({...settingsForOffice(defaultSettings(), '行橋営業所'), builders: [added, {...added, manager: '二つ目'}, {name: ' '}, {...added, name: '見本2営業所', jigyoshoNo: '０００-1'}]});
  assert.deepEqual(S.builders?.map((b) => [b.name, b.jigyoshoNo, b.manager]), [['見本営業所', '0000000001', '見本 四郎'], ['見本2営業所', '0001', '見本 四郎']]);
  const j = kkJob({shinsei: {...kkJob().shinsei!, builderOffice: '見本営業所'}});
  const t = sheets(fillShinsei(KITAKYUSHU, SHINSEI.kitakyushu!, shinseiValues(j, S))).byName.get('事前届出書')!;
  const c = KK_CELLS.todoke;
  assert.equal(txt(t, c.builder), '見本建設株式会社　見本営業所');
  assert.equal(txt(t, c.builderAddress), '〒800-0000　福岡県北九州市見本区1-1');
  assert.equal([c.biz0, c.biz1, c.biz2, c.biz3, c.biz4, c.biz5, c.biz6, c.biz7, c.biz8, c.biz9].map((r) => cell(t, r).match(/<v>(\d)<\/v>|<t[^>]*>(\d)<\/t>/)?.slice(1).find(Boolean) ?? '').join(''), '0000000001');
  // 選んだ施工業者は読み直しても残る（空は持たない）
  const {cleanJobs} = await import('../../src/sasaoka/storage.ts');
  assert.equal(cleanJobs([j])[0].shinsei?.builderOffice, '見本営業所');
  assert.equal('builderOffice' in (cleanJobs([kkJob({shinsei: {...kkJob().shinsei!, builderOffice: ''}})])[0].shinsei ?? {}), false);
});

test('施工業者：工事見積書の右上の施工業者名も、選んだ営業所（選んでいなければ設定の営業所のまま）', async () => {
  const {issuerLines} = await import('../../src/sasaoka/print/formLayout.ts');
  const S = settingsForOffice(defaultSettings(), '行橋営業所');
  assert.match(issuerLines(job({insurer: 'kitakyushu'}), S)[1], /施工業者名　太陽シルバーサービス\(株\)行橋営業所/);
  const picked = issuerLines(job({insurer: 'kitakyushu', shinsei: {...NO_SHINSEI, builderOffice: '小倉南営業所'}}), S);
  assert.match(picked[1], /施工業者名　太陽シルバーサービス\(株\)小倉南営業所/);
  const o = OFFICES.find((x) => x.name === '小倉南営業所')!;
  assert.equal(picked[0], `住　　　所　${o.address}`);
  assert.match(picked[2], new RegExp(`小倉南営業所所長　${o.manager}`));
});

test('大分市の工事見積書とExcelは営業所マスタの大分営業所で固定する', async () => {
  const {issuerLines} = await import('../../src/sasaoka/print/formLayout.ts');
  const {readXlsx} = await import('../../src/sasaoka/xlsx.ts');
  const s = {...settingsForOffice(defaultSettings(), '行橋営業所'), person: '行橋の担当者'};
  const j = job({
    insurer: 'oita', staff: '久保 匠史', customer: '見本 花子', address: '大分市中央町1-1',
    shinsei: {...NO_SHINSEI, builderOffice: '小倉南営業所'},
  });
  const lines = issuerLines(j, s);
  assert.deepEqual(lines, [
    '住　　　所　大分県大分市下郡東1-4-35',
    '施工業者名　太陽シルバーサービス(株)大分営業所',
    '代表者名　大分営業所所長　山下 厚',
    '電話番号　097-504-8001',
  ]);
  const values = readXlsx(estimateXlsx(j, s, '2026-11-25').bytes).flatMap((sheet) => sheet.rows.flat());
  assert.ok(values.includes(lines.join('\n')));
  assert.ok(values.some((value) => value.includes(j.customer)));
  assert.ok(values.some((value) => value.includes(j.address)));
});

test('大分市の施工業者担当欄は登録された担当者の携帯番号を再利用する', () => {
  const settings = {...OT_S, applicationStaff: '見本 三郎', applicationMobile: '09012345678'};
  const contact = (staff: string) => {
    const j = otJob({staff});
    const book = fillShinsei(OITA, SHINSEI.oita!, shinseiBookValues(j, settings));
    return txt(sheets(book).byName.get('支給申請兼施工承認申請書')!, 'M64');
  };
  assert.match(contact('見本　 三郎'), /090-1234-5678/);
  assert.equal(contact(''), '担当者氏名（　見本 三郎　）　　連絡先（　090-1234-5678　）');
  assert.equal(contact('別の 担当'), '担当者氏名（　別の 担当　）　　連絡先（　097-504-8001　）');
});

test('北九州市の振込欄に施工業者の営業所に登録した口座だけを反映する', () => {
  const j = kkJob();
  const account = {institution: '見本銀行', branch: '見本支店', type: '普通', number: '0123456', holder: '見本法人', kana: 'ミホンホウジン', bankCode: '0010', branchCode: '010'};
  const s = {...KK_S, applicationAccounts: {'小倉営業所': account, '大分営業所': {...account, number: '7654321'}}};
  const out = sheets(fillShinsei(KITAKYUSHU, SHINSEI.kitakyushu!, shinseiBookValues(j, s)));
  const at = (ref: string) => cellTexts(out.files)(out.byName.get('支給申請書')!, ref);
  assert.deepEqual([at('AC81'), at('BM81'), at('BE94')], ['見本銀行', '見本支店', 'ミホンホウジン']);
  assert.equal(['CJ81', 'CQ81', 'CT81', 'CX81', 'DC81', 'DJ81', 'DN81'].map(at).join(''), '0123456');
  assert.equal(['AC92', 'AP92', 'AW92', 'BB92'].map(at).join(''), '0010');
  const other = sheets(fillShinsei(OITA, SHINSEI.oita!, shinseiBookValues(otJob(), {...OT_S, applicationAccounts: {'小倉営業所': account}})));
  assert.equal(cellTexts(other.files)(other.byName.get('支給申請兼施工承認申請書')!, 'AL46'), '');
});

test('広域連合の償還払いの口座欄には施工業者の振込先を転記しない', async () => {
  const {applicationBankCells} = await import('../../src/sasaoka/applicationBank.ts');
  const account = {institution: '見本銀行', branch: '見本支店', type: '普通', number: '0123456', holder: '見本法人', kana: 'ミホンホウジン'};
  assert.equal(applicationBankCells('kouiki', '住宅改修費支給申請書（償還払い用）', account).values.size, 0);
  assert.equal(applicationBankCells('kouiki', '様式第7号（住宅改修費支給申請書（受領委任払用）', account).values.get('O45'), 'ミホンホウジン');
});

test('行橋担当の保険者・広域連合の4市町では別営業所を指定しても行橋になる', async () => {
  const {fixedApplicationOffice} = await import('../../src/sasaoka/shinseiOffice.ts');
  const cases: [Insurer, string][] = [['kanda', ''], ['yukuhashi', ''], ['miyako', ''], ...['402149', '406470', '406421', '406462'].map((no): ['kouiki', string] => ['kouiki', no])];
  for (const [insurer, insurerNo] of cases) {
    const j = job({insurer, shinsei: {...NO_SHINSEI, insurerNo, builderOffice: '小倉南営業所'}});
    assert.equal(fixedApplicationOffice(j), '行橋営業所');
    assert.equal(shinseiBookValues(j, settingsForOffice(defaultSettings(), '大分営業所')).office?.name, '行橋営業所');
  }
});

test('苅田町・行橋市・みやこ町は共通情報（振込先・担当者の携帯番号）を使わないので、申請書のタブに登録欄を出さない。ほかの保険者は出す', async () => {
  const {applicationNeedsAccount, applicationSetupUsed} = await import('../../src/sasaoka/applicationBank.ts');
  const hidden: Insurer[] = ['kanda', 'yukuhashi', 'miyako'];
  const shown: Insurer[] = ['kouiki', 'fukuoka', 'kitakyushu', 'kurume', 'iizuka', 'oita'];
  for (const insurer of hidden) {
    assert.equal(applicationSetupUsed(insurer), false, insurer);
    assert.equal(applicationNeedsAccount(insurer), false, insurer); // 様式に振込先の欄がない
  }
  for (const insurer of shown) assert.equal(applicationSetupUsed(insurer), true, insurer);
  assert.equal(applicationSetupUsed(''), true); // 保険者をまだ選んでいない
});

test('平面図のシートは A4 いっぱいに印刷する：印刷の範囲＝A1〜表題・平面図・工事内容の欄、紙の大きさなら1ページに合わせる・小さければ大きな倍率・左右まん中', () => {
  const temps: [string, Uint8Array][] = [['yukuhashi', YUKUHASHI], ['kanda', KANDA], ['miyako', MIYAKO], ['kouiki', KOUIKI]];
  for (const [key, tpl] of temps) {
    const form = SHINSEI[key as keyof typeof SHINSEI]!;
    const sh = form.sheets.find((x) => x.plan)!;
    const out = sheets(fillShinsei(tpl, form, shinseiValues(job({insurer: key as never, places: [place('浴室', [mat('I型手すり')], {dims: {l: '700'}})]}), RATES)));
    const wb = strFromU8(out.files['xl/workbook.xml']);
    const index = [...wb.matchAll(/<sheet\b[^>]*name="([^"]*)"/g)].findIndex((m) => m[1] === sh.sheet);
    const area = new RegExp(`<definedName name="_xlnm\\.Print_Area" localSheetId="${index}">([^<]*)<`).exec(wb)?.[1] ?? '';
    assert.match(area, /!\$A\$1:\$[A-Z]+\$\d+$/, `${key} 印刷の範囲 ${area}`);
    const xml = out.byName.get(sh.sheet)!;
    const fitted = /fitToPage="1"/.test(xml);
    const scale = fitted ? 100 : Number(/<pageSetup\b[^>]*\sscale="(\d+)"/.exec(xml)?.[1]);
    // 印刷の範囲の大きさ × 倍率が、余白の内側にちょうど入る（幅か高さのどちらかがほぼいっぱい）
    const [, c2, r2] = /\$([A-Z]+)\$(\d+)$/.exec(area)!;
    const lay = sheetLayout(xml);
    let w = 0;
    for (let c = 1; c <= [...c2].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0); c++) w += lay.colW(c);
    let h = 0;
    for (let r = 1; r <= Number(r2); r++) h += lay.rowH(r);
    const mg = /<pageMargins\b[^>]*>/.exec(xml)![0];
    const at = (k: string) => Number(new RegExp(`${k}="([\\d.]+)"`).exec(mg)![1]);
    const availW = (210 / 25.4 - at('left') - at('right')) * 96;
    const availH = (297 / 25.4 - at('top') - at('bottom')) * 96;
    const fill = Math.max((w * scale) / 100 / availW, (h * scale) / 100 / availH);
    // ほぼ紙の大きさ（1ページに合わせる）か、紙に入る大きな倍率（0.9〜1）
    assert.ok(fitted ? fill > 0.9 && fill < 1.06 : fill <= 1 && fill > 0.9, `${key} 紙の ${Math.round(fill * 100)}%（倍率 ${scale}%・合わせる ${fitted}）`);
    assert.match(xml, /<printOptions horizontalCentered="1"\/>|<printOptions\b/, key);
  }
});

test('原本の字の大きさのまま：福岡市の完了届出書の月・日（幅 2.63 の欄の「11」）は 11pt のまま（ユーザーの指示「文字の大きさの変更などは行わないようにする」2026-12-08）', () => {
  const out = fillShinsei(FUKUOKA, SHINSEI.fukuoka!, shinseiValues(fukuokaJob({shinsei: {...fukuokaJob().shinsei!, start: '2026-11-12', end: '2026-11-28'}}), FUKUOKA_S));
  const {files, byName} = sheets(out);
  const b = byName.get('完了届出書（受領委任用)')!;
  assert.deepEqual(['V16', 'X16', 'V17', 'X17'].map((r) => txt(b, r)), ['11', '12', '11', '28']);
  // 原本も 11pt（Excel の数字の幅なら2けたが入る。前は 0.6字で数えて 10pt にしていた）
  for (const r of ['V16', 'X16', 'V17', 'X17']) assert.equal(fontOf(files, b, r).size, 11, r);
});

test('原本の字の大きさのまま：大分市の写真の用紙の改修場所（となりの空いた欄へはみ出して入る長さ）は原本の 11pt のまま。印刷の範囲の外へははみ出さない（理由書（表）の連絡先）', () => {
  const name = '浴室（洗い場・浴槽まわり・出入口）';
  const base = otJob();
  const j = otJob({places: [place(name, [mat('木の手すり')], {photo: 1}), ...base.places.slice(1)], riyu: {...base.riyu!, tel: '0930-00-0000(携帯 090-0000-0000)'}});
  const out = fillShinsei(OITA, SHINSEI.oita!, shinseiBookValues(j, OT_S));
  const {files, byName} = sheets(out);
  const ph = byName.get('住改・写真 ①')!;
  assert.match(stxt(files, ph, 'E4') || txt(ph, 'E4'), new RegExp(name.replace(/[（）]/g, '.')));
  // 前は、はみ出して入る欄も小さくしていた（11pt → 9.5pt）
  assert.equal(fontOf(files, ph, 'E4').size, 11);
  // 理由書（表）は使っている範囲（dimension）が IW 列まで・印刷の範囲は AC 列まで。前は IW 列まではみ出せると数えて縮めず、印刷で右が切れた
  const r = byName.get('理由書（表）')!;
  assert.equal(cellTexts(files)(r, 'U8'), 'Tel　0930-00-0000(携帯 090-0000-0000)');
  assert.ok(fontOf(files, r, 'U8').size < 11, String(fontOf(files, r, 'U8').size));
  // 短い番号は原本の大きさのまま
  const short = sheets(fillShinsei(OITA, SHINSEI.oita!, shinseiBookValues(otJob(), OT_S)));
  assert.equal(fontOf(short.files, short.byName.get('理由書（表）')!, 'U8').size, 11);
});
