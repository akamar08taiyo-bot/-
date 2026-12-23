// 住宅改修の見積書と、笹岡工務店への請求書（仕切り計算）と、部材・施工費のマスタを、タブで切り替えて使う1つのアプリ。
// 太陽ポータルの2つの入口（jutaku-mitsumori/・sasaoka/）は同じアプリで、最初に開くタブ（start）だけが違う。
//   見積もり・申請書を作成する：「新規作成」か「一覧から作成」（作った月ごとの一覧）を選ぶ。新規作成で保険者を選ぶと、
//                       様邸の画面に2つのタブ（左に申請書、右に見積書）ができる（ユーザーの指示）。同じ様邸の内容なので、どちらで直しても両方に出る。
//                       申請書は保険者の Excel の様式のまま画面に出して、欄を押して入れる。見積書はいただいた見積書
//                       （苅田町・行橋市・みやこ町用「工事費見積書兼工事費内訳書」・広域連合用「住宅改修内訳明細書」）の形のまま打ち込む。
//                       見積書に打ち込んだ内容は、そのまま笹岡工務店の仕切り計算表・請求書に入る（入れない見積書は外せる）
//   工務店請求書を確認する：請求する月ごとの様邸（仕切り計算表）と、1か月分の御請求書
//   売上見込みを確認する：月ごとの売上の見込み（住宅改修と特定福祉用具を別々に。salesPlan.ts・components/SalesPlanPage.tsx）
//   部材・施工費マスタ：部材リスト（メーカーの仕切価格・定価）と、施工費（笹岡工務店の取付手間の単価）と、
//                       部材＋施工費（常用）のセット（よく使う部材と施工費の組み合わせ）
//   設定
//   ゴミ箱：削除した様邸（見積書・申請書）。元に戻す・完全に削除（trash.ts・components/TrashPage.tsx）

import {useEffect, useMemo, useRef, useState} from 'react';
import {hasEstimateRows} from './calc.ts';
import {JobEditor} from './components/JobEditor.tsx';
import {JobsPage} from './components/JobsPage.tsx';
import {KitsPage} from './components/KitsPage.tsx';
import {LaborPage} from './components/LaborPage.tsx';
import {MaterialsPage} from './components/MaterialsPage.tsx';
import {PhotoJumpButton, PhotoJumpCtx, PhotoJumpFab, scrollToPhotos} from './components/PhotoJump.tsx';
import {jobInsurer} from './estimateForms.ts';
import {SalesPlanPage} from './components/SalesPlanPage.tsx';
import {SettingsPage} from './components/SettingsPage.tsx';
import {TrashPage} from './components/TrashPage.tsx';
import {Btn, ToastProvider, useToast, useTouchUi} from './components/ui.tsx';
import {ProgressDoneSync} from './components/ProgressDoneSync.tsx';
import {LABOR_REV} from './defaults.ts';
import {EstimateEditor} from './estimate/EstimateEditor.tsx';
import {EstimateHome, EstimateList, NewMenu, newEstimate} from './estimate/EstimateList.tsx';
import {useDocImport} from './estimate/DocImport.tsx';
import {isBlankJob} from './blankJob.ts';
import {defaultStaff} from './lastStaff.ts';
import {OrderPage} from './estimate/OrderPage.tsx';
import {RiyuEditor} from './estimate/RiyuEditor.tsx';
import {MadoriEditor} from './madori/MadoriEditor.tsx';
import {ShinseiEditor} from './estimate/ShinseiEditor.tsx';
import {TokuteiEditor} from './estimate/TokuteiEditor.tsx';
import {APP_TITLE, PORTAL_URL, readHash, readReceive, writeHash} from './links.ts';
import {DEMO, DEMO_JOB_VIEWS, DEMO_NAME} from './demo/flag.ts';
import type {JobView, MainTab} from './links.ts';
import type {ShinseiField} from './shinseiPreview.ts';
import {photoIdsInUse, prunePhotos} from './photos.ts';
import {PrintView} from './print/PrintView.tsx';
import type {PrintRequest} from './print/PrintView.tsx';
import {EXAMPLE_KIT_ID, exampleKit} from './samples.ts';
import {CATALOG_EVENT, flushTokutei, readFromTokutei, tokuteiNames, withTokuteiFields, writeTokutei} from './tokuteiLink.ts';
import {DocsButton} from './components/DocsDialog.tsx';
import {CloudBadge} from './components/CloudSection.tsx';
import {canEnter, cloudEnabled, loginGateEnabled, useCloud} from './cloud/useCloud.ts';
import type {Cloud} from './cloud/useCloud.ts';
import {LoginScreen, SyncButton} from './components/LoginScreen.tsx';
import {AdminButton, AdminPanel} from './components/AdminPanel.tsx';
import {isTrashed, liveJobs} from './trash.ts';
import {writeJutakuSalesSummary} from './salesPlan.ts';
import type {AppData, Insurer, Job, Row} from './types.ts';
import {LoadingScreen, StartupError} from './components/StartupGuard.tsx';
import {useNewVersion} from './update.ts';
import {useStore} from './useStore.ts';
import type {Update} from './useStore.ts';
import {tesuri, thisMonth} from './util.ts';

const ALL_TABS: {id: MainTab; label: string}[] = [
  {id: 'estimate', label: '📝 見積もり・申請書を作成する'},
  // 売上見込みは見積もりのすぐ右、工務店の請求書はその右（ユーザーの指示「請求書を確認するではなく、工務店請求書を確認するに変更」
  // 「売上見込みを確認すると、工務店請求書を確認するの位置をいれかえる」2026-10-27。売上見込みは 2026-10-25 に請求書の右に足した）
  {id: 'sales', label: '📈 売上見込みを確認する'},
  {id: 'invoice', label: '🧾 工務店請求書を確認する'},
  {id: 'master', label: '📦 部材・施工費マスタ'},
  {id: 'settings', label: '⚙ 設定'},
  {id: 'trash', label: '🗑 ゴミ箱'}, // 設定のタブの横（ユーザーの指示「設定のタブの横にゴミ箱をつくり」2026-10-25）
];
// （株）イヤーズ デモアプリは、売上見込み（受注残・進捗管理につながる）・工務店請求書（工務店の仕切り）を出さない
// 部材・施工費マスタも出さない（見積書を作らないので。2026-11-12）。はじめのタブの名前も「申請書を作成する」
const TABS = DEMO
  ? ALL_TABS.filter((t) => t.id !== 'sales' && t.id !== 'invoice' && t.id !== 'master').map((t) => (t.id === 'estimate' ? {...t, label: '📝 申請書を作成する'} : t))
  : ALL_TABS;

