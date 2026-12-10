# コードの地図（akamar08taiyo-bot/- の src/sasaoka、ブランチ claude/sasaoka-shikiri-app）

React 19 ＋ TypeScript ＋ Vite（Tailwind）。リポジトリにはほかのアプリ（健康管理など）も同居している。住宅改修のアプリは `src/sasaoka/` だけ。
1つのアプリ（`App.tsx`）を、2つの入口（`sasaoka.html` → `src/sasaoka/main.tsx`、`jutaku.html` → `src/sasaoka/estimate/main.tsx`）から、最初に開くタブだけ変えて使う。

## 目次
1. ファイルの役割
2. データの形
3. 保存・2つの画面の同期・新しい版の知らせ
4. 見積書に直接入力（EstimateSheet）の仕組み
5. 項目・機能を足すときの手順

## 1. ファイルの役割

| ファイル | 何をするか |
|---|---|
| `App.tsx` | 6つのタブ（📝 見積もり・申請書を作成する／📈 売上見込みを確認する／🧾 工務店請求書を確認する／📦 部材・施工費マスタ／⚙ 設定／🗑 ゴミ箱。2026-10-27 に名前と順番を変えた）、新しい版の帯、印刷の画面の開閉、発注書の画面の開閉 |
| `importDocs.ts`・`estimate/DocImport.tsx` | 申請書・見積書・理由書の Excel の取り込み（2026-10-28）：読む `readDoc`（申請書＝`readShinseiBook`・理由書＝`riyu.ts` の `readRiyuBook`・このアプリの見積書の2つの書式＝`parseYukuhashi`／`parseKouiki`（合計が合うときだけ行にする）・ほかの形の見積書＝ラベルの右の値と「合計」の数）、名字でまとめる `planImport`（`surnameOf`。同じ名字の様邸に足す・同じファイルは `Job.imported` の hash で2回入れない）、様邸に入れる `applyImport`（空いた項目だけ埋める・見積書の箇所は足す・諸経費も足す・`shikiri: false`）。画面は `useDocImport`（確かめの画面）と `DocImportDrop`（入口のドロップ）。申請書だけの箇所は空白の行を1つ持たせる（行のない箇所は申請書・見積書に出ない） |
| `salesPlan.ts`・`components/SalesPlanPage.tsx` | 売上見込み（2026-10-25）：住宅改修の金額は `jutakuSales`（見積書の行→取り込んだ見積書の合計→申請書の改修費用。`hasJutakuSales`）。`planRows`（住宅改修＝売上のある様邸、特定福祉用具＝`taiyo-tokutei-sales-v1` のまとめ）・`monthPlan`・`jutakuSalesMonth`（`Job.salesMonth` か請求する月）・次月に回す（`Job.salesMonth`・`Settings.tokuteiSalesMonths`）・印刷（`PrintView` の kind 'sales'）・受注残・進捗管理へのリンク（`PROGRESS_APP_URL`）。見積もり待ち（2026-12-09）は `isWaitingEstimate`：売上がなく、改修の箇所・平面図か申請書の項目がある様邸。申請書の項目は特定福祉用具からも入るので、特定福祉用具の人（`isTokuteiPerson`：特定福祉用具の申請書を取り込んだ `tokuteiImport`・`imported`、まとめの rows・linked の様邸の id、同じお客様名）で、住宅改修の申請書・見積書・理由書がなければ出さない（ユーザーの指摘「携帯でみたときに、特定福祉用具購入の利用者まで見積もり待ちになっている。」。前は rows だけ見ていて、取り込んだだけ・商品のない案件が出た）。
売上月（2026-10-26）：`withSalesMonth`（請求する月と同じなら持たない）・`withBillMonth`（請求する月を変える。売上月が同じなら一緒に）・`tokuteiSalesMonth`（このアプリで変えた月）・`rowSalesMonth`（一覧の行の売上月）・`shiftSalesMonth`（一覧の ◀ ▶）。
2026-10-28：`linkedTokutei`（様邸の特定福祉用具の案件）・`withTokuteiSalesMonth`（販売見積書のタブの売上月。案件の月と同じなら持たない）。
受注残へのまとめ `jutakuSalesSummary`・`writeJutakuSalesSummary`（localStorage `taiyo-jutaku-sales-v1`＝`{v, updatedAt, rows, tokuteiMonths, tokuteiDone, tokuteiDoneAt}`。rows に施工済 `done`・変えた時刻 `doneAt`（2026-12-10）。App.tsx が様邸・設定が変わるたびに書く） |
| `progressDone.ts`・`components/ProgressDoneSync.tsx` | 施工済・納品済 ⇔ 受注残の売上済（2026-12-10。ユーザーの指示「申請書で済みにした分は受注残管理表で施工済み・納品済み（売上済）に。もし仮に受注管理表で施工済みにした場合は、申請書の方でも施工済みにする」）。施工済・納品済を変えた時刻 `Job.sekoDoneAt`・`Settings.tokuteiDoneAt`（売上見込みのチェック `setDone`）。受注残が書く localStorage `taiyo-progress-done-v1`（`{v, offices: {営業所名: {'jutaku:<様邸>'・'tokutei:<案件>': {done, at}}}}`）を `readProgressDone` で設定の営業所の分だけ読み、`progressWins`（受注残の時刻のほうが新しい。同じ時刻＝どちらも 0 の前の版は済にそろえる）なら `applyProgressJobs`・`applyProgressSettings` で合わせる。`ProgressDoneSync` が開いたとき（同期を始めた端末はクラウドを読み終えて `starting`・`syncing` でなくなってから）・focus・storage（`taiyo-progress-done-v1`・特定福祉用具のまとめ）で読み、合わせたら知らせる。受注残の側の決まりは受注残の taiyo-check の `planTaiyoDone`（同じ決まり）。つながるのは同じ端末で両方を開いたとき。テスト：`progressDone.test.ts`・`e2e-progress-done.mjs` |
| `components/JobsPage.tsx` | 請求書の一覧（2026-10-25 から 〇〇様邸・☑（shikiri）・金額（税抜）・次月へ だけ。☐ の見積書のある様邸も出す） |
| `noZoom.ts` | iPhone・iPad で欄を押したときに画面を拡大しない（viewport に maximum-scale=1。`main.tsx`・`estimate/main.tsx` で読み込む） |
| `links.ts` | URL のうしろの `#tab=…&job=…&view=order`（読み直しても同じ所を開く）、ポータルの URL |
| `types.ts` | データの形（Material・LaborItem・Row・Place・Kit・Job・OrderLine・OrderEdits・Settings・Insurer…） |
| `calc.ts` | 金額の計算（仕切り計算表 ①〜⑦、見積の単価・数量・金額・合計、`isBlankRow`、`cutToLength`、空欄の価格の扱い）。見積書に行があるか `hasEstimateRows`・見積書を書きはじめたとき（見積もり作成日・請求書に入れる）`startEstimate`。⑤ の式の文字 `taxFormula`（「⑦×0.1－1」。画面・印刷で同じ） |
| `estimateForms.ts` | 見積書の2つの書式に並べる行（`formLines`・`paginate`）、備考の文字（`lineNote`・`cutCalc`）、保険者（`INSURER_INFO`・`jobInsurer`・`jobForm`・`insurerLabel`）、改修の種類の名前（`KINDS`。①は「手すりの取り付け」）、生年月日の元号（`eraOf`。選んでいなければ昭和） |
| `print/EstimateForms.tsx` | 見積書の書式の描画（印刷と、見積書に直接入力の両方）。欄の文字は `.fitbox`（`print/shrinkCells.ts` が出た大きさで測って縮める） |
| `print/formLayout.ts` | 見積書の列幅・行の高さ（mm）。印刷と Excel 保存で同じ寸法を使う |
| `print/fit.ts` | 文字の大きさと折り返し：字の幅 `textEm`（半角の英数字・記号は字ごとの幅＝数字 0.63・W/M 約0.93）・`wrapEm`・`fitText`・`fitLines`／`fitLinesPt`（申請書の改修の内容）・`wordLines`（長い商品名を言葉の切れ目で）。4.5pt より小さくなる文字は欄の中で折り返す。見積書の画面・印刷・Excel（`estimateXlsx.ts`）が同じ改行と大きさを使う |
| `print/PrintView.tsx` | 印刷の画面（請求書・仕切り計算表・見積書・発注書）。A4、狭い画面では縮めて見せる |
| `print/OrderDoc.tsx` | 発注書（A4縦） |
| `components/EstimateSheet.tsx` | 見積書に直接入力（Excel のような操作。キー操作・候補・行のコピー・貼り付け） |
| `components/ui.tsx` | 共通の部品（`Btn`・`Modal`・`Stepper`・`NumberInput`・`COLORS`・`useToast`）と、ドロップ・貼り付けの枠 `DropArea`（点線の枠・小さく「ここにドロップ・Ctrl+V」。ファイルを画面に持ってくると薄い緑＝`data-drop="ready"`、重ねると「ここに離す」＝`data-drop="over"`。ブラウザのテストはこの印で確かめる＝Tailwind の色は oklab で返るため）・`DropOverlay`・ファイルを持ってきているか `useFileDragging`（落とせる所の外に落としてもブラウザがファイルを開かないようにする）・貼り付けのファイル `pastedFiles` |
| `sheetEdit.ts` | 見積書の欄の値の読み書き（`applySheet`・`sheetValue`）、行の挿入・削除・コピー・貼り付け（`insertBlankBefore`＝「＋ 挿入」は選んでいる行の上・`deleteLine`・`lineRows`・`pasteLines`）、施工費のリストの −／＋（`stepLaborAt`・`laborCountAt`）、白紙に戻す `clearedSheet`（理由書も消す） |
| `placeRemove.ts` | 箇所を消して番号を詰める（`removePlace`＝申請書・見積書で箇所を消す所はみなこれ。`closePlaceGap`＝消す前と後の様邸から、消えた番号より大きい番号を1つ下げて手で入れた番号にする・`closeMadoriGap`＝平面図のタブの番号の部品（消した番号は消す・ほかの箇所につないだ番号はそのまま・ほかは `n` に詰めた番号）・`photoMarks.ts` の `closeNumberGap`＝申請書の平面図の枠の①②…・`planHasNumber`＝消す前の確かめに「平面図の③」を出すか。番号は金額の率で変わらないので `NUMBER_RATES`）。取り込み（`importDocs.ts`）は `removePlaceFromEstimate(…, false)` で詰めない。ユーザーの指示「3番が不要になった場合 4番が3番になり、5番が4番になる…他の平面図や理由書なども全て同様」2026-12-10。テストは `placeRemove.test.ts`・`e2e-place-remove.mjs` |
| `rows.ts` | 行・箇所を作る部品（`newPlace`・`materialRow`・`laborRow`・`manualRow`・`copyRows`（IDを付け直す）・`addMaterial`・`insertRowsAt`（選んでいる行のまとまりの下・空白の行ならその行に）・`laborSpot`／`laborRange`（施工費を入れる所）・`workRange`・`kitRows`）。行の操作はこれを使う |
| `sheetClip.ts` | 行のコピーを覚えておく所（画面を移っても残る。別の見積書にも貼り付けられる） |
| `App.tsx` | 4つのタブ・様邸の画面の4つのタブ（`JobTabs`：📝 住宅改修申請書・🛁 特定福祉用具申請書・📋 工事見積書・📄 理由書。`jobView`＝'shinsei'／'tokutei'／'estimate'／'riyu'／'order'、URL の `view=`。特定福祉用具申請書のタブを離れるときは `leaveTokutei` で中のアプリの保存を待つ）・新規作成（`newOne`＝住宅改修申請書のタブで開く）・一覧から開く（`openJob`） |
| `estimate/TokuteiEditor.tsx`・`tokuteiLink.ts` | 🛁 特定福祉用具申請書のタブ：特定福祉用具のアプリ（`../tokutei/`）を iframe で出す。お客様の情報を localStorage `taiyo-tokutei-from-jutaku-v1` で渡す（`tokuteiFields`・`writeTokutei`。生活保護のときだけ `welfare: true`＝特定福祉用具の `jutaku.ts` が受け取る）。枠は画面の下までの高さ。`flushTokutei` で中のアプリの保存を待つ。受け渡しの形は特定福祉用具の `src/tokutei/jutaku.ts` と同じにする。
2026-10-26：担当 `staff`（入っていれば渡す）。特定福祉用具から様邸へ（⇔）`TO_JUTAKU`・`readFromTokutei`・`withTokuteiFields`（`birthParts`）。一覧の名前 `tokuteiNames()`（まとめの `linked`）・`tokuteiHasItems`。
Excelで保存・メールで送付の `tokuteiFiles`（見えない枠の `__taiyoTokuteiFiles`）。左の「📖 カタログを表示」「🖨 カタログを印刷」の `askCatalog`・`takeCatalog`・`CATALOG_EVENT`（window の知らせ）・`CATALOG_MSG`（中のアプリへの postMessage）。
`TokuteiEditor.tsx` は中のアプリが出たら（`ready`）`takeCatalog` を送る。
2026-10-28：販売見積書のタブ（view=quote）だけ、名前・保険者の右に「売上月」（`TokuteiSalesMonth`。まとめ `taiyo-tokutei-sales-v1` にこの様邸の案件があるときだけ。storage のできごとで読み直す。
直すと `Settings.tokuteiSalesMonths`）。上の段の高さが変わったら枠の高さも合わせる（ResizeObserver） |
| `estimate/JobHeader.tsx` | 様邸の画面の5つのタブに共通の上の段（`JobHeader`：1段目＝← 一覧へ戻る・タブ・extra、2段目＝名前（左）と `primary`＝〇〇をExcelで保存・〇〇を印刷・削除、3段目＝`secondary`＝メールで送付とタブごとの機能。パソコン（lg〜）は名前のすぐ右から2段目・3段目を1列に＝`shift.one`（ユーザーの指示「パソコン入力の際は、赤枠部分を、２列を一列にする」2026-11-02。入りきらないボタンは3段目の中で折り返す。3段目の場所が 240px 未満なら2段目の下）。狭い画面は2段・行のまん中）、`RemoveJobButton`（ゴミ箱へ）・`JobTitle`・`BackButton` |
| `estimate/EstimateEditor.tsx` | 見積書のタブ（📗 見積書をExcelで保存・🖨 見積書を印刷・削除／💾 保存・🧾 売上伝票依頼書・🛒 発注書を作成・複製（上の段は `JobHeader.tsx`）・保険者・担当・見積もり作成日・笹岡工務店の請求書に入れる・請求する月（`withBillMonth`）・売上月（`withSalesMonth`。ちがう月は薄い黄色））。`setJob` で `startEstimate` を通す |
| `estimate/ShinseiPrint.tsx` | 住宅改修申請書の印刷（2026-10-26）：プレビューと同じページ（`ShinseiPages` の `print`・`fixedScale`）を1ページずつ `.shinsei-sheet`（高さ 270mm・overflow hidden）に。初めは1枚目だけ・チェックで足す。開いているあいだ `<html class="shinsei-printing">`（#root を印刷しない）・document.title＝「○○様住宅改修申請書」 |
| `components/DocsDialog.tsx` | 📗 Excelで保存・✉ メールで送付（`DocsButton` の mode。5つの書類のうちチェックしたものだけ。初めは開いているタブだけ。何も入っていない書類は押せない＝`whyNot`。画面は createPortal で body に）。保存の前に `onBeforeSave`（特定福祉用具の保存と、この様邸の保存を待つ）。2026-10-30 までは `BatchSave.tsx`（📦 まとめて保存） |
| `jobShare.ts` | 📲 様邸のデータ（携帯→パソコン）：`jobPackageJson`（様邸・写真 base64・特定福祉用具の案件）・`parseJobPackage`・`isJobPackage`・`jobPackageSummary`・`jobPackageName`（「〇〇様_様邸データ.json」）。取り込みは DocImport.tsx、写真は photos.ts の `putPhotoAs` |
| `cloud/crypto.ts` | ☁ 常時同期の暗号：`deriveKeys`（合言葉 → PBKDF2 31万回 → AES-GCM の鍵（取り出せない）と置き場所の名前 `taiyo-jutaku-<32桁>`）・`sealJson`／`openJson`（gzip してから暗号。置き場所＝`jobs/<id>` を追加データにして、別の置き場所に移すと開けない）・`seal`／`open`（写真） |
| `cloud/engine.ts` | 常時同期の中身 `CloudEngine`：クラウド（`Remote`）・端末の保存場所（`Source`）・写真（`PhotoStore`）・覚え（`StateStore`）を受けて、届いたものを3つくらべ（`merge3`。前にそろえた中身 base・この端末・クラウド。消した印 del）でまとめて入れ、この端末の変更をトランザクションで送る（クラウドの ver が base の ver のときだけ。ちがえばその場でまとめ直す）。写真は使っている写真だけ1枚ずつ。テストは `test/sasaoka/cloud.test.ts`（メモリのクラウド `cloudMem.ts`） |
| `cloud/firestore.ts` | クラウド＝受注残・進捗管理と同じ Firebase（`jyutyu-fc9f9`。部品は同期を始めたときだけ gstatic の 10.14.1 を読む。匿名でログイン）。`artifacts/<置き場所>/public/data/` の `jobs`・`sales`・`keys`（{ver, at（serverTimestamp）, del, v（Bytes）}）、`photos`（大きさだけ）・`photoParts`（700KB ずつ）。ほかの端末の変更は `where('at','>',前に読んだ時刻)` の onSnapshot |
| `cloud/local.ts` | 端末の側：住宅改修（`taiyo-sasaoka-shikiri`）と特定福祉用具（`taiyo-tokutei`）の kv を、様邸・案件は1件ずつ（`listSource`）、部材リスト・設定などはまとまり（`keysSource`・`KEY_ITEMS`）で読み書き。書いたら印（stamp:）を変え、開いた BroadcastChannel で画面に知らせる（送ってすぐ閉じると届かないことがあった）。覚えは別のデータベース `taiyo-jutaku-cloud`（config＝鍵と置き場所・base・uploaded） |
| `cloud/useCloud.ts`・`components/CloudSection.tsx` | 画面：`useCloud`（App.tsx。同期するのは1つのタブだけ＝navigator.locks。保存の知らせで送る・online／画面に戻ったら今すぐ）、設定のタブの「☁ スマホ・パソコンの同期」（合言葉 → 件数を見せて確かめる → 始める・今すぐ同期・この端末の同期をやめる）、上の段の `CloudBadge`（☁ 同期済み 14:02 など） |
| `mailDraft.ts` | メール：`docsMail`（件名・本文）・`buildMailto`・`mailtoFits`（2000字）・`isMobileDevice`・`shareData`・`share`・`stillActive`・`openMailto` |
| `shinsei.ts` | 申請書：保険者ごとの転記する欄（`SHINSEI`。シートごとに 氏名・住所・番号の10マス・改修の内容・改修の種類の行・写真の改修箇所・平面図の表題・丸で囲む欄 `marks`・申請書の画面の項目の欄と書き方 `texts`）、改修費用（`shinseiCost`。苅田町・行橋市は見積書の合計、みやこ町・広域連合は介護保険対象分＝`costIsTotal`）、改修の内容の文（`workText`・`Place.shinseiText`。箇所ごとの行と手で直した文は `workItems`＝`Place.shinseiLine`）、転記する内容（`shinseiValues`。写真番号の改修の種類 `photoKinds`・撮影日 `photoDates` も）、原本のセルを書きかえる（`setCell`・`fillShinsei`＝開いて `fillFiles`→zip。式の答えも `updateRefs`。②〜⑥の行の折り返し `wrapKinds`。行が多い改修の内容の欄の文字を小さくする `fitLines`／`fitCell`／`fitLinesSize`（小さい文字の書式を styles.xml に足す `sizedStyle`）。苅田町の写真の用紙の□と撮影日 `photoBoxes`（`checkBoxes`・`boxLabels`・`placeBox`）。みやこ町・広域連合の写真貼付用紙の改修の種別の丸 `drawKindCircle`（`photoPlace.kindCircles`。原本の丸は消して、その写真番号の改修の種類に楕円。置き場所の画素は `anchorRect`）。丸の楕円 `drawMarks`・`markBox`（文字の位置は `textLayout`。プレビュー用に `markTexts`・`markOptions`）・図形のファイルを足す `drawingOf`・平面図の工事内容のテキストボックス `drawLegend`（`legend.box`。みやこ町は欄 `legend.cell`）・写真貼付用紙の写真 `drawPhotos`（`photoPlace` の枠を `photoNoteLayout` で写真の所と書く所に分け、写真の所に `photoPlacement`＝向き・大きさ `PhotoEdit` も。回す前の四角を置いて `<a:xfrm rot>` で回す。置き場所の from・to は `anchorBox`＝45〜135°・225〜315° は縦横を入れかえた四角（Excel の決まり）。`xl/media` の JPEG・図形のファイルの関係・`[Content_Types]` の jpeg。改修前の枠の書く所には写真に書く内容 `photoNoteLines` のテキストボックス `noteBoxXml`＝名前「改修前の説明」・文字の大きさ `photoNotePt`・字体は `<xdr:style>` のテーマの字体（改修後の枠は写真を枠いっぱい）。`photoImages` を渡したとき＝Excel で保存のときだけ）・写真番号の用紙 `photoSheets`・範囲の位置 `rangeBox`）、読む（`readShinsei`・`parseWorkLine`） |
| `madori/`（平面図のタブ「📐 平面図」。2026-11-09） | `model.ts`＝データ（`Madori`→階 `MFloor`→部品 `MItem`。長さは mm、方眼 910/900/1000・そろえ 1/2/4）・広さ（帖＝1マス×2マス）・番号（`numberItems`：申請書の箇所につないだら写真番号）・一覧（`legendLines`）・読み込み（`cleanMadori`）。`catalog.ts`＝部屋（マイホームクラウドの一覧と同じ並び）・建具・窓・設備・階段・段差の種類と床の柄の色。`edit.ts`＝吸い付き（壁 `walls`・ドア／窓 `placeOpening`・設備 `placeFixture`・手すり `railLine`・`magnet`）・押した所 `hitTest`・つまみ `resized`・動かす `moved`。`render.ts`＝SVG の文字（画面・印刷・画像・Excel で同じ絵。部屋の名前の字は esc する）。`sheet.ts`＝見取図の紙（A4 縦が基本・横に広い図は横の並び `sheetLayout`・保存名 `sheetText`・いちばん上の「〇〇様邸」`sheetTitle`・下の枠の改修の内容 `sheetWorks`（申請書の改修の内容＋申請書にない平面図の番号の文。2026-11-11 から。前は平面図の番号の一覧＝`sheetLegend`）・`pageSvg`・申請書の枠の絵 `planSvg`＋`svgToPng`。申請書の Excel は図を jpeg で入れるので JPEG で渡す）。`xlsx.ts`＝階ごとのシート（`xlsxWrite.ts` の `images` で PNG を貼る。LibreOffice では 100% だと2枚に割れたので scale 95）。`MadoriEditor.tsx`・`MadoriPrint.tsx`＝画面と印刷。テストは `test/sasaoka/madori.test.ts`・`e2e-madori.mjs` |
| `riyu.ts` の `shinseiBookValues`・`oitaRiyuCells` | 申請書（保険者の原本）に書く値：`shinseiValues` に、大分市だけは申請書の中の理由書（表）の欄（理由書のタブで入れた所）を足す。申請書のタブのプレビュー（`ShinseiEditor.tsx`）と Excel（`estimate/shinseiFiles.ts` の `shinseiBook`）の両方がこれを使う（2026-11-04） |
| `shinseiPreview.ts` | 申請書のプレビューの材料：原本に `fillFiles` で転記したシートを読み、列の幅・行の高さ・結合・罫線（`joinLines`）・塗り・文字（字体・大きさ・配置・はみ出し・表示形式 `formatNumber`）・図形（中の文字の配置・余白も）・ヘッダーを画素の `PvPage` にする。押せる欄 `fields`（式で参照している欄も）・丸の値 `options`。ページは様式（`kind: 'form'`。範囲は罫線・塗り・文字の四角 `formRange`）・平面図（`'plan'`）・写真貼付用紙（`'photo'`。写真番号ごと、`photoSlots`＝改修前・改修後の枠）。平面図・写真貼付用紙の範囲は印刷の範囲（`printRange`）か印刷の1ページ目（`firstPage`）。大きさのない図形は出さない |
| `estimate/ShinseiEditor.tsx` | 申請書のタブ（左に一覧＝保険者ごとの申請書の順番 `FIELDS`・項目を入れる欄 `row(field, insurer)`・丸・10マス・入っていない欄（`missing`。薄い黄色だけ。上の一覧は 2026-10-26 に外した）・Enter で次の欄・改修の箇所と寸法 `WorksEditor`／`Dim`・改修費用、その下に写真。右にプレビュー＝`ShinseiPages`。入れている項目 `active` をプレビューで囲み、プレビューの欄を押すと `goField`。Excel で保存）。項目は `Job.shinsei`（`ShinseiInfo`。丸の値は `MARK_INFO`＝`estimateForms.ts`） |
| `estimate/ShinseiPreview.tsx` | プレビューを描く（縦書きの欄＝`PvText.vertical` は `VerticalText` で1文字ずつ下へ。`ShinseiPages`：紙の大きさを画面の幅に合わせて縮める・入れている項目の欄を囲んでプレビューの枠（`scrollBox`）の中で見える所まで動かす・欄を押すと `onOpen`（一覧のその項目へ）・丸の値を押す・写真貼付用紙の枠に写真を重ねる `PhotoSlotView`（`photoNoteLayout`・`photoPlacement` で Excel と同じ位置・向き・大きさ。改修前の枠だけ、写真に書く内容 `photos.note` を書く所に重ねる＝押せない文字。回している間は確定した向きで分けたまま。写真を押すと選んで、角のつまみ＝大きさ・上の丸＝向き（ドラッグ。90°の倍数の近く `ROT_SNAP` はそろう）・2本の指でひねる／つまむ・道具（↺ ↻・元に戻す・差し替え・完了。枠のすぐ下）。動かしている間は下書き、離したら `onEdit`。つまみ・道具は `1/zoom` で画面の大きさをそろえ、押せる所は `HIT`）・図形の文字 `ShapeText`） |
| `cutLink.ts` | 申請書の寸法（手すりの長さ L=）と見積書の切って使う部材（手すり・ベースプレート）の使う長さをつなぐ（`placeFromDims`＝申請書の長さ→見積書、`placeAfterQty`＝見積書の数量→もう一方と申請書、`fillAdded`＝入れた部材を箇所の長さに。`withBrackets`＝手すりの長さが変わったら中間のブラケット BD-01G の数（ceil(長さ÷900mm)−1）。`cutRow`・`dimsLengths`・`BASE_PLATE`） |
| `photos.ts` | 写真：縮めて JPEG に（`preparePhoto`。長い辺 1600画素）、暗い写真の明るさの補正（`brightLut`・`brightPhoto`。画面と Excel に出すとき）、撮影日（`photoTakenDate`／`exifDate`。元のファイルの Exif の撮影日時。縮める前に読む）、この端末の IndexedDB `taiyo-sasaoka-photos` に入れる・読む（`putPhoto`・`getPhotos`）、使われなくなった写真を消す（`prunePhotos`。`App.tsx` で開いたときに一度）、画面に出す URL（`usePhotoUrls`。この端末にない写真は null） |
| `estimate/PhotoBoard.tsx` | 申請書のタブの「📷 写真」（写真番号の箇所 `photoPlaces` ごとに改修前・改修後の枠。ドロップ・Ctrl+V の枠は `DropArea`／`DropOverlay`（色はファイルを持ってきているか＝`useFileDragging`。箇所をつかんで動かす `dragging` とは別の名前にする）。入れる・入れ替える・消す `usePhotoActions`＝`put`・`swap`・`remove`・`drop`・`setDate`・写真に書く内容の追加 `setNote`・向きと大きさ `setEdit`・写真番号の入れ替え `swapPlaces`。枠の下に「改修前の写真に書く内容」＝自動 `workText` と追加の欄（role group）。写真の入れ替えは押して選んでから相手の枠を押す（`press`）。撮影日の欄は `dates`＝原本に撮影日の欄のある苅田町だけ。写真・撮影日・向きは `withPhoto` で一緒に動かす。 **2026-12-04 から、改修の内容（番号・改修場所・改修の種類・長さなど・「＋ 箇所を足す」「見積書へ連動」）はこの欄の箇所の中だけで入れる**（ユーザーの指示「二つを一本化する 下の赤枠の方を活かす。」。前は一覧の「改修の内容・箇所及び規模」の段＝WorksEditor と、ここの「写真に書く内容」の2か所）。中身は ShinseiEditor.tsx の `useWorks`（`head`・`tail`・`dims`・`adder`）を `headFor`・`tailFor`・`dimsFor`・`footer` で受け取る。欄の根元が `data-field="works"`（プレビューの「改修の内容」を押すとここへ）、箇所は `role="listitem"`（`data-place`・`data-photo-card`。名前「①玄関」）で、その中の `role="group"`（名前「①玄関の写真」）が中身。写真番号のない箇所も写真の枠なしで並べる。並びは 見出し（⠿・番号・改修場所・◀ ▶・削除）→ 写真 → 種類と寸法（横並び。「申請内容は横長にして、縦にスクロール幅を狭くする」）→ 写真に書く内容。写真の下に「✏️ 写真を編集」（前は写真の上の鉛筆。名前「①玄関 改修前の写真を編集」）と「＋ 追加」、上の「📷 写真を選ぶ」の横に「＋ 2枚目以降を追加」（選んでいる写真か、写真のある枠が1つならその枠へ。ほかは足す枠を押してもらう `adding`）。申請書の一覧（`role="form"`）の外なので、テストは `form.page().locator('[data-field="works"]')`。
箇所をつかんで（見出しでも写真の上でも。ポインターで、指でも）ほかの箇所に重ねて離すと写真番号の入れ替え `startCardDrag`（マウスはすぐ・指は見出し＝`data-drag-handle` ならすぐ、写真の上は `HOLD_MS` 押したままにしてから。
`data-no-drag`＝↻ ◀ ▶・撮影日の欄からはつかまない。つかんでいる間は `touchmove` を止めてスクロールさせない。画面の上下の端でスクロール。動かしたあとの click は捨てる）、◀ ▶ で隣と入れ替え。写真の右上の ↻ で右に 90°（`turn`）。枠の写真は `Thumb`（写真貼付用紙と同じ向き・大きさ）。箇所の幅 28rem 以上は見出しが左＝`@container`） |
| `photoEdit.ts` | 写真の向き・大きさ・位置（`PhotoEdit`＝`{rot, scale, x?, y?}`。rot は右回りの度、scale は枠いっぱい＝1 に対する大きさで 0.2〜1。1 より大きくしない＝申請書の大きさは変わらない。x・y は空きの中の位置 −1〜1、まん中なら持たない）。`normRot`・`clampScale`・`clampOff`・`cleanEdit`（そのままなら持たない）・`turn`（90°ずつ。位置はそのまま） |
| `estimate/shinseiFiles.ts`・`shinsei/*.xltx` | 申請書の原本（名残りを消したもの。`?inline` でビルドに入る＝`assetsInclude` に xltx）を開いて覚える（`openTemplate`・`useTemplate`）と保存（ダウンロード。写真番号の写真を読んで `photoImages` に入れる＝`photoImagesOf`、この端末にない写真の枚数を返す）。原本を作り直す手順は `business-rules.md` の11 |
| `estimate/EstimateList.tsx` | 見積もり・申請書の最初の画面（新規作成＝保険者を選ぶ／一覧から作成）、月ごとの一覧（一覧の月＝`Job.month`。作成日・売上月（行ごとの ◀ ▶＝`moveOne`。2026-10-26）・お客様名（特定福祉用具だけの様邸は `tokuteiNames` の名前と印）・見積の合計・請求書の印。先頭のチェックで選んで `moveMonth`＝次月・前月に回す。どちらも `shiftSalesMonth`）、`newEstimate(insurer)`（見積もり作成日は空・請求書に入れない。見積書に行を入れたときに入る）、Excel 保存・複製・削除 | （2026-12-04）一覧の「工務店の請求書」の列（○月分に入れる／入れない／申請書だけ）はなくした（ユーザーの指示「ここの部分はいらない」）。入れるかは見積書の画面の「工務店の請求書に入れる」だけ。表の最小の幅は 1080px。
| `estimate/OrderPage.tsx` | 発注書の画面（数の直し・消す・戻す・足す・印刷・販売受注簿に転記） |
| `order.ts` | 発注する数の計算（切って使う部材の本数・2000mm の品・余り0.1本）、手で直したところの重ね方、販売受注簿へ渡す JSON |
| `photoImport.ts` | 取り込んだ申請書（Excel）の写真貼付用紙・平面図の写真と書き込みを読む（`readShinseiPhotos`＝枠ごとの写真・図形。図形のファイルの置き場所のまん中に xfrm をそろえる・グループ・フリーフォームは直線に・テーマの色）。1枚にまとめる範囲と書き込みの割合（`frameLayout`）、空いた枠（`missingFrames`）、様邸に入れる（`withImportedPhotos`）。1枚にまとめる絵は `photos.ts` の `composeFrame`、取り込みの画面は `estimate/DocImport.tsx` |
| `careLines.ts` | 見積書の明細の下の介護保険の内訳（`careLines`・`withCareLines`＝明細の行のあとに memo の行を足す。1行あけ・合計の上に入らなければ次のページ）・金額（`careAmounts`。委任状の保険給付額も）・取り込みで見分ける `CARE_LINE`・「自己負担額を表示」`showsCareLines`。memo の行は `FormLine.memo`（画面・印刷は `print/EstimateForms.tsx` の YkLine・KkLine、Excel は `estimateXlsx.ts`。赤は `XStyle.color`） |
| `estimateXlsx.ts`・`xlsxWrite.ts` | 見積書を同じ形の .xlsx にする（列幅＝mm×96/25.4/8、固定の倍率で印刷、金額は式＋計算済みの値） |
| `jobXlsx.ts`（2026-12-09） | 工務店請求書の様邸の画面（`JobEditor.tsx`）の「📗 Excelで保存」（「🖨 この様邸の明細を印刷」の左）：印刷の仕切り計算表（`print/PrintView.tsx` の `JobDoc`）と同じ中身の .xlsx。字は BIZ UDP明朝 Medium（family 1）、列は印刷の割合で 184mm・倍率 96%・左右中央。金額＝`ROUND(単価×数量)`、箇所の計＝`SUM`、計の文字＝`TEXT(SUMIF(…))` の式（t="str"）、①②＝`SUMIF(区分,"部材"/"手間",金額)`、③〜⑦＝元の式（⑤は taxMode ごと）。箇所の表が入らないときは箇所の前で改ページ。このために `xlsxWrite.ts` に塗りつぶし `fill`・罫線の色 `bc`・書体の種類 `family`・1つのマスの中の小さな字 `putRuns`・文字の式の値・`center` を足した（足さないときの出力は前と同じ）。LibreOffice は代わりの字体で列が約15%広く、確かめるときは倍率を 84% にした写しで見る。テストは `jobXlsx.test.ts`・`e2e-settings.mjs` |
| `salesXlsx.ts`（2026-12-10） | 売上見込みの「📗 Excel保存」（「🖨 印刷」の右。ユーザーの指示「EXCEL保存もつくる」）：印刷の売上表（`print/PrintView.tsx` の kind 'sales'）と同じ中身・色の .xlsx。字は BIZ UDP明朝 Medium、列は 9/61/20/17/26/22/29mm。上の区分の表は下の明細の合計の欄を指す式、明細の行の税込＝E+F、合計＝SUM、件数＝COUNT、済＝COUNTIF／SUMIF（式の値が `monthPlan` の値と合うときだけ式。合わなければ値だけ）。仕入（税込）・利益率は入れない（印刷と同じ）。印刷の設定は A4 縦・`fitWidth`（`xlsxWrite.ts` に足した。fitToWidth=1・fitToHeight=0＝横だけ1ページに合わせる。足さないときの出力は前と同じ）。テストは `e2e-sales.mjs`（ダウンロードの日本語の名前は Chromium に `LANG=C.UTF-8` を渡す） |
| `estimate/SalesButtons.tsx`（2026-12-09） | 住宅改修申請書・工事見積書のタブの「📤 販売受注簿を作成」（発注書の「販売受注簿に転記」と同じ部材を渡す）・「🧾 売上伝票を作成」（`UriageDialog.tsx`）。並びは販売見積書と同じ：発注書を作成 → メールで送付 → 販売受注簿を作成 → 売上伝票を作成 → 白紙に戻す。デモでは出さない。テストは `e2e-order.mjs`・`e2e-toolbar.mjs` |
| `components/JobEditor.tsx` ほか | 請求書のタブの様邸（仕切り計算表）、部材を選ぶ画面（`Pickers.tsx`）、施工費を数える画面（`JobTools.tsx`）、`KitsPage.tsx`（部材＋施工費（常用）） |
| `priceImport.ts`・`xlsx.ts`・`pdfText.ts` | メーカーの価格表（Excel・CSV・PDF・貼り付けた表）の取り込み。`pdfText.ts` の `pdfToImages` は PDF のページを写真（JPEG）にする（写真の枠に PDF を入れたとき） |
| `hokensho.ts` | 介護保険証の読んだ文字（行・語・字の位置）から項目を取り出す：読み違いの直し `fixOcr`、欄（語の間の大きなすき）`rowsOf`、位置から（生年月日の行から上へ）`locateValues`、ページごと `parsePage`、何回か読んだ結果をまとめる `parseCard`（形に合う・多い・自信・古い保険証は新しい期間）、`plausibleTerm`・`insurerOfName`・`warekiIso` |
| `cardImage.ts`・`cardRead.ts` | 介護保険証の画像の下ごしらえ（白黒・まわりの明るさのしきい値 `inkAdaptive`・回す・罫線を消す `removeLines`・ざらつき `despeckle`・字の行の向き `textIsVertical`・縦の罫線とます `verticalLines`・`valueRect`）と読む流れ `readCardImage`（読み取りの部品 `Recognize` を外から渡す。node のテストでも動く）。切り出して読み直す `readRect`（3つの大きさ・形に合う多い方）、読めなかった字の画 `missedStroke`、読み方ごとの設定 `OCR_MODES` |
| `cardOcr.ts`・`ocrEngine.ts`・`cardApply.ts`・`components/CardReader.tsx` | ブラウザで読む `readCards`（画像・PDF のページ。tesseract.js の worker は `withOcr` で写真の日付と使い回す）、様邸に入れる `applyCard`・はじめのチェック `defaultPicks`、ボタン `CardDrop`（枠は `DropArea`）・確かめる画面 `CardDialog`（左に「＋ 追加で読み取る」＝`AddReader`。追加の読みのまとめ方は `addCardRead`）・様邸の画面の `CardFill`（広い画面は左の余白の縦長の枠＝`useSideDrop`、狭い画面はタブの右。どちらか1つ） |
| `stampDate.ts` | 日付入り写真に写っている日付を読む：字の行の切り出し `stampCrops`（`colorMask`・`keepGlyphs`・`lineCrops`。テストできる純粋な関数）、読んだ文字から日付 `parseStampDate`、ブラウザで読む `readStampDate`（tesseract.js の worker は `ocrEngine.ts` の `withOcr` で介護保険証と使い回し、1分で片付ける。写真を何枚も入れたら順に） |
| `storage.ts` | IndexedDB（`taiyo-sasaoka-shikiri`）への保存と、読み込むときの直し方（`cleanJobs` など。前の版のデータもここで今の形にする）。この版の知らない項目はそのまま持つ `keepNewer`（様邸・申請書・箇所・行・部材・常用。入れ子の photos・dims・riyu の中・settings は対象外） |
| `sync.ts`・`useStore.ts` | 2つの画面（タブ）で同じデータを直したときのまとめ方、自動保存（0.4秒後）、`flush` |
| `update.ts`・`vite.version.ts` | `version.json` を見て「このアプリの新しい版が出ています ⟳ 読み込み直す」を出す |
| `samples.ts` | 「サンプルで試す」（サンプルの部材5件・（サンプル）山田様邸・部材＋施工費（常用）1件）、最初に入れる例のセット（`exampleKit`：BD-134＋BD-08G＋施工費） |

