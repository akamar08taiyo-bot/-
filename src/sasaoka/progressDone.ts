// 受注残・進捗管理（太陽ポータルの solar-silver-progress-app。login-test.html・index.html）の「売上済」と、売上見込みの「施工済」（住宅改修）・
// 「納品済」（特定福祉用具）をつなぐ（ユーザーの指示「申請書の施工済みであったり納品済みの分に関して受注残に転記したときに、受注残管理表の方では
// 売上済みや施工済みって言うふうになっていませんので、その部分も連動するようにしてください。…もし仮に受注管理表で施工済みにした場合は、
// 申請書の方でも施工済みにするようにしてください」2026-12-10）。
// ・このアプリ → 受注残：施工済・納品済と、それを変えた時刻を、受注残に渡すまとめ（taiyo-jutaku-sales-v1。salesPlan.ts の jutakuSalesSummary）に入れる。
//   受注残は、転記した行（taiyoLinks）の売上済・未売上を合わせる。
// ・受注残 → このアプリ：受注残が、この端末の localStorage（taiyo-progress-done-v1）に「受注残で売上済・未売上にした案件」と時刻を書く。
//   このアプリは、開いたとき・画面に戻ったとき・受注残が書いたときに読み、このアプリで最後に変えたときより新しければ、施工済・納品済を合わせる。
// どちらが新しいかは変えた時刻でくらべる（同じ時刻＝どちらも時刻のない前の版のデータは「済」にそろえる）。受注残も同じ決まり（taiyo-check の planTaiyoDone）。
// 同じサイト（akamar08taiyo-bot.github.io）の localStorage なので、つながるのは同じ端末で両方のアプリを開いたとき。ほかの端末へは、それぞれのアプリの同期で届く。
// 形を変えるときは受注残の login-test.html・index.html の taiyo-check も直す。
import {tokuteiDelivered, withTokuteiDone} from './salesPlan.ts';
import type {TokuteiSale} from './salesPlan.ts';
import type {Job, Settings} from './types.ts';

export const PROGRESS_DONE_KEY = 'taiyo-progress-done-v1';
/** 受注残で変えた案件：'jutaku:<様邸の id>'・'tokutei:<特定福祉用具の案件の id>' → 売上済か・変えた時刻（ミリ秒。前の版の行は 0） */
export type ProgressDone = Record<string, {done: boolean; at: number}>;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const time = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);

/**
 * 受注残が書いたもの（{v: 1, offices: {営業所名: {キー: {done, at}}}}）のうち、この営業所の分。営業所名がなければ（設定の営業所が空）全部の営業所の分。
 * 読めなければ空
 */
export function readProgressDone(raw: string | null, office: string): ProgressDone {
  try {
    const d: unknown = JSON.parse(raw ?? '');
    if (!isObj(d) || !isObj(d.offices)) return {};
    const name = office.trim();
    const lists = Object.entries(d.offices)
      .filter(([o, v]) => isObj(v) && (!name || o.trim() === name))
      .map(([, v]) => v as Record<string, unknown>);
    const out: ProgressDone = {};
    for (const list of lists)
      for (const [k, v] of Object.entries(list)) {
        if (!/^(jutaku|tokutei):./.test(k) || !isObj(v) || typeof v.done !== 'boolean') continue;
        out[k] = {done: v.done, at: time(v.at)};
      }
    return out;
  } catch {
    return {};
  }
}

/** 受注残で変えたほうを使うか：このアプリで最後に変えたときより新しい（同じ時刻なら「済」にそろえる） */
export const progressWins = (p: {done: boolean; at: number}, local: {done: boolean; at: number}) => p.done !== local.done && (p.at > local.at || (p.at === local.at && p.done));

/** 施工済のチェックを変えた様邸（変えた時刻 sekoDoneAt も覚える。受注残とくらべるため） */
export function withSekoDone<T extends Pick<Job, 'sekoDone' | 'sekoDoneAt'>>(job: T, done: boolean, at: number): T {
  const {sekoDone: _d, sekoDoneAt: _a, ...rest} = job;
  return {...rest, ...(done ? {sekoDone: true as const} : {}), ...(at > 0 ? {sekoDoneAt: at} : {})} as T;
}

/** 受注残で変えた住宅改修の施工済を様邸に入れる（変えた様邸だけ updatedAt を now に）。keys＝変えた案件のキー */
export function applyProgressJobs(jobs: Job[], p: ProgressDone, now = Date.now()): {jobs: Job[]; keys: string[]} {
  const keys: string[] = [];
  const out = jobs.map((j) => {
    const k = `jutaku:${j.id}`;
    const e = p[k];
    if (!e || !progressWins(e, {done: !!j.sekoDone, at: j.sekoDoneAt ?? 0})) return j;
    keys.push(k);
    return {...withSekoDone(j, e.done, e.at), updatedAt: now};
  });
  return {jobs: keys.length ? out : jobs, keys};
}

/**
 * 受注残で変えた特定福祉用具の納品済を設定（tokuteiDone・tokuteiDoneAt）に入れる。特定福祉用具のデータは変えない。
 * 案件の状態（納品・集金なら納品済）が分からない案件（この端末に特定福祉用具のまとめがない）は変えない。keys＝変えた案件のキー
 */
export function applyProgressSettings<S extends Pick<Settings, 'tokuteiDone' | 'tokuteiDoneAt'>>(s: S, tokutei: Pick<TokuteiSale, 'id' | 'status'>[], p: ProgressDone): {settings: S; keys: string[]} {
  let done = s.tokuteiDone ?? {};
  let at = s.tokuteiDoneAt ?? {};
  const keys: string[] = [];
  for (const r of tokutei) {
    const k = `tokutei:${r.id}`;
    const e = p[k];
    if (!e || !progressWins(e, {done: tokuteiDelivered(r, {tokuteiDone: done}), at: at[r.id] ?? 0})) continue;
    keys.push(k);
    done = withTokuteiDone(done, r, e.done);
    at = {...at, [r.id]: e.at};
  }
  return keys.length ? {settings: {...s, tokuteiDone: done, tokuteiDoneAt: at}, keys} : {settings: s, keys};
}
