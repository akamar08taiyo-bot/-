// 発注書：見積書に入っている部材を「何を何個（何本・何枚）発注するか」にまとめる。
//   同じ部材（メーカー・品番・品名が同じ）は、箇所をまたいで足す。施工費（手間）の行・何も入っていない行は入れない。
//   切って使う部材（マツ六の手すり BD-134・ベースプレートなど、1本の長さと使う長さの入った部材）は、
//   箇所をまたいで使う長さ（本数）を合算して、1本（4000mm）を何本発注するかを数える（ユーザーの指示「1箇所目、2箇所目、3箇所目を合算した数を
//   発注書に入れる…0.7本・0.3本・0.2本…合算すると2本で足りるので、2本」2026-11-02。前は手すり1本ずつ入る1本に入れていき、合算より多くなることがあった）：
//     ・合算の本数の端数（4000mm なら合算 − まるごとの本数）が半分の長さ（2000mm）で足りれば、2000mm にする（部材リストの 2000mm の品。なければ品番を空けて知らせる）
//     ・余り（発注する長さ − 使う長さ）が 0.1本（4000mm なら 400mm）より少ないときは危ないので、もう1本（2000mm）
//     ・余りが 0.2本（800mm）以下なら、手すり1本1本を継がずに切り出せるかを確かめ、だめならもう1本（2000mm で足りれば 2000mm）。
//       600mm の手すりのように余りから取れれば、そのまま（ユーザーの指示「全て足して、0.1、0.2本しか残らない場合は、足りなくなる可能性があるので、注意する」
//       「800mm以下でも600mmの手すりが1本ある場合などは使用できるため、1本となる」2026-11-12）
//     例：2400mm×3（1.8本）→ 合算では 4000mm 2本で余り 800mm だが、2400mm は1本から1つしか取れない → 4000mm を3本
//         2600mm＋600mm（0.8本）→ 4000mm 1本から両方取れる → 4000mm を1本（余り 800mm のまま）
//     例：0.7本＋0.3本＋0.2本＝1.2本（4800mm）→ 4000mm を1本＋2000mm を1本（余り 1200mm）
//         600mm×2＋1600mm×1＝2800mm（0.7本）→ 4000mm を1本（余り 1200mm）
//         1600mm×1（0.4本）→ 2000mm を1本（余り 400mm）
//         3800mm×1（0.95本）→ 4000mm を1本、余りが 200mm しかないので 2000mm をもう1本
//   そのほか（規格品をそのまま使う部材）は見積書の数量のまま。
// 発注書で数を直した・消した・足した行は、様邸の order に持つ（見積書を直しても、手で直したところはそのまま）。

import {cutToLength, isBlankRow, listPriceOf, roundYen, shikiriPrice} from './calc.ts';
import type {EstimateRates} from './calc.ts';
import {circled, photoNumbers} from './estimateForms.ts';
import {normalize} from './priceImport.ts';
import type {Job, Material, OrderEdits, OrderLine, Place, Row} from './types.ts';
import {num, staffShort, uid} from './util.ts';

/** 余りがこれより少ないと危ないので、もう1本（1本の長さに対する割合。4000mm なら 400mm） */
export const ORDER_MARGIN = 0.1;
/**
 * 余りがこれ以下（0.1本・0.2本。4000mm なら 800mm）のときは、合算では足りても実際に切り分けられるかを確かめ、切り分けられなければもう1本
 * （ユーザーの指示「全て足して、0.1、0.2本しか残らない場合は、足りなくなる可能性があるので、注意する」
 * 「800mm以下でも600mmの手すりが1本ある場合などは使用できるため、1本となる」2026-11-12）
 */
export const ORDER_CHECK = 0.2;

const EPS = 1e-6;
const norm = (s: string) => normalize(s).toLowerCase();

export function emptyOrderEdits(): OrderEdits {
  return {qty: {}, removed: [], added: [], supplier: '', date: ''};
}

/** 単位が空の部材：切って使うものは「本」（ベースプレート・板は「枚」）、ほかは「個」 */
function unitOf(r: Pick<Row, 'unit' | 'name'>, bar: boolean): string {
  const u = r.unit.trim();
  if (u) return u;
  if (!bar) return '個';
  return /プレート|板/.test(normalize(r.name)) ? '枚' : '本';
}

// ---------------------------------------------------------------- 切って使う部材の本数