## 2. データの形（`types.ts`）

- `Job`（様邸）：customer・suffix（様邸／様）・staff（担当フルネーム）・date（施工日。請求書のタブで使う）・**estDate?**（見積もり作成日。空なら前に覚えた作成日か作った日＝`print/docMeta.ts` の `estimateDateOf`）・address・insuredNo・**insurer**（保険者）・form（保険者を選ぶ前の書式）・
  overhead／overheadTarget（諸経費を手で直したとき）・**shikiri**（笹岡工務店の請求書に入れる）・month（請求する月）・**places**・**order?**（発注書で直したところ）。
- `Place`（箇所）：name・kind（改修の種類1〜6）・photo（写真番号、0なら順番）・rows・dims?（申請書の改修の内容の寸法 `{l?, h?, w?, d?}`。読み込みは `cleanDims`）・shinseiText?（そのほか）・
  shinseiLine?（申請書の改修の内容を手で直した文＝写真番号のうしろ。空の文字も持つ＝空にした行。読み込みは `cleanPlace`、複製でも引き継ぐ）・
  photos?（写真貼付用紙の写真＝`photos.ts` の番号。`{before?, after?}`。読み込みは `cleanPhotos`、複製では引き継がない）・photoDates?（撮影日 'YYYY-MM-DD'。`{before?, after?}`。`cleanPhotoDates`、複製では引き継がない）・
  photoEdits?（写真の向き・大きさ `{before?, after?}` の `PhotoEdit`。`cleanPhotoEdits`、複製では引き継がない）・
  photoMarks?（写真への書き込み `{before?, after?}` の `PhotoMark[]`。位置は写真の見えている四角の中の割合、太さ・文字は pt。`photoMarks.ts` の `cleanMarks`＝`storage.ts` の `cleanPhotoMarks`、複製では引き継がない。
  写真と一緒に `withPhoto` で動き、写真を入れ替えると消える。90°回すと `setEdit` が `turnMarks` で一緒に回す）・
  photoNote?（写真貼付用紙の改修前の写真に書く内容の追加の行。改行で区切る。空なら持たない。`cleanPlace`、工事の内容なので複製でも引き継ぐ）。
  写真番号の入れ替えは `swapPhotoNumbers`（`estimateForms.ts`）：箇所の順番と手で入れた番号（photo）の両方を入れ替える（写真・撮影日・向きは箇所が持っているので一緒に動き、見積書・申請書の改修の内容・平面図の番号もそろう）。
