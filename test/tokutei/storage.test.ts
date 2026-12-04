import assert from 'node:assert/strict';
import test from 'node:test';
import {cleanProducts, cleanSales, cleanSettings, withPortalOfficeInfo} from '../../src/tokutei/storage.ts';
import {settingsForOffice} from '../../src/tokutei/defaults.ts';

// 保存したデータの読み込み（storage.ts）。値はすべて架空

test('この版の知らない項目（新しい版で足した項目）は読み直しても残す（前の版を開いたままのタブの保存で消えないように。2026-11-08）', () => {
  const [s] = cleanSales([{id: 's1', customer: '見本 花子', futureField: 1, items: [{id: 'i1', name: '見本の椅子', futureItem: 'x'}]}]);
  assert.equal((s as unknown as {futureField: number}).futureField, 1);
  assert.equal((s.items[0] as unknown as {futureItem: string}).futureItem, 'x');
  assert.equal(s.customer, '見本 花子'); // 知っている項目は今までどおり整える
  const [p] = cleanProducts([{id: 'p1', name: '見本', futureProduct: true}]);
  assert.equal((p as unknown as {futureProduct: boolean}).futureProduct, true);
});

test('ポータルの営業所で開いても、設定で直した電話・住所は戻らない（空の欄だけ登録の値。切り替えて戻っても残る。2026-12-03）', () => {
  const save = (x: ReturnType<typeof cleanSettings>) => cleanSettings(JSON.parse(JSON.stringify(x)));
  const base = settingsForOffice(cleanSettings(undefined), '行橋営業所');
  const edited = {...base, tel: '0930-00-0000', address: ''};
  const same = save(withPortalOfficeInfo(edited, '行橋営業所'));
  assert.equal(same.tel, '0930-00-0000');
  assert.equal(same.address, base.address);
  const other = save(withPortalOfficeInfo(same, '小倉営業所'));
  assert.equal(other.officeName, '小倉営業所');
  assert.equal(other.tel, settingsForOffice(same, '小倉営業所').tel);
  const back = save(withPortalOfficeInfo(other, '行橋営業所'));
  assert.equal(back.tel, '0930-00-0000');
});