export type BarPlan = {
  full: number; // 1本の長さ（4000mm）の本数
  half: number; // 半分の長さ（2000mm）の本数
  totalMm: number; // 使う長さの合計
  slackMm: number; // 余り（発注する長さの合計 − 使う長さの合計）
  extra: boolean; // 余りが 0.1本より少ないので、もう1本足した
  halved: boolean; // 2000mm で足りる1本を 2000mm にした
  cut: boolean; // 余りが 0.2本以下で、合算では足りても切り分けられないので、もう1本足した
};

/**
 * 手すりの1本1本（使う長さ）を、full 本の stockMm と half 本の半分の長さから、継がずに切り出せるか。
 * 1本より長い手すり（継いで使う）は、まるごとの本数を先に使い、残りの長さを1本として切り出す。数が多いとき（16本より多い）は大きい順に入る所へ入れる見当
 */
export function fitsBars(pieces: {mm: number; count: number}[], stockMm: number, full: number, half: number): boolean {
  const TOL = 0.5; // mm
  const list: number[] = [];
  let fullLeft = full;
  for (const p of pieces) {
    if (!(p.mm > EPS) || !(p.count > EPS)) continue;
    const whole = Math.floor(p.count + EPS);
    const parts = [...Array(whole).fill(p.mm), ...(p.count - whole > EPS ? [p.mm * (p.count - whole)] : [])];
    for (let mm of parts) {
      const k = Math.floor(mm / stockMm + EPS);
      if (k > 0) {
        fullLeft -= k;
        mm -= k * stockMm;
      }
      if (mm > TOL) list.push(mm);
    }
  }
  if (fullLeft < 0) return false;
  const bins = [...Array(fullLeft).fill(stockMm), ...Array(half).fill(stockMm / 2)];
  list.sort((a, b) => b - a);
  if (list.length > 16) {
    for (const mm of list) {
      const j = bins.findIndex((c) => c + TOL >= mm);
      if (j < 0) return false;
      bins[j] -= mm;
    }
    return true;
  }
  const place = (i: number): boolean => {
    if (i === list.length) return true;
    const tried = new Set<number>();
    for (let j = 0; j < bins.length; j++) {
      const c = bins[j];
      if (c + TOL < list[i] || tried.has(Math.round(c))) continue;
      tried.add(Math.round(c));
      bins[j] = c - list[i];
      if (place(i + 1)) return true;
      bins[j] = c;
    }
    return false;
  };
  return place(0);
}

/**
 * 使う長さ（mm×本数）から、1本 stockMm の部材を何本発注するか。halfOk のときは、半分の長さの品も使う。
 * 箇所をまたいで使う長さを合算し、まるごとの本数＋端数にする（ユーザーの指示「1箇所目、2箇所目、3箇所目を合算した数を発注書に入れる」2026-11-02。
 * 前は手すり1本ずつ、入る1本に入れていく数え方で、合算より多くなることがあった）
 */
export function planBars(pieces: {mm: number; count: number}[], stockMm: number, halfOk: boolean, margin = ORDER_MARGIN): BarPlan {
  const totalMm = pieces.reduce((n, p) => n + (p.mm > EPS ? p.mm * Math.max(0, p.count) : 0), 0);
  const halfMm = stockMm / 2;
  const need = margin * stockMm;
  let full = Math.floor(totalMm / stockMm + EPS);
  const rest = Math.max(0, totalMm - full * stockMm);
  let half = 0;
  let halved = false;
  if (rest > EPS) {
    // 端数が半分の長さで足り、それでも余りが 0.1本以上あれば、半分の長さにする
    if (halfOk && rest + need <= halfMm + EPS) {
      half++;
      halved = true;
    } else full++;
  }
  let slack = full * stockMm + half * halfMm - totalMm;
  let extra = false;
  if (totalMm > EPS && slack < need - EPS) {
    extra = true;
    if (halfOk) half++;
    else full++;
    slack += halfOk ? halfMm : stockMm;
  }
  // 余りが 0.2本以下なら、継がずに切り分けられるかを確かめる（600mm の手すりなど余りから取れれば、そのまま）。
  // 切り分けられなければ、もう1本（2000mm で切り分けられれば 2000mm、だめなら 4000mm）
  let cut = false;
  while (totalMm > EPS && slack <= ORDER_CHECK * stockMm + EPS && !fitsBars(pieces, stockMm, full, half)) {
    cut = true;
    if (halfOk && fitsBars(pieces, stockMm, full, half + 1)) {
      half++;
      slack += halfMm;
    } else {
      full++;
      slack += stockMm;
    }
  }
  // 4000mm を足したあと、前に入れた 2000mm が要らなくなっていれば外す（2500mm×2＋500mm は 4000mm 2本で足りる。前は 4000mm 2本＋2000mm 1本だった 2026-12-13）。
  // 余りの決まり（0.1本）は守る
  while (cut && half > 0 && slack - halfMm >= need - EPS && fitsBars(pieces, stockMm, full, half - 1)) {
    half--;
    slack -= halfMm;
  }
  return {full, half, totalMm, slackMm: slack, extra, halved, cut};
}

