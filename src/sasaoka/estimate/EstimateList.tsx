import {useEffect, useMemo, useRef, useState} from 'react';
import {DEMO} from '../demo/flag.ts';
import {estimateTotals, hasEstimateRows, jobName} from '../calc.ts';
import {copyJob} from '../components/JobTools.tsx';
import {askTrash, trashLabel, useTrashUndo} from '../components/TrashPage.tsx';
import {TOKUTEI_URL, tokuteiItemJobs, tokuteiNames} from '../tokuteiLink.ts';
import {Btn, btnClass, DropArea, Modal, TextInput, useToast} from '../components/ui.tsx';
import {FORM_INFO, INSURER_IDS, INSURER_INFO, insurerLabel, jobForm, officeInsurer} from '../estimateForms.ts';
import {estimateXlsx, XLSX_TYPE} from '../estimateXlsx.ts';
import {estimateDateOf} from '../print/docMeta.ts';
import {DocImportDrop, useDocImport} from './DocImport.tsx';
import type {PrintRequest} from '../print/PrintView.tsx';
import {jutakuSales, jutakuSalesMonth, linkedTokutei, readTokuteiSales, rowSalesMonth, shiftSalesMonth, TOKUTEI_SALES_KEY, withBillMonth} from '../salesPlan.ts';
import type {TokuteiSale} from '../salesPlan.ts';
import {OTHER_FORMS} from '../otherForms.ts';
import {addSamples, hasSamples} from '../samples.ts';
import type {AppData, Insurer, Job, Settings} from '../types.ts';
import type {Update} from '../useStore.ts';
import {addMonths, downloadBlob, matchesAll, monthLabel, thisMonth, todayIso, uid, yen} from '../util.ts';

const SHOW_LIMIT = 100;

/**
 * 新しい様邸（申請書と見積書）。選んだ保険者（苅田町・行橋市・みやこ町・広域連合）の書式で作る（申請書も保険者ごと）。
 * 見積書に行を入れたときに、見積もり作成日（今日）を入れ、笹岡工務店の請求書（今月分）に入れる（calc.ts の startEstimate。
 * 申請書だけで終わる様邸を請求書に入れないため。笹岡工務店の工事でなければ、見積書の画面で外す）
 */
