import {useMemo, useState} from 'react';
import {upsertBodyLog} from '../lib/bodyLogs';
import {useCollection} from '../lib/useCollection';
import {useProfile} from '../lib/useProfile';
import {daysBetween, formatDateJa, localDateOf, todayStr} from '../lib/date';
import {weeklyWeightTrend} from '../lib/weightTrend';
import {checkDuplicates} from '../lib/supplementDuplicates';
import {computeGoalPace} from '../lib/goalPace';
import {usePreCheckup} from '../lib/usePreCheckup';
import {GoalPaceSummary} from '../components/GoalPaceCard';
import {Button, Card, NumberField, SectionTitle} from '../components/ui';
import type {
  AlcoholLog,
  BodyLog,
  Meal,
  MealType,
  SnackLog,
  Supplement,
  SupplementLog,
  Workout,
} from '../types';
import type {ScreenKey} from '../App';

const SNACK_SUGAR_CAUTION_G = 25;

export function HomePage({onNavigate}: {onNavigate: (key: ScreenKey) => void}) {
  const {profile, updateProfile} = useProfile();
  const {data: bodyLogs} = useCollection<BodyLog>('body_logs');
  const {data: meals} = useCollection<Meal>('meals');
  const {data: workouts} = useCollection<Workout>('workouts');
  const {data: snacks} = useCollection<SnackLog>('snacks_log');
  const {data: alcoholLogs} = useCollection<AlcoholLog>('alcohol_log');
  const {data: supplements} = useCollection<Supplement>('supplements');
  const {data: supplementLogs} = useCollection<SupplementLog>('supplement_logs');

  const [weightInput, setWeightInput] = useState<number | null>(null);

  const today = todayStr();

  const todayMeals = useMemo(() => meals.filter((m) => localDateOf(m.datetime) === today), [meals, today]);
  const todayWorkouts = useMemo(() => workouts.filter((w) => w.date === today), [workouts, today]);
  const todaySnacks = useMemo(() => snacks.filter((s) => localDateOf(s.datetime) === today), [snacks, today]);
  const todayAlcohol = alcoholLogs.find((a) => a.date === today);
  const todaySupplementLogs = useMemo(
    () => supplementLogs.filter((s) => localDateOf(s.datetime) === today),
    [supplementLogs, today],
  );
  const latestBodyLog = [...bodyLogs]
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .find((b) => b.weight != null);
  const todayBodyLog = bodyLogs.find((b) => b.id === today);
  const {preCheckup} = usePreCheckup();
  const daysToCheckup =
    preCheckup.checkup_date != null ? daysBetween(today, preCheckup.checkup_date) : null;

  const pace = useMemo(
    () => computeGoalPace(bodyLogs, profile.goals.target_weight, profile.goals.target_date, today),
    [bodyLogs, profile.goals.target_weight, profile.goals.target_date, today],
  );

  const mealStatus = (type: MealType) =>
    todayMeals.some((m) => m.meal_type === type) ? '済' : '未';

  const trend = useMemo(() => {
    const sorted = [...bodyLogs].sort((a, b) => (a.date < b.date ? -1 : 1));
    return weeklyWeightTrend(sorted);
  }, [bodyLogs]);

  const todaySugar = todaySnacks.reduce((sum, s) => sum + (s.estimated_sugar ?? 0), 0);

  const duplicateWarnings = useMemo(
    () => checkDuplicates(todaySupplementLogs, supplements),
    [todaySupplementLogs, supplements],
  );

  const improvements: string[] = [];
  if (todaySugar >= SNACK_SUGAR_CAUTION_G) {
    improvements.push(`間食の糖質がやや多めです（本日約${todaySugar}g）`);
  }
  if (trend.diff != null) {
    const sign = trend.diff >= 0 ? '+' : '';
    improvements.push(`体重は先週比${sign}${trend.diff.toFixed(1)}kgです`);
  }
  for (const w of duplicateWarnings) {
    improvements.push(`サプリ成分「${w.ingredient}」が本日${w.total}${''}摂取されています。${w.note}`);
  }

  function saveWeight() {
    if (weightInput == null) return;
    // 同じ日の腹囲・睡眠などは残し、体重だけを更新する。
    upsertBodyLog(today, {weight: weightInput});
    updateProfile({current_weight: weightInput});
    setWeightInput(null);
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <Card>
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">体重</p>
            <p className="text-3xl font-bold text-slate-800">
              {latestBodyLog?.weight ?? profile.current_weight ?? '—'}
              <span className="ml-1 text-base font-normal text-slate-400">kg</span>
            </p>
            <p className="mt-1 text-xs text-slate-400">
              身長 {profile.height ?? '未設定'}
              {profile.height ? 'cm' : ''}（設定で変更可）
            </p>
          </div>
          <div className="flex items-end gap-2">
            <NumberField label="" value={weightInput} onChange={setWeightInput} unit="kg" />
            <Button onClick={saveWeight} disabled={weightInput == null}>
              ワンタップ更新
            </Button>
          </div>
        </div>
      </Card>

      <Card>
        <SectionTitle>今日の状況</SectionTitle>
        <ul className="grid grid-cols-2 gap-y-2 text-sm text-slate-700">
          <li>食事：朝{mealStatus('朝')} / 昼{mealStatus('昼')} / 夕{mealStatus('夕')}</li>
          <li>筋トレ：{todayWorkouts.length > 0 ? '実施済み' : '未実施'}</li>
          <li>間食：{todaySnacks.length}回</li>
          <li>飲酒：{todayAlcohol ? (todayAlcohol.drank ? 'あり' : 'なし') : '未記録'}</li>
          <li>サプリ：{todaySupplementLogs.length}/{supplements.filter((s) => s.active).length}</li>
          <li>睡眠：{todayBodyLog?.sleep ?? '未入力'}{todayBodyLog?.sleep != null ? 'h' : ''}</li>
        </ul>
      </Card>

      {daysToCheckup != null && daysToCheckup >= 0 && daysToCheckup <= 30 && (
        <button
          onClick={() => onNavigate('preCheckupMode')}
          className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-left text-sm text-indigo-800"
        >
          {daysToCheckup === 0 ? '今日は健診日です' : `健診（${formatDateJa(preCheckup.checkup_date!)}）まであと${daysToCheckup}日`}
          <span className="ml-2 text-xs text-indigo-500">準備チェックを見る →</span>
        </button>
      )}

      {profile.goals.target_weight != null && (
        <Card>
          <SectionTitle>目標体重まで</SectionTitle>
          <GoalPaceSummary pace={pace} compact />
        </Card>
      )}

      <Card>
        <SectionTitle>今日の改善ポイント（最大3つ）</SectionTitle>
        {improvements.length === 0 ? (
          <p className="text-sm text-slate-500">現時点で特筆すべき事実はありません。</p>
        ) : (
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
            {improvements.slice(0, 3).map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={() => onNavigate('meals')}>食事を記録</Button>
        <Button variant="secondary" onClick={() => onNavigate('snacks')}>間食を記録</Button>
        <Button variant="secondary" onClick={() => onNavigate('workouts')}>筋トレを記録</Button>
        <Button variant="secondary" onClick={() => onNavigate('supplements')}>サプリ</Button>
        <Button variant="secondary" onClick={() => onNavigate('weight')}>体重・睡眠を記録</Button>
        <Button variant="secondary" onClick={() => onNavigate('weeklyReport')}>週次レポート</Button>
      </div>
    </div>
  );
}
