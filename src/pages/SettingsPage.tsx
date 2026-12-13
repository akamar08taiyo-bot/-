import {useRef, useState, type ChangeEvent} from 'react';
import {EMPTY_PROFILE, useProfile} from '../lib/useProfile';
import {getDocValue} from '../lib/localDb';
import {useCollection} from '../lib/useCollection';
import {exportAsJson, exportCollectionAsCsv} from '../lib/exportData';
import {buildBackup, planRestore, type RestorePlan} from '../lib/backup';
import {Button, Card, ConfirmDialog, NumberField, SectionTitle, TextField} from '../components/ui';
import type {BodyLog, HealthCheck, Meal, Profile} from '../types';

export function SettingsPage() {
  const {profile, updateProfile} = useProfile();
  const [height, setHeight] = useState<number | null>(profile.height);
  const [targetWeight, setTargetWeight] = useState<number | null>(profile.goals.target_weight);
  const [targetBodyFat, setTargetBodyFat] = useState<number | null>(profile.goals.target_body_fat);
  const [notes, setNotes] = useState(profile.notes);
  const [savedMsg, setSavedMsg] = useState(false);

  const {data: healthChecks} = useCollection<HealthCheck>('health_checks');
  const {data: bodyLogs} = useCollection<BodyLog>('body_logs');
  const {data: meals} = useCollection<Meal>('meals');

  const fileInput = useRef<HTMLInputElement>(null);
  const [restorePlan, setRestorePlan] = useState<RestorePlan | null>(null);
  const [restoreMsg, setRestoreMsg] = useState<{ok: boolean; text: string} | null>(null);

  function save() {
    updateProfile({
      height,
      // 目標日など、この画面にない目標項目は保持する
      goals: {...profile.goals, target_weight: targetWeight, target_body_fat: targetBodyFat},
      notes,
    });
    setSavedMsg(true);
    setTimeout(() => setSavedMsg(false), 2000);
  }

  async function onFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // 同じファイルを選び直せるようにする
    if (!file) return;
    const result = planRestore(await file.text());
    if ('error' in result) {
      setRestoreMsg({ok: false, text: result.error});
      return;
    }
    setRestoreMsg(null);
    setRestorePlan(result);
  }

  function applyRestore() {
    if (!restorePlan) return;
    restorePlan.apply();
    // 入力欄を復元後の値に合わせる（古い値のまま「保存」して上書きしないように）
    const restored = getDocValue<Profile>('profile', EMPTY_PROFILE);
    setHeight(restored.height);
    setTargetWeight(restored.goals.target_weight);
    setTargetBodyFat(restored.goals.target_body_fat);
    setNotes(restored.notes);
    setRestorePlan(null);
    setRestoreMsg({ok: true, text: 'バックアップから復元しました。'});
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <Card>
        <SectionTitle>目標・基本情報</SectionTitle>
        <div className="flex flex-col gap-3">
          <NumberField label="身長" value={height} onChange={setHeight} unit="cm" />
          <NumberField label="目標体重（未確定事項として空欄可）" value={targetWeight} onChange={setTargetWeight} unit="kg" />
          <NumberField label="目標体脂肪率（未確定事項として空欄可）" value={targetBodyFat} onChange={setTargetBodyFat} unit="%" />
          <TextField label="メモ" value={notes} onChange={setNotes} />
          <Button onClick={save}>保存</Button>
          {savedMsg && <p className="text-sm text-emerald-600">保存しました</p>}
        </div>
      </Card>

      <Card>
        <SectionTitle>データのバックアップ</SectionTitle>
        <p className="mb-3 text-xs text-slate-400">
          データはこの端末のブラウザにのみ保存されています。ブラウザのデータを消去したり別の端末で開いたりすると復元できないため、週1回程度の手動バックアップを推奨します。
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => exportAsJson(buildBackup())}>すべてJSONでエクスポート</Button>
          <Button variant="secondary" onClick={() => exportCollectionAsCsv('health_checks', healthChecks)}>
            健診データCSV
          </Button>
          <Button variant="secondary" onClick={() => exportCollectionAsCsv('body_logs', bodyLogs)}>
            体重ログCSV
          </Button>
          <Button variant="secondary" onClick={() => exportCollectionAsCsv('meals', meals)}>
            食事記録CSV
          </Button>
        </div>

        <div className="mt-4 border-t border-slate-100 pt-4">
          <p className="mb-2 text-sm font-medium text-slate-700">バックアップから復元</p>
          <p className="mb-3 text-xs text-slate-400">
            エクスポートしたJSONファイルを読み込みます。機種変更やブラウザの切り替え時に使えます。
          </p>
          <input ref={fileInput} type="file" accept="application/json,.json" onChange={onFileSelected} className="hidden" />
          <Button variant="secondary" onClick={() => fileInput.current?.click()}>
            JSONファイルを選ぶ
          </Button>
          {restoreMsg && (
            <p className={`mt-2 text-sm ${restoreMsg.ok ? 'text-emerald-600' : 'text-rose-600'}`}>{restoreMsg.text}</p>
          )}
        </div>
      </Card>

      <ConfirmDialog
        open={restorePlan != null}
        title="バックアップから復元しますか？"
        message={
          <div className="flex flex-col gap-2">
            {restorePlan?.exportedAt && (
              <p>書き出し日時：{new Date(restorePlan.exportedAt).toLocaleString('ja-JP')}</p>
            )}
            <ul className="list-disc pl-4">
              {restorePlan?.rows.map((r) => (
                <li key={r.label}>
                  {r.label}：{r.count}件
                </li>
              ))}
            </ul>
            <p className="font-medium text-rose-600">
              上記の項目は、この端末の現在のデータがファイルの内容で置き換わります（ファイルにない項目はそのまま残ります）。
            </p>
          </div>
        }
        onCancel={() => setRestorePlan(null)}
        onConfirm={applyRestore}
      />
    </div>
  );
}
