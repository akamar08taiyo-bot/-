// 見積書の2つの書式（苅田町・行橋市・みやこ町用／広域連合用）に並べる行を作る。
// どちらも元の Excel と同じく、金額は ROUNDDOWN(数量×単価)。最後のページの下4行が 小計・諸経費・消費税・合計。
//   苅田町・行橋市・みやこ町用「工事費見積書兼工事費内訳書」：1ページ18行。施工費は「1式」
//   広域連合用「住宅改修内訳明細書」（福岡県介護保険広域連合の様式）：1ページ14行。施工費は「時間×1時間の単価（2,500円）」
// 備考・算出根拠は「定価8,000円（税抜）×0.8」。切って使う部材は 数量＝使う長さ÷1本の長さ（本）で書き、備考は「定価20,000円（4m）×0.8」、
// 2行目に mm で計算を書く（例：600mm÷4000mm＝0.15）。

import {cutToLength, estimatePlaceLines, estimateQty, isBlankRow, listPriceOf, priceRate, rowAmount, shikiriPrice} from './calc.ts';
import type {EstimateLine, EstimateRates} from './calc.ts';
import {normalize} from './priceImport.ts';
import {isOpenSlot} from './railSlots.ts';
import type {EstimateForm, Insurer, Job, Place, Row, Settings, ShinseiInfo, ShinseiMarks} from './types.ts';
import {num, yen} from './util.ts';
import {DEMO, DEMO_HIDDEN_INSURERS} from './demo/flag.ts';

export const FORM_IDS: EstimateForm[] = ['yukuhashi', 'kouiki'];

export const FORM_INFO: Record<EstimateForm, {name: string; title: string; perPage: number}> = {
  yukuhashi: {name: '苅田町・行橋市・みやこ町用', title: '工事費見積書兼工事費内訳書', perPage: 18},
  kouiki: {name: '広域連合用', title: '住宅改修内訳明細書', perPage: 14},
};

/** 合計の欄（小計・諸経費・消費税・合計）の行数 */
export const TOTAL_ROWS = 4;

/** 改修の種類（広域連合用の「改修の種類」①〜⑥、苅田町・行橋市・みやこ町用の「改修内容」）。どの箇所もこのどれかにあてはめる。
 *  「手すりの取付」ではなく「手すりの取り付け」と書く（ユーザーの指示、2026-10-21。申請書・内訳明細書・写真の用紙の原本の文字も同じにした） */
export const KINDS = ['手すりの取り付け', '段差の解消', '床材の変更', '扉の取替', '便器の取替', '付帯工事'];
/** 広域連合用の「改修箇所毎工事名称」に書く名前（元の見積書の「手すり取付」） */
const KIND_WORK = ['手すり取付', '段差解消', '床材変更', '扉取替', '便器取替', '付帯工事'];
/**
 * 申請書（改修の内容の行・平面図の工事内容・写真報告書の改修の内容）に書く改修の種類の名前は、保険者の様式の言葉に合わせる
 * （ユーザーの指示「福岡市は、手すりの取り付けが手すり取付になっています。各保険者にあわせてください」2026-10-29）。
 * 北九州市は事前届出書の改修の内容の行の見出し（□手すり取付・□床材等の変更…）、福岡市は支給申請書（様式第21号）の改修の内容の行の見出し。
 * 苅田町・行橋市・みやこ町・広域連合は KINDS のまま（原本の文字も「手すりの取り付け」に直してある。2026-10-21）。見積書は保険者によらず KINDS
 */
const SHINSEI_KINDS: Partial<Record<Insurer, string[]>> = {
  kitakyushu: ['手すり取付', '段差の解消', '床材等の変更', '引き戸等への扉の取替え', '洋式便器等への取替え', '付帯工事'],
  fukuoka: ['手すりの取付け', '段差の解消', '床又は通路面の材料変更', '引き戸等への扉の取替え', '洋式便器等への取替え', '付帯工事'],
  // 久留米市：事前承認申請書・支給申請書の改修の内容の□の見出し
  kurume: ['手すりの取り付け', '段差の解消', '床または通路面材料の変更', '引き戸等への扉の取替', '洋式便所等への便器の取替', '付帯工事'],
  // 飯塚市：事前承認願書・支給申請書の改修内容の□の見出し（写真添付用紙の工事種別は「①手すりの取付」〜「⑥その他①～⑤に付帯する工事」）
  iizuka: ['手すりの取付', '段差の解消', '床等の材料の変更', '引き戸等への扉の取替え', '洋式便器等への便器の取替え', '付帯工事'],
  // 大分市：支給申請兼施工承認申請書の改修の内容の行の見出し（③は「滑りの防止及び移動の円滑化等のための床材の変更」、⑥は「その他上記の住宅改修に付帯して
  // 必要となる住宅改修」。改修の内容・写真の用紙の工事種類に書くので短く）
  oita: ['手すりの取付け', '段差の解消', '床材の変更', '引き戸等への扉の取替え', '洋式便器等への便器の取替え', '付帯工事'],
};
/** 保険者の申請書に書く改修の種類の名前（①〜⑥の順） */
export const shinseiKindNames = (insurer: Insurer | ''): string[] => (insurer && SHINSEI_KINDS[insurer]) || KINDS;