- `Row`（行）：kind（material／labor）・refId（部材リスト・手間のID）・name・code・maker・unit・price（仕切価格）・qty・listPrice・lengthCm（使う長さ）・pieceLengthM（1本の長さ）・
  estPrice（部材は見積の単価を手で。施工費はマスタの見積の単価を写したもの。null なら 定価×0.8／仕切り×1.5）・excluded（対象外）・estText／estNote／estAmount（見積書だけの手直し）。部材リストの値は選んだときに書き写す（あとでマスタを変えても過去の金額は変わらない）。
- `LaborItem`（取付手間）：name・price（仕切り）・estPrice（見積。null なら 仕切り×`estimateLaborRate`）・note。`Settings` の `kitExample`・`laborEst`・`tesuri` は「一度だけ入れた／直した」の印（例のセット・前の版の施工費の見積の単価・前に保存した名前の「手摺」→「手すり」。直すのは App.tsx の `useEffect`）。
- 見積書の行と入力の行の関係：部材の行1つが見積書の1行。そのすぐ下に続く手間の行（1つでも何行でも）は、見積書では「同上施工費」の**別の1行**にまとまる
  （箇所の最初の手間は「施工費」の1行）。見積書の明細の `tr` の `data-rows` に、その1行のもとになった入力の行のIDが入る。
