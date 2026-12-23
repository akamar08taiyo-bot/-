// 常時同期を画面から使う（設定のタブの「☁ スマホ・パソコンの同期」と、上の段の「☁ 同期済み」。App.tsx・CloudSection.tsx）。
// 同じ端末でアプリを2つのタブ（jutaku-mitsumori/ と sasaoka/ も）で開いても、同期するのは1つのタブだけ（navigator.locks）。ほかのタブの保存は、
// 保存の知らせ（BroadcastChannel）で同期するタブに届き、同期するタブがクラウドから入れたものは、ほかのタブにも同じ知らせで届く。

import {DEMO} from '../demo/flag.ts';
import {useCallback, useEffect, useRef, useState} from 'react';
import {photoIdsInUse, photosArrived} from '../photos.ts';
import {deriveKeys, keyFromRaw, newRawKey, open as openSealed, seal} from './crypto.ts';
import {CloudEngine, isOffline, reasonText, RETRY_MS} from './engine.ts';
import type {CloudState} from './engine.ts';
import type {CloudConfig} from './local.ts';
import {cloudUser, connectFirestore, ensureKey, googleLogin, googleLogout, membership, personalSpace, readCheck, readKey, requestAccess, writeCheck} from './firestore.ts';
import type {CloudUser, Membership} from './firestore.ts';
import {isAdmin} from './admin.ts';
import {allSources, backupOnce, clearCloudState, CLOUD_FROM, idbState, JUTAKU_DB, listSource, loadConfig, photoStore, saveConfig, TOKUTEI_DB} from './local.ts';

/** 画面に出す同期のようす。off＝この端末は同期していない、waiting＝ほかのタブで同期している */
export type CloudView = {state: 'off' | 'waiting' | CloudState; at: number | null; message: string};

/**
 * ログインと承認のようす（設定の欄で、合言葉の前に出す）。idle＝この端末ではまだ使っていない（Firebase を読まない）、checking＝確かめ中、out＝ログインしていない、
 * none＝ログインしたが申請していない、requested＝承認待ち、member＝使える（合言葉を入れて同期できる）、error＝確かめられない
 */
export type CloudAccount = {status: 'idle' | 'checking' | 'out' | 'none' | 'requested' | 'member' | 'error'; user: CloudUser | null; branchName?: string; admin?: boolean};

/** 同期を始める前に見せる件数（クラウドの様邸・この端末の様邸） */
export type CloudPlan = {remoteJobs: number; localJobs: number; commit: () => Promise<void>};

const LOCK = 'taiyo-jutaku-cloud';
/** ログイン・承認の確かめを待つ長さ（これを過ぎたら「確かめられませんでした」） */
const CHECK_TIMEOUT_MS = 20_000;

/**
 * 常時同期は一旦保留（ユーザーの指示「常時保存、連動は一旦保留にします」2026-11-01）。保留のあいだは設定の欄も上の段の印も出さず、
 * 前に同期を始めた端末でも同期を動かさない（その端末の覚え＝合言葉の鍵はそのまま。true に戻せば、またその設定で動く）。
 * ブラウザのテスト（e2e-cloud.mjs）は localStorage の CLOUD_TRY を '1' にして、保留のままでも試せる
 */
// 2026-12-02 ユーザーの指示「申請書アプリも同様にして、パソコン、タブレットで連携」で再開（Google ログイン＋管理者の承認＋合言葉の暗号）
const CLOUD_ON = true;
export const CLOUD_TRY = 'taiyo-jutaku-cloud-try';
/** この端末で一度 Google でログインした印（あれば、開くたびにログインと承認を確かめる。なければ Firebase を読まない） */
export const CLOUD_ACCOUNT = 'taiyo-jutaku-cloud-account';
const seen = () => { try { return !!localStorage.getItem(CLOUD_ACCOUNT); } catch { return false; } };
const markSeen = (email: string | null) => { try { email ? localStorage.setItem(CLOUD_ACCOUNT, email) : localStorage.removeItem(CLOUD_ACCOUNT); } catch { /* 保存できなくても動く */ } };
/** この端末で承認を確かめた人のメール（ログインの画面を出さずに開く・通信できないときも入れる。ログアウト・承認の取り消しで消す） */
export const CLOUD_MEMBER = 'taiyo-jutaku-cloud-member';
const memberMark = () => { try { return localStorage.getItem(CLOUD_MEMBER) || ''; } catch { return ''; } };
const setMemberMark = (email: string | null) => { try { email ? localStorage.setItem(CLOUD_MEMBER, email) : localStorage.removeItem(CLOUD_MEMBER); } catch { /* 保存できなくても動く */ } };

