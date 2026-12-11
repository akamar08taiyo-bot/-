# 営業売上管理（太陽ポータルのアプリ）

販売売上管理・レンタル売上管理・営業報告管理の3つの画面のダッシュボード。
データは入っていない。会社の資料（Excel・CSV）を画面の「📥 資料の取り込み」から取り込むと、数字が出る。

- 公開する場所：太陽ポータルの `eigyo-uriage/`（`index.html` と `version.json`）。タイルは「営業売上管理」。
- ログイン：受注残・進捗管理と同じ Google ログイン（Firebase `jyutyu-fc9f9`）。Firestore の `members/<メールアドレス>`（`appId`・`branchId` がある人）だけが開ける。
  登録のない人は画面から利用を申請（`accessRequests/<メールアドレス>`）。承認は受注残・進捗管理の「利用者の管理」で行う。
- 取り込んだ資料はその端末の中（IndexedDB `taiyo_eigyo_uriage`）だけに置く。サーバーには送らない。ほかの端末・ほかの人には届かない。

## 取り込める資料

| 資料 | 形 | 残し方 |
|---|---|---|
| 売上状況報告書（売上推移・ランキング・TMP販売 のシートがあるブック） | .xlsx | 月ごと（12か月分まで） |
| 営業所・担当別売上実績（ファイル名の「○月○日時点」を締め日に使う） | .xlsx | 最新の1つ |
| 販売区分・商品分類別 販売売上 | .xlsm / .xlsx | 月ごと（12か月分まで） |
| 特価（レンタル）ベッド契約台数 | .xlsx | 最新の1つ |
| 売上照会検索結果（販売の明細） | .csv（Shift_JIS も可） | 最新の1つ |

どの資料かは、中身（シート名・見出し）で見分ける。足りない資料の画面は「データ待ち」と出る（止まらない）。

まとめて取り込める：画面のどこにでもファイルやフォルダをドラッグ＆ドロップする（取り込み画面が閉じていても開く）か、「ファイルを選ぶ」「フォルダを選ぶ」で選ぶ。
フォルダの中の下のフォルダも見る。Excel・CSV でないファイル・Excel の一時ファイル（`~$` で始まる）・見分けられない資料は飛ばす。
同じ資料が2つ以上あるときは新しいほう（締め日・月の新しいほう）を使う。

まだ読み取れない資料（そこを使う欄は「データ待ち」）：営業本部の週報（PDF）、要介護度別商品構成表（区分ごとの内訳・借受の割合）、介護保険の顧客数、契約単価、介護度別、居宅別の売上推移、入院・請求停止、特価ベッドの担当別・注文照会、営業報告の目標と月報。

## ファイル

- `app-main.html`：画面の本体（見た目と集計）。`<script>` の中の本体は、`window.__D(名前)` でデータを受け取る。
- `empty.js`：資料がないときの空のデータの形（`window.__D`・`window.__SKEL`）。
- `importer.js`〜`importer6.js`：資料の読み取り（`TaiyoImport.readFile`）と、画面のデータへの組み立て（`TaiyoImport.build`）。
- `boot.js`：起動（ログイン → 端末の資料を読む → 本体を動かす）と、取り込みの画面。
- `build_app.py`：1つの `index.html` に組み立てる。`python3 build_app.py dist/index.html`（`dist/version.json` も書く）。
  試験用は `python3 build_app.py dist/test.html test`（ログインを飛ばす。本番の Firebase につながない）。

## 試験

Playwright（`PLAYWRIGHT` に index.mjs のパス）。localhost 以外の通信は止める。

```
python3 build_app.py dist/index.html && python3 build_app.py dist/test.html test
# 取り込み：架空の資料のフォルダを TEST_FILES に。Excel の部品（xlsx.full.min.js 0.18.5）の場所を XLSX_JS に
TEST_FILES=/path/to/testfiles XLSX_JS=/path/to/xlsx.full.min.js node test/e2e_import.mjs 1366 900 pc
# ログイン：本番の Firebase の代わりに test/fakefb のまねの部品を返す
node test/e2e_login.mjs 390 844 sp
# ドラッグ＆ドロップ・フォルダごとの取り込み（TEST_FILES・XLSX_JS は上と同じ）
node test/e2e_drop.mjs
```

試験の資料はリポジトリに入れない（会社の資料・お客様の名前を入れない）。
