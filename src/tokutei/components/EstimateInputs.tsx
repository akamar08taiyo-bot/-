// 見積書の画面の左の入れる所：見積書の上からの順に1行ずつ（申請書の画面の ShinseiInputs と同じ形。ユーザーの指示「見積書は、住宅改修申請書や、特定福祉用具申請書みたいに、
// プレビューも見ながら入力しやすいようにする。入力の感じはにせる」「入力項目も、行を見やすくして、入力しやすいようにする」2026-10-25）。
// 右の見積書のプレビューの欄を押すと、ここのその行へ（data-field）。まだ入っていない行・入れている行は薄い黄色（見積書の水色と分かれるよう。
// ユーザーの指示「見積もりが水色で…わかりづらい」「入力欄では、緑ではなく薄い黄色。特定福祉用具や住宅改修と同様」2026-10-26。前は緑の枠）。見出しの地は申請書と同じ薄い灰色。
// 下の「お客様・申請」の行は見積書には出ないが、申請書と販売受注簿に使う（申請書の画面と同じ値）
import {useMemo, useState} from 'react';
import type {FocusEvent, ReactNode, RefObject} from 'react';
import {basisNote, categoryTaxPatch, lineOf} from '../calc.ts';
import type {Line, Totals} from '../calc.ts';
import {CARE_LEVELS, INSURERS, isOitaSale} from '../defaults.ts';
import {showsSelfPay, userBurdenLine} from '../estimateBook.ts';
import type {EstimateField} from '../estimateBook.ts';
import {blankItem, makerChoices, suggestValues, unregisteredItems} from '../sales.ts';
import {carePlanOf} from '../shinsei.ts';
import type {OpenCatalog} from '../catalog.ts';
import type {AppData, BurdenRatio, CarePlan, Gender, PayMethod, Product, Sale, SaleItem, Settings} from '../types.ts';
import {yen} from '../util.ts';
import {telWithHyphens} from '../tel.ts';
import {zipLabel} from '../zip.ts';
import type {ZipHit} from '../zip.ts';
import {CategorySelect} from './CategorySelect.tsx';
import {CatalogPicker} from './CatalogPicker.tsx';
import {CodeLookup} from './CodeLookup.tsx';
import {PriceFields} from './PriceFields.tsx';
import {ReasonField} from './ReasonField.tsx';
import {AddItemButton, Circles, EraBirthInput, FavoriteButton, InsuredNoInput, KanaInput} from './ShinseiParts.tsx';
import {SuggestInput} from './Suggest.tsx';
import {Btn, OptionalNumberInput, TextInput} from './ui.tsx';

const dateInput = 'h-9 rounded-md border border-slate-300 bg-white px-2 text-sm outline-none focus:border-blue-500';

