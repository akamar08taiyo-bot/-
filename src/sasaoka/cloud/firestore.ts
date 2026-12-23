// 常時同期のクラウド：受注残・進捗管理（solar-silver-progress-app）と同じ Firebase の Firestore（ユーザーの指示「受注残管理アプリみたいに、常時同期させる」2026-11-01）。
// 部品（Firebase の JavaScript）は受注残・進捗管理と同じ版を、同期を始めたときだけ gstatic から読む（アプリの大きさを増やさない。テストでは手元のにせものに差しかえる）。
// ログインは受注残・進捗管理と同じ Google アカウント（同じ端末なら、どちらかで一度ログインすれば両方で使える）。使えるのは管理者が承認した人（members/<メール>）だけで、
// Firestore のルールが確かめる。申請は accessRequests/<メール>（受注残・進捗管理の「利用者の管理」で承認する）。置き場所は artifacts/<合言葉から作った名前>/public/data/ の下（受注残・進捗管理と同じ形）で、中身はみな暗号（cloud/crypto.ts）。
//   jobs/<様邸の id>・sales/<特定福祉用具の案件の id>・keys/<まとまり>：{ver, at（クラウドの時計）, del, v（暗号）}
//   photos/<写真の番号>：{w, h, type, parts, at}（写真の大きさだけ）、photoParts/<写真の番号>~<0,1,…>：{v（暗号の一部。1件の上限 1MiB に入るよう 700KB ずつ）}

import type {Coll, PhotoMeta, Remote, RemoteDoc, RemotePut} from './engine.ts';

export const FIREBASE_VERSION = '10.14.1';
const CDN = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;

/** 受注残・進捗管理と同じ Firebase（公開しているアプリの設定。鍵ではない） */
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCpONyN6JE1_Xa08vjb2YJ_vwYQhKFQTng',
  authDomain: 'jyutyu-fc9f9.firebaseapp.com',
  projectId: 'jyutyu-fc9f9',
  storageBucket: 'jyutyu-fc9f9.firebasestorage.app',
  messagingSenderId: '1021858690729',
  appId: '1:1021858690729:web:eb0e263f8f27fe7aaf5bb8',
};
/** 受注残・進捗管理と同じ既定の名前にする（同じサイト・同じ名前なら、ログインがこの端末で共有される） */
const APP_NAME = '[DEFAULT]';
const PART = 700_000;

/* eslint-disable @typescript-eslint/no-explicit-any -- gstatic から読む部品には型がない */
type Any = any;

let libs: Promise<{app: Any; auth: Any; fs: Any}> | null = null;
function loadLibs() {
  libs ??= Promise.all([import(/* @vite-ignore */ `${CDN}/firebase-app.js`), import(/* @vite-ignore */ `${CDN}/firebase-auth.js`), import(/* @vite-ignore */ `${CDN}/firebase-firestore.js`)])
    .then(([app, auth, fs]) => ({app, auth, fs}))
    .catch((e) => {
      libs = null;
      throw e;
    });
  return libs;
}

const millis = (v: Any): number => (v && typeof v.toMillis === 'function' ? v.toMillis() : typeof v === 'number' ? v : 0);

/** Realtime Database の部品（利用者の管理で、見積・提案書作成の承認の写しを書くときだけ読む。cloud/admin.ts） */
let dbLib: Promise<Any> | null = null;
export function loadDatabase(): Promise<Any> {
  dbLib ??= import(/* @vite-ignore */ `${CDN}/firebase-database.js`).catch((e) => {
    dbLib = null;
    throw e;
  });
  return dbLib;
}

export async function authOf() {
  const {app: A, auth: Au, fs: F} = await loadLibs();
  const app = A.getApps().find((x: Any) => x.name === APP_NAME) ?? A.initializeApp(FIREBASE_CONFIG);
  const auth = Au.getAuth(app);
  if (typeof auth.authStateReady === 'function') await auth.authStateReady();
  return {app, auth, Au, F};
}
const googleOf = (u: Any): CloudUser | null =>
  u && u.email && (u.providerData || []).some((p: Any) => p?.providerId === 'google.com') ? {uid: String(u.uid), email: String(u.email), name: String(u.displayName || '')} : null;

