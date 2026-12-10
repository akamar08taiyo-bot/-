// 申請書の箇所を消すときの番号の詰め方（ユーザーの指示「住宅改修の申請書で、1.2.3.4.5まで工事があるとして、3番が不要になった場合
// 4番が3番になり、5番が4番になる。見積書などについても、同様に、4番を3番にしてずらす。他の平面図や理由書なども全て同様。」2026-12-10）。
// 前は箇所を消しても、ほかの箇所の番号（手で選んだ・取り込んだ・入れ替えた番号＝Place.photo）がそのままで、①②④⑤ のように番号が空いた。
// 箇所の番号は見積書の改修場所・申請書の改修の内容・写真貼付用紙・理由書の改修箇所に同じ番号で出る（photoNumbers）ので、箇所の番号を詰めればそろう。
// 平面図のタブの番号（「① 番号」で置いた部品）と申請書の平面図の枠の書き込みの番号（①②…の文字）は、番号を別に持っているので、ここで一緒に詰める。

import type {EstimateRates} from './calc.ts';
import {photoNumbers} from './estimateForms.ts';
import {NUMBERED, numberItems} from './madori/model.ts';
import type {Madori, MItem} from './madori/model.ts';
import {closeNumberGap, markNumber} from './photoMarks.ts';
import type {Job} from './types.ts';

/**
 * 平面図のタブの番号を、箇所を1つ消したときに合わせる：消した箇所につないだ番号と、消した箇所と同じ番号（gone）は消し、それより大きい番号は1つずつ詰める。
 * ほかの箇所につないだ番号は、その箇所の番号が詰まるのでそのまま。自動の番号（置いた順）は、今の番号を手で決めた番号（n）にしておく
 * （番号を1つ消すと、自動の番号の付き方が変わるので）。変わらなければ同じ図
 */
export function closeMadoriGap(m: Madori, placeId: string, gone: number, placeNo: (id: string) => number | undefined): Madori {
  const nums = numberItems(m.floors, placeNo);
  let changed = false;
  const floors = m.floors.map((f) => {
    const items = f.items.flatMap((it): MItem[] => {
      if (!NUMBERED.includes(it.kind)) return [it];
      const k = nums.get(it.id);
      if (it.place === placeId || k === gone) {
        changed = true;
        return [];
      }
      if (it.place && placeNo(it.place) !== undefined) return [it];
      if (k === undefined) return [it];
      const n = k > gone ? k - 1 : k;
      if (it.n === n && !it.place) return [it];
      changed = true;
      const {place: _p, ...rest} = it;
      return [{...rest, n}];
    });
    return items.length === f.items.length && items.every((x, i) => x === f.items[i]) ? f : {...f, items};
  });
  return changed ? {...m, floors} : m;
}

/** 消すと平面図（平面図のタブ・申請書の平面図の枠の書き込み）からも消える番号があるか（消す前に聞く文に入れる） */
export function planHasNumber(job: Pick<Job, 'madori' | 'planMarks' | 'places'>, placeId: string, rates: EstimateRates): boolean {
  const before = photoNumbers(job, rates);
  const gone = before.get(placeId);
  if (gone === undefined) return false;
  if (job.planMarks?.some((m) => markNumber(m) === gone)) return true;
  const m = job.madori;
  if (!m) return false;
  const nums = numberItems(m.floors, (id) => before.get(id));
  return m.floors.some((f) => f.items.some((it) => NUMBERED.includes(it.kind) && (it.place === placeId || nums.get(it.id) === gone)));
}

/**
 * 番号の付き方は「見積書に出る行があるか」だけで決まり、掛け率では変わらない（金額が 0 の施工費の行を出さないだけ）。
 * 掛け率を持たない所（見積書の行を消して箇所ごと消える `leaveEstimate`）はこれで数える
 */
export const NUMBER_RATES: EstimateRates = {estimateRate: 1, estimateLaborRate: 1};

/**
 * 箇所（placeId）が消えたあとの様邸（after）の番号を詰める。before は消す前の様邸（消えた箇所の番号を数える）。
 * うしろの箇所の番号は1つずつ詰める（①②③④⑤ で ③ を消すと、④→③・⑤→④）。写真・撮影日・寸法・見積書の行は箇所が持っているので、番号と一緒に動く。
 * 平面図の番号も詰める（closeMadoriGap・closeNumberGap）。消えた箇所に番号がない（見積書にも申請書にも出ていない）・
 * ほかの箇所が同じ番号を持っている・まだ箇所が残っているときは after のまま
 */
export function closePlaceGap(before: Job, after: Job, placeId: string, rates: EstimateRates): Job {
  if (after.places.some((p) => p.id === placeId)) return after;
  const nums = photoNumbers(before, rates);
  const gone = nums.get(placeId);
  if (gone === undefined || after.places.some((p) => nums.get(p.id) === gone)) return after;
  // 今の番号を手で入れた番号（photo）にしてから詰める（自動の番号と手で入れた番号がまざっていても、①②③④ と続く。pinPhotoNumbers と同じ）
  const places = after.places.map((p) => {
    const n = nums.get(p.id) ?? p.photo;
    const next = n > gone ? n - 1 : n;
    return next === p.photo ? p : {...p, photo: next};
  });
  const madori = after.madori && closeMadoriGap(after.madori, placeId, gone, (id) => nums.get(id));
  const planMarks = after.planMarks && closeNumberGap(after.planMarks, gone);
  return {...after, places, ...(madori ? {madori} : {}), ...(planMarks ? {planMarks} : {})};
}

/** 申請書の箇所を消す（見積書のその箇所の行・写真なども一緒に）。うしろの箇所の番号は詰める（closePlaceGap） */
export function removePlace(job: Job, placeId: string, rates: EstimateRates): Job {
  if (!job.places.some((p) => p.id === placeId)) return job;
  return closePlaceGap(job, {...job, places: job.places.filter((p) => p.id !== placeId)}, placeId, rates);
}