// タブごとの色（見積書は緑、請求書は紺、売上見込みは青緑、部材・施工費マスタは紫、設定は灰、ゴミ箱は茶色がかった灰）。選んでいるタブは下の画面と同じ色にしてつなげ、
// 広い画面ではタブの上に色の帯（accent）を付けて、どれを選んでいるか分かるようにする
const THEME: Record<MainTab, {head: string; page: string; active: string; sub: string; accent: string}> = {
  estimate: {head: 'bg-[#14532d]', page: 'bg-[#f2f6f4]', active: 'bg-[#f2f6f4] text-[#14532d]', sub: 'text-green-100', accent: 'lg:border-emerald-500'},
  invoice: {head: 'bg-[#0c315e]', page: 'bg-[#f3f6fa]', active: 'bg-[#f3f6fa] text-[#0c315e]', sub: 'text-blue-100', accent: 'lg:border-blue-500'},
  sales: {head: 'bg-[#115e59]', page: 'bg-[#f1f7f6]', active: 'bg-[#f1f7f6] text-[#115e59]', sub: 'text-teal-100', accent: 'lg:border-teal-500'},
  master: {head: 'bg-[#3b1f6b]', page: 'bg-[#f6f4fa]', active: 'bg-[#f6f4fa] text-[#3b1f6b]', sub: 'text-purple-100', accent: 'lg:border-purple-500'},
  settings: {head: 'bg-[#334155]', page: 'bg-[#f4f5f7]', active: 'bg-[#f4f5f7] text-[#334155]', sub: 'text-slate-200', accent: 'lg:border-slate-500'},
  trash: {head: 'bg-[#44403c]', page: 'bg-[#f5f5f4]', active: 'bg-[#f5f5f4] text-[#44403c]', sub: 'text-stone-200', accent: 'lg:border-stone-500'},
};
// 画面の幅（ヘッダー・タブ・中身）はどのタブも同じ。前は見積もりのタブだけ広く（1600px、ほかは 1400px）、広い画面で見積もりのタブを選ぶと
// 全体が左に 100px 動いていた（ユーザーの報告「申請書・見積書を作成するのタブを選んだときのみ、左にぐっと動く」）
const PAGE_WIDTH = 'max-w-[1600px]';

type MasterTab = 'materials' | 'labor' | 'kits';

const MONTH_KEY = 'sasaoka-app:ui-month';

function loadMonth(): string {
  try {
    const m = sessionStorage.getItem(MONTH_KEY);
    if (m && /^\d{4}-\d{2}$/.test(m)) return m;
  } catch {
    /* 使えなければ今月 */
  }
  return thisMonth();
}

/** 中に特定福祉用具のアプリを出すタブか（特定福祉用具申請書・販売見積書・特定福祉用具写真） */
const isTokuteiTab = (v: JobView) => v === 'tokutei' || v === 'hanbai' || v === 'shashin';

/**
 * 様邸の画面のタブ：左から 住宅改修申請書・工事見積書・特定福祉用具申請書・販売見積書・理由書・平面図・特定福祉用具写真（ユーザーの指示「住宅改修申請書、工事見積書、特定福祉用具申請書、販売見積書の順にする」、2026-10-23。
 * その前は「上のタブのところに、住宅改修申請書、特定福祉用具申請書、工事見積書、理由書の順番で、並べてください」、2026-10-22。
 * その前は「新規作成で、保険者を選んだら、2種類、タブを作る。左側に、申請書、右側に見積もり」・「必要に応じて住宅改修の理由書にも飛べるようにする」）。
 * 同じ様邸の内容（氏名・住所・被保険者番号・改修の箇所・金額）なので、どれで直しても、ほかにすぐ出る。特定福祉用具申請書は、特定福祉用具のアプリをお客様の情報を渡して中に出す（TokuteiEditor.tsx）
 */
function JobTabs({view, onView, cls}: {view: JobView; onView: (v: JobView) => void; cls: (on: boolean) => string}) {
  // 携帯（md 未満）だけ、タブの下に「📷 写真へ」（写真の欄へ飛ぶ。タブではない。タブレットは JobHeader.tsx。PhotoJump.tsx）。
  // タブは7つ。携帯は4つずつ2段で、8つ目の所に「📷 写真へ」（前は6つを3つずつ2段と、その下に「📷 写真へ」の段。2026-12-23）
  // ユーザーの指示「住宅改修申請書、工事見積書、特定福祉用具申請書、販売見積書の順にする」（2026-10-23）。理由書は最後
  // 3つ目は携帯（md 未満）の短い名前（2行。ユーザーの指示「上のタブの部分をコンパクトにして、あまりスクロール幅が少ないように。携帯で見た場合」2026-11-11）
  const tabs: [JobView, string, string][] = [
    ['shinsei', '📝 住宅改修申請書', '📝住宅改修\n申請書'],
    ['estimate', '📋 工事見積書', '📋工事\n見積書'],
    ['tokutei', '🛁 特定福祉用具申請書', '🛁特定福祉\n用具申請書'],
    ['hanbai', '🏷 販売見積書', '🏷販売\n見積書'],
    ['riyu', '📄 理由書', '📄\n理由書'],
    // 平面図（見取図）を描く（ユーザーの指示「平面図をつくれるような機能を追加する。まどりっちの機能やマイホームクラウドの機能もつけくわえる」2026-11-09。madori/）
    ['madori', '📐 平面図', '📐\n平面図'],
    // 特定福祉用具の納品写真（ユーザーの指示「特定福祉用具写真のタブを追加で作成する」2026-12-23。平面図の右）
    ['shashin', '📷 特定福祉用具写真', '📷特定福祉\n用具写真'],
  ].filter(([v]) => !DEMO || DEMO_JOB_VIEWS.includes(v as JobView)) as [JobView, string, string][]; // デモは住宅改修申請書と平面図だけ（DEMO_JOB_VIEWS）
  const many = tabs.length > 4; // デモは少ないので、字・余白を小さくしない
  // 画面の上の帯のタブ（ユーザーの指示「メインタブが二つある為、わかりづらい。住宅改修申請書、工事見積書、特定福祉用具申請書、販売見積書、理由書がメインのタブに入る」2026-11-03。
  // 前は帯の下の白い枠のタブ）。スマホ・タブレットの縦の幅では2つずつ並べる（5つ目の理由書は1段まるごと。「📷 写真へ」があるときは理由書のとなり）
  return (
    <div
      data-job-tabs
      role="tablist"
      aria-label="住宅改修申請書・工事見積書・特定福祉用具申請書・販売見積書・理由書・平面図・特定福祉用具写真"
      // 携帯・タブレットの縦は「☰」のとなりに1段（デモは4つまで）か2段（7つを4つずつ。どちらも2行の短い名前）。前は2つずつ3段で、方眼までのスクロールが長かった
      className={`grid min-w-0 flex-1 gap-1 ${tabs.length <= 2 ? 'grid-cols-2 md:flex' : tabs.length <= 4 ? 'grid-cols-4 md:flex' : 'grid-cols-4 lg:flex'} md:gap-1.5`}
    >
      {tabs.map(([v, text, short]) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={view === v}
          aria-label={text}
          onClick={() => onView(v)}
          className={`${cls(view === v)} max-md:!min-h-10 max-md:!whitespace-pre-line max-md:!py-1 max-md:!text-[12px] max-md:!leading-tight ${many ? 'max-md:!px-0.5 md:max-lg:!whitespace-pre-line md:max-lg:!px-1 md:max-lg:!py-1 md:max-lg:!text-[15px] md:max-lg:!leading-tight lg:!px-1.5 lg:!text-[14px] xl:!px-3 xl:!text-[16px] min-[90rem]:!px-4 min-[90rem]:!text-[17px]' : 'max-md:!px-1'}`}
        >
          <span className={many ? 'lg:hidden' : 'md:hidden'}>{short}</span>
          <span className={many ? 'max-lg:hidden' : 'max-md:hidden'}>{text}</span>
        </button>
      ))}
      <PhotoJumpButton className={`rounded-lg bg-sky-50 md:hidden ${many ? 'px-0.5 text-[12px]' : 'col-span-full px-2 py-1.5 text-sm'}`} />
    </div>
  );
}

