// 設定のタブの「☁ スマホ・パソコンの同期」（常時同期。ユーザーの指示「常時同期させる」「受注残管理アプリみたいに、常時同期させる」2026-11-01。cloud/）：
// 同じ Google アカウントでログインすると自動で同期する（合言葉なし。2026-12-03）。前の版で合言葉を決めていた人だけ、その合言葉を1回入れる。同期しているあいだは最後に同期した時刻と「今すぐ同期」「この端末の同期をやめる」。
// 上の段の「☁ 同期済み」などは CloudBadge

import {useState} from 'react';
import {PASSPHRASE_MIN, normalizePassphrase} from '../cloud/crypto.ts';
import type {Cloud, CloudPlan, CloudView} from '../cloud/useCloud.ts';
import {Btn, Modal, TextInput, useToast} from './ui.tsx';

const OFFICES = ['小倉営業所', '小倉南営業所', '八幡西営業所', '八幡東営業所', '行橋営業所', '田川営業所', '飯塚営業所', '福岡南営業所', '福岡西営業所', '福岡東営業所', '久留米営業所', '大牟田営業所', '佐賀営業所', '長崎営業所', '大村営業所', '壱岐営業所', '熊本営業所', '熊本北営業所', '大分営業所'];
const portalOffice = () => {
  try {
    return String(JSON.parse(localStorage.getItem('taiyo_portal_session') || 'null')?.office || '');
  } catch {
    return '';
  }
};

/** ログイン・申請・承認待ち（合言葉の前。承認された人だけが同期できる。承認は受注残・進捗管理の「利用者の管理」） */
export function AccountGate({cloud}: {cloud: Cloud}) {
  const toast = useToast();
  const a = cloud.account;
  const [office, setOffice] = useState(portalOffice);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState(false);
  const act = async (f: () => Promise<void>, fail: string) => {
    setBusy(true);
    try {
      await f();
    } catch (e) {
      const code = String((e as {code?: string})?.code || '');
      if (code.includes('popup-closed') || code.includes('cancelled-popup')) return;
      // ログインの小さな画面を出せなかった（スマホの LINE・メールなどの中の画面、ポップアップを止める設定）→ 消えない字で、どうすればよいかを出す
      if (/popup-blocked|operation-not-supported|web-storage-unsupported/.test(code)) setHint(true);
      else toast(fail, 'error');
    } finally {
      setBusy(false);
    }
  };
  if (a.status === 'checking') return <p className="text-sm text-slate-500">確かめています…</p>;
  if (a.status === 'error')
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-rose-700">ログインのようすを確かめられませんでした（通信を確かめてください）</span>
        <Btn color="white" small onClick={() => void cloud.recheck()}>⟳ もう一度</Btn>
      </div>
    );
  if (a.status === 'out' || a.status === 'idle')
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-slate-700">同期には Google でログインします（受注残・進捗管理と同じアカウント）。</span>
        <Btn color="softBlue" disabled={busy} onClick={() => void act(cloud.login, 'ログインできませんでした')}>Google でログイン</Btn>
        {hint && (
          <p data-login-hint className="w-full rounded border border-rose-200 bg-rose-50 px-2 py-1.5 text-sm leading-relaxed text-rose-800">
            ログインの小さな画面を開けませんでした。
            <br />・スマホ：LINE やメールの中の画面ではログインできません。Safari か Chrome でこのページを開いてください。
            <br />・Safari：設定 → アプリ → Safari →「ポップアップブロック」を切ってから、もう一度押してください。
            <br />・パソコン：アドレスの欄の右の「ポップアップがブロックされました」から許可してください。
          </p>
        )}
      </div>
    );
  if (a.status === 'requested')
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-slate-700">申請しました（{a.branchName}・承認待ち）。管理者が承認したら「⟳ 確かめる」を押してください。</span>
        <Btn color="white" small disabled={busy} onClick={() => void act(cloud.recheck, '確かめられませんでした')}>⟳ 確かめる</Btn>
      </div>
    );
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (office && name.trim()) void act(() => cloud.request(name, office), '申請できませんでした');
      }}
    >
      <p className="w-full text-sm text-slate-700">このアカウントはまだ使えません。営業所とお名前を入れて申請してください。</p>
      <label className="grid gap-1 text-xs font-bold text-slate-600">
        営業所
        <select aria-label="申請する営業所" value={office} onChange={(e) => setOffice(e.target.value)} className="h-9 rounded border border-slate-300 px-2 text-sm">
          <option value="">選んでください</option>
          {OFFICES.map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
      </label>
      <label className="grid min-w-0 flex-1 basis-48 gap-1 text-xs font-bold text-slate-600">
        お名前
        <TextInput value={name} onChange={setName} className="w-full" aria-label="お名前" />
      </label>
      <Btn type="submit" color="softBlue" disabled={busy || !office || !name.trim()}>利用を申請</Btn>
    </form>
  );
}

const hm = (t: number | null) => (t ? new Date(t).toLocaleTimeString('ja-JP', {hour: '2-digit', minute: '2-digit'}) : '');

/** 同期のようすの短い言葉（上の段・設定の欄） */
export function cloudLabel(v: CloudView): string {
  switch (v.state) {
    case 'off':
      return '';
    case 'waiting':
      return '☁ ほかのタブで同期中';
    case 'starting':
      return '☁ つないでいます…';
    case 'syncing':
      return `☁ 同期中…${v.message ? `（${v.message}）` : ''}`;
    case 'idle':
      return `☁ 同期済み${v.at ? ` ${hm(v.at)}` : ''}`;
    case 'offline':
      return '☁ つながっていません（つながったら同期します）';
    case 'error':
      return '☁ 同期できません';
  }
}

