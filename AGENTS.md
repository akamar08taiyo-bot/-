# AGENTS.md — 申請書・見積書作成（住宅改修・特定福祉用具）

Codex など、このリポジトリで作業する AI 向けの案内。詳しいことは `.claude/skills/` の文書（下の「まず読むもの」）にある。
`.claude/` は Claude 用の置き場だが、中身はふつうの Markdown の説明書なので、そのまま読んでよい。

## このアプリ

- 太陽シルバーサービス㈱ 行橋営業所の業務アプリ「申請書・見積書作成」（社内ポータルのタイル）。
  介護保険の**住宅改修**（申請書・工事見積書・理由書・平面図・写真・笹岡工務店の請求書・部材の発注書）と、
  **特定福祉用具**（購入申請書・販売見積書・介援隊カタログ）を作る。
- 使う人は営業所の担当者（プログラマーではない）。パソコン・iPad・スマホで使い、スクリーンショットに丸を付けて「ここを〜に」と短く頼む。
- データは端末の中（IndexedDB・localStorage）。Google ログインでの同期（Firebase）もある（`src/sasaoka/cloud/`）。

## 場所（リポジトリ `akamar08taiyo-bot/-`。ブランチごとに別のアプリ）

| もの | ブランチ | フォルダ |
|---|---|---|
| 住宅改修（申請書・工事見積書・理由書・平面図・請求書・発注書） | `claude/jutaku-google-login` | `src/sasaoka/`・`test/sasaoka/` |
| 特定福祉用具（住宅改修の画面の「🛁 特定福祉用具申請書」のタブの中に iframe で出る） | `claude/care-insurance-auto-transfer-3z0c9n` | `src/tokutei/`・`test/tokutei/`・`public-tokutei/catalog/` |
| 公開先（GitHub Pages） | リポジトリ `akamar08taiyo-bot/taiyo-portal` の `master` | `jutaku-mitsumori/`・`jutaku-test/`・`sasaoka/`・`tokutei/` |

- **`main` ブランチは別のアプリ（健康管理）。main に向けたマージ・PR をしない。** PR を作るなら上の作業ブランチに向ける。
- スキルの文書に住宅改修のブランチが `claude/sasaoka-shikiri-app` と書いてある所があるが、今の最新は `claude/jutaku-google-login`
  （sasaoka-shikiri-app の直しは全部入っている）。
- 住宅改修と特定福祉用具は別のアプリ（コードもデータも共有しない）。受け渡しは住宅改修の `src/sasaoka/tokuteiLink.ts` と
  特定福祉用具の `src/tokutei/jutaku.ts`（localStorage・postMessage）。形を変えるときは両方を直す。
- 公開の URL：https://akamar08taiyo-bot.github.io/taiyo-portal/jutaku-mitsumori/ （tokutei/ も同じ形）

## まず読むもの

1. 住宅改修：`.claude/skills/taiyo-jutaku-mitsumori-app/SKILL.md` と `references/`（`codebase.md`＝コードの地図、`business-rules.md`＝業務の決まり、
   `build-test-publish.md`＝テスト・ビルド・公開、`insurer-numbers.md`）
2. 特定福祉用具：`.claude/skills/taiyo-tokutei-app/SKILL.md` と `references/`、`docs/tokutei/DESIGN.md`
3. 共通：`.claude/skills/taiyo-portal/SKILL.md`（ポータル・公開の流れ・ユーザーの好み）、`.claude/skills/taiyo-excel-export/SKILL.md`（Excel 保存の作りと確かめ方）
4. 総点検・デバッグをするとき：`.claude/skills/taiyo-app-debug/SKILL.md`（探し方・印刷と Excel の決まり・全保険者を調べる道具。2026-12-22）
5. `README.md`（「住宅改修 見積書・請求書」の節。機能の説明が新しい順に追記されている）

## 動かし方・テスト（Node 22）

```sh
npm install
# 住宅改修（ブランチ claude/jutaku-google-login）
npm run lint                 # 型チェック（tsc --noEmit）
npm run test:sasaoka         # 単体テスト（node --test "test/sasaoka/*.test.ts"。TypeScript をそのまま動かす）
npm run build:jutaku         # dist-jutaku/（index.html 1ファイル＋version.json）→ ポータルの jutaku-mitsumori/・jutaku-test/
npm run build:sasaoka        # dist-sasaoka/ → ポータルの sasaoka/（同じアプリ。最初に開くタブだけ違う）
# 特定福祉用具（ブランチ claude/care-insurance-auto-transfer-3z0c9n）
npm run lint
npm run test:tokutei         # node --test "test/tokutei/*.test.ts"（カタログの PDF public-tokutei/catalog/ を読む）
npm run build:tokutei        # dist-tokutei/（index.html・version.json・catalog/）→ ポータルの tokutei/
git checkout -- package-lock.json   # ビルドで書きかわることがある。依存を変えていなければ戻す
```

- ブラウザのテスト：`test/sasaoka/e2e-*.mjs`・`test/tokutei/e2e*.mjs`（Playwright。リポジトリの依存には入れていない。
  環境変数 `PLAYWRIGHT` に playwright の `index.mjs` の場所）。住宅改修はビルドしたものをポータルと同じ形（`<サイト>/jutaku-mitsumori/` など）に置いて
  `node .claude/skills/taiyo-jutaku-mitsumori-app/scripts/serve.mjs <サイト> node test/sasaoka/e2e-xxx.mjs http://localhost:5190 <出力フォルダ>`。
  特定福祉用具は `npm run build:tokutei && node test/tokutei/e2e.mjs <出力フォルダ>`（dist-tokutei を自分で配信する）。詳しくは build-test-publish.md。