/**
 * 開いたらまずログインの画面を出すか（ユーザーの指示「このアプリでもログインして入るようにする」2026-12-03）。公開しているアプリでは出す。
 * 手元のテスト（localhost）では出さない（ログインを確かめるテストは localStorage の __forceLoginGate を '1' にする）
 */
export function loginGateEnabled(): boolean {
  try {
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    return !local || localStorage.getItem('__forceLoginGate') === '1';
  } catch {
    return true;
  }
}
/** 中の画面に入れるか：承認を確かめた。または、この端末で前に承認を確かめていて、いま確かめ中・通信できない（外出先で電波がないときも使える） */
export function canEnter(a: CloudAccount): boolean {
  if (a.status === 'member') return true;
  return (a.status === 'idle' || a.status === 'checking' || a.status === 'error') && !!memberMark();
}

/** この端末で「同期をやめる」を押した印（あれば、ログインしても自動では同期しない。「☁ 同期を始める」で消す） */
const STOPPED = 'taiyo-jutaku-cloud-stopped';
const stopped = () => { try { return localStorage.getItem(STOPPED) === '1'; } catch { return false; } };
const setStopped = (on: boolean) => { try { on ? localStorage.setItem(STOPPED, '1') : localStorage.removeItem(STOPPED); } catch { /* 保存できなくても動く */ } };

/** 鍵をアカウントの鍵にのりかえる（そろえた覚えは消し、この端末の中身を新しい鍵で送り直す） */
async function rekeyTo(old: CloudConfig, raw: Uint8Array): Promise<CloudConfig> {
  await clearCloudState();
  const c: CloudConfig = {space: old.space, key: await keyFromRaw(raw), since: {}, startedAt: Date.now(), acct: true, rekey: true};
  await saveConfig(c);
  return c;
}

export function cloudEnabled(): boolean {
  // （株）イヤーズ デモアプリ（社外に渡す見本）は、社内のクラウドとつながない（ログイン・同期の欄・同期のボタンを出さない）
  if (DEMO) return false;
  if (CLOUD_ON) return true;
  try {
    return localStorage.getItem(CLOUD_TRY) === '1';
  } catch {
    return false;
  }
}

/** ログインしている人と、承認されているか・管理者か（通信する） */
async function readAccount(): Promise<CloudAccount> {
  let next: CloudAccount;
  {
    const user = await cloudUser();
    markSeen(user ? user.email : null);
    if (!user) next = {status: 'out', user: null};
    else {
      const m: Membership = await membership(user.email);
      next = {status: m.state, user, branchName: m.branchName};
      // 管理者なら上の帯に「👥 利用者の管理」を出す（ユーザーの指示「利用者の管理はここにも出す」2026-12-04）
      if (await isAdmin(user.email)) next.admin = true;
    }
  }
  return next;
}

