// 平面図（見取図）のデータ（様邸の画面の「📐 平面図」。ユーザーの指示「平面図をつくれるような機能を追加する。まどりっちの機能やマイホームクラウドの機能もつけくわえる」2026-11-09）。
// いただいた Excel の「住宅改修工事　見取図」のテンプレート（900mm 刻みの部屋の箱・フローリング／畳／タイルの柄・階段・トイレ・浴槽・ドア・窓・
// 赤い手すりの線と①②・右の「① L＝600mm」の一覧）と同じものを、方眼の上で部品を置いて作る。
// 長さはすべて mm。位置は図の左上を 0。部品は階（1階・2階…）ごとに持つ。

import {ROOM_ABBR} from './catalog.ts';
import {bboxOf, polyArea, shapeOf} from './poly.ts';
import {isLineShapeType} from './shapes.ts';
import type {Pt} from './poly.ts';

/** 部品の種類 */
export type MKind =
  | 'room' // 部屋（四角。種類で色・柄・名前）
  | 'door' // 建具（片開き・引き戸など。壁の上に置く）
  | 'window' // 窓（壁の上に置く）
  | 'fix' // 設備・家具（トイレ・浴槽・キッチン・ベッドなど）
  | 'stair' // 階段
  | 'rail' // 手すり（横手すり＝赤い線。両端に点。番号つき）
  | 'vrail' // 縦手すり（赤い点。番号つき）
  | 'step' // 段差の解消（踏み台・スロープ）
  | 'num' // 番号（①②。自由に置く）
  | 'text' // 文字
  | 'line' // 線（汎用作図。壁の足りない所など）
  | 'dim' // 寸法線（長さを自動で書く）
  | 'shape'; // 図形（Excel と同じ 直線・矢印・四角・丸。type。2026-11-10）

/**
 * 向き（度）。建具・窓は 0・90・180・270 だけ。住設・家具・段差の解消・階段は 360° どの角度でも（↻ のつまみをドラッグ・右の枠の「向き」。
 * ユーザーの指示「向きなどは360度自由自在に動かせるようにする」2026-11-12。前は 90° ずつだけ）
 */
export type Rot = number;
/** 0〜360 未満にそろえ、0.1° に丸める */
export const normRot = (deg: number): Rot => {
  const r = Math.round(((((deg % 360) + 360) % 360)) * 10) / 10;
  return r >= 360 ? 0 : r;
};
/** 90° の倍数でない向き（ななめ） */
export const isSlanted = (rot: Rot | undefined) => !!rot && rot % 90 !== 0;

/**
 * 部品1つ。x・y＝左上（線の部品は始点）、w・h＝幅・奥行（線の部品は終点までの差 dx・dy）。
 * 建具・窓は x・y が壁の上の開口のまん中、w が開口の幅、rot が壁の向き（0＝横の壁・90＝縦の壁）、flip が開く側
 */
