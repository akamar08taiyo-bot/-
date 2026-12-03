// 開いたらまず出すログインの画面（ユーザーの指示「このアプリでもログインして入るようにする。タブレットでも連動できるようにする」2026-12-03）。
// Google でログイン → 承認されていなければ営業所とお名前で申請 → 管理者が受注残・進捗管理の「利用者の管理」で承認すると、この画面のまま自動で開く。
// 中に入ったあと、まだ同期していなければ「パソコン・タブレットで同じにする」のお知らせ（SyncNudge）を出す。

import {useEffect, useState} from 'react';
import type {Cloud} from '../cloud/useCloud.ts';
import {AccountGate} from './CloudSection.tsx';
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

const NUDGE_OFF = 'taiyo-jutaku-sync-nudge-off';

/** まだ同期していない端末に「パソコン・タブレットで同じにする」を出す（設定のタブの合言葉へ）。「あとで」でこの端末では出さない */
export function SyncNudge({cloud, onOpen}: {cloud: Cloud; onOpen: () => void}) {
  const [off, setOff] = useState(() => {
    try {
      return localStorage.getItem(NUDGE_OFF) === '1';
    } catch {
      return false;
    }
  });
  if (off || cloud.account.status !== 'member' || cloud.view.state !== 'off') return null;
  return (
    <div role="note" aria-label="同期のお知らせ" className="no-print flex flex-wrap items-center justify-center gap-3 border-b border-sky-200 bg-sky-50 px-4 py-2 text-sm text-slate-800">
      <span>☁ パソコン・タブレットで同じデータにするには、合言葉を決めて同期を始めます。</span>
      <Btn color="softBlue" small onClick={onOpen}>
        設定で同期を始める
      </Btn>
      <button
        type="button"
        className="text-xs underline"
        onClick={() => {
          setOff(true);
          try {
            localStorage.setItem(NUDGE_OFF, '1');
          } catch {
            /* 保存できなくても、この画面では消える */
          }
        }}
      >
        あとで
      </button>
    </div>
  );
}
