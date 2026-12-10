// 申請書・見積書・理由書（Excel）の取り込み（importDocs.ts）：このアプリで書いた書類を読み戻すと同じ名前・箇所・金額になること、
// 名字が同じ書類を1つの様邸にまとめること（合算）、売上見込み・受注残に金額が入ること。どれも架空の方（見本 花子 など）
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {zipSync, strToU8, strFromU8, unzipSync} from 'fflate';
import {estimateTotals, rowAmount} from '../../src/sasaoka/calc.ts';
import {DEFAULT_LABOR, defaultSettings} from '../../src/sasaoka/defaults.ts';
import {NO_SHINSEI, offEstimate, photoNumbers} from '../../src/sasaoka/estimateForms.ts';
import {estimateXlsx} from '../../src/sasaoka/estimateXlsx.ts';
import {applyImport, cleanName, dateOf, importIntoJob, placeFromShinsei, planImport, readDoc, readEstimateToImport, replaceEstimate, replaceRiyu, surnameOf} from '../../src/sasaoka/importDocs.ts';
import type {ReadDoc} from '../../src/sasaoka/importDocs.ts';
import {NO_RIYU, RIYU_MAP, riyuValues} from '../../src/sasaoka/riyu.ts';
import {importedEstimate, salesCostOf, uriageCostOf, withJobCost} from '../../src/sasaoka/jobCost.ts';
import {laborRow, manualRow, newPlace} from '../../src/sasaoka/rows.ts';
import {jutakuSales, jutakuSalesSummary, planRows} from '../../src/sasaoka/salesPlan.ts';
import {fillShinsei, SHINSEI, shinseiValues, shinseiWorks} from '../../src/sasaoka/shinsei.ts';
import {cleanJobs} from '../../src/sasaoka/storage.ts';
import type {Insurer, Job, Place} from '../../src/sasaoka/types.ts';

import {writeXlsx} from '../../src/sasaoka/xlsxWrite.ts';

const S = defaultSettings();
const tmpl = (name: string) => new Uint8Array(readFileSync(new URL(`../../src/sasaoka/shinsei/${name}.xltx`, import.meta.url)));
const labor = (name: string, qty: number) => laborRow(DEFAULT_LABOR.find((l) => l.name === name) ?? DEFAULT_LABOR[0], qty);

/** 架空の様邸：玄関（切って使う手すり 600mm・ブラケット・同上施工費）、トイレ（L型手すり・施工費・エンドキャップ） */
function sample(extra: Partial<Job> = {}): Job {
  const handrail = manualRow('material', {name: '木の手すり 35φ 4m', maker: '見本', code: 'M-TS35', unit: '本', price: 10000, listPrice: 20000, qty: 1, lengthCm: 60, pieceLengthM: 4});
  const bracket = manualRow('material', {name: 'ブラケット', maker: '見本', code: 'M-BK01', unit: '個', price: 1500, listPrice: 2100, qty: 2});
  const lbar = manualRow('material', {name: 'L型手すり', maker: '見本', code: 'M-TL01', unit: '本', price: 7800, listPrice: 11000, qty: 1});
  const cap = manualRow('material', {name: 'エンドキャップ', unit: '個', price: 300, listPrice: 450, qty: 2});
  return {
    id: 'j-sample',
    month: '2026-10',
    customer: '見本 花子',
    suffix: '様邸',
    staff: '',
    date: '',
    estDate: '2026-10-21',
    address: '福岡県行橋市中央1-1',
    note: '',
    insuredNo: '0000366989',
    insurer: 'yukuhashi',
    form: '',
    overhead: null,
    overheadTarget: null,
    shikiri: true,
    places: [
      {...newPlace('玄関', [handrail, labor(DEFAULT_LABOR[0].name, 2), bracket]), photo: 1, dims: {h: '800'}},
      {...newPlace('トイレ', [lbar, labor(DEFAULT_LABOR[0].name, 1), cap]), photo: 2},
    ],
    createdAt: 1,
    updatedAt: 1,
    ...extra,
  };
}

const read = (bytes: Uint8Array, file: string) => {
  const d = readDoc(bytes, file, S, Date.UTC(2026, 9, 25));
  assert.ok(d, `${file} が読めない`);
  return d;
};
const lines = (places: Place[]) => places.map((p) => [p.name, p.photo, p.kind, p.rows.map((r) => [r.kind, r.qty, r.lengthCm, r.estPrice])]);

test('このアプリの見積書（苅田町・行橋市・みやこ町用）を読み戻すと、同じお客様・箇所・行・金額になる', () => {
  const j = sample();
  const want = estimateTotals(j, S);
  const d = read(estimateXlsx(j, S, '2026-10-21').bytes, '見本花子様住宅改修見積書.xlsx');
  assert.equal(d.kind, 'estimate');
  assert.equal(d.name, '見本 花子');
  assert.equal(d.address, '福岡県行橋市中央1-1');
  assert.equal(d.insuredNo, '0000366989');
  assert.equal(d.date, '2026-10-21'); // 右上の作成日（ヘッダー）
  assert.equal(d.total, want.all.total);
  assert.equal(d.tax, want.all.tax);
  assert.equal(d.rows, true);
  assert.deepEqual(
    d.places.map((p) => [p.name, p.photo, p.kind]),
    [
      ['玄関', 1, 1],
      ['トイレ', 2, 1],
    ],
  );
  // 切って使う手すりは 600mm÷4000mm（数量1・使う長さ 60cm・1本 4m）、施工費は見積の金額を1つの行に
  const [hr] = d.places[0].rows;
  assert.deepEqual([hr.kind, hr.qty, hr.lengthCm, hr.pieceLengthM, hr.listPrice, hr.estPrice], ['material', 1, 60, 4, 20000, 16000]);
  assert.equal(d.places[0].rows[1].kind, 'labor');
  const job = applyImport(null, [d], d.name, '2026-10', S, 5);
  assert.deepEqual(estimateTotals(job, S).all, want.all);
  assert.equal(job.shikiri, false); // 工務店の請求書には入れない
  assert.equal(job.estDate, '2026-10-21');
  assert.equal(job.insurer, 'yukuhashi'); // 住所の市町村から
  // このアプリの見積書には「元請様入り」の列がない：仕切りは入れず、行ごとの仕切単価の欄も出さない（左の合計だけ手で入れる）
  assert.deepEqual([d.cost, d.costs, salesCostOf(job), importedEstimate(job)], [null, false, undefined, true]);
});

test('広域連合用の見積書（名前はシートの名前。対象外の行・時間の施工費）も読み戻せる', () => {
  const j = sample({insurer: 'kouiki', address: '福岡県築上郡築上町椎田1-1'});
  j.places[1].rows[2].excluded = true;
  const want = estimateTotals(j, S);
  assert.ok(want.excluded > 0);
  const d = read(estimateXlsx(j, S, '2026-10-21').bytes, 'a.xlsx');
  assert.equal(d.name, '見本 花子');
  assert.equal(d.insurer, 'kouiki');
  assert.equal(d.rows, true);
  assert.equal(d.date, '2026-10-25'); // 広域連合用には作成日の欄がないので、ファイルの日付
  const job = applyImport(null, [d], d.name, '2026-10', S);
  const got = estimateTotals(job, S);
  assert.deepEqual([got.all, got.target, got.excluded], [want.all, want.target, want.excluded]);
  assert.deepEqual([d.cost, d.costs], [null, false]); // 元請様入りの列はない
  assert.deepEqual(lines(job.places).map((p) => p.slice(0, 3)), [
    ['玄関', 1, 1],
    ['トイレ', 2, 1],
  ]);
});

