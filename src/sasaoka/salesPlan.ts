// 売上見込み（タブ「📈 売上見込みを確認する」。ユーザーの指示「請求書を作成するの横に、売上見込みを確認するとつくる。開くと住宅改修と特定福祉用具を別々に、
// その次の売上を集計、確認できるようにする。（税抜、税込）当然印刷も。☑︎して次月に回せるようにもする」2026-10-25）。
// 住宅改修：売上のある様邸（見積書の金額。税抜＝小計＋諸経費、税込＝合計。見積書の行がなければ取り込んだ見積書の合計か申請書の改修費用＝jutakuSales）。
// 月は売上見込みの月（Job.salesMonth。なければ請求する月）。
// 特定福祉用具：特定福祉用具のアプリ（太陽ポータルの tokutei/）が、同じサイトの localStorage（taiyo-tokutei-sales-v1）に書いた案件ごとの金額のまとめを読む
// （特定福祉用具の src/tokutei/salesSummary.ts。2つのアプリはデータを分けているので、特定福祉用具のデータは書きかえない。次月に回した月はこのアプリの設定に持つ）。
import {estimateTotals, hasEstimateRows, jobName} from './calc.ts';
import type {EstimateSettings} from './calc.ts';
import {hasShinseiInfo} from './estimateForms.ts';
import {hasMadori} from './madori/model.ts';
import {salesCostOf} from './jobCost.ts';
import {hasRiyuInfo} from './riyu.ts';
import type {Job, Settings} from './types.ts';
import {addMonths} from './util.ts';

export const TOKUTEI_SALES_KEY = 'taiyo-tokutei-sales-v1';

/** 売上見込みの1行 */
export type PlanRow = {
  kind: 'jutaku' | 'tokutei';
  id: string; // 様邸の id か、特定福祉用具の案件の id
  name: string; // 「山田 花子様邸」「山田 花子様」
  month: string; // 売上見込みの月 'YYYY-MM'
  amount: number; // 税抜
  tax: number;
  total: number; // 税込
  status: string; // 特定福祉用具の状態（見積・申請・承認・納品・集金）。住宅改修は空
  staff: string;
  jobId: string; // 開く様邸（住宅改修はその様邸、特定福祉用具は住宅改修の様邸から作った案件ならその様邸。なければ空）
  cost?: number; // 仕入金額（税込。住宅改修だけ・任意。様邸の salesCost。ユーザーの指示「仕入れ（税込）にする」2026-12-09）
  done?: true; // 施工済（住宅改修：様邸の sekoDone）・納品済（特定福祉用具：手で変えていなければ、状態が納品・集金）。売上見込みのチェック
  both?: true; // 同じ月に、同じ人の もう一方（住宅改修の行なら特定福祉用具、特定福祉用具の行なら住宅改修）もある（monthPlan が付ける）
  waiting?: true; // 見積もり待ち（住宅改修：申請書・平面図は入れてあるが、見積もりがまだ。金額は 0 で、合計・件数に入れない）
};

/** 特定福祉用具のアプリが書いたまとめの1件（salesSummary.ts の SalesSummaryRow のうち使うもの） */
export type TokuteiSale = {id: string; customer: string; jutakuJob: string; staff: string; insurer?: string; status: string; month: string; amount: number; tax: number; total: number};
/** 様邸から開いた特定福祉用具の案件（商品のない作りかけもふくむ。特定福祉用具のまとめの linked）：様邸の id とお客様名 */
export type TokuteiLinked = {job: string; customer: string};

const MONTH = /^\d{4}-\d{2}$/;
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

type SalesJob = Pick<Job, 'places' | 'overhead' | 'overheadTarget' | 'imported' | 'shinsei'>;

/** 取り込んだ見積書のうち、明細を様邸の行にしなかったもの（ほかの工務店の見積書など）で、合計の金額があるもの */
const importedTotals = (job: Pick<Job, 'imported'>) => (job.imported ?? []).filter((d) => d.kind === 'estimate' && !d.rows && (d.total ?? 0) > 0);

