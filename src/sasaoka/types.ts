// 仕切り計算・請求書作成アプリのデータの形。
// 保存はこの端末のブラウザ（IndexedDB）だけ。サーバーへは何も送らない。

import type {Madori} from './madori/model.ts';

/** 部材リスト（メーカーの仕切り表から取り込んだ商品） */
export type Material = {
  id: string;
  name: string; // 商品名
  price: number; // 仕切り価格（円）
  listPrice: number; // 定価（税抜・円）。見積の単価のもと。分からなければ 0
  pieceLengthM: number; // 1本の長さ（m）。手すりなど切って使う部材。0 なら長さでは数えない
  maker: string; // メーカー名
  code: string; // 品番
  unit: string; // 単位（本・個など。空でもよい）
  favorite: boolean; // お気に入り（★）
  updatedAt: number;
};

/** 取付手間の単価（笹岡手間）。1箇所あたりの金額 */
export type LaborItem = {
  id: string;
  name: string;
  price: number; // 仕切り（笹岡工務店の単価・1箇所あたり）。仕切り計算表・請求書に使う
  estPrice: number | null; // 見積の単価（1箇所あたり。こちらで決める）。null なら 仕切り×見積の施工費の率（1.5）
  note: string;
};

export type RowKind = 'material' | 'labor';

/**
 * 箇所の中の1行（部材 または 取付手間）。
 * 品名・単価は選んだときの値を行に書き写して持つので、あとで部材リストや手間の単価を変えても、
 * すでに作った様邸の金額は変わらない。
 * 品名は空でもよい（金額だけ入れた行）。
 */
export type Row = {
  id: string;
  kind: RowKind;
  refId: string | null; // 部材リスト・手間単価のID（手入力の行は null）
  name: string;
  code: string; // 品番（部材だけ）
  maker: string; // メーカー（部材だけ）
  unit: string; // 単位（部材だけ。見積書に出す）
  price: number; // 単価（部材は仕切り価格。仕切り計算表・請求書に使う）
  qty: number; // 数量・箇所数
  // ---- 見積書だけに使う（部材の行）
  listPrice: number; // 定価（税抜）
  lengthCm: number; // 使う長さ（cm）。0 なら長さでは数えない（規格品そのまま）
  pieceLengthM: number; // 1本の長さ（m）。見積の数量＝使う長さ÷1本の長さ（例：60cm÷4m＝0.15本）
  estPrice: number | null; // 部材：見積の単価を手で入れたとき（null なら 定価×掛率）。手間：見積の単価（取付手間のマスタから。null なら 仕切り×率）
  excluded: boolean; // 介護保険の対象外（見積書の「対象外」の欄に出す）。部材のすぐ下の施工費は部材に合わせる
  // ---- 見積書の欄を手で直したとき（見積書だけに出る。仕切り計算表・請求書は変わらない）。null なら自動
  estText: string | null; // 内容（品名）。施工費のまとまりは、その最初の手間の行に持つ
  estNote: string | null; // 備考（定価等）・算出根拠（改行で2行）
  estRound?: boolean; // 数量×単価の1円未満を四捨五入する外部見積の明細
  estAmount: number | null; // 施工費のまとまりの金額（最初の手間の行に持つ。null なら取付手間の合計）
  // 広域連合用の見積書の「材／手」を手で直したとき（見積書・Excel に出す字だけ。施工費のまとまりは最初の手間の行に持つ。なければ部材は「材」・施工費は「手」・空白の行は空）。
  // 空白の行を「手」にすると、そこに打った内容・時間は施工費になる（いちばん下の行の「手」と同じ）。ユーザーの指摘「材の部分が選択できない」2026-11-05
  estMark?: '材' | '手';
  // 申請書で箇所を入れたときに見積書に作る空きの行の名前（「手すり」「ブラケット」「施工費」など。railSlots.ts）。空白の行のときだけ見積書の画面に薄い字で出す。
  // 印刷・Excel には出さない（入れなかった空きの行も出さない）
  slot?: string;
};

/** 手すりの種類：木手すり（マツ六など。切って使う）・既製品（TOTO など。長さの決まった手すり）・屋外（支柱を立てる） */
export type RailType = 'wood' | 'ready' | 'post';

