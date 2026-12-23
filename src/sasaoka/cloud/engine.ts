// 常時同期（ユーザーの指示「常時同期させる」「受注残管理アプリみたいに、常時同期させる」2026-11-01）の中身。
// 受注残・進捗管理と同じく Firestore に置き（cloud/firestore.ts）、ほかの端末が書いたらすぐ届く（onSnapshot）。この端末で保存したら少し待って送る。
// 送るものは、様邸（1件ずつ）・特定福祉用具の案件（1件ずつ）・部材リストなどのまとまり（keys）・写真（1枚ずつ。いちど送ったら変わらない）。
// どれも端末の中で暗号にしてから送る（cloud/crypto.ts）。
//
// まとめ方は、別のタブとのまとめ（sync.ts）と同じ3つくらべ：前にそろえた中身（base）・この端末の今・クラウドの今。
//   片方だけが変えた所はその方、両方が変えた様邸は項目ごとに（同じ項目を両方で変えていたら、あとから届いた方＝クラウドに先に入った方を残さずこちら）。
//   消した様邸は、もう片方がそのあいだに直していなければ消し、直していれば残す（消したことはクラウドに「消した印」で残す）。
// 書き込みは Firestore のトランザクションで、クラウドの版（ver）が前にそろえた版のときだけ書く（ちがえばその場でまとめ直してから書く）。2台が同時に書いても片方の変更が消えない。

import {mergeRecords, mergeValue} from '../sync.ts';
import {openJson, open, seal, sealJson} from './crypto.ts';

/** クラウドの置き場所：様邸・特定福祉用具の案件・まとまり（部材リスト・施工費・常用・設定、特定福祉用具の商品・設定） */
export type Coll = 'jobs' | 'sales' | 'keys';
export const COLLS: Coll[] = ['keys', 'jobs', 'sales'];

/** クラウドの1件。v は暗号（消した印のときはなし）、ver は書くたびに変わる版、at はクラウドの時計で書いた時刻（ミリ秒） */
export type RemoteDoc = {id: string; ver: string; at: number; del?: boolean; v?: Uint8Array};
export type RemotePut = {ver: string; del?: boolean; v?: Uint8Array};
export type PhotoMeta = {w: number; h: number; type: string};

/** クラウド（Firestore。テストでは手元のにせもの） */
export interface Remote {
  /** 今ある全部（この端末の覚えからでなく、クラウドから） */
  all(coll: Coll): Promise<RemoteDoc[]>;
  /** at が since より新しいものを、今あるぶん → 変わるたびに届ける */
  listen(coll: Coll, since: number, on: (docs: RemoteDoc[]) => void, onError: (e: unknown) => void): () => void;
  /** トランザクションで1件を書く：build に今の中身を渡し、返したものを書く（null なら書かない）。書いた（書かなかったら今の）中身を返す */
  write(coll: Coll, id: string, build: (cur: RemoteDoc | null) => Promise<RemotePut | null>): Promise<RemoteDoc | null>;
  /** 消した印をのぞいた件数（同期を始める前に見せる） */
  count(coll: Coll): Promise<number>;
  hasPhoto(id: string): Promise<boolean>;
  putPhoto(id: string, meta: PhotoMeta, data: Uint8Array): Promise<void>;
  getPhoto(id: string): Promise<{meta: PhotoMeta; data: Uint8Array} | null>;
}

/** 端末の中の保存場所の1つ（様邸の並び・特定福祉用具の案件の並び・まとまり）。値が undefined の id は消す */
export interface Source {
  coll: Coll;
  read(): Promise<Map<string, unknown>>;
  /** was は、まとめるときに読んだ中身。書くまでのあいだに画面が保存していたら、それも残す（settle） */
  write(changes: Map<string, unknown>, was: Map<string, unknown>): Promise<void>;
}

export interface PhotoStore {
  ids(): Promise<Set<string>>;
  get(id: string): Promise<{blob: Blob; w: number; h: number} | null>;
  put(id: string, blob: Blob, w: number, h: number): Promise<void>;
}

/** 前にそろえた中身（クラウドの版と、そのときの中身） */
export type Base = {ver: string; value?: unknown; del?: boolean};