- `sheetEdit.ts` の `unitRange` は、行の「✕」「コピー」が相手にする範囲：部材の行から押せば、部材＋すぐ下の手間の行（同上施工費）。同上施工費（手間）の行から押せば、その手間のまとまりだけ。

## 3. 保存・2つの画面の同期・新しい版の知らせ

- 保存はこの端末の IndexedDB だけ（サーバーなし）。IndexedDB のない端末だけ localStorage（`sasaoka-app:` で始まるキー）。
  IndexedDB に書けない（空き容量がないなど）ときは localStorage に書かず、`useStore.ts` の `saveError` で画面の上の警告・💾 のエラーを出し、変更は残して次の保存で書き直す（`flush()` は false）。
  前は localStorage に書いて保存したことにしていたが、開き直すと IndexedDB の前のデータを読むので直したところが消えた。「⟳ 読み込み直す」も `flush()` が true のときだけ。
- 読み込むときの整え方（`cleanJobs` など）は `keepNewer` を通す：この版が読まなかった項目（新しい版が足した項目）はそのまま持つ（前は、前の版を開いたままのタブの保存で消えていた）。
  写真の掃除（`prunePhotos`）は、様邸のどこかに書いてある写真の番号をすべて残す。設定からバックアップ（JSON）を保存・読み込みできる。
