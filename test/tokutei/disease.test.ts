// 福祉用具が必要な理由の疾患名（任意）：理由の頭に「〇〇の影響により、」と引用する（reasons.ts）。値はすべて架空（見本）
// ユーザーの指示「任意で疾患名を入れる欄をつくる。疾患を引用する。例：左膝膝蓋骨折の影響により」2026-12-03
import assert from 'node:assert/strict';
import test from 'node:test';
import {diseasePrefix, pastReasons, withDisease, withoutDisease} from '../../src/tokutei/reasons.ts';
import {cleanSales} from '../../src/tokutei/storage.ts';
import type {Sale} from '../../src/tokutei/types.ts';

const BODY = '浴室の床からの立ち座りが不安定で、ふらつきがみられる。';

test('疾患名を入れると理由の頭に「〇〇の影響により、」。直すと入れかわり、消すと消える。空白だけは入れない', () => {
  assert.equal(diseasePrefix('左膝膝蓋骨折'), '左膝膝蓋骨折の影響により、');
  assert.equal(diseasePrefix('  '), '');
  assert.equal(diseasePrefix(undefined), '');
  const a = withDisease(BODY, undefined, '見本骨折');
  assert.equal(a, `見本骨折の影響により、${BODY}`);
  const b = withDisease(a, '見本骨折', '見本の左膝膝蓋骨折');
  assert.equal(b, `見本の左膝膝蓋骨折の影響により、${BODY}`);
  assert.equal(withDisease(b, '見本の左膝膝蓋骨折', ''), BODY);
  // 理由が空なら頭の文だけ（続けて打てる）
  assert.equal(withDisease('', undefined, '見本骨折'), '見本骨折の影響により、');
  // 頭の文を手で直してあれば外さない（その前に新しい頭の文を付ける）
  assert.equal(withoutDisease(`ほかの文。${BODY}`, '見本骨折'), `ほかの文。${BODY}`);
});

test('前に書いた理由には、ほかの方の疾患名を出さない（頭の文を外す）', () => {
  const sale = (id: string, reason: string, disease?: string) =>
    ({id, updatedAt: 1, items: [{category: '入浴補助用具', sub: '入浴用いす', reason, ...(disease ? {disease} : {})}]}) as unknown as Sale;
  const out = pastReasons([sale('a', `見本骨折の影響により、${BODY}`, '見本骨折'), sale('b', 'ほかの理由。')], '入浴補助用具', '入浴用いす');
  assert.deepEqual(out, [BODY, 'ほかの理由。']);
});

test('保存：疾患名は残る（空なら持たない）', () => {
  const raw = [{id: 's', items: [{id: 'i1', name: '見本', reason: 'r', disease: '見本骨折'}, {id: 'i2', name: '見本2', reason: 'r', disease: ''}]}];
  const [s] = cleanSales(raw);
  assert.equal(s.items[0].disease, '見本骨折');
  assert.equal('disease' in s.items[1], false);
});