test('手で直した諸経費・2ページにわたる見積書も、合計が同じになる', () => {
  const many = Array.from({length: 14}, (_, i) => newPlace(`箇所${i + 1}`, [manualRow('material', {name: `部材${i + 1}`, unit: '個', qty: i + 1, listPrice: 1000 + i * 37})]));
  const j = sample({places: many, overhead: 1234});
  const d = read(estimateXlsx(j, S, '2026-10-21').bytes, 'b.xlsx');
  assert.equal(d.rows, true);
  const job = applyImport(null, [d], d.name, '2026-10', S);
  assert.equal(job.places.length, 14);
  assert.equal(job.overhead, 1234);
  assert.deepEqual(estimateTotals(job, S).all, estimateTotals(j, S).all);
});

test('ほかの形の見積書は、お客様名・住所・合計・消費税だけを読む（行にしない）', () => {
  const xml = (rows: string[][]) =>
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows
      .map((r, i) => `<row r="${i + 1}">${r.map((v, c) => (v === '' ? '' : `<c r="${String.fromCharCode(65 + c)}${i + 1}" t="inlineStr"><is><t>${v}</t></is></c>`)).join('')}</row>`)
      .join('')}</sheetData></worksheet>`;
  const book = (rows: string[][]) =>
    zipSync({
      '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
      'xl/workbook.xml': strToU8('<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="見積" sheetId="1" r:id="rId1"/></sheets></workbook>'),
      'xl/_rels/workbook.xml.rels': strToU8('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'),
      'xl/worksheets/sheet1.xml': strToU8(xml(rows)),
    });
  const d = read(
    book([
      ['御見積書', '', '', '見本工務店株式会社'],
      ['見本 一郎 様', '', '', '見積日', '令和8年11月2日'],
      ['工事場所', '福岡県京都郡みやこ町勝山1-1'],
      ['品名', '数量', '単価', '金額'],
      ['手すり取付工事', '1', '50,000', '50,000'],
      ['小計', '', '', '50,000'],
      ['消費税（10％）', '', '', '5,000'],
      ['合計', '', '', '￥55,000'],
    ]),
    '見本様見積.xlsx',
  );
  assert.deepEqual([d.kind, d.name, d.address, d.date, d.total, d.tax, d.rows, d.places.length], ['estimate', '見本 一郎', '福岡県京都郡みやこ町勝山1-1', '2026-11-02', 55000, 5000, false, 0]);
  // 合計のない表は見積書ではない
  assert.equal(readDoc(book([['部材リスト'], ['品番', '定価'], ['A-1', '1000']]), 'x.xlsx', S), null);
  assert.equal(readDoc(new Uint8Array([1, 2, 3]), 'x.xls', S), null); // .xls（古い形式）・表でないファイル
});

test('申請書（4つの保険者）を読むと、お客様・箇所（寸法・そのほか）・申請書の項目・改修費用', () => {
  const j = sample({
    shinsei: {...NO_SHINSEI, kana: 'ミホン　ハナコ', phone: '0930-00-0000', zip: '824-0001', end: '2026-11-20', cost: 54321},
    places: [
      {...newPlace('玄関', [manualRow('material')]), photo: 1, dims: {l: '600', h: '800'}, plateLength: '600'},
      {...newPlace('屋外', [manualRow('material')]), kind: 2, photo: 2, dims: {w: '600', d: '350', h: '150'}},
    ],
  });
  for (const insurer of ['kanda', 'yukuhashi', 'miyako', 'kouiki'] as Insurer[]) {
    const jj = {...j, insurer};
    const d = read(fillShinsei(tmpl(insurer), SHINSEI[insurer]!, shinseiValues(jj, S)), `${insurer}.xlsx`);
    assert.equal(d.kind, 'shinsei', insurer);
    assert.equal(d.insurer, insurer);
    assert.equal(d.name, '見本 花子', insurer);
    assert.equal(d.insuredNo, '0000366989', insurer);
    assert.equal(d.total, 54321, insurer);
    assert.equal(d.info.phone, '0930-00-0000', insurer);
    assert.deepEqual(
      d.places.map((p) => [p.name, p.photo, p.kind, p.dims, p.shinseiText ?? '', p.plateLength ?? '']),
      [
        ['玄関', 1, 1, {l: '600', h: '800'}, '', ''], // 申請書にはベースプレートを書かない（2026-11-05）ので、読み戻しても長さはない（前に書いた申請書の行は「＋ ベースプレート」の長さに）
        ['屋外', 2, 2, {w: '600', d: '350', h: '150'}, '', ''],
      ],
      insurer,
    );
    const job = applyImport(null, [d], d.name, '2026-11', S);
    assert.equal(job.shinsei?.cost, 54321);
    assert.deepEqual(jutakuSales(job, S), {amount: 49383, tax: 4938, total: 54321}); // 改修費用（税込）＝税抜 四捨五入(54,321÷1.1)＋消費税
  }
});

test('理由書を読むと、お客様・作成者・身体状況などの文', () => {
  const j = sample({
    shinsei: {...NO_SHINSEI, reasonOffice: '見本居宅介護支援事業所', reasonName: '見本 次郎'},
    riyu: {...NO_RIYU, body: '右片麻痺がある。', wish: '一人でトイレに行けるように。', madeDate: '2026-10-20', tel: '0930-11-1111', acts: {...NO_RIYU.acts, toilet: {...NO_RIYU.acts.toilet, trouble: '便器からの立ち上がりが難しい。'}}},
  });
  const d = read(fillShinsei(tmpl('riyu'), RIYU_MAP, riyuValues(j, S, '2026-10-22')), 'r.xlsx');
  assert.equal(d.kind, 'riyu');
  assert.equal(d.name, '見本 花子');
  assert.deepEqual([d.info.reasonOffice, d.info.reasonName], ['見本居宅介護支援事業所', '見本 次郎']);
  assert.deepEqual([d.riyu?.body, d.riyu?.wish, d.riyu?.madeDate, d.riyu?.tel, d.riyu?.acts?.toilet.trouble], ['右片麻痺がある。', '一人でトイレに行けるように。', '2026-10-20', '0930-11-1111', '便器からの立ち上がりが難しい。']);
  assert.equal(d.total, null);
  // 何も書いていない理由書は、原本の文字を読まない
  const empty = read(fillShinsei(tmpl('riyu'), RIYU_MAP, riyuValues(sample({customer: '見本 三郎', insuredNo: '', address: ''}), S, '2026-10-22')), 'e.xlsx');
  assert.deepEqual(empty.riyu, {});
});

test('理由書のタブの「理由書を取り込む」：ファイルに書いてある項目は上書き、ファイルで空の項目・お客様の情報は今のまま', () => {
  // ユーザーの指示「理由書を取り込むボタンも設置する」（2026-12-09）
  const fileJob = sample({
    shinsei: {...NO_SHINSEI, reasonOffice: '見本居宅介護支援事業所', reasonName: '見本 次郎'},
    riyu: {...NO_RIYU, body: '右片麻痺がある。', madeDate: '2026-10-20', acts: {...NO_RIYU.acts, toilet: {...NO_RIYU.acts.toilet, trouble: '便器からの立ち上がりが難しい。'}}},
  });
  const d = read(fillShinsei(tmpl('riyu'), RIYU_MAP, riyuValues(fileJob, S, '2026-10-22')), 'r.xlsx');
  const now: Job = {
    ...sample({customer: '見本 花子', address: '福岡県行橋市見本町1-1'}),
    shinsei: {...NO_SHINSEI, kana: 'ミホン　ハナコ', reasonOffice: '前の事業所', reasonName: '前の人'},
    riyu: {
      ...NO_RIYU,
      body: '前の身体状況',
      care: '前の介護状況',
      housing: '持ち家',
      acts: {...NO_RIYU.acts, toilet: {...NO_RIYU.acts.toilet, trouble: '前の困難', items: [1]}, bath: {...NO_RIYU.acts.bath, trouble: '前の浴室'}},
    },
    imported: [{kind: 'riyu', file: 'r.xlsx', hash: d.hash, total: null, tax: null, rows: false, at: 1}],
  };
  const out = replaceRiyu(now, d, S, 9);
  assert.deepEqual([out.riyu?.body, out.riyu?.madeDate, out.riyu?.acts.toilet.trouble], ['右片麻痺がある。', '2026-10-20', '便器からの立ち上がりが難しい。']); // 上書き
  assert.deepEqual([out.riyu?.care, out.riyu?.housing, out.riyu?.acts.bath.trouble, out.riyu?.acts.toilet.items], ['前の介護状況', '持ち家', '前の浴室', [1]]); // ファイルで空の項目は今のまま
  assert.deepEqual([out.shinsei?.reasonOffice, out.shinsei?.reasonName], ['見本居宅介護支援事業所', '見本 次郎']); // 作成者はファイルの人
  assert.deepEqual([out.customer, out.address, out.shinsei?.kana], ['見本 花子', '福岡県行橋市見本町1-1', 'ミホン　ハナコ']); // お客様の情報は今のまま
  assert.equal(out.imported?.filter((x) => x.hash === d.hash).length, 1); // 同じファイルの目印は1つ
});

test('名字でまとめる：同じ名字は1つの様邸（名前がちがえば名字だけ）、同じ名字の様邸があればそこへ、同じファイルは2回入れない', () => {
  assert.equal(surnameOf('見本 花子'), '見本');
  assert.equal(surnameOf('見本花子', ['見本']), '見本');
  assert.equal(surnameOf('見本花子'), '見本');
  assert.equal(surnameOf('林'), '林');
  assert.equal(cleanName(' 見本 花子 様 '), '見本 花子');
  const est = read(estimateXlsx(sample(), S, '2026-10-21').bytes, '見本花子様住宅改修見積書.xlsx');
  const app = read(fillShinsei(tmpl('yukuhashi'), SHINSEI.yukuhashi!, shinseiValues(sample({customer: '見本 太郎', shinsei: {...NO_SHINSEI, cost: 30000}}), S)), '見本太郎様住宅改修申請書.xlsx');
  const other = read(fillShinsei(tmpl('kanda'), SHINSEI.kanda!, shinseiValues(sample({customer: '試作 一郎', insurer: 'kanda', address: '福岡県京都郡苅田町富久町1-1'}), S)), '試作.xlsx');
  // 様邸がまだないとき：見本の2つは「見本」様（名前がちがう）、試作はそのまま
  const g1 = planImport([est, app, other], []);
  assert.deepEqual(
    g1.map((g) => [g.surname, g.name, g.docs.map((d) => d.kind), g.target, g.month]),
    [
      ['見本', '見本', ['estimate', 'shinsei'], '', '2026-10'],
      ['試作', '試作 一郎', ['shinsei'], '', g1[1].month],
    ],
  );
  const merged = applyImport(null, g1[0].docs, g1[0].name, g1[0].month, S, 10);
  assert.equal(merged.customer, '見本');
  // 見積書の行があるので、売上は見積書の金額（申請書の改修費用は足さない＝同じ工事を2回数えない）
  assert.deepEqual(jutakuSales(merged, S)?.total, estimateTotals(sample(), S).all.total);
  assert.equal(merged.shinsei?.cost ?? null, null);
  assert.equal(merged.imported?.length, 2);
  // 同じ名字の様邸があれば、そこに足す。同じファイルは2回入れない（done）
  const existing: Job = {...sample({id: 'j-old', places: [], customer: '見本 花子', updatedAt: 100}), estDate: ''};
  const again = planImport([est, app], [merged, existing]);
  assert.equal(again.length, 1);
  assert.deepEqual(again[0].docs, []);
  assert.deepEqual(
    again[0].done.map((x) => x.jobId),
    [merged.id, merged.id],
  );
  const g2 = planImport([app], [existing]);
  assert.equal(g2[0].target, 'j-old');
  // ゴミ箱の様邸には足さない
  assert.equal(planImport([app], [{...existing, trashedAt: 5}])[0].target, '');
});

test('見積書の行のある様邸に申請書を入れるときは、見積書にない箇所を足さない（同じ箇所に寸法を入れるだけ）。申請書だけなら足す', () => {
  // ユーザーの指摘「見積もりを転記した際に、余計な３行が入っていた」（2026-11-02）：⑥浴室 ⑦浴室 ⑧トイレ の見積書と、同じ名字の申請書（①廊下 ②トイレ ④洗面・脱衣室）を
  // 取り込んだら、見積書のうしろに ①廊下 ②トイレ ④洗面・脱衣室 が空白の行で入った。部材の名前・金額は架空（本物の商品の金額を使わない）
  const bar = (name: string, price: number) => manualRow('material', {name, unit: '本', price, listPrice: Math.round(price / 0.8), qty: 1});
  const est = sample({
    insurer: 'kanda',
    address: '福岡県京都郡苅田町富久町1-1',
    places: [
      {...newPlace('浴室', [bar('見本の手すりＡ', 8000)]), photo: 6},
      {...newPlace('浴室', [bar('見本の手すりＢ', 12000)]), photo: 7},
      {...newPlace('トイレ', [bar('見本の手すりＣ', 4000)]), photo: 8},
    ],
  });
  const blank = (name: string, photo: number, l: string) => ({...newPlace(name, [manualRow('material')]), photo, dims: {l}});
  const old = sample({customer: '見本 太郎', insurer: 'kanda', address: est.address, places: [blank('廊下', 1, '1800'), blank('トイレ', 2, '600'), blank('洗面・脱衣室', 4, '800')]});
  const e = read(estimateXlsx(est, S, '2026-11-01').bytes, '見本花子様住宅改修見積書.xlsx');
  const a = read(fillShinsei(tmpl('kanda'), SHINSEI.kanda!, shinseiValues(old, S)), '見本太郎様住宅改修申請書.xlsx');
  const [g] = planImport([e, a], []);
  assert.deepEqual(g.docs.map((d) => d.kind), ['estimate', 'shinsei']);
  const job = applyImport(null, g.docs, g.name, g.month, S);
  assert.deepEqual(job.places.map((p) => [p.photo, p.name, p.rows.length]), [[6, '浴室', 1], [7, '浴室', 1], [8, 'トイレ', 1]]);
  assert.deepEqual(estimateTotals(job, S).all, estimateTotals(est, S).all);
  // あとから申請書だけを入れても同じ（前からの様邸に見積書の行がある）
  assert.deepEqual(applyImport(applyImport(null, [e], g.name, g.month, S), [a], g.name, g.month, S).places.map((p) => p.name), ['浴室', '浴室', 'トイレ']);
  // 同じ箇所（⑧トイレ）は寸法を入れる
  const same = read(fillShinsei(tmpl('kanda'), SHINSEI.kanda!, shinseiValues({...old, places: [blank('トイレ', 8, '600'), blank('廊下', 1, '1800')]}, S)), 'c.xlsx');
  const filled = applyImport(null, [e, same], g.name, g.month, S);
  assert.deepEqual(filled.places.map((p) => [p.photo, p.name, p.dims?.l ?? '']), [[6, '浴室', ''], [7, '浴室', ''], [8, 'トイレ', '600']]);
  // 見積書のない様邸（申請書だけ）は、今までどおり申請書の箇所を足す（長さから見積書の行も作る）
  assert.deepEqual(applyImport(null, [a], a.name, g.month, S).places.map((p) => [p.photo, p.name]), [[1, '廊下'], [2, 'トイレ'], [4, '洗面・脱衣室']]);
  // 申請書だけを2つ（同じ方の別の申請書）取り込むときは、2つ目の申請書の箇所も足す（1つ目の申請書から作った行を「見積書」とみなさない）
  const second = read(fillShinsei(tmpl('kanda'), SHINSEI.kanda!, shinseiValues({...old, places: [blank('玄関', 5, '600')]}, S)), 'd.xlsx');
  assert.deepEqual(applyImport(null, [a, second], a.name, g.month, S).places.map((p) => p.name), ['廊下', 'トイレ', '洗面・脱衣室', '玄関']);
});

test('合算：同じ方の見積書が2つ（ほかの形の見積書も）なら売上は足した金額、受注残・売上見込みにも入る', () => {
  const a = read(estimateXlsx(sample(), S, '2026-10-21').bytes, 'a.xlsx');
  const b = read(estimateXlsx(sample({places: [newPlace('浴室', [manualRow('material', {name: '浴室手すり', unit: '本', qty: 1, listPrice: 30000})])]}), S, '2026-10-22').bytes, 'b.xlsx');
  const job = applyImport(null, [a, b], '見本 花子', '2026-10', S);
  assert.equal(job.places.length, 3);
  assert.equal(jutakuSales(job, S)!.total, (a.total ?? 0) + (b.total ?? 0));
  // ほかの形の見積書（合計だけ）を足す
  const outside = {...a, hash: 'other', rows: false, places: [], total: 110000, tax: 10000};
  const job2 = applyImport(job, [outside], '見本 花子', '2026-10', S);
  assert.equal(jutakuSales(job2, S)!.total, (a.total ?? 0) + (b.total ?? 0) + 110000);
  // 申請書だけの様邸（改修費用）も売上見込み・受注残に入る。金額のない様邸は入らない
  const onlyApp = {...sample({id: 'j-app', places: [], shinsei: {...NO_SHINSEI, cost: 22000}})};
  const none = {...sample({id: 'j-none', places: []})};
  const rows = planRows([job2, onlyApp, none], {...S}, []);
  assert.deepEqual(
    rows.map((r) => [r.id, r.total]),
    [
      [job2.id, jutakuSales(job2, S)!.total],
      ['j-app', 22000],
    ],
  );
  assert.deepEqual(
    jutakuSalesSummary([job2, onlyApp, none], S, 1).rows.map((r) => [r.id, r.amount, r.tax, r.total]),
    [
      [job2.id, jutakuSales(job2, S)!.amount, jutakuSales(job2, S)!.tax, jutakuSales(job2, S)!.total],
      ['j-app', 20000, 2000, 22000],
    ],
  );
});

test('取り込んだ書類は保存して読み直しても残る（目印・金額）', () => {
  const a = read(estimateXlsx(sample(), S, '2026-10-21').bytes, 'a.xlsx');
  const job = applyImport(null, [a], a.name, '2026-10', S, 9);
  const [back] = cleanJobs(JSON.parse(JSON.stringify([job])));
  assert.deepEqual(back.imported, job.imported);
  assert.deepEqual(back.imported?.[0], {kind: 'estimate', file: 'a.xlsx', hash: a.hash, total: a.total, tax: a.tax, rows: true, at: 9});
});

test('日付・申請書の改修の内容の1行', () => {
  assert.equal(dateOf('令和8年10月21日'), '2026-10-21');
  assert.equal(dateOf('R8.1.5'), '2026-01-05');
  assert.equal(dateOf('2026/11/02'), '2026-11-02');
  assert.equal(dateOf('46316'), '2026-10-21');
  assert.equal(dateOf('なし'), '');
  const p = placeFromShinsei({photo: 3, name: '廊下', kind: 1, text: '手すりの取り付け　L=2400mm H=750mm　ベースプレート'});
  assert.deepEqual([p.name, p.photo, p.kind, p.dims, p.shinseiText], ['廊下', 3, 1, {l: '2400', h: '750'}, 'ベースプレート']);

  // 長さが2本以上（「L=700mm×1100mm×2000mm」「L=600×850mm」）も全部長さに。前は「×1100mm×2000mm」をそのほかにして、改修の内容が2段になった（2026-10-28）
  for (const [text, l] of [
    ['手すりの取り付け　L=700mm×1100mm×2000mm', '700×1100×2000'],
    ['手すりの取り付け　L=600mm ×600mm', '600×600'],
    ['手すりの取り付け　L=600×850mm H=750mm', '600×850'],
    ['手すりの取り付け　Ｌ＝６００ｍｍ×８５０ｍｍ', '600×850'],
  ]) {
    const q = placeFromShinsei({photo: 1, name: '屋外', kind: 1, text});
    assert.equal(q.dims?.l, l, text);
    assert.equal(q.shinseiText, undefined, text);
    assert.deepEqual(shinseiWorks({places: [q]}, defaultSettings()), [`①屋外　手すりの取り付け　L=${l.replaceAll('×', 'mm×')}mm${q.dims?.h ? ` H=${q.dims.h}mm` : ''}`]); // 1行（横一列）。長さは1本ずつ mm（L=700mm×1100mm×2000mm）
  }
});

// ---------------------------------------------------------------- 特定福祉用具の申請書（ユーザーの報告「申請書を読み込めないことがある」2026-10-29）

/** 表の欄を列の番号で置いた Excel（シートの名前と、行ごとの {列: 値}）。特定福祉用具の様式の並びをまねる（値はどれも架空） */
function gridBook(sheets: [string, Record<number, string>[]][]): Uint8Array {
  const colName = (c: number): string => (c < 26 ? String.fromCharCode(65 + c) : colName(Math.floor(c / 26) - 1) + String.fromCharCode(65 + (c % 26)));
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const sheetXml = (rows: Record<number, string>[]) =>
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows
      .map((r, i) => `<row r="${i + 1}">${Object.entries(r).map(([c, v]) => `<c r="${colName(Number(c))}${i + 1}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`).join('')}</row>`)
      .join('')}</sheetData></worksheet>`;
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    'xl/workbook.xml': strToU8(`<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map(([n], i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<Relationships>${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`),
  };
  sheets.forEach(([, rows], i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(rows))));
  return zipSync(files);
}

