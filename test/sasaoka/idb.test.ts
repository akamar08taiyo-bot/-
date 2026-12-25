import assert from 'node:assert/strict';
import test from 'node:test';
import {keepDb} from '../../src/sasaoka/idb.ts';

/** 切ると transaction が InvalidStateError になる、にせの接続 */
class FakeDb {
  onclose: (() => void) | null = null;
  cut = false;
  transaction() {
    if (this.cut) throw new DOMException('closing', 'InvalidStateError');
    return {};
  }
}
const setup = () => {
  const opened: FakeDb[] = [];
  const state = {fail: false};
  const get = keepDb(async () => {
    if (state.fail) throw new Error('開けない');
    opened.push(new FakeDb());
    return opened.at(-1) as unknown as IDBDatabase;
  }, 'kv');
  return {opened, state, get};
};

test('保存場所の接続は1つだけ開いて使いまわす', async () => {
  const {opened, get} = setup();
  const [a, b] = await Promise.all([get(), get()]);
  assert.equal(a, b);
  assert.equal(await get(), a);
  assert.equal(opened.length, 1);
});

test('ブラウザに接続を切られたら（close の知らせ・知らせなしの両方）、次に使うときに開き直す', async () => {
  const {opened, get} = setup();
  await get();
  opened[0].cut = true;
  opened[0].onclose?.();
  assert.equal(await get(), opened[1] as unknown as IDBDatabase);
  opened[1].cut = true; // 知らせが来ないまま切れている
  const [a, b] = await Promise.all([get(), get()]);
  assert.equal(a, b);
  assert.equal(a, opened[2] as unknown as IDBDatabase);
  assert.equal(opened.length, 3);
});

test('古い接続の close があとから届いても、新しい接続はそのまま', async () => {
  const {opened, get} = setup();
  await get();
  opened[0].cut = true;
  await get();
  opened[0].onclose?.();
  await get();
  assert.equal(opened.length, 2);
});

test('開けなかったときは次にもう一度開く', async () => {
  const {opened, state, get} = setup();
  state.fail = true;
  await assert.rejects(get(), /開けない/);
  state.fail = false;
  assert.equal(await get(), opened[0] as unknown as IDBDatabase);
});
