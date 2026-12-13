import type {AlcoholLog, BodyLog, Meal, MealType, SnackLog, Supplement, SupplementLog, Workout} from '../types';
import {addDays, formatDateJa, localDateOf, weekdayJa} from './date';
import {formatSignedKg} from './goalPace';

// 週次レポート（月曜〜日曜）。記録された値だけを集計し、未入力を0や推定値で埋めない。

export interface WeekData {
  bodyLogs: BodyLog[];
  meals: Meal[];
  snacks: SnackLog[];
  alcoholLogs: AlcoholLog[];
  workouts: Workout[];
  supplements: Supplement[];
  supplementLogs: SupplementLog[];
}

export interface DayRow {
  date: string;
  weekday: string;
  future: boolean;
  weight: number | null;
  sleep: number | null;
  mealTypes: MealType[];
  calories: number | null; // カロリーが入力された項目の合計（1件もなければ null）
  protein: number | null;
  snackCount: number;
  alcohol: boolean | null; // null = 未記録
  workoutCount: number;
}

export interface WeekSummary {
  weekStart: string;
  weekEnd: string;
  elapsedDays: number; // 今日までの日数（未来の日は集計対象外）
  days: DayRow[];
  weightAvg: number | null;
  weightEntries: number;
  sleepAvg: number | null;
  sleepEntries: number;
  mealDays: Record<MealType, number>;
  calorieAvg: number | null;
  calorieDays: number;
  proteinAvg: number | null;
  proteinDays: number;
  snackCount: number;
  snackSugarTotal: number | null;
  alcoholDays: number;
  soberDays: number;
  alcoholUnrecorded: number;
  workoutDays: number;
  bodyParts: {part: string; count: number}[];
  supplement: {taken: number; expected: number} | null;
}

const avg = (xs: number[]) => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length);

function sumKnown(values: (number | null)[]): number | null {
  const known = values.filter((v): v is number => v != null);
  return known.length === 0 ? null : known.reduce((a, b) => a + b, 0);
}

export function summarizeWeek(data: WeekData, weekStart: string, today: string): WeekSummary {
  const dates = Array.from({length: 7}, (_, i) => addDays(weekStart, i));
  const weekEnd = dates[6];
  const inWeek = (d: string) => d >= weekStart && d <= weekEnd;

  const mealsByDay = new Map<string, Meal[]>();
  for (const m of data.meals) {
    const d = localDateOf(m.datetime);
    if (inWeek(d)) mealsByDay.set(d, [...(mealsByDay.get(d) ?? []), m]);
  }
  const snacksByDay = new Map<string, SnackLog[]>();
  for (const s of data.snacks) {
    const d = localDateOf(s.datetime);
    if (inWeek(d)) snacksByDay.set(d, [...(snacksByDay.get(d) ?? []), s]);
  }
  const activeIds = new Set(data.supplements.filter((s) => s.active).map((s) => s.id));
  const takenPairs = new Set<string>();
  for (const l of data.supplementLogs) {
    const d = localDateOf(l.datetime);
    if (inWeek(d) && d <= today && activeIds.has(l.supplement_id)) takenPairs.add(`${d}:${l.supplement_id}`);
  }

  const days: DayRow[] = dates.map((date) => {
    const body = data.bodyLogs.find((b) => b.date === date);
    const meals = mealsByDay.get(date) ?? [];
    const alcohol = data.alcoholLogs.find((a) => a.date === date);
    return {
      date,
      weekday: weekdayJa(date),
      future: date > today,
      weight: body?.weight ?? null,
      sleep: body?.sleep ?? null,
      mealTypes: (['朝', '昼', '夕'] as MealType[]).filter((t) => meals.some((m) => m.meal_type === t)),
      calories: sumKnown(meals.map((m) => m.calories)),
      protein: sumKnown(meals.map((m) => m.protein)),
      snackCount: (snacksByDay.get(date) ?? []).length,
      alcohol: alcohol ? alcohol.drank : null,
      workoutCount: data.workouts.filter((w) => w.date === date).length,
    };
  });

  const past = days.filter((d) => !d.future);
  const weights = past.map((d) => d.weight).filter((v): v is number => v != null);
  const sleeps = past.map((d) => d.sleep).filter((v): v is number => v != null);
  const calories = past.map((d) => d.calories).filter((v): v is number => v != null);
  const proteins = past.map((d) => d.protein).filter((v): v is number => v != null);

  const weekSnacks = Array.from(snacksByDay.entries())
    .filter(([d]) => d <= today)
    .flatMap(([, s]) => s);

  const partCounts = new Map<string, number>();
  for (const w of data.workouts) {
    if (!inWeek(w.date) || w.date > today) continue;
    const part = w.body_part.trim() || '部位未入力';
    partCounts.set(part, (partCounts.get(part) ?? 0) + 1);
  }

  const elapsedDays = past.length;
  const mealDays = {朝: 0, 昼: 0, 夕: 0} as Record<MealType, number>;
  for (const d of past) for (const t of d.mealTypes) mealDays[t]++;

  return {
    weekStart,
    weekEnd,
    elapsedDays,
    days,
    weightAvg: avg(weights),
    weightEntries: weights.length,
    sleepAvg: avg(sleeps),
    sleepEntries: sleeps.length,
    mealDays,
    calorieAvg: avg(calories),
    calorieDays: calories.length,
    proteinAvg: avg(proteins),
    proteinDays: proteins.length,
    snackCount: weekSnacks.length,
    snackSugarTotal: sumKnown(weekSnacks.map((s) => s.estimated_sugar)),
    alcoholDays: past.filter((d) => d.alcohol === true).length,
    soberDays: past.filter((d) => d.alcohol === false).length,
    alcoholUnrecorded: past.filter((d) => d.alcohol == null).length,
    workoutDays: past.filter((d) => d.workoutCount > 0).length,
    bodyParts: Array.from(partCounts, ([part, count]) => ({part, count})).sort((a, b) => b.count - a.count),
    supplement: activeIds.size > 0 && elapsedDays > 0 ? {taken: takenPairs.size, expected: activeIds.size * elapsedDays} : null,
  };
}

