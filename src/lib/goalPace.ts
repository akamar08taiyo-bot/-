import type {BodyLog} from '../types';
import {addDays, daysBetween, formatDateJa} from './date';

// 目標体重に対する現在地とペースを、記録された事実だけから計算する（評価・断定はしない）。

export const STEEP_PACE_KG_PER_WEEK = 1; // これを超える必要ペースには、無理のない計画か確認を促す注記を出す
const REACHED_TOLERANCE_KG = 0.2;
const FLAT_PACE_KG_PER_WEEK = 0.05;
const MAX_ETA_DAYS = 3 * 365;

export interface GoalPace {
  current: number | null;
  currentLabel: string; // current の根拠（「直近7日の平均（4件）」など）
  target: number | null;
  remaining: number | null; // target - current。マイナスは「減らす」方向
  reached: boolean;
  recentPacePerWeek: number | null; // 直近28日の記録から求めた傾き（kg/週）
  paceBasis: {entries: number; spanDays: number} | null;
  paceDirection: 'toward' | 'away' | 'flat' | null;
  etaDate: string | null; // 今のペースが続いた場合に目標へ届く見込み日
  targetDate: string | null;
  daysLeft: number | null;
  requiredPerWeek: number | null; // 目標日に間に合わせるために必要なペース（kg/週、符号付き）
  steepRequired: boolean;
}

type Weighed = {date: string; weight: number};

function linearSlopePerDay(points: Weighed[]): number {
  const origin = points[0].date;
  const xs = points.map((p) => daysBetween(origin, p.date));
  const ys = points.map((p) => p.weight);
  const n = points.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  return den === 0 ? 0 : num / den;
}

export function computeGoalPace(
  bodyLogs: BodyLog[],
  targetWeight: number | null,
  targetDate: string | null | undefined,
  today: string,
): GoalPace {
  const weighed: Weighed[] = bodyLogs
    .filter((b): b is BodyLog & {weight: number} => b.weight != null && b.date <= today)
    .map((b) => ({date: b.date, weight: b.weight}))
    .sort((a, b) => (a.date < b.date ? -1 : 1));

  // 現在値: 直近7日（今日を含む）の平均。なければ最新の1件。
  const last7 = weighed.filter((p) => daysBetween(p.date, today) <= 6);
  let current: number | null = null;
  let currentLabel = '体重の記録がありません';
  if (last7.length > 0) {
    current = last7.reduce((s, p) => s + p.weight, 0) / last7.length;
    currentLabel = `直近7日の平均（${last7.length}件）`;
  } else if (weighed.length > 0) {
    const latest = weighed[weighed.length - 1];
    current = latest.weight;
    currentLabel = `最新の記録（${formatDateJa(latest.date)}）`;
  }

  // 最近のペース: 直近28日の記録が3件以上・7日以上の幅があるときだけ出す。
  const last28 = weighed.filter((p) => daysBetween(p.date, today) <= 27);
  const spanDays = last28.length > 0 ? daysBetween(last28[0].date, last28[last28.length - 1].date) : 0;
  const hasPace = last28.length >= 3 && spanDays >= 7;
  const slopePerDay = hasPace ? linearSlopePerDay(last28) : null;
  const recentPacePerWeek = slopePerDay != null ? slopePerDay * 7 : null;

  const target = targetWeight;
  const remaining = current != null && target != null ? target - current : null;
  const reached = remaining != null && Math.abs(remaining) <= REACHED_TOLERANCE_KG;

  let paceDirection: GoalPace['paceDirection'] = null;
  let etaDate: string | null = null;
  if (remaining != null && !reached && recentPacePerWeek != null) {
    if (Math.abs(recentPacePerWeek) < FLAT_PACE_KG_PER_WEEK) {
      paceDirection = 'flat';
    } else if (Math.sign(recentPacePerWeek) === Math.sign(remaining)) {
      paceDirection = 'toward';
      const days = Math.ceil(remaining / slopePerDay!);
      if (days <= MAX_ETA_DAYS) etaDate = addDays(today, days);
    } else {
      paceDirection = 'away';
    }
  }

  const normalizedTargetDate = targetDate || null;
  const daysLeft = normalizedTargetDate ? daysBetween(today, normalizedTargetDate) : null;
  const requiredPerWeek =
    remaining != null && !reached && daysLeft != null && daysLeft > 0 ? remaining / (daysLeft / 7) : null;

  return {
    current,
    currentLabel,
    target,
    remaining,
    reached,
    recentPacePerWeek,
    paceBasis: hasPace ? {entries: last28.length, spanDays} : null,
    paceDirection,
    etaDate,
    targetDate: normalizedTargetDate,
    daysLeft,
    requiredPerWeek,
    steepRequired: requiredPerWeek != null && Math.abs(requiredPerWeek) > STEEP_PACE_KG_PER_WEEK,
  };
}

export function formatSignedKg(v: number, digits = 1): string {
  const fixed = v.toFixed(digits);
  // -0.0 を「±0.0」と表示する
  if (Number(fixed) === 0) return `±${Math.abs(Number(fixed)).toFixed(digits)}kg`;
  return `${v > 0 ? '+' : ''}${fixed}kg`;
}