/** 箇所（玄関・トイレなど） */
export type Place = {
  id: string;
  name: string;
  rows: Row[];
  // ---- 見積書だけに使う
  kind: number; // 改修の種類（1 手すりの取り付け・2 段差の解消・3 床材の変更・4 扉の取替・5 便器の取替・6 付帯工事）
  photo: number; // 写真番号（0 なら箇所の順番）
  rail?: RailType; // 手すりの種類（手すりの取り付けの箇所。なければ自動：屋外で高さがあれば屋外（支柱）、ほかは木手すり。railSlots.ts）
  // 見積書から外した箇所（申請書だけに出す）。見積書でその箇所の最後の行を消したとき・申請書から見積書への連動を切って申請書で足したとき（行は持たない）。
  // ユーザーの指示「申請書も連動して消す機能はやめる」2026-11-11（前は見積書で消すと「申請書からも削除してよいですか？」と聞いて、申請書からも消せた）。
  // 申請書の箇所の「見積書に入れる」で見積書に戻る。行が入れば見積書に出る（estimateForms.ts の offEstimate）
  estimateOff?: boolean;
  // ---- 申請書だけに使う
  shinseiText?: string; // 申請書の改修の内容の「そのほか」（寸法のうしろに足す文）
  shinseiLine?: string; // 前の版で申請書の改修の内容を手で直した文。いまは使わない（ユーザーの指示「申請書に書く内容という部分はなくす」2026-10-26 で欄を外した。残っていても消さない）
  dims?: PlaceDims; // 申請書の改修の内容の寸法（mm）：手すりは長さ・高さ、段差の解消は幅・奥行・高さ
  // ベースプレートの長さ（mm。打ったまま。手すりの取り付けの箇所の「＋ ベースプレート」）。入れると見積書のベースプレートの使う長さになる（空なら手すりと同じ長さ）。
  // ユーザーの指示「ベースプレートをいれる場合は、追加ボタンを押して、長さの欄にベースプレートの正確な長さをいれる」2026-11-02。
  // dims の中ではなく箇所の項目にする（前の版を開いたままのタブが保存しても消えないように。storage.ts の keepNewer は入れ子の項目を守らない）
  plateLength?: string;
  photos?: PlacePhotos; // 写真貼付用紙の写真（この箇所の写真番号の用紙に貼る）
  photoDates?: PlacePhotos; // 写真の撮影日（'YYYY-MM-DD'。改修前・改修後。苅田町の写真の用紙の「撮影日」に書く）
  photoEdits?: PlacePhotoEdits; // 写真の向き・大きさ（なければ そのまま・枠いっぱい。photoEdit.ts）
  photoNote?: string; // 写真貼付用紙の改修前の写真の横（上）に書く内容の追加（手で打つ。1行ずつ。「ベースプレート　L=800mm」）。自動の文（改修の種類・寸法）の下に書く
  photoMarks?: PlacePhotoMarks; // 写真への書き込み（直線・矢印・四角形・楕円・テキストボックス。photoMarks.ts）。写真と一緒に動き、写真を差し替えると消える
  photoTiles?: PlacePhotoTiles; // 写真を足して並べた枠の、もとの写真（「＋ 追加」。もう一度足すと、もとの写真から並べ直す）
};

/** 改修の内容の寸法（mm。打ったまま）：l 長さ（手すり。空なら見積書の使う長さ）・h 高さ・w 幅・d 奥行 */
export type PlaceDims = {l?: string; h?: string; w?: string; d?: string};

/** 箇所の写真：改修前・改修後（写真の中身は端末の IndexedDB に別に持つ。ここは番号＝`photos.ts` の id） */
export type PlacePhotos = {before?: string; after?: string}; // 改修前・改修後（写真の番号か、撮影日）

/**
 * 写真の向き・大きさ・位置（写真貼付用紙の枠の中で）：rot＝右回りの角度（度）、scale＝枠いっぱい（1）に対する大きさ（0.2〜1）、
 * x・y＝位置（ユーザーの指示「写真の位置の調整をおこなえるようにする」2026-10-22）。写真の所の空き（縮めた・縦横の比で余った所）の中で、
 * −1＝左（上）の端・0＝まん中・1＝右（下）の端。空きのない向きには動かない（写真は枠の中だけ）。まん中なら持たない
 */
