// 申請書：保険者ごとにいただいた Excel の原本（苅田町・行橋市・みやこ町・広域連合＝築上町など）に、見積書の内容を転記する（ユーザーの指示）。
// 転記するのは 被保険者氏名・住所・被保険者番号（10マス。空いたマスは0）・改修の内容・箇所及び規模（「①玄関　手すりの取り付け　L=600mm」。内訳明細書・平面図も同じ書き方）と、
// 申請書の画面で入れた フリガナ・生年月日・郵便番号・電話番号・住宅の所有者・理由書作成者・完了の日・改修費用（なければ見積書から）。着工予定日は書かない（空白）。
// 改修の内容は①②（写真番号）ごとに1行。性別・元号・要介護状態区分・改修状況は、選んだものを丸（楕円の図形）で囲む。
// 原本のほかのシート（事後申請書・承諾書・委任状・平面図・写真）・空欄・罫線・図形はそのまま残す（決めた欄の文字だけを書きかえる。足すのは丸・平面図の工事内容・写真）。
// 事後申請書など、転記した欄を参照する式は、Excel で開いたときに計算し直す（保存しておく答えも同じ値にしておく）。
// 書き込んだ申請書（Excel）から 氏名・住所・被保険者番号・改修の箇所・改修費用 を読むこともできる（readShinseiBook。一覧の「📥 取り込む」＝importDocs.ts）。

import {applicationBankCells} from './applicationBank.ts';
import type {BankAccount} from './types.ts';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {estimateTotals, isBlankRow} from './calc.ts';
import type {EstimateRates, EstimateSettings} from './calc.ts';
import {careAmounts} from './careLines.ts';
import {housingLimit} from './uriage.ts';
import {BASE_PLATE} from './cutLink.ts';
import {lengthParts, mmText} from './lengthText.ts';
import {circled, eraOf, formLines, INSURER_INFO, jobInsurer, KINDS, lineNote, MARK_INFO, MARK_KEYS, NO_MARKS, NO_SHINSEI, photoNumbers, reiwa, shinseiKindNames} from './estimateForms.ts';
import {COMPANY_NAME, OFFICES, ORIGINAL_OFFICE_TEXTS} from './company.ts';
import {insurerAreaName, insurerNoOf} from './insurerNumbers.ts';
import {DEMO} from './demo/flag.ts';
import {builderOffice, fixedApplicationOffice, shinseiOfficeName, withBuilder, withPrime} from './shinseiOffice.ts';
import {readyLengths} from './railSlots.ts';
import {clampOff, clampScale, normRot} from './photoEdit.ts';
import {BOARD_PTS, canFill, frontOrder, lineEnds, MARK_INSET, photoBounds, placeStamp, shapeBox, STAMP_HEX} from './photoMarks.ts';
import {isTexture, TEX_PX, TEX_TILE, texturePng} from './textures.ts';
import type {TextureId} from './textures.ts';
import {textEm} from './print/fit.ts';
import type {RiyuValues} from './riyu.ts';
import type {Insurer, Job, PhotoEdit, PhotoMark, Place, PlacePhotos, Settings, ShinseiInfo, ShinseiMarks} from './types.ts';
import {KK_CELLS} from './shinsei/kitakyushuCells.ts';
import {telWithHyphens} from './tel.ts';
import {customerFilePart, todayIso} from './util.ts';

/** 申請書の原本の、1つのシートで転記する欄（番地）。ないものは書かない */
export type ShinseiSheet = {
  sheet: string; // シートの名前
  name?: string; // 被保険者氏名
  nameFormat?: string; // 氏名の欄に入れる文字（{name} を氏名にする。平面図の表題「　山田　様　邸　平面図」）
  address?: string; // 住所
  insuredNo?: string[]; // 被保険者番号の10マス（左から）
  works?: string; // 改修の内容・箇所及び規模（折り返しの欄。1行に1箇所）
  kinds?: {places: string; works: string}[]; // 改修の種類（①手すりの取り付け〜⑥付帯工事）ごとの行の、箇所の欄と工事内容の欄（住宅改修内訳明細書）
  // 改修の種類（①手すりの取り付け〜⑤便器の取替）ごとに1つの欄（福岡市の「改修の内容」の5行）：その種類の改修の内容の行。⑥付帯工事の行は最初に書いた種類の欄に足す。
  // 何か書いたら、書かない種類の欄は「－」（福岡市の記載例と同じ）
  kindCells?: string[];
  kindCellsTopLeft?: boolean;
  insurerNo?: string[]; // 保険者番号の6マス（福岡市・広域連合。選んだ番号・保険証から読んだ番号、なければ住所から。insurerNumbers.ts）
  // 事業所番号の10マス（広域連合の承認申請書・支給申請書、行橋市の受領委任払の申請書）。申請書の営業所の介護保険の事業所番号（defaults.ts の OFFICES）。
  // 原本は行橋営業所の番号のままだった（ユーザーの指示「田川営業所の事業所番号に変えてください」2026-11-05）。一覧にない営業所なら空（ほかの営業所の番号を書かない）
  providerNo?: string[];
  // 受領委任契約番号のマス（広域連合の承認申請書・支給申請書の4マス）。申請書の営業所の番号（defaults.ts の OFFICES の juryoNo）を右に寄せて書く。
  // 分からない営業所は空（ユーザーの答え「今はわからないので空白にしてください」2026-11-05＝田川営業所。原本は行橋営業所の 2012 のままだった）
  juryoNo?: string[];
  // 受領委任払い取扱事業所登録番号のマス（久留米市。左の2マスは斜線）。設定の登録番号を右に寄せて書く（8けたなら右の8マス）。入っていなければ空のまま＝手で
  entrustRegNo?: string[];
  // 1マスに1字ずつ書くマス（久留米市の請求書の金額の11マス「百億〜円」・〒の7マス）：key の字を左から（right なら右に寄せて）。入らなければ書かない
  digits?: {cells: string[]; key: keyof ShinseiTexts; right?: boolean}[];
  // 書いてプレビューに出すときの決まり。ownerOther＝住宅の所有者が本人でないときだけ（福岡市の承諾書）。そうでなければ Excel に白紙のまま入る
  when?: 'ownerOther';
  // 改修の種類ごとの行の□（北九州市の事前届出書「□手すり取付」と、その行の「□玄関・屋外　□廊下・階段…」「□洗面脱衣室　□その他（　）」）：
  // その種類の箇所があれば種類の□を■に、箇所の□を■に（一覧にない箇所は「□その他」を■にして、other の欄に名前）。detail は付帯工事の具体的な工事内容
  // detailFormat：detail の欄の書き方（{text} に内容。久留米市の「　　（　　　）」の行は「　　（{text}）」）。
  // detailCounts：内容を改修場所と箇所の数で書く（「トイレ１箇所、洗面所２箇所」。久留米市の記入例と同じ）。ないときは改修の内容の行（寸法つき）
  // texts：その種類の箇所があるときだけ書く欄（大分市の改修の内容の行の「改修工事施工者」「着工予定年月日」「完成予定年月日」）。kind（□）のない行もある
  kindRows?: {kind?: string; places?: string[]; other?: string; detail?: string; detailFormat?: string; detailCounts?: boolean; texts?: TextCell[]}[];
  checks?: string[]; // いつも最初の□を■にする欄（北九州市の住宅の状況「□持家」）
  oneLine?: string[]; // 折り返さない欄（長い文字は縮めて1行に。氏名・フリガナなどのほかに。理由書の電話番号・日付）
  // 右の空いた欄へはみ出して書く1行の欄の、はみ出してよい右の端の列（委任状の委任者の住所は下線の端の G 列まで。それより長ければ小さくする）
  spillTo?: Record<string, string>;
  // 写真貼付用紙：原本の写真番号の欄（①・写真番号①・№①）を読み、その写真番号の改修場所を改修箇所の欄（place）に入れ、
  // その写真番号の箇所の写真を改修前・改修後の枠（番地の範囲。before・after）に貼る（同じ写真番号の用紙が2枚あれば、最初の用紙だけ）。
  // 苅田町の写真の用紙は、改修箇所・実施した工事種類が□の一覧（placeChecks・kindChecks。その写真番号の箇所の□を■に）と、撮影日の欄（dates）。
  // みやこ町の写真の用紙も撮影日の欄がある（原本は「撮影日」とだけ書いた欄なので、label のうしろに日付）。
  // みやこ町・広域連合の写真貼付用紙の改修の種別（①〜⑥の欄の範囲 kindCircles）は、その写真番号の箇所の改修の種類を楕円で囲む。
  // 行橋市の写真添付用紙の工事種類（kind）は、その写真番号の箇所の改修の種類の名前（「手すりの取り付け」）を書く
  // 福岡市の写真貼付台紙は1枚に写真番号が2つ（上と下）で、施工前と完了は別の用紙：同じシートを2つ書き（上の photo・下の photo）、改修前（before）だけ・改修後（after）だけにする。
  // 改修の場所は欄ごとに□の見出し（placeCells。その写真番号の箇所の□を■、一覧にない場所は「■その他（勝手口）」）。写真に書く内容はメモの欄（memo）に書く（写真の枠には書かない）。
  // range はプレビューで見せる範囲（なければシート全体）
  photoPlace?: {
    photo: string;
    place?: string;
    // 改修場所の欄の書き方（{place} に場所。久留米市の「工事箇所　：　玄関」は見出しと同じ欄に書く）。ないときは場所の名前だけ
    placeFormat?: string;
    kind?: string;
    before?: string;
    after?: string;
    placeChecks?: string;
    placeCells?: string[];
    memo?: string;
    kindChecks?: string;
    // 工事種別の□が欄ごと（飯塚市の写真添付用紙「□①手すりの取付」〜「□⑥その他①～⑤に付帯する工事」。改修の種類の順）：その写真番号の箇所の種類の□を■
    kindCells?: string[];
    kindCircles?: string[];
    dates?: {before: string; after: string; label?: string};
    // 同じ写真番号・同じ枠（改修前／改修後）の写真は最初の用紙だけに貼るが、組（group）がちがえば両方に貼る
    //（北九州市の内容報告書の「改修後のイメージ図」と、完了報告書の改修後の写真。広域連合の同じ番号の2枚めの用紙は貼らない）
    group?: string;
  };
  // 平面図：写真番号の順の工事内容（改修の内容と同じ行「玄関① 木製L字手すり L=600×850㎜」）を空いた所に書く（ユーザーの指示）。
  // cell＝折り返しの欄に書く（みやこ町の下の欄）、box＝その範囲にテキストボックスを置く（前の申請の平面図と同じ）。平面図そのものはユーザーが Excel で描く
  legend?: {cell?: string; box?: string};
  // 平面図の図（ユーザーがドロップ・貼り付けした平面図の画像）を貼る範囲：表題と工事内容のあいだの空いた所（ユーザーの指示「平面図に画像をドロップ・貼り付け」2026-10-25）
  plan?: string;
  marks?: MarkCell[]; // 丸で囲む欄（性別「男　　・　　女」など）
  texts?: TextCell[]; // 申請書の画面で入れた項目（フリガナ・生年月日・電話番号など）を書く欄と書き方
  riyu?: boolean; // 住宅改修が必要な理由書のシート：理由書だけの欄（ShinseiValues の riyu。riyu.ts の riyuCells）も書く
  pages?: string[]; // プレビューでページに分ける範囲（1枚のシートに2ページある理由書。なければシートで1枚）
  links?: {ref: string; field: string}[]; // プレビューで押すと一覧のその項目へ行く欄（上の欄のほかに。理由書だけの項目）
  // 書いたときだけ字を大きくする欄（委任状の保険給付額。cell の字を pt に、rows の行の高さ [行, pt] を変える）
  enlarge?: {cell: string; pt: number; rows: [number, number][]};
  // 見積書の明細を1行ずつ書く表（飯塚市の内訳書）：first 行から perPage 行×pages ページ。cols は欄の列。使わない行は隠す（1ページ分は残す）
  lines?: {first: number; perPage: number; pages: number; cols: Record<keyof SheetLine, string>};
  // 原本に行橋営業所の名前・所在地・電話・所長がそのまま書いてある欄（苅田町・行橋市の委任状、行橋市の受領委任払の事業者の欄、みやこ町の承認届出書）。
  // 申請書の営業所（設定）がちがえば、その字だけを書きかえる（ShinseiValues の office。前は ほかの営業所で作っても行橋営業所のままだった）
  office?: string[];
};

/**
 * 内訳書の1行（飯塚市の内訳書。見積書の明細と小計・諸経費・消費税・合計）：改修場所・改修の種類（様式の番号つき）・内容（（材）（手））・
 * 数量・単位・単価・金額、写真番号、介護保険対象の改修の種類・数量・単位・金額、備考（定価等）。数のない欄は ''
 */
export type SheetLine = {
  place: string;
  kind: string;
  text: string;
  qty: CellValue;
  unit: string;
  price: CellValue;
  amount: CellValue;
  photo: string;
  tkind: string;
  tqty: CellValue;
  tunit: string;
  tamount: CellValue;
  note: string;
};

/** 申請書の画面で入れた項目の文字（書き方の {名前} に入れる値） */
export type ShinseiTexts = Record<
  | 'kana'
  | 'zip'
  | 'phone'
  | 'owner'
  | 'relation'
  | 'reasonOffice'
  | 'reasonName'
  | 'era'
  | 'y'
  | 'm'
  | 'd'
  | 'start'
  | 'end'
  | 'cost'
  | 'address'
  | 'benefit'
  | 'name' // 被保険者氏名（福岡市の申請者の氏名の欄。被保険者の氏名の欄は ShinseiSheet.name）
  // 福岡市：住所の区（「中央」）と区のうしろ、着工日・完成日の令和の年・月・日、改修施工者（受任者）＝設定の会社・営業所
  | 'ward'
  | 'street'
  | 'startY'
  | 'startM'
  | 'startD'
  | 'endY'
  | 'endM'
  | 'endD'
  | 'builder'
  | 'builderZip'
  | 'builderAddress'
  | 'builderTel'
  | 'staffContactTel'
  | 'builderRep'
  // 北九州市：郵便番号・電話番号は様式の「－」の前と後ろに分けて書く（3つ・2つ）。施工業者の担当者名、写真の報告書の被保険者番号（1つの欄）、
  // 支給予定金額・申請金額（保険給付額。委任状の benefit とちがって数字だけ）
  | 'zipA'
  | 'zipB'
  | 'telA'
  | 'telB'
  | 'telC'
  | 'telHead'
  | 'telTail'
  | 'builderZipAddress'
  | 'builderTelA'
  | 'builderTelB'
  | 'builderTelC'
  | 'manager'
  | 'bizNo' // 施工業者の事業者番号（北九州市の支給申請書の上の「事業者番号」の欄。1つの欄に10けた）
  | 'insured'
  | 'benefitYen'
  // 久留米市：年齢（生年月日のうしろの「（86歳）」。申請書を作る日の年齢）、住所の市の名前のうしろ（原本に「久留米市」と印刷してある欄）、
  // 負担割合の□（1割・2割・3割のどれか1つが「■」）、理由書作成者の「同左：□」（介護支援専門員等と同じ人なので ■）
  | 'age'
  | 'cityRest'
  | 'burden1'
  | 'burden2'
  | 'burden3'
  | 'sameLeft'
  // 飯塚市の請求書：Ａ 支給対象額（10割分。限度額まで）・Ｃ 本人負担分（Ａ－Ｂ）。Ｂ 保険給付分は benefitYen
  | 'coveredYen'
  | 'shareYen'
  // 大分市：要支援・要介護の（　）に書く数字（全角）、認定有効期間（申請書は「令和7年4月1日　～　令和9年3月31日」、理由書は「R7・4・1～R9・3・31」）、
  // 改修費用見積額のうちの介護保険対象分・対象外分、居宅介護支援事業所の担当者の連絡先（理由書のタブの作成者の連絡先）
  | 'careS'
  | 'careK'
  | 'careTerm'
  | 'careTermR'
  | 'targetYen'
  | 'excludedYen'
  | 'reasonTel'
  // 大分市の改修の内容の行の改修工事施工者（せまい欄なので「株式会社」は「㈱」、営業所は次の行）
  | 'builderShort'
  // 久留米市の委任状（提出用）の「来庁する人の氏名」＝様邸の担当、請求書の金額のマス（「￥」と数字。頭に￥＝様式の「金額の頭部には￥をお書きください」）・
  // 請求する者（施工業者）の〒のマス（7けた）
  | 'staff'
  | 'claimYen'
  | 'placeLines' // 改修場所の名前（1行に1つ。久留米市の承諾書２の「箇所・部位」）
  | 'builderZipDigits'
  // 行橋市の請求書（事業所が請求する）：個人負担額（改修費用−保険給付額）・総合計（改修費用）。公費負担額は保険給付額（benefitYen）
  | 'selfYen'
  | 'totalYen',
  string
>;

/**
 * 申請書の画面で入れた項目を書く欄：format の {名前}（ShinseiTexts）に値を入れて書く（「本人との関係（{relation}）」）。
 * format の値がどれも空なら原本の文字のまま。as：number＝数で書く（改修費用。表示形式のある欄）、date＝Excel の日付で書く
 */
export type TextCell = {cell: string; format: string; as?: 'number' | 'date'};
const T = (cell: string, format: string, as?: TextCell['as']): TextCell => (as ? {cell, format, as} : {cell, format});

/**
 * 丸で囲む欄：key の値（MARK_INFO の options）を、cell の文字の中から探して囲む。
 * needles は options と同じ順の、原本の書き方（「要支援１」）。前の値のうしろから順に探す
 */
export type MarkCell = {key: keyof ShinseiMarks; cell: string; needles: string[]} | {fixed: number; cell: string; needles: string[]};
/** いつも同じものを丸で囲む欄（福岡市の被保険者の状況「在宅」・受領委任払「１．利用する」）：needles の fixed 番目 */
const FIXED = (cell: string, needles: string[], fixed = 0): MarkCell => ({fixed, cell, needles});

/** 申請書の原本の、転記する欄。最初のシートで、どの保険者の申請書かを見分ける */
export type ShinseiMap = {
  title: string; // ファイル名に使う（苅田町申請書）
  sheets: ShinseiSheet[];
};

/** 列の番号（A＝1） */
export const colNum = (letters: string) => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
export const colName = (n: number): string => (n <= 0 ? '' : colName(Math.floor((n - 1) / 26)) + String.fromCharCode(65 + ((n - 1) % 26)));
/** 横に並んだマス（start から n 個） */
const boxes = (start: string, n: number, row: number) => Array.from({length: n}, (_, i) => `${colName(colNum(start) + i)}${row}`);
/**
 * 久留米市の改修の内容の5つの種類（□手すりの取り付け〜□洋式便所等への便器の取替）：種類の行（J列）の□を■に、すぐ下の「（　）」の行に
 * 改修場所と箇所の数（市の記入例「（トイレ１箇所、洗面所２箇所）」）。first は「□ 手すりの取り付け」の行（事前承認申請書 13・支給申請書 16）
 */
/**
 * 久留米市の委任状（受領委任払用）・請求書・承諾書２（賃貸以外用）・委任状（提出用）の欄の番地。
 * 委任状（受領委任払用）・請求書は、市の Word の様式（第6号様式・第7号様式）を PDF にして同じ形のシートにしたもの（2026-12-14。ユーザーの指示
 * 「原本に近い形にしてください」。前は特定福祉用具の久留米市の原本を写して字を直したシートだった）。承諾書２（賃貸以外用）も同じ日にいただいた Word から。
 * 作り方はスキルの scripts/make_kurume_jutaku.py の終わりの注記
 */
const KURUME_PROXY = {sellerAddress: 'AA6', telA: 'AH10', telB: 'AM10', telC: 'AP10', seller: 'AA17', benefit: 'L38', address: 'AF49'} as const;
const KURUME_CLAIM = {
  amount: ['R8', 'Z8', 'AH8', 'AQ8', 'BA8', 'BL8', 'BT8', 'BZ8', 'CH8', 'CO8', 'CW8'], // 百億〜円の11マス
  zip: ['AD19', 'AF19', 'AL19', 'AV19', 'BC19', 'BG19', 'BM19'], // 〒の3マス・4マス
  sellerAddress: 'Z24',
  seller: 'Z30',
  telA: 'X34',
  telB: 'AJ34',
  telC: 'AX34',
  name: 'AO43',
};
// 住宅改修承諾書２（賃貸以外用）：被保険者の氏名・住宅の所在地・住宅改修の概要（箇所・部位／内容）。住宅所有者の住所・氏名・日付は所有者が書く
const KURUME_SHODAKU2 = {name: 'W14', address: 'S26', places: 'M32', works: 'S32'} as const;
const KURUME_TEISYUTU = {visitor: 'N6', office: 'N11', sellerAddress: 'N16', sellerTel: 'N20', address: 'K39', jizen: 'L29', shikyu: 'L31'} as const;
/**
 * 久留米市の完成後の状態を確認できる書類（工事箇所ごとに1枚。写真番号①〜⑧は M6＝原本にない欄で、原本を作るときに工事箇所の行の右に足した）：
 * フリガナ（D4）・被保険者氏名（C5）・被保険者番号（F4〜O4）・工事箇所（C6。見出しの「工事箇所　：」のうしろに場所）・工事の種類の□（B8）・
 * 工事前の写真（C10:N10）・工事後（C12:N12）。写真は撮影日の入った写真（様式の注意）なので撮影日の欄はない
 */
const KURUME_PHOTO_SHEETS: ShinseiSheet[] = [...'①②③④⑤⑥⑦⑧'].map((n) => ({
  sheet: `完成後の状態を確認できる書類${n}`,
  name: 'C5',
  insuredNo: boxes('F', 10, 4),
  texts: [T('D4', '{kana}')],
  photoPlace: {photo: 'M6', place: 'C6', placeFormat: '工事箇所　：　{place}', kindChecks: 'B8', before: 'C10:N10', after: 'C12:N12'},
}));
const KURUME_KIND_ROWS = (first: number) =>
  [0, 1, 2, 3, 4].map((i) => ({kind: `J${first + 2 * i}`, detail: `J${first + 2 * i + 1}`, detailFormat: '　　（{text}）', detailCounts: true}));

/** 改修場所と箇所の数（「トイレ１箇所、洗面所２箇所」。出てきた順。数は全角） */
export function placeCounts(names: string[]): string {
  const counts = new Map<string, number>();
  for (const n of names) if (n.trim()) counts.set(n.trim(), (counts.get(n.trim()) ?? 0) + 1);
  const zen = (n: number) => String(n).replace(/[0-9]/g, (d) => String.fromCharCode(d.charCodeAt(0) + 0xfee0));
  return [...counts].map(([name, n]) => `${name}${zen(n)}箇所`).join('、');
}

/** 年齢（申請書を作る日。生年月日の元号・年・月・日から。分からなければ空） */
export function ageOn(era: string, y: string, m: string, d: string, today: string): string {
  const base = ({明治: 1867, 大正: 1911, 昭和: 1925, 平成: 1988} as Record<string, number>)[era];
  // 「元」年（昭和元年・平成元年）は1年（前は数として読めず、年齢を書かなかった）
  const [by, bm, bd] = [y, m, d].map((v) => ((n) => (n === '元' ? 1 : Number(n)))(v.normalize('NFKC').trim()));
  const t = /^(\d{4})-(\d{2})-(\d{2})/.exec(today);
  if (!base || !(by > 0) || !(bm >= 1 && bm <= 12) || !(bd >= 1 && bd <= 31) || !t) return '';
  const year = base + by;
  const age = Number(t[1]) - year - (Number(t[2]) * 100 + Number(t[3]) < bm * 100 + bd ? 1 : 0);
  return age > 0 && age < 130 ? String(age) : '';
}

/** 住所の、保険者の市の名前のうしろ（原本に「久留米市」と印刷してある欄に書く）。市の名前で始まらない住所はそのまま */
export function cityRest(address: string, insurer: Insurer | ''): string {
  const a = address.trim().replace(/^(?:福岡県|大分県)\s*/, '');
  const city = insurer ? INSURER_INFO[insurer].name : '';
  return city && a.startsWith(city) ? a.slice(city.length).trim() : a;
}

/** 2列ずつ結合したマス（久留米市の被保険者番号の10マス：AN・AP・AR…） */
const boxes2 = (start: string, n: number, row: number) => Array.from({length: n}, (_, i) => `${colName(colNum(start) + 2 * i)}${row}`);
/** 丸数字（①〜⑳）→ 番号 */
const circledNum = (ch: string) => ch.charCodeAt(0) - 0x2460 + 1;

/** 広域連合の写真貼付用紙（10枚。被保険者氏名と番号の欄がある） */
const KOUIKI_PHOTO_SHEETS = ['写真貼付用紙', ...[6, 2, 7, 3, 8, 4, 9, 5, 10].map((n) => `写真貼付用紙 (${n})`)];
/** 住宅改修内訳明細書（様式第2号別紙）の改修の種類の行（①14行目〜⑥24行目）：箇所はその下の行の D、工事内容は K（2行分） */
const KIND_ROWS = [14, 16, 18, 20, 22, 24].map((r) => ({places: `D${r + 1}`, works: `K${r}`}));
/**
 * 写真貼付用紙（みやこ町・広域連合）：被保険者氏名（B4）・被保険者番号（D4〜M4）・写真番号（R4）・改修箇所（B5）・改修前の写真（A9:S31）・改修後（A34:S58）。
 * 改修の種別（①手すり D5:E6・②段差解消 F5:G6 …⑥付帯工事 N5:O6）は、その写真番号の箇所の改修の種類を楕円で囲む（`drawKindCircle`）
 */
const PHOTO_SHEET = {
  name: 'B4',
  insuredNo: boxes('D', 10, 4),
  photoPlace: {photo: 'R4', place: 'B5', before: 'A9:S31', after: 'A34:S58', kindCircles: ['D5:E6', 'F5:G6', 'H5:I6', 'J5:K6', 'L5:M6', 'N5:O6']},
  // 施工業者名（P6:S6）は「太陽シルバーサービス㈱」と営業所の2行（ユーザーの指示「綺麗に2行にする。例 太陽シルバーサービス（株）／行橋営業所」2026-11-05。
  // 広域連合の原本は「太陽シルバーサービス株式会社　行橋営業所」の1行で、欄の幅で3行に切れていた。営業所は申請書の営業所（田川市・田川郡は田川営業所）
  texts: [T('P6', '{builderShort}')],
  // 2行のどちらも欄の幅で折れない大きさにする（前は「太陽シルバーサービ／ス㈱」と1行目が折れて3行になった）
  oneLine: ['P6'],
};
/** みやこ町の写真貼付用紙：広域連合と同じ欄のほか、撮影日（改修前 D7・改修後 D32。原本は「撮影日」とだけ書いた欄。広域連合の用紙には撮影日の欄がない） */
const MIYAKO_PHOTO = {...PHOTO_SHEET, photoPlace: {...PHOTO_SHEET.photoPlace, dates: {before: 'D7', after: 'D32', label: '撮影日　'}}};
/**
 * 苅田町の写真の用紙（「1 」「1  (3)」…。写真番号①〜⑨は G42 の「写真番号①」）：改修前の写真（A7:H22）・改修後（A24:H40）。
 * 改修箇所（B2）・実施した工事種類（B4）は□の一覧なので、その写真番号の箇所・改修の種類の□を■にする（ユーザーの指示「□の部分は、選択した項目と連動する」、2026-10-21）。
 * 撮影日は改修前の D6・改修後の D23（ユーザーの指示「撮影日をいれれるようにする」）
 */
const KANDA_PHOTO_SHEETS = ['1 ', '1  (3)', '1  (2)', ...[4, 5, 6, 7, 8, 9].map((n) => `1  (${n})`)];
const KANDA_PHOTO = {photoPlace: {photo: 'G42', before: 'A7:H22', after: 'A24:H40', placeChecks: 'B2', kindChecks: 'B4', dates: {before: 'D6', after: 'D23'}}};
/**
 * 行橋市の写真添付用紙（№①〜⑧は M2）：改修場所（E4。「改 修 場 所 ：」のうしろ）・工事種類（M4。「工 事 種 類 ：」のうしろ）・改修前の写真（B7:O28）・改修後（B30:O51）。
 * 工事種類は、原本の1枚目にだけ「手すり取り付け」と書いてあって②〜⑧は空いていたので、原本の字は消して、その写真番号の箇所の改修の種類を書く
 */
const YUKUHASHI_PHOTO_SHEETS = ['住改・写真 ①', '住改・写真②', '住改・写真③', '住改・写真④', '住改・写真④ (3)', '住改・写真④ (4)', '住改・写真④ (5)', '住改・写真④ (2)'];
const YUKUHASHI_PHOTO = {photoPlace: {photo: 'M2', place: 'E4', kind: 'M4', before: 'B7:O28', after: 'B30:O51'}};
/** 福岡市の様式第21号・第22号の2の「改修の内容」（手すりの取付け〜洋式便器等への取替えの5行。改修の種類の①〜⑤の順） */
const FUKUOKA_KIND_CELLS = ['G11', 'G12', 'G13', 'G14', 'G15'];
/**
 * 飯塚市の写真添付用紙（写真番号①〜⑤。J6）：事前申請用（改修前だけ）と支給申請用（改修前・改修後）。改修場所の□（E1〜S1・E2・G2、最後は「□その他（」）、
 * 工事種別の□（①〜⑥）、撮影日（J5・J13。原本の年・月・日の欄を1つにした）、写真の枠（見出しの「（事前申請用）改修前 写真添付用紙」の下）。
 * 改修前の写真は事前申請用と支給申請用の両方に貼る（組 group がちがう）
 */
const IIZUKA_PHOTO_SHEETS: ShinseiSheet[] = (['事前', '支給'] as const).flatMap((kind) =>
  ['①', '②', '③', '④', '⑤'].map((n): ShinseiSheet => ({
    sheet: `${kind}写真${n}`,
    photoPlace: {
      photo: 'J6',
      placeCells: ['E1', 'G1', 'I1', 'K1', 'M1', 'O1', 'Q1', 'S1', 'E2', 'G2', 'K2'],
      kindCells: ['E3', 'I3', 'M3', 'E4', 'J4', 'O4'],
      ...(kind === '事前' ? {before: 'A9:T14', dates: {before: 'J5', after: ''}, group: 'jizen'} : {before: 'A9:T12', after: 'A16:T21', dates: {before: 'J5', after: 'J13'}}),
    },
  })),
);
/**
 * 福岡市の写真貼付台紙（施工前・施工後を5枚ずつ。1枚に写真番号が2つ：上 ①・下 ②、2枚目は ③・④ …）。被保険者氏名 D3・番号 H3〜Q3、
 * 改修の場所（□の見出しの欄）・写真番号（B9・B26）・メモ（B12・B29。写真に書く内容）・写真の枠（D8:Q21・D25:Q38）
 */
const FUKUOKA_PHOTO_SHEETS: ShinseiSheet[] = (['事前', '完了'] as const).flatMap((kind) =>
  [1, 2, 3, 4, 5].flatMap((n): ShinseiSheet[] => {
    const sheet = `写真貼付台紙（${kind}）${n > 1 ? ` (${n})` : ''}`;
    const slot = kind === '事前' ? 'before' : 'after';
    const half = (top: number, photo: string, frame: string, memo: string): ShinseiSheet['photoPlace'] => ({
      photo,
      placeCells: [`D${top}`, `G${top}`, `J${top}`, `N${top}`, `D${top + 1}`, `F${top + 1}`],
      ...(slot === 'before' ? {before: frame, memo} : {after: frame}),
    });
    return [
      {sheet, name: 'D3', insuredNo: boxes('H', 10, 3), photoPlace: half(6, 'B9', 'D8:Q21', 'B12')},
      {sheet, photoPlace: half(23, 'B26', 'D25:Q38', 'B29')},
    ];
  }),
);
/**
 * 北九州市の事前届出書（1枚目＝提出用・2枚目＝通知用。同じ欄を両方に書く）。欄の番地は原本と一緒に作った kitakyushuCells.ts。
 * 郵便番号・電話番号は様式の「－」の前と後ろに分けて書く。着工予定日・届出日・前回までの給付実績は書かない。
 * 事業者番号の10マスは施工業者の営業所の介護保険の事業所番号（ユーザーの指示「事業者番号もわかっていると思うので入力」2026-11-11）
 */
function kitakyushuTodoke(sheet: string, c: (typeof KK_CELLS)['todoke'] | (typeof KK_CELLS)['notice']): ShinseiSheet {
  return {
    sheet,
    name: c.name,
    address: c.address,
    insuredNo: [c.no0, c.no1, c.no2, c.no3, c.no4, c.no5, c.no6, c.no7, c.no8, c.no9],
    providerNo: [c.biz0, c.biz1, c.biz2, c.biz3, c.biz4, c.biz5, c.biz6, c.biz7, c.biz8, c.biz9], // 施工予定業者の事業者番号
    checks: [c.mochiie],
    // 手すり取付・段差の解消・床材等の変更・引き戸等への扉の取替えは箇所の□の行あり。洋式便器等への取替えは種類の□だけ。付帯工事は具体的な工事内容
    kindRows: c.kinds.map((kind, i) => ({
      kind,
      ...(i < 4 ? {places: [c.places[i], c.places2[i]], other: [c.other0, c.other1, c.other2, c.other3][i]} : {}),
      ...(i === 5 ? {detail: c.detail} : {}),
    })),
    texts: [
      T(c.zipA, '{zipA}'),
      T(c.zipB, '{zipB}'),
      T(c.telA, '{telA}'),
      T(c.telB, '{telB}'),
      T(c.telC, '{telC}'),
      T(c.owner, '{owner}'),
      T(c.relation, '{relation}'),
      T(c.builder, '{builder}'),
      T(c.builderRep, '{builderRep}'),
      // 所在地は「〒802-0001　福岡県北九州市…」の1行（郵便番号と住所を同じ大きさで。原本の小さな「〒」「-」は外した。make_kitakyushu_jutaku.py）
      T(c.builderAddress, '{builderZipAddress}'),
      T(c.manager, '{manager}'),
      T(c.builderTelA, '{builderTelA}'),
      T(c.builderTelB, '{builderTelB}'),
      T(c.builderTelC, '{builderTelC}'),
      T(c.cost, '{cost}'),
      T(c.benefit, '{benefitYen}'),
    ],
  };
}
const KK_SHIKYU = KK_CELLS.shikyu;
/**
 * 北九州市の写真の報告書：内容報告書（写真）は1枚に写真番号1つ（改修前の写真・改修場所・改修の内容・改修後のイメージ図）を10枚、
 * 完了報告書（写真）は1枚に写真番号2つ（改修後の写真・改修場所）を5枚。写真番号は原本の「Ｎｏ．」の欄（①〜⑩）。
 * 改修後のイメージ図の欄には改修後の写真（書き込みつき）を入れる：北九州市は改修前と同じ写真を改修後にも入れ、線を書き込んでイメージ図にする
 * （ユーザーの指示「北九州では、改修前と改修後には、同じ写真を入れ、改修後の写真に線を書き込むため…」2026-10-29。photoPair.ts）
 */
/** 内容報告書（写真）の「改修後のイメージ図」の枠（原本の結合セル H14:AE14。左の見出しは A14「改修後のイメージ図」） */
export const KK_NAIYO_IMAGE = 'H14:AE14';
const KITAKYUSHU_PHOTO_SHEETS: ShinseiSheet[] = [
  ...Array.from({length: 10}, (_, k): ShinseiSheet => {
    const c = KK_CELLS.naiyo;
    return {sheet: `内容報告書（写真）${k ? ` (${k + 1})` : ''}`, name: c.name, texts: [T(c.insured, '{insured}')], photoPlace: {photo: c.photo0, place: c.place0, before: c.frame0, after: KK_NAIYO_IMAGE, memo: c.memo0, group: 'naiyo'}};
  }),
  ...Array.from({length: 5}, (_, k): ShinseiSheet[] => {
    const c = KK_CELLS.kanryo;
    const sheet = `完了報告書（写真）${k ? ` (${k + 1})` : ''}`;
    return [
      {sheet, name: c.name, texts: [T(c.insured, '{insured}')], photoPlace: {photo: c.photo0, place: c.place0, after: c.frame0}},
      {sheet, photoPlace: {photo: c.photo1, place: c.place1, after: c.frame1}},
    ];
  }).flat(),
];

