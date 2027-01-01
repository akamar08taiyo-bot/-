# 7・9. 見る、書き出す、検査する

すべて `soccer-shorts/`（または `studio/`）の中で動かす。長い書き出しは必ず裏で動かし、短いコマンドで様子を見る。

## 静止画で見る（2〜3周）

```bash
Q="s=0&preview=1&lod=.7" node tools/render.cjs brazil stills work/out/b1.jpg "0.1,0.6,1.2,…" 432 768 8     # 下書き画質。16枚で約8秒
Q="s=0" node tools/render.cjs brazil stills work/out/f1.jpg "0.1,12.7,50.7" 540 960 6                         # 本番画質。6枚で約60秒
```

1周目：各ショットの頭・中・終わり（直前0.05秒）を全部。題字と顔、名札と字幕の重なり、主役の大きさ、切れた手足を見る。
2周目：直した所と、動きの大きい所を0.1秒おき。
3周目：本番画質で、最初のコマ・顔の寄り・ぼかし・白い服の白飛び・ネット際。
2つまで同時に動かしてよい（4コア）。本番の書き出し中は、ほかの重い作業をしない。
英語も一緒に見るときは `Q="s=1&en=1"`。

## 表紙と写真の検査（省かない）

利用者に「ぼやけて汚い」「表紙がおかしい」と言われた所。本番に進む前に必ず通す。

```bash
node tools/photocheck.mjs brazil                                     # 引きのばしの倍率。TOO MUCH が1つでもあれば直す（終了コード1）
Q="s=1&en=1" node tools/render.cjs brazil stills work/out/cover.jpg "0,0.03,0.5" 1080 1920 3     # 表紙を原寸で
ffmpeg -v error -y -i work/out/cover.jpg -vf "scale=600:-1" work/out/cover_small.jpg              # 一覧に並ぶ大きさで
```

- 表紙（0秒のコマ）：題字が英語まで全部出ている／顔が切れていない・題字の裏に無い／切り抜きのふちに白や黄のゴミが無い／上下が空いていない／二重の人影が無い。
- 写真と映像の出る全カットを1080×1920で見る。引きのばし1.35倍を超えるものは100%で見る。
- 本物の映像は、最初と最後のコマを原寸で見る（テレビ局のロゴ・通行人や子どもの顔・場内の広告が大きく入っていないか）。

## 英語の抜けを調べる

```bash
node tools/render.cjs brazil english .3        # 20秒ほど。英語の無い文字と、その秒が出る。0件で合格（終了コード0）
```

英語を別の文字の下にまとめて出すとき（`word` を2つ並べた場面など）は、`data/en.json` に `""` で書いておくと、抜けに数えない。`hud.title` は全部の行をつなげた言葉で引くので、この書き方はいらない。

動画を書き出す前に、必ず `node tools/cues.mjs <場面>` を動かす。動画の長さは `data/<場面>.timeline.json` から読むので、古いままだと途中で切れるおそれがある。

## 下書き動画

```bash
Q="s=1&preview=1&lod=.7" PAR=4 node tools/render.cjs brazil video work/out/draft.mp4 432 768     # 68秒で約3分
for i in 0 1 2 3; do ffmpeg -v error -y -ss $((i*17)) -t 17 -i work/out/draft.mp4 -vf "fps=2,scale=200:-1,tile=12x3:padding=3" -frames:v 1 -q:v 3 work/out/dz$i.jpg & done; wait
```

0.5秒おきの一覧4枚で、流れ・テンポ・字幕の長さを確かめる。本番に進むのは、ここで直す所が無くなってから。

## 本番

```bash
setsid nohup env Q="en=1" PAR=4 CHUNK=60 CRF=17 PRESET=medium RESUME=1 node tools/render.cjs brazil video work/out/full.mp4 > work/out/full.log 2>&1 < /dev/null &
tail -2 work/out/full.log          # part 12/34 …
```