/** 保険者（申請書を出す先）。苅田町・行橋市・みやこ町は見積書の書式が同じ。申請書は保険者ごとに違う */
// （株）イヤーズ デモアプリでは久留米市・飯塚市・大分市を出さない（demo/flag.ts の DEMO_HIDDEN_INSURERS）
export const INSURER_IDS: Insurer[] = (['kanda', 'yukuhashi', 'miyako', 'kouiki', 'fukuoka', 'kitakyushu', 'kurume', 'iizuka', 'oita'] as Insurer[]).filter((i) => !DEMO_HIDDEN_INSURERS.includes(i));

export const INSURER_INFO: Record<Insurer, {name: string; form: EstimateForm; area: string}> = {
  kanda: {name: '苅田町', form: 'yukuhashi', area: '苅田町'},
  yukuhashi: {name: '行橋市', form: 'yukuhashi', area: '行橋市'},
  miyako: {name: 'みやこ町', form: 'yukuhashi', area: 'みやこ町'},
  kouiki: {name: '広域連合', form: 'kouiki', area: '築上町・豊前市・上毛町・吉富町'}, // 福岡県介護保険広域連合
  // 福岡市（2026-10-29。様式第21号・第22号の2。見積書は書式の決まりがない＝「見積書（工事費内訳書）」なので、苅田町・行橋市・みやこ町と同じ書式）
  fukuoka: {name: '福岡市', form: 'yukuhashi', area: '福岡市'},
  // 北九州市（2026-10-29）：市の「①工事費見積書」は苅田町・行橋市・みやこ町の見積書と同じ表（改修内容・改修場所（写真No.）・内容・数量・単価・金額・
  // 介護保険対象部分・対象外金額・備考）。市の記入例にも「上記の見積書の内容が記載されていれば、任意のものでもかまいません」
  kitakyushu: {name: '北九州市', form: 'yukuhashi', area: '北九州市'},
  // 久留米市（2026-11-02）：工事費内訳書は市の「参考様式」なので、見積書は苅田町・行橋市・みやこ町と同じ書式（全体と介護保険の対象部分を並べた表）
  kurume: {name: '久留米市', form: 'yukuhashi', area: '久留米市'},
  // 飯塚市（2026-11-02）：内訳書は市の様式もあるが、見積書は苅田町・行橋市・みやこ町と同じ書式（全体と介護保険の対象部分を並べた表）
  iizuka: {name: '飯塚市', form: 'yukuhashi', area: '飯塚市'},
  // 大分市（2026-11-04）：見積書は市の様式がない（申請書の注意「見積書…を添付」）ので、苅田町・行橋市・みやこ町と同じ書式（全体と介護保険の対象部分を並べた表）
  oita: {name: '大分市', form: 'yukuhashi', area: '大分市'},
};

/** 申請書で丸で囲む項目の名前と、選べる値（申請書に並んでいる順） */
export const MARK_INFO: {[K in keyof ShinseiMarks]: {label: string; options: Exclude<ShinseiMarks[K], ''>[]}} = {
  gender: {label: '性別', options: ['男', '女']},
  era: {label: '生年月日の元号', options: ['明治', '大正', '昭和']},
  care: {label: '要介護状態区分', options: ['要支援1', '要支援2', '要介護1', '要介護2', '要介護3', '要介護4', '要介護5']},
  renovated: {label: '現在までの改修状況', options: ['有', '無']},
};
export const MARK_KEYS = Object.keys(MARK_INFO) as (keyof ShinseiMarks)[];
export const NO_MARKS: ShinseiMarks = {gender: '', era: '', care: '', renovated: ''};
/** 申請書の項目が何も入っていないとき */
export const NO_SHINSEI: ShinseiInfo = {
  ...NO_MARKS,
  kana: '',
  birthY: '',
  birthM: '',
  birthD: '',
  zip: '',
  phone: '',
  owner: '',
  relation: '',
  reasonOffice: '',
  reasonName: '',
  start: '',
  end: '',
  cost: null,
  careFrom: '',
  careTo: '',
  insurerNo: '',
  burden: '',
};
/** 生年月日の元号：選んでいなければ昭和（ユーザーの指示「昭和がデフォルトにする」、2026-10-21。介護保険を使う方は昭和の生まれが多い）。
 *  保存する値は選んだときだけ（空のまま）にして、画面・申請書に出すときにこれで決める */
export const eraOf = (info: Pick<ShinseiInfo, 'era'>): Exclude<ShinseiInfo['era'], ''> => info.era || '昭和';
/** 申請書の項目が1つでも入っているか */
export const hasShinseiInfo = (info: ShinseiInfo | undefined) =>
  !!info && Object.entries(info).some(([k, v]) => (k === 'cost' ? v !== null : typeof v === 'string' && v.trim() !== ''));
/**
 * 住宅改修申請書に何も入っていない（お客様の情報・改修の箇所・申請書の項目・平面図の図がない）。「📗 Excelで保存」「✉ メールで送付」（DocsDialog.tsx）では選べないようにする
 * （ユーザーの指示「まとめて保存の場合でも、全くの白紙の申請書や見積もりはチェックから外す」2026-10-26。特定福祉用具の申請書だけ作っている様邸など）
 */