/** 同期のための覚え（この端末だけ）：前にそろえた中身・どこまで読んだか・送った写真 */
export interface StateStore {
  load(): Promise<{bases: Map<string, Base>; since: Partial<Record<Coll, number>>; uploaded: Set<string>}>;
  setBase(key: string, base: Base | undefined): Promise<void>;
  setSince(coll: Coll, at: number): Promise<void>;
  addUploaded(id: string): Promise<void>;
}

export type CloudState = 'starting' | 'syncing' | 'idle' | 'offline' | 'error';
export type CloudStatus = {state: CloudState; at: number | null; message: string};

const DELETED = Symbol('deleted');
type Theirs = unknown | typeof DELETED;

/** 中身が同じか（項目の順番はくらべない） */
export function same(a: unknown, b: unknown): boolean {
  return a === b || canon(a) === canon(b);
}
function canon(v: unknown): string {
  return JSON.stringify(v, (_k, x: unknown) =>
    x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([p], [q]) => (p < q ? -1 : p > q ? 1 : 0))) : x,
  );
}

const hasIds = (v: unknown): v is {id: string}[] => Array.isArray(v) && v.every((x) => !!x && typeof x === 'object' && typeof (x as {id?: unknown}).id === 'string');
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const updatedAt = (v: unknown): number | null => (isObj(v) && typeof v.updatedAt === 'number' ? v.updatedAt : null);

/**
 * 前にそろえた中身がないとき（はじめて同期する端末に、クラウドと同じ様邸があった）：直した時刻のある様邸・案件は新しい方。
 * 並び（部材リストなど）は両方を合わせ（同じ id はクラウド）、設定は両方の項目を合わせる（同じ項目はクラウド）
 */
function mergeNoBase(local: unknown, theirs: unknown): unknown {
  if (same(local, theirs)) return theirs;
  const [lu, tu] = [updatedAt(local), updatedAt(theirs)];
  if (lu !== null && tu !== null) return lu > tu ? local : theirs;
  if (hasIds(local) && hasIds(theirs)) return mergeRecords([], theirs, local);
  if (isObj(local) && isObj(theirs)) return mergeValue({}, theirs, local);
  return theirs;
}

/**
 * 3つくらべ。base：前にそろえた中身（なければ undefined）、local：この端末の今（なければ消した）、theirs：クラウドの今（DELETED は消した印・undefined はまだない）。
 * 返すのはまとめた中身（undefined＝消す）
 */
export function merge3(base: Base | undefined, local: unknown, theirs: Theirs): unknown {
  const b = base && !base.del ? base.value : undefined;
  if (theirs === DELETED || theirs === undefined) {
    // クラウドで消した（まだない）：この端末で前にそろえたあと直していなければ消す。直していれば残す
    if (local === undefined) return undefined;
    if (theirs === DELETED && b !== undefined && same(local, b)) return undefined;
    return local;
  }
  if (local === undefined) {
    // この端末で消した：クラウドで直していなければ消す。直していれば残す（前にそろえた中身がない＝ほかの端末で作ったものは入れる）
    return b !== undefined && same(theirs, b) ? undefined : theirs;
  }
  if (b === undefined) return mergeNoBase(local, theirs);
  return mergeValue(b, local, theirs);
}

/**
 * まとめた中身（next）を端末に書くとき：まとめるときに読んだ中身（was）から、画面の保存で変わっていたら（cur）、その直しも入れる。
 * 前はそのまま上書きしていて、そのあいだに打った文字が消えた（ユーザーの「申請書で他の場所を入力したら文字が消えてしまう」2026-12-23）
 */
export function settle(was: unknown, cur: unknown, next: unknown): unknown {
  if (same(cur, was)) return next;
  return merge3(was === undefined ? undefined : {ver: '', value: was}, cur, next === undefined ? DELETED : next);
}

const newVer = () => {
  const r = crypto.getRandomValues(new Uint8Array(9));
  return Date.now().toString(36) + [...r].map((x) => x.toString(36).padStart(2, '0')).join('');
};

/** 写真の番号（photos.ts の uid('ph')） */
export const PHOTO_ID = /^ph[0-9a-z]{12,24}$/;

