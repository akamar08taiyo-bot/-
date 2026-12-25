import {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {ShinseiPages} from '../components/ShinseiPreview.tsx';
import {estimateBaseName, estimatePreview} from '../estimateBook.ts';
import type {EstimateField} from '../estimateBook.ts';
import {printLabels} from '../shinseiPreview.ts';
import type {PvPage, ShinseiField} from '../shinseiPreview.ts';
import type {Sale, Settings} from '../types.ts';
import {saveEstimateBook, useEstimateTemplate} from './estimateFiles.ts';
import {SHINSEI_SHRINK, shrinkStyle} from './shrink.ts';

/** A4縦（210mm）を画面の幅に合わせて縮めて見せる（印刷は原寸。tokutei.css の @media print） */
const A4_WIDTH_PX = (210 / 25.4) * 96;
const MM = 96 / 25.4;
/** 原本の印刷の余白（左 17mm・右 10mm・上 14mm・下 8mm）の内側に、1枚に収まる大きさで描く */
const INNER = {w: (210 - 17 - 10) * MM, h: (297 - 14 - 8) * MM};
/**
 * 申請書は A4 の紙いっぱいに（ユーザーの指示「印刷が小さくならないようにする。a4用紙いっぱいにする」2026-12-06。前は見積書と同じ余白で、紙の幅の 82% だった）。
 * 紙の余白は 6mm（tokutei.css の .est-sheet.est-wide。ふつうのプリンターが刷れない端は 4〜5mm）。見積書は会社の原本の余白のまま
 */
const INNER_WIDE = {w: (210 - 12) * MM, h: (297 - 14) * MM};
/**
 * そのうえで、紙のまん中を基点に全体をほんの少し小さくする（shrink.ts。ユーザーの指示「印刷時、ほんの少し全体を小さくする。見積もりや申請書など全て」2026-12-13）。
 * 帳票を入れた箱は、紙の左上から紙の余白（tokutei.css の .est-sheet の padding）だけ内にある：見積書は左 17mm・上 14mm、申請書は 6mm ずつ
 */
const SHRINK = shrinkStyle(210, 297, 17, 14);
const SHRINK_WIDE = shrinkStyle(210, 297, 6, 6, SHINSEI_SHRINK); // 申請書は 92%（「申請書も」2026-12-13）。見積書は 96% のまま

export function useFitZoom(): number {
  const calc = () => Math.min(1, Math.max(0.3, (window.innerWidth - 16) / A4_WIDTH_PX));
  const [zoom, setZoom] = useState(calc);
  useEffect(() => {
    const onResize = () => setZoom(calc());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return zoom;
}

const NONE = new Set<EstimateField>();

/** 見積書（会社の見積書の原本の形）の印刷イメージ。ブラウザの印刷で、そのまま紙・PDF にできる */
export function PrintView({sale, settings, onClose}: {sale: Sale; settings: Settings; onClose: () => void}) {
  const zoom = useFitZoom();
  const template = useEstimateTemplate(true);
  const pages = useMemo(() => (template ? estimatePreview(template, sale, settings) : null), [template, sale, settings]);
  useEffect(() => {
    // PDF に保存するときのファイル名の元になる（「山田 花子様 販売見積書」。Excel と同じ）
    const before = document.title;
    document.title = estimateBaseName(sale);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.title = before;
      window.removeEventListener('keydown', onKey);
    };
  }, [sale, onClose]);
  // 1枚に収まる大きさ（紙の余白の内側。プレビューの紙の余白の分もふくめて。2・3ページ目も1ページ目と同じ大きさ）
  const page = pages?.[0];
  const scale = page ? Math.min(INNER.w / (page.width + 36), INNER.h / (page.height + 36)) : 1;
  return (
    <div className="print-overlay">
      <div className="print-toolbar">
        <span className="font-bold">見積書（A4縦）</span>
        <button type="button" onClick={() => window.print()} className="rounded-md bg-sky-100 px-4 py-2 text-sm font-bold text-sky-900 shadow hover:bg-sky-200">
          🖨 印刷する
        </button>
        <button type="button" onClick={() => void saveEstimateBook(sale, settings)} className="rounded-md bg-emerald-50 px-4 py-2 text-sm font-bold text-emerald-800 shadow hover:bg-emerald-100">
          📗 Excelで保存
        </button>
        <button type="button" onClick={onClose} className="rounded-md border border-white/40 px-4 py-2 text-sm font-bold text-white hover:bg-white/10">
          閉じる
        </button>
      </div>
      <div className="print-root" style={{zoom}}>
        {/* 1ページずつ A4 の紙に（明細が多いときは3ページまで。estimateBook.ts） */}
        {(pages ?? [null]).map((p, i) => (
          <div key={i} className="est-sheet" aria-label={i === 0 ? '見積書の印刷' : `見積書の印刷（${i + 1}ページ目）`}>
            {p && (
              <div className="print-shrink" style={SHRINK}>
                <ShinseiPages<EstimateField> pages={[p]} missing={NONE} active={null} label={() => ''} onOpen={() => undefined} title="見積書" print fixedScale={scale} />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const NO_FIELDS = new Set<ShinseiField>();

/**
 * 申請書の印刷イメージ（ユーザーの指示「申請書をEXCEL保存の横に、印刷ボタンを設置する」2026-10-26）。画面のプレビューと同じページ（Excel に保存するときと同じ書き込みをしたシート）を、
 * 1ページずつ A4 縦の紙の余白の内側に入る大きさで描く。ブラウザの印刷で、そのまま紙・PDF にできる
 */
export function ShinseiPrintView({pages, title, onClose, onExcel, photo = false}: {pages: PvPage[]; title: string; onClose: () => void; onExcel: () => void; photo?: boolean}) {
  const zoom = useFitZoom();
  useEffect(() => {
    // PDF に保存するときのファイル名の元になる
    const before = document.title;
    document.title = title;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.title = before;
      window.removeEventListener('keydown', onKey);
    };
  }, [title, onClose]);
  // 印刷するページ：初めは1枚目（事前申請書）だけ（ユーザーの指示「申請書印刷の場合は、１枚目のみ印刷、デフォルトは」2026-10-26）。
  // ほかのページもチェックで足せる。外したページは画面では薄く、印刷には出さない。
  // photo（特定福祉用具写真のタブ）は写真用紙だけなので、初めから全部（みやこ町は商品ごとに1枚）
  const [picked, setPicked] = useState<Set<number>>(() => new Set(photo ? pages.map((_, i) => i) : [0]));
  const last = Math.max(-1, ...picked);
  // チェックの名前は「3枚目」ではなく書類の名前（委任状など）で、チェックを入れるとそのページへ飛ぶ（ユーザーの指示「特定福祉用具の場合も委任状と出す
  // 印刷しやすいようにする」2026-12-25。住宅改修の申請書の印刷 ShinseiPrint.tsx と同じ）
  const labels = useMemo(() => printLabels(pages), [pages]);
  const overlayRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const sheetRefs = useRef<(HTMLDivElement | null)[]>([]);
  /** 上の帯に隠れないよう、その下に出す */
  const jumpTo = (i: number) => {
    const box = overlayRef.current;
    const el = sheetRefs.current[i];
    if (!box || !el) return;
    const top = box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - (barRef.current?.offsetHeight ?? 0) - 8;
    box.scrollTo({top: Math.max(0, top), behavior: 'smooth'});
  };
  const toggle = (i: number) => {
    const on = !picked.has(i);
    setPicked((c) => {
      const next = new Set(c);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
    if (on) jumpTo(i);
  };
  // 案件の画面（印刷しない main の中）から開くので、body の直下に出す（main ごと印刷から外れないように）
  return createPortal(
    <div ref={overlayRef} className="print-overlay">
      <div ref={barRef} className="print-toolbar">
        <span className="font-bold">{photo ? '写真用紙' : '申請書'}（A4縦）</span>
        <button
          type="button"
          onClick={() => window.print()}
          disabled={picked.size === 0}
          className="rounded-md bg-sky-100 px-4 py-2 text-sm font-bold text-sky-900 shadow hover:bg-sky-200 disabled:cursor-not-allowed disabled:opacity-40"
        >
          🖨 印刷する
        </button>
        {pages.length > 1 && (
          <span role="group" aria-label="印刷するページ" className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-base">
            {pages.map((p, i) => (
              <label
                key={i}
                className={`flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 ${picked.has(i) ? 'bg-white/20 ring-1 ring-white/60' : 'hover:bg-white/10'}`}
                title={`${i + 1}枚目：${p.sheet.trim()}`}
              >
                <input type="checkbox" checked={picked.has(i)} onChange={() => toggle(i)} className="h-5 w-5 shrink-0" />
                {labels[i]}
              </label>
            ))}
          </span>
        )}
        <button type="button" onClick={onExcel} className="rounded-md bg-emerald-50 px-4 py-2 text-sm font-bold text-emerald-800 shadow hover:bg-emerald-100">
          📗 Excelで保存
        </button>
        <button type="button" onClick={onClose} className="rounded-md border border-white/40 px-4 py-2 text-sm font-bold text-white hover:bg-white/10">
          閉じる
        </button>
      </div>
      <div className="print-root" style={{zoom}}>
        {pages.map((p, i) => (
          <div
            key={i}
            ref={(el) => {
              sheetRefs.current[i] = el;
            }}
            className={`est-sheet est-wide ${picked.has(i) ? '' : 'est-skip'} ${i === last ? 'est-last' : ''}`}
            aria-label={`申請書の印刷（${labels[i]}）`}
          >
            <div className="print-shrink" style={SHRINK_WIDE}>
              <ShinseiPages pages={[p]} missing={NO_FIELDS} active={null} label={() => ''} onOpen={() => undefined} title="申請書" print fixedScale={Math.min(INNER_WIDE.w / (p.width + 36), INNER_WIDE.h / (p.height + 36))} />
            </div>
          </div>
        ))}
      </div>
    </div>,
    document.body,
  );
}
