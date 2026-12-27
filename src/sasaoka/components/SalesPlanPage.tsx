// 「📈 売上見込みを確認する」のタブ（salesPlan.ts）。月ごとに、住宅改修と特定福祉用具を別々に並べて、税抜・税込の合計を出す。
// ☑ した行を「次月に回す」「前月に戻す」、印刷、受注残・進捗管理（別のアプリ）を開く。
// 特定福祉用具の金額は、特定福祉用具のアプリが書いたまとめ（taiyo-tokutei-sales-v1）。この画面を開いているあいだ、見えない枠で特定福祉用具のアプリを開いて
// まとめを新しくする（特定福祉用具のアプリは開くたびに書き直す。書いたら storage のできごとで読み直す）
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type {ReactNode} from 'react';
import {duplicateEstimate, newEstimate, removeEstimate, saveEstimateExcel} from '../estimate/EstimateList.tsx';
import {INSURER_IDS} from '../estimateForms.ts';
import {withJobCost} from '../jobCost.ts';
import {defaultStaff} from '../lastStaff.ts';
import {withSekoDone} from '../progressDone.ts';
import {hasEstimateRows} from '../calc.ts';
import type {PrintRequest} from '../print/PrintView.tsx';
import {monthPlan, planRows, profitRate, readTokuteiSales, TOKUTEI_SALES_KEY, withSalesMonth, withTokuteiDone, withTokuteiSalesMonth} from '../salesPlan.ts';
import type {PlanRow, PlanSums} from '../salesPlan.ts';
import {adoptTokutei, TOKUTEI_PRINT_CLOSED, TOKUTEI_URL, tokuteiPrintUrl, tokuteiSaleAction} from '../tokuteiLink.ts';
import type {AppData} from '../types.ts';
import type {Update} from '../useStore.ts';
import {addMonths, downloadBlob, monthLabel, yen} from '../util.ts';
import {XLSX_TYPE} from '../estimateXlsx.ts';
import {salesXlsx} from '../salesXlsx.ts';
import {Btn, useToast} from './ui.tsx';

/** 受注残・進捗管理（太陽ポータルの別のアプリ。同じサイト） */
/** Google ログインの版（行橋営業所。ポータルの TRIAL_OFFICES）は、受注残もログインの版（login-test.html）を開く */
export const PROGRESS_APP_URL = 'https://akamar08taiyo-bot.github.io/solar-silver-progress-app/login-test.html';

const readStored = () => {
  try {
    return readTokuteiSales(localStorage.getItem(TOKUTEI_SALES_KEY));
  } catch {
    return {rows: [], linked: [], updatedAt: 0};
  }
};

