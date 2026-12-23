// 開いたらまず出すログインの画面（ユーザーの指示「このアプリでもログインして入るようにする。タブレットでも連動できるようにする」2026-12-03）。
// Google でログイン → 承認されていなければ営業所とお名前で申請 → 管理者が受注残・進捗管理の「利用者の管理」で承認すると、この画面のまま自動で開く。
// 中に入ったら、上の帯のまん中に「☁ 会社のパソコンと同期する」（2026-12-05 ユーザーの指示「タブレットと同期ではなく、会社のパソコンの内容と同期」。前は「タブレットと同期する」）（SyncButton）を大きく出す。

import {useEffect} from 'react';
import type {Cloud} from '../cloud/useCloud.ts';
import {AccountGate, cloudLabel} from './CloudSection.tsx';
import {Btn} from './ui.tsx';
import {APP_TITLE, PORTAL_URL as PORTAL} from '../links.ts';



export function LoginScreen({cloud}: {cloud: Cloud}) {
  const a = cloud.account;
  // 承認待ちのあいだは、20秒ごとに確かめる（承認されたら、この画面のまま開く）
  useEffect(() => {
    if (a.status !== 'requested') return;
    const t = window.setInterval(() => void cloud.recheck(), 20000);
    return () => window.clearInterval(t);
  }, [a.status, cloud]);
  return (
    <main className="grid min-h-screen place-items-center bg-[#0c315e] px-4 py-10" aria-label="ログイン">
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-lg" data-login-screen={a.status}>
        <div className="mb-4 flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-lg bg-[#0c315e] text-lg font-black text-white">住</div>
          <div>
            <h1 className="text-lg font-bold leading-tight text-[#0c315e]">{APP_TITLE}</h1>
            <p className="text-xs text-slate-500">太陽シルバーサービス</p>
          </div>
        </div>
        <p className="mb-4 text-sm leading-6 text-slate-700">
          ご利用には Google でログインします（受注残・進捗管理と同じアカウント）。初めての方は申請し、管理者の承認を待ってください。
        </p>
        {a.user && (
          <p className="mb-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="break-all">ログイン中：{a.user.email}</span>
            <button type="button" className="underline" onClick={() => void cloud.logout()}>
              別のアカウントでログインする
            </button>
          </p>
        )}
        <AccountGate cloud={cloud} />
        {a.status === 'requested' && <p className="mt-2 text-xs text-slate-500">管理者が承認すると、この画面のまま自動で開きます。管理者に「申請しました」と伝えてください。</p>}
        <p className="mt-6 border-t border-slate-100 pt-3 text-xs">
          <a href={PORTAL} className="text-slate-500 underline">
            ← 業務アプリポータルへ戻る
          </a>
        </p>
      </div>
    </main>
  );
}

/**
 * 上の帯のまん中の「☁ タブレットと同期」（ユーザーの指示「タブレットと同期と大きく表示する」2026-12-03。前は帯の上の細いお知らせ）。
 * まだ同期していなければ大きなボタン（押すと設定の合言葉）、同期していれば同期のようす（押すと設定）
 */
export function SyncButton({cloud, onOpen, open = false}: {cloud: Cloud; onOpen: () => void; open?: boolean}) {
  if (cloud.account.status !== 'member' && cloud.view.state === 'off') return null;
  const v = cloud.view;
  const off = v.state === 'off';
  const bad = v.state === 'error' || v.state === 'offline';
  // ほかのタブで同期しているとき・つないでいるときも「同期中…」だと、止まって見えた（ユーザーの「タブレットと同期中」2026-12-04）。
  // ようすごとの言葉（cloudLabel）にし、同期中は何枚目の写真かも出す
  const label = off
    ? '☁ 会社のパソコンと同期する'
    : bad
      ? '☁ 会社のパソコンと同期できていません'
      : v.state === 'idle' || v.state === 'syncing'
        ? cloudLabel(v).replace(/^☁ /, '☁ 会社のパソコンと')
        : cloudLabel(v);
  const button = (
    <button
      type="button"
      onClick={onOpen}
      data-sync-button={v.state}
      aria-pressed={open}
      title={open ? 'もう一度押すと、前の画面に戻ります' : '押すと同期の設定を開きます'}
      className={`no-print whitespace-nowrap rounded-lg border-2 px-5 py-2 text-lg font-bold shadow ${open ? 'ring-4 ring-white/50' : ''} max-md:px-3 max-md:py-1.5 max-md:text-sm ${
        off ? 'border-white bg-white text-[#14532d] hover:bg-sky-50' : bad ? 'border-amber-300 bg-amber-100 text-amber-900' : 'border-white/60 bg-white/15 text-white hover:bg-white/25'
      }`}
    >
      {label}
      {bad && v.message && <span className="block text-xs font-medium">{v.message}</span>}
    </button>
  );
  if (!bad) return button;
  // 同期できていないとき：理由（上）と「再試行」（ユーザーの指示 2026-12-23。何もしなくても、少したつと自分でやり直す）
  return (
    <span className="inline-flex items-center gap-2">
      {button}
      <button type="button" onClick={() => void cloud.retry()} className="no-print whitespace-nowrap rounded-lg border-2 border-white bg-white px-3 py-2 text-sm font-bold text-[#14532d] shadow hover:bg-sky-50">
        再試行
      </button>
    </span>
  );
}