export type MItem = {
  id: string;
  kind: MKind;
  x: number;
  y: number;
  w: number;
  h: number;
  rot?: Rot;
  type?: string; // 部屋・建具・窓・設備・階段・段差の種類（catalog.ts）
  label?: string; // 部屋の名前（空なら種類の名前）・文字
  flip?: boolean; // 建具の開く向き（壁の反対側へ）
  hinge?: boolean; // 建具の吊り元を反対の端に
  // 階段の上る向きを反対に（矢印の向きを逆に。直階段は左右反転しても形が同じで向きが変わらなかった。ユーザーの指示「階段の向きを変えようと思っても
  // 変わらないことがあったので、帰れるようにしてほしい」2026-12-02）
  back?: boolean;
  n?: number; // 番号（手すり・縦手すり・段差・番号。0 か空なら自動の連番）
  place?: string; // 申請書の箇所（Place.id）。つなぐと番号と凡例の文がその箇所のもの（写真番号・改修の内容）
  len?: number; // 縦手すり・L型手すりの縦の長さ（mm。凡例に書く）
  // L型手すりの2本目の向き（1本目の終わりから、1本目が横なら下＝1・上＝−1、縦なら右＝1・左＝−1 へ len。一筆で描いた L 字。2026-11-10）
  turn?: 1 | -1;
  size?: number; // 文字の大きさ（mm。図の上の大きさ）。丸（縦手すり）の大きさは w・h（だ円の幅・高さ。0 なら 150mm の丸）
  note?: string; // 凡例に書く文を手で直したもの（空なら自動）
  // 多角形の部屋の頂点（mm。辺はみな横か縦。poly.ts）。ないときは x・y・w・h の四角。あるときも x・y・w・h は囲む四角。
  // 手すりは曲がり角のある棒の点（始め・曲がり角…・終わり。3つ以上。ユーザーの指示「横棒とL字など、自由自在に曲げれる棒（線は真っ直ぐ）」2026-11-10）。
  // 手すりのときの x・y・w・h は1本目（始めの点から次の点まで）
  pts?: {x: number; y: number}[];
  // 図形を頂点の編集にしたときも pts（頂点。mm）。curve＝頂点を通るなめらかな線（丸を頂点の編集にしたとき。poly.ts の smoothPath）
  curve?: boolean;
  color?: string; // 図形の色（#rrggbb。なければ赤）
  fill?: boolean; // 箱の図形を薄く塗る・段差の解消を塗りつぶしの四角（横四角）に
  // 部屋の名前（と広さ）を動かした量（mm。自動の位置＝部屋のまん中・空いた所から。render.ts の roomLabelLayout）。
  // ユーザーの指示「部屋の名前（例 廊下など）の文字の位置を変更できるようにする。中心がずれることがあるため」2026-11-30。部屋を動かすと名前も一緒に、90°回すとずらす向きも回る
  labelDx?: number;
  labelDy?: number;
};

/** 下絵（スクリーンショット・手書きの間取りの写真をうすく敷いて、なぞって描く。写真はこの端末の IndexedDB の番号。photos.ts） */
// print＝図に入れる（申請書の平面図の枠に入れた図。申請書・見取図の印刷・Excel に濃さ 1 で描く。ユーザーの指示「平面図は、申請書でもつくれるし、
// 平面図専用からもつくれる。相互転記させる」2026-11-10）。print がなければ、なぞるための下絵（印刷しない）
export type Underlay = {photo: string; x: number; y: number; w: number; h: number; opacity: number; hidden?: boolean; print?: boolean};

export type MFloor = {id: string; name: string; items: MItem[]; underlay?: Underlay};

/** 方眼の1マスの長さ（910＝尺モジュール・900・1000＝メーターモジュール） */
export type Module = 910 | 900 | 1000;
export const MODULES: Module[] = [910, 900, 1000];

export type Madori = {
  module: Module;
  snap: 1 | 2 | 4; // 方眼の1マスを何分割して部品をそろえるか（2＝半マス。マイホームクラウドの 1/2）
  floors: MFloor[];
  // 寸法線・広さは、機能は残して初めはオフ（ユーザーの指示「ここの長さとヘーベーは不要」「この機能はあってもいいが、デフォルトはオフ」2026-11-10）
  showDims: boolean; // 部屋の外まわりの寸法線を自動で出す
  showArea: boolean; // 部屋の名前の下に広さ（帖）
  // 方眼（尺＝910mm のマス目）を編集の画面に出すか。初めは出す（ユーザーの指示「ほうがんしのデフォルトはonにする」2026-11-13。
  // その前は「尺はオンオフで良い。デフォルトは表示しない」2026-11-12 で初めは出さなかった）。チェックを外した平面図だけ false を覚える（ないときは出す）。
  // 部品をそろえる幅（module・snap）は出さなくても同じ。印刷・Excel には前から方眼を描かない
  showGrid?: boolean;
  optRev?: 2; // 寸法・広さの初めの値をオフにしたあとの平面図（これがない前の平面図は、両方オフで読む。前の版は初めの値「出す」のまま保存していたので）
  legend?: string; // 右の一覧を手で直したもの（空なら自動。1行ずつ）
  updatedAt: number;
};