/** 写真を探し直す間（クラウドにまだない写真を、毎回問い合わせない） */
const PHOTO_RETRY_MS = 5 * 60_000;
/** 1件をそのまま送る大きさの上限（Firestore の1件は 1MiB まで）。こえる分は写真と同じ置き場所へ分けて送る */
const RECORD_MAX = 900_000;
/** 同期できなかったとき、自分でやり直すまでの時間（続けて失敗したら倍に。10分まで） */
export const RETRY_MS = 30_000;
const RETRY_MAX_MS = 600_000;
/** 分けて送ったものを受け取れなかったとき、取り直すまでの時間 */
const LATE_RETRY_MS = 30_000;
/** 分けて送ったものを、いまは受け取れない（電波がないなど）。あとで取り直す */
class LateError extends Error {}
/** この端末で保存してからクラウドへ送るまで待つ時間（打っているあいだに何度も送らない） */
export const PUSH_DELAY_MS = 1500;

export type EngineOptions = {
  remote: Remote;
  key: CryptoKey;
  sources: Source[];
  state: StateStore;
  photos?: PhotoStore;
  /** 使っている写真の番号（様邸に書いてある番号） */
  photoRefs?: () => Promise<Set<string>>;
  onStatus?: (s: CloudStatus) => void;
  /** クラウドから写真が届いた（写真の欄・プレビューを出し直す） */
  onPhotos?: (ids: string[]) => void;
  /**
   * 鍵を新しくした直後（前の版の合言葉の鍵 → アカウントの鍵。2026-12-04）：この鍵で開けないクラウドの様邸は、この端末の中身で上書きし、
   * 写真もクラウドにあっても送り直す（ほかの端末が新しい鍵で開けるように）
   */
  rekey?: boolean;
};

export class CloudEngine {
  private o: EngineOptions;
  private bases = new Map<string, Base>();
  private since: Partial<Record<Coll, number>> = {};
  private uploaded = new Set<string>();
  // もうまとめ終えた前の版。知らせが遅れて届いても、ほかの端末の新しい変更と見ない（前は、あとから打った文字を前の中身に戻していた。2026-12-23）
  private past = new Map<string, Set<string>>();
  // 分けて送った大きなもの（番号 → 中身）と、まだ受け取れていない1件
  private bigs = new Map<string, unknown>();
  private late = new Map<string, {coll: Coll; doc: RemoteDoc}>();
  private photoTried = new Map<string, number>();
  private stops: (() => void)[] = [];
  private chain: Promise<unknown> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private busy = 0;
  private status: CloudStatus = {state: 'starting', at: null, message: ''};
  private firstSnap = new Set<Coll>();
  private stopped = false;
  // 変わったものを待つ知らせが切れた置き場所（Firestore は1度エラーになると、もう届けない）→ やり直すときにつなぎ直す
  private dead = new Map<Coll, string>();
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryWait = RETRY_MS;
  private failed = ''; // 送れなかった1件が残っている（わけ）。ほかが届いても「同期済み」と出さない

  constructor(o: EngineOptions) {
    this.o = o;
  }

  private setStatus(s: Partial<CloudStatus>) {
    this.status = {...this.status, ...s};
    this.o.onStatus?.(this.status);
    if (this.stopped) return;
    // 同期できなかった：少し待って自分でやり直す（前は、次に何か入力するまで「同期できていません」のままだった。2026-12-23）
    if ((this.status.state === 'error' || this.status.state === 'offline') && !this.retryTimer) {
      this.retryTimer = setTimeout(() => void this.retry(), this.retryWait);
      this.retryWait = Math.min(this.retryWait * 2, RETRY_MAX_MS);
    } else if (this.status.state === 'idle') {
      this.clearRetry();
      this.retryWait = RETRY_MS;
    }
  }

  private clearRetry() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  private problem(e: unknown): Partial<CloudStatus> {
    return {state: isOffline(e) ? 'offline' : 'error', message: reasonText(e)};
  }

  /** もう一度同期する（「再試行」・自動のやり直し・ネットが戻ったとき）：切れた知らせをつなぎ直し、送れていない分をみな送る */
  async retry(): Promise<void> {
    if (this.stopped) return;
    this.clearRetry();
    for (const coll of [...this.dead.keys()]) this.listen(coll);
    // 始めの分がまだ届いていなければ、届いたところで送る（start と同じ）
    if (this.firstSnap.size === COLLS.length) await this.syncNow().catch(() => undefined);
  }

  /** ネットが切れた */
  offline() {
    if (!this.stopped) this.setStatus({state: 'offline', message: reasonText({code: 'unavailable'})});
  }

