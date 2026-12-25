import {useEffect, useRef, useState} from 'react';
import type {PointerEvent as ReactPointerEvent, ReactNode} from 'react';
import type {CatalogProduct, PdfText} from '../catalogItems.ts';
import type {SaleItem} from '../types.ts';
import {codeKey} from '../catalog.ts';
import {saleVariant, variantMark} from './catalogMarker.ts';
import type {MarkItem} from './catalogMarker.ts';
import {DPI} from './catalogPdf.ts';

/**
 * カタログの印刷の「🔲 枠で囲む」（ユーザーの指示「カタログを丸で囲むボタンをつくる。印刷ボタンと並行して作成する」2026-11-02。
 * 同じ日に「丸でかこむは、しかくでわくがこみに変更」で丸から四角の枠に）。
 * 枠はページの絵に対する割合（0〜1）で持つので、画面の大きさ・印刷の大きさが変わっても同じ所に出る。印刷にもそのまま出る（赤い線）。
 * 初めて押したときは、見積もりの商品（品番が合うもの）のカタログの囲み（CatalogProduct.box）に枠を付ける。ページの上をなぞると枠を足せる。
 * 枠を押すと選べて、右上の ✕ か Delete で消す。Ctrl+Z で1つ前に戻す（消した枠も戻る）。
 * 枠と一緒に、その品番と色の字に黄色のマーカーを引く（kind: 'marker'。位置は catalogMarker.ts。
 * ユーザーの指示「枠が込みだけでなく、該当の商品とカラーの部分に黄色でマーカーをひく」2026-12-25）。マーカーも枠と同じく選んで消せる
 */
export type Mark = {x: number; y: number; w: number; h: number; kind?: 'marker'};
export type Marks = Record<string, Mark[]>; // カタログのページのファイル名ごと

/**
 * 印刷の画面を閉じて開き直しても、同じ見積もりなら枠を残す（アプリを開いているあいだだけ。保存はしない）。
 * key は見積もりの商品（品番・名前）。商品を変えたら、前の商品の枠・マーカーは出さずに付け直す
 */
export type MarkMemory = {key: string; marks: Marks; done: string[]}; // done：自動の枠・マーカーを付け終えたページ
const memory = new Map<string, MarkMemory>();
export const marksKey = (items: MarkItem[]) => JSON.stringify(items.map((i) => [i.code, i.name, i.variantLabel ?? '']));
export const rememberedMarks = (saleId: string, key: string): MarkMemory => {
  const m = memory.get(saleId);
  return m?.key === key ? m : {key, marks: {}, done: []};
};
export const rememberMarks = (saleId: string, m: MarkMemory) => memory.set(saleId, m);

/**
 * 枠はページの絵のふちから少し内側までにする（EDGE＝絵の幅・高さの 1.5%。A4 でおよそ 3〜4mm）。
 * ふちにぴったりだと、線の半分が絵の外で切れ、さらにプリンターの印刷できない余白に入って、枠の1辺が出なかった
 * （ユーザーの報告「印刷したら、印鑑（枠）がきれています」2026-12-02。p.37 の安寿 FS フィットの囲みはページの右のふちまであった）
 */
export const EDGE = 0.015;
const inside = (v: number) => Math.min(1 - EDGE, Math.max(EDGE, v));
/** 枠をふちの内側に収める（自動の枠・なぞった枠・前に作った枠のどれも） */
export const keepInside = (m: Mark): Mark => {
  const x = inside(m.x);
  const y = inside(m.y);
  return {x, y, w: Math.max(0, inside(m.x + m.w) - x), h: Math.max(0, inside(m.y + m.h) - y)};
};

/** 見積もりの商品の、カタログのページの囲みに合わせた枠（品番が合う商品だけ）。囲みより少し（3pt）大きく */
export function saleMarks(items: Pick<SaleItem, 'code'>[], products: CatalogProduct[], natural: (page: number) => {w: number; h: number} | null, fileOf: (page: number) => string | null): Marks {
  const codes = new Set(items.map((i) => codeKey(i.code)).filter(Boolean));
  const out: Marks = {};
  if (!codes.size) return out;
  const k = DPI / 72;
  for (const p of products) {
    if (!p.box || !p.variants.some((v) => codes.has(codeKey(v.code)))) continue;
    const size = natural(p.page);
    const file = fileOf(p.page);
    if (!size || !file) continue;
    const padX = 3;
    const padY = 3;
    const x = ((p.box.x - padX) * k) / size.w;
    const y = ((p.box.y - padY) * k) / size.h;
    const r = ((p.box.x + p.box.w + padX) * k) / size.w;
    const b = ((p.box.y + p.box.h + padY) * k) / size.h;
    (out[file] ??= []).push(keepInside({x, y, w: r - x, h: b - y}));
  }
  return out;
}