/** 福岡市の区（この順に保険者番号の 4013 のうしろの番号：東区＝1 … 早良区＝7） */
const FUKUOKA_WARDS = ['東', '博多', '中央', '南', '西', '城南', '早良'];

/** 住所の福岡市の区（「中央」）と、区のうしろ（「天神1丁目2-3」）。福岡市の区でなければ null */
export function fukuokaWard(address: string): {ward: string; street: string} | null {
  const m = new RegExp(`^(?:福岡県)?[\\s　]*(?:福岡市)?[\\s　]*(${FUKUOKA_WARDS.join('|')})[\\s　]*区[\\s　]*(.*)$`).exec(address.trim());
  return m ? {ward: m[1], street: m[2]} : null;
}

/**
 * 介護保険の保険者番号の6けため（検証番号）：右のけたから 2・1・2… を掛け、2けたになったら十の位と一の位を足して合計し、10 から合計の一の位を引く（一の位が 0 なら 0）。
 * 広域連合の 406470・福岡市の様式の記載例（中央区）の 401331 と合う（特定福祉用具のアプリと同じ計算）
 */
export function insurerCheckDigit(five: string): number {
  let sum = 0;
  [...five].reverse().forEach((d, i) => {
    const n = Number(d) * (i % 2 === 0 ? 2 : 1);
    sum += Math.floor(n / 10) + (n % 10);
  });
  return (10 - (sum % 10)) % 10;
}

/** 福岡市の保険者番号（区ごと：4013＋区の番号＋検証番号）。区が分からなければ空 */
export function fukuokaInsurerNo(address: string): string {
  const w = fukuokaWard(address);
  if (!w) return '';
  const five = `4013${FUKUOKA_WARDS.indexOf(w.ward) + 1}`;
  return `${five}${insurerCheckDigit(five)}`;
}

// 丸で囲む欄（原本の書き方）
const GENDER = (cell: string): MarkCell => ({key: 'gender', cell, needles: ['男', '女']});
const ERA = (cell: string): MarkCell => ({key: 'era', cell, needles: ['明', '大', '昭']});
const RENOVATED = (cell: string): MarkCell => ({key: 'renovated', cell, needles: ['有', '無']});
/** 要介護状態区分。行橋市は「要支援　１・２」と書いてあるので、要支援は数字だけを囲む */
const CARE = (cell: string, support = ['要支援１', '要支援２']): MarkCell => ({key: 'care', cell, needles: [...support, '要介護１', '要介護２', '要介護３', '要介護４', '要介護５']});

/** 委任状の保険給付額の字の大きさ（特定福祉用具の委任状と同じ 18pt。原本は 11pt） */
const PROXY_AMOUNT_PT = 18;
/** 18pt の字は原本の行（18.75pt）に入らないので、保険給付額の行（23行）を高くし、すぐ下の空いた行（24行）を同じだけ低くする（特定福祉用具と同じ） */
const PROXY_AMOUNT_ROWS: [number, number][] = [
  [23, 24],
  [24, 13.5],
];
/** 原本の 11pt で、保険給付額の欄の左から「円」の右の端まで（全角の文字の数） */
const PROXY_AMOUNT_EM = 28;

/**
 * 委任状（苅田町・行橋市）：特定福祉用具の申請書と同じ委任状のシート（ユーザーの指示「住宅改修の申請書の中にも、特定福祉用具と全く同じ委任状をいれて、
 * 住所のみ連動するようにする。（とりあえず苅田町・行橋市）」2026-10-27。原本の委任状のシートを、特定福祉用具の原本の委任状のシートに入れかえた）。
 * 書くのは委任者の住所（原本は「委任者　住　所＋すき間」の1つの欄なので、すき間のかわりに住所）と保険給付額。氏名は自筆・日付は書かない。
 * 保険給付額（B23。原本は「すき間＋円」）は、負担割合を選んでいれば 介護保険の対象（20万円まで）−負担割合の分（ユーザーの指示「住宅改修の委任状の保険給付額の部分が
 * 連動されていない」2026-10-28。careLines.ts の careAmounts。見積書の内訳と同じ計算）。特定福祉用具の委任状と同じく 18pt で、円の右の端は原本の位置
 */
/** 大分市の申請書の改修の内容の6行（手すりの取付け〜付帯して必要となる住宅改修。2行ずつ） */
const OITA_KIND_ROWS = [17, 19, 21, 23, 25, 27];
/** 大分市の理由書（表）の、理由書のタブの項目へ行く欄（理由書のタブの一覧の項目。申請書のタブには入れる所がない） */
const OITA_RIYU_LINKS: {ref: string; field: string}[] = [
  {ref: 'L4', field: 'checkDate'},
  {ref: 'W4', field: 'madeDate'},
  {ref: 'U8', field: 'tel'},
  {ref: 'L10', field: 'qualification'},
  {ref: 'R10', field: 'qualification'},
  {ref: 'S10', field: 'qualification'},
  ...['J19', 'P19', 'V19'].map((ref) => ({ref, field: 'housing'})),
  ...[26, 27, 28, 29, 30].flatMap((r) => ['H', 'I', 'R', 'S', 'AB', 'AC'].map((c) => ({ref: `${c}${r}`, field: 'equipment'}))),
  {ref: 'T30', field: 'equipment'},
  ...[32, 33, 34, 35].map((r) => ({ref: `B${r}`, field: 'body'})),
  ...[37, 38, 39, 40].map((r) => ({ref: `B${r}`, field: 'careState'})),
  ...[42, 43, 44, 45, 46, 47].map((r) => ({ref: `B${r}`, field: 'wish'})),
];

const PROXY: ShinseiSheet = {
  sheet: '委任状',
  texts: [T('A32', '　　　　委任者　住　所　　{address}'), T('B23', '{benefit}円')],
  // 委任者の住所は下線（C32:G32）の右の端まで。前は長い住所が下線を越えて表の右の線まで伸びた（ユーザーの指示「委任状の…はみ出し」2026-11-02）
  spillTo: {A32: 'G'},
  enlarge: {cell: 'B23', pt: PROXY_AMOUNT_PT, rows: PROXY_AMOUNT_ROWS},
  office: ['C10', 'C12', 'C14'], // 受任者（所在地・電話番号・名称と所長）
};

/**
 * 保険者ごとの申請書の原本と、転記する欄（原本を見て決めた）。
 * 苅田町：「事前申請書」のシート。事後申請書は事前申請書を参照する式なので、同じ内容になる（丸は事後申請書にもつける）
 * 行橋市：「住改・受領委任払」のシート
 * 丸：苅田町・行橋市は 元号（明・大・昭）・性別・要介護状態区分。みやこ町・広域連合は 性別・現在までの改修状況（承認と支給の申請書の両方）
 * みやこ町：承認届出書の氏名・住所・番号（支給申請書・内訳明細書の氏名・番号・住所は承認届出書を参照する式。支給申請書の氏名だけは式でないので書く）。
 *   改修の内容は「様式第２号別紙参照」なので、住宅改修内訳明細書の改修の種類の行に 箇所（玄関・トイレ）と工事内容を書く。平面図の表題・写真（1）〜（4）も
 * 広域連合（築上町など。福岡県介護保険広域連合の住宅改修申請関係様式集）：承認申請書（様式第2号）・支給申請書（受領委任払用・様式第7号）の
 *   氏名・住所・番号。改修の内容は「別紙参照」なので、住宅改修内訳明細書（様式第2号別紙）の改修の種類の行に 箇所（玄関・トイレ）と工事内容を書く。
 *   平面図の表題と写真貼付用紙（10枚）の氏名・番号・改修箇所も入れる。償還払い用・取下げ・承諾書・理由書（介護支援専門員が書く）は書かない
 */
export const SHINSEI: Partial<Record<Insurer, ShinseiMap>> = {
  kanda: {
    title: '苅田町申請書',
    sheets: [
      {
        sheet: '事前申請書',
        name: 'J7',
        address: 'J11',
        insuredNo: boxes('X', 10, 6),
        works: 'J14',
        marks: [ERA('J9'), GENDER('W9'), CARE('J12')],
        texts: [
          T('J6', '{kana}'),
          T('J9', '明　・　大　・　昭　{y}年{m}月{d}日生'),
          T('J10', '〒{zip}'),
          T('AB11', '{phone}'),
          T('J13', '{owner}'),
          T('W13', '本人との関係（{relation}）'),
          T('Y16', '{end}'), // 着工予定日（Y15）は書かない（ユーザーの指示「申請書の着工予定日は空白にする」）
          T('J17', '{cost}円'),
        ],
      },
      {sheet: '事後申請書', marks: [ERA('I9'), GENDER('V9'), CARE('I12')]},
      PROXY,
      // 平面図の表題は「（氏名）　様邸　平面図」（氏名は C2:AB6、「様邸　平面図」は原本の AC2）。工事内容は下の空いた所にテキストボックスで。
      // 平面図の図は表題の線（6行目の下）と工事内容（54行目から）のあいだに、1行ずつあけて
      {sheet: '平面図  (2)', name: 'C2', nameFormat: '{name}', legend: {box: 'C54:AQ68'}, plan: 'C8:AQ52'},
      ...KANDA_PHOTO_SHEETS.map((sheet) => ({sheet, ...KANDA_PHOTO})),
    ],
  },
  yukuhashi: {
    title: '行橋市申請書',
    sheets: [
      {
        sheet: '住改・受領委任払',
        name: 'F5',
        address: 'F11',
        insuredNo: boxes('Z', 10, 7),
        providerNo: boxes('Z', 10, 4),
        works: 'F14',
        marks: [ERA('F9'), GENDER('Y9'), CARE('F12', ['１', '２'])],
        texts: [
          T('F4', '{kana}'),
          T('F9', '明・大・昭　{y}年{m}月{d}日生'),
          T('G10', '{zip}'), // 「〒」は原本の F10
          T('Y10', '{phone}'),
          T('F13', '{owner}'),
          T('V13', '本人との関係（{relation}）'),
          T('AB18', '{end}'), // 着工予定日（AB16）は書かない（ユーザーの指示）
          T('F20', '{cost}', 'number'),
        ],
        office: ['AB14', 'H28', 'H29', 'H30'], // 事業者の名称・受任者の所在地・名称と所長・電話
      },
      PROXY,
      // 請求書（事業所が請求するもの。2026-11-12 にいただいた市の Excel の「請求書  (委任)」。スキルの scripts/make_added_forms.py で足した）：
      // 事業所名・住所・代表者名（所長）・担当（様邸の担当）、請求内容（介護保険住宅改修費と被保険者氏名）、公費負担額＝保険給付額・個人負担額・総合計。日付は手で
      {
        sheet: '請求書',
        texts: [T('T8', '{builder}'), T('T9', '{builderAddress}'), T('T10', '{builderRep}'), T('T11', '{staff}'), T('I21', '介護保険住宅改修費（{name}　様）'),
          T('I23', '{benefitYen}'), T('I25', '{selfYen}'), T('I27', '{totalYen}')],
      },
      {sheet: '平面図  (2)', name: 'C2', nameFormat: '{name}', legend: {box: 'C54:AQ68'}, plan: 'C8:AQ52'},
      ...YUKUHASHI_PHOTO_SHEETS.map((sheet) => ({sheet, ...YUKUHASHI_PHOTO})),
    ],
  },
  miyako: {
    title: 'みやこ町申請書',
    sheets: [
      {
        sheet: '住宅改修承認届出書',
        name: 'I5',
        address: 'I9',
        insuredNo: boxes('W', 10, 4),
        marks: [GENDER('AA7'), RENOVATED('X23')],
        texts: [
          T('I4', '{kana}'),
          T('I7', '{era}　{y}年{m}月{d}日生'), // 原本は「昭和」と書いてある
          T('I8', '〒{zip}'),
          T('Z9', '{phone}'),
          T('I10', '{owner}　　　　本人との関係（{relation}）'),
          T('N11', '{reasonOffice}'),
          T('N12', '{reasonName}'),
          T('I23', '{cost}', 'number'),
        ],
        // 施工業者の名称・所在地・電話と、申請者の電話（支給申請書・内訳明細書の施工業者はこの欄を参照する式）
        office: ['N17', 'N18', 'N19', 'N35'],
      },
      // フリガナ・生年月日・住所・住宅の所有者・改修費用は承認届出書を参照する式。電話番号と着工日・完成日（日付の欄）は書く
      {sheet: '住宅改修費支給申請書(受領委任払用)', name: 'J6', marks: [GENDER('AB8'), RENOVATED('X18')], texts: [T('AA10', '{phone}'), T('J16', '{start}', 'date'), T('X16', '{end}', 'date')]},
      {sheet: '住宅改修内訳明細書', kinds: KIND_ROWS},
      // 委任状（様式第6号（第9条関係）。福祉用具購入費及び住宅改修費に係る受領委任払い用。2026-11-12 にいただいた Word の様式を
      // スキルの scripts/make_added_forms.py でシートにして足した）：受任者（事業所）の所在地・電話番号・事業所名称及び代表者氏名、保険給付額、
      // 委任者の住所。日付・委任者の氏名は自署（ほかの保険者の委任状と同じ）。
      // プレビュー・印刷は内訳明細書のうしろ（Excel のシートの並びは支給申請書のうしろ）
      {
        sheet: '委任状',
        texts: [T('V39', '{address}'), T('Z8', '{builderZipAddress}'), T('AF10', '{builderTel}'), T('Z17', '{builder}\n{builderRep}'), T('M29', '{benefitYen}')],
      },
      // 下の M48:AW48 は左上にそろえて折り返す空いた欄。平面図の図は表題（A1:AZ6）と下の欄のあいだ
      {sheet: '平面図', name: 'A1', nameFormat: '{name}　邸　平面図', legend: {cell: 'M48'}, plan: 'B8:AY46'},
      ...[1, 2, 3, 4].map((n) => ({sheet: `写真 (${n})`, ...MIYAKO_PHOTO})),
    ],
  },
  kouiki: {
    title: '広域連合申請書',
    sheets: [
      // 住所の欄は2行：1行目（J9）に〒と郵便番号、2行目（J10）に住所（同じ様式のみやこ町の支給申請書・広域連合の償還払い用と同じ。
      // ユーザーの指示「郵便番号をいれれるようにする」、2026-10-21。前は郵便番号の欄がなく、住所を1行目に書いていた）
      {
        sheet: '様式第2号（住宅改修承認申請書）',
        name: 'J6',
        address: 'J10',
        insuredNo: boxes('X', 10, 7),
        // 保険者番号（原本は 406470＝築上町。構成市町村ごとに番号がちがうので、選んだ番号で書きかえる。ユーザーの指示 2026-10-29）
        insurerNo: boxes('AB', 6, 5),
        providerNo: boxes('X', 10, 21), // 住宅改修事業者の事業所番号
        juryoNo: boxes('AD', 4, 20), // 受領委任契約番号
        marks: [GENDER('AB8'), RENOVATED('Y22')],
        texts: [
          T('J5', '{kana}'),
          T('J8', '{era}　{y}年{m}月{d}日生'),
          T('J9', '〒{zip}'),
          T('J11', '{owner}　　　　本人との関係（{relation}）'),
          T('O13', '{reasonOffice}'),
          T('O14', '{reasonName}'),
          // 施工業者の名・所在地・電話（原本は行橋営業所のまま書いてあった。申請書の営業所で書く＝田川市・田川郡は田川営業所。2026-11-05）
          T('O16', '{builder}'),
          T('O17', '{builderAddress}'),
          T('O18', '{builderTel}'),
          T('J22', '{cost}円'),
        ],
      },
      {
        sheet: '様式第7号（住宅改修費支給申請書（受領委任払用）',
        name: 'J6',
        address: 'J10',
        insuredNo: boxes('X', 10, 7),
        insurerNo: boxes('AB', 6, 5),
        providerNo: boxes('T', 10, 32), // 住宅改修事業者の事業所番号
        juryoNo: boxes('Z', 4, 31), // 受領委任契約番号
        marks: [GENDER('AB8'), RENOVATED('X16')],
        texts: [
          T('J5', '{kana}'),
          T('J8', '{era}　{y}年{m}月{d}日生'),
          T('J9', '〒{zip}'),
          T('AA10', '{phone}'),
          T('J11', '{owner}　　　　本人との関係（{relation}）'),
          T('X12', '{start}'),
          T('X14', '{end}'),
          T('J16', '{cost}'), // 「円」は原本の R16
          T('J18', '{reasonOffice}　{reasonName}'), // 理由書作成者名及び事業所名（前の申請の書き方：事業所名　氏名）
          // 受任者（事業所）の所在地・名・電話（原本は行橋営業所のまま。申請書の営業所で書く。2026-11-05）
          T('N27', '{builderAddress}'),
          T('N28', '{builder}'),
          T('N29', '{builderTel}'),
        ],
      },
      {
        sheet: '様式第2号別紙（住宅改修内訳明細書）',
        name: 'I6',
        insuredNo: boxes('W', 10, 7),
        insurerNo: boxes('AA', 6, 5),
        kinds: KIND_ROWS,
        // 施工業者の所在地・名称（原本は行橋営業所のまま。申請書の営業所で書く。2026-11-05）
        texts: [T('I5', '{kana}'), T('I9', '{builderAddress}'), T('I10', '{builder}')],
      },
      // 前の申請と同じく、平面図の下にテキストボックス。平面図の図は表題（A1:I4）とテキストボックスのあいだ（印刷の1ページの幅＝A〜H）
      {sheet: '平面図 (2)', name: 'A1', nameFormat: '　{name}　様　邸　平面図', legend: {box: 'B37:H52'}, plan: 'A6:H35'},
      ...KOUIKI_PHOTO_SHEETS.map((sheet) => ({sheet, ...PHOTO_SHEET})),
    ],
  },
  // 福岡市（2026-10-29。ユーザーの指示「北九州市と福岡市の書式で、全く同じ形の連動型の申請書…」。いただいた様式第21号・第22号の2・写真貼付台紙と
  // 苅田町の原本の平面図を1つのブックにした原本＝スキルの scripts/make_fukuoka_jutaku.py）。
  // 様式第21号（工事の前）：改修の内容は種類ごとの5行（kindCells）。被保険者の状況は「在宅」、住宅改修費の受領委任払は「１．利用する」を丸。着工予定日・申請日は書かない。
  // 様式第22号の2（完了届出書【受領委任払用】。工事のあと）：同じ欄＋改修施工者（受任者）＝設定の会社・営業所、着工日・完成日、改修費用。振込先は書かない。
  // あて先の「福岡市　○○　区長」と住所の区は、住所の区から。保険者番号のうしろ2けたも区から（保険証から読んだ番号があればそれ）
  fukuoka: {
    title: '福岡市申請書',
    sheets: [
      {
        sheet: '様式第21号',
        name: 'E7',
        insuredNo: boxes('P', 10, 8),
        insurerNo: boxes('T', 6, 6),
        kindCells: FUKUOKA_KIND_CELLS,
        marks: [ERA('E9'), FIXED('G17', ['在宅', '入院']), FIXED('G20', ['１．利用する', '２．利用しない'])],
        texts: [
          T('E6', '{kana}'),
          T('H9', '{y}'),
          T('J9', '{m}'),
          T('L9', '{d}'),
          T('G16', '{owner}'),
          T('O16', '   本人との続柄　（　{relation}'), // 「）」は原本の X16
          T('G18', '{cost}円'),
          T('G19', '{builder}'),
          T('E25', '{ward}'),
          T('N25', '{ward}'),
          T('P25', '{street}'),
          T('L26', '{name}'), // 申請者の氏名
          T('O27', '（電話　　{phone}　　）'),
        ],
      },
      {
        sheet: '完了届出書（受領委任用)',
        name: 'E7',
        insuredNo: boxes('P', 10, 8),
        insurerNo: boxes('T', 6, 6),
        kindCells: FUKUOKA_KIND_CELLS,
        marks: [ERA('E9')],
        texts: [
          T('E6', '{kana}'),
          T('H9', '{y}'),
          T('J9', '{m}'),
          T('L9', '{d}'),
          T('F16', '{builder}'),
          T('P16', '令和　{startY}'),
          T('V16', '{startM}'),
          T('X16', '{startD}'),
          T('F17', '{cost}'), // 「円」は原本の L17
          T('P17', '令和　{endY}'),
          T('V17', '{endM}'),
          T('X17', '{endD}'),
          T('E22', '{ward}'),
          T('N22', '{ward}'),
          T('P22', '{street}'),
          T('L23', '{name}'), // 申請者（委任者）の氏名
          T('O24', '（電話　　{phone}　　）'),
          T('F27', '{builderZip}'), // 「〒」は原本の E27
          T('F28', '{builderAddress}'),
          T('O28', '（電話　　{builderTel}　　）'),
          T('E29', '{builder}'),
          T('P29', '{builderRep}'),
        ],
      },
      // 住宅改修にかかる承諾書（参考様式。2026-11-12 にいただいた PDF をスキルの scripts/make_added_forms.py でシートにして足した）：
      // 住宅の所有者が本人でないときだけ書いてプレビューに出す。あて先の区・申請者氏名・申請者住所。所有者の住所・氏名・連絡先と日付は所有者が書く
      {sheet: '承諾書', when: 'ownerOther', texts: [T('D10', '{ward}'), T('P25', '{name}'), T('F29', '{address}')]},
      // 平面図は苅田町の原本と同じ（表題「（氏名）　様邸　平面図」・工事内容は下にテキストボックス）
      {sheet: '平面図', name: 'C2', nameFormat: '{name}', legend: {box: 'C54:AQ68'}, plan: 'C8:AQ52'},
      ...FUKUOKA_PHOTO_SHEETS,
    ],
  },
  // 北九州市（2026-10-29。ユーザーの指示「北九州市と福岡市の書式で、全く同じ形の連動型の申請書…」）。市の様式は Word しかないので、
  // Word の様式と同じ形の Excel にした原本（スキルの scripts/make_kitakyushu_jutaku.py。線と文字の位置から作る）。
  // 事前届出書（工事の前。提出用・通知用）：住所・氏名・被保険者番号・電話番号・住宅の状況（■持家）・所有者・改修の種類と箇所の□・施工予定業者（設定の会社・営業所）・
  // 工事費見積金額①（介護保険の対象分。市の記入例）・支給予定金額（①×70・80・90／100）。
  // 支給申請書（受領委任払用。工事のあと）：フリガナ・氏名・着工日・完成日・被保険者番号・住所・電話番号・合計金額①・申請金額・事業者（委任の欄の被保険者氏名は自署なので書かない）。
  // 工事費見積書は見積書のタブ（苅田町・行橋市・みやこ町と同じ表）。理由書は国の様式（理由書のタブ）。平面図はない（市の要項で要らない。下の sheets）
  kitakyushu: {
    title: '北九州市申請書',
    sheets: [
      kitakyushuTodoke('事前届出書', KK_CELLS.todoke),
      kitakyushuTodoke('事前届出書（通知用）', KK_CELLS.notice),
      {
        sheet: '支給申請書',
        name: KK_SHIKYU.name,
        address: KK_SHIKYU.address,
        insuredNo: [KK_SHIKYU.no0, KK_SHIKYU.no1, KK_SHIKYU.no2, KK_SHIKYU.no3, KK_SHIKYU.no4, KK_SHIKYU.no5, KK_SHIKYU.no6, KK_SHIKYU.no7, KK_SHIKYU.no8, KK_SHIKYU.no9],
        texts: [
          T(KK_SHIKYU.kana, '{kana}'),
          T(KK_SHIKYU.startY, '{startY}'),
          T(KK_SHIKYU.startM, '{startM}'),
          T(KK_SHIKYU.startD, '{startD}'),
          T(KK_SHIKYU.endY, '{endY}'),
          T(KK_SHIKYU.endM, '{endM}'),
          T(KK_SHIKYU.endD, '{endD}'),
          T(KK_SHIKYU.zip, '{zip}'),
          T(KK_SHIKYU.telA, '{telHead}'),
          T(KK_SHIKYU.telB, '{telTail}'),
          T(KK_SHIKYU.cost, '{cost}'),
          T(KK_SHIKYU.benefit, '{benefitYen}'),
          T(KK_SHIKYU.builder, '{builder}'),
          T(KK_SHIKYU.builderRep, '{builderRep}'),
          T(KK_SHIKYU.builder2, '{builder}'),
          T(KK_SHIKYU.builderRep2, '{builderRep}'),
          T(KK_SHIKYU.builderAddress, '{builderZipAddress}'),
          T(KK_SHIKYU.builderTel, '{builderTel}'),
          T(KK_SHIKYU.biz, '{bizNo}'), // 上の「事業者番号」の欄（施工業者の営業所の事業所番号。2026-11-11）
        ],
      },
      // 平面図は一式に入れない（ユーザーの指示「住宅改修の要項をみて、もし平面図がいらない場合は、申請書一式の中から外す」2026-10-29）。
      // 北九州市の事前届出書の添付書類は「理由書・見積書・改修前の写真（日付入り）・改修後のイメージ図・承諾書」で、改修後のイメージ図は
      // 内容報告書（写真）の下の欄（「※改修後のイメージ図は、改修前の写真と同じ位置から記載してください」）に書く。平面図の様式も要るとも書いていない
      ...KITAKYUSHU_PHOTO_SHEETS,
    ],
  },
  // 久留米市（2026-11-02。ユーザーの指示「その資料をもとに田川、久留米、大分、飯塚で書類の作成をお願いします」。いただいた住宅改修事前承認申請書・
  // 住宅改修費支給申請書（第2号様式）に、苅田町の原本の平面図・行橋市の原本の工事写真添付用紙（市の様式はなく、日付入りの写真であればよい）を足した原本
  // ＝スキルの scripts/make_kurume_jutaku.py）。書き方は市の記入例のとおり：
  //   改修の内容は種類ごとの□を■にし、下の「（　）」に改修場所と箇所の数（「トイレ１箇所、洗面所２箇所」）。
  //   介護支援専門員等は被保険者証の居宅介護支援事業所（理由書作成者と同じ）、理由書作成者は「同左：■」。改修予定費用は見積書と同じ金額。
  //   着工予定日・完成予定日は「日程が未確定の場合も、予定日を記載」。負担割合の□を■。
  //   申請者の署名（氏名）は「必ず手書き…パソコン打ちは不可」なので書かない（事前承認申請書は住所・電話番号だけ。支給申請書は「※本人自書」なので電話番号だけ）。
  //   支払い方法は「■ 受領委任払い」（事前承認申請書 AN17・支給申請書 AN20）、支給申請書の（支払方法）は「２．受領委任払い」を丸
  //   （ユーザーの答え「久留米　支払い　受領委任払い」2026-11-03。前は書かなかった）。個人番号・口座は書かない。
  //   受領委任払い取扱事業所登録番号は設定の「久留米市の受領委任払い取扱事業所登録番号（8けた）」を右に寄せて書く（記入例は8けたで左の2マスは斜線。
  //   市に登録すると市から届く番号。ユーザーの答え「登録番号を設定で入れる（初めは空）」2026-11-03。入っていなければ空のまま＝手で）。
  // 保険者番号 402032 は原本に印刷してある。理由書は国の様式（理由書のタブ）、工事費内訳書は「参考様式」なので見積書のタブ。
  kurume: {
    title: '久留米市申請書',
    sheets: [
      {
        sheet: '事前承認申請書',
        name: 'J4',
        insuredNo: boxes2('AN', 10, 5),
        entrustRegNo: boxes2('AN', 10, 18), // 受領委任払い取扱事業所登録番号（AG18 の右の10マス。左の2マスは斜線）
        marks: [ERA('J6')],
        kindRows: KURUME_KIND_ROWS(13),
        checks: ['AN17'], // 支払い方法の「□ 受領委任払い」
        texts: [
          T('J3', '{kana}'),
          T('J6', ' 明・大・昭　{y}年{m}月{d}日{age}'),
          T('J7', '〒{zip}'),
          T('Q8', '{cityRest}'),
          T('J10', '{owner}'),
          T('AN10', '{relation}'),
          T('AN12', '{builder}'),
          T('AN15', '℡（{builderTelA}）{builderTelB}－{builderTelC}'),
          T('AN20', '{start}'),
          T('AN22', '{end}'),
          T('J24', '{reasonOffice}'),
          T('J27', '{reasonName}'),
          T('AI29', '{sameLeft}'),
          T('J30', '{cost}'),
          T('BA30', '{burden1}'),
          T('BA31', '{burden2}'),
          T('BA32', '{burden3}'),
          T('V41', '{cityRest}'), // 申請者の住所（「久留米市」は原本の O41）。氏名は手書き
          T('AS44', '{phone}'),
        ],
      },
      {
        sheet: '支給申請書',
        name: 'J6',
        insuredNo: boxes2('AN', 10, 6),
        entrustRegNo: boxes2('AN', 10, 21), // 受領委任払い取扱事業所登録番号（AG21 の右の10マス。左の2マスは斜線）
        marks: [ERA('J8'), FIXED('B56', ['１．口座', '２．受領委任払い', '３．現金', '４．公金受取口座'], 1)],
        kindRows: KURUME_KIND_ROWS(16),
        checks: ['AN20'], // 支払い方法の「□ 受領委任払い」
        texts: [
          T('J4', '{kana}'),
          T('J8', ' 明・大・昭　{y}年{m}月{d}日{age}'),
          T('J10', ' 〒{zip}'),
          T('P11', '{cityRest}'),
          T('J13', '{owner}'),
          T('AN13', '{relation}'),
          T('AN15', '{builder}'),
          T('AN18', '℡（{builderTelA}）{builderTelB}－{builderTelC}'),
          T('AN23', '{start}'),
          T('AN25', '{end}'),
          T('J27', '{reasonOffice}'),
          T('J30', '{reasonName}'),
          T('AI32', '{sameLeft}'),
          T('J33', '{cost}'),
          T('AZ33', '{burden1}'),
          T('AZ34', '{burden2}'),
          T('AZ35', '{burden3}'),
          T('AS46', '{phone}'), // 申請者の住所・氏名は「※本人自書」
        ],
      },
      // 委任状（介護保険住宅改修費受領委任払用・第6号様式）：受任者（受領委任払い取扱事業者）の所在地・電話番号・名称及び代表者氏名、保険給付額、
      // 委任者の住所（「久留米市」のうしろ）。日付・委任者の氏名は自署（ほかの保険者の委任状と同じ）
      {
        sheet: '委任状（受領委任払用）',
        texts: [T(KURUME_PROXY.address, '{cityRest}'), T(KURUME_PROXY.sellerAddress, '{builderZipAddress}'), T(KURUME_PROXY.telA, '{builderTelA}'),
          T(KURUME_PROXY.telB, '{builderTelB}'), T(KURUME_PROXY.telC, '{builderTelC}'), T(KURUME_PROXY.seller, '{builder}\n{builderRep}'), T(KURUME_PROXY.benefit, '{benefitYen}')],
      },
      // 請求書（第7号様式）：金額の11マス（右に寄せ、頭に￥）＝保険給付額、請求する者（施工業者）の〒・住所・氏名（法人は法人名および代表者名）・電話、
      // 件名の被保険者氏名。日付・口座は書かない（手で）
      {
        sheet: '請求書',
        digits: [{cells: KURUME_CLAIM.amount, key: 'claimYen', right: true}, {cells: KURUME_CLAIM.zip, key: 'builderZipDigits'}],
        texts: [T(KURUME_CLAIM.sellerAddress, '{builderAddress}'), T(KURUME_CLAIM.seller, '{builder}　{builderRep}'), T(KURUME_CLAIM.telA, '{builderTelA}'),
          T(KURUME_CLAIM.telB, '{builderTelB}'), T(KURUME_CLAIM.telC, '{builderTelC}'), T(KURUME_CLAIM.name, '{name}')],
      },
      // 委任状（久留米市提出用）：来庁する人の氏名（様邸の担当）・事業所名等・所在地・連絡先、委任者の住所。委任する手続きの
      // 「住宅改修費事前承認申請」「住宅改修費支給申請」を丸で囲む。日付・委任者の氏名は自署
      {
        sheet: '委任状（提出用）',
        marks: [FIXED(KURUME_TEISYUTU.jizen, ['居宅介護(介護予防)住宅改修費事前承認申請']), FIXED(KURUME_TEISYUTU.shikyu, ['居宅介護(介護予防)住宅改修費支給申請'])],
        texts: [T(KURUME_TEISYUTU.address, '{address}'), T(KURUME_TEISYUTU.visitor, '{staff}'), T(KURUME_TEISYUTU.office, '{builder}'),
          T(KURUME_TEISYUTU.sellerAddress, '{builderZipAddress}'), T(KURUME_TEISYUTU.sellerTel, '{builderTel}')],
      },
      {sheet: '平面図', name: 'C2', nameFormat: '{name}', legend: {box: 'C54:AQ68'}, plan: 'C8:AQ52'},
      // 住宅改修承諾書２（賃貸以外用）：住宅の所有者が本人でないときだけ書いて出す（福岡市の承諾書と同じ。本人の持家なら Excel に白紙で入る）。
      // 箇所・部位は改修場所の名前（1行に1つ）、内容は改修の内容の行
      {
        sheet: '承諾書（賃貸以外用）',
        when: 'ownerOther',
        works: KURUME_SHODAKU2.works,
        texts: [T(KURUME_SHODAKU2.name, '{name}'), T(KURUME_SHODAKU2.address, '{address}'), T(KURUME_SHODAKU2.places, '{placeLines}')],
      },
      // 写真は市の「完成後の状態を確認できる書類」（工事箇所ごとに1枚。2026-11-12 にいただいた。前は行橋市の工事写真添付用紙を写していた）。
      // 承諾書（賃貸用）・確約書（被保険者が亡くなったとき）は Excel に白紙で入れる（アプリは書かない。プレビューにも出さない）
      ...KURUME_PHOTO_SHEETS,
    ],
  },  // 飯塚市（2026-11-02。同じ指示。いただいた事前承認願書【受領委任払用】（様式第4号）・支給申請書【受領委任払用】・写真添付用紙（事前申請用・支給申請用）・
  // 承諾書・請求書【受領委任払用】に、苅田町の原本の平面図（事前承認願書の添付書類に「□平面図」）を足した原本＝スキルの scripts/make_iizuka_jutaku.py）：
  //   改修内容の□（並びは 手すり・段差・床／便器・引き戸）を■、住宅の種類は■個人住宅・現在の状況は■在宅（北九州市の持家・福岡市の在宅と同じ）、
  //   住宅改修の利用は 無・有 を丸、今回の改修費用・改修費用は介護保険対象分（支給申請書に「介護保険対象分の工事合計金額」）。
  //   受領委任払の委任の欄（事前承認願書の委任者・支給申請書の申請者）は住所だけ書き、氏名は自署（委任状の氏名と同じ。ユーザーの指示 2026-10）。
  //   同意書・受任者・請求者は設定の会社・営業所（〒・住所・電話・「所長　氏名」）。口座・申請日は書かない。
  //   写真添付用紙は写真番号①〜⑤ごとに事前申請用（改修前）と支給申請用（改修前・改修後）。改修場所・工事種別の□を■、撮影日を書く。
  //   請求書は Ａ 支給対象額（限度額まで）・Ｂ 保険給付分（1円未満切捨）・Ｃ 本人負担分（Ａ－Ｂ）。保険者番号 402057 は原本にない（書く欄がない）。
  iizuka: {
    title: '飯塚市申請書',
    sheets: [
      {
        sheet: '事前承認願書',
        name: 'F8',
        insuredNo: boxes('S', 10, 9),
        marks: [ERA('F10'), GENDER('S10'), RENOVATED('F18')],
        kindRows: [{kind: 'F16'}, {kind: 'J16'}, {kind: 'N16'}, {kind: 'N17'}, {kind: 'F17'}],
        checks: ['W12', 'W15'],
        texts: [
          T('F7', '{kana}'),
          T('J10', '{y}'),
          T('L10', '{m}'),
          T('N10', '{d}'),
          T('G11', '{zip}'),
          T('G12', '{address}'),
          T('P13', '{phone}'),
          T('F14', '{owner}'),
          T('S14', '{relation}'),
          T('S18', '{cost}'),
          T('H20', '{reasonOffice}'),
          T('R20', '{reasonName}'),
          T('F21', '令和{startY}'),
          T('J21', '{startM}'),
          T('L21', '{startD}'),
          T('S21', '令和{endY}'),
          T('W21', '{endM}'),
          T('Z21', '{endD}'),
          T('G24', '{address}'), // 委任者（申請者）の住所。氏名は自署
          T('G31', '{builderZipAddress}'),
          T('G32', '{builder}'),
          T('U32', '{builderTel}'),
          T('G33', '{builderRep}'),
        ],
      },
      {sheet: '承諾書', name: 'D12', texts: [T('D10', '{address}')]},
      // 内訳書（6788.xls。ユーザーの答え「内訳書はいります」2026-11-03）：見積書の明細を6行目から（15行×4ページ。`sheetLines`）。施工業者名は設定の会社・営業所
      {
        sheet: '内訳書',
        texts: [T('K3', '施工業者名\n{builder}')], // 見出しの下（下線のすぐ上）に会社・営業所
        lines: {
          first: 6,
          perPage: 15,
          pages: 4,
          cols: {place: 'B', kind: 'C', text: 'D', qty: 'E', unit: 'F', price: 'G', amount: 'H', photo: 'I', tkind: 'J', tqty: 'K', tunit: 'L', tamount: 'M', note: 'N'},
        },
      },
      {sheet: '平面図', name: 'C2', nameFormat: '{name}', legend: {box: 'C54:AQ68'}, plan: 'C8:AQ52'},
      ...IIZUKA_PHOTO_SHEETS.slice(0, 5),
      {
        sheet: '支給申請書',
        name: 'D4',
        insuredNo: boxes('S', 10, 5),
        marks: [ERA('D6'), GENDER('S6')],
        kindRows: [{kind: 'D10'}, {kind: 'D11'}, {kind: 'D12'}, {kind: 'D14'}, {kind: 'D13'}],
        checks: ['P11'],
        texts: [
          T('D3', '{kana}'),
          T('I6', '{y}'),
          T('K6', '{m}'),
          T('M6', '{d}'),
          T('E7', '{zip}'),
          T('E8', '{address}'),
          T('S9', '{phone}'),
          T('N15', '{cost}'),
          T('D16', '令和{startY}年{startM}月{startD}日'),
          T('S16', '令和{endY}年{endM}月{endD}日'),
          T('F19', '{address}'), // 申請者の住所。氏名は自署
          T('G24', '{builderZipAddress}'),
          T('G25', '{builder}'),
          T('V25', '{builderTel}'),
          T('G26', '{builderRep}'),
        ],
      },
      ...IIZUKA_PHOTO_SHEETS.slice(5),
      {
        sheet: '請求書',
        name: 'G12',
        insuredNo: boxes('R', 10, 11),
        texts: [
          T('Q5', '{builderZipAddress}'),
          T('Q6', '{builder}'),
          T('Q7', '{builderRep}'),
          T('J9', '￥{benefitYen}　円也'),
          T('G11', '{kana}'),
          T('D17', '{coveredYen}'),
          T('U14', '{benefitYen}'),
          T('U17', '{shareYen}'),
        ],
      },
    ],
  },
  // 大分市（2026-11-04。いただいた 介護保険居宅介護（介護予防）住宅改修費支給申請兼施工承認（変更）申請書・委任状（続柄の選択肢のある新しい版）・
  // 住宅改修が必要な理由書（表・裏）に、行橋市の原本の写真添付用紙（申請書の注意「施工前の状態が確認できる書類等を添付」。市の写真の様式はない）を足した原本＝
  // スキルの scripts/make_oita_jutaku.py。平面図は添付書類にないので入れない）：
  //   申請書の「□償還　■受領委任」・理由書（表）の「■受領委任」は原本で■（受領委任払いで出す。久留米市・飯塚市と同じ）。
  //   改修の内容は種類ごとの6行：改修箇所及び規模（kindCells。書かない種類は「－」）と、その種類の箇所があれば改修工事施工者（設定の会社・営業所）・
  //   着工予定年月日・完成予定年月日（「R8・11・20」）。改修費用見積額は見積書の合計、介護保険対象分・対象外分も書く。
  //   申請者（被保険者）の住所・電話は書き、氏名は自署。居宅介護支援事業所は理由書の作成者（事業所・氏名・理由書のタブの連絡先）、住宅改修事業者は設定の会社・営業所・担当・電話。
  //   委任状は被保険者の生年月日（元号の丸）・住所、受任者は設定の会社・営業所・所長（氏名）と住所、続柄の「工事業者」と委任する手続きの
  //   「住宅改修費支給申請兼施工承認（変更）申請」を丸。被保険者の氏名と日付は自署（ほかの保険者の委任状と同じ）。
  //   理由書（表）は申請書と同じ項目と、理由書のタブで入れた所（現地確認日・作成日・資格・Tel・住宅の種別・福祉用具・身体状況・介護状況・どう変えたいか）。
  //   理由書（裏）（改善しようとしている生活動作など）は介護支援専門員が書くので原本のまま（印刷・保存には入れる）。保険者番号 442012 は原本にない（書く欄がない）
  oita: {
    title: '大分市申請書',
    sheets: [
      {
        sheet: '支給申請兼施工承認申請書',
        name: 'L4',
        nameFormat: '　{name}',
        address: 'L11',
        insuredNo: boxes('AP', 10, 3),
        marks: [ERA('L7')],
        kindCells: OITA_KIND_ROWS.map((r) => `O${r}`),
        kindCellsTopLeft: true,
        kindRows: OITA_KIND_ROWS.map((r) => ({texts: [T(`Z${r}`, '{builderShort}'), T(`AJ${r}`, ' R{startY}・{startM}・{startD}'), T(`AQ${r}`, ' R{endY}・{endM}・{endD}')]})),
        texts: [
          T('L3', '{kana}'),
          T('L7', '明･大･昭　　{y}年　{m}月　{d}日生'),
          T('AG7', '要支援 (　{careS}　）　･　要介護 (　{careK}　）'),
          T('L9', '{careTerm}'),
          T('AO11', '{phone}'),
          T('L13', '　{owner}'),
          T('AN13', '{relation}'),
          T('L29', '{cost}円'),
          T('AB29', '{targetYen}円'),
          T('AR29', '{excludedYen}円'),
          T('M39', '{address}'), // 申請者（被保険者）の住所。氏名は自署
          T('AN40', '{phone}'),
          T('M60', '{reasonOffice}'),
          T('M61', '担当者氏名（　{reasonName}　）　　連絡先（　{reasonTel}　）'),
          T('M63', '{builder}'),
          T('M64', '担当者氏名（　{manager}　）　　連絡先（　{staffContactTel}　）'),
        ],
      },
      {
        sheet: '委任状',
        marks: [{key: 'era', cell: 'C5', needles: ['明治', '大正', '昭和']}, FIXED('B11', ['住宅改修費支給申請兼施工承認（変更）申請']), FIXED('C26', ['工事業者'])],
        texts: [
          // 年・月・日の前のすき間は全角＋半角（前は全角2つで、年・月・日がみな2けた（13年12月25日）だと「日」が欄から出た。2026-11-08 のデバッグ）
          T('C5', '\u3000  \u3000明治 ・ 大正 ・ 昭和\u3000 {y}年\u3000 {m}月\u3000 {d}日'),
          T('C6', '{address}'),
          T('C22', '{builder}　{builderRep}'),
          T('C23', '{builderZipAddress}'),
        ],
      },
      {
        sheet: '理由書（表）',
        name: 'H13',
        insuredNo: boxes('H', 10, 15),
        marks: [{key: 'era', cell: 'W15', needles: ['Ｍ', 'Ｔ', 'Ｓ']}, RENOVATED('H21')],
        texts: [
          T('H5', '{reasonOffice}'),
          T('H6', '{reasonName}'),
          T('H12', '{kana}'),
          T('W12', '要介護（　{careK}　） ・  要支援（　{careS}　）'),
          T('W13', '{careTermR}'),
          T('Z15', '{y}年{m}月{d}日'),
          T('H16', '　大分市{cityRest}'),
          T('Y16', '{owner}'),
          T('H18', '{relation}'),
        ],
        oneLine: ['L4', 'W4', 'U8', 'W13'],
        riyu: true, // 理由書のタブで入れた所（riyu.ts の oitaRiyuCells）
        links: OITA_RIYU_LINKS,
      },
      {sheet: '理由書（裏）', texts: []}, // 書く欄はない（介護支援専門員が書く）。印刷・プレビューに出すため texts を空で持つ
      ...YUKUHASHI_PHOTO_SHEETS.map((sheet) => ({sheet, ...YUKUHASHI_PHOTO})),
    ],
  },
};

