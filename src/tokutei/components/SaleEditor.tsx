import {useCallback, useDeferredValue, useEffect, useMemo, useRef, useState} from 'react';
import type {FocusEvent, MouseEvent} from 'react';
import {saleTotals} from '../calc.ts';
import {insurerLabel, isOitaSale} from '../defaults.ts';
import {HACCHU_IMPORT_KEY, hacchuImport, hacchuUrl, queueHacchu, unqueueHacchu} from '../handoff.ts';
import {blankItem, blankSale, rememberFavorites, copySale, customerLabel, customerPatch, itemFromProduct, makerChoices, markUsed, sameYearSales, saleWarnings, unregisteredItems, withoutBlankItems} from '../sales.ts';
import {shinseiForm, shinseiValues} from '../shinsei.ts';
import {saveShinsei, useTemplate} from '../shinseiFiles.ts';
import {FIELD_LABEL, missingFields, shinseiPreview} from '../shinseiPreview.ts';
import type {PvPage, ShinseiField} from '../shinseiPreview.ts';
import type {CatalogAsk} from '../jutaku.ts';
import type {CatalogPagesFilter, OpenCatalog} from '../catalog.ts';
import {catalogItemPatch} from '../catalogItems.ts';
import type {CatalogProduct, CatalogVariant} from '../catalogItems.ts';
import type {AppData, Product, Sale, SaleItem} from '../types.ts';
import type {Update} from '../useStore.ts';
import {yen} from '../util.ts';
import {fiscalYearOf} from '../wareki.ts';
import {addressOfZip, isZipHead, withoutDoubledHead, zipCandidates, zipLabel} from '../zip.ts';
import {ESTIMATE_CAPACITY, ESTIMATE_LABEL, ESTIMATE_NOTE_LINES, estimateBelowLost, estimateNoteOverflow, estimateOverflow, estimatePreview} from '../estimateBook.ts';
import type {EstimateField} from '../estimateBook.ts';
import {saveEstimateBook, useEstimateTemplate} from '../print/estimateFiles.ts';
import {CatalogPrintView} from '../print/CatalogPrint.tsx';
import {CatalogViewer} from '../print/CatalogViewer.tsx';
import {ShinseiPrintView} from '../print/PrintView.tsx';
import {CatalogOpenFor} from './CatalogPicker.tsx';
import {CustomerPicker} from './CustomerPicker.tsx';
import {EstimateInputs} from './EstimateInputs.tsx';
import {ProductPicker} from './ProductPicker.tsx';
import {ShinseiInputs} from './ShinseiInputs.tsx';
import {deliveryRange} from '../deliveryPhotos.ts';
import {DeliveryPhotos} from './DeliveryPhotos.tsx';
import {ShinseiPanel, useShinseiExcel} from './ShinseiPanel.tsx';
import {ShinseiPages} from './ShinseiPreview.tsx';
import {UriageDialog} from './UriageDialog.tsx';
import {Btn, btnClass, useToast} from './ui.tsx';

// 状態を進めたとき、その日付が空なら今日を入れる
/** 住宅改修の様邸の画面の上の段から頼めること（window.__taiyoTokuteiCmd。住宅改修の TokuteiEditor.tsx と同じ名前） */
export type TokuteiCmd = 'excel' | 'print' | 'delete' | 'blank' | 'catalog' | 'uriage' | 'hacchu';


