// 平面図の編集の計算（画面の MadoriEditor.tsx から使う。テストできるように画面と分ける）。
// まどりっち・マイホームクラウドと同じ使い心地にするための「吸い付き」：部屋は方眼に、ドア・窓は近くの壁に、トイレ・浴槽などの設備は
// 背中を近くの壁に向けて壁ぎわに、手すりは壁ぞいに。長さはすべて mm

import {DOOR_TYPES, fixType, roomType, STAIR_TYPES, STEP_TYPES, WINDOW_TYPES} from './catalog.ts';
import {simplifyStroke} from '../photoMarks.ts';
import {bounds, isShapeLine, isSlanted, mid, normRot, NUM_SIZE, railBend, railPts, snapTo} from './model.ts';
import {isLineShapeType, shapeDef} from './shapes.ts';
import {bboxOf, edgeMoved, freeMoved, inPoly, isOrtho, movedPts, pointAdded, polyArea, polyEdges, scaledPts, shapeOf, snapPt, turnedPts, vertexMoved} from './poly.ts';
import type {MItem, MKind, Module, Rot} from './model.ts';

export type P = {x: number; y: number};
export type Box = {x: number; y: number; w: number; h: number};

/** 道具（左の一覧で選ぶ） */
export type Tool =
  | {t: 'select'}
  | {t: 'room'; type: string}
  | {t: 'door'; type: string}
  | {t: 'window'; type: string}
  | {t: 'fix'; type: string}
  | {t: 'stair'; type: string}
  // 手すり：straight＝横棒（いつもまっすぐ。ななめになぞればななめ。2026-12-14）、free＝自在棒（なぞって曲げる。ユーザーの指示「横棒、自在棒（線は真っ直ぐ）」2026-11-10）。
  // どちらもないもの（左の「横手すり」）は自在棒と同じ
  | {t: 'rail'; place?: string; len?: number; lshape?: boolean; straight?: boolean; free?: boolean}
  | {t: 'vrail'; place?: string}
  | {t: 'step'; type: string; place?: string; fill?: boolean} // fill＝塗りつぶしの四角（横四角）
  | {t: 'num'; place?: string}
  | {t: 'text'}
  | {t: 'line'; type: '壁' | '細線'}
  | {t: 'dim'}
  | {t: 'shape'; type: ShapeType};

/** 図形（Excel と同じ。上の段の「図形 ▼」の一覧。shapes.ts） */
export type ShapeType = string;
/** 図形の色（赤・青・黒・緑） */
export const SHAPE_COLORS: {name: string; hex: string}[] = [
  {name: '赤', hex: '#e01b24'},
  {name: '青', hex: '#1d4ed8'},
  {name: '黒', hex: '#111827'},
  {name: '緑', hex: '#15803d'},
];

/**
 * 丸（縦手すり）・横四角（塗りつぶしの踏み台）の塗りつぶしの色（ユーザーの指示「塗りつぶしの色も変更できるようにする」2026-12-02＝上の段の「丸」「横四角」に赤い枠）。
 * はじめは青（render.ts の VRAIL。写真の書き込みの丸と同じ）。茶は写真の書き込みのベースプレートの茶色と同じ
 */
export const FILL_COLORS: {name: string; hex: string}[] = [
  {name: '青', hex: '#0070c0'},
  {name: '赤', hex: '#e01b24'},
  {name: '黄', hex: '#ffd400'},
  {name: 'オレンジ', hex: '#ff9900'},
  {name: '緑', hex: '#15803d'},
  {name: '茶', hex: '#734a2b'},
  {name: '灰', hex: '#808080'},
  {name: '黒', hex: '#111827'},
];

/** ドラッグで大きさ・長さを決める道具（ほかは押した所に置く） */
export const DRAG_TOOLS: Tool['t'][] = ['room', 'stair', 'rail', 'vrail', 'step', 'line', 'dim', 'shape'];

/** 壁の中心線（部屋の四角の辺）。h＝横の壁（y が一定） */
export type Wall = {h: boolean; at: number; from: number; to: number};
const HALF_WALL = 30; // 壁の厚みの半分（render.ts の WALL_W 60 の半分）

export function walls(items: MItem[]): Wall[] {
  const out: Wall[] = [];
  for (const r of items) {
    if (r.kind !== 'room') continue;
    if (r.pts) {
      out.push(...polyEdges(r.pts)); // 多角形の部屋は辺ごとの壁
      continue;
    }
    out.push({h: true, at: r.y, from: r.x, to: r.x + r.w}, {h: true, at: r.y + r.h, from: r.x, to: r.x + r.w});
    out.push({h: false, at: r.x, from: r.y, to: r.y + r.h}, {h: false, at: r.x + r.w, from: r.y, to: r.y + r.h});
  }
  return out;
}

/** p にいちばん近い壁（max より遠ければ null）。d は壁の中心線までの距離、side は p が壁のどちら側か（+1＝下・右） */
export function nearestWall(ws: Wall[], p: P, max: number): {w: Wall; d: number; side: 1 | -1} | null {
  let best: {w: Wall; d: number; side: 1 | -1} | null = null;
  for (const w of ws) {
    const along = w.h ? p.x : p.y;
    const across = w.h ? p.y : p.x;
    if (along < w.from - 1 || along > w.to + 1) continue;
    const d = Math.abs(across - w.at);
    if (d <= max && (!best || d < best.d)) best = {w, d, side: across >= w.at ? 1 : -1};
  }
  return best;
}

/** 部屋の大きさ（種類の決まった大きさ。方眼のマス × module） */
export function roomSize(type: string, module: Module): {w: number; h: number} {
  const t = roomType(type);
  const [a, b] = t?.size ?? [2, 2];
  return {w: a * module, h: b * module};
}

/** 2つの点の四角（方眼にそろえる。押しただけなら種類の大きさ） */
function rectFrom(a: P, b: P, step: number, size: {w: number; h: number}, clickOnly: boolean): Box {
  if (clickOnly) return {x: snapTo(a.x - size.w / 2, step), y: snapTo(a.y - size.h / 2, step), w: size.w, h: size.h};
  const x0 = snapTo(Math.min(a.x, b.x), step);
  const y0 = snapTo(Math.min(a.y, b.y), step);
  const x1 = snapTo(Math.max(a.x, b.x), step);
  const y1 = snapTo(Math.max(a.y, b.y), step);
  return {x: x0, y: y0, w: Math.max(step, x1 - x0), h: Math.max(step, y1 - y0)};
}

/** 建具・窓を壁に置く：近くの壁の上、開口の端を方眼の半分の歩みにそろえる。開く向きは押した側 */
export function placeOpening(kind: 'door' | 'window', type: string, p: P, ws: Wall[], step: number, snap?: MoveSnap): MItem | null {
  const def = (kind === 'door' ? DOOR_TYPES : WINDOW_TYPES).find((d) => d.name === type) ?? (kind === 'door' ? DOOR_TYPES[0] : WINDOW_TYPES[0]);
  const near = nearestWall(ws, p, 600);
  if (!near) return null;
  const {w: wall, side} = near;
  const width = Math.min(def.w, wall.to - wall.from);
  const along = wall.h ? p.x : p.y;
  const s = step / 2;
  // 置くとき（snap なし）は半マスにそろえる。動かすときは、半マスの線・壁の端に近いときだけそろえ、ほかは 10mm 刻み（微調節。2026-11-12）
  const raw = along - width / 2;
  let start = snap ? snapNear(raw, [snapTo(raw, s), wall.from, wall.to - width], snap) : snapTo(raw, s);
  start = Math.max(wall.from, Math.min(wall.to - width, start));
  const c = start + width / 2;
  // rot 0：開く側 +1＝下（flip なし）。rot 90：開く側 +1＝左（render.ts は rotate(90) で +y が −x になる）なので、右へ開くときに flip
  return wall.h
    ? {id: mid(), kind, type: def.name, x: c, y: wall.at, w: width, h: 0, ...(side < 0 ? {flip: true} : {})}
    : {id: mid(), kind, type: def.name, x: wall.at, y: c, w: width, h: 0, rot: 90, ...(side > 0 ? {flip: true} : {})};
}

