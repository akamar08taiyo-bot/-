// タブレットを逆さにしたときの平面図（madori/turn.ts・render.ts の turn。ユーザーの指示 2026-12-28）
import assert from 'node:assert/strict';
import test from 'node:test';
import {floorSvg, roomLabelBox} from '../../src/sasaoka/madori/render.ts';
import {isDown, seen, startUpright} from '../../src/sasaoka/madori/turn.ts';
import type {MItem} from '../../src/sasaoka/madori/model.ts';

test('初めに見た向きから 180° 回ったときだけ逆さ。横と縦のあいだ（90°）は起き直る', () => {
  let up = startUpright('a', 90);
  assert.equal(isDown(up, 90), false);
  assert.equal(isDown(up, 270), true);
  assert.equal(isDown(up, 0), false, '初めて見る縦は起きている');
  up = seen(up, 0);
  assert.equal(isDown(up, 180), true, '縦でも逆さ');
  assert.equal(isDown(up, 270), true, '縦をはさんでも、初めの横から見て逆さ');
  assert.equal(isDown(up, 90), false);
  assert.deepEqual(seen(up, 270), up, '起きている向きは初めのまま');
  assert.equal(isDown(startUpright('a', null), null), false, '向きの分からない端末は何もしない');
  assert.equal(isDown(startUpright('b', 270), 270), false, '逆さに持って開いたら、その向きで起きている');
});

const items: MItem[] = [
  {id: 'r', kind: 'room', type: '和室', x: 0, y: 0, w: 3640, h: 2730},
  {id: 'f0', kind: 'fix', type: '冷蔵庫', x: 100, y: 100, w: 700, h: 700},
  {id: 'f180', kind: 'fix', type: '冷蔵庫', x: 1100, y: 100, w: 700, h: 700, rot: 180},
  {id: 'd', kind: 'dim', x: 0, y: 3000, w: 1000, h: 0},
  {id: 'n', kind: 'num', x: 500, y: 900, w: 0, h: 0},
  {id: 't', kind: 'text', x: 4000, y: 500, w: 0, h: 0, label: '見本\nのメモ'},
  {id: 'rail', kind: 'rail', x: 0, y: 2000, w: 900, h: 0},
];
const opts = {module: 910 as const, showArea: true, showDims: false, nums: new Map([['n', 1]])};
/** 字のほか（床・壁・手すりなど） */
const rest = (s: string) => s.replace(/<text[^>]*>[^<]*<\/text>/g, '').replace(/<g transform="rotate\(180 [^"]*\)"><\/g>/g, '');

test('文字だけを読める向きに：床・壁・手すりは同じ、字は置いてある所で 180° 回す', () => {
  const a = floorSvg(items, opts);
  const b = floorSvg(items, {...opts, turn: true});
  assert.equal(rest(b), rest(a), '字のほかは変わらない');
  const text = (s: string) => [...s.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
  assert.deepEqual(text(b), text(a), '字の中身は同じ');
  assert.ok(!floorSvg(items, {...opts, turn: false}).includes('rotate(180 1'), 'turn なし（印刷・画像・Excel）は回さない');
  assert.equal(floorSvg(items, {...opts, turn: false}), a);
  // 部屋の名前は、名前と広さの囲みのまん中で一緒に回す（名前が上のまま）
  const box = roomLabelBox(items, 'r', 910, true)!;
  const m = b.match(/<g transform="rotate\(180 ([\d.]+) ([\d.]+)\)"><text[^>]*>和室<\/text><text[^>]*>6帖<\/text><\/g>/);
  assert.ok(m && Math.abs(Number(m[1]) - (box.x + box.w / 2)) < 0.1 && Math.abs(Number(m[2]) - (box.y + box.h / 2)) < 0.1, m?.[0]);
  // 逆さに置いた設備（180°）の字は、図を逆さに見せると起きているので、そのまま
  assert.equal((b.match(/rotate\(180 350 350\)"><text/g) ?? []).length, 1);
  // 2行の文字は、まとめて回す（上の行が上のまま）
  assert.match(b, /<g transform="rotate\(180 [^"]*\)"><text[^>]*>見本<\/text><text[^>]*>のメモ<\/text><\/g>/);
});