test('特定福祉用具の申請書（行橋市の受領委任払の様式の並び）：お客様・保険者・福祉用具（種目・商品名・製造事業者・税込の金額）を読む', () => {
  const book = gridBook([
    [
      '用具・受領委任払',
      [
        {0: 'フ  リ  ガ  ナ', 5: 'ミホン ハナコ', 19: '事業者番号', 25: '4', 26: '0'},
        {0: '被保険者氏名', 5: '見本 花子', 19: '保険者番号', 29: '4', 30: '0'},
        {19: '被保険者番号', 25: '0', 26: '0', 27: '0', 28: '0', 29: '0', 30: '1', 31: '2', 32: '3', 33: '4', 34: '5'},
        {0: '生　年　月　日', 5: '明・大・昭　15年3月15日生', 19: '性　　別', 24: '男　　・　　女'},
        {0: '住　　　　所', 5: '〒', 6: '824-0005', 22: '電話\r\n番号', 24: '0930-00-0000'},
        {5: '行橋市中央1丁目2-3'},
        {0: '福　祉　用　具　名', 11: '製造事業者名及び', 21: '購入予定金額', 27: '購　入　予　定　日'},
        {0: '（種目及び商品名）', 11: '販 売 事 業 者 名'},
        {0: '入浴補助用具\nシャワーチェア 見本A', 11: '見本工業\n見本福祉㈱', 21: '28160', 26: '円'},
        {0: '腰掛便座\nポータブルトイレ 見本C\nPT-02', 11: '見本製作所\n見本福祉㈱', 21: '33,000', 26: '円'},
        {26: '円'},
        {0: '福祉用具が\r\n\r\n必要な理由', 4: '立ち座りが困難なため。'},
        {0: '　行橋市長　様'},
        {0: '　上記のとおり関係書類を添えて居宅介護（介護予防）福祉用具購入費受領委任払いの申請をします。'},
        {0: '申請者', 2: '住　　所', 6: '行橋市大字見本1番地'},
        {2: '氏　　名', 6: '見本福祉株式会社'},
      ],
    ],
    ['委任状', [{0: '委任状'}, {0: '（介護保険福祉用具購入費及び住宅改修費に係る受領委任払い用）'}]],
  ]);
  const d = read(book, '見本花子　行橋市福祉購入受領委任.xlsx');
  assert.deepEqual([d.kind, d.name, d.address, d.insuredNo, d.insurer, d.total], ['tokutei', '見本 花子', '行橋市中央1丁目2-3', '0000012345', 'yukuhashi', 61160]);
  assert.deepEqual(d.info, {kana: 'ミホン ハナコ', zip: '824-0005', phone: '0930-00-0000'}); // 元号は丸（図形）なので読まない
  assert.deepEqual(d.tokutei, [
    {category: '入浴補助用具', name: 'シャワーチェア 見本A', code: '', maker: '見本工業', amount: 28160, taxIn: true},
    {category: '腰掛便座', name: 'ポータブルトイレ 見本C', code: 'PT-02', maker: '見本製作所', amount: 33000, taxIn: true},
  ]);
  // 様邸に入れる：お客様の情報と、特定福祉用具に渡す福祉用具。住宅改修の売上（見積書・改修費用）には入れない
  const job = applyImport(null, [d], '見本 花子', '2026-10', S, 5);
  assert.deepEqual([job.customer, job.address, job.insuredNo, job.insurer, job.shinsei?.kana, job.shinsei?.cost], ['見本 花子', '行橋市中央1丁目2-3', '0000012345', 'yukuhashi', 'ミホン ハナコ', null]);
  assert.deepEqual(job.tokuteiImport, {items: d.tokutei, key: d.hash});
  assert.deepEqual(jutakuSales(job, S), null);
  assert.deepEqual(job.imported?.map((x) => [x.kind, x.total]), [['tokutei', 61160]]);
  // 保存して読み直しても残る（複製には入れない）
  const back = cleanJobs(JSON.parse(JSON.stringify([job])))[0];
  assert.deepEqual(back.tokuteiImport, job.tokuteiImport);
  assert.deepEqual(back.imported?.map((x) => x.kind), ['tokutei']);
});