/**
 * 動かすときの吸い付き。tol＝吸い付く幅（mm。画面では 6px 分＝倍率で変わる）、free＝Alt を押している（吸い付かない）。
 * 前は部屋・階段が半マス（455mm）ごと、設備が壁から 140mm 以内で壁へ飛び、少しずつ動かせなかった
 * （ユーザーの指示「住設などもカクカク動くので、微調節をして動かせるようにする」2026-11-12）。
 * そろえたい所（方眼の線・ほかの部屋の辺・壁の面）の近くだけ吸い付き、ほかは 10mm 刻みで動く
 */
export type MoveSnap = {tol: number; free?: boolean};
const FINE = 10; // 吸い付かないときの刻み（mm）

/** v を、targets のうち tol 以内でいちばん近い所へ。なければ 10mm 刻み */
function snapNear(v: number, targets: number[], snap: MoveSnap): number {
  if (!snap.free) {
    let best: number | null = null;
    for (const t of targets) if (Math.abs(t - v) <= snap.tol && (best === null || Math.abs(t - v) < Math.abs(best - v))) best = t;
    if (best !== null) return best;
  }
  return snapTo(v, FINE);
}

/** 辺 lo・hi（左右か上下）を動かした量 d を、方眼の線・ほかの辺のうち tol 以内でいちばん近い所へそろえた量に。なければ 10mm 刻み */
function edgeShift(lo: number, hi: number, d: number, step: number, others: number[], snap: MoveSnap): number {
  if (!snap.free) {
    let best: number | null = null;
    for (const e of [lo + d, hi + d]) {
      for (const t of [snapTo(e, step), ...others]) {
        const dd = t - e;
        if (Math.abs(dd) <= snap.tol && (best === null || Math.abs(dd) < Math.abs(best))) best = dd;
      }
    }
    if (best !== null) return d + best;
  }
  return snapTo(lo + d, FINE) - lo;
}

/** 回したあとの外まわり（w・h が入れかわる） */
const turned = (w: number, h: number, rot: Rot | undefined) => (rot === 90 || rot === 270 ? {w: h, h: w} : {w, h});

/** 外まわりの四角（回したあと）から、部品の x・y（回す前の左上）を出す */
function fromBox(box: Box, w: number, h: number): P {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  return {x: cx - w / 2, y: cy - h / 2};
}

/** 四角の辺が壁の面（壁の中心線から厚みの半分）に近ければ、その面にそろえる（設備・段差の解消を動かすとき） */
export function magnet(box: Box, ws: Wall[], tol = 140): Box {
  let {x, y} = box;
  let dx = Infinity;
  let dy = Infinity;
  for (const w of ws) {
    const overlap = w.h ? box.x < w.to && box.x + box.w > w.from : box.y < w.to && box.y + box.h > w.from;
    if (!overlap) continue;
    const faces = [w.at + HALF_WALL, w.at - HALF_WALL];
    for (const f of faces) {
      if (w.h) {
        for (const [edge, nx] of [
          [box.y, f],
          [box.y + box.h, f - box.h],
        ] as const) {
          const d = Math.abs(edge - f);
          if (d <= tol && d < dy) {
            dy = d;
            y = nx;
          }
        }
      } else {
        for (const [edge, nx] of [
          [box.x, f],
          [box.x + box.w, f - box.w],
        ] as const) {
          const d = Math.abs(edge - f);
          if (d <= tol && d < dx) {
            dx = d;
            x = nx;
          }
        }
      }
    }
  }
  return {x, y, w: box.w, h: box.h};
}

/**
 * 設備・家具を置く：押した所のいちばん近い壁（900mm 以内）に背中（上の辺）を向けて、壁の面にぴったり付ける。
 * 壁が遠ければ向きはそのまま（rot 0）で、押した所をまん中に
 */
export function placeFixture(type: string, p: P, ws: Wall[]): MItem {
  const def = fixType(type);
  const w = def?.w ?? 600;
  const h = def?.h ?? 600;
  const near = nearestWall(ws, p, 900);
  let rot: Rot = 0;
  if (near) rot = near.w.h ? (near.side > 0 ? 0 : 180) : near.side > 0 ? 270 : 90;
  const t = turned(w, h, rot);
  const cx = snapTo(p.x, 5); // 5mm 刻み（910mm の部屋のまん中 455 に置けるように）
  const cy = snapTo(p.y, 5);
  let box: Box = {x: cx - t.w / 2, y: cy - t.h / 2, w: t.w, h: t.h};
  if (near) {
    const face = near.w.at + near.side * HALF_WALL;
    if (near.w.h) box = {...box, y: near.side > 0 ? face : face - t.h};
    else box = {...box, x: near.side > 0 ? face : face - t.w};
    box = magnet(box, ws, 200);
  }
  const at = fromBox(box, w, h);
  return {id: mid(), kind: 'fix', type: def?.name ?? type, x: Math.round(at.x), y: Math.round(at.y), w, h, ...(rot ? {rot} : {})};
}

/**
 * 住設の入る部屋（ユーザーの指示「便器を選択したらトイレの中にいれる。浴槽を選択したら、浴室の中に入れる」2026-11-12）。
 * 部屋の種類か名前にこの字があればその部屋（type＝種類がこれと同じ部屋も。K は DK・LDK に含まれるので「字がある」では探さない）。
 * fix＝同じ仲間（もう入っている部屋には入れない）。ベッドは寝室、キッチンは台所（K）にも（ユーザーの指示「寝室があるときに、ベッドボタンをおしたら、
 * 寝室の中にベッドが入るようにする。寝室があるときのみです。台所も同様です。台所があるときに、キッチン図をおしたら台所に入るようにする」2026-11-30）
 */
const FIX_HOME: {fix: string[]; room: string[]; type?: string[]}[] = [
  {fix: ['洋式便器', '和式便器'], room: ['トイレ']},
  {fix: ['浴槽', 'ユニットバス'], room: ['浴室']},
  {fix: ['ベッド', '介護ベッド'], room: ['寝室']},
  {fix: ['I型キッチン', '対面キッチン', 'アイランド型キッチン', 'L型キッチン', 'キッチン'], room: ['台所', 'キッチン'], type: ['K']},
];

/**
 * 部屋に自動で入れる便器・浴槽の大きさ（ユーザーの指示「トイレボタン浴槽ボタンを押すとこのサイズで入るが、このぐらいのサイズで自動的に入るようにする」2026-11-17。
 * 決まった大きさ（便器 400×700・浴槽 1500×750）だと、ドラッグで大きく描いた部屋では小さく見えた）。部屋の内のり（along＝背中を付ける壁の長さ・depth＝奥行）に合わせる：
 * 便器は幅が部屋の短い方の 6 割・奥行は幅の 1.45 倍（部屋の奥行の 56% まで）、浴槽は長さが壁の 86%・奥行は長さの半分（部屋の奥行の 45% まで）。
 * どちらも決まった大きさの 0.5〜2 倍（便器は 0.8〜1.8 倍）の間。ユニットバスなどほかの住設は決まった大きさのまま
 */
function fixSizeIn(type: string, along: number, depth: number, def: {w: number; h: number}): {w: number; h: number} {
  const r10 = (v: number) => Math.round(v / 10) * 10;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  if (type === '洋式便器' || type === '和式便器') {
    const w = clamp(Math.min(along, depth) * 0.6, def.w * 0.8, def.w * 1.8);
    const h = Math.min(w * (type === '洋式便器' ? 1.45 : def.h / def.w), Math.max(depth * 0.56, def.h * 0.8));
    return {w: r10(w), h: r10(h)};
  }
  if (type === '浴槽') {
    const w = clamp(along * 0.86, def.w * 0.5, def.w * 2);
    const h = Math.min(w * (def.h / def.w), Math.max(depth * 0.45, def.h * 0.5));
    return {w: r10(w), h: r10(h)};
  }
  return {w: def.w, h: def.h};
}