export function SaleEditor({
  sale,
  data,
  update,
  onBack,
  onOpen,
  onPrint,
  fixedView,
  catalogAsk,
}: {
  sale: Sale;
  data: AppData;
  update: Update;
  onBack: () => void;
  onOpen: (id: string) => void;
  onPrint: (id: string | null) => void; // null：見積書の印刷の画面を閉じる
  // 住宅改修のタブの中：申請書だけ（🛁 特定福祉用具申請書のタブ）・見積書だけ（販売見積書のタブ）。見積もり・申請書のタブは出さない
  fixedView?: 'quote' | 'shinsei' | 'photo';
  catalogAsk?: CatalogAsk | null; // 住宅改修の様邸の画面の左の「📖 カタログを表示」「🖨 カタログを印刷」（App.tsx）
}) {
  const toast = useToast();
  // 定価の横の「★ お気に入りから入力」で開いた商品の欄（id。選ぶとその欄の商品になる）
  const [picking, setPicking] = useState<string | null>(null);
  const [pickingCustomer, setPickingCustomer] = useState(false);
  // 「📷 スクショから自動認識」はなくした（ユーザーの指示「商品を選ぶとスクショから認識はなくす」2026-11-02。戻すときは git の 1ef1d44 の
  // scanItem.ts・components/ScanDialog.tsx・test/tokutei/e2e-scan.mjs と、受注簿ツールの ?embed=scan）
  // 住所から自動で入れた郵便番号（手で直した番号は、住所を直しても変えない）
  const autoZip = useRef('');
  const s = data.settings;
  const t = saleTotals(sale, s);
  const warnings = saleWarnings(sale);
  const zips = zipCandidates(sale.address);
  // 今年度の残り：このアプリの記録にある、同じ方の今年度の申請（ほかの事業所で買った分は入らない）
  const prevYear = sameYearSales(data.sales, sale);
  const usedYear = prevYear.reduce((n, x) => n + saleTotals(x, s).covered, 0);
  const fy = fiscalYearOf(sale.deliveryDate || sale.applyDate || sale.estimateDate);

  // 見積もりの画面と、申請書の画面（左に申請書の順の入れる所、右に申請書の原本の形のままの大きいプレビュー。住宅改修の申請書と同じ）
  const form = shinseiForm(sale.insurer);
  const [view, setView] = useState<'quote' | 'shinsei'>(fixedView === 'quote' || !fixedView ? 'quote' : 'shinsei');
  // 納品写真だけの画面（住宅改修の様邸の「📷 特定福祉用具写真」のタブ。ユーザーの指示「特定福祉用具写真のタブを追加で作成する」2026-12-23）。
  // 申請書の画面と同じ申請書（原本に書き込んだもの）の、写真用紙のページだけを出す
  const onPhoto = fixedView === 'photo';
  // 申請書だけの画面は、原本のない保険者でも入れる所を出す（保険者を選び直せるように）
  const onShinsei = view === 'shinsei' && (!!form || fixedView === 'shinsei' || onPhoto);
  const template = useTemplate(onShinsei && form ? form.key : null);
  // 打つたびに作り直す（打つのを待たせないように少し遅れてよい）
  const shown = useDeferredValue(sale);
  const values = useMemo(() => shinseiValues(shown, s), [shown, s]);
  const pages = useMemo((): PvPage[] | null => {
    if (!onShinsei || !template || !form) return null;
    try {
      // みやこ町の納品確認写真用紙は商品ごと：その用紙の納品名（J7）は、その商品の行（左の納品写真の欄の納品名）とつなぐ
      const ids = shown.items.filter((i) => i.name.trim() || i.category).map((i) => i.id);
      return shinseiPreview(template, form, values).map((p) => {
        const at = p.photo?.itemId ? ids.indexOf(p.photo.itemId) : -1;
        return at < 0 ? p : {...p, fields: p.fields.map((f) => (f.field === 'photoName' ? {...f, item: at} : f))};
      });
    } catch {
      return []; // 描けないとき（原本がこわれているなど）は入れる所だけ
    }
  }, [onShinsei, template, form, values, shown.items]);
  // 写真用紙のページだけ。押せる欄は、左の納品写真の欄にある納品名・撮影日だけ（氏名などの入れる所はこの画面にない）
  const photoPages = useMemo(() => (onPhoto && pages ? pages.filter((p) => p.photo).map((p) => ({...p, fields: p.fields.filter((f) => f.field === 'photoName' || f.field === 'photoDay')})) : null), [onPhoto, pages]);
  const missing = useMemo(() => (form ? missingFields(shinseiValues(sale, s), form.key) : new Set<ShinseiField>()), [form, sale, s]);
  const [active, setActive] = useState<ShinseiField | null>(null);
  // 福祉用具の欄で入れている商品・マウスを乗せている商品（申請書に書く商品の中の何番目か。プレビューのその行だけを囲む・光らせる。
  // ユーザーの指示「福祉用具の青い枠は入力中の商品の行だけ・マウスを乗せた行も光らせる」2026-11-03。申請書に書くのは名前か種目のある商品＝shinsei.ts の usedLines）
  const [activeItem, setActiveItem] = useState<number | null>(null);
  const [hoverItem, setHoverItem] = useState<number | null>(null);
  const shownItems = sale.items.filter((i) => i.name.trim() || i.category);
  const itemIndexOf = (el: Element | null) => {
    const id = el?.closest('[data-item]')?.getAttribute('data-item');
    const at = id ? shownItems.findIndex((i) => i.id === id) : -1;
    return at >= 0 ? at : null;
  };
  const inputsRef = useRef<HTMLDivElement>(null);
  const previewBox = useRef<HTMLDivElement>(null);
  /** 入れている所（プレビューのその欄を囲む） */
  const onFocusField = (e: FocusEvent<HTMLElement>) => {
    const f = (e.target as HTMLElement).closest('[data-field]')?.getAttribute('data-field');
    if (f) setActive(f as ShinseiField);
    setActiveItem(itemIndexOf(e.target as HTMLElement));
  };
  /** プレビューの欄を押したとき：左のその入れる所へ（見える所まで動かして、打てるように）。福祉用具の行なら、その商品の欄へ */
  const goField = (f: ShinseiField, item?: number) => {
    // 写真用紙の納品名・撮影日は、下の納品写真の欄（DeliveryPhotos）にある
    const scope = f === 'photoName' || f === 'photoDay' ? document.querySelector<HTMLElement>('[data-delivery-photos]') : inputsRef.current;
    const box = scope?.querySelector<HTMLElement>(`[data-field="${f}"]`);
    const id = item === undefined ? undefined : shownItems[item]?.id;
    const el = (id && scope?.querySelector<HTMLElement>(`[data-field="${f}"] [data-item="${id}"]`)) || box;
    if (!el) return;
    setActive(f);
    setActiveItem(id ? item! : null);
    el.scrollIntoView({behavior: 'smooth', block: 'center'});
    el.querySelector<HTMLElement>('input:not([type="hidden"]):not([type="checkbox"]), select, textarea, [role="radio"], button')?.focus({preventScroll: true});
  };

  // 見積書の画面：右に会社の見積書の原本の形のままのプレビュー（ユーザーの指示「見積書の原本はこのような形にする。プレビューを見ながら入力」）
  const estTemplate = useEstimateTemplate(!onShinsei);
  const estPages = useMemo(() => (!onShinsei && estTemplate ? estimatePreview(estTemplate, shown, s) : null), [onShinsei, estTemplate, shown, s]);
  const estMissing = useMemo(() => {
    const out = new Set<EstimateField>();
    if (!sale.customer.trim()) out.add('customer');
    if (sale.items.length === 0) out.add('items');
    if (!isOitaSale(sale) && !sale.staff) out.add('staff');
    return out;
  }, [sale.customer, sale.items.length, sale.insurer, sale.staff]);
  const [estActive, setEstActive] = useState<EstimateField | null>(null);
  const quoteRef = useRef<HTMLDivElement>(null);
  const estBox = useRef<HTMLElement>(null);
  const onFocusEstimate = (e: FocusEvent<HTMLElement>) => {
    const f = (e.target as HTMLElement).closest('[data-field]')?.getAttribute('data-field');
    if (f && f in ESTIMATE_LABEL) setEstActive(f as EstimateField);
  };
  const goEstField = (f: EstimateField) => {
    const el = quoteRef.current?.querySelector<HTMLElement>(`[data-field="${f}"]`);
    if (!el) return;
    setEstActive(f);
    el.scrollIntoView({behavior: 'smooth', block: 'center'});
    el.querySelector<HTMLElement>('input:not([type="hidden"]):not([type="checkbox"]), select, textarea, button')?.focus({preventScroll: true});
  };
  const saveExcel = () =>
    void saveEstimateBook(sale, s).then(
      (name) => toast(`${name} を保存しました`),
      (e: unknown) => toast(`見積書を保存できませんでした：${e instanceof Error ? e.message : String(e)}`, 'error'),
    );

  // 承認（か納品）にした見積もりを販売受注簿へ自動で送る（1回だけ）。負担割合を選んでいなければ送らず、選んだときに送る
  // （受注簿の給付内訳は負担割合で決まるので。2026-10-27 から新しい案件の負担割合は未選択）
  const queueIfReady = (next: Sale, patch: Partial<Sale>) => {
    if ((next.status !== '承認' && next.status !== '納品') || next.hacchuSentAt || next.items.length === 0 || next.burdenRatio === null) return;
    try {
      if (queueHacchu(next, s)) {
        patch.hacchuSentAt = Date.now();
        toast('販売受注簿へ送りました');
      }
    } catch {
      toast('販売受注簿へ送れませんでした（この端末のブラウザに保存できません）', 'error');
    }
  };
  const change = (input: Partial<Sale>) => {
    const patch = {...input};
    if (patch.items && sale.deliveryPhotos?.length) {
      const ids = new Set(patch.items.map((i) => i.id));
      const kept = sale.deliveryPhotos.filter((photo) => !photo.itemId || ids.has(photo.itemId));
      if (kept.length !== sale.deliveryPhotos.length) {
        if (!confirm('この商品の納品写真も削除しますか？')) return;
        patch.deliveryPhotos = kept;
      }
    }
    if (sale.burdenRatio === null && patch.burdenRatio) queueIfReady({...sale, ...patch}, patch);
    update('sales', (list) => list.map((x) => (x.id === sale.id ? {...x, ...patch, updatedAt: Date.now()} : x)));
  };
  const changeItem = (id: string, patch: Partial<SaleItem>) => change({items: sale.items.map((i) => (i.id === id ? {...i, ...patch} : i))});

  // 日本語の変換中は、郵便番号・住所の入れかえをしない（変換中の欄の文字を書きかえると、確定で同じ文字がもう一度入る：全角で「８２４０００５」と打つと
  // 「824-0005８２４０００５」、郵便番号から入れた住所のうしろに頭から打ち直すと「福岡県行橋市中央福岡県行橋市行事」になった 2026-12-25 のデバッグ）。
  // 確定したときに、変換の前の値と比べてまとめて行う（住宅改修の src/sasaoka/useStore.ts と同じ考え）
  const latest = useRef(sale);
  latest.current = sale;
  const composing = useRef(false);
  const held = useRef<{field: 'zip' | 'address'; was: string} | null>(null);
  const settleHeld = useRef(() => {});
  settleHeld.current = () => {
    const h = held.current;
    if (!h || composing.current) return;
    held.current = null;
    const now = latest.current;
    if (h.field === 'zip') applyZip(now.zip, now);
    else applyAddress(now.address, {...now, address: h.was});
  };
  useEffect(() => {
    const start = () => {
      composing.current = true;
    };
    const end = () => {
      composing.current = false;
      window.setTimeout(() => settleHeld.current(), 0); // 確定の字が欄に入ったあと（ブラウザによって、確定の知らせが先に来る）
    };
    document.addEventListener('compositionstart', start);
    document.addEventListener('compositionend', end);
    return () => {
      document.removeEventListener('compositionstart', start);
      document.removeEventListener('compositionend', end);
    };
  }, []);

  /** 住所を打つと、郵便番号が1つに決まれば入れる（郵便番号が空か、前に自動で入れた番号のとき） */
  const changeAddress = (typed: string) => {
    if (!composing.current) return applyAddress(typed, sale);
    held.current ??= {field: 'address', was: sale.address};
    change({address: typed});
  };
  const applyAddress = (typed: string, sale: Sale) => {
    // 郵便番号から入れた住所の頭のうしろに、住所を頭から打ち直したら、頭を外す（2回にしない）
    const address = withoutDoubledHead(typed, sale.zip);
    const hits = zipCandidates(address);
    const zipNow = zipLabel(sale.zip);
    // 郵便番号が空か、前の住所から入れたまま（前の住所の番号と同じ。打っている途中の「福岡県京都郡苅田町」で入った町の番号 800-0300 など）なら、
    // 今の住所の番号に（ユーザーの指示「住所から逆算して郵便番号を割り出すこともできる」2026-10-29。読み直したあとも）
    const fromBefore = !!zipNow && zipCandidates(sale.address).some((h) => h.zip === zipNow);
    if (hits.length === 1 && (!zipNow || zipNow === autoZip.current || fromBefore)) {
      autoZip.current = hits[0].zip;
      change({address, zip: hits[0].zip});
    } else change({address});
  };
  // 住所だけ入っていて郵便番号が空なら、住所から1つに決まる番号を入れる（住宅改修から受け取った住所・前から入っている住所も。
  // ユーザーの指示「住所のみ入力した場合、逆に郵便番号を自動で入力される」2026-10-28。前はこの画面で住所を打ったときだけ）。
  // 住所が変わったとき・開いたときだけ（郵便番号を消したら、住所を直すまでそのまま）
  useEffect(() => {
    if (sale.zip.trim() || !sale.address.trim()) return;
    const hits = zipCandidates(sale.address);
    if (hits.length !== 1) return;
    autoZip.current = hits[0].zip;
    change({zip: hits[0].zip});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sale.address]);
  /**
   * 郵便番号を先に打つと、住所が空なら住所の頭（「福岡県行橋市大字流末」）を入れる。住所が郵便番号から入れたままなら（番地などを足していない）、
   * 新しい郵便番号の住所の頭に替える（打ち間違えて1字ずつ打ち直したときも。住宅改修のアプリの zip.ts の withZipAddress と同じ）
   */
  const changeZip = (typed: string) => {
    if (!composing.current) return applyZip(typed, sale);
    held.current ??= {field: 'zip', was: sale.zip};
    change({zip: typed});
  };
  const applyZip = (typed: string, sale: Sale) => {
    // 7けたを打ち終わったら「800-0333」の形に（ハイフンなし・全角で打っても。ユーザーの指示「郵便番号は、ハイフンなしでもありでも自動計算」2026-10-29）
    const zip = typed.normalize('NFKC').replace(/\D/g, '').length === 7 ? zipLabel(typed) : typed;
    const head = !sale.address.trim() || isZipHead(sale.address) ? addressOfZip(zip) : '';
    autoZip.current = '';
    change(head ? {zip, address: head} : {zip});
  };

  const pickCustomer = (from: Sale) => {
    if (sale.customer.trim() && !window.confirm(`今入っているお客様の欄を「${customerLabel(from)}」の内容に置きかえます。よろしいですか？`)) return;
    change(customerPatch(from));
    setPickingCustomer(false);
    toast(`${customerLabel(from)} の内容を入れました`);
  };

  // 状態（見積・申請・承認・納品・集金）を選ぶ欄はなくした（ユーザーの指示「見積もり・申請・集金などの状態選択機能は不要なのでなくす」2026-11-03）。
  // 前は承認（か納品）にしたら販売受注簿へ自動で送っていた。いまは「📤 販売受注簿に転記」で送る（前の版で承認にして負担割合がまだの案件は、上の queueIfReady で送る）

  // 一度入れた商品は、商品マスタの★お気に入りに入れる（品目ごとに「★ お気に入りから入力」に出る。ユーザーの指示「一度入力した商品は、今後お気に入りの中に、
  // 項目ごとにいれる…当然削除する事もできる」2026-11-03。前は「☆ お気に入りに登録」を押すか、印刷の前に聞いていた）。
  // カタログから選んだ商品はすぐに、手で打った商品は印刷・申請書の印刷・一覧へ戻るときに（打っている途中の名前を入れないように）
  const remember = (items: SaleItem[], revive: boolean) => update('products', (list) => rememberFavorites(list, items, revive));
  const askFavorites = () => {
    const list = unregisteredItems(sale, data.products);
    if (list.length) remember(list, false);
  };
  // カタログの商品の一覧から選んだ：カタログの窓を閉じて（一覧は CatalogPicker が閉じる）、お気に入りに入れる（ユーザーの指示「商品検索から商品を選んだら、カタログは閉じる。下の一覧表も閉じる」2026-11-03）
  const onCatalogPicked = (item: SaleItem) => {
    setCatalogView(null);
    remember([item], true);
  };
  const print = () => {
    closeOverlays();
    askFavorites();
    onPrint(sale.id);
  };
  // 申請書（Excel）を作る（ShinseiPanel.tsx の useShinseiExcel）
  const {make: makeExcel, busy: excelBusy} = useShinseiExcel(sale, s);
  const photoReady = () => {
    if (!document.querySelector('[data-photo-slot][aria-busy="true"]')) return true;
    toast('写真を読み込んでいます。完了してからもう一度押してください。', 'error');
    return false;
  };
  const shinseiExcel = {busy: excelBusy, make: () => photoReady() && makeExcel()};
  // 申請書の印刷（プレビューと同じページを A4 に）
  const [printingShinsei, setPrintingShinsei] = useState(false);
  const printShinsei = () => {
    if (!photoReady()) return;
    closeOverlays();
    askFavorites();
    setPrintingShinsei(true);
  };
  // 介援隊のカタログの印刷（catalog.ts。見積もりの商品が載っているページに初めからチェック）
  // カタログの印刷（only：カタログの窓で絞ったページだけで開くとき）
  const [printingCatalog, setPrintingCatalog] = useState<{only?: CatalogPagesFilter} | null>(null);
  // 「🧾 売上伝票依頼書」の窓（UriageDialog.tsx）
  const [uriageOpen, setUriageOpen] = useState(false);
  // カタログの窓（print/CatalogViewer.tsx）。「カタログから検索」に打った字で開く。target：ページの商品を押したときに入れる商品の欄
  const [catalogView, setCatalogView] = useState<{query: string; filter?: CatalogPagesFilter; target?: string} | null>(null);
  /**
   * 印刷の画面・カタログの窓・売上伝票の窓は一度に1つだけ：上の段（住宅改修の画面）はその上に残って押せるので、別のものを開く前に前のものを閉じる。
   * 閉じないと、あとから開いた見積書の印刷の画面がカタログの下にかくれ、押しても何も起きないように見えた（ユーザーの話「見積もり印刷ボタンがおせない」2026-12-25）
   */
  const closeOverlays = () => {
    onPrint(null);
    setPrintingShinsei(false);
    setPrintingCatalog(null);
    setCatalogView(null);
    setUriageOpen(false);
  };
  const printCatalog = () => {
    closeOverlays();
    setPrintingCatalog({});
  };
  const openUriage = () => {
    closeOverlays();
    setUriageOpen(true);
  };
  const openCatalog: OpenCatalog = (query, filter, target) => setCatalogView({query, filter, target});
  /**
   * カタログの窓でページの商品を押して色・品番を選んだ：商品の欄に商品名・メーカー・品番・TAIS・定価・種目を入れる（販売金額は定価×割引率）。
   * 入れる先は、開いた商品の欄（「📖 カタログから選ぶ」・商品の一覧の「カタログで見る」）。なければ空いた手入れの欄、それもなければ新しい欄。
   * 同じ窓でもう一度押すと、同じ欄を入れ替える（選び直し）。開いた欄がまだない（初めの1つ目）ときは、新しい欄を作ってそこを入れる先にする
   * （ユーザーの指示「クリックするとカタログが開き、カタログと商品をリンクさせて、自動的に商品名や金額などが全てはいるようにする」2026-11-02）
   */
  const catalogTarget = catalogView?.target ? sale.items.find((i) => i.id === catalogView.target) : sale.items.find((i) => i.productId === null && !i.name.trim());
  const pickFromCatalog = (p: CatalogProduct, v: CatalogVariant) => {
    const name = [p.name, v.label].filter(Boolean).join(' ');
    // 選んだら窓を閉じ、お気に入りに入れる（ユーザーの指示「商品検索から商品を選んだら、カタログは閉じる」2026-11-03。前は窓を開いたまま選び直せた）
    if (catalogTarget) {
      const next = {...catalogTarget, ...catalogItemPatch(p, v, catalogTarget, s.discountRate)};
      change({items: sale.items.map((i) => (i.id === catalogTarget.id ? next : i))});
      setCatalogView(null);
      remember([next], true);
      toast(`${sale.items.indexOf(catalogTarget) + 1}つ目に入れました：${name}`);
      return;
    }
    const b = blankItem(s);
    const added = {...b, ...catalogItemPatch(p, v, b, s.discountRate)};
    change({items: [...sale.items, added]});
    setCatalogView(null);
    remember([added], true);
    toast(`${sale.items.length + 1}つ目に入れました：${name}`);
  };
  // 窓の「👆 商品を押すと「1つ目」に入ります」の名前
  const pickTo = `${catalogTarget ? sale.items.indexOf(catalogTarget) + 1 : sale.items.length + 1}つ目`;
  /**
   * 定価の横の「★ お気に入りから入力」で選んだ商品を、その欄の商品にする（ユーザーの指示「お気に入りから入力をこの辺にもってくる」2026-11-02）。
   * 数量・福祉用具が必要な理由はそのまま。まだない欄（最初から開いている空の欄）なら足す
   */
  const pickFavorite = (itemId: string, p: Product) => {
    const item = itemFromProduct(p, s);
    const at = sale.items.find((i) => i.id === itemId);
    change({items: at ? sale.items.map((i) => (i.id === itemId ? {...item, id: i.id, qty: i.qty, reason: i.reason, disease: i.disease} : i)) : [...sale.items, item]});
    update('products', (list) => markUsed(list, p.id));
  };
  useEffect(() => {
    if (!catalogAsk) return;
    if (catalogAsk.action === 'print') printCatalog();
    else setCatalogView((c) => c ?? {query: ''});
  }, [catalogAsk]);
  const closeCatalog = useCallback(() => setCatalogView(null), []);
  // 居宅介護支援事業所・ケアマネジャーの▼のリストから消す（前の案件の値はそのまま。ユーザーの指示「リスト一覧になった場合も消せるようにする」2026-10-28）
  const hideSuggest = (v: string) => update('settings', (st) => ({...st, hiddenSuggest: [...new Set([...(st.hiddenSuggest ?? []), v])]}));
  const remove = () => {
    if (!window.confirm(`「${customerLabel(sale)}」の特定福祉用具の見積もり・申請書を消します。元に戻せません。よろしいですか？`)) return;
    update('sales', (list) => list.filter((x) => x.id !== sale.id));
    toast('消しました');
    onBack();
  };

  // 白紙に戻す（ユーザーの指示「白紙に戻すボタンをつくる」2026-12-04。sales.ts の blankSale）。お客様の情報は残し、書いたものだけ消す
  const blank = () => {
    if (!window.confirm(`「${customerLabel(sale)}」の特定福祉用具の申請書・見積書を白紙に戻します。\n商品・福祉用具が必要な理由・日付・備考などを消します（お客様の情報は残します）。元に戻せません。よろしいですか？`)) return;
    update('sales', (list) => list.map((x) => (x.id === sale.id ? blankSale(x, list, s) : x)));
    toast('白紙に戻しました');
  };

  // 複製は一度「不要」で外したが、ユーザーの指示「複製するボタン削除してもらいましたが、やはり残してください」（2026-10-26）で戻した（上の段・一覧とも）
  const duplicate = () => {
    const c = copySale(sale, data.sales);
    update('sales', (list) => [...list, c]);
    toast('複製しました');
    onOpen(c.id);
  };

  // 販売受注簿作成ツールを新しいタブで開く（リンクなので、ポップアップを止める設定でも開く）。開く前に商品を置いておく（handoff.ts）。
  // 置けなかったら false（リンクを開かない）
  const prepareHacchu = (): boolean => {
    const items = withoutBlankItems(sale).items; // 何も入れていない商品の欄は数えない（送らない）
    if (items.length === 0) {
      toast('商品がありません', 'error');
      return false;
    }
    if (sale.burdenRatio === null) {
      toast('負担割合を選んでください', 'error');
      return false;
    }
    try {
      // saleId：受注簿ツールが、列（承認で自動で入れた分）の同じ案件も消せるように
      localStorage.setItem(HACCHU_IMPORT_KEY, JSON.stringify({...hacchuImport(sale, s), saleId: sale.id}));
      unqueueHacchu(sale.id); // 承認で列に入っていたら消す（同じ案件を2回出さない）
      change({hacchuSentAt: Date.now()}); // 承認にしたときに、もう一度自動で送らない
    } catch {
      toast('販売受注簿へ渡せませんでした（この端末のブラウザに保存できません）', 'error');
      return false;
    }
    toast(`販売受注簿を開きました（商品 ${items.length}点）。開いた画面で「受注簿に入れる」を押してください`);
    return true;
  };
  const transfer = (ev: MouseEvent<HTMLAnchorElement>) => {
    if (!prepareHacchu()) ev.preventDefault();
  };
  const excelShinsei = () => {
    if (!form) {
      toast('保険者を選んでください', 'error');
      return false;
    }
    if (shinseiExcel.busy) return false;
    void shinseiExcel.make();
    return true;
  };
  const printShinseiIfReady = () => {
    if (onPhoto && !photoPages?.length) {
      toast(!sale.insurer ? '保険者を選んでください' : !deliveryRange(sale.insurer) ? 'この保険者に写真用紙はありません' : pages ? '商品がありません' : '写真用紙を読み込んでいます', 'error');
      return false;
    }
    if (!pages || pages.length === 0) {
      toast(form ? '申請書を読み込んでいます' : '保険者を選んでください', 'error');
      return false;
    }
    printShinsei();
    return true;
  };

  // 住宅改修の様邸のタブの中（fixedView）では、上の段のボタンは住宅改修の画面の上の段（JobHeader.tsx）に出す。押されたら住宅改修が
  // window.__taiyoTokuteiCmd('excel' など) を呼ぶ（同じサイトの枠なので直接呼べる。リンクを開く「販売受注簿に転記」も、住宅改修のリンクを押した中で呼ぶ）。
  // ユーザーの指示「各タブでEXCEL印刷や保存など、表記の方法やタブの大きさ、順番を統一する。…タブを切り替えても、位置や大きさ、色などは変えない」2026-10-28
  const cmds = useRef<Record<TokuteiCmd, () => boolean>>(null);
  cmds.current = {
    excel: () => (onShinsei ? excelShinsei() : (saveExcel(), true)),
    print: () => (onShinsei ? printShinseiIfReady() : (print(), true)),
    delete: () => (remove(), true),
    blank: () => (blank(), true),
    catalog: () => (printCatalog(), true),
    uriage: () => (openUriage(), true),
    hacchu: prepareHacchu,
  };
  useEffect(() => {
    if (!fixedView) return;
    const w = window as Window & {__taiyoTokuteiCmd?: (cmd: string) => boolean};
    const run = (cmd: string) => (cmd in (cmds.current ?? {}) ? (cmds.current?.[cmd as TokuteiCmd]() ?? false) : false);
    w.__taiyoTokuteiCmd = run;
    return () => {
      if (w.__taiyoTokuteiCmd === run) delete w.__taiyoTokuteiCmd;
    };
  }, [fixedView]);

  return (
    <CatalogOpenFor.Provider value={catalogView?.target ?? null}>
    <div className="space-y-4">
      {/* 上の段（ひとりで開いたとき）。住宅改修の様邸のタブの中（fixedView）では出さない：同じボタンを住宅改修の画面の上の段（JobHeader.tsx）に、
          ほかのタブと同じ位置・大きさ・色で出し、押されたらここの cmds を呼ぶ（ユーザーの指示「各タブでEXCEL印刷や保存など、表記の方法やタブの大きさ、順番を統一する。
          …基本的な並びは、申請書をEXCELで保存、申請書（見積書を印刷）、削除 それ以外の独自の機能…は行を変えて、真下に統一して設置する」2026-10-28）。
          ひとりで開いたときも同じ並び：名前の右に「〇〇をExcelで保存・〇〇を印刷・削除」、その真下に独自の機能と複製 */}
      {!fixedView && (
        <div className="grid items-center gap-x-4 gap-y-2 sm:grid-cols-[auto_minmax(0,1fr)]">
          <div className="flex flex-wrap items-center gap-2">
            <Btn color="white" onClick={onBack} className="lg:!text-base">
              ← 見積もりの一覧へ
            </Btn>
            <h2 className="text-lg font-bold text-slate-800 lg:text-xl">{customerLabel(sale)}</h2>
            <span className="text-sm text-slate-500">{insurerLabel(sale.insurer, sale.insurerName) || '保険者未選択'}</span>
          </div>
          <div role="group" aria-label="保存・印刷・削除" className="flex flex-wrap gap-2 lg:[&>*]:!text-base">
            {onShinsei ? (
              <>
                <Btn color="excel" onClick={() => void shinseiExcel.make()} disabled={shinseiExcel.busy || !form}>
                  {shinseiExcel.busy ? '作っています…' : '📗 申請書をExcelで保存'}
                </Btn>
                <Btn color="softSky" onClick={printShinsei} disabled={!pages || pages.length === 0}>
                  🖨 申請書を印刷
                </Btn>
              </>
            ) : (
              <>
                <Btn color="excel" onClick={saveExcel}>
                  📗 見積書をExcelで保存
                </Btn>
                <Btn color="softSky" onClick={print}>
                  🖨 見積書を印刷
                </Btn>
              </>
            )}
            {/* 削除はどの画面にも同じ白（ユーザーの指示「住宅改修申請書、販売申請書、理由書、工事見積書全てに削除ボタンを設置する。ボタンの色は統一する」2026-10-28） */}
            <Btn color="white" onClick={blank}>
              白紙に戻す
            </Btn>
            <Btn color="white" onClick={remove}>
              削除
            </Btn>
          </div>
          <div role="group" aria-label="そのほかの機能" className="flex flex-wrap gap-2 sm:col-start-2 lg:[&>*]:!text-base">
            {onShinsei ? (
              // 介援隊のカタログのページを選んで印刷（catalog.ts。ユーザーの指示「申請書を作成するとき…カタログの PDF の印刷」2026-10-26）。
              // 印刷なので薄い水色（住宅改修の様邸の画面の「🖨 カタログを印刷」と同じ色・同じ名前。2026-10-28）
              <Btn color="softSky" onClick={() => setPrintingCatalog({})}>
                🖨 カタログを印刷
              </Btn>
            ) : (
              <>
                {/* 売上伝票発行依頼書（ユーザーと決めたこと「見積書のタブの上の段」2026-10-27。足りない所は窓で入れてから開く）。
                    名前は「売上伝票依頼書」（ユーザーの指示「売上伝票ではなく、売上伝票を依頼書に変更」2026-10-27。住宅改修の工事見積書も同じ） */}
                <Btn color="white" onClick={() => setUriageOpen(true)}>
                  🧾 売上伝票依頼書
                </Btn>
                {form && (
                  <Btn color="white" onClick={() => setView('shinsei')}>
                    📄 申請書
                  </Btn>
                )}
                <a href={hacchuUrl()} target="_blank" onClick={transfer} className={btnClass('white')}>
                  📤 販売受注簿に転記
                </a>
              </>
            )}
            {/* 住宅改修の様邸のタブの中には複製を出さない（その様邸の案件は1つ。ユーザーの指示「ここの複製ボタンは不要」2026-10-28）。ひとりで開いたときだけ */}
            <Btn color="white" onClick={duplicate}>
              複製
            </Btn>
          </div>
        </div>
      )}

      {form && !fixedView && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="見積もり・申請書">
          {(
            [
              ['quote', '📋 見積もり'],
              ['shinsei', `📄 申請書（${form.title}）`],
            ] as const
          ).map(([id, name]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              onClick={() => setView(id)}
              className={`rounded-t-lg border-b-2 px-4 py-2 text-sm font-bold ${view === id ? 'border-teal-700 bg-white text-teal-800 shadow-sm' : 'border-transparent text-slate-500 hover:bg-white/60 hover:text-teal-700'}`}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      {onPhoto ? (
        // 納品写真だけの画面：左に納品名・撮影日・写真（申請書の画面の下の欄と同じ）、右に写真用紙のプレビュー
        !deliveryRange(sale.insurer) ? (
          <p className="rounded-xl bg-slate-100 p-6 text-center text-sm text-slate-600">{sale.insurer ? 'この保険者に写真用紙はありません' : '保険者を選ぶと、写真用紙が出ます'}</p>
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,36rem)_minmax(0,1fr)]">
            <div className="min-w-0 [&>[data-delivery-photos]]:mt-0" onMouseOver={(e) => setHoverItem(itemIndexOf(e.target as Element))} onMouseLeave={() => setHoverItem(null)}>
              <DeliveryPhotos key={sale.id + sale.insurer} sale={sale} update={update} changeItem={changeItem} onFocusField={onFocusField} dropAnywhere />
            </div>
            <div ref={previewBox} className="min-w-0 rounded-xl bg-slate-200/70 p-2 lg:sticky lg:top-3 lg:max-h-[calc(100vh-1.5rem)] lg:overflow-y-auto" style={{scrollbarGutter: 'stable'}}>
              {photoPages === null ? (
                <p className="p-6 text-center text-sm text-slate-500">写真用紙を開いています…</p>
              ) : photoPages.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500">{shownItems.length ? '写真用紙を表示できません' : '商品を入力すると、写真用紙が出ます'}</p>
              ) : (
                <ShinseiPages pages={photoPages} missing={missing} active={active} activeItem={activeItem} hoverItem={hoverItem} label={(f) => FIELD_LABEL[f]} onOpen={goField} scrollBox={previewBox} title="写真用紙のプレビュー" />
              )}
            </div>
          </div>
        )
      ) : onShinsei ? (
        // 申請書の画面：左に申請書の順の入れる所、右に申請書のプレビュー（大きく。画面の高さで止まり中だけ動く）。
        // 入れる所は広めに（ユーザーの指示「福祉用具が必要な理由の入力欄が狭すぎる」2026-10-26。前は 30rem。プレビューの方を大きいままにするため 36rem）
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,36rem)_minmax(0,1fr)]">
          {/* 左の福祉用具の欄にマウスを乗せると、プレビューのその商品の行が光る */}
          <div className="min-w-0" onMouseOver={(e) => setHoverItem(itemIndexOf(e.target as Element))} onMouseLeave={() => setHoverItem(null)}>
          <ShinseiInputs
            sale={sale}
            data={data}
            formKey={form?.key ?? null}
            lines={t.lines}
            missing={missing}
            active={active}
            inputsRef={inputsRef}
            onFocusField={onFocusField}
            change={change}
            changeItem={changeItem}
            changeAddress={changeAddress}
            changeZip={changeZip}
            zips={zips}
            onPickFavorite={setPicking}
            onCatalog={openCatalog}
            onAddItem={(item) => change({items: [...sale.items, item ?? blankItem(s)]})}
            onPickCustomer={fixedView ? undefined : () => setPickingCustomer(true)}
            onCatalogPicked={onCatalogPicked}
            onHideSuggest={hideSuggest}
            changeSettings={(f) => update('settings', f)}
            // 住宅改修の様邸のタブの中では、福祉用具の行の左に「📖 カタログを表示」「🖨 カタログを印刷」（ユーザーの指示「カタログを印刷ボタンを移動する」2026-12-02。
            // 前は住宅改修の画面の左の 🪪 の枠の下）。ひとりで開いたときは上の段の「🖨 カタログを印刷」のまま
            catalogButtons={fixedView ? {show: () => setCatalogView((c) => c ?? {query: ''}), print: () => setPrintingCatalog({})} : undefined}
          />
          {form && <DeliveryPhotos key={sale.id + form.key} sale={sale} update={update} changeItem={changeItem} onFocusField={onFocusField} />}
          </div>
          <div className="min-w-0 space-y-3 lg:sticky lg:top-3 lg:self-start">
            <ShinseiPanel sale={sale} settings={s} />
            <div ref={previewBox} className="min-w-0 rounded-xl bg-slate-200/70 p-2 lg:max-h-[calc(100vh-10rem)] lg:overflow-y-auto" style={{scrollbarGutter: 'stable'}}>
              {!form ? (
                <p className="p-6 text-center text-sm text-slate-500">この保険者の申請書の原本はまだありません</p>
              ) : pages === null ? (
                <p className="p-6 text-center text-sm text-slate-500">申請書を開いています…</p>
              ) : (
                <ShinseiPages
                  pages={pages}
                  missing={missing}
                  active={active}
                  activeItem={activeItem}
                  hoverItem={hoverItem}
                  label={(f) => FIELD_LABEL[f]}
                  onOpen={goField}
                  scrollBox={previewBox}
                />
              )}
            </div>
          </div>
        </div>
      ) : (
        // 見積書の画面：左に見積書の順の入れる所（申請書の画面と同じ形。狭く）、右に見積書のプレビュー（大きく。画面の高さで止まり中だけ動く）と金額のまとめ
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,38rem)_minmax(0,1fr)]">
          <EstimateInputs
            sale={sale}
            data={data}
            totals={t}
            missing={estMissing}
            active={estActive}
            inputsRef={quoteRef}
            onFocusField={onFocusEstimate}
            change={change}
            changeItem={changeItem}
            changeAddress={changeAddress}
            changeZip={changeZip}
            zips={zips}
            usedYear={prevYear.length ? {count: prevYear.length, used: usedYear, label: `${fy ?? ''}年度`} : null}
            onPickFavorite={setPicking}
            onCatalog={openCatalog}
            onAddItem={(item) => change({items: [...sale.items, item ?? blankItem(s)]})}
            onPickCustomer={fixedView ? undefined : () => setPickingCustomer(true)}
            onCatalogPicked={onCatalogPicked}
            onHideSuggest={hideSuggest}
            withShinsei={fixedView !== 'quote'}
            catalogButtons={fixedView ? {show: () => setCatalogView((c) => c ?? {query: ''}), print: () => setPrintingCatalog({})} : undefined}
          />

            <aside ref={estBox} className="min-w-0 space-y-3 lg:sticky lg:top-3 lg:max-h-[calc(100vh-1.5rem)] lg:self-start lg:overflow-y-auto" style={{scrollbarGutter: 'stable'}}>
              <section className="rounded-xl bg-slate-200/70 p-2">
                {estimateOverflow(sale) > 0 && <p className="mb-2 rounded-md bg-rose-50 p-2 text-xs font-bold text-rose-700">見積書の明細は3ページ・{ESTIMATE_CAPACITY}点までです（{estimateOverflow(sale)}点が入りません）</p>}
                {estimateOverflow(sale) === 0 && estimateBelowLost(sale, s) && <p className="mb-2 rounded-md bg-rose-50 p-2 text-xs font-bold text-rose-700">見積書に介護保険の内訳が入りません（商品を減らしてください）</p>}
                {estimateNoteOverflow(sale) > 0 && (
                  <p className="mb-2 rounded-md bg-rose-50 p-2 text-xs font-bold text-rose-700">見積書の備考は{ESTIMATE_NOTE_LINES}行までです（{estimateNoteOverflow(sale)}行が入りません）</p>
                )}
                {estPages === null ? (
                  <p className="p-6 text-center text-sm text-slate-500">見積書を開いています…</p>
                ) : (
                  <ShinseiPages<EstimateField> pages={estPages} missing={estMissing} active={estActive} label={(f) => ESTIMATE_LABEL[f]} onOpen={goEstField} scrollBox={estBox} title="見積書のプレビュー" tone="yellow" />
                )}
              </section>
              {/* 金額のまとめ・利益・印刷のボタン。住宅改修の様邸のタブの中（fixedView）には出さない（ユーザーの指示「この部分は全て不要です」2026-10-28。
                  見積書を印刷・カタログを印刷は住宅改修の上の段にある。自己負担額は左の「自己負担額」の行に出る）。ひとりで開いたときは残す */}
              {!fixedView && (
                <section className="rounded-xl border border-teal-200 bg-white p-4 shadow-sm">
                  <div className="text-xs font-bold text-slate-500">購入金額（税込）</div>
                  <div className="text-3xl font-bold tabular-nums text-slate-900">{yen(t.total)}円</div>
                  <div className="mt-1 text-xs tabular-nums text-slate-500">
                    金額 {yen(t.amount)}円 ＋ 消費税 {yen(t.tax)}円
                  </div>
                  <dl className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-sm">
                    <Row label="介護保険の対象" value={t.covered} />
                    {/* 負担割合を選ぶまで、割合で決まる金額は出さない（ユーザーの指示 2026-10-27） */}
                    {t.ratioSet ? (
                      <>
                        <Row label={`利用者負担（${t.ratio}割）`} value={t.userBurden} />
                        {t.aid > 0 && <Row label={`生活保護（${t.ratio}割）`} value={t.aid} />}
                        <Row label={`保険者負担（${10 - t.ratio}割）`} value={t.insurerBurden} />
                      </>
                    ) : (
                      <p className="rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-800">負担割合を選ぶと、自己負担額が出ます</p>
                    )}
                    {t.excess > 0 && <Row label="限度額を超えた分" value={t.excess} warn />}
                    {(t.ratioSet || sale.payMethod === '償還払い') && (
                      <div className="mt-2 flex items-baseline justify-between rounded-lg bg-amber-50 px-2 py-1.5">
                        <dt className="font-bold text-slate-700">{sale.payMethod === '償還払い' ? 'いったんお支払い' : 'お客様のお支払い'}</dt>
                        <dd className="text-lg font-bold tabular-nums text-slate-900">{yen(sale.payMethod === '償還払い' ? t.total : t.userPay)}円</dd>
                      </div>
                    )}
                    {sale.payMethod === '償還払い' && t.ratioSet && <p className="text-xs text-slate-500">あとで保険者から {yen(t.insurerBurden)}円 が払い戻されます。</p>}
                  </dl>
                  <p className="mt-2 text-[11px] text-slate-500">
                    {t.remainingBlank ? `今年度の残りは空欄なので ${yen(t.limit)}円 として計算` : `今年度の残り ${yen(t.remaining)}円`}
                    {t.perItemApplied && '・個別切り上げ'}
                  </p>
                  <dl className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm">
                    <Row label="仕切の合計" value={t.costTotal} />
                    <div className="flex items-baseline justify-between">
                      <dt className="text-slate-600">利益</dt>
                      <dd className={`tabular-nums ${t.lowProfit ? 'font-bold text-rose-600' : 'text-slate-800'}`}>
                        {yen(t.profit)}円（{t.amount > 0 ? Math.round(t.profitRate * 100) : 0}%）
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-4 grid gap-2">
                    <Btn color="softSky" className="w-full" onClick={print}>
                      🖨 見積書を印刷
                    </Btn>
                    {/* 介援隊のカタログのページを選んで印刷（ユーザーの指示「販売見積書…を作成するとき…カタログの PDF の印刷」2026-10-26） */}
                    <Btn color="softSky" className="w-full" onClick={() => setPrintingCatalog({})}>
                      🖨 カタログを印刷
                    </Btn>
                  </div>
                </section>
              )}
              {/* ふつうに開いたとき（住宅改修のタブの中でないとき）は、見積もりの画面からも申請書（Excel）を作れる（前からの近道） */}
              {fixedView !== 'quote' && (
                <div id="shinsei-panel" className="space-y-2">
                  {form && (
                    <Btn color="excel" className="w-full" onClick={() => void shinseiExcel.make()} disabled={shinseiExcel.busy}>
                      {shinseiExcel.busy ? '作っています…' : '📗 申請書をExcelで保存'}
                    </Btn>
                  )}
                  <ShinseiPanel sale={sale} settings={s} />
                </div>
              )}
              {warnings.length > 0 && (
                <section className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <ul className="list-disc space-y-1 pl-4">
                    {warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </section>
              )}
            </aside>
        </div>
      )}

      {printingShinsei && pages && pages.length > 0 && (
        <ShinseiPrintView
          pages={photoPages ?? pages}
          photo={onPhoto}
          title={`${onPhoto ? '特定福祉用具写真' : '特定福祉用具申請書'}_${customerLabel(sale).replace(/\s+様$/, '様')}`}
          onClose={() => setPrintingShinsei(false)}
          onExcel={() =>
            void saveShinsei(sale, s).then(
              (name) => toast(`${name} を保存しました`),
              (e) => toast(`申請書を作れませんでした：${e instanceof Error ? e.message : String(e)}`, 'error'),
            )
          }
        />
      )}
      {catalogView && (
        <CatalogViewer
          sale={sale}
          query={catalogView.query}
          filter={catalogView.filter}
          onClose={closeCatalog}
          onPrint={(only) => setPrintingCatalog({only})}
          onPick={pickFromCatalog}
          pickTo={pickTo}
        />
      )}
      {printingCatalog && <CatalogPrintView sale={sale} only={printingCatalog.only} onClose={() => setPrintingCatalog(null)} />}
      {uriageOpen && <UriageDialog sale={sale} settings={s} change={change} onClose={() => setUriageOpen(false)} />}
      {pickingCustomer && <CustomerPicker sales={data.sales} current={sale} onPick={pickCustomer} onClose={() => setPickingCustomer(false)} />}
      {picking && (
        <ProductPicker
          title="お気に入りから入力"
          products={data.products}
          settings={s}
          onClose={() => setPicking(null)}
          focus={{category: sale.items.find((x) => x.id === picking)?.category ?? ''}}
          onToggleFavorite={(p) => update('products', (list) => list.map((x) => (x.id === p.id ? {...x, favorite: !x.favorite, updatedAt: Date.now()} : x)))}
          onPick={(p) => {
            pickFavorite(picking, p);
            setPicking(null);
          }}
        />
      )}
    </div>
    </CatalogOpenFor.Provider>
  );
}

function Row({label, value, warn = false}: {label: string; value: number; warn?: boolean}) {
  return (
    <div className="flex items-baseline justify-between">
      <dt className="text-slate-600">{label}</dt>
      <dd className={`tabular-nums ${warn ? 'font-bold text-rose-600' : 'text-slate-800'}`}>{yen(value)}円</dd>
    </div>
  );
}