// 前週と比べた事実を最大3件。体重を先頭に、変化の大きい項目から並べる。
export function weekHighlights(cur: WeekSummary, prev: WeekSummary): string[] {
  const lines: string[] = [];
  if (cur.weightAvg != null && prev.weightAvg != null) {
    lines.push(`体重の平均は前週比 ${formatSignedKg(cur.weightAvg - prev.weightAvg)}（${cur.weightAvg.toFixed(1)}kg）`);
  } else if (cur.weightAvg != null) {
    lines.push(`体重の平均は ${cur.weightAvg.toFixed(1)}kg（前週は記録なし）`);
  }

  const changes: {score: number; line: string}[] = [
    {
      score: Math.abs(cur.workoutDays - prev.workoutDays),
      line: `筋トレ ${cur.workoutDays}日（前週 ${prev.workoutDays}日）`,
    },
    {
      score: Math.abs(cur.alcoholDays - prev.alcoholDays),
      line: `飲酒 ${cur.alcoholDays}日（前週 ${prev.alcoholDays}日）`,
    },
    {
      score: Math.abs(cur.snackCount - prev.snackCount) / 2,
      line: `間食 ${cur.snackCount}回（前週 ${prev.snackCount}回）`,
    },
  ];
  const missingWeight = cur.elapsedDays - cur.weightEntries;
  if (missingWeight >= 3) {
    changes.push({score: missingWeight / 2, line: `体重の記録がない日が ${missingWeight}日あります`});
  }
  for (const c of changes.filter((c) => c.score > 0).sort((a, b) => b.score - a.score)) {
    if (lines.length >= 3) break;
    lines.push(c.line);
  }
  return lines;
}

export function weekRangeLabel(s: WeekSummary): string {
  return `${formatDateJa(s.weekStart)}(${weekdayJa(s.weekStart)})〜${formatDateJa(s.weekEnd)}(${weekdayJa(s.weekEnd)})`;
}

export function weekReportText(cur: WeekSummary, prev: WeekSummary, today: string): string {
  const n = cur.elapsedDays;
  const lines = [`【週次レポート】${weekRangeLabel(cur)}`];
  if (cur.weekEnd > today) lines.push(`※ ${n}日目（今日）までの集計`);

  if (cur.weightAvg != null) {
    const diff = prev.weightAvg != null ? ` 前週比 ${formatSignedKg(cur.weightAvg - prev.weightAvg)}` : '';
    lines.push(`体重: 平均 ${cur.weightAvg.toFixed(1)}kg（${cur.weightEntries}件）${diff}`);
  } else {
    lines.push('体重: 記録なし');
  }
  lines.push(`食事記録: 朝 ${cur.mealDays['朝']}/${n}日・昼 ${cur.mealDays['昼']}/${n}日・夕 ${cur.mealDays['夕']}/${n}日`);
  if (cur.calorieAvg != null) {
    lines.push(`エネルギー: 平均 ${Math.round(cur.calorieAvg).toLocaleString()}kcal/日（入力のある${cur.calorieDays}日）`);
  }
  if (cur.proteinAvg != null) {
    lines.push(`たんぱく質: 平均 ${Math.round(cur.proteinAvg)}g/日（入力のある${cur.proteinDays}日）`);
  }
  lines.push(
    `間食: ${cur.snackCount}回${cur.snackSugarTotal != null ? `（糖質 約${Math.round(cur.snackSugarTotal)}g）` : ''}`,
  );
  lines.push(`飲酒: あり${cur.alcoholDays}日・なし${cur.soberDays}日・未記録${cur.alcoholUnrecorded}日`);
  const parts = cur.bodyParts.map((p) => p.part).join('・');
  lines.push(`筋トレ: ${cur.workoutDays}日${parts ? `（${parts}）` : ''}`);
  if (cur.sleepAvg != null) lines.push(`睡眠: 平均 ${cur.sleepAvg.toFixed(1)}時間（${cur.sleepEntries}件）`);
  if (cur.supplement) lines.push(`サプリ: ${cur.supplement.taken}/${cur.supplement.expected}回分を記録`);

  const highlights = weekHighlights(cur, prev);
  if (highlights.length > 0) {
    lines.push('', '前週との比較:');
    for (const h of highlights) lines.push(`・${h}`);
  }
  return lines.join('\n');
}
