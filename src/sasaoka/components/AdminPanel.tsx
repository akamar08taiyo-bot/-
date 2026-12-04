// 「👥 利用者の管理」（管理者だけ。上の帯の同期のボタンの横）。ユーザーの指示「利用者の管理はここにも出す」2026-12-04。
// 受注残・進捗管理の「利用者の管理」と同じ3つのタブ（申請・利用者・営業所）・同じ中身（cloud/admin.ts）。どちらで承認しても同じ。

import {useEffect, useState} from 'react';
import {addOffice, approve, OFFICE_NAMES, reject, revoke, watchAdmin, watchRequestCount} from '../cloud/admin.ts';
import type {AccessRequest, AdminLists, Member} from '../cloud/admin.ts';
import {Btn, Modal, useToast} from './ui.tsx';

type Tab = 'requests' | 'members' | 'offices';

/**
 * 上の帯の同期のボタンの下。承認を待っている申請があれば、色を変えて「申請 N件」を出す
 * （ユーザーの指示「申請が来ている事を分かるようにする」2026-12-04。同期のボタンの下の赤枠の所）
 */
export function AdminButton({onOpen}: {onOpen: () => void}) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let stop: (() => void) | null = null;
    let alive = true;
    watchRequestCount((n) => alive && setCount(n)).then(
      (f) => (alive ? (stop = f) : f()),
      () => undefined,
    );
    return () => {
      alive = false;
      stop?.();
    };
  }, []);
  return (
    <button
      type="button"
      onClick={onOpen}
      data-admin-button={count}
      aria-label={count ? `利用者の管理（申請が${count}件来ています）` : '利用者の管理'}
      className={`no-print flex items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-1 text-sm font-bold max-md:px-2 max-md:text-xs ${
        count ? 'border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200' : 'border-white/60 bg-white/15 text-white hover:bg-white/25'
      }`}
    >
      <span>👥 利用者の管理</span>
      {count > 0 && <span className="rounded-full bg-rose-600 px-2 py-0.5 text-xs font-bold text-white">申請 {count}件</span>}
    </button>
  );
}

