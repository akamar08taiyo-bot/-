import {useMemo} from 'react';
import {useCollection} from '../lib/useCollection';
import {usePreCheckup} from '../lib/usePreCheckup';
import {addDays, daysBetween, formatDateJa, todayStr, weekdayJa} from '../lib/date';
import {formatSignedKg} from '../lib/goalPace';
import {summarizeWeek} from '../lib/weeklyReport';
import {Button, Card, DateField, SectionTitle} from '../components/ui';
import type {AlcoholLog, BodyLog, HealthCheck, Meal, SnackLog, Supplement, SupplementLog, Workout} from '../types';

// 健診前の準備を支援する画面。一般的な準備項目を並べるだけで、絶食・服薬などの具体的な指示はしない
// （健診機関の案内と主治医の指示を最優先にする）。

const CHECKLIST: {id: string; label: string}[] = [
  {id: 'forms', label: '受診票・問診票を記入した'},
  {id: 'insurance', label: '保険証（マイナ保険証）を用意した'},
  {id: 'samples', label: '検便・検尿の容器と採取する日を確認した'},
  {id: 'fasting', label: '前日の夕食の時間・食事を控え始める時刻を案内で確認した'},
  {id: 'alcohol', label: '前日の飲酒・激しい運動について案内を確認した'},
  {id: 'medication', label: '当日朝の服薬について、案内または主治医の指示を確認した'},
  {id: 'medlist', label: '服用中の薬・サプリの一覧を用意した'},
  {id: 'clothes', label: '着脱しやすい服装・アクセサリー類を確認した'},
];

const KEY_ITEMS: {key: keyof HealthCheck; label: string; unit?: string}[] = [
  {key: 'weight', label: '体重', unit: 'kg'},
  {key: 'waist', label: '腹囲', unit: 'cm'},
  {key: 'systolic_bp', label: '収縮期血圧', unit: 'mmHg'},
  {key: 'diastolic_bp', label: '拡張期血圧', unit: 'mmHg'},
  {key: 'ldl', label: 'LDL', unit: 'mg/dL'},
  {key: 'hdl', label: 'HDL', unit: 'mg/dL'},
  {key: 'triglycerides', label: '中性脂肪', unit: 'mg/dL'},
  {key: 'fasting_glucose', label: '空腹時血糖', unit: 'mg/dL'},
  {key: 'hba1c', label: 'HbA1c', unit: '%'},
  {key: 'uric_acid', label: '尿酸', unit: 'mg/dL'},
  {key: 'ast', label: 'AST', unit: 'U/L'},
  {key: 'alt', label: 'ALT', unit: 'U/L'},
  {key: 'ggt', label: 'γ-GT', unit: 'U/L'},
  {key: 'egfr', label: 'eGFR', unit: 'mL/min/1.73㎡'},
];