/** 住宅改修の売上がある様邸（見積書の行・取り込んだ見積書の合計・申請書の改修費用のどれかがある）。jutakuSales が null でない */
export const hasJutakuSales = (job: SalesJob) => hasEstimateRows(job) || importedTotals(job).length > 0 || (job.shinsei?.cost ?? 0) > 0;

/**
 * 住宅改修の様邸の売上（税抜・消費税・税込）。ユーザーの指示「申請書や見積書（合計）金額を認識し、売上見込みや受注残などに計上するようにする」2026-10-27。
 * 見積書の行があれば見積書の金額（税抜＝小計＋諸経費）に、取り込んだほかの形の見積書の合計を足す（同じ名字の方にまとめた＝合算）。
 * 見積書の行も取り込んだ見積書もなければ、申請書の改修費用（取り込んだ申請書・申請書の画面で入れた金額。税込として 税抜＝四捨五入(費用÷(1＋税率))）。
 * どれもなければ null（売上見込み・受注残に入れない）。工務店の請求書には入れない（請求書は見積書の行だけ）
 */
export function jutakuSales(job: SalesJob, s: EstimateSettings): {amount: number; tax: number; total: number} | null {
  if (!hasJutakuSales(job)) return null;
  const out = {amount: 0, tax: 0, total: 0};
  if (hasEstimateRows(job)) {
    const t = estimateTotals(job, s).all;
    out.amount += t.subtotal + t.overhead;
    out.tax += t.tax;
    out.total += t.total;
  }
  for (const d of importedTotals(job)) {
    const total = d.total ?? 0;
    const tax = d.tax ?? total - Math.round(total / (1 + s.taxRate));
    out.amount += total - tax;
    out.tax += tax;
    out.total += total;
  }
  if (out.total === 0 && (job.shinsei?.cost ?? 0) > 0) {
    const cost = job.shinsei!.cost!;
    const amount = Math.round(cost / (1 + s.taxRate));
    return {amount, tax: cost - amount, total: cost};
  }
  return out;
}

/** 住宅改修の様邸の売上見込みの月（売上月） */
export const jutakuSalesMonth = (job: Pick<Job, 'month' | 'salesMonth'>) => (job.salesMonth && MONTH.test(job.salesMonth) ? job.salesMonth : job.month);

/**
 * 売上月を m にした様邸。請求する月と同じなら持たない（ユーザーの話「請求月と販売月は基本的には同じです。まれに違うことがあります」2026-10-26。
 * 持たなければ売上月は請求する月で、請求する月を変えると一緒に変わる。ちがう月にしたときだけ持つ）
 */
export const withSalesMonth = <J extends Pick<Job, 'month' | 'salesMonth'>>(job: J, m: string): J => ({...job, salesMonth: m && m !== job.month ? m : undefined});
/** 請求する月を m にした様邸：売上月が請求する月と同じ（持たない）なら一緒に変わり、ちがう月にしてあればその月のまま（同じ月になったら持たない） */
export const withBillMonth = <J extends Pick<Job, 'month' | 'salesMonth'>>(job: J, m: string): J => {
  const next = {...job, month: m};
  return job.salesMonth && MONTH.test(job.salesMonth) ? withSalesMonth(next, job.salesMonth) : {...next, salesMonth: undefined};
};

/** 特定福祉用具の案件の売上の月（このアプリで月を変えたときはその月。受注残にもこの月で入る） */
export const tokuteiSalesMonth = (r: Pick<TokuteiSale, 'id' | 'month'>, s: Pick<Settings, 'tokuteiSalesMonths'>) => (MONTH.test(s.tokuteiSalesMonths[r.id] ?? '') ? s.tokuteiSalesMonths[r.id] : r.month);