export function SalesPlanPage({
  data,
  update,
  month,
  setMonth,
  onOpenJob,
  onPrint,
  lead,
}: {
  data: AppData;
  update: Update;
  month: string;
  setMonth: (m: string) => void;
  onOpenJob: (id: string, view: 'estimate' | 'hanbai' | 'shinsei') => void;
  onPrint: (r: PrintRequest) => void;
  lead?: ReactNode; // 上の段の初めに置くボタン（メインの画面として出すときの ← 戻る・＋ 新規作成・取り込む）
}) {
  const toast = useToast();
  const [tokutei, setTokutei] = useState(readStored);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === TOKUTEI_SALES_KEY) setTokutei(readStored());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const rows = useMemo(() => planRows(data.jobs, data.settings, tokutei.rows, tokutei.linked), [data.jobs, data.settings, tokutei.rows, tokutei.linked]);
  const plan = useMemo(() => monthPlan(rows, month), [rows, month]);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  useEffect(() => setChecked(new Set()), [month]);
  const key = (r: PlanRow) => `${r.kind}:${r.id}`;
  const toggle = (r: PlanRow) =>
    setChecked((c) => {
      const n = new Set(c);
      if (n.has(key(r))) n.delete(key(r));
      else n.add(key(r));
      return n;
    });
  const picked = [...plan.jutaku, ...plan.tokutei].filter((r) => checked.has(key(r)));
  /** 施工済（住宅改修＝様邸に持つ）・納品済（特定福祉用具＝このアプリの設定に持つ。特定福祉用具のデータは変えない）のチェック。2026-12-09。
   *  変えた時刻も覚える（受注残・進捗管理の売上済とどちらが新しいかくらべる。progressDone.ts。2026-12-10） */
  const setDone = (r: PlanRow, done: boolean) => {
    const now = Date.now();
    if (r.kind === 'jutaku') {
      update('jobs', (list) => list.map((j) => (j.id === r.id ? {...withSekoDone(j, done, now), updatedAt: now} : j)));
    } else {
      const src = tokutei.rows.find((t) => t.id === r.id);
      if (src) update('settings', (s) => ({...s, tokuteiDone: withTokuteiDone(s.tokuteiDone ?? {}, src, done), tokuteiDoneAt: {...(s.tokuteiDoneAt ?? {}), [r.id]: now}}));
    }
  };
  /** 住宅改修の行のボタン（印刷・Excel保存・複製・削除。ユーザーの指示「売上見込みを確認するのなかに、これをいれる」2026-12-09） */
  const jobActions = (r: PlanRow): ReactNode => {
    const job = data.jobs.find((j) => j.id === r.jobId);
    if (!job) return null;
    return (
      <span className="flex flex-wrap justify-end gap-1 [&_button]:!px-1.5 [&_button]:!text-sm max-[389px]:[&_button]:!px-1" role="group" aria-label={`${r.name}の操作`}>
        {/* 「📝 申請書」は置かない（名前を押すと開けるため。ユーザーの指示「申請書というのは、不要。クリックすると開けるため」2026-12-09） */}
        <Btn small color="softSky" onClick={() => onPrint({kind: 'estimate', jobId: job.id})}>
          <RowLabel mark="🖨" text="印刷" />
        </Btn>
        <Btn small color="softGreen" onClick={() => saveEstimateExcel(job, data.settings, toast)}>
          <RowLabel mark="📗" text="Excel保存" />
        </Btn>
        <Btn
          small
          color="white"
          onClick={() => {
            // 一覧の「複製」と同じ：複製したものを開く（申請書だけなら申請書のタブ）
            const c = duplicateEstimate(job, update, toast);
            onOpenJob(c.id, !c.estDate && !hasEstimateRows(c) ? 'shinsei' : 'estimate');
          }}
        >
          複製
        </Btn>
        <Btn small color="white" onClick={() => removeEstimate(job, data.settings, update, toast)}>
          削除
        </Btn>
      </span>
    );
  };

  // 特定福祉用具の行のボタン（印刷・Excel保存・複製・削除。ユーザーの指示「特定福祉用具も同様につくる」2026-12-11。住宅改修の行と同じ並び・色）。
  // 特定福祉用具の案件は特定福祉用具のアプリが持つので、下の見えない枠のアプリに頼む（tokuteiLink.ts の tokuteiSaleAction）。
  // 印刷は、特定福祉用具の見積書の印刷の画面だけを開いた枠を、画面いっぱいに重ねる（TokuteiPrint。閉じると売上見込みに戻る）
  const tokuFrame = useRef<HTMLIFrameElement>(null);
  const [tokuPrint, setTokuPrint] = useState<string | null>(null);
  const closeTokuPrint = useCallback(() => setTokuPrint(null), []);
  const [tokuBusy, setTokuBusy] = useState<string | null>(null); // 頼んでいる行（二度押しで2つ複製しないように）
  const askTokutei = async (r: PlanRow, run: () => Promise<void>, fail: string) => {
    setTokuBusy(r.id);
    try {
      await run();
    } catch (e) {
      toast(`${fail}（${e instanceof Error ? e.message : String(e)}）`, 'error');
    } finally {
      setTokuBusy(null);
    }
  };
  const tokuActions = (r: PlanRow): ReactNode => (
    <span className="flex flex-wrap justify-end gap-1 [&_button]:!px-1.5 [&_button]:!text-sm max-[389px]:[&_button]:!px-1" role="group" aria-label={`${r.name}の操作`}>
      <Btn small color="softSky" onClick={() => setTokuPrint(r.id)}>
        <RowLabel mark="🖨" text="印刷" />
      </Btn>
      <Btn
        small
        color="softGreen"
        disabled={tokuBusy === r.id}
        onClick={() =>
          void askTokutei(
            r,
            async () => {
              const {name, bytes} = await tokuteiSaleAction(tokuFrame.current, r.id, 'excel');
              downloadBlob(new Blob([bytes as BlobPart], {type: XLSX_TYPE}), name);
              toast(`Excel ファイル「${name}」を保存しました（ダウンロードのフォルダに入ります）`);
            },
            'Excelを作れませんでした',
          )
        }
      >
        <RowLabel mark="📗" text="Excel保存" />
      </Btn>
      {/* 複製は特定福祉用具のアプリの一覧の「複製」と同じ（日付・状態は空に、見積もり番号は新しく。様邸とのつながりは写さない）。開かずに、この一覧に足す
          （住宅改修の様邸につなぐと、その様邸の特定福祉用具のタブに出る案件が写しに替わるため）。写しの売上の月は作った日の月 */}
      <Btn
        small
        color="white"
        disabled={tokuBusy === r.id}
        onClick={() =>
          void askTokutei(
            r,
            async () => {
              const c = await tokuteiSaleAction(tokuFrame.current, r.id, 'copy');
              toast(c.month && c.month !== month ? `複製しました（${monthLabel(c.month)}の売上見込みに入れました）` : '複製しました');
            },
            '複製できませんでした',
          )
        }
      >
        複製
      </Btn>
      <Btn
        small
        color="white"
        disabled={tokuBusy === r.id}
        onClick={() => {
          // 特定福祉用具のアプリの「削除」と同じ確かめ（特定福祉用具にはゴミ箱がない）
          if (!window.confirm(`「${r.name}」の特定福祉用具の見積もり・申請書を消します。元に戻せません。よろしいですか？`)) return;
          void askTokutei(
            r,
            async () => {
              await tokuteiSaleAction(tokuFrame.current, r.id, 'delete');
              setChecked((c) => {
                const n = new Set(c);
                n.delete(key(r));
                return n;
              });
              toast('消しました');
            },
            '消せませんでした',
          );
        }}
      >
        削除
      </Btn>
    </span>
  );

  const saveExcel = () => {
    try {
      const {bytes, fileName} = salesXlsx(month, plan, data.settings);
      downloadBlob(new Blob([bytes as BlobPart], {type: XLSX_TYPE}), fileName);
      toast(`「${fileName}」を保存しました`);
    } catch (e) {
      toast(`Excelを作れませんでした（${e instanceof Error ? e.message : String(e)}）`, 'error');
    }
  };

  /** ☑ した行を次の月（step=1）・前の月（step=-1）の売上見込みへ（住宅改修は様邸の売上見込みの月、特定福祉用具はこのアプリの設定に持つ。請求する月・特定福祉用具のデータは変えない）。
   *  前月に戻すはユーザーの指示「次月に回す、前月に戻すの2つを作成する」2026-12-03 */
  const moveTo = (step: 1 | -1) => {
    if (picked.length === 0) return;
    const next = addMonths(month, step);
    const jobIds = new Set(picked.filter((r) => r.kind === 'jutaku').map((r) => r.id));
    const tokuIds = picked.filter((r) => r.kind === 'tokutei').map((r) => r.id);
    if (jobIds.size) update('jobs', (list) => list.map((j) => (jobIds.has(j.id) ? {...withSalesMonth(j, next), updatedAt: Date.now()} : j)));
    // もとの月（特定福祉用具の納品日などから決まる月）に戻ったときは覚えた月を消す（withTokuteiSalesMonth）。前は戻しても月を覚えたままで、
    // 次月に回す→前月に戻すのあと特定福祉用具で納品日を変えても、売上見込み・受注残の月がついて来なかった（2026-12-03 のデバッグ）
    const tokuRows = tokutei.rows.filter((r) => tokuIds.includes(r.id));
    if (tokuRows.length) update('settings', (s) => ({...s, tokuteiSalesMonths: withTokuteiSalesMonth(s.tokuteiSalesMonths, tokuRows, next)}));
    setChecked(new Set());
    toast(step > 0 ? `${picked.length}件を${monthLabel(next)}に回しました` : `${picked.length}件を${monthLabel(next)}に戻しました`);
  };

  // 仕入金額（住宅改修だけ・任意）：様邸に覚える（同期もされる）。空にすると消す。
  // 売上伝票発行依頼書の仕切り金額にも同じ金額が入る（ユーザーの指示「1枚目で仕切りを入力したら、販売受注簿にも連動されるようにする」2026-12-10。jobCost.ts）
  const setCost = (r: PlanRow, cost: number | undefined) =>
    update('jobs', (jobs) => jobs.map((j) => (j.id === r.jobId ? {...withJobCost(j, cost), updatedAt: Date.now()} : j)));
  // 特定福祉用具の行を押す：住宅改修の行と同じ、様邸のタブの画面（販売見積書のタブ）で開く（ユーザーの指示「特定福祉用具のこちらから開いた場合も、
  // 住宅改修と同様のタブを表示する」2026-12-09。前は、特定福祉用具のアプリでじかに作った案件は、特定福祉用具のアプリを新しいタブで開いていた）。
  // 様邸とつながっていない案件は、同じお客様名（空白と「様」を除いて比べる。monthPlan の both と同じ）の様邸があればそこに、なければその名前の様邸を作ってつなぐ
  // （つなぐのは特定福祉用具のアプリ。tokuteiLink.ts の adoptTokutei。どの案件を開くかも同じ id で決まる）
  const openTokutei = (r: PlanRow) => {
    const who = (name: string) => name.replace(/[\s　]/g, '');
    const src = tokutei.rows.find((t) => t.id === r.id);
    const customer = (src?.customer ?? '').trim();
    let jobId = r.jobId || (customer ? data.jobs.find((j) => !j.trashedAt && who(j.customer) === who(customer))?.id : undefined);
    if (!jobId) {
      const insurer = INSURER_IDS.find((i) => i === src?.insurer) ?? INSURER_IDS.find((i) => i === 'yukuhashi') ?? INSURER_IDS[0];
      const j = {...newEstimate(insurer, src?.staff || data.settings.applicationStaff || defaultStaff(data.settings)), customer};
      update('jobs', (jobs) => [...jobs, j]);
      jobId = j.id;
    }
    adoptTokutei(jobId, r.id);
    onOpenJob(jobId, 'hanbai');
  };

  return (
    <div className="space-y-4">
      {/* 特定福祉用具のまとめを新しくする（見えない枠。特定福祉用具のアプリが開くとまとめを書く） */}
      <iframe ref={tokuFrame} src={`${TOKUTEI_URL}#embed=1`} title="特定福祉用具の金額を読む" className="hidden" aria-hidden="true" tabIndex={-1} />
      {tokuPrint && <TokuteiPrint saleId={tokuPrint} onClose={closeTokuPrint} />}
      {/* 上の段：月・次月に回す（左）／印刷・受注残（まん中。ユーザーの指示「位置を少し中央にずらす」2026-10-28。前は右の端）。
          1行に入らない幅（iPad の横など）では、印刷・Excel・受注残をまとめて次の行の左の端へ（前は grid で右の列が細く縮み、ボタンが縦に積まれて上の段に大きな空白ができた。
          ユーザーの指摘「タブレットでみたら行の空白がある。きっちり整列させる」2026-12-25） */}
      <div className="flex flex-wrap items-center gap-2 lg:gap-x-6">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {lead}
          {/* 小さい携帯（幅360px）では月の欄が縮む（min-w-0。前は縮まず、画面が横に広がった。2026-12-25 のデバッグ） */}
          <div className="flex min-w-0 max-w-full items-center gap-1 rounded-lg border border-slate-300 bg-white p-1 shadow-sm">
            <button type="button" className="rounded-md px-3 py-1.5 text-lg font-bold text-slate-600 hover:bg-slate-100" onClick={() => setMonth(addMonths(month, -1))} aria-label="前の月">
              ◀
            </button>
            <label className="flex min-w-0 items-center gap-2 px-1">
              <span className="whitespace-nowrap text-lg font-bold text-[#115e59]">{monthLabel(month)}</span>
              <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="h-8 w-[8.5rem] min-w-0 rounded border border-slate-300 px-1 text-sm sm:w-[9.5rem]" aria-label="売上の月" />
            </label>
            <button type="button" className="rounded-md px-3 py-1.5 text-lg font-bold text-slate-600 hover:bg-slate-100" onClick={() => setMonth(addMonths(month, 1))} aria-label="次の月">
              ▶
            </button>
          </div>
          <Btn color="white" className="!px-2.5" disabled={picked.length === 0} onClick={() => moveTo(-1)} title="☑ したものを前の月の売上見込みに戻す">
            ◀ 前月に戻す{picked.length > 0 ? `（${picked.length}件）` : ''}
          </Btn>
          <Btn color="white" className="!px-2.5" disabled={picked.length === 0} onClick={() => moveTo(1)} title="☑ したものを次の月の売上見込みに回す">
            次月に回す ▶{picked.length > 0 ? `（${picked.length}件）` : ''}
          </Btn>
        </div>
        <div role="group" aria-label="売上見込みの印刷・Excel・受注残" className="flex flex-wrap items-center gap-2 max-md:ml-auto">
          <Btn color="softSky" disabled={plan.all.count + plan.all.waiting === 0} onClick={() => onPrint({kind: 'sales', month, plan})}>
            🖨 印刷
          </Btn>
          {/* 印刷と同じ「住宅改修・特定福祉用具　売上表」を Excel に（ユーザーの指示「EXCEL保存もつくる」2026-12-10。salesXlsx.ts） */}
          <Btn color="softGreen" disabled={plan.all.count + plan.all.waiting === 0} onClick={saveExcel}>
            📗 Excel保存
          </Btn>
          {/* 大きく分かりやすく（ユーザーの指示「大きくわかりやすくして、受注残に転記するにする」2026-12-04）。受注残のお知らせの「転記」で新規案件登録に入る */}
          <a
            href={PROGRESS_APP_URL}
            target="_blank"
            rel="noreferrer"
            title="受注残・進捗管理を開きます。お知らせの「転記」を押すと、新規案件登録にお客様名・居宅名・金額が入ります"
            className="inline-flex items-center gap-2 rounded-lg border-2 border-[#1b47b8] bg-[#2259d8] px-6 py-2.5 text-lg font-bold text-white shadow-sm hover:bg-[#1b47b8]"
          >
            📋 受注残に転記する
          </a>
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-3" aria-label="合計">
        <SumCard title="住宅改修" sums={plan.jutakuSum} tone="jutaku" done="施工済" />
        <SumCard title="特定福祉用具" sums={plan.tokuteiSum} tone="tokutei" done="納品済" />
        <SumCard title="合計" sums={plan.all} strong tone="all" />
      </section>

      <PlanList tone="jutaku" title="住宅改修" rows={plan.jutaku} sums={plan.jutakuSum} checked={checked} rowKey={key} onToggle={toggle} onOpen={(r) => onOpenJob(r.jobId, 'estimate')} empty="この月の住宅改修の見積書はありません" actions={jobActions} done="施工済" onDone={setDone} onCost={setCost} />
      <PlanList
        tone="tokutei"
        title="特定福祉用具"
        rows={plan.tokutei}
        sums={plan.tokuteiSum}
        checked={checked}
        rowKey={key}
        onToggle={toggle}
        onOpen={openTokutei}
        empty={tokutei.updatedAt ? 'この月の特定福祉用具の見積もりはありません' : '特定福祉用具の金額を読み込んでいます…'}
        actions={tokuActions}
        done="納品済"
        onDone={setDone}
      />
    </div>
  );
}

