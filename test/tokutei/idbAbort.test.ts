import assert from 'node:assert/strict';
import test from 'node:test';

// 読み込みが途中で打ち切られたとき（ブラウザが接続を切った）は、error ではなく abort だけが届くことがある。
// 前は待ったままになるか、データがあるのに空の一覧を出していた（2026-12-25 のデバッグ）

/** 読み込みを、いつも abort で終わらせる、にせの IndexedDB */
class FakeTx {
  error = null;
  oncomplete: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  objectStore() {
    const req: {result: undefined; onsuccess: (() => void) | null} = {result: undefined, onsuccess: null};
    const run = () => {
      setTimeout(() => {
        req.onsuccess?.();
        this.onabort?.();
      }, 0);
      return req;
    };
    return {get: run, put: run, clear: run, openCursor: run};
  }
}
const db = {onclose: null, onversionchange: null, objectStoreNames: {contains: () => true}, transaction: () => new FakeTx()};
(globalThis as {indexedDB?: unknown}).indexedDB = {
  open() {
    const req: {result: typeof db; onsuccess: (() => void) | null} = {result: db, onsuccess: null};
    setTimeout(() => req.onsuccess?.(), 0);
    return req;
  },
};

/** p が終わらなければ「待ったまま」 */
const settled = (p: Promise<unknown>) =>
  Promise.race([
    p.then(
      () => '終わった',
      () => '失敗を知らせた',
    ),
    new Promise<string>((r) => setTimeout(() => r('待ったまま'), 300)),
  ]);

test('読み込みが打ち切られても、待ったままにならず、空の一覧も出さない（案件・印）', async () => {
  const {loadStamps, loadKeyStamped, loadAllStamped} = await import('../../src/tokutei/storage.ts');
  assert.equal(await settled(loadStamps()), '終わった');
  assert.equal(await settled(loadKeyStamped('sales')), '失敗を知らせた');
  assert.equal(await settled(loadAllStamped()), '失敗を知らせた');
});