test('特定福祉用具の申請書（北九州市・福岡市の様式の並び）：値がラベルの上の行・1字ずつのラベル・概要書の税抜の金額・種目の番号・あて先の保険者', () => {
  // 北九州市：支給申請書は種目ごとの金額だけ。商品は概要書（税抜）。氏名・住所はラベルの上の行、「住」「所」は別の欄
  const kk = gridBook([
    [
      '支給申請書',
      [
        {0: '介護保険居宅介護（予防）福祉用具購入費支給申請書（受領委任払用）'},
        {3: 'ﾌ　ﾘ　ｶﾞ　 ﾅ'},
        {23: 'ミホン タロウ', 55: '福祉用具購入月'},
        {23: '見本 太郎', 79: '年'},
        {55: '領収書記載日'},
        {1: '被保険者氏名'},
        {55: '被保険者番号', 68: '0', 72: '0', 76: '0', 78: '0', 80: '0', 84: '5', 88: '4', 91: '3', 94: '2', 99: '1'},
        {23: '北九州市小倉北区見本町1-1'},
        {5: '住', 15: '所'},
        {64: '電話番号', 75: '093-000-0000'},
        {12: '歩行器', 36: '20000', 51: '円'},
        {2: '北九州市長　様'},
        {0: '※特定福祉用具概要書を添付してください。'},
      ],
    ],
    [
      '概要書',
      [
        {15: '特 定 福 祉 用 具 概 要 書'},
        {2: '被保険者氏名'},
        {3: '見本 太郎'},
        {4: '種', 9: '目', 16: '品目、形式等', 33: '概', 37: '要（特長等）', 50: '金', 53: '額'},
        {1: '歩行器', 14: '歩行器 見本D\nWK-03', 47: '20000'},
        {0: '※パンフレット（品名、概要等がわかるもの）を添付してください。'},
      ],
    ],
  ]);
  const k = read(kk, 'kk.xlsx');
  assert.deepEqual([k.kind, k.name, k.address, k.insuredNo, k.insurer, k.total, k.info.kana, k.info.phone], ['tokutei', '見本 太郎', '北九州市小倉北区見本町1-1', '0000054321', 'kitakyushu', 22000, 'ミホン タロウ', '093-000-0000']);
  assert.deepEqual(k.tokutei, [{category: '歩行器', name: '歩行器 見本D', code: 'WK-03', maker: '', amount: 20000, taxIn: false}]);
  // 福岡市：種目は番号、生年月日は分かれた欄（元号が1つなら読む）。注意書きの「北九州市」ではなく、あて先の区長で福岡市
  const fk = gridBook([
    [
      '申請書',
      [
        {2: '介護保険福祉用具購入費支給申請書', 13: '【受領委任払用】'},
        {37: '※受任者は福岡県又は福岡市・北九州市・久留米市のいずれかによる指定を受けた特定福祉用具販売事業者であること。'},
        {2: '被保険者', 3: 'フリガナ', 4: 'ミホン ジロウ'},
        {3: '氏名', 4: '見本 次郎'},
        {13: '被保険者番号', 16: '0', 18: '0', 20: '0', 22: '0', 24: '0', 26: '0', 28: '7', 30: '7', 32: '7', 34: '7'},
        {3: '生年月日', 4: '昭', 7: '20', 8: '年', 9: '1', 10: '月', 11: '2', 12: '日　'},
        {2: '種目※', 3: '商品名', 9: '製造事業者名', 16: '購入金額', 25: '購入日'},
        {2: '9', 3: '多点杖 見本E', 9: '見本工業', 16: '11000', 23: '円'},
        {9: '購入金額合計', 16: '11000', 23: '円'},
        {3: '福岡市　　　　区長', 7: '申請者　', 9: '住　所', 11: '福岡市中央区見本1-1'},
      ],
    ],
  ]);
  const f = read(fk, 'fk.xlsx');
  assert.deepEqual([f.name, f.insuredNo, f.insurer, f.total, f.info.era, f.info.birthY, f.info.birthM, f.info.birthD], ['見本 次郎', '0000007777', 'fukuoka', 11000, '昭和', '20', '1', '2']);
  assert.deepEqual(f.tokutei, [{category: '歩行補助つえ', name: '多点杖 見本E', code: '', maker: '見本工業', amount: 11000, taxIn: true}]);
  // 住宅改修の申請書（委任状に「福祉用具購入費及び住宅改修費」とある）・ほかの表は特定福祉用具の申請書としない
  assert.notEqual(readDoc(gridBook([['委任状', [{0: '委任状'}, {0: '（介護保険福祉用具購入費及び住宅改修費に係る受領委任払い用）'}, {0: '被保険者氏名', 5: '見本 花子'}]]]), 'x.xlsx', S)?.kind, 'tokutei');
});