// light＝明るさ（−50〜＋100。写真に焼き込んである）、orig＝明るさを変える前の写真の番号（photoEdit.ts の cleanEdit）
export type PhotoEdit = {rot: number; scale: number; x?: number; y?: number; light?: number; orig?: string};
export type PlacePhotoEdits = {before?: PhotoEdit; after?: PhotoEdit};

/**
 * 写真を足して並べた枠（ユーザーの指示「追加で写真を追加できる機能もつける」2026-10-29。photoTile.ts）：of＝並べてできた写真の番号（枠の写真がこれのときだけ使う）、
 * ids・rots＝並べたもとの写真の番号と向き（右回りの度）、rects＝並べた写真の中のそれぞれの場所（x・y・幅・高さの割合 0〜1）
 */
export type PhotoTiles = {of: string; ids: string[]; rots: number[]; rects: [number, number, number, number][]};
export type PlacePhotoTiles = {before?: PhotoTiles; after?: PhotoTiles};

/** 線の種類（Excel の「図形の枠線 → 実線／点線」と同じ。値は Excel の prstDash） */
export type PhotoMarkDash = 'solid' | 'sysDot' | 'sysDash' | 'dash' | 'dashDot' | 'lgDash' | 'lgDashDot' | 'lgDashDotDot';

/**
 * 写真への書き込み1つ（ユーザーの指示「申請書の写真に書き込んで、手すりの位置や踏み台の位置など…徹底的にExcelに似せて」2026-10-27）。
 * 位置は写真の見えている四角（向き・大きさを直したあと）の中の割合（0〜1）：直線は始点 x1・y1 と終点 x2・y2、四角形・楕円・テキストボックスは回す前の四角の左上と右下。
 * rot＝右回りの角度（度。四角形・楕円・テキストボックス）。色は 'RRGGBB'（空＝なし）、線の太さ・文字の大きさは紙の上の pt（Excel と同じ）
 */
export type PhotoMark = {
  id: string;
  // pen＝手書きの線（pts の点をつなぐ）、board＝補強板（四角と、pts の斜めの線。2026-10-29 の指示「ベースプレート、木の補強板…四角の斜め」）
  kind: 'line' | 'rect' | 'ellipse' | 'text' | 'pen' | 'board';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  rot?: number;
  line: string; // 枠線（直線）の色。空なら枠線なし
  width: number; // 線の太さ（pt）
  dash: PhotoMarkDash;
  start?: boolean; // 始点に矢印（直線）
  end?: boolean; // 終点に矢印（直線）
  fill: string; // 塗りつぶしの色。空なら塗りつぶしなし
  // 塗りつぶしのテクスチャ（木目など。textures.ts の TextureId。2026-12-02）。fill にはそのテクスチャの平均の色を入れておく（描けない所・前の版はその色）
  tex?: string;
  text?: string; // 図形の中の文字（改行で段落）
  size: number; // 文字の大きさ（pt）
  color: string; // 文字の色
  bold?: boolean;
  font?: string; // 文字のフォント（MARK_FONTS の名前。ないときは前の版の書き込み＝游ゴシックに近いフォント）
  pts?: [number, number][]; // 手書きの線・補強板の斜めの線の点（回す前の四角の中の割合 0〜1）
  // 日付（日付入りカメラの日付。text に「2026年12月16日」）。位置・大きさは描くときに写真の右下へ置き直す（photoMarks.ts の placeStamp）。
  // 写真に焼き込まないので、あとから「あり・なし」・日付を直せる（ユーザーの指示「とった時点から右下に表示…ありなしが選べるのと、日付もいじれる」2026-12-16）
  stamp?: boolean;
};
export type PlacePhotoMarks = {before?: PhotoMark[]; after?: PhotoMark[]};

export type NameSuffix = '様邸' | '様' | '';

/** 部材＋施工費（常用）（よく使う部材・取付手間の組み合わせ）。箇所に入れると、まとめて行が入る */
export type Kit = {
  id: string;
  name: string;
  rows: Row[];
  updatedAt: number;
};

/**
 * 発注書の1行（何を何個・何本・何枚発注するか）。見積書の部材から作る（order.ts）。
 * 切って使う部材は、1本の長さ（4000mm・2000mm）ごとに1行
 */
