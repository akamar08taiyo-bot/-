import {getCollection, setItemWithId} from './localDb';
import type {BodyLog} from '../types';

export type BodyLogFields = Omit<BodyLog, 'id' | 'date'>;

const EMPTY_FIELDS: BodyLogFields = {
  weight: null,
  waist: null,
  body_fat: null,
  sleep: null,
  fatigue: null,
};

// 日付単位の body_logs を更新する。渡した項目だけを書き換え、同じ日の他の項目（腹囲・睡眠など）は残す。
export function upsertBodyLog(date: string, patch: Partial<BodyLogFields>) {
  const existing = getCollection<BodyLog>('body_logs').find((b) => b.id === date);
  setItemWithId<BodyLog>('body_logs', date, {
    ...EMPTY_FIELDS,
    ...existing,
    ...patch,
    id: date,
    date,
  });
}
