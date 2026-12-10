// 工事見積書の左（📖 マツ六・TOTO・矢崎化工の下）の「仕切り（税込）」の欄：この様邸の仕切りの合計金額（税込。工務店に払う額）を入れ、
// 下に〈税抜〉の金額を出す（ユーザーの指示「仕切りとは、合計金額、税込み仕切りのことです。〈〉で税抜の金額も表示する」2026-12-10。
// その前の版は見積書の紙の右の外に、行ごとの「仕切単価」の列を出していた＝ちがっていたので外した）。
// 入れた金額は売上見込みの「仕入（税込）」と売上伝票発行依頼書の「仕切り金額」と同じ所（jobCost.ts の withJobCost）。欄から離れる・Enter で入れる。空にすると消える
import {useEffect, useState} from 'react';
import {costWithoutTax, salesCostOf} from '../jobCost.ts';
import type {Job} from '../types.ts';

const yen = (n: number) => n.toLocaleString('ja-JP');
const parse = (t: string): number | undefined => {
  const n = Math.round(Number(t.normalize('NFKC').replace(/[,，円¥\s]/g, '')));
  return t.trim() !== '' && Number.isFinite(n) && n > 0 ? n : undefined;
};

export function JobCostBox({job, taxRate, onCost}: {job: Job; taxRate: number; onCost: (cost: number | undefined) => void}) {
  const cost = salesCostOf(job);
  const shown = cost ? yen(cost) : '';
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const commit = () => {
    const next = parse(text);
    if (next !== cost) onCost(next);
    else setText(shown);
  };
  const now = parse(text); // 打っているあいだも〈税抜〉を出す
  return (
    <div role="group" aria-label="仕切り" className="mt-2 border-t border-slate-200 pt-2">
      <label className="block">
        <span className="block text-[14px] font-bold text-slate-700">仕切り（税込）</span>
        <span className="mt-1 flex items-center gap-1">
          <input
            type="text"
            inputMode="numeric"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            title="この様邸の仕切りの合計（税込）。売上見込みの仕入（税込）・売上伝票の仕切り金額にも入ります"
            aria-label="仕切り（税込）"
            className="h-9 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 text-right text-[15px] tabular-nums outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
          <span className="text-[14px] text-slate-600">円</span>
        </span>
      </label>
      <div className="mt-1 pr-5 text-right text-[14px] tabular-nums text-slate-600" aria-label="仕切りの税抜の金額">
        {now ? `〈税抜 ${yen(costWithoutTax(now, taxRate))}円〉` : ' '}
      </div>
    </div>
  );
}
