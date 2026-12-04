import {joinDisease, pastReasons, reasonExamples, withDisease} from '../reasons.ts';
import type {Sale, SaleItem} from '../types.ts';

/**
 * 「福祉用具が必要な理由」（申請書の欄。用具ごと）。用具ごとの文例（シャワーチェア・浴槽台・ポータブルトイレ（夜間のみ）など見出しごとに。約100字）と、
 * 前に同じ種目で書いた理由を、プルダウンから選んで入れられる。入れたあとで、その方に合わせて直す。手で入れた商品は、商品名から細目を見て文例を出す。
 * 商品名の右に疾患名（任意）：入れると理由の頭に「〇〇の影響による（下肢筋力の低下により、…）」のように文例につないで入る（2026-12-04。前は「〇〇の影響により、」を前に置くだけで「により、により」と重なった。文例を選んだときも。疾患名を直すと頭の文も直り、消すと消える。
 * ユーザーの指示「任意で疾患名を入れる欄をつくる。疾患を引用する。例：左膝膝蓋骨折の影響により」2026-12-03＝商品名の右の空いた所に赤い枠）
 */
export function ReasonField({item, sales, saleId, onChange}: {item: SaleItem; sales: Sale[]; saleId: string; onChange: (patch: Pick<SaleItem, 'reason'> & Partial<Pick<SaleItem, 'disease'>>) => void}) {
  const groups = reasonExamples(item.category, item.sub, item.name);
  const count = groups.reduce((n, g) => n + g.texts.length, 0);
  const first = groups[0]?.texts[0];
  const past = pastReasons(sales, item.category, item.sub, saleId);
  const name = item.name || '商品';
  const label = `${name}が必要な理由`;
  return (
    <div className="grid min-w-0 grid-cols-1 gap-1">
      <div className="flex min-w-0 items-center gap-2">
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <input
          value={item.disease ?? ''}
          onChange={(e) => onChange({disease: e.target.value, reason: withDisease(item.reason, item.disease, e.target.value)})}
          placeholder="疾患名（任意）"
          aria-label={`${name}の疾患名`}
          title="入れると、理由の頭に「〇〇の影響による…」と入ります（例：左膝膝蓋骨折）"
          className="h-7 w-44 min-w-0 shrink rounded-md border border-slate-300 bg-white px-2 text-sm font-normal text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
      </div>
      <textarea
        value={item.reason}
        onChange={(e) => onChange({reason: e.target.value})}
        rows={4}
        placeholder={first ? `例：${joinDisease(item.disease, first)}` : '種目を選ぶと文例が出ます'}
        aria-label={label}
        className="min-h-[6rem] w-full resize-y rounded-md border border-slate-300 bg-white p-2 text-sm font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
      />
      {count + past.length > 0 && (
        <select
          value=""
          onChange={(e) => e.target.value && onChange({reason: joinDisease(item.disease, e.target.value)})}
          aria-label={`${label}の文例`}
          className="h-9 w-full min-w-0 rounded-md border border-teal-200 bg-teal-50 px-2 text-xs font-normal text-teal-900"
        >
          <option value="">文例から入れる（{count + past.length}）</option>
          {groups.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.texts.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </optgroup>
          ))}
          {past.length > 0 && (
            <optgroup label="前に書いた理由">
              {past.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      )}
    </div>
  );
}