/** ログインしている Google のアカウント（なければ null。前の版の匿名ログインは外す） */
export type CloudUser = {uid: string; email: string; name: string};
export async function cloudUser(): Promise<CloudUser | null> {
  const {auth, Au} = await authOf();
  const g = googleOf(auth.currentUser);
  if (!g && auth.currentUser) await Au.signOut(auth).catch(() => undefined);
  return g;
}
/** 「Google でログイン」（小さな画面で選ぶ） */
export async function googleLogin(): Promise<CloudUser | null> {
  const {auth, Au} = await authOf();
  const provider = new Au.GoogleAuthProvider();
  provider.setCustomParameters?.({prompt: 'select_account'});
  // 小さな画面が止められたとき、前は「Google の画面へ移って戻る」（signInWithRedirect）に切りかえていたが、
  // このアプリは github.io・ログインの置き場は firebaseapp.com と別のサイトなので、スマホ（iPhone など）では
  // 戻ってこられず、英語の「Unable to save initial state…」の白い画面で止まった（2026-12-04 ユーザーの報告
  // 「携帯でみたらこうなった。」）。切りかえはやめ、止められたことを画面で日本語で知らせる（CloudSection）。
  const r = await Au.signInWithPopup(auth, provider);
  return googleOf(r?.user);
}
export async function googleLogout(): Promise<void> {
  const {auth, Au} = await authOf();
  await Au.signOut(auth);
}

/** 承認されているか。member＝使える、requested＝申請して承認待ち、none＝まだ申請していない */
export type Membership = {state: 'member' | 'requested' | 'none'; branchName?: string};
export async function membership(email: string): Promise<Membership> {
  const {app, F} = await authOf();
  const db = F.getFirestore(app);
  const denied = (e: unknown) => String((e as {code?: string})?.code || '') === 'permission-denied';
  try {
    if ((await F.getDoc(F.doc(db, 'members', email))).exists()) return {state: 'member'};
  } catch (e) {
    if (!denied(e)) throw e;
  }
  try {
    const r = await F.getDoc(F.doc(db, 'accessRequests', email));
    if (r.exists()) return {state: 'requested', branchName: String(r.data()?.branchName || '')};
  } catch (e) {
    if (!denied(e)) throw e;
  }
  return {state: 'none'};
}
/** 利用の申請（管理者が受注残・進捗管理の「利用者の管理」で承認する） */
export async function requestAccess(email: string, name: string, branchName: string): Promise<void> {
  const {app, F} = await authOf();
  await F.setDoc(F.doc(F.getFirestore(app), 'accessRequests', email), {email, name: name.trim().slice(0, 50), branchName, requestedAt: new Date().toISOString()});
}

/**
 * その人だけの置き場所の名前（ユーザーの指示「申請書アプリは各営業担当が保管する」2026-12-02）。ルールで本人しか読み書きできない。
 * 前は合言葉から置き場所も作っていた（同じ合言葉の端末どうしがつながる）が、たまたま同じ合言葉の人どうしがつながらないよう、アカウントで分ける
 */
export const personalSpace = (uid: string): string => `taiyo-jutaku-u-${uid}`;
/** 合言葉の確かめ（その置き場所の meta/check。決まった文を合言葉の鍵で暗号にしたもの）。なければ null */
export async function readCheck(space: string): Promise<Uint8Array | null> {
  const {app, F} = await authOf();
  const snap = await F.getDoc(F.doc(F.getFirestore(app), 'artifacts', space, 'public', 'data', 'meta', 'check'));
  const v = snap.exists() ? snap.data()?.v : null;
  return v && typeof v.toUint8Array === 'function' ? v.toUint8Array() : null;
}
/** アカウントの鍵（meta/key）。なければ null */
export async function readKey(space: string): Promise<Uint8Array | null> {
  const {app, F} = await authOf();
  const snap = await F.getDoc(F.doc(F.getFirestore(app), 'artifacts', space, 'public', 'data', 'meta', 'key'));
  const k = snap.exists() ? snap.data()?.k : null;
  return k && typeof k.toUint8Array === 'function' ? k.toUint8Array() : null;
}
/** アカウントの鍵を置く。もうあれば（ほかの端末が同時に置いた）そちらを返す */
export async function ensureKey(space: string, raw: Uint8Array): Promise<Uint8Array> {
  const {app, F} = await authOf();
  const db = F.getFirestore(app);
  const r = F.doc(db, 'artifacts', space, 'public', 'data', 'meta', 'key');
  return F.runTransaction(db, async (tx: Any) => {
    const snap = await tx.get(r);
    const k = snap.exists() ? snap.data()?.k : null;
    if (k && typeof k.toUint8Array === 'function') return k.toUint8Array();
    tx.set(r, {k: F.Bytes.fromUint8Array(raw)});
    return raw;
  });
}
export async function writeCheck(space: string, v: Uint8Array): Promise<void> {
  const {app, F} = await authOf();
  await F.setDoc(F.doc(F.getFirestore(app), 'artifacts', space, 'public', 'data', 'meta', 'check'), {v: F.Bytes.fromUint8Array(v)});
}

