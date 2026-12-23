// 納品写真の右下の日付・撮影日・納品名（ユーザーの指示「住宅改修同様に日付の変更もできるようにする」「商品名もこちらで編集できるようにする」2026-12-18）
import assert from 'node:assert/strict';
import test from 'node:test';
import {defaultSettings} from '../../src/tokutei/defaults.ts';
import {cleanPhoto, deliveryLabel, exifDate, photoDate, photoDayOf, stampBox, stampLabel, todayStamp, validStamp, withPhotoDay} from '../../src/tokutei/deliveryPhotos.ts';
import {blankSale, copySale} from '../../src/tokutei/sales.ts';
import {cleanSales} from '../../src/tokutei/storage.ts';
import type {DeliveryPhoto, Sale} from '../../src/tokutei/types.ts';

/** Exif の入った JPEG の先頭（撮影日時 DateTimeOriginal を Exif の IFD に、tag0132 の日時を最初の IFD に） */
function jpeg({original = '', dateTime = '', big = false}: {original?: string; dateTime?: string; big?: boolean}): DataView {
  const tiff: number[] = [];
  const u16 = (n: number) => (big ? [n >> 8, n & 255] : [n & 255, n >> 8]);
  const u32 = (n: number) => (big ? [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255] : [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24]);
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0)).concat(0);
  // 最初の IFD（8 から）：Exif の IFD の場所と、tag0132（日時）
  const top = [[0x8769, 4, 1, 0], ...(dateTime ? [[0x0132, 2, 20, 0]] : [])];
  const topSize = 2 + top.length * 12 + 4;
  const sub = [...(original ? [[0x9003, 2, 20, 0]] : [])];
  const subAt = 8 + topSize;
  const subSize = 2 + sub.length * 12 + 4;
  let dataAt = subAt + subSize;
  const data: number[] = [];
  const place = (s: string) => {
    const at = dataAt + data.length;
    data.push(...ascii(s));
    return at;
  };
  top[0][3] = subAt;
  if (dateTime) top[1][3] = place(dateTime);
  if (original) sub[0][3] = place(original);
  tiff.push(...(big ? [0x4d, 0x4d] : [0x49, 0x49]), ...u16(42), ...u32(8));
  tiff.push(...u16(top.length), ...top.flatMap(([tag, type, count, value]) => [...u16(tag), ...u16(type), ...u32(count), ...u32(value)]), ...u32(0));
  tiff.push(...u16(sub.length), ...sub.flatMap(([tag, type, count, value]) => [...u16(tag), ...u16(type), ...u32(count), ...u32(value)]), ...u32(0));
  tiff.push(...data);
  const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const bytes = [0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xe1, (app1.length + 2) >> 8, (app1.length + 2) & 255, ...app1, 0xff, 0xda, 0, 2, 0xff, 0xd9];
  return new DataView(new Uint8Array(bytes).buffer);
}

test('撮影日：JPEG の Exif の撮影日時（DateTimeOriginal、なければ DateTime）。なければ空（住宅改修と同じ）', () => {
  assert.equal(exifDate(jpeg({original: '2026:10:05 09:30:00'})), '2026-10-05');
  assert.equal(exifDate(jpeg({original: '2026:10:05 09:30:00', big: true})), '2026-10-05');
  assert.equal(exifDate(jpeg({original: '2026:10:05 09:30:00', dateTime: '2026:10:20 12:00:00'})), '2026-10-05');
  assert.equal(exifDate(jpeg({dateTime: '2026:10:20 12:00:00'})), '2026-10-20');
  assert.equal(exifDate(jpeg({original: '0000:00:00 00:00:00'})), '');
  assert.equal(exifDate(jpeg({})), '');
  assert.equal(exifDate(new DataView(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer)), '');
  assert.equal(exifDate(new DataView(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 40]).buffer)), '');
});