- 項目（materials・labor・jobs・kits・settings）ごとに保存のたびに印（`stamp:項目名`）を変え、ほかのタブ・アプリが保存したら読み直す。
  保存のときに印が違えば3つ（前に読んだもの・こちら・向こう）を比べ、様邸・箇所・行の項目ごとにまとめる（`sync.ts` の `mergeValue`）。IDのある並びはIDで比べる。
- 自動保存は打ち終わって0.4秒後。画面を閉じる・ほかのタブに移るときはすぐ（pagehide・visibilitychange）。見積書の「💾 保存」／Ctrl+S は `flush()`。
- スマホのブラウザは前の版を覚えていることがあるので、`version.json`（ビルドした日時）を開いて2秒後と画面に戻ったときに見て、違えば帯を出す（保存してから読み込み直す）。

## 4. 見積書に直接入力（`components/EstimateSheet.tsx`）の仕組み

- 見積書の書式（印刷と同じ描画）に、直せる欄だけ `data-edit`（欄のキー）を付ける。キー：`line:行ID:text|qty|unit|price|note`・`place:箇所ID:name|work|kind|photo`・
  `excl:行ID`（対象外）・`new:…`（いちばん下の打ち込める行）・`job:customer|insuredNo|address`・`overhead:all|target`・`date`。明細の `tr` には `data-rows`（もとの行のID）。
- 選んだ欄の上に見えない textarea を置いて、日本語入力をそのまま使う。打ち始めたら見える。Enter・Tab・矢印・F2・Esc・Delete・Ctrl+Z／Y は `onKeyDown`、
  Ctrl+C／X／V は textarea の `onCopy`／`onCut`／`onPaste`（OS の貼り付けの文字を使うため）。
- 候補：内容（品名）は部材リスト（★が先）、改修の種類は①〜⑥、改修場所は設定の箇所の名前。欄の「▼」か Alt+↓ で全部出す。
- 行の操作は選んでいる行の改修内容の左（見積書の余白）の小さなボタン（`EstimateSheet.tsx` の `.sheet-ops`・`opsAt`・`rowOp`。2026-11-03 の2回目。その前は見積書の左の `.sheet-side`、さらに前は行の左の `RowTools`）。選んでいる行は `tr[data-current]`（薄い緑）。空いた行の内容の欄の「部材｜施工費｜常用」は `EstimateForms.tsx` の `PICK`（`data-pick`。選んだ欄の上の見えない入力欄の下にあるので `elementsFromPoint` で探す）：選んでいる欄の行（`lineIdOf(sel)`）に効く。ボタンは `onMouseDown` で止めて欄の選択を外さない。
  空白の行（`isBlankRow`）の欄の値（`sheetValue`）は空（内容の「材料費」・数量「1」などを出さない。F2・ダブルクリックで書き直すときも空から）。
  コピー中は「📋 貼付」が押せ、コピーした行に `data-copied`（黄色）。