export function PreCheckupPage() {
  const {preCheckup, updatePreCheckup} = usePreCheckup();
  const {data: bodyLogs} = useCollection<BodyLog>('body_logs');
  const {data: meals} = useCollection<Meal>('meals');
  const {data: snacks} = useCollection<SnackLog>('snacks_log');
  const {data: alcoholLogs} = useCollection<AlcoholLog>('alcohol_log');
  const {data: workouts} = useCollection<Workout>('workouts');
  const {data: supplements} = useCollection<Supplement>('supplements');
  const {data: supplementLogs} = useCollection<SupplementLog>('supplement_logs');
  const {data: healthChecks} = useCollection<HealthCheck>('health_checks');

  const today = todayStr();
  const checkupDate = preCheckup.checkup_date;
  const daysLeft = checkupDate ? daysBetween(today, checkupDate) : null;

  // 直近7日（今日を含む）と、その前の7日。
  const [recent, before] = useMemo(() => {
    const data = {bodyLogs, meals, snacks, alcoholLogs, workouts, supplements, supplementLogs};
    return [summarizeWeek(data, addDays(today, -6), today), summarizeWeek(data, addDays(today, -13), today)];
  }, [bodyLogs, meals, snacks, alcoholLogs, workouts, supplements, supplementLogs, today]);

  const checks = healthChecks.filter((c) => !c.archived).sort((a, b) => (a.date < b.date ? 1 : -1));
  const lastCheck = checks[0];
  const priorCheck = checks[1];

  const doneCount = CHECKLIST.filter((c) => preCheckup.checklist[c.id]).length;
  const activeSupplements = supplements.filter((s) => s.active);

  function toggle(id: string) {
    updatePreCheckup({checklist: {...preCheckup.checklist, [id]: !preCheckup.checklist[id]}});
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <Card>
        <SectionTitle>次回の健診日</SectionTitle>
        <div className="flex items-end gap-3">
          <div className="flex-1">
            <DateField
              label="健診日"
              value={checkupDate ?? ''}
              onChange={(v) => updatePreCheckup({checkup_date: v || null})}
            />
          </div>
          {checkupDate && (
            <Button variant="secondary" onClick={() => updatePreCheckup({checkup_date: null})}>
              クリア
            </Button>
          )}
        </div>
        {daysLeft != null && (
          <p className="mt-3 text-2xl font-bold text-indigo-700">
            {daysLeft > 0 && `あと${daysLeft}日`}
            {daysLeft === 0 && '今日が健診日です'}
            {daysLeft < 0 && <span className="text-base font-normal text-slate-500">この日付は過ぎています（次回の日付に更新してください）</span>}
            {daysLeft >= 0 && (
              <span className="ml-2 text-sm font-normal text-slate-500">
                {formatDateJa(checkupDate!)}({weekdayJa(checkupDate!)})
              </span>
            )}
          </p>
        )}
      </Card>

      <Card>
        <SectionTitle>直近7日の記録</SectionTitle>
        <ul className="grid grid-cols-2 gap-y-2 text-sm text-slate-700">
          <li>
            体重（平均）：
            {recent.weightAvg != null ? `${recent.weightAvg.toFixed(1)}kg` : '記録なし'}
            {recent.weightAvg != null && before.weightAvg != null && (
              <span className="text-xs text-slate-400">（その前の7日比 {formatSignedKg(recent.weightAvg - before.weightAvg)}）</span>
            )}
          </li>
          <li>
            飲酒：{recent.alcoholDays}日
            <span className="text-xs text-slate-400">（未記録{recent.alcoholUnrecorded}日）</span>
          </li>
          <li>間食：{recent.snackCount}回</li>
          <li>筋トレ：{recent.workoutDays}日</li>
          <li>睡眠（平均）：{recent.sleepAvg != null ? `${recent.sleepAvg.toFixed(1)}時間` : '記録なし'}</li>
        </ul>
      </Card>

      <Card>
        <SectionTitle>前回の健診結果</SectionTitle>
        {!lastCheck ? (
          <p className="text-sm text-slate-500">健診データがまだ登録されていません（「健診データ」画面で入力できます）。</p>
        ) : (
          <>
            <p className="mb-2 text-xs text-slate-400">
              {lastCheck.date} の結果{priorCheck ? `（かっこ内は ${priorCheck.date}）` : ''}。数値の提示のみで、判断は医師にご相談ください。
            </p>
            <ul className="grid grid-cols-2 gap-y-1 text-sm text-slate-700">
              {KEY_ITEMS.filter((f) => lastCheck[f.key] != null).map((f) => {
                const prior = priorCheck?.[f.key];
                return (
                  <li key={String(f.key)}>
                    {f.label}: {String(lastCheck[f.key])}
                    {f.unit ?? ''}
                    {typeof prior === 'number' && <span className="text-slate-400">（{prior}）</span>}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>

      <Card>
        <div className="mb-1 flex items-center justify-between">
          <SectionTitle>準備チェック（{doneCount}/{CHECKLIST.length}）</SectionTitle>
          {doneCount > 0 && (
            <button onClick={() => updatePreCheckup({checklist: {}})} className="text-xs text-slate-500 underline">
              すべて外す
            </button>
          )}
        </div>
        <p className="mb-3 text-xs text-slate-400">
          一般的な準備の例です。食事・飲酒・服薬などは、健診機関からの案内と主治医の指示を最優先にしてください。
        </p>
        <ul className="flex flex-col gap-2">
          {CHECKLIST.map((c) => (
            <li key={c.id}>
              <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={!!preCheckup.checklist[c.id]}
                  onChange={() => toggle(c.id)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-600"
                />
                <span className={preCheckup.checklist[c.id] ? 'text-slate-400 line-through' : ''}>{c.label}</span>
              </label>
              {c.id === 'medlist' && activeSupplements.length > 0 && (
                <p className="mt-1 ml-6 text-xs text-slate-500">
                  登録中のサプリ：{activeSupplements.map((s) => `${s.product_name}（${s.ingredient}）`).join('、')}
                </p>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <SectionTitle>医師・健診担当者に伝えたいこと</SectionTitle>
        <textarea
          value={preCheckup.memo}
          onChange={(e) => updatePreCheckup({memo: e.target.value})}
          rows={4}
          placeholder="例：最近の体調の変化、前回指摘された項目について聞きたいこと"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
        />
        <p className="mt-2 text-xs font-medium text-rose-600">
          胸痛・息切れ・動悸・失神・むくみなどの症状がある場合は、健診を待たずに医療機関へご相談ください。
        </p>
      </Card>
    </div>
  );
}
