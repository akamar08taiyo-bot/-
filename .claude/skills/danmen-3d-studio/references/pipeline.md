# 台本から音まで：流れとファイルの形式

目次： §0 土台 ／ §1 事実と出典 ／ §2 台本 ／ §3 声 ／ §4 時刻表 ／ §5〜8 は別資料 ／ §9 音 ／ コマンド一覧

## §0 土台

### 入れるもの（動作を確かめた版）

```jsonc
// package.json（抜粋）。remotion 系はすべて同じ版にそろえる
"dependencies": {
  "remotion": "4.0.549", "@remotion/cli": "4.0.549", "@remotion/three": "4.0.549",
  "@remotion/fonts": "4.0.549", "@remotion/media": "4.0.549",
  "@react-three/fiber": "^9.8.2", "three": "^0.187.0", "@types/three": "^0.187.0",
  "react": "19.3.1", "react-dom": "19.3.1",
  "@expo-google-fonts/noto-sans-jp": "^0.4.4", "@expo-google-fonts/oswald": "^0.4.2"
},
"devDependencies": { "@remotion/eslint-config-flat": "4.0.549", "eslint": "10.15.0", "tsx": "^4", "typescript": "5.9.3" }
```

- フォントは npm の `@expo-google-fonts/*` から取り、`scripts/setup-assets.mjs` で `public/fonts/` にコピーする
  （外部サイトから落とさないので、通信が制限された環境でも動く）。`src/fonts.ts` の `fontsReady` を
  動画の最初に `delayRender` で待つ。待たないと、最初の数コマだけ別の書体で描かれる。
- Python 側は `pip install -r scripts/requirements.txt`（pyopenjtalk-plus、numpy、scipy）と ffmpeg。
- `tsconfig.json` は `"strict": true, "noUnusedLocals": true, "resolveJsonModule": true`。
  `npm run lint`（`eslint src && tsc`）を、まとまった変更のたびに通す。
- 同じリポジトリに別のアプリがあるときは、そちらの `tsconfig.json` の `exclude` に動画のフォルダを足す
  （相手のビルドに巻きこまれないように）。

### GPU のない環境（クラウドのコンテナなど）

`remotion.config.ts` で次を設定してある（`assets/engine/remotion.config.ts`）。

- `Config.setChromiumOpenGlRenderer("swangle")` ── ソフトウェア描画で WebGL を動かす。
- `Config.setBrowserExecutable("/opt/pw-browsers/chromium_headless_shell")` ── 入っているブラウザを使う
  （無ければ Remotion が自分で用意する）。
- `Config.setRspack(true)`、`Config.setVideoImageFormat("jpeg")`。

**この設定ファイルは CLI（`remotion render` など）でしか読まれない。** Node の API（`renderStill` など）を
自分のスクリプトから呼ぶときは、`browserExecutable` と `chromiumOptions: { gl: "swangle" }` を引数で渡す
（`scripts/stills.mjs` がその例）。

速さの目安：4 コア・GPU なしで、1080p が 1 コマ約 1 秒。縮尺 0.4〜0.5 の静止画は 1 コマ 1〜2 秒（3 枚同時）。

### フォルダの形

```
src/
  index.ts, Root.tsx          コンポジションの登録（動画ごとに <Composition>、サムネイルは <Still>）
  theme.ts, fonts.ts          色・書体
  lib/                        数学・カメラ・投影
  hud/                        画面部品（話数をまたいで使う）
  world/                      形・模様の部品（話数をまたいで使う）
  <話>/                       lines.json, voice.json, timeline.ts, direct.ts, Stage.tsx, Hud.tsx, 模型…
scripts/                      tts.py, make_audio.py, stills.mjs, export-timeline.ts …
public/fonts/, public/<話>/   フォント、声と音（リポジトリには入れない）
episodes/<話>/                台本（読み物）、出典、題名・説明欄、サムネイル
out/                          書き出し・確認用の画像（リポジトリには入れない）
```

## §1 事実と出典

- 動画に出す数字・固有名詞は、すべて `episodes/<話>/sources.md` に「番号・内容・出典・確かさ」を書いてから使う。
- 自分で計算した値（例：面積 × 高さ）は「自前の計算」として式を残し、画面にも「概算」と書く。
- 出典の言い方に幅があるとき（「約」「およそ」「推定」）は、台本も同じ強さの言い方にする。
- 一次情報のページを直接読めないとき（通信の制限など）は、検索の要約で確かめたことを明記し、利用者にも伝える。

## §2 台本（`src/<話>/lines.json`）

```jsonc
{
  "episode": "ep001",
  "read": { "1,218万": "千二百十八万", "越流堤": "えつりゅうてい" },   // 読み上げのときだけ置きかえる
  "chapters": [ { "n": 0, "depth": "", "name": "冒頭", "title": "" },
                { "n": 1, "depth": "0m", "name": "地上", "title": "なぜ、ここに造ったのか" } ],
  "lines": [
    { "id": "a03", "ch": 1, "shot": "c1_dish", "speaker": "narrator",
      "caps": ["しかも土地は、｜まわりより低い。", "国土交通省の言葉を借りれば、｜「水がたまりやすい、｜皿のような地形」です。"] }
  ]
}
```