- 行のコピー：`lineRows`（部材は同上施工費ごと、施工費はまとまり）を `sheetClip` に覚える。貼り付けは `pasteLines(job, 欄のキー, 行, 切り取りなら消すID)`：
  行のすぐ下、空白の行ならその行、箇所の欄なら最初の行の下、いちばん下の行なら最後の箇所。Ctrl+V は OS の貼り付けの文字がコピーしたときの文字と同じときだけ行を貼る（違えば欄に文字）。
- 元に戻す（Ctrl+Z）・やり直す（Ctrl+Y）：変更のたびに前の Job を積む（100回まで）。1つの操作は1回の `change()` にまとめる（元に戻すが1回で済むように）。
  見積書の外での変更（部材リストから入れる・保険者・担当・請求書に入れる）も `useLayoutEffect` で見分けて積む（戻すのは Job の全体なので、積まないと Ctrl+Z でそれらまで消える）。
  自分の変更は、保存で `updatedAt` だけが付いて戻ってくるので `sameJob` で除く。続けての変更（打ち込み）は1秒以内なら1回にまとめる。
  Ctrl+Z／Y は欄を選んでいなくても `window` の keydown で効く（文字を打つ欄・ダイアログ・印刷の画面の中では効かない）。ボタンは置かない（ユーザーの指示）。
- 白紙に戻す（**2026-10-28 に画面から外した**。中身の `sheetEdit.ts` の `clearedSheet` は残してある。下は外す前の作り。`estimate/EstimateEditor.tsx` の `clearSheet`。ボタンは「🖨 見積書を印刷」の横）：`confirm` で確かめてから customer・insuredNo・address・places・overhead・
  overheadTarget・order を空にする。保険者と書式は `jobInsurer`／`jobForm` の値で固定して残す（住所から決まっていた古い見積書でも書式が変わらないように）。
  見積書の外での変更なので、上のしくみで Ctrl+Z で戻せる。選んでいた欄がなくなったら、選択の枠の `useLayoutEffect` でお客様名の欄を選び直す（すぐ打ち込める）。
- **行の操作のボタンを足すときの決まり**（2026-11-03 からは `.sheet-ops`（選んでいる行の左）に足す。`.sheet-side` は Excelで保存・見積書を印刷。下は行の左に出していたときの記録）：
  - `RowTools` は2つの書式（苅田町・行橋市・みやこ町用・広域連合用）で共通（`print/EstimateForms.tsx` の YkLine と KkLine の両方から呼ぶ）。1か所直せば両方に出る。印刷・Excel には出ない。
  - 置き場所は見積書の左の余白だけ。入力の画面だけ表を右に寄せている（`sasaoka.css` の `.est-sheet .form-page.yk { padding-left: 28mm }`・`.kk { 29mm }`、書式ごとに別の指定）。
    「＋」を「挿入」にしたとき（2026-10-21）、入力の画面だけページを 300mm（`.est-sheet .form-page { width: 300mm }` と `EstimateSheet.tsx` の `PAGE_W`）に広げ、表を 3mm 右に寄せた（印刷は A4横 297mm のまま）。
    今の3つ（挿入・✕・コピー／貼付）でほぼいっぱい。ボタンを足すなら、同じように入力の画面だけページの幅と余白を広げ（`PAGE_W` も合わせる）、印刷の寸法は変えない。
    それか、今のボタンの役目を切り替える（コピー中は「コピー」が「貼付」になるように）。
  - 新しいボタンの `data-*` は、`EstimateSheet.tsx` の2か所に足す：`onMouseDown` の除外（`t.closest('[data-del], [data-ins], …')`。足さないと押したときに欄が選ばれる）と `onClick` の処理。
  - 行を上下に動かす機能は前にあった（ツールバーの「▲ 上へ」「▼ 下へ」と `moveLine()`）。ユーザーに「この部分は不要」と言われ、ツールバーの行の操作ごと外した（コミット 07ac611。
    `git show 07ac611^:src/sasaoka/sheetEdit.ts` で前の処理を見られる）。その処理には、部材を箇所の最初の「施工費」の上へ動かすと、その施工費が部材の同上施工費にまとまってしまう不具合があった。
    もう一度頼まれたら、行の左のボタンにして、同じ箇所の中だけで動かし、手間がまとまってしまう所では動かさない。e2e-sheet の「ツールバーに▲ 上へ・▼ 下へが無い」確かめと、ボタンの並びの確かめも直す。
  - 箇所をまたいで行を動かすときは、行のIDを変えない「移動」にしない（ほかのタブが同じ行を直していると、`sync.ts` の `mergeRecords` が同じIDの行を両方の箇所に残すことがある）。
    切り取り→貼り付け（新しいIDの写しを入れて、もとを消す）にする。今の Ctrl+X → Ctrl+V はこの形。

## 5. 項目・機能を足すときの手順

1. `types.ts` に足す。`Job` に足すなら `?:`（省略可）にする（テストや `JobsPage` が Job を直接作っているので、必須にすると全部直すことになる）。
2. `storage.ts` の `cleanJobs`（など）で読み込むときの値を決める（型と初期値を整える。様邸・申請書・箇所・行の直下の項目は書かなくても `keepNewer` がそのまま持つが、入れ子＝photos・dims・riyu の中・settings の項目は書かないと読み直したときに消える）。前のデータの値（移し替え）もここで決める。
3. 複製（`components/JobTools.tsx` の `copyJob`）で引き継ぐか決める（発注書の `order` は引き継がない）。箇所の複製（`components/JobEditor.tsx`）は写真・撮影日・写真の向き・`shinseiLine` を写さない。
4. 2つの画面の同期は `sync.ts` が項目ごとに自動でまとめるので、ふつうは何もしなくてよい。
5. 画面の文字・ボタンを足したら、README（`README.md` の住宅改修の節）と、ポータルのタイルの使い方の文（taiyo-portal の `index.html` の `APPS`）も直す。
6. 単体テスト（`test/sasaoka/*.test.ts`）と、必要ならブラウザのテスト（`test/sasaoka/e2e-*.mjs`）を足す。e2e のボタンの名前（aria-label）を変えたら e2e も直す。

画面の作りの決まり：ボタンの色は機能ごと（`components/ui.tsx` の `COLORS`：emerald＝新規・追加、blue＝保存、rose＝削除、sky＝印刷、teal＝一覧・管理・転記、purple＝取り込み）。
お知らせは `useToast()`（エラーは 'error'）。モーダルは `Modal`。数の増減は `Stepper`、数字の欄は `NumberInput`（type=text・inputMode=decimal なので Playwright では getByLabel で探す）。

## 2026-10-23 に足したもの

| ファイル | 中身 |
|---|---|
| `trash.ts`・`components/TrashPage.tsx` | ゴミ箱：様邸の `trashedAt`。`moveToTrash`・`restoreFromTrash`・`purgeTrash`・`liveData`（ゴミ箱を除いたデータ）・`trashedJobs`・Ctrl+Z の `rememberTrashAction`／`undoTrashAction`。画面は `TrashPage`、聞く `askTrash`、名前 `trashLabel`、Ctrl+Z の `useTrashUndo` |
| `sheetEdit.ts` の `toolPlace`・`isEmptyPlace`・`dropEmptyPlaces` | 見積書の上のボタンで入れる箇所・中身のない箇所を消す |
| `print/PrintView.tsx`・`sasaoka.css` | 印刷の画面の「🖨 印刷する」を用紙の右の上に（狭い画面は上の帯） |
| `shinsei.ts` の `planPlacement`・`NOTE_GAP`・`oneRowPt`・`fitCheckRows`、`SHINSEI` の `plan` | 平面図の図の位置・写真に書く内容のすき間・苅田町 B4 の大きさ |
| `estimate/ShinseiPreview.tsx` の `PreviewPlan`・`PlanSlotView`・`usePlanActions`、`shinseiPreview.ts` の `PvPage.planSlot` | 平面図の図の枠（ドロップ・Ctrl+V・差し替え・削除） |
| `photoMarks.ts`・`estimate/PhotoMarkEditor.tsx`・`estimate/MarkLayer.tsx`・`shinsei.ts` の `markShapeXml` | 写真への書き込み（データ・Excel の色と太さの一覧・回したときの `turnMarks`／Excel の「図形の書式」と同じリボンの書き込みの画面／プレビュー・印刷・写真の欄で描く／Excel の図形）。開くのは写真の欄の ✏️・プレビューの道具の「✏️ 書き込み」・写真のダブルクリック（`ShinseiEditor.tsx` の `marking`。大きさは `paperSize`＝プレビューと同じ計算の写真の見えている四角） |
| `photos.ts` の `photoIdsInUse` | 写真の掃除で残す番号（様邸に書いてある文字すべて。ゴミ箱の様邸も） |
| `estimate/shinseiFiles.ts` の `pictures()` | 写真・平面図の図を Excel のシートに足す共通の処理 |

## 理由書を A4 横いっぱいに印刷する（2026-12-04。ユーザーの指示「理由書を印刷したときに、小さくなる。A4用紙いっぱいに印刷できるようにする」）

- **Excel**：原本 `shinsei/riyu.xltx` の印刷設定を、倍率 80% → **93%**、余白 左右 3mm・上下 8mm（前は左右 5mm・上 20mm・下 10mm）、上下左右まん中にした。
  もとの国の様式（広域連合・みやこ町の原本の P1）は 100% で A4 横いっぱいに入る作り。P1・P2 を1枚のシートにまとめたとき（`scripts/merge-sheets.py`）、
  列の幅を 1 あたり 9 画素と広く見積もって 80% にしていた。Excel の印刷は ＭＳ Ｐゴシック 11pt で 1 あたり 5.5pt ほど（ユーザーの印刷プレビューの画像から、80% で幅 229mm＝100% で 286mm）。
  「1ページに合わせる」は使えない（Excel が手で入れた改ページを使わなくなる）ので倍率で決める。高さは P2（41〜84行目）が 100% で 199.5mm あり、これが上限を決める。
  **この作業環境の LibreOffice で PDF にすると4ページに割れる**（ＭＳ Ｐゴシックがなく、代わりの字体で列が 25% ほど広がる。80% のときでも紙の幅ぎりぎりだった）。
  LibreOffice のページの数では確かめられないので、`riyu.test.ts` の「理由書の原本」で、倍率・余白・画素の数え方（1 あたり 8 画素）で紙に入ることを確かめている。