/**
 * 便器・浴槽・ベッド・キッチンを、その階のトイレ・浴室・寝室・台所の部屋の中に置く（まだ入っていない部屋のうち、いちばん初めに描いたもの）。
 * 背中（上の辺）を壁の面に付けてまん中に。どの壁に付けるかは、入る壁 → ドアのない壁 → 縦長の便器は短い壁・横長の浴槽は長い壁 →
 * ドアからいちばん遠い壁 の順で選ぶ。入る部屋がなければ null（今までどおり、押した所に置く）
 */
export function fixInRoom(type: string, items: MItem[]): {item: MItem; room: MItem} | null {
  const home = FIX_HOME.find((h) => h.fix.includes(type));
  const def = fixType(type);
  if (!home || !def) return null;
  const isHome = (r: MItem) => r.kind === 'room' && (home.room.some((n) => (r.type ?? '').includes(n) || (r.label ?? '').includes(n)) || (home.type ?? []).includes(r.type ?? ''));
  const inside = (r: MItem, it: MItem) => {
    const b = bounds(r);
    const c = bounds(it);
    const cx = c.x + c.w / 2;
    const cy = c.y + c.h / 2;
    return cx > b.x && cx < b.x + b.w && cy > b.y && cy < b.y + b.h;
  };
  const room = items.find((r) => isHome(r) && !items.some((o) => o.kind === 'fix' && home.fix.includes(o.type ?? '') && inside(r, o)));
  if (!room) return null;
  const b = bounds(room);
  const x0 = b.x + HALF_WALL;
  const y0 = b.y + HALF_WALL;
  const x1 = b.x + b.w - HALF_WALL;
  const y1 = b.y + b.h - HALF_WALL;
  const doors = items.filter((o) => o.kind === 'door').map((o) => ({x: o.x, y: o.y}));
  const near = 60; // ドアのまん中が壁の線からこの幅なら、その壁のドア
  const tall = def.h > def.w; // 縦長（便器）は短い壁・横長（浴槽）は長い壁に背中を付けるのが自然
  // 壁ごとに、その壁に背中を付けたときの大きさ（fixSizeIn）と置き場所
  const sides = [
    {rot: 0, along: x1 - x0, depth: y1 - y0, line: (q: P) => Math.abs(q.y - b.y) <= near && q.x >= b.x && q.x <= b.x + b.w, dist: (q: P) => Math.abs(q.y - b.y)},
    {rot: 90, along: y1 - y0, depth: x1 - x0, line: (q: P) => Math.abs(q.x - (b.x + b.w)) <= near && q.y >= b.y && q.y <= b.y + b.h, dist: (q: P) => Math.abs(q.x - (b.x + b.w))},
    {rot: 180, along: x1 - x0, depth: y1 - y0, line: (q: P) => Math.abs(q.y - (b.y + b.h)) <= near && q.x >= b.x && q.x <= b.x + b.w, dist: (q: P) => Math.abs(q.y - (b.y + b.h))},
    {rot: 270, along: y1 - y0, depth: x1 - x0, line: (q: P) => Math.abs(q.x - b.x) <= near && q.y >= b.y && q.y <= b.y + b.h, dist: (q: P) => Math.abs(q.x - b.x)},
  ].map((sd, i) => {
    const {w, h} = fixSizeIn(def.name, sd.along, sd.depth, def);
    const box =
      sd.rot === 0 ? {x: (x0 + x1) / 2 - w / 2, y: y0, w, h}
      : sd.rot === 90 ? {x: x1 - h, y: (y0 + y1) / 2 - w / 2, w: h, h: w}
      : sd.rot === 180 ? {x: (x0 + x1) / 2 - w / 2, y: y1 - h, w, h}
      : {x: x0, y: (y0 + y1) / 2 - w / 2, w: h, h: w};
    return {
      ...sd,
      i,
      w,
      h,
      box,
      fits: w <= sd.along + 1 && h <= sd.depth + 1,
      door: doors.some(sd.line),
      match: tall ? sd.along <= sd.depth : sd.along >= sd.depth,
      far: doors.length ? Math.min(...doors.map(sd.dist)) : 0,
    };
  });
  const best = [...sides].sort((a, c) => +c.fits - +a.fits || +a.door - +c.door || +c.match - +a.match || c.far - a.far || a.i - c.i)[0];
  if (!best.fits) return null;
  const at = fromBox(best.box, best.w, best.h);
  const item: MItem = {id: mid(), kind: 'fix', type: def.name, x: Math.round(at.x), y: Math.round(at.y), w: best.w, h: best.h, ...(best.rot ? {rot: best.rot} : {})};
  return {item, room};
}

/** 手すりの線：横か縦にそろえ、壁の近く（250mm 以内）なら壁の面から少し内側（壁ぞい）に。長さは 50mm 刻み */
export function railLine(a: P, b: P, ws: Wall[], clickOnly: boolean, defLen = 600): {x: number; y: number; w: number; h: number} {
  const horiz = clickOnly ? true : Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
  const near = nearestWall(
    ws.filter((w) => w.h === horiz),
    a,
    250,
  );
  const off = HALF_WALL + 50;
  let x = snapTo(a.x, 50);
  let y = snapTo(a.y, 50);
  if (near) {
    if (horiz) y = near.w.at + near.side * off;
    else x = near.w.at + near.side * off;
  }
  const raw = clickOnly ? defLen : horiz ? b.x - a.x : b.y - a.y;
  const len = Math.sign(raw || 1) * Math.max(100, snapTo(Math.abs(raw), 50));
  return horiz ? {x, y, w: len, h: 0} : {x, y, w: 0, h: len};
}

/** 縦手すり（点）：近くの壁（300mm 以内）の面のすぐ内側へ */
export function vrailPoint(p: P, ws: Wall[]): P {
  const near = nearestWall(ws, p, 300);
  const x = snapTo(p.x, 50);
  const y = snapTo(p.y, 50);
  if (!near) return {x, y};
  const at = near.w.at + near.side * (HALF_WALL + 70);
  return near.w.h ? {x, y: at} : {x: at, y};
}

/** 線・寸法線：横・縦・45° にそろえる。端は step にそろえる */
export function straight(a: P, b: P, step: number): {x: number; y: number; w: number; h: number} {
  const x = snapTo(a.x, step);
  const y = snapTo(a.y, step);
  let dx = snapTo(b.x, step) - x;
  let dy = snapTo(b.y, step) - y;
  const ang = Math.abs(Math.atan2(dy, dx) * (180 / Math.PI));
  const a45 = Math.min(ang, 180 - ang);
  if (a45 < 22.5) dy = 0;
  else if (a45 > 67.5) dx = 0;
  else {
    const m = Math.max(Math.abs(dx), Math.abs(dy));
    dx = Math.sign(dx) * m;
    dy = Math.sign(dy) * m;
  }
  return {x, y, w: dx, h: dy};
}

/**
 * 曲げた手すりの点を整える：同じ点・同じ向きにまっすぐ続く途中の点を除く。2点ならまっすぐの手すり（pts なし）、3点より多ければ pts。
 * x・y・w・h は1本目（始めの点から次の点まで）。L 字の len・turn は使わない（点で持つ）
 */
export function railFrom(it: MItem, pts: P[]): MItem {
  const out: P[] = [];
  for (const q of pts) {
    const last = out[out.length - 1];
    if (last && Math.hypot(q.x - last.x, q.y - last.y) < 1) continue;
    out.push({x: q.x, y: q.y});
  }
  for (let i = 1; i < out.length - 1; ) {
    const [a, b, c] = [out[i - 1], out[i], out[i + 1]];
    const l = Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(c.x - b.x, c.y - b.y);
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    const dot = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y);
    if (l && Math.abs(cross) / l < 0.01 && dot > 0) out.splice(i, 1);
    else i++;
  }
  if (out.length < 2) return it;
  const {pts: _p, len: _l, turn: _t, ...rest} = it;
  const [a, b] = out;
  return {...rest, x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y, ...(out.length >= 3 ? {pts: out} : {})};
}

/**
 * 手すり（横棒・自在棒）を横・縦にそろえる傾き（tan。10° ほど）。これより傾いていれば、ただの線と同じくなぞった向きのまま
 * （ユーザーの指示「この横棒や自在棒もただの線と同じように、斜めに線をひいたり、自由に長さの調整をおこなったりできるようにする」2026-12-14）
 */
