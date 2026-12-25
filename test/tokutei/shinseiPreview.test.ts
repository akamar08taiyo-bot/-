// 申請書のプレビュー（shinseiPreview.ts）：原本に書き込んだシートを画面に描く材料・押すと入れる所へ行く欄・まだ入っていない所。
// 値はすべて架空（見本）
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {unzipSync} from 'fflate';
import {defaultSettings, settingsForOffice} from '../../src/tokutei/defaults.ts';
import {KOUIKI_SHEETS, SHINSEI, shinseiValues} from '../../src/tokutei/shinsei.ts';
import type {ShinseiKey} from '../../src/tokutei/shinsei.ts';
import {missingFields, printLabels, SHINSEI_LINKS, shinseiPreview} from '../../src/tokutei/shinseiPreview.ts';
import type {PayMethod, Sale, SaleItem} from '../../src/tokutei/types.ts';
import type {Files} from '../../src/tokutei/xlsxEdit.ts';

// 見本の案件（架空の方。本当のお客様の情報は使わない）
const S = {...defaultSettings(), company: '太陽シルバーサービス株式会社'};

function item(over: Partial<SaleItem>): SaleItem {
  return {
    id: 'i',
    productId: null,
    name: '',
    maker: '',
    code: '',
    tais: '',
    category: '',
    sub: '',
    unit: '台',
    supplier: '',
    taxType: '10%',
    listPrice: 0,
    cost: 0,
    qty: 1,
    discountRate: 20,
    unitPrice: null,
    reason: '',
    ...over,
  };
}

function sale(over: Partial<Sale> = {}): Sale {
  return {
    id: 's',
    customer: '見本 花子',
    kana: 'ミホン ハナコ',
    insuredNo: '1234567',
    birthDate: '1940-03-15',
    gender: '女',
    zip: '8240005',
    address: '行橋市中央1丁目2-3',
    tel: '0930-00-0000',
    careLevel: '要介護2',
    insurer: 'yukuhashi',
    insurerName: '',
    burdenRatio: 1,
    payMethod: '受領委任払い',
    remaining: null,
    perItem: false,
    welfare: false,
    staff: '土居 翔太',
    careOffice: '見本居宅介護支援事業所',
    careManager: '見本 太郎',
    carePlan: '',
    quoteNo: '20261022-1',
    estimateDate: '2026-10-22',
    applyDate: '2026-10-22',
    approveDate: '',
    deliveryDate: '2026-10-30',
    claimDate: '2026-11-02',
    collectDate: '',
    status: '申請',
    note: '',
    items: [
      item({id: 'a', name: 'シャワーチェア 見本A', maker: '見本工業', code: 'SC-01', tais: '00001-000001', category: '入浴補助用具', sub: '入浴用いす', listPrice: 32000, reason: '浴室の床からの立ち座りが困難なため。'}),
      item({id: 'b', name: '浴槽手すり 見本B', maker: '見本製作所', category: '入浴補助用具', sub: '浴槽用手すり', listPrice: 15800, qty: 2, unit: '個', reason: '浴槽の出入りでふらつくため。'}),
    ],
    createdAt: 0,
    updatedAt: 0,
    ...over,
  };
}

const TEMPLATE_FILES: Record<ShinseiKey, string> = {yukuhashi: 'yukuhashi.xltx', kanda: 'kanda.xltx', miyako: 'miyako.xlsx', kouiki: 'kouiki.xlsx', fukuoka: 'fukuoka.xlsx', kitakyushu: 'kitakyushu.xlsx', kurume: 'kurume.xlsx', oita: 'oita.xlsx'};
const template = (key: ShinseiKey): Files => unzipSync(new Uint8Array(readFileSync(new URL(`../../src/tokutei/shinsei/${TEMPLATE_FILES[key]}`, import.meta.url))));
const KEYS: ShinseiKey[] = ['yukuhashi', 'kanda', 'miyako', 'kouiki', 'fukuoka', 'kitakyushu', 'kurume', 'oita'];
const textOf = (p: ReturnType<typeof shinseiPreview>[number]) => p.texts.map((t) => t.runs.map((r) => r.text).join('')).join('\n');

