import {useCallback, useEffect, useRef, useState} from 'react';
import {askPersist, cleanKey, DATA_KEYS, loadAllStamped, loadKeyStamped, loadStamps, saveKeySynced, withPortalOffice} from './storage.ts';
import type {DataKey} from './storage.ts';
import {mergeKey} from './sync.ts';
import type {AppData} from './types.ts';
import {uid} from './util.ts';
import {withAddressZip, withZipAddress} from './zip.ts';

/** 見積書作成・仕切り計算の両アプリ（とそのタブ）に「保存しました」を知らせる */
const CHANNEL = 'taiyo-sasaoka-shikiri';
const ME = uid('tab');

/**
 * アプリ全体のデータ。変更すると少し待ってから自動で保存する（入力のたびに書き込まない）。
 * 画面を閉じる・別のタブやアプリに切り替えるときは、待たずにすぐ保存する。
 * 見積書作成アプリと仕切り計算・請求書アプリは同じデータを使う。もう片方（または別のタブ）が保存したら読み直し、
 * こちらの保存とかさなったときは、両方の変更をまとめて保存する（どちらの変更も消さない）。
 */
export function useStore() {
  const [data, setData] = useState<AppData | null>(null);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const pending = useRef(new Map<DataKey, unknown>());
  const inFlight = useRef(new Set<DataKey>());
  // 保存場所にあると分かっているもの（読んだ・保存したもの）と、その印。ほかが保存したかどうかは印で分かる
  const base = useRef(new Map<DataKey, unknown>());
  const stamps = useRef(new Map<DataKey, string | undefined>());
  const timer = useRef<number | null>(null);
  const composing = useRef(false); // 日本語の変換中
  const held = useRef<AppData['jobs'] | null>(null); // 変換中に、住所・郵便番号の入れかえを見送ったときの、変換の前の様邸
  const channel = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    loadAllStamped()
      .then(({data: d, stamps: st}) => {
        for (const k of DATA_KEYS) {
          base.current.set(k, d[k]);
          stamps.current.set(k, st[k]);
        }
        setData(d);
        // 読めたら、この端末のブラウザにデータを消さないよう頼む（結果は使わない。storage.ts の askPersist）
        void askPersist();
      })
      .catch((e) => setLoadError(String(e?.message ?? e)));
  }, []);

  const schedule = useRef<() => void>(() => {});
  // 今している保存（全部が終わると解決する）。保存することがなくても、保存の途中ならそれを待つ（特定福祉用具の useStore.ts と同じ。
  // 前は保存の途中でも「保存した」と返していたので、新しい版の「⟳ 読み込み直す」で、書いている途中の最後の直しが消えることがあった。2026-11-08 のデバッグ）
  const saving = useRef<Promise<boolean>>(Promise.resolve(true));

  /** まだ保存していない変更をすぐ保存する（「保存」ボタン・画面を閉じるとき）。保存の途中なら、それが終わるまで待つ。保存できたら true */
  const flush = useCallback((): Promise<boolean> => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    const items = [...pending.current.entries()];
    pending.current.clear();
    if (items.length === 0) return saving.current;
    const saves = items.map(async ([key, value]) => {
      inFlight.current.add(key);
      try {
        const res = await saveKeySynced(key, value, stamps.current.get(key), (theirs) =>
          // 3つとも読み直したときと同じ形にしてから比べる（画面で作ったものには、保存場所から読んだものにない空の項目がある。
          // そのままだと、手を付けていない方を「向こうが直した」と見て、こちらで消したものが戻る 2026-12-13 のデバッグ）
          mergeKey(key, cleanKey(key, base.current.get(key)) as never, cleanKey(key, value) as never, cleanKey(key, theirs)),
        );
        stamps.current.set(key, res.stamp);
        base.current.set(key, res.value);
        if (res.merged) {
          // ほかのアプリ・タブの変更とまとめた。保存しているあいだにまた打っていたら、まとめたものの上に足し直す
          setData((prev) => {
            if (!prev) return prev;
            const cur = prev[key];
            if (cur === value) return {...prev, [key]: res.value};
            const again = mergeKey(key, cleanKey(key, value) as never, cleanKey(key, cur) as never, res.value as never);
            pending.current.set(key, again);
            schedule.current();
            return {...prev, [key]: again};
          });
        }
        channel.current?.postMessage({from: ME, key, stamp: res.stamp});
      } catch (e) {
        // IndexedDB に書けなかった（空き容量がないなど）。localStorage に書いても、次に開くときは IndexedDB の前のデータを読むので
        // 保存できたことにしない（下で警告を出す）。まだ保存していない変更として残し、次の保存（入力・💾・画面を閉じるとき）でもう一度書く。
        // IndexedDB を使えない端末は saveKeySynced が localStorage に保存している（そこでも失敗したときだけここに来る）
        if (!pending.current.has(key)) pending.current.set(key, value);
        throw e;
      } finally {
        inFlight.current.delete(key);
      }
    });
    const done = Promise.all(saves)
      .then(() => {
        setSaveError('');
        setSavedAt(Date.now());
        return true;
      })
      .catch(() => {
        setSaveError('保存できませんでした。この端末の空き容量、またはプライベート（シークレット）モードでないことを確認してください。');
        return false;
      });
    const all = Promise.all([saving.current, done]).then(([, ok]) => ok);
    saving.current = all;
    return all;
  }, []);

  schedule.current = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 400);
  };

  const update = useCallback(<K extends DataKey>(key: K, fn: (prev: AppData[K]) => AppData[K]) => {
    setData((prev) => {
      if (!prev) return prev;
      const raw = fn(prev[key]);
      // 様邸の住所が変わったら、申請書の郵便番号が空なら住所から入れる（どの画面で住所を入れても。zip.ts の withAddressZip。
      // ユーザーの指示「住所のみ入力した場合、逆に郵便番号を自動で入力される」2026-10-28）。
      // 郵便番号が変わったら、住所が空なら郵便番号の住所を入れる（withZipAddress。ユーザーの指示「郵便番号を入力したら住所がでる」2026-10-29）
      // 日本語の変換中は入れかえない（変換中の欄の文字を書きかえると、確定で同じ文字がもう一度入る：全角で「８２４０００５」と打つと
      // 「824-0005８２４０００５」、郵便番号から入れた住所の頭を打ち直すと「福岡県福岡県」になった 2026-12-13 のデバッグ）。確定したときにまとめて入れかえる
      if (key === 'jobs' && composing.current) held.current ??= prev.jobs;
      const nextValue = (key === 'jobs' && !composing.current ? withAddressZip(prev.jobs, withZipAddress(prev.jobs, raw as AppData['jobs'])) : raw) as AppData[K];
      if (nextValue === prev[key]) return prev;
      pending.current.set(key, nextValue);
      schedule.current();
      return {...prev, [key]: nextValue};
    });
  }, []);

  // 日本語の変換中か（どの欄でも）。変換中に見送った住所・郵便番号の入れかえは、確定したときに、変換の前の様邸と比べてまとめて行う
  useEffect(() => {
    const start = () => {
      composing.current = true;
    };
    const end = () => {
      composing.current = false;
      // 確定の字が欄に入ったあと（ブラウザによって、確定の知らせが字の入る前に来る）
      window.setTimeout(() => {
        const before = held.current;
        held.current = null;
        if (!before || composing.current) return void (held.current ??= before);
        setData((prev) => {
          if (!prev) return prev;
          const jobs = withAddressZip(before, withZipAddress(before, prev.jobs));
          if (jobs === prev.jobs) return prev;
          pending.current.set('jobs', jobs);
          schedule.current();
          return {...prev, jobs};
        });
      }, 0);
    };
    document.addEventListener('compositionstart', start);
    document.addEventListener('compositionend', end);
    return () => {
      document.removeEventListener('compositionstart', start);
      document.removeEventListener('compositionend', end);
    };
  }, []);

  /** ほかのアプリ・タブが保存した項目を読み直す（こちらに保存前の変更がある項目は、保存するときにまとめるので読み直さない） */
  const reload = useCallback(async (keys: DataKey[]) => {
    const busy = (k: DataKey) => pending.current.has(k) || inFlight.current.has(k);
    for (const key of keys) {
      if (busy(key)) continue;
      try {
        const {value, stamp} = await loadKeyStamped(key);
        if (stamp === stamps.current.get(key) || busy(key)) continue;
        const clean = key === 'settings' ? withPortalOffice(cleanKey('settings', value)) : cleanKey(key, value);
        stamps.current.set(key, stamp);
        base.current.set(key, clean);
        setData((prev) => (prev ? {...prev, [key]: clean} : prev));
      } catch {
        /* 読み直せなくても、保存するときにまとめる */
      }
    }
  }, []);

  const checkOthers = useCallback(async () => {
    const now = await loadStamps();
    const changed = DATA_KEYS.filter((k) => now[k] !== undefined && now[k] !== stamps.current.get(k));
    if (changed.length > 0) await reload(changed);
  }, [reload]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
      else void checkOthers();
    };
    const onFocus = () => void checkOthers();
    window.addEventListener('pagehide', flush);
    window.addEventListener('blur', flush);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onHide);
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const ch = new BroadcastChannel(CHANNEL);
        ch.onmessage = (e: MessageEvent) => {
          const m = e.data as {
            from?: string;
            key?: DataKey;
            stamp?: string;
          } | null;
          if (!m || m.from === ME || !m.key || !DATA_KEYS.includes(m.key)) return;
          if (m.stamp !== stamps.current.get(m.key)) void reload([m.key]);
        };
        channel.current = ch;
      } catch {
        /* 使えなければ、画面に戻ったときに読み直す */
      }
    }
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('blur', flush);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onHide);
      channel.current?.close();
      channel.current = null;
    };
  }, [flush, reload, checkOthers]);

  return {data, update, loadError, saveError, savedAt, flush};
}

export type Store = ReturnType<typeof useStore>;
export type Update = Store['update'];
