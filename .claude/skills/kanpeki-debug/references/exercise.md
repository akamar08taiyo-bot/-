# 動かして確かめる手引き

読むだけで見つかる不具合は一部で、残りは「使う人と同じように動かす」ことでしか見つからない。ここは台帳 B（機能）・C（データの出入り）・D（環境）を決着させるための手順集。対象の種類の節だけ読めばよい。

目次: [当て方の表](#当て方の表どの対象でも) / [Web の画面](#web-の画面) / [スクリプト・コマンド](#スクリプトコマンド) / [Excel・CSV・PDF](#excelcsvpdf-を作るもの) / [動画・音声・画像](#動画音声画像を作るもの) / [再現スクリプトの残し方](#再現スクリプトの残し方)

## 当て方の表（どの対象でも）

1つの機能につき「ふつう」を1回通して終わりにしない。次の4方向から当てる。全部を全機能に機械的に当てるのではなく、その機能で意味のあるものを選ぶ（数値欄に数値の端、日付欄に日付の端）。選ばなかった方向は、理由があるものだけにする。

| 方向 | 当てるもの |
|---|---|
| 値 | 空、空白だけ、0、1、負、小数、とても大きい数、上限ちょうどとその1つ上、全角数字「１２００」、桁区切り「1,200」、長い文（200字）、絵文字、`<b>太字</b>` や `"` `'` `,` 改行を含む文字、前後に空白、同じ値の重複 |
| 日付 | 今日、月末（1/31・2/28・2/29）、年末年始、過去・未来の遠い日、開始と終了が同じ日・逆順、日本時間の 0:00〜8:59 |
| 順序 | 連打（保存を2回）、途中でやめる、戻る、再読み込み、入力途中で別の画面へ、消したものをもう一度消す、空のまま確定、2回目の実行、順番を入れ替える |
| 状態 | 初めて（データ0件）、1件だけ、大量（100件以上）、壊れた保存データ、古い形式のデータ、絞り込み・並べ替えをした状態で操作 |

確かめるのは「落ちないこと」だけではない。**結果が正しいか**（保存した値が読み直しても同じか、合計が手計算と合うか、消したのが選んだ1件だけか）まで見る。

## Web の画面

### 起動のしかた

開発サーバーだけで確かめない。利用者が触るのは本番ビルドなので、少なくとも1回は本番ビルドを開く。

```
# 本番ビルドを作って配る（公開先がサブパスなら同じ名前で再現する）
npx vite build --base=/リポジトリ名/          # ビルドのコマンドは対象の設定・CI の定義に合わせる
node <SKILL>/scripts/serve.cjs dist --base /リポジトリ名/ > "$W/serve.log" 2>&1 &
head -1 "$W/serve.log"                          # URL が出る。止めるときは同じログの PID を kill
# ビルドの無い素の HTML なら:  node <SKILL>/scripts/serve.cjs <フォルダ>
```

公開先の条件（サブパスかどうか、ビルドの引数）は CI の設定（`.github/workflows/*.yml` など）と README から読む。確かめ終わったら、対象のふだんの設定でビルドし直しておく。

### 入口の点検と部品の洗い出し

```
node <SKILL>/scripts/browser-check.cjs --url <URL> [--url <別ページ>] --crawl 20 --work "$W"
node <SKILL>/scripts/browser-check.cjs --url <URL> --at "2026-01-31T08:30:00+09:00" --name asa --work "$W"   # 日本時間の朝・月末で
```

出てくる「要確認」は所見の候補、ボタン・入力欄の一覧は台帳 B の材料になる。**撮られた画像は必ず自分で開いて見る**（重なり・切れ・読めない色・空っぽのグラフは、機械の点検では分からない）。タブやメニューで切り替わる画面はリンクをたどれないので、下の方法で1つずつ開く。

### 機能を操作する

Playwright が使えるなら、機能ごとに短いスクリプトを書いて `$W/repro/` に置く。手で1回やって終わりにせずスクリプトにする理由は、手順6で全部をもう一度走らせるため。

```js
// $W/repro/b03-delete-filtered.cjs  —  node で実行。終了コード 0 = 期待どおり
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'Asia/Tokyo', locale: 'ja-JP' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', (d) => d.accept());                     // confirm() を使う画面で止まらないように
  // await page.clock.install({ time: new Date('2026-01-31T08:30:00+09:00') });   // 時刻を固定したいとき（goto の前）
  await page.goto(process.argv[2]);
  await page.getByRole('button', { name: 'サンプルデータを入れる' }).click();
  await page.getByPlaceholder('検索').fill('山田');
  await page.getByRole('row', { name: /山田/ }).getByRole('button', { name: '削除' }).click();
  await page.getByPlaceholder('検索').fill('');
  const names = await page.getByRole('row').allInnerTexts();
  const ok = !names.some((t) => t.includes('山田')) && names.some((t) => t.includes('佐藤')) && errors.length === 0;
  console.log(ok ? 'OK' : 'NG', { rows: names.length, errors });
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
```

- 部品は、利用者に見える文字（ボタンの名前・ラベル・プレースホルダー）で指定する。クラス名で指定すると、見た目を直しただけで再現スクリプトが動かなくなる。
- 画面ごとに確かめること: 表示 → 追加 → 一覧に出る → **再読み込みしても残る** → 直す → 消す → 0件に戻ったときの表示。絞り込み・並べ替えがあれば、その状態で「直す・消す」が正しい1件に効くか。
- 保存データを壊して開く: `page.addInitScript(() => localStorage.setItem('<キー>', '{壊れた'))` を `goto` の前に入れる（`browser-check.cjs --storage-file` でもよい）。古い形式は、項目を1つ欠かせた JSON で試す。キーの名前はコードの `localStorage` を検索して拾う。
- スマホ幅は `viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true`。入力欄をタップして打てるか、表が横にはみ出さないか、固定のボタンが内容を隠さないか。
- 数値欄は「1文字ずつ打つ」「全部消す」「消してから別の値を打つ」を試す（`fill` は一括で入るので、途中の丸めを見るには `pressSequentially` を使う）。
- 日本語入力: `page.keyboard.insertText('やまだ')` は確定済みの文字を入れるだけ。変換確定の Enter で送信されてしまう不具合は、コードの `keydown` 処理に `isComposing` の判定があるかを読んで確かめる。
- Playwright が使えない環境では、手元にある他のブラウザ操作手段で同じ順に確かめる。どれも無ければ、その行は `unk` にして、利用者に見てもらう手順を具体的に書く。

### 利用者のデータを守る

公開中の URL を利用者のふだんのブラウザで操作しない（そこに本物のデータがある）。Playwright の使い捨ての状態か、手元で配ったコピーで試す。

## スクリプト・コマンド

1. **対象を `$W/run/` に写してから動かす。** 出力や上書きで元を汚さない。入力の見本が無ければ、README やコードから形を読み取って小さく作る。
2. README の手順どおりに1回通す。次に引数を変えて: 引数なし、`--help`、存在しないファイル、空のファイル、1行だけのファイル、空白と日本語を含むパス（`"$W/run/テスト フォルダ/入力 1.csv"`）。
3. 出力を必ず開いて中身を見る（次の節）。「エラーが出なかった」は正しく動いた証拠にならない。
4. 終了コードを見る: `コマンド; echo "exit=$?"`。失敗させたとき（入力不正・出力先に書けない）に 0 以外になるか、何が悪いか読めるメッセージが出るか、中途半端な出力が残らないか。
5. 2回続けて実行する。途中で止めて（`timeout 2 コマンド`）もう一度実行する。結果が壊れず、二重にもならないこと。
6. 利用者の環境の違いを確かめる。Windows でも使うなら、パスの連結・文字コード・改行・外部コマンドの呼び方をコードで読む（`references/lenses-scripts.md`）。手元で Windows を再現できなければ、読んで確かめた内容を根拠に書き、実機での確認を `unk` として頼む。
7. 外部の有料 API・送信・公開を伴う処理は実行しない。呼ぶ直前までの組み立て（引数・本文・件数）を出力させて読み、「実行はしていない」と報告に書く。試験用の切り替え（dry-run）があれば使う。

## Excel・CSV・PDF を作るもの

出力ファイルを**実際に開いて**検品する。作った側のコードが「書いたつもり」でも、開くと違うことがある。

```
# CSV: 文字コードと中身を生で見る
head -c 3 out.csv | xxd                       # ef bb bf なら BOM つき UTF-8
python3 -c "import csv,sys; [print(r) for r in csv.reader(open(sys.argv[1], encoding='utf-8-sig', newline=''))]" out.csv

# Excel: 値・数式・書式を読む（数式セルは Excel で開くまで値が入っていないことがある）
python3 - <<'EOF'
import openpyxl
wb = openpyxl.load_workbook('out.xlsx')            # 数式そのもの
wv = openpyxl.load_workbook('out.xlsx', data_only=True)   # 保存されている計算結果（無ければ None）
for ws in wb:
    print(ws.title, ws.dimensions, 'print_area=', ws.print_area)
    for row in ws.iter_rows():
        for c in row:
            if c.value is not None:
                print(c.coordinate, repr(c.value), '=>', repr(wv[ws.title][c.coordinate].value), c.number_format)
EOF

# 数式を本当に計算させて確かめる（LibreOffice があれば）
soffice --headless --convert-to pdf --outdir "$W/out" out.xlsx     # PDF にして見た目も確認
soffice --headless --convert-to xlsx:"Calc MS Excel 2007 XML" --outdir "$W/recalc" out.xlsx   # 再計算した値を data_only で読む
```

- 金額・合計は、入力から自分で計算した値と突き合わせる（端数の扱いが仕様どおりか）。
- 印刷するものは PDF にして、はみ出し・改ページ・日本語の文字化けを目で見る。
- 郵便番号・電話番号の先頭の 0、長い番号、日付が、開いたときに別の形に変わらないか。

## 動画・音声・画像を作るもの

完成物を実測する。「書き出しが終わった」は「正しくできた」ではない。

```
ffprobe -v error -show_entries format=duration,size:stream=codec_name,codec_type,width,height,r_frame_rate,pix_fmt,sample_rate,channels -of json out.mp4
ffmpeg -v error -i out.mp4 -f null - ; echo "exit=$?"                       # 壊れたコマ・読めない箇所があればここに出る
ffmpeg -v error -i out.mp4 -vf "fps=1,scale=480:-1" "$W/frames/f_%03d.jpg"   # 1秒ごとにコマを抜いて目で見る
ffmpeg -i out.mp4 -vf blackdetect=d=0.3:pix_th=0.10 -af silencedetect=n=-50dB:d=1 -f null - 2>&1 | grep -E "black_|silence_"
```

- 尺・解像度・fps・音声トラックの有無が、絵コンテや設定の数字と合うか。音声の長さと映像の長さの差。
- 抜いたコマを開いて見る: 字幕のはみ出し・豆腐（□）・「画像待ち」の仮絵の残り・最初と最後のコマ。
- 長い処理は、短い見本（数秒・数カット）で一周させてから全体を回す。途中で止めて再開できるかも短い見本で試す。
- 有料の生成（音声合成・画像生成）は、キャッシュ済みの素材か無料の代替で流れだけ確かめ、実行していない部分を報告に書く。

## 再現スクリプトの残し方

- 置き場所は `$W/repro/`、名前は所見番号で始める（`s03-…`）。終了コード 0 = 期待どおり、1 = 不具合が出ている、にそろえる。
- 直す前に走らせて 1 になること、直した後に 0 になることを両方見る。直す前に 0 だったら、その再現スクリプトは不具合を捉えていない。
- 手順6では `for f in "$W"/repro/*; do …; done` で全部を走らせ直す。1つでも 1 が出たら終わっていない。
- 直す前の版は `$W/orig/`（手順1で自動で写される）。画面なら `serve.cjs "$W/orig"` で別に配り、その URL を渡して走らせる。依存パッケージが要る対象は `ln -s <対象>/node_modules "$W/orig/node_modules"` のようにつないでから。
- URL・ポート・作業フォルダの場所をスクリプトに書き込まない（引数か環境変数で渡す）。サーバーは止まれば次は別の URL になり、途中から再開したときに古い URL を叩き続けてしまう。