test('プレビュー：書き込むシートごとに1枚（行橋市・苅田町・みやこ町・広域連合）。書いた値が出る', () => {
  const sheets: Record<ShinseiKey, string[]> = {
    yukuhashi: ['用具・受領委任払', '委任状', '請求書', '完了写真'], // 請求書（市の 16392.xlsx）は 2026-11-17 から
    kanda: ['用具・受領委任払', '用具・支給申請　受領委任払 (2)', '委任状', '完了写真'],
    miyako: ['福祉用具購入受領委任払申請書', '福祉用具支給申請(受領委任）', '委任状', '納品確認写真用紙', '納品確認写真用紙 (2)'], // 委任状（様式第6号）は 2026-11-17 から
    kouiki: [KOUIKI_SHEETS.juryo, KOUIKI_SHEETS.photo],
    fukuoka: ['申請書'],
    // 北九州市：支給申請書（表・裏）と概要書（表・裏）。商品名は概要書に書く（支給申請書は種目ごとの金額）
    kitakyushu: ['支給申請書', '支給申請書（裏）', '概要書', '概要書（裏）'],
    // 久留米市：支給申請書・委任状（受領委任払用）・請求書・委任状（久留米市提出用）。大分市：支給申請書・委任状
    kurume: ['申請書', '委任状（受領委任払用）', '請求書', '委任状（提出用）'],
    oita: ['支給申請書', '委任状'],
  };
  for (const key of KEYS) {
    const pages = shinseiPreview(template(key), SHINSEI[key], shinseiValues(sale({insurer: key}), S));
    assert.deepEqual(
      pages.map((p) => p.sheet),
      sheets[key],
      key,
    );
    // 北九州市の支給申請書の裏（委任状）は、用紙の上半分だけの印刷範囲。行橋市の請求書は表の枠がなく、下線が4本だけ
    for (const p of pages) assert.ok(p.width > 400 && (p.height > 600 || p.sheet === '支給申請書（裏）') && p.texts.length > 5 && p.lines.length > (p.sheet === '請求書' ? 3 : 5), `${key} ${p.sheet} ${p.width}×${p.height}`);
    const first = textOf(pages[0]);
    assert.ok(first.includes('見本 花子') && first.includes('ミホン ハナコ'), key);
    // 大分市は品目名だけ（d83e91c「大分市の特定福祉用具申請書は品目名だけを転記する」）
    assert.ok((key === 'kitakyushu' ? textOf(pages[2]) : first).includes(key === 'oita' ? 'シャワーチェア' : 'シャワーチェア 見本A'), key);
  }
  // 丸で囲む欄（性別・元号）は、丸と同じ位置に1文字ずつ。丸の図形もある
  const yk = shinseiPreview(template('yukuhashi'), SHINSEI.yukuhashi, shinseiValues(sale(), S))[0];
  assert.ok(yk.texts.some((t) => t.marked && t.marked.chars.some((c) => c.ch === '女')));
  assert.ok(yk.shapes.filter((s) => s.kind === 'ellipse').length >= 3);
  // 原本はそのまま（プレビューを作っても書き込まれない）
  const t = template('yukuhashi');
  const before = Object.keys(t).length;
  shinseiPreview(t, SHINSEI.yukuhashi, shinseiValues(sale(), S));
  assert.equal(Object.keys(t).length, before);
});

test('印刷の画面のページの名前：「3枚目」ではなく書類の名前（ユーザーの指示「特定福祉用具の場合も委任状と出す」2026-12-25）', () => {
  const want: Record<ShinseiKey, string[]> = {
    yukuhashi: ['申請書', '委任状', '請求書', '写真'],
    kanda: ['事前申請書', '支給申請書', '委任状', '写真'],
    miyako: ['申請書', '支給申請書', '委任状', '写真①', '写真②'],
    kouiki: ['支給申請書', '写真'],
    fukuoka: ['申請書'],
    kitakyushu: ['支給申請書', '支給申請書（裏・委任状）', '概要書', '概要書（裏）'],
    kurume: ['申請書', '委任状', '請求書', '委任状（提出用）'],
    oita: ['支給申請書', '委任状'],
  };
  for (const key of KEYS) assert.deepEqual(printLabels(shinseiPreview(template(key), SHINSEI[key], shinseiValues(sale({insurer: key}), S))), want[key], key);
});

