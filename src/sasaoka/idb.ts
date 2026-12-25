// 保存場所（IndexedDB）の接続を1つだけ開いて使いまわす。住宅改修（src/sasaoka/idb.ts）と特定福祉用具（src/tokutei/idb.ts）は同じもの（直すときは両方）。
// iPad・iPhone で画面を裏に回したあとなどに、ブラウザが接続を切ることがある。前は切れた接続を持ったままだったので、読み込み直すまで
// 保存がみな失敗し（「保存できませんでした…」）、読み込み直すと、切れたあとに直した内容が消えた（2026-12-25 のデバッグ）。
// 切れていたら（close の知らせ・使うときの InvalidStateError）、次の読み書きで開き直す

/** open で開いた接続を使いまわす。store は中にある入れ物の名前（1つ。接続が生きているかを見るのに使う） */
export function keepDb(open: () => Promise<IDBDatabase>, store: string): () => Promise<IDBDatabase> {
  let now: Promise<IDBDatabase> | null = null;
  const connect = (): Promise<IDBDatabase> => {
    if (now) return now;
    const p = open();
    now = p;
    const drop = () => {
      if (now === p) now = null;
    };
    p.then((db) => {
      db.onclose = drop;
    }, drop);
    return p;
  };
  return async () => {
    const p = connect();
    const db = await p;
    try {
      db.transaction(store, 'readonly'); // 切れていると、ここで InvalidStateError になる
      return db;
    } catch {
      if (now === p) now = null;
      return connect();
    }
  };
}
