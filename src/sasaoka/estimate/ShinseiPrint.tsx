// 住宅改修申請書の印刷（ユーザーの指示「申請書を保存、まとめて保存、印刷ボタンを並びで表示する」2026-10-26）。
// 申請書のタブのプレビューと同じページ（Excel に保存するときと同じ書き込みをしたシート）を、1ページずつ A4 の紙の余白の内側に入る大きさで描く。
// ブラウザの印刷で、そのまま紙・PDF にできる。初めは1枚目（事前申請書）だけ印刷し、ほかのページはチェックで足す
// （特定福祉用具の申請書の印刷と同じ。ユーザーの指示「申請書印刷の場合は、１枚目のみ印刷、デフォルトは」2026-10-26）。
// チェックの名前は「1枚目」ではなく書類の名前（申請書・委任状・平面図・写真①…）。チェックを入れるとそのページへ飛ぶ（2026-11-04）
import {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Btn} from '../components/ui.tsx';
import {SHINSEI_SHRINK, shrinkStyle} from '../print/shrink.ts';
import {printLabels} from '../shinseiPreview.ts';
import type {PvPage} from '../shinseiPreview.ts';
import type {ShinseiMarks} from '../types.ts';
import {paper, ShinseiPages} from './ShinseiPreview.tsx';
import type {PreviewPhotos, PreviewPlan} from './ShinseiPreview.tsx';

const MM = 96 / 25.4;
/** 申請書・理由書の印刷の紙の余白（mm） */
const PRINT_MARGIN = 6;
const NO_MARKS = {} as ShinseiMarks;

/**
 * book は書類の名前（見出し・各ページの名前）。理由書のタブの印刷にも使う（ユーザーの指示「基本的な並びは、申請書をEXCELで保存、申請書（見積書を印刷）、削除」2026-10-28）。
 * 理由書は2ページで1つの書類なので、初めから全部のページを印刷する（all）
 */
export function ShinseiPrint({
  pages,
  title,
  photos,
  plan,
  onClose,
  book = '申請書',
  all = false,
  landscape = false,
}: {
  pages: PvPage[];
  title: string;
  photos?: PreviewPhotos;
  plan?: PreviewPlan;
  onClose: () => void;
  book?: string;
  all?: boolean;
  landscape?: boolean;
}) {
  // A4 の紙いっぱいに印刷する（ユーザーの指示「印刷が小さくならないようにする。a4用紙いっぱいにする」2026-12-06）。
  // 紙の余白は 6mm（PRINT_MARGIN。ふつうのプリンターが刷れない端は 4〜5mm）。前は 11〜12mm で、申請書は紙の幅の 82% だった。
  // 帳票は余白の内側より 1mm ずつ小さく収める（sasaoka.css の .shinsei-sheet の高さ＝紙 − 余白×2 − 2mm より低く）
  const pageWidth = (landscape ? 297 : 210) * MM;
  const innerWidth = pageWidth - (PRINT_MARGIN * 2 + 2) * MM;
  const innerHeight = ((landscape ? 210 : 297) - (PRINT_MARGIN * 2 + 4)) * MM;
  // そのうえで、紙のまん中を基点に全体をほんの少し小さくする（print/shrink.ts。ユーザーの指示「印刷時、ほんの少し全体を小さくする。見積もりや申請書など全て」2026-12-13）。
  // 帳票を入れた箱は、画面の紙でも印刷でも紙の左上から余白（PRINT_MARGIN）だけ内にある。形・改行は変えない（transform で縮めるだけ）
  // 申請書は 92%（「申請書も」2026-12-13）、理由書は 96% のまま
  const shrink = shrinkStyle(landscape ? 297 : 210, landscape ? 210 : 297, PRINT_MARGIN, PRINT_MARGIN, book === '理由書' ? undefined : SHINSEI_SHRINK);
  const fit = () => Math.min(1, Math.max(0.3, (window.innerWidth - 16) / pageWidth));
  const [zoom, setZoom] = useState(fit);
  const [picked, setPicked] = useState<Set<number>>(() => new Set(all ? pages.map((_, i) => i) : [0]));
  useEffect(() => {
    // PDF に保存するときのファイル名の元になる（「山田花子様住宅改修申請書」。Excel と同じ）
    const before = document.title;
    document.title = title;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onResize = () => setZoom(fit());
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    // 印刷のあいだはアプリの画面（#root）を出さない（sasaoka.css。中の main は no-print でも、外の min-h-screen の箱が白紙の1枚目になった）
    document.documentElement.classList.add('shinsei-printing');
    return () => {
      document.documentElement.classList.remove('shinsei-printing');
      document.title = before;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [title, onClose, pageWidth]);
  const last = Math.max(-1, ...picked);
  // ページの名前（申請書・委任状・平面図・写真① など。shinseiPreview.ts の printLabels）
  const labels = useMemo(() => printLabels(pages), [pages]);
  const overlayRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const sheetRefs = useRef<(HTMLDivElement | null)[]>([]);
  /** チェックを入れたページへ飛ぶ（ユーザーの指示「チェックを入れたら、チェックしたページにとべるようにする」2026-11-04）。上の帯に隠れないよう、その下に出す */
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
  // 様邸の画面（印刷しない main の中）から開くので、body の直下に出す（main ごと印刷から外れないように）
  return createPortal(
    <div ref={overlayRef} className="print-overlay">
      <style>{`@media print { @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: ${PRINT_MARGIN}mm; } }`}</style>
      {/* 上の帯の中身はまん中に寄せる（ユーザーの指示「赤枠の部分を中央にもってくる」2026-10-28。前は 申請書（A4縦）・ページのチェックが左の端、印刷する・閉じるが右の端） */}
      <div ref={barRef} className="print-toolbar justify-center">
        <div className="text-sm font-bold">{book}（A4{landscape ? '横' : '縦'}）</div>
        {pages.length > 1 && (
          <span role="group" aria-label="印刷するページ" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {pages.map((p, i) => (
              <label key={p.sheet} className="flex items-center gap-1" title={`${i + 1}枚目：${p.sheet.trim()}`}>
                <input type="checkbox" checked={picked.has(i)} onChange={() => toggle(i)} className="h-4 w-4" />
                {labels[i]}
              </label>
            ))}
          </span>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Btn color="softSky" onClick={() => window.print()} disabled={picked.size === 0} className="!px-5 !text-base">
            🖨 印刷する
          </Btn>
          <Btn color="white" onClick={onClose} className="!px-5 !text-base">
            ✕ 閉じる
          </Btn>
        </div>
      </div>
      <div className="print-root" style={zoom < 1 ? {zoom} : undefined}>
        {pages.map((p, i) => {
          const pp = paper(p);
          const scale = Math.min(innerWidth / pp.width, innerHeight / pp.height);
          return (
            <div
              key={p.sheet}
              ref={(el) => {
                sheetRefs.current[i] = el;
              }}
              className={`shinsei-sheet ${landscape ? 'shinsei-landscape' : ''} ${picked.has(i) ? '' : 'shinsei-skip'} ${i === last ? 'shinsei-last' : ''}`}
              aria-label={`${book}の印刷（${labels[i]}）`}
            >
              <div className="print-shrink" style={shrink}>
                <ShinseiPages pages={[p]} missing={{}} active={null} marks={NO_MARKS} label={() => ''} onOpen={() => undefined} onToggle={() => undefined} photos={photos} plan={plan} title={book} print fixedScale={scale} />
              </div>
            </div>
          );
        })}
      </div>
    </div>,
    document.body,
  );
}