// ---------------------------------------------------------------- 転記する内容

/** 改修の種類（①手すりの取り付け〜⑥付帯工事）ごとの 箇所（玄関・トイレ）と工事内容の行 */
export type ShinseiKind = {places: string; works: string[]};
export type ShinseiValues = {
  applicationBank?: {insurer: Insurer; account: BankAccount};
  name: string;
  address: string;
  insuredNo: string;
  insurerNo: string; // 保険者番号（6けた。福岡市・広域連合の申請書のマス。選んだ番号・保険証から読んだ番号、なければ住所の市町村・区から）
  entrustRegNo?: string; // 受領委任払い取扱事業所登録番号（数字だけ。設定の久留米市の登録番号）
  providerNo?: string; // 申請書の営業所の介護保険の事業所番号（10けた。一覧にない営業所は空）
  juryoNo?: string; // 申請書の営業所の受領委任契約番号（広域連合。分からない営業所は空）
  works: string[];
  kinds: ShinseiKind[];
  photos: Record<number, string>; // 写真番号 → 改修場所（写真貼付用紙の改修箇所）
  photoKinds?: Record<number, number>; // 写真番号 → 改修の種類（1〜6。苅田町の写真の用紙の実施した工事種類）
  photoDates?: Record<number, PlacePhotos>; // 写真番号 → 改修前・改修後の撮影日（'YYYY-MM-DD'）
  photoNotes?: Record<number, string[]>; // 写真番号 → 写真貼付用紙の改修前の写真の横（上）に書く内容（寸法と、手で足した行。photoNoteLines）
  photoMemos?: Record<number, string[]>; // 写真番号 → 写真の用紙の「改修の内容」の欄（北九州市・福岡市のメモの欄。改修の種類の名前も書く。photoMemoLines）
  kindNames?: string[][]; // 改修の種類（1〜6）ごとの改修場所の名前（同じ名前は1つ。北九州市の事前届出書の□）
  kindPlaces?: string[][]; // 改修の種類（1〜6）ごとの改修場所の名前（箇所ごと。同じ名前も箇所の数だけ。久留米市の「トイレ１箇所、洗面所２箇所」）
  kindTexts?: string[]; // 改修の種類（1〜6）の名前（保険者の様式の言葉。kindNamesOf）。改修の内容の行から種類の名前を外すとき・写真の用紙の改修の種類に
  marks: ShinseiMarks; // 丸で囲む値
  texts: ShinseiTexts; // 申請書の画面で入れた項目の文字（書き方の {名前} の値）
  cost: number | null; // 改修費用（数で書く欄。なければ null）
  start: string; // 着工・完了の日（'YYYY-MM-DD'。日付で書く欄）
  end: string;
  photoImages?: Record<number, PhotoImages>; // 写真番号 → 写真貼付用紙に貼る写真（Excel に保存するときだけ。画面のプレビューは写真を別に重ねる）
  planImage?: PhotoImage; // 平面図の図（Excel に保存するときだけ。画面のプレビューは図を別に重ねる）
  riyu?: RiyuValues; // 理由書だけの欄（理由書のシートに書く）
  lines?: SheetLine[]; // 見積書の明細（飯塚市の内訳書。sheetLines）
  office?: OfficeTexts; // 申請書の営業所（原本に書いてある行橋営業所の名前・所在地・電話・所長を書きかえる。ShinseiSheet の office）
};

/** 申請書の営業所の名前・所在地（県を除く）・電話・所長（原本の行橋営業所の字を書きかえる） */
export type OfficeTexts = {name: string; address: string; tel: string; manager: string; company?: string};
/** 原本（苅田町・行橋市・みやこ町）にそのまま書いてある営業所の字（company.ts。デモのビルドは空＝原本の字も消してある） */
const ORIGINAL_OFFICE: OfficeTexts = ORIGINAL_OFFICE_TEXTS;

/**
 * 原本の行橋営業所の字（名前・所在地・電話・所長）を、申請書の営業所の字に書きかえた欄（変わる欄だけ）。
 * 欄の中のほかの字・空白（委任状の受任者の並び）はそのまま。行橋営業所のまま・設定が空の項目は原本の字のまま
 */
function officeCells(files: Files, sheet: ShinseiSheet, office: OfficeTexts): [string, string][] {
  // （株）イヤーズ デモアプリ：原本の営業所の字は消してあるので、置きかえではなく元請けの会社・営業所で書く（primeOfficeCells）
  if (DEMO) return primeOfficeCells(sheet, office);
  const path = sheetPaths(files).get(sheet.sheet);
  if (!sheet.office || !path || !files[path]) return [];
  const xml = strFromU8(files[path]);
  const ss = sharedStrings(files);
  const out: [string, string][] = [];
  for (const ref of sheet.office) {
    const before = cellText(xml, ref, ss);
    let text = before;
    for (const key of ['name', 'address', 'tel', 'manager'] as const) {
      if (office[key] && ORIGINAL_OFFICE[key]) text = text.split(ORIGINAL_OFFICE[key]).join(office[key]);
    }
    if (text !== before) out.push([ref, text]);
  }
  return out;
}

/**
 * （株）イヤーズ デモアプリの、原本に印字してある施工業者（受任者・事業者）の欄の書き方（苅田町・行橋市の委任状、行橋市の受領委任払、みやこ町の承認届出書）。
 * イヤーズは下請けなので、ここに書くのは選んだ元請けの会社・営業所・所在地・電話・代表者（ユーザーの指示 2026-11-12。shinseiOffice.ts の withPrime）。
 * 並びは原本の字の並びのまま（会社と営業所の改行・「電話番号」の見出し・㊞）
 */
const PRIME_CELLS: Record<string, Record<string, string>> = {
  委任状: {C10: '　{address}', C12: '　電話番号　{tel}', C14: '　{company}\n　　　　　　　　　　{name}\n　　　　　　　　{manager}　㊞'},
  '住改・受領委任払': {AB14: '{company}\n{name}', H28: '{address}', H29: '{company}\n{name}　{manager}', H30: '{tel}'},
  住宅改修承認届出書: {N17: '{company}　{name}', N18: '{address}', N19: '{tel}', N35: '（本人との関係：事業者）電話番号　{tel}'},
};

/** 元請けで書く施工業者の欄（元請けがなければ書かない＝原本の空白のまま）。行の終わりの空白は詰める（営業所のない元請け） */
export function primeOfficeCells(sheet: Pick<ShinseiSheet, 'sheet' | 'office'>, office: OfficeTexts): [string, string][] {
  const tpl = PRIME_CELLS[sheet.sheet];
  if (!tpl || !sheet.office || !(office.company ?? '').trim()) return [];
  const value = (k: string) => String(office[k as keyof OfficeTexts] ?? '').trim();
  return sheet.office.flatMap((ref): [string, string][] => {
    const t = tpl[ref];
    if (t === undefined) return [];
    const text = t
      .replace(/\{(\w+)\}/g, (_, k: string) => value(k))
      .split('\n')
      .map((l) => l.replace(/[ 　]+$/, ''))
      .join('\n')
      .replace(/\n+$/, '');
    return [[ref, text]];
  });
}

/** 写真貼付用紙に貼る写真（JPEG のバイト列と、縦横の画素） */
export type PhotoImage = {bytes: Uint8Array; w: number; h: number; edit?: PhotoEdit; marks?: PhotoMark[]}; // edit＝向き・大きさ（photoEdit.ts）、marks＝写真への書き込み（photoMarks.ts）
export type PhotoImages = {before?: PhotoImage; after?: PhotoImage};

/**
 * 改修の内容の行（見積書に出る箇所ごと）：改修の種類（1〜6）・改修場所・写真番号と、申請書に書く1行（line。「①玄関　手すりの取り付け　L=600mm」）。
 * 前は申請書のタブの「申請書に書く内容」で1行ずつ手で直せた（`Place.shinseiLine`）が、ユーザーの指示「申請書に書く内容という部分はなくす」2026-10-26 で
 * 欄を外したので、いつも自動の文（寸法・そのほかから作る）にする。前に手で直した文は残っていても使わない（直せない文が出つづけないように）
 */
export type WorkItem = {id: string; kind: number; name: string; photo: number; line: string};

/** 見積書に出る箇所ごとの改修の内容の行。見積書に出ない箇所（行のない箇所）は入れない。改修の種類の名前は保険者の様式の言葉（kindNamesOf） */
export function workItems(job: Pick<Job, 'places'> & Partial<Pick<Job, 'insurer' | 'form' | 'address'>>, rates: EstimateRates): WorkItem[] {
  const photos = photoNumbers(job, rates);
  const names = kindNamesOf(job);
  const out: WorkItem[] = [];
  for (const p of job.places) {
    const photo = photos.get(p.id);
    if (photo === undefined) continue;
    out.push({id: p.id, kind: p.kind, name: p.name.trim(), photo, line: workLine(p, photo, names)});
  }
  return out;
}

/** 様邸の保険者の申請書に書く改修の種類の名前（北九州市「手すり取付」・福岡市「手すりの取付け」、ほかは KINDS。estimateForms.ts の shinseiKindNames） */
export function kindNamesOf(job: Partial<Pick<Job, 'insurer' | 'form' | 'address'>>): string[] {
  return shinseiKindNames(jobInsurer({insurer: job.insurer, form: job.form ?? '', address: job.address ?? ''}));
}


/**
 * 改修の内容の1行（4つの保険者の申請書の改修の内容・内訳明細書の工事内容・平面図の工事内容。どれも同じ書き方）。
 * ユーザーの指示（2026-10-21）「①玄関　手すりの取付（項目名）L=600mm と表記する」（項目名はそのあと「手すりの取り付け」に）：写真番号・改修場所、改修の種類の名前、寸法を全角のすき間で区切る。
 * 寸法は申請書のタブで入れる（`Place.dims`）：手すりは長さ（L=）と高さ（H=。任意）、段差の解消は幅・奥行・高さ（「W600mm D350mm H150mm」）
 */
function workLine(p: Place, photo: number, names: string[] = KINDS): string {
  // そのほか（`Place.shinseiText`）は次の行に（ユーザーの指示「そのほかの部分の記載は、行替えして表示するようにする」2026-10-26）。
  // 下げる幅は、1行目の改修の種類（「手すりの取り付け」）の頭にそろえる（ユーザーの指示「手すりの取り付けとベースプレートがある場合…上下の位置を合わせる。
  // （ベースプレート位置を右にずらし、手すりの取り付けの位置に合わせる）」2026-10-30。前は全角のすき間1つ）。
  // 行の一覧にするとき（shinseiWorks・shinseiKinds）は改行で分ける。Excel から読むときは、下げた行を前の行のつづきにする（workLinesOf）
  const [head = '', ...rest] = workTextLines(p, names);
  const place = `${circled(photo)}${p.name.trim()}`;
  const pad = indentOf(head ? `${place}　` : '　');
  return [[place, head].filter(Boolean).join('　'), ...rest.map((r) => `${pad}${r}`)].join('\n');
}

/** ＭＳ Ｐゴシック・ＭＳ Ｐ明朝のひらがな・カタカナの幅（U+3041〜U+30FF。全角のすき間＝100。同じ幅の IPA Pゴシックで測った） */
const P_KANA = [
  80,92,81,93,65,76,71,88,78,91,98,98,82,90,67,81,90,95,79,89,82,93,79,80,90,92,95,97,87,92,94,95,
  87,93,80,94,96,87,91,80,85,95,91,98,96,97,95,96,96,94,95,96,97,98,97,98,98,98,95,97,98,84,94,98,
  97,82,80,92,80,94,69,83,81,78,83,98,83,82,97,93,96,86,91,87,79,78,100,100,100,100,24,18,63,68,100,58,
  72,87,65,76,72,82,78,92,72,88,88,93,89,91,80,90,88,91,85,93,96,97,88,90,90,94,93,94,80,89,82,92,
  92,94,71,84,91,91,95,71,75,90,92,80,90,69,97,98,97,82,89,88,80,89,91,96,96,96,92,93,93,90,79,90,
  77,90,75,90,78,92,69,82,85,75,99,81,88,72,84,93,92,80,86,91,73,74,92,94,95,88,50,94,66,70,100,
];
/** プロポーショナルの字体（申請書の欄のほとんどはＭＳ Ｐゴシック・ＭＳ Ｐ明朝）での文字の幅（全角のすき間＝1） */
function proportionalEm(s: string): number {
  let w = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 0;
    if (c >= 0x3041 && c <= 0x30ff) w += P_KANA[c - 0x3041] / 100;
    else if (ch === '・') w += 0.5;
    else if (ch === '～') w += 0.94;
    else if (c < 0x2000 || (c >= 0xff61 && c <= 0xff9f)) w += 0.55;
    else w += 1;
  }
  return w;
}
/**
 * text と同じ幅のすき間（全角のすき間と、残りは半角のすき間）。いつも全角のすき間から始める（読み戻すとき、つづきの行と分かる）。
 * fixed：全角の字がみな同じ幅の字体（行橋市の申請書の改修の内容のＭＳ 明朝など。半角＝全角の半分）。ほかはＭＳ Ｐゴシックの幅（半角のすき間＝0.27）
 */
export function indentOf(text: string, fixed = false): string {
  if (fixed) {
    const w = [...text].reduce((n, ch) => n + (/[\u0000-\u1fff\uff61-\uff9f]/.test(ch) ? 0.5 : 1), 0);
    const n = Math.max(1, Math.floor(w));
    return '　'.repeat(n) + ' '.repeat(Math.max(0, Math.round((w - n) / 0.5)));
  }
  const w = proportionalEm(text);
  const n = Math.max(1, Math.floor(w + 0.14));
  return '　'.repeat(n) + ' '.repeat(Math.max(0, Math.round((w - n) / 0.27)));
}

/** 全角の字がみな同じ幅の字体か（ＭＳ 明朝・ＭＳ ゴシック・游ゴシック。ＭＳ Ｐゴシック・BIZ UDP明朝・Meiryo UI などはちがう。名前のない字体もちがう方に） */
export const fixedPitch = (font: string) => !!font.trim() && !/(^|\s|UD)P|UI/.test(font.normalize('NFKC'));

/**
 * 行ごとに、そのほかの行（workLine で前の行の改修の種類の頭まで下げた行）なら、下げた幅の手本（前の行の「②トイレ　」）。ほかは null。
 * 前の行に全角のすき間がなければ（箇所だけの行）、手本は全角のすき間1つ
 */
export function hangPrefixes(lines: string[]): (string | null)[] {
  let prefix = '';
  return lines.map((line) => {
    const lead = /^[ 　]+/.exec(line)?.[0] ?? '';
    if (lead) return prefix && (lead === indentOf(prefix) || lead === indentOf(prefix, true)) ? prefix : null;
    const at = line.indexOf('　');
    prefix = at > 0 ? line.slice(0, at + 1) : '　';
    return null;
  });
}

/** そのほかの行の下げ幅を、書く欄の字体に合わせる（workLine はＭＳ Ｐゴシックの幅で下げている） */
export function hangLines(lines: string[], fixed: boolean): string[] {
  const prefixes = hangPrefixes(lines);
  return lines.map((l, i) => {
    const prefix = prefixes[i];
    return prefix === null ? l : indentOf(prefix, fixed) + l.replace(/^[ 　]+/, '');
  });
}

/** 長さを mm を付けて書く：1本ずつ mm を付ける「400mm×600mm」 */
const withMm = (parts: string[]) => parts.map((x) => `${x}mm`).join('×');

/**
 * 申請書のタブの長さ・ベースプレートの欄に見せる形（打っていないとき）：2本以上なら申請書の L= と同じ「400mm×600mm」（ユーザーの答え「変えます」2026-11-04。
 * 前は欄に「400×600」、欄の右に「mm」で、申請書の書き方とちがって見えた）。1本・数でない字は打ったまま（欄の右の「mm」）
 */
export function lengthsShown(v: string): string {
  const parts = lengthParts(v);
  return parts.length > 1 && parts.every((x) => /^\d+(\.\d+)?$/.test(x)) ? withMm(parts) : v;
}


/**
 * 見積書の手すりの使う長さ（mm。切って使う部材など長さの入った部材。補強板・ベースプレートはのぞく。2本以上は「600×850」）。
 * 既製品の手すり（TOTO・マツ六・矢崎化工など。切らずに使う）は商品名の長さ（`readyLengths`。ユーザーの指示「既製品については、既製品の長さから読み取って長さを入力する」2026-11-03）
 */
export function estimateLength(p: Pick<Place, 'rows'>): string {
  const mm: string[] = [];
  for (const r of p.rows) {
    const ready = readyLengths(r);
    if (ready.length > 0) {
      mm.push(...ready.map(String));
      continue;
    }
    if (r.kind !== 'material' || isBlankRow(r) || !(r.lengthCm > 0) || !(r.qty > 0) || BASE_PLATE.test(`${r.estText ?? ''} ${r.name}`)) continue;
    for (let i = 0; i < Math.max(1, Math.round(r.qty)); i++) mm.push(String(Math.round(r.lengthCm * 10)));
  }
  return mm.join('×');
}

/**
 * 改修の内容の寸法：手すりは「L=600mm H=800mm」（長さを入れていなければ見積書の使う長さ）、段差の解消は「W600mm D350mm H150mm」。ほかの種類はなし。
 * 長さが2本以上なら1本ずつ mm を付ける（「L=400mm×600mm」。ユーザーの答え「変えてください」2026-10-30。前は「L=400×600mm」）
 */
function dimsText(p: Pick<Place, 'kind' | 'rows' | 'dims'>): string {
  const d = p.dims ?? {};
  if (p.kind === 1) {
    const l = lengthParts(d.l?.trim() ? d.l : autoLength(p));
    const h = mmText(d.h);
    return [l.length > 0 && `L=${withMm(l)}`, h && `H=${h}mm`].filter(Boolean).join(' ');
  }
  if (p.kind !== 2) return '';
  return (
    [
      ['W', d.w],
      ['D', d.d],
      ['H', d.h],
    ] as const
  )
    .map(([k, v]) => (mmText(v) ? `${k}${mmText(v)}mm` : ''))
    .filter(Boolean)
    .join(' ');
}

/**
 * 改修の内容の文の行（写真番号・改修場所のうしろ）：1行目は改修の種類の名前・寸法「手すりの取り付け　L=600mm H=800mm」、そのほか（`Place.shinseiText`）は2行目
 * （ユーザーの指示「そのほかの部分の記載は、行替えして表示するようにする」2026-10-26。前は1行目のうしろに足していた）。
 * 「＋ ベースプレート」の長さは書かない（ユーザーの指示「手すりの長さを申請書に転記するときは、ベースプレートは不要」2026-11-05。
 * 前は2行目に「ベースプレート　L=800mm」。申請書・内訳明細書・平面図・写真の用紙の改修の内容とも）。写真に書く内容（photoNoteAuto）には今までどおり書く
 */
export function workTextLines(p: Pick<Place, 'kind' | 'rows' | 'dims' | 'shinseiText'>, names: string[] = KINDS): string[] {
  return [[names[p.kind - 1] ?? '', dimsText(p)].filter(Boolean).join('　'), p.shinseiText?.trim() ?? ''].filter(Boolean);
}

/**
 * ベースプレートの行（手すりの取り付けの箇所の「＋ ベースプレート」の長さ）：「ベースプレート　L=1300mm」。そのほかと同じく次の行（手すりの取り付けの頭にそろえる）。
 * 入れていなければ ''（前はそのほかに「ベースプレート　1300mm」と打っていた。ユーザーの指示 2026-11-02）
 */
function plateText(p: Pick<Place, 'kind' | 'plateLength'>): string {
  if (p.kind !== 1) return '';
  const l = lengthParts(p.plateLength);
  return l.length > 0 ? `ベースプレート　L=${withMm(l)}` : '';
}

/**
 * 申請書の長さを空けてあるときの長さ：見積書の手すりの使う長さ、手すりの長さがなければベースプレートの使う長さ。申請書の長さの欄には、これを薄い字ではなく
 * ふつうの字で出す（ユーザーの指示「申請書で長さなど、何も入力していなくてもうっすら表示される。（入力したら手すりやベースプレートの長さから逆算して、申請書の長さを入力する）」2026-11-03）。
 * 申請書・内訳明細書・平面図の「L=」もこの長さ（前から、空なら見積書の手すりの長さを書いていた）
 */
export function autoLength(p: Pick<Place, 'rows'>): string {
  return estimateLength(p) || estimatePlateLength(p);
}

/** 見積書のベースプレートの使う長さ（申請書の「＋ ベースプレート」を開いたときに入れる長さ。`estimateLength` のベースプレートの方） */
export function estimatePlateLength(p: Pick<Place, 'rows'>): string {
  const mm: string[] = [];
  for (const r of p.rows) {
    if (r.kind !== 'material' || isBlankRow(r) || !(r.lengthCm > 0) || !(r.qty > 0) || !BASE_PLATE.test(`${r.estText ?? ''} ${r.name}`)) continue;
    for (let i = 0; i < Math.max(1, Math.round(r.qty)); i++) mm.push(String(Math.round(r.lengthCm * 10)));
  }
  return mm.join('×');
}
/** 改修の内容の文を1行で（写真の欄の見出しなど、画面の1行に出すところ） */
export function workText(p: Pick<Place, 'kind' | 'rows' | 'dims' | 'plateLength' | 'shinseiText'>, names: string[] = KINDS): string {
  return workTextLines(p, names).join('　');
}

/**
 * 写真に書く内容の自動の文：寸法だけ（手すりは長さと高さ「L=600mm H=800mm」、段差の解消は「W600mm D350mm H150mm」）と、そのほか（`Place.shinseiText`）。
 * 改修の種類の名前は書かない（用紙の「実施した工事種類」の■で分かる。ユーザーの指示「青丸の部分では、手すりの取り付けなどの項目の名前はいらない。
 * Ｌ＝600mmのみでよい」2026-11-01。前は申請書の改修の内容と同じ「手すりの取り付け　L=800mm H=800mm」）。
 * 手すりの高さも書く（ユーザーの指示「ここは長さと高さどちらも表示する」2026-12-02。11/01 から高さ H は書いていなかった。高さを入れていなければ長さだけ）
 */
export function photoNoteAuto(p: Pick<Place, 'kind' | 'rows' | 'dims' | 'plateLength' | 'shinseiText'>): string[] {
  // 手すりの寸法は「手すり　L=600mm H=800mm」（下のベースプレートの行「ベースプレート　L=800mm」と同じ書き方。ユーザーの指示「手すり　L＝６００ｍｍ　ベースプレート　Ｌ＝８００ｍｍ
  // のような記載方法にする」2026-11-03。前は「L=600mm」だけで、何の長さか分かりにくかった）
  const dims = dimsText(p);
  return [p.kind === 1 && dims ? `手すり　${dims}` : dims, plateText(p), p.shinseiText?.trim() ?? ''].filter(Boolean);
}

/**
 * 写真貼付用紙の写真の横（上）に書く内容（ユーザーの指示「自動入力　手すり　L=800mm H=600mm、追加　手入力例ベースプレート　L=800mm みたいな感じ」）：
 * はじめに自動の文（寸法・そのほか＝photoNoteAuto）、そのあとに手で足した行（`Place.photoNote`。空の行は書かない）
 */
export function photoNoteLines(p: Pick<Place, 'kind' | 'rows' | 'dims' | 'plateLength' | 'shinseiText' | 'photoNote'>): string[] {
  return [...photoNoteAuto(p), ...addedNoteLines(p)];
}