export type OrderLine = {
  key: string; // 見積書から作った行の目印（同じ部材・同じ長さ）。発注書で足した行は 'add:' から始まる
  refId: string | null; // 部材リストのID（手入力の行・部材リストにない 2000mm の品は null）
  maker: string;
  code: string; // 品番
  name: string; // 品名
  unit: string; // 単位（本・枚・個など）
  qty: number; // 発注する数
  calc: number; // 見積書から計算した数（発注書で足した行は 0）
  lengthMm: number; // 切って使う部材の1本の長さ（mm）。0 なら長さでは数えない
  photos: number[]; // どこで使うか：見積書の写真番号（小さい順）。発注書で足した行は空
  price: number; // 仕切価格（1つあたり・税抜）
  listPrice: number; // 定価（1つあたり・税抜）
  warn: string; // 確かめてほしいこと（2000mm の品が部材リストにない など）
  // 見積書から作った行の、元の見積書の行の id（仕切り計算表で、発注書の本数で数える行を見分ける。order.ts の shikiriBars）。発注書で足した行にはない・保存しない
  src?: string[];
};

/** 発注書で手で直したところ。見積書から計算した行に重ねるので、見積書を直しても手で直したところは残る */
export type OrderEdits = {
  qty: Record<string, number>; // 数を直した行（key → 数）
  removed: string[]; // 消した行（key）
  added: OrderLine[]; // 発注書で足した行
  supplier: string; // 発注先
  date: string; // 発注日 'YYYY-MM-DD'（空なら印刷した日）
};

