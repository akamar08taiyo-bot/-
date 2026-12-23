// 同期しているあいだに打った文字が消えない（ユーザーの指示「申請書で他の場所を入力したら文字が消えてしまう。絶対に修正」2026-12-23）
import assert from 'node:assert/strict';
import test from 'node:test';
import {deriveKeys} from '../../src/sasaoka/cloud/crypto.ts';
import {CloudEngine} from '../../src/sasaoka/cloud/engine.ts';
import type {Coll, RemoteDoc} from '../../src/sasaoka/cloud/engine.ts';
import {MemRemote, MemSource, MemState} from './cloudMem.ts';

const keys = deriveKeys('みほん合言葉 2026');
const wait = (ms = 10) => new Promise((r) => setTimeout(r, ms));
type Job = Record<string, unknown>;
const job = (x: Job = {}): Job => ({id: 'j1', customer: '見本 花子', address: '', tel: '', updatedAt: 1, ...x});

/** 知らせをためておき、あとで届けられるクラウド（遅い回線） */
class SlowRemote extends MemRemote {
  held: (() => void)[] | null = null;
  listen(coll: Coll, since: number, on: (docs: RemoteDoc[]) => void) {
    return super.listen(coll, since, (docs) => (this.held ? void this.held.push(() => on(docs)) : on(docs)));
  }
}

async function device(remote: MemRemote, jobs = new MemSource('jobs')) {
  const engine = new CloudEngine({remote, key: (await keys).key, sources: [jobs, new MemSource('sales'), new MemSource('keys')], state: new MemState()});
  await engine.start();
  await wait();
  await engine.syncNow();
  await wait();
  await engine.idle();
  return {engine, jobs};
}

test('自分が送った知らせが遅れて届いても、あとから打った文字を前の中身に戻さない', async () => {
  const remote = new SlowRemote();
  const a = await device(remote, new MemSource('jobs', {j1: job()}));
  remote.held = [];
  a.jobs.map.set('j1', job({address: '福岡県見本市', updatedAt: 2}));
  await a.engine.syncNow();
  a.jobs.map.set('j1', job({address: '福岡県見本市', tel: '0930-00-0000', updatedAt: 3}));
  await a.engine.syncNow();
  await wait();
  const late = remote.held;
  remote.held = null;
  assert.equal(late.length, 2);
  late[0](); // 1回目に送った分の知らせ（電話番号はまだない）
  await wait();
  await a.engine.idle();
  assert.equal((a.jobs.map.get('j1') as Job).tel, '0930-00-0000', '打った電話番号が消えた');
  late[1]();
  await wait();
  await a.engine.idle();
  assert.equal((a.jobs.map.get('j1') as Job).tel, '0930-00-0000');
  a.engine.stop();
});

test('送るときにまとめ終えたほかの端末の分が、あとから届いても戻さない', async () => {
  const remote = new SlowRemote();
  const a = await device(remote, new MemSource('jobs', {j1: job()}));
  const b = await device(remote);
  remote.held = [];
  b.jobs.map.set('j1', job({address: '福岡県見本市', updatedAt: 2}));
  await b.engine.syncNow();
  a.jobs.map.set('j1', job({tel: '0930-00-0000', updatedAt: 3}));
  await a.engine.syncNow(); // b の住所とまとめて送る
  await wait();
  const late = remote.held;
  remote.held = null;
  for (const f of late) {
    f();
    await wait();
    await a.engine.idle();
    const j = a.jobs.map.get('j1') as Job;
    assert.deepEqual([j.address, j.tel], ['福岡県見本市', '0930-00-0000']);
  }
  await b.engine.idle();
  assert.equal((b.jobs.map.get('j1') as Job).tel, '0930-00-0000');
  a.engine.stop();
  b.engine.stop();
});

for (const way of ['届いた', '送った'] as const)
  test(`ほかの端末の変更が${way}とき、書き込む直前に打った文字も残る（ほかの端末にも届く）`, async () => {
    const remote = new SlowRemote();
    const a = await device(remote, new MemSource('jobs', {j1: job()}));
    const b = await device(remote);
    if (way === '送った') remote.held = [];
    // 読んでから書くまでのあいだに、画面が保存する
    let typed = false;
    const write = a.jobs.write.bind(a.jobs);
    a.jobs.write = async (...args: Parameters<typeof write>) => {
      if (!typed) {
        typed = true;
        a.jobs.map.set('j1', {...(a.jobs.map.get('j1') as Job), tel: '0930-00-0000', updatedAt: 9});
      }
      return write(...args);
    };
    if (way === '送った') a.jobs.map.set('j1', job({customer: '見本 花江', updatedAt: 3}));
    b.jobs.map.set('j1', job({address: '福岡県見本市', updatedAt: 2}));
    await b.engine.syncNow();
    if (way === '送った') await a.engine.syncNow();
    await wait();
    await a.engine.idle();
    assert.ok(typed);
    const j = a.jobs.map.get('j1') as Job;
    assert.deepEqual([j.address, j.tel], ['福岡県見本市', '0930-00-0000']);
    const late = remote.held ?? [];
    remote.held = null;
    late.forEach((f) => f());
    await a.engine.syncNow();
    await wait();
    await b.engine.idle();
    assert.equal((b.jobs.map.get('j1') as Job).tel, '0930-00-0000');
    a.engine.stop();
    b.engine.stop();
  });
