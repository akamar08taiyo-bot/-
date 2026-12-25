import assert from 'node:assert/strict';
import test from 'node:test';

// 書き込みが終わる直前に打ち切られたとき（容量がいっぱい・ブラウザが接続を切った）は、error ではなく abort だけが届く。
// 前は同期の覚え・写真の整理が abort を受けず、いつまでも待っていた（「同期中…」のまま。2026-12-25 のデバッグ）

/** 書き込みを、いつも abort で終わらせる、にせの IndexedDB */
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

test('書き込みが打ち切られたら、待ったままにならず失敗を知らせる（同期の覚え・写真の整理）', async () => {
  const {saveConfig, clearCloudState} = await import('../../src/sasaoka/cloud/local.ts');
  const {prunePhotos} = await import('../../src/sasaoka/photos.ts');
  assert.equal(await settled(saveConfig({} as Parameters<typeof saveConfig>[0])), '失敗を知らせた');
  assert.equal(await settled(clearCloudState()), '失敗を知らせた');
  assert.equal(await settled(prunePhotos(new Set(), 0)), '失敗を知らせた');
});

test('読み込みが打ち切られても、待ったままにならず、空の一覧も出さない（様邸・印・写真）', async () => {
  const {loadStamps, loadKeyStamped, loadAllStamped} = await import('../../src/sasaoka/storage.ts');
  const {getPhotos} = await import('../../src/sasaoka/photos.ts');
  assert.equal(await settled(loadStamps()), '終わった');
  assert.equal(await settled(loadKeyStamped('jobs')), '失敗を知らせた');
  assert.equal(await settled(loadAllStamped()), '失敗を知らせた');
  assert.equal(await settled(getPhotos(['a'])), '失敗を知らせた');
});
