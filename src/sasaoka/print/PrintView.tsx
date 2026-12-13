import type {MonthPlan, PlanRow, PlanSums} from '../salesPlan.ts';
import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import type {CSSProperties, ReactNode} from 'react';
import {cutToLength, estimateQty, isBlankRow, jobName, jobTotals, monthSummary, placeTotals, rowAmount, shikiriPrice, taxFormula} from '../calc.ts';
import type {MonthSummary} from '../calc.ts';
import {FORM_INFO, insurerLabel, jobForm, offEstimate} from '../estimateForms.ts';
import {cutLabel} from '../order.ts';
import {laborForText, laborOwner} from '../rows.ts';
import type {AppData, Job, Material, Settings} from '../types.ts';
import {dateLabel, monthEnd, monthLabel, num, shortDate, staffShort, todayIso, yen} from '../util.ts';
import {Btn} from '../components/ui.tsx';
import {estimateDateOf, useDocMeta} from './docMeta.ts';
import type {DocMeta} from './docMeta.ts';
import {KouikiForm, YukuhashiForm} from './EstimateForms.tsx';
import {OrderDoc} from './OrderDoc.tsx';
import {ESTIMATE_SHRINK, PRINT_SHRINK, shrunkMargin} from './shrink.ts';

export type PrintRequest =
  | {kind: 'invoice'; month: string; withDetails: boolean}
  | {kind: 'job'; jobId: string}
  | {kind: 'estimate'; jobId: string}
  | {kind: 'order'; jobId: string} // 見積書の部材の発注書（A4縦）
  | {kind: 'sales'; month: string; plan: MonthPlan}; // 売上見込み（A4縦。salesPlan.ts）

/** 用紙の幅（A4縦 210mm・横 297mm）＋まわりの余白。画面がこれより狭いと、用紙全体が見えるように縮めて見せる */
const pagePx = (mm: number) => (mm / 25.4) * 96 + 16;
/** 用紙の右に置く「印刷する」の列の幅（ボタン＋左右のすき間。sasaoka.css の .print-side と同じ） */
const SIDE_PX = 184;

/** 大きさが変わったら measure を呼ぶ（ResizeObserver のないブラウザは画面の大きさ） */
function useResize(ref: {current: HTMLElement | null}, measure: (el: HTMLElement) => void, deps: unknown[]) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const run = () => measure(el);
    run();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', run);
      return () => window.removeEventListener('resize', run);
    }
    const ro = new ResizeObserver(run);
    ro.observe(el);
    return () => ro.disconnect();
  }, deps);
}

/**
 * 印刷イメージを画面の幅に合わせる倍率（1＝原寸）と、用紙の右に「印刷する」を置けるか（side。原寸の用紙の右にボタンの列が入る幅があるとき。
 * スマホなど狭い画面は上の帯に置く）
 */
function useFitScale(pageMm: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({scale: 1, side: false});
  useResize(
    ref,
    (el) => {
      const w = el.clientWidth;
      const next = {scale: Math.min(1, w / pagePx(pageMm)), side: w >= pagePx(pageMm) + SIDE_PX};
      setFit((f) => (f.scale === next.scale && f.side === next.side ? f : next));
    },
    [pageMm],
  );
  return [ref, fit.scale, fit.side] as const;
}