/** この様邸から作った特定福祉用具の案件（まとめの行＝商品のある案件。ふつうは1つ） */
export const linkedTokutei = (jobId: string, tokutei: TokuteiSale[]) => tokutei.filter((r) => r.jutakuJob === jobId);

/**
 * 特定福祉用具の案件の売上月を m にした tokuteiSalesMonths（販売見積書のタブの「売上月」。ユーザーの指示「特定福祉用具に関しても、売上を10月にいれるのか、
 * 11月にするのかを選択できるようにする。仕入れの月は不要」2026-10-28）。住宅改修の withSalesMonth と同じく、案件の月（納品日など＝特定福祉用具の salesMonthOf）と
 * 同じなら持たない：持たなければ前と同じく納品日などの月で、納品日を変えると一緒に変わる。ちがう月にしたときだけ持つ。特定福祉用具のデータは書きかえない
 */
export function withTokuteiSalesMonth(months: Record<string, string>, rows: Pick<TokuteiSale, 'id' | 'month'>[], m: string): Record<string, string> {
  if (!MONTH.test(m)) return months;
  const next = {...months};
  for (const r of rows) {
    if (m === r.month) delete next[r.id];
    else next[r.id] = m;
  }
  return next;
}

/**
 * 見積もり・申請書の一覧の行の「売上月」（ユーザーの指示「見積もり作成日と、請求月というか販売月というか工事が発生する月っていうのは大きく異なります。
 * 10月末に見積もり作った分は、でも11月に売り上げになることがありますので、何月分かっていうのを簡単に切り替えができるように」2026-10-26）。
 * 住宅改修の見積書があるか、特定福祉用具の案件がない様邸は、様邸の売上見込みの月。特定福祉用具だけの様邸は、その案件の月
 */
export function rowSalesMonth(job: Pick<Job, 'id' | 'month' | 'salesMonth'> & SalesJob, tokutei: TokuteiSale[], s: Pick<Settings, 'tokuteiSalesMonths'>): string {
  const linked = linkedTokutei(job.id, tokutei);
  if (hasJutakuSales(job) || linked.length === 0) return jutakuSalesMonth(job);
  return tokuteiSalesMonth(linked[0], s);
}

/**
 * 売上月を dir か月ずらす：様邸の月（一覧の月・請求する月）と売上月を一緒に動かし（売上月を請求する月とちがう月にしてあれば、そのちがいのまま）、
 * この様邸の特定福祉用具の案件の月も新しい売上月にする（受注残・売上見込み・請求書が一緒に移る）。特定福祉用具だけの様邸は、その案件の月に様邸の月をそろえる。
 * 返すのは直した様邸と、特定福祉用具の案件の月（設定の tokuteiSalesMonths に足す分）
 */
export function shiftSalesMonth(job: Job, tokutei: TokuteiSale[], s: Pick<Settings, 'tokuteiSalesMonths'>, dir: number, now = Date.now()): {job: Job; tokuteiMonths: Record<string, string>} {
  const next = addMonths(rowSalesMonth(job, tokutei, s), dir);
  const linked = linkedTokutei(job.id, tokutei);
  const tokuteiMonths = Object.fromEntries(linked.map((r) => [r.id, next]));
  if (!hasJutakuSales(job) && linked.length) return {job: {...job, month: next, salesMonth: undefined, updatedAt: now}, tokuteiMonths};
  const moved = {...job, month: addMonths(job.month, dir), updatedAt: now};
  return {job: withSalesMonth(moved, next), tokuteiMonths};
}

