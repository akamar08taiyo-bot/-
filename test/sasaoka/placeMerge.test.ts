// 写真の下の寸法と申請書の改修の内容の寸法がちがう（ユーザーの指摘 2026-12-25）：2台で同時に番号を入れ替える・箇所を消す・足すと、
// まとめたあとに同じ番号が2つになる・順番が番号の順でなくなることがあった（tidyMergedPlaces）。箇所は架空
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {photoNumbers, renumberPlace, swapPhotoNumbers} from '../../src/sasaoka/estimateForms.ts';
import {removePlace} from '../../src/sasaoka/placeRemove.ts';
import {photoNoteLines, shinseiWorks} from '../../src/sasaoka/shinsei.ts';
import {mergeValue} from '../../src/sasaoka/sync.ts';
import type {Job, Place} from '../../src/sasaoka/types.ts';

const S = {estimateRate: 1, estimateLaborRate: 1};
const place = (i: number): Place => ({id: `p${i}`, name: `箇所${i}`, kind: 1, photo: 0, rows: [], estimateOff: true, dims: {l: String(100 * i)}});
const start = () => ({id: 'j', places: [1, 2, 3, 4].map(place)}) as unknown as Job;
/** 番号ごとの写真の下の寸法と、申請書の改修の内容の寸法 */
const both = (j: Job) => {
  const nos = photoNumbers(j, S);
  const size = (s: string) => /L=\d+mm/.exec(s)?.[0];
  assert.deepEqual([...nos.values()], j.places.map((_, i) => i + 1), '番号が ①②③… の順でない');
  const photo = j.places.map((p) => size(photoNoteLines(p).join()));
  assert.deepEqual(shinseiWorks(j, S).map(size), photo);
  return photo;
};

test('2台で同時に、番号を動かす・箇所を消す → 同じ番号が2つにならない', () => {
  const base = start();
  const a = {...base, places: renumberPlace(base.places, 'p2', 3, S)};
  const b = removePlace(base, 'p2', S);
  assert.equal(both(mergeValue(base, a, b)).length, 4);
  assert.equal(both(mergeValue(base, b, a)).length, 4);
});

test('2台で同時に番号を入れ替える・寸法を直す → 番号の順のまま、寸法は箇所と一緒に', () => {
  const base = {...start(), places: start().places.map((p, i) => ({...p, photo: i + 1}))};
  const a = {...base, places: swapPhotoNumbers(base.places, 'p3', 'p4', S)};
  const b = {...base, places: swapPhotoNumbers(base.places, 'p1', 'p2', S).map((p) => (p.id === 'p4' ? {...p, dims: {l: '1800'}} : p))};
  assert.deepEqual(both(mergeValue(base, a, b)), ['L=200mm', 'L=100mm', 'L=1800mm', 'L=300mm']);
});

test('でたらめな操作を2台で同時にしても、番号・順番・寸法がそろう', () => {
  let seed = 7;
  const R = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  let made = 100;
  const op = (j: Job): Job => {
    const id = () => j.places[R(j.places.length)].id;
    const k = R(4);
    if (k === 0) return {...j, places: swapPhotoNumbers(j.places, id(), id(), S)};
    if (k === 1) return {...j, places: renumberPlace(j.places, id(), 1 + R(j.places.length), S)};
    if (k === 2) return {...j, places: [...j.places, place(++made)]};
    return j.places.length > 2 ? removePlace(j, id(), S) : j;
  };
  for (let i = 0; i < 1500; i++) {
    const base = op(op(start()));
    const m = mergeValue(base, op(op(base)), op(base));
    const nos = [...photoNumbers(m, S).values()];
    assert.ok(nos.every((n, x) => x === 0 || n > nos[x - 1]), JSON.stringify(nos));
  }
});

test('前からの同じ番号（③③）は、番号を選び直すと直る。取り込んだ番号の並びは、まとめても変えない', () => {
  const dup = [1, 2, 3, 3].map((photo, i) => ({...place(i + 1), photo}));
  assert.deepEqual([...photoNumbers({places: swapPhotoNumbers(dup, 'p1', 'p2', S)}, S).values()], [1, 2, 3, 4]);
  const base = {...start(), places: [5, 2, 9].map((photo, i) => ({...place(i + 1), photo}))} as Job;
  const m = mergeValue(base, {...base, customer: '見本 花子'}, {...base, places: base.places.map((p) => (p.id === 'p1' ? {...p, dims: {l: '900'}} : p))});
  assert.deepEqual(m.places.map((p) => p.photo), [5, 2, 9]);
});