/**
 * 特定福祉用具の行の「🖨 印刷」：特定福祉用具のアプリの見積書の印刷の画面（「🖨 印刷する」「📗 Excelで保存」「閉じる」。様邸の販売見積書のタブの印刷と同じ）だけを
 * 開いた枠を、画面いっぱいに重ねる。枠の中の「閉じる」（TOKUTEI_PRINT_CLOSED が届く）か、この画面の Esc で閉じる
 */
function TokuteiPrint({saleId, onClose}: {saleId: string; onClose: () => void}) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return;
      if ((e.data as {type?: unknown} | null)?.type === TOKUTEI_PRINT_CLOSED) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('message', onMessage);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  // 枠が読み込まれたら中にフォーカス（中の Esc・印刷のキーが効くように）
  return (
    <div className="no-print fixed inset-0 z-[70] bg-[#525659]">
      <iframe ref={frame} src={tokuteiPrintUrl(saleId)} title="特定福祉用具の見積書の印刷" className="h-full w-full border-0" onLoad={() => frame.current?.contentWindow?.focus()} />
    </div>
  );
}

/**
 * 住宅改修・特定福祉用具・合計の色（ユーザーの指示「住宅改修、特定福祉用具が分かりづらいので、大きく色も変更してわかるようにする」2026-12-03。
 * 前は3つとも小さな灰色の字で同じ見た目）：住宅改修＝だいだい、特定福祉用具＝青、合計＝緑。上のまとめの札と下の一覧の見出しを同じ色に
 */
