# 6・8. 見る、書き出す、検査する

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

## 下書き動画

```bash
Q="s=1&preview=1&lod=.7" PAR=4 node tools/render.cjs brazil video work/out/draft.mp4 432 768     # 68秒で約3分
for i in 0 1 2 3; do ffmpeg -v error -y -ss $((i*17)) -t 17 -i work/out/draft.mp4 -vf "fps=2,scale=200:-1,tile=12x3:padding=3" -frames:v 1 -q:v 3 work/out/dz$i.jpg & done; wait
```

0.5秒おきの一覧4枚で、流れ・テンポ・字幕の長さを確かめる。本番に進むのは、ここで直す所が無くなってから。

## 本番

```bash
nohup env PAR=4 CHUNK=60 CRF=17 PRESET=medium RESUME=1 node tools/render.cjs brazil video work/out/full.mp4 > work/out/full.log 2>&1 &
tail -2 work/out/full.log          # part 12/34 …
```

- 1080×1920で、1分の動画に約18分。
- **続きから**：止まっても、同じコマンドをもう一度打てば、できた区間（2秒ごと）は飛ばす。
- 動いている間は `tools/render.cjs` と `tools/serve.cjs` を書き換えない（場面のファイルは変えてよい。最初にまとめてあるため）。
- 一部だけ直したとき：直した区間を別名で書き出し（2秒の倍数で始める）、`ffmpeg -f concat -c copy` でつなぎ替える。

## 音と合わせる、スマホ用にする

```bash
ffmpeg -v error -y -i full.mp4 -i mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -shortest -movflags +faststart short.mp4
ffmpeg -v error -y -i short.mp4 -c:v libx264 -preset fast -crf 21 -maxrate 7M -bufsize 14M -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart "題名_ショート.mp4"
```

原本（約130MB）は投稿用、スマホ用（約45MB）は確認用。

## 検査（全部通ってから渡す）

```bash
ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames,duration -of csv=p=0 short.mp4
ffmpeg -hide_banner -i short.mp4 -vf "blackdetect=d=0.05:pix_th=0.05,freezedetect=n=-60dB:d=0.3" -an -f null - 2>&1 | grep -E "black_start|freeze_start"
ffmpeg -hide_banner -i short.mp4 -af ebur128=peak=true:framelog=quiet -vn -f null - 2>&1 | tail -12
```

- コマ数＝秒×30、黒い画面・止まった画面なし、−14 LUFS 前後、最大 −1 dBTP 以下。
- 完成品から8枚ほど抜き出して、字幕と声の時刻、最後の注記が出ていることを目で見る。