test('プレビュー：広域連合は支払方法の様式（償還払いなら償還払い用）。題名を押すと支払方法へ', () => {
  const pages = shinseiPreview(template('kouiki'), SHINSEI.kouiki, shinseiValues(sale({insurer: 'kouiki', payMethod: '償還払い'}), S));
  assert.deepEqual(
    pages.map((p) => p.sheet),
    [KOUIKI_SHEETS.shokan, KOUIKI_SHEETS.photo],
  );
  const text = textOf(pages[0]);
  assert.ok(text.includes('昭和15年3月15日生') && text.includes('見本居宅介護支援事業所'), text);
  assert.ok(pages[0].shapes.filter((s) => s.kind === 'ellipse').length === 2); // 性別・届出の有
  assert.ok(pages[0].texts.some((t) => t.marked && t.marked.chars.some((c) => c.ch === '女')));
  const fields = new Set(pages[0].fields.map((f) => f.field));
  for (const f of ['payMethod', 'kana', 'customer', 'insuredNo', 'birthDate', 'gender', 'zip', 'address', 'tel', 'items', 'reason', 'recorder'] as const) assert.ok(fields.has(f), f);
  // はみ出す1つの欄（申請者の氏名）は、下線の欄まで1つの押せる所に
  const name = pages[0].fields.find((f) => f.field === 'customer' && f.ref === 'J34');
  assert.ok(name && name.w > 150, JSON.stringify(name));
  // 受領委任払用：元号（昭）にも丸。委任状の氏名は自署なので押せる欄にしない
  const juryo = shinseiPreview(template('kouiki'), SHINSEI.kouiki, shinseiValues(sale({insurer: 'kouiki'}), S))[0];
  assert.equal(juryo.shapes.filter((s) => s.kind === 'ellipse').length, 3);
  assert.ok(juryo.texts.some((t) => t.marked && t.marked.chars.some((c) => c.ch === '昭')));
  assert.ok(!juryo.fields.some((f) => f.ref === 'L38'));
  // 届出の欄（2行：届出の有・無と居宅の事業所名）も1文字ずつ、丸と同じ計算の位置に（行ごとの高さ）
  const plan = juryo.texts.find((t) => t.ref === 'J21');
  const ys = new Set(plan?.marked?.chars.filter((c) => c.ch.trim()).map((c) => Math.round(c.cy)));
  assert.ok(plan?.marked?.chars.some((c) => c.ch === '有') && plan.marked.chars.some((c) => c.ch === '業') && ys.size === 2, JSON.stringify(plan?.marked?.chars.length));
});

test('プレビュー：書き込む欄はどれも、押すと入れる所へ行く（SHINSEI_LINKS にもれがない）', () => {
  for (const [key, payMethod] of [...KEYS.map((k) => [k, '受領委任払い'] as const), ['kouiki', '償還払い'] as const] as [ShinseiKey, PayMethod][]) {
    const v = shinseiValues(sale({insurer: key, carePlan: '有', payMethod}), S);
    const linked = new Set(SHINSEI_LINKS[key].flatMap((s) => s.links.flatMap(([, refs]) => refs.map((r) => `${s.sheet}!${r}`))));
    const missed: string[] = [];
    for (const w of SHINSEI[key].sheets(v)) {
      for (const [ref, val] of w.cells ?? []) if (val !== '' && !linked.has(`${w.sheet}!${ref}`)) missed.push(`${w.sheet}!${ref}`);
      for (const m of w.marks ?? []) if (!linked.has(`${w.sheet}!${m.cell}`)) missed.push(`${w.sheet}!${m.cell}`);
      if (w.block && !linked.has(`${w.sheet}!${w.block.cell}`)) missed.push(`${w.sheet}!${w.block.cell}`);
    }
    assert.deepEqual(missed, [], `${key} ${payMethod}`);
  }
});

test('プレビュー：式で事前申請書の値を出している欄（苅田町の支給申請書の氏名・番号など）も押せる', () => {
  const pages = shinseiPreview(template('kanda'), SHINSEI.kanda, shinseiValues(sale({insurer: 'kanda'}), S));
  const claim = pages.find((p) => p.sheet === '用具・支給申請　受領委任払 (2)')!;
  const fields = new Set(claim.fields.map((f) => f.field));
  for (const f of ['customer', 'kana', 'insuredNo', 'address', 'items'] as const) assert.ok(fields.has(f), f);
  // 日付の欄は押せない（入れる所がない。2026-10-28）
  for (const f of ['applyDate', 'deliveryDate', 'claimDate'] as const) assert.ok(!fields.has(f), f);
  // 式の値も出る（事前申請書の氏名）
  assert.ok(textOf(claim).includes('見本 花子'));
  // 欄の位置はページの中
  for (const f of claim.fields) assert.ok(f.x >= 0 && f.y >= 0 && f.x + f.w <= claim.width + 1 && f.y + f.h <= claim.height + 1, f.ref);
});