/** 特定福祉用具のまとめを読む（こわれていれば空） */
export function readTokuteiSales(raw: string | null): {rows: TokuteiSale[]; linked: TokuteiLinked[]; updatedAt: number} {
  try {
    const d: unknown = JSON.parse(raw ?? '');
    if (typeof d !== 'object' || d === null || !Array.isArray((d as {rows?: unknown}).rows)) return {rows: [], linked: [], updatedAt: 0};
    const rows = ((d as {rows: unknown[]}).rows.filter((r) => typeof r === 'object' && r !== null) as Record<string, unknown>[])
      .map((r) => ({
        id: str(r.id),
        customer: str(r.customer).trim(),
        jutakuJob: str(r.jutakuJob),
        staff: str(r.staff),
        insurer: str(r.insurer), // 保険者（この案件のための様邸を新しく作るときに同じにする。前の版のまとめにはない＝空）
        status: str(r.status),
        month: MONTH.test(str(r.month)) ? str(r.month) : '',
        amount: num(r.amount),
        tax: num(r.tax),
        total: num(r.total),
      }))
      .filter((r) => r.id && r.month);
    const linkedRaw = (d as {linked?: unknown}).linked;
    const linked = (Array.isArray(linkedRaw) ? (linkedRaw.filter((r) => typeof r === 'object' && r !== null) as Record<string, unknown>[]) : [])
      .map((r) => ({job: str(r.job), customer: str(r.customer).trim()}))
      .filter((r) => r.job);
    return {rows, linked, updatedAt: num((d as {updatedAt?: unknown}).updatedAt)};
  } catch {
    return {rows: [], linked: [], updatedAt: 0};
  }
}

/** お客様名を比べる形（空白と「様」「様邸」を除く。monthPlan の両方ある人と同じ） */
const who = (name: string) => name.replace(/様邸?$/, '').replace(/[\s　]/g, '');

/**
 * 特定福祉用具の人の様邸か：特定福祉用具の申請書を取り込んである（tokuteiImport・imported。様邸のデータなので、まとめのない端末＝携帯でも分かる）、
 * この様邸から開いた特定福祉用具の案件がある（まとめの rows・linked。商品のない作りかけも）、同じお客様名の特定福祉用具の案件がある
 */
export function isTokuteiPerson(job: Pick<Job, 'id' | 'customer' | 'imported' | 'tokuteiImport'>, tokutei: Pick<TokuteiSale, 'jutakuJob' | 'customer'>[] = [], linked: TokuteiLinked[] = []): boolean {
  if ((job.tokuteiImport?.items.length ?? 0) > 0 || (job.imported ?? []).some((d) => d.kind === 'tokutei')) return true;
  if (tokutei.some((r) => r.jutakuJob === job.id) || linked.some((l) => l.job === job.id)) return true;
  const me = who(job.customer);
  return me !== '' && [...tokutei.map((r) => r.customer), ...linked.map((l) => l.customer)].some((c) => who(c) === me);
}

/**
 * 見積もり待ちの様邸：住宅改修の売上（見積書・取り込んだ見積書の合計・申請書の改修費用）はまだないが、申請書の内容（申請書の項目・改修の箇所）か平面図を入れてある
 * （ユーザーの指示「申請書の内容であったり平面図の内容を入力してて、まだ見積もりが入ってないだけの人は、見積もり待ちみたいな形で、一応行に加えて。
 * ただし合計金額にはもちろん加えない」2026-12-09）。
 * 特定福祉用具だけの様邸（特定福祉用具の人＝isTokuteiPerson で、改修の箇所も平面図もなく、住宅改修の申請書・見積書・理由書を取り込んでも入れてもいない）は入れない。
 * 申請書の項目（お客様の情報）は特定福祉用具からも入るので、それだけでは住宅改修の人と決めない
 * （ユーザーの指示「携帯でみたときに、特定福祉用具購入の利用者まで見積もり待ちになっている。」2026-12-09。前は、この端末の特定福祉用具のまとめに
 * 商品のある案件があるときだけ外していたので、特定福祉用具の申請書を取り込んだだけの様邸・商品のまだない案件の様邸が見積もり待ちに出ていた）
 */