test('大分営業所の下請け見積は表紙と明細を照合し、別シートを加算せずに自社見積へ取り込む', () => {
  const rows = (values: [number, string | number][][]) =>
    values.map((row) => ({h: 5, cells: new Map(row.map(([c, v]) => [c, {v}]))}));
  const sheet = {
    cols: Array(20).fill(10), merges: [], breaks: [], landscape: false, font: {name: 'Calibri', size: 11},
    margins: {l: 5, r: 5, t: 5, b: 5, header: 0, footer: 0},
  };
  const header: [number, string][] = [[0, '摘　要'], [10, '数　量'], [12, '単　価'], [14, '金額（税抜・税込）']];
  const book = (firstPageTotal: number) => writeXlsx([
    {...sheet, name: '見積書', rows: rows([
      [[0, '見積書']], [[13, '2026/11/23']], [[0, '工事名'], [2, '見本 花子邸　住宅改修工事']],
      [[0, '工事場所'], [2, '大分市中央町1-1']], [[11, '税抜き合計'], [14, 8820]], [[0, '税込合計金額'], [5, 9702]],
      header, [[0, '①　玄関　木製横手すり　L=1950']],
      [[0, '見本の手すり'], [10, 1.95], [11, 'ｍ'], [12, 4010], [14, 7820], [19, '備考']],
      [[0, '合　計'], [14, firstPageTotal]],
      header, [[0, '諸経費'], [10, 1], [11, '式'], [12, 1000], [14, 1000]], [[0, '合　計'], [14, 1000]],
    ])},
    {...sheet, name: '見積書 (3)', rows: rows([header, [[0, '合　計'], [14, 2000]]])},
  ]);
  const bytes = book(7820);
  const d = readDoc(bytes, '見本.xlsx', S, 0, '大分営業所');
  assert.ok(d);
  assert.equal(d.sourceSheet, '見積書');
  assert.equal(d.name, '見本 花子');
  assert.equal(d.date, '2026-11-23');
  assert.equal(d.places.length, 1);
  assert.deepEqual(d.places[0].dims, {l: '1950'});
  assert.equal(d.places[0].rows[0].estPrice, 4010);
  const job = applyImport(null, [d], d.name, '2026-11', S);
  assert.deepEqual(estimateTotals(cleanJobs([job])[0], S).all, {subtotal: 7820, overhead: 1000, tax: 882, total: 9702});
  const exported = unzipSync(estimateXlsx(job, S, '2026-11-23').bytes);
  assert.match(strFromU8(exported['xl/worksheets/sheet1.xml']), /<f>ROUND\([A-Z]+\d+\*[A-Z]+\d+,0\)<\/f><v>7820<\/v>/);
  assert.equal(readDoc(bytes, '見本.xlsx', S, 0, '行橋営業所'), null);
  assert.equal(readDoc(bytes, '見本.xlsx', S, 0, '行橋営業所', 'oita')?.total, 9702);
  assert.equal(readDoc(bytes, '見本.xlsx', S, 0, '', 'oita')?.total, 9702);
  assert.equal(readDoc(bytes, '見本.xlsx', S, 0, '行橋営業所', 'yukuhashi'), null);
  assert.equal(readDoc(book(7819), '見本.xlsx', S, 0, '大分営業所'), null);
});