/** 上の段（「この端末に自動保存しました」の横） */
export function CloudBadge({view}: {view: CloudView}) {
  if (view.state === 'off') return null;
  const bad = view.state === 'error' || view.state === 'offline';
  return (
    <span data-cloud={view.state} title={view.message || undefined} className={bad ? 'rounded bg-amber-100 px-2 py-0.5 font-bold text-amber-900' : ''}>
      {cloudLabel(view)}
    </span>
  );
}

export function CloudSection({cloud}: {cloud: Cloud}) {
  const toast = useToast();
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<CloudPlan | null>(null);
  const [leaving, setLeaving] = useState(false);
  const v = cloud.view;
  const on = v.state !== 'off';
  const short = normalizePassphrase(pass).length < PASSPHRASE_MIN;

  const check = async () => {
    setBusy(true);
    try {
      setPlan(await cloud.prepare(pass));
    } catch (e) {
      toast(`クラウドにつなげませんでした：${e instanceof Error ? e.message : String(e)}`, 'error');
    } finally {
      setBusy(false);
    }
  };
  const start = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      await plan.commit();
      setPlan(null);
      setPass('');
      toast('同期を始めました');
    } catch (e) {
      toast(`始められませんでした：${e instanceof Error ? e.message : String(e)}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="スマホ・パソコンの同期">
      <h2 className="mb-1 text-base font-bold text-[#0c315e]">☁ スマホ・パソコンの同期</h2>
      <p className="mb-3 text-xs leading-5 text-slate-500">
        同じ Google アカウントでログインしたご自分のパソコン・タブレット・スマホで、様邸（申請書・見積書・理由書・写真）・特定福祉用具・部材リスト・設定が自動でいつも同じになります（合言葉はいりません）。ほかの人には見えません。
      </p>
      {cloud.account.user && (
        <p className="mb-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="break-all">ログイン中：{cloud.account.user.email}</span>
          <button type="button" className="underline" onClick={() => void cloud.logout()}>
            ログアウト
          </button>
        </p>
      )}
      {cloud.account.status !== 'member' ? (
        <AccountGate cloud={cloud} />
      ) : on ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-bold text-slate-700" data-cloud-state={v.state}>
            {cloudLabel(v)}
          </span>
          {v.state === 'error' && v.message && <span className="text-xs text-rose-700">{v.message}</span>}
          <Btn color="softBlue" small onClick={() => void cloud.retry()} disabled={v.state === 'waiting'}>
            ⟳ 今すぐ同期
          </Btn>
          <Btn color="white" small onClick={() => setLeaving(true)}>
            この端末の同期をやめる
          </Btn>
        </div>
      ) : !cloud.needPass ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-slate-700">この端末は同期していません。</span>
          <Btn
            color="softBlue"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void cloud.start().finally(() => setBusy(false));
            }}
          >
            ☁ 同期を始める
          </Btn>
        </div>
      ) : (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!short && !busy) void check();
          }}
        >
          <p className="w-full text-sm text-slate-700">前に合言葉を決めて同期を始めた端末があります。その端末（パソコンなど）でこのアプリを一度開くと、この端末も自動で同期を始めます。合言葉を覚えていれば、ここに<b>1回だけ</b>入れても始められます。</p>
          <label className="grid min-w-0 flex-1 basis-64 gap-1 text-xs font-bold text-slate-600">
            前に決めた合言葉（{PASSPHRASE_MIN}文字以上）
            <TextInput type={show ? 'text' : 'password'} value={pass} onChange={setPass} autoComplete="off" className="w-full" aria-label="合言葉" />
          </label>
          <label className="flex h-9 items-center gap-1 text-xs text-slate-600">
            <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
            見せる
          </label>
          <Btn type="submit" color="softBlue" disabled={short || busy}>
            {busy ? '確かめています…' : '☁ 同期を始める'}
          </Btn>
        </form>
      )}
      {plan && (
        <Modal
          title="同期を始める"
          onClose={() => setPlan(null)}
          footer={
            <>
              <Btn color="white" onClick={() => setPlan(null)}>
                やめる
              </Btn>
              <Btn color="softBlue" onClick={() => void start()} disabled={busy}>
                同期を始める
              </Btn>
            </>
          }
        >
          {plan.remoteJobs === 0 ? (
            <p className="text-sm leading-6">
              あなたのクラウドは、まだ空です（はじめて）。この端末の様邸 {plan.localJobs} 件などを送って、同期を始めます。
            </p>
          ) : (
            <p className="text-sm leading-6">
              クラウドに様邸が {plan.remoteJobs} 件あります。この端末の様邸 {plan.localJobs} 件とまとめて、同期を始めます（どちらも消えません）。
            </p>
          )}
        </Modal>
      )}
      {leaving && (
        <Modal
          title="この端末の同期をやめますか？"
          onClose={() => setLeaving(false)}
          footer={
            <>
              <Btn color="white" onClick={() => setLeaving(false)}>
                やめない
              </Btn>
              <Btn
                color="white"
                onClick={() => {
                  setLeaving(false);
                  void cloud.disable().then(() => toast('この端末の同期をやめました'));
                }}
              >
                同期をやめる
              </Btn>
            </>
          }
        >
          <p className="text-sm leading-6">この端末のデータも、クラウドのデータも消えません。もう一度始めるときは「☁ 同期を始める」を押します。</p>
        </Modal>
      )}
    </section>
  );
}