type Tone = 'jutaku' | 'tokutei' | 'all';
const TONES: Record<Tone, {card: string; badge: string; head: string; title: string}> = {
  // もとの色（orange-500・sky-600・teal-700）より、ほんの少しだけ暗い色（ユーザーの指示「全体的な色はいいが、少し落ち着いた色にする」→
  // 「もう少しだけ色合いを明るくする」→「色合いはもともとの色よりもほんの少しだけ、暗くする程度」2026-12-09）。札の地・枠・字はもとのまま
  jutaku: {card: 'border-orange-300 border-l-8 border-l-[#ec6a12] bg-orange-50/60', badge: 'bg-[#ec6a12] text-white', head: 'bg-orange-50 border-orange-200', title: 'text-orange-800'},
  tokutei: {card: 'border-sky-300 border-l-8 border-l-[#0479b6] bg-sky-50/60', badge: 'bg-[#0479b6] text-white', head: 'bg-sky-50 border-sky-200', title: 'text-sky-800'},
  all: {card: 'border-teal-300 border-l-8 border-l-[#0e6b64] bg-white', badge: 'bg-[#0e6b64] text-white', head: 'bg-teal-50 border-slate-200', title: 'text-[#115e59]'},
};

/** 行のボタンの字。携帯では頭の絵を出さない（仕入の欄と4つのボタンを同じ段に入れるため。2026-12-27） */
function RowLabel({mark, text}: {mark: string; text: string}) {
  return (
    <>
      <span className="max-md:hidden">{`${mark} ${text}`}</span>
      <span className="md:hidden">{text}</span>
    </>
  );
}