test('大分市以外の見積書の画面で取り込む工事費見積書兼工事費内訳書（利用者・元請様入りの列・2ページ目の見出しつき）は、明細の行と合計が合えば明細ごと読む', () => {
  const rows = (values: [number, string | number][][]) =>
    values.map((row) => ({h: 5, cells: new Map(row.map(([c, v]) => [c, {v}]))}));
  const sheet = {
    cols: Array(15).fill(10), merges: [], breaks: [], landscape: true, font: {name: 'Calibri', size: 11},
    margins: {l: 5, r: 5, t: 5, b: 5, header: 0, footer: 0},
  };
  const title: [number, string][] = [[0, '①　工事費見積書兼工事費内訳書']];
  const head: [number, string][][] = [
    [[0, '改修内容\n（付帯工事含む）'], [1, '改修場所\n（写真No．）'], [2, '内容（　規格・範囲　）'], [3, '数量'], [5, '単価'], [6, '金額'], [7, '介護保険対象部分'], [11, '介護保険\n対象外金額'], [12, '備考（定価等）'], [13, '利用者'], [14, '元請様入り']],
    [[7, '数量'], [9, '単価'], [10, '金額']],
  ];
  // 部材（数量・単位・単価・金額、対象部分も同じ、備考に定価、右に利用者・元請様入り）と施工費（1 式）
  const line = (kind: string, place: string, text: string, qty: number, unit: string, price: number, note = ''): [number, string | number][] => {
    const amount = Math.floor(qty * price);
    return [[0, kind], [1, place], [2, text], [3, qty], [4, unit], [5, price], [6, amount], [7, qty], [8, unit], [9, price], [10, amount], [12, note], [13, amount], [14, Math.floor(amount * 0.8)]]
      .filter(([, v]) => v !== '') as [number, string | number][];
  };
  const total = (label: string, v: number): [number, string | number][] => [[2, label], [6, v], [10, v], [13, v], [14, Math.floor(v * 0.8)]];
  const details = [
    line('手すりの取付', '玄関 ①', '見本 木の手すり 35φ', 0.6, 'm', 2880, '定価：￥3,600'),
    line('', '', '見本 ブラケット', 2, '個', 4000, '定価：￥5,000'),
    line('', '', '施工費  ', 1, '式', 6000),
    line('', '廊下 ②', '見本 木の手すり 35φ', 1.5, 'ｍ', 3720, '定価：￥4,650'),
    line('', '', '見本 支柱 コア抜き', 1, '箇所', 5000),
    line('', '浴室 ③', '見本 I型手すり', 1, '本', 8400, '定価：￥10,500'),
    line('', '', '施工費  ', 1, '式', 4000),
  ];
  const subtotal = details.reduce((sum, r) => sum + Number(r.find(([c]) => c === 6)?.[1]), 0); // 38,708円
  // shown：見積書に書いた小計（明細の行の合計とちがう見積書を作るため）
  const book = (overhead: number, shown = subtotal) => writeXlsx([
    {...sheet, name: '送付用見積書', rows: rows([
      title, [[0, '見本　花子'], [2, '様邸　住宅改修']], [[0, '介護保険被保険者番号（ ）']], [[0, '工事場所（住所）'], [1, '苅田町見本1-1']], [], ...head,
      ...details.slice(0, 5),
      title, [[0, '見本　花子'], [2, '様邸　住宅改修']], [[0, '工事場所（住所）'], [1, '苅田町見本1-1']], ...head,
      ...details.slice(5),
      total('小計', shown), total('諸経費', overhead), total('消費税', Math.floor((shown + overhead) * 0.1)), total('合計', shown + overhead + Math.floor((shown + overhead) * 0.1)),
    ])},
    {...sheet, name: 'Sheet1', rows: rows([])},
  ]);
  const bytes = book(3870);
  const d = readEstimateToImport(bytes, '見本.xlsx', S, Date.UTC(2026, 10, 30));
  assert.ok(d);
  assert.equal(d.kind, 'estimate');
  assert.equal(d.sourceSheet, '送付用見積書'); // 取り込む前の窓の「対象シート」
  assert.equal(d.name, '見本　花子'); // 名前の欄のまま（全角のすき間も）
  assert.equal(d.address, '苅田町見本1-1');
  assert.equal(d.date, '2026-11-30'); // 作成日の欄がないのでファイルの日付
  assert.equal(subtotal, 38708);
  assert.equal(d.total, 46835);
  assert.deepEqual(d.places.map((p) => [p.name, p.photo, p.kind, p.rows.map((r) => r.kind)]), [
    ['玄関', 1, 1, ['material', 'material', 'labor']],
    ['廊下', 2, 1, ['material', 'material']],
    ['浴室', 3, 1, ['material', 'labor']],
  ]);
  const [rail] = d.places[0].rows;
  assert.deepEqual([rail.name, rail.qty, rail.unit, rail.estPrice, rail.listPrice], ['見本 木の手すり 35φ', 0.6, 'm', 2880, 3600]);
  // 取り込んだ見積書の合計は Excel の「金額」の列と同じ（右の「元請様入り」の列は見積書の金額には使わない）
  const job = applyImport(null, [d], d.name, '2026-11', S);
  assert.deepEqual(estimateTotals(job, S).all, {subtotal: 38708, overhead: 3870, tax: 4257, total: 46835});
  // いちばん右の「元請様入り」（工務店からうちへの仕切り＝仕入れ）は、行の仕切価格と様邸の仕切り（税込）に入る
  // （ユーザーの指示「その内容がちょうど商品の仕入れ価格…その利用者の仕入れ価格になると思いますので、その場合は転記するようにしてください」2026-12-10）。
  // 列は行ごとの金額（小計の行の値＝列の合計）：部材は 仕切価格×数量＝その金額、施工費は金額のまま
  assert.equal(d.costs, true);
  assert.equal(d.cost, Math.floor(46835 * 0.8)); // 合計の行の元請様入り
  assert.deepEqual(d.places.flatMap((p) => p.rows.map((r) => r.price)), [2303, 3200, 4800, 2976, 4000, 6720, 3200]);
  assert.deepEqual(d.places.flatMap((p) => p.rows.map((r) => rowAmount(r))), details.map((r) => Number(r.find(([c]) => c === 14)?.[1])));
  assert.equal(salesCostOf(job), 37468); // 売上見込みの仕入（税込）
  assert.equal(uriageCostOf(job), 37468); // 売上伝票の仕切り金額
  assert.equal(job.imported?.[0].costs, true);
  assert.equal(importedEstimate(job), false); // 行ごとの仕切単価の欄を出す（入れた値が見えるように）
  assert.equal(cleanJobs([job])[0].imported?.[0].costs, true); // 保存して読み直しても残る
  // 家の画面の「取り込む」（readDoc）は今までどおり。下請け見積書の印（sourceSheet）は付けない
  const home = readDoc(bytes, '見本.xlsx', S);
  assert.equal(home?.rows, true);
  assert.equal(home?.sourceSheet, undefined);
  // 小計が明細の行の合計と合わない見積書・Excel でないファイルは読まない
  assert.equal(readEstimateToImport(book(3870, 38000), '見本.xlsx', S), null);
  assert.ok(readEstimateToImport(book(3000), '見本.xlsx', S)); // 諸経費を手で直した見積書は読む
  assert.equal(readEstimateToImport(new Uint8Array([1, 2, 3, 4, 5]), '見本.xlsx', S), null);
});

