// JSONバックアップの作成と復元。データは端末のlocalStorageにしかないため、
// 機種変更・ブラウザのデータ消去に備えて「書き出し」と対になる「読み込み」を用意する。
import {getCollection, getDocValue, replaceCollection, setDocValue} from './localDb';
import {EMPTY_PROFILE} from './useProfile';
import type {PreCheckup, Profile} from '../types';

export const COLLECTIONS = [
  {key: 'body_logs', label: '体重・体組成'},
  {key: 'meals', label: '食事'},
  {key: 'meal_presets', label: 'よく食べるメニュー'},
  {key: 'snacks_log', label: '間食'},
  {key: 'alcohol_log', label: '飲酒'},
  {key: 'workouts', label: '筋トレ'},
  {key: 'supplements', label: 'サプリ台帳'},
  {key: 'supplement_logs', label: 'サプリ摂取記録'},
  {key: 'health_checks', label: '健診データ'},
] as const;

const BACKUP_FORMAT = 1;

export function buildBackup(): Record<string, unknown> {
  const out: Record<string, unknown> = {
    _meta: {app: 'taiyo-health-app', format: BACKUP_FORMAT, exported_at: new Date().toISOString()},
  };
  for (const {key} of COLLECTIONS) out[key] = getCollection(key);
  // 旧形式との互換のため、単一ドキュメントも1要素の配列で書き出す。
  out.profile = [getDocValue<Profile>('profile', EMPTY_PROFILE)];
  const preCheckup = getDocValue<PreCheckup | null>('pre_checkup', null);
  if (preCheckup) out.pre_checkup = [preCheckup];
  return out;
}

export interface RestorePlan {
  rows: {label: string; count: number}[];
  exportedAt: string | null;
  apply: () => void;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v != null && !Array.isArray(v);

// 内容を検証し、置き換える件数の一覧と「実行」関数を返す。ファイルにない項目は変更しない。
export function planRestore(text: string): RestorePlan | {error: string} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {error: 'JSONとして読み込めませんでした。このアプリで書き出したバックアップファイルを選んでください。'};
  }
  if (!isObject(parsed)) return {error: 'バックアップの形式が正しくありません。'};

  const writes: (() => void)[] = [];
  const rows: RestorePlan['rows'] = [];

  for (const {key, label} of COLLECTIONS) {
    const value = parsed[key];
    if (value === undefined) continue;
    if (!Array.isArray(value) || !value.every(isObject)) {
      return {error: `「${label}」のデータ形式が正しくありません。`};
    }
    const items = value.map((item) => {
      if (typeof item.id === 'string' && item.id) return item as {id: string};
      // 日付単位の記録は日付をidにしている。それ以外はidを振り直す。
      const id = typeof item.date === 'string' && (key === 'body_logs' || key === 'alcohol_log') ? item.date : crypto.randomUUID();
      return {...item, id};
    });
    writes.push(() => replaceCollection(key, items));
    rows.push({label, count: items.length});
  }

  const profile = Array.isArray(parsed.profile) ? parsed.profile[0] : parsed.profile;
  if (isObject(profile)) {
    const goals = isObject(profile.goals) ? profile.goals : {};
    const merged = {...EMPTY_PROFILE, ...profile, goals: {...EMPTY_PROFILE.goals, ...goals}} as Profile;
    writes.push(() => setDocValue('profile', merged));
    rows.push({label: '目標・基本情報', count: 1});
  }

  const preCheckup = Array.isArray(parsed.pre_checkup) ? parsed.pre_checkup[0] : parsed.pre_checkup;
  if (isObject(preCheckup)) {
    writes.push(() => setDocValue('pre_checkup', preCheckup));
    rows.push({label: '健診前モード', count: 1});
  }

  if (writes.length === 0) return {error: 'このファイルには復元できるデータが含まれていません。'};

  const meta = isObject(parsed._meta) ? parsed._meta : null;
  return {
    rows,
    exportedAt: meta && typeof meta.exported_at === 'string' ? meta.exported_at : null,
    apply: () => writes.forEach((w) => w()),
  };
}