export function EstimateInputs({
  sale,
  data,
  totals: t,
  missing,
  active,
  inputsRef,
  onFocusField,
  change,
  changeItem,
  changeAddress,
  changeZip,
  zips,
  usedYear,
  onPickFavorite,
  onCatalog,
  onAddItem,
  onPickCustomer,
  onCatalogPicked,
  onHideSuggest,
  withShinsei,
  catalogButtons,
}: {
  sale: Sale;
  data: AppData;
  totals: Totals;
  missing: Set<EstimateField>;
  active: EstimateField | null;
  inputsRef: RefObject<HTMLDivElement | null>;
  onFocusField: (e: FocusEvent<HTMLElement>) => void;
  change: (patch: Partial<Sale>) => void;
  changeItem: (id: string, patch: Partial<SaleItem>) => void;
  changeAddress: (address: string) => void;
  changeZip: (zip: string) => void;
  zips: ZipHit[];
  usedYear: {count: number; used: number; label: string} | null; // 今年度の申請（このアプリの記録）
  onPickFavorite: (itemId: string) => void; // 定価の横の「★ お気に入りから入力」：商品マスタから選んで、その欄の商品にする
  onCatalog: OpenCatalog; // 右にカタログの窓を開く（print/CatalogViewer.tsx。商品検索のときは絞ったページだけ）
  onAddItem: (item?: SaleItem) => void; // 手で入れる商品を足す（item があればその商品＝最初から開いている欄に打ったもの）
  onPickCustomer?: () => void; // 住宅改修の様邸のタブの中では渡さない（お客様の情報は様邸から入る。ユーザーの指示「赤枠の部分は不要です」2026-10-28）
  onCatalogPicked: (item: SaleItem) => void; // カタログの商品の一覧から選んだ（カタログの窓を閉じる・お気に入りに入れる。SaleEditor）
  onHideSuggest: (v: string) => void; // 居宅介護支援事業所・ケアマネジャーの▼のリストから消す（設定の hiddenSuggest）
  withShinsei: boolean; // 下の「お客様・申請」の行も出す（住宅改修の販売見積書のタブの中では、お客様の情報は住宅改修と特定福祉用具申請書のタブで入れるので出さない）
  // 商品の行の左（見積書の言葉の欄）に出す「📖 カタログを表示」「🖨 カタログを印刷」（住宅改修の様邸のタブの中だけ渡す。申請書のタブの福祉用具の行と同じ。
  // ユーザーの指示「カタログを印刷ボタンをここにもおく」2026-12-02＝販売見積書のタブの商品の欄の左の空いた所に赤い枠）
  catalogButtons?: {show: () => void; print: () => void};
}) {
  const makers = useMemo(() => makerChoices(data.products, data.sales), [data.products, data.sales]);
  const s = data.settings;
  /** 1行（左に見積書の言葉、右に入れる所。field があればプレビューの欄とつなぐ） */
  const row = (label: ReactNode, children: ReactNode, field?: EstimateField, warn = field ? missing.has(field) : false) => (
    <div
      data-field={field}
      className={`border-b border-slate-300 last:border-b-0 sm:grid sm:grid-cols-[8.5rem_1fr] ${field && active === field ? 'relative z-[1] bg-amber-50/60 outline outline-2 -outline-offset-2 outline-amber-300' : ''}`}
    >
      <div className="flex items-center border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-bold text-slate-700 sm:border-b-0 sm:border-r sm:border-slate-300 sm:py-2">{label}</div>
      <div className={`flex min-w-0 flex-wrap items-center gap-2 px-3 py-2 ${warn ? 'bg-amber-50' : ''}`}>{children}</div>
    </div>
  );
  /** 見出しの行（まとまりの区切り） */
  const head = (text: string) => <div className="border-b border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-bold tracking-wide text-slate-600">{text}</div>;
  const left = Math.max(0, s.limit - (usedYear?.used ?? 0));
  // 商品がないときも、手で入れる欄を1つ開いておく（申請書のタブと同じ。ユーザーの指示「基本は手で入れるのがデフォルトなので開いておく　２商品名以降は追加する」）
  const [draft] = useState(() => blankItem(s));
  return (
    <div ref={inputsRef} onFocusCapture={onFocusField} className="min-w-0 space-y-2">
      {onPickCustomer && (
        <div className="flex flex-wrap items-center gap-2">
          <Btn color="white" small onClick={onPickCustomer}>
            👤 前のお客様から入れる
          </Btn>
        </div>
      )}
      <div role="form" aria-label="見積書に入れる所" className="overflow-hidden rounded-xl border-2 border-slate-400 bg-white shadow-sm">
        {row(
          '宛名（お客様名）',
          <>
            <TextInput value={sale.customer} onChange={(customer) => change({customer})} placeholder="山田 花子" className="min-w-0 flex-1" aria-label="お客様名" />
            <span className="text-sm text-slate-600">様</span>
          </>,
          'customer',
        )}
        {/* 見積番号・見積日・担当は1行に（ユーザーの指示「４行は長いので、２行にする」2026-11-03。宛名と合わせて2行）。欄ごとに data-field（プレビューを押すとその欄へ） */}
        {row(
          isOitaSale(sale) ? '見積番号・見積日' : '見積番号・見積日・担当',
          <>
            <span data-field="quoteNo" className={`flex items-center gap-1 rounded px-1 text-xs font-bold text-slate-600 ${missing.has('quoteNo') ? 'bg-amber-50' : ''} ${active === 'quoteNo' ? 'bg-amber-50/60 outline outline-2 outline-amber-300' : ''}`}>
              見積番号
              <TextInput value={sale.quoteNo} onChange={(quoteNo) => change({quoteNo})} className="w-36" aria-label="見積番号" />
            </span>
            <span data-field="estimateDate" className={`flex items-center gap-1 rounded px-1 text-xs font-bold text-slate-600 ${missing.has('estimateDate') ? 'bg-amber-50' : ''} ${active === 'estimateDate' ? 'bg-amber-50/60 outline outline-2 outline-amber-300' : ''}`}>
              見積日
              <input type="date" value={sale.estimateDate} onChange={(e) => change({estimateDate: e.target.value})} className={dateInput} aria-label="見積日" />
            </span>
            {!isOitaSale(sale) && (
              <span data-field="staff" className={`flex items-center gap-1 rounded px-1 text-xs font-bold text-slate-600 ${missing.has('staff') ? 'bg-amber-50' : ''} ${active === 'staff' ? 'bg-amber-50/60 outline outline-2 outline-amber-300' : ''}`}>
                担当
                <select value={sale.staff} onChange={(e) => change({staff: e.target.value})} className="h-9 w-36 min-w-0 rounded-md border border-slate-300 px-2 text-sm font-normal" aria-label="担当">
                  <option value="">—</option>
                  {[...new Set([...s.staffList, sale.staff].filter(Boolean))].map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </select>
              </span>
            )}
          </>,
        )}
        {row(
          catalogButtons ? (
            <div className="flex w-full flex-wrap gap-2 self-stretch sm:flex-col">
              商品
              <Btn color="white" className="!px-2 !py-3 !text-sm sm:w-full sm:!py-4" onClick={catalogButtons.show}>
                📖 カタログを表示
              </Btn>
              <Btn color="softSky" className="!px-2 !py-3 !text-sm sm:w-full sm:!py-4" onClick={catalogButtons.print}>
                🖨 カタログを印刷
              </Btn>
            </div>
          ) : (
            '商品'
          ),
          <div className="w-full space-y-3">
            {t.lines.map((l, idx) => (
              <ItemBlock
                key={l.item.id}
                line={l}
                no={idx + 1}
                makers={makers}
                change={(patch) => changeItem(l.item.id, patch)}
                remove={() => change({items: sale.items.filter((x) => x.id !== l.item.id)})}
                onPicked={onCatalogPicked}
                onCatalog={onCatalog}
                products={data.products}
                settings={s}
                onPickFavorite={() => onPickFavorite(l.item.id)}
              />
            ))}
            {t.lines.length === 0 && (
              <ItemBlock
                key={draft.id}
                line={lineOf(draft, s)}
                no={1}
                makers={makers}
                change={(patch) => onAddItem({...draft, ...patch})}
                onCatalog={onCatalog}
                onPicked={onCatalogPicked}
                products={data.products}
                settings={s}
                onPickFavorite={() => onPickFavorite(draft.id)}
              />
            )}
            {t.lines.length > 0 && (
              <AddItemButton
                next={t.lines.length + 1}
                noun="商品"
                onAdd={() => {
                  const item = blankItem(s);
                  onAddItem(item);
                  return item.id;
                }}
              />
            )}
            {/* 下の「★ 商品を選ぶ」「📷 スクショから自動認識」は外した（ユーザーの指示「商品を選ぶとスクショから認識はなくす」2026-11-02）。
                お気に入りは定価の横、カタログから検索は種目・メーカーの下（商品の欄ごと） */}
          </div>,
          'items',
        )}
        {head('介護保険（見積書の備考に内訳）')}
        {row(
          '保険者',
          <>
            <select
              value={sale.insurer}
              onChange={(e) => {
                const key = e.target.value;
                change({insurer: key, perItem: INSURERS.find((i) => i.key === key)?.perItem ?? false});
              }}
              className={`h-9 w-full min-w-0 rounded-md border px-2 text-sm ${sale.insurer ? 'border-slate-300' : 'border-amber-300 bg-amber-50'}`}
              aria-label="保険者"
            >
              <option value="">選んでください</option>
              {INSURERS.map((i) => (
                <option key={i.key} value={i.key}>
                  {i.label}
                  {i.note ? `（${i.note}）` : ''}
                </option>
              ))}
            </select>
            {sale.insurer === 'other' && <TextInput value={sale.insurerName} onChange={(insurerName) => change({insurerName})} placeholder="保険者の名前" className="w-full" aria-label="保険者の名前" />}
          </>,
        )}
        {row(
          '負担割合',
          <Circles<BurdenRatio>
            label="負担割合"
            value={sale.burdenRatio}
            onPick={(burdenRatio) => burdenRatio && change({burdenRatio})}
            options={[
              [1, '1割'],
              [2, '2割'],
              [3, '3割'],
            ]}
          />,
          undefined,
          sale.burdenRatio === null, // 未選択なら薄い黄色（選ぶまで自己負担額は出さない）
        )}
        {row(
          '支払方法',
          <Circles<PayMethod>
            label="支払方法"
            value={sale.payMethod}
            onPick={(payMethod) => payMethod && change({payMethod})}
            options={[
              ['受領委任払い', '受領委任払い'],
              ['償還払い', '償還払い'],
            ]}
          />,
        )}
        {row(
          '今年度の残り',
          <div className="grid w-full gap-1">
            <OptionalNumberInput value={sale.remaining} onChange={(remaining) => change({remaining})} placeholder={`空欄＝${yen(s.limit)}円`} ariaLabel="今年度の残り" className="w-40" />
            {usedYear && usedYear.count > 0 && (
              <span className="text-[11px] text-slate-600">
                {usedYear.label}の申請 {usedYear.count}件・{yen(usedYear.used)}円 → 残り {yen(left)}円
                {sale.remaining !== left && (
                  <button type="button" onClick={() => change({remaining: left})} className="ml-1 font-bold text-teal-700 underline">
                    入れる
                  </button>
                )}
              </span>
            )}
          </div>,
        )}
        {row(
          '計算のしかた',
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-700">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={sale.perItem} onChange={(e) => change({perItem: e.target.checked})} />
              個別切り上げ（品目ごと）
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={sale.welfare} onChange={(e) => change({welfare: e.target.checked})} />
              生活保護
            </label>
          </div>,
        )}
        {/* オンにすると、見積書の明細の最後の商品の2行下から介護保険の内訳（介護保険の対象・利用者負担＝赤字・保険者負担）を1行ずつ（ユーザーの指示「自己負担額を表示のオンオフっていうチェック項目を入れ」
            「この部分のみ記載する形で良い　利用者負担額の部分のみ赤字で記載する」2026-10-26）。初めはオン */}
        {row(
          '自己負担額',
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-700">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={sale.showSelfPay !== false} onChange={(e) => change({showSelfPay: e.target.checked})} />
              自己負担額を表示
            </label>
            {showsSelfPay(sale) && t.covered > 0 && t.ratioSet && <span className="tabular-nums text-red-600">{userBurdenLine(t)}</span>}
          </div>,
          'selfPay',
        )}
        {row(
          '備考に足す文',
          <textarea
            value={sale.note}
            onChange={(e) => change({note: e.target.value})}
            rows={3}
            className="w-full rounded-md border border-slate-300 p-2 text-sm font-normal outline-none focus:border-blue-500"
            aria-label="備考"
          />,
          'note',
        )}
        {/* 状態（見積・申請・承認・納品・集金）と納品日（購入日）の欄は外した（ユーザーの指示「見積もり・申請・集金などの状態選択機能は不要なのでなくす」
            「納品日（購入日）も不要」2026-11-03）。前に入れた状態・納品日は残る（売上の月・販売受注簿の納品予定日に使う。sales.ts の sameYearSales） */}
        {withShinsei && (
          <>
            {head('お客様・申請（申請書と販売受注簿に使う）')}
            {row(
              <span>
                フリガナ
                <span className="block text-xs font-normal text-slate-500">（ひらがなで入力してもカタカナになります）</span>
              </span>,
              <KanaInput value={sale.kana} onChange={(kana) => change({kana})} placeholder="ヤマダ　ハナコ" className="w-full" aria-label="フリガナ" />,
            )}
            {row('被保険者番号', <InsuredNoInput value={sale.insuredNo} onChange={(insuredNo) => change({insuredNo})} />)}
            {row('生年月日', <EraBirthInput value={sale.birthDate} onChange={(birthDate) => change({birthDate})} />)}
            {row(
              '性別',
              <Circles<Gender>
                label="性別"
                value={sale.gender}
                onPick={(gender) => change({gender})}
                clearable
                options={[
                  ['男', '男'],
                  ['女', '女'],
                ]}
              />,
            )}
            {row('要介護状態区分', <Circles<string> label="要介護状態区分" value={sale.careLevel} onPick={(careLevel) => change({careLevel})} clearable options={CARE_LEVELS.map((c) => [c, c] as const)} />)}
            {row(
              '郵便番号',
              <>
                <span className="flex flex-wrap items-center gap-x-1 gap-y-0.5">
                  〒
                  <TextInput value={sale.zip} onChange={changeZip} onBlur={() => sale.zip && change({zip: zipLabel(sale.zip)})} inputMode="numeric" placeholder="8240000" className="w-32" aria-label="郵便番号" />
                  {/* ユーザーの指示「郵便番号の記入欄は、ハイフンなしで記入することを注意書き」「住所を入れたら自動的に郵便番号が入ることもわかるように、簡潔に」2026-10-30（打ち終わると 824-0043 の形になる。zipLabel） */}
                  <span className="w-full text-[13px] leading-tight text-slate-500">ハイフンなしで入力（住所を入れると自動で入ります）</span>
                </span>
                {zips.length > 1 &&
                  zips.map((z) => (
                    <button key={z.zip} type="button" onClick={() => change({zip: z.zip})} className="text-[11px] text-slate-500 underline decoration-dotted hover:text-teal-700">
                      {z.zip}（{z.label}）
                    </button>
                  ))}
                {zips.length === 1 && sale.zip && zipLabel(sale.zip) !== zips[0].zip && (
                  <button type="button" onClick={() => change({zip: zips[0].zip})} className="text-[11px] text-amber-700 underline hover:text-teal-700">
                    住所からは {zips[0].zip}（{zips[0].label}）
                  </button>
                )}
              </>,
            )}
            {row('住所', <TextInput value={sale.address} onChange={changeAddress} placeholder="行橋市大字流末1327番地" className="w-full" aria-label="住所" />)}
            {row('電話', <TextInput value={telWithHyphens(sale.tel)} onChange={(tel) => change({tel: telWithHyphens(tel)})} inputMode="tel" className="w-44" aria-label="電話" />)}
            {(sale.insurer === 'miyako' || sale.insurer === 'kouiki') &&
              row(
                '居宅サービス計画の届出',
                <Circles<CarePlan>
                  label="居宅サービス計画の届出"
                  value={carePlanOf(sale)}
                  onPick={(carePlan) => carePlan && change({carePlan})}
                  options={[
                    ['有', '有'],
                    ['無', '無'],
                  ]}
                />,
              )}
            {row(
              // 見出しは「・」の後ろで折り返す（前は「居宅・ケアマネジ／ャー」と折れていた）。事業所名は行いっぱい、ケアマネジャーはその下（申請書のタブと同じ）
              <span>
                居宅・<wbr />
                ケアマネジャー
              </span>,
              <div className="grid w-full gap-2">
                <SuggestInput
                  value={sale.careOffice}
                  onChange={(careOffice) => change({careOffice})}
                  values={suggestValues(data.sales, data.settings.hiddenSuggest, (x) => x.careOffice)}
                  onHide={onHideSuggest}
                  placeholder="居宅介護支援事業所"
                  label="居宅介護支援事業所"
                />
                <div className="min-w-0 sm:w-64">
                  <SuggestInput
                    value={sale.careManager}
                    onChange={(careManager) => change({careManager})}
                    values={suggestValues(data.sales, data.settings.hiddenSuggest, (x) => x.careManager, (x) => !sale.careOffice.trim() || x.careOffice.trim() === sale.careOffice.trim())}
                    onHide={onHideSuggest}
                    placeholder="ケアマネジャー"
                    label="ケアマネジャー"
                  />
                </div>
              </div>,
            )}
            {row(
              '福祉用具が必要な理由',
              <div className="w-full space-y-2">
                {t.lines.length === 0 && <span className="text-xs text-slate-500">商品を入れると、商品ごとに書けます。</span>}
                {t.lines.map((l) => (
                  <div key={l.item.id} className="grid min-w-0 gap-1 text-xs font-bold text-slate-600">
                    {/* 商品名と疾患名（任意）の段は ReasonField の中 */}
                    <ReasonField item={l.item} sales={data.sales} saleId={sale.id} onChange={(patch) => changeItem(l.item.id, patch)} />
                  </div>
                ))}
              </div>,
            )}
            {/* 申請日・支給申請日は外した（申請書には書かない。Excel で手入力。ユーザーの指示「…連動すると都合が悪いため、すべてなくす」2026-10-28。shinsei.ts の shinseiValues） */}
            {row('承認日', <input type="date" value={sale.approveDate} onChange={(e) => change({approveDate: e.target.value})} className={dateInput} aria-label="承認日" />)}
          </>
        )}
      </div>
    </div>
  );
}

/**
 * 商品1点。申請書のタブの福祉用具の欄と同じ形にそろえる：1行目に番号・種目・✕、その下に商品名（横いっぱい）、メーカー・品番、
 * 左に見出し・右に入れる所の表（定価・割引率・単価・数量と単位・税率・備考（算出根拠）・仕切）、いちばん下に金額。
 * 前は見積書の明細の1行と同じ並びを4列に詰めていて、定価（135,000）・税率（10%）・品番が欄の幅で切れ、「定価（税抜）」の見出しが2行に折れていた（2026-10-26 のデバッグで見つけた）
 */
function ItemBlock({
  line: l,
  no,
  makers,
  change,
  remove,
  onCatalog,
  onPicked,
  onPickFavorite,
  products,
  settings,
}: {
  line: Line;
  no: number;
  makers: string[];
  change: (patch: Partial<SaleItem>) => void;
  remove?: () => void;
  onPicked?: (item: SaleItem) => void; // カタログの商品の一覧から選んだ
  products: Product[]; // 商品マスタ（型番から入力でさがす）
  settings: Settings; // 割引率（カタログ・型番から入れた商品の販売金額）
  onCatalog?: OpenCatalog; // カタログの窓を開く（カタログの商品の「p.40」・商品検索で絞ったページ）
  onPickFavorite: () => void; // 定価の横の「★ お気に入りから入力」
}) {
  const i = l.item;
  const manual = i.productId === null;
  const auto = basisNote(l);
  // 備考（算出根拠）を見積書に書くか（ユーザーの答え「自動で入れるが、オンオフでけせる」2026-11-03）。書かない＝備考を空にしたとき（basisNote が ''）。
  // 初めは書く（自動）。チェックを入れ直すと自動の文に戻る
  const noteOn = i.basisNote !== '';
  return (
    <div data-item={i.id} className="relative grid gap-2 rounded-md border border-slate-200 bg-white p-2">
      {/* 種目 → メーカー → 商品名の順（申請書のタブと同じ。ユーザーの指示 2026-10-26・2026-11-01）。種目とメーカーは同じ行（ユーザーの指示「少し行数が長い」2026-11-03。
          狭い幅ではメーカーが下に折れる）。消すのは右上 */}
      <div className="flex min-w-0 flex-wrap items-center gap-2 pr-7">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-teal-100 text-xs font-bold text-teal-800">{no}</span>
        {/* 種目を歩行器・歩行補助つえにしたら非課税（calc.ts の categoryTaxPatch） */}
        <CategorySelect category={i.category} sub={i.sub} onChange={(category, sub) => change({category, sub, ...categoryTaxPatch(i, category)})} ariaLabel="種目" className="w-40 min-w-0 shrink" />
        {/* 手で入れる商品のメーカーは、下のカタログの枠のプルダウン（ユーザーの指示「入浴補助用具の右側のリストは不要」2026-11-03） */}
        {!manual && <span className="min-w-0 text-xs text-slate-500">{[i.maker, i.code, i.tais && `TAIS ${i.tais}`].filter(Boolean).join('　')}</span>}
        {remove && (
          <button type="button" onClick={remove} className="absolute right-1 top-1.5 rounded px-2 py-1 text-rose-500 hover:bg-rose-50" aria-label={`${i.name || '商品'}を消す`} title="消す">
            ✕
          </button>
        )}
      </div>
      {/* 種目・メーカーの下に、品目・メーカーの段と「📖 カタログから商品検索」（申請書のタブと同じ。ユーザーの指示 2026-11-03） */}
      {/* 品目・メーカーのプルダウン、その下に「📖 カタログから商品検索」と右に「🔢 型番から検索」（ユーザーの指示 2026-11-03。CatalogPicker.tsx・CodeLookup.tsx）。
          商品名（字はほかの欄と同じ 14px）の右に品番の欄（型番から検索で読む欄） */}
      {manual ? (
        <CodeLookup item={i} products={products} settings={settings} onPick={change} onPicked={onPicked}>
          {(code) => (
            <>
              <CatalogPicker
                item={i}
                onPick={change}
                onCatalog={onCatalog}
                onPicked={onPicked}
                makerChoices={makers}
                discountRate={settings.discountRate}
                code={
                  <>
                    {code.button}
                    <FavoriteButton onClick={onPickFavorite} className="!h-auto min-h-9 w-full !px-1.5 !py-1 !text-sm leading-tight" />
                  </>
                }
                codeNote={code.note}
              />
              <div className="flex min-w-0 items-center gap-2 sm:ml-8">
                <TextInput value={i.name} onChange={(name) => change({name})} placeholder="商品名" className="min-w-0 flex-1 text-sm" aria-label="商品名" />
                {code.input}
              </div>
            </>
          )}
        </CodeLookup>
      ) : (
        <TextInput value={i.name} onChange={(name) => change({name})} placeholder="商品名" className="min-w-0 text-sm sm:ml-8" aria-label="商品名" />
      )}
      {/* 定価・割引率／単価（税抜・非課税）と税込・非課税のボタン／仕切・利益率（PriceFields.tsx。申請書のタブと全く同じ入れ方。ユーザーの指示 2026-11-03
          「税込の合計金額は、税抜きの横に」「念のため、税込み金額の横に非課税ボタンを設置。販売見積書も全く同様の入力方法にする」「仕切りの部分を入力したら、右側に利益率を表示」。
          前の税率（10%・軽減8%・非課税）・単位の欄はなくした） */}
      <PriceFields
        line={l}
        change={change}
        listEditable={manual}
        onPickFavorite={manual ? undefined : onPickFavorite}
        priceLabel="単価"
        priceAria="販売単価"
      />
      {/* 備考（算出根拠）は横いっぱい・見出しと同じ行（表の右の列だとスマホの幅で「定価135,000円（税抜）の20%引き」が切れた） */}
      <div className="flex min-w-0 items-center gap-x-2 sm:pl-8">
        <span className="w-[4.5rem] shrink-0 text-xs font-bold leading-tight text-slate-500">
          備考
          <br />
          （算出根拠）
        </span>
        <label className="flex shrink-0 cursor-pointer items-center gap-1 text-xs text-slate-600" title="見積書の備考の欄に算出根拠を書く・書かない">
          <input type="checkbox" checked={noteOn} onChange={(e) => change({basisNote: e.target.checked ? null : ''})} className="h-4 w-4 accent-emerald-600" />
          見積書に書く
        </label>
        {/* 欄を全部消して打ち直すあいだは「書く」のまま（空白1つで持つ。'' は「書かない」なので、前は消したとたんにチェックが外れて欄が打てなくなった。2026-11-08 のデバッグ） */}
        <TextInput
          value={noteOn ? (typeof i.basisNote === 'string' ? (i.basisNote === ' ' ? '' : i.basisNote) : auto) : ''}
          onChange={(v) => change({basisNote: v === auto ? null : v === '' ? ' ' : v})}
          placeholder={noteOn ? '定価28,000円（税抜）の20%引き' : '書かない'}
          disabled={!noteOn}
          className="min-w-0 flex-1 disabled:bg-slate-50"
          aria-label="算出根拠"
        />
        {noteOn && typeof i.basisNote === 'string' && (
          <button type="button" onClick={() => change({basisNote: null})} className="rounded px-1.5 py-1 text-slate-500 hover:bg-slate-100" title="定価と割引から書き直す" aria-label="算出根拠を自動に戻す">
            ↺
          </button>
        )}
      </div>
    </div>
  );
}