test('日付の文字は「2026年12月18日」。ない日・形のちがう日付・色のちがいは使わない', () => {
  assert.equal(stampLabel('2026-12-18'), '2026年12月18日');
  assert.equal(stampLabel('2026-02-30'), '');
  assert.equal(stampLabel('2026/12/18'), '');
  assert.equal(todayStamp(new Date(2026, 0, 5)), '2026-01-05');
  assert.ok(validStamp({date: '2026-12-18', color: 'white'}));
  assert.ok(validStamp({date: '2026-12-18', color: 'red'}));
  assert.ok(!validStamp({date: '2026-12-18', color: 'blue'}));
  assert.ok(!validStamp({date: '', color: 'red'}));
  assert.ok(!validStamp(null));
  const p: DeliveryPhoto = {id: 'p', insurer: 'kanda', itemId: '', src: 'data:image/jpeg;base64,/9j/2Q==', width: 4, height: 3};
  // 使えない日付は外す（写真は残す）。使える日付は日付と色だけ残す
  assert.deepEqual(cleanPhoto({...p, stamp: {date: '2026-13-01', color: 'red'}}), p);
  assert.deepEqual(cleanPhoto({...p, stamp: {date: '2026-12-18', color: 'red', extra: 1} as never}), {...p, stamp: {date: '2026-12-18', color: 'red'}});
  assert.deepEqual(cleanPhoto(p), p);
  // 重ねていない写真の日付（taken）も、使える日だけ残す
  assert.deepEqual(cleanPhoto({...p, taken: '2026-09-17'}), {...p, taken: '2026-09-17'});
  assert.deepEqual(cleanPhoto({...p, taken: '2026-02-30'}), p);
});

test('写真用紙の撮影日：写真の日付と同じ。直すと写真の日付も同じ日に（ユーザーの指示「撮影日は、写真の日付と同じにする。変更もできるようにする」2026-12-23）', () => {
  const photo = (id: string, more: Partial<DeliveryPhoto> = {}): DeliveryPhoto => ({id, insurer: 'kanda', itemId: '', src: 'data:image/jpeg;base64,/9j/2Q==', width: 4, height: 3, ...more});
  const sale = (more: Partial<Sale>) => ({insurer: 'kanda', ...more}) as Sale;
  const white = (date: string) => ({date, color: 'white' as const});
  // 写真がなければ空。重ねた日付・写っている日付のどちらでも。日付の分からない写真は飛ばす
  assert.equal(photoDayOf(sale({})), '');
  assert.equal(photoDayOf(sale({deliveryPhotos: [photo('a', {stamp: white('2026-12-20')}), photo('b', {stamp: white('2026-12-23')})]})), '2026-12-20');
  assert.equal(photoDayOf(sale({deliveryPhotos: [photo('a'), photo('b', {taken: '2026-12-23'})]})), '2026-12-23');
  // ほかの保険者の用紙の写真は見ない。撮影日の欄のない用紙（みやこ町・広域連合）は空
  assert.equal(photoDayOf(sale({deliveryPhotos: [photo('a', {insurer: 'yukuhashi', stamp: white('2026-12-20')})]})), '');
  assert.equal(photoDayOf(sale({insurer: 'kouiki', photoDay: '2026-12-23', deliveryPhotos: [photo('a', {insurer: 'kouiki', stamp: white('2026-12-20')})]})), '');
  // 直す：写真の日付（重ねた日付・写っている日付）も同じ日に。色とほかの保険者の写真はそのまま
  const before = sale({deliveryPhotos: [photo('a', {stamp: {date: '2026-12-20', color: 'red'}}), photo('b', {taken: '2026-12-21'}), photo('c', {insurer: 'yukuhashi', stamp: white('2026-12-01')})]});
  const after = withPhotoDay(before, '2026-12-24');
  assert.equal(photoDayOf(after), '2026-12-24');
  assert.deepEqual(after.deliveryPhotos!.map(photoDate), ['2026-12-24', '2026-12-24', '2026-12-01']);
  assert.equal(after.deliveryPhotos![0].stamp!.color, 'red');
  assert.equal(after.deliveryPhotos![1].stamp, undefined);
  assert.deepEqual(before.deliveryPhotos!.map(photoDate), ['2026-12-20', '2026-12-21', '2026-12-01'], 'もとの案件は変えない');
  // そのあと写真の日付を直したら、撮影日も写真と同じ
  assert.equal(photoDayOf({...after, deliveryPhotos: [photo('a', {stamp: white('2026-12-25')})]}), '2026-12-25');
  // 空にする：写真の日付はそのままで撮影日だけ書かない。写真がなければ、次に入れる写真の日付に任せる
  const blank = withPhotoDay(after, '');
  assert.equal(photoDayOf(blank), '');
  assert.equal(photoDate(blank.deliveryPhotos![0]), '2026-12-24');
  assert.ok(!('photoDay' in withPhotoDay(sale({photoDay: '2026-12-01'}), '')));
  // 写真がなくても手で入れられる
  assert.equal(photoDayOf(withPhotoDay(sale({}), '2026-12-23')), '2026-12-23');
});