test('まだ入っていない所（プレビューの欄を薄い黄色に）：みやこ町は居宅サービス計画の届出・担当も', () => {
  const blank = sale({customer: '', kana: '', insuredNo: '', birthDate: '', gender: '', zip: '', address: '', tel: '', careLevel: '', careOffice: '', careManager: '', applyDate: '', deliveryDate: '', staff: '', items: []});
  const all = ['customer', 'kana', 'insuredNo', 'birthDate', 'gender', 'zip', 'address', 'tel', 'careLevel', 'items', 'reason', 'recorder'];
  assert.deepEqual([...missingFields(shinseiValues(blank, S), 'yukuhashi')].sort(), [...all].sort());
  assert.deepEqual([...missingFields(shinseiValues({...blank, insurer: 'miyako'}, S), 'miyako')].sort(), [...all, 'carePlan', 'staff'].sort());
  assert.deepEqual([...missingFields(shinseiValues(sale({carePlan: '有'}), S), 'miyako')], []);
  // 広域連合：要介護度の欄はなく、届出の有・無がある。記載者は居宅の事業所名（居宅介護支援事業所）だけを見る
  assert.deepEqual([...missingFields(shinseiValues({...blank, insurer: 'kouiki'}, S), 'kouiki')].sort(), [...all.filter((f) => f !== 'careLevel'), 'carePlan'].sort());
  assert.deepEqual([...missingFields(shinseiValues(sale({insurer: 'kouiki', careLevel: ''}), S), 'kouiki')], []);
  assert.deepEqual([...missingFields(shinseiValues(sale({insurer: 'kouiki', careOffice: '', carePlan: '有'}), S), 'kouiki')], ['recorder']);
  // 福岡市：性別・郵便番号・要介護度・記載者の欄はない。販売事業者（受任者）は設定の営業所と事業者番号（10けた）
  const fk = {...settingsForOffice(S, '福岡東営業所'), providerNo: '4000000001'};
  assert.deepEqual([...missingFields(shinseiValues({...blank, insurer: 'fukuoka'}, fk), 'fukuoka')].sort(), all.filter((f) => !['gender', 'zip', 'careLevel', 'recorder'].includes(f)).sort());
  assert.deepEqual([...missingFields(shinseiValues(sale({insurer: 'fukuoka'}), {...fk, providerNo: ''}), 'fukuoka')], ['seller']);
  // 行橋営業所の設定のまま：福岡市の申請書は福岡市の営業所になり、その営業所の事業者番号（営業所の一覧から。2026-11-05）が入る
  assert.deepEqual([...missingFields(shinseiValues(sale({insurer: 'fukuoka'}), S), 'fukuoka')], []);
  // 理由は商品のどれかに理由がなければ
  const noReason = sale({items: [item({id: 'a', name: '見本の杖', reason: ''})]});
  assert.deepEqual([...missingFields(shinseiValues(noReason, S), 'yukuhashi')], ['reason']);
});

test('プレビュー：福岡市は購入金額を「28,160」（記載例と同じ表示形式）・必要な理由は折り返し・丸は元号と在宅。欄を押すと入れる所へ', () => {
  const v = shinseiValues(sale({insurer: 'fukuoka', address: '福岡市中央区天神1丁目2-3'}), S);
  const [page] = shinseiPreview(template('fukuoka'), SHINSEI.fukuoka, v);
  const text = textOf(page);
  assert.ok(text.includes('28,160') && text.includes(String((28160 + 27808).toLocaleString('ja-JP'))), text);
  assert.ok(text.includes('福岡市　中央　区　天神1丁目2-3'));
  assert.ok(page.texts.some((t) => t.ref === 'E10' && t.wrap));
  assert.equal(page.shapes.filter((s) => s.kind === 'ellipse').length, 2);
  const fields = new Set(page.fields.map((f) => f.field));
  for (const f of ['customer', 'kana', 'insuredNo', 'birthDate', 'reason', 'seller', 'items', 'address', 'tel'] as const) assert.ok(fields.has(f), f);
  for (const f of page.fields) assert.ok(f.x >= 0 && f.y >= 0 && f.x + f.w <= page.width + 1 && f.y + f.h <= page.height + 1, f.ref);
});

