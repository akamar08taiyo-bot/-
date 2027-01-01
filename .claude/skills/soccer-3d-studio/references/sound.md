# 5・8. 声、音楽、効果音

## ナレーション

- 声：vidIQ の `Otani`（voiceId `3JDquces8E8bkmvbh6Bc`）。シリーズの声なので変えない。
- `vidiq_voiceover_generate` に `scriptLines`（1行=1ファイル）で渡す。1,000字ごとに28クレジット。返ってきた各行のリンクを `work/audio/vo/l31.wav` … に保存（mp3なら `ffmpeg -i in.mp3 -ar 48000 -ac 1 out.wav`）。
- 名前の読み違いを防ぐため、原稿には読みにくい名前をかなで書く（「冨安」はそのままで正しく読めた。「碧」は「田中碧」でそのまま読めた）。
- 録音のあと、必ず読みを確かめる：`vidiq_edit_media {op:"transcribe_media", sourceUrl:<全行をつないだ音のリンク>}`（1クレジット）→ `vidiq_job_poll`。固有名詞・数字・助詞を原稿と比べる。違う行だけ録り直す。
- 間を詰める：`python3 tools/tighten_vo.py work/audio/vo work/audio/vt 1.10 .30`（速さ1.10倍、行の中の間は0.30秒まで。いまの5本はこの値）
- 締めの一言 `l16` は、録音し直さず毎回同じものを使う。
- 字幕の時刻：`python3 tools/vo_timing.py work/audio/vt data/captions.json data/vo.json`

## 音楽

- 1話に1曲、動画と同じ長さ。`vidiq_audio_generate` に「言葉（歌）なし、BPM、秒ごとの展開」を英語で書いて頼む。
  型：0〜3秒 低い一撃と空気 → 説明中は静かな刻み（低音と弦） → 時間停止の所で音を抜く → 等速の再生で盛り上げる → ゴールで一度止める → 余韻。
- できた曲は `python3 tools/music.py 曲.mp3` で、1秒ごとの音量・低音の割合・明るさ・テンポ・大きな音の出る時刻を見る。盛り上がりが場面とずれていたら、場面の時間割を0.2〜0.5秒動かすか、`music.g`（音量の動き）で合わせる。
- 場面の長さと合わないときは切り貼りする：`python3 tools/music.py 曲.mp3 --join 0.09-37.19@0 45.23-57.95@46.61 --to 新しい曲.wav`（曲の秒-秒@動画の秒。拍の頭で切る）。
- 等速で最後まで見せる区間には曲を入れない。足音・球・客席だけにする。
- 似せる曲名や作曲家名は頼み文に書かない。

### 前の曲を組み替えて使う（0クレジット）

続く回は、前の曲を `tools/music.py 曲 --join …` で組み替える。最初の一撃を題字に、いちばん強い一撃をゴールか「もしも」の終わりに合わせる。曲の切れ目は拍の頭で、静かな所は「もしも」の下に置く。2本続けて同じ曲にしない。声の長さが決まってから最後にやる。

## 効果音

`work/audio/sfx/*.wav`。ほかに `tools/mix.py` がその場で作る音がある（ファイル不要）：
`pop pop2 gold net stop go air steps sub shutter scan`

| 使いどころ | 音 |
|---|---|
| 時間が止まる／動き出す | `stop`／`go` |
| 長いカメラの移動 | `air`（`peak` で山の位置） |
| カット・素早い動き | `swipe`、低めは `rate:.8` |
| 名札・番号が出る | `pop`、`pop2` |
| 強い言葉・大きな数字 | `tom`（`wet:-8`）＋`sub` |
| 金色の強調 | `gold` |
| 写真が出る | `shutter`＋小さく `sub`（人物の札だけ。客席や街の映像には付けない） |
| 本物⇔3Dの光の線 | `scan`（線の出だしに置く。0.5秒で上がり、最後に光る音）＋終わりに `sub` か `stop` |
| キック | `kick`、直後に小さく `sand` |
| 走る足音 | `steps(開始,終了,歩数,音量)` |
| 体・服のこすれ | `cloth`、倒れる時は `sand` の `rate:.7` |
| ポスト | `metal2`＋`hoopnet` |
| ネット | `net` |
| 歓声・ため息・どよめき | `cheer_s/m/l`、`groan1/2`、`gasp` |
| 秒読み | `tick4`、`tick`、`tick1` |
| 緊張 | `heart`、`heart2`（`lp:260` でこもらせる） |
| 静けさへ吸い込む | `vacuum` |
| 場内の空気（常に薄く） | `amb1/2`（`sound.amb` で音量を動かす） |

足りない音は `vidiq_sound_effect_search`（無料枠あり）か `vidiq_sound_effect_generate`。落としたら `python3 tools/sfx_measure.py *.wav` で長さ・山の位置・明るさを見てから使う。

### 書き方（場面ファイルの `sound`）

```js
const sound = {
  music: { f:'v3a.mp3', at:0, duck:7, g:[[秒,dB], …] },   // duck = 声の間だけ下げる量
  amb:  [[秒,dB], …],                                       // 客席
  mute: [[秒,0〜1], …],                                     // 1 = 客席をこもらせる（時間停止中）
  sfx:  [[秒,'名前',dB,{rate,len,fi,fo,lp,hp,rev,pan,peak,wet,from}], …],
};
```

`peak:1` は「音の山がその秒に来る」ように置く指定。時刻は数字で書かず、`ph('l36',1)` や `inv(X.nine, 1.33)`（プレーの時刻1.33が画面に出る時刻）から計算する。場面の時間割を変えても音がずれない。

### まとめて鳴らす

```bash
node tools/cues.mjs brazil                                   # 場面ファイル → data/brazil.cues.json
python3 tools/mix.py brazil work/audio work/out/brazil_mix.wav   # 仕上がり −14 LUFS、最大 −1.8 dBTP（AACにすると少し上がるため）
ffmpeg -hide_banner -i work/out/brazil_mix.wav -af ebur128=peak=true:framelog=quiet -f null - 2>&1 | tail -12
```

目安：全体 −14 LUFS（±0.5）、最大 −1 dBTP 以下、音量の幅 3〜6 LU。1話で120〜180個。
この環境では耳で聞けない。声の区間で音楽が声より8dB以上低いこと、無音の穴が無いことを数字で確かめ、「耳での最終確認はお願いします」と一言添える。

## 権利

生成した曲と検索した効果音は、動画に使うのはよいが、音のファイルそのものを配るのはだめ。公開リポジトリに入れない。