test('いちばん右の「元請様入り」の列：単価で書いた列・列のない見積書（手入力のまま）・広域連合用の内訳書・上書きと合算', () => {
  // ユーザーの指示「Excel のシートの一番右に、仕入れ価格が現状記載されている…工務店側がうちに対しての仕切りはいくらです…その場合は転記するようにしてください」
  // 「北九州市と苅田町、行橋市、みやこ町に関しては…工務店からもらった見積もりの一番右に仕入れ価格も書いてあります」2026-12-10（築上町＝広域連合も）。
  // 部材の名前・金額はみな架空
  const LIST5 = `定価：￥${(5000).toLocaleString('ja-JP')}`; // 架空の定価
  const rows = (values: [number, string | number][][]) => values.map((row) => ({h: 5, cells: new Map(row.map(([c, v]) => [c, {v}]))}));
  const sheet = (name: string, cols: number, data: [number, string | number][][]) => ({
    cols: Array(cols).fill(10), merges: [], breaks: [], landscape: true, font: {name: 'Calibri', size: 11},
    margins: {l: 5, r: 5, t: 5, b: 5, header: 0, footer: 0}, name, rows: rows(data),
  });
  // 苅田町・行橋市・みやこ町・北九州市の並び。withCost＝右に「利用者」「元請様入り」。元請様入りは単価（数量を掛けていない）で書いた見積書
  const yukuhashi = (withCost: boolean) => {
    const head: [number, string][] = [[0, '改修内容'], [1, '改修場所'], [2, '内容'], [3, '数量'], [5, '単価'], [6, '金額'], [12, '備考（定価等）'], ...(withCost ? ([[13, '利用者'], [14, '元請様入り']] as [number, string][]) : [])];
    const c = (v: [number, string | number][]) => (withCost ? v : v.filter(([k]) => k < 13));
    return writeXlsx([sheet('見積書', 15, [
      [[0, '①　工事費見積書兼工事費内訳書']], [[0, '見本　次郎'], [2, '様邸　住宅改修']], head, [[7, '数量'], [9, '単価'], [10, '金額']],
      c([[0, '手すりの取付'], [1, '玄関 ①'], [2, '見本 ブラケット'], [3, 2], [4, '個'], [5, 4000], [6, 8000], [7, 2], [8, '個'], [9, 4000], [10, 8000], [12, LIST5], [13, 8000], [14, 3200]]),
      c([[2, '施工費'], [3, 1], [4, '式'], [5, 6000], [6, 6000], [7, 1], [8, '式'], [9, 6000], [10, 6000], [13, 6000], [14, 4800]]),
      c([[2, '小計'], [6, 14000], [10, 14000], [13, 14000], [14, 11200]]),
      c([[2, '諸経費'], [6, 1400], [10, 1400], [13, 1400], [14, 1120]]),
      c([[2, '消費税'], [6, 1540], [10, 1540], [13, 1540], [14, 1232]]),
      c([[2, '合計'], [6, 16940], [10, 16940], [13, 16940], [14, 13552]]),
    ])]);
  };
  // 単価の列（小計の行＝単価×数量の合計）：ブラケットは1個の仕切（列の値のまま）、施工費は列の値×1式。合計の行は様邸の仕切り（税込）
  const unit = readEstimateToImport(yukuhashi(true), '見本.xlsx', S);
  assert.ok(unit);
  assert.equal(unit.total, 16940);
  assert.deepEqual([unit.costs, unit.cost], [true, 13552]);
  assert.deepEqual(unit.places[0].rows.map((r) => [r.kind, r.price, rowAmount(r)]), [['material', 3200, 6400], ['labor', 4800, 4800]]);
  // 列のない見積書：今までどおり（部材の仕切は空欄・仕切り（税込）は手で入れる・行ごとの仕切単価の欄は出さない）
  const plain = readEstimateToImport(yukuhashi(false), '見本.xlsx', S);
  assert.ok(plain);
  assert.equal(plain.total, 16940);
  assert.deepEqual([plain.costs, plain.cost, plain.places[0].rows[0].price], [false, null, 0]);

  // 広域連合用（築上町など）の内訳書：備考の右に「利用者」「元請様入り」。行ごとの金額で書いた列
  const kouiki = writeXlsx([sheet('見本　次郎様', 19, [
    [[0, '住宅改修内訳明細書']],
    [[0, '改修箇所'], [1, '改修の内容'], [3, '内容'], [5, '数量'], [6, '単位'], [7, '単価'], [8, '金額'], [10, '写真'], [11, '種類'], [15, '介護保険対象'], [16, '備考'], [17, '利用者'], [18, '元請様入り']],
    [[0, '玄関'], [1, '手すりの取り付け'], [2, '材'], [3, '見本 I型手すり'], [5, 2], [6, '本'], [7, 4000], [8, 8000], [10, '①'], [11, '①'], [15, 8000], [16, LIST5], [17, 8000], [18, 6400]],
    [[2, '手'], [3, '施工費'], [5, 1], [6, '式'], [7, 5000], [8, 5000], [15, 5000], [17, 5000], [18, 4000]],
    [[3, '小計'], [8, 13000], [15, 13000], [17, 13000], [18, 10400]],
    [[3, '諸経費'], [8, 1300], [15, 1300], [17, 1300], [18, 1040]],
    [[3, '消費税'], [8, 1430], [15, 1430], [17, 1430], [18, 1144]],
    [[3, '合計'], [8, 15730], [15, 15730], [17, 15730], [18, 12584]],
  ])]);
  const k = readEstimateToImport(kouiki, '見本.xlsx', S);
  assert.ok(k);
  assert.deepEqual([k.insurer, k.total, k.costs, k.cost], ['kouiki', 15730, true, 12584]);
  assert.deepEqual(k.places[0].rows.map((r) => [r.kind, r.price, rowAmount(r)]), [['material', 3200, 6400], ['labor', 4000, 4000]]);

  // 見積書の画面の「見積もりを取り込む」（上書き）：列のある見積書は仕切り（税込）も置きかえる。列のない見積書は、手で入れた仕切りをそのまま
  const base = withJobCost(applyImport(null, [plain], plain.name, '2026-12', S), 5000);
  assert.equal(importedEstimate(base), true);
  const withCost = replaceEstimate(base, unit, S);
  assert.deepEqual([salesCostOf(withCost), uriageCostOf(withCost), importedEstimate(withCost)], [13552, 13552, false]);
  const back = replaceEstimate({...withJobCost(withCost, 5000), imported: withCost.imported?.filter((x) => x.hash !== plain.hash)}, plain, S);
  assert.deepEqual([salesCostOf(back), importedEstimate(back)], [5000, true]);
  // 一覧の「取り込む」で同じ方の見積書を2つ：見積書の金額と同じく、仕切りも合算
  const both = applyImport(null, [unit, {...k, hash: 'k2'}], unit.name, '2026-12', S);
  assert.equal(salesCostOf(both), 13552 + 12584);
});