export const isBlankShinsei = (job: Pick<Job, 'customer' | 'insuredNo' | 'address' | 'places' | 'shinsei' | 'planPhoto'>) =>
  !job.customer.trim() && !job.insuredNo.trim() && !job.address.trim() && job.places.length === 0 && !hasShinseiInfo(job.shinsei) && !job.planPhoto;

/** 住所の市町村から保険者を決める。分からなければ null */
export function insurerForAddress(address: string): Insurer | null {
  const i = insurerByAddress(address);
  return i && !DEMO_HIDDEN_INSURERS.includes(i) ? i : null;
}
function insurerByAddress(address: string): Insurer | null {
  const a = normalize(address);
  if (/苅田町/.test(a)) return 'kanda';
  if (/行橋市/.test(a)) return 'yukuhashi';
  if (/みやこ町/.test(a)) return 'miyako';
  if (/築上町|豊前市|上毛町|吉富町/.test(a)) return 'kouiki';
  if (/福岡市/.test(a)) return 'fukuoka';
  if (/北九州市/.test(a)) return 'kitakyushu';
  if (/久留米市/.test(a)) return 'kurume';
  if (/飯塚市/.test(a)) return 'iizuka';
  if (/大分市/.test(a)) return 'oita';
  return null;
}

/** 住所の市町村から書式を決める（築上町・豊前市・上毛町・吉富町は広域連合の様式、苅田町・行橋市・みやこ町はもう一方）。分からなければ null */
export function formForAddress(address: string): EstimateForm | null {
  const i = insurerForAddress(address);
  return i ? INSURER_INFO[i].form : null;
}

/**
 * 様邸の保険者：選んであればそれ、なければ住所から（書式と食い違わないときだけ）、広域連合用の書式なら広域連合。
 * 苅田町・行橋市・みやこ町用の書式で住所から分からなければ ''（見積書の画面で選ぶ）
 */
export function jobInsurer(job: Pick<Job, 'insurer' | 'form' | 'address'>): Insurer | '' {
  if (job.insurer) return job.insurer;
  const byAddress = insurerForAddress(job.address);
  if (byAddress && (!job.form || INSURER_INFO[byAddress].form === job.form)) return byAddress;
  return job.form === 'kouiki' ? 'kouiki' : '';
}

export function canImportOitaEstimate(officeName: string, insurer: Insurer | '' = ''): boolean {
  return !DEMO && (officeName.trim() === '大分営業所' || insurer === 'oita');
}

/** 様邸の見積書の書式：保険者を選んであればその書式、なければ選んだ書式、住所から、それでも分からなければ設定の書式 */
export function jobForm(job: Pick<Job, 'insurer' | 'form' | 'address'>, s: Pick<Settings, 'estimateForm'>): EstimateForm {
  if (job.insurer) return INSURER_INFO[job.insurer].form;
  return job.form || formForAddress(job.address) || s.estimateForm;
}

/**
 * 営業所のある市の保険者（北九州市・福岡市の営業所。設定の営業所の住所から）。ほかの営業所は null。
 * 北九州市・福岡市の見積書は苅田町・行橋市・みやこ町と同じ書式なので、その営業所では書式の名前をその市の名前で出す
 * （ユーザーの指示「北九州の事業所の場合は、デフォルトが北九州と広域の様式」2026-10-29。前は北九州の営業所でも「苅田町・行橋市・みやこ町用」と出ていた）
 */
export function officeInsurer(s: Partial<Pick<Settings, 'address'>>): Insurer | null {
  const i = insurerForAddress(s.address ?? '');
  return i === 'kitakyushu' || i === 'fukuoka' ? i : null;
}

/** 書式の名前（北九州市・福岡市の営業所では、苅田町・行橋市・みやこ町用の書式を「北九州市用」「福岡市用」と出す） */
export function formLabel(form: EstimateForm, s: Partial<Pick<Settings, 'address'>>): string {
  const o = officeInsurer(s);
  return form === 'yukuhashi' && o ? `${INSURER_INFO[o].name}用` : FORM_INFO[form].name;
}

/** 一覧などに出す保険者の名前（分からなければ書式の名前） */
export function insurerLabel(job: Pick<Job, 'insurer' | 'form' | 'address'>, s: Pick<Settings, 'estimateForm'> & Partial<Pick<Settings, 'address'>>): string {
  const i = jobInsurer(job);
  return i ? INSURER_INFO[i].name : formLabel(jobForm(job, s), s);
}

/** ①〜⑳（21からは (21)） */
export function circled(n: number): string {
  return n >= 1 && n <= 20 ? String.fromCharCode(0x2460 + n - 1) : `(${n})`;
}

/** 箇所の改修内容（苅田町・行橋市・みやこ町用）・工事名称（広域連合用）。改修の種類から決まる */
export function placeWork(place: Pick<Place, 'kind'>, form: EstimateForm): string {
  return (form === 'kouiki' ? KIND_WORK : KINDS)[place.kind - 1] || '';
}

/** 見積書から外した箇所（申請書だけに出す。`Place.estimateOff`）。行が入れば見積書に戻る */
export const offEstimate = (p: Pick<Place, 'estimateOff' | 'rows'>): boolean => !!p.estimateOff && p.rows.length === 0;