export function isWaitingEstimate(
  job: SalesJob & Pick<Job, 'id' | 'customer' | 'planPhoto' | 'madori' | 'tokuteiImport' | 'riyu'>,
  tokutei: Pick<TokuteiSale, 'jutakuJob' | 'customer'>[] = [],
  linked: TokuteiLinked[] = [],
): boolean {
  if (hasJutakuSales(job)) return false;
  if (job.places.some((p) => p.name.trim() !== '' || !!p.photos?.before || !!p.photos?.after) || !!job.planPhoto || hasMadori(job.madori)) return true; // 名前も写真もない空の箇所は数えない
  if (!hasShinseiInfo(job.shinsei)) return false;
  const jutakuDoc = (job.imported ?? []).some((d) => d.kind === 'shinsei' || d.kind === 'estimate' || d.kind === 'riyu') || hasRiyuInfo(job.riyu);
  return jutakuDoc || !isTokuteiPerson(job, tokutei, linked);
}

/** 売上見込みの行（住宅改修は売上のある様邸＝jutakuSales と、見積もり待ちの様邸。特定福祉用具はまとめの案件。月はすべて） */
/** 特定福祉用具の案件が納品済か：売上見込みのチェックを手で変えていればそれ、なければ案件の状態（納品・集金） */
export const tokuteiDelivered = (r: Pick<TokuteiSale, 'id' | 'status'>, s: Partial<Pick<Settings, 'tokuteiDone'>>): boolean => s.tokuteiDone?.[r.id] ?? (r.status === '納品' || r.status === '集金');
/** 納品済のチェックを変えた tokuteiDone（案件の状態と同じに戻ったら覚えない） */
export function withTokuteiDone(map: Record<string, boolean>, r: Pick<TokuteiSale, 'id' | 'status'>, done: boolean): Record<string, boolean> {
  const {[r.id]: _old, ...rest} = map;
  return tokuteiDelivered(r, {}) === done ? rest : {...rest, [r.id]: done};
}

export function planRows(jobs: Job[], s: EstimateSettings & Pick<Settings, 'tokuteiSalesMonths'> & Partial<Pick<Settings, 'tokuteiDone'>>, tokutei: TokuteiSale[], linked: TokuteiLinked[] = []): PlanRow[] {
  const jutaku = jobs.flatMap((j): PlanRow[] => {
    const t = jutakuSales(j, s);
    const row = {kind: 'jutaku' as const, id: j.id, name: jobName(j), month: jutakuSalesMonth(j), status: '', staff: j.staff, jobId: j.id};
    // 仕入は売上伝票発行依頼書の仕切り金額と同じ金額（jobCost.ts。2026-12-10）
    const cost = salesCostOf(j);
    if (t) return [{...row, ...t, ...(j.sekoDone ? {done: true as const} : {}), ...(cost ? {cost} : {})}];
    return isWaitingEstimate(j, tokutei, linked) ? [{...row, amount: 0, tax: 0, total: 0, status: '見積もり待ち', waiting: true}] : [];
  });
  const ids = new Set(jobs.map((j) => j.id));
  const toku = tokutei.map(
    (r): PlanRow => ({
      kind: 'tokutei',
      id: r.id,
      name: `${r.customer || '（お客様名未入力）'}様`,
      month: tokuteiSalesMonth(r, s),
      amount: r.amount,
      tax: r.tax,
      total: r.total,
      status: r.status,
      staff: r.staff,
      jobId: r.jutakuJob && ids.has(r.jutakuJob) ? r.jutakuJob : '',
      ...(tokuteiDelivered(r, s) ? {done: true as const} : {}),
    }),
  );
  return [...jutaku, ...toku];
}

/**
 * 合計：見積もり待ちの行は件数（count）・金額に入れず、waiting に数える。
 * doneCount・doneTotal＝施工済（住宅改修）・納品済（特定福祉用具）の件数と税込。まだの分は count − doneCount・total − doneTotal
 * （ユーザーの指示「チェックをいれると、上の合計に、施工済 ○件 ○円、納品済 件 円、未納品 件 円とわかるようにする」2026-12-09）
 */