- **1 行 = 声ファイル 1 つ。** `caps` の 1 要素 = 字幕 1 枚（全角 30 字くらいまで）。
- **`｜` は演出のきっかけ。** 画面には出ない。読点（、）の位置に置くと、声の息つぎと合って時刻が正確に取れる。
- `shot` が同じ行は、同じカットに入る。`ch` が変わる所が章の変わり目（章の札が入る）。
- `speaker` は `narrator` とキャラクター（例 `mole`）。声の高さ・速さを話者ごとに変える。
- 書き方のこつ：1 文を短く。数字の前後に読点を置くと、数字が出る瞬間に絵を合わせやすい。
  キャラクターのせりふは、説明の合間の「ひと息」に置く（視聴者の疑問を代わりに言う役）。

## §3 声（`scripts/tts.py`）

```
python3 scripts/tts.py src/<話>/lines.json      →  public/<話>/voice/<id>.wav と src/<話>/voice.json
```

- `voice.json` には、行ごとの `duration`、`segs`（`｜` で分けた区切りごとの開始・終了）、`caps`（字幕ごとの時刻）が入る。
- 区切りの時刻は、声の中の**無音（息つぎ）**を探して決める。数が合わないときは拍の数の比で割り振る
  （実行時の表示が `[pause]` なら実測、`[estimate…]` なら推定）。推定の行は、きっかけが少しずれうる。
- 声のエンジンは差し替え式（`ENGINES` に関数を 1 つ足す）。既定は、鍵も通信もいらない Open JTalk の声。
  ロボットらしさが残るので**仮の声**と考え、本番の声（外部の音声合成や本人の声）に替えるときは、
  同じファイル名で声を作り直して `voice.json` を作り直せば、時刻表から先はそのまま付いてくる。
- Open JTalk に同梱の声（HTS Voice "Mei"）は CC BY 3.0。公開する動画に使うなら説明欄にクレジットを書く。

## §4 時刻表（`src/<話>/timeline.ts`）

`lines.json` と `voice.json` から、すべての時刻を組み立てる（見本：`assets/engine/examples/timeline.ts`）。

- 行と行のあいだの「間」：同じカット内 0.65 秒、カットが変わるとき 1.0 秒、章の変わり目は章の札を見せる 2.65 秒。
  個別に変えたい行だけ `GAP` に書く（絵を見せる「ため」が欲しい所）。
- 出てくるもの：`LINES`（各行の開始・終了・区切り）、`SHOTS`（カットの開始・終了）、`CHAPTERS`、`TOTAL_FRAMES`、
  そして **`cue(id, seg)`** と **`shot(id)`**。演出はこの 2 つだけで時刻を取る。
- 章の開始時刻は、そのまま YouTube のチャプターになる（`scripts/export-timeline.ts` が一覧を表示する）。

## §5〜8

3D の舞台と演出は `scene-3d.md`、画面の図は `hud.md`、確認と書き出しは `qa-render.md`。

## §9 音（`scripts/make_audio.py`）

- BGM も効果音も numpy / scipy で**合成**する（サンプル音源を使わないので権利の心配がなく、何度作っても同じ音）。
- 入力は `timeline.json`（`scripts/export-timeline.ts` が書き出す：カット・きっかけ・効果音の一覧・コマごとの状態）。
- 効果音は「種類・時刻・強さ」の一覧（`sfx.ts`）で指定する。種類の例：`pop`（ラベル）、`draw`（線）、`hit`（数字）、
  `whoosh`（カメラ移動）、`boom`（大きな見せ場）、`riser`（盛り上げ）。時刻は `cue()` で取る。
- 水や風のような連続音は、演出の値（例：水の量）をコマごとに書き出しておき、その変化から音量を決める。
- 声の区間では BGM を下げる（ダッキング）。最後に ffmpeg の `loudnorm` で −14 LUFS にそろえる。
- 確認は数値で：全体の LUFS、ピーク、長さが動画と合っているか。**耳で聞いた確認ではない**ことを利用者に伝える。

## コマンド一覧

```
npm run voice       声を作る（lines.json → voice/*.wav, voice.json）
npm run timeline    時刻表を書き出す（timeline.json。章の開始時刻も表示）
npm run audio       BGM・効果音を作って声と混ぜる（mix.wav）
npm run sound       上の 3 つを続けて
npm run dev         Remotion Studio で見る（手元の PC 向け）
npm run lint        eslint + tsc
node scripts/stills.mjs out/x 10,12.5,20 0.4 5      確認用の一覧画像（COMP=<id> で動画を選ぶ）
npx remotion render src/index.ts <id> out/x.mp4 --frames=0-899 --crf=18
npx remotion still  src/index.ts <id> thumbnail.jpg --image-format=jpeg --jpeg-quality=92
```