/** 見積もりの商品の、このページの品番・色のマーカー（字より少し大きく）。items はページの文字（loadCatalogItems） */
export function saleMarkers(items: MarkItem[], products: CatalogProduct[], page: number, text: PdfText[], size: {w: number; h: number}): Mark[] {
  const k = DPI / 72;
  const out: Mark[] = [];
  for (const i of items) {
    const f = saleVariant(i, products);
    if (!f?.variant || f.product.page !== page) continue;
    const m = variantMark(text, f.product, f.variant);
    for (const b of f.codeOnly ? m.code : [...m.code, ...m.words]) {
      const mark: Mark = {kind: 'marker', x: ((b.x - 0.8) * k) / size.w, y: ((b.y - 0.2) * k) / size.h, w: ((b.w + 1.6) * k) / size.w, h: ((b.h + 0.4) * k) / size.h};
      if (!out.some((o) => Math.abs(o.x - mark.x) < 0.001 && Math.abs(o.y - mark.y) < 0.001)) out.push(mark);
    }
  }
  return out;
}

/** マーカーを引けない・品番だけに引いた商品の知らせ（ページごと） */
export const saleMarkNotes = (items: MarkItem[], products: CatalogProduct[]) =>
  items.flatMap((i) => {
    const f = saleVariant(i, products);
    return f?.note ? [{page: f.product.page, note: f.note}] : [];
  });

/**
 * ページの絵に重ねる枠とマーカー。on（枠で囲むがオン）のときは、なぞると枠を足す・押すと選ぶ。オフのときは見るだけ（押せない）。
 * children はページの絵（img）。この箱の大きさ＝絵の大きさ
 */
