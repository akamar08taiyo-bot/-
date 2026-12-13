import {useMemo, useState} from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {useCollection} from '../lib/useCollection';
import {useProfile} from '../lib/useProfile';
import {upsertBodyLog} from '../lib/bodyLogs';
import {formatDateJa, todayStr} from '../lib/date';
import {computeGoalPace} from '../lib/goalPace';
import {Button, Card, ChipGroup, DateField, NumberField, SectionTitle} from '../components/ui';
import {GoalPaceSummary} from '../components/GoalPaceCard';
import type {BodyLog, HealthCheck} from '../types';

const FATIGUE_OPTIONS = ['少ない', 'ふつう', '強い'] as const;
type Fatigue = (typeof FATIGUE_OPTIONS)[number];

export function WeightPage() {
  const {data: bodyLogs} = useCollection<BodyLog>('body_logs');
  const {data: healthChecks} = useCollection<HealthCheck>('health_checks');
  const {profile, updateProfile} = useProfile();
  const today = todayStr();

  const todayLog = bodyLogs.find((b) => b.id === today);
  const [weight, setWeight] = useState<number | null>(todayLog?.weight ?? null);
  const [bodyFat, setBodyFat] = useState<number | null>(todayLog?.body_fat ?? null);
  const [waist, setWaist] = useState<number | null>(todayLog?.waist ?? null);
  const [sleep, setSleep] = useState<number | null>(todayLog?.sleep ?? null);
  const [fatigue, setFatigue] = useState<Fatigue | null>(
    FATIGUE_OPTIONS.includes(todayLog?.fatigue as Fatigue) ? (todayLog!.fatigue as Fatigue) : null,
  );
  const [savedToday, setSavedToday] = useState(false);

  const [targetWeight, setTargetWeight] = useState<number | null>(profile.goals.target_weight);
  const [targetBodyFat, setTargetBodyFat] = useState<number | null>(profile.goals.target_body_fat);
  const [targetDate, setTargetDate] = useState(profile.goals.target_date ?? '');
  const [savedGoals, setSavedGoals] = useState(false);

  const chartData = useMemo(() => {
    const points = new Map<string, {date: string; body_log_weight?: number; health_check_weight?: number}>();
    for (const b of bodyLogs) {
      if (b.weight == null) continue;
      points.set(b.date, {...points.get(b.date), date: b.date, body_log_weight: b.weight});
    }
    for (const h of healthChecks) {
      if (h.weight == null || h.archived) continue;
      points.set(h.date, {...points.get(h.date), date: h.date, health_check_weight: h.weight});
    }
    const sorted = Array.from(points.values()).sort((a, b) => (a.date < b.date ? -1 : 1));
    // 年をまたぐ場合は「24/11/18」のように年も付けて、別の年の同じ月日と区別する
    const multiYear = new Set(sorted.map((p) => p.date.slice(0, 4))).size > 1;
    return sorted.map((p) => ({
      ...p,
      label: multiYear ? `${p.date.slice(2, 4)}/${formatDateJa(p.date)}` : formatDateJa(p.date),
    }));
  }, [bodyLogs, healthChecks]);

  const pace = useMemo(
    () => computeGoalPace(bodyLogs, profile.goals.target_weight, profile.goals.target_date, today),
    [bodyLogs, profile.goals.target_weight, profile.goals.target_date, today],
  );

  const latestBodyFat = [...bodyLogs]
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .find((b) => b.body_fat != null)?.body_fat;

  const hasTodayInput = [weight, bodyFat, waist, sleep, fatigue].some((v) => v != null);

  function saveToday() {
    upsertBodyLog(today, {weight, body_fat: bodyFat, waist, sleep, fatigue});
    if (weight != null) updateProfile({current_weight: weight});
    setSavedToday(true);
    setTimeout(() => setSavedToday(false), 2000);
  }

  function saveGoals() {
    updateProfile({
      goals: {
        ...profile.goals,
        target_weight: targetWeight,
        target_body_fat: targetBodyFat,
        target_date: targetDate || null,
      },
    });
    setSavedGoals(true);
    setTimeout(() => setSavedGoals(false), 2000);
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <Card>
        <SectionTitle>今日の記録（{formatDateJa(today)}）</SectionTitle>
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="体重" value={weight} onChange={setWeight} unit="kg" />
          <NumberField label="体脂肪率" value={bodyFat} onChange={setBodyFat} unit="%" />
          <NumberField label="腹囲" value={waist} onChange={setWaist} unit="cm" />
          <NumberField label="睡眠時間" value={sleep} onChange={setSleep} unit="時間" step={0.5} />
        </div>
        <div className="mt-3 flex flex-col gap-1 text-sm text-slate-600">
          <span>疲労感</span>
          <ChipGroup<Fatigue> options={FATIGUE_OPTIONS} value={fatigue} onChange={setFatigue} allowNone />
        </div>
        <p className="mt-2 text-xs text-slate-400">測っていない項目は空欄のままで構いません。</p>
        <div className="mt-3 flex items-center gap-3">
          <Button onClick={saveToday} disabled={!hasTodayInput && !todayLog}>
            保存
          </Button>
          {savedToday && <span className="text-sm text-emerald-600">保存しました</span>}
        </div>
      </Card>

      <Card>
        <SectionTitle>目標までのペース</SectionTitle>
        <GoalPaceSummary pace={pace} />
      </Card>

      <Card>
        <SectionTitle>体重推移</SectionTitle>
        <p className="mb-2 text-xs text-slate-400">
          日々の体重と健診時の体重を重ねて表示しています。
          {profile.goals.target_weight != null && '点線は目標体重です。'}
        </p>
        <div className="h-64 w-full">
          <ResponsiveContainer>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{fontSize: 12}} />
              <YAxis domain={['auto', 'auto']} tick={{fontSize: 12}} />
              <Tooltip />
              <Legend />
              {profile.goals.target_weight != null && (
                // React 19 では関数コンポーネントの defaultProps が効かないため、軸IDを明示する
                // （省略すると ifOverflow="extendDomain" で目標値まで軸が広がらない）
                <ReferenceLine
                  xAxisId={0}
                  yAxisId={0}
                  y={profile.goals.target_weight}
                  stroke="#f59e0b"
                  strokeDasharray="6 4"
                  ifOverflow="extendDomain"
                  label={{value: '目標', position: 'insideTopRight', fontSize: 11, fill: '#b45309'}}
                />
              )}
              <Line
                type="monotone"
                dataKey="body_log_weight"
                name="日次体重"
                stroke="#059669"
                dot={{r: 3}}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="health_check_weight"
                name="健診体重"
                stroke="#6366f1"
                dot={{r: 4}}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        {latestBodyFat != null && (
          <p className="mt-2 text-xs text-slate-500">直近の体脂肪率：{latestBodyFat}%</p>
        )}
      </Card>

      <Card>
        <SectionTitle>目標値</SectionTitle>
        <div className="flex flex-col gap-3">
          <NumberField label="目標体重" value={targetWeight} onChange={setTargetWeight} unit="kg" />
          <DateField label="目標日（任意）" value={targetDate} onChange={setTargetDate} />
          <NumberField label="目標体脂肪率" value={targetBodyFat} onChange={setTargetBodyFat} unit="%" />
          <div className="flex items-center gap-3">
            <Button onClick={saveGoals}>保存</Button>
            {savedGoals && <span className="text-sm text-emerald-600">保存しました</span>}
          </div>
        </div>
      </Card>
    </div>
  );
}