- **アプリの中の印刷（🖨 理由書を印刷）**：ページは `transform: scale()` で紙に合わせているが、Chrome は印刷のとき、縮める前の箱（紙より広い）が右にはみ出しているのを見て、
  紙全体をさらに縮めていた（表の幅が 265mm のはずが 241mm）。画面の印刷プレビューでは起きないので、PDF にして測らないと分からない。
  `sasaoka.css` の `@media print` の `.shinsei-sheet .shinsei-print-page`（右の端にそろえ、右上を基点に縮める＝はみ出すのは左だけ）で直した。縦の申請書は縮める前でも紙に入るので変わらない。
  確かめ方：Playwright の `page.pdf({preferCSSPageSize: true})` → `pdftoppm` で絵にして、字・線のある範囲を測る（`e2e-toolbar.mjs` は印刷の書式の決まりだけを確かめる）。

## 「＋ 箇所を足す」の名前は「＋ 写真を追加する」（2026-12-04。ユーザーの指示「箇所をたすではなく、写真を追加するに変更。」）

- 写真の所（「改修の内容・写真」）の下の緑のプルダウン。することは前と同じ（選んだ改修場所のカードを1つ足す）。画面の字・`aria-label` とも「写真を追加する」
  （テストは `getByRole('combobox', {name: '写真を追加する'})`）。このスキルの古い説明・コードの注釈に残る「箇所を足す」は、このプルダウンのこと。
- 上の段の「＋ 2枚目以降を追加」・写真の下の「＋ 追加」（どちらもボタン）は、もうある箇所の枠に写真を足すもので、別のもの。


## 写真の枠：撮影日は写真の上・「✏️ 写真を編集」は写真のすぐ下・写真の上の鉛筆のマークからも（2026-12-04）

- ユーザーの指示「位置を変更。写真の下に、写真を編集ボタンを設置。分かりやすくする」：`PhotoBoard.tsx` の枠の中の順は、
  撮影日の欄（苅田町・みやこ町だけ）→ 写真 → 「✏️ 写真を編集」（`Btn color="blue"`・高さ 36px 以上・大きめの字）と「＋ 追加」→（北九州市）「改修前を複製」。
  前は 写真 → 撮影日 → ボタン で、ボタンが写真から離れていた。
- ユーザーの指示「写真の上の鉛筆マークでもどちらでも編集できるようにする」：写真の上（↻ の左）に ✏️ の丸いボタンを戻した。
  `aria-label` は「①玄関 改修後に書き込む」（下のボタンは「①玄関 改修後の写真を編集」）。どちらも `onMark(key)` で同じ画面。
- テスト：`e2e-photoadd.mjs`（下のボタンは写真のすぐ下・鉛筆は写真の上で ↻ の左・どちらも書き込みの画面）、`e2e-shinsei.mjs`（撮影日は写真のすぐ上）、`e2e-photojump.mjs`（指で押す大きさ）。

## 塗りつぶした図形の枠線は、塗りつぶしに合わせる（2026-12-04。ユーザーの指示「塗りつぶしの場合、枠の色は不要。塗りつぶしに合わせる」）

- `PhotoMarkEditor.tsx` の `fillLine`（`restyle` の中）：選んだ図形を色で塗ったら `line` も同じ色、テクスチャで塗ったら `line: ''`（枠線なし）。
  「塗りつぶし なし」にしたとき枠線がなければ（テクスチャで消したまま）、見えなくならないように線を戻す（`recent.line`）。
  文字の箱（`kind: 'text'`）の枠線は変えない。塗ったあとで線の色を選べば、その色の枠線になる（`patch.line` があるときは何もしない）。
- 何も選ばずに塗りつぶしを選んでから描く図形は `newMark` の `filled` で同じ決まり。
- 前に保存した図形（枠線と塗りつぶしの色がちがうもの）は変えない。塗りつぶしを選び直すと合う。テスト：`e2e-photomark.mjs`。

## 何も入れていない様邸は残さない・一覧に出さない（2026-12-04。ユーザーの指示「何も入力していない場合は、保存しない」）

- 一覧に「（お客様名なし）」の行が残っていた。原因：`App.tsx` の `isEmpty` が「担当が空」も条件にしていたが、新規作成のときに担当（登録した担当 `applicationStaff`・
  最後に選んだ担当 `defaultStaff`）が自動で入るので、作ってすぐ戻っても「入力した」と見て消さなかった。
- `blankJob.ts` の `isBlankJob`（担当は数えない）：様邸を離れるとき `removeIfEmpty` で消す（特定福祉用具のタブを開いた様邸・特定福祉用具の方にお客様名のある様邸は今までどおり消さない）。
- 消す機会がなく残った空の様邸（新規作成のまま画面を閉じた・特定福祉用具のタブを開いただけ）は、`EstimateList.tsx` の `useEstimates` で一覧・件数から外す
  （特定福祉用具の案件にお客様名・商品のある様邸は出す）。保存した中身からは消していない（ほかの端末で作りかけの様邸を消さないため）。
- テスト：`blankJob.test.ts`・`e2e-blank.mjs`。

## 写真の空いた枠：「🖼️ 写真をここに ドラッグ＆ドロップ」の札（2026-12-04。ユーザーの指示「写真をドラッグ&ドロップできることがわかるようにする」）

- 前は小さな字の「📷 ドロップ・Ctrl+V」だけで気づきにくかった。`PhotoBoard.tsx` の空いた枠は「＋ 改修前」の下に水色の札（`data-drop-hint`。
  「🖼️ 写真をここに」「ドラッグ＆ドロップ」）と、小さな字の「押して選ぶ・Ctrl+V でも」。スマホの幅（sm 未満）は今までどおり「＋ 改修前」だけ。
- 上の「📷 写真を選ぶ」の下の言葉は「ここにドラッグ＆ドロップ」（`DropArea` の `hint`。前は「ここにドロップ・Ctrl+V」。長くすると「＋ 2枚目以降を追加」が次の段に落ちる）。
- 平面図の枠（`ShinseiPreview.tsx` の PlanSlotView「ドロップ・Ctrl+V」）・介護保険証の枠（`CardReader.tsx`）は変えていない。テスト：`e2e-drop.mjs`。

## 1つの枠に3枚から：1枚目を左に大きく・ほかを右に縦（2026-12-04。ユーザーの指示「3枚目以降貼り付けた場合は、1枚は左、2枚目3枚目は、右に縦2列」）

- `photoTile.ts` の `bestTiling`：3枚・4枚は、枠や写真の形で変えず `mainWith(a0, column(rest), 'right')`（メインを左、ほかを右に上から順に）。
  前は 2026-11-10 の「縦1枚と横に2枚並べる（臨機応変）」で、横の写真はメインの下に横に並べることがあった。2枚は今までどおり（縦を先に、横の方がずっと大きいときだけ横）。
- 前に並べた写真はそのまま（並べた絵を1枚の写真として持つ）。もう1枚足す・並べ直すと新しい並べ方になる。テスト：`photoTile.test.ts`・`e2e-photoadd.mjs`。

## スマホでログインすると英語の白い画面で止まった（2026-12-04 ユーザーの報告「携帯でみたらこうなった。」）

- 画面：`jyutyu-fc9f9.firebaseapp.com` の白いページに「Unable to save initial state. This may happen if browser sessionStorage is inaccessible.」。
- 原因：`cloud/firestore.ts` の `googleLogin` が、ログインの小さな画面（`signInWithPopup`）が止められたとき `signInWithRedirect` に切りかえていた。
  アプリは github.io、ログインの置き場（authDomain）は firebaseapp.com と別のサイトなので、iPhone（Safari・LINE などアプリの中の画面）では戻ってこられない。
- 直し：切りかえをやめた（`signInWithPopup` だけ）。止められたら `CloudSection.tsx` の `AccountGate` が、消えない赤い知らせ（`data-login-hint`）で
  「Safari か Chrome で開く」「ポップアップブロックを切る」を出す。テスト：`e2e-login.mjs`（にせの Firebase の `__fakePopupBlocked`）。
- 本物のスマホでの動きは作業環境から確かめられない。もう一度 `signInWithRedirect` を足さないこと。
- （株）イヤーズ デモアプリ（2026-12-04 ユーザーの指示「イヤーズ版もなおして公開」）：`cloudEnabled()` はデモでは false（社外に渡す見本を社内のクラウドとつながない。
  設定の「☁ スマホ・パソコンの同期」・同期のボタン・ログインを出さない）。前は同期の欄の「見積書」の字で `e2e-years` の設定の確かめが落ちていた。
  公開はリポジトリ akamar08taiyo-bot/years-demo の main（`dist-years/index.html`・`version.json` を置く。`status.json`＝期限と止めるスイッチは書きかえない）。

## スマホが同期されない：前の版の合言葉の端末（2026-12-04 ユーザーの報告「携帯で見たときに同期されていません」）

- 12-02〜03 に公開した版（jutaku-test）は、各自が合言葉を決めて同期を始め、鍵（合言葉から作った鍵）をクラウドに置かなかった。その版で始めたパソコンは
  あとの版でも設定（`CloudConfig`）が残っているので合言葉なしの道（`readKey`・`ensureKey`）を通らず、クラウドにアカウントの鍵ができない。
  スマホなど新しい端末は「鍵がない・合言葉の確かめ（meta/check）がある」→ 合言葉を待って（`needPass`）止まっていた（上の段は「☁ タブレットと同期する」のまま）。
