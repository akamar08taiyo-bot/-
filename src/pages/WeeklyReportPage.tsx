import {useMemo, useState} from 'react';
import {ChevronLeft, ChevronRight} from 'lucide-react';
import {useCollection} from '../lib/useCollection';
import {addDays, formatDateJa, startOfWeek, todayStr} from '../lib/date';
import {formatSignedKg} from '../lib/goalPace';
import {summarizeWeek, weekHighlights, weekRangeLabel, weekReportText, type WeekData} from '../lib/weeklyReport';
import {Button, Card, SectionTitle} from '../components/ui';
import type {AlcoholLog, BodyLog, Meal, SnackLog, Supplement, SupplementLog, Workout} from '../types';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // クリップボードAPIが使えない環境向けの代替手段
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export function WeeklyReportPage() {
  const {data: bodyLogs} = useCollection<BodyLog>('body_logs');
  const {data: meals} = useCollection<Meal>('meals');
  const {data: snacks} = useCollection<SnackLog>('snacks_log');
  const {data: alcoholLogs} = useCollection<AlcoholLog>('alcohol_log');
  const {data: workouts} = useCollection<Workout>('workouts');
  const {data: supplements} = useCollection<Supplement>('supplements');
  const {data: supplementLogs} = useCollection<SupplementLog>('supplement_logs');

  const today = todayStr();
  const thisWeek = startOfWeek(today);
  const [weekStart, setWeekStart] = useState(thisWeek);
  const [copyState, setCopyState] = useState<'idle' | 'done' | 'failed'>('idle');

  const data: WeekData = useMemo(
    () => ({bodyLogs, meals, snacks, alcoholLogs, workouts, supplements, supplementLogs}),
    [bodyLogs, meals, snacks, alcoholLogs, workouts, supplements, supplementLogs],
  );
  const cur = useMemo(() => summarizeWeek(data, weekStart, today), [data, weekStart, today]);
  const prev = useMemo(() => summarizeWeek(data, addDays(weekStart, -7), today), [data, weekStart, today]);
  const highlights = weekHighlights(cur, prev);
  const n = cur.elapsedDays;

  async function copy() {
    const ok = await copyText(weekReportText(cur, prev, today));
    setCopyState(ok ? 'done' : 'failed');
    setTimeout(() => setCopyState('idle'), 2500);
  }

  const stats: {label: string; value: string; note?: string}[] = [
    {
      label: '体重（平均）',
      value: cur.weightAvg != null ? `${cur.weightAvg.toFixed(1)}kg` : '記録なし',
      note:
        cur.weightAvg != null
          ? `${cur.weightEntries}件${prev.weightAvg != null ? `・前週比 ${formatSignedKg(cur.weightAvg - prev.weightAvg)}` : ''}`
          : undefined,
    },
    {
      label: '食事の記録',
      value: `朝${cur.mealDays['朝']}・昼${cur.mealDays['昼']}・夕${cur.mealDays['夕']}`,
      note: `${n}日中の記録日数`,
    },
    {
      label: 'エネルギー（1日平均）',
      value: cur.calorieAvg != null ? `${Math.round(cur.calorieAvg).toLocaleString()}kcal` : '—',
      note: cur.calorieAvg != null ? `入力のある${cur.calorieDays}日の平均` : 'カロリーの入力なし',
    },
    {
      label: 'たんぱく質（1日平均）',
      value: cur.proteinAvg != null ? `${Math.round(cur.proteinAvg)}g` : '—',
      note: cur.proteinAvg != null ? `入力のある${cur.proteinDays}日の平均` : 'たんぱく質の入力なし',
    },
    {
      label: '間食',
      value: `${cur.snackCount}回`,
      note: `${cur.snackSugarTotal != null ? `糖質 約${Math.round(cur.snackSugarTotal)}g・` : ''}前週 ${prev.snackCount}回`,
    },
    {
      label: '飲酒',
      value: `${cur.alcoholDays}日`,
      note: `なし${cur.soberDays}日・未記録${cur.alcoholUnrecorded}日`,
    },
    {
      label: '筋トレ',
      value: `${cur.workoutDays}日`,
      note: cur.bodyParts.length > 0 ? cur.bodyParts.map((p) => `${p.part}${p.count}`).join('・') : `前週 ${prev.workoutDays}日`,
    },
    {
      label: '睡眠（平均）',
      value: cur.sleepAvg != null ? `${cur.sleepAvg.toFixed(1)}時間` : '—',
      note: cur.sleepAvg != null ? `${cur.sleepEntries}件` : '記録なし',
    },
  ];
  if (cur.supplement) {
    stats.push({label: 'サプリ', value: `${cur.supplement.taken}/${cur.supplement.expected}`, note: '記録した回数／予定回数'});
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <Card>
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => setWeekStart(addDays(weekStart, -7))}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            aria-label="前の週"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="text-center">
            <p className="font-bold text-slate-800">{weekRangeLabel(cur)}</p>
            <p className="text-xs text-slate-400">
              {weekStart === thisWeek ? `今週（${n}日目まで）` : weekStart > thisWeek ? '未来の週' : '過去の週'}
            </p>
          </div>
          <button
            onClick={() => setWeekStart(addDays(weekStart, 7))}
            disabled={weekStart >= thisWeek}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
            aria-label="次の週"
          >
            <ChevronRight size={20} />
          </button>
        </div>
        {weekStart !== thisWeek && (
          <div className="mt-2 text-center">
            <button onClick={() => setWeekStart(thisWeek)} className="text-xs text-emerald-700 underline">
              今週に戻る
            </button>
          </div>
        )}
      </Card>

      <Card>
        <SectionTitle>前週との比較</SectionTitle>
        {highlights.length === 0 ? (
          <p className="text-sm text-slate-500">比較できる記録がまだありません。</p>
        ) : (
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
            {highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ol>
        )}
      </Card>

      <Card>
        <SectionTitle>今週のまとめ</SectionTitle>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          {stats.map((s) => (
            <div key={s.label}>
              <dt className="text-xs text-slate-500">{s.label}</dt>
              <dd className="font-medium text-slate-800">{s.value}</dd>
              {s.note && <dd className="text-xs text-slate-400">{s.note}</dd>}
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-slate-400">入力された値だけを集計しています（未入力の日は0として扱いません）。</p>
      </Card>

      <Card>
        <SectionTitle>日ごとの記録</SectionTitle>
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] text-slate-700 sm:text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="px-0.5 py-1 text-left font-normal">日付</th>
                <th className="px-0.5 py-1 text-right font-normal">体重</th>
                <th className="px-0.5 py-1 text-center font-normal">食事</th>
                <th className="px-0.5 py-1 text-right font-normal">kcal</th>
                <th className="px-0.5 py-1 text-right font-normal">P(g)</th>
                <th className="px-0.5 py-1 text-right font-normal">間食</th>
                <th className="px-0.5 py-1 text-center font-normal">酒</th>
                <th className="px-0.5 py-1 text-center font-normal">筋トレ</th>
              </tr>
            </thead>
            <tbody>
              {cur.days.map((d) => (
                <tr
                  key={d.date}
                  className={`border-b border-slate-100 ${d.future ? 'text-slate-300' : ''} ${d.date === today ? 'bg-emerald-50' : ''}`}
                >
                  <td className="px-0.5 py-1">
                    {formatDateJa(d.date)}({d.weekday})
                  </td>
                  <td className="px-0.5 py-1 text-right">{d.weight ?? '—'}</td>
                  <td className="px-0.5 py-1 text-center">{d.future ? '' : d.mealTypes.join('') || '—'}</td>
                  <td className="px-0.5 py-1 text-right">{d.calories != null ? Math.round(d.calories) : '—'}</td>
                  <td className="px-0.5 py-1 text-right">{d.protein != null ? Math.round(d.protein) : '—'}</td>
                  <td className="px-0.5 py-1 text-right">{d.future ? '' : d.snackCount}</td>
                  <td className="px-0.5 py-1 text-center">{d.future ? '' : d.alcohol == null ? '—' : d.alcohol ? '○' : '×'}</td>
                  <td className="px-0.5 py-1 text-center">{d.future ? '' : d.workoutCount > 0 ? '○' : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-slate-400">酒：○=飲んだ ×=飲まなかった —=未記録 ／ P=たんぱく質</p>
      </Card>

      <div className="flex items-center gap-3">
        <Button onClick={copy}>レポートをテキストでコピー</Button>
        {copyState === 'done' && <span className="text-sm text-emerald-600">コピーしました</span>}
        {copyState === 'failed' && <span className="text-sm text-rose-600">コピーできませんでした</span>}
      </div>
    </div>
  );
}
