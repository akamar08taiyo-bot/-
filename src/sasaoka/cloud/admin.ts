// 利用者の管理（管理者だけ）：申請の承認・お断り、利用者の取り消し、営業所の登録。
// ユーザーの指示「利用者の管理はここにも出す」2026-12-04。中身は受注残・進捗管理（solar-silver-progress-app の login-test.html の AdminPanel）と同じ Firestore の
// accessRequests・members・offices を読み書きする（どちらのアプリで承認しても同じ）。書けるのは admins/<メール> のある人だけ（Firestore のルール）。
// 承認したら、見積・提案書作成の Realtime Database の members にも写す（そのルールは Firestore を読めないため。受注残・進捗管理の mirrorMember と同じ形）。

import {authOf, loadDatabase} from './firestore.ts';

/* eslint-disable @typescript-eslint/no-explicit-any -- gstatic から読む部品には型がない */
type Any = any;

export const OFFICE_NAMES = ['小倉営業所', '小倉南営業所', '八幡西営業所', '八幡東営業所', '行橋営業所', '田川営業所', '飯塚営業所', '福岡南営業所', '福岡西営業所', '福岡東営業所', '久留米営業所', '大牟田営業所', '佐賀営業所', '長崎営業所', '大村営業所', '壱岐営業所', '熊本営業所', '熊本北営業所', '大分営業所'];
const RTDB_URL = 'https://jyutyu-fc9f9-default-rtdb.asia-southeast1.firebasedatabase.app';
/** 営業所の id（受注残・進捗管理と同じ：「行橋営業所」→「行橋」） */
export const officeIdOf = (name: string) => String(name || '').replace(/営業所$/, '').trim();
const randomKey = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 10);
const nowIso = () => new Date().toISOString();

export type AccessRequest = {id: string; name?: string; branchName?: string; requestedAt?: string};
export type Member = {id: string; name?: string; branchId?: string; branchName?: string; appId?: string};
export type Office = {id: string; branchName: string; appId: string};
export type Legacy = {id: string; appId?: string; branchId?: string; branchName?: string; updatedAt?: string};
export type AdminLists = {requests: AccessRequest[]; members: Member[]; offices: Office[]; legacy: Legacy[]};

/** 管理者か（admins/<メール> があるか。本人は自分の分だけ読める）。読めなければ false */
export async function isAdmin(email: string): Promise<boolean> {
  try {
    const {app, F} = await authOf();
    return (await F.getDoc(F.doc(F.getFirestore(app), 'admins', email))).exists();
  } catch {
    return false;
  }
}

/** 承認を待っている申請の数を見る（上の帯の「👥 利用者の管理」に出す。ユーザーの指示「申請が来ている事を分かるようにする」2026-12-04）。やめるときは返した関数 */
export async function watchRequestCount(on: (n: number) => void): Promise<() => void> {
  const {app, F} = await authOf();
  return F.onSnapshot(
    F.collection(F.getFirestore(app), 'accessRequests'),
    (s: Any) => on(Number(s.size) || 0),
    () => undefined,
  );
}

/** 4つの一覧を見る（変わったら on を呼ぶ）。やめるときは返した関数を呼ぶ */
export async function watchAdmin(on: (lists: AdminLists) => void): Promise<() => void> {
  const {app, F} = await authOf();
  const db = F.getFirestore(app);
  const lists: AdminLists = {requests: [], members: [], offices: [], legacy: []};
  const list = (snap: Any) => (snap.docs ?? []).map((d: Any) => ({...d.data(), id: d.id}));
  const ja = (a: string, b: string) => String(a ?? '').localeCompare(String(b ?? ''), 'ja');
  const watch = (path: string[], k: keyof AdminLists, sort?: (a: Any, b: Any) => number) =>
    F.onSnapshot(
      F.collection(db, ...path),
      (s: Any) => {
        const xs = list(s);
        lists[k] = sort ? xs.sort(sort) : xs;
        on({...lists});
      },
      () => undefined,
    );
  const stops = [
    watch(['accessRequests'], 'requests', (a, b) => String(a.requestedAt).localeCompare(String(b.requestedAt))),
    watch(['members'], 'members', (a, b) => ja(a.branchName, b.branchName)),
    watch(['offices'], 'offices', (a, b) => ja(a.branchName, b.branchName)),
    // 前の版で各営業所の端末が書いた、データの置き場所の一覧（今までのデータを引き継ぐときに使う）
    watch(['artifacts', 'solar-silver-head-office', 'public', 'data', 'branches'], 'legacy'),
  ];
  return () => stops.forEach((f: () => void) => f());
}

/** 見積・提案書作成の Realtime Database の members に写す（m が null なら消す）。写せなくても承認はそのまま */
export async function mirrorMember(email: string, m: {branchId: string; name?: string} | null): Promise<void> {
  try {
    const {app} = await authOf();
    const D = await loadDatabase();
    const r = D.ref(D.getDatabase(app, RTDB_URL), `members/${String(email).split('.').join(',')}`);
    await (m ? D.set(r, {office: m.branchId, name: m.name || '', email}) : D.remove(r));
  } catch {
    /* 見積・提案書作成の側は、受注残・進捗管理を開いたときにも写し直す */
  }
}

/** 承認：members に書いて申請を消す（同時に） */
export async function approve(req: AccessRequest, office: Office, adminEmail: string): Promise<void> {
  const {app, F} = await authOf();
  const db = F.getFirestore(app);
  const b = F.writeBatch(db);
  b.set(F.doc(db, 'members', req.id), {email: req.id, name: req.name || '', branchId: office.id, branchName: office.branchName, appId: office.appId, approvedAt: nowIso(), approvedBy: adminEmail});
  b.delete(F.doc(db, 'accessRequests', req.id));
  await b.commit();
  await mirrorMember(req.id, {branchId: office.id, name: req.name || ''});
}
export async function reject(req: AccessRequest): Promise<void> {
  const {app, F} = await authOf();
  await F.deleteDoc(F.doc(F.getFirestore(app), 'accessRequests', req.id));
}
export async function revoke(m: Member): Promise<void> {
  const {app, F} = await authOf();
  await F.deleteDoc(F.doc(F.getFirestore(app), 'members', m.id));
  await mirrorMember(m.id, null);
}
/** 営業所の登録。old があれば、その置き場所（今までのデータ）を使う。なければ新しい置き場所 */
export async function addOffice(name: string, old: Legacy | null): Promise<void> {
  const {app, F} = await authOf();
  const id = officeIdOf(name);
  const appId = old ? old.appId || old.id : `solar-silver-${id}-${randomKey()}`;
  await F.setDoc(F.doc(F.getFirestore(app), 'offices', id), {branchName: name, appId, createdAt: nowIso()});
}
