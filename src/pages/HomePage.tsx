import {useMemo, useState} from 'react';
import {setItemWithId} from '../lib/localDb';
import {useCollection} from '../lib/useCollection';
import {useProfile} from '../lib/useProfile';
import {isOnLocalDay, todayStr} from '../lib/date';
import {weeklyWeightTrend} from '../lib/weightTrend';
import {checkDuplicates} from '../lib/supplementDuplicates';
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

  const todayMeals = useMemo(() => meals.filter((m) => isOnLocalDay(m.datetime, today)), [meals, today]);
  const todayWorkouts = useMemo(() => workouts.filter((w) => w.date === today), [workouts, today]);
  const todaySnacks = useMemo(() => snacks.filter((s) => isOnLocalDay(s.datetime, today)), [snacks, today]);
  const todayAlcohol = alcoholLogs.find((a) => a.date === today);
  const todaySupplementLogs = useMemo(
    () => supplementLogs.filter((s) => isOnLocalDay(s.datetime, today)),
    [supplementLogs, today],
  );
  const latestBodyLog = [...bodyLogs].sort((a, b) => (a.date < b.date ? 1 : -1))[0];

  const mealStatus = (type: MealType) =>
    todayMeals.some((m) => m.meal_type === type) ? '済' : '未';

  const trend = useMemo(() => {
    const sorted = [...bodyLogs].sort((a, b) => (a.date < b.date ? -1 : 1));
    return weeklyWeightTrend(sorted);
  }, [bodyLogs]);

  // 小数の足し算の誤差（12.1 + 13.2 = 25.299999999999997）を表示に出さない
  const todaySugar = Math.round(todaySnacks.reduce((sum, s) => sum + (s.estimated_sugar ?? 0), 0) * 10) / 10;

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
    // 同じ日に先に記録した腹囲などを null で上書きしない
    const existing = bodyLogs.find((b) => b.id === today);
    setItemWithId<BodyLog>('body_logs', today, {
      waist: null,
      body_fat: null,
      sleep: null,
      fatigue: null,
      ...existing,
      id: today,
      date: today,
      weight: weightInput,
    });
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
          <li>睡眠：{latestBodyLog?.sleep ?? '未入力'}{latestBodyLog?.sleep != null ? 'h' : ''}</li>
        </ul>
      </Card>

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
      </div>
    </div>
  );
}