/**
 * 画面の上の帯の左の端（「← 業務アプリポータルへ戻る」の真下）の「☰ メニュー ▼」：見積もり・申請書を作成する（一覧・新規作成）・売上見込みを確認する・工務店請求書を確認する・部材・施工費マスタ・設定・ゴミ箱
 * （ユーザーの指示「売上見込みを確認する、工務店請求書、部材・施工費マスタ、設定、ゴミ箱は、プルダウンにして右隅におく」2026-11-03。前は帯に6つのタブ）。
 * 押す・外を押す・Esc で閉じる。ゴミ箱に入っている件数はメニューの中の「🗑 ゴミ箱」の右だけ
 * （前はメニューのボタンにも「🗑 11」と出していたが、ユーザーの指示「ここのゴミ箱の数量は不要」2026-11-03 で外した）
 */
function NavMenu({tab, onTab, trashCount, top = false, onOldList}: {tab: MainTab; onTab: (t: MainTab) => void; trashCount: number; top?: boolean; onOldList?: () => void}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    // 帯の左の端（「← 業務アプリポータルへ戻る」の真下）。top：様邸のタブ（5つ）を出しているとき、携帯・タブレットの縦（md 未満）は、タブの上の段に1つだけ
    // （タブの横に並べると、タブの幅が狭くなって「住宅改修申請書」などがはみ出した）
    // 携帯で様邸のタブを出しているときは、タブの左に「☰」だけ（字は読み上げ用に残す。2026-11-11 前はタブの上の1段まるごと）
    <div ref={ref} className={`relative shrink-0 self-center lg:self-start lg:pt-1.5 ${top ? 'max-md:self-stretch' : ''}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg bg-white/15 px-3 text-[15px] font-bold text-white hover:bg-white/25 lg:text-base ${top ? 'max-md:h-full max-md:min-h-10 max-md:px-2.5 max-md:text-lg' : ''}`}
      >
        ☰<span className={top ? 'max-md:sr-only' : ''}> メニュー</span>
        <span aria-hidden="true" className={top ? 'max-md:hidden' : ''}>
          {open ? '▲' : '▼'}
        </span>
      </button>
      <div
        role="menu"
        aria-label="メニュー"
        className={`${open ? 'grid' : 'hidden'} absolute left-0 top-full z-40 mt-1 w-max min-w-[16rem] gap-1 rounded-xl border border-slate-200 bg-white p-2 text-slate-800 shadow-2xl`}
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setOpen(false);
              onTab(t.id);
            }}
            aria-current={tab === t.id ? 'page' : undefined}
            className={`flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-left text-[15px] font-bold ${tab === t.id ? 'bg-emerald-50 text-[#14532d]' : 'hover:bg-slate-100'}`}
          >
            {t.label}
            {t.id === 'trash' && trashCount > 0 && <span className="rounded-full bg-stone-200 px-2 text-[13px] leading-5 tabular-nums">{trashCount}</span>}
          </button>
        ))}
        {/* これまでの見積書の一覧（お客様名で探す・請求書（一覧）を作る）。メインの一覧は 2026-12-09 から売上見込みの画面にしたので、ここから開く */}
        {onOldList && (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOldList();
            }}
            className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-left text-[15px] font-bold hover:bg-slate-100"
          >
            📋 見積書の一覧（探す・請求書を作る）
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * メインの一覧（売上見込みの画面）の上の段の初め：← 戻る（新規作成の入口へ）・＋ 新規作成 ▼・📥 取り込む（申請書・見積書・理由書の Excel。DocImport.tsx）。
 * これまでの見積書の一覧の上の段にあったもの（ユーザーの指示「一覧を売上見込みに置きかえる。上に＋新規作成と取り込むは残す」2026-12-09）
 */
function ListLead({data, update, onBack, onNew, onImported}: {data: AppData; update: Update; onBack: () => void; onNew: (insurer: Insurer) => void; onImported: (month: string) => void}) {
  const docs = useDocImport(data, update, onImported);
  return (
    <>
      <Btn color="white" className="!text-base" onClick={onBack}>
        ← 戻る
      </Btn>
      <NewMenu onNew={onNew} />
      <Btn color="white" className="!text-base" onClick={docs.pick}>
        📥 取り込む
      </Btn>
      {docs.element}
    </>
  );
}

/** 何も入れていない見積書・様邸・申請書（作ってすぐ戻ったもの。残さない。blankJob.ts）。平面図の図だけ入れた様邸は残す */
const isEmpty = isBlankJob;

/**
 * 開いたらまず Google でログイン（ユーザーの指示「このアプリでもログインして入るようにする。タブレットでも連動できるようにする」2026-12-03）。
 * 管理者が承認した人（受注残・進捗管理の「利用者の管理」）だけが入れる。承認されたあとは、合言葉を決めて同期すると、パソコン・タブレットで同じデータになる。
 * 同期（useCloud）はこの1か所だけで持ち、ログインの画面と中の画面の両方に渡す
 */
export default function App({start}: {start: MainTab}) {
  // 常時同期（設定のタブの「☁ スマホ・パソコンの同期」。cloud/）
  const [cloudOn] = useState(cloudEnabled);
  const [gateOn] = useState(() => cloudOn && !DEMO && loginGateEnabled()); // デモ（年度の見本）は出さない
  const cloud = useCloud(cloudOn, gateOn);
  if (gateOn && !canEnter(cloud.account)) {
    return (
      <ToastProvider>
        <LoginScreen cloud={cloud} />
      </ToastProvider>
    );
  }
  return <ToastProvider><MainApp start={start} cloud={cloud} cloudOn={cloudOn} gateOn={gateOn} /></ToastProvider>;
}