export function MarkLayer({
  marks,
  on,
  onChange,
  selected,
  onSelect,
  label,
  children,
}: {
  marks: Mark[];
  on: boolean;
  onChange: (marks: Mark[]) => void;
  selected: number | null;
  onSelect: (i: number | null) => void;
  label: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<Mark | null>(null);
  const start = useRef<{x: number; y: number} | null>(null);
  const at = (e: ReactPointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return {x: inside((e.clientX - r.left) / r.width), y: inside((e.clientY - r.top) / r.height)};
  };
  // 枠・マーカーそれぞれの中の何番目か（読み上げの名前）
  const numberOf = (i: number) => marks.slice(0, i + 1).filter((o) => o.kind === marks[i].kind).length;
  const rect = (a: {x: number; y: number}, b: {x: number; y: number}): Mark => ({x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y)});
  return (
    <div
      ref={box}
      className={`cat-mark-box relative h-full w-full ${on ? 'cursor-crosshair touch-none select-none' : ''}`}
      aria-label={label}
      onPointerDown={(e) => {
        if (!on || e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = at(e);
        onSelect(null);
      }}
      onPointerMove={(e) => {
        if (start.current) setDraft(rect(start.current, at(e)));
      }}
      onPointerUp={(e) => {
        const s = start.current;
        start.current = null;
        setDraft(null);
        if (!s) return;
        const m = rect(s, at(e));
        // 押しただけ・小さすぎる（紙の 2% より小さい）ときは足さない
        if (m.w < 0.02 || m.h < 0.015) return;
        onChange([...marks, m]);
        onSelect(marks.length);
      }}
      onPointerCancel={() => {
        start.current = null;
        setDraft(null);
      }}
    >
      {children}
      {/* 黄色のマーカー：絵と掛け合わせて、下の字がそのまま読めるように（掛け合わせできないプリンターでも読める薄さ） */}
      <svg className="cat-marker-layer pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        {marks.map((m, i) => m.kind === 'marker' && <rect key={i} x={m.x * 100} y={m.y * 100} width={m.w * 100} height={m.h * 100} fill="#ffe600" fillOpacity={0.6} data-marker="" />)}
      </svg>
      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
        {/* マーカーの押す所（オンのときだけ）。選ぶと枠と同じだいだい色の線 */}
        {on &&
          marks.map(
            (m, i) =>
              m.kind === 'marker' && (
                <rect
                  key={i}
                  x={m.x * 100}
                  y={m.y * 100}
                  width={m.w * 100}
                  height={m.h * 100}
                  fill="transparent"
                  stroke={selected === i ? '#f97316' : 'transparent'}
                  strokeWidth={selected === i ? 2 : 6}
                  vectorEffect="non-scaling-stroke"
                  className="cat-mark-ui cursor-pointer"
                  style={{pointerEvents: 'all'}}
                  role="button"
                  aria-label={`マーカー ${numberOf(i)}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelect(i);
                  }}
                />
              ),
          )}
        {[...marks, ...(draft ? [draft] : [])].map((raw, i) => {
          if (raw.kind === 'marker') return null;
          const m = keepInside(raw);
          const isDraft = draft && i === marks.length;
          return (
            <g key={i}>
              {/* 押しやすいように、見えない太い線を重ねる（オンのときだけ押せる） */}
              {!isDraft && on && (
                <rect
                  x={m.x * 100}
                  y={m.y * 100}
                  width={m.w * 100}
                  height={m.h * 100}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={16}
                  vectorEffect="non-scaling-stroke"
                  className="cat-mark-ui cursor-pointer"
                  style={{pointerEvents: 'stroke'}}
                  role="button"
                  aria-label={`枠 ${numberOf(i)}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelect(i);
                  }}
                />
              )}
              <rect
                x={m.x * 100}
                y={m.y * 100}
                width={m.w * 100}
                height={m.h * 100}
                fill="none"
                stroke={selected === i && on ? '#f97316' : '#e11d48'}
                strokeWidth={3.5}
                strokeDasharray={isDraft ? '6 4' : undefined}
                vectorEffect="non-scaling-stroke"
                data-mark=""
              />
            </g>
          );
        })}
      </svg>
      {on && selected !== null && marks[selected] && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            onChange(marks.filter((_, j) => j !== selected));
            onSelect(null);
          }}
          className="cat-mark-ui absolute grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-rose-600 text-sm font-bold text-white shadow"
          style={{left: `${(marks[selected].x + marks[selected].w) * 100}%`, top: `${marks[selected].y * 100}%`}}
          aria-label={`${marks[selected].kind === 'marker' ? 'マーカー' : '枠'}を消す`}
          title={`${marks[selected].kind === 'marker' ? 'マーカー' : '枠'}を消す（Delete）`}
        >
          ✕
        </button>
      )}
    </div>
  );
}

/**
 * 「🔲 枠で囲む」のボタンの見た目：黄色（ユーザーの指示「丸のボタンは黄色」2026-11-02）。オンのときは少し濃い黄色と枠。big は左の大きなボタン（印刷するの上）
 */
export function MarkToggle({on, onClick, big = false}: {on: boolean; onClick: () => void; big?: boolean}) {
  const tone = on ? 'border-amber-400 bg-yellow-200 text-amber-950 ring-2 ring-amber-400' : 'border-yellow-300 bg-yellow-100 text-amber-900 hover:bg-yellow-200';
  if (big)
    return (
      <button type="button" aria-pressed={on} onClick={onClick} className={`flex h-20 w-44 flex-col items-center justify-center gap-1 rounded-xl border text-lg font-bold shadow-lg ${tone}`}>
        <span aria-hidden="true" className="text-2xl leading-none">🔲</span>
        <span className="sr-only">🔲 </span>枠で囲む
      </button>
    );
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`rounded-md border px-4 py-2.5 text-base font-bold shadow ${tone}`}>
      🔲 枠で囲む
    </button>
  );
}

/** 選んだ枠を Delete・Backspace で消す・Ctrl+Z で1つ前に戻す（字を打つ欄にいるときは何もしない） */
export function useMarkKeys(on: boolean, onDelete: () => void, onUndo: () => void) {
  const fns = useRef({onDelete, onUndo});
  fns.current = {onDelete, onUndo};
  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select')) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        fns.current.onDelete();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        fns.current.onUndo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [on]);
}