/**
 * 仕入金額の欄（税込・任意。ユーザーの指示「仕入れ（税込）にする」2026-12-09。前は税抜）と利益率（税込の売上から）。欄から離れる・Enter で入れる。空にすると消える
 */
function CostInput({row, onCost}: {row: PlanRow; onCost: (r: PlanRow, cost: number | undefined) => void}) {
  const shown = row.cost ? yen(row.cost) : '';
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const commit = () => {
    // 頭に ¥、うしろに 円・(税込) の付いた金額も読む。数字として読めない字（「15万」など）のときは、入っていた金額を消さずに元の表示に戻す
    // （前は読めないと仕入を消していた 2026-12-13 のデバッグ）。空にしたときだけ消す
    const t = text.normalize('NFKC').replace(/[,円¥\s]|\(税込\)|税込/g, '');
    const n = Math.round(Number(t));
    if (t !== '' && !Number.isFinite(n)) return setText(shown);
    const next = Number.isFinite(n) && n > 0 ? n : undefined;
    if (next !== row.cost) onCost(row, next);
    else setText(shown);
  };
  const rate = profitRate(row.total, row.cost);
  return (
    // 携帯は、右のボタンと同じ段の残りの幅いっぱい（前は 72px で、10万円台の末尾が切れた。2026-12-27）。
    // iPad の横（1000px ほど）でもボタンが次の行に落ちないように、xl 未満は「仕入（税込）」「円」の字を出さず（欄に薄い字で「仕入(税込)」）、利益率は欄の下に小さく
    <div className="flex flex-col items-end whitespace-nowrap text-sm max-md:min-w-[5.5rem] max-md:flex-1 min-[350px]:max-md:max-w-[10rem] min-[1360px]:flex-row min-[1360px]:items-center min-[1360px]:gap-1.5">
      <label className="flex items-center gap-1 text-slate-600 max-md:w-full">
        <span className="hidden min-[1360px]:inline">仕入（税込）</span>
        <input
          type="text"
          inputMode="numeric"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          placeholder="仕入(税込)"
          title="仕入金額（税込・任意）。入れると利益率が出ます"
          aria-label={`${row.name}の仕入金額`}
          className="h-7 w-full rounded-md border border-slate-300 px-1.5 text-right tabular-nums placeholder:text-left placeholder:text-[10px] md:max-[1099px]:w-[6.5rem] min-[1100px]:max-[1359px]:w-[7.75rem] min-[1360px]:w-[6.5rem] min-[1360px]:placeholder:text-transparent min-[1360px]:h-8"
        />
        <span className="hidden min-[1360px]:inline">円</span>
      </label>
      {rate !== null && (
        <span className={`text-xs font-bold leading-tight tabular-nums min-[1360px]:text-sm ${rate < 0 ? 'text-red-700' : 'text-slate-800'}`} title="利益率（税込の売上と税込の仕入から）" aria-label={`${row.name}の利益率`}>
          利益率 
          {rate.toFixed(1)}%
        </span>
      )}
    </div>
  );
}

