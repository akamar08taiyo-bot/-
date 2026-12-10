// 受注残・進捗管理で売上済・未売上にした案件を、売上見込みの施工済・納品済に合わせる（progressDone.ts。ユーザーの指示
// 「もし仮に受注管理表で施工済みにした場合は、申請書の方でも施工済みにするようにしてください」2026-12-10）。
// 開いたとき（同期を始めた端末はクラウドを読み終えてから）・画面に戻ったとき・受注残が書いたとき（storage のできごと）・特定福祉用具のまとめが書きかわったとき
// （売上見込みの見えない枠の特定福祉用具のアプリが書く。納品済は案件の状態が分からないと合わせられない）に読む。画面には何も出さない（合わせたときだけ知らせる）
import {useEffect, useRef} from 'react';
import {applyProgressJobs, applyProgressSettings, PROGRESS_DONE_KEY, readProgressDone} from '../progressDone.ts';
import type {ProgressDone} from '../progressDone.ts';
import {readTokuteiSales, TOKUTEI_SALES_KEY} from '../salesPlan.ts';
import type {AppData} from '../types.ts';
import type {Update} from '../useStore.ts';
import {useToast} from './ui.tsx';

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

export function ProgressDoneSync({data, update, ready}: {data: AppData; update: Update; ready: boolean}) {
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const dataRef = useRef(data);
  dataRef.current = data;
  // この画面で合わせた分（キー・売上済か・時刻）。合わせたあと画面が描き直される前に、もう一度読んでも数えない
  const applied = useRef(new Set<string>());
  useEffect(() => {
    if (!ready) return;
    const run = () => {
      const d = dataRef.current;
      const all = readProgressDone(read(PROGRESS_DONE_KEY), d.settings.officeName);
      const sig = (k: string) => `${k}|${all[k].done}|${all[k].at}`;
      const p: ProgressDone = Object.fromEntries(Object.entries(all).filter(([k]) => !applied.current.has(sig(k))));
      if (!Object.keys(p).length) return;
      const tokutei = readTokuteiSales(read(TOKUTEI_SALES_KEY)).rows;
      const keys = [...applyProgressJobs(d.jobs, p).keys, ...applyProgressSettings(d.settings, tokutei, p).keys];
      if (!keys.length) return;
      keys.forEach((k) => applied.current.add(sig(k)));
      if (keys.some((k) => k.startsWith('jutaku:'))) update('jobs', (list) => applyProgressJobs(list, p).jobs);
      if (keys.some((k) => k.startsWith('tokutei:'))) update('settings', (s) => applyProgressSettings(s, tokutei, p).settings);
      toastRef.current(`受注残・進捗管理で売上済・未売上にした ${keys.length}件を、施工済・納品済に合わせました`);
    };
    run();
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === PROGRESS_DONE_KEY || e.key === TOKUTEI_SALES_KEY) run();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', run);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', run);
    };
  }, [ready, update]);
  return null;
}