- 1080×1920で、1分の動画に約10〜15分。`Q="en=1"` を付け忘れない（付けないと英語が消える）。
- **続きから**：止まっても、同じコマンドをもう一度打てば、できた区間（2秒ごと）は飛ばす。
- 動いている間は `tools/render.cjs` と `tools/serve.cjs` を書き換えない（場面のファイルは変えてよい。最初にまとめてあるため）。**使っている写真（`work/photo/set`）も差し替えない**。途中で絵が変わるか、読み込みに失敗して止まる。直した写真は `work/photo/test` に作り、終わってから移す。
- 何本も続けて書き出すときは、順番に動かす1つのスクリプトにして裏で動かす。同時に2本動かすと、どちらも倍以上かかる。音の合成とスマホ用の書き出しも、できれば終わってからにする。
- 一部だけ直したとき：長さが同じなら `Q="en=1" python3 tools/patch.py brazil 前.mp4 新.mp4 6-10,32-34`（2秒の倍数）。直した所だけ書き出してつなぎ替える。継ぎ目の前後3コマを並べて見る。
- 2秒ごとの区切りがない動画（表紙を足した本編）は `tools/splice.py 前.mp4 新しい区間.mp4 始まりのコマ番号 新しい音.wav 出力.mp4`。区切りの画の間だけ書き出し直し、ほかはそのまま写す。区間は `node tools/render.cjs <場面> video 区間.mp4 1920 1080 98 103` で描く。元の `.v.mp4` は公開が終わるまで消さない（小さな直しが来ることがある）。
- 本編は、画面の上側だけの帯を1秒ごとに並べて一度見る（`fps=1,scale=240:-1,crop=240:40:0:0,tile=10x20`）。章の題名と「◯◯の目線」、名札、数字が重なっていないかがひと目でわかる。目線の表示が出ているあいだは、章の題名が自動で引っこむ（`hud.pv`）。
- Googleドライブの連携は1ファイル約7MBまで。`tools/light.sh 動画.mp4 出力.mp4` で軽い版を作って入れ、「軽い版」と名前と報告に書く。元の画質の版は、本人がスマホの共有からドライブに保存する。

### 長い書き出しを落とさない

- `bash tools/keep.sh <場面> <出力.mp4> <幅> <高さ> [同時の数]`：始める・止まっていたら続きから・もう終わっていたら何もしない、を1つでやる。機械が作り直されたあとも、同じ行をもう一度打つ。
- 途中で場面を直したくなったら、自分が始めた `render.cjs` を止め、直して、`node tools/cues.mjs <場面>`、`keep.sh` をもう一度。直した所の2秒の区間（`<出力>.parts/NNN.mp4`）だけ先に消す。
- 本編1本で、区間・つないだ動画・原本がそれぞれ約0.9GB。原本のコマ数が合ったら、つないだ動画と区間を消す（消すのは自分が作った物だけ）。始める前に `df` を見る。
- 直した数秒を `splice.py` で差し替えたら、スマホ用と予約用も作り直す。

## 音と合わせる、スマホ用にする

```bash
ffmpeg -v error -y -i full.mp4 -i mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -shortest -movflags +faststart short.mp4
ffmpeg -v error -y -i short.mp4 -c:v libx264 -preset fast -crf 21 -maxrate 7M -bufsize 14M -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart "題名_ショート.mp4"
```

原本（約130MB）は投稿用、スマホ用（約45MB）は確認用。

合成 → つなぎ → 検査 → スマホ用 → 一覧、をまとめたのが `tools/finish.sh <場面> <書き出した動画> <原本の名前> <スマホ用の名前> [一覧の1枚の大きさ] [列x行]`。終わると `done` と出る。`done` が出る前のスマホ用ファイルは途中なので、送らない。

作業場所が作り直されると、裏の書き出しも止まる。同じコマンド（`RESUME=1`）で続きから始まる。

## 検査（全部通ってから渡す）

```bash
ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames,duration -of csv=p=0 short.mp4
ffmpeg -hide_banner -i short.mp4 -vf "blackdetect=d=0.05:pix_th=0.05,freezedetect=n=-60dB:d=0.3" -an -f null - 2>&1 | grep -E "black_start|freeze_start"
ffmpeg -hide_banner -i short.mp4 -af ebur128=peak=true:framelog=quiet -vn -f null - 2>&1 | tail -12
```

- コマ数＝秒×30、黒い画面・止まった画面なし、−14 LUFS 前後、最大 −1 dBTP 以下。
- `python3 tools/check_video.py <場面> <動画> | grep -v "jump at"` で、上の3つと字幕の時刻をまとめて調べられる。
- 完成品の一覧（`fps=2,tile=20x6`）を1枚作り、頭から終わりまで目で追う。続けて8枚ほどを原寸で見る：表紙、写真の全カット、ゴールの本物の映像、字幕と声の時刻、最後のコマ。