function SumCard({title, sums, strong = false, tone, done}: {title: string; sums: PlanSums; strong?: boolean; tone: Tone; done?: '施工済' | '納品済'}) {
  const t = TONES[tone];
  return (
    <div className={`rounded-xl border p-3 shadow-sm ${t.card}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-md px-2.5 py-1 text-lg font-bold ${t.badge}`}>{title}</span>
        <span className={`text-xl font-bold tabular-nums ${t.title}`}>{sums.count}件</span>
        {sums.waiting > 0 && <span className="text-sm text-slate-600">（ほかに見積もり待ち {sums.waiting}件）</span>}
      </div>
      <div className={`mt-1 tabular-nums ${strong ? 'text-2xl font-bold text-[#115e59]' : 'text-2xl font-bold text-slate-800'}`}>税込 {yen(sums.total)}円</div>
      <div className="text-sm tabular-nums text-slate-600">税抜 {yen(sums.amount)}円（消費税 {yen(sums.tax)}円）</div>
      {/* 施工済・納品済と、まだの分（行のチェックから。税込。2026-12-09） */}
      {done && (
        <dl className="mt-2 grid grid-cols-[auto_auto_1fr] gap-x-3 border-t border-slate-200 pt-1.5 text-sm tabular-nums" aria-label={`${title}の${done}`}>
          <dt className="font-bold text-emerald-800">{done}</dt>
          <dd className="text-right">{sums.doneCount}件</dd>
          <dd className="text-right font-bold text-slate-800">{yen(sums.doneTotal)}円</dd>
          <dt className="font-bold text-slate-600">{done === '施工済' ? '未施工' : '未納品'}</dt>
          <dd className="text-right">{sums.count - sums.doneCount}件</dd>
          <dd className="text-right font-bold text-slate-800">{yen(sums.total - sums.doneTotal)}円</dd>
        </dl>
      )}
    </div>
  );
}

