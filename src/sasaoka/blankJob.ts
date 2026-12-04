// 何も入れていない様邸（作ってすぐ戻ったもの）。残さない・一覧に出さない
// （ユーザーの指示「何も入力していない場合は、保存しない」2026-12-04。一覧に「（お客様名なし）」の行が残っていた）。
// 担当は数えない：新規作成のときに、登録した担当・最後に選んだ担当が自動で入る（前は担当があると「入力した」と見て、戻っても消さなかった）。
// 平面図の図だけ入れた様邸は残す。特定福祉用具の案件（別の保存先）につながる様邸かどうかは、使う側で見る（tokuteiLink.ts）

import {hasShinseiInfo} from './estimateForms.ts';
import {hasMadori} from './madori/model.ts';
import {hasRiyuInfo} from './riyu.ts';
import type {Job} from './types.ts';

export const isBlankJob = (j: Job): boolean =>
  !j.customer.trim() && j.places.length === 0 && !j.address && !j.insuredNo && !j.date && !j.note && !hasShinseiInfo(j.shinsei) && !hasRiyuInfo(j.riyu) && !j.planPhoto && !hasMadori(j.madori);