export function useCloud(enabled = true, gate = false) {
  const [view, setView] = useState<CloudView>({state: 'off', at: null, message: ''});
  const [account, setAccount] = useState<CloudAccount>({status: 'idle', user: null});
  // 前の版で合言葉を決めて同期していて、まだアカウントの鍵がクラウドにない（その合言葉を1回だけ入れてもらう）
  const [needPass, setNeedPass] = useState(false);
  const engine = useRef<CloudEngine | null>(null);
  const release = useRef<(() => void) | null>(null);
  const abort = useRef<AbortController | null>(null);
  const alive = useRef(true);
  const accRef = useRef(account);
  accRef.current = account;
  const needPassRef = useRef(needPass);
  needPassRef.current = needPass;

  // つなぐ前に失敗した（ログインの確かめ・鍵・控え）：少し待って自分でやり直す
  const again = useRef<ReturnType<typeof setTimeout> | null>(null);
  const runRef = useRef<() => Promise<void>>(async () => undefined);
  const later = useCallback(() => {
    if (again.current) clearTimeout(again.current);
    if (alive.current) again.current = setTimeout(() => void runRef.current(), RETRY_MS);
  }, []);

  const stop = useCallback(() => {
    if (again.current) clearTimeout(again.current);
    again.current = null;
    abort.current?.abort();
    abort.current = null;
    engine.current?.stop();
    engine.current = null;
    release.current?.();
    release.current = null;
  }, []);

  /** ログイン・承認を確かめる。承認されていなければ同期は動かさない（ルールでも読めない） */
  const checkAccount = useCallback(async (): Promise<CloudAccount> => {
    let next: CloudAccount;
    // 通信が返ってこない（タブレットで「ログイン中」の画面のまま動かなかった。2026-12-04）ときは、20秒で「確かめられませんでした・⟳ もう一度」に。
    // 前に承認を確かめた端末なら、そのまま中に入れる（canEnter）
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('timeout')), CHECK_TIMEOUT_MS)));
    try {
      next = await Promise.race([readAccount(), late]);
      setMemberMark(next.status === 'member' && next.user ? next.user.email : null);
    } catch {
      next = {status: 'error', user: null};
    } finally {
      clearTimeout(timer);
    }
    if (alive.current) setAccount(next);
    return next;
  }, []);

  /** 覚えている設定で同期を始める（ほかのタブが同期していれば、そのタブが閉じるまで待つ） */
  const run = useCallback(async () => {
    // この端末でまだ使っていない（ログインも合言葉もない）なら、Firebase を読まない（使わない人の通信を増やさない）
    // （開いたらログインの画面を出すとき＝gate は、いつも確かめる）
    if (!gate && !seen() && !(await loadConfig())) {
      if (alive.current) setAccount({status: 'idle', user: null});
      return;
    }
    if (alive.current) setAccount((a) => (a.status === 'idle' ? {...a, status: 'checking'} : a));
    const acc = await checkAccount();
    if (acc.status !== 'member') {
      stop();
      // 前に承認を確かめた端末で、いま確かめられない（電波がないなど）：同期できていないと出し、あとでやり直す
      const bad = acc.status === 'error' && !!memberMark();
      if (alive.current) setView(bad ? {state: 'offline', at: null, message: 'ネットにつながっていません'} : {state: 'off', at: null, message: ''});
      if (bad) later();
      return;
    }
    let config = await loadConfig();
    const user = acc.user;
    // ほかの人のアカウントで同期していた端末（共用のパソコンなど）なら、その覚えは使わない
    if (config && user && config.space !== personalSpace(user.uid)) {
      await clearCloudState();
      config = null;
    }
    // 前の版で合言葉を決めて始めた端末（鍵がアカウントの鍵ではない）：スマホなどほかの端末が合言葉なしでつながれるよう、アカウントの鍵にのりかえる
    // （2026-12-04 ユーザーの報告「携帯で見たときに同期されていません」。パソコンは合言葉の鍵のまま、クラウドにアカウントの鍵がなく、スマホは合言葉を待って止まっていた）。
    // ほかの端末がもうのりかえていれば、すぐその鍵に。まだなら、いまの鍵で一度そろえてから（ほかの端末の分も受け取ってから）新しい鍵を作ってのりかえる
    let switchAfter = false;
    if (config && user && !config.acct) {
      try {
        const raw = await readKey(config.space);
        if (raw) config = await rekeyTo(config, raw);
        else switchAfter = true;
      } catch (err) {
        if (alive.current) setView({state: isOffline(err) ? 'offline' : 'error', at: null, message: reasonText(err)});
        later();
        return;
      }
    }
    // 合言葉なし（ユーザーの指示「合言葉なしで同期する」2026-12-03）：同じアカウントの鍵をクラウドから読んで（なければ作って）自動で始める
    if (!config && user && !stopped()) {
      const space = personalSpace(user.uid);
      try {
        // 鍵がなければ作る。前の版で合言葉を決めて同期した端末があっても、合言葉は聞かない（ユーザーの指示「暗号もいらないはずなのに、暗号がでます」2026-12-04）。
        // その端末は次に開いたとき、この鍵にのりかえて、その端末のデータを新しい鍵で送り直す（上の「前の版で合言葉を決めて始めた端末」）
        const raw = (await readKey(space)) ?? (await ensureKey(space, newRawKey()));
        config = {space, key: await keyFromRaw(raw), since: {}, startedAt: Date.now(), acct: true};
        await saveConfig(config);
      } catch (err) {
        if (alive.current) setView({state: isOffline(err) ? 'offline' : 'error', at: null, message: reasonText(err)});
        later();
        return;
      }
    }
    if (alive.current) setNeedPass(false);
    if (!config || !alive.current) {
      if (alive.current) setView({state: 'off', at: null, message: ''});
      return;
    }
    const cfg = config;
    stop();
    const go = async () => {
      setView((v) => ({...v, state: 'starting', message: ''}));
      try {
        const remote = await connectFirestore(cfg.space);
        await backupOnce(cfg.space, remote);
        const jobs = listSource('jobs', JUTAKU_DB, 'jobs');
        const e = new CloudEngine({
          remote,
          key: cfg.key,
          sources: allSources(),
          state: idbState,
          photos: photoStore,
          photoRefs: async () => photoIdsInUse([...(await jobs.read()).values()]),
          onStatus: (s) => alive.current && engine.current === e && setView({state: s.state, at: s.at, message: s.message}),
          onPhotos: photosArrived,
          rekey: !!cfg.rekey,
        });
        engine.current = e;
        await e.start();
        // 待つのは裏で（ここで待つと、同期をやめるときにつかんだ順番を離せない）
        if (switchAfter)
          void (async () => {
            await e.synced();
            const raw = await ensureKey(cfg.space, newRawKey());
            if (engine.current !== e || !alive.current) return;
            stop();
            await rekeyTo(cfg, raw);
            await run();
          })().catch(() => undefined);
        else if (cfg.rekey)
          void (async () => {
            await e.synced();
            const now = await loadConfig();
            if (now && now.space === cfg.space && engine.current === e) await saveConfig({...now, rekey: false});
          })().catch(() => undefined);
      } catch (err) {
        if (alive.current) setView({state: isOffline(err) ? 'offline' : 'error', at: null, message: reasonText(err)});
        later();
      }
    };
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    if (!locks) {
      await go();
      return;
    }
    const ac = new AbortController();
    abort.current = ac;
    setView({state: 'waiting', at: null, message: ''});
    // つかんだら、同期をやめる（release）まで離さない
    locks
      .request(LOCK, {signal: ac.signal}, async () => {
        await go();
        await new Promise<void>((resolve) => (release.current = resolve));
      })
      .catch(() => undefined);
  }, [stop, checkAccount, gate, later]);
  runRef.current = run;
  /** 「再試行」・ネットが戻ったとき */
  const retry = useCallback(async () => {
    if (engine.current) await engine.current.retry();
    else if (again.current) await run();
  }, [run]);

  useEffect(() => {
    if (!enabled) return; // 保留のあいだは何もしない（クラウドにもつながない）
    alive.current = true;
    void run();
    // この端末で保存した（このタブ・ほかのタブ・🛁 の中の特定福祉用具）→ 少し待って送る
    const chans = [JUTAKU_DB.channel, TOKUTEI_DB.channel].flatMap((name) => {
      try {
        const ch = new BroadcastChannel(name);
        ch.onmessage = (ev: MessageEvent) => {
          if ((ev.data as {from?: string} | null)?.from !== CLOUD_FROM) engine.current?.kick();
        };
        return [ch];
      } catch {
        return [];
      }
    });
    const online = () => void retry();
    const offline = () => engine.current?.offline();
    window.addEventListener('offline', offline);
    // 前の合言葉を待っている端末（スマホ）：パソコンがのりかえたら始められるので、画面に戻ったとき・1分ごとに確かめ直す
    const visible = () => {
      if (document.visibilityState !== 'visible') return;
      if (needPassRef.current) void run();
      else online();
    };
    const passTimer = setInterval(() => needPassRef.current && document.visibilityState === 'visible' && void run(), 60_000);
    window.addEventListener('online', online);
    document.addEventListener('visibilitychange', visible);
    return () => {
      alive.current = false;
      for (const ch of chans) ch.close();
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      document.removeEventListener('visibilitychange', visible);
      clearInterval(passTimer);
      stop();
    };
  }, [enabled, run, stop, retry]);

  /**
   * 合言葉を確かめる：鍵を作ってクラウドにつなぎ、その合言葉の置き場所にある様邸の数と、この端末の様邸の数を返す（画面で確かめてから commit で始める）。
   * 同じ合言葉の端末どうしが、同じデータになる
   */
  const prepare = useCallback(
    async (passphrase: string): Promise<CloudPlan> => {
      // 鍵は合言葉から（各自が自分で決める）。置き場所はその人のアカウントだけのもの（合言葉からは作らない）
      const {key, raw} = await deriveKeys(passphrase);
      const user = await cloudUser();
      if (!user) throw new Error('Google でログインしてください');
      const space = personalSpace(user.uid);
      // 前にこのアカウントで同期していたら、同じ合言葉か確かめる（ちがう合言葉で始めると、前のデータが読めない）
      const CHECK = new TextEncoder().encode('taiyo-jutaku-check-v1');
      const check = await readCheck(space);
      if (check) {
        const ok = await openSealed(key, 'meta/check', check).then((b) => new TextDecoder().decode(b) === 'taiyo-jutaku-check-v1', () => false);
        if (!ok) throw new Error('合言葉がちがいます。このアカウントで前に使った合言葉を入れてください');
      }
      const remote = await connectFirestore(space);
      const remoteJobs = await remote.count('jobs');
      const localJobs = (await listSource('jobs', JUTAKU_DB, 'jobs').read()).size;
      return {
        remoteJobs,
        localJobs,
        commit: async () => {
          if (!check) await writeCheck(space, await seal(key, 'meta/check', CHECK));
          // 次からはほかの端末も合言葉なしで（この合言葉の鍵を、アカウントの鍵として置く）
          await ensureKey(space, raw);
          setStopped(false);
          const old = await loadConfig();
          if (!old || old.space !== space) await clearCloudState(); // 前に別の合言葉で同期していた覚えは使わない
          await saveConfig({space, key, since: {}, startedAt: Date.now(), acct: true});
          await run();
        },
      };
    },
    [run],
  );

  /** この端末の同期をやめる（この端末のデータ・クラウドのデータはそのまま） */
  const disable = useCallback(async () => {
    setStopped(true);
    stop();
    await clearCloudState();
    setView({state: 'off', at: null, message: ''});
  }, [stop]);

  /** 「☁ 同期を始める」（やめた端末でもう一度。合言葉はいらない） */
  const start = useCallback(async () => {
    setStopped(false);
    await run();
  }, [run]);

  const syncNow = useCallback(() => engine.current?.syncNow().catch(() => undefined), []);

  /** 「Google でログイン」→ 承認されていれば、覚えている合言葉で同期を始める */
  const login = useCallback(async () => {
    // ほかのアプリ（受注残・進捗管理）でログイン済みなら、小さな画面を出さずにそのまま使う
    // ログインしていないと分かっていれば、すぐ小さな画面を出す（先に通信すると、タブレットの Safari などで小さな画面が止められる）
    const acc = accRef.current.status === 'out' ? accRef.current : await checkAccount();
    if (acc.status === 'out') {
      const u = await googleLogin();
      markSeen(u ? u.email : null);
    }
    await run();
  }, [checkAccount, run]);
  /** この端末のログアウト（同期も止める。この端末のデータ・覚えている合言葉はそのまま） */
  const logout = useCallback(async () => {
    stop();
    await googleLogout().catch(() => undefined);
    setView({state: 'off', at: null, message: ''});
    await checkAccount();
  }, [stop, checkAccount]);
  /** 利用の申請（管理者が受注残・進捗管理の「利用者の管理」で承認する） */
  const request = useCallback(
    async (name: string, branchName: string) => {
      const u = account.user;
      if (!u) return;
      await requestAccess(u.email, name, branchName);
      await checkAccount();
    },
    [account.user, checkAccount],
  );

  return {view, account, needPass, prepare, start, disable, syncNow, retry, login, logout, request, recheck: run};
}

export type Cloud = ReturnType<typeof useCloud>;