let seq = 0;
export const mid = () => `m${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function emptyMadori(): Madori {
  return {module: 910, snap: 2, floors: [{id: mid(), name: '1階', items: []}], showDims: false, showArea: false, optRev: 2, updatedAt: Date.now()};
}

/** 方眼にそろえる1歩（mm） */
export const snapStep = (m: Pick<Madori, 'module' | 'snap'>) => m.module / m.snap;
export const snapTo = (v: number, step: number) => Math.round(v / step) * step;

/** 部屋の広さ：㎡（小数2けた）と帖（1帖＝方眼の1マス×2マス。910 なら 1.656㎡・900 なら 1.62㎡。小数1けた） */
export function roomArea(w: number, h: number, module: Module): {m2: number; jo: number; tsubo: number} {
  return areaOfMm2(Math.abs(w) * Math.abs(h), module);
}
const areaOfMm2 = (mm2: number, module: Module) => {
  const a = mm2 / 1e6;
  return {m2: Math.round(a * 100) / 100, jo: Math.round((mm2 / (2 * module * module)) * 10) / 10, tsubo: Math.round((a / 3.30579) * 100) / 100};
};
/** 部屋の広さ（多角形の部屋も） */
export const roomAreaOf = (it: MItem, module: Module) => (it.pts && it.pts.length >= 3 ? areaOfMm2(polyArea(it.pts), module) : roomArea(it.w, it.h, module));

/** 帖の書き方（6帖・4.5帖。整数なら小数をつけない） */
export const joLabel = (jo: number) => `${Number.isInteger(jo) ? jo : jo.toFixed(1)}帖`;

/** 線の部品（手すり・線・寸法）の長さ（mm） */
export const lineLength = (it: Pick<MItem, 'w' | 'h'>) => Math.round(Math.hypot(it.w, it.h));

/** 手すりの点（始め・曲がり角・終わり）。まっすぐは2つ、L 字（len・turn）は3つ、曲げた棒（pts）はその点 */
export function railPts(it: MItem): Pt[] {
  if (it.kind === 'rail' && it.pts && it.pts.length >= 2) return it.pts;
  const e = railBend(it);
  return [{x: it.x, y: it.y}, {x: it.x + it.w, y: it.y + it.h}, ...(e ? [e] : [])];
}

/** 手すりの区間ごとの長さ（mm） */
export const railSegs = (it: MItem): number[] => {
  const pts = railPts(it);
  return pts.slice(1).map((q, i) => Math.round(Math.hypot(q.x - pts[i].x, q.y - pts[i].y)));
};

/** 部品の外まわりの四角（回したあと。線の部品は始点と終点を囲む） */
/** 線の形の図形（直線・矢印。ほかの図形＝四角・丸は x・y・w・h の箱） */
export const isShapeLine = (it: MItem) => it.kind === 'shape' && isLineShapeType(it.type);

export function bounds(it: MItem): {x: number; y: number; w: number; h: number} {
  if ((it.kind === 'rail' || it.kind === 'shape') && it.pts && it.pts.length >= 2) {
    const xs = it.pts.map((q) => q.x);
    const ys = it.pts.map((q) => q.y);
    return {x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)};
  }
  if (it.kind === 'rail' || it.kind === 'line' || it.kind === 'dim' || isShapeLine(it)) {
    const x2 = it.x + it.w;
    const y2 = it.y + it.h;
    const e = railBend(it);
    const xs = [it.x, x2, ...(e ? [e.x] : [])];
    const ys = [it.y, y2, ...(e ? [e.y] : [])];
    return {x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)};
  }
  if (it.kind === 'door' || it.kind === 'window') {
    const vert = it.rot === 90 || it.rot === 270;
    const d = it.kind === 'door' ? it.w : 120;
    return vert ? {x: it.x - d, y: it.y - it.w / 2, w: d * 2, h: it.w} : {x: it.x - it.w / 2, y: it.y - d, w: it.w, h: d * 2};
  }
  if (it.kind === 'vrail') {
    const w = it.w || 150;
    const h = it.h || 150;
    return {x: it.x - w / 2, y: it.y - h / 2, w, h};
  }
  if (it.kind === 'num') {
    const r = (it.size ?? NUM_SIZE) * 0.55;
    return {x: it.x - r, y: it.y - r, w: r * 2, h: r * 2};
  }
  if (isSlanted(it.rot)) {
    // ななめに回した四角の外まわり（まん中は回す前と同じ）
    const t = ((it.rot ?? 0) * Math.PI) / 180;
    const c = Math.abs(Math.cos(t));
    const sn = Math.abs(Math.sin(t));
    const w = it.w * c + it.h * sn;
    const h = it.w * sn + it.h * c;
    return {x: it.x + it.w / 2 - w / 2, y: it.y + it.h / 2 - h / 2, w, h};
  }
  const vert = it.rot === 90 || it.rot === 270;
  return vert ? {x: it.x + (it.w - it.h) / 2, y: it.y + (it.h - it.w) / 2, w: it.h, h: it.w} : {x: it.x, y: it.y, w: it.w, h: it.h};
}

/** L型手すりの2本目の端（1本目の終わりから曲がった先）。L 字でなければ null */
export function railBend(it: MItem): {x: number; y: number} | null {
  if (it.kind !== 'rail' || !it.len || !it.turn) return null;
  const x2 = it.x + it.w;
  const y2 = it.y + it.h;
  return it.h === 0 ? {x: x2, y: y2 + it.turn * it.len} : {x: x2 + it.turn * it.len, y: y2};
}

/** 階の部品をみな囲む四角（何もなければ null） */
export function floorBounds(items: MItem[], underlay?: Underlay): {x: number; y: number; w: number; h: number} | null {
  const boxes = items.map(bounds);
  if (underlay && !underlay.hidden) boxes.push({x: underlay.x, y: underlay.y, w: underlay.w, h: underlay.h});
  if (!boxes.length) return null;
  const x0 = Math.min(...boxes.map((b) => b.x));
  const y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.w));
  const y1 = Math.max(...boxes.map((b) => b.y + b.h));
  return {x: x0, y: y0, w: x1 - x0, h: y1 - y0};
}

/**
 * 番号を付ける部品：「① 番号」の道具で置いた番号だけ。図の上の並びで ①②③。
 * 横棒・自在棒（手すり）・丸（縦手すり）・横四角（段差の解消）には番号を付けない（ユーザーの指示「番号はセットにしなくても良い。棒は棒、丸は丸のみ」2026-11-12。
 * 前は手すり・縦手すり・段差の解消にも①②…を付け、番号の道具はその続きから始まった。前に描いた部品の place・n・note は残っていても使わない）
 */
export const NUMBERED: MKind[] = ['num'];

/**
 * 番号を決める：申請書の箇所につないだ部品はその箇所の写真番号、手で決めた番号（n）はその番号、ほかは置いた順に空いている番号。
 * 返すのは 部品の id → 番号（1 から）。階をまたいで通し番号（1階の①②のあと2階は③）
 */
export function numberItems(floors: MFloor[], placeNo: (placeId: string) => number | undefined): Map<string, number> {
  const out = new Map<string, number>();
  const used = new Set<number>();
  const all = floors.flatMap((f) => f.items).filter((it) => NUMBERED.includes(it.kind));
  for (const it of all) {
    const n = it.place ? placeNo(it.place) : it.n && it.n > 0 ? it.n : undefined;
    if (n) {
      out.set(it.id, n);
      used.add(n);
    }
  }
  let next = 1;
  for (const it of all) {
    if (out.has(it.id)) continue;
    // 番号（num）を自由に置いたときと、同じ箇所の手すりが2本のとき（L型を2本の線で描いた）は、同じ番号でよい
    while (used.has(next)) next++;
    out.set(it.id, next);
    used.add(next);
  }
  return out;
}

/** ①〜⑳（それより大きい番号は (21)） */
/**
 * 番号（①②…）の字の大きさ（mm。図の上の大きさ。印刷・Excel も同じ）。前は 230〜260mm（部屋の名前と同じ）で、
 * 携帯で図全体を見ると 8px ほどしかなかった（ユーザーの指示「番号があまりにも小さすぎる」2026-11-11 で 360mm・画面で 28px まで大きく）。
 * そのあと「番号はもう少し小さくする」（同じ日）で 300mm・画面では 22px より小さく見えるときだけ 22px ほどまで大きくして描く（render.ts の numMin）。
 * 「数字の部分ももう少しだけデフォルトを大きくしてください」（2026-11-30。申請書の平面図の①〜⑦）で 340mm（大きすぎた 360mm より少し小さく）。
 * 大きさを手で変えていない番号（size なし）は、前に置いたものもこの大きさになる
 */
export const NUM_SIZE = 340;

export function circled(n: number): string {
  return n >= 1 && n <= 20 ? String.fromCharCode(0x2460 + n - 1) : `(${n})`;
}

const fmtMm = (v: number) => `${Math.round(v).toLocaleString('ja-JP')}mm`;

/**
 * 右の一覧（凡例）の1行：見本の「①　L＝600mm」「④　L型　600×600mm」。申請書の箇所につないだ部品は、その箇所の改修の内容
 * （申請書と同じ「玄関　手すりの取り付け　L=600mm H=800mm」）。手で直した文（note）があればそれ
 */
export function legendText(it: MItem, placeLine: (placeId: string) => string | undefined): string {
  if (it.note?.trim()) return it.note.trim();
  if (it.place) {
    const line = placeLine(it.place);
    if (line) return line.replace(/^[①-⑳]\s*/, '');
  }
  switch (it.kind) {
    case 'rail': {
      // 曲げた棒：2本なら L 字と同じ書き方、3本より多ければ「L＝600＋900＋600mm」
      const segs = it.pts ? railSegs(it) : [];
      if (segs.length >= 3) return `L＝${segs.map((x) => fmtMm(x).replace('mm', '')).join('＋')}mm`;
      if (segs.length === 2) return `L型　${fmtMm(segs[0]).replace('mm', '')}×${fmtMm(segs[1])}`;
      return it.len ? `L型　${fmtMm(lineLength(it)).replace('mm', '')}×${fmtMm(it.len)}` : `L＝${fmtMm(lineLength(it))}`;
    }
    case 'vrail':
      return `縦手すり${it.len ? `　L＝${fmtMm(it.len)}` : ''}`;
    case 'step':
      return `${it.type || '段差の解消'}　${fmtMm(Math.max(it.w, it.h)).replace('mm', '')}×${fmtMm(Math.min(it.w, it.h))}`;
    default:
      return it.label?.trim() ?? '';
  }
}

/**
 * 一覧の行（番号の順。同じ番号は1行）。番号（①②…の道具）は、手で書いた文・つないだ箇所の文がなければ、申請書の同じ写真番号の改修の内容
 * （lineByNo。「①玄関　手すりの取り付け　L=600mm」。ユーザーの指示「平面図の下のスペースに、申請書で入力した内容をいれる」2026-11-10）。
 * 手すりなどの部品の行があれば、その番号はそちらを出す
 */
export function legendLines(
  m: Pick<Madori, 'floors' | 'legend'>,
  placeNo: (id: string) => number | undefined,
  placeLine: (id: string) => string | undefined,
  lineByNo?: (n: number) => string | undefined,
): string[] {
  if (m.legend?.trim()) return m.legend.split('\n').map((s) => s.trimEnd()).filter((s) => s.trim());
  const nums = numberItems(m.floors, placeNo);
  const rows = new Map<number, string>();
  const all = m.floors.flatMap((f) => f.items);
  for (const it of all) {
    const n = nums.get(it.id);
    if (!n || it.kind === 'num' || rows.has(n)) continue;
    const t = legendText(it, placeLine);
    if (t) rows.set(n, t);
  }
  for (const it of all) {
    const n = nums.get(it.id);
    if (!n || it.kind !== 'num' || rows.has(n)) continue;
    const t = legendText(it, placeLine) || (lineByNo?.(n) ?? '').replace(/^[①-⑳]\s*/, '');
    // 印刷・Excel（lineByNo あり）は、申請書にその番号の行がなくても番号だけ並べる（一覧の枠が空にならないように。あとで手で書ける）
    if (t || lineByNo) rows.set(n, t);
  }
  return [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([n, t]) => (t ? `${circled(n)}　${t}` : circled(n)));
}

/** 部品を足す・直す・消す（階の中で） */
export function withFloor(m: Madori, floorId: string, fn: (items: MItem[]) => MItem[]): Madori {
  return {...m, floors: m.floors.map((f) => (f.id === floorId ? {...f, items: fn(f.items)} : f)), updatedAt: Date.now()};
}

/** 90°回す（部屋・設備・階段は中心のまわり、建具・窓は壁の向きを変える） */
export function rotated(it: MItem): MItem {
  const rot = normRot((it.rot ?? 0) + 90);
  if (it.kind === 'rail' || it.kind === 'line' || it.kind === 'dim') {
    const cx = it.x + it.w / 2;
    const cy = it.y + it.h / 2;
    return {...it, x: cx + it.h / 2, y: cy - it.w / 2, w: -it.h, h: it.w};
  }
  return {...it, rot};
}

/** 読み込んだデータを整える（壊れた値は捨てる。storage.ts の cleanJobs から） */
export function cleanMadori(raw: unknown): Madori | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const KINDS: MKind[] = ['room', 'door', 'window', 'fix', 'stair', 'rail', 'vrail', 'step', 'num', 'text', 'line', 'dim', 'shape'];
  const floors = (Array.isArray(r.floors) ? r.floors : []).filter((f): f is Record<string, unknown> => !!f && typeof f === 'object').map((f, i) => {
    const items = (Array.isArray(f.items) ? f.items : []).filter((it): it is Record<string, unknown> => !!it && typeof it === 'object' && KINDS.includes(it.kind as MKind)).map((it) => {
      const o: MItem = {id: str(it.id) || mid(), kind: it.kind as MKind, x: num(it.x), y: num(it.y), w: num(it.w), h: num(it.h)};
      // 住設・家具・段差・階段・図形はどの角度でも（ななめに回した住設など）。建具・窓など、ほかは 90° ずつだけ
      const free = it.kind === 'fix' || it.kind === 'step' || it.kind === 'stair' || it.kind === 'shape';
      if (free ? normRot(num(it.rot)) !== 0 : [90, 180, 270].includes(num(it.rot))) o.rot = free ? normRot(num(it.rot)) : num(it.rot);
      for (const k of ['type', 'label', 'place', 'note'] as const) if (str(it[k])) o[k] = str(it[k]);
      if (o.kind === 'room' && o.type && ROOM_ABBR[o.type]) o.type = ROOM_ABBR[o.type]; // リビング → L など（2026-11-12 に略称へ戻した）
      for (const k of ['n', 'len', 'size'] as const) if (num(it[k]) > 0) o[k] = num(it[k]);
      if (it.flip === true) o.flip = true;
      if (it.back === true && o.kind === 'stair') o.back = true;
      if (it.turn === 1 || it.turn === -1) o.turn = it.turn;
      if (typeof it.color === 'string' && /^#[0-9a-f]{6}$/i.test(it.color)) o.color = it.color;
      if (it.fill === true) o.fill = true;
      // 部屋の名前を動かした量（0 でない数だけ。左・上へはマイナス）
      if (o.kind === 'room') for (const k of ['labelDx', 'labelDy'] as const) if (num(it[k]) !== 0) o[k] = Math.round(num(it[k]));
      // 多角形の部屋の頂点（3つ以上の数の組だけ。囲む四角も頂点にそろえる）
      if (o.kind === 'room' && Array.isArray(it.pts)) {
        const pts = (it.pts as unknown[]).filter((q): q is {x: number; y: number} => !!q && typeof q === 'object' && Number.isFinite((q as Pt).x) && Number.isFinite((q as Pt).y)).map((q) => ({x: q.x, y: q.y}));
        if (pts.length >= 3) Object.assign(o, shapeOf(pts));
      }
      // 頂点の編集にした図形（四角・丸など）の頂点となめらかな線の印。囲む四角も頂点にそろえる（前は部屋と手すりだけ残していて、
      // 開き直す・様邸のファイルを取り込むと元の箱の図形に戻っていた。2026-11-17 のコードの読み直し）。頂点にしたときに向き（rot）は外してある
      if (o.kind === 'shape' && Array.isArray(it.pts)) {
        const pts = (it.pts as unknown[]).filter((q): q is Pt => !!q && typeof q === 'object' && Number.isFinite((q as Pt).x) && Number.isFinite((q as Pt).y)).map((q) => ({x: q.x, y: q.y}));
        if (pts.length >= 2) {
          delete o.rot;
          Object.assign(o, bboxOf(pts), {pts}, it.curve === true ? {curve: true} : {});
        }
      }
      // 曲げた手すりの点（3つ以上。x・y・w・h は1本目にそろえる）
      if (o.kind === 'rail' && Array.isArray(it.pts)) {
        const pts = (it.pts as unknown[]).filter((q): q is Pt => !!q && typeof q === 'object' && Number.isFinite((q as Pt).x) && Number.isFinite((q as Pt).y)).map((q) => ({x: q.x, y: q.y}));
        if (pts.length >= 3) {
          delete o.len;
          delete o.turn;
          Object.assign(o, {x: pts[0].x, y: pts[0].y, w: pts[1].x - pts[0].x, h: pts[1].y - pts[0].y, pts});
        }
      }
      if (it.hinge === true) o.hinge = true;
      return o;
    });
    const u = f.underlay as Record<string, unknown> | undefined;
    const underlay: Underlay | undefined =
      u && typeof u === 'object' && str(u.photo) && num(u.w) > 0 && num(u.h) > 0
        ? {photo: str(u.photo), x: num(u.x), y: num(u.y), w: num(u.w), h: num(u.h), opacity: Math.min(1, Math.max(0.05, num(u.opacity, 0.4))), ...(u.hidden === true ? {hidden: true} : {}), ...(u.print === true ? {print: true} : {})}
        : undefined;
    return {id: str(f.id) || mid(), name: str(f.name) || `${i + 1}階`, items, ...(underlay ? {underlay} : {})};
  });
  if (!floors.length) return undefined;
  const module = MODULES.includes(num(r.module) as Module) ? (num(r.module) as Module) : 910;
  const snap = [1, 2, 4].includes(num(r.snap)) ? (num(r.snap) as 1 | 2 | 4) : 2;
  // 寸法・広さ：前の版の平面図は初めの値（出す）のまま保存されているので、オフで読む（チェックを入れ直せば出る＝optRev 2 で覚える）
  const rev2 = r.optRev === 2;
  return {
    module,
    snap,
    floors,
    showDims: rev2 && r.showDims === true,
    showArea: rev2 && r.showArea === true,
    // 外した平面図だけ覚える。前の版（初めは出さない）で保存した平面図は、外したかどうかが残っていないので、初めの値（出す）で読む
    ...(r.showGrid === false ? {showGrid: false} : {}),
    optRev: 2,
    ...(str(r.legend) ? {legend: str(r.legend)} : {}),
    updatedAt: num(r.updatedAt, Date.now()),
  };
}

/** 何か描いてあるか（白紙の平面図は保存・印刷の候補に出さない） */
export const hasMadori = (m: Madori | undefined): m is Madori => !!m && m.floors.some((f) => f.items.length > 0 || !!f.underlay);