/** 見積書のいちばん下の箇所の番号（見積書から外した箇所はとばす）。なければ -1 */
export function lastEstimateIndex(job: Pick<Job, 'places'>): number {
  for (let i = job.places.length - 1; i >= 0; i--) if (!offEstimate(job.places[i])) return i;
  return -1;
}

/**
 * 箇所ごとの写真番号（申請書の写真貼付用紙の番号。見積書の改修場所の①②も同じ）：見積書に出る箇所（行のあるもの）と、見積書から外した申請書だけの箇所。
 * 入れていなければその順番。見積書から外した箇所も番号を持つので、見積書は ①③ のように番号がとぶことがある（申請書の写真の番号のまま）
 */
export function photoNumbers(job: Pick<Job, 'places'>, rates: EstimateRates): Map<string, number> {
  const out = new Map<string, number>();
  const shown = job.places.filter((p) => offEstimate(p) || shownLines(p, rates).length > 0);
  // 手で入れた番号（取り込んだ見積書の⑤など）は、順番の番号にはとばす（前は箇所を足すと、順番の⑦と手で入れた⑦が2つになった。
  // ユーザーの指摘「①が勝手に7番目に動いていたり」2026-12-01。同じ番号がなければ今までと同じ）
  const fixed = new Set(shown.flatMap((p) => (p.photo > 0 ? [p.photo] : [])));
  let n = 0;
  for (const p of shown) {
    n++;
    if (p.photo > 0) {
      out.set(p.id, p.photo);
      continue;
    }
    while (fixed.has(n)) n++;
    out.set(p.id, n);
  }
  return out;
}

/**
 * 番号の出ている箇所の番号を、手で入れた番号（photo）にする（並べ直したり箇所を消したりしても、ほかの箇所の番号が動かないように）
 */
export function pinPhotoNumbers(places: Place[], rates: EstimateRates): Place[] {
  const nums = photoNumbers({places}, rates);
  return places.map((p) => {
    const n = nums.get(p.id);
    return n === undefined || p.photo === n ? p : {...p, photo: n};
  });
}

/**
 * 番号の出ている箇所を番号の順に並べる（見積書・申請書の箇所の順番も番号の順。番号の出ていない箇所はその場所のまま。同じ番号どうしは今の順）。
 * 番号は先に pinPhotoNumbers で手で入れた番号にしておく（並べると、手で入れていない箇所の番号＝箇所の順番が変わるので）
 */
export function sortByPhotoNumber(places: Place[], rates: EstimateRates): Place[] {
  const nums = photoNumbers({places}, rates);
  const slots = places.flatMap((p, i) => (nums.has(p.id) ? [i] : []));
  const sorted = slots.map((i) => places[i]).sort((a, b) => nums.get(a.id)! - nums.get(b.id)!);
  if (sorted.every((p, i) => p === places[slots[i]])) return places;
  const out = places.slice();
  slots.forEach((slot, i) => {
    out[slot] = sorted[i];
  });
  return out;
}

/**
 * 番号の出ている箇所を order の順に並べ、番号（numbers。小さい順）を上から振り直す（番号の出ていない箇所はその場所のまま）。
 * 箇所の順番と番号がいつも同じになる（見積書・申請書の改修の内容・写真貼付用紙・平面図の番号がそろう）
 */
function placeInOrder(places: Place[], order: Place[], numbers: number[], rates: EstimateRates): Place[] {
  const nums = photoNumbers({places}, rates);
  const slots = places.flatMap((p, i) => (nums.has(p.id) ? [i] : []));
  // 同じ番号が2つあれば、うしろの方から1つずつ送る（③③④ → ③④⑤）。前はそのままで、番号を選び直しても2つとも同じ番号になり、直せなかった
  const own = numbers.slice();
  for (let i = 1; i < own.length; i++) if (own[i] <= own[i - 1]) own[i] = own[i - 1] + 1;
  const out = places.slice();
  slots.forEach((slot, i) => {
    out[slot] = order[i].photo === own[i] ? order[i] : {...order[i], photo: own[i]};
  });
  return out;
}
/** 番号の順に並んでいて、同じ番号がないか */
function inNumberOrder(places: Place[], rates: EstimateRates): boolean {
  const nums = [...photoNumbers({places}, rates).values()];
  return nums.every((n, i) => i === 0 || n > nums[i - 1]);
}
/**
 * 2台（2つのタブ）で同時に直した箇所をまとめたあと（merged）の番号をそろえる：片方で番号を入れ替え、もう片方で箇所を消す・足す・入れ替えると、
 * 同じ番号が2つになったり、順番が番号の順でなくなったりして、写真の下の寸法と申請書の改修の内容の寸法がちがって見えた（2026-12-25）。
 * まとめる前がどちらもそろっていたときだけ直す（取り込んだ見積書の番号など、もとからの並びは変えない）
 */
export function tidyMergedPlaces(merged: Place[], mine: Place[], theirs: Place[], rates: EstimateRates): Place[] {
  if (inNumberOrder(merged, rates) || !inNumberOrder(mine, rates) || !inNumberOrder(theirs, rates)) return merged;
  const order = numberedInOrder(merged, rates);
  const nums = photoNumbers({places: merged}, rates);
  return placeInOrder(merged, order, order.map((p) => nums.get(p.id)!), rates);
}
/** 番号の出ている箇所を、いまの番号の順に（同じ番号どうしは今の順） */
function numberedInOrder(places: Place[], rates: EstimateRates): Place[] {
  const nums = photoNumbers({places}, rates);
  return places.filter((p) => nums.has(p.id)).sort((a, b) => nums.get(a.id)! - nums.get(b.id)!);
}