function PlanList({
  title,
  rows,
  sums,
  checked,
  rowKey,
  onToggle,
  onOpen,
  empty,
  tone,
  actions,
  done,
  onDone,
  onCost,
}: {
  tone: Tone;
  title: string;
  rows: PlanRow[];
  sums: PlanSums;
  checked: Set<string>;
  rowKey: (r: PlanRow) => string;
  onToggle: (r: PlanRow) => void;
  onOpen: (r: PlanRow) => void;
  empty: string;
  actions?: (r: PlanRow) => ReactNode; // 行の右のボタン（印刷・Excel保存・複製・削除）
  done: '施工済' | '納品済';
  onDone: (r: PlanRow, done: boolean) => void;
  onCost?: (r: PlanRow, cost: number | undefined) => void; // 仕入金額の欄（住宅改修だけ）
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" aria-label={title}>
      <h3 className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 font-bold ${TONES[tone].head}`}>
        <span className={`rounded-md px-2.5 py-1 text-lg ${TONES[tone].badge}`}>{title}</span>
        <span className={`text-lg tabular-nums ${TONES[tone].title}`}>{sums.count}件</span>
        <span className="text-sm font-normal tabular-nums text-slate-600">
          税抜 {yen(sums.amount)}円・税込 {yen(sums.total)}円
        </span>
        {sums.waiting > 0 && <span className="text-sm font-normal text-slate-600">見積もり待ち {sums.waiting}件（合計に入れていません）</span>}
      </h3>
      {rows.length === 0 ? (
        <p className="px-4 py-4 text-sm text-slate-500">{empty}</p>
      ) : (
        <ul>
          {rows.map((r) => (
            <li key={rowKey(r)} className="flex flex-wrap items-center gap-x-2 max-md:gap-x-1.5 lg:max-[1099px]:gap-x-1.5 gap-y-1 border-b border-slate-100 px-3 py-2.5 last:border-b-0 min-[1360px]:gap-x-2.5">
              <input type="checkbox" checked={checked.has(rowKey(r))} onChange={() => onToggle(r)} aria-label={`${r.name}を選ぶ`} className="h-5 w-5" />
              {/* 名前は1行に（狭い画面では金額を次の行の右へ。620px 未満は名前だけで1段＝「施工済」だけが次の段に落ちない） */}
              <button type="button" onClick={() => onOpen(r)} className="min-w-[12rem] flex-1 text-left font-bold text-slate-800 max-[619px]:min-w-[calc(100%-2rem)] hover:text-teal-800 hover:underline md:max-[1359px]:w-[12rem] md:flex-none min-[1360px]:max-2xl:w-[17rem] 2xl:w-[22rem]">
                {r.name}
                {r.status && <span className={`ml-2 rounded px-1.5 py-0.5 text-xs font-normal ${r.waiting ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-600'}`}>{r.status}</span>}
                {/* 両方ある人：住宅改修の行には「特福有」（青）、特定福祉用具の行には「住改有」（だいだい）のアイコンのような印
                    （ユーザーの指示「特福 みたいなアイコンのような漢字でわかるようにする」→「特福有。住改有。の間違えでした」2026-12-09。
                    前は「特定福祉用具あり」と長く書いていた。見積書の一覧の行の先頭の「住改」「特福」＝何を作っているか、とは別の印） */}
                {r.both && (
                  <span
                    className={`ml-2 inline-block whitespace-nowrap rounded-md px-1.5 py-0.5 align-middle text-xs font-bold leading-none text-white ${r.kind === 'jutaku' ? 'bg-[#0479b6]' : 'bg-[#ec6a12]'}`}
                    title={r.kind === 'jutaku' ? '特定福祉用具もあります' : '住宅改修もあります'}
                    aria-label={r.kind === 'jutaku' ? '特定福祉用具あり' : '住宅改修あり'}
                  >
                    {r.kind === 'jutaku' ? '特福有' : '住改有'}
                  </span>
                )}
                {/* 担当の名前は行に出さない（ユーザーの指示「ここの担当名は不要」2026-12-09。印刷は右上にだけ書く） */}
              </button>
              {/* 金額は名前のすぐ右（iPad の横・パソコンの幅。ユーザーの指示「金額を左にずらす」2026-12-09。前は右の端で、名前から遠かった）。折り返さない（前は 20万円台で「円」が次の行に落ちた）
                  見積もり待ちは金額を出さない（合計にも入れない。2026-12-09）
                  携帯は、金額と「施工済」が1段に入るように（落ちると右が空く）、100万円から・幅の狭い携帯では字を少し小さく（2026-12-27） */}
              {!r.waiting && (
                <span className="ml-auto flex items-baseline gap-2 whitespace-nowrap min-[390px]:max-md:gap-1.5 max-[389px]:gap-1 lg:max-[1099px]:gap-1 md:ml-0 md:max-lg:w-[14rem] lg:max-[1099px]:w-[16.25rem] min-[1100px]:max-[1359px]:w-[17.75rem] md:justify-end min-[1360px]:w-[19rem] min-[1360px]:gap-3">
                  <span className={`text-sm tabular-nums text-slate-600 lg:max-[1099px]:text-xs ${r.total >= 1_000_000 ? 'max-md:text-[11px]' : 'max-[389px]:text-xs'}`}>税抜 {yen(r.amount)}円</span>
                  <span className={`min-w-[7.5rem] text-right font-bold tabular-nums text-slate-900 min-[1360px]:min-w-[9rem] ${r.total >= 1_000_000 ? 'max-[389px]:text-[13px]' : 'max-[389px]:text-[15px]'}`}>税込 {yen(r.total)}円</span>
                </span>
              )}
              {/* 施工済・納品済のチェック欄（見積もり待ちの行にはない）。入れると上の合計の「施工済／未施工」「納品済／未納品」が変わる */}
              {!r.waiting && (
                <label className={`flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-sm font-bold max-md:px-1.5 ${r.done ? 'border-emerald-400 bg-emerald-50 text-emerald-800' : 'border-slate-300 bg-white text-slate-500'}`}>
                  <input type="checkbox" checked={!!r.done} onChange={(e) => onDone(r, e.target.checked)} aria-label={`${r.name}を${done}にする`} className="h-4 w-4" />
                  {done}
                </label>
              )}
              {/* 仕入金額（住宅改修だけ・任意）と、入れたときだけ利益率（ユーザーの指示「住宅改修のみ、仕入金額を入力する欄をつくる（任意で）
                  仕入れ金額を入力したときのみ、仕入金額の横に利益率が表示されるようにする」2026-12-09）。画面だけ（印刷・見積書・請求書には出さない） */}
              {/* 携帯は、仕入の欄（見積もり待ちはその字）とボタンを同じ段に（ユーザーの指示「携帯でみたときに、空白をなくし上につめる」2026-12-27。前はボタンだけ下の段で、
                  仕入の右が空いていた）。タブレット・パソコンは md:contents で、この囲みがないのと同じ並び。
                  4つのボタンと並ばない幅（拡大表示の iPhone など 350px 未満）は、施工済の右に仕入の欄 */}
              <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 max-[349px]:contents md:contents">
                {r.waiting && (
                  <span className="text-sm text-slate-500 max-md:min-w-[4.5rem] max-md:flex-1 max-md:text-xs max-md:leading-tight md:max-lg:w-[14rem] lg:max-[1099px]:w-[16.25rem] min-[1100px]:max-[1359px]:w-[17.75rem] md:text-right min-[1360px]:w-[19rem]">
                    <span className="inline-block">金額はまだ</span>
                    <span className="inline-block">ありません</span>
                  </span>
                )}
                {onCost && !r.waiting && <CostInput row={r} onCost={onCost} />}
                {actions && <span className="ml-auto">{actions(r)}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