const addedNoteLines = (p: Pick<Place, 'photoNote'>) => (p.photoNote ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

/**
 * 写真の用紙の「改修の内容」の欄（北九州市の内容報告書・福岡市の写真貼付台紙のメモの欄）：改修の種類の名前・寸法（申請書の改修の内容と同じ＝workTextLines）と手で足した行。
 * この欄は用紙に改修の種類の□がないので、写真の横に書く内容（photoNoteLines）とちがって種類の名前も書く
 */
export function photoMemoLines(p: Pick<Place, 'kind' | 'rows' | 'dims' | 'plateLength' | 'shinseiText' | 'photoNote'>, names: string[] = KINDS): string[] {
  return [...workTextLines(p, names), ...addedNoteLines(p)];
}

/** 改修の内容・箇所及び規模（苅田町・行橋市の申請書の欄）・平面図の工事内容：箇所ごとに1行「①玄関　手すりの取り付け　L=600mm」。写真番号・改修場所は見積書と同じ */
export function shinseiWorks(job: Pick<Job, 'places'> & Partial<Pick<Job, 'insurer' | 'form' | 'address'>>, rates: EstimateRates): string[] {
  return workItems(job, rates)
    .flatMap((w) => w.line.split('\n'))
    .filter(Boolean);
}

/** 改修の種類ごと（6行。内訳明細書）：箇所は改修場所を「・」でつなぐ（同じ名前は1つ）。工事内容は申請書と同じ「①玄関　手すりの取り付け　L=600mm」の書き方 */
export function shinseiKinds(job: Pick<Job, 'places'> & Partial<Pick<Job, 'insurer' | 'form' | 'address'>>, rates: EstimateRates): ShinseiKind[] {
  const lines = workItems(job, rates).filter((w) => w.line);
  return KINDS.map((_, i) => {
    const mine = lines.filter((w) => w.kind === i + 1);
    return {places: [...new Set(mine.map((w) => w.name).filter(Boolean))].join('・'), works: mine.flatMap((w) => w.line.split('\n'))};
  });
}

/** 写真番号 → 改修場所（見積書に出る箇所だけ） */
export function shinseiPhotos(job: Pick<Job, 'places'>, rates: EstimateRates): Record<number, string> {
  const out: Record<number, string> = {};
  for (const [n, p] of photoPlacesOf(job, rates)) out[n] = p.name.trim();
  return out;
}

/** 写真番号 → その番号の箇所（同じ番号の箇所が2つあれば、先の箇所） */
function photoPlacesOf(job: Pick<Job, 'places'>, rates: EstimateRates): Map<number, Place> {
  const photos = photoNumbers(job, rates);
  const out = new Map<number, Place>();
  for (const p of job.places) {
    const n = photos.get(p.id);
    if (n !== undefined && !out.has(n)) out.set(n, p);
  }
  return out;
}

/**
 * 改修前日付・改修後日付（写真の用紙の撮影日。申請書の一覧の「改修前日付・改修後日付」）：写真番号の順で最初に入っている日付。
 * 入っていなければ、改修前は当日・改修後は空（ユーザーの指示「改修前は当日デフォルト」「改修後はデフォルト空白」。
 * 日付入り写真を入れると、その写真の日付が箇所に入る＝こちらが優先。2026-10-22）
 */
export function photoDay(job: Pick<Job, 'places'>, rates: EstimateRates, slot: 'before' | 'after', today = todayIso()): string {
  return firstPhotoDay(job, rates, slot) || (slot === 'before' ? today : '');
}

/** 写真番号の順で最初に入っている撮影日（見積書に出る箇所だけ）。なければ空（理由書の現地確認日も、申請書と同じ箇所の日付にする） */
export function firstPhotoDay(job: Pick<Job, 'places'>, rates: EstimateRates, slot: 'before' | 'after'): string {
  return (
    [...photoPlacesOf(job, rates)]
      .sort(([a], [b]) => a - b)
      .map(([, p]) => p.photoDates?.[slot])
      .find((d) => !!d) ?? ''
  );
}

/** 写真番号 → 改修前・改修後の日付：その箇所に入っている日付（その写真の日付）、なければ photoDay（写真のまだない枠も同じ日付） */
function photoDatesOf(job: Pick<Job, 'places'>, rates: EstimateRates, today: string): Record<number, PlacePhotos> {
  const day = {before: photoDay(job, rates, 'before', today), after: photoDay(job, rates, 'after', today)};
  const out: Record<number, PlacePhotos> = {};
  for (const [n, p] of photoPlacesOf(job, rates)) {
    const d: PlacePhotos = {};
    for (const slot of ['before', 'after'] as const) {
      const v = p.photoDates?.[slot] || day[slot];
      if (v) d[slot] = v;
    }
    if (d.before || d.after) out[n] = d;
  }
  return out;
}

/**
 * 改修費用は見積書の金額と連動する（ユーザーの指示「改修予定費用のところが、自分で作った見積もりの金額が連動するように」）。
 * 苅田町・行橋市の申請書は「改修予定費用」＝見積書の合計（税込）。みやこ町・広域連合は「改修費用（介護保険対象分）」＝見積書の介護保険対象分の合計（税込）
 */
export const costIsTotal = (insurer: Insurer | '') => insurer === 'kanda' || insurer === 'yukuhashi' || insurer === 'fukuoka' || insurer === 'kurume' || insurer === 'oita'; // 大分市は「改修費用見積額」（対象分・対象外分は別の欄） // 久留米市は記入例「見積書と同じ金額を記載してください」 // 福岡市の改修予定費用・改修費用も合計（対象外の工事も含めてよい。提出書類チェックシート）

/** 改修費用：手で入れた金額、なければ見積書の金額（costIsTotal）。見積書がなければ null */
export function shinseiCost(job: Job, s: EstimateSettings): number | null {
  if (job.shinsei?.cost != null) return job.shinsei.cost;
  const t = estimateTotals(job, s);
  return (costIsTotal(jobInsurer(job)) ? t.all.total : t.target.total) || null;
}

/**
 * 申請書の介護保険の金額（支給予定金額・委任状の保険給付額・飯塚市の請求書など）：改修費用を申請書の欄で手で入れてあれば、その金額から
 * （苅田町・行橋市の改修予定費用は見積書の合計なので、見積書の介護保険の対象外の分を引く）。入れていなければ見積書の介護保険の対象から（careAmounts）。
 * 前は手で入れた改修費用を見ず、見積書がないと空・見積書とちがう費用を入れると給付額だけ見積書のままだった（2026-11-08 のデバッグ）
 */
export function shinseiCare(job: Job, s: EstimateSettings): ReturnType<typeof careAmounts> {
  const c = careAmounts(job, s);
  const typed = job.shinsei?.cost;
  if (typed == null || !Number.isFinite(typed)) return c;
  const excluded = costIsTotal(jobInsurer(job)) ? Math.max(0, c.t.all.total - c.t.target.total) : 0;
  const covered = Math.min(Math.max(0, Math.round(typed) - excluded), housingLimit(job));
  const share = c.ratio ? Math.ceil((covered * c.ratio) / 10) : 0;
  return {...c, covered, share, benefit: c.ratio ? covered - share : 0};
}

/** 日付 → 「令和8年11月5日」（申請書の日付の欄） */
export function reiwaText(iso: string): string {
  const r = reiwa(iso);
  return r ? `令和${r.y === 1 ? '元' : r.y}年${r.m}月${r.d}日` : '';
}

/** 委任状の保険給付額の欄の文字（「円」の前まで）：18pt で円の右の端が原本の 11pt のときと同じ所に来るよう、前にすき間。0 なら ''（原本のまま） */
function proxyAmount(benefit: number): string {
  if (benefit <= 0) return '';
  const amount = benefit.toLocaleString('ja-JP');
  return '　'.repeat(Math.max(1, Math.round((PROXY_AMOUNT_EM * 11) / PROXY_AMOUNT_PT - 1 - emOf(amount)))) + amount;
}

/** 改修施工者（受任者。福岡市の申請書）に書く会社・営業所（住宅改修のアプリの設定。請求書の発行元と同じ） */
export type BuilderSettings = Partial<Pick<Settings, 'company' | 'officeName' | 'manager' | 'postal' | 'address' | 'tel' | 'entrustRegNo' | 'builders' | 'applicationStaff' | 'applicationMobile' | 'applicationAccounts' | 'applicationOffice'>> & {builderKey?: string};

/**
 * 番号を様式の「－」で分けた欄に分ける（北九州市の郵便番号「〒802－0001」・電話番号「093－000－0000」）：「-」で区切られていればその区切り、
 * なければ郵便番号は3けたと4けた。n 個より多く区切られていたら、のこりは最後の欄にまとめる。区切れなければ最初の欄に全部
 */
export function splitNumber(text: string, n: number, zip = false): string[] {
  const v = text.normalize('NFKC').replace(/[‐－ー−―]/g, '-').trim();
  let parts = v.split(/\s*-\s*/).filter(Boolean);
  // ハイフンでなく空白・かっこで区切って打った番号（「0930 22 1234」「0930(22)1234」「(0930)22-1234」）も分ける（前は1つ目のマスに全部入った）
  if (parts.length < n && /^[\d\s()-]+$/.test(v) && /[\s()]/.test(v)) parts = v.split(/[\s()-]+/).filter(Boolean);
  if (parts.length === 1 && zip && /^\d{7}$/.test(v)) parts = [v.slice(0, 3), v.slice(3)];
  if (parts.length < 2) return [v, ...Array(n - 1).fill('')];
  const head = parts.slice(0, n - 1);
  return [...head, parts.slice(n - 1).join('-'), ...Array(Math.max(0, n - parts.length)).fill('')].slice(0, n);
}

/** 日付 → 令和の年・月・日（「令和　8」の年の欄・月・日の欄。福岡市の完了届出書の着工日・完成日） */
function reiwaParts(iso: string): [string, string, string] {
  const r = reiwa(iso);
  return r ? [r.y === 1 ? '元' : String(r.y), String(r.m), String(r.d)] : ['', '', ''];
}

/**
 * 申請書に書く会社の欄（施工者・受任者・申請者）の営業所と所長：保険者（と区・市町村）の営業所（shinseiOffice.ts。ユーザーの指示「大分の申請書は、大分営業所…
 * こちらの該当営業所と所長にする」2026-11-05）。決まりのない保険者は設定のまま。見積書・請求書の発行元は変えない
 */
export function shinseiSettings<T extends BuilderSettings>(job: Job, s: T): T {
  // （株）イヤーズ デモアプリは下請けなので、施工業者は選んだ元請け（shinseiOffice.ts の withPrime。2026-11-12）
  if (DEMO) return withPrime(s, job.shinsei?.builderOffice ?? '');
  const fixedOffice = fixedApplicationOffice(job);
  if (fixedOffice) {
    const office = OFFICES.find((o) => o.name === fixedOffice);
    if (office) return {...s, company: COMPANY_NAME, officeName: office.name, builderKey: office.name, manager: office.manager, postal: office.postal, address: office.address, tel: office.tel};
  }
  const current = (s.officeName ?? '').trim();
  // 申請書の画面で施工業者を選んでいれば、その営業所（ユーザーの指示「施工業者名は…行橋、小倉南、小倉、八幡東、八幡西にする。それぞれリストから選択、
  // 追加もできる」2026-11-11）。足した営業所は会社名も（入れていれば）
  // 設定の営業所のままなら、設定の所長・住所（設定の画面で直したもの）を使う。替えるときだけ営業所の一覧から（withBuilder）
  return withBuilder(s, (job.shinsei?.builderOffice ?? '').trim() || shinseiAutoOffice(job, current) || s.applicationOffice || '');
}

/** 施工業者を選んでいないときの営業所：保険者（と区・市町村）の営業所。決まりのない保険者は空（設定の営業所のまま） */
export function shinseiAutoOffice(job: Job, current: string): string {
  const insurer = jobInsurer(job);
  const info: ShinseiInfo = {...NO_SHINSEI, ...job.shinsei};
  const area = insurerAreaName(insurer, insurerNoOf(insurer, job.address, info.insurerNo.normalize('NFKC').replace(/\D/g, '')));
  return shinseiOfficeName(insurer, area, current) ?? '';
}

export function shinseiValues(job: Job, settings: EstimateSettings & BuilderSettings, today = todayIso()): ShinseiValues {
  const s = shinseiSettings(job, settings);
  const info: ShinseiInfo = {...NO_SHINSEI, ...job.shinsei};
  const cost = shinseiCost(job, s);
  const t = (v: string) => v.normalize('NFKC').trim();
  const ward = fukuokaWard(job.address);
  const [startY, startM, startD] = reiwaParts(info.start);
  const [endY, endM, endD] = reiwaParts(info.end);
  const cardInsurer = t(info.insurerNo).replace(/\D/g, '');
  const [zipA, zipB] = splitNumber(t(info.zip), 2, true);
  // 電話番号はハイフンなしで保存してあっても、市外局番などで分けて書く（tel.ts。分けないとマスの1つ目に全部入る）
  const phone = telWithHyphens(t(info.phone));
  const [telA, telB, telC] = splitNumber(phone, 3);
  const [telHead, telTail] = splitNumber(phone, 2);
  const postal = t(s.postal ?? '');
  // 会社の電話も、設定にハイフンなしで入れてあれば分けて書く（久留米市の「℡（0942）72－8822」。前は「℡（0942728822）－」になった）
  const builderTel = telWithHyphens(t(s.tel ?? ''));
  const registeredStaff = DEMO ? '' : (settings.applicationStaff ?? '').trim();
  const staffName = job.staff.trim() || registeredStaff;
  const nameKey = (name: string) => name.normalize('NFKC').replace(/\s+/g, '');
  const staffContactTel = registeredStaff && nameKey(staffName) === nameKey(registeredStaff)
    ? telWithHyphens((settings.applicationMobile ?? '').trim()) || builderTel
    : builderTel;

  const [builderTelA, builderTelB, builderTelC] = splitNumber(builderTel, 3);
  const care = shinseiCare(job, s);
  const benefit = care.benefit;
  const kinds = shinseiKinds(job, s);
  const totals = estimateTotals(job, s);
  const estimated = totals.all.total > 0; // 見積書がある（介護保険対象分・対象外分は見積書から）
  const zen = (n: string) => n.replace(/[0-9]/g, (d) => String.fromCharCode(d.charCodeAt(0) + 0xfee0));
  const careNo = (head: string) => (info.care.startsWith(head) ? zen(info.care.slice(head.length)) : '');
  const rShort = (iso: string) => ((r) => (r ? `R${r.y}・${r.m}・${r.d}` : 'R　・　・'))(reiwa(iso));
  const term = !!(info.careFrom || info.careTo);
  const insurer = jobInsurer(job);
  const account = !DEMO && s.officeName && settings.applicationAccounts && Object.hasOwn(settings.applicationAccounts, s.officeName)
    ? settings.applicationAccounts[s.officeName] : undefined;
  return {
    ...(insurer && account ? {applicationBank: {insurer, account}} : {}),
    name: job.customer.trim(),
    address: job.address.trim(),
    insuredNo: job.insuredNo,
    // 選んだ保険者番号（介護保険証から読んだ番号も）、なければ住所の市町村・区から（insurerNumbers.ts。福岡市は区・広域連合は構成市町村）
    insurerNo: insurerNoOf(jobInsurer(job), job.address, cardInsurer),
    entrustRegNo: t(s.entrustRegNo ?? '').replace(/\D/g, ''),
    // 施工業者の営業所の事業所番号・受領委任契約番号（申請書の画面で足した営業所は、そこで入れた事業所番号）
    providerNo: builderOffice(s.builderKey ?? s.officeName ?? '', s.builders)?.jigyoshoNo ?? '',
    juryoNo: builderOffice(s.builderKey ?? s.officeName ?? '', s.builders)?.juryoNo ?? '',
    works: shinseiWorks(job, s),
    kinds,
    kindNames: KINDS.map((_, i) => [...new Set(workItems(job, s).filter((w) => w.kind === i + 1 && w.line).map((w) => w.name).filter(Boolean))]),
    kindPlaces: KINDS.map((_, i) => workItems(job, s).filter((w) => w.kind === i + 1 && w.line).map((w) => w.name.trim()).filter(Boolean)),
    photos: shinseiPhotos(job, s),
    photoKinds: Object.fromEntries([...photoPlacesOf(job, s)].map(([n, p]) => [n, p.kind])),
    photoDates: photoDatesOf(job, s, today),
    photoNotes: Object.fromEntries([...photoPlacesOf(job, s)].map(([n, p]) => [n, photoNoteLines(p)] as const).filter(([, lines]) => lines.length > 0)),
    photoMemos: Object.fromEntries([...photoPlacesOf(job, s)].map(([n, p]) => [n, photoMemoLines(p, kindNamesOf(job))] as const).filter(([, lines]) => lines.length > 0)),
    kindTexts: kindNamesOf(job),
    marks: {gender: info.gender, era: eraOf(info), care: info.care, renovated: info.renovated}, // 元号は選んでいなければ昭和
    texts: {
      kana: info.kana.trim(),
      zip: t(info.zip),
      phone,
      owner: info.owner.trim(),
      relation: info.relation.trim(),
      reasonOffice: info.reasonOffice.trim(),
      reasonName: info.reasonName.trim(),
      era: eraOf(info),
      y: t(info.birthY),
      m: t(info.birthM),
      d: t(info.birthD),
      start: reiwaText(info.start),
      end: reiwaText(info.end),
      cost: cost ? cost.toLocaleString('en-US') : '',
      address: job.address.trim(), // 委任状の委任者の住所（「住所＋すき間」の1つの欄に書く）
      benefit: proxyAmount(care.benefit), // 委任状の保険給付額（すき間＋金額。円は書き方の方）
      name: job.customer.trim(),
      ward: ward?.ward ?? '',
      street: ward?.street ?? '',
      startY,
      startM,
      startD,
      endY,
      endM,
      endD,
      builder: [s.company?.trim(), s.officeName?.trim()].filter(Boolean).join('　'),
      builderZip: t(s.postal ?? ''),
      builderAddress: (s.address ?? '').trim(),
      builderTel,
      staffContactTel,
      // 代表者氏名：「所長　氏名」（特定福祉用具の申請書と同じ）。前は請求書と同じ「○○営業所所長　氏名」にしていたが、すぐ上（左）の名称に営業所があり、
      // 北九州市の事前届出書の代表者名の狭い欄で字がとても小さくなった（ユーザーの指示「委任状の…社長名…はみ出し…文字が極端に小さくなってないか」2026-11-02）
      builderRep: s.manager?.trim() ? `所長　${s.manager.trim()}` : '',
      zipA,
      zipB,
      telA,
      telB,
      telC,
      telHead,
      telTail,
      builderZipAddress: [postal && `〒${postal}`, (s.address ?? '').trim()].filter(Boolean).join('　'),
      builderTelA,
      builderTelB,
      builderTelC,
      manager: staffName || (s.manager ?? '').trim(), // 施工業者の担当者名：様邸の担当（なければ設定の所長）
      bizNo: builderOffice(s.builderKey ?? s.officeName ?? '', s.builders)?.jigyoshoNo ?? '',
      insured: padInsuredNo(job.insuredNo),
      benefitYen: benefit > 0 ? benefit.toLocaleString('en-US') : '',
      age: ((a) => (a ? `（${a}歳）` : ''))(ageOn(eraOf(info), info.birthY, info.birthM, info.birthD, today)), // 生年月日がなければ「（　歳）」ごと書かない
      cityRest: cityRest(job.address, jobInsurer(job)),
      burden1: info.burden === '1' ? '■' : '',
      burden2: info.burden === '2' ? '■' : '',
      burden3: info.burden === '3' ? '■' : '',
      sameLeft: info.reasonOffice.trim() || info.reasonName.trim() ? '同左 ： ■ （上記記載は不要）' : '',
      coveredYen: care.covered > 0 ? care.covered.toLocaleString('en-US') : '',
      shareYen: benefit > 0 ? care.share.toLocaleString('en-US') : '', // 負担割合を選んでいなければ書かない（Ｂと同じ）
      careS: careNo('要支援'),
      careK: careNo('要介護'),
      careTerm: term ? `${reiwaText(info.careFrom) || '令和　　年　　月　　日'}　～　${reiwaText(info.careTo) || '令和　　年　　月　　日'}` : '',
      careTermR: term ? `${rShort(info.careFrom)}～${rShort(info.careTo)}` : '',
      targetYen: estimated ? totals.target.total.toLocaleString('en-US') : '',
      excludedYen: estimated ? Math.max(0, (cost ?? totals.all.total) - totals.target.total).toLocaleString('en-US') : '',
      reasonTel: (job.riyu?.tel ?? '').normalize('NFKC').trim(),
      builderShort: [s.company?.trim().replace(/株式会社/, '㈱'), s.officeName?.trim()].filter(Boolean).join('\n'),
      staff: job.staff.trim(),
      claimYen: benefit > 0 ? `￥${benefit}` : '',
      placeLines: [...new Set(workItems(job, s).filter((w) => w.line).map((w) => w.name.trim()).filter(Boolean))].join('\n'),
      // 負担割合を選んでいないとき（保険給付額がない）は、個人負担額・総合計も書かない（公費負担額と合わない数を書かない）
      selfYen: benefit > 0 && cost ? Math.max(0, cost - benefit).toLocaleString('en-US') : '',
      totalYen: benefit > 0 && cost ? cost.toLocaleString('en-US') : '',
      builderZipDigits: ((d) => (d.length === 7 ? d : ''))(t(s.postal ?? '').replace(/\D/g, '')),
    },
    cost,
    start: info.start,
    end: info.end,
    ...(jobInsurer(job) === 'iizuka' ? {lines: sheetLines(job, s)} : {}),
    office: {
      company: (s.company ?? '').trim(),
      name: (s.officeName ?? '').trim(),
      address: (s.address ?? '').trim().replace(/^福岡県/, ''), // 原本は県を書いていない
      tel: t(s.tel ?? ''),
      manager: (s.manager ?? '').trim().replace(/\s+/g, '　'),
    },
  };
}

// ---------------------------------------------------------------- 飯塚市の内訳書（見積書の明細を1行ずつ）
// ユーザーの答え「内訳書はいります」（2026-11-03。飯塚市の「内訳書　様式」6788.xls。前は見積書のタブの表だけ）。
// 様式の注意書き「材料費（原則部材ごと）と施工費を工事項目毎に明記」「改修箇所・改修の種類欄は番号を記入」のとおり、見積書（印刷と同じ行）を1行ずつ：
// 改修場所は「①玄関」〜「⑩その他」の番号と名前、改修の種類は「①手すり」〜「⑥付帯工事」、内容は「（材）」「（手）」を頭に、全体分の数量・単位・単価・金額、
// 写真番号、介護保険の対象なら左記のうち介護保険対象工事の改修の種類・数量・単位・金額、備考は定価等。明細のあとに小計・諸経費・消費税・合計の行（見積書と同じ金額）

/** 飯塚市の内訳書の改修場所の番号（様式の見出し「①玄関②廊下　③居間④寝室　⑤台所⑥脱衣室　⑦浴室⑧トイレ　⑨屋外⑩その他」） */
const IIZUKA_PLACES: [number, RegExp][] = [
  [9, /屋外|道路|アプローチ|庭|門|外構|駐車|ポーチ/],
  [1, /玄関/],
  [2, /廊下/],
  [3, /居間|居室|リビング|食堂/],
  [4, /寝室/],
  [5, /台所|キッチン/],
  [6, /脱衣|洗面/],
  [7, /浴室|風呂/],
  [8, /トイレ|便所/],
];
export function iizukaPlace(name: string): string {
  const n = name.normalize('NFKC').trim();
  const no = IIZUKA_PLACES.find(([, re]) => re.test(n))?.[0] ?? 10;
  return `${circled(no)}${n}`;
}
/** 飯塚市の内訳書の改修の種類（様式の見出し。③滑り防止＝床材の変更） */
const IIZUKA_KINDS = ['①手すり', '②段差解消', '③滑り防止', '④引き戸等へ', '⑤洋式便器', '⑥付帯工事'];

/** 内訳書の行：見積書（印刷と同じ行。空白の行はのぞく）と、小計・諸経費・消費税・合計。見積書に行がなければ [] */
export function sheetLines(job: Job, s: EstimateSettings): SheetLine[] {
  const lines = formLines(job, {...s, estimateHourRate: 0}, 'yukuhashi').filter((l) => !l.blank);
  if (lines.length === 0) return [];
  const names = new Map(job.places.map((p) => [p.id, p.name]));
  const out: SheetLine[] = lines.map((l) => {
    const open = !l.isWork && l.qty === 0; // 数を入れていない部材（数量・金額は書かない）
    const qty: CellValue = open ? '' : l.qty;
    const amount: CellValue = open ? '' : l.amount;
    const kind = IIZUKA_KINDS[l.kind - 1] ?? '';
    const target = !l.excluded;
    return {
      place: iizukaPlace(names.get(l.placeId) ?? l.placeName),
      kind,
      text: `${l.isWork ? '（手）' : '（材）'}${l.text.replace(/\s*\n\s*/g, ' ')}`,
      qty,
      unit: l.unit,
      price: l.unitPrice,
      amount,
      photo: l.photo > 0 ? circled(l.photo) : '',
      tkind: target ? kind : '',
      tqty: target ? qty : '',
      tunit: target ? l.unit : '',
      tamount: target ? amount : '',
      note: lineNote(l, 'yukuhashi', 0).join('\n'), // 切って使う部材は「定価20,000円（4m）×0.8」と「600mm÷4000mm＝0.15」の2行
    };
  });
  const t = estimateTotals(job, s);
  const sum = (text: string, all: number, target: number): SheetLine => ({
    place: '', kind: '', text, qty: '', unit: '', price: '', amount: all, photo: '', tkind: '', tqty: '', tunit: '', tamount: target, note: '',
  });
  out.push(sum('小計', t.all.subtotal, t.target.subtotal), sum('諸経費', t.all.overhead, t.target.overhead), sum('消費税', t.all.tax, t.target.tax), sum('合計', t.all.total, t.target.total));
  return out;
}

/** 内訳書の表の行の値（番地 → 値）と、見せる行の数（ページの行の数ずつ。1ページ分は残す） */
function sheetLineCells(sheet: ShinseiSheet, v: ShinseiValues): {cells: Map<string, CellValue>; shown: number} {
  const cells = new Map<string, CellValue>();
  const t = sheet.lines;
  if (!t) return {cells, shown: 0};
  const cap = t.perPage * t.pages;
  // 行が多くて入りきらないときも、終わりの小計・諸経費・消費税・合計（sheetLines の最後の4行）は残し、明細の方を削る
  // （前は前から切っていたので、60行を超えると消費税・合計が内訳書から消えた）
  const all = v.lines ?? [];
  const tail = all.length > cap && all.length >= 4 && all[all.length - 1].text === '合計' ? 4 : 0;
  const lines = all.length > cap ? [...all.slice(0, cap - tail), ...all.slice(all.length - tail)] : all;
  lines.forEach((line, i) => {
    for (const [key, col] of Object.entries(t.cols) as [keyof SheetLine, string][]) {
      const value = line[key];
      if (value !== '') cells.set(`${col}${t.first + i}`, value);
    }
  });
  const shown = Math.min(cap, Math.max(1, Math.ceil(lines.length / t.perPage)) * t.perPage);
  return {cells, shown};
}

/** 行を隠す（from〜to 行。内訳書の使わない行） */
function hideRows(files: Files, sheet: string, from: number, to: number): void {
  const path = sheetPaths(files).get(sheet);
  if (!path || !files[path] || from > to) return;
  const xml = strFromU8(files[path]).replace(/<row\b[^>]*?\br="(\d+)"[^>]*>/g, (tag, r: string) => {
    const n = Number(r);
    if (n < from || n > to) return tag;
    const clean = tag.replace(/\shidden="[^"]*"/, '');
    return clean.replace(/^<row\b/, '<row hidden="1"');
  });
  files[path] = strToU8(xml);
}

/** この保険者の申請書で丸で囲む項目（申請書を作るときに選んでもらう） */
export function shinseiMarkKeys(insurer: Insurer): (keyof ShinseiMarks)[] {
  const keys = new Set((SHINSEI[insurer]?.sheets ?? []).flatMap((s) => (s.marks ?? []).flatMap((m) => ('key' in m ? [m.key] : []))));
  return MARK_KEYS.filter((k) => keys.has(k));
}

/**
 * 被保険者番号を確定したとき（Enter・欄を離れたとき）の番号：数字だけにして右に詰め、空いた左は 0 で10けたに
 * （ユーザーの指示「確定をおこなったら、番号はみぎずめで、自動的に0がはいる」）。数字がなければ打ったまま、10けたより長ければ数字のまま
 */
export function padInsuredNo(v: string, n = 10): string {
  // 「H」で始まる番号（生活保護の40〜64歳の方の番号）は H を残す（前は H を消して 0 にしていた 2026-12-13 のデバッグ）
  const h = /^H(\d{1,9})$/.exec(v.normalize('NFKC').replace(/[\s-]/g, '').toUpperCase());
  if (h && n === 10) return `H${h[1].padStart(9, '0')}`;
  const digits = v.normalize('NFKC').replace(/\D/g, '');
  if (!digits) return v.trim();
  return digits.length >= n ? digits : digits.padStart(n, '0');
}

/** 被保険者番号を10マスに（数字だけ。右に寄せ、空いた左のマスは 0。10けたなら全部のマス） */
export function insuredBoxes(insuredNo: string, n = 10): string[] {
  const h = /^H(\d{1,9})$/.exec(insuredNo.normalize('NFKC').replace(/[\s-]/g, '').toUpperCase());
  if (h && n === 10) return ['H', ...h[1].padStart(9, '0')];
  const digits = insuredNo.normalize('NFKC').replace(/\D/g, '').slice(-n);
  // 空いた左のマスは 0 で埋める（ユーザーの指示「5桁なら、残りの空白部分は0でうめる」）。番号がなければ空のまま
  return digits ? [...digits.padStart(n, '0')] : Array.from({length: n}, () => '');
}

/** ファイル名：「山田花子様住宅改修申請書.xlsx」（ユーザーの指示、2026-10-22。見積書は「…様住宅改修見積書.xlsx」）。保険者・作成日は付けない（引数は前の呼び方のまま） */
export function shinseiFileName(_map: Pick<ShinseiMap, 'title'> | null, job: Pick<Job, 'customer'>, _date?: string): string {
  return `${customerFilePart(job.customer)}住宅改修申請書.xlsx`;
}

// ---------------------------------------------------------------- Excel（xlsx）の中身を書きかえる

/** 開いた xlsx の中身（ファイルの名前 → 中身）。書きかえるときは中身を置きかえる（もとの Uint8Array は変えない＝原本を覚えておいて何度も使える） */
export type Files = Record<string, Uint8Array>;

// 改行は &#10; で書く（そのままの改行は LibreOffice などが読み飛ばし、1行につながる。Excel はどちらでも改行する）。
// XML に書けない制御文字は消す（Word・PowerPoint の Shift+Enter の改行 U+000B・改ページ U+000C は改行にする）。
// 残すと Excel が「修復しますか」と聞いて、その欄の中身を捨てる
const esc = (s: string) =>
  s
    .replace(/[\v\f]/g, '\n')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r?\n/g, '&#10;');