/**
 * 箇所を k 番目に動かす（申請書の箇所の番号を選び直す・見積書の改修場所に番号を打つ）。その箇所を抜いて k 番目に入れ、あいだの箇所は1つずつずれる
 * （ユーザーの指示「写真8を写真１にもってきたとき、箇所、長さ、見積もりの長さなど、全て写真１にもってくる。もともと写真１にあったものは写真２に
 * 全ての内容をずらすようにする」2026-12-07。前は ①⇔⑧ の入れ替えで、番号と順番が合わなくなることがあり「ぐちゃぐちゃになる」）。
 * 番号は、いまある番号を上から振り直す。写真・撮影日・書き込み・寸法・見積書の行は箇所が持っているので一緒に動く
 */
export function renumberPlace(places: Place[], id: string, k: number, rates: EstimateRates): Place[] {
  const order = numberedInOrder(places, rates);
  const from = order.findIndex((p) => p.id === id);
  if (from < 0 || !(k >= 1)) return places;
  const nums = photoNumbers({places}, rates);
  const old = nums.get(id)!;
  if (old === k) return places;
  // 番号のあつまり：k がいまある番号なら変えない（①〜⑧のまま、あいだがずれる）。空いた番号（③までしかないのに⑤、②からなのに①）なら、
  // 動かす箇所の番号だけ k にかえる（ほかの箇所の番号は変えない）
  const all = [...nums.values()];
  const numbers = (all.includes(k) ? all : all.map((n) => (n === old ? k : n))).sort((x, y) => x - y);
  const [moved] = order.splice(from, 1);
  order.splice(numbers.indexOf(k), 0, moved);
  const out = placeInOrder(places, order, numbers, rates);
  return out.every((p, i) => p === places[i]) ? places : out;
}

/**
 * 2つの箇所の写真番号を入れ替える（ユーザーの指示「写真番号の1と2を簡単に入れ替える」。①勝手口・②浴室 → ①浴室・②勝手口）。
 * 写真・撮影日・向き・見積書の行は箇所が持っているので一緒に動く。番号は上から振り直す（placeInOrder。順番と番号がずれない）
 */
export function swapPhotoNumbers(places: Place[], a: string, b: string, rates?: EstimateRates): Place[] {
  const i = places.findIndex((p) => p.id === a);
  const k = places.findIndex((p) => p.id === b);
  if (i < 0 || k < 0 || i === k) return places;
  if (rates) {
    const order = numberedInOrder(places, rates);
    const x = order.findIndex((p) => p.id === a);
    const y = order.findIndex((p) => p.id === b);
    if (x >= 0 && y >= 0) {
      const numbers = [...photoNumbers({places}, rates).values()].sort((p, q) => p - q);
      [order[x], order[y]] = [order[y], order[x]];
      return placeInOrder(places, order, numbers, rates);
    }
  }
  const out = places.slice();
  out[i] = {...places[k], photo: places[i].photo};
  out[k] = {...places[i], photo: places[k].photo};
  return out;
}

// 金額のない施工費の行は出さない
/**
 * 印刷・Excel に出す行：金額のない施工費の行と、入れなかった空きの行（申請書で箇所を入れたときの「手すり」「施工費」など。railSlots.ts）はのぞく。
 * 空きの行しかない箇所は1行だけ（改修内容・改修場所を出す。前の空白の行1つと同じ）
 */
function shownLines(place: Pick<Place, 'rows'>, rates: EstimateRates): EstimateLine[] {
  const all = estimatePlaceLines(place, rates).filter((l) => l.kind === 'material' || l.amount !== 0);
  const open = (l: EstimateLine) => l.kind === 'material' && isOpenSlot(l.row);
  const kept = all.filter((l) => !open(l));
  return kept.length > 0 ? kept : all.slice(0, 1);
}

/** 部材の「内容（規格・範囲）」：メーカー 品番 品名（切って使う部材の長さの計算は備考・算出根拠に書く） */
/** 英字の名前でも消さないメーカー名（大文字4字以上でも残す） */
const KEEP_LATIN = new Set(['TOTO', 'LIXIL', 'INAX', 'DAIKEN', 'PANASONIC', 'NAKA', 'KAWAJUN', 'YAMAHA', 'TOSTEM', 'CLEANUP', 'TAKARA']);

/**
 * 見積書の品名（内容）から、大文字の英字だけのシリーズ名（マツ六の「BAUHAUS」など。4字以上）を外す（ユーザーの指示「BAUHAUS　見積もり名に
 * このような文字が入っている場合はなくす。見積もりから文字がはみ出ている」2026-11-03）。品番（BD-132・HDD7-4000 のような数字や記号の入ったもの）・
 * 色の略号（LBR など3字まで）・メーカー名（TOTO・LIXIL など）は残す。部材リストの名前・発注書はそのまま
 */