export function AdminPanel({adminEmail, onClose}: {adminEmail: string; onClose: () => void}) {
  const toast = useToast();
  const [lists, setLists] = useState<AdminLists>({requests: [], members: [], offices: [], legacy: []});
  const [tab, setTab] = useState<Tab>('requests');
  const [pick, setPick] = useState<Record<string, string>>({});
  const [newOffice, setNewOffice] = useState({name: '', source: 'new'});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let stop: (() => void) | null = null;
    let alive = true;
    watchAdmin((l) => alive && setLists(l)).then(
      (f) => (alive ? (stop = f) : f()),
      () => toast('一覧を読めませんでした（通信を確かめてください）', 'error'),
    );
    return () => {
      alive = false;
      stop?.();
    };
  }, [toast]);
  const {requests, members, offices, legacy} = lists;
  // 申請の営業所の欄：選んだもの。選んでいなければ、申請のときに選んだ営業所（登録してあれば）
  const officeFor = (r: AccessRequest) => pick[r.id] ?? (offices.find((o) => o.branchName === r.branchName)?.id || '');
  const act = async (f: () => Promise<void>, ok: string, fail: string) => {
    setBusy(true);
    try {
      await f();
      toast(ok);
    } catch {
      toast(fail, 'error');
    } finally {
      setBusy(false);
    }
  };
  const doApprove = (r: AccessRequest) => {
    const o = offices.find((x) => x.id === officeFor(r));
    if (!o) return toast('営業所を選んでください（なければ「営業所」で登録）', 'error');
    void act(() => approve(r, o, adminEmail), `${r.name || r.id} さんを承認しました`, '承認できませんでした');
  };
  const doReject = (r: AccessRequest) => {
    if (window.confirm(`${r.name || r.id} さんの申請を断りますか？`)) void act(() => reject(r), '申請を断りました', '断れませんでした');
  };
  const doRevoke = (m: Member) => {
    if (window.confirm(`${m.name || m.id} さんを使えないようにしますか？`)) void act(() => revoke(m), '取り消しました', '取り消せませんでした');
  };
  const doAddOffice = () => {
    const name = newOffice.name;
    if (!name) return toast('営業所を選んでください', 'error');
    const old = newOffice.source !== 'new' ? legacy.find((l) => l.id === newOffice.source) ?? null : null;
    void act(
      async () => {
        await addOffice(name, old);
        setNewOffice({name: '', source: 'new'});
      },
      `${name} を登録しました`,
      '登録できませんでした',
    );
  };
  const tabBtn = (k: Tab, label: string, n: number) => (
    <button
      type="button"
      onClick={() => setTab(k)}
      aria-pressed={tab === k}
      className={`rounded-lg px-4 py-2 text-sm font-bold ${tab === k ? 'bg-blue-600 text-white' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
    >
      {label}
      {n ? `（${n}）` : ''}
    </button>
  );
  const row = 'flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-center';
  const sel = 'h-9 rounded border border-slate-300 bg-white px-2 text-sm';
  return (
    <Modal title="利用者の管理" onClose={onClose}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {tabBtn('requests', '申請', requests.length)}
          {tabBtn('members', '利用者', members.length)}
          {tabBtn('offices', '営業所', offices.length)}
        </div>
        {tab === 'requests' &&
          (requests.length === 0 ? (
            <p className="text-sm text-slate-500">申請はありません</p>
          ) : (
            requests.map((r) => (
              <div key={r.id} className={row} data-admin-request={r.id}>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-slate-800">{r.name || '（名前なし）'}</div>
                  <div className="break-all text-xs text-slate-500">
                    {r.id}・希望：{r.branchName}
                  </div>
                </div>
                <select aria-label={`${r.name || r.id}の営業所`} value={officeFor(r)} onChange={(e) => setPick((p) => ({...p, [r.id]: e.target.value}))} className={sel}>
                  <option value="">営業所を選ぶ</option>
                  {offices.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.branchName}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <Btn color="softBlue" small disabled={busy} onClick={() => doApprove(r)}>
                    承認
                  </Btn>
                  <Btn color="white" small disabled={busy} onClick={() => doReject(r)}>
                    断る
                  </Btn>
                </div>
              </div>
            ))
          ))}
        {tab === 'members' &&
          (members.length === 0 ? (
            <p className="text-sm text-slate-500">利用者はまだいません</p>
          ) : (
            members.map((m) => (
              <div key={m.id} className={row}>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-slate-800">
                    {m.name || '（名前なし）'}・{m.branchName}
                  </div>
                  <div className="break-all text-xs text-slate-500">{m.id}</div>
                </div>
                <Btn color="rose" small disabled={busy} onClick={() => doRevoke(m)}>
                  使えないようにする
                </Btn>
              </div>
            ))
          ))}
        {tab === 'offices' && (
          <div className="space-y-2">
            {offices.map((o) => (
              <div key={o.id} className={row}>
                <div className="flex-1 font-bold text-slate-800">{o.branchName}</div>
                <div className="text-xs text-slate-500">{members.filter((m) => m.appId === o.appId).length} 人</div>
              </div>
            ))}
            <div className="space-y-2 rounded-lg border border-dashed border-slate-300 bg-white p-3">
              <div className="font-bold text-slate-800">営業所を登録する</div>
              <select aria-label="登録する営業所" value={newOffice.name} onChange={(e) => setNewOffice((v) => ({...v, name: e.target.value}))} className={`${sel} w-full`}>
                <option value="">営業所を選ぶ</option>
                {OFFICE_NAMES.filter((n) => !offices.some((o) => o.branchName === n)).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <select aria-label="データ" value={newOffice.source} onChange={(e) => setNewOffice((v) => ({...v, source: e.target.value}))} className={`${sel} w-full`}>
                <option value="new">新しく始める（データなし）</option>
                {legacy.map((l) => (
                  <option key={l.id} value={l.id}>
                    今までのデータを使う：{l.branchName || l.branchId}（{String(l.updatedAt || '').slice(0, 10)}）
                  </option>
                ))}
              </select>
              <Btn color="softBlue" small disabled={busy} onClick={doAddOffice}>
                登録
              </Btn>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