/** 1件（○○様邸） */
export type Job = {
  id: string;
  month: string; // 請求する月 'YYYY-MM'
  customer: string; // お客様名（「様邸」は suffix で付ける）
  suffix: NameSuffix;
  staff: string; // 担当（設定の「担当者の候補」から選ぶ。空でもよい）
  date: string; // 施工日 'YYYY-MM-DD'（空でもよい。仕切り計算表・請求書に出す）
  estDate?: string; // 見積もり作成日 'YYYY-MM-DD'（見積書の右上・一覧・Excel）。空なら作った日（estimateDateOf）
  address: string;
  note: string;
  insuredNo: string; // 介護保険被保険者番号（苅田町・行橋市・みやこ町用の見積書に出す）
  insurer?: Insurer | ''; // 保険者（申請書を出す先）。選んであれば見積書の書式はこれで決まる。空なら住所の市町村から
  form: EstimateForm | ''; // 見積書の書式（保険者を選んでいないとき。空なら住所の市町村から決める）
  overhead: number | null; // 見積書の諸経費を手で入れたとき（端数の調整など）。null なら 小計×率
  overheadTarget: number | null; // 介護保険の対象の諸経費を手で入れたとき（対象外の行があるときだけ使う）
  // 笹岡工務店の仕切り計算表・請求書に入れるか。仕切り計算・請求書アプリで作った様邸は入れる。
  // 見積書作成アプリで作った見積書は、「笹岡工務店の請求書に入れる」を選んだものだけ入れる
  shikiri: boolean;
  places: Place[];
  order?: OrderEdits | null; // 発注書で手で直したところ（なければ見積書から計算したまま）
  shinsei?: ShinseiInfo; // 申請書だけに書く項目（申請書の画面で入れる）
  riyu?: RiyuInfo; // 住宅改修が必要な理由書だけに書く項目（理由書の画面で入れる。riyu.ts）
  // ゴミ箱に移した時刻（ミリ秒）。あればゴミ箱のタブだけに出し、ほかの画面（一覧・請求書・発注書・探す・件数）には出さない（trash.ts）。
  // 元に戻すと持たない。複製には引き継がない
  trashedAt?: number;
  // 申請書の平面図の図（ドロップ・貼り付けした平面図の画像）。写真と同じく、この端末の IndexedDB（photos.ts）の番号だけを持つ。複製では引き継がない
  planPhoto?: string;
  // 平面図の図への書き込み（①②の番号・線など。写真への書き込みと同じ形で、位置は図の見えている四角の中の割合。ユーザーの指示「平面図に①②・線などを書き込める」2026-10-29）。
  // 図を差し替える・消すと消える。複製では引き継がない
  planMarks?: PhotoMark[];
  // 平面図のタブ（「📐 平面図」）で描いた見取図（部屋・建具・設備・手すり①②。madori/model.ts）。そのお宅の間取りなので複製では引き継がない（白紙に戻すでも消す）。
  // 申請書の平面図の枠は、planPhoto がなければこの図をそのまま出す（同じ図。申請書の枠に入れた画像は、この図の「図に入れる下絵」。madori/planImage.ts）
  madori?: Madori;
  // 申請書の平面図の枠から外した（平面図のタブの図は残して、申請書には出さない）。申請書の枠で描く・「申請書の平面図に入れる」で戻る
  planOff?: boolean;
  // 売上見込みの月 'YYYY-MM'（「📈 売上見込みを確認する」で次月に回したとき。なければ請求する月 month。salesPlan.ts）
  salesMonth?: string;
  // 施工済（売上見込みの行の「施工済」のチェック。2026-12-09。していなければ持たない）
  sekoDone?: true;
  // 施工済のチェックを変えた時刻（ミリ秒）。受注残・進捗管理の売上済とどちらが新しいかくらべる（progressDone.ts。2026-12-10。前の版のデータはない）
  sekoDoneAt?: number;
  salesCost?: number; // 仕入金額（税込・任意。2026-12-09 の「仕入れ（税込）にする」から。売上見込みの住宅改修の行で入れる。入れた行だけ利益率を出す。2026-12-09）
  // 売上伝票発行依頼書（「🧾 売上伝票依頼書」の窓。uriage.ts）で選んだ顧客区分・請求区分。次に出すときに選び直さなくてよいように覚える。複製では引き継がない
  // cost は窓で手で入れる仕切り金額（工務店に払う額・税込）。自動では入れない（ユーザーの指示「ここは自動で入れない」
  // 「工事金額の仕切り金額を入力できる部分も作成する」2026-11-12）。売上伝票の仕切りの欄に入る
  uriage?: {customer?: 'new' | 'existing'; billing?: 'receipt' | 'reimbursement'; cost?: number};
  // 見積書の明細の下に介護保険の内訳（介護保険の対象・利用者負担＝赤字・保険者負担）を書くか（「自己負担額を表示」。careLines.ts）。
  // 空なら書く・false なら書かない（特定福祉用具の販売見積書と同じ。ユーザーの指示「工事見積書にも販売見積書と同様に記載する」2026-10-28）。複製では引き継ぐ
  showSelfPay?: boolean;
  // 申請書から見積書への連動（申請書で箇所を足す・長さ・ベースプレートを入れると、見積書の空きの行・手すりの長さ・ブラケットの数に入る）。
  // 空なら連動する・false なら連動しない（申請書のタブの「見積書へ連動」。ユーザーの指示「申請書を入力したら、見積もりへ連動する機能もオン、オフ切り替えできるようにする」2026-11-11）。複製では引き継ぐ
  shinseiLink?: boolean;
  // 取り込んだ申請書・見積書・理由書の Excel（見積書の一覧の「📥 取り込む」。importDocs.ts）。同じファイルを2回取り込まないための目印と、読んだ金額。複製では引き継がない
  imported?: ImportedDoc[];
  // 取り込んだ特定福祉用具の申請書の福祉用具（key は申請書のファイルの目印。特定福祉用具は、同じ key の福祉用具を2回入れない）。複製では引き継がない
  tokuteiImport?: {items: TokuteiImportItem[]; key: string};
  createdAt: number;
  updatedAt: number;
};

/**
 * 取り込んだ書類1つ。hash＝ファイルの中身の目印（同じファイルは2回取り込まない）。
 * 見積書：total・tax＝見積書の合計（税込）と消費税。rows＝明細を様邸の行にしたか（したなら売上は行から計算し、total は使わない）。
 * 申請書の改修費用は申請書の項目（shinsei.cost）に入れる。理由書は金額なし
 */
/** costs：見積書のいちばん右の列（元請様入り）から明細の行の仕切価格を入れた（2026-12-10。jobCost.ts の importedEstimate） */
export type ImportedDoc = {kind: 'shinsei' | 'estimate' | 'riyu' | 'tokutei'; file: string; hash: string; total: number | null; tax: number | null; rows: boolean; costs?: boolean; at: number};
/**
 * 取り込んだ特定福祉用具の申請書の福祉用具（2026-10-29。importDocs.ts の readTokutei）。🛁 特定福祉用具申請書のタブを開いたとき、
 * 特定福祉用具の案件に福祉用具がまだなければ入れてもらう（tokuteiLink.ts）。amount は申請書の金額（taxIn＝消費税込み。北九州市の概要書は税抜）
 */