export function estimateName(name: string): string {
  const words = name.split(/([\s\u3000]+)/);
  const out = words.filter((w) => {
    const n = w.normalize('NFKC');
    return !(/^[A-Z]{4,}$/.test(n) && !KEEP_LATIN.has(n));
  });
  return out.join('').replace(/[ \u3000]{2,}/g, ' ').trim();
}

export function materialText(r: Row): string {
  const base = [r.maker, r.code, estimateName(r.name)].map((x) => x.trim()).filter(Boolean).join(' ') || '材料費';
  return r.lengthCm > 0 && !cutToLength(r) ? `${base}（長さ${num(r.lengthCm)}cm）` : base;
}

// 単位のない部材のうち「本」で数える既製品の手すり（TOTO のインテリア・バー、手すり棒・パイプ）。手すりの部品はのぞく
const READY_MADE_BAR = /手すり|てすり|バー|丸棒|パイプ/;
const BAR_PARTS = /ブラケット|キャップ|ジョイント|金具|受け|ベース|カバー|エンド|スタンド|支柱|アダプター|スペーサー|ソケット|ホルダー|チーズ|エルボ|プレート|ビス|ネジ|ねじ/;

/**
 * 見積書の単位。切って使う部材は「本」。部材リストに単位のない部材（単位の列のないメーカーの表から取り込んだもの）は、
 * 既製品の手すり（TOTO「インテリア・バーF Lタイプ」など）なら「本」。手で入れた単位があればそれ
 */
export function rowUnit(r: Row): string {
  if (cutToLength(r)) return '本';
  const name = normalize(r.name);
  return r.unit.trim() || (READY_MADE_BAR.test(name) && !BAR_PARTS.test(name) ? '本' : '');
}

/** 切って使う部材の数量の計算。長さは mm を付けて書く（例：60cm を 4m から → 600mm÷4000mm＝0.15、同じ長さを2本なら 600mm÷4000mm×2＝0.3）。切らない部材は '' */
export function cutCalc(r: Row): string {
  if (!cutToLength(r)) return '';
  const mm = (n: number) => String(Math.round(n * 100) / 100);
  const times = r.qty !== 1 ? `×${num(r.qty)}` : '';
  return `${mm(r.lengthCm * 10)}mm÷${mm(r.pieceLengthM * 1000)}mm${times}＝${num(estimateQty(r), 3)}`;
}

/** 施工費の金額を「時間×1時間の単価」で書けるときの時間（小数2けたで割り切れるとき。0.8時間×2,500円＝2,000円）。書けなければ null */
export function workHours(amount: number, hourRate: number): number | null {
  if (!(hourRate > 0) || amount <= 0) return null;
  const hours = Math.round((amount / hourRate) * 100) / 100;
  return Math.abs(hours * hourRate - amount) < 1e-6 ? hours : null;
}

export type FormLine = {
  place: number; // 何番目の箇所か
  placeId: string;
  rowId: string; // 見積書で手で直した値を持つ行（部材の行。施工費のまとまりはその最初の手間の行）
  rowIds: string[]; // この1行のもとになった入力の行（左の入力と見積書の行をつなぐ）
  excludeId: string; // 介護保険の対象外かどうかを持つ行（部材のすぐ下の施工費は、上の部材の行）
  isWork: boolean; // 施工費のまとまり
  first: boolean; // 箇所の最初の行（箇所名・工事名称・写真番号・改修の種類を出す）
  placeName: string;
  work: string; // 工事名称（苅田町・行橋市・みやこ町用は改修内容）。改修の種類から
  kind: number; // 改修の種類 1〜6
  photo: number; // 写真番号
  mark: '材' | '手' | ''; // 広域連合用の「材／手」（手で直していれば Row.estMark。空白の行は直していなければ空）
  text: string; // 内容（規格・範囲）／部材・仕様（手で直していればそれ）
  autoText: string; // 手で直していないときの内容
  qty: number;
  unit: string;
  unitPrice: number;
  roundAmount?: boolean;
  amount: number;
  excluded: boolean; // 介護保険の対象外
  listPrice: number; // 定価（備考・算出根拠の「定価8,000円×0.8」）。施工費は 0
  rate: number | null; // 単価＝定価×この率のとき（見積の単価を手で入れた行・定価のない行は null）
  cut: string; // 切って使う部材の数量の計算（600mm÷4000mm＝0.15）。ほかは ''
  piece: number; // 切って使う部材の1本の長さ（m。備考の「定価20,000円（4m）」）。ほかは 0
  hourly: boolean; // 施工費を「時間×1時間の単価」で書いた行
  note: string | null; // 備考（定価等）・算出根拠を手で直したとき（改行で行を分ける）
  manualAmount: boolean; // 施工費の金額を見積書で手で直した
  blank: boolean; // 何も入っていない部材の行（空白の行として出す。数量・単価・金額も出さない）
  slot?: string; // 空きの行の名前（「手すり」「施工費」など。空白の行のときだけ。見積書の画面に薄い字で出す。railSlots.ts）
  isNew?: boolean; // 見積書に直接入力するときの、いちばん下の空いた行
  memo?: {text: string; red: boolean; bold?: boolean}; // 明細の下の介護保険の内訳の行（careLines.ts）。文字だけを左の欄に書く。red は赤字（利用者負担）
  // 仕切（見積書に直接入力する画面の右の「仕切単価」の欄だけ。印刷・Excel には出さない）：部材は仕切価格（1つ・1本あたり）、
  // 施工費のまとまりは手間の仕切の合計（仕切り計算表の手間と同じ 仕切×箇所数）。0 なら空欄
  cost?: number;
};