export type PlanSums = {count: number; amount: number; tax: number; total: number; waiting: number; doneCount: number; doneTotal: number};
const sum = (rows: PlanRow[]): PlanSums =>
  rows.reduce(
    (a, r) =>
      r.waiting
        ? {...a, waiting: a.waiting + 1}
        : {...a, count: a.count + 1, amount: a.amount + r.amount, tax: a.tax + r.tax, total: a.total + r.total, doneCount: a.doneCount + (r.done ? 1 : 0), doneTotal: a.doneTotal + (r.done ? r.total : 0)},
    {count: 0, amount: 0, tax: 0, total: 0, waiting: 0, doneCount: 0, doneTotal: 0},
  );

export type MonthPlan = {jutaku: PlanRow[]; tokutei: PlanRow[]; jutakuSum: PlanSums; tokuteiSum: PlanSums; all: PlanSums};

/** その月の住宅改修・特定福祉用具の行と、それぞれの合計・全体の合計 */
export function monthPlan(rows: PlanRow[], month: string): MonthPlan {
  // 見積もり待ちは、金額のある行のあとに並べる
  const jutaku0 = rows.filter((r) => r.kind === 'jutaku' && r.month === month).sort((a, b) => Number(!!a.waiting) - Number(!!b.waiting) || a.name.localeCompare(b.name, 'ja'));
  const tokutei0 = rows.filter((r) => r.kind === 'tokutei' && r.month === month).sort((a, b) => a.name.localeCompare(b.name, 'ja'));
  // 住宅改修と特定福祉用具が両方ある人に印を付ける（ユーザーの指示「両方あるひとは、それぞれに住宅改修があること、特定福祉用具があることをわかるようにする」2026-12-09）。
  // 同じ人＝住宅改修の様邸から作った特定福祉用具の案件（jobId）か、お客様名が同じ（空白と「様」「様邸」を除いて比べる）
  const who = (r: PlanRow) => r.name.replace(/様邸?$/, '').replace(/[\s　]/g, '');
  const same = (j: PlanRow, t: PlanRow) => t.jobId === j.id || (who(j) !== '' && !who(j).startsWith('（') && who(j) === who(t));
  const mark = (list: PlanRow[], others: PlanRow[], hit: (r: PlanRow, o: PlanRow) => boolean) => list.map((r) => (others.some((o) => hit(r, o)) ? {...r, both: true as const} : r));
  const jutaku = mark(jutaku0, tokutei0, (j, t) => same(j, t));
  const tokutei = mark(tokutei0, jutaku0, (t, j) => same(j, t));
  return {jutaku, tokutei, jutakuSum: sum(jutaku), tokuteiSum: sum(tokutei), all: sum([...jutaku, ...tokutei])};
}

/**
 * 受注残・進捗管理（太陽ポータルの solar-silver-progress-app。taiyo-link）に渡す、売上のある様邸ごとのまとめ（jutakuSales。見積書・取り込んだ見積書・申請書の改修費用）
 * （ユーザーの指示「ゆくゆくは作成したら、自動的に受注残の連動して、金額が自動で入るようにする。当然包括、居宅、名前なども連動」2026-10-25、
 *  「今の内容が崩れたりだとか、使えなくなったりだとかしないように」2026-10-26）。同じサイトなので、この端末の localStorage（taiyo-jutaku-sales-v1）に書く。
 * 形は特定福祉用具の salesSummary（taiyo-tokutei-sales-v1）と同じ。受注残の画面が読んで「受注残に入れる」を出す（受注残のデータはこのアプリから書かない）。
 * 金額は売上見込みと同じ（税抜＝小計＋諸経費）、月は売上見込みの月、事業所名は理由書の作成者の事業所（居宅・包括）。仕切・利益は入れない。形を変えるときは受注残の index.html の taiyo-link も直す。
 * tokuteiMonths：このアプリで月を変えた特定福祉用具の案件（案件の id → 月）。受注残は特定福祉用具のまとめ（taiyo-tokutei-sales-v1）の月より、こちらを使う
 * （一覧の売上月・売上見込みの次月に回すで変えた月で受注残に入るように。2026-10-26）
 * done・doneAt：施工済か・施工済のチェックを変えた時刻（前の版のデータは 0）。tokuteiDone・tokuteiDoneAt：納品済のチェックを手で変えた特定福祉用具の案件（設定のまま）と変えた時刻。
 * 受注残が、転記した行の売上済・未売上を合わせる（ユーザーの指示「申請書で済みにした分は、受注残管理表で施工済み・納品済みにする」2026-12-10。progressDone.ts）
 */
