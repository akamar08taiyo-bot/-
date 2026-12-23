// 様邸の画面の「🛁 特定福祉用具申請書」「🏷 販売見積書」「📷 特定福祉用具写真」のタブ：特定福祉用具のアプリ（太陽ポータルの tokutei/）を、この様邸のお客様の情報を渡して中に出す（tokuteiLink.ts）。
// 申請書のタブは申請書だけ（view=shinsei）、販売見積書のタブは見積書だけ（view=quote）。どちらも同じ特定福祉用具の案件（ユーザーの指示「申請書の中の商品名を入力したら、隣のタブの販売見積書に自動転記」）

// 写真のタブは納品写真（納品名・撮影日・写真）と写真用紙だけ（view=photo。ユーザーの指示「特定福祉用具写真のタブを追加で作成する」2026-12-23）
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import type {ReactNode} from 'react';
import {jobName} from '../calc.ts';
import {CardFill} from '../components/CardReader.tsx';
import {Btn, btnClass, useToast} from '../components/ui.tsx';
import {JobHeader, JobTitle} from './JobHeader.tsx';
import {HACCHU_PATH} from '../order.ts';
import {INSURER_INFO, jobInsurer} from '../estimateForms.ts';
import {linkedTokutei, readTokuteiSales, TOKUTEI_SALES_KEY, tokuteiSalesMonth, withTokuteiSalesMonth} from '../salesPlan.ts';
import type {TokuteiSale} from '../salesPlan.ts';
import {CATALOG_EVENT, CATALOG_MSG, flushTokutei, takeCatalog, tokuteiUrl, writeTokutei} from '../tokuteiLink.ts';
import type {TokuteiView} from '../tokuteiLink.ts';
import type {Job, Settings} from '../types.ts';
import type {Update} from '../useStore.ts';
import type {JobDocs} from '../components/DocsDialog.tsx';

const MIN_HEIGHT = 560;
/** 特定福祉用具のアプリ（tokutei の SaleEditor.tsx）に頼めること。同じ名前を向こうでも使う */
type TokuteiCmd = 'excel' | 'print' | 'delete' | 'blank' | 'catalog' | 'uriage' | 'hacchu';
/** 販売受注簿作成ツール（特定福祉用具から開く口。tokutei の handoff.ts の hacchuUrl と同じ） */
const HACCHU_URL = `${HACCHU_PATH}?from=tokutei`;
const BOTTOM = 16; // 下の余白（main の py-4）
const SLOW_MS = 10000; // これより長く中のアプリが出なければ「⟳ 読み込み直す」を出す

/** 中のアプリ（特定福祉用具）が出たか：出ると __taiyoTokuteiFlush を置く（tokutei の App.tsx）。同じサイトなので中を見られる */
const frameReady = (el: HTMLIFrameElement | null) => {
  try {
    return typeof (el?.contentWindow as (Window & {__taiyoTokuteiFlush?: unknown}) | null | undefined)?.__taiyoTokuteiFlush === 'function';
  } catch {
    return false;
  }
};

/** 特定福祉用具のアプリが書いた案件のまとめ（売上月に使う。読めなければ空） */
const storedSales = (): TokuteiSale[] => {
  try {
    return readTokuteiSales(localStorage.getItem(TOKUTEI_SALES_KEY)).rows;
  } catch {
    return [];
  }
};