/** all：金額のない施工費の行も出す（見積書に直接入力するとき。まだ金額を入れていない行も直せるように） */
export function formLines(job: Pick<Job, 'places'> & Partial<Pick<Job, 'insurer' | 'form' | 'address'>>, s: Pick<Settings, 'estimateRate' | 'estimateLaborRate' | 'estimateHourRate'> & Partial<Pick<Settings, 'officeName'>>, form: EstimateForm, opts: {all?: boolean} = {}): FormLine[] {
  const photos = photoNumbers(job, s);
  const out: FormLine[] = [];
  const external = canImportOitaEstimate(s.officeName ?? '', jobInsurer({insurer: job.insurer, form: job.form ?? '', address: job.address ?? ''}));
  job.places.forEach((place, pi) => {
    // 以前に申請書から作られた空き行も、取り込んだ明細が入るまでは表示しない。
    if (external && place.rows.every(isBlankRow)) return;
    (opts.all ? estimatePlaceLines(place, s) : shownLines(place, s)).forEach((l, i) => {
      const base = {
        place: pi,
        placeId: place.id,
        first: i === 0,
        placeName: place.name.trim(),
        work: placeWork(place, form),
        kind: place.kind,
        photo: photos.get(place.id) ?? 0,
        excluded: l.excluded,
      };
      if (l.kind === 'material') {
        const r = l.row;
        const blank = isBlankRow(r);
        const auto = blank ? '' : materialText(r);
        out.push({
          ...base,
          rowId: r.id,
          rowIds: [r.id],
          excludeId: r.id,
          isWork: false,
          mark: r.estMark ?? (blank ? '' : '材'),
          text: r.estText ?? auto,
          autoText: auto,
          qty: l.qty,
          unit: rowUnit(r),
          unitPrice: l.unitPrice,
          roundAmount: r.estRound,
          amount: l.amount,
          listPrice: listPriceOf(r), // 定価が空欄なら 仕切価格×1.25
          // 掛け率：自動の単価は設定の率（0.8）、手で入れた単価は 単価÷定価（5,600円÷8,000円＝×0.7。割り切れなければ書かない）
          rate: listPriceOf(r) > 0 ? (r.estPrice === null ? s.estimateRate : priceRate(listPriceOf(r), r.estPrice)) : null,
          cut: cutCalc(r),
          piece: cutToLength(r) ? r.pieceLengthM : 0,
          hourly: false,
          note: r.estNote,
          manualAmount: false,
          blank,
          cost: blank ? 0 : shikiriPrice(r),
          ...(blank && r.slot ? {slot: r.slot} : {}),
        });
        return;
      }
      // 広域連合用は「0.8時間×2,500円＝2,000円」のように時間で書く。時間が小数2けたで割り切れないときは「1式」
      const hours = form === 'kouiki' ? workHours(l.amount, s.estimateHourRate) : null;
      const hourly = hours !== null;
      const head = l.rows[0];
      const auto = l.afterMaterial ? '同上施工費' : '施工費';
      out.push({
        ...base,
        rowId: head.id,
        rowIds: l.rows.map((r) => r.id),
        excludeId: l.owner?.id ?? head.id,
        isWork: true,
        mark: head.estMark ?? '手',
        text: head.estText ?? auto,
        autoText: auto,
        qty: hours ?? 1,
        unit: hourly ? '時間' : '式',
        unitPrice: hourly ? s.estimateHourRate : l.amount,
        amount: l.amount,
        listPrice: 0,
        rate: null,
        cut: '',
        piece: 0,
        hourly,
        note: head.estNote,
        manualAmount: head.estAmount !== null,
        blank: false,
        cost: l.rows.reduce((n, r) => n + rowAmount(r), 0),
      });
    });
  });
  return out;
}

/**
 * 見積書に直接入力するときの、いちばん下の空いた行（打ち込むと行が増える）。
 * 最後の箇所に行がなければ、その箇所の名前・改修の種類・写真番号を出す（そこに入る）。mark は広域連合用の「材／手」
 */
export function sheetNewLine(job: Pick<Job, 'places'>, lines: FormLine[], form: EstimateForm, mark: '材' | '手' = '材', external = false): FormLine {
  const at = external ? -1 : lastEstimateIndex(job); // 見積書から外した箇所（申請書だけの箇所）はとばす
  const last = at >= 0 ? job.places[at] : undefined;
  const pending = last && last.rows.length === 0 ? last : null;
  // 写真番号は見積書に出る箇所と申請書だけの箇所の数のつぎ（photoNumbers と同じ数え方）
  const shownPlaces = new Set(lines.map((l) => l.placeId)).size + job.places.filter(offEstimate).length;
  return {
    place: pending ? at : 1e6, // 前の箇所とは別のまとまり（ページの送りに巻き込まない）
    placeId: pending?.id ?? '',
    rowId: '',
    rowIds: [],
    excludeId: '',
    isWork: mark === '手',
    first: pending !== null,
    placeName: pending?.name.trim() ?? '',
    work: pending ? placeWork(pending, form) : '',
    kind: pending?.kind ?? 1,
    photo: pending ? (pending.photo > 0 ? pending.photo : shownPlaces + 1) : 0,
    mark,
    text: '',
    autoText: '',
    qty: 0,
    unit: '',
    unitPrice: 0,
    amount: 0,
    excluded: false,
    listPrice: 0,
    rate: null,
    cut: '',
    piece: 0,
    hourly: false,
    note: null,
    manualAmount: false,
    blank: false,
    isNew: true,
  };
}