export const JUTAKU_SALES_KEY = 'taiyo-jutaku-sales-v1';
export type JutakuSalesRow = {id: string; customer: string; staff: string; careOffice: string; careManager: string; month: string; amount: number; tax: number; total: number; office: string; done: boolean; doneAt: number};
type SummarySettings = EstimateSettings & Pick<Settings, 'officeName'> & Partial<Pick<Settings, 'tokuteiSalesMonths' | 'tokuteiDone' | 'tokuteiDoneAt'>>;
export function jutakuSalesSummary(
  jobs: Job[],
  s: SummarySettings,
  now = Date.now(),
): {v: 1; updatedAt: number; rows: JutakuSalesRow[]; tokuteiMonths: Record<string, string>; tokuteiDone: Record<string, boolean>; tokuteiDoneAt: Record<string, number>} {
  const rows = jobs.flatMap((j): JutakuSalesRow[] => {
    const t = jutakuSales(j, s);
    if (!t) return [];
    return [
      {
        id: j.id,
        customer: j.customer.trim(),
        staff: j.staff,
        careOffice: (j.shinsei?.reasonOffice ?? '').trim(),
        careManager: (j.shinsei?.reasonName ?? '').trim(),
        month: jutakuSalesMonth(j),
        ...t,
        office: s.officeName.trim(),
        done: !!j.sekoDone,
        doneAt: j.sekoDoneAt ?? 0,
      },
    ];
  });
  const tokuteiMonths = Object.fromEntries(Object.entries(s.tokuteiSalesMonths ?? {}).filter(([, m]) => MONTH.test(m)));
  return {v: 1, updatedAt: now, rows, tokuteiMonths, tokuteiDone: {...(s.tokuteiDone ?? {})}, tokuteiDoneAt: {...(s.tokuteiDoneAt ?? {})}};
}
/** 書く（書けなくても困らない：受注残に住宅改修が届かないだけ）。ゴミ箱の様邸は渡さない（呼ぶ所でゴミ箱を除いた様邸を渡す） */
export function writeJutakuSalesSummary(jobs: Job[], s: SummarySettings, store: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    store.setItem(JUTAKU_SALES_KEY, JSON.stringify(jutakuSalesSummary(jobs, s)));
  } catch {
    /* 容量がいっぱい・使えないとき */
  }
}

/**
 * 利益率（％・小数1けた）：（税込の売上 − 税込の仕入金額）÷ 税込の売上（ユーザーの指示「仕入れ（税込）にする」2026-12-09。前は税抜）。仕入金額を入れた住宅改修の行だけ（ユーザーの指示「仕入れ金額を入力したときのみ、
 * 仕入金額の横に利益率が表示されるようにする」2026-12-09）。仕入金額がない・売上が 0 なら null
 */
export function profitRate(amount: number, cost: number | undefined): number | null {
  if (!cost || cost <= 0 || amount <= 0) return null;
  return Math.round(((amount - cost) / amount) * 1000) / 10;
}