export function newEstimate(insurer: Insurer, staff = ''): Job {
  const now = Date.now();
  return {
    id: uid('j'),
    month: thisMonth(),
    customer: '',
    suffix: '様邸',
    staff, // 担当の初めの値は、最後に選んだ担当（defaultStaff）
    date: '',
    estDate: '', // 見積もり作成日（見積書に行を入れた日。それまでは作った日）
    address: '',
    note: '',
    insuredNo: '',
    insurer,
    form: INSURER_INFO[insurer].form,
    overhead: null,
    overheadTarget: null,
    shikiri: false,
    places: [],
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * 見積書（様邸）を削除する＝ゴミ箱に移す（確かめてから「○○様邸をゴミ箱に移しますか？」）。笹岡工務店の請求書・発注書からも外れる。
 * 完全に消すのはゴミ箱のタブから（ユーザーの指示「一時的に削除したデータを残せるようにする」2026-10-25）。移したら true
 */
export function removeEstimate(job: Job, s: Settings, update: Update, toast: (text: string) => void): boolean {
  return askTrash([job.id], trashLabel(job, s), update, toast);
}

/**
 * 見積書を複製する（お客様名に「（コピー）」。見積書を作ってあれば今月分の工務店の請求書に入れる。申請書だけなら申請書だけ）。複製したものを返す。
 * 一度「複製ボタンは不要」（2026-10-26）で外したが、ユーザーの指示「複製するボタン削除してもらいましたが、やはり残してください」（2026-10-26）で戻した
 */
export function duplicateEstimate(job: Job, update: Update, toast: (text: string) => void): Job {
  const estimated = hasEstimateRows(job);
  const c = {...copyJob(job), estDate: estimated ? todayIso() : '', shikiri: estimated, month: thisMonth()};
  update('jobs', (list) => [...list, c]);
  toast('複製しました。お客様名などを書き換えてください。');
  return c;
}

/**
 * 見積書を Excel ファイル（.xlsx）で保存する（ダウンロード）。印刷する見積書と同じ書式・同じ数字。作成日は見積もり作成日（印刷と同じ）
 */
export function saveEstimateExcel(job: Job, s: Settings, toast: (text: string) => void) {
  const {bytes, fileName} = estimateXlsx(job, s, estimateDateOf(job));
  downloadBlob(new Blob([bytes], {type: XLSX_TYPE}), fileName);
  toast(`Excel ファイル「${fileName}」を保存しました（ダウンロードのフォルダに入ります）`);
}

const dateText = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${Number(m[1])}/${Number(m[2])}/${Number(m[3])}` : '';
};

function useEstimates(data: AppData, s: Settings) {
  // 作成日の新しい順
  return useMemo(
    () =>
      data.jobs
        .map((job) => ({job, date: estimateDateOf(job), form: jobForm(job, s), insurer: insurerLabel(job, s), t: estimateTotals(job, s)}))
        .sort((a, b) => b.date.localeCompare(a.date) || b.job.createdAt - a.job.createdAt),
    [data.jobs, s],
  );
}

/**
 * 見積もり・申請書を作成する：最初に「新規作成」か「一覧から作成」かを選ぶ。
 * 介護保険証は、ここ（メイン画面）ではなく様邸の画面の左の大きな欄に入れる（ユーザーの指示「各保険者のこの画面のこの辺に貼り付け欄を大きく設置し、
 * 貼り付けるようにする。メイン画面で貼り付けるのではなく」2026-10-23。CardReader.tsx の CardFill）
 */
export function EstimateHome({
  data,
  update,
  onNew,
  onList,
  onImported,
  goMaterials,
  receive = false,
  onReceived,
}: {
  data: AppData;
  update: Update;
  onNew: (insurer: Insurer) => void; // 新しい様邸（申請書と見積書のタブ）を開く
  onList: () => void;
  onImported: (month: string) => void; // 取り込んだあと（その月の一覧を開く）
  goMaterials: () => void;
  receive?: boolean; // 携帯から送った様邸のデータのメールのリンク（#receive）で開いた：受け取る画面を出す
  onReceived?: () => void;
}) {
  const all = useEstimates(data, data.settings);
  const docs = useDocImport(data, update, onImported);
  useTrashUndo(update); // 見積書の画面で削除（ゴミ箱へ）して戻ってきたとき、Ctrl+Z で戻す
  const month = thisMonth();
  const inMonth = all.filter((e) => e.job.month === month).length;
  const [otherForms, setOtherForms] = useState(false);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border-2 border-emerald-600 bg-white p-5 shadow-sm" aria-label="新規作成">
          <h2 className="text-xl font-bold text-[#14532d]">＋ 新規作成</h2>
          <div className="mt-4 grid gap-3">
            {/* 苅田町・行橋市・みやこ町は見積書が同じ書式。申請書は保険者ごとに違うので、保険者を分けて選ぶ */}
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
              <div className="grid gap-2 sm:grid-cols-3">
                {/* 北九州市・福岡市の営業所は、その市をいちばん初めに（ユーザーの指示「北九州の事業所の場合は、デフォルトが北九州と広域の様式」2026-10-29） */}
                {INSURER_IDS.filter((i) => INSURER_INFO[i].form === 'yukuhashi')
                  .sort((a, b) => Number(b === officeInsurer(data.settings)) - Number(a === officeInsurer(data.settings)))
                  .map((i) => (
                  <Btn key={i} color="emerald" className="!px-4 !py-4 !text-base" onClick={() => onNew(i)}>
                    ＋ {INSURER_INFO[i].name}
                  </Btn>
                ))}
              </div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
              <Btn color="emerald" className="w-full !px-4 !py-4 !text-base" onClick={() => onNew('kouiki')}>
                ＋ {INSURER_INFO.kouiki.name}
              </Btn>
            </div>
            {/* このアプリでまだ作れない市の申請書（市・広域連合の公式のページ）へ（ユーザーの指示「久留米、飯塚、大分、田川の申請書に飛べるページを用意して」2026-11-02） */}
            {OTHER_FORMS.length > 0 && (
              <Btn color="white" className="w-full !px-4 !py-3 !text-base" onClick={() => setOtherForms(true)}>
                📑 {OTHER_FORMS.map((f) => f.city).join('・')}の申請書
              </Btn>
            )}
          </div>
        </section>
        {otherForms && (
          <OtherFormsDialog
            onClose={() => setOtherForms(false)}
            onMake={(i) => {
              setOtherForms(false);
              onNew(i);
            }}
          />
        )}
        {/* 新規作成（薄い緑）と同じ形で、薄い水色に色づけて分かるように（ユーザーの指示「一覧から作成の方も、薄く色づけてわかるようにする」2026-10-27。前は白い枠に白いボタン） */}
        <section className="rounded-xl border-2 border-sky-600 bg-white p-5 shadow-sm" aria-label="一覧から作成">
          <h2 className="text-xl font-bold text-sky-900">📋 一覧から作成</h2>
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-sky-200 bg-sky-50/60 p-3">
            <Btn color="sky" className="!px-5 !py-4 !text-base" onClick={onList}>
              {DEMO ? '📋 申請書の一覧を開く' : '📋 見積書の一覧を開く'}
            </Btn>
            <span className="text-sm text-slate-600">
              {monthLabel(month)}：{inMonth}件　／　全部で {all.length}件
            </span>
          </div>
          {/* 申請書・見積書・理由書の Excel を取り込む（ユーザーの指示「申請書や見積もり・理由書の取り込みをできるようにする」2026-10-27。DocImport.tsx） */}
          <div className="mt-3">
            <DocImportDrop onFiles={docs.start} onPick={docs.pick} />
          </div>
          {docs.element}
          {/* 「📲 様邸のデータを受け取る」：メールのリンクで開いたとき、添付のファイルを入れる所をすぐ出す（入れると、取り込む前の確かめの画面。DocImport.tsx） */}
          {receive && (
            <Modal title="📲 様邸のデータを受け取る" onClose={() => onReceived?.()}>
              <DropArea
                name="様邸のデータを受け取る"
                label="📲 メールに付いていた「〇〇様_様邸データ.json」をここに"
                hint="ドロップ・押して選ぶ"
                onFiles={(files) => {
                  onReceived?.();
                  docs.start(files);
                }}
                onPick={() => {
                  onReceived?.();
                  docs.pick();
                }}
                big
                className="w-full"
              />
            </Modal>
          )}
        </section>
      </div>
      {all.length === 0 && <GettingStarted data={data} update={update} goMaterials={goMaterials} onSample={onList} />}
    </div>
  );
}

/**
 * 久留米市・飯塚市・大分市・田川市の申請書のページ（市・広域連合の公式サイト）を新しいタブで開く（`otherForms.ts`）。
 * 田川市は福岡県介護保険広域連合なので、このアプリの広域連合の書式で作れる（「＋ 広域連合の書式で作る」）。久留米市はいただいた様式で作れる（「＋ 久留米市の書式で作る」）
 */
function OtherFormsDialog({onClose, onMake}: {onClose: () => void; onMake: (insurer: Insurer) => void}) {
  return (
    <Modal title="📑 ほかの市の申請書" onClose={onClose} wide>
      <div className="grid gap-3 sm:grid-cols-2">
        {OTHER_FORMS.map((f) => (
          <section key={f.id} className="rounded-lg border border-slate-200 bg-slate-50/60 p-3" aria-label={f.city}>
            <h3 className="text-lg font-bold text-slate-800">
              {f.city}
              {f.note && <span className="ml-2 text-xs font-normal text-slate-500">{f.note}</span>}
            </h3>
            <div className="mt-2 grid gap-2">
              {f.links.map((l) => (
                <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className={`${btnClass('white')} !justify-start`}>
                  {l.label}
                  <span className="ml-auto text-slate-400" aria-hidden="true">
                    ↗
                  </span>
                </a>
              ))}
              {f.make && (
                <Btn color="emerald" className="!justify-start" onClick={() => onMake(f.make!)}>
                  ＋ {INSURER_INFO[f.make].name}の書式で作る
                </Btn>
              )}
            </div>
          </section>
        ))}
      </div>
    </Modal>
  );
}

/** はじめて使うときの説明 */
function GettingStarted({data, update, goMaterials, onSample}: {data: AppData; update: Update; goMaterials: () => void; onSample?: () => void}) {
  const toast = useToast();
  const s = data.settings;
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm leading-7 text-slate-600">
      <p className="text-base font-bold text-slate-800">{DEMO ? '申請書はまだありません。' : '見積書はまだありません。'}</p>
      {DEMO ? (
        // （株）イヤーズ デモアプリは申請書と平面図だけ（2026-11-12）
        <ol className="mt-2 list-decimal space-y-1 pl-6">
          <li>「＋ 新規作成」で保険者を選ぶと、住宅改修申請書と平面図のタブができます。</li>
          <li>申請書は左の一覧に入れると、右のプレビュー（申請書の様式のまま）に出ます。</li>
          <li>平面図のタブで描いた図は、申請書の平面図に入ります。</li>
        </ol>
      ) : (
      <ol className="mt-2 list-decimal space-y-1 pl-6">
        <li>
          「
          <button type="button" className="font-bold text-purple-800 underline" onClick={goMaterials}>
            部材・施工費マスタ
          </button>
          」で、メーカーの価格表（Excel・CSV・PDF）を取り込み、よく使う部材に★を付けます。
        </li>
        <li>
          「＋ 新規作成」で保険者を選ぶと、申請書と見積書のタブができます。見積書は、いただいた見積書の形のまま Excel と同じように欄を選んで打ち込みます。
        </li>
        <li>
          品名を打つと部材リストの候補が出ます（★お気に入りが先）。備考（算出根拠）に定価を入れると、単価は定価×
          {s.estimateRate} になります。
        </li>
        <li>
          見積書に行を入れると、{s.clientName || '工務店'}の仕切り計算表と請求書（「工務店請求書を確認する」）に入って自動で計算され、発注書も作れます。申請書だけの様邸（ほかの工務店の工事）は、請求書・発注書に入りません（{s.clientName || '工務店'}の工事でない見積書は、見積書の上の「{s.clientName || '工務店'}の請求書に入れる」を外します）。
        </li>
      </ol>
      )}
      {!hasSamples(data) && (
        <div className="mt-4">
          <Btn
            color="white"
            onClick={() => {
              // 足したものだけを今の並びのうしろに（data はゴミ箱の様邸を除いたものなので、並びごと置きかえるとゴミ箱が空になる）
              const r = addSamples(data, thisMonth());
              update('materials', (list) => [...list, ...r.materials]);
              update('jobs', (list) => [...list, ...r.jobs]);
              update('kits', (list) => [...list, ...r.kits]);
              toast(DEMO ? '「（サンプル）山田様邸」の申請書を入れました。設定画面からまとめて消せます。' : 'サンプルの部材5件と「（サンプル）山田様邸」の見積書・部材＋施工費（常用）1件を入れました。設定画面からまとめて消せます。');
              onSample?.();
            }}
          >
            サンプルで試す（玄関・トイレの例）
          </Btn>
        </div>
      )}
    </div>
  );
}

type SortKey = 'kind' | 'date' | 'name' | 'total';
const SORT_KEY = 'taiyo-jutaku-list-sort';
/** 一覧の並べかえ（この端末で覚える）。初めは作成日の新しい順 */
const readSort = (): {key: SortKey; desc: boolean} => {
  try {
    const v = JSON.parse(localStorage.getItem(SORT_KEY) || 'null');
    if (v && ['kind', 'date', 'name', 'total'].includes(v.key)) return {key: v.key, desc: !!v.desc};
  } catch {
    /* 読めなければ初めの順 */
  }
  return {key: 'date', desc: true};
};

/** 特定福祉用具のアプリが書いた案件のまとめ（売上月に使う。読めなければ空） */
function tokuteiSales(): TokuteiSale[] {
  try {
    return readTokuteiSales(localStorage.getItem(TOKUTEI_SALES_KEY)).rows;
  } catch {
    return [];
  }
}

/** 売上月の短い書き方：一覧の月と同じ年なら「11月」、ちがえば「2027年1月」 */
const shortMonth = (m: string, base: string) => (m.slice(0, 4) === base.slice(0, 4) ? `${Number(m.slice(5, 7))}月` : monthLabel(m));

/** 一覧の名前（（株）イヤーズ デモアプリは申請書と平面図だけなので「申請書」。2026-11-12） */
const DOC = DEMO ? '申請書' : '見積書';

/** 見積書の一覧（売上月＝様邸の月ごと。初めは作った月）。探すときは、すべての月から探す */
export function EstimateList({
  data,
  update,
  month,
  setMonth,
  onOpen,
  onOpenShinsei,
  onNew,
  onPrint,
  goMaterials,
  onBack,
  onImported,
  onInvoice,
}: {
  // 「🧾 請求書（一覧）を作る」：工務店請求書の画面（その月の請求書に入れた様邸の一覧と御請求書）へ
  onInvoice?: (month: string) => void;
  data: AppData;
  update: Update;
  month: string;
  setMonth: (m: string) => void;
  onBack?: () => void; // 「← 戻る」：見積もりの入口（新規作成・一覧から作成）へ
  onImported?: (month: string) => void; // 取り込んだあと（その月の一覧にする）
  onOpen: (id: string) => void;
  onOpenShinsei: (id: string) => void; // 様邸の申請書の画面を開く
  onNew: (insurer: Insurer) => void;
  onPrint: (r: PrintRequest) => void;
  goMaterials: () => void;
}) {
  const toast = useToast();
  const s = data.settings;
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(SHOW_LIMIT);
  const all = useEstimates(data, s);
  // 特定福祉用具申請書だけを作っている様邸のお客様名（住宅改修の方に名前がないとき。tokuteiLink.ts）
  const names = useMemo(() => tokuteiNames(), [data.jobs]);
  // 特定福祉用具の案件に商品の入っている様邸（行の先頭の「特福」の印）
  const tokuteiJobs = useMemo(() => tokuteiItemJobs(), [data.jobs]);
  // 特定福祉用具の案件のまとめ。特定福祉用具のアプリが書きかえたら（下の見えない枠で開いたときも）読み直す
  const [tokuteiTick, setTokuteiTick] = useState(0);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === TOKUTEI_SALES_KEY) setTokuteiTick((n) => n + 1);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- tokuteiTick で読み直す
  const tokutei = useMemo(() => tokuteiSales(), [data.jobs, s.tokuteiSalesMonths, tokuteiTick]);
  /** その様邸の特定福祉用具の金額（税込。住宅改修の様邸から作った案件の合計） */
  const tokuteiOf = (id: string) => linkedTokutei(id, tokutei).reduce((n, r) => n + r.total, 0);
  const searching = query.trim() !== '';
  const docs = useDocImport(data, update, (m) => {
    setQuery('');
    (onImported ?? setMonth)(m);
  });
  // 並べかえ（ユーザーの指示「住宅改修、特定福祉用具の順。日付順など、並び替えもできるようにする」2026-12-04）：見出しを押す。もう一度押すと逆の順
  const [sort, setSort] = useState<{key: SortKey; desc: boolean}>(readSort);
  const sortBy = (key: SortKey) =>
    setSort((cur) => {
      const next = {key, desc: cur.key === key ? !cur.desc : key === 'date' || key === 'total'};
      try {
        localStorage.setItem(SORT_KEY, JSON.stringify(next));
      } catch {
        /* 覚えられなくても並べかえる */
      }
      return next;
    });
  const housingOf = (job: Job) => hasEstimateRows(job) || job.places.some((p) => p.name.trim());
  /** 種類の順：住改だけ → 住改＋特福 → 特福だけ */
  const kindRank = (job: Job) => {
    const h = housingOf(job);
    const t = tokuteiJobs.has(job.id) || (!h && names.has(job.id));
    return h && !t ? 0 : h ? 1 : 2;
  };
  const list = useMemo(() => {
    const base = searching
      ? all.filter(({job, insurer}) => matchesAll(`${job.customer} ${names.get(job.id) ?? ''} ${job.address} ${job.staff} ${insurer} ${job.places.map((p) => p.name).join(' ')}`, query))
      : all.filter((e) => e.job.month === month);
    const byDate = (a: (typeof base)[number], b: (typeof base)[number]) => b.date.localeCompare(a.date) || b.job.createdAt - a.job.createdAt;
    const nameOf = (job: Job) => (job.customer.trim() || names.get(job.id) || '').replace(/\s+/g, '');
    const amount = (job: Job) => (jutakuSales(job, s)?.total ?? 0) + (DEMO ? 0 : tokuteiOf(job.id));
    const dir = sort.desc ? -1 : 1;
    const cmp = (a: (typeof base)[number], b: (typeof base)[number]): number => {
      switch (sort.key) {
        case 'kind':
          return (kindRank(a.job) - kindRank(b.job)) * dir || byDate(a, b);
        case 'date':
          return sort.desc ? byDate(a, b) : -byDate(a, b);
        case 'name':
          return nameOf(a.job).localeCompare(nameOf(b.job), 'ja') * dir || byDate(a, b);
        case 'total':
          return (amount(a.job) - amount(b.job)) * dir || byDate(a, b);
      }
    };
    return [...base].sort(cmp);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- kindRank・tokuteiOf は tokuteiJobs・names・tokutei から
  }, [all, query, searching, month, names, sort, tokuteiJobs, tokutei, s]);
  /** 見出しの並べかえのボタン */
  const sortHead = (key: SortKey, label: string, align: 'left' | 'right' = 'left') => (
    <button
      type="button"
      onClick={() => sortBy(key)}
      className={`inline-flex items-center gap-0.5 whitespace-nowrap rounded px-0.5 font-bold hover:bg-emerald-100 ${align === 'right' ? 'flex-row-reverse' : ''} ${sort.key === key ? 'text-emerald-950 underline' : ''}`}
      title={`${label}で並べかえる（もう一度押すと逆の順）`}
      aria-label={`${label}で並べかえる`}
    >
      {label}
      <span className={sort.key === key ? 'text-emerald-800' : 'text-emerald-300'}>{sort.key === key ? (sort.desc ? '▼' : '▲') : '⇅'}</span>
    </button>
  );
  // 見積の合計：見積書の行がなければ、取り込んだ見積書の合計か申請書の改修費用（売上見込み・受注残と同じ金額。salesPlan.ts の jutakuSales）
  const total = list.reduce((n, e) => n + (jutakuSales(e.job, s)?.total ?? 0), 0);
  // 特定福祉用具・住宅改修＋特定福祉用具の合計（ユーザーの指示「特定福祉用具いくら、住宅改修いくら、合計いくらと表示する」2026-12-03）
  const tokuteiTotal = DEMO ? 0 : list.reduce((n, e) => n + tokuteiOf(e.job.id), 0);
  const shown = list.slice(0, limit);
  // 一覧の先頭のチェック：選んだ様邸を次の月・前の月の一覧に回す（ユーザーの指示「先頭にチェックマークをつくり、次月にまわす、前月に回せるようにする」）。
  // 行ごとの「売上月」の ◀ ▶ も同じ（ユーザーの指示「何月分かっていうのを簡単に切り替えができるように一覧表の中で…切り替えた分に関しては受注残に飛ばすときにも、
  // その月の該当の月の受注残に含める」2026-10-26）。一覧の月は様邸の月（Job.month）。請求する月・売上見込みの月・この様邸の特定福祉用具の案件の月も一緒に移る
  // （salesPlan.ts の shiftSalesMonth。受注残には、移した月で入る）
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  useEffect(() => setChecked(new Set()), [month, query]);
  const allChecked = shown.length > 0 && shown.every(({job}) => checked.has(job.id));
  // この月の請求書に入れた住宅改修の様邸の数（「🧾 請求書（一覧）を作る」）
  const invoiceCount = data.jobs.filter((j) => j.shikiri && hasEstimateRows(j) && j.month === month && !j.trashedAt).length;
  const toggle = (id: string) =>
    setChecked((c) => {
      const next = new Set(c);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const shift = (ids: Set<string>, dir: 1 | -1) => {
    const months: Record<string, string> = {};
    for (const j of data.jobs) if (ids.has(j.id)) Object.assign(months, shiftSalesMonth(j, tokutei, s, dir).tokuteiMonths);
    update('jobs', (jobs) => jobs.map((j) => (ids.has(j.id) ? shiftSalesMonth(j, tokutei, s, dir).job : j)));
    if (Object.keys(months).length) update('settings', (st) => ({...st, tokuteiSalesMonths: {...st.tokuteiSalesMonths, ...months}}));
  };
  const moveMonth = (dir: 1 | -1) => {
    shift(checked, dir);
    toast(`${checked.size}件を${searching ? (dir === 1 ? '次の月' : '前の月') : monthLabel(addMonths(month, dir))}に回しました`);
    setChecked(new Set());
  };
  const moveOne = (job: Job, name: string, dir: 1 | -1) => {
    shift(new Set([job.id]), dir);
    toast(`${name}を${monthLabel(addMonths(rowSalesMonth(job, tokutei, s), dir))}分にしました`);
  };
  // チェックした様邸をまとめてゴミ箱に移す（ユーザーの指示。確かめは「N件をゴミ箱に移しますか？」）
  const trashChecked = () => {
    const ids = shown.filter(({job}) => checked.has(job.id)).map(({job}) => job.id);
    if (askTrash(ids, null, update, toast)) setChecked(new Set());
  };
  useTrashUndo(update); // さっきゴミ箱に移した様邸を Ctrl+Z で戻す

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {/* 見積もりの入口（新規作成・一覧から作成）へ（ユーザーの指示「戻るボタンを設置。（新規作成と一覧のページ）」2026-10-27。前は上の「見積もり・申請書を作成する」のタブを押し直すだけ） */}
        {onBack && (
          <Btn color="white" className="!text-base" onClick={onBack}>
            ← 戻る
          </Btn>
        )}
        <div className={`flex items-center gap-1 rounded-lg border border-slate-300 bg-white p-1 shadow-sm ${searching ? 'opacity-50' : ''}`}>
          <button type="button" className="rounded-md px-3 py-1.5 text-lg font-bold text-slate-600 hover:bg-slate-100" onClick={() => setMonth(addMonths(month, -1))} aria-label="前の月">
            ◀
          </button>
          <label className="flex items-center gap-2 px-1">
            <span className="text-lg font-bold text-[#14532d]">{monthLabel(month)}</span>
            <input
              type="month"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
              className="h-8 w-[8.5rem] rounded border border-slate-300 px-1 text-sm sm:h-9 sm:w-[9.5rem] sm:text-base"
              aria-label="一覧の月"
            />
          </label>
          <button type="button" className="rounded-md px-3 py-1.5 text-lg font-bold text-slate-600 hover:bg-slate-100" onClick={() => setMonth(addMonths(month, 1))} aria-label="次の月">
            ▶
          </button>
        </div>
        <NewMenu onNew={onNew} />
        {docs.element}
        {!DEMO && onInvoice && (
          <Btn
            color="white"
            disabled={invoiceCount === 0}
            onClick={() => onInvoice(month)}
            title={`請求書の欄にチェックした住宅改修の様邸（${monthLabel(month)}分）を一覧にした御請求書`}
            className="border-blue-300 text-[#0c315e]"
          >
            🧾 請求書（一覧）を作る{invoiceCount > 0 ? `（${invoiceCount}件）` : ''}
          </Btn>
        )}
        <TextInput value={query} onChange={setQuery} placeholder="お客様名・住所で探す" title="すべての月から探します" className="ml-auto w-44 min-w-[10.5rem] max-w-[20rem] flex-1 text-base" aria-label={DEMO ? '申請書を探す' : '見積書を探す'} />
      </div>
      {/* 特定福祉用具の金額を新しくする（特定福祉用具のアプリは開くたびにまとめを書き直す。売上見込みの画面と同じ） */}
      {!DEMO && all.length > 0 && <iframe src={`${TOKUTEI_URL}#embed=1`} title="特定福祉用具の金額を読む" className="hidden" aria-hidden="true" tabIndex={-1} />}
      {/* チェックで何ができるかをいつも見せる（ユーザーの指示「これだけでは、チェックの意味がわからない」2026-12-03。前は選んだときだけ出た） */}
      {all.length > 0 && (
        <div
          role="status"
          aria-label={DEMO ? '選んだ申請書' : '選んだ見積書'}
          className={`flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-sm ${checked.size ? 'bg-sky-100 text-sky-900' : 'bg-slate-50 text-slate-600'}`}
        >
          <span className="font-bold">
            ☑ {checked.size ? `チェックした${checked.size}件を` : `一覧の「まとめて」の欄にチェックすると、まとめて：`}
          </span>
          <Btn small color="white" disabled={!checked.size} onClick={() => moveMonth(-1)}>
            ◀ 前月に回す
          </Btn>
          <Btn small color="white" disabled={!checked.size} onClick={() => moveMonth(1)}>
            次月に回す ▶
          </Btn>
          <Btn small color="white" disabled={!checked.size} onClick={trashChecked}>
            削除する
          </Btn>
          {checked.size > 0 && (
            <Btn small color="white" onClick={() => setChecked(new Set())}>
              チェックを外す
            </Btn>
          )}
        </div>
      )}

      <div className="flex flex-col gap-3 min-[1600px]:flex-row min-[1600px]:items-start min-[1600px]:gap-4">
        {/* 見積書・申請書（理由書も）の Excel を、まとめて選ぶ・まとめてドロップして一度に取り込む（ユーザーの指示「見積もり・申請書を一気に取り込める
            ようにして下さい。見積もりなども」2026-12-02。同じ方の見積書と申請書は1つの様邸に入る＝名字でまとめる。DocImport.tsx）。
            大きく出す（ユーザーの指示「見積もり・申請書などの、添付ボタンは大きく表示する」2026-12-03。スクリーンショットで一覧の左に大きな枠。
            前は上の段の小さな点線のボタン）：広い画面（1600px から。ページがいちばん広くなる幅）は一覧の左の縦長の枠（下に送っても見える）、それより狭い画面は一覧の上の横いっぱいの枠。
            一覧の表は 1200px より狭くならない（1536px で左に置くと見出しが2行に折れたので 1600px から） */}
        <DropArea
          name={DEMO ? '申請書を取り込む' : '見積書・申請書を取り込む'}
          label={
            <span className="flex items-center justify-center gap-2 text-lg sm:text-xl min-[1600px]:flex-col min-[1600px]:gap-3 min-[1600px]:text-lg">
              <span aria-hidden className="text-3xl leading-none min-[1600px]:text-5xl">
                📥
              </span>
              <span>
                {DEMO ? (
                  '申請書を取り込む'
                ) : (
                  <>
                    <span className="whitespace-nowrap">見積書・申請書を</span>
                    <wbr />
                    <span className="whitespace-nowrap">取り込む</span>
                  </>
                )}
              </span>
            </span>
          }
          hint={
            <span className="text-sm">
              {/* 縦長の枠でも言葉の途中で折り返さない */}
              <span className="whitespace-nowrap">押して選ぶ・</span>
              <span className="whitespace-nowrap">ここにドロップ</span>
              <span className="whitespace-nowrap">（.xlsx・まとめて可）</span>
            </span>
          }
          big
          onFiles={docs.start}
          onPick={docs.pick}
          className="w-full !py-5 min-[1600px]:sticky min-[1600px]:top-4 min-[1600px]:flex min-[1600px]:min-h-[16rem] min-[1600px]:w-52 min-[1600px]:shrink-0 min-[1600px]:flex-col min-[1600px]:items-center min-[1600px]:justify-center min-[1600px]:gap-3"
          title={DEMO ? '申請書の Excel（.xlsx）を取り込む' : '見積書・申請書・理由書の Excel（.xlsx）を、まとめて選ぶかドロップして一度に取り込む（同じ方のものは1つの様邸に入ります）'}
        />
        <div className="min-w-0 min-[1600px]:flex-1">
          {all.length === 0 ? (
            <GettingStarted data={data} update={update} goMaterials={goMaterials} />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-emerald-200 bg-white shadow-sm">
              {/* 文字はひとまわり大きく（ユーザーの指示「全体の文字を少しだけ大きくする」2026-10-27。前は 本文 14px・見出し 12px） */}
              <table className="w-full min-w-[1200px] text-base">
                <thead className="bg-emerald-50 text-sm text-emerald-900">
                  <tr>
                    <th className="w-px whitespace-nowrap px-1.5 py-2 text-left">{sortHead('kind', '種類')}</th>
                    {!DEMO && (
                      <th className="w-px whitespace-nowrap px-1.5 py-2 text-center" title={`${s.clientName || '工務店'}の請求書に入れる（住宅改修の見積書だけ）`}>
                        請求書
                      </th>
                    )}
                    <th className="w-px whitespace-nowrap px-1.5 py-2 text-center" title="チェックした見積書を、まとめて前月・次月に回す・削除する（一覧の上のボタン）">
                      <span className="mr-0.5 align-middle text-xs">まとめて</span>
                      <input
                        type="checkbox"
                        checked={allChecked}
                        onChange={() => setChecked(allChecked ? new Set() : new Set(shown.map(({job}) => job.id)))}
                        className="h-5 w-5 align-middle"
                        aria-label="すべて選ぶ"
                      />
                    </th>
                    {/* 作成日・売上月は中身の幅だけ（スマホでもお客様名が見えるように） */}
                    <th className="w-px whitespace-nowrap px-1.5 py-2 text-left">{sortHead('date', '作成日')}</th>
                    <th className="w-px whitespace-nowrap px-1.5 py-2 text-left">売上月</th>
                    <th className="min-w-[11rem] whitespace-nowrap px-1.5 py-2 text-left">{sortHead('name', 'お客様名')}</th>
                    <th className="whitespace-nowrap px-1.5 py-2 text-right" title="税込">{DEMO ? '改修費用（税込）' : '住宅改修'}</th>
                    {!DEMO && <th className="whitespace-nowrap px-1.5 py-2 text-right" title="税込">特定福祉用具</th>}
                    {!DEMO && <th className="whitespace-nowrap px-1.5 py-2 text-right" title="税込">{sortHead('total', '合計', 'right')}</th>}
                    {!DEMO && <th className="whitespace-nowrap px-1.5 py-2 text-left">{s.clientName || '工務店'}の請求書</th>}
                    <th className="px-1.5 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {shown.map(({job, date, t}) => {
                    const estimated = hasEstimateRows(job); // 見積書を作った様邸（申請書だけの様邸は、請求書・発注書に入らない）
                    const sales = jutakuSales(job, s); // 見積の合計（見積書の行がなければ、取り込んだ見積書の合計か申請書の改修費用）
                    const housing = estimated || job.places.some((p) => p.name.trim()); // 住宅改修の見積書か申請書（改修の箇所）を作っている
                    const name = job.customer.trim() ? jobName(job) : names.get(job.id) ? jobName({...job, customer: names.get(job.id)!}) : 'お客様名なし';
                    const salesMonth = rowSalesMonth(job, tokutei, s);
                    // 請求書に入れていて、売上月を請求する月とちがう月にしてある（まれ）：薄い黄色（見積書の上の「売上月」で直した月）
                    const apart = estimated && job.shikiri && jutakuSalesMonth(job) !== job.month;
                    // ◀ ▶ だけでは分かりにくいので字も（ユーザーの指示「次月に回す、前月に戻すの文言を加えることで、わかりやすくなる」2026-12-04）
                    const arrow = 'flex h-11 flex-col items-center justify-center whitespace-nowrap rounded px-1 text-[10px] font-bold leading-tight text-slate-600 hover:bg-slate-100 hover:text-slate-900';
                    return (
                      <tr key={job.id} className={`cursor-pointer border-t border-slate-100 hover:bg-emerald-50/60 ${checked.has(job.id) ? 'bg-sky-50' : ''}`} onClick={() => onOpen(job.id)}>
                        {/* 何を作っているか（ユーザーの指示「何の申請書を作成しているかわからないので、住改・特福のマークを先頭の赤枠の部分につける。ただし、基本的に住所・名前などは
                            連動していると思うので、見積書作成（住宅改修）見積書（特定福祉用具）を作成途中のものを前提とする」2026-10-27）：
                            住改＝住宅改修の見積書に行がある（見積書がなくても改修の箇所を入れた申請書）、特福＝特定福祉用具の案件に商品がある（申請書と見積書は同じ商品）か、
                            特定福祉用具の案件があって住宅改修の方は何も作っていない（特定福祉用具申請書だけを作っている。お客様名は両方に連動するので名前では分けない）。両方なら両方 */}
                        <td className="whitespace-nowrap px-1.5 py-2">
                          <span className="inline-flex gap-1">
                            {housing && (
                              <span className="rounded border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-sm text-emerald-800" title="住宅改修">
                                住改
                              </span>
                            )}
                            {(tokuteiJobs.has(job.id) || (!housing && names.has(job.id))) && (
                              <span className="rounded border border-violet-300 bg-violet-50 px-1.5 py-0.5 text-sm text-violet-800" title="特定福祉用具">
                                特福
                              </span>
                            )}
                          </span>
                        </td>
                        {/* 請求書に入れるか（住宅改修の見積書のある様邸だけ。ユーザーの指示「請求書にのせるか、載せないかのチェック欄を作成する。チェックしたら一覧形式で
                            請求書を作れるようにする（住宅改修のみ）」2026-12-03）。見積書の上の「〇〇の請求書に入れる」と同じ（job.shikiri）。入れると請求する月は売上月 */}
                        {!DEMO && (
                          <td className="px-1.5 py-2 text-center" onClick={(e) => e.stopPropagation()}>
                            {estimated && (
                              <input
                                type="checkbox"
                                checked={job.shikiri}
                                onChange={(e) => {
                                  const on = e.target.checked;
                                  // 請求する月を売上月にするときは withBillMonth（売上月が請求する月と同じになったら売上月の覚えを消す。前は売上月を残したままで、
                                  // あとで請求する月を変えても売上月がついて来なかった。2026-12-03 のデバッグ）
                                  update('jobs', (list) => list.map((j) => (j.id === job.id ? {...(on ? withBillMonth(j, jutakuSalesMonth(j)) : j), shikiri: on, updatedAt: Date.now()} : j)));
                                }}
                                className="h-5 w-5 accent-blue-700 align-middle"
                                aria-label="請求書に入れる"
                                title={`${s.clientName || '工務店'}の請求書に入れる`}
                              />
                            )}
                          </td>
                        )}
                        <td className="px-1.5 py-2" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" checked={checked.has(job.id)} onChange={() => toggle(job.id)} className="h-5 w-5 align-middle" aria-label="選ぶ" />
                        </td>
                        <td className="whitespace-nowrap px-1.5 py-2 tabular-nums" title={dateText(date)}>
                          {/* 年は出さない（一覧が横にはみ出さないように。年は字にマウスを置くと出る） */}
                          {dateText(date).replace(/^\d+\//, '')}
                        </td>
                        {/* 売上月（工事・販売の月）。見積もり作成日とは別。◀ ▶ で前の月・次の月へ（受注残・売上見込み・請求書もこの月）。
                            名前は「売上月」だけ（お客様名を入れると、お客様名で行のセルを探すときに2つ見つかる） */}
                        <td className="whitespace-nowrap px-1 py-1" onClick={(e) => e.stopPropagation()}>
                          <span
                            role="group"
                            aria-label="売上月"
                            title={apart ? `${name}の売上月（請求する月とちがう月）` : `${name}の売上月`}
                            className={`inline-flex items-center rounded-md border ${apart ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white'}`}
                          >
                            <button type="button" className={arrow} onClick={() => moveOne(job, name, -1)} aria-label="売上月を前月に">
                              <span className="text-sm">◀</span>前月に戻す
                            </button>
                            <span className="min-w-[3rem] px-1 text-center font-bold tabular-nums text-slate-800">{shortMonth(salesMonth, searching ? thisMonth() : month)}</span>
                            <button type="button" className={arrow} onClick={() => moveOne(job, name, 1)} aria-label="売上月を次月に">
                              <span className="text-sm">▶</span>次月に回す
                            </button>
                          </span>
                        </td>
                        {/* 改修場所（玄関・トイレ…）・保険者・担当は出さない（ユーザーの指示「詳細や、保険者名、担当名などは不要」） */}
                        <td className="px-1.5 py-2 font-bold text-slate-800">
                          {job.customer.trim() ? (
                            jobName(job)
                          ) : names.get(job.id) ? (
                            <>
                              {jobName({...job, customer: names.get(job.id)!})}
                              <span className="ml-1.5 text-sm font-normal text-slate-500">特定福祉用具</span>
                            </>
                          ) : (
                            <span className="text-slate-400">（お客様名なし）</span>
                          )}
                        </td>
                        <td className="px-1.5 py-2 text-right font-bold tabular-nums text-emerald-900" title={sales && !estimated ? (job.imported?.some((d) => d.kind === 'estimate' && !d.rows) ? '取り込んだ見積書の合計' : '申請書の改修費用') : undefined}>
                          {sales ? yen(sales.total) : <span className="font-normal text-slate-400">—</span>}
                        </td>
                        {!DEMO && (
                          <td className="px-1.5 py-2 text-right font-bold tabular-nums text-violet-900" data-tokutei-amount>
                            {tokuteiOf(job.id) ? yen(tokuteiOf(job.id)) : <span className="font-normal text-slate-400">—</span>}
                          </td>
                        )}
                        {!DEMO && (
                          <td className="px-1.5 py-2 text-right font-bold tabular-nums text-slate-900" data-row-total>
                            {(sales?.total ?? 0) + tokuteiOf(job.id) ? yen((sales?.total ?? 0) + tokuteiOf(job.id)) : <span className="font-normal text-slate-400">—</span>}
                          </td>
                        )}
                        {!DEMO && (
                        <td className="whitespace-nowrap px-1.5 py-2 text-sm">
                          {job.shikiri ? (
                            <span className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-bold text-[#0c315e]" title={`${monthLabel(job.month)}分の請求書に入れる`}>{shortMonth(job.month, thisMonth())}分に入れる</span>
                          ) : estimated ? (
                            <span className="text-slate-400">入れない</span>
                          ) : (
                            <span className="text-slate-500">申請書だけ</span>
                          )}
                        </td>
                        )}
                        {/* 行のボタン（申請書・印刷・Excel・複製・削除）：右の端から少し左へ（ユーザーの指示「赤枠の部分を少しだけ中央（左に寄せる）」2026-10-27）。字は 14px */}
                        <td className="whitespace-nowrap py-1.5 pl-1.5 pr-1.5 text-right [&_button]:!text-sm [&_button]:!px-1.5" onClick={(e) => e.stopPropagation()}>
                          <Btn small color="white" onClick={() => onOpenShinsei(job.id)}>
                            📝 申請書
                          </Btn>
                          {!DEMO && (
                            <>
                              <Btn small color="softSky" className="ml-1" onClick={() => onPrint({kind: 'estimate', jobId: job.id})}>
                                🖨 印刷
                              </Btn>
                              <Btn small color="softGreen" className="ml-1" onClick={() => saveEstimateExcel(job, s, toast)}>
                                📗 Excel
                              </Btn>
                            </>
                          )}
                          <Btn
                            small
                            color="white"
                            className="ml-1"
                            onClick={() => {
                              // 開くタブは複製したもので決める（申請書だけなら申請書のタブ。行を押したときと同じ）。onOpen はまだ複製の入っていないデータから探すので、見積書のタブになっていた
                              const c = duplicateEstimate(job, update, toast);
                              (!c.estDate && !hasEstimateRows(c) ? onOpenShinsei : onOpen)(c.id);
                            }}
                          >
                            複製
                          </Btn>
                          <Btn small color="white" className="ml-1" onClick={() => removeEstimate(job, s, update, toast)}>
                            削除
                          </Btn>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {list.length > 0 && (
                  <tfoot>
                    <tr className="border-t border-slate-200 bg-emerald-50/60 text-base">
                      <td colSpan={DEMO ? 5 : 6} className="px-1.5 py-2 text-right font-bold text-emerald-900">
                        {searching ? `「${query}」の${DOC}` : `${monthLabel(month)}の${DOC}`}（{list.length}件）
                      </td>
                      <td className="px-1.5 py-2 text-right font-bold tabular-nums text-emerald-900">{yen(total)}</td>
                      {!DEMO && <td className="px-1.5 py-2 text-right font-bold tabular-nums text-violet-900">{yen(tokuteiTotal)}</td>}
                      {!DEMO && <td className="px-1.5 py-2 text-right font-bold tabular-nums text-slate-900">{yen(total + tokuteiTotal)}</td>}
                      <td colSpan={DEMO ? 1 : 2} />
                    </tr>
                  </tfoot>
                )}
              </table>
              {list.length === 0 && (
                <p className="px-4 py-6 text-center text-base text-slate-500">
                  {searching ? `「${query}」の${DOC}は見つかりませんでした。` : `${monthLabel(month)}の${DOC}はありません。◀ ▶ でほかの月を見られます。`}
                </p>
              )}
              {list.length > limit && (
                <div className="border-t border-slate-100 px-4 py-2 text-center">
                  <Btn small color="white" onClick={() => setLimit((n) => n + SHOW_LIMIT)}>
                    もっと見る（あと{list.length - limit}件）
                  </Btn>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * 一覧の上の段の「＋ 新規作成 ▼」：押すと保険者のボタンが下に並ぶ（ユーザーの指示「この部分は集約してよい」2026-11-12。
 * 前は「＋ 新規作成：」のあとに保険者の数だけボタンを並べていて、2段に折り返していた）。保険者を押す・外を押す・Esc で閉じる。
 * 見積もりの入口（新規作成・一覧から作成）の保険者のボタンは、今までどおり並べたまま
 */
function NewMenu({onNew}: {onNew: (insurer: Insurer) => void}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <Btn color="emerald" className="!text-base" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu">
        ＋ 新規作成 {open ? '▲' : '▼'}
      </Btn>
      {open && (
        <div role="menu" aria-label="新規作成の保険者" className="absolute left-0 top-full z-30 mt-1 grid w-max grid-cols-3 gap-1.5 rounded-lg border border-emerald-200 bg-white p-2 shadow-xl max-sm:grid-cols-2">
          {INSURER_IDS.map((i) => (
            <Btn
              key={i}
              color="emerald"
              className="!justify-start !text-base"
              onClick={() => {
                setOpen(false);
                onNew(i);
              }}
              title={`${INSURER_INFO[i].area}の見積書（${FORM_INFO[INSURER_INFO[i].form].name}「${FORM_INFO[INSURER_INFO[i].form].title}」）`}
            >
              ＋ {INSURER_INFO[i].name}
            </Btn>
          ))}
        </div>
      )}
    </div>
  );
}