export function TokuteiEditor({
  job,
  view,
  onBack,
  docs,
  update,
  settings,
}: {
  job: Job;
  view: TokuteiView;
  onBack: () => void;
  docs?: JobDocs | null; // 「📗 Excelで保存」（2段目の初め）・「✉ メールで送付」（3段目の初め）。ほかのタブと同じ（App.tsx の DocsDialog.tsx）
  update?: Update;
  settings?: Pick<Settings, 'tokuteiSalesMonths'>; // 販売見積書のタブの「売上月」（このアプリで変えた特定福祉用具の案件の月）
}) {
  const insurer = jobInsurer(job);
  const toast = useToast();
  // タブを開くたびに今のお客様の情報を渡す（住宅改修申請書・理由書で直した氏名・住所なども入る）。iframe が読み込むより前に書く
  useState(() => writeTokutei(job));
  // 介護保険証から入れたとき：中のアプリの保存を待ってから、新しい情報を渡して中のアプリを開き直す（特定福祉用具の案件にも入る）
  const [frameKey, setFrameKey] = useState(0);
  const [reload, setReload] = useState(false);
  useEffect(() => {
    if (!reload) return;
    setReload(false);
    void flushTokutei().then((saved) => {
      if (!saved) {
        toast('保存を確認できないため、特定福祉用具の画面を開き直せませんでした。', 'error');
        return;
      }
      writeTokutei(job);
      setFrameKey((k) => k + 1);
    });
  }, [reload, job]);
  const setJob = (fn: (j: Job) => Job) => {
    update?.('jobs', (list) => list.map((j) => (j.id === job.id ? {...fn(j), updatedAt: Date.now()} : j)));
    setReload(true);
  };
  // 中の枠は画面の下までの高さ（画面ごとスクロールさせず、特定福祉用具のアプリの中だけスクロールする。上の段が折り返す幅・画面の大きさを変えたときも合わせる）。
  // 上の段だけで画面がうまるとき（スマホ）は、画面の高さ（下のバーが出ているときの高さ＝svh。スクロールで変わらない）にして、枠まで動かすと画面いっぱいに出す
  //（前は 560px で、ページの一番下にあるため画面の上まで動かせず、中のカタログの窓の絵が画面の外になった。2026-10-30）
  const frame = useRef<HTMLIFrameElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | string | null>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const el = frame.current;
      if (!el) return;
      const rest = Math.floor(window.innerHeight - el.getBoundingClientRect().top - window.scrollY - BOTTOM);
      setHeight(rest >= MIN_HEIGHT ? rest : `max(${MIN_HEIGHT}px, calc(100svh - ${BOTTOM * 2}px))`);
    };
    fit();
    window.addEventListener('resize', fit);
    // 上の段の高さが変わったとき（商品を入れて売上月が出たときなど）も合わせる
    const ro = new ResizeObserver(fit);
    if (head.current) ro.observe(head.current);
    return () => {
      window.removeEventListener('resize', fit);
      ro.disconnect();
    };
  }, []);
  // 販売見積書のタブの「売上月」：この様邸の特定福祉用具の案件（商品のある案件）の売上見込み・受注残の月。中のアプリがまとめを書くたびに読み直す
  // （中の枠は別の画面なので、書いたら storage のできごとが届く）
  const [sales, setSales] = useState(storedSales);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === TOKUTEI_SALES_KEY) setSales(storedSales());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const linked = linkedTokutei(job.id, sales);
  // 中のアプリが出るまでは「読み込んでいます…」、長くかかれば「⟳ 読み込み直す」（前は出ないまま待つしかなく「読み込み中で開かない」と言われた 2026-10-26）
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setReady(false);
    setSlow(false);
    const started = Date.now();
    const timer = window.setInterval(() => {
      if (frameReady(frame.current)) {
        setReady(true);
        window.clearInterval(timer);
      } else if (Date.now() - started > SLOW_MS) setSlow(true);
    }, 300);
    return () => window.clearInterval(timer);
  }, [frameKey]);
  // 左の「📖 カタログを表示」「🖨 カタログを印刷」（tokuteiLink.ts の askCatalog）：中のアプリが出てから頼む（このタブを開く前に押したときも）
  useEffect(() => {
    if (!ready) return;
    const send = () => {
      const w = frame.current?.contentWindow;
      if (!w || !frameReady(frame.current)) return;
      const action = takeCatalog();
      if (action) w.postMessage({type: CATALOG_MSG, action}, location.origin);
    };
    send();
    window.addEventListener(CATALOG_EVENT, send);
    return () => window.removeEventListener(CATALOG_EVENT, send);
  }, [ready]);
  // 上の段のボタン（どのタブとも同じ JobHeader.tsx の形）を押したら、中のアプリ（SaleEditor.tsx の cmds）に頼む。中のアプリがまだ出ていなければ何もしない
  const cmd = (c: TokuteiCmd): boolean => {
    try {
      const run = (frame.current?.contentWindow as (Window & {__taiyoTokuteiCmd?: (c: TokuteiCmd) => boolean}) | null | undefined)?.__taiyoTokuteiCmd;
      return typeof run === 'function' ? run(c) === true : false;
    } catch {
      return false;
    }
  };
  // 写真のタブ：この画面（枠の外。タブを押したすぐあとなど）で Ctrl+V した写真も、中のアプリの納品写真に貼る（中のアプリの DeliveryPhotos.tsx が受ける）
  useEffect(() => {
    if (view !== 'photo') return;
    const onPaste = (e: ClipboardEvent) => {
      const w = frame.current?.contentWindow as (Window & typeof globalThis) | null | undefined;
      const t = e.target instanceof Element ? e.target : null;
      if (e.defaultPrevented || !e.clipboardData || !w || !frameReady(frame.current)) return;
      if (t?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])') || document.querySelector('[role="dialog"]')) return;
      const inner = new w.ClipboardEvent('paste', {clipboardData: e.clipboardData, bubbles: true, cancelable: true});
      w.document.body.dispatchEvent(inner);
      if (inner.defaultPrevented) e.preventDefault();
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [view]);
  const book = {shinsei: '申請書', quote: '見積書', photo: '写真'}[view];
  return (
    <div className="space-y-3">
      <div ref={head}>
        <JobHeader
          onBack={onBack}
          // 介護保険証から入れるは、ほかのタブと同じく上の段の右の端（JobHeader.tsx の extra）
          // 写真のタブには出さない：Ctrl+V・ドロップした納品写真を保険証として読んでしまうので
          extra={update && view !== 'photo' && <CardFill job={job} setJob={setJob} />}
          // お客様名がまだないときの名前は、ほかのタブ（新しい申請書・新しい見積書・新しい理由書）と同じ長さに（長いと2段目のボタンが右へずれ、タブごとに位置が変わる）
          title={<JobTitle name={job.customer.trim() ? jobName(job) : view === 'quote' ? '新しい見積書' : '新しい申請書'} badge={insurer ? INSURER_INFO[insurer].name : undefined} />}
          primary={
            <>
              {docs?.excel}
              {/* 印刷の書類の名前はほかのタブが3字なので、2字の「写真」は左右を半字ずつ広げて、ボタンの大きさをどのタブでも同じにする */}
              <Btn color="softSky" className={view === 'photo' ? 'sm:!px-[calc(0.875rem+0.5em)]' : ''} onClick={() => cmd('print')}>
                🖨 {book}を印刷
              </Btn>
            </>
          }
          // 「その他 ▼」と削除はなくし、中にあったボタンはいつも出しておく（ユーザーの指示「特定福祉用具申請書のタブを開いているときと、特定福祉用具見積書を
          // 開いている場合は、赤枠で囲んでいる部分（カタログを印刷・販売受注簿を作成・売上伝票を作成・白紙に戻す）を常時表示するようにする」
          // 「その他をなくす。削除もなくす」2026-12-09）。メールで送付も、その他がなくなるので並べて出す。並びは前の「その他 ▼」の中と同じ
          // 写真のタブは写真だけなので、カタログ・受注簿・売上伝票・白紙に戻す（商品も消える）は出さず、メールで送付だけ
          after={view === 'photo' ? docs?.mail :
            <>
              {/* カタログを印刷は2つのタブとも同じ所（〇〇を印刷のすぐ右）。販売見積書のタブは、前は中のアプリの右の欄（金額のまとめの下）にあった
                  （その欄はユーザーの指示「この部分は全て不要です」2026-10-28 で外した） */}
              <Btn color="softSky" onClick={() => cmd('catalog')}>
                🖨 カタログを印刷
              </Btn>
              {docs?.mail}
              {/* 販売受注簿を作成・売上伝票を作成は、販売見積書のタブだけでなく特定福祉用具申請書のタブでも同じ並びで出す（ユーザーの指示
                  「特定福祉用具申請書のときも、販売見積書と同様に、その他の項目を抽出できるようにしてください」2026-11-06。中のアプリの働きはどちらの画面でも同じ） */}
              {/* 販売受注簿作成ツールを新しいタブで開く。リンクなので、ポップアップを止める設定でも開く。開く前に中のアプリが商品を置く（置けなければ開かない）。
                  名前は「販売受注簿を作成」（前は「販売受注簿に転記」。2026-11-02） */}
              <a href={HACCHU_URL} target="_blank" onClick={(e) => cmd('hacchu') || e.preventDefault()} className={btnClass('white')}>
                📤 販売受注簿を作成
              </a>
              {/* 名前は「売上伝票を作成」（前は「売上伝票依頼書」。ユーザーの指示「売上伝票…ではなく売上伝票を作成」2026-11-02） */}
              <Btn color="white" onClick={() => cmd('uriage')}>
                🧾 売上伝票を作成
              </Btn>
              {/* 白紙に戻す（ユーザーの指示「白紙に戻すボタンをつくる」2026-12-04）。お客様の情報は残し、商品・必要な理由・日付・備考などを消す
                  （中のアプリの sales.ts の blankSale。確かめの窓を出してから） */}
              <Btn color="white" onClick={() => cmd('blank')}>
                白紙に戻す
              </Btn>
            </>
          }
          // 売上月（工事見積書の「売上月」と同じ。仕入れの月は出さない＝ユーザーの指示「仕入れの月は不要」2026-10-28）。商品を入れた案件だけ。
          // 画面だけの値で、中のアプリの見積書・申請書・Excel・印刷には出ない。ボタンではないので削除のうしろ
          tail={view === 'quote' && update && settings && linked.length > 0 ? <TokuteiSalesMonth rows={linked} settings={settings} update={update} /> : undefined}
        />
      </div>
      <div className="relative">
        <iframe
          key={frameKey}
          ref={frame}
          data-tokutei
          title="特定福祉用具 購入申請書・見積もり作成"
          src={tokuteiUrl(job.id, view)}
          style={height ? {height} : undefined}
          className="block h-[calc(100vh-12rem)] w-full rounded-xl border border-slate-200 bg-white shadow-sm"
        />
        {!ready && slow && (
          <div role="status" className="absolute inset-x-0 top-0 flex flex-wrap items-center justify-center gap-3 p-6 text-sm text-slate-600">
            <Btn color="white" onClick={() => setFrameKey((k) => k + 1)}>
              ⟳ 読み込み直す
            </Btn>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * 特定福祉用具の売上月（売上見込み・受注残の月）。初めは案件の月（納品日。まだなければ承認日・申請日・見積日の月）で、ちがう月にするときだけ直す
 * （ユーザーの指示「特定福祉用具に関しても、売上を10月にいれるのか、11月にするのかを選択できるようにする」2026-10-28。工事見積書の売上月と同じく、ちがうときは薄い黄色）。
 * 直した月はこのアプリの設定（tokuteiSalesMonths）に持つ（売上見込みの「次月に回す」・一覧の ◀ ▶ と同じ所）
 */
function TokuteiSalesMonth({rows, settings, update}: {rows: TokuteiSale[]; settings: Pick<Settings, 'tokuteiSalesMonths'>; update: Update}) {
  const month = tokuteiSalesMonth(rows[0], settings);
  const apart = month !== rows[0].month;
  return (
    <label className="inline-flex items-center gap-2 text-sm font-bold text-slate-600">
      売上月
      <input
        type="month"
        value={month}
        onChange={(e) => {
          const m = e.target.value;
          if (m) update('settings', (s) => ({...s, tokuteiSalesMonths: withTokuteiSalesMonth(s.tokuteiSalesMonths, rows, m)}));
        }}
        className={`h-11 rounded-md border px-2 text-base font-normal text-slate-800 ${apart ? 'border-amber-300 bg-amber-50' : 'border-slate-300 bg-white'}`}
        aria-label="売上月"
        title={apart ? '納品日などの月とちがう月です' : '納品日の月（まだなければ承認日・申請日・見積日の月）'}
      />
    </label>
  );
}