export type TokuteiImportItem = {category: string; name: string; code: string; maker: string; amount: number; taxIn: boolean};

/** 申請書で丸で囲む項目（申請書を作るときに選ぶ。空なら丸をつけない）。どの保険者の申請書にどの項目があるかは shinsei.ts の SHINSEI */
export type ShinseiMarks = {
  gender: '' | '男' | '女'; // 性別
  era: '' | '明治' | '大正' | '昭和'; // 生年月日の元号（苅田町・行橋市）
  care: '' | '要支援1' | '要支援2' | '要介護1' | '要介護2' | '要介護3' | '要介護4' | '要介護5'; // 要介護状態区分（苅田町・行橋市）
  renovated: '' | '有' | '無'; // 現在までの改修状況（みやこ町・広域連合）
};

/**
 * 申請書だけに書く項目（申請書の画面で、申請書の順番に入れる）。丸で囲む項目（ShinseiMarks）も入る。
 * 被保険者氏名・住所・被保険者番号・改修の箇所は、見積書と同じ欄（Job の customer・address・insuredNo・places）
 */
export type ShinseiInfo = ShinseiMarks & {
  kana: string; // フリガナ
  birthY: string; // 生年月日（元号の年。元号は era）
  birthM: string;
  birthD: string;
  zip: string; // 郵便番号
  phone: string; // 電話番号
  owner: string; // 住宅の所有者
  relation: string; // 住宅の所有者と本人との関係
  reasonOffice: string; // 住宅改修が必要な理由書の作成者：事業所名（みやこ町・広域連合）
  reasonName: string; // 理由書の作成者：氏名
  start: string; // 着工予定日（みやこ町・広域連合は支給申請書の着工日） 'YYYY-MM-DD'
  end: string; // 完了予定日（みやこ町・広域連合は支給申請書の完成日）
  cost: number | null; // 改修費用を手で入れたとき（null なら見積書の介護保険対象分の合計）
  remaining?: number | null; // 住宅改修費の残額（前に住宅改修を使った方。空＝限度額の20万円がそのまま残っている）。介護保険の対象はこの金額まで（uriage.ts の housingLimit）
  // 介護保険証から（2026-10-22。理由書・特定福祉用具にも転記する）
  careFrom: string; // 認定の有効期間のはじめ 'YYYY-MM-DD'
  careTo: string; // 認定の有効期間のおわり
  insurerNo: string; // 保険者番号（6けた）
  burden: '' | '1' | '2' | '3'; // 利用者負担の割合（介護保険負担割合証。特定福祉用具に渡す）
  welfare?: boolean; // 生活保護（負担割合の横の「生活保護」のチェック。特定福祉用具に渡す。生活保護でなければ持たない）
  // 申請書の施工業者（営業所の名前。company.ts の BUILDER_OFFICES・OFFICES か、設定の builders）。選んでいなければ持たない＝保険者と区から決まる営業所
  // （shinseiOffice.ts。ユーザーの指示「施工業者名は、太陽シルバーサービス株　行橋、小倉南、小倉、八幡東、八幡西にする。それぞれリストから選択、追加もできる」2026-11-11）
  builderOffice?: string;
};

/**
 * 申請書の施工業者に足した営業所（申請書の画面の「＋ 追加」。設定に残る）。会社名は設定の会社とちがうときだけ。
 * office：（株）イヤーズ デモアプリの元請け（下請けの施工業者なので、申請書の施工業者は元請けの会社・営業所。2026-11-12）の営業所名。
 * 元請けの name は「会社名　営業所名」（一覧の見出し・選んだ元請けの印）。今までのアプリの営業所には office はない（name が営業所名）
 */
export type BuilderOffice = {name: string; company?: string; office?: string; jigyoshoNo: string; postal: string; address: string; tel: string; manager: string};