test('プレビュー：見出しは自分の欄の中に出す（行橋市の完了写真の「被保険者番号」が左の氏名の欄＝式の欄にずれていた 2026-10-26）', () => {
  for (const s of [sale(), sale({customer: '', insuredNo: ''})]) {
    const pages = shinseiPreview(template('yukuhashi'), SHINSEI.yukuhashi, shinseiValues(s, S));
    const photo = pages.find((p) => p.texts.some((t) => t.runs.map((r) => r.text).join('').includes('納品確認写真用紙')))!;
    const at = (ref: string) => photo.texts.find((t) => t.ref === ref)!;
    const label = at('C2');
    const name = photo.fields.find((f) => f.field === 'customer' && f.ref === 'B2')!;
    assert.ok(label.x >= name.x + name.w - 0.5, `被保険者番号の見出し（x=${label.x}）が氏名の欄（右の端 ${name.x + name.w}）にかぶる`);
    assert.ok(Math.abs(label.x + label.w / 2 - (at('A2').x + at('A2').w + name.w + label.w / 2)) < 1); // 自分の欄のまん中
  }
});

// 種目及び商品名の欄：長い商品名は区切りの良い所で2行にして、種目の字を大きく（ユーザーの指示「項目名（入浴補助用具等）の文字が小さすぎる。
// 商品名が長くなった場合は、2段にしてもよい。（区切りの良いところ、シャワーチェアAir／コンパクトワンタッチ ブルー）」2026-11-01）。製造事業者名は1行のまま
test('プレビュー：種目及び商品名の長い商品名は区切りの良い所で2行・種目の字が大きくなる。メーカーは1行', () => {
  const long = 'シャワーチェアAir コンパクトワンタッチ ブルー';
  // 2行にした方が字が大きくなる様式だけ2行（広域連合は欄が低く、2行にしても大きくならないので1行のまま）
  for (const key of ['kanda', 'yukuhashi', 'miyako'] as ShinseiKey[]) {
    const one = sale({insurer: key, items: [item({id: 'a', name: long, maker: 'パナソニックエイジフリー（株）', category: '入浴補助用具', sub: '入浴用いす', listPrice: 32000})]});
    const page = shinseiPreview(template(key), SHINSEI[key], shinseiValues(one, S))[0];
    const label = page.texts.find((t) => t.runs.map((r) => r.text).join('').startsWith('入浴補助用具'));
    assert.ok(label, key);
    assert.equal(label.runs.map((r) => r.text).join(''), '入浴補助用具\nシャワーチェアAir\nコンパクトワンタッチ ブルー', key);
    if (key === 'kanda') assert.ok(label.runs[0].font.size >= 11.9, `${label.runs[0].font.size}`); // 苅田町は原本の 9pt のまま（前は 6.5pt）
    // 短い商品名なら1行のまま
    const short = sale({insurer: key, items: [item({id: 'a', name: '見本チェア', maker: '見本工業', category: '入浴補助用具', listPrice: 1000})]});
    const page2 = shinseiPreview(template(key), SHINSEI[key], shinseiValues(short, S))[0];
    assert.ok(page2.texts.some((t) => t.runs.map((r) => r.text).join('') === '入浴補助用具\n見本チェア'), key);
    // メーカーの欄は1行ずつ（2行にしない）
    assert.ok(page.texts.some((t) => /^パナソニックエイジフリー㈱\n/.test(t.runs.map((r) => r.text).join(''))), key);
  }
});

// ユーザーの指示「円がないので、円をつける。（みやこ町）」2026-12-04：申請書・支給申請書のプレビューの購入金額も「…円」
test('みやこ町：プレビューの購入金額に「円」が付く（申請書・支給申請書）', () => {
  const pages = shinseiPreview(template('miyako'), SHINSEI.miyako, shinseiValues(sale({insurer: 'miyako'}), S));
  for (const sheet of ['福祉用具購入受領委任払申請書', '福祉用具支給申請(受領委任）']) {
    const p = pages.find((x) => x.sheet === sheet);
    assert.ok(p, sheet);
    assert.match(textOf(p), /\d{1,3}(,\d{3})*円/, sheet);
  }
});