  /** 順番に1つずつ（クラウドから届いたものと、この端末の保存を、同じ様邸で同時にまとめない） */
  private run<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.chain.then(async () => {
      this.busy++;
      this.setStatus(this.busy === 1 ? {state: 'syncing', message: ''} : {state: 'syncing'});
      try {
        return await fn();
      } finally {
        this.busy--;
        if (this.busy === 0 && !this.stopped && this.status.state === 'syncing') {
          const bad = this.failed || [...this.dead.values()][0];
          this.setStatus(bad ? {state: 'error', message: bad} : {state: 'idle', at: Date.now(), message: ''});
        }
      }
    });
    this.chain = p.catch((e) => {
      if (!this.stopped) this.setStatus(this.problem(e));
    });
    return p;
  }

  private sourceOf(coll: Coll): Source | undefined {
    return this.o.sources.find((s) => s.coll === coll);
  }

  /** 始める：前の覚えを読み、3つの置き場所の変わったものを待つ。どれも初めの分が届いたら、この端末の変更を送る */
  async start(): Promise<void> {
    const st = await this.o.state.load();
    this.bases = st.bases;
    this.since = st.since;
    this.uploaded = st.uploaded;
    for (const coll of COLLS) {
      if (!this.sourceOf(coll)) {
        this.firstSnap.add(coll);
        continue;
      }
      this.listen(coll);
    }
  }

  private listen(coll: Coll) {
    this.dead.delete(coll);
    {
      // 少し前から読み直す（クラウドの時計で書いた時刻の、書き終わる前後のずれのため）
      const from = Math.max(0, (this.since[coll] ?? 0) - 5 * 60_000);
      const stop = this.o.remote.listen(
        coll,
        from,
        (docs) =>
          void this.run(() => this.onRemote(coll, docs))
            .catch(() => undefined)
            .finally(() => {
              if (this.firstSnap.has(coll)) return;
              this.firstSnap.add(coll);
              if (this.firstSnap.size === COLLS.length) this.kick(0);
            }),
        (e) => {
          if (this.stopped) return;
          this.dead.set(coll, reasonText(e));
          this.setStatus(this.problem(e));
        },
      );
      this.stops.push(stop);
    }
  }

  /** 今している同期が終わるまで待つ（あとから足された分も） */
  async idle(): Promise<void> {
    let c: Promise<unknown>;
    do {
      c = this.chain;
      await c;
    } while (c !== this.chain);
  }

  /** 初めの分がみな届き、この端末の変更も送り終わるまで待つ（止めたら reject） */
  async synced(): Promise<void> {
    while (this.firstSnap.size < COLLS.length) {
      if (this.stopped) throw new Error('stopped');
      await new Promise((r) => setTimeout(r, 200));
    }
    if (this.stopped) throw new Error('stopped');
    await this.syncNow();
  }

  stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.clearRetry();
    for (const s of this.stops) s();
    this.stops = [];
  }

  /** この端末で保存した：少し待ってから送る */
  kick(delay = PUSH_DELAY_MS) {
    if (this.stopped || this.firstSnap.size < COLLS.length) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.syncNow().catch(() => undefined);
    }, delay);
  }

  /** 今すぐ：この端末の変更を送り、写真をそろえる */
  syncNow(): Promise<void> {
    return this.run(async () => {
      // 鍵を新しくした直後は写真を先に送り直す（様邸が先に届くと、ほかの端末は前の鍵の写真を取りに行って開けず、5分待つ）
      if (this.o.rekey) await this.syncPhotos();
      for (const {coll, doc} of [...this.late.values()]) await this.onRemote(coll, [doc]);
      // 1件が送れなくても、ほかは送る（前は1件が断られると、そのあとの様邸・設定・写真がみな止まった。2026-12-23）
      const errors: unknown[] = [];
      for (const src of this.o.sources) await this.pushChanged(src, errors);
      await this.syncPhotos();
      this.failed = errors.length ? reasonText(errors[0]) : '';
      if (errors.length) throw errors[0];
    });
  }

  private keyOf = (coll: Coll, id: string) => `${coll}/${id}`;

  private async setBase(coll: Coll, id: string, base: Base | undefined) {
    const k = this.keyOf(coll, id);
    const old = this.bases.get(k);
    if (old && old.ver !== base?.ver) this.addPast(k, old.ver);
    if (base) this.bases.set(k, base);
    else this.bases.delete(k);
    await this.o.state.setBase(k, base);
  }

  private addPast(k: string, ver: string) {
    const s = this.past.get(k);
    if (s) s.add(ver);
    else this.past.set(k, new Set([ver]));
  }

  private async decode(coll: Coll, doc: RemoteDoc): Promise<Theirs> {
    if (doc.del) return DELETED;
    if (!doc.v) return DELETED;
    const k = this.keyOf(coll, doc.id);
    const plain = await openJson(this.o.key, k, doc.v).catch(() => undefined);
    if (plain !== undefined) return plain;
    // 大きいので分けて送ったもの（前の版は開けずに、そのまま残す）
    return this.unpack(await openJson(this.o.key, `big/${k}`, doc.v));
  }

  /**
   * 1件を暗号に。1MiB に入らないとき（納品写真の入った特定福祉用具の案件など）は、写真を1枚ずつ、それでも入らなければ全体を、写真と同じ置き場所に分けて送る。
   * 同じ写真は1回だけ送る（前は大きい案件をクラウドが断り、同期が止まった。ユーザーの「同期も上手く出来ていません」2026-12-23）
   */
  private async encode(coll: Coll, id: string, value: unknown): Promise<Uint8Array> {
    const k = this.keyOf(coll, id);
    const v = await sealJson(this.o.key, k, value);
    if (v.length <= RECORD_MAX) return v;
    const pack = async (x: unknown): Promise<unknown> => {
      if (typeof x === 'string') return x.length > 50_000 && x.startsWith('data:image/') ? {$big: await this.putBig(x)} : x;
      if (Array.isArray(x)) return Promise.all(x.map(pack));
      if (isObj(x)) return Object.fromEntries(await Promise.all(Object.entries(x).map(async ([p, y]) => [p, await pack(y)] as const)));
      return x;
    };
    const small = await sealJson(this.o.key, `big/${k}`, await pack(value));
    return small.length <= RECORD_MAX ? small : sealJson(this.o.key, `big/${k}`, {$big: await this.putBig(value)});
  }

  private async putBig(x: unknown): Promise<string> {
    const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(x))));
    const id = 'big' + [...sum].map((n) => n.toString(16).padStart(2, '0')).join('');
    this.bigs.set(id, x);
    if (this.uploaded.has(id)) return id;
    if (this.o.rekey || !(await this.o.remote.hasPhoto(id))) await this.o.remote.putPhoto(id, {w: 0, h: 0, type: 'application/json'}, await sealJson(this.o.key, `photos/${id}`, x));
    this.uploaded.add(id);
    await this.o.state.addUploaded(id);
    return id;
  }

  private async unpack(x: unknown): Promise<unknown> {
    if (Array.isArray(x)) return Promise.all(x.map((y) => this.unpack(y)));
    if (!isObj(x)) return x;
    if (typeof x.$big !== 'string') return Object.fromEntries(await Promise.all(Object.entries(x).map(async ([p, y]) => [p, await this.unpack(y)] as const)));
    const id = x.$big;
    if (!this.bigs.has(id)) {
      const got = await this.o.remote.getPhoto(id).catch((e) => Promise.reject(new LateError(errorText(e))));
      if (!got) throw new LateError('まだ届いていません');
      this.bigs.set(id, await openJson(this.o.key, `photos/${id}`, got.data));
    }
    return this.bigs.get(id);
  }

  /** クラウドから届いた：この端末の今とまとめて入れる。まとめた中身がクラウドとちがえば（この端末にも変更があった）送る */
  private async onRemote(coll: Coll, docs: RemoteDoc[]): Promise<void> {
    const src = this.sourceOf(coll);
    if (!src || docs.length === 0) return;
    const local = await src.read();
    const changes = new Map<string, unknown>();
    const again: string[] = [];
    const errors: unknown[] = [];
    let maxAt = this.since[coll] ?? 0;
    for (const doc of docs) {
      maxAt = Math.max(maxAt, doc.at || 0);
      this.late.delete(this.keyOf(coll, doc.id));
      const base = this.bases.get(this.keyOf(coll, doc.id));
      if (base && base.ver === doc.ver) continue; // そろえたまま（自分で書いたものも）
      if (this.past.get(this.keyOf(coll, doc.id))?.has(doc.ver)) continue; // 遅れて届いた前の版
      let theirs: Theirs;
      try {
        theirs = await this.decode(coll, doc);
      } catch (e) {
        if (e instanceof LateError) this.late.set(this.keyOf(coll, doc.id), {coll, doc});
        continue; // 開けない（こわれている）ものは飛ばす
      }
      const mine = local.get(doc.id);
      const merged = merge3(base, mine, theirs);
      if (!same(merged, mine)) changes.set(doc.id, merged);
      const asTheirs = theirs === DELETED ? merged === undefined : merged !== undefined && same(merged, theirs);
      if (asTheirs) await this.setBase(coll, doc.id, theirs === DELETED ? {ver: doc.ver, del: true} : {ver: doc.ver, value: theirs});
      else again.push(doc.id);
    }
    if (changes.size) await src.write(changes, local);
    for (const id of again) await this.tryPush(src, id, errors);
    const waiting = [...this.late.values()].some((x) => x.coll === coll);
    if (waiting && !this.timer) this.kick(LATE_RETRY_MS);
    if (!waiting && maxAt > (this.since[coll] ?? 0)) {
      this.since[coll] = maxAt;
      await this.o.state.setSince(coll, maxAt);
    }
    if (changes.size && coll === 'jobs') await this.syncPhotos();
    if (errors.length) throw errors[0];
  }

  /** この端末で、前にそろえた中身から変わったもの・消したものを送る */
  private async pushChanged(src: Source, errors: unknown[]): Promise<void> {
    const local = await src.read();
    const prefix = `${src.coll}/`;
    for (const [id, value] of local) {
      if (value === undefined) continue;
      const base = this.bases.get(this.keyOf(src.coll, id));
      if (!base || base.del || !same(base.value, value)) await this.tryPush(src, id, errors);
    }
    for (const [k, base] of [...this.bases]) {
      if (!k.startsWith(prefix) || base.del) continue;
      const id = k.slice(prefix.length);
      if (!local.has(id)) await this.tryPush(src, id, errors);
    }
  }

  /** 1件を送る。つながらないときはそこでやめ、その1件だけのわけなら覚えておいて次へ */
  private async tryPush(src: Source, id: string, errors: unknown[]): Promise<void> {
    try {
      await this.push(src, id);
    } catch (e) {
      if (isOffline(e)) throw e;
      errors.push(e);
    }
  }

  /** 1件を送る（トランザクション。クラウドが前にそろえた版から変わっていれば、まとめ直してから書く） */
  private async push(src: Source, id: string): Promise<void> {
    const coll = src.coll;
    let merged: unknown;
    let mine: unknown;
    let skipped = false;
    // 大きい写真は先に送っておく（トランザクションの中で時間をかけない）
    const first = (await src.read()).get(id);
    if (first !== undefined && JSON.stringify(first).length > RECORD_MAX) await this.encode(coll, id, first);
    let took = ''; // まとめたクラウドの版
    const doc = await this.o.remote.write(coll, id, async (got) => {
      let cur = got;
      const base = this.bases.get(this.keyOf(coll, id));
      // 鍵を新しくした直後：前の鍵で書かれていて開けないものは、ないものとして（この端末の中身で）上書きする
      skipped = false;
      if (cur && !cur.del && !(base && cur.ver === base.ver)) {
        try {
          await this.decode(coll, cur);
        } catch (e) {
          if (e instanceof LateError) throw e;
          // 鍵を新しくした直後：前の鍵で書かれていて開けないものは、ないものとして（この端末の中身で）上書きする
          if (this.o.rekey) cur = null;
          else {
            // ほかの端末がまだ前の鍵（前の版の合言葉）のまま書いたもの：上書きせず、そのままにする。その端末が新しい鍵にのりかえて送り直すと、
            // ここに届いてまとめる（前は開けずに「同期できていません」になった。2026-12-05 ユーザーの「なぜかログインできない」）
            skipped = true;
            return null;
          }
        }
      }
      mine = (await src.read()).get(id);
      let theirs: Theirs = undefined;
      if (cur) theirs = base && cur.ver === base.ver ? (base.del ? DELETED : base.value) : await this.decode(coll, cur);
      const changedRemote = !!cur && !(base && cur.ver === base.ver);
      took = changedRemote ? cur!.ver : '';
      merged = changedRemote ? merge3(base, mine, theirs) : mine;
      if (merged === undefined) return cur && !cur.del ? {ver: newVer(), del: true} : null;
      if (cur && !cur.del && theirs !== DELETED && same(merged, theirs)) return null; // クラウドと同じ（書かない）
      return {ver: newVer(), v: await this.encode(coll, id, merged)};
    });
    if (skipped) return;
    if (took && took !== doc?.ver) this.addPast(this.keyOf(coll, id), took);
    if (doc) await this.setBase(coll, id, doc.del ? {ver: doc.ver, del: true} : {ver: doc.ver, value: merged});
    else await this.setBase(coll, id, undefined);
    if (!same(merged, mine)) await src.write(new Map([[id, merged]]), new Map([[id, mine]]));
  }

  /** 写真：使っている写真のうち、この端末にあってまだ送っていないものを送り、この端末にないものをクラウドから取ってくる */
  private async syncPhotos(): Promise<void> {
    const {photos, photoRefs} = this.o;
    if (!photos || !photoRefs) return;
    const refs = [...(await photoRefs())].filter((id) => PHOTO_ID.test(id));
    if (refs.length === 0) return;
    const have = await photos.ids();
    // 何枚目かを画面に出す（初めて同期する端末は写真を全部送るので時間がかかる。「同期中…」のまま止まって見えないように。2026-12-04）
    const todo = refs.filter((id) => have.has(id) && !this.uploaded.has(id));
    let done = 0;
    const progress = (verb: string, n: number) => n > 1 && this.setStatus({message: `写真を${verb} ${done}/${n}`});
    for (const id of refs) {
      if (!have.has(id) || this.uploaded.has(id)) continue;
      progress('送っています', todo.length);
      done++;
      if (this.o.rekey || !(await this.o.remote.hasPhoto(id))) {
        const p = await photos.get(id);
        if (!p) continue;
        const data = await seal(this.o.key, `photos/${id}`, new Uint8Array(await p.blob.arrayBuffer()));
        await this.o.remote.putPhoto(id, {w: p.w, h: p.h, type: p.blob.type || 'image/jpeg'}, data);
      }
      this.uploaded.add(id);
      await this.o.state.addUploaded(id);
    }
    const got: string[] = [];
    const now = Date.now();
    const want = refs.filter((id) => !have.has(id) && now - (this.photoTried.get(id) ?? 0) >= PHOTO_RETRY_MS);
    done = 0;
    for (const id of refs) {
      if (have.has(id) || now - (this.photoTried.get(id) ?? 0) < PHOTO_RETRY_MS) continue;
      progress('受け取っています', want.length);
      done++;
      this.photoTried.set(id, now);
      const r = await this.o.remote.getPhoto(id);
      if (!r) continue;
      let bytes: Uint8Array;
      try {
        bytes = await open(this.o.key, `photos/${id}`, r.data);
      } catch {
        continue; // この鍵で開けない（前の鍵のまま。送った端末が送り直すと開ける）→ 少しあとで取り直す
      }
      await photos.put(id, new Blob([bytes as BlobPart], {type: r.meta.type}), r.meta.w, r.meta.h);
      this.uploaded.add(id);
      await this.o.state.addUploaded(id);
      got.push(id);
    }
    if (got.length) this.o.onPhotos?.(got);
  }
}

/** 電波がない・クラウドにつながらない */
export function isOffline(e: unknown): boolean {
  const code = (e as {code?: string} | null)?.code ?? '';
  return code === 'unavailable' || code === 'deadline-exceeded' || (typeof navigator !== 'undefined' && navigator.onLine === false) || /network|fetch|offline/i.test(errorText(e));
}

/** 画面に出す短い理由 */
export function reasonText(e: unknown): string {
  if (isOffline(e)) return 'ネットにつながっていません';
  const code = ((e as {code?: string} | null)?.code ?? '').replace(/^.*\//, '');
  if (code === 'unauthenticated' || code === 'permission-denied') return 'ログインし直してください';
  if (code === 'resource-exhausted') return 'クラウドの上限に達しました。時間をおきます';
  if (code === 'invalid-argument') return 'クラウドが受け取れないデータがあります';
  return code ? `クラウドのエラー（${code}）` : errorText(e).slice(0, 40) || 'クラウドのエラー';
}

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e ?? '');
}