/**
 * 手で直していないときの備考（定価等・苅田町・行橋市・みやこ町用）／算出根拠（広域連合用）。1行ずつ。
 * 部材は「定価8,000円（税抜）×0.8」（見積の単価を手で入れた行は 単価÷定価の率。5,600円なら ×0.7。割り切れなければ率を付けない）。
 * 切って使う部材は「定価20,000円（4m）×0.8」（かっこは1本の長さ）と、2行目に「600mm÷4000mm＝0.15」。
 * 算出根拠は対象工事部分の欄なので、介護保険の対象外の行は空。時間で書いた施工費は「1時間2,500円×1.2時間」
 * （ユーザーの指示「広域連合の見積もりでは、備考欄、例 1時間2500円×1.2時間みたいな感じで記載」2026-10-27。前は「1時間2,500円」だけ）。
 * 字の大きさは定価の行と同じ（「時間の備考も、他の定価2330（税抜）×0.8などと同様の文字の大きさにする」2026-10-27。前は 11pt の明朝・2行）
 */
export function autoNote(l: FormLine, form: EstimateForm, hourRate: number): string[] {
  if (form === 'kouiki' && l.excluded) return [];
  if (form === 'kouiki' && l.hourly) return [`1時間${yen(hourRate)}円×${num(l.qty)}時間`];
  const list = l.listPrice > 0 ? `定価${yen(l.listPrice)}円（${l.piece > 0 ? `${num(l.piece, 3)}m` : '税抜'}）${l.rate !== null ? `×${l.rate}` : ''}` : '';
  return [list, l.cut].filter(Boolean);
}

/** 見積書に出す備考・算出根拠（手で直していればそれ。改行で行を分ける） */
export function lineNote(l: FormLine, form: EstimateForm, hourRate: number): string[] {
  return l.note !== null ? l.note.split('\n') : autoNote(l, form, hourRate);
}

/** 備考・算出根拠を1つの文字にする（手で直す欄の最初の文字） */
export function noteText(lines: string[]): string {
  return lines.join('\n');
}

/**
 * 印刷・Excel では、明細の終わりに残った空白の行（何も入っていない部材の行）を数えない。
 * 空白の行が残っていると、明細が少なくても合計（小計・諸経費・消費税・合計）だけが2ページ目に送られ、ほとんど白紙の2枚目が出ていた
 * （ユーザーの写真 2026-12-08：7行の見積書で、合計だけが 2／2 ページに印刷された）。用紙の空いた行はもともと罫線だけなので、見た目は変わらない。
 * 箇所のはじめの行（箇所の名前・改修の種類が出る行）と、明細のあいだの空白の行はそのまま
 */
export function trimBlankTail<T extends Pick<FormLine, 'blank' | 'first' | 'memo'>>(lines: T[]): T[] {
  let n = lines.length;
  while (n > 0 && lines[n - 1].blank && !lines[n - 1].first && !lines[n - 1].memo) n--;
  return n === lines.length ? lines : lines.slice(0, n);
}

/**
 * ページに分ける。箇所の行はなるべく同じページに入れ、1ページに入りきらない箇所だけ途中で分ける。
 * 最後のページの下の reserve 行は合計の欄。空いていなければ、最後の箇所を次のページに送って合計と同じページにする
 * （送れないとき＝その箇所だけでページがいっぱいのときは、合計だけのページを足す）
 */
export function paginate<T extends {place: number}>(lines: T[], perPage: number, reserve = TOTAL_ROWS): T[][] {
  const groups: T[][] = [];
  for (const l of lines) {
    const g = groups[groups.length - 1];
    if (g && g[0].place === l.place) g.push(l);
    else groups.push([l]);
  }
  const pages: T[][] = [[]];
  for (const g of groups) {
    let page = pages[pages.length - 1];
    if (page.length > 0 && page.length + g.length > perPage && g.length <= perPage) {
      page = [];
      pages.push(page);
    }
    for (const l of g) {
      if (page.length === perPage) {
        page = [];
        pages.push(page);
      }
      page.push(l);
    }
  }
  const lastPage = pages[pages.length - 1];
  if (perPage - lastPage.length < reserve) {
    const g = groups[groups.length - 1];
    const start = lastPage.indexOf(g[0]);
    pages.push(start > 0 && g.length <= perPage - reserve ? lastPage.splice(start) : []);
  }
  return pages;
}

/** 'YYYY-MM-DD' → 令和の年月日（令和より前・空なら null） */
export function reiwa(iso: string): {y: number; m: number; d: number} | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m || iso < '2019-05-01') return null;
  return {y: Number(m[1]) - 2018, m: Number(m[2]), d: Number(m[3])};
}