/**
 * 返事を待つのは60秒まで。Firestore の書き込みは、つながらないと失敗せずにずっと待つので、「同期中…」のまま止まり、あとの同期もみな動かなくなる（2026-12-23）。
 * 過ぎたら失敗にして、あとでやり直す（同じ番号・同じ中身なので、遅れて書けても困らない）
 */
const soon = (p: Promise<Any>, ms = 60_000): Promise<Any> => {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<never>((_, no) => (t = setTimeout(() => no(Object.assign(new Error('timeout'), {code: 'deadline-exceeded'})), ms)))]).finally(() => clearTimeout(t));
};

/** Firestore につなぐ（承認された Google のアカウントで）。space は合言葉から作った置き場所の名前 */
export async function connectFirestore(space: string): Promise<Remote> {
  const {app, auth, F} = await authOf();
  if (!googleOf(auth.currentUser)) throw new Error('Google でログインしてください（設定のタブの「スマホ・パソコンの同期」）');
  const db = F.getFirestore(app);
  const base = ['artifacts', space, 'public', 'data'];
  const col = (c: string) => F.collection(db, ...base, c);
  const ref = (c: string, id: string) => F.doc(db, ...base, c, id);
  const toDoc = (snap: Any): RemoteDoc => {
    const d = snap.data({serverTimestamps: 'estimate'}) ?? {};
    return {id: snap.id, ver: String(d.ver ?? ''), at: millis(d.at), ...(d.del ? {del: true} : {}), ...(d.v ? {v: d.v.toUint8Array()} : {})};
  };

  return {
    async all(coll: Coll) {
      const snap = await soon(F.getDocsFromServer(col(coll)));
      return snap.docs.map((d: Any) => toDoc(d));
    },
    listen(coll: Coll, since: number, on: (docs: RemoteDoc[]) => void, onError: (e: unknown) => void) {
      const q = F.query(col(coll), F.where('at', '>', F.Timestamp.fromMillis(Math.max(0, since))));
      return F.onSnapshot(
        q,
        (snap: Any) =>
          on(
            snap
              .docChanges()
              .filter((c: Any) => c.type !== 'removed')
              .map((c: Any) => toDoc(c.doc)),
          ),
        onError,
      );
    },
    async write(coll: Coll, id: string, build: (cur: RemoteDoc | null) => Promise<RemotePut | null>) {
      const r = ref(coll, id);
      return soon(F.runTransaction(db, async (tx: Any) => {
        const snap = await tx.get(r);
        const cur = snap.exists() ? toDoc(snap) : null;
        const put = await build(cur);
        if (!put) return cur;
        tx.set(r, {ver: put.ver, at: F.serverTimestamp(), del: !!put.del, ...(put.v ? {v: F.Bytes.fromUint8Array(put.v)} : {})});
        return {id, ver: put.ver, at: Date.now(), ...(put.del ? {del: true} : {})} satisfies RemoteDoc;
      }), 120_000);
    },
    async count(coll: Coll) {
      const snap = await F.getCountFromServer(F.query(col(coll), F.where('del', '==', false)));
      return Number(snap.data().count) || 0;
    },
    async hasPhoto(id: string) {
      return (await soon(F.getDoc(ref('photos', id)))).exists();
    },
    async putPhoto(id: string, meta: PhotoMeta, data: Uint8Array) {
      const parts = Math.max(1, Math.ceil(data.length / PART));
      // 中身を先に、大きさの記録をあとに（記録があれば中身はそろっている）
      for (let i = 0; i < parts; i++) await soon(F.setDoc(ref('photoParts', `${id}~${i}`), {v: F.Bytes.fromUint8Array(data.slice(i * PART, (i + 1) * PART))}));
      await soon(F.setDoc(ref('photos', id), {w: meta.w, h: meta.h, type: meta.type, parts, size: data.length, at: F.serverTimestamp()}));
    },
    async getPhoto(id: string) {
      const m = await soon(F.getDoc(ref('photos', id)));
      if (!m.exists()) return null;
      const d = m.data();
      const chunks: Uint8Array[] = [];
      for (let i = 0; i < (Number(d.parts) || 1); i++) {
        const p = await soon(F.getDoc(ref('photoParts', `${id}~${i}`)));
        if (!p.exists()) return null;
        chunks.push(p.data().v.toUint8Array());
      }
      const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
      let at = 0;
      for (const c of chunks) {
        out.set(c, at);
        at += c.length;
      }
      return {meta: {w: Number(d.w) || 0, h: Number(d.h) || 0, type: String(d.type || 'image/jpeg')}, data: out};
    },
  };
}
