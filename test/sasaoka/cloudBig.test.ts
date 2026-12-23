// 1MiB をこえる案件（納品写真の入った特定福祉用具の案件など）も同期する。1件が送れなくても、ほかの同期を止めない
// （ユーザーの「同期も上手く出来ていません」2026-12-23）
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import test from 'node:test';
import {deriveKeys} from '../../src/sasaoka/cloud/crypto.ts';
import {CloudEngine, reasonText} from '../../src/sasaoka/cloud/engine.ts';
import {MemRemote, MemSource, MemState} from './cloudMem.ts';

const keys = deriveKeys('みほん合言葉 2026');
const src = () => 'data:image/jpeg;base64,/9j/' + randomBytes(900_000).toString('base64');
type Sale = {id: string; customer: string; updatedAt: number; deliveryPhotos: {id: string; src: string}[]};

async function device(remote: MemRemote, init: {jobs?: Record<string, unknown>; sales?: Record<string, unknown>; keys?: Record<string, unknown>} = {}) {
  const [jobs, sales, ks] = [new MemSource('jobs', init.jobs), new MemSource('sales', init.sales), new MemSource('keys', init.keys)];
  const status: string[] = [];
  const engine = new CloudEngine({remote, key: (await keys).key, sources: [jobs, sales, ks], state: new MemState(), onStatus: (s) => status.push(s.state)});
  await engine.start();
  return {engine, jobs, sales, ks, status};
}
async function settle(...ds: {engine: CloudEngine}[]) {
  for (let i = 0; i < 6; i++) {
    await new Promise((r) => setTimeout(r, 10));
    for (const d of ds) await d.engine.idle();
  }
}

test('納品写真3枚の案件が、もう1台にそのまま入る。直しても写真は送り直さない', async () => {
  const remote = new MemRemote();
  const sale: Sale = {id: 's1', customer: '見本 花子', updatedAt: 1, deliveryPhotos: [1, 2, 3].map((n) => ({id: `p${n}`, src: src()}))};
  const a = await device(remote, {sales: {s1: sale}, keys: {'j.settings': {tel: '0930-00-0000'}}});
  await settle(a);
  assert.equal(a.status.at(-1), 'idle');
  const b = await device(remote);
  await settle(b);
  assert.deepEqual(b.sales.map.get('s1'), sale);
  assert.deepEqual(b.ks.map.get('j.settings'), {tel: '0930-00-0000'});
  let puts = 0;
  const put = remote.putPhoto.bind(remote);
  remote.putPhoto = async (...x) => (puts++, put(...x));
  b.sales.map.set('s1', {...sale, customer: '見本 花江', updatedAt: 2});
  await b.engine.syncNow();
  await settle(a, b);
  assert.equal((a.sales.map.get('s1') as Sale).customer, '見本 花江');
  assert.deepEqual((a.sales.map.get('s1') as Sale).deliveryPhotos, sale.deliveryPhotos);
  assert.equal(puts, 0);
  a.engine.stop();
  b.engine.stop();
});

test('写真でない大きなデータ（部材リストなど）も届く', async () => {
  const remote = new MemRemote();
  const big = Array.from({length: 40}, (_, n) => ({id: `m${n}`, name: randomBytes(30_000).toString('base64')}));
  const a = await device(remote, {keys: {'j.materials': big}});
  await settle(a);
  const b = await device(remote);
  await settle(b);
  assert.deepEqual(b.ks.map.get('j.materials'), big);
  a.engine.stop();
  b.engine.stop();
});

test('写真を受け取る途中で通信が切れても、次の同期で入る', async () => {
  const remote = new MemRemote();
  const sale: Sale = {id: 's1', customer: '見本 花子', updatedAt: 1, deliveryPhotos: [{id: 'p1', src: src()}]};
  const a = await device(remote, {sales: {s1: sale}});
  await settle(a);
  const get = remote.getPhoto.bind(remote);
  remote.getPhoto = async () => {
    throw Object.assign(new Error('network'), {code: 'unavailable'});
  };
  const b = await device(remote);
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(b.sales.map.size, 0);
  remote.getPhoto = get;
  await b.engine.syncNow();
  await settle(b);
  assert.deepEqual(b.sales.map.get('s1'), sale);
  a.engine.stop();
  b.engine.stop();
});

test('1件が断られても、ほかの様邸・設定は送る（できなかったことは画面に出す）', async () => {
  const remote = new MemRemote();
  const write = remote.write.bind(remote);
  remote.write = async (coll, id, build) => {
    if (id === 'j1') throw Object.assign(new Error('invalid'), {code: 'invalid-argument'});
    return write(coll, id, build);
  };
  const a = await device(remote, {jobs: {j1: {id: 'j1', updatedAt: 1}, j2: {id: 'j2', updatedAt: 1}}, keys: {'j.settings': {x: 1}}});
  await settle(a);
  assert.ok(remote.docs.has('jobs/j2') && remote.docs.has('keys/j.settings'));
  assert.equal(a.status.at(-1), 'error');
  a.engine.stop();
});

test('待っていた知らせが切れても、「再試行」でつなぎ直して両方向に入る', async () => {
  const remote = new MemRemote();
  const cut: ((e: unknown) => void)[] = [];
  const listen = remote.listen.bind(remote);
  remote.listen = (coll, since, on, bad?: (e: unknown) => void) => {
    const stop = listen(coll, since, on);
    if (bad) cut.push((e) => (stop(), bad(e)));
    return stop;
  };
  const a = await device(remote, {jobs: {j1: {id: 'j1', a: 1, updatedAt: 1}}});
  await settle(a);
  for (const f of cut) f({code: 'permission-denied'});
  assert.equal(a.status.at(-1), 'error');
  const b = await device(remote);
  await settle(b);
  b.jobs.map.set('j2', {id: 'j2', updatedAt: 2});
  await b.engine.syncNow();
  a.jobs.map.set('j1', {id: 'j1', a: 2, updatedAt: 3});
  await a.engine.syncNow();
  await settle(a, b);
  assert.equal(a.status.at(-1), 'error', '切れているのに同期済みと出さない');
  assert.ok(!a.jobs.map.has('j2'));
  await a.engine.retry();
  await settle(a, b);
  assert.equal(a.status.at(-1), 'idle');
  assert.ok(a.jobs.map.has('j2'));
  assert.equal((b.jobs.map.get('j1') as {a: number}).a, 2);
  a.engine.stop();
  b.engine.stop();
});

test('理由は短い日本語', () => {
  assert.equal(reasonText({code: 'unavailable'}), 'ネットにつながっていません');
  assert.equal(reasonText({code: 'permission-denied'}), 'ログインし直してください');
  assert.equal(reasonText({code: 'invalid-argument'}), 'クラウドが受け取れないデータがあります');
});