function MainApp({start, cloud, cloudOn, gateOn}: {start: MainTab; cloud: Cloud; cloudOn: boolean; gateOn: boolean}) {
  const store = useStore();
  const toast = useToast();
  const navigation = useRef(0);
  const newVersion = useNewVersion();
  // 携帯・タブレットか（様邸の画面の右下の「📷 写真へ」を出す。PhotoJump.tsx）
  const touch = useTouchUi();
  // URL に #tab=…&job=… があれば、そのタブ・見積書（様邸）を開く（前の版の #job=… は、最初のタブで開く）
  const [initial] = useState(readHash);
  // 携帯から送った様邸のデータのメールのリンク（#receive）：見積もり・申請書を作成するの入口で、受け取る画面を出す（EstimateHome・DocImport.tsx）
  const [receive, setReceive] = useState(readReceive);
  const [tab, setTab] = useState<MainTab>(receive ? 'estimate' : (initial.tab ?? start));
  const syncBackRef = useRef<MainTab | null>(null); // 同期のボタンで設定を開く前の画面
  const [adminOpen, setAdminOpen] = useState(false); // 利用者の管理（管理者だけ。AdminPanel.tsx）
  const [estimateId, setEstimateId] = useState<string | null>(!receive && (initial.tab ?? start) === 'estimate' ? initial.job : null);
  const [invoiceId, setInvoiceId] = useState<string | null>((initial.tab ?? start) === 'invoice' ? initial.job : null);
  // 見積もり・申請書を作成する：最初の画面（新規作成・一覧から作成）か、月ごとの一覧か
  // URL から見積書を開いたとき（読み直したとき）は、戻ると一覧
  // list：メインの一覧＝売上見込みの画面（ユーザーの指示「現在売上見込みで表示されている画面そのものを、メインの画面におく」
  // 「一覧を売上見込みに置きかえる」2026-12-09）。old：これまでの見積書の一覧（メニューの「📋 見積書の一覧」・サンプル・取り込んだあと・デモアプリ）
  const [estimateView, setEstimateView] = useState<'home' | 'list' | 'old'>(estimateId ? (DEMO ? 'old' : 'list') : 'home');
  // 見積書の画面か、そこから開いた発注書・申請書か（見積書を閉じると見積書の画面にもどる）
  const [jobView0, setJobView] = useState<JobView>(estimateId ? initial.view : 'estimate');
  // 申請書のタブのプレビューで理由書だけの欄（大分市の理由書（表））を押したとき：理由書のタブで入れる項目
  const [riyuGo, setRiyuGo] = useState<ShinseiField | null>(null);
  const [estimateMonth, setEstimateMonth] = useState(thisMonth);
  // 申請書・見積書・理由書を取り込んだら、その月の見積書の一覧を出す（DocImport.tsx）
  const showImported = (m: string) => {
    setEstimateMonth(m);
    setEstimateView('old');
  };
  const [month, setMonth] = useState(loadMonth); // 工務店請求書を確認する：請求する月
  const [salesMonth, setSalesMonth] = useState(thisMonth); // 売上見込みを確認する：売上の月
  const [masterTab, setMasterTab] = useState<MasterTab>('materials');
  const [print, setPrint] = useState<PrintRequest | null>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(MONTH_KEY, month);
    } catch {
      /* 覚えられなくても困らない */
    }
  }, [month]);

  const all = store.data; // ゴミ箱の様邸も入ったデータ（保存・写真の掃除・設定のバックアップ・ゴミ箱のタブ）
  // 画面に出すデータ：ゴミ箱の様邸を除く（見積もりの一覧・請求書・発注書・探す・件数・印刷に出さない。trash.ts）。
  // 様邸の一覧を書きかえるときの update は、ゴミ箱の様邸も入った今の並びを受け取る（並びごと置きかえないこと。サンプルを入れるときなど）
  // 様邸の並びが変わったときだけ作り直す（部材・設定を直しただけなら、一覧・請求書の計算に同じ並びを渡す）
  const allJobs = all?.jobs;
  const live = useMemo(() => (allJobs ? liveJobs(allJobs) : null), [allJobs]);
  const data = useMemo(() => (all && live ? (live === all.jobs ? all : {...all, jobs: live}) : null), [all, live]);
  const trashCount = allJobs && live ? allJobs.length - live.length : 0;
  // 受注残・進捗管理に、見積書のある様邸ごとの金額のまとめを渡す（salesPlan.ts の writeJutakuSalesSummary。ゴミ箱の様邸は渡さない）。様邸・設定が変わるたびに書き直す
  const liveSettings = all?.settings;
  useEffect(() => {
    if (live && liveSettings) writeJutakuSalesSummary(live, liveSettings);
  }, [live, liveSettings]);
  const estimateJob = useMemo(() => (data && estimateId ? (data.jobs.find((j) => j.id === estimateId) ?? null) : null), [data, estimateId]);
  // （株）イヤーズ デモアプリは住宅改修申請書と平面図だけ（ユーザーの指示「見積もり作成機能はなくそうかなと思います。申請書と、平面図のみで」
  // 「理由書作成へ連動する機能については不要です」2026-11-12）。ほかの画面（見積書・理由書・発注書）へ行こうとしたときは申請書を出す
  const jobView: JobView = DEMO && !DEMO_JOB_VIEWS.includes(jobView0) ? 'shinsei' : jobView0;
  // 請求書に入れていない見積書（「笹岡工務店の請求書に入れる」を外したもの）は、請求書の画面では開かない
  const invoiceJob = useMemo(() => (data && invoiceId ? (data.jobs.find((j) => j.id === invoiceId && j.shikiri) ?? null) : null), [data, invoiceId]);
  const loaded = data !== null;
  // 開いている様邸の請求する月の一覧に戻れるように、その月にしておく
  useEffect(() => {
    if (invoiceJob) setMonth(invoiceJob.month);
  }, [invoiceJob?.id]);
  useEffect(() => {
    if (loaded) writeHash(tab, tab === 'estimate' ? (estimateJob?.id ?? null) : tab === 'invoice' ? (invoiceJob?.id ?? null) : null, tab === 'estimate' ? jobView : 'estimate');
  }, [loaded, tab, estimateJob?.id, invoiceJob?.id, jobView]);
  // 見積書を閉じたら、発注書・申請書も閉じる
  useEffect(() => {
    if (loaded && !estimateJob) setJobView('estimate');
  }, [loaded, estimateJob?.id]);
  // 🛁 特定福祉用具申請書のタブを開いた様邸。中のアプリの案件はこの様邸の id につながるので、そちらにだけ入れた（住宅改修は空の）様邸も
  // 離れるときに消さない（前は消えて、特定福祉用具の案件が行き先のない id につながったままになり、作り直すと案件が2つになった）
  const tokuteiOpened = useRef(new Set<string>());
  useEffect(() => {
    if (estimateJob && isTokuteiTab(jobView)) tokuteiOpened.current.add(estimateJob.id);
  }, [estimateJob?.id, jobView]);
  useEffect(() => {
    document.title = DEMO ? `${DEMO_NAME}｜${APP_TITLE}` : APP_TITLE;
  }, []);
  // 部材＋施工費（常用）の例を1つ入れておく（ユーザーの指示。一度だけ。消したら入れ直さない）
  useEffect(() => {
    if (!data || data.settings.kitExample) return;
    const kit = exampleKit(data.materials, data.labor);
    store.update('kits', (list) => (list.some((k) => k.id === EXAMPLE_KIT_ID) ? list : [...list, kit]));
    store.update('settings', (s) => ({...s, kitExample: true}));
  }, [loaded]);
  // 取付手間に見積の単価ができる前に作った見積書：取付手間のマスタの見積の単価を入れる（一度だけ）
  useEffect(() => {
    if (!data || data.settings.laborEst) return;
    const est = new Map(data.labor.map((l) => [l.id, l.estPrice]));
    const fix = (r: Row): Row => (r.kind === 'labor' && r.refId && r.estPrice === null && est.get(r.refId) != null ? {...r, estPrice: est.get(r.refId) ?? null} : r);
    store.update('jobs', (jobs) => {
      const next = jobs.map((j) => (j.places.some((p) => p.rows.some((r) => fix(r) !== r)) ? {...j, places: j.places.map((p) => ({...p, rows: p.rows.map(fix)}))} : j));
      return next.some((j, i) => j !== jobs[i]) ? next : jobs;
    });
    store.update('settings', (s) => ({...s, laborEst: true}));
  }, [loaded]);
  // 取付手間の見積の単価を直した（版2：踏台 木 は1箇所 2,000円。ユーザーの指示）。前に保存したマスタと見積書の行で、空のままのものだけ直す（一度だけ。手で入れた単価は変えない）
  useEffect(() => {
    if (!data || data.settings.laborRev >= LABOR_REV) return;
    const fixes = new Map<string, number>([['l07', 2000]]);
    store.update('labor', (list) => {
      const next = list.map((l) => (l.estPrice === null && fixes.has(l.id) ? {...l, estPrice: fixes.get(l.id) ?? null} : l));
      return next.some((l, i) => l !== list[i]) ? next : list;
    });
    const fix = (r: Row): Row => (r.kind === 'labor' && r.refId && r.estPrice === null && fixes.has(r.refId) ? {...r, estPrice: fixes.get(r.refId) ?? null} : r);
    store.update('jobs', (jobs) => {
      const next = jobs.map((j) => (j.places.some((p) => p.rows.some((r) => fix(r) !== r)) ? {...j, places: j.places.map((p) => ({...p, rows: p.rows.map(fix)}))} : j));
      return next.some((j, i) => j !== jobs[i]) ? next : jobs;
    });
    store.update('settings', (s) => ({...s, laborRev: LABOR_REV}));
  }, [loaded]);
  // 名前の「手摺」は「手すり」と書く（ユーザーの指示「手摺ではなく、手すり」）。前に保存した部材リスト・施工費（安寿框手摺）・常用のセット・
  // 見積書の行の名前を一度だけ直す（あとで自分で打った文字は変えない）
  useEffect(() => {
    if (!data || data.settings.tesuri) return;
    const fixName = <T extends {name: string}>(x: T): T => (tesuri(x.name) === x.name ? x : {...x, name: tesuri(x.name)});
    const fixList = <T extends {name: string}>(list: T[]): T[] => {
      const next = list.map(fixName);
      return next.some((x, i) => x !== list[i]) ? next : list;
    };
    const fixRows = <T extends {rows: Row[]}>(x: T): T => {
      const rows = fixList(x.rows);
      return rows === x.rows ? x : {...x, rows};
    };
    store.update('materials', fixList);
    store.update('labor', fixList);
    store.update('kits', (kits) => {
      const next = kits.map((k) => fixRows(fixName(k)));
      return next.some((k, i) => k !== kits[i]) ? next : kits;
    });
    store.update('jobs', (jobs) => {
      const next = jobs.map((j) => {
        const places = j.places.map(fixRows);
        return places.some((p, i) => p !== j.places[i]) ? {...j, places} : j;
      });
      return next.some((j, i) => j !== jobs[i]) ? next : jobs;
    });
    store.update('settings', (s) => ({...s, tesuri: true}));
  }, [loaded]);

  // どの様邸からも使われなくなった写真（写真を消した・差し替えた・様邸を完全に削除した）を、この端末から消す。開いたときと、ゴミ箱で完全に削除して保存できたあと。
  // ほかのタブで入れたばかりの写真（まだ様邸に保存されていないかもしれない）を消さないように、1時間より前に入れた写真だけ
  // 残すのは様邸のどこかに書いてある番号すべて（箇所の写真・平面図の図のほか、あとから足した項目の写真も消さない。`photoIdsInUse`）。
  // ゴミ箱の様邸の写真も残す（完全に削除するまで）
  // 特定福祉用具のタブ（中のアプリ）で直したお客様の情報を、この様邸にも入れる（⇔。tokuteiLink.ts の withTokuteiFields。請求書に入れるか・見積もり作成日は変えない）。
  // 次に開くときに古い値を渡さないよう、受け渡しの localStorage も新しくする
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin) return;
      const m = readFromTokutei(e.data);
      if (!m) return;
      store.update('jobs', (list) =>
        list.map((j) => {
          if (j.id !== m.job || isTrashed(j)) return j;
          const next = withTokuteiFields(j, m.fields);
          if (next !== j) writeTokutei(next);
          return next;
        }),
      );
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [store.update]);
  // 様邸の画面の左の「📖 カタログを表示」「🖨 カタログを印刷」：カタログは特定福祉用具のアプリにあるので、🛁 のタブを開く（販売見積書のタブならそのまま）。
  // 頼みは TokuteiEditor.tsx が中のアプリに渡す（tokuteiLink.ts の askCatalog）
  useEffect(() => {
    const onCatalog = () => setJobView((v) => (isTokuteiTab(v) ? v : 'tokutei'));
    window.addEventListener(CATALOG_EVENT, onCatalog);
    return () => window.removeEventListener(CATALOG_EVENT, onCatalog);
  }, []);
  const [pruneTick, setPruneTick] = useState(0);
  useEffect(() => {
    if (!all) return;
    prunePhotos(photoIdsInUse(all.jobs), Date.now() - 60 * 60 * 1000).catch(() => undefined);
  }, [loaded, pruneTick]);
  // ゴミ箱で完全に削除したら、保存できてから写真の掃除（保存のときにほかのタブで元に戻した様邸とまとめたら、それは残っているので写真も消さない）。
  // 保存はこの描画のあと（update の中身は描画のときに動くので、押したすぐあとに flush しても、まだ保存するものがない）
  const [purgeTick, setPurgeTick] = useState(0);
  useEffect(() => {
    if (purgeTick) void store.flush().then((ok) => ok && setPruneTick((n) => n + 1));
  }, [purgeTick]);

  if (store.loadError) return <StartupError message={`データを読み込めませんでした：${store.loadError}`} />;
  if (!data || !all) return <LoadingScreen />;

  const theme = THEME[tab];
  // ゴミ箱に移した様邸は消さない（何も入れていない様邸でも、削除を押したならゴミ箱に残す）
  const removeIfEmpty = (job: Job | null) => {
    // 特定福祉用具申請書だけを作っている様邸（特定福祉用具の方にお客様名がある）は空でも消さない（前に開いたときの案件が、次に開いて戻ると消えていた）
    if (job && isEmpty(job) && !tokuteiOpened.current.has(job.id) && !tokuteiNames().has(job.id)) store.update('jobs', (list) => list.filter((j) => j.id !== job.id || isTrashed(j)));
  };
  // 特定福祉用具申請書のタブを離れるときは、中の特定福祉用具のアプリの保存が終わってから（枠を消すと保存が途中で止まる。tokuteiLink.ts）
  const leaveTokutei = (go: () => void) => {
    const id = ++navigation.current;
    if (tab !== 'estimate' || !estimateJob || !isTokuteiTab(jobView)) return go();
    void flushTokutei().then((saved) => {
      if (id !== navigation.current) return;
      if (saved) go();
      else toast('特定福祉用具の保存を確認できません。入力を残しています。もう一度お試しください。', 'error');
    });
  };
  const leavePage = (go: () => void) => leaveTokutei(() => {
    void store.flush().then((saved) => {
      if (saved) go();
      else toast('この端末に保存できません。入力を残しています。', 'error');
    });
  });
  const goTab = (t: MainTab) => leaveTokutei(() => openTab(t));
  const openTab = (t: MainTab) => {
    // 同じタブをもう一度押したら、そのタブの最初の画面に戻る
    if (t === tab) {
      if (t === 'estimate') {
        removeIfEmpty(estimateJob);
        setEstimateId(null);
        setEstimateView('home');
        setJobView('estimate');
      }
      if (t === 'invoice') {
        // 様邸から一覧に戻る（様邸の画面の左上は「← 見積もりへ戻る」なので、一覧へはこのタブで戻る）。請求月を変えていたら、その月の一覧
        if (invoiceJob && !isEmpty(invoiceJob)) setMonth(invoiceJob.month);
        removeIfEmpty(invoiceJob);
        setInvoiceId(null);
      }
    }
    setTab(t);
  };
  // 新規作成：保険者を選ぶと、申請書と見積書のタブのある様邸の画面を開く（左の申請書のタブから）。
  // 見積書に行を入れるまでは、見積もり作成日は空・笹岡工務店の請求書には入れない（申請書だけの様邸を請求書に入れないため。calc.ts の startEstimate）
  const newOne = (insurer: Insurer) => {
    const j = newEstimate(insurer, data.settings.applicationStaff || defaultStaff(data.settings));
    store.update('jobs', (jobs) => [...jobs, j]);
    setEstimateId(j.id);
    setJobView('shinsei');
  };
  const openShinsei = (id: string) => {
    setEstimateId(id);
    setJobView('shinsei');
  };
  // 一覧から開く：見積書を作ってあれば見積書のタブ、まだ申請書だけなら申請書のタブ
  const openJob = (id: string) => {
    const j = data.jobs.find((x) => x.id === id);
    setEstimateId(id);
    setJobView(j && !j.estDate && !hasEstimateRows(j) ? 'shinsei' : 'estimate');
  };
  // 「📗 Excelで保存」「✉ メールで送付」（どのタブからも同じ。DocsDialog.tsx。初めは開いているタブの書類だけにチェック）。作る前に、開いている特定福祉用具のタブの変更と、
  // この様邸の変更を保存させる。Excelで保存は上の段（JobHeader.tsx）の2段目の初め、メールで送付は3段目の初め（前の「📦 まとめて保存」の所。
  // ユーザーの指示「Excel で保存っていうので、一つに…プラスアルファで、メールで送付」2026-10-30）
  // 特定福祉用具写真のタブは、写真用紙の入っている特定福祉用具申請書（同じ Excel の「完了写真」などのシート）
  const docView = jobView === 'order' ? 'estimate' : jobView === 'shashin' ? 'tokutei' : jobView;
  const docs = estimateJob && {
    excel: <DocsButton mode="excel" job={estimateJob} s={data.settings} view={docView} onBeforeSave={() => Promise.all([flushTokutei(), store.flush()])} />,
    mail: <DocsButton mode="mail" job={estimateJob} s={data.settings} view={docView} onBeforeSave={() => Promise.all([flushTokutei(), store.flush()])} />,
  };
  // 特定福祉用具の3つのタブは、写真用紙がある保険者だけ納品写真へ。販売見積書からは特定福祉用具写真のタブへ（申請書のタブは、その中の納品写真の欄へ）
  const isSaleView = isTokuteiTab(jobView);
  const canJumpPhotos = !isSaleView || (!!estimateJob && ['kanda', 'yukuhashi', 'miyako', 'kouiki'].includes(jobInsurer(estimateJob)));
  const goPhotos = () => {
    if (isSaleView) {
      if (jobView !== 'hanbai') scrollToPhotos(true);
      else leaveTokutei(() => {
        setJobView('shashin');
        scrollToPhotos(true);
      });
      return;
    }
    if (jobView === 'shinsei') scrollToPhotos();
    else
      leaveTokutei(() => {
        setJobView('shinsei');
        scrollToPhotos();
      });
  };
  // 帯のタブの形（見積もり・申請書を作成する・様邸の5つのタブ・いま開いているメニューの画面）。選んでいるタブは下の画面と同じ色＋上の色の帯
  const tabCls = (on: boolean) =>
    `flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[15px] font-bold transition max-sm:px-2 max-sm:text-sm sm:text-base lg:min-h-[3.25rem] lg:rounded-b-none lg:rounded-t-xl lg:border-t-4 lg:px-3 lg:text-[15px] xl:px-5 xl:text-[17px] ${
      on ? `${theme.active} ${theme.accent}` : 'bg-white/10 text-white hover:bg-white/20 lg:border-transparent'
    }`;
  const jobOpen = tab === 'estimate' && !!estimateJob;
  // 見積書と請求書（仕切り計算表）を行き来する（同じ様邸を開く）
  const openEstimate = (id: string) => {
    setEstimateId(id);
    setJobView('estimate');
    setTab('estimate');
  };
  // 売上見込みから開く：住宅改修は工事見積書、特定福祉用具は販売見積書のタブ
  const openFromSales = (id: string, view: 'estimate' | 'hanbai' | 'shinsei') => {
    setEstimateId(id);
    setJobView(view);
    setTab('estimate');
  };
  const openInvoice = (id: string) => {
    setInvoiceId(id);
    setTab('invoice');
  };
  const goMaster = (t: MasterTab = 'materials') => {
    setMasterTab(t);
    setTab('master');
  };
  return (
    <>
      {/* 受注残・進捗管理の売上済を、施工済・納品済に合わせる（progressDone.ts。2026-12-10）。同期を始めた端末は、クラウドを読み終えてから */}
      {all && !DEMO && <ProgressDoneSync data={all} update={store.update} ready={!cloudOn || (cloud.view.state !== 'starting' && cloud.view.state !== 'syncing')} />}
      {newVersion && (
        // 新しい版が出ている（スマホなどで前の版が出たままのとき）。打ち込んだ内容を保存してから読み込み直す
        <div role="status" className="no-print sticky top-0 z-50 flex flex-wrap items-center justify-center gap-3 border-b border-amber-300 bg-amber-100 px-4 py-2 text-sm font-bold text-slate-900 shadow">
          このアプリの新しい版が出ています。
          <button
            type="button"
            // 保存できなかったときは読み込み直さない（読み込み直すと、直したところが消える。保存できなかったことは画面の上に出る）
            onClick={() => leavePage(() => location.reload())}
            className="rounded-md border border-slate-900/20 bg-white px-3 py-1.5 font-bold text-slate-900 shadow-sm hover:bg-amber-50"
          >
            ⟳ 読み込み直す
          </button>
        </div>
      )}
      <div className={`min-h-screen ${theme.page} text-slate-800 ${print ? 'no-print' : ''}`}>
        {/* 様邸の画面の「📷 写真へ」（携帯・タブレット。上の段の JobTabs と JobHeader.tsx の PhotoJumpButton）が飛ぶ先。上の段にもあるので header ごと包む */}
        <PhotoJumpCtx.Provider value={canJumpPhotos ? goPhotos : null}>
        <header className={`no-print ${theme.head} text-white transition-colors`}>
          {/* 携帯は低く（住のしるし・「この端末に自動保存しました」は出さない。保存できなかったときの赤い知らせは出す。2026-11-11） */}
          <div className={`mx-auto flex ${PAGE_WIDTH} flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 max-md:gap-x-3 max-md:gap-y-1 max-md:py-1.5`}>
            {/* 業務アプリポータルへ戻るボタンは左上（全アプリ共通の形 .taiyo-portal-back。ユーザーの指示「太陽ポータルに戻るボタンは左上に設置」2026-10-28。前は右上） */}
            {/* （株）イヤーズ デモアプリは、ポータルへ戻るボタンの代わりにデモの名前（demo/flag.ts） */}
            {DEMO ? (
              <span className="rounded-md border border-white/40 bg-white px-2.5 py-1 text-sm font-bold text-[#14532d]" data-demo-name>
                {DEMO_NAME}
              </span>
            ) : (
              <a href={PORTAL_URL} className="taiyo-portal-back" onClick={(e) => {
                if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                leavePage(() => location.assign(PORTAL_URL));
              }}>
                ← 業務アプリポータルへ戻る
              </a>
            )}
            <div className="flex items-center gap-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-white/15 text-lg font-black max-md:hidden">住</div>
              <div>
                <div className="text-base font-bold leading-tight max-md:text-sm">{APP_TITLE}</div>
                {/* 「請求先：笹岡工務店」は出さない（ユーザーの指示）。営業所だけ */}
                <div className={`text-[11px] ${theme.sub}`}>{data.settings.officeName || '営業所未設定'}</div>
              </div>
            </div>
            {gateOn && (
              <div className="flex flex-1 flex-col items-center justify-center gap-1.5 max-md:order-last max-md:basis-full max-md:flex-row max-md:flex-wrap">
                {/* 押すと設定（同期）を開く。設定を開いているときにもう一度押すと、前の画面に戻る（ユーザーの指示「もう一回押すともとに戻るようにする」2026-12-04） */}
                <SyncButton
                  cloud={cloud}
                  open={tab === 'settings'}
                  onOpen={() => {
                    if (tab === 'settings') goTab(syncBackRef.current ?? 'estimate');
                    else {
                      syncBackRef.current = tab;
                      goTab('settings');
                    }
                  }}
                />
                {/* 管理者だけ：利用者の管理（ユーザーの指示「利用者の管理はここにも出す」2026-12-04）。同期のボタンの下。申請が来ていれば件数も出す */}
                {cloud.account.admin && cloud.account.user && <AdminButton onOpen={() => setAdminOpen(true)} />}
              </div>
            )}
            {adminOpen && cloud.account.admin && cloud.account.user && <AdminPanel adminEmail={cloud.account.user.email} onClose={() => setAdminOpen(false)} />}
            <div className={`ml-auto flex flex-wrap items-center gap-3 text-[11px] ${theme.sub}`}>
              {store.saveError ? (
                <span className="rounded bg-rose-100 px-2 py-1 font-bold text-rose-800">{store.saveError}</span>
              ) : (
                <span className="max-md:hidden">{store.savedAt ? 'この端末に自動保存しました' : 'この端末に自動保存します'}</span>
              )}
              {cloudOn && !gateOn && <CloudBadge view={cloud.view} />}
            </div>
          </div>
          {/* 上の帯のタブ：様邸を開いているときは 住宅改修申請書・工事見積書・特定福祉用具申請書・販売見積書・理由書（JobTabs）、ほかは「見積もり・申請書を作成する」と
              いま開いている画面。売上見込み・工務店請求書・部材・施工費マスタ・設定・ゴミ箱は左の端の「☰ メニュー ▼」（ユーザーの指示「メインタブが二つある為、わかりづらい…
              プルダウンにして右隅におく」2026-11-03。前は帯に6つのタブ、様邸のタブはその下の白い枠）。字は大きく・高く（「タブももう少し大きく見やすくする」2026-10-25） */}
          <nav aria-label="画面" className={`mx-auto flex ${PAGE_WIDTH} items-start gap-1.5 px-3 pb-3 max-md:pb-2 ${jobOpen ? 'max-md:items-stretch' : 'max-md:flex-wrap'} lg:pb-0`}>
            {/* 「☰ メニュー ▼」は左の端（「← 業務アプリポータルへ戻る」の真下。ユーザーの指示「メニューは太陽ポータルに戻るの下左上にもってくる」2026-11-03。前は右の隅） */}
            <NavMenu
              tab={tab}
              onTab={goTab}
              trashCount={trashCount}
              top={jobOpen}
              onOldList={
                DEMO
                  ? undefined
                  : () =>
                      leaveTokutei(() => {
                        removeIfEmpty(estimateJob);
                        setEstimateId(null);
                        setJobView('estimate');
                        setEstimateView('old');
                        setTab('estimate');
                      })
              }
            />
            {jobOpen ? (
              <JobTabs view={jobView} onView={(v) => leaveTokutei(() => setJobView(v))} cls={tabCls} />
            ) : (
              // スマホで「☰ メニュー」の右に入りきらないときは、メニューの下の段へ（min-w-min。前は右にはみ出した）
              <div className="flex min-w-min flex-1 flex-wrap gap-1.5 md:min-w-0">
                <button type="button" onClick={() => goTab('estimate')} aria-current={tab === 'estimate' ? 'page' : undefined} className={tabCls(tab === 'estimate')}>
                  {TABS[0].label}
                </button>
                {tab !== 'estimate' && (
                  <button type="button" onClick={() => goTab(tab)} aria-current="page" className={tabCls(true)}>
                    {TABS.find((t) => t.id === tab)?.label}
                  </button>
                )}
              </div>
            )}
          </nav>
        </header>

        {/* 平面図のタブは、パソコンでも左右の余白をなくして画面の幅いっぱいに描く欄を広げる（ユーザーの指示「パソコンで入力する際、13インチでもめいいっぱい余白をなくす、
            平面図を書ける欄を広くする」2026-11-17）。ほかのタブは今までどおり 1600px まで（上のタブの段も同じ幅のまま） */}
        <main className={`no-print mx-auto min-w-0 py-4 touch:pb-20 ${tab === 'estimate' && estimateJob && jobView === 'madori' ? 'max-w-none px-2 sm:px-3' : `px-3 sm:px-4 ${PAGE_WIDTH}`}`}>
            {tab === 'estimate' &&
              (estimateJob && jobView === 'order' && hasEstimateRows(estimateJob) ? (
                <OrderPage key={estimateJob.id} job={estimateJob} data={data} update={store.update} onBack={() => setJobView('estimate')} onPrint={setPrint} />
              ) : estimateJob && jobView === 'shinsei' ? (
                <ShinseiEditor
                  key={estimateJob.id}
                  job={estimateJob}
                  data={data}
                  update={store.update}
                  onBack={() => {
                    removeIfEmpty(estimateJob);
                    setEstimateId(null);
                    setJobView('estimate');
                  }}
                  docs={docs}
                  onOpenOrder={() => setJobView('order')}
                  // （株）イヤーズ デモアプリは理由書のタブがないので、理由書だけの欄へは飛ばない（2026-11-12）
                  onRiyu={
                    DEMO
                      ? undefined
                      : (f) => {
                          setRiyuGo(f);
                          setJobView('riyu');
                        }
                  }
                />
              ) : estimateJob && isTokuteiTab(jobView) ? (
                // 特定福祉用具申請書は申請書だけ、販売見積書は見積書だけ、特定福祉用具写真は納品写真だけを出す（同じ特定福祉用具の案件。申請書で入れた商品は見積書にも出る）
                <TokuteiEditor
                  key={`${estimateJob.id}:${jobView}`}
                  job={estimateJob}
                  view={jobView === 'tokutei' ? 'shinsei' : jobView === 'hanbai' ? 'quote' : 'photo'}
                  update={store.update}
                  settings={data.settings}
                  onBack={() =>
                    leaveTokutei(() => {
                      removeIfEmpty(estimateJob);
                      setEstimateId(null);
                      setJobView('estimate');
                    })
                  }
                  docs={docs}
                />
              ) : estimateJob && jobView === 'madori' ? (
                <MadoriEditor
                  key={estimateJob.id}
                  job={estimateJob}
                  data={data}
                  update={store.update}
                  onBack={() => {
                    removeIfEmpty(estimateJob);
                    setEstimateId(null);
                    setJobView('estimate');
                  }}
                  docs={docs}
                />
              ) : estimateJob && jobView === 'riyu' ? (
                <RiyuEditor
                  key={estimateJob.id}
                  job={estimateJob}
                  data={data}
                  update={store.update}
                  onBack={() => {
                    removeIfEmpty(estimateJob);
                    setEstimateId(null);
                    setJobView('estimate');
                  }}
                  docs={docs}
                  goTo={riyuGo}
                  onWent={() => setRiyuGo(null)}
                />
              ) : estimateJob ? (
                <EstimateEditor
                  key={estimateJob.id}
                  job={estimateJob}
                  data={data}
                  update={store.update}
                  onBack={() => {
                    removeIfEmpty(estimateJob);
                    setEstimateId(null);
                  }}
                  onOpen={setEstimateId}
                  onOpenInvoice={openInvoice}
                  onOpenOrder={() => setJobView('order')}
                  docs={docs}
                  onPrint={setPrint}
                  onSave={store.flush}
                  onManageKits={() => goMaster('kits')}
                />
              ) : estimateView === 'home' ? (
                <EstimateHome
                  data={data}
                  update={store.update}
                  onNew={newOne}
                  onList={() => setEstimateView(DEMO ? 'old' : 'list')}
                  onSample={() => setEstimateView('old')}
                  onImported={showImported}
                  goMaterials={() => goMaster()}
                  receive={receive}
                  onReceived={() => setReceive(false)}
                />
              ) : estimateView === 'list' ? (
                <SalesPlanPage
                  data={data}
                  update={store.update}
                  month={salesMonth}
                  setMonth={setSalesMonth}
                  onOpenJob={openFromSales}
                  onPrint={setPrint}
                  lead={<ListLead data={data} update={store.update} onBack={() => setEstimateView('home')} onNew={newOne} onImported={showImported} />}
                />
              ) : (
                <EstimateList
                  data={data}
                  update={store.update}
                  month={estimateMonth}
                  setMonth={setEstimateMonth}
                  onOpen={openJob}
                  onOpenShinsei={openShinsei}
                  onNew={newOne}
                  onPrint={setPrint}
                  goMaterials={() => goMaster()}
                  onBack={() => setEstimateView(DEMO ? 'home' : 'list')}
                  onImported={showImported}
                  onInvoice={(m) => {
                    setMonth(m);
                    setInvoiceId(null);
                    goTab('invoice');
                  }}
                />
              ))}
          {tab === 'invoice' &&
            (invoiceJob ? (
              <JobEditor
                job={invoiceJob}
                data={data}
                update={store.update}
                onBack={() => {
                  // 何も入れずに戻った様邸は残さない。請求月を変えていたら、その月の一覧に戻る
                  if (isEmpty(invoiceJob)) removeIfEmpty(invoiceJob);
                  else setMonth(invoiceJob.month);
                  setInvoiceId(null);
                }}
                onOpen={setInvoiceId}
                onOpenEstimate={openEstimate}
                onBackToEstimate={() => {
                  // この様邸の見積書を開き、請求書のタブは一覧に戻しておく（請求月を変えていたら、その月）。空の様邸も見積書で開く（見積書を閉じるときに消える）
                  if (!isEmpty(invoiceJob)) setMonth(invoiceJob.month);
                  setInvoiceId(null);
                  openEstimate(invoiceJob.id);
                }}
                onPrint={setPrint}
                onManageKits={() => goMaster('kits')}
              />
            ) : (
              <JobsPage
                data={data}
                update={store.update}
                month={month}
                setMonth={setMonth}
                onOpen={setInvoiceId}
                onPrint={setPrint}
                goMaterials={() => goMaster()}
                goEstimate={() => goTab('estimate')}
              />
            ))}
          {tab === 'sales' && <SalesPlanPage data={data} update={store.update} month={salesMonth} setMonth={setSalesMonth} onOpenJob={openFromSales} onPrint={setPrint} />}
          {tab === 'master' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="部材・施工費マスタ">
                {(
                  [
                    ['materials', `部材リスト（${data.materials.length}件）`],
                    ['labor', `施工費（${data.labor.length}項目）`],
                    ['kits', `部材＋施工費（常用・${data.kits.length}件）`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={masterTab === id}
                    onClick={() => setMasterTab(id)}
                    className={`rounded-lg border-2 px-5 py-2.5 text-[15px] font-bold shadow-sm transition ${
                      masterTab === id ? 'border-[#3b1f6b] bg-[#3b1f6b] text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {masterTab === 'materials' && <MaterialsPage data={data} update={store.update} />}
              {masterTab === 'labor' && <LaborPage data={data} update={store.update} />}
              {masterTab === 'kits' && <KitsPage data={data} update={store.update} />}
            </div>
          )}
          {/* 設定はゴミ箱の様邸も入ったデータ（バックアップ（すべて）に入れて、なくさない。読み込んでもゴミ箱のまま） */}
          {tab === 'settings' && <SettingsPage data={all} update={store.update} cloud={cloudOn ? cloud : undefined} />}
          {tab === 'trash' && (
            <TrashPage
              data={all}
              update={store.update}
              onPurged={() => setPurgeTick((n) => n + 1)}
            />
          )}
          {/* 携帯・タブレットの様邸の画面：右下の「📷 写真へ」「↑ 上へ」（PhotoJump.tsx）。発注書の画面には出さない */}
          {touch && tab === 'estimate' && estimateJob && canJumpPhotos && jobView !== 'order' && <PhotoJumpFab onPhotos={goPhotos} />}
        </main>
        </PhotoJumpCtx.Provider>
      </div>
      {print && <PrintView request={print} data={data} onClose={() => setPrint(null)} />}
    </>
  );
}