const NEAR_AXIS = 0.18;

/**
 * なぞった道から、曲がり角のある手すり（ユーザーの指示「横棒とL字など、自由自在に曲げれる棒（線は真っ直ぐ）」2026-11-10）：
 * 道を間引いて曲がり角だけを残し（線はまっすぐ）、横・縦に近い区間は横・縦にそろえ（ほかはなぞった向きのまま）、点は 50mm にそろえる。
 * 横・縦の区間が壁の近く（250mm 以内）を通るときは壁ぞいに。はじめ・終わりの短いはね（指を離すときのゆれ）は除く。tol＝間引く幅（mm）
 */
export function railPolyline(path: P[], ws: Wall[], tol: number): P[] {
  const s = simplifyStroke(path, tol);
  const out: P[] = [];
  for (const q0 of s) {
    const last = out[out.length - 1];
    let q = {x: snapTo(q0.x, 50), y: snapTo(q0.y, 50)};
    if (last) {
      const dx = q.x - last.x;
      const dy = q.y - last.y;
      // 横・縦に近い区間（NEAR_AXIS まで）だけ横・縦にそろえ、ほかはなぞった向きのまま（ななめも自由。前は 45° にそろえていた）
      if (Math.abs(dy) <= Math.abs(dx) * NEAR_AXIS) q = {x: q.x, y: last.y};
      else if (Math.abs(dx) <= Math.abs(dy) * NEAR_AXIS) q = {x: last.x, y: q.y};
      if (q.x === last.x && q.y === last.y) continue;
    }
    out.push(q);
  }
  const short = Math.max(150, tol * 1.5);
  const segLen = (a: P, b: P) => Math.hypot(b.x - a.x, b.y - a.y);
  while (out.length > 2 && segLen(out[out.length - 2], out[out.length - 1]) < short) out.pop();
  while (out.length > 2 && segLen(out[0], out[1]) < short) out.shift();
  const off = HALF_WALL + 50;
  for (let i = 0; i < out.length - 1; i++) {
    const [a, b] = [out[i], out[i + 1]];
    const horiz = a.y === b.y;
    if (!horiz && a.x !== b.x) continue;
    const near = nearestWall(
      ws.filter((w) => w.h === horiz),
      {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2},
      250,
    );
    if (!near) continue;
    const at = near.w.at + near.side * off;
    if (horiz) a.y = b.y = at;
    else a.x = b.x = at;
  }
  return out;
}

/** 点が横・縦だけで曲がる L 字（3点）か */
const isOrthoL = (pts: P[]) => pts.length === 3 && pts.slice(1).every((q, i) => q.x === pts[i].x || q.y === pts[i].y);

/**
 * 道具で部品を作る（a＝押した所、b＝離した所。clickOnly＝ドラッグしなかった）。置けないとき（壁のない所のドア）は null
 */
/**
 * 一筆で描いた L 字の手すり（ユーザーの指示「こんな感じでL字にしたい場合がある。一筆でかけるようにする」2026-11-10）：
 * なぞった道（path）が、始めから横（縦）へ進んで角で曲がり、縦（横）へ進んでいれば L 字。両方とも 150mm 以上で、角のそばを通っているとき。
 * 1本目は壁ぞい（railLine）、2本目も角のそばの壁ぞいにそろえ、1本目の終わりをそこまで延ばす
 */
export function railStroke(a: P, b: P, path: P[], ws: Wall[]): {x: number; y: number; w: number; h: number; len?: number; turn?: 1 | -1} {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (path.length >= 3 && Math.abs(dx) >= 150 && Math.abs(dy) >= 150) {
    const near = (c: P) => Math.min(...path.map((q) => Math.hypot(q.x - c.x, q.y - c.y)));
    const cH = {x: b.x, y: a.y}; // 横から縦へ
    const cV = {x: a.x, y: b.y}; // 縦から横へ
    const dH = near(cH);
    const dV = near(cV);
    const horizFirst = dH <= dV;
    const corner = horizFirst ? cH : cV;
    if (Math.min(dH, dV) <= Math.min(Math.abs(dx), Math.abs(dy)) * 0.35) {
      const l1 = railLine(a, corner, ws, false);
      const l2 = railLine(corner, b, ws, false);
      if (horizFirst) {
        const w = snapTo(l2.x - l1.x, 50) || Math.sign(dx) * 100;
        const rest = b.y - l1.y;
        return {x: l1.x, y: l1.y, w, h: 0, len: Math.max(100, snapTo(Math.abs(rest), 50)), turn: rest >= 0 ? 1 : -1};
      }
      const h = snapTo(l2.y - l1.y, 50) || Math.sign(dy) * 100;
      const rest = b.x - l1.x;
      return {x: l1.x, y: l1.y, w: 0, h, len: Math.max(100, snapTo(Math.abs(rest), 50)), turn: rest >= 0 ? 1 : -1};
    }
  }
  return railLine(a, b, ws, false);
}