export const unesc = (s: string) =>
  s.replace(/&(lt|gt|quot|apos|amp|#(\d+)|#x([0-9a-f]+));/gi, (m, name: string, dec?: string, hex?: string) =>
    dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : ({lt: '<', gt: '>', quot: '"', apos: "'", amp: '&'} as Record<string, string>)[name.toLowerCase()] ?? m,
  );

// 原本から読んだもの（シートの場所・共有の文字・書式）は、ファイルの中身ごとに覚えておく（プレビューで打つたびに読み直さない）
const pathCache = new WeakMap<Uint8Array, Map<string, string>>();
const sharedCache = new WeakMap<Uint8Array, string[]>();

/** シート名 → シートのファイル（xl/worksheets/sheet1.xml） */
export function sheetPaths(files: Files): Map<string, string> {
  const key = files['xl/workbook.xml'];
  if (!key) return new Map();
  const cached = pathCache.get(key);
  if (cached) return cached;
  const out = readSheetPaths(files);
  pathCache.set(key, out);
  return out;
}

function readSheetPaths(files: Files): Map<string, string> {
  const wb = strFromU8(files['xl/workbook.xml']);
  const rels = strFromU8(files['xl/_rels/workbook.xml.rels']);
  const targets = new Map<string, string>();
  for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /\bId="([^"]+)"/.exec(m[0])?.[1];
    const target = /\bTarget="([^"]+)"/.exec(m[0])?.[1];
    if (id && target) targets.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target}`);
  }
  const out = new Map<string, string>();
  for (const m of wb.matchAll(/<sheet\b[^>]*>/g)) {
    const name = /\bname="([^"]*)"/.exec(m[0])?.[1];
    const id = /\br:id="([^"]+)"/.exec(m[0])?.[1];
    const path = id ? targets.get(id) : undefined;
    if (name !== undefined && path) out.set(unesc(name), path);
  }
  return out;
}

const cellRe = (ref: string) => new RegExp(`<c r="${ref}"(?=[\\s/>])([^>]*?)(?:/>|>([\\s\\S]*?)</c>)`);

/** 欄に入れる値：文字、または数（金額・日付の数。欄の表示形式で出る） */
type CellValue = string | number;

/** 欄に文字（数）を入れる（書式＝s はそのまま。空なら値を消す）。欄がなければ、その行に列の順で足す */
export function setCell(xml: string, ref: string, text: CellValue): string {
  const style = (attrs: string) => /\ss="\d+"/.exec(attrs)?.[0] ?? '';
  const make = (attrs: string) =>
    typeof text === 'number'
      ? `<c r="${ref}"${style(attrs)}><v>${text}</v></c>`
      : text === ''
        ? `<c r="${ref}"${style(attrs)}/>`
        : `<c r="${ref}"${style(attrs)} t="inlineStr"><is><t xml:space="preserve">${esc(text)}</t></is></c>`;
  const found = cellRe(ref).exec(xml);
  if (found) return xml.slice(0, found.index) + make(found[1]) + xml.slice(found.index + found[0].length);
  const [, col, row] = /^([A-Z]+)(\d+)$/.exec(ref) ?? [];
  const cell = make('');
  const rowRe = new RegExp(`<row r="${row}"(?=[\\s/>])([^>]*?)(/>|>([\\s\\S]*?)</row>)`);
  const r = rowRe.exec(xml);
  if (r) {
    if (r[2] === '/>') return xml.slice(0, r.index) + `<row r="${row}"${r[1]}>${cell}</row>` + xml.slice(r.index + r[0].length);
    const inner = r[3] ?? '';
    const after = [...inner.matchAll(/<c r="([A-Z]+)\d+"/g)].find((c) => colNum(c[1]) > colNum(col));
    const at = after?.index ?? inner.length;
    const head = r.index + r[0].indexOf('>') + 1;
    return xml.slice(0, head + at) + cell + xml.slice(head + at);
  }
  // 行もない：行の番号の順に足す
  const rows = [...xml.matchAll(/<row r="(\d+)"/g)];
  const next = rows.find((m) => Number(m[1]) > Number(row));
  const newRow = `<row r="${row}">${cell}</row>`;
  if (next?.index !== undefined) return xml.slice(0, next.index) + newRow + xml.slice(next.index);
  if (xml.includes('<sheetData/>')) return xml.replace('<sheetData/>', `<sheetData>${newRow}</sheetData>`);
  return xml.replace('</sheetData>', `${newRow}</sheetData>`);
}

/**
 * 転記した欄をそのまま参照する式（=J7、=事前申請書!J7 など）の、保存しておく答えを同じ値にする
 * （Excel は開いたときに計算し直すが、スマホのプレビューなどは保存してある答えを出すため）
 */
/**
 * 欄をそのまま参照する式（=J7、=事前申請書!J7、空なら空にする =IF(承認届出書!I5="","",承認届出書!I5)（みやこ町））の、参照する先のシートと番地。
 * name は式のあるシート。そのほかの式は null
 */
export function formulaRef(formula: string, name: string): {sheet: string; ref: string; iff: boolean} | null {
  const text0 = unesc(formula).trim();
  const iff = /^IF\((.+?)="","",(.+)\)$/.exec(text0);
  const refText = iff && iff[1].trim() === iff[2].trim() ? iff[1].trim() : text0;
  const m = /^(?:'?([^'!]+)'?!)?\$?([A-Z]+)\$?(\d+)$/.exec(refText);
  return m ? {sheet: (m[1] ?? name).trim(), ref: `${m[2]}${m[3]}`, iff: !!iff} : null;
}

function updateRefs(files: Files, paths: Map<string, string>, sheet: string, values: Map<string, CellValue>) {
  for (const [name, path] of paths) {
    const xml = files[path] ? strFromU8(files[path]) : null;
    if (xml === null) continue;
    let changed = false;
    const next = xml.replace(/<c r="([A-Z]+\d+)"([^>]*?)>(<f>([^<]*)<\/f>)(?:<v>[^<]*<\/v>|<v\/>)?<\/c>/g, (all, ref: string, attrs: string, f: string, formula: string) => {
      const m = formulaRef(formula, name);
      const iff = m?.iff;
      const target = m && m.sheet === sheet.trim() ? m.ref : null;
      if (!target || !values.has(target)) return all;
      const text = values.get(target) ?? '';
      changed = true;
      const rest = attrs.replace(/\st="[^"]*"/, '');
      if (typeof text === 'number') return `<c r="${ref}"${rest}>${f}<v>${text}</v></c>`;
      if (text === '') return iff ? `<c r="${ref}"${rest} t="str">${f}<v></v></c>` : `<c r="${ref}"${rest}>${f}<v>0</v></c>`;
      return `<c r="${ref}"${rest} t="str">${f}<v>${esc(text)}</v></c>`;
    });
    if (changed) files[path] = strToU8(next);
  }
}

/** 欄に入れる値（番地 → 文字）を、原本のシートに書き込む。式の答え・Excel で開いたときの計算も合わせる */
function writeCells(files: Files, sheet: string, values: Map<string, CellValue>): void {
  const paths = sheetPaths(files);
  const path = paths.get(sheet);
  if (!path || !files[path]) throw new Error(`原本に「${sheet}」のシートがありません`);
  let xml = strFromU8(files[path]);
  for (const [ref, text] of values) xml = setCell(xml, ref, text);
  files[path] = strToU8(xml);
  updateRefs(files, paths, sheet, values);
}

/** 原本のシートの欄の文字を読む（写真貼付用紙の写真番号） */
function readCell(files: Files, sheet: string, ref: string): string {
  return readRaw(files, sheet, ref).trim();
}

/**
 * 原本の欄の文字（前後の空白もそのまま）。□を■にして書き直す欄は、頭の空白（字下げ）を残す
 * （前は readCell の trim で消え、福岡市の写真貼付台紙の「　　□便所」・飯塚市の「　　　□　①　手すりの取付」・久留米市の「 □ 段差の解消」の■が左にずれた）
 */
function readRaw(files: Files, sheet: string, ref: string): string {
  const path = sheetPaths(files).get(sheet);
  return path && files[path] ? cellText(strFromU8(files[path]), ref, sharedStrings(files)) : '';
}

/** 写真番号の欄の文字（①・1・(1)）→ 番号。なければ 0 */
function photoNumberOf(text: string): number {
  const c = /[①-⑳]/.exec(text);
  if (c) return circledNum(c[0]);
  const d = /\d{1,2}/.exec(text.normalize('NFKC'));
  return d ? Number(d[0]) : 0;
}

/** 1つのシートで欄に入れる値（番地 → 文字）。photo は写真貼付用紙の原本の写真番号 */
export function shinseiCells(sheet: ShinseiSheet, v: ShinseiValues, photo = 0): Map<string, CellValue> {
  const out = new Map<string, CellValue>();
  // 表題（平面図）は、氏名のないときは原本のまま
  if (sheet.name && !(sheet.nameFormat && !v.name)) out.set(sheet.name, sheet.nameFormat ? sheet.nameFormat.replace('{name}', v.name) : v.name);
  if (sheet.address) out.set(sheet.address, v.address);
  if (sheet.insuredNo) {
    const digits = insuredBoxes(v.insuredNo, sheet.insuredNo.length);
    sheet.insuredNo.forEach((ref, i) => out.set(ref, digits[i]));
  }
  if (sheet.works) out.set(sheet.works, v.works.join('\n'));
  sheet.kinds?.forEach((k, i) => {
    out.set(k.places, v.kinds[i]?.places ?? '');
    out.set(k.works, v.kinds[i]?.works.join('\n') ?? '');
  });
  if (sheet.kindCells) for (const [ref, text] of kindCellTexts(sheet.kindCells, v)) out.set(ref, text);
  if (sheet.insurerNo && v.insurerNo) sheet.insurerNo.forEach((ref, i) => out.set(ref, v.insurerNo[i] ?? ''));
  if (sheet.providerNo && v.providerNo !== undefined) {
    // 10けたそろっていなければ空のマス（原本の行橋営業所の番号を残さない）
    const ok = v.providerNo.length === sheet.providerNo.length;
    sheet.providerNo.forEach((ref, i) => out.set(ref, ok ? v.providerNo![i] : ''));
  }
  if (sheet.juryoNo && v.juryoNo !== undefined) {
    // 右に寄せる。分からない（空）・マスに入らないときは空のマス（原本の行橋営業所の番号を残さない）
    const d = v.juryoNo.replace(/\D/g, '');
    const pad = sheet.juryoNo.length - d.length;
    sheet.juryoNo.forEach((ref, i) => out.set(ref, d && pad >= 0 && i >= pad ? d[i - pad] : ''));
  }
  if (sheet.entrustRegNo && v.entrustRegNo) {
    // 右に寄せる（記入例は8けたで、左の2マスは斜線）
    const digits = v.entrustRegNo.slice(-sheet.entrustRegNo.length);
    const pad = sheet.entrustRegNo.length - digits.length;
    sheet.entrustRegNo.forEach((ref, i) => out.set(ref, i < pad ? '' : digits[i - pad]));
  }
  if (sheet.digits) {
    // 1マスに1字ずつ（右に寄せる・左から）。マスに入らない・空なら書かない（原本のまま）
    for (const d of sheet.digits) {
      const chars = [...(v.texts[d.key] ?? '')];
      if (!chars.length || chars.length > d.cells.length) continue;
      const pad = d.right ? d.cells.length - chars.length : 0;
      d.cells.forEach((ref, i) => out.set(ref, i >= pad && i - pad < chars.length ? chars[i - pad] : ''));
    }
  }
  if (sheet.photoPlace?.place) {
    const name = (photo > 0 && v.photos[photo]) || '';
    const format = sheet.photoPlace.placeFormat;
    // 書き方のある欄（久留米市の「工事箇所　：」）は、場所がなければ原本の見出しのまま
    if (!format) out.set(sheet.photoPlace.place, name);
    else if (name) out.set(sheet.photoPlace.place, format.replace('{place}', name));
  }
  if (sheet.photoPlace?.kind) out.set(sheet.photoPlace.kind, photo > 0 && v.photos[photo] !== undefined ? ((v.kindTexts ?? KINDS)[(v.photoKinds?.[photo] ?? 0) - 1] ?? '') : '');
  if (sheet.legend?.cell) out.set(sheet.legend.cell, v.works.join('\n'));
  for (const [ref, value] of sheetLineCells(sheet, v).cells) out.set(ref, value);
  for (const t of sheet.texts ?? []) {
    const value = textValue(t, v);
    if (value !== null) out.set(t.cell, value);
  }
  if (v.applicationBank) {
    const {values} = applicationBankCells(v.applicationBank.insurer, sheet.sheet, v.applicationBank.account);
    for (const [ref, value] of values) out.set(ref, value);
  }
  return out;
}

/** 書き方の欄（TextCell）に書く値。何も入れていなければ null＝原本の文字のまま（「本人との関係（　　　）」など） */
function textValue(t: TextCell, v: ShinseiValues): CellValue | null {
  const keys = placeholders(t.format);
  if (!keys.some((k) => v.texts[k])) return null;
  if (t.as === 'number') return v.cost;
  if (t.as === 'date') return excelDate(keys.includes('end') ? v.end : v.start) || null;
  return t.format.replace(/\{(\w+)\}/g, (_, k: keyof ShinseiTexts) => v.texts[k] || BLANK[k] || '');
}

/**
 * 改修の種類ごとに1つの欄（福岡市の改修の内容の5行）の文字：その種類の改修の内容の行（1行に1箇所）。⑥付帯工事の行は、最初に書いた種類の欄に足す
 * （付帯工事はその工事に付いてするもの）。何か書いたら、書かない欄は「－」（記載例と同じ）。何もなければ空（原本のまま）
 */
function kindCellTexts(cells: string[], v: ShinseiValues): [string, string][] {
  // 行の見出しが種類の名前（「手すりの取付け」）なので、箇所ごとの文字から種類の名前は外す（「①浴室　L=600mm H=800mm」）
  const names = v.kindTexts ?? KINDS;
  const lines = cells.map((_, i) => (v.kinds[i]?.works ?? []).map((l) => l.replace(`　${names[i]}`, '')));
  const extra = v.kinds.slice(cells.length).flatMap((k) => k.works);
  if (extra.length) lines[Math.max(0, lines.findIndex((l) => l.length > 0))].push(...extra);
  if (!lines.some((l) => l.length)) return cells.map((ref) => [ref, '']);
  return cells.map((ref, i) => [ref, lines[i].length ? lines[i].join('\n') : '－']);
}

/** そのほかの行の下げ幅を、書く欄の字体に合わせる（全角の字がみな同じ幅の字体＝行橋市の申請書の改修の内容のＭＳ 明朝。ほかはＭＳ Ｐゴシックの幅のまま） */
function hangCells(files: Files, sheet: ShinseiSheet, cells: Map<string, CellValue>): void {
  const path = sheetPaths(files).get(sheet.sheet);
  if (!path || !files[path]) return;
  let xml = '';
  for (const [ref, text] of cells) {
    if (typeof text !== 'string' || !text.includes('\n　')) continue;
    xml ||= strFromU8(files[path]);
    if (fixedPitch(cellStyle(files, xml, ref).font)) cells.set(ref, hangLines(text.split('\n'), true).join('\n'));
  }
}

/** ブックのテーマの日本語の字体（図形の文字の既定の字体。名前の書いていない図形の文字＝平面図の工事内容の枠はこの字体で出る） */
function themeFont(files: Files): string {
  const f = files['xl/theme/theme1.xml'];
  const minor = f ? (/<a:minorFont>([\s\S]*?)<\/a:minorFont>/.exec(strFromU8(f))?.[1] ?? '') : '';
  return unesc(/<a:font script="Jpan" typeface="([^"]*)"/.exec(minor)?.[1] ?? '');
}

/** 書き方の中の {名前} */
export const placeholders = (format: string) => [...format.matchAll(/\{(\w+)\}/g)].map((m) => m[1] as keyof ShinseiTexts);
/** 生年月日の一部だけ入れたときの空き（「昭和　23年　　月　　日生」） */
const BLANK: Partial<ShinseiTexts> = {y: '　　', m: '　　', d: '　　', reasonTel: '　　　　－　　　　－　　　　'}; // 連絡先は大分市の申請書の「（　－　－　）」

/** 日付（'YYYY-MM-DD'）→ Excel の日付の数（1900年1月1日＝1）。なければ 0 */
function excelDate(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? Math.round((Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - Date.UTC(1899, 11, 30)) / 86400000) : 0;
}

/** Excel の日付の数 → 'YYYY-MM-DD' */
function fromExcelDate(n: number): string {
  return n > 0 ? new Date(Date.UTC(1899, 11, 30) + n * 86400000).toISOString().slice(0, 10) : '';
}

/** 何も書いていない値（原本の欄を消すとき） */
export const EMPTY_SHINSEI: ShinseiValues = {
  name: '',
  address: '',
  insuredNo: '',
  insurerNo: '',
  works: [],
  kinds: KINDS.map(() => ({places: '', works: []})),
  photos: {},
  marks: NO_MARKS,
  texts: {
    kana: '',
    zip: '',
    phone: '',
    owner: '',
    relation: '',
    reasonOffice: '',
    reasonName: '',
    era: '',
    y: '',
    m: '',
    d: '',
    start: '',
    end: '',
    cost: '',
    address: '',
    benefit: '',
    name: '',
    ward: '',
    street: '',
    startY: '',
    startM: '',
    startD: '',
    endY: '',
    endM: '',
    endD: '',
    builder: '',
    builderZip: '',
    builderAddress: '',
    builderTel: '',
    staffContactTel: '',
    builderRep: '',
    zipA: '',
    zipB: '',
    telA: '',
    telB: '',
    telC: '',
    telHead: '',
    telTail: '',
    builderZipAddress: '',
    builderTelA: '',
    builderTelB: '',
    builderTelC: '',
    manager: '',
    bizNo: '',
    insured: '',
    benefitYen: '',
    age: '',
    cityRest: '',
    burden1: '',
    burden2: '',
    burden3: '',
    sameLeft: '',
    coveredYen: '',
    shareYen: '',
    careS: '',
    careK: '',
    careTerm: '',
    careTermR: '',
    targetYen: '',
    excludedYen: '',
    reasonTel: '',
    builderShort: '',
    staff: '',
    claimYen: '',
    placeLines: '',
    builderZipDigits: '',
    selfYen: '',
    totalYen: '',
  },
  cost: null,
  start: '',
  end: '',
};

/**
 * 原本（.xltx／.xlsx のバイト列）に転記した申請書（.xlsx）を作る。
 * 決めた欄のほかは原本のまま（シートを消したり、空欄を詰めたりしない）。テンプレート（.xltx）はふつうのブック（.xlsx）にする
 */
export function fillShinsei(template: Uint8Array, map: ShinseiMap, v: ShinseiValues): Uint8Array {
  return fillShinseiFiles(unzipSync(template), map, v);
}

/** 開いた原本（unzipSync したもの）に転記して、申請書（.xlsx）のバイト列にする。files は書きかえる（覚えておいた原本なら {...files} を渡す） */
export function fillShinseiFiles(files: Files, map: ShinseiMap, v: ShinseiValues): Uint8Array {
  fillFiles(files, map, v);
  // Excel で開いたときに式を計算し直す（事後申請書など）
  const wb = strFromU8(files['xl/workbook.xml']);
  if (/<calcPr\b(?![^>]*fullCalcOnLoad)/.test(wb)) files['xl/workbook.xml'] = strToU8(wb.replace(/<calcPr\b/, '<calcPr fullCalcOnLoad="1"'));
  const ct = strFromU8(files['[Content_Types].xml']);
  files['[Content_Types].xml'] = strToU8(ct.replace('spreadsheetml.template.main+xml', 'spreadsheetml.sheet.main+xml'));
  return zipSync(files, {level: 6});
}

/** 写真を貼る枠の重なりを見る印（写真番号・改修前／改修後・組）：同じ印の枠は最初の用紙だけに貼る */
const slotKey = (sheet: ShinseiSheet, photo: number, slot: 'before' | 'after') => `${photo}:${slot}:${sheet.photoPlace?.group ?? ''}`;

/**
 * 開いた原本（unzipSync したもの）のシートに転記する（Excel に保存するときと、画面のプレビューで同じ書き込みをする）。
 * ファイルの中身は置きかえるだけなので、原本を開いたものを {...files} で写してから渡せば、原本は何度でも使える
 */
/** その様式を書いて出すか（ShinseiSheet の when）。所有者が本人でない＝本人との関係が「本人」以外、関係がなければ所有者の名前が被保険者とちがう */
export function sheetWanted(sheet: Pick<ShinseiSheet, 'when'>, v: Pick<ShinseiValues, 'name' | 'texts'>): boolean {
  if (sheet.when !== 'ownerOther') return true;
  const relation = v.texts.relation.trim();
  const owner = v.texts.owner.replace(/[\s　]/g, '');
  return relation ? relation !== '本人' : !!owner && owner !== v.name.replace(/[\s　]/g, '');
}

export function fillFiles(files: Files, map: ShinseiMap, v: ShinseiValues): void {
  // 写真を貼った写真番号と枠（「3:before:」。同じ番号の用紙が2枚＝広域連合なら、最初の用紙だけに貼る。福岡市は施工前・完了が別の用紙。
  // 北九州市の改修後の写真は、組のちがう内容報告書（イメージ図）と完了報告書の両方に貼る＝slotKey）
  const pasted = new Set<string>();
  const copies = formulaCopies(files);
  for (const sheet of map.sheets) {
    if (!sheetWanted(sheet, v)) continue; // 決まりに合わない様式（所有者が本人のときの承諾書）は白紙のまま
    const photo = sheet.photoPlace ? photoNumberOf(readCell(files, sheet.sheet, sheet.photoPlace.photo)) : 0;
    const cells = shinseiCells(sheet, v, photo);
    for (const [ref, text] of photoBoxes(files, sheet, v, photo)) cells.set(ref, text);
    for (const [ref, text] of kindRowCells(files, sheet, v)) cells.set(ref, text);
    if (v.office) for (const [ref, text] of officeCells(files, sheet, v.office)) if (!cells.has(ref)) cells.set(ref, text);
    if (sheet.riyu && v.riyu) for (const [ref, text] of riyuSheetCells(files, sheet, v.riyu)) cells.set(ref, text);
    hangCells(files, sheet, cells);
    writeCells(files, sheet.sheet, cells);
    if (sheet.lines) {
      const {shown} = sheetLineCells(sheet, v);
      const last = sheet.lines.first + sheet.lines.perPage * sheet.lines.pages - 1;
      hideRows(files, sheet.sheet, sheet.lines.first + shown, last);
    }
    wrapKinds(files, sheet, v);
    fitLines(files, sheet, v);
    packKindCells(files, sheet, v);
    const bank = v.applicationBank && applicationBankCells(v.applicationBank.insurer, sheet.sheet, v.applicationBank.account);
    const fittedSheet = bank?.spillTo
      ? {...sheet, spillTo: {...sheet.spillTo, ...bank.spillTo}, oneLine: [...(sheet.oneLine ?? []), ...Object.keys(bank.spillTo)]}
      : sheet;
    fitTexts(files, fittedSheet, cells, copies);
    if (sheet.enlarge && cells.has(sheet.enlarge.cell)) enlargeCell(files, sheet.sheet, sheet.enlarge);
    fitCheckRows(files, sheet);
    const bankMark = bank?.mark;
    drawMarks(files, bankMark ? {...sheet, marks: [...(sheet.marks ?? []), FIXED(bankMark[0], [bankMark[1]])]} : sheet, v.marks);
    if (sheet.photoPlace?.kindCircles) drawKindCircle(files, sheet, photo > 0 && v.photos[photo] !== undefined ? (v.photoKinds?.[photo] ?? 0) : 0);
    if (sheet.legend?.box) drawLegend(files, sheet, v.works);
    // 写真の報告書の改修の内容（北九州市のメモの欄。大きな字でまん中）：入らなければ1行ずつ欄の幅に入る大きさにする
    const memo = sheet.photoPlace?.memo;
    const memoLines = memo && sheet.photoPlace?.before && photo > 0 ? (v.photoMemos?.[photo] ?? []) : [];
    const memoPath = memoLines.length ? sheetPaths(files).get(sheet.sheet) : undefined;
    if (memo && memoPath) fitCell(files, memoPath, memo, memoLines, true);
    // A4 から少しはみ出すシートは、印刷を「1ページに合わせる」に（Excel で印刷して2〜4枚に分かれないように）
    fitPrintPage(files, sheet.sheet);
    // 平面図のシートは A4 いっぱいに印刷する（表題・平面図・工事内容の範囲を印刷の範囲にして、紙に入るいちばん大きな倍率）
    if (sheet.plan) fillPlanPage(files, sheet);
    // 平面図の図（Excel に保存するときだけ。画面のプレビューは図を枠に重ねて描く）
    if (sheet.plan && v.planImage) drawPlan(files, sheet, v.planImage);
    // Excel に保存するとき（photoImages があるとき）：箇所のある写真番号の最初の用紙に、写真と、写真の横（上）に書く内容を入れる
    //（画面のプレビューは、写真と書く内容を枠に重ねて描く）
    if (v.photoImages && photo > 0 && v.photos[photo] !== undefined) {
      const slots = (['before', 'after'] as const).filter((slot) => sheet.photoPlace?.[slot] && !pasted.has(slotKey(sheet, photo, slot)));
      const all = v.photoImages[photo] ?? {};
      const images: PhotoImages = Object.fromEntries(slots.flatMap((slot) => (all[slot] ? [[slot, all[slot]]] : [])));
      // 写真に書く内容は、メモの欄のある用紙（福岡市）では写真の枠に書かない
      const notes = slots.includes('before') && !sheet.photoPlace?.memo ? (v.photoNotes?.[photo] ?? []) : [];
      if (images.before || images.after || notes.length) {
        for (const slot of slots) pasted.add(slotKey(sheet, photo, slot));
        drawPhotos(files, sheet, images, notes);
      }
    }
  }
}

/**
 * 理由書だけの欄の値（riyu.ts の riyuCells）：文字の欄はそのまま、□の欄は原本の文字の pick 番目の□を■にして、
 * fill があれば「その他（　）」のかっこの中をその文字にする（かっこは原本のまま）
 */
function riyuSheetCells(files: Files, sheet: ShinseiSheet, r: RiyuValues): Map<string, CellValue> {
  const out = new Map<string, CellValue>(Object.entries(r.cells));
  const path = sheetPaths(files).get(sheet.sheet);
  const xml = path && files[path] ? strFromU8(files[path]) : '';
  const shared = sharedStrings(files);
  // 罫線の何行かに分けて書く文（大分市の理由書（表）の身体状況など）：1行目の欄の幅に入るだけずつ。入りきらない分は最後の行につなぐ（字を小さくして入れる＝fitTexts）
  if (r.flows?.length && xml) {
    const lay = sheetLayout(xml);
    for (const f of r.flows) {
      const em = (rangeBox(lay, f.cells[0]).w - CELL_PAD) / ((cellStyle(files, xml, f.cells[0]).size * 4) / 3);
      const lines = flowLines(f.text, em);
      f.cells.forEach((ref, i) => {
        const part = i < f.cells.length - 1 ? lines[i] : lines.slice(i).join('');
        if (part) out.set(ref, part);
      });
    }
  }
  for (const [ref, c] of Object.entries(r.checks)) {
    let text = cellText(xml, ref, shared);
    if (!text) continue;
    if (c.pick !== null) text = checkBoxes(text, c.pick);
    if (c.fill) text = text.replace(/([（(])[^（()）]*([)）])/, (_, a: string, b: string) => `${a}${c.fill}${b}`);
    out.set(ref, text);
  }
  return out;
}

/**
 * 文を、1行 em 字（全角＝1）までの行に分ける（改行はそのまま行を変える）。行の頭に「、」「。」「）」などが来るときは前の行のうしろに付ける
 */
export function flowLines(text: string, em: number): string[] {
  const out: string[] = [];
  const width = Math.max(1, em);
  for (const para of text.replace(/\r\n/g, '\n').split('\n')) {
    let line = '';
    for (const ch of para) {
      if (line && emOf(line + ch) > width && !/[、。，．）」』・ー]/.test(ch)) {
        out.push(line);
        line = '';
      }
      line += ch;
    }
    out.push(line);
  }
  while (out.length > 1 && out[out.length - 1] === '') out.pop();
  return out;
}

/** □の一覧の印（□・■・◻︎・🔳 など。うしろの異体字セレクタも） */
const BOX = /(?:\u{1F533}|\u{1F532}|[\u25A0\u25A1\u25FB\u25FC\u2610\u2611\u2612])\uFE0E?\uFE0F?/gu;

/**
 * □の一覧（「□廊下　□階段…」）の pick 番目（0始まり。北九州市の事前届出書のように箇所がいくつかあれば番号の配列）だけを■にする（ほかは□。印の形もそろえる）。
 * other があれば最後の項目（「□その他（　　）」）を「■勝手口」のように置きかえる（一覧にない改修場所。ユーザーの指示）
 */
export function checkBoxes(text: string, pick: number | number[] | null, other = ''): string {
  const src = text.replace(/\r\n/g, '\n');
  const marks = [...src.matchAll(BOX)];
  if (marks.length === 0) return src;
  const picks = new Set(pick === null ? [] : Array.isArray(pick) ? pick : [pick]);
  let out = src.slice(0, marks[0].index);
  marks.forEach((m, i) => {
    const seg = src.slice((m.index ?? 0) + m[0].length, i + 1 < marks.length ? marks[i + 1].index : src.length);
    out += other && i === marks.length - 1 ? `■${other}${/[\s　]*$/.exec(seg)?.[0] ?? ''}` : `${picks.has(i) ? '■' : '□'}${seg}`;
  });
  return out;
}

/**
 * 北九州市の事前届出書：改修の種類の□（その種類の箇所があれば■）と、その行の箇所の□（その種類の箇所の□を■。一覧にない箇所は「□その他」を■にして、
 * other の欄に名前を「・」でつなぐ）、付帯工事の具体的な工事内容（改修の内容の行。行の見出しが付帯工事なので種類の名前は外す）。住宅の状況の「□持家」（checks）はいつも■
 */
function kindRowCells(files: Files, sheet: ShinseiSheet, v: ShinseiValues): Map<string, CellValue> {
  const out = new Map<string, CellValue>();
  for (const ref of sheet.checks ?? []) {
    const text = readRaw(files, sheet.sheet, ref);
    if (text.trim()) out.set(ref, checkBoxes(text, 0));
  }
  sheet.kindRows?.forEach((row, i) => {
    const names = v.kindNames?.[i] ?? [];
    if (!names.length) return;
    const kindText = row.kind ? readRaw(files, sheet.sheet, row.kind) : '';
    if (row.kind && kindText.trim()) out.set(row.kind, checkBoxes(kindText, 0));
    for (const t of row.texts ?? []) {
      const value = textValue(t, v);
      if (value !== null) out.set(t.cell, value);
    }
    if (row.places) {
      const texts = row.places.map((ref) => readRaw(files, sheet.sheet, ref));
      const labels = texts.map((t) => boxLabels(t));
      const flat = labels.flat(); // 最後は「その他（」（placeBox は最後の項目を選ばない）
      const picks = new Set<number>();
      const others: string[] = [];
      for (const name of names) {
        const at = placeBox(flat, name);
        if (at === null) others.push(name.normalize('NFKC').trim());
        else picks.add(at);
      }
      if (others.length) picks.add(flat.length - 1);
      let offset = 0;
      texts.forEach((text, c) => {
        const mine = [...picks].filter((p) => p >= offset && p < offset + labels[c].length).map((p) => p - offset);
        if (text.trim()) out.set(row.places![c], checkBoxes(text, mine));
        offset += labels[c].length;
      });
      if (row.other && others.length) out.set(row.other, others.join('・'));
    }
    if (row.detail) {
      const text = row.detailCounts
        ? placeCounts(v.kindPlaces?.[i] ?? names)
        : (v.kinds[i]?.works ?? []).map((l) => l.replace(`　${(v.kindTexts ?? KINDS)[i]}`, '')).join('　');
      out.set(row.detail, row.detailFormat ? row.detailFormat.replace('{text}', text) : text);
    }
  });
  return out;
}

/** 一覧の項目の名前（印のうしろ。うしろのすき間・改行は除く） */
export function boxLabels(text: string): string[] {
  const src = text.replace(/\r\n/g, '\n');
  const marks = [...src.matchAll(BOX)];
  return marks.map((m, i) => src.slice((m.index ?? 0) + m[0].length, i + 1 < marks.length ? marks[i + 1].index : src.length).replace(/[\s　]+$/, ''));
}

/** 改修場所の言いかえ（苅田町の写真の用紙の改修箇所の名前へ） */
const PLACE_ALIAS: Record<string, string> = {
  洗面所: '洗面・脱衣室',
  脱衣所: '洗面・脱衣室',
  脱衣室: '洗面・脱衣室',
  洗面室: '洗面・脱衣室',
  洗面脱衣所: '洗面・脱衣室',
  洗面脱衣室: '洗面・脱衣室',
  居間: '居間・食堂',
  食堂: '居間・食堂',
  リビング: '居間・食堂',
  ダイニング: '居間・食堂',
  '屋外・アプローチ': '玄関～道路',
  アプローチ: '玄関～道路',
  玄関アプローチ: '玄関～道路',
  便所: 'トイレ',
  風呂: '浴室',
  風呂場: '浴室',
};

/**
 * 改修場所が一覧のどれか（0始まり。最後の「その他（　）」は選ばない）：同じ名前・言いかえ・名前に入っている項目（「2階廊下」→ 廊下）。なければ null
 */
export function placeBox(labels: string[], name: string): number | null {
  const norm = (s: string) => s.normalize('NFKC').replace(/[\s　]/g, '');
  const list = labels.slice(0, -1).map(norm);
  const n = norm(name);
  if (!n) return null;
  const exact = list.indexOf(n);
  if (exact >= 0) return exact;
  const alias = PLACE_ALIAS[n] ? list.indexOf(norm(PLACE_ALIAS[n])) : -1;
  if (alias >= 0) return alias;
  const inside = list.map((l, i) => ({l, i})).filter(({l}) => l && n.includes(l)).sort((a, b) => b.l.length - a.l.length)[0];
  if (inside) return inside.i;
  // 「・」でつないだ見出しの一部（福岡市の写真貼付台紙「玄関・道路までの通路」の玄関・「廊下･階段」の階段）と、言いかえ（トイレ→便所・居間→居室）
  const names = [n, ...(PART_ALIAS[n] ?? [])];
  const part = list.findIndex((l) => l.split('・').some((x) => names.includes(x)));
  return part >= 0 ? part : null;
}

/** 改修場所の言いかえ（見出しの一部と比べるとき。福岡市の写真貼付台紙の「便所」「居室」） */
const PART_ALIAS: Record<string, string[]> = {
  トイレ: ['便所'],
  便所: ['トイレ'],
  風呂: ['浴室'],
  風呂場: ['浴室'],
  居間: ['居室'],
  寝室: ['居室'],
  和室: ['居室'],
  洋室: ['居室'],
  リビング: ['居室'],
  アプローチ: ['道路までの通路', '屋外'],
  屋外: ['道路までの通路'],
  階段: ['階段'],
  // 北九州市の事前届出書の「□玄関・屋外」「□洗面脱衣室」
  玄関アプローチ: ['屋外', '道路までの通路'],
  '玄関~道路': ['屋外', '道路までの通路'], // 「玄関～道路」（くらべるときは全角の～も半角に）
  '玄関〜道路': ['屋外', '道路までの通路'],
  洗面所: ['洗面脱衣室'],
  脱衣所: ['洗面脱衣室'],
  脱衣室: ['洗面脱衣室'],
  洗面室: ['洗面脱衣室'],
  洗面脱衣所: ['洗面脱衣室'],
  '洗面・脱衣室': ['洗面脱衣室'],
};

/**
 * 苅田町の写真の用紙：改修箇所（その写真番号の改修場所の□を■。一覧にない場所は「■勝手口」）・実施した工事種類（改修の種類の□を■）と撮影日（令和の日付。みやこ町の写真の用紙も）。
 * 箇所のない写真番号の用紙は原本のまま
 */
function photoBoxes(files: Files, sheet: ShinseiSheet, v: ShinseiValues, photo: number): Map<string, CellValue> {
  const out = new Map<string, CellValue>();
  const pp = sheet.photoPlace;
  const name = photo > 0 ? v.photos[photo] : undefined;
  if (!pp || name === undefined) return out;
  if (pp.placeChecks) {
    const text = readRaw(files, sheet.sheet, pp.placeChecks);
    const at = placeBox(boxLabels(text), name);
    if (text.trim()) out.set(pp.placeChecks, checkBoxes(text, at, at === null ? name.normalize('NFKC').trim() : ''));
  }
  // 福岡市の写真貼付台紙：□の見出しが欄ごと（最後は「□その他（　　）」）。その箇所の□を■、一覧にない場所は「■その他（勝手口）」
  if (pp.placeCells) {
    const texts = pp.placeCells.map((ref) => readRaw(files, sheet.sheet, ref));
    const at = placeBox(texts.map((t) => boxLabels(t)[0] ?? ''), name);
    texts.forEach((text, i) => {
      if (!text.trim()) return;
      const other = at === null && i === texts.length - 1;
      let next = checkBoxes(text, i === at || other ? 0 : null);
      // 閉じかっこが次の欄にある原本（飯塚市の「□その他（」＋「）」）は「（」のうしろに名前
      if (other) next = next.replace(/([（(])[^（()）]*([)）]|$)/, (_, a: string, b: string) => `${a}${name.normalize('NFKC').trim()}${b}`);
      out.set(pp.placeCells![i], next);
    });
  }
  // メモの欄：改修の内容（改修の種類の名前・寸法と手で足した行。改修前の枠だけ。写真の枠の中には書かない）
  const notes = v.photoMemos?.[photo] ?? [];
  if (pp.memo && pp.before && notes.length) out.set(pp.memo, notes.join('\n'));
  const kind = v.photoKinds?.[photo];
  if (pp.kindChecks && kind) {
    const text = readRaw(files, sheet.sheet, pp.kindChecks);
    if (text.trim()) out.set(pp.kindChecks, checkBoxes(text, kind - 1));
  }
  if (pp.kindCells && kind) {
    const ref = pp.kindCells[kind - 1];
    const text = ref ? readRaw(files, sheet.sheet, ref) : '';
    if (text.trim()) out.set(ref, checkBoxes(text, 0));
  }
  for (const slot of ['before', 'after'] as const) {
    const day = v.photoDates?.[photo]?.[slot];
    // 改修前だけの用紙（飯塚市の事前申請用）は改修後の撮影日の欄がない（空の番地）
    if (pp.dates?.[slot] && day) out.set(pp.dates[slot], (pp.dates.label ?? '') + reiwaText(day));
  }
  return out;
}

/** 写真貼付用紙の写真番号 → 写真を貼る用紙（原本の写真番号の欄を読む。同じ番号の用紙が2枚あれば最初の用紙） */
export function photoSheets(files: Files, map: ShinseiMap): Map<number, ShinseiSheet> {
  const out = new Map<number, ShinseiSheet>();
  for (const sheet of map.sheets) {
    if (!sheet.photoPlace?.before) continue;
    const n = photoNumberOf(readCell(files, sheet.sheet, sheet.photoPlace.photo));
    if (n > 0 && !out.has(n)) out.set(n, sheet);
  }
  return out;
}

/**
 * 写真を貼る枠（写真番号・改修前／改修後ごとに、その番号と枠のある最初の用紙。Excel に貼るのと同じ決まり＝fillFiles の pasted）。
 * 福岡市は改修前（施工前）と改修後（施工後）が別の用紙で、1枚に写真番号が2つ
 */
export function photoSlotEntries(files: Files, map: ShinseiMap): {entry: ShinseiSheet; photo: number; slot: 'before' | 'after'}[] {
  const out: {entry: ShinseiSheet; photo: number; slot: 'before' | 'after'}[] = [];
  const seen = new Set<string>();
  for (const entry of map.sheets) {
    if (!entry.photoPlace) continue;
    const photo = photoNumberOf(readCell(files, entry.sheet, entry.photoPlace.photo));
    if (photo <= 0) continue;
    for (const slot of ['before', 'after'] as const) {
      if (!entry.photoPlace[slot] || seen.has(slotKey(entry, photo, slot))) continue;
      seen.add(slotKey(entry, photo, slot));
      out.push({entry, photo, slot});
    }
  }
  return out;
}

/** 原本に残っていた被保険者番号などを消した原本（アプリに入れる原本を作るとき。転記する欄を空にする。ほかは原本のまま） */
export function blankShinsei(template: Uint8Array, map: ShinseiMap): Uint8Array {
  const files = unzipSync(template);
  for (const sheet of map.sheets) writeCells(files, sheet.sheet, shinseiCells(sheet, EMPTY_SHINSEI));
  return zipSync(files, {level: 6});
}

/**
 * 改修の種類の行（内訳明細書）の工事内容・箇所の欄を、①の行と同じ書式（左上にそろえて折り返す）にする。
 * 原本の②〜⑥の行は折り返さない書式（均等割り付けなど）なので、2つ目からの行（勝手口② など）が1行につながって見えた
 */
function wrapKinds(files: Files, sheet: ShinseiSheet, v: ShinseiValues): void {
  const [first, ...rest] = sheet.kinds ?? [];
  const path = sheetPaths(files).get(sheet.sheet);
  if (!first || !path || !files[path]) return;
  let xml = strFromU8(files[path]);
  const styleOf = (ref: string) => /\ss="(\d+)"/.exec(cellRe(ref).exec(xml)?.[1] ?? '')?.[1];
  const works = styleOf(first.works);
  const places = styleOf(first.places);
  // 2行以上（同じ種類の箇所が2つ以上）の行だけ①の行の書式にする。1行の行は原本の書式のまま（前は1行でも①の行の小さい字・左寄せにして、
  // 「③トイレ　便器の取替」が原本の 11pt から小さくなっていた。「絶対原本の形を一番に最優先」2026-12-08）
  rest.forEach((k, i) => {
    const kind = v.kinds[i + 1];
    if (!kind || kind.works.length < 2) return;
    if (works) xml = setStyle(xml, k.works, works);
    if (places && kind.places) xml = setStyle(xml, k.places, places);
  });
  files[path] = strToU8(xml);
}

// ---------------------------------------------------------------- 行が多いときは文字を小さくして欄に収める
// ユーザーの指示「10箇所、12箇所となった場合にはみ出さないようにする」（2026-10-21）：改修の内容（箇所ごとに1行）の欄は、
// 入りきらなければ入るまで文字を小さくする（欄の大きさは原本のまま）。式で同じ内容を出す欄（苅田町の事後申請書）も同じ大きさに

/** 折り返しの行の高さ（文字の大きさの倍） */
const LINE_K = 1.25;
/** 文字の幅（全角＝1、半角＝0.55。プロポーショナルの字体でも、はみ出さない方に数える） */
const emOf = (s: string) => [...s].reduce((n, ch) => n + (/[ -~｡-ﾟ]/.test(ch) ? 0.55 : 1), 0);

/**
 * 幅 w・高さ h（画素）の折り返しの欄に、lines を1行ずつ入れる文字の大きさ（pt）。base で入ればそのまま。
 * 入らなければ 0.5pt ずつ小さくする（欄の幅より長い行は、折り返した行数で数える）。いちばん小さくて minPt
 * （4.5pt：内訳明細書の改修の種類の行＝2行分の高さに、同じ種類の12箇所が入る大きさ。見積書の印刷の小さい文字と同じ）
 */
export function fitLinesSize(lines: string[], w: number, h: number, base: number, minPt = 4.5, oneRow = false, cell = false): number {
  // oneRow：1行ずつ折り返さずに入る大きさ（折り返した行数が行の数と同じ）
  for (let pt = base; pt > minPt; pt -= 0.5) {
    const rows = wrapRows(lines, w, h, pt, cell);
    if (rows > 0 && (!oneRow || rows === lines.length)) return pt;
  }
  return minPt;
}

/** 幅 w・高さ h（画素）の折り返しの欄に、lines を pt の大きさで入れたときの行数（入らなければ 0） */
function wrapRows(lines: string[], w: number, h: number, pt: number, cell = false): number {
  const px = (pt * 4) / 3;
  const rows = lines.reduce((n, l) => n + Math.max(1, Math.ceil((emOf(l) * px) / Math.max(1, w - 6))), 0);
  // 欄（cell）：Excel は字の高さの 1.2 倍ほどの行に1行を出す（11pt の字は標準の 13.5pt の行に入る）。前は1行でも 1.25 倍＋4画素を求めていて、
  // 原本の字の大きさ（11pt）の欄に書いた字まで 9pt ほどに縮めていた（ユーザーの指示「文字の大きさの変更などは行わない」「原本の形を最優先」2026-12-08）
  // 1行なら高さでは縮めない（原本がその欄・その行の高さに決めた字の大きさのまま。幅だけを見る）
  if (cell) return rows === 1 || px * 1.2 + (rows - 1) * px * LINE_K <= h + 0.5 ? rows : 0;
  return rows * px * LINE_K <= h - 4 ? rows : 0;
}

/** 書式（cellXfs の番号）の文字の大きさだけを pt にした書式を足して、その番号を返す（同じものがあればそれ） */
function sizedStyle(files: Files, style: number, pt: number): number {
  const parts = styleParts(files);
  const {fonts, xfs} = parts;
  const xf = xfs[style];
  if (xf === undefined) return style;
  const font = fonts[numOf(attrOf(xf, 'fontId'), 0)] ?? '<font/>';
  const sized = /<sz\b[^>]*\/>/.test(font) ? font.replace(/<sz\b[^>]*\/>/, `<sz val="${pt}"/>`) : font.replace(/^<font\b([^>]*?)\s*(\/?)>/, (_, a: string, close: string) => `<font${a}><sz val="${pt}"/>${close ? '</font>' : ''}`);
  let xml = strFromU8(files['xl/styles.xml']);
  const count = (tag: string, n: number) => (xml = xml.replace(new RegExp(`<${tag}\\b([^>]*?)\\scount="\\d+"`), `<${tag}$1 count="${n}"`));
  let fontId = fonts.indexOf(sized);
  if (fontId < 0) {
    fontId = fonts.length;
    xml = xml.replace('</fonts>', `${sized}</fonts>`);
    count('fonts', fonts.length + 1);
  }
  const withFont = /\sfontId=/.test(xf) ? xf.replace(/\sfontId="\d+"/, ` fontId="${fontId}"`) : xf.replace(/^<xf\b/, `<xf fontId="${fontId}"`);
  const next = /\sapplyFont=/.test(withFont) ? withFont.replace(/\sapplyFont="[^"]*"/, ' applyFont="1"') : withFont.replace(/^<xf\b/, '<xf applyFont="1"');
  let id = xfs.indexOf(next);
  if (id < 0) {
    id = xfs.length;
    xml = xml.replace('</cellXfs>', `${next}</cellXfs>`);
    count('cellXfs', xfs.length + 1);
  }
  if (fontId === fonts.length || id === xfs.length) {
    files['xl/styles.xml'] = strToU8(xml);
    // 足した字体・書式だけ覚えたものに足す（書式を足すたびに styles.xml を読み直すと、長い文字の多い理由書のプレビューが遅くなる）
    styleCache.set(files['xl/styles.xml'], {...parts, fonts: fontId === fonts.length ? [...fonts, sized] : fonts, xfs: id === xfs.length ? [...xfs, next] : xfs});
  }
  return id;
}

/** 書式（cellXfs の番号）の配置（alignment）の属性を替えた書式を足して、その番号を返す（同じものがあればそれ）。値が null の属性は外す */
function alignedStyle(files: Files, style: number, attrs: Record<string, string | null>): number {
  const parts = styleParts(files);
  const {xfs} = parts;
  const xf = xfs[style];
  if (xf === undefined) return style;
  const found = /<alignment\b[^>]*?(?:\/>|>[\s\S]*?<\/alignment>)/.exec(xf)?.[0];
  let align = found ?? '<alignment/>';
  for (const [k, v] of Object.entries(attrs)) {
    align = align.replace(new RegExp(`\\s${k}="[^"]*"`), '');
    if (v !== null) align = align.replace(/^<alignment\b/, `<alignment ${k}="${v}"`);
  }
  // alignment は xf の最初の子（protection より前）
  let next = found ? xf.replace(found, align) : /\/>$/.test(xf) ? xf.replace(/\s*\/>$/, `>${align}</xf>`) : xf.replace(/^(<xf\b[^>]*>)/, `$1${align}`);
  next = /\sapplyAlignment=/.test(next) ? next.replace(/\sapplyAlignment="[^"]*"/, ' applyAlignment="1"') : next.replace(/^<xf\b/, '<xf applyAlignment="1"');
  let id = xfs.indexOf(next);
  if (id < 0) {
    let xml = strFromU8(files['xl/styles.xml']);
    id = xfs.length;
    xml = xml.replace('</cellXfs>', `${next}</cellXfs>`).replace(/<cellXfs\b([^>]*?)\scount="\d+"/, `<cellXfs$1 count="${xfs.length + 1}"`);
    files['xl/styles.xml'] = strToU8(xml);
    styleCache.set(files['xl/styles.xml'], {...parts, xfs: [...xfs, next]});
  }
  return id;
}