/** 見積書の用紙（A4横）の端から中身までの余白（mm）。プリンターが印刷できない端（3〜5mm ほど）で切れないように少し残す */
const FORM_EDGE_MM = 6;
/** 何枚にも続く帳票（請求書など）を印刷のときに縮める割合（sasaoka.css の @media print の .print-root の zoom が読む） */
const SHRINK_VAR = {'--print-shrink': PRINT_SHRINK} as CSSProperties;
/** そのときの紙の余白（上・左右・下）。もとは 11mm・11mm・12mm（sasaoka.css の @page）。下は 1mm だけ狭く */
const FLOW_MARGIN = `${shrunkMargin(297, 11)}mm ${shrunkMargin(210, 11)}mm ${Math.round((shrunkMargin(297, 12) - 1) * 100) / 100}mm`;
/**
 * 見積書を A4 の用紙いっぱいに（ユーザーの指示「工事見積書を印刷するときはA４用紙いっぱいに拡大する。余白部分を最低限狭くする（とぎれないようにはする）」2026-10-27）。
 * 前は元の Excel の余白（左 15mm・上 20mm など）のままで、表が用紙の 9 割ほどだった。
 * 用紙ごとに中身（作成日・表・ページ番号）の外の四角を測り、縦横同じ倍率で、用紙の端から FORM_EDGE_MM まで大きくして、まん中に置く
 * （横長の表なので、ふつうは左右が FORM_EDGE_MM になり、上下は同じだけあく）。字の形は変えない。印刷の画面（プレビュー）にも同じように出す。
 * 位置は mm で書く（画面の幅に合わせて縮める zoom と関係なく、印刷と同じになるように）
 */