export function makeItem(tool: Tool, a: P, b: P, clickOnly: boolean, ctx: {items: MItem[]; module: Module; step: number; path?: P[]; tol?: number}): MItem | null {
  const ws = walls(ctx.items);
  switch (tool.t) {
    case 'room': {
      const r = rectFrom(a, b, ctx.step, roomSize(tool.type, ctx.module), clickOnly);
      return {id: mid(), kind: 'room', type: tool.type, ...r};
    }
    case 'stair': {
      const def = STAIR_TYPES.find((s) => s.name === tool.type) ?? STAIR_TYPES[0];
      const r = rectFrom(a, b, ctx.step, {w: def.size[0] * ctx.module, h: def.size[1] * ctx.module}, clickOnly);
      return {id: mid(), kind: 'stair', type: def.name, ...r};
    }
    case 'door':
    case 'window':
      return placeOpening(tool.t, tool.type, b, ws, ctx.step);
    case 'fix':
      return placeFixture(tool.type, b, ws);
    case 'rail': {
      // 横棒：なぞっても曲げない（まっすぐ。押しただけなら横に 600mm）。横・縦に近ければ壁ぞいの横・縦、ななめになぞればその向き・その長さのまま（直線と同じ）
      if (tool.straight && !clickOnly && Math.abs(b.y - a.y) > Math.abs(b.x - a.x) * NEAR_AXIS && Math.abs(b.x - a.x) > Math.abs(b.y - a.y) * NEAR_AXIS) {
        const w = snapTo(b.x - a.x, 10);
        const h = snapTo(b.y - a.y, 10);
        if (Math.hypot(w, h) >= 100) return {id: mid(), kind: 'rail', x: snapTo(a.x, 10), y: snapTo(a.y, 10), w, h, ...(tool.place ? {place: tool.place} : {})};
      }
      if (tool.straight) return {id: mid(), kind: 'rail', ...railLine(a, b, ws, clickOnly, tool.len ?? 600), ...(tool.place ? {place: tool.place} : {})};
      // なぞった道が2回より多く曲がっていれば（コ字・クランクなど）、曲がり角のある棒。ななめ（45°）の区間があるときも
      if (!clickOnly && ctx.path && ctx.path.length >= 3 && !tool.lshape) {
        const pts = railPolyline(ctx.path, ws, ctx.tol ?? 120);
        if (pts.length >= 4 || (pts.length === 3 && !isOrthoL(pts)) || (pts.length === 2 && pts[0].x !== pts[1].x && pts[0].y !== pts[1].y)) {
          return railFrom({id: mid(), kind: 'rail', x: 0, y: 0, w: 0, h: 0, ...(tool.place ? {place: tool.place} : {})}, pts);
        }
      }
      // なぞった道が角で曲がっていれば L 字（一筆）。「L型手すり」の道具は、まっすぐなぞっても下（右）へ 600mm 曲げる
      const l = !clickOnly && ctx.path ? railStroke(a, b, ctx.path, ws) : railLine(a, b, ws, clickOnly, tool.len ?? 600);
      return {id: mid(), kind: 'rail', ...l, ...(tool.place ? {place: tool.place} : {}), ...(tool.lshape && !('turn' in l && l.turn) ? {len: 600, turn: 1 as const} : {})};
    }
    case 'vrail': {
      // 丸（縦手すり）：なぞると、その大きさ・形（だ円）。押しただけなら決まった大きさで壁ぎわに
      if (!clickOnly) {
        const w = Math.max(40, snapTo(Math.abs(b.x - a.x), 10));
        const h = Math.max(40, snapTo(Math.abs(b.y - a.y), 10));
        return {id: mid(), kind: 'vrail', x: snapTo((a.x + b.x) / 2, 10), y: snapTo((a.y + b.y) / 2, 10), w, h, len: 800, ...(tool.place ? {place: tool.place} : {})};
      }
      const q = vrailPoint(b, ws);
      return {id: mid(), kind: 'vrail', x: q.x, y: q.y, w: 0, h: 0, len: 800, ...(tool.place ? {place: tool.place} : {})};
    }
    case 'step': {
      const def = STEP_TYPES.find((s) => s.name === tool.type) ?? STEP_TYPES[0];
      let r: Box;
      if (clickOnly) {
        r = magnet({x: snapTo(b.x - def.w / 2, 10), y: snapTo(b.y - def.h / 2, 10), w: def.w, h: def.h}, ws, 200);
      } else {
        const x0 = snapTo(Math.min(a.x, b.x), 50);
        const y0 = snapTo(Math.min(a.y, b.y), 50);
        r = {x: x0, y: y0, w: Math.max(100, snapTo(Math.abs(b.x - a.x), 50)), h: Math.max(100, snapTo(Math.abs(b.y - a.y), 50))};
      }
      return {id: mid(), kind: 'step', type: def.name, ...r, ...(tool.place ? {place: tool.place} : {}), ...(tool.fill ? {fill: true} : {})};
    }
    case 'num':
      return {id: mid(), kind: 'num', x: snapTo(b.x, 10), y: snapTo(b.y, 10), w: 0, h: 0, ...(tool.place ? {place: tool.place} : {})};
    case 'text':
      return {id: mid(), kind: 'text', x: snapTo(b.x, 10), y: snapTo(b.y, 10), w: 0, h: 0, label: '文字', size: 220};
    case 'line': {
      const l = straight(a, b, ctx.step / 2);
      if (!l.w && !l.h) return null;
      return {id: mid(), kind: 'line', ...l, ...(tool.type === '細線' ? {type: '細線'} : {})};
    }
    case 'shape': {
      // 直線・矢印はなぞった向きのまま（ななめも）、四角・丸はなぞった箱。押しただけなら決まった大きさ
      if (isLineShapeType(tool.type)) {
        const w = clickOnly ? 900 : snapTo(b.x - a.x, 10);
        const h = clickOnly ? 0 : snapTo(b.y - a.y, 10);
        if (!w && !h) return null;
        return {id: mid(), kind: 'shape', type: tool.type, x: snapTo(a.x, 10), y: snapTo(a.y, 10), w, h};
      }
      const r = clickOnly
        ? {x: snapTo(b.x - 450, 10), y: snapTo(b.y - 300, 10), w: 900, h: 600}
        : {x: snapTo(Math.min(a.x, b.x), 10), y: snapTo(Math.min(a.y, b.y), 10), w: Math.max(100, snapTo(Math.abs(b.x - a.x), 10)), h: Math.max(100, snapTo(Math.abs(b.y - a.y), 10))};
      return {id: mid(), kind: 'shape', type: tool.type, ...r};
    }
    case 'dim': {
      const l = straight(a, b, 10);
      if (!l.w && !l.h) return null;
      return {id: mid(), kind: 'dim', ...l};
    }
    default:
      return null;
  }
}

/** 文字の部品の外まわり（字の幅の見積もり。render.ts と同じ全角 1・半角 0.6） */
export function textBox(it: MItem): Box {
  const size = it.size ?? 220;
  const lines = (it.label || '').split('\n');
  const width = Math.max(...lines.map((l) => [...l].reduce((a, c) => a + (c.charCodeAt(0) < 0x2000 ? 0.6 : 1), 0))) * size;
  return {x: it.x, y: it.y, w: Math.max(size, width), h: size * lines.length * 1.1};
}

const segDist = (p: P, a: P, b: P) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};

const inBox = (p: P, b: Box, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;

/** p がその部品の上か（部屋のほか。tol は線をつかめる幅 mm） */
export function hitsItem(it: MItem, p: P, tol: number): boolean {
  if (it.kind === 'text') return inBox(p, textBox(it), tol / 2);
  if (it.kind === 'num') return Math.hypot(p.x - it.x, p.y - it.y) <= Math.max((it.size ?? NUM_SIZE) * 0.55, tol * 1.4);
  if (it.kind === 'vrail') return Math.hypot(p.x - it.x, p.y - it.y) <= Math.max(160, tol, Math.max(it.w, it.h) / 2 + tol / 2);
  if (it.kind === 'rail') {
    const pts = railPts(it);
    return pts.slice(1).some((q, i) => segDist(p, pts[i], q) <= Math.max(tol, 60));
  }
  if (it.kind === 'line' || it.kind === 'dim' || isShapeLine(it)) return segDist(p, it, {x: it.x + it.w, y: it.y + it.h}) <= Math.max(tol, it.kind === 'line' ? 40 : 60);
  if (it.kind === 'room') return it.pts ? inPoly(p, it.pts) : inBox(p, it);
  if (it.kind === 'shape' && it.pts && it.pts.length >= 3) {
    const pts = it.pts;
    return inPoly(p, pts) || pts.some((a, i) => segDist(p, a, pts[(i + 1) % pts.length]) <= Math.max(tol, 60));
  }
  return inBox(p, bounds(it), it.kind === 'door' || it.kind === 'window' ? 0 : tol / 3);
}

/** 押した所の部品（上に描いてあるものを先に。部屋は中にいちばん小さい部屋）。tol は線をつかめる幅（mm） */
export function hitTest(items: MItem[], p: P, tol: number): MItem | null {
  const order: MItem['kind'][][] = [['text', 'num'], ['shape'], ['rail', 'vrail'], ['door', 'window'], ['step'], ['fix', 'stair'], ['line', 'dim']];
  for (const kinds of order) {
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (kinds.includes(it.kind) && hitsItem(it, p, tol)) return it;
    }
  }
  let room: MItem | null = null;
  const areaOf = (r: MItem) => (r.pts ? polyArea(r.pts) : r.w * r.h);
  for (const it of items) {
    if (it.kind !== 'room' || !(it.pts ? inPoly(p, it.pts) : inBox(p, it))) continue;
    if (!room || areaOf(it) < areaOf(room)) room = it;
  }
  return room;
}

/** つまみ（大きさを変える所）。四角の部品は四隅と四辺、線の部品は両端、多角形の部屋は頂点（v0…）と辺のまん中（e0…） */
export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'p0' | 'p1' | `v${number}` | `e${number}`;
/** 頂点・角のつまみ（■。塗る）か、辺のつまみ（□） */
export const isCornerHandle = (h: Handle) => h.startsWith('v') || h === 'nw' || h === 'ne' || h === 'se' || h === 'sw' || h === 'p0' || h === 'p1';

/** 頂点の編集ができる部品（部屋・箱の図形。ユーザーの指示「頂点で編集できるようにもする」2026-11-10） */
export const canVertexEdit = (it: MItem | null | undefined): it is MItem => !!it && (it.kind === 'room' || (it.kind === 'shape' && !isShapeLine(it) && !shapeDef(it.type)?.open));

/**
 * vertex＝頂点の編集のあいだ：頂点（■。動かす・ダブルタップで消す）と辺のまん中（□。つまむと頂点が増える）。ほかの頂点は動かない。
 * 頂点の編集でななめにした形（部屋・図形）は、ふだんは囲む四角の四隅・四辺（のびちぢみ）
 */