/**
 * 欄（結合した範囲）に lines が入るように、文字を小さくした書式にする（入るときはそのまま）。
 * oneRow：1行ずつ欄の幅に入る大きさにもする（改修の内容は1つの箇所が2行にならないように。ユーザーの指示「改修の内容・箇所及び規模では、
 * 一つの項目、例 廊下 で2行にならないようにする」2026-10-26。前は長い行が折り返して「mm」だけ次の行に出ていた。そのほかは前の指示どおり次の行）
 */
function fitCell(files: Files, path: string, ref: string, lines: string[], oneRow = false, grow = 0): void {
  if (lines.length === 0 || !files[path]) return;
  const xml = strFromU8(files[path]);
  const found = cellRe(ref).exec(xml);
  if (!found) return;
  const box = rangeBox(sheetLayout(xml), ref);
  const st = cellStyle(files, xml, ref);
  // grow：原本の字より大きくしてよい大きさ（入るいちばん大きな字。改修の内容が1箇所のとき）
  const pt = fitLinesSize(lines, box.w, box.h, Math.max(st.size, grow), 4.5, oneRow, true);
  if (pt === st.size) return;
  files[path] = strToU8(setStyle(xml, ref, String(sizedStyle(files, numOf(attrOf(found[1], 's'), 0), pt))));
}

/**
 * 改修の種類ごとの欄（福岡市の改修の内容の5行。行の高さは2行ぶん）：箇所ごとの文字を、欄の幅に入るだけ1行に並べ（箇所の途中では行を変えない）、
 * 欄に入るいちばん大きな字にする（3箇所を1行ずつにすると字が小さくなりすぎた）
 */
function packKindCells(files: Files, sheet: ShinseiSheet, v: ShinseiValues): void {
  const path = sheetPaths(files).get(sheet.sheet);
  if (!sheet.kindCells || !path || !files[path]) return;
  const cells = new Map<string, CellValue>();
  const sizes: [string, number, boolean][] = []; // [欄, 字の大きさ, 2行以上か]
  const xml = strFromU8(files[path]);
  const lay = sheetLayout(xml);
  for (const [ref, text] of kindCellTexts(sheet.kindCells, v)) {
    if (!text || text === '－') continue;
    const entries = text.split('\n').map((entry) => sheet.kindCellsTopLeft ? entry.trimStart() : entry);
    const box = rangeBox(lay, ref);
    const base = cellStyle(files, xml, ref).size;
    const minPt = sheet.kindCellsTopLeft ? 1 : 4.5;
    const availableWidth = box.w - (sheet.kindCellsTopLeft ? 12 : 6);
    for (let pt = base; ; pt = Math.max(minPt, pt - 0.5)) {
      const px = (pt * 4) / 3;
      const lines: string[] = [];
      for (const e of entries) {
        // そのほかの行（下げた行）を前の行のうしろに並べるときは、下げたすき間を外す
        const last = lines.length ? `${lines[lines.length - 1]}　${e.replace(/^[ 　]+/, '')}` : '';
        if (last && emOf(last) * px <= availableWidth) lines[lines.length - 1] = last;
        else lines.push(e);
      }
      if (pt <= minPt || (lines.every((l) => emOf(l) * px <= availableWidth) && lines.length * px * LINE_K <= box.h - 4)) {
        cells.set(ref, lines.join('\n'));
        if (pt < base || lines.length > 1 || sheet.kindCellsTopLeft) sizes.push([ref, pt, lines.length > 1]);
        break;
      }
    }
  }
  if (cells.size) writeCells(files, sheet.sheet, cells);
  if (!sizes.length) return;
  let out = strFromU8(files[path]);
  for (const [ref, pt, multi] of sizes) {
    const found = cellRe(ref).exec(out);
    if (!found) continue;
    // 2行以上なら折り返しの書式にする（大分市の改修箇所及び規模の欄は原本が折り返さない1行の欄で、改行が出ずに1行に並び、
    // 「縮小して全体を表示」でとても小さくなった。ユーザーの指摘「申請書からはみ出ています」2026-11-05。手すりの箇所が5つ）
    let style = numOf(attrOf(found[1], 's'), 0);
    if (multi || sheet.kindCellsTopLeft) {
      style = alignedStyle(files, style, {
        ...(multi ? {wrapText: '1', shrinkToFit: null} : {}),
        ...(sheet.kindCellsTopLeft ? {horizontal: 'left', vertical: 'top', indent: null} : {}),
      });
    }
    if (pt < cellStyle(files, out, ref).size) style = sizedStyle(files, style, pt);
    out = setStyle(out, ref, String(style));
  }
  files[path] = strToU8(out);
}

/** 改修の内容が1箇所のときの字の大きさ（pt） */
const ONE_WORK_PT = 11;

/** 改修の内容の欄（申請書・内訳明細書の改修の種類の行・平面図の下の欄）と、それを式で出している欄の文字を、欄に入る大きさに */
function fitLines(files: Files, sheet: ShinseiSheet, v: ShinseiValues): void {
  const paths = sheetPaths(files);
  const path = paths.get(sheet.sheet);
  if (!path) return;
  // [欄, 行, 1行ずつ欄の幅に入れるか（改修の内容の行）]
  const targets: [string, string[], boolean][] = [];
  if (sheet.works) targets.push([sheet.works, v.works, true]);
  if (sheet.legend?.cell) targets.push([sheet.legend.cell, v.works, true]);
  sheet.kinds?.forEach((k, i) => {
    targets.push([k.works, v.kinds[i]?.works ?? [], true]);
    // ②からの1行の行は原本の書式（折り返さない1行）のまま：箇所の名前も1行に入る大きさに
    if (v.kinds[i]?.places) targets.push([k.places, [v.kinds[i].places], i > 0 && (v.kinds[i]?.works.length ?? 0) < 2]);
  });
  if (!targets.some(([, lines]) => lines.length > 0)) return;
  // 式でこのシートの欄を出している欄（苅田町の事後申請書の改修の内容＝事前申請書!J14）：シート → [番地, 出している欄]
  const copies: [string, string, string][] = [];
  for (const [name, other] of paths) {
    const xml = files[other] ? strFromU8(files[other]) : '';
    for (const m of xml.matchAll(/<c r="([A-Z]+\d+)"[^>]*?><f>([^<]*)<\/f>/g)) {
      const target = formulaRef(m[2], name);
      if (target && target.sheet === sheet.sheet.trim()) copies.push([other, m[1], target.ref]);
    }
  }
  // 改修の内容が1箇所だけのときは、字を大きく（11pt。欄に入らなければ入る大きさ。ユーザーの指示「１箇所しかないときは、もう少し文字を大きくする」
  // 「これぐらいの大きさ」2026-12-03＝行橋市の申請書の「①浴室　手すりの取り付け　L=700mm」を枠いっぱいの大きさに）
  const grow = (ref: string, lines: string[]) => (ref === sheet.works && lines.length === 1 ? ONE_WORK_PT : 0);
  for (const [ref, lines, oneRow] of targets) {
    fitCell(files, path, ref, lines, oneRow, grow(ref, lines));
    for (const [other, at, target] of copies) if (target === ref) fitCell(files, other, at, lines, oneRow, grow(ref, lines));
  }
}

// ---------------------------------------------------------------- 長い文字も欄の中に全部見せる
// ユーザーの指示「文字のはみ出しであったりだとか、途中で横が切れていたりとか…しっかり見てください」（2026-10-23）：
// 転記した文字が欄（結合した範囲・となりの空いた欄へはみ出せる幅）に入らないときは、欄の大きさは原本のまま、文字を欄に収める。
// ・1行のままだと字が3/4より小さくなる長い文字で、2行以上入る高さの欄は、折り返したほうが字が大きく（1.2倍以上）なれば折り返して入る大きさにする（住所・改修場所など）
// ・ほかは「縮小して全体を表示する」（Excel もプレビューも、欄の幅に縮める。少しはみ出すだけなら少し縮むだけ）
// ・結合していない欄で、となりの空いた欄へはみ出して見える文字は、はみ出せる幅に入る大きさにする（縮小にすると、その欄の幅だけに縮まる）
// 氏名・フリガナ・電話番号・日付は折り返さない（名前の途中で行が変わらないように）。式でこの欄を出している欄（ほかのシートの氏名・住所など）も、その欄の大きさで同じように

/** 文字のまわりのすき間（画素。左右あわせて） */
const CELL_PAD = 6;
/** 折り返さない欄（転記する欄のうち、氏名・フリガナ・郵便番号・電話番号・日付・金額。ShinseiSheet.oneLine も） */
function oneLineRefs(sheet: ShinseiSheet): Set<string> {
  const keys: (keyof ShinseiTexts)[] = ['kana', 'zip', 'phone', 'reasonName', 'era', 'y', 'm', 'd', 'start', 'end', 'cost'];
  const out = new Set<string>(sheet.oneLine ?? []);
  if (sheet.name) out.add(sheet.name);
  for (const t of sheet.texts ?? []) if (placeholders(t.format).some((k) => keys.includes(k))) out.add(t.cell);
  return out;
}

/** 式でほかの欄を出している欄（シートのファイルごとに覚えておく）：番地・出している欄のシート名と番地 */
const copyCache = new WeakMap<Uint8Array, {ref: string; sheet: string; target: string}[]>();
/** 'シート名!番地' → その欄を式で出している欄（シートのファイル・番地。苅田町の事後申請書・みやこ町の支給申請書の住所など） */
function formulaCopies(files: Files): Map<string, {path: string; ref: string}[]> {
  const out = new Map<string, {path: string; ref: string}[]>();
  for (const [name, path] of sheetPaths(files)) {
    const f = files[path];
    if (!f) continue;
    let list = copyCache.get(f);
    if (!list) {
      list = [];
      for (const m of strFromU8(f).matchAll(/<c r="([A-Z]+\d+)"[^>]*?><f>([^<]*)<\/f>/g)) {
        const t = formulaRef(m[2], name);
        if (t) list.push({ref: m[1], sheet: t.sheet, target: t.ref});
      }
      copyCache.set(f, list);
    }
    for (const c of list) out.set(`${c.sheet}!${c.target}`, [...(out.get(`${c.sheet}!${c.target}`) ?? []), {path, ref: c.ref}]);
  }
  return out;
}

/** 転記した文字（と、それを式で出している欄）を欄に収める。丸で囲む欄・被保険者番号と登録番号のマスは原本のまま（丸の位置は文字の大きさから決めている） */
function fitTexts(files: Files, sheet: ShinseiSheet, cells: Map<string, CellValue>, copies: Map<string, {path: string; ref: string}[]>): void {
  const path = sheetPaths(files).get(sheet.sheet);
  if (!path) return;
  // 改修の種類ごとの欄（kindCells）は packKindCells で入る大きさ・折り返しにしてあるので、ここでは縮めない（前は1行の幅で数えて「縮小して全体を表示」になった）
  const skip = new Set([...(sheet.marks ?? []).map((m) => m.cell), ...(sheet.insuredNo ?? []), ...(sheet.entrustRegNo ?? []), ...(sheet.kindCells ?? []), ...(sheet.digits ?? []).flatMap((d) => d.cells)]);
  const oneLine = oneLineRefs(sheet);
  const byPath = new Map<string, {ref: string; text: string; oneLine: boolean}[]>();
  const add = (p: string, item: {ref: string; text: string; oneLine: boolean}) => byPath.set(p, [...(byPath.get(p) ?? []), item]);
  for (const [ref, text] of cells) {
    if (typeof text !== 'string' || !text.trim() || skip.has(ref)) continue;
    add(path, {ref, text, oneLine: oneLine.has(ref)});
    for (const c of copies.get(`${sheet.sheet.trim()}!${ref}`) ?? []) add(c.path, {ref: c.ref, text, oneLine: oneLine.has(ref)});
  }
  for (const [p, list] of byPath) {
    if (!files[p]) continue;
    const before = strFromU8(files[p]);
    const lay = sheetLayout(before);
    const name = [...sheetPaths(files)].find(([, q]) => q === p)?.[0];
    const lastCol = name === undefined ? undefined : printArea(files, name)?.[2];
    let xml = before;
    for (const {ref, text, oneLine: single} of list) {
      const style = fitStyle(files, xml, lay, ref, text, single, sheet.spillTo?.[ref], lastCol);
      if (style !== null) xml = setStyle(xml, ref, String(style));
    }
    if (xml !== before) files[p] = strToU8(xml);
  }
}

/** 欄に文字が入らないときの書式（入るときは null） */
function fitStyle(files: Files, xml: string, lay: SheetLayout, ref: string, text: string, oneLine: boolean, spillTo?: string, lastCol?: number): number | null {
  const found = cellRe(ref).exec(xml);
  const at = /^([A-Z]+)(\d+)$/.exec(ref);
  if (!found || !at) return null;
  const [c, r] = [colNum(at[1]), Number(at[2])];
  const mergeOf = (cc: number, rr: number) => lay.merges.find((m) => m[0] <= cc && cc <= m[2] && m[1] <= rr && rr <= m[3]);
  const merge = mergeOf(c, r);
  if (merge && (merge[0] !== c || merge[1] !== r)) return null; // 結合した欄は左上の欄の文字だけが出る
  const st = cellStyle(files, xml, ref);
  if (st.shrink || st.rotation) return null; // 原本が縮小（Excel もプレビューも縮める）・縦書きの欄はそのまま
  const s = numOf(attrOf(found[1], 's'), 0);
  const box = rangeBox(lay, merge ? `${colName(merge[0])}${merge[1]}:${colName(merge[2])}${merge[3]}` : ref);
  const lines = text.split('\n');
  if (st.wrap || st.horizontal === 'distributed' || st.horizontal === 'justify') {
    // 原本の字体の幅で、どの行も折り返さずに欄の幅に入り、行の数が高さに入るなら、原本の大きさのまま（短い日付「11」・電話番号など。
    // はみ出さない側に大きめに数える emOf だけで見ると、入る字まで縮めていた。「文字の大きさの変更などは行わない」2026-12-08）
    const px0 = (st.size * 4) / 3;
    const prop = /[ＰP]/.test(st.font);
    const fitsAsIs = lines.every((l) => [...l].reduce((n, ch) => n + fitWidth(ch, prop), 0) * px0 + 4 <= box.w) && (lines.length === 1 || px0 * 1.2 + (lines.length - 1) * px0 * LINE_K <= box.h + 0.5);
    if (fitsAsIs) return null;
    // 折り返す欄でも、折り返さない欄（oneLine）に決めた2行以上の文字は、どの行も欄の幅で折れない大きさに（写真貼付用紙の施工業者名「太陽シルバーサービス㈱／行橋営業所」）
    const pt = fitLinesSize(lines, box.w, box.h, st.size, 4.5, oneLine && lines.length > 1, true);
    return pt < st.size ? sizedStyle(files, s, pt) : null;
  }
  // 1行の欄（折り返さない欄の改行は、Excel もプレビューも1行につなげて出す）。結合していない欄は、となりの空いた欄へはみ出せる。
  // 入るかどうかは原本の字体の幅で見る（ＭＳ Ｐ明朝の「（）・」は半分ほど。少し大きめに数える emOf だと、入る文字まで縮めていた）
  const px = (st.size * 4) / 3;
  const proportional = /[ＰP]/.test(st.font);
  const need = [...text.replace(/\n/g, '')].reduce((n, ch) => n + fitWidth(ch, proportional), 0) * px + CELL_PAD;
  let avail = box.w;
  if (!merge) {
    // となりへはみ出せるのは印刷の範囲の右端まで（その先は印刷で切れる）。前はシートの使っている範囲（dimension）で見ていて、
    // 大分市の理由書（表）（使っている範囲は IW 列・印刷は AC 列まで）の連絡先の電話番号などを縮めず、印刷で右が切れるところだった。2026-12-10
    const maxCol = spillTo ? colNum(spillTo) : (lastCol ?? colNum(/<dimension ref="[A-Z]+\d+:([A-Z]+)\d+"/.exec(xml)?.[1] ?? 'A')) || c;
    const row = new RegExp(`<row r="${r}"[^>]*>([\\s\\S]*?)</row>`).exec(xml)?.[1] ?? '';
    const filled = new Set([...row.matchAll(/<c r="([A-Z]+)\d+"[^>]*?(?:\/>|>([\s\S]*?)<\/c>)/g)].filter((m) => /<v>[^<]|<is>/.test(m[2] ?? '')).map((m) => colNum(m[1])));
    const empty = (cc: number) => cc >= 1 && cc <= maxCol && !mergeOf(cc, r) && !filled.has(cc);
    let [left, right] = [c, c];
    if (st.horizontal === 'general' || st.horizontal === 'left') while (empty(right + 1)) right++;
    else if (st.horizontal === 'right') while (empty(left - 1)) left--;
    else if (st.horizontal === 'center')
      while (empty(left - 1) && empty(right + 1)) {
        left--;
        right++;
      }
    for (let cc = left; cc <= right; cc++) if (cc !== c) avail += lay.colW(cc);
  }
  const safe = emOf(text.replace(/\n/g, '')) * px; // どの字体でも入るように少し大きめに数えた幅
  // はみ出せる欄に入れる大きさ（どの字体でも入るように safe で）
  const spillSize = () => {
    const pt = Math.max(3, Math.floor(((st.size * (avail - CELL_PAD)) / safe) * 2) / 2);
    return pt < st.size ? sizedStyle(files, s, pt) : null;
  };
  // 原本の字体なら入る：字の大きさは原本のまま。はみ出さない欄は「縮小して全体を表示する」だけ（入れば Excel は縮めない。原本の字体のない端末の用心）、
  // はみ出せる欄はそのまま（Excel と同じに、となりの空いた欄へはみ出す）。前ははみ出せる欄を少しだけ小さくしていて、写真貼付用紙の見出し
  // 「浴室（洗い場・浴槽まわり・出入口）」が 11pt から 10.5pt になっていた（ユーザーの指示「文字の大きさの変更などは行わないようにする」2026-12-08。2026-12-10 に直した）
  if (need <= avail) return safe + CELL_PAD <= avail || avail > box.w ? null : alignedStyle(files, s, {shrinkToFit: '1'});
  // 入らない長い文字：原本で1行の欄は1行のまま（折り返しを足さない）、入る大きさまでだけ縮める（ユーザーの指示「勝手な改行…は行わないようにする」
  // 「絶対原本の形を一番に最優先」2026-12-08。前は1行だと3/4より小さくなるとき、勝手に折り返して2行にしていた）
  return avail === box.w ? alignedStyle(files, s, {shrinkToFit: '1'}) : spillSize();
}

/** 欄の書式（s）を替える（欄があるときだけ） */
/** 欄の字を pt にして、行の高さを変える（委任状の保険給付額。ShinseiSheet の enlarge） */
function enlargeCell(files: Files, sheetName: string, e: NonNullable<ShinseiSheet['enlarge']>): void {
  const path = sheetPaths(files).get(sheetName);
  if (!path || !files[path]) return;
  let xml = strFromU8(files[path]);
  const found = cellRe(e.cell).exec(xml);
  if (!found) return;
  xml = setStyle(xml, e.cell, String(sizedStyle(files, numOf(attrOf(found[1], 's'), 0), e.pt)));
  for (const [r, ht] of e.rows) {
    xml = xml.replace(new RegExp(`<row r="${r}"(?=[\\s/>])([^>]*?)(/?)>`), (_, attrs: string, close: string) => `<row r="${r}"${attrs.replace(/\s(?:ht|customHeight)="[^"]*"/g, '')} ht="${ht}" customHeight="1"${close}>`);
  }
  files[path] = strToU8(xml);
}

function setStyle(xml: string, ref: string, style: string): string {
  const found = cellRe(ref).exec(xml);
  if (!found) return xml;
  const attrs = /\ss="\d+"/.test(found[1]) ? found[1].replace(/\ss="\d+"/, ` s="${style}"`) : ` s="${style}"${found[1]}`;
  const head = `<c r="${ref}"`;
  return xml.slice(0, found.index) + head + attrs + found[0].slice(head.length + found[1].length) + xml.slice(found.index + found[0].length);
}

// ---------------------------------------------------------------- □の一覧の欄は、1行ずつ折り返さずに
// ユーザーの指示「申請書の枠が込みの部分が無駄に行替えがされているため、修正する」（2026-10-25）：苅田町の写真の用紙の実施した工事種類（B4）は、
// 原本の2行（「■手すりの取り付け　□(2)段差の解消　□(3)…床材の変更」「□(4)引戸等への扉の取替　…□(6)その他(1)～(5)に付帯する工事」）が
// それぞれ欄の幅を数文字こえていて、Excel で「…床材の変」「更」のように4行に折り返していた。行の高さ・欄の大きさは原本のまま、入る大きさの字にする

/** 太字の字が太くなる分（画素。字体に太字のない HGSｺﾞｼｯｸM・ＭＳ Ｐゴシックの太字は、Windows が字ごとに1画素ほど太らせて描く） */
const BOLD_PX = 1;
/** 1行に入るかの余裕（パソコンの拡大率・字体のちがいで少し広く描かれても折り返さないように） */
const ROW_SAFE = 0.97;

/**
 * 字の幅（全角＝1）：半角の英数字・記号は見積書と同じ字ごとの幅（print/fit.ts の textEm）。ただし 0.55 より狭くは数えない
 * （HGSｺﾞｼｯｸM などの半角のかっこは ＭＳ Ｐゴシックより広い。狭く数えると、原本の 11pt でも入ることになってしまう）
 */
const rowEm = (s: string) => [...s].reduce((n, ch) => n + (/[ -~｡-ﾟ]/.test(ch) ? Math.max(0.55, textEm(ch)) : 1), 0);

/**
 * 幅 w（画素）の欄に、lines を1行ずつ（折り返さずに）入れる文字の大きさ（pt。0.5pt きざみで base から小さく）。いちばん小さくて minPt。
 * 太字は字ごとに BOLD_PX 広く数える。行の数は数えない（行の高さは原本のまま。原本の2行の欄に2行）
 */
export function oneRowPt(lines: string[], w: number, base: number, bold = false, minPt = 6): number {
  const avail = (w - CELL_PAD) * ROW_SAFE;
  const fits = (pt: number) => lines.every((l) => (rowEm(l) * pt * 4) / 3 + (bold ? [...l].length * BOLD_PX : 0) <= avail);
  for (let pt = base; pt > minPt; pt -= 0.5) if (fits(pt)) return pt;
  return minPt;
}

/**
 * □の一覧の欄（苅田町の写真の用紙の改修箇所・実施した工事種類）を、1行ずつ欄の幅に入る大きさにする（入るときは原本のまま）。
 * 箇所のない写真番号の用紙（原本の文字のまま）も同じ。原本の文字の一部に大きさのついた所（改修箇所の□の Segoe UI Symbol）は、その大きさのまま
 */
function fitCheckRows(files: Files, sheet: ShinseiSheet): void {
  const pp = sheet.photoPlace;
  const path = sheetPaths(files).get(sheet.sheet);
  if (!pp || !path || !files[path]) return;
  for (const ref of [pp.placeChecks, pp.kindChecks]) {
    if (!ref) continue;
    const xml = strFromU8(files[path]);
    const found = cellRe(ref).exec(xml);
    const text = cellText(xml, ref, sharedStrings(files));
    if (!found || !text.trim()) continue;
    const st = cellStyle(files, xml, ref);
    const pt = oneRowPt(text.replace(/\r/g, '').split('\n'), rangeBox(sheetLayout(xml), ref).w, st.size, st.bold);
    if (pt < st.size) files[path] = strToU8(setStyle(xml, ref, String(sizedStyle(files, numOf(attrOf(found[1], 's'), 0), pt))));
  }
}

// ---------------------------------------------------------------- 丸で囲む（性別・元号・要介護状態区分・改修状況）
// 欄の文字の位置を、列の幅・行の高さ・文字の大きさ・横の配置（中央・左）から計算して、楕円の図形を置く（前の申請の手書きの丸と同じ図形）。
// 画素は Excel の画面（100%）と同じ数え方：列の幅は標準の文字の数字の幅（8画素。4つの原本の図形の位置で確かめた）から、文字は 11pt＝15画素。

export const EMU = 9525; // 1画素
const MDW = 8;
/** 列の幅（Excel の文字数）→ 画素 */
const colPx = (width: number) => Math.trunc(((256 * width + Math.trunc(128 / MDW)) / 256) * MDW);
export const attrOf = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
export const numOf = (text: string | undefined, d: number) => (text !== undefined && text !== '' && Number.isFinite(Number(text)) ? Number(text) : d);

export type SheetLayout = {colW: (c: number) => number; rowH: (r: number) => number; merges: number[][]};

/** シートの列の幅・行の高さ（画素。1始まり）と結合した欄 */
/** 真偽の属性（Excel は "1"、LibreOffice で作った原本は "true" と書く。前は "1" だけを見ていて、LibreOffice の原本の折り返す欄を折り返さない欄として縮めていた） */
const isOn = (v: string | undefined) => v === '1' || v === 'true';

export function sheetLayout(xml: string): SheetLayout {
  const fmt = /<sheetFormatPr\b[^>]*>/.exec(xml)?.[0] ?? '';
  const defW = colPx(numOf(attrOf(fmt, 'defaultColWidth'), 9));
  const defH = (numOf(attrOf(fmt, 'defaultRowHeight'), 13.5) * 4) / 3;
  const cols = [...xml.matchAll(/<col\b[^>]*>/g)].map((m) => ({
    min: numOf(attrOf(m[0], 'min'), 0),
    max: numOf(attrOf(m[0], 'max'), 0),
    px: isOn(attrOf(m[0], 'hidden')) ? 0 : colPx(numOf(attrOf(m[0], 'width'), 9)),
  }));
  const rows = new Map<number, number>();
  for (const m of xml.matchAll(/<row\b[^>]*>/g)) {
    const ht = attrOf(m[0], 'ht');
    if (isOn(attrOf(m[0], 'hidden'))) rows.set(numOf(attrOf(m[0], 'r'), 0), 0);
    else if (ht !== undefined) rows.set(numOf(attrOf(m[0], 'r'), 0), (numOf(ht, 0) * 4) / 3);
  }
  const merges = [...xml.matchAll(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)].map((m) => [colNum(m[1]), Number(m[2]), colNum(m[3]), Number(m[4])]);
  return {colW: (c) => cols.find((x) => x.min <= c && c <= x.max)?.px ?? defW, rowH: (r) => rows.get(r) ?? defH, merges};
}

// ---------------------------------------------------------------- 印刷で1枚に入れる（特定福祉用具の xlsxEdit.ts の fitPrintPage と同じ）

const A4_IN = {w: 210 / 25.4, h: 297 / 25.4};

/** シートの印刷の範囲（ブックの名前の定義 _xlnm.Print_Area。localSheetId はシートの順番）。属性の順番は原本で違う
 * （福岡市・飯塚市・久留米市・大分市は localSheetId が name の前。前は name が先の書き方しか読めず、この4つは印刷の範囲がないことになっていた） */
function printArea(files: Files, sheet: string): [number, number, number, number] | null {
  const wb = strFromU8(files['xl/workbook.xml']);
  const index = [...wb.matchAll(/<sheet\b[^>]*>/g)].findIndex((m) => unesc(attrOf(m[0], 'name') ?? '') === sheet);
  for (const m of wb.matchAll(/<definedName\b([^>]*)>([^<]*)<\/definedName>/g)) {
    if (attrOf(m[1], 'name') !== '_xlnm.Print_Area' || Number(attrOf(m[1], 'localSheetId')) !== index) continue;
    const r = /\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)$/.exec(unesc(m[2]).split(',')[0]);
    if (r) return [colNum(r[1]), Number(r[2]), colNum(r[3]), Number(r[4])];
  }
  return null;
}

/**
 * シートの印刷の大きさ：印刷の範囲（Print_Area。なければシートの使っている範囲）が、今の倍率で A4 の余白の内側の何倍か（幅・高さの大きい方）。
 * 1 より大きいと Excel で印刷したときに2枚以上に分かれる。手動の改ページ・「ページに合わせる」があれば null（原本の決めたとおりに印刷する）
 */
export function printOverflow(files: Files, sheet: string): number | null {
  const path = sheetPaths(files).get(sheet);
  if (!path || !files[path]) return null;
  const xml = strFromU8(files[path]);
  if (/<pageSetUpPr\b[^>]*fitToPage="(?:1|true)"/.test(xml) || /<(?:rowBreaks|colBreaks)\b/.test(xml)) return null;
  const dim = /<dimension ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/.exec(xml);
  const area = printArea(files, sheet) ?? (dim ? [colNum(dim[1]), Number(dim[2]), colNum(dim[3]), Number(dim[4])] : null);
  if (!area) return null;
  const [c1, r1, c2, r2] = area;
  const lay = sheetLayout(xml);
  let w = 0;
  for (let c = c1; c <= c2; c++) w += lay.colW(c);
  let h = 0;
  for (let r = r1; r <= r2; r++) h += lay.rowH(r);
  const margins = /<pageMargins\b[^>]*>/.exec(xml)?.[0] ?? '';
  const m = (k: string, d: number) => numOf(attrOf(margins, k), d);
  const setup = /<pageSetup\b[^>]*>/.exec(xml)?.[0] ?? '';
  const paper = attrOf(setup, 'orientation') === 'landscape' ? {w: A4_IN.h, h: A4_IN.w} : A4_IN;
  const scale = numOf(attrOf(setup, 'scale'), 100) / 100;
  const availW = (paper.w - m('left', 0.7) - m('right', 0.7)) * 96;
  const availH = (paper.h - m('top', 0.75) - m('bottom', 0.75)) * 96;
  return Math.max((w * scale) / availW, (h * scale) / availH);
}

/**
 * 平面図のシートを A4 の紙いっぱいに印刷する（ユーザーの指示「一度EXCELに落として、印刷しようとすると、小さく表示されてします。A４用紙いっぱいに印刷されるようにしたい」
 * 2026-12-03。行橋市の原本の平面図のシートは印刷の範囲がなく、使っている範囲（A1:AU79）が紙より大きいので、「1ページに収める」で印刷すると図が左上に小さく出た）。
 * 印刷の範囲＝A1 から表題・平面図・工事内容の欄まで（左右はまん中）。その範囲がほぼ紙の大きさなら「1ページに合わせる」、紙より小さければ紙に入る大きな倍率に
 */