- **ブラウザのテストは外のサイトにつながない**（Firebase は `test/sasaoka/fakeFirebase.mjs` のにせもの、文字の読み取りの部品は node_modules から返す）。
- 見た目を変えたら、1366px とスマホ（390×844）・iPad（1180×820・タッチ）のスクリーンショットを撮って確かめる。

## 公開（本番）の手順 — ユーザーが「公開して」と言ってから

1. 作業ブランチに commit・push。
2. ビルドして、`index.html` と `version.json` をポータルへ：住宅改修は `dist-jutaku/` → `jutaku-mitsumori/` と `jutaku-test/`、`dist-sasaoka/` → `sasaoka/`（必ず全部）。
   特定福祉用具は `dist-tokutei/` → `tokutei/`（catalog/ は変わったときだけ）。
3. ポータルの `index.html` の `APPS` の「申請書・見積書作成」の `usage`（使い方の文）を、変えた機能に合わせて直す。直したら `<script>` が壊れていないか：
   `node -e "const h=require('fs').readFileSync('index.html','utf8');for(const m of h.match(/<script>([\s\S]*?)<\/script>/g)||[])new Function(m.replace(/<\/?script>/g,''))"`
4. `git fetch origin master` で先の公開がないか見てから `master` に push。GitHub Actions の「pages build and deployment」が success になるのを確かめる。
5. ユーザーには「古い画面が出たら上の『⟳ 読み込み直す』を押してください」と伝える。

## 必ず守ること（ユーザーとの約束）

- **個人情報**：ユーザーのスクリーンショット・ファイルにあるお客様の名前・住所・被保険者番号・写真などは、コード・テスト・コミット・文書に書かない。学習・参考にもしない
  （ユーザーの指示「個人情報はダミーなので絶対に参考にしない。学習しない。サンプル用の数値となります。」）。テストは架空のデータだけ（見本 花子・シャワーチェア 見本A など）。
- **金額**：仕入・仕切・定価などの金額をリポジトリ・テスト・文書・報告に残さない（「リポジトリに仕入れや定価は残さない。仕入れ金額などは絶対に学習しない」）。
  価格表は形（見出し・件数）だけを読む。コミットの前に、足した行に金額らしい文字がないか見る：
  `git diff --cached -U0 | grep '^+[^+]' | LC_ALL=C.UTF-8 grep -E '[¥￥] ?[0-9]|[0-9],[0-9]{3}'`
- **申請書・理由書は役所の原本の形のまま**（2026-12-08 の指示）：「理由書や申請書などは、一番最初に渡した役所の申請書に、必ず沿って、その形や印刷時の大きさなどを崩さないようにしてください。
  勝手な改行であったりとか、文字の大きさの変更などは行わないようにする。絶対原本の形を一番に最優先した、形で印刷するようにする。」
  原本は `src/sasaoka/shinsei/*.xltx`（苅田町・行橋市・みやこ町・広域連合・福岡市・北九州市・久留米市・大分市・飯塚市・理由書）と `src/tokutei/shinsei/`。
- **本番に出すのはユーザーが「公開して」と言ってから。** ポータルの master への push が本番。
- コミットは日本語で「何を・なぜ・どう確かめたか」。件名に `fix:`・`feat:`・`test:`・`docs:`。ファイル名を挙げて add（`git add -A` を使わない）。人の履歴を書きかえない（force push しない）。
- 新しく書いたファイルに見えない文字（U+00A0・U+FFFE など）が入っていないか確かめる。

## ユーザーの好み（抜粋。全部は SKILL.md）

- 画面に説明文を入れない（説明は README とポータルの使い方の文へ）。お知らせも「保存しました」のように短く。
- ボタンの色は控えめ：保存＝薄い青、Excel＝薄い緑、印刷＝薄い水色、ほかは白（削除も白）。
- 消す操作は確かめてから。元に戻せる（Ctrl+Z）とよい。Excel と同じ操作感（Enter・Tab・F2・Ctrl+Z/C/V）。
- 帳票は「何を・いくつ・いくら」だけ。頼まれていない欄・説明の行を足さない。
- 依頼の例に書き間違いがあることもある → 意図を一般のルールにして作り、報告で「こう解釈した」と書く。データを消す・外に送る・本番に出すことは確かめる。
- 報告はやさしい日本語で ①できたこと ②使い方 ③確かめてほしいこと ④テストと公開。見た目を変えたらスクリーンショットを付ける。

## 落とし穴（よくあった失敗。詳しくは SKILL.md の「落とし穴」）

- 住宅改修はポータルの3つのフォルダ（jutaku-mitsumori・jutaku-test・sasaoka）を全部更新する。片方だけだと古い版が出る。
- 様邸（Job）に項目を足すときは `types.ts`（省略可 `?:`）・`storage.ts` の読み込み（`cleanJobs`）・複製（`copyJob`）の3か所。保存で知らない項目を捨てない（`keepNewer`）。
- 自動保存は打ち終わって 0.4 秒後。テストで直してすぐ読み直すと消える（1.2 秒ほど待つ）。
- 写真は端末の中（IndexedDB）。写真の位置は写真の欄・プレビュー・Excel の3つとも同じ計算（`photoPlacement`）。
- iPad・スマホの判定は `src/sasaoka/components/ui.tsx` の `useTouchUi()`。Playwright のタッチの文脈で要素のスクリーンショットを撮ると判定が変わるので、スクリーンショットは最後に。
- 特定福祉用具の画面は iframe の中。住宅改修はタブを替える前に `window.__taiyoTokuteiFlush` で保存を待つ。
- リポジトリを置く場所（パス）に日本語があると、特定福祉用具のカタログのテスト（pdf.js の文字の表 cMap）が読めずに落ちる。英数字だけの場所に置く。