export function handlesOf(it: MItem, vertex = false): {h: Handle; x: number; y: number}[] {
  if (vertex && (it.kind === 'room' || it.kind === 'shape') && it.pts && it.pts.length >= 3) {
    const pts = it.pts;
    return [
      ...pts.map((p, i) => ({h: `v${i}` as Handle, x: p.x, y: p.y})),
      ...pts.map((p, i) => {
        const q = pts[(i + 1) % pts.length];
        return {h: `e${i}` as Handle, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2};
      }),
    ];
  }
  if (it.kind === 'room' && it.pts && isOrtho(it.pts)) {
    const pts = it.pts;
    return [
      ...pts.map((p, i) => ({h: `v${i}` as Handle, x: p.x, y: p.y})),
      ...pts.map((p, i) => {
        const q = pts[(i + 1) % pts.length];
        return {h: `e${i}` as Handle, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2};
      }),
    ];
  }
  // 手すり：曲がり角のある棒は点ごと（■）、まっすぐの棒は両端。どちらも区間のまん中（□）をつまむと、そこで曲がる（新しい角）
  if (it.kind === 'rail' && (it.pts || railBend(it))) {
    const pts = railPts(it);
    return [
      ...pts.map((q, i) => ({h: `v${i}` as Handle, x: q.x, y: q.y})),
      ...pts.slice(1).map((q, i) => ({h: `e${i}` as Handle, x: (pts[i].x + q.x) / 2, y: (pts[i].y + q.y) / 2})),
    ];
  }
  if (it.kind === 'rail' || it.kind === 'line' || it.kind === 'dim' || isShapeLine(it)) {
    return [
      {h: 'p0', x: it.x, y: it.y},
      {h: 'p1', x: it.x + it.w, y: it.y + it.h},
      ...(it.kind === 'rail' ? [{h: 'e0' as Handle, x: it.x + it.w / 2, y: it.y + it.h / 2}] : []),
    ];
  }
  if (it.kind === 'room' || it.kind === 'stair' || it.kind === 'step' || it.kind === 'fix' || it.kind === 'shape' || it.kind === 'vrail') {
    const b = bounds(it);
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    return [
      {h: 'nw', x: b.x, y: b.y},
      {h: 'n', x: cx, y: b.y},
      {h: 'ne', x: b.x + b.w, y: b.y},
      {h: 'e', x: b.x + b.w, y: cy},
      {h: 'se', x: b.x + b.w, y: b.y + b.h},
      {h: 's', x: cx, y: b.y + b.h},
      {h: 'sw', x: b.x, y: b.y + b.h},
      {h: 'w', x: b.x, y: cy},
    ];
  }
  return [];
}

/**
 * 部屋・階段のつまみの辺の位置。snap があるとき（画面でドラッグ）は、方眼の線（step）・ほかの部屋の辺（others）の tol 以内だけ吸い付き、ほかは 10mm 刻み
 * （動かすときと同じ。ユーザーの答え「（部屋の大きさのつまみは）より細かく」2026-11-12。前は半マス＝455mm ずつ大きく・小さくなった）。
 * snap がなければ今までどおり step にそろえる
 */
function edgeAt(v: number, step: number, others: number[], snap?: MoveSnap): number {
  if (!snap) return snapTo(v, step);
  return snapNear(v, [snapTo(v, step), ...others], snap);
}
/** つまみで小さくするときの部屋・階段の最小の幅（mm。細かく動かせるようにしたので半マスより小さくできる） */
const MIN_ROOM = 100;

/**
 * つまみを動かした部品（部屋は step、ほかは 10mm にそろえる）。
 * snap・items は画面でドラッグしたときに渡す：部屋・階段も 10mm 刻みで、方眼の線・ほかの部屋の辺の近くだけ吸い付く
 */
export function resized(it: MItem, h: Handle, p: P, step: number, vertex = false, snap?: MoveSnap, items: MItem[] = []): MItem {
  const roomEdges = (axis: 'x' | 'y') =>
    items.filter((o) => o.id !== it.id && (o.kind === 'room' || o.kind === 'stair')).map(bounds).flatMap((o) => (axis === 'x' ? [o.x, o.x + o.w] : [o.y, o.y + o.h]));
  // 頂点の編集：頂点だけを動かす・辺のまん中をつまむと頂点を足す（10mm にそろえる）
  if (vertex && it.pts && it.pts.length >= 3 && /^[ve]\d+$/.test(h)) {
    const i = Number(h.slice(1));
    const q = {x: snapTo(p.x, 10), y: snapTo(p.y, 10)};
    const pts = h[0] === 'v' ? freeMoved(it.pts, i, q) : pointAdded(it.pts, i, q);
    return {...it, ...bboxOf(pts), pts};
  }
  // 頂点で作った形（ななめの辺のある部屋・頂点の編集にした図形）の四隅・四辺：囲む四角ごとのびちぢみ
  if ((it.kind === 'room' || it.kind === 'shape') && it.pts && it.pts.length >= 3 && (it.kind === 'shape' || !isOrtho(it.pts)) && !/^[ve]\d+$/.test(h)) {
    const b = bboxOf(it.pts);
    let x0 = b.x;
    let y0 = b.y;
    let x1 = b.x + b.w;
    let y1 = b.y + b.h;
    if (h.includes('w')) x0 = Math.min(snapTo(p.x, 10), x1 - 50);
    if (h.includes('e')) x1 = Math.max(snapTo(p.x, 10), x0 + 50);
    if (h.includes('n')) y0 = Math.min(snapTo(p.y, 10), y1 - 50);
    if (h.includes('s')) y1 = Math.max(snapTo(p.y, 10), y0 + 50);
    const pts = scaledPts(it.pts, b, {x: x0, y: y0, w: x1 - x0, h: y1 - y0});
    return {...it, ...bboxOf(pts), pts};
  }
  // 多角形の部屋：頂点（となりの頂点も横・縦のまま）・辺（直角に動かす）。小さくなりすぎた辺・一直線の頂点はまとめる
  if (it.kind === 'room' && it.pts && (h.startsWith('v') || h.startsWith('e')) && !['e', 'w', 'n', 's', 'ne', 'nw', 'se', 'sw'].includes(h)) {
    const i = Number(h.slice(1));
    const q = snap ? {x: edgeAt(p.x, step, roomEdges('x'), snap), y: edgeAt(p.y, step, roomEdges('y'), snap)} : snapPt(p, step);
    const next = h.startsWith('v') ? vertexMoved(it.pts, i, q) : edgeMoved(it.pts, i, q);
    const s = shapeOf(next);
    const min = snap ? MIN_ROOM : step;
    if (s.w < min || s.h < min) return it;
    const {pts: _old, ...rest} = it;
    return {...rest, ...s};
  }
  // 手すりの点（■）を動かす・区間のまん中（□）をつまんで曲げる。となりの点と横・縦に近ければ（8° まで）そろえる
  if (it.kind === 'rail' && /^[ve]\d+$/.test(h)) {
    const pts = railPts(it).map((q) => ({...q}));
    const i = Number(h.slice(1));
    const q = {x: snapTo(p.x, 50), y: snapTo(p.y, 50)};
    const k = h[0] === 'e' ? i + 1 : i;
    if (h[0] === 'e') pts.splice(k, 0, q);
    else if (pts[k]) pts[k] = q;
    else return it;
    for (const nb of [pts[k - 1], pts[k + 1]]) {
      if (!nb) continue;
      if (Math.abs(q.y - nb.y) <= Math.abs(q.x - nb.x) * 0.14) q.y = nb.y;
      else if (Math.abs(q.x - nb.x) <= Math.abs(q.y - nb.y) * 0.14) q.x = nb.x;
    }
    return railFrom(it, pts);
  }
  if (h === 'p0' || h === 'p1') {
    const end = {x: it.x + it.w, y: it.y + it.h};
    const s = it.kind === 'line' ? step / 2 : 10; // 手すりも 10mm きざみ（長さを自由に。前は 50mm）
    const q = {x: snapTo(p.x, s), y: snapTo(p.y, s)};
    const fixed = h === 'p0' ? end : {x: it.x, y: it.y};
    // 寸法線は横・縦のまま（ななめにしない）。手すりは横・縦に近ければそろえ、ほかはつまんだ所まで（ななめも。2026-12-14）
    let moved = q;
    if (it.kind === 'rail') {
      if (Math.abs(q.y - fixed.y) <= Math.abs(q.x - fixed.x) * NEAR_AXIS) moved = {x: q.x, y: fixed.y};
      else if (Math.abs(q.x - fixed.x) <= Math.abs(q.y - fixed.y) * NEAR_AXIS) moved = {x: fixed.x, y: q.y};
    } else if (it.kind !== 'line' && it.kind !== 'shape') moved = Math.abs(q.x - fixed.x) >= Math.abs(q.y - fixed.y) ? {x: q.x, y: fixed.y} : {x: fixed.x, y: q.y};
    return h === 'p0' ? {...it, x: moved.x, y: moved.y, w: fixed.x - moved.x, h: fixed.y - moved.y} : {...it, w: moved.x - it.x, h: moved.y - it.y};
  }
  const roomLike = it.kind === 'room' || it.kind === 'stair';
  const s = roomLike ? step : 10;
  const b = bounds(it);
  let x0 = b.x;
  let y0 = b.y;
  let x1 = b.x + b.w;
  let y1 = b.y + b.h;
  if (roomLike && snap) {
    // 部屋・階段を画面でドラッグ：10mm 刻み・方眼の線とほかの部屋の辺の近くだけ吸い付く（最小 100mm）
    if (h.includes('w')) x0 = Math.min(edgeAt(p.x, step, roomEdges('x'), snap), x1 - MIN_ROOM);
    if (h.includes('e')) x1 = Math.max(edgeAt(p.x, step, roomEdges('x'), snap), x0 + MIN_ROOM);
    if (h.includes('n')) y0 = Math.min(edgeAt(p.y, step, roomEdges('y'), snap), y1 - MIN_ROOM);
    if (h.includes('s')) y1 = Math.max(edgeAt(p.y, step, roomEdges('y'), snap), y0 + MIN_ROOM);
  } else {
    if (h.includes('w')) x0 = Math.min(snapTo(p.x, s), x1 - s);
    if (h.includes('e')) x1 = Math.max(snapTo(p.x, s), x0 + s);
    if (h.includes('n')) y0 = Math.min(snapTo(p.y, s), y1 - s);
    if (h.includes('s')) y1 = Math.max(snapTo(p.y, s), y0 + s);
  }
  const box = {x: x0, y: y0, w: x1 - x0, h: y1 - y0};
  // 丸（縦手すり）は x・y がまん中。大きさ・形（だ円）を変える
  if (it.kind === 'vrail') return {...it, x: box.x + box.w / 2, y: box.y + box.h / 2, w: Math.max(40, box.w), h: Math.max(40, box.h)};
  if (isSlanted(it.rot)) {
    // ななめの部品：外まわり（W・H）が新しい四角になるような幅・奥行を出す（W＝w|cos|＋h|sin|、H＝w|sin|＋h|cos|）。
    // 45° の近くは解けないので、幅・奥行を同じ割合で大きく・小さく
    const t = ((it.rot ?? 0) * Math.PI) / 180;
    const c = Math.abs(Math.cos(t));
    const sn = Math.abs(Math.sin(t));
    const det = c * c - sn * sn;
    let w: number;
    let hh: number;
    if (Math.abs(det) > 0.2) {
      w = (box.w * c - box.h * sn) / det;
      hh = (box.h * c - box.w * sn) / det;
    } else {
      const b0 = bounds(it);
      const k = (box.w / b0.w + box.h / b0.h) / 2;
      w = it.w * k;
      hh = it.h * k;
    }
    w = Math.max(50, Math.round(w));
    hh = Math.max(50, Math.round(hh));
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    return {...it, x: Math.round(cx - w / 2), y: Math.round(cy - hh / 2), w, h: hh};
  }
  const vert = it.rot === 90 || it.rot === 270;
  const w = vert ? box.h : box.w;
  const hh = vert ? box.w : box.h;
  const at = fromBox(box, w, hh);
  return {...it, x: at.x, y: at.y, w, h: hh};
}