- 直し（`useCloud.ts` の `run`）：`CloudConfig.acct`（鍵がアカウントの鍵）がない端末は、アカウントの鍵にのりかえる。クラウドに鍵があればすぐその鍵に、
  なければいまの鍵で一度そろえてから（`engine.synced()`）新しい鍵を `ensureKey` で置き、のりかえる（`rekeyTo`：そろえた覚えを消し `rekey: true`）。
  `rekey` のあいだのエンジンは、開けない（前の鍵の）クラウドの様邸をこの端末の中身で上書きし、写真はクラウドにあっても先に送り直す。送り終えたら `rekey` を消す。
  合言葉を待っている端末は、画面に戻ったとき・1分ごとに確かめ直す。開けない写真は飛ばして、あとで取り直す。
- テスト：`cloud.test.ts`（鍵ののりかえ）・`e2e-cloud.mjs`（前の版のパソコン → スマホ）。
- ほかに「同期されない」ときに見ること：パソコンとスマホが同じ Google アカウントか（置き場所はアカウントごと）・パソコンが本番（`jutaku-mitsumori/`。同期は保留のまま）を開いていないか
  （ポータルのタイルは `trialUrl`＝`jutaku-test/` を開く）。
- 追記（同じ日、ユーザーの「同じアカウントとログインしましたが、同期されていません。暗号もいらないはずなのに、暗号がでます」）：合言葉はもう聞かない。
  クラウドに鍵がなければ、前の合言葉の確かめ（meta/check）があっても新しい鍵を作る（`needPass` は立たない）。前の版の端末は次に開いたとき、その鍵に
  すぐのりかえて（`rekeyTo`）自分のデータを送り直す。前の鍵のまま、どの端末にもないクラウドのデータは読めなくなる（その端末を開けば送り直される）。

## 見積書に直接入力の仕切り：右の外の行ごとの「仕切単価」と、左の「仕切り（税込）」の合計（2026-12-10）

ユーザーの指示の流れ（同じ日）：①「この見積もりの中にも仕切り入力をできるようにしてください」→ 行ごとの列を作った（0844cc7）→
②「仕切りとは、合計金額、税込み仕切りのことです。〈〉で税抜の金額も表示する」（列を赤で囲み、見積書の左へ矢印）→ 列を外して左に合計の欄（08e8789）→
③「やっぱり前の仕切りの形で、大丈夫です。一応表示されるようにしてください。…自分で見積もりを作って、作る場合に関しては仕切り金額が表示されるようにしててください。
仕切り金額も手入力で、変更できるようにしててください。他から引っ張ってきた見積もりを添付した場合にはもうその部分は表示しなくて大丈夫です。合計金額だけ手入力できるようにしててください」→ いまの形。

**行ごとの「仕切単価」（自分で作った見積書だけ）**
- 見積書の紙の右の外に、画面だけの列（`print/EstimateForms.tsx` の `CostCols`・`CostHead`・`CostCells`。`SheetOpts.cost` のときだけ描く＝印刷・Excel には出ない）。
  紙の右の余白（`costGap`）のあとに幅 18mm。列を出すときだけ画面の紙の幅が `SHEET_COST_OUT`（20.5mm）広い（`EstimateSheet.tsx` の `pageWidth`）。薄い黄色・茶色の字（`sasaoka.css` の `.sheet-cost`）。
- 出すかどうか：`jobCost.ts` の `importedEstimate`（`Job.imported` に明細を入れた見積書の取り込み＝kind 'estimate'・rows がある、のうち最後のものに `costs` がない）なら出さない。
  取り込んだ見積書には商品ごとの仕切がないため。工事見積書の「白紙に戻す」（`sheetEdit.ts` の `blankEstimate`）はその目印を外す＝このあと自分で作る見積書には出る。
- **工務店の見積書のいちばん右の「元請様入り」の列**（2026-12-10。ユーザーの指示「Excel のシートの一番右に、仕入れ価格が現状記載されている…工務店側がうちに対しての仕切りは
  いくらですっていうふうに分かるようにしているもの…その利用者の仕入れ価格になると思いますので、その場合は転記するようにしてください」「北九州市と苅田町、行橋市、みやこ町に関しては…
  工務店からもらった見積もりの一番右に仕入れ価格も書いてあります」。最初の文には築上町も。大分市は「どのような形になっているのか分からないので手入力」）：
  `importDocs.ts` の `costColumn`（見出しの行と2段目で、備考の列＝苅田町などの並びは12・広域連合用は16 より右の見出しのある列のうち「元請」「仕入」「仕切」の字の列、なければいちばん右）・
  `withLineCosts`（行ごとの金額として読む。小計の行の値が列の合計と合わず、単価×数量の合計と合うときは単価の列。部材は 仕切価格×数量（切って使う部材は本数）がその金額になる仕切価格、施工費は金額のまま。
  見積書の金額が変わるなら入れない）。合計の行の値は `ReadDoc.cost` → `applyImport`・`replaceEstimate` で `withJobCost`（売上見込みの仕入・売上伝票の仕切り金額・左の仕切り（税込））。
  行に入れたら `ReadDoc.costs`・`ImportedDoc.costs` → 行ごとの仕切単価の欄を出す（入れた値が見える）。列のない見積書で上書きしたときは、左の仕切りは今のまま（手で入れた値を消さない）。
  取り込む前の窓（見積書のタブ）に「仕入れ（いちばん右の列）　税込 ○円」、一覧の取り込みの窓に「合計 ○円　仕入れ ○円」。実物の見積書は見ていない（テストは架空の見本。列の名前・位置がちがえば直す）。
  テスト：`importDocs.test.ts`（行ごと・単価の列・列なし・広域連合用・上書きと合算）・`e2e-import-cost.mjs`。
- 値は `estimateForms.ts` の `FormLine.cost`（部材＝`shikiriPrice`、施工費のまとまり＝手間の行の仕切の合計 `rowAmount`）。欄のキーは `line:<rowId>:cost`。
- 書くのは `sheetEdit.ts` の `setLineCost`（読むのは `lineCost`）：部材は `Row.price`（仕切り計算表・仕切価格の窓と同じ所。定価・見積の単価は変えない）。
  施工費は手間が1行なら `price = 値 ÷ 数量`、2行以上なら先頭の行で差を持つ（2行目からの合計より少ない値は知らせて入れない）。数字でない字は知らせて入れない（`SheetResult.warn` → toast）。
- 部材の仕切が空（0）の欄は濃い黄色で「空欄」（`.missing`）。白紙・memo の行・新しい行は書けない。
- 入れた仕切は仕切り計算表・御請求書・発注書・販売受注簿（`hacchuImport` の `cost`）にそのまま出る。

**左の「仕切り（税込）」と〈税抜〉（どちらの見積書にも）**
- 見積書の左のボタン（`.sheet-side`）の「📖 矢崎化工」の下（`components/JobCostBox.tsx`。広い画面だけ。狭い画面は売上見込みで入れる）。
  この様邸の仕切りの合計（税込＝工務店に払う額）を手で入れ、下に〈税抜 ○円〉（`costWithoutTax`＝税込÷(1＋税率) を四捨五入。売上見込みと同じ丸め）。打っているあいだも〈税抜〉を出す。
- 入れる所は下の節と同じ（`withJobCost`＝売上見込みの仕入（税込）・売上伝票の仕切り金額）。行ごとの仕切単価から自動では入れない（「ここは自動で入れない」2026-11-12 のまま）。
  欄から離れる・Enter で入れる。空にすると消える。見積書の欄と同じく Ctrl+Z／Ctrl+Y で戻せる（`EstimateSheet.tsx` の `change` を通す）。

- テスト：`sheetEdit.test.ts`（仕切単価・白紙に戻すで目印を外す）・`jobCost.test.ts`（〈税抜〉・`importedEstimate`）・`e2e-cost.mjs`（自分で作った見積書の列：紙の外・入力・Delete と Ctrl+Z・印刷に出ない・広域連合・仕切り計算表）・
  `e2e-estimate-import.mjs`（取り込んだ見積書は列なし・左の欄はある・白紙に戻すと列が出る）・`e2e-import-cost.mjs`（元請様入りのある見積書は列あり・値が入る）・`e2e-sales.mjs`（左の欄の位置・3か所が同じ金額・〈税抜〉・Ctrl+Z）。

## 売上見込みの「仕入（税込）」＝売上伝票の「仕切り金額」（2026-12-10。ユーザーの指示「1枚目で仕切りを入力したら、販売受注簿にも連動されるようにする」）

- 1枚目＝売上見込みの住宅改修の行の 仕入（税込）（`Job.salesCost`）、販売受注簿＝ユーザーは売上伝票発行依頼書の窓（`estimate/UriageDialog.tsx`）の「仕切り金額」（`Job.uriage.cost`）をこう呼んでいた。
- `jobCost.ts`：`withJobCost` が2つを同じ値に書く（空・0 なら両方消す。`uriage` のほかの項目は残す）。読むのは `salesCostOf`（売上見込み）・`uriageCostOf`（売上伝票の窓・`uriage.ts` の明細の cost）で、片方しかない前のデータは、もう片方の値を出す。
- 工事見積書の左の「仕切り（税込）」（上の節）も同じ所。見積書の行の金額や仕切り計算表から自動では入れない（「ここは自動で入れない」2026-11-12 のまま。手で入れた値だけ）。
- テスト：`jobCost.test.ts`・`e2e-sales.mjs`（売上見込みで入れる → 売上伝票の窓・工事見積書の左に出る → 窓で直す → 左の欄で直す → 売上見込みに出る）。