test('撮影日・写真の日付は保存して読み直しても残る（使えない日は外す）。複製・白紙に戻すでは引き継がない', () => {
  const p = {id: 'p', insurer: 'kanda', itemId: '', src: 'data:image/jpeg;base64,/9j/2Q==', width: 4, height: 3, taken: '2026-12-23'};
  const read = (more: object) => cleanSales([{id: 's1', insurer: 'kanda', deliveryPhotos: [p], ...more}])[0];
  assert.equal(read({photoDay: '2026-12-24'}).photoDay, '2026-12-24');
  assert.equal(read({photoDay: ''}).photoDay, '');
  assert.ok(!('photoDay' in read({photoDay: '2026-13-45'})));
  assert.ok(!('photoDay' in read({})));
  assert.equal(read({}).deliveryPhotos![0].taken, '2026-12-23');
  const s = read({photoDay: '2026-12-24'});
  assert.ok(!('photoDay' in copySale(s, [s])));
  assert.ok(!('photoDay' in blankSale(s, [s], defaultSettings())));
});

test('日付の置き場所：写真の右下（右と下に短い辺の 2.5% の余白）。字の高さは短い辺の 5%（6〜16pt）', () => {
  const text = stampLabel('2026-12-18');
  const photo = {x: 100, y: 50, w: 400, h: 300};
  const b = stampBox(photo, text);
  assert.equal(b.size, 11.5); // 300 × 5% ÷ 4/3 ＝ 11.25 → 0.5pt きざみ
  assert.ok(b.x > photo.x && b.y > photo.y, '写真の中');
  assert.ok(b.x + b.w <= photo.x + photo.w + 0.001 && b.y + b.h <= photo.y + photo.h + 0.001, '写真からはみ出さない');
  assert.ok(photo.x + photo.w - (b.x + b.w) < 0.001, '右にそろえる（字の右の余白は箱の中）');
  assert.ok(b.x > photo.x + photo.w / 2 && b.y > photo.y + photo.h * 0.8, '右下');
  assert.equal(stampBox({x: 0, y: 0, w: 3000, h: 2000}, text).size, 16);
  assert.equal(stampBox({x: 0, y: 0, w: 80, h: 60}, text).size, 6);
  const tiny = stampBox({x: 0, y: 0, w: 80, h: 60}, text);
  assert.ok(tiny.w <= 80 && tiny.h <= 60);
});

test('納品名：直した名前があればそれ（空白だけなら自動）。なければ商品名から型番・寸法・色を外した名前', () => {
  const base = {name: 'シャワーチェア 見本A SC-01 ブルー', code: 'SC-01'};
  assert.equal(deliveryLabel(base), 'シャワーチェア 見本A');
  assert.equal(deliveryLabel({...base, deliveryName: 'シャワーチェア'}), 'シャワーチェア');
  assert.equal(deliveryLabel({...base, deliveryName: '  '}), 'シャワーチェア 見本A');
});