/** 自由に回せる部品（住設・家具・段差の解消・横四角・階段）。ほかは ↻ を押すと 90° ずつ */
export const canSpin = (it: MItem) => it.kind === 'fix' || it.kind === 'step' || it.kind === 'stair';

/**
 * ↻ のつまみをドラッグして回す：押した所 a から今の所 p まで、まん中 c のまわりに回った角度だけ回す（右回り）。
 * 0・90・180・270° の近く（4° 以内）は吸い付き、Shift は 15° ずつ、Alt は吸い付かない（1° ずつ）
 */
export function spunTo(it: MItem, c: P, a: P, p: P, opt: {shift?: boolean; free?: boolean} = {}): MItem {
  const ang = (q: P) => (Math.atan2(q.x - c.x, -(q.y - c.y)) * 180) / Math.PI;
  let deg = (it.rot ?? 0) + ang(p) - ang(a);
  if (opt.shift) deg = Math.round(deg / 15) * 15;
  else if (!opt.free) {
    const right = Math.round(deg / 90) * 90;
    deg = Math.abs(deg - right) <= 4 ? right : Math.round(deg);
  } else deg = Math.round(deg);
  const rot = normRot(deg);
  const {rot: _old, ...rest} = it;
  return rot ? {...rest, rot} : rest;
}

/**
 * 部品を動かす（d＝動かした量）。部屋・階段は方眼の線・ほかの部屋の辺に、ドア・窓は近くの壁に、設備・段差の解消は壁の面に吸い付く。
 * snap を渡さないとき（テストなど）は前と同じ強さ（部屋は半マスに必ずそろう・設備は壁から 140mm）。画面は snap（6px 分）を渡す
 */
export function moved(it: MItem, d: P, items: MItem[], step: number, snap?: MoveSnap): MItem {
  const others = items.filter((o) => o.id !== it.id);
  const ws = walls(others);
  if (it.kind === 'room' || it.kind === 'stair') {
    const sn = snap ?? {tol: step / 2};
    const b = bounds(it);
    const edges = others.filter((o) => o.kind === 'room' || o.kind === 'stair').map(bounds);
    const dx = edgeShift(b.x, b.x + b.w, d.x, step, edges.flatMap((o) => [o.x, o.x + o.w]), sn);
    const dy = edgeShift(b.y, b.y + b.h, d.y, step, edges.flatMap((o) => [o.y, o.y + o.h]), sn);
    return {...it, x: it.x + dx, y: it.y + dy, ...(it.pts ? {pts: movedPts(it.pts, dx, dy)} : {})};
  }
  if (it.kind === 'door' || it.kind === 'window') {
    const next = placeOpening(it.kind, it.type ?? '', {x: it.x + d.x, y: it.y + d.y}, ws, step, snap);
    if (!next) return it;
    return {...it, x: next.x, y: next.y, rot: next.rot, w: it.w, ...(next.rot === it.rot ? {} : {flip: next.flip})};
  }
  if (it.kind === 'fix' || it.kind === 'step') {
    const b = bounds(it);
    const box0 = {x: snapTo(b.x + d.x, FINE), y: snapTo(b.y + d.y, FINE), w: b.w, h: b.h};
    const box = snap?.free ? box0 : magnet(box0, ws, snap ? Math.min(140, snap.tol) : 140);
    const at = fromBox(box, it.w, it.h);
    return {...it, x: Math.round(at.x), y: Math.round(at.y)};
  }
  if (it.kind === 'rail') {
    const x = snapTo(it.x + d.x, 10);
    const y = snapTo(it.y + d.y, 10);
    return {...it, x, y, ...(it.pts ? {pts: movedPts(it.pts, x - it.x, y - it.y)} : {})};
  }
  if (it.kind === 'line') {
    const sn = snap ?? {tol: step / 4};
    return {...it, x: it.x + edgeShift(it.x, it.x + it.w, d.x, step / 2, [], sn), y: it.y + edgeShift(it.y, it.y + it.h, d.y, step / 2, [], sn)};
  }
  const x = snapTo(it.x + d.x, 10);
  const y = snapTo(it.y + d.y, 10);
  return {...it, x, y, ...(it.pts ? {pts: movedPts(it.pts, x - it.x, y - it.y)} : {})}; // 頂点の編集にした図形は頂点も一緒に
}