/** 理由書の「活動」（P2 の4つの段）。① 改善をしようとしている生活動作・② 困難な状況・③ 改修目的と改修の方針 */
export type RiyuAct = {
  items: number[]; // ① の□を■にする項目（RIYU_ACTS の items の番号）
  itemOther: string; // ① のその他（自宅内の移動は ① の全部。先頭の□は items の 0）
  trouble: string; // ② 具体的な困難な状況
  purposes: number[]; // ③ 改修目的・期待効果（RIYU_PURPOSES の番号）
  purposeOther: string; // ③ のその他
  policy: string; // ③ 改修の方針
};
export type RiyuActKey = 'toilet' | 'bath' | 'out' | 'home';

/**
 * 住宅改修が必要な理由書だけの項目（介護支援専門員などが書く国の様式。2026-10-22）。
 * 被保険者番号・氏名・生年月日・性別・要介護・住所・作成者の事業所と氏名は申請書と同じ欄（Job・ShinseiInfo）を使う
 */
export type RiyuInfo = {
  checkDate: string; // 現地確認日 'YYYY-MM-DD'
  madeDate: string; // 作成日
  qualification: string; // 作成者の資格（介護支援専門員でないとき）
  tel: string; // 作成者の連絡先
  housing: '' | '持ち家' | '借家' | '借間' | 'その他'; // 住宅状況
  housingOther: string;
  body: string; // 利用者の身体状況
  care: string; // 介護状況
  wish: string; // 住宅改修により、利用者等は日常生活をどう変えたいか
  equipment: Record<string, {before?: boolean; after?: boolean}>; // 福祉用具の利用状況と住宅改修後の想定（RIYU_EQUIPMENT の名前 → 改修前・改修後）
  equipmentOther: {name: string; before: boolean; after: boolean}[]; // その他（3行）
  acts: Record<RiyuActKey, RiyuAct>;
};

/**
 * 様邸ごとの⑤消費税の1円未満の扱い。
 * original = 元の仕切り計算表と同じ「(①＋②＋③＋④)×0.1－1」（表示は四捨五入）
 */
export type TaxMode = 'original' | 'floor' | 'round' | 'ceil';

/**
 * 請求書（1か月分）の消費税の出し方。
 * monthly = すべての様邸の税抜合計に、最後に消費税率をかける（最初はこれ）
 * perJob  = 様邸ごとの⑤消費税をそのまま足す（一覧に様邸ごとの消費税・合計を出す）
 */
export type InvoiceTaxMode = 'perJob' | 'monthly';

/** 合計にかける消費税の1円未満（請求書の1か月分・見積書） */
export type Rounding = 'floor' | 'round' | 'ceil';

/** どちらのアプリで開いているか（部材・部材＋施工費（常用）を選ぶ画面に、仕切価格と見積の単価のどちらを出すか） */
export type AppMode = 'shikiri' | 'estimate';

/**
 * 見積書の書式（市町村で違う）。
 * yukuhashi = 苅田町・行橋市・みやこ町用「工事費見積書兼工事費内訳書」
 * kouiki    = 広域連合用「住宅改修内訳明細書」（福岡県介護保険広域連合の様式）
 */
export type EstimateForm = 'yukuhashi' | 'kouiki';

/**
 * 保険者（介護保険の住宅改修の申請書を出す先）。申請書は保険者ごとに違う。
 * 苅田町・行橋市・みやこ町は見積書が同じ書式（苅田町・行橋市・みやこ町用）、
 * kouiki ＝ 福岡県介護保険広域連合（築上町・豊前市・上毛町・吉富町）は広域連合用の書式
 */
export type Insurer = 'kanda' | 'yukuhashi' | 'miyako' | 'kouiki' | 'fukuoka' | 'kitakyushu' | 'kurume' | 'iizuka' | 'oita';

export type BankAccount = {institution: string; branch: string; type: string; number: string; holder: string; kana?: string; bankCode?: string; branchCode?: string};
/** 営業所ごとに覚える請求書の担当者・振込先 */
export type OfficeProfile = {person: string; bank: string; bankAccount?: BankAccount; manager?: string; postal?: string; address?: string; tel?: string; fax?: string};