function useFillFormPages(root: {current: HTMLElement | null}, deps: unknown[]) {
  useLayoutEffect(() => {
    const pages = root.current ? [...root.current.querySelectorAll<HTMLElement>('.form-page')] : [];
    for (const page of pages) {
      const kids = [...page.children].filter((c): c is HTMLElement => c instanceof HTMLElement);
      for (const k of kids) {
        k.style.transform = '';
        k.style.transformOrigin = '';
      }
      if (!page.offsetWidth || kids.length === 0) continue;
      const mm = 297 / page.offsetWidth; // 1px が何 mm か（用紙の幅は 297mm）
      const pageH = page.offsetHeight * mm;
      // ページ番号の段（.fm-foot）は用紙の幅いっぱいの箱なので、箱ではなく字のある所を測る（箱で測ると幅が 297mm になり、大きくならない）
      const pageBox = page.getBoundingClientRect();
      const px = page.offsetWidth / (pageBox.width || 1); // 画面に合わせて縮めた（zoom）分を戻す
      const boxes = kids.map((k) => {
        if (k.offsetWidth < page.offsetWidth * 0.9) return {l: k.offsetLeft, t: k.offsetTop, r: k.offsetLeft + k.offsetWidth, b: k.offsetTop + k.offsetHeight};
        const range = document.createRange();
        range.selectNodeContents(k);
        const r = range.getBoundingClientRect();
        if (!r.width) return null;
        return {l: (r.left - pageBox.left) * px, t: (r.top - pageBox.top) * px, r: (r.right - pageBox.left) * px, b: (r.bottom - pageBox.top) * px};
      });
      const used = boxes.filter((b): b is NonNullable<typeof b> => b !== null);
      if (used.length === 0) continue;
      const x0 = Math.min(...used.map((b) => b.l)) * mm;
      const y0 = Math.min(...used.map((b) => b.t)) * mm;
      const w = Math.max(...used.map((b) => b.r)) * mm - x0;
      const h = Math.max(...used.map((b) => b.b)) * mm - y0;
      if (w <= 0 || h <= 0) continue;
      // 用紙の端まで大きくした大きさから、ほんの少し小さく（shrink.ts。まん中に置くので、用紙のまん中を基点に縮めたのと同じ。2026-12-13）
      const scale = Math.min((297 - 2 * FORM_EDGE_MM) / w, (pageH - 2 * FORM_EDGE_MM) / h) * ESTIMATE_SHRINK;
      // 中身の左上 (x0, y0) を、大きくしたあと用紙のまん中に来る所へ
      const tx = (297 - w * scale) / 2 - x0 * scale;
      const ty = (pageH - h * scale) / 2 - y0 * scale;
      for (const k of kids) {
        k.style.transformOrigin = `${-k.offsetLeft * mm}mm ${-k.offsetTop * mm}mm`;
        k.style.transform = `translate(${tx}mm, ${ty}mm) scale(${scale})`;
      }
      page.dataset.fill = scale.toFixed(3);
    }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}

export function PrintView({request, data, onClose}: {request: PrintRequest; data: AppData; onClose: () => void}) {
  const month = request.kind === 'invoice' || request.kind === 'sales' ? request.month : data.jobs.find((j) => j.id === request.jobId)?.month ?? '';
  // 請求日など（請求書は月ごとに覚える）。見積書の作成日は様邸に持つ見積もり作成日（見積書の画面で入れる）。
  // 請求日を出すのは請求書だけ：明細・発注書の印刷では覚えない（月の途中に明細を印刷した日が、その月の請求書の請求日になっていた）
  const [meta, setMeta] = useDocMeta(request.kind === 'invoice' ? month : '', () => {
    const today = todayIso();
    return today.slice(0, 7) > month ? monthEnd(month) : today;
  });
  // 見積書は A4横（元の Excel と同じ）
  const estJob = request.kind === 'estimate' ? data.jobs.find((j) => j.id === request.jobId) : undefined;
  const form = estJob ? jobForm(estJob, data.settings) : null;
  const [overlayRef, fitScale, side] = useFitScale(request.kind === 'estimate' ? 297 : 210);
  const [actualSize, setActualSize] = useState(false);
  const zoom = actualSize ? 1 : fitScale;
  // 縮めて見せるときは、原寸で組んだ用紙の高さ（transform の前）を測り、縮めたあとの高さだけ場所を取る
  const [rootH, setRootH] = useState(0);
  // 見積書は A4 の用紙いっぱいに（useFillFormPages）
  const rootRef = useRef<HTMLDivElement>(null);
  useFillFormPages(rootRef, [request, data.jobs, data.settings, form]);
  useResize(rootRef, (el) => setRootH(el.offsetHeight), []);
  // 上の帯の高さ（用紙の右の「印刷する」を、帯のすぐ下に止めておく）
  const barRef = useRef<HTMLDivElement>(null);
  const [barH, setBarH] = useState(60);
  useResize(barRef, (el) => setBarH(el.offsetHeight), []);
  // 「印刷する」は見やすい所に大きく（ユーザーの指示「発注書の印刷ボタンは見やすい位置に置く」2026-10-25。前は濃い紺の帯の右上で目立たなかった）：
  // 広い画面は用紙の右の灰色の所の上（スクロールしても見える）、狭い画面（スマホ）は用紙の右に場所がないので上の帯。見積書・請求書の印刷も同じ
  const printButton = (
    <Btn color="softSky" onClick={() => window.print()} className={side ? '!rounded-xl !px-6 !py-4 !text-xl shadow-lg' : '!px-5 !text-base'}>
      🖨 印刷する
    </Btn>
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const title = document.title;
    // PDFに保存するときのファイル名になる
    if (request.kind === 'invoice') document.title = `${data.settings.clientName || '工務店'}様_御請求書_${monthLabel(request.month)}分`;
    else if (request.kind === 'sales') document.title = `住宅改修・特定福祉用具売上表_${monthLabel(request.month)}`;
    else {
      const j = data.jobs.find((x) => x.id === request.jobId);
      if (j && request.kind === 'estimate') document.title = `${FORM_INFO[jobForm(j, data.settings)].title}_${j.customer.trim() || 'お客様'}様`;
      else if (j && request.kind === 'order') document.title = `発注書_${j.customer.trim() || 'お客様'}様`;
      else if (j) document.title = `${data.settings.clientName}仕切り計算表_${jobName(j)}`;
    }
    return () => {
      window.removeEventListener('keydown', onKey);
      document.title = title;
    };
  }, [onClose, request, data.jobs, data.settings]);

  const jobs = useMemo(() => data.jobs.filter((j) => j.shikiri && j.month === month), [data.jobs, month]);
  // 切って使う部材は使った分（0.6本なら0.6本分。仕切り計算表と同じ。2026-11-12）
  const summary = useMemo(() => monthSummary(jobs, data.settings), [jobs, data.settings]);

  let sheets: ReactNode;
  if (request.kind === 'sales') {
    sheets = <SalesPlanDoc month={request.month} plan={request.plan} settings={data.settings} />;
  } else if (request.kind === 'invoice') {
    sheets = (
      <>
        <InvoiceDoc month={request.month} summary={summary} settings={data.settings} meta={meta} />
        {request.withDetails && summary.rows.map(({job}) => <JobDoc key={job.id} job={job} settings={data.settings} materials={data.materials} />)}
      </>
    );
  } else {
    const job = data.jobs.find((j) => j.id === request.jobId);
    sheets = !job ? (
      <div className="sheet">見つかりませんでした</div>
    ) : request.kind === 'order' ? (
      <OrderDoc job={job} data={data} />
    ) : request.kind === 'estimate' ? (
      form === 'kouiki' ? (
        <KouikiForm job={job} settings={data.settings} />
      ) : (
        <YukuhashiForm job={job} settings={data.settings} date={estimateDateOf(job)} />
      )
    ) : (
      <JobDoc job={job} settings={data.settings} materials={data.materials} />
    );
  }

  return (
    <div className="print-overlay" ref={overlayRef}>
      {/* 見積書は A4横で印刷する（この画面を開いているあいだだけ） */}
      {form && <style>{'@media print { @page { size: A4 landscape; margin: 0; } }'}</style>}
      {/* 請求書・発注書・売上表・仕切り計算表（A4縦。何枚にも続く）は、印刷のときだけ全体をほんの少し小さく（shrink.ts。2026-12-13）：
          .print-root を zoom で縮め（sasaoka.css）、紙の余白をその分だけ広げる＝1枚に入る行・改行は前と同じで、紙のまん中を基点に縮めた形になる。
          下の余白は 1mm だけ狭く（zoom では罫線の太さが画素の単位に丸められて、行の高さがぴったり 96% にならない。ちょうど1枚に入っていた行が次の紙へ出ないように） */}
      {!form && <style>{`@media print { @page { size: A4 portrait; margin: ${FLOW_MARGIN}; } }`}</style>}
      <div className="print-toolbar" ref={barRef}>
        <div className="text-sm font-bold">
          {form && estJob ? `見積書（A4横）・${insurerLabel(estJob, data.settings)}「${FORM_INFO[form].title}」` : request.kind === 'order' ? '発注書（A4縦）' : '印刷イメージ（A4縦）'}
          <span className="ml-2 hidden font-normal text-slate-300 sm:inline">印刷の画面で「PDFに保存」を選ぶとPDFにできます</span>
        </div>
        {request.kind === 'invoice' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-1">
              請求日
              <input type="date" value={meta.date} onChange={(e) => setMeta({...meta, date: e.target.value})} className="h-8 rounded bg-white px-1 text-slate-900" />
            </label>
            <label className="flex items-center gap-1">
              請求書番号
              <input value={meta.number} onChange={(e) => setMeta({...meta, number: e.target.value})} className="h-8 w-28 rounded bg-white px-1 text-slate-900" placeholder="任意" />
            </label>
            <label className="flex items-center gap-1">
              お支払期限
              <input type="date" value={meta.due} onChange={(e) => setMeta({...meta, due: e.target.value})} className="h-8 rounded bg-white px-1 text-slate-900" />
            </label>
          </div>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {fitScale < 1 && (
            <button
              type="button"
              onClick={() => setActualSize((v) => !v)}
              className="rounded-md border border-white/40 px-3 py-2 text-sm font-bold text-white hover:bg-white/10"
            >
              {actualSize ? '全体を表示' : '🔍 拡大'}
            </button>
          )}
          {!side && printButton}
          {/* 閉じるは今までどおり右上（印刷するを用紙の右に移しても、探さなくてよいように） */}
          <Btn color="white" onClick={onClose} className="!px-5 !text-base">
            ✕ 閉じる
          </Btn>
        </div>
      </div>
      <div className={side ? 'print-body side' : 'print-body'}>
        {/* 画面の幅が足りないとき（スマホ）は縮めて見せる（印刷するときは CSS で原寸に戻す）。CSS の zoom ではなく transform で縮める：
            zoom だと罫線が画面の1画素より細くならず、35% ほどに縮めると 0.75pt の線が字に比べて3倍ほど太くなって、欄の中の字が線に押し出されていた
            （広域連合の見積書の「内訳書　様式」・改修箇所の欄など。2026-11-17）。transform なら原寸と同じ組み方のまま縮めるので、パソコンで見るのと同じ形になる */}
        <div className="print-zoom" style={zoom < 1 ? {height: rootH * zoom, overflow: 'hidden'} : undefined}>
          <div
            ref={rootRef}
            className="print-root"
            style={{...(form ? null : SHRINK_VAR), ...(zoom < 1 ? {width: `${100 / zoom}%`, transform: `scale(${zoom})`, transformOrigin: '0 0'} : null)}}
          >
            {sheets}
          </div>
        </div>
        {side && (
          <div className="print-side" style={{top: barH + 16}}>
            {printButton}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * 売上見込みの印刷＝「住宅改修・特定福祉用具 売上表」（住宅改修・特定福祉用具を別々に。税抜・消費税・税込）。
 * ユーザーの指示「印刷時の用紙がそっけない。住宅改修・特定福祉用具売上表にする」2026-12-09：題名を変え、発行元・作成日、
 * 3つのまとめ（住宅改修・特定福祉用具・合計）、色の帯の見出し（画面と同じ：住宅改修＝だいだい、特定福祉用具＝青）を足した
 */
function SalesPlanDoc({month, plan, settings: s}: {month: string; plan: MonthPlan; settings: Settings}) {
  const table = (title: string, rows: PlanRow[], sums: PlanSums, status: boolean, tone: 'jutaku' | 'tokutei', done: string) => (
    <section className={`plan-sec ${tone}`}>
      <h3 className="plan-title">
        <span className="badge">{title}</span>
        <span className="count">
          {sums.count}件{sums.waiting > 0 ? `・ほかに見積もり待ち ${sums.waiting}件` : ''}
        </span>
        <span className="sum">税込 {yen(sums.total)}円</span>
      </h3>
      <table className="items invoice plan">
        <colgroup>
          <col style={{width: '5%'}} />
          <col style={{width: status ? '33%' : '44%'}} />
          {status && <col style={{width: '11%'}} />}
          <col style={{width: '9%'}} />
          <col style={{width: '14%'}} />
          <col style={{width: '12%'}} />
          <col style={{width: '16%'}} />
        </colgroup>
        <thead>
          <tr>
            <th>No.</th>
            <th>お客様名</th>
            {status && <th>状態</th>}
            <th>{done}</th>
            <th>税抜</th>
            <th>消費税</th>
            <th>税込</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={status ? 7 : 6} className="c muted">
                この月はありません
              </td>
            </tr>
          )}
          {rows.map((r, i) => (
            <tr key={r.id} className={r.waiting ? 'waiting' : undefined}>
              <td className="c">{i + 1}</td>
              <td className="name">
                {r.name}
                {r.both && <span className={`both ${r.kind}`}>{r.kind === 'jutaku' ? '特福有' : '住改有'}</span>}
              </td>
              {status && <td className="c">{r.status}</td>}
              <td className="c done">{r.done ? '済' : ''}</td>
              {r.waiting ? (
                <td colSpan={3} className="c wait">
                  見積もり待ち
                </td>
              ) : (
                <>
                  <td className="num">{yen(r.amount)}</td>
                  <td className="num">{yen(r.tax)}</td>
                  <td className="num strong">{yen(r.total)}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={status ? 4 : 3} className="r">
              合計
            </td>
            <td className="num">{yen(sums.amount)}</td>
            <td className="num">{yen(sums.tax)}</td>
            <td className="num strong">{yen(sums.total)}</td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
  // 担当は表に書かず、右上にだけ書く（ユーザーの指示「印刷表に担当は、不要。右上に担当を記載のみ」2026-12-09）。この月の行の担当（重なりは1つに）
  const staff = [...new Set([...plan.jutaku, ...plan.tokutei].map((r) => staffShort(r.staff)).filter(Boolean))].join('・');
  const card = (title: string, sums: PlanSums, tone: 'jutaku' | 'tokutei' | 'all', done?: [string, string]) => (
    <div className={`plan-card ${tone}`}>
      <div className="head">
        <span className="t">{title}</span>
        <span className="n">{sums.count}件</span>
      </div>
      <div className="total">
        <span className="k">税込</span>
        <span className="v">¥{yen(sums.total)}</span>
      </div>
      <div className="sub">
        <span>税抜 {yen(sums.amount)}円</span>
        <span>消費税 {yen(sums.tax)}円</span>
      </div>
      {done && (
        <div className="done">
          <span className="k">{done[0]}</span>
          <span>{sums.doneCount}件</span>
          <span className="v">{yen(sums.doneTotal)}円</span>
          <span className="k">{done[1]}</span>
          <span>{sums.count - sums.doneCount}件</span>
          <span className="v">{yen(sums.total - sums.doneTotal)}円</span>
        </div>
      )}
      {sums.waiting > 0 && <div className="wait">ほかに見積もり待ち {sums.waiting}件</div>}
    </div>
  );
  return (
    <div className="sheet plan-sheet">
      <div className="doc-title plan-doc-title">住宅改修・特定福祉用具　売上表</div>
      <div className="plan-head">
        <div className="month">{monthLabel(month)}分</div>
        <div className="from">
          {s.company && <div className="company">{s.company}</div>}
          {s.officeName && <div>{s.officeName}</div>}
          {staff && <div className="staff">担当　{staff}</div>}
          <div className="date">作成日　{dateLabel(todayIso())}</div>
        </div>
      </div>
      <div className="plan-cards">
        {card('住宅改修', plan.jutakuSum, 'jutaku', ['施工済', '未施工'])}
        {card('特定福祉用具', plan.tokuteiSum, 'tokutei', ['納品済', '未納品'])}
        {card('合計', plan.all, 'all')}
      </div>
      {table('住宅改修', plan.jutaku, plan.jutakuSum, false, 'jutaku', '施工済')}
      {table('特定福祉用具', plan.tokutei, plan.tokuteiSum, true, 'tokutei', '納品済')}
    </div>
  );
}

/** 請求書の発行元（担当は設定の請求書の担当者） */
function Issuer({s}: {s: Settings}) {
  const person = s.person;
  const telFax = [s.tel && `TEL ${s.tel}`, s.fax && `FAX ${s.fax}`].filter(Boolean).join('　');
  return (
    <div className="issuer">
      {s.company && <div className="company">{s.company}</div>}
      {s.officeName && <div className="office">{s.officeName}</div>}
      {(s.postal || s.address) && (
        <div>
          {s.postal && `〒${s.postal.replace(/^〒/, '')}　`}
          {s.address}
        </div>
      )}
      {telFax && <div>{telFax}</div>}
      {s.regNo && <div>登録番号　{s.regNo}</div>}
      {s.manager && (
        <div className="person">
          {s.officeName}所長　<b>{s.manager}</b>
        </div>
      )}
      {person && (
        <div className="person">
          担当　<b>{person}</b>
        </div>
      )}
    </div>
  );
}

function InvoiceDoc({month, summary, settings: s, meta}: {month: string; summary: MonthSummary; settings: Settings; meta: DocMeta}) {
  const monthly = summary.invoice.mode === 'monthly';
  const taxPct = `${Math.round(s.taxRate * 1000) / 10}%`;
  return (
    <div className="sheet">
      <div className="doc-title">御請求書</div>
      <div className="doc-head">
        <div className="left">
          <div className="to">
            {s.clientName || '　　　　'}
            <small>御中</small>
          </div>
          <p className="greeting">下記のとおりご請求申し上げます。</p>
          <p className="subject">
            件名：{monthLabel(month)}分　{s.subject}
          </p>
          <div className="amount-box">
            <div className="k">ご請求金額（税込）</div>
            <div className="v">¥{yen(summary.invoice.total)}-</div>
          </div>
          {meta.due && <p className="due">お支払期限：{dateLabel(meta.due)}</p>}
        </div>
        <div className="right">
          <div className="meta">
            {meta.date && <div>請求日　{dateLabel(meta.date)}</div>}
            {meta.number && <div>請求書番号　{meta.number}</div>}
          </div>
          <Issuer s={s} />
        </div>
      </div>

      <table className="items invoice">
        <colgroup>
          <col style={{width: '4%'}} />
          <col style={{width: '7%'}} />
          <col style={{width: monthly ? '22.5%' : '15.5%'}} />
          <col style={{width: '7%'}} />
          {Array.from({length: monthly ? 5 : 7}, (_, i) => (
            <col key={i} style={{width: monthly ? '11.9%' : '9.5%'}} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th>No.</th>
            <th>施工日</th>
            <th>お客様名</th>
            <th>担当</th>
            <th>部材代</th>
            <th>取付手間</th>
            <th>部材上乗せ</th>
            <th>諸経費</th>
            <th>{monthly ? '金額（税抜）' : '税抜計'}</th>
            {!monthly && <th>消費税</th>}
            {!monthly && <th>合計</th>}
          </tr>
        </thead>
        <tbody>
          {summary.rows.map(({job, totals: t}, i) => (
            <tr key={job.id}>
              <td className="c">{i + 1}</td>
              <td className="c">{shortDate(job.date)}</td>
              <td className="name">{jobName(job)}</td>
              <td className="c staff">{staffShort(job.staff)}</td>
              <td className="num">{yen(t.material)}</td>
              <td className="num">{yen(t.labor)}</td>
              <td className="num">{yen(t.markup)}</td>
              <td className="num">{yen(t.overhead)}</td>
              <td className="num">{yen(t.subtotal)}</td>
              {!monthly && <td className="num">{yen(t.tax)}</td>}
              {!monthly && <td className="num strong">{yen(t.total)}</td>}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4} className="r">
              合計（{summary.rows.length}件）
            </td>
            <td className="num">{yen(summary.sum.material)}</td>
            <td className="num">{yen(summary.sum.labor)}</td>
            <td className="num">{yen(summary.sum.markup)}</td>
            <td className="num">{yen(summary.sum.overhead)}</td>
            <td className="num">{yen(summary.sum.subtotal)}</td>
            {!monthly && <td className="num">{yen(summary.sum.tax)}</td>}
            {!monthly && <td className="num strong">{yen(summary.sum.total)}</td>}
          </tr>
          {monthly && (
            <>
              <tr>
                <td colSpan={8} className="r">
                  消費税（{taxPct}）
                </td>
                <td className="num">{yen(summary.invoice.tax)}</td>
              </tr>
              <tr>
                <td colSpan={8} className="r">
                  ご請求金額（税込）
                </td>
                <td className="num strong">{yen(summary.invoice.total)}</td>
              </tr>
            </>
          )}
        </tfoot>
      </table>
      <p className="breakdown">
        （内訳）{taxPct}対象　税抜 {yen(summary.invoice.subtotal)}円　消費税 {yen(summary.invoice.tax)}円
      </p>
      {s.bank && (
        <div className="bank">
          <span className="k">お振込先</span>
          {s.bank}
        </div>
      )}
      {s.invoiceNote && <div className="remarks">{s.invoiceNote}</div>}
    </div>
  );
}

function JobDoc({job, settings: s, materials}: {job: Job; settings: Settings; materials: Material[]}) {
  // 切って使う部材は使った分（0.6本なら0.6本分。ユーザーの指示「請求書は、使った本数分（0.6本使ったなら、0.6本分の仕切り票となる」2026-11-12。
  // 同じ日の朝の「1本単位」＝発注書と同じ本数で数えたのは戻した。発注書は1本単位のまま）
  const t = jobTotals(job, s);
  const rate = String(s.rate);
  const summary: [string, string, number, boolean][] = [
    ['①', '部材代合計', t.material, false],
    ['②', '取付手間合計', t.labor, false],
    ['③', `部材上乗せ（①×${rate}）`, t.markup, false],
    ['④', `諸経費（①＋②＋③）×${rate}`, t.overhead, false],
    ['⑤', `消費税　${taxFormula(s)}`, t.tax, false],
    // 税抜が上・税込が下（どちらも色付け。2026-11-12。前は ⑥合計・⑦税抜合計）
    ['⑥', '税抜合計', t.subtotal, true],
    ['⑦', '税込合計', t.total, true],
  ];
  return (
    <div className="sheet">
      <div className="doc-title job-title">{s.clientName}仕切り計算表</div>
      <div className="doc-head">
        <div className="left">
          <div className="customer-line">
            <div className="customer">{jobName(job)}</div>
            {job.staff && (
              <div className="staff">
                担当　<b>{staffShort(job.staff)}</b>
              </div>
            )}
          </div>
          <table className="info">
            <tbody>
              {job.date && (
                <tr>
                  <th>施工日</th>
                  <td>{dateLabel(job.date)}</td>
                </tr>
              )}
              <tr>
                <th>請求月</th>
                <td>{monthLabel(job.month)}分</td>
              </tr>
              {job.address && (
                <tr>
                  <th>住所</th>
                  <td>{job.address}</td>
                </tr>
              )}
              {job.note && (
                <tr>
                  <th>備考</th>
                  <td>{job.note}</td>
                </tr>
              )}
            </tbody>
          </table>
          <div className="issuer-small">{[s.company, s.officeName, s.manager && `所長 ${s.manager}`].filter(Boolean).join('　')}</div>
        </div>
        <table className="summary">
          <tbody>
            {summary.map(([no, label, value, strong]) => (
              <tr key={no} className={strong ? 'strong' : ''}>
                <td className="no">{no}</td>
                <td className="label">{label}</td>
                <td className="num">{yen(value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 見積書から外した箇所（申請書だけの箇所）は出さない。切って使う部材も箇所の表の中に（下に別の表を作らない。
          ユーザーの指示「切って使うなどで２つに分ける必要はない。一つで良い。ただし、カットして使用することがわかるように列を追加する」2026-11-12） */}
      {job.places.filter((p) => !offEstimate(p)).map((place) => {
        const pt = placeTotals(place);
        return (
          <div key={place.id} className="place">
            <div className="place-name">【{place.name || '箇所'}】</div>
            <table className="items detail">
              <colgroup>
                <col style={{width: '7%'}} />
                <col style={{width: '37%'}} />
                <col style={{width: '14%'}} />
                <col style={{width: '10%'}} />
                <col style={{width: '10%'}} />
                <col style={{width: '8%'}} />
                <col style={{width: '14%'}} />
              </colgroup>
              <thead>
                <tr>
                  <th>区分</th>
                  <th>品名</th>
                  <th>品番</th>
                  <th>カット</th>
                  <th>単価</th>
                  <th>数量</th>
                  <th>金額</th>
                </tr>
              </thead>
              <tbody>
                {/* 見積書の空白の行（何も入っていない部材の行）は出さない */}
                {place.rows
                  .map((r, i) => ({r, owner: laborOwner(place.rows, i)}))
                  .filter(({r}) => !isBlankRow(r))
                  .map(({r, owner}) => (
                      // 切って使う部材は使った分（数量 0.6・金額 0.6本分）。カットの列に使う長さ
                      <tr key={r.id} data-cut-row={cutToLength(r) ? '' : undefined}>
                        <td className={`c kind ${r.kind}`}>{r.kind === 'labor' ? '手間' : '部材'}</td>
                        <td className="name">
                          {r.name || (r.kind === 'labor' ? '工事' : '部材')}
                          {/* 手間は、取り付ける部材の商品名と型番（すぐ上の部材）を小さく（2026-10-29） */}
                          {owner && <span className="code-sub">{laborForText(owner)}</span>}
                        </td>
                        <td className="code">{r.code}</td>
                        <td className="c">{cutLabel(r)}</td>
                        <td className="num">{yen(shikiriPrice(r))}</td>
                        <td className="num">{cutToLength(r) ? num(estimateQty(r), 3) : num(r.qty)}</td>
                        <td className="num">{yen(rowAmount(r))}</td>
                      </tr>
                  ))}
                {place.rows.every(isBlankRow) && (
                  <tr>
                    <td colSpan={7} className="c muted">
                      （入力なし）
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={6} className="r">
                    {place.name || '箇所'} 計（部材 {yen(pt.material)}・手間 {yen(pt.labor)}）
                  </td>
                  <td className="num strong">{yen(pt.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        );
      })}
    </div>
  );
}