/**
 * 矢印キー・右の「微調整」のボタンで少しずつ動かす（吸い付かない）。頂点のある部屋・図形・手すりは頂点も一緒に。
 * ドア・窓は壁から外れないように、壁にそってだけ動かす（縦の壁＝rot 90 は上下、横の壁は左右）
 */
export function nudged(it: MItem, dx: number, dy: number): MItem {
  if (it.kind === 'door' || it.kind === 'window') {
    if (it.rot === 90 || it.rot === 270) dx = 0;
    else dy = 0;
  }
  if (!dx && !dy) return it;
  return {...it, x: it.x + dx, y: it.y + dy, ...(it.pts ? {pts: movedPts(it.pts, dx, dy)} : {})};
}

/** 90°回す：部屋は縦横を入れかえ（まん中のまま）、設備・階段・段差の解消は右回り、線の部品はまん中で、ドア・窓は開く向きを回す */
export function turnedItem(it: MItem, step: number): MItem {
  // 部屋の名前を動かしてあれば、ずらす向きも一緒に右回り（turnedPts と同じ向き：(x, y) → (−y, x)）
  const label = it.kind === 'room' && (it.labelDx || it.labelDy) ? {labelDx: -(it.labelDy ?? 0) || undefined, labelDy: it.labelDx || undefined} : {};
  if (it.kind === 'room' && it.pts) return {...it, ...shapeOf(turnedPts(it.pts, step)), ...label};
  if (it.kind === 'room') {
    const cx = it.x + it.w / 2;
    const cy = it.y + it.h / 2;
    return {...it, x: snapTo(cx - it.h / 2, step), y: snapTo(cy - it.w / 2, step), w: it.h, h: it.w, ...label};
  }
  if (it.kind === 'rail' && it.pts) return railFrom(it, turnedPts(it.pts, 10));
  if (it.kind === 'shape' && it.pts) {
    const pts = turnedPts(it.pts, 10);
    return {...it, ...bboxOf(pts), pts};
  }
  if (it.kind === 'rail' || it.kind === 'line' || it.kind === 'dim' || isShapeLine(it)) {
    const cx = it.x + it.w / 2;
    const cy = it.y + it.h / 2;
    // L 字の2本目も一緒に 90°（横の1本目の下向き＝turn 1 は、縦になると左向き＝−1）
    const turn = it.turn ? (it.h === 0 ? (-it.turn as 1 | -1) : it.turn) : undefined;
    return {...it, x: Math.round(cx + it.h / 2), y: Math.round(cy - it.w / 2), w: -it.h, h: it.w, ...(turn ? {turn} : {})};
  }
  if (it.kind === 'door' || it.kind === 'window') {
    // 開く側と吊り元を順に回す（右開き→左開き…）
    if (!it.flip && !it.hinge) return {...it, hinge: true};
    if (!it.flip && it.hinge) return {...it, flip: true};
    if (it.flip && it.hinge) return {...it, hinge: false};
    return {...it, flip: false};
  }
  // ななめのときも 90° ずつ（45° → 135°）
  return {...it, rot: normRot((it.rot ?? 0) + 90)};
}

/** 部品を写す（Ctrl+C・Ctrl+V・複製。方眼の1歩ずらす） */
export function copied(it: MItem, step: number): MItem {
  const {place: _place, n: _n, ...rest} = it; // 申請書の箇所・番号は写さない（同じ番号が2つにならないように）
  return {...rest, id: mid(), x: it.x + step, y: it.y + step, ...(it.pts ? {pts: movedPts(it.pts, step, step)} : {})};
}

/** 延べ床の広さ（屋外・吹抜・バルコニー・テラス・ポーチ・車庫を除いた部屋の合計 ㎡）。ほかの部屋の中に描いた部屋（洋室の中の収納など）は二重に数えない */
export function floorArea(items: MItem[]): number {
  // 床面積に入れない外の所（道路・駐車場・ベランダも。2026-11-11）
  const skip = new Set(['屋外', '吹抜', 'バルコニー', 'ベランダ', 'テラス', 'ポーチ', '車庫', '駐車場', '道路', '玄関アプローチ']);
  const rooms = items.filter((it) => it.kind === 'room' && !skip.has(it.type ?? ''));
  // 中に入っている部屋（大きい部屋の中に描いた収納など）は数えない
  const inside = (a: MItem, b: MItem) => a !== b && a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
  const top = rooms.filter((a) => !rooms.some((b) => inside(a, b)));
  return Math.round(top.reduce((s, r) => s + (r.pts ? polyArea(r.pts) : Math.abs(r.w) * Math.abs(r.h)) / 1e6, 0) * 100) / 100;
}

/** ぐしゃぐしゃに書いて消せる部品（線・図形・寸法線・手すり・番号・文字・段差の解消。部屋・建具・窓・設備・階段は消さない） */
export const ERASABLE: MKind[] = ['line', 'dim', 'shape', 'rail', 'vrail', 'num', 'text', 'step'];

/**
 * ぐしゃぐしゃの道（mm）が上を通った部品（ユーザーの指示「グジャグジャってすると線や図形は消せる」2026-11-10。写真の書き込みのペンと同じしぐさ）。
 * 速く書くと点がまばらなので、点のあいだも tol の半分ごとに見る
 */
export function scribbleHits(items: MItem[], path: P[], tol: number): string[] {
  const dense = densePath(path, tol);
  return items.filter((it) => ERASABLE.includes(it.kind) && dense.some((q) => hitsItem(it, q, tol))).map((it) => it.id);
}

/** なぞった道の点のあいだを tol の半分ごとに埋める（速くなぞると点がまばらなので） */
function densePath(path: P[], tol: number): P[] {
  return path.flatMap((q, i) => {
    const o = path[i - 1];
    if (!o) return [q];
    const n = Math.max(1, Math.ceil(Math.hypot(q.x - o.x, q.y - o.y) / Math.max(1, tol / 2)));
    return Array.from({length: n}, (_, j) => ({x: o.x + ((q.x - o.x) * (j + 1)) / n, y: o.y + ((q.y - o.y) * (j + 1)) / n}));
  });
}

/**
 * 「🗑 削除」を押してからなぞった（押した）ときに消す部品（ユーザーの指示「削除をタップして、グジャグジャってなぞると、消せるように」2026-11-10）。
 * ふだんのぐしゃぐしゃ（scribbleHits）と違い、部屋・建具・窓・設備・階段も消す。
 * - 部屋のほかの部品は、道が上を通ったものをみな消す。
 * - 部屋は、道の点を「その点を囲むいちばん小さい部屋」に数えて決める。ほかの部品に当たらなかったときは、点の3割以上がある部屋を消す
 *   （部屋の中を押す・なぞると、その部屋が消える）。ほかの部品にも当たったときは、部屋の幅・奥行きの6割以上をなぞった部屋だけ消す
 *   （便器の上をなぞるとトイレの部屋は残り、部屋じゅうをぐしゃぐしゃにすると部屋ごと消える）
 */
export function eraseHits(items: MItem[], path: P[], tol: number): string[] {
  const dense = densePath(path, tol);
  if (!dense.length) return [];
  const others = items.filter((it) => it.kind !== 'room' && dense.some((q) => hitsItem(it, q, tol))).map((it) => it.id);
  const rooms = items.filter((it) => it.kind === 'room');
  const areaOf = (r: MItem) => (r.pts ? polyArea(r.pts) : Math.abs(r.w * r.h));
  const inRoom = new Map<string, P[]>();
  for (const q of dense) {
    let best: MItem | null = null;
    for (const r of rooms) if (hitsItem(r, q, tol) && (!best || areaOf(r) < areaOf(best))) best = r;
    if (best) inRoom.set(best.id, [...(inRoom.get(best.id) ?? []), q]);
  }
  const hitRooms = rooms.filter((r) => {
    const pts = inRoom.get(r.id);
    if (!pts) return false;
    if (!others.length) return pts.length >= dense.length * 0.3;
    const b = bounds(r);
    const c = bboxOf(pts);
    return c.w >= Math.abs(b.w) * 0.6 && c.h >= Math.abs(b.h) * 0.6;
  });
  return [...others, ...hitRooms.map((r) => r.id)];
}
