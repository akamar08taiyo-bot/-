// 住宅改修申請書・工事見積書のタブの「📤 販売受注簿を作成」「🧾 売上伝票を作成」（ユーザーの指示「住宅改修申請書、見積書にも、販売受注簿と
// 売上伝票発行依頼書のタブをつくる。販売と全く同じ並びにする」2026-12-09）。販売見積書・特定福祉用具申請書のタブ（TokuteiEditor.tsx）と同じ名前・同じ並び
// （メールで送付 → 販売受注簿を作成 → 売上伝票を作成 → 白紙に戻す）。
//   販売受注簿を作成：発注書の画面の「📤 販売受注簿に転記」（OrderPage.tsx）と同じ。見積書の部材を発注書と同じ数（発注書で直した数も）にまとめて、
//     販売受注簿作成ツールを新しいタブで開く
//   売上伝票を作成：売上伝票発行依頼書（足りない所は窓で入れてから開く。UriageDialog.tsx。12-09 の朝まで工事見積書の「その他 ▼」にあったもの）
// 見本のアプリ（DEMO）では、前と同じく出さない（会社のほかのアプリに渡すので）
import {useState} from 'react';
import type {MouseEvent} from 'react';
import {Btn, btnClass, useToast} from '../components/ui.tsx';
import {DEMO} from '../demo/flag.ts';
import {emptyOrderEdits, HACCHU_IMPORT_KEY, hacchuImport, orderedLines} from '../order.ts';
import type {AppData, Job} from '../types.ts';
import {hacchuUrl, useOrderLines} from './OrderPage.tsx';
import {UriageDialog} from './UriageDialog.tsx';

export function JutakuSalesButtons({job, data, setJob}: {job: Job; data: AppData; setJob: (fn: (j: Job) => Job) => void}) {
  const toast = useToast();
  const [uriageOpen, setUriageOpen] = useState(false);
  const {lines} = useOrderLines(job, data.materials, data.settings);
  if (DEMO) return null;
  const transfer = (ev: MouseEvent<HTMLAnchorElement>) => {
    const ordered = orderedLines(lines);
    if (ordered.length === 0) {
      ev.preventDefault();
      toast('販売受注簿に入れる部材がありません（見積書に部材を入れてください）', 'error');
      return;
    }
    try {
      localStorage.setItem(HACCHU_IMPORT_KEY, JSON.stringify(hacchuImport(job, lines, job.order ?? emptyOrderEdits())));
    } catch {
      ev.preventDefault();
      toast('部材を販売受注簿へ渡せませんでした（この端末のブラウザに保存できません）', 'error');
      return;
    }
    toast(`販売受注簿を開きました（部材 ${ordered.length}点）。開いた画面で「受注簿に入れる」を押してください`);
  };
  return (
    <>
      <a href={hacchuUrl()} target="_blank" onClick={transfer} className={btnClass('white')}>
        📤 販売受注簿を作成
      </a>
      <Btn color="white" onClick={() => setUriageOpen(true)}>
        🧾 売上伝票を作成
      </Btn>
      {uriageOpen && <UriageDialog job={job} s={data.settings} setJob={setJob} onClose={() => setUriageOpen(false)} />}
    </>
  );
}