export type Settings = {
  clientName: string; // 請求先（笹岡工務店）
  company: string; // 発行元の会社名
  officeName: string; // 営業所名
  manager: string; // 所長名（請求書に「○○営業所所長　氏名」と出る）
  postal: string;
  address: string;
  tel: string;
  fax: string;
  person: string; // 請求書の担当者（発行元の欄に出る。様邸ごとの担当とは別）
  regNo: string; // 登録番号（インボイス）
  // 久留米市の受領委任払い取扱事業所登録番号（8けた。市に受領委任払い取扱事業者として登録すると市から届く番号。申請書の10マスの右の8マスに書く）。
  // ユーザーの答え「登録番号を設定で入れる（初めは空）」2026-11-03（事業者番号 4072601802 は10けたで、記入例の8けたと形が違う）。
  // この項目を入れる前の設定・テストの設定にはないので省略可
  entrustRegNo?: string;
  builders?: BuilderOffice[]; // 申請書の施工業者に足した営業所（2026-11-11。この項目を入れる前の設定にはないので省略可）
  bank: string; // 帳票に出すお振込先
  applicationOffice?: string; // 共通情報で選択した営業所
  applicationAccounts?: Record<string, BankAccount>; // 施工業者の営業所別に登録した振込先
  bankAccount?: BankAccount; // 共通情報の個別欄に入力した値
  officeProfiles?: Record<string, OfficeProfile>; // 営業所ごとの請求書の担当者・振込先（ポータルで別の営業所を選んで開いたときに、前の営業所の分を消さないように覚えておく。2026-12-03）
  subject: string; // 請求書の件名（「○年○月分」のあとに付く）
  invoiceNote: string; // 請求書の備考
  rate: number; // ③部材上乗せ・④諸経費の率（元の表の 0.07）
  taxRate: number; // 消費税率（0.1）
  taxMode: TaxMode;
  invoiceTaxMode: InvoiceTaxMode;
  totalTaxRounding: Rounding;
  placePresets: string[]; // 箇所の候補
  staffList: string[]; // 担当者の候補（様邸ごとに選ぶ）
  // 最後に選んだ担当。新規作成の様邸の担当の初めの値（ユーザーの指示「担当名は一度入力したら、次から同じ名前がデフォルトにする」2026-11-12）
  lastStaff?: string;
  applicationMobile?: string; // 共通情報に登録した担当者の携帯番号
  applicationStaff?: string; // 住宅改修申請書で初回に登録した既定の担当者
  // ---- 見積書
  estimateRate: number; // 見積の部材の単価＝定価×この率（0.8）
  estimateLaborRate: number; // 見積の単価を入れていない取付手間の、見積の単価＝仕切り（笹岡工務店）×この率（1.5）
  estimateOverheadRate: number; // 見積書の諸経費＝小計×この率（0.1）
  estimateHourRate: number; // 広域連合用の書式で、施工費を「時間×1時間の単価」で書くときの単価（2,500円）。0 なら「1式」
  estimateForm: EstimateForm; // 住所から市町村が分からないときの見積書の書式
  kitExample: boolean; // 部材＋施工費（常用）の例をもう入れたか（消したら入れ直さない）
  laborEst: boolean; // 前に作った見積書の取付手間の行に、見積の単価（取付手間のマスタ）を入れたか
  laborRev: number; // 取付手間の見積の単価を直した版（defaults.ts の LABOR_REV より古ければ、空のままの見積の単価を直す）
  tesuri: boolean; // 前に保存した部材リスト・施工費・常用のセット・見積書の行の名前の「手摺」を「手すり」にしたか（一度だけ。ユーザーの指示）
  // 売上見込みで次月に回した特定福祉用具の案件（案件の id → 'YYYY-MM'）。特定福祉用具のデータは書きかえず、ここに持つ（salesPlan.ts）
  tokuteiSalesMonths: Record<string, string>;
  // 売上見込みの「納品済」のチェックを手で変えた特定福祉用具の案件（案件の id → 納品済か）。なければ案件の状態（納品・集金なら納品済）。salesPlan.ts
  tokuteiDone: Record<string, boolean>;
  // 納品済のチェックを変えた時刻（案件の id → ミリ秒）。受注残・進捗管理の売上済とどちらが新しいかくらべる（progressDone.ts。2026-12-10）
  tokuteiDoneAt?: Record<string, number>;
  rev: number; // 設定の版（古い版で保存した設定を読み込むときの直し方に使う）
};

export type AppData = {
  materials: Material[];
  labor: LaborItem[];
  jobs: Job[];
  kits: Kit[];
  settings: Settings;
};