test('見積書の画面の「見積もりを取り込む」は今の明細を上書きする：同じ写真番号の箇所は取り込んだ名前・行（申請書の写真・寸法はそのまま）、取り込んだ見積書にない箇所は見積書から外す', () => {
  // ユーザーの指摘「見積もりを貼り付けた場合に、もともとある内容がのこっている。上書きする形にする」（2026-12-01）：申請書から入った
  // ①玄関～道路 ②玄関～道路 の空きの行が、取り込んだ ①屋外 ②屋外 の上に残った。部材の名前・金額は架空
  const bar = (name: string, price: number) => manualRow('material', {name, unit: '本', price, listPrice: Math.round(price / 0.8), qty: 1});
  const slot = (name: string, photo: number, l: string) => ({
    ...newPlace(name, [manualRow('material', {slot: '手すり'}), manualRow('labor', {slot: '施工費'})]),
    photo,
    dims: {l},
    photos: {before: '1'},
  });
  const job = sample({
    insurer: 'kanda',
    overhead: 1234,
    places: [slot('玄関～道路', 1, '1800'), slot('玄関～道路', 2, '900'), {...newPlace('トイレ', [bar('見本の手すりＣ', 4000)]), photo: 3, shinseiText: '見本'}, newPlace('', [bar('見本の手すりＤ', 1000)])],
  });
  const doc = (hash: string, places: Place[], overhead: number): ReadDoc => ({
    file: `${hash}.xlsx`, hash, kind: 'estimate', name: '見本　花子', address: '', insuredNo: '', insurer: '', date: '2026-12-01', places, rows: true,
    overhead, overheadTarget: null, info: {}, riyu: null, total: null, tax: null, cost: null, costs: false, photos: [], tokutei: [],
  });
  const outside = [
    {...newPlace('屋外', [bar('見本の手すりＡ', 8000), labor(DEFAULT_LABOR[0].name, 1)]), photo: 1},
    {...newPlace('屋外', [bar('見本の手すりＢ', 6000)]), photo: 2},
    {...newPlace('浴室', [bar('見本の手すりＥ', 3000)]), photo: 5},
  ];
  const out = replaceEstimate(job, doc('h1', outside, 2000), S, 5);
  const ids = job.places.map((p) => p.id);
  assert.deepEqual(
    out.places.map((p) => [ids.indexOf(p.id), p.name, p.photo, offEstimate(p), p.rows.map((r) => r.name), p.dims?.l ?? '', p.photos?.before ?? '', p.shinseiText ?? '']),
    [
      [0, '屋外', 1, false, ['見本の手すりＡ', outside[0].rows[1].name], '1800', '1', ''], // 同じ箇所（写真・寸法はそのまま）に取り込んだ行
      [1, '屋外', 2, false, ['見本の手すりＢ'], '900', '1', ''],
      [2, 'トイレ', 3, true, [], '', '', '見本'], // 取り込んだ見積書にない箇所は見積書から外す（申請書には残す）
      [-1, '浴室', 5, false, ['見本の手すりＥ'], '', '', ''], // 名前も申請書の内容もない箇所（④。どこにも出ない）は消え、新しい箇所は足す
    ],
  );
  assert.deepEqual([...photoNumbers(out, S).values()], [1, 2, 3, 5]);
  assert.equal('estimateOff' in out.places[0], false);
  // 諸経費は取り込んだ見積書のもの（前の明細の諸経費は足さない）。取り込んだ目印は行ありの見積書
  assert.equal(estimateTotals(out, S).all.overhead, 2000);
  assert.deepEqual(out.imported?.map((d) => [d.kind, d.hash, d.rows]), [['estimate', 'h1', true]]);
  assert.equal(out.customer, '見本 花子'); // 入っている項目は変えない
  // 申請書だけに残した箇所（③トイレ）と同じ写真番号の見積書を取り込むと、その箇所が見積書に戻る
  const again = replaceEstimate(out, doc('h2', [{...newPlace('トイレ', [bar('見本の手すりＦ', 5000)]), photo: 3}], 500), S, 6);
  assert.deepEqual(again.places.map((p) => [p.name, p.photo, offEstimate(p), p.rows.length]), [['屋外', 1, true, 0], ['屋外', 2, true, 0], ['トイレ', 3, false, 1], ['浴室', 5, true, 0]]);
  assert.equal(again.places[2].id, out.places[2].id);
  assert.equal(again.places[2].shinseiText, '見本');
  assert.equal(estimateTotals(again, S).all.overhead, 500);
});

test('一覧の「取り込む」で見積書と申請書を一度に：申請書の寸法は同じ写真番号の見積書の箇所に入る（名前がちがっても）。前からの様邸の見積書は上書き', () => {
  // ユーザーの指示「見積もり・申請書を一気に取り込めるようにして下さい。見積もりなども」（2026-12-02）。部材の名前・金額は架空
  const bar = (name: string, price: number) => manualRow('material', {name, unit: '本', price, listPrice: Math.round(price / 0.8), qty: 1});
  const blankDoc = {address: '', insuredNo: '', insurer: '' as const, date: '2026-12-02', overhead: null, overheadTarget: null, info: {}, riyu: null, total: null, tax: null, cost: null, costs: false, photos: [], tokutei: []};
  const est: ReadDoc = {
    ...blankDoc, file: 'e.xlsx', hash: 'e1', kind: 'estimate', name: '見本　花子', rows: true, overhead: 1000,
    places: [{...newPlace('屋外', [bar('見本の手すりＡ', 8000)]), photo: 1}, {...newPlace('屋外', [bar('見本の手すりＢ', 6000)]), photo: 2}],
  };
  const app: ReadDoc = {
    ...blankDoc, file: 'a.xlsx', hash: 'a1', kind: 'shinsei', name: '見本　花子', rows: false,
    places: [{...newPlace('玄関～道路'), photo: 1, dims: {l: '1800'}}, {...newPlace('玄関～道路'), photo: 2, dims: {l: '900'}}, {...newPlace('トイレ'), photo: 3, dims: {l: '600'}}],
  };
  // 新しい様邸：見積書の箇所（①屋外・②屋外）に申請書の寸法。見積書にない③トイレは足さない（今までどおり）
  const fresh = applyImport(null, [app, est], '見本　花子', '2026-12', S);
  assert.deepEqual(fresh.places.map((p) => [p.name, p.photo, p.rows.length, p.dims?.l ?? '']), [['屋外', 1, 1, '1800'], ['屋外', 2, 1, '900']]);
  // 前からの様邸（申請書から入った ①玄関～道路 ②玄関～道路 の空きの行）：見積書は上書き（足さない）・申請書の寸法はそのまま
  const slot = (name: string, photo: number, l: string) => ({...newPlace(name, [manualRow('material', {slot: '手すり'})]), photo, dims: {l}});
  const old = sample({overhead: 777, places: [slot('玄関～道路', 1, '1800'), slot('玄関～道路', 2, '900')]});
  const into = importIntoJob(old, [est, app], '見本　花子', '2026-12', S);
  assert.deepEqual(into.places.map((p) => [p.id, p.name, p.photo, p.rows.map((r) => r.name), p.dims?.l ?? '']), [
    [old.places[0].id, '屋外', 1, ['見本の手すりＡ'], '1800'],
    [old.places[1].id, '屋外', 2, ['見本の手すりＢ'], '900'],
  ]);
  assert.equal(estimateTotals(into, S).all.overhead, 1000);
  assert.deepEqual(into.imported?.map((d) => [d.hash, d.rows]), [['e1', true], ['a1', false]]);
  // 見積書がなければ applyImport と同じ
  assert.deepEqual(importIntoJob(old, [app], '見本　花子', '2026-12', S).places.map((p) => p.name), applyImport(old, [app], '見本　花子', '2026-12', S).places.map((p) => p.name));
});