export function fillPlanPage(files: Files, sheet: ShinseiSheet): void {
  const path = sheetPaths(files).get(sheet.sheet);
  if (!path || !files[path] || !sheet.plan) return;
  const ends = [sheet.plan, sheet.name, sheet.legend?.box, sheet.legend?.cell].filter((x): x is string => !!x).flatMap((r) => r.split(':'));
  const cs = ends.map((r) => colNum(/^[A-Z]+/.exec(r)?.[0] ?? 'A'));
  const rs = ends.map((r) => Number(/\d+$/.exec(r)?.[0] ?? 1));
  const [c2, r2] = [Math.max(...cs) + 1, Math.max(...rs) + 1];
  let xml = strFromU8(files[path]);
  const lay = sheetLayout(xml);
  let w = 0;
  for (let c = 1; c <= c2; c++) w += lay.colW(c);
  let h = 0;
  for (let r = 1; r <= r2; r++) h += lay.rowH(r);
  const margins = /<pageMargins\b[^>]*>/.exec(xml)?.[0] ?? '';
  const m = (k: string, d: number) => numOf(attrOf(margins, k), d);
  const setup = /<pageSetup\b[^>]*>/.exec(xml)?.[0] ?? '';
  const paper = attrOf(setup, 'orientation') === 'landscape' ? {w: A4_IN.h, h: A4_IN.w} : A4_IN;
  const availW = (paper.w - m('left', 0.7) - m('right', 0.7)) * 96;
  const availH = (paper.h - m('top', 0.75) - m('bottom', 0.75)) * 96;
  const fit = Math.min(availW / w, availH / h);
  if (fit < 1.05) {
    // ほぼ紙の大きさ：印刷の範囲を「1ページに合わせる」（字体のちがう PC で少し広くなっても1枚に入る。小さくはしない＝今の大きさ）
    if (/<pageSetUpPr\b/.test(xml)) xml = xml.replace(/<pageSetUpPr\b([^>]*?)\s*(\/?)>/, (_, attrs: string, close: string) => `<pageSetUpPr${attrs.replace(/\sfitToPage="[^"]*"/, '')} fitToPage="1"${close}>`);
    else if (/<sheetPr\b[^>]*\/>/.test(xml)) xml = xml.replace(/<sheetPr\b([^>]*?)\s*\/>/, '<sheetPr$1><pageSetUpPr fitToPage="1"/></sheetPr>');
    else if (/<sheetPr\b/.test(xml)) xml = xml.replace('</sheetPr>', '<pageSetUpPr fitToPage="1"/></sheetPr>');
    else xml = xml.replace(/(<worksheet\b[^>]*>)/, '$1<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>');
    xml = xml.replace(/<pageSetup\b[^>]*?\/?>/, (tag) => tag.replace(/\s(?:fitToWidth|fitToHeight|scale)="[^"]*"/g, '').replace(/<pageSetup\b/, '<pageSetup fitToWidth="1" fitToHeight="1"'));
  } else {
    // 紙より小さい範囲：紙に入るいちばん大きな倍率（字体のちがいで2枚にならないよう、少し小さめ）
    const scale = Math.min(400, Math.floor(fit * 97));
    xml = xml.replace(/(<pageSetUpPr\b[^>]*?)\sfitToPage="[^"]*"/, '$1');
    xml = xml.replace(/<pageSetup\b[^>]*?\/?>/, (tag) => tag.replace(/\s(?:fitToWidth|fitToHeight|scale)="[^"]*"/g, '').replace(/<pageSetup\b/, `<pageSetup scale="${scale}"`));
  }
  if (!/<printOptions\b/.test(xml)) xml = xml.replace(/<pageMargins\b/, '<printOptions horizontalCentered="1"/><pageMargins');
  files[path] = strToU8(xml);
  // 印刷の範囲（あればそのシートのものを置きかえる）
  let wb = strFromU8(files['xl/workbook.xml']);
  const index = [...wb.matchAll(/<sheet\b[^>]*>/g)].findIndex((mm) => unesc(attrOf(mm[0], 'name') ?? '') === sheet.sheet);
  if (index < 0) return;
  const quoted = `'${sheet.sheet.replace(/'/g, "''")}'`;
  const def = `<definedName name="_xlnm.Print_Area" localSheetId="${index}">${esc(quoted)}!$A$1:$${colName(c2)}$${r2}</definedName>`;
  // 属性の順番は原本で違う（localSheetId が name の前の原本もある）。name が先の書き方だけを探すと、見つからずに同じシートの印刷の範囲が2つになる
  const same = [...wb.matchAll(/<definedName\b([^>]*)>[^<]*<\/definedName>/g)].find((mm) => attrOf(mm[1], 'name') === '_xlnm.Print_Area' && Number(attrOf(mm[1], 'localSheetId')) === index);
  if (same) wb = wb.replace(same[0], def);
  else if (/<definedNames>/.test(wb)) wb = wb.replace('<definedNames>', `<definedNames>${def}`);
  else wb = wb.replace('</sheets>', `</sheets><definedNames>${def}</definedNames>`);
  files['xl/workbook.xml'] = strToU8(wb);
}

/**
 * 印刷で少しだけはみ出すシートは「1ページに合わせる」にする（広域連合の様式第2号・第7号・内訳明細書・写真貼付用紙などは、原本のままだと Excel で印刷すると
 * 2〜4枚に分かれた 2026-10-26）。縮めるのは入りきらないときだけ（大きくはしない）。大きくはみ出すシート（maxOver より大きい）・手動の改ページのあるシートはそのまま
 */
export function fitPrintPage(files: Files, sheet: string, maxOver = 1.35): boolean {
  const over = printOverflow(files, sheet);
  if (over === null || over <= 1.001 || over > maxOver) return false;
  const path = sheetPaths(files).get(sheet)!;
  let xml = strFromU8(files[path]);
  if (/<pageSetUpPr\b/.test(xml)) xml = xml.replace(/<pageSetUpPr\b([^>]*?)\s*(\/?)>/, (_, attrs: string, close: string) => `<pageSetUpPr${attrs.replace(/\sfitToPage="[^"]*"/, '')} fitToPage="1"${close}>`);
  else if (/<sheetPr\b[^>]*\/>/.test(xml)) xml = xml.replace(/<sheetPr\b([^>]*?)\s*\/>/, '<sheetPr$1><pageSetUpPr fitToPage="1"/></sheetPr>');
  else if (/<sheetPr\b/.test(xml)) xml = xml.replace('</sheetPr>', '<pageSetUpPr fitToPage="1"/></sheetPr>');
  else xml = xml.replace(/(<worksheet\b[^>]*>)/, '$1<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>');
  xml = xml.replace(/<pageSetup\b[^>]*?\/?>/, (tag) => tag.replace(/\s(?:fitToWidth|fitToHeight)="[^"]*"/g, '').replace(/<pageSetup\b/, '<pageSetup fitToWidth="1" fitToHeight="1"'));
  if (!/<pageSetup\b/.test(xml)) xml = xml.replace(/(<pageMargins\b[^>]*\/>)/, '$1<pageSetup paperSize="9" fitToWidth="1" fitToHeight="1"/>');
  files[path] = strToU8(xml);
  return true;
}

type CellStyle = {size: number; font: string; bold: boolean; horizontal: string; vertical: string; shrink: boolean; indent: number; wrap: boolean; rotation: number};

/** styles.xml の中身（字体・塗り・罫線・書式の XML を番号の順に。表示形式の番号 → 書き方。決まった色の番号の色を替えていればその色） */
export type StyleParts = {fonts: string[]; fills: string[]; borders: string[]; xfs: string[]; numFmts: Map<number, string>; palette: string[]};
const styleCache = new WeakMap<Uint8Array, StyleParts>();

/** styles.xml を項目ごとに分ける（ファイルの中身ごとに覚えておく） */
export function styleParts(files: Files): StyleParts {
  const f = files['xl/styles.xml'];
  const cached = f && styleCache.get(f);
  if (cached) return cached;
  const st = f ? strFromU8(f) : '';
  const list = (outer: string, inner: string) => [...(new RegExp(`<${outer}\\b[^>]*>([\\s\\S]*?)</${outer}>`).exec(st)?.[1] ?? '').matchAll(new RegExp(`<${inner}\\b[^>]*?(?:/>|>[\\s\\S]*?</${inner}>)`, 'g'))].map((m) => m[0]);
  const numFmts = new Map<number, string>();
  for (const m of st.matchAll(/<numFmt\b[^>]*>/g)) numFmts.set(numOf(attrOf(m[0], 'numFmtId'), -1), unesc(attrOf(m[0], 'formatCode') ?? ''));
  const palette = [...(/<indexedColors\b[^>]*>([\s\S]*?)<\/indexedColors>/.exec(st)?.[1] ?? '').matchAll(/<rgbColor rgb="([0-9A-Fa-f]{6,8})"/g)].map((m) => m[1].slice(-6));
  const out: StyleParts = {fonts: list('fonts', 'font'), fills: list('fills', 'fill'), borders: list('borders', 'border'), xfs: list('cellXfs', 'xf'), numFmts, palette};
  if (f) styleCache.set(f, out);
  return out;
}

/** 欄の文字の大きさ・字体・配置（styles.xml の書式） */
function cellStyle(files: Files, xml: string, ref: string): CellStyle {
  const {fonts, xfs} = styleParts(files);
  const xf = xfs[numOf(attrOf(cellRe(ref).exec(xml)?.[1] ?? '', 's'), 0)] ?? '';
  const font = fonts[numOf(attrOf(xf, 'fontId'), 0)] ?? '';
  const align = /<alignment\b[^>]*>/.exec(xf)?.[0] ?? '';
  return {
    size: numOf(/<sz val="([\d.]+)"/.exec(font)?.[1], 11),
    font: unesc(/<name val="([^"]*)"/.exec(font)?.[1] ?? ''),
    bold: /<b(?:\s+val="(?:1|true)")?\s*\/>/.test(font),
    horizontal: attrOf(align, 'horizontal') ?? 'general',
    vertical: attrOf(align, 'vertical') ?? 'bottom',
    shrink: isOn(attrOf(align, 'shrinkToFit')),
    indent: numOf(attrOf(align, 'indent'), 0),
    wrap: isOn(attrOf(align, 'wrapText')),
    rotation: numOf(attrOf(align, 'textRotation'), 0),
  };
}

/**
 * プロポーショナルの字体（ＭＳ Ｐゴシック・ＭＳ Ｐ明朝）で全角と幅の違う文字（全角＝1。同じ幅の IPA Pゴシックで測った）。
 * 全角のすき間（　）は、前の申請で手で書いた丸の位置（苅田町の性別・要介護状態区分、みやこ町・広域連合の改修状況）に合わせて 0.75
 */
// 全角のかっこ（理由書の「要支援 （ １ ・２ ）」）はＭＳ Ｐ明朝では半分ほど。1文字で数えると丸が右へ1字ほどずれた（2026-10-22）
const P_WIDTH: Record<string, number> = {'（': 0.5, '）': 0.5, '　': 0.75, ' ': 0.27, '・': 0.5, '０': 0.68, '１': 0.49, '２': 0.66, '３': 0.64, '４': 0.68, '５': 0.66, '６': 0.66, '７': 0.61, '８': 0.68, '９': 0.66};
/**
 * 欄に入るかを見るときの字の幅：半角の数字は、Excel が列の幅を決める数字の幅（ＭＳ Ｐゴシック 11pt で 8px＝0.55字）。
 * ほかの半角と同じ 0.6 で数えると、2けたの日付の欄（幅 2.63）の「11」「28」が入らないことになり、原本の 11pt を 10pt にしていた
 * （福岡市の完了届出書の月・日。ユーザーの指示「文字の大きさの変更などは行わないようにする」2026-12-08。2026-12-10 に直した）
 */
const fitWidth = (ch: string, proportional: boolean) => (proportional && ch >= '0' && ch <= '9' ? 0.55 : charWidth(ch, proportional));
/** 文字の幅（全角＝1） */
function charWidth(ch: string, proportional: boolean): number {
  if (proportional && P_WIDTH[ch] !== undefined) return P_WIDTH[ch];
  const c = ch.charCodeAt(0);
  const half = c < 0x2000 || (c >= 0xff61 && c <= 0xff9f);
  return half ? (proportional ? 0.6 : 0.5) : 1;
}

export type Box = {x: number; y: number; w: number; h: number}; // 画素（シートの左上から）

/** 欄（結合した範囲）の text の start〜end 文字目の位置：左・幅・まん中の高さ・文字の大きさ（画素）と、欄の高さ */
type Span = {tx: number; tw: number; cy: number; em: number; height: number};

function textSpan(lay: SheetLayout, st: CellStyle, ref: string, text: string, start: number, end: number): Span {
  const {xs, ws, cy, cys, em, height} = textLayout(lay, st, ref, text);
  const tx = start < xs.length ? xs[start] : (xs[xs.length - 1] ?? 0) + (ws[ws.length - 1] ?? 0);
  const tw = ws.slice(start, end).reduce((a, b) => a + b, 0);
  // 改行のある欄は、その行の高さ。丸の高さは行の高さに収める（となりの行にかからない）
  const multi = text.includes('\n');
  return {tx, tw, cy: cys[start] ?? cy, em, height: multi ? em * 1.2 + 4 : height};
}

/** 欄の文字の1文字ずつの左の位置と幅（画素。シートの左上から）、まん中の高さ・文字の大きさ・欄の高さ（Excel の画面と同じ数え方） */
function textLayout(lay: SheetLayout, st: CellStyle, ref: string, text: string): {xs: number[]; ws: number[]; cy: number; cys: number[]; em: number; height: number} {
  const [, col = 'A', row = '1'] = /^([A-Z]+)(\d+)$/.exec(ref) ?? [];
  const c0 = colNum(col);
  const r0 = Number(row);
  const [c1, r1, c2, r2] = lay.merges.find((m) => m[0] === c0 && m[1] === r0) ?? [c0, r0, c0, r0];
  const sum = (from: number, to: number, size: (i: number) => number) => {
    let t = 0;
    for (let i = from; i <= to; i++) t += size(i);
    return t;
  };
  const left = sum(1, c1 - 1, lay.colW);
  const width = sum(c1, c2, lay.colW);
  const top = sum(1, r1 - 1, lay.rowH);
  const height = sum(r1, r2, lay.rowH);
  const pad = 2; // 罫線と文字のあいだ
  const proportional = /[ＰP]/.test(st.font);
  // 改行のある欄（理由書の「明治／大正／昭和」）は行ごとに並べる（行の高さは文字の 1.2 倍、行のまとまりを欄の縦の位置にそろえる）
  const lines = text.split('\n');
  const lineWidths = lines.map((l) => l.split('').map((ch) => charWidth(ch, proportional) * Math.round((st.size * 4) / 3)));
  const widest = Math.max(...lineWidths.map((w) => w.reduce((a, b) => a + b, 0)));
  const scale = st.shrink && widest > width - 2 * pad ? (width - 2 * pad) / widest : 1; // 縮小して全体を表示する
  const em = Math.round((st.size * 4) / 3) * scale;
  const lh = lines.length > 1 ? em * 1.2 : 0;
  const block = lh * (lines.length - 1);
  const mid = st.vertical === 'center' ? top + height / 2 : st.vertical === 'top' ? top + pad + em * 0.6 + block / 2 : top + height - pad - em * 0.6 - block / 2;
  const xs: number[] = [];
  const ws: number[] = [];
  const cys: number[] = [];
  lines.forEach((_, li) => {
    const widths = lineWidths[li];
    const total = widths.reduce((a, b) => a + b, 0);
    const x0 =
      st.horizontal === 'center' || st.horizontal === 'centerContinuous' || st.horizontal === 'distributed'
        ? left + (width - total * scale) / 2
        : st.horizontal === 'right'
          ? left + width - pad - total * scale
          : left + pad + st.indent * em;
    const y = mid - block / 2 + li * lh;
    let x = x0;
    for (const w of widths) {
      xs.push(x);
      ws.push(w * scale);
      cys.push(y);
      x += w * scale;
    }
    if (li < lines.length - 1) {
      xs.push(x); // 改行の文字（幅なし）
      ws.push(0);
      cys.push(y);
    }
  });
  return {xs, ws, cy: cys[0] ?? mid, cys, em, height};
}

/** 欄（結合した範囲）の text の start〜end 文字目を囲む楕円の位置 */
function markBox(lay: SheetLayout, st: CellStyle, ref: string, text: string, start: number, end: number): Box {
  const {tx, tw, cy, em, height} = textSpan(lay, st, ref, text, start, end);
  // 高さは欄に収まるだけ（文字の2倍まで）。幅は文字の四すみが入るだけ（左右に文字の半分はあける）
  const b = Math.max(em * 0.6, Math.min(height - 4, em * 2) / 2);
  const inner = Math.min(0.9, ((em * 0.42) / b) ** 2);
  const a = Math.max((tw / 2 + em * 0.2) / Math.sqrt(1 - inner), tw / 2 + em * 0.5);
  return {x: tx + tw / 2 - a, y: cy - b, w: 2 * a, h: 2 * b};
}

/** 画素 → 列（行）の番号（0始まり）とその中の位置（EMU） */
function anchorAt(px: number, size: (i: number) => number): [number, number] {
  let i = 1;
  let acc = 0;
  while (i < 16384 && acc + size(i) <= px) acc += size(i++);
  return [i - 1, Math.max(0, Math.round((px - acc) * EMU))];
}

/** 図形の置き場所（左上と右下の欄と、その中の位置） */
function fromTo(lay: SheetLayout, box: Box): string {
  const [c1, co1] = anchorAt(box.x, lay.colW);
  const [r1, ro1] = anchorAt(box.y, lay.rowH);
  const [c2, co2] = anchorAt(box.x + box.w, lay.colW);
  const [r2, ro2] = anchorAt(box.y + box.h, lay.rowH);
  return (
    `<xdr:from><xdr:col>${c1}</xdr:col><xdr:colOff>${co1}</xdr:colOff><xdr:row>${r1}</xdr:row><xdr:rowOff>${ro1}</xdr:rowOff></xdr:from>` +
    `<xdr:to><xdr:col>${c2}</xdr:col><xdr:colOff>${co2}</xdr:colOff><xdr:row>${r2}</xdr:row><xdr:rowOff>${ro2}</xdr:rowOff></xdr:to>`
  );
}

/**
 * 回した図形の置き場所（from・to）の四角。Excel は 45〜135°・225〜315° 回した図形の置き場所を、回す前の四角をまん中で 90°回した四角
 * （縦と横を入れかえた四角）で持つ（LibreOffice の読み込みも同じ）。回す前の四角のままだと、Excel で写真の形・位置がくずれる
 * （縦に回した写真を枠の左に寄せると、回す前の四角が紙の左の端より外に出て、置き場所が切れる）
 */
function anchorBox(box: Box, rot = 0): Box {
  const r = normRot(rot);
  if (!((r >= 45 && r < 135) || (r >= 225 && r < 315))) return box;
  return {x: box.x + (box.w - box.h) / 2, y: box.y + (box.h - box.w) / 2, w: box.h, h: box.w};
}

const emu = (px: number) => Math.round(px * EMU);
/** 図形の位置と大きさ。rot＝右回りの角度（度。回す前の四角のまん中で回る） */
const xfrm = (box: Box, rot = 0) =>
  `<a:xfrm${rot ? ` rot="${Math.round(rot * 60000)}"` : ''}><a:off x="${emu(box.x)}" y="${emu(box.y)}"/><a:ext cx="${emu(box.w)}" cy="${emu(box.h)}"/></a:xfrm>`;

/** 楕円の図形（前の申請の丸と同じ：塗りなし・黒の線） */
function ellipseXml(lay: SheetLayout, box: Box, id: number): string {
  return (
    `<xdr:twoCellAnchor>${fromTo(lay, box)}` +
    `<xdr:sp macro="" textlink=""><xdr:nvSpPr><xdr:cNvPr id="${id}" name="楕円 ${id}"/><xdr:cNvSpPr/></xdr:nvSpPr>` +
    `<xdr:spPr>${xfrm(box)}<a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom><a:noFill/>` +
    `<a:ln w="12700"><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:ln></xdr:spPr></xdr:sp><xdr:clientData/></xdr:twoCellAnchor>`
  );
}

/** 相対の場所（../drawings/drawing1.xml）→ ファイルの名前（xl/drawings/drawing1.xml） */
export function resolvePath(from: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = from.split('/').slice(0, -1);
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

const REL_DRAWING = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing';

/** シートの図形のファイル（xl/drawings/drawing1.xml）。なければ作る（図形のないシート：みやこ町の支給申請書・行橋市の申請書） */
function drawingOf(files: Files, sheetPath: string): string {
  const relsPath = sheetPath.replace(/([^/]+)$/, '_rels/$1.rels');
  let rels = files[relsPath] ? strFromU8(files[relsPath]) : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
  let sheetXml = strFromU8(files[sheetPath]);
  const rid = /<drawing\b[^>]*r:id="([^"]+)"/.exec(sheetXml)?.[1];
  const rel = rid ? [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((r) => attrOf(r, 'Id') === rid) : undefined;
  const target = rel && attrOf(rel, 'Target');
  if (rid) return target ? resolvePath(sheetPath, target) : ''; // 図形のつながりが壊れていたら足さない（<drawing> は1つだけ）
  let n = 1;
  while (files[`xl/drawings/drawing${n}.xml`]) n++;
  const path = `xl/drawings/drawing${n}.xml`;
  files[path] = strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"></xdr:wsDr>',
  );
  let k = 1;
  while (rels.includes(`Id="rId${k}"`)) k++;
  rels = rels.replace('</Relationships>', `<Relationship Id="rId${k}" Type="${REL_DRAWING}" Target="../drawings/drawing${n}.xml"/></Relationships>`);
  files[relsPath] = strToU8(rels);
  // <drawing> は pageSetup などのうしろ、legacyDrawing・tableParts などの前（Excel の決まった順）
  const tag = `<drawing r:id="rId${k}"/>`;
  const next = /<(?:legacyDrawing|legacyDrawingHF|drawingHF|picture|oleObjects|controls|webPublishItems|tableParts|extLst)\b/.exec(sheetXml);
  sheetXml = next ? sheetXml.slice(0, next.index) + tag + sheetXml.slice(next.index) : sheetXml.replace('</worksheet>', `${tag}</worksheet>`);
  if (!/xmlns:r=/.test(/<worksheet\b[^>]*>/.exec(sheetXml)?.[0] ?? '')) sheetXml = sheetXml.replace(/<worksheet\b/, '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"');
  files[sheetPath] = strToU8(sheetXml);
  const ct = strFromU8(files['[Content_Types].xml']);
  files['[Content_Types].xml'] = strToU8(ct.replace('</Types>', `<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`));
  return path;
}

/** needles を順に探して、i 番目の文字の位置（start〜end）。見つからなければ null */
function findNeedle(text: string, needles: string[], i: number): [number, number] | null {
  let from = 0;
  for (let k = 0; k <= i && k < needles.length; k++) {
    const at = text.indexOf(needles[k], from);
    if (at < 0) break;
    if (k === i) return [at, at + needles[k].length];
    from = at + needles[k].length;
  }
  // 原本の並びがちがう（飯塚市の住宅改修の利用「無・有」）：その字が1つだけなら、その位置
  const at = i < needles.length ? text.indexOf(needles[i]) : -1;
  return at >= 0 && text.indexOf(needles[i], at + 1) < 0 ? [at, at + needles[i].length] : null;
}

/** 範囲（'A9:S31'。結合した欄の左上だけでもよい）の位置と大きさ（画素。シートの左上から） */
export function rangeBox(lay: SheetLayout, range: string): Box {
  const m = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(range);
  if (!m) return {x: 0, y: 0, w: 0, h: 0};
  let [c1, r1, c2, r2] = [colNum(m[1]), Number(m[2]), colNum(m[3] ?? m[1]), Number(m[4] ?? m[2])];
  const merged = lay.merges.find((x) => x[0] === c1 && x[1] === r1);
  if (!m[3] && merged) [c1, r1, c2, r2] = merged;
  const sum = (from: number, to: number, size: (i: number) => number) => {
    let t = 0;
    for (let i = from; i <= to; i++) t += size(i);
    return t;
  };
  return {x: sum(1, c1 - 1, lay.colW), y: sum(1, r1 - 1, lay.rowH), w: sum(c1, c2, lay.colW), h: sum(r1, r2, lay.rowH)};
}

/** 図形のファイルの次の番号（cNvPr の id） */
const nextShapeId = (d: string) => Math.max(1, ...[...d.matchAll(/<xdr:cNvPr\b[^>]*\sid="(\d+)"/g)].map((m) => Number(m[1]))) + 1;

/**
 * 平面図の工事内容：範囲いっぱいのテキストボックス（線・塗りなし、12pt、1行に1箇所）。前の申請の平面図と同じ形で、Excel で動かしたり直したりできる。
 * 行が多くて枠からあふれても隠さない（切り取らない）。平面図そのもの（横棒＝横手すり、丸＝縦手すり、番号）はユーザーが Excel で描く
 */
function drawLegend(files: Files, sheet: ShinseiSheet, lines: string[]): void {
  const range = sheet.legend?.box;
  const path = sheetPaths(files).get(sheet.sheet);
  if (!range || lines.length === 0 || !path || !files[path]) return;
  const lay = sheetLayout(strFromU8(files[path]));
  const box = rangeBox(lay, range);
  const drawing = drawingOf(files, path);
  const d = drawing && files[drawing] ? strFromU8(files[drawing]) : '';
  if (!d.includes('</xdr:wsDr>')) return;
  const id = nextShapeId(d);
  // そのほかの行の下げ幅は、枠の字体（テーマの字体。行橋市は游ゴシック）に合わせる
  if (fixedPitch(themeFont(files))) lines = hangLines(lines, true);
  // 文字は 12pt。行が多くて枠に入らなければ小さくする（まわりの余白は左右 0.1インチ・上下 0.05インチ）
  const sz = Math.round(fitLinesSize(lines, box.w - 19.2 + 6, box.h - 9.6 + 4, 12) * 100);
  const paras = lines.map((l) => `<a:p><a:r><a:rPr lang="ja-JP" altLang="en-US" sz="${sz}"/><a:t>${esc(l)}</a:t></a:r></a:p>`).join('');
  const xml =
    `<xdr:twoCellAnchor>${fromTo(lay, box)}<xdr:sp macro="" textlink=""><xdr:nvSpPr><xdr:cNvPr id="${id}" name="工事内容 ${id}"/><xdr:cNvSpPr txBox="1"/></xdr:nvSpPr>` +
    `<xdr:spPr>${xfrm(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="9525"><a:noFill/></a:ln></xdr:spPr>` +
    `<xdr:txBody><a:bodyPr wrap="square" rtlCol="0" anchor="t"/><a:lstStyle/>${paras}</xdr:txBody></xdr:sp><xdr:clientData/></xdr:twoCellAnchor>`;
  files[drawing] = strToU8(d.replace('</xdr:wsDr>', `${xml}</xdr:wsDr>`));
}

const REL_IMAGE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** 写真の枠（範囲）に写真を置く位置：縦横の比はそのまま、枠に収まるだけ大きく、まん中に（まわりに 4画素あける） */
export function photoFit(frame: Box, w: number, h: number): Box {
  const {x, y, w: pw, h: ph} = photoPlacement(frame, w, h);
  return {x, y, w: pw, h: ph};
}

/**
 * 向き・大きさ・位置を直した写真を枠に置く位置：回す前の写真の四角（まん中は枠のまん中。位置 x・y を直していればその分ずらす）と、右回りの角度。
 * 回したあとの写真（の外側の四角）が枠に収まるだけ大きくして、その scale 倍にする（1 より大きくしないので、写真は枠からはみ出さない）。
 * 位置は、回したあとの写真の外側の四角と枠（余白の内側）の空きの中で動かす（−1 で左・上の端、1 で右・下の端。`photoSlack`）。
 * 画面のプレビュー・写真の欄と、Excel の写真の図形（この四角に置いて rot だけ回す）で同じ計算を使う
 */
export function photoPlacement(frame: Box, w: number, h: number, edit?: PhotoEdit, pad = 4): Box & {rot: number} {
  const rot = normRot(edit?.rot ?? 0);
  const {k, sx, sy} = placeScale(frame, w, h, edit, pad);
  const [pw, ph] = [Math.max(w, 1) * k, Math.max(h, 1) * k];
  const [cx, cy] = [frame.x + frame.w / 2 + (clampOff(edit?.x) * sx) / 2, frame.y + frame.h / 2 + (clampOff(edit?.y) * sy) / 2];
  return {x: cx - pw / 2, y: cy - ph / 2, w: pw, h: ph, rot};
}

/** 写真を動かせる空き（画素。回したあとの写真の外側の四角と、枠の余白の内側との差）。位置を1動かすと、空きの半分だけ動く */
export function photoSlack(frame: Box, w: number, h: number, edit?: PhotoEdit, pad = 4): {sx: number; sy: number} {
  const {sx, sy} = placeScale(frame, w, h, edit, pad);
  return {sx, sy};
}

function placeScale(frame: Box, w: number, h: number, edit: PhotoEdit | undefined, pad: number): {k: number; sx: number; sy: number} {
  const t = (normRot(edit?.rot ?? 0) * Math.PI) / 180;
  const [c, s] = [Math.abs(Math.cos(t)), Math.abs(Math.sin(t))];
  const [bw, bh] = [Math.max(w, 1) * c + Math.max(h, 1) * s, Math.max(w, 1) * s + Math.max(h, 1) * c];
  const [fw, fh] = [Math.max(0, frame.w - 2 * pad), Math.max(0, frame.h - 2 * pad)];
  const k = Math.min(fw / bw, fh / bh) * clampScale(edit?.scale ?? 1);
  return {k, sx: Math.max(0, fw - bw * k), sy: Math.max(0, fh - bh * k)};
}

/** 写真の横（上）に書く内容の文字の大きさ（pt）。入らなければ小さくする（いちばん小さくて NOTE_MIN_PT） */
export const NOTE_PT = 10.5;
const NOTE_MIN_PT = 6;
/** 書く欄のまわりの余白（画素）：左右・上下 */
export const NOTE_INSET = {x: 5, y: 3};
/**
 * 横の写真の下に書くとき、写真の所と書く欄のあいだにあける画素（文字の半行ほど）。ユーザーの指示「写真と文字の位置を少しだけずらす。
 * （文字をもう少し下にする）」（2026-10-25）：前は写真のすぐ下（写真の下の端から字の上まで 9画素ほど）で、文字が写真にくっついて見えた
 */
export const NOTE_GAP = 8;

/** 写真の枠を、写真の所（photo）と書く欄（note）に分けた四角。書くことがなければ note は null（写真は枠いっぱい）。align は書く欄の文字のそろえ方 */
export type PhotoNoteLayout = {photo: Box; note: Box | null; align: 'left' | 'center'};

/**
 * 写真の枠を、写真の所と書く欄に分ける（ユーザーの指示「写真をめいいっぱいにしない。縦写真の場合、写真を左に寄せてスペースをつくる。
 * 横写真の場合、上にスペースをあけて入力スペースをつくるなど、バランスよく」、2026-10-21）。
 * 縦長の写真（回したあとで）：枠の高さに合わせた写真の幅（枠の幅の 62% まで）をまん中に、写真の右の空いた所を書く欄に（左ぞろえ。
 * ユーザーの指示「縦型の写真の場合は、中央に、その縦型の写真を持ってきて、その右側に長さ…高さ…を右側の空いたスペースに」2026-10-29。前は写真を左に寄せていた）。
 * 横長の写真・写真のない枠：上に写真、その下に NOTE_GAP あけて書く欄（あけた分もふくめて、行の数に合わせて枠の高さの 16〜32%。写真の高さが余れば写真の下から）。
 * 書く欄の文字は中央ぞろえ（ユーザーの指示「画像を上にもってきて、画像の下に寸法をもってくる」「文字については、中央ぞろえにする」2026-10-22。前は書く欄が上）。
 * どれも枠の中。画面のプレビューと Excel で同じ計算を使う
 */
export function photoNoteLayout(frame: Box, size: {w: number; h: number; rot?: number} | null, lines: string[], pad = 4): PhotoNoteLayout {
  if (lines.length === 0) return {photo: frame, note: null, align: 'left'};
  let ratio = 0; // 回したあとの写真の 高さ÷幅（写真がなければ 0）
  if (size) {
    const t = (normRot(size.rot ?? 0) * Math.PI) / 180;
    const [c, s] = [Math.abs(Math.cos(t)), Math.abs(Math.sin(t))];
    const [bw, bh] = [Math.max(size.w, 1) * c + Math.max(size.h, 1) * s, Math.max(size.w, 1) * s + Math.max(size.h, 1) * c];
    if (bh > bw * 1.05) {
      const pw = Math.min(frame.w * 0.62, ((frame.h - 2 * pad) * bw) / bh + 2 * pad);
      const px = frame.x + (frame.w - pw) / 2;
      return {photo: {x: px, y: frame.y, w: pw, h: frame.h}, note: {x: px + pw, y: frame.y, w: frame.x + frame.w - (px + pw), h: frame.h}, align: 'left'};
    }
    ratio = bh / bw;
  }
  const line = ((NOTE_PT * 4) / 3) * LINE_K;
  const nh = Math.min(frame.h * 0.32, Math.max(frame.h * 0.16, lines.length * line + 2 * NOTE_INSET.y + 2 + NOTE_GAP));
  const ph = ratio > 0 ? Math.min(frame.h - nh, (frame.w - 2 * pad) * ratio + 2 * pad) : frame.h - nh;
  const gap = Math.min(NOTE_GAP, (frame.h - ph) / 2); // とても低い枠でも、書く欄がなくならないように
  return {photo: {x: frame.x, y: frame.y, w: frame.w, h: ph}, note: {x: frame.x, y: frame.y + ph + gap, w: frame.w, h: frame.h - ph - gap}, align: 'center'};
}

/** 1行に入らない行を、きりのいい所（全角・半角の空白）で分ける（maxEm：1行に入る字の幅。空白のない語はそのまま） */
function breakAtSpaces(line: string, maxEm: number): string[] {
  if (emOf(line) <= maxEm) return [line];
  const rows: string[] = [];
  let cur = '';
  let gap = '';
  for (const tok of line.match(/[^　 ]+|[　 ]+/g) ?? []) {
    if (/^[　 ]+$/.test(tok)) {
      gap = tok;
      continue;
    }
    const next = cur ? cur + gap + tok : tok;
    if (cur && emOf(next) > maxEm) {
      rows.push(cur);
      cur = tok;
    } else cur = next;
    gap = '';
  }
  if (cur) rows.push(cur);
  return rows;
}

/**
 * 書く欄の文字の行と大きさ（pt）：1行に入らない行は、きりのいい所（空白）で行を分ける（「手すりの取り付け」／「L=400mm×600mm」。
 * ユーザーの指示「1行で入力できない場合は（折り返しが必要な場合は）きりのいいところで2行にする」2026-10-30。前は字の途中で折り返し、
 * 「…L=400×600m」「m」になった）。分けても入らなければ文字を小さくする（いちばん小さくしても入らなければ、前と同じく折り返す）。画面のプレビューと Excel で同じ
 */
export function photoNoteText(note: Box, lines: string[]): {lines: string[]; pt: number} {
  const [w, h] = [note.w - 2 * NOTE_INSET.x, note.h - 2 * NOTE_INSET.y];
  const split = (pt: number) => lines.flatMap((l) => breakAtSpaces(l, w / ((pt * 4) / 3)));
  for (let pt = NOTE_PT; pt >= NOTE_MIN_PT; pt -= 0.5) {
    const px = (pt * 4) / 3;
    const out = split(pt);
    if (out.every((l) => emOf(l) * px <= w) && out.length * px * LINE_K <= h) return {lines: out, pt};
  }
  const out = split(NOTE_MIN_PT);
  return {lines: out, pt: fitLinesSize(out, w + 6, h + 4, NOTE_PT, NOTE_MIN_PT)};
}

/** 書く欄の文字の大きさ（pt）：欄（余白の内側）に入る大きさ（行はきりのいい所で分けたあと。photoNoteText） */
export const photoNotePt = (note: Box, lines: string[]) => photoNoteText(note, lines).pt;

/** 写真貼付用紙の改修前・改修後の枠に写真を貼る（xl/media に JPEG を入れ、図形のファイルに写真の図形を足す）。書く内容があれば改修前の写真の横（上）にテキストボックスで */
function drawPhotos(files: Files, sheet: ShinseiSheet, images: PhotoImages, notes: string[] = []): void {
  const place = sheet.photoPlace;
  const path = sheetPaths(files).get(sheet.sheet);
  if (!place || !path || !files[path]) return;
  const lay = sheetLayout(strFromU8(files[path]));
  const drawing = drawingOf(files, path);
  const d = drawing && files[drawing] ? strFromU8(files[drawing]) : '';
  if (!drawing || !d.includes('</xdr:wsDr>')) return;
  const media = pictures(files, drawing);
  let id = nextShapeId(d);
  const pics: string[] = [];
  const texts: string[] = [];
  for (const slot of ['before', 'after'] as const) {
    const img = images[slot];
    const range = place[slot];
    if (!range) continue;
    // 改修前の枠だけ、書く内容があれば写真を左（横の写真は上）に寄せて、空いた所にテキストボックス（写真のない枠も）。改修後の写真は枠いっぱい
    //（ユーザーの指示「改修後には入れる必要はありません。改修前の時に、工務店さんの方に見積もり依頼…内容を伝える時に、見やすく分かりやすく伝えるもの」2026-10-22）
    const parts = photoNoteLayout(rangeBox(lay, range), img ? {w: img.w, h: img.h, rot: img.edit?.rot} : null, slot === 'before' ? notes : []);
    if (parts.note) {
      const t = photoNoteText(parts.note, notes);
      texts.push(noteBoxXml(lay, parts.note, t.lines, t.pt, id, '改修前の説明', parts.align));
      id++;
    }
    if (!img) continue;
    const box = photoPlacement(parts.photo, img.w, img.h, img.edit);
    pics.push(media.pic(lay, img.bytes, box, box.rot, id, slot === 'before' ? '改修前' : '改修後'));
    id++;
    // 写真への書き込み：写真のすぐ上（前面）に Excel の図形で（Excel で開いて、そのまま動かす・直すことができる）
    //（日付＝日付入りカメラは、この写真の見えている四角の右下に。photoMarks.ts の placeStamp）
    const vb = photoBounds(box);
    for (const m of frontOrder(img.marks ?? [])) pics.push(markShapeXml(lay, vb, m.stamp ? placeStamp(m, vb.w, vb.h) : m, id++, media.tex));
  }
  media.done(d.replace('</xdr:wsDr>', `${pics.join('')}${texts.join('')}</xdr:wsDr>`));
}

const EMPTY_RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';

/**
 * 図形のファイル（drawing）に写真（JPEG）を足す道具：pic で写真を xl/media に入れ、図形のファイルからのつながり（rId）を足して写真の図形の XML を返す。
 * done で図形のファイルを書き込む（写真を足したときは、つながり・図形のファイルの r: の名前空間・[Content_Types] の jpeg も）
 */
function pictures(files: Files, drawing: string) {
  const relsPath = drawing.replace(/([^/]+)$/, '_rels/$1.rels');
  let rels = files[relsPath] ? strFromU8(files[relsPath]) : EMPTY_RELS;
  let added = 0;
  let pngAdded = false;
  const texRel = new Map<TextureId, number>();
  return {
    /** 塗りつぶしのテクスチャ（textures.ts の PNG）を xl/media に入れて、つながりの番号（rId の数）を返す。同じテクスチャは1つの図形のファイルに1回だけ */
    tex(t: TextureId): number {
      const hit = texRel.get(t);
      if (hit) return hit;
      let n = 1;
      while (files[`xl/media/image${n}.png`] || files[`xl/media/image${n}.jpeg`]) n++;
      files[`xl/media/image${n}.png`] = texturePng(t);
      let k = 1;
      while (rels.includes(`Id="rId${k}"`)) k++;
      rels = rels.replace('</Relationships>', `<Relationship Id="rId${k}" Type="${REL_IMAGE}" Target="../media/image${n}.png"/></Relationships>`);
      added++;
      pngAdded = true;
      texRel.set(t, k);
      return k;
    },
    /** 写真の図形：box は回す前の四角、rot は右回りの角度（置き場所の from・to は anchorBox）。縦横の比を変えない設定。名前は「改修前 3」「平面図 5」 */
    pic(lay: SheetLayout, bytes: Uint8Array, box: Box, rot: number, id: number, name: string): string {
      let n = 1;
      while (files[`xl/media/image${n}.jpeg`]) n++;
      files[`xl/media/image${n}.jpeg`] = bytes;
      let k = 1;
      while (rels.includes(`Id="rId${k}"`)) k++;
      rels = rels.replace('</Relationships>', `<Relationship Id="rId${k}" Type="${REL_IMAGE}" Target="../media/image${n}.jpeg"/></Relationships>`);
      added++;
      return (
        `<xdr:twoCellAnchor editAs="oneCell">${fromTo(lay, anchorBox(box, rot))}<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${id}" name="${name} ${id}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>` +
        `<xdr:blipFill><a:blip r:embed="rId${k}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
        `<xdr:spPr>${xfrm(box, rot)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:twoCellAnchor>`
      );
    },
    done(d: string): void {
      if (added) {
        files[relsPath] = strToU8(rels);
        const root = /<xdr:wsDr\b[^>]*>/.exec(d)?.[0] ?? '';
        if (root && !/\sxmlns:r=/.test(root)) d = d.replace(root, root.replace('<xdr:wsDr', `<xdr:wsDr xmlns:r="${NS_R}"`));
        let ct = strFromU8(files['[Content_Types].xml']);
        if (!/<Default\b[^>]*Extension="jpeg"/i.test(ct)) ct = ct.replace(/(<Types\b[^>]*>)/, '$1<Default Extension="jpeg" ContentType="image/jpeg"/>');
        if (pngAdded && !/<Default\b[^>]*Extension="png"/i.test(ct)) ct = ct.replace(/(<Types\b[^>]*>)/, '$1<Default Extension="png" ContentType="image/png"/>');
        files['[Content_Types].xml'] = strToU8(ct);
      }
      files[drawing] = strToU8(d);
    },
  };
}

/** 平面図の図を置く位置：平面図の範囲（plan）に、縦横の比はそのまま・範囲に収まるだけ大きく・まん中に（写真と同じ photoPlacement。範囲より大きくしない）。画面のプレビューと Excel で同じ */
export const planPlacement = (frame: Box, w: number, h: number): Box => photoFit(frame, w, h);

/**
 * 平面図の図（ユーザーの指示「平面図に画像をドロップ・貼り付け」2026-10-25）：平面図の範囲に写真の図形で貼る（Excel で動かしたり、上に線を描いたりできる）。
 * 図形のいちばん下（うしろ）に入れる：工事内容のテキストボックスや、あとから Excel で描く線・図形が図の上に出るように
 */
function drawPlan(files: Files, sheet: ShinseiSheet, img: PhotoImage): void {
  const path = sheetPaths(files).get(sheet.sheet);
  if (!sheet.plan || !path || !files[path]) return;
  const lay = sheetLayout(strFromU8(files[path]));
  const drawing = drawingOf(files, path);
  const d = drawing && files[drawing] ? strFromU8(files[drawing]) : '';
  if (!drawing || !/<xdr:wsDr\b[^>]*>/.test(d)) return;
  const media = pictures(files, drawing);
  const box = planPlacement(rangeBox(lay, sheet.plan), img.w, img.h);
  let id = nextShapeId(d);
  const pic = media.pic(lay, img.bytes, box, 0, id++, '平面図');
  // 図への書き込み（①②の番号・線など）：図のすぐ上に Excel の図形で（写真への書き込みと同じ。Excel で開いて動かす・直すことができる）
  const marks = frontOrder(img.marks ?? []).map((m) => markShapeXml(lay, box, m, id++, media.tex)).join('');
  media.done(d.replace(/<xdr:wsDr\b[^>]*>/, (root) => root + pic + marks));
}

/**
 * 写真の横（上）に書く内容のテキストボックス（枠線・塗りなし。余白は NOTE_INSET。文字は pt）。
 * 字体と色は、原本のテキストボックスと同じく style（テーマの本文の字体・文字の色）で。書かないと Excel・LibreOffice が別の字体（明朝など）で出す
 */
function noteBoxXml(lay: SheetLayout, box: Box, lines: string[], pt: number, id: number, name: string, align: PhotoNoteLayout['align'] = 'left'): string {
  const sz = Math.round(pt * 100);
  const [ix, iy] = [Math.round(NOTE_INSET.x * EMU), Math.round(NOTE_INSET.y * EMU)];
  const ppr = align === 'center' ? '<a:pPr algn="ctr"/>' : '';
  const paras = lines.map((l) => `<a:p>${ppr}<a:r><a:rPr lang="ja-JP" altLang="en-US" sz="${sz}"/><a:t>${esc(l)}</a:t></a:r></a:p>`).join('');
  const none = '<a:scrgbClr r="0" g="0" b="0"/>';
  return (
    `<xdr:twoCellAnchor>${fromTo(lay, box)}<xdr:sp macro="" textlink=""><xdr:nvSpPr><xdr:cNvPr id="${id}" name="${name} ${id}"/><xdr:cNvSpPr txBox="1"/></xdr:nvSpPr>` +
    `<xdr:spPr>${xfrm(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="9525"><a:noFill/></a:ln></xdr:spPr>` +
    `<xdr:style><a:lnRef idx="0">${none}</a:lnRef><a:fillRef idx="0">${none}</a:fillRef><a:effectRef idx="0">${none}</a:effectRef><a:fontRef idx="minor"><a:schemeClr val="tx1"/></a:fontRef></xdr:style>` +
    // 文字は上下のまん中（ユーザーの指示「長さの入力…上下中央揃えにする」2026-10-30。前は欄の上）
    `<xdr:txBody><a:bodyPr wrap="square" lIns="${ix}" tIns="${iy}" rIns="${ix}" bIns="${iy}" rtlCol="0" anchor="ctr"/><a:lstStyle/>${paras}</xdr:txBody></xdr:sp><xdr:clientData/></xdr:twoCellAnchor>`
  );
}

const MARK_NONE = '<a:scrgbClr r="0" g="0" b="0"/>';
const solid = (hex: string) => `<a:solidFill><a:srgbClr val="${hex}"/></a:solidFill>`;

/** 写真への書き込みの線（Excel の「図形の枠線」：色・太さ・実線／点線・矢印）。手書きの線は端と角を丸く（画面と同じ） */
function markLineXml(m: PhotoMark): string {
  if (!m.line) return '<a:ln><a:noFill/></a:ln>';
  const arrow = (tag: string, on?: boolean) => (on ? `<a:${tag} type="triangle" w="med" len="med"/>` : '');
  const dash = m.dash === 'solid' ? '' : `<a:prstDash val="${m.dash}"/>`;
  const pen = m.kind === 'pen';
  const cap = m.dash === 'sysDot' || (pen && m.dash === 'solid') ? ' cap="rnd"' : '';
  return `<a:ln w="${Math.round(m.width * 12700)}"${cap}>${solid(m.line)}${dash}${pen ? '<a:round/>' : ''}${arrow('headEnd', m.start)}${arrow('tailEnd', m.end)}</a:ln>`;
}

/** 手書きの線・補強板の形（Excel の「フリーフォーム」と同じ custGeom）：補強板は四角と斜めの線、手書きの線は点をつなぐ。w・h は図形の四角（EMU） */
function markGeomXml(m: PhotoMark, w: number, h: number): string {
  const pt = ([x, y]: [number, number]) => `<a:pt x="${Math.round(x * w)}" y="${Math.round(y * h)}"/>`;
  const pts = m.pts?.length ? m.pts : BOARD_PTS;
  // 四角・閉じた折れ線で塗りつぶしの色があれば塗る（canFill。2026-12-02）
  const line = `<a:path w="${w}" h="${h}"${m.kind === 'pen' && m.fill && canFill(m) ? '' : ' fill="none"'}><a:moveTo>${pt(pts[0])}</a:moveTo>${pts
    .slice(1)
    .map((p) => `<a:lnTo>${pt(p)}</a:lnTo>`)
    .join('')}</a:path>`;
  const rect =
    m.kind === 'board'
      ? `<a:path w="${w}" h="${h}"${m.fill ? '' : ' fill="none"'}><a:moveTo>${pt([0, 0])}</a:moveTo><a:lnTo>${pt([1, 0])}</a:lnTo><a:lnTo>${pt([1, 1])}</a:lnTo><a:lnTo>${pt([0, 1])}</a:lnTo><a:close/></a:path>`
      : '';
  return `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="l" t="t" r="r" b="b"/><a:pathLst>${rect}${line}</a:pathLst></a:custGeom>`;
}

/** 図形の中の文字（段落ごとに。テキストボックスは左上から、四角形・楕円はまん中に） */
function markTextXml(m: PhotoMark): string {
  const sz = Math.round(m.size * 100);
  // 日付（日付入りカメラ）は右にそろえて1行（折り返さない）。白い字は明るい所でも読めるように、字に灰色の細いふち（画面は影。MarkLayer.tsx）
  const ppr = m.stamp ? '<a:pPr algn="r"/>' : m.kind === 'text' ? '' : '<a:pPr algn="ctr"/>';
  const rpr = `lang="ja-JP" altLang="en-US" sz="${sz}"${m.bold ? ' b="1"' : ''}`;
  const edge = m.stamp && m.color === STAMP_HEX.white ? '<a:ln w="6350"><a:solidFill><a:srgbClr val="404040"/></a:solidFill></a:ln>' : '';
  // フォント（Excel の「フォント」の名前のまま。日本語の字と英数字の両方に）
  const font = m.font ? `<a:latin typeface="${esc(m.font)}"/><a:ea typeface="${esc(m.font)}"/><a:cs typeface="${esc(m.font)}"/>` : '';
  const paras = (m.text ?? '')
    .split(/\r?\n/)
    .map((l) => (l ? `<a:p>${ppr}<a:r><a:rPr ${rpr}>${edge}${solid(m.color)}${font}</a:rPr><a:t>${esc(l)}</a:t></a:r></a:p>` : `<a:p>${ppr}<a:endParaRPr ${rpr}${font ? `>${font}</a:endParaRPr>` : '/>'}</a:p>`))
    .join('');
  const [ix, iy] = [Math.round(MARK_INSET.x * EMU), Math.round(MARK_INSET.y * EMU)];
  // テキストボックスは Excel と同じく「テキストに合わせて図形のサイズを調整する」（直すと高さが文字に合う）
  const fit = m.kind === 'text' ? '<a:spAutoFit/>' : '';
  return `<xdr:txBody><a:bodyPr vertOverflow="overflow" horzOverflow="overflow" wrap="${m.stamp ? 'none' : 'square'}" lIns="${ix}" tIns="${iy}" rIns="${ix}" bIns="${iy}" rtlCol="0" anchor="${m.kind === 'text' ? 't' : 'ctr'}">${fit}</a:bodyPr><a:lstStyle/>${paras}</xdr:txBody>`;
}

/**
 * 写真への書き込み1つを Excel の図形に（vb＝写真の見えている四角。シートの左上からの画素）：直線は直線コネクタ（矢印は頭・尾の三角）、
 * 四角形・楕円・テキストボックスは図形（回していれば置き場所は anchorBox）。名前は Excel で挿入したときと同じ（「直線矢印コネクタ 5」「テキスト ボックス 6」）
 */
function markShapeXml(lay: SheetLayout, vb: Box, m: PhotoMark, id: number, texRel?: (t: TextureId) => number): string {
  // 塗りつぶし：色（solidFill）か、テクスチャ（木目など。Excel の「図形の塗りつぶし → テクスチャ」と同じ、敷きつめた絵の blipFill。2026-12-02）
  const scale = Math.round((TEX_TILE / TEX_PX) * 100000);
  const fillXml = (on: boolean) =>
    !on || !m.fill
      ? '<a:noFill/>'
      : m.tex && isTexture(m.tex) && texRel
        ? `<a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="rId${texRel(m.tex)}"/><a:srcRect/><a:tile tx="0" ty="0" sx="${scale}" sy="${scale}" flip="none" algn="tl"/></a:blipFill>`
        : solid(m.fill);
  if (m.kind === 'line') {
    const e = lineEnds(m, vb);
    const box = {x: Math.min(e.x1, e.x2), y: Math.min(e.y1, e.y2), w: Math.abs(e.x2 - e.x1), h: Math.abs(e.y2 - e.y1)};
    const flip = `${e.x2 < e.x1 ? ' flipH="1"' : ''}${e.y2 < e.y1 ? ' flipV="1"' : ''}`;
    const name = m.start || m.end ? '直線矢印コネクタ' : '直線コネクタ';
    return (
      `<xdr:twoCellAnchor>${fromTo(lay, box)}<xdr:cxnSp macro=""><xdr:nvCxnSpPr><xdr:cNvPr id="${id}" name="${name} ${id}"/><xdr:cNvCxnSpPr/></xdr:nvCxnSpPr>` +
      `<xdr:spPr><a:xfrm${flip}><a:off x="${emu(box.x)}" y="${emu(box.y)}"/><a:ext cx="${emu(box.w)}" cy="${emu(box.h)}"/></a:xfrm>` +
      `<a:prstGeom prst="straightConnector1"><a:avLst/></a:prstGeom>${markLineXml(m)}</xdr:spPr></xdr:cxnSp><xdr:clientData/></xdr:twoCellAnchor>`
    );
  }
  const b = shapeBox(m, vb);
  if (m.kind === 'pen' || m.kind === 'board') {
    const fill = fillXml(canFill(m)); // 補強板・四角・閉じた折れ線の塗りつぶし（開いた線は塗らない）
    return (
      `<xdr:twoCellAnchor>${fromTo(lay, anchorBox(b, b.rot))}<xdr:sp macro="" textlink=""><xdr:nvSpPr><xdr:cNvPr id="${id}" name="${m.kind === 'pen' ? 'フリーフォーム' : '補強板'} ${id}"/><xdr:cNvSpPr/></xdr:nvSpPr>` +
      `<xdr:spPr>${xfrm(b, b.rot)}${markGeomXml(m, Math.max(1, emu(b.w)), Math.max(1, emu(b.h)))}${fill}${markLineXml(m)}</xdr:spPr>` +
      `<xdr:style><a:lnRef idx="0">${MARK_NONE}</a:lnRef><a:fillRef idx="0">${MARK_NONE}</a:fillRef><a:effectRef idx="0">${MARK_NONE}</a:effectRef><a:fontRef idx="minor"><a:schemeClr val="tx1"/></a:fontRef></xdr:style>` +
      `</xdr:sp><xdr:clientData/></xdr:twoCellAnchor>`
    );
  }
  const name = m.kind === 'text' ? 'テキスト ボックス' : m.kind === 'ellipse' ? '楕円' : '正方形/長方形';
  const fill = fillXml(true);
  return (
    `<xdr:twoCellAnchor>${fromTo(lay, anchorBox(b, b.rot))}<xdr:sp macro="" textlink=""><xdr:nvSpPr><xdr:cNvPr id="${id}" name="${name} ${id}"/><xdr:cNvSpPr${m.kind === 'text' ? ' txBox="1"' : ''}/></xdr:nvSpPr>` +
    `<xdr:spPr>${xfrm(b, b.rot)}<a:prstGeom prst="${m.kind === 'ellipse' ? 'ellipse' : 'rect'}"><a:avLst/></a:prstGeom>${fill}${markLineXml(m)}</xdr:spPr>` +
    `<xdr:style><a:lnRef idx="0">${MARK_NONE}</a:lnRef><a:fillRef idx="0">${MARK_NONE}</a:fillRef><a:effectRef idx="0">${MARK_NONE}</a:effectRef><a:fontRef idx="minor"><a:schemeClr val="tx1"/></a:fontRef></xdr:style>` +
    `${m.text ? markTextXml(m) : ''}</xdr:sp><xdr:clientData/></xdr:twoCellAnchor>`
  );
}

/** 図形の置き場所（from・to）の四角（画素・シートの左上から） */
function anchorRect(lay: SheetLayout, anchor: string): Box | null {
  const n = [...anchor.matchAll(/<xdr:(?:col|colOff|row|rowOff)>(\d+)</g)].map((m) => Number(m[1]));
  if (n.length < 8) return null;
  const at = (i: number, off: number, size: (i: number) => number) => {
    let t = 0;
    for (let k = 1; k <= i; k++) t += size(k);
    return t + off / EMU;
  };
  const [x1, y1, x2, y2] = [at(n[0], n[1], lay.colW), at(n[2], n[3], lay.rowH), at(n[4], n[5], lay.colW), at(n[6], n[7], lay.rowH)];
  return {x: x1, y: y1, w: x2 - x1, h: y2 - y1};
}

/**
 * みやこ町・広域連合の写真貼付用紙の改修の種別（①手すり〜⑥付帯工事）：その写真番号の箇所の改修の種類を楕円で囲む（苅田町の□と同じく、選んだ項目と連動）。
 * 原本には前の申請の丸が残っていた（みやこ町は4枚とも①、広域連合は②の用紙だけ②）ので、種別の欄に重なる楕円は消してから描く。kind が 0（箇所のない写真番号）なら丸なし
 */
function drawKindCircle(files: Files, sheet: ShinseiSheet, kind: number): void {
  const ranges = sheet.photoPlace?.kindCircles;
  const path = sheetPaths(files).get(sheet.sheet);
  if (!ranges?.length || !path || !files[path]) return;
  const lay = sheetLayout(strFromU8(files[path]));
  const drawing = drawingOf(files, path);
  let d = drawing && files[drawing] ? strFromU8(files[drawing]) : '';
  if (!d.includes('</xdr:wsDr>')) return;
  // ①〜⑥の欄（まん中が入っている楕円が、原本の丸）
  const area = rangeBox(lay, `${ranges[0].split(':')[0]}:${ranges[ranges.length - 1].split(':')[1]}`);
  const inArea = (b: Box | null) => !!b && b.x + b.w / 2 >= area.x && b.x + b.w / 2 <= area.x + area.w && b.y + b.h / 2 >= area.y && b.y + b.h / 2 <= area.y + area.h;
  d = d.replace(/<xdr:(twoCellAnchor|oneCellAnchor|absoluteAnchor)\b[\s\S]*?<\/xdr:\1>/g, (a) => (/prst="ellipse"/.test(a) && inArea(anchorRect(lay, a)) ? '' : a));
  const range = kind > 0 ? ranges[kind - 1] : undefined;
  if (range) {
    const b = rangeBox(lay, range);
    d = d.replace('</xdr:wsDr>', `${ellipseXml(lay, {x: b.x + 1.5, y: b.y + 1, w: b.w - 3, h: b.h - 2}, nextShapeId(d))}</xdr:wsDr>`);
  }
  files[drawing] = strToU8(d);
}

/** 選んだ値（性別の「女」など）を丸で囲む：原本のシートの図形に楕円を足す */
function drawMarks(files: Files, sheet: ShinseiSheet, marks: ShinseiMarks): void {
  const path = sheetPaths(files).get(sheet.sheet);
  if (!path || !files[path]) return;
  const xml = strFromU8(files[path]);
  const lay = sheetLayout(xml);
  const shared = sharedStrings(files);
  const boxes: Box[] = [];
  for (const m of sheet.marks ?? []) {
    const i = 'key' in m ? (MARK_INFO[m.key].options as string[]).indexOf(marks[m.key]) : m.fixed;
    const text = i < 0 ? '' : cellText(xml, m.cell, shared);
    const at = text ? findNeedle(text, m.needles, i) : null;
    if (at) boxes.push(markBox(lay, cellStyle(files, xml, m.cell), m.cell, text, at[0], at[1]));
  }
  if (boxes.length === 0) return;
  const drawing = drawingOf(files, path);
  const d = drawing && files[drawing] ? strFromU8(files[drawing]) : '';
  if (!d.includes('</xdr:wsDr>')) return;
  const id = nextShapeId(d);
  files[drawing] = strToU8(d.replace('</xdr:wsDr>', `${boxes.map((b, k) => ellipseXml(lay, b, id + k)).join('')}</xdr:wsDr>`));
}

/**
 * 丸で囲む欄の文字の1文字ずつの位置（画素・シートの左上から）。丸の位置と同じ計算なので、画面のプレビューでこの位置に文字を置けば、
 * 原本の字体のない端末（スマホなど）でも丸と文字がずれない
 */
export type MarkText = {ref: string; chars: {ch: string; x: number; w: number}[]; cy: number; em: number};

export function markTexts(files: Files, sheet: ShinseiSheet): MarkText[] {
  const path = sheetPaths(files).get(sheet.sheet);
  if (!path || !files[path] || !sheet.marks?.length) return [];
  const xml = strFromU8(files[path]);
  const lay = sheetLayout(xml);
  const shared = sharedStrings(files);
  return sheet.marks.flatMap((m) => {
    const text = cellText(xml, m.cell, shared);
    // 改行のある欄（理由書の元号）は、画面でも原本の文字のまま描く（1文字ずつ置くのは1行の欄だけ）
    if (!text || text.includes('\n')) return [];
    const {xs, ws, cy, em} = textLayout(lay, cellStyle(files, xml, m.cell), m.cell, text);
    return [{ref: m.cell, chars: text.split('').map((ch, i) => ({ch, x: xs[i], w: ws[i]})), cy, em}];
  });
}

/** 丸で囲む欄の、選べる値（男・女 など）の文字の位置（画面のプレビューで、押して丸をつける所。画素・シートの左上から） */
export type MarkOption = {key: keyof ShinseiMarks; option: string; box: Box};

export function markOptions(files: Files, sheet: ShinseiSheet): MarkOption[] {
  const path = sheetPaths(files).get(sheet.sheet);
  if (!path || !files[path] || !sheet.marks?.length) return [];
  const xml = strFromU8(files[path]);
  const lay = sheetLayout(xml);
  const shared = sharedStrings(files);
  const out: MarkOption[] = [];
  for (const m of sheet.marks) {
    if (!('key' in m)) continue; // いつも同じものを囲む欄は、押して選ばない
    const key = m.key;
    const text = cellText(xml, m.cell, shared);
    const st = cellStyle(files, xml, m.cell);
    (MARK_INFO[key].options as string[]).forEach((option, i) => {
      const at = text ? findNeedle(text, m.needles, i) : null;
      if (!at) return;
      // 文字のまわり（上下は文字の高さの7割、左右は文字の1/4ずつ広く）。となりの値と重ならない
      const {tx, tw, cy, em} = textSpan(lay, st, m.cell, text, at[0], at[1]);
      out.push({key, option, box: {x: tx - em * 0.25, y: cy - em * 0.7, w: tw + em * 0.5, h: em * 1.4}});
    });
  }
  return out;
}

// ---------------------------------------------------------------- 書き込んだ申請書から読む（申請書から見積書を作る）

/** 共有の文字（ふりがな＝rPh は除く） */
export function sharedStrings(files: Files): string[] {
  const f = files['xl/sharedStrings.xml'];
  if (!f) return [];
  const cached = sharedCache.get(f);
  if (cached) return cached;
  const out = [...strFromU8(f).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    unesc([...m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')),
  );
  sharedCache.set(f, out);
  return out;
}

export function cellText(xml: string, ref: string, shared: string[]): string {
  const m = cellRe(ref).exec(xml);
  if (!m) return '';
  const t = /\st="([^"]+)"/.exec(m[1])?.[1];
  const inner = m[2] ?? '';
  if (t === 'inlineStr') return unesc([...inner.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(''));
  const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
  if (v === undefined) return '';
  if (t === 's') return shared[Number(v)] ?? '';
  if (/<f\b/.test(inner) && (v === '0' || t === 'e')) return ''; // 空の欄を参照した式（0）
  return unesc(v);
}

/** 申請書から読んだ箇所（写真番号・改修場所・改修の種類 1〜6・改修の内容の文） */
export type ShinseiPlace = {photo: number; name: string; kind: number; text: string};
export type ShinseiRead = {insurer: Insurer; name: string; address: string; insuredNo: string; places: ShinseiPlace[]; info: Partial<ShinseiInfo>};

/** 読むときの {名前} の形（年月日は数字、元号は 明治・大正・昭和。ほかは何でも） */
const READ_AS: Partial<Record<keyof ShinseiTexts, string>> = {y: '([0-9０-９]*)', m: '([0-9０-９]*)', d: '([0-9０-９]*)', era: '(明治|大正|昭和|)'};

/** 何でもの {名前} が、すき間だけをはさんで2つ並ぶ書き方（「{reasonOffice}　{reasonName}」）。どこで分けるか分からないので読まない */
const ambiguous = (format: string) => [...format.matchAll(/\{(\w+)\}[\s　]*\{(\w+)\}/g)].some((m) => !READ_AS[m[1] as keyof ShinseiTexts] && !READ_AS[m[2] as keyof ShinseiTexts]);

/** 書き方（format）にあてはめて、欄の文字から {名前} の値を読む（すき間の数は問わない）。合わなければ null */
function unformat(format: string, text: string): Record<string, string> | null {
  const keys: string[] = [];
  const re = format
    .split(/(\{\w+\})/)
    .map((part) => {
      const k = /^\{(\w+)\}$/.exec(part);
      if (k) {
        keys.push(k[1]);
        return READ_AS[k[1] as keyof ShinseiTexts] ?? '(.*?)';
      }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[\s　]+/g, '[\\s　]*');
    })
    .join('');
  const m = new RegExp(`^[\\s　]*${re}[\\s　]*$`).exec(text);
  return m ? Object.fromEntries(keys.map((k, i) => [k, (m[i + 1] ?? '').trim()])) : null;
}

/** 「令和8年11月5日」→ '2026-11-05' */
function fromReiwaText(text: string): string {
  const m = /^令和(元|\d+)年(\d+)月(\d+)日$/.exec(text.normalize('NFKC').replace(/\s/g, ''));
  if (!m) return '';
  const pad = (n: string) => n.padStart(2, '0');
  return `${2018 + (m[1] === '元' ? 1 : Number(m[1]))}-${pad(m[2])}-${pad(m[3])}`;
}

const TEXT_FIELDS: Partial<Record<keyof ShinseiTexts, keyof ShinseiInfo>> = {
  kana: 'kana',
  zip: 'zip',
  phone: 'phone',
  owner: 'owner',
  relation: 'relation',
  reasonOffice: 'reasonOffice',
  reasonName: 'reasonName',
  y: 'birthY',
  m: 'birthM',
  d: 'birthD',
};

/** 申請書の画面で入れる項目を、書いた欄から読む（まだ読んでいない項目だけ）。数の欄（改修費用）と、すき間だけで区切った書き方は読まない */
function readTexts(sheet: ShinseiSheet, get: (ref: string) => string, info: Partial<ShinseiInfo>): void {
  const put = (key: keyof ShinseiInfo, v: string) => {
    if (v && !info[key]) (info as Record<string, string>)[key] = v;
  };
  for (const t of sheet.texts ?? []) {
    if (t.as === 'number' || ambiguous(t.format)) continue;
    const key = placeholders(t.format).includes('end') ? 'end' : 'start';
    if (t.as === 'date') {
      put(key, fromExcelDate(Number(get(t.cell)) || 0));
      continue;
    }
    const got = unformat(t.format, get(t.cell));
    if (!got) continue;
    for (const [k, v] of Object.entries(got)) {
      if (k === 'start' || k === 'end') put(k, fromReiwaText(v));
      else if (k === 'era') {
        if (got.y && (MARK_INFO.era.options as string[]).includes(v)) put('era', v); // 年を書いていないときの「昭和」は原本の文字
      } else if (TEXT_FIELDS[k as keyof ShinseiTexts]) put(TEXT_FIELDS[k as keyof ShinseiTexts]!, k === 'y' || k === 'm' || k === 'd' ? v.normalize('NFKC') : v);
    }
  }
}

/** 改修の内容の欄の行：全角のすき間で下げた行（そのほか。workLine）は前の行のつづき */
const workLinesOf = (text: string) =>
  text.split(/\r?\n/).reduce<string[]>((out, raw) => {
    const l = raw.trim();
    if (!l) return out;
    if (/^[ 　]/.test(raw) && out.length > 0 && !/^[①-⑳(（]/.test(l)) out[out.length - 1] += `　${l}`;
    else out.push(l);
    return out;
  }, []);

/** 改修費用の欄（{cost}。数の欄か「12,345円」の文字）の金額。書いていなければ null */
function readCost(sheet: ShinseiSheet, get: (ref: string) => string): number | null {
  for (const t of sheet.texts ?? []) {
    if (!placeholders(t.format).includes('cost')) continue;
    const raw = t.as === 'number' ? get(t.cell) : (unformat(t.format, get(t.cell))?.cost ?? '');
    const n = Number(raw.normalize('NFKC').replace(/[,円￥¥\s]/g, ''));
    if (raw.trim() && Number.isFinite(n) && n > 0) return Math.round(n);
  }
  return null;
}

/** 申請書・理由書（ShinseiMap の様式）から読んだもの。cost は改修費用の欄（なければ null）、get は最初のシートの欄の文字（理由書だけの欄を読むとき） */
export type ShinseiBook<K extends string = Insurer> = Omit<ShinseiRead, 'insurer'> & {insurer: K; cost: number | null; get: (ref: string) => string};

/**
 * 書き込んだ様式（申請書・理由書）を読む。どの様式かは最初のシートの名前で見分ける（maps の順に）。どれでもなければ null。
 * 氏名・住所・番号・改修の箇所・申請書の画面の項目・改修費用
 */
export function readMapped<K extends string>(bytes: Uint8Array, maps: [K, ShinseiMap][]): ShinseiBook<K> | null {
  let files: Files;
  try {
    files = unzipSync(bytes);
  } catch {
    return null;
  }
  if (!files['xl/workbook.xml']) return null;
  const paths = sheetPaths(files);
  const shared = sharedStrings(files);
  for (const [insurer, map] of maps) {
    const first = paths.get(map.sheets[0]?.sheet ?? '');
    if (!first || !files[first]) continue;
    const firstXml = strFromU8(files[first]);
    const out: ShinseiBook<K> = {insurer, name: '', address: '', insuredNo: '', places: [], info: {}, cost: null, get: (ref) => cellText(firstXml, ref, shared).trim()};
    for (const sheet of map.sheets) {
      const path = paths.get(sheet.sheet);
      if (!path || !files[path]) continue;
      const xml = strFromU8(files[path]);
      const get = (ref: string) => cellText(xml, ref, shared).trim();
      // 氏名・住所・番号は、書いてある最初のシートから（平面図の表題のような書式つきの欄は読まない）
      if (!out.name && sheet.name && !sheet.nameFormat) out.name = get(sheet.name);
      if (!out.address && sheet.address) out.address = get(sheet.address);
      if (!out.insuredNo && sheet.insuredNo) out.insuredNo = sheet.insuredNo.map((ref) => get(ref).normalize('NFKC').replace(/\D/g, '')).join('');
      if (out.places.length === 0 && sheet.works) out.places = workLinesOf(get(sheet.works)).map((l) => parseWorkLine(l));
      if (out.places.length === 0 && sheet.kinds) {
        // 改修の種類の行ごと：工事内容の行から読む。工事内容が空で箇所だけ書いてあれば、箇所の名前から
        sheet.kinds.forEach((k, i) => {
          const lines = workLinesOf(get(k.works));
          if (lines.length > 0) out.places.push(...lines.map((l) => parseWorkLine(l, i + 1)));
          else
            out.places.push(
              ...get(k.places)
                .split(/[・、，,\s　]+/)
                .filter(Boolean)
                .map((name) => ({photo: 0, name: name.normalize('NFKC'), kind: i + 1, text: ''})),
            );
        });
      }
      // 改修の種類ごとの欄（福岡市）：1行に並べた箇所（「①浴室　L=600mm　②玄関　L=800mm」）を1つずつ。「－」は書いていない種類
      if (out.places.length === 0 && sheet.kindCells) {
        sheet.kindCells.forEach((ref, i) => {
          const entries = workLinesOf(get(ref)).flatMap((l) => l.split(/[ 　]+(?=[①-⑳])/));
          out.places.push(...entries.filter((e) => e && e !== '－').map((e) => parseWorkLine(e, i + 1)));
        });
      }
      // 住所の欄がなく、区と区のうしろを分けて書く様式（福岡市）：「福岡市○○区…」にする
      if (!out.address) {
        const part = (key: keyof ShinseiTexts) => [...(sheet.texts ?? [])].reverse().find((t) => t.format === `{${key}}`);
        const ward = part('ward');
        const street = part('street');
        if (ward && street && get(ward.cell)) out.address = `福岡市${get(ward.cell)}区${get(street.cell)}`;
      }
      readTexts(sheet, get, out.info);
      out.cost ??= readCost(sheet, get);
    }
    return out;
  }
  return null;
}

/** 書き込んだ申請書（4つの保険者の申請書）。改修費用・最初のシートの欄の文字も */
export function readShinseiBook(bytes: Uint8Array): ShinseiBook | null {
  return readMapped(bytes, Object.entries(SHINSEI) as [Insurer, ShinseiMap][]);
}

/**
 * 書き込んだ申請書（Excel）から読む。どの保険者の申請書かは最初のシートの名前で見分ける。申請書でなければ null。
 * 一覧の「📥 取り込む」（importDocs.ts）は readShinseiBook（改修費用も読む）を使う。これは書いた申請書を読み戻すテストで使う
 */
export function readShinsei(bytes: Uint8Array): ShinseiRead | null {
  const b = readShinseiBook(bytes);
  if (!b) return null;
  const {cost: _cost, get: _get, ...read} = b;
  return read;
}


/**
 * 改修の内容の1行（「玄関① 木製L字手すり L=600×850㎜」、前の版の「①浴室　手すりの取付　長さ60cm」「(3) 玄関 段差の解消」）から、写真番号・改修場所・改修の種類・改修の内容の文を読む。
 * kind（改修の種類の行に書いてあったとき）があればそれ。なければ文から見分ける
 */
export function parseWorkLine(line: string, kind?: number): ShinseiPlace {
  let rest = line.trim();
  let photo = 0;
  const lead = /^([①-⑳])\s*/.exec(rest);
  const paren = /^[(（]([0-9０-９]{1,2})[)）]\s*/.exec(rest);
  if (lead) {
    photo = circledNum(lead[1]);
    rest = rest.slice(lead[0].length);
  } else if (paren) {
    photo = Number(paren[1].normalize('NFKC'));
    rest = rest.slice(paren[0].length);
  }
  const first = rest.split(/\s+/)[0] ?? '';
  // 「玄関①」のように改修場所のうしろに写真番号を書いたもの（広域連合の内訳明細書の書き方）
  const trail = /^(.+?)([①-⑳])$/.exec(first);
  const name = (trail ? trail[1] : first).normalize('NFKC');
  if (trail && photo === 0) photo = circledNum(trail[2]);
  // うしろの文は書いたまま（続いたすき間は1つに。全角のすき間「①玄関　手すり取り付け　L=600㎜」は全角のまま）
  const text = rest
    .slice(first.length)
    .trim()
    .replace(/\s+/g, (gap) => (gap.includes('　') ? '　' : ' '));
  const work = text.normalize('NFKC');
  const guess = /手[すスず摺]/.test(work) ? 1 : /段差|スロープ|踏台|踏み台|ステップ|敷居/.test(work) ? 2 : /床/.test(work) ? 3 : /扉|引[き]?戸|ドア/.test(work) ? 4 : /便器/.test(work) ? 5 : work ? 6 : 1;
  return {photo, name, kind: kind ?? guess, text};
}
