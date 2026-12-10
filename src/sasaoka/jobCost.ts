// 住宅改修の仕切り金額（工務店に払う額・税込）。売上見込みの行の「仕入（税込）」（Job.salesCost）と、売上伝票発行依頼書の窓の「仕切り金額」
// （Job.uriage.cost）は同じ金額：どちらで入れても、もう一方にも入る（ユーザーの指示「1枚目で仕切りを入力したら、販売受注簿にも連動されるようにする」2026-12-10。
// 1枚目＝売上見込みの仕入の欄、2枚目＝売上伝票発行依頼書の仕切り金額の欄）。
// 見積書や仕切り計算表からは自動で入れない（11-12 の指示「ここは自動で入れない」のまま。手で入れた金額だけをつなぐ）。
// この版より前に片方だけ入れた様邸は、入れていない方にもその金額を出す。両方に別の金額を入れてあった様邸は、それぞれの画面で自分の金額を出す（どちらかで直すとそろう）
import type {Job} from './types.ts';

type CostJob = Pick<Job, 'salesCost' | 'uriage'>;

const ok = (n: number | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

/** 売上見込みの行に出す仕入（税込）。なければ売上伝票の仕切り金額 */
export function salesCostOf(job: CostJob): number | undefined {
  const a = job.salesCost;
  const b = job.uriage?.cost;
  return ok(a) ? a : ok(b) ? b : undefined;
}

/** 売上伝票発行依頼書に出す仕切り金額（税込）。なければ売上見込みの仕入 */
export function uriageCostOf(job: CostJob): number | undefined {
  const a = job.uriage?.cost;
  const b = job.salesCost;
  return ok(a) ? a : ok(b) ? b : undefined;
}

/** 仕切り金額を入れる（売上見込みの仕入と売上伝票の仕切り金額の両方）。0・空なら両方とも消す */
export function withJobCost<T extends CostJob>(job: T, cost: number | undefined): T {
  const n = ok(cost) ? Math.round(cost) : undefined;
  const {salesCost: _old, uriage, ...rest} = job;
  const {cost: _oldCost, ...u} = uriage ?? {};
  const nextUriage = n !== undefined ? {...u, cost: n} : u;
  return {
    ...rest,
    ...(n !== undefined ? {salesCost: n} : {}),
    ...(uriage !== undefined || n !== undefined ? {uriage: nextUriage} : {}),
  } as T;
}

/** 税込の仕切り金額の税抜（見積書の左の仕切りの欄の〈〉。売上見込みの税込→税抜と同じ丸め） */
export function costWithoutTax(cost: number, taxRate: number): number {
  return Math.round(cost / (1 + taxRate));
}

/**
 * ほかで作った見積書（Excel）を取り込んで明細を入れた様邸で、行ごとの仕切がない（いちばん右の「元請様入り」の列のない）もの。この様邸は見積書の右の外の
 * 行ごとの「仕切単価」の欄を出さず、左の「仕切り（税込）」の合計だけを手で入れる（ユーザーの指示「他から引っ張ってきた見積もりを添付した場合には
 * もうその部分は表示しなくて大丈夫です。合計金額だけ手入力できるようにしててください」2026-12-10）。合計だけを取り込んだ見積書（rows なし）は数えない。
 * いちばん右の列から行の仕切価格を入れた見積書（costs。ユーザーの指示「その場合は転記するようにしてください」2026-12-10）は、入れた仕切単価が見えるように欄を出す。
 * 明細を入れた見積書が2つ以上なら、あとに取り込んだもので決める（取り込みは上書き）
 */
export function importedEstimate(job: Pick<Job, 'imported'>): boolean {
  const last = (job.imported ?? []).filter((d) => d.kind === 'estimate' && d.rows).pop();
  return !!last && !last.costs;
}