// ---------------------------------------------------------------- 2000mm の品

/** 名前から長さ（4000mm・4m・L=4000）を除いたもの。長さだけが違う同じ品かを比べる */
function withoutLength(name: string): string {
  return norm(name)
    .replace(/\d+(?:\.\d+)?\s*(?:mm|m)(?![a-z])/g, '#')
    .replace(/(^|[^a-z])l\s*[=:]?\s*\d{3,5}(?!\d)/g, '$1#')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 品番から半分の長さの品番の見当（HD5-4000 → HD5-2000、BD-134（4m）→ BD-132）。部材リストの中から選ぶときの手がかりだけに使う */
function halfCodes(code: string, stockMm: number): string[] {
  const c = norm(code);
  if (!c) return [];
  const out: string[] = [];
  const half = stockMm / 2;
  if (c.includes(String(stockMm))) out.push(c.replace(String(stockMm), String(half)));
  const m = stockMm / 1000;
  if (Number.isInteger(m) && Number.isInteger(m / 2) && new RegExp(`\\d${m}$`).test(c)) out.push(c.slice(0, -1) + String(m / 2));
  return out;
}

/** 部材リストから、同じ品で半分の長さ（4000mm なら 2000mm）のものを探す。なければ null */
export function findHalfMaterial(r: Pick<Row, 'maker' | 'code' | 'name' | 'refId'>, stockMm: number, materials: Material[]): Material | null {
  const halfMm = stockMm / 2;
  const maker = norm(r.maker);
  const cands = materials.filter(
    (m) => m.id !== r.refId && m.pieceLengthM > 0 && Math.abs(m.pieceLengthM * 1000 - halfMm) < 1 && (!maker || norm(m.maker) === maker),
  );
  if (cands.length === 0) return null;
  const codes = halfCodes(r.code, stockMm);
  const codeHit = (m: Material) => codes.includes(norm(m.code));
  const base = withoutLength(r.name);
  const byName = cands.filter((m) => withoutLength(m.name) === base);
  return byName.find(codeHit) ?? byName[0] ?? cands.find(codeHit) ?? null;
}

/** 部材リストに 2000mm の品がないときの品名（4000mm → 2000mm に書きかえる。長さが書いてなければうしろに付ける） */
function halfName(name: string, stockMm: number): string {
  const half = stockMm / 2;
  const n = name.trim();
  const re = new RegExp(`${stockMm}\\s*mm`, 'i');
  if (re.test(n)) return n.replace(re, `${half}mm`);
  const reM = new RegExp(`(^|[^\\d.])${stockMm / 1000}\\s*m(?![a-z])`, 'i');
  if (reM.test(n)) return n.replace(reM, `$1${half / 1000}m`);
  return `${n}（${half}mm）`;
}

// ---------------------------------------------------------------- 見積書から発注書の行を作る

type Group = {
  key: string;
  first: Row;
  stockMm: number; // 1本の長さ（mm）。0 なら長さでは数えない
  whole: number; // 切らずに使う数
  pieces: Map<number, number>; // 切って使う長さ（mm）→ 本数
  photos: Set<number>; // 使う箇所の写真番号
  rowIds: string[]; // 見積書の行の id
};

const productKey = (r: Row) => [r.maker, r.code, r.name].map(norm).join('|');

/** 見積書の部材から、発注書の行を作る（手で直したところは入れない）。rates は見積の率（写真番号を見積書と同じに数えるため） */
export function orderBaseLines(job: Pick<Job, 'places'>, materials: Material[], rates: EstimateRates): OrderLine[] {
  const groups = new Map<string, Group>();
  const photoOf = photoNumbers(job, rates);
  for (const place of job.places) {
    const photo = photoOf.get(place.id) ?? 0;
    for (const r of place.rows) {
      if (r.kind !== 'material' || isBlankRow(r)) continue;
      if (!r.name.trim() && !r.code.trim()) continue; // 金額だけの行（値引きなど）は発注しない
      if (!(r.qty > 0)) continue;
      const stockMm = r.pieceLengthM > 0 ? Math.round(r.pieceLengthM * 1000) : 0;
      const key = stockMm > 0 ? `bar:${productKey(r)}|${stockMm}` : `qty:${productKey(r)}|${norm(r.unit)}`;
      let g = groups.get(key);
      if (!g) {
        g = {key, first: r, stockMm, whole: 0, pieces: new Map(), photos: new Set(), rowIds: []};
        groups.set(key, g);
      }
      g.rowIds.push(r.id);
      if (photo > 0) g.photos.add(photo);
      if (cutToLength(r)) {
        const len = Math.round(r.lengthCm * 100) / 10;
        g.pieces.set(len, (g.pieces.get(len) ?? 0) + r.qty);
      } else if (stockMm > 0 && !Number.isInteger(r.qty)) {
        // 使う長さがなく本数だけが小数の行（0.7本など）：端数はその本数ぶんの長さとして合算する（前は「1.2本」のように小数のまま発注書に出た）
        const whole = Math.floor(r.qty + EPS);
        g.whole += whole;
        if (r.qty - whole > EPS) g.pieces.set(Math.round((r.qty - whole) * stockMm), (g.pieces.get(Math.round((r.qty - whole) * stockMm)) ?? 0) + 1);
      } else {
        g.whole += r.qty;
      }
    }
  }

  const out: OrderLine[] = [];
  for (const g of groups.values()) {
    const r = g.first;
    const bar = g.stockMm > 0;
    const unit = unitOf(r, bar);
    const line: OrderLine = {
      key: g.key,
      refId: r.refId,
      maker: r.maker.trim(),
      code: r.code.trim(),
      name: r.name.trim(),
      unit,
      qty: g.whole,
      calc: g.whole,
      lengthMm: bar ? g.stockMm : 0,
      photos: [...g.photos].sort((a, b) => a - b), // 2000mm の行も同じ（同じ箇所で使う）
      price: shikiriPrice(r),
      listPrice: listPriceOf(r),
      warn: '',
      src: g.rowIds,
    };
    if (g.pieces.size === 0) {
      // 規格品をそのまま使う：見積書の数量のまま
      out.push(line);
      continue;
    }

    const halfMat = findHalfMaterial(r, g.stockMm, materials);
    // 4000mm の部材は 2000mm も発注できる（部材リストになければ品番を空けて知らせる）
    const halfOk = halfMat !== null || g.stockMm === 4000;
    const pieces = [...g.pieces].map(([len, count]) => ({mm: len, count})); // 見積書に出てくる順
    const plan = planBars(pieces, g.stockMm, halfOk);
    line.qty = line.calc = g.whole + plan.full;
    // 計算の説明（使う長さ・余り）は発注書に出さない（ユーザーの指示）。何を何本かだけが分かればよい
    if (line.qty > 0) out.push(line);

    if (plan.half > 0) {
      const half = g.stockMm / 2;
      const hl: OrderLine = halfMat
        ? {
            ...line,
            key: `half:${productKey(r)}|${g.stockMm}`,
            refId: halfMat.id,
            maker: halfMat.maker.trim() || line.maker,
            code: halfMat.code.trim(),
            name: halfMat.name.trim(),
            unit: halfMat.unit.trim() || unit,
            price: shikiriPrice(halfMat),
            listPrice: listPriceOf({kind: 'material', price: halfMat.price, listPrice: halfMat.listPrice}),
          }
        : {
            ...line,
            key: `half:${productKey(r)}|${g.stockMm}`,
            refId: null,
            code: '',
            name: halfName(r.name, g.stockMm),
            price: 0,
            listPrice: 0,
            warn: `${half}mmの品が部材リストにありません。品番・価格を確かめてください`,
          };
      hl.lengthMm = half;
      hl.qty = hl.calc = plan.half;
      out.push(hl);
    }
  }
  return mergeSameLines(out);
}

/**
 * 同じ部材（メーカー・品番・品名・単位・長さが同じ）の行を1行にまとめる（数を足し、写真番号は両方）。
 * ある箇所で 2000mm の品（BD-132）をそのまま使い、別の箇所で切る 4000mm（BD-134）の残りを 2000mm にしたとき、BD-132 が2行に分かれていた
 */
function mergeSameLines(lines: OrderLine[]): OrderLine[] {
  const byItem = new Map<string, OrderLine>();
  for (const l of lines) {
    const k = `${[l.maker, l.code, l.name, l.unit].map(norm).join('|')}|${l.lengthMm}`;
    const same = byItem.get(k);
    if (!same) {
      byItem.set(k, l);
      continue;
    }
    byItem.set(k, {
      ...same,
      qty: same.qty + l.qty,
      calc: same.calc + l.calc,
      photos: [...new Set([...same.photos, ...l.photos])].sort((a, b) => a - b),
      warn: same.warn || l.warn,
      src: [...new Set([...(same.src ?? []), ...(l.src ?? [])])],
    });
  }
  return [...byItem.values()];
}

// ---------------------------------------------------------------- 手で直したところを重ねる

/** 発注書に並べる行：見積書から作った行（消したものを除き、直した数にする）＋発注書で足した行 */
export function applyOrderEdits(base: OrderLine[], edits: OrderEdits | null | undefined): OrderLine[] {
  if (!edits) return base;
  const removed = new Set(edits.removed);
  const has = (k: string) => Object.prototype.hasOwnProperty.call(edits.qty, k);
  const lines = base.filter((l) => !removed.has(l.key)).map((l) => (has(l.key) ? {...l, qty: edits.qty[l.key]} : l));
  return [...lines, ...edits.added];
}

/** 見積書から作った行のうち、発注書で消したもの（「戻す」に出す） */
export function removedLines(base: OrderLine[], edits: OrderEdits | null | undefined): OrderLine[] {
  if (!edits) return [];
  const removed = new Set(edits.removed);
  return base.filter((l) => removed.has(l.key));
}

/** 行の数を変える。見積書から計算した数に戻したら、直した印を消す */
export function setOrderQty(edits: OrderEdits, line: OrderLine, qty: number): OrderEdits {
  const q = Math.max(0, Math.round(qty * 1000) / 1000);
  if (line.key.startsWith('add:')) return {...edits, added: edits.added.map((l) => (l.key === line.key ? {...l, qty: q} : l))};
  const next = {...edits.qty};
  if (Math.abs(q - line.calc) < EPS) delete next[line.key];
  else next[line.key] = q;
  return {...edits, qty: next};
}

/** 見積書から作った行の数を delta だけ増やす（発注書で直した数があれば、その数から） */
export function bumpOrderQty(edits: OrderEdits, line: OrderLine, delta: number): OrderEdits {
  const now = Object.prototype.hasOwnProperty.call(edits.qty, line.key) ? edits.qty[line.key] : line.calc;
  return setOrderQty(edits, line, now + delta);
}

export function removeOrderLine(edits: OrderEdits, line: OrderLine): OrderEdits {
  if (line.key.startsWith('add:')) return {...edits, added: edits.added.filter((l) => l.key !== line.key)};
  const next = {...edits.qty};
  delete next[line.key];
  return {...edits, qty: next, removed: edits.removed.includes(line.key) ? edits.removed : [...edits.removed, line.key]};
}

export function restoreOrderLine(edits: OrderEdits, key: string): OrderEdits {
  return {...edits, removed: edits.removed.filter((k) => k !== key)};
}

/** 発注書で足す行（部材リストから選んだ部材・手入力）。同じ部材がもう足してあれば数を足す */
export function addOrderLine(edits: OrderEdits, row: Pick<Row, 'refId' | 'maker' | 'code' | 'name' | 'unit' | 'qty' | 'price' | 'listPrice' | 'pieceLengthM'>): OrderEdits {
  const same = row.refId ? edits.added.find((l) => l.refId === row.refId) : undefined;
  if (same) return {...edits, added: edits.added.map((l) => (l === same ? {...l, qty: l.qty + row.qty} : l))};
  const r = {kind: 'material' as const, price: row.price, listPrice: row.listPrice};
  const line: OrderLine = {
    key: uid('add:'),
    refId: row.refId,
    maker: row.maker.trim(),
    code: row.code.trim(),
    name: row.name.trim(),
    unit: unitOf(row, row.pieceLengthM > 0),
    qty: row.qty,
    calc: 0,
    lengthMm: 0,
    photos: [],
    price: shikiriPrice(r),
    listPrice: listPriceOf(r),
    warn: '',
  };
  return {...edits, added: [...edits.added, line]};
}

/** 発注書で足した部材を1つ減らす（0 で行を消す）。部材を選ぶ画面の − */
export function removeOneOrderLine(edits: OrderEdits, refId: string): OrderEdits {
  const same = edits.added.find((l) => l.refId === refId);
  if (!same) return edits;
  return same.qty > 1
    ? {...edits, added: edits.added.map((l) => (l === same ? {...l, qty: l.qty - 1} : l))}
    : {...edits, added: edits.added.filter((l) => l !== same)};
}

// ---------------------------------------------------------------- 仕切り計算表の切って使う部材

/** 仕切り計算表で、発注書の本数で数える部材（1本の長さのある部材）。rowIds＝その見積書の行（箇所の行の金額には入れない）、lines＝発注する行、amount＝その金額（仕切価格×本数） */
export type ShikiriBars = {rowIds: Set<string>; lines: OrderLine[]; amount: number};

/**
 * 仕切り計算表の、切って使う部材（手すり BD-134・ベースプレートなど1本の長さのある部材）の数と金額：発注書と同じ本数
 * （箇所をまたいで使う長さを合算した 4000mm・2000mm の本数、余りが少ないときの1本、発注書で直した数・消した行も）。
 * ユーザーの指示「仕切り計算票では、部材が0.6本などの計算になっているが、1本まるまる送るようになるため、1本単位でお願いします」
 * 「合算して1本となる。0.3本が2箇所でも1本」・答え「発注書と同じ本数」2026-11-12（前は見積書と同じ 0.6本×仕切価格）。
 * 発注書で足した行（見積書にない部材）は入れない。金額は1行ずつ1円単位に四捨五入（箇所の行と同じ）
 */
export function shikiriBars(job: Pick<Job, 'places'> & {order?: OrderEdits | null}, materials: Material[], rates: EstimateRates): ShikiriBars {
  const base = orderBaseLines(job, materials, rates).filter((l) => l.lengthMm > 0);
  const rowIds = new Set(base.flatMap((l) => l.src ?? []));
  const edits = job.order ? {...job.order, added: []} : null;
  const lines = orderedLines(applyOrderEdits(base, edits));
  const amount = lines.reduce((n, l) => n + roundYen(l.price * l.qty), 0);
  return {rowIds, lines, amount};
}

/**
 * 仕切り計算表の箇所の表の行に、発注書の本数（1本単位）を割りあてる（数量の下に「発注 1本」と見せるだけ。金額は使った分＝rowAmount。
 * ユーザーの指示「請求書は、使った本数分（0.6本使ったなら、0.6本分の仕切り票となる」2026-11-12）。
 * 発注書の1行（箇所をまたいで合算した本数）は、その部材をいちばん初めに使う行（箇所の順・行の順）に入れ、同じ部材のほかの行は within にその行を書く
 */
export type BarRow = {lines: OrderLine[]; amount: number; within: {rowId: string; place: string} | null};

export function barRowMap(job: Pick<Job, 'places'>, bars: ShikiriBars): Map<string, BarRow> {
  const at = new Map<string, {i: number; place: string}>();
  job.places.forEach((p, pi) => p.rows.forEach((r, ri) => at.set(r.id, {i: pi * 100000 + ri, place: p.name || '箇所'})));
  const out = new Map<string, BarRow>();
  for (const id of bars.rowIds) out.set(id, {lines: [], amount: 0, within: null});
  for (const l of bars.lines) {
    const src = (l.src ?? []).filter((id) => out.has(id) && at.has(id)).sort((a, b) => at.get(a)!.i - at.get(b)!.i);
    if (src.length === 0) continue;
    const home = out.get(src[0])!;
    home.lines.push(l);
    home.amount += roundYen(l.price * l.qty);
  }
  // 金額を入れていない行は、同じ部材の金額を入れた行を指す
  for (const l of bars.lines) {
    const src = (l.src ?? []).filter((id) => out.has(id) && at.has(id)).sort((a, b) => at.get(a)!.i - at.get(b)!.i);
    for (const id of src.slice(1)) {
      const row = out.get(id)!;
      if (row.lines.length === 0 && !row.within) row.within = {rowId: src[0], place: at.get(src[0])!.place};
    }
  }
  return out;
}

/** 「カット」の列：切って使う長さ（2400mm。2本切るときは 600mm×2） */
export function cutLabel(r: Pick<Row, 'lengthCm' | 'qty' | 'pieceLengthM'>): string {
  if (!(r.lengthCm > 0 && r.pieceLengthM > 0)) return '';
  const mm = Math.round(r.lengthCm * 100) / 10;
  return `${String(mm)}mm${r.qty !== 1 ? `×${num(r.qty, 3)}` : ''}`; // 見積書の算出根拠と同じく mm に桁区切りを付けない
}

/** どこで使うか（写真番号）：「①③」。発注書の画面と印刷に出す */
export const photoLabel = (photos: number[]) => photos.map(circled).join('');

/** 発注する行（数が 0 の行は発注しない） */
export const orderedLines = (lines: OrderLine[]) => lines.filter((l) => l.qty > 0);

/** 単位ごとの合計（「3本・2枚・12個」） */
export function unitTotals(lines: OrderLine[]): string {
  const sums = new Map<string, number>();
  for (const l of orderedLines(lines)) sums.set(l.unit, (sums.get(l.unit) ?? 0) + l.qty);
  return [...sums].map(([u, q]) => `${num(q, 3)}${u}`).join('・');
}

// ---------------------------------------------------------------- 販売受注簿へ渡す

/** 販売受注簿作成ツールへ渡す内容を置く場所（同じサイトなので、この端末の localStorage で渡せる） */
export const HACCHU_IMPORT_KEY = 'taiyo-hacchu-import-v1';
/** 販売受注簿作成ツール（太陽ポータルと同じサイトの /taiyo-hacchu-scan/） */
export const HACCHU_PATH = '/taiyo-hacchu-scan/';

export type HacchuItem = {
  productName: string;
  maker: string;
  modelNumber: string; // 品番
  quantity: number; // 1以上の整数（販売受注簿の数量は整数）
  unit: string;
  listPrice: number; // 定価（税抜・1つあたり）。分からなければ 0
  cost: number; // 仕切り（税抜・1つあたり）。分からなければ 0
  note: string;
};

export type HacchuImport = {
  kind: 'taiyo-jutaku-order';
  v: 1;
  createdAt: number;
  title: string; // 何の発注か（「山田様邸 住宅改修」）
  customerName: string;
  furigana: string; // フリガナ（申請書の欄）
  address: string;
  tel: string; // 電話番号（申請書の欄）
  requester: string; // 依頼者名＝ケアマネジャー（理由書の作成者の氏名）
  deliveryDate: string; // 納品予定日＝施工日 'YYYY-MM-DD'（なければ空）
  sales: string; // 営業担当（名字）
  supplier: string; // 発注先
  items: HacchuItem[];
};

/**
 * 販売受注簿へ渡す内容。お客様のフリガナ・電話番号・依頼者名（ケアマネジャー）・納品予定日（施工日）も渡す
 * （ユーザーの答え「すべてお願いします」2026-10-28。受け取る側は taiyo-hacchu-scan の jutakuImportPages。前の版の受注簿は知らない項目を使わないだけ）
 */
export function hacchuImport(job: Pick<Job, 'customer' | 'suffix' | 'address' | 'staff'> & Partial<Pick<Job, 'date' | 'shinsei'>>, lines: OrderLine[], edits: OrderEdits | null | undefined): HacchuImport {
  const customer = job.customer.trim();
  return {
    kind: 'taiyo-jutaku-order',
    v: 1,
    createdAt: Date.now(),
    title: `${customer ? `${customer}${job.suffix || '様'} ` : ''}住宅改修`,
    customerName: customer,
    furigana: (job.shinsei?.kana ?? '').trim(),
    address: job.address.trim(),
    tel: (job.shinsei?.phone ?? '').normalize('NFKC').trim(),
    requester: (job.shinsei?.reasonName ?? '').trim(),
    deliveryDate: /^\d{4}-\d{2}-\d{2}$/.test(job.date ?? '') ? job.date! : '',
    sales: staffShort(job.staff),
    supplier: edits?.supplier.trim() ?? '',
    items: orderedLines(lines).map((l) => ({
      productName: l.name || l.code,
      maker: l.maker,
      modelNumber: l.code,
      quantity: Math.max(1, Math.ceil(l.qty - EPS)),
      unit: l.unit,
      listPrice: l.listPrice,
      cost: l.price,
      note: '', // 販売受注簿の備考。計算の説明は渡さない
    })),
  };
}
