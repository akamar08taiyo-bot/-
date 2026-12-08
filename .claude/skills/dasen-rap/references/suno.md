# 曲を作る、検品する(音楽制作部、品質管理部)

Sunoのコネクタ(MCP)を使う。道具の引数は、使う前にその道具の説明を読んで確かめる(変わることがある)。

## 作る前に

1. 残りを見る(`account-usage`)。見るのは、クレジットの残り、ダウンロードクレジットの残り、プランの名前と更新日・解約予定日。
2. **プランを記録する。** 収益化に使えるのは、有料プランに入っている間に作った曲だけ。`episode.json` の `suno` に、作った日とプランの名前を書く。解約の予定日が近いときは、依頼者に伝える。
3. 会議で決めた生成回数の上限を確かめる(ふつうは2回=4テイクまで)。

## スタイル文(ひな形)

`{色}` を、その回のチームカラーに合わせて書きかえる(球団が混ざる回は、色の言葉を外す)。

```
No intro, no ad-libs, no count-in. The rap starts on the very first beat: the chorus itself is fast rap, not sung. Japanese fast rap at 140 BPM, steady clear flow locked to the beat, fast but never rushed, no mumbling or slurring, deep low-pitched male rapper with crisp articulation, every Japanese syllable easy to understand, a short breath at the end of each line, simple tight rhymes, lead vocal loud, upfront and dry, sparse beat that leaves space for the voice, punchy drums, deep 808 bass kept under the vocal, occasional stadium trumpet stabs and a roaring {色}-clad crowd only between lines, the rap starts immediately on the first beat, no instrumental intro, no build-up, total length about 2 minutes, no repeated choruses, the song ends right after the last line
```

- 「前奏なし」と書いても、数秒の前奏が付くことがある(001は歌い出しが約4秒)。動画では、その間にタイトルとテーマを出す。
- 毎回同じ曲に聞こえないように、回ごとに1〜2か所変える(テンポ、楽器、声の高さ)。変えた点は議事録に書く。
- 既存の曲名、歌手の名前をスタイル文に書かない。

## 生成

- `audio-create` に、題名、スタイル文、歌詞(`lyrics.txt` の中身そのまま)を渡す。1回で2テイクできる。
- `idempotency_key` を回ごとに決めて付ける(同じ依頼を二重に出さないため)。作り直すときは末尾を変える。
- できるまで待つ(`audio-wait`)。できた曲のIDを `episode.json` の `suno.clip_ids` に書く。

## 採点(品質管理部)

2テイクそれぞれを `audio-listen` で聴かせる。質問は英語で、次の形にする。

```
This is a Japanese baseball lineup rap. Rate: (1) does the rap start immediately with no instrumental intro, (2) how clearly are the Japanese words and player names pronounced, (3) is the flow steady and on beat, (4) are any lyric lines skipped, repeated or garbled, (5) does it end cleanly. End with a JSON block with fields intro_seconds, clarity_1to10, flow_1to10, skipped_or_garbled_lines, clean_ending (true/false), overall_1to10.
```

### 合格の基準
| 項目 | 合格 |
|---|---|
| 歌詞の抜け | 選手の名前の行が1つも抜けていない(13人全員) |
| 聞き取りやすさ | 10点中7点以上 |
| 前奏 | 6秒以内 |
| 終わり方 | 最後の行のあと、すぐ終わる(長い後奏、途中で切れる、は不合格) |
| 長さ | 1分45秒〜2分30秒 |
| 繰り返し | 行の繰り返しは2か所まで(名前の行が二重になるのは不合格) |

- 採点の結果(点数と、気になった点)を `episode.json` の `suno.qa` に1行で書く。
- 採点はAIが聴いた結果で、外れることがある。**名前の読み間違い**は、歌詞の時刻合わせ(下)の結果と見比べて確かめる。大事な所は依頼者にも聴いてもらう。
- どちらも不合格なら、原因を見て直す。
  - 行が抜ける → 歌詞を減らす(1人3行を2行に)。
  - 名前を読み間違える → ひらがなの区切りを変える。長音や促音を書き足す。
  - 前奏が長い → スタイル文の先頭の「No intro」を残したまま、歌詞の1行目の指示を強くする。

## 歌詞の時刻合わせ

1. 選んだ曲に `audio-lyrics-alignment` をかける。最初は「processing」と返ることがあるので、少し待ってもう一度。
2. 返ってきた `words`(言葉ごとの開始・終了の秒)を、`alignment.json` に保存する。
```
{"audio_id": "<曲のID>", "words": [{"word": "…", "start_s": 4.08, "end_s": 6.33}, …]}
```
3. 量が多いときは、歌詞の1行ごとにまとめてもよい(行の最初の言葉の開始〜最後の言葉の終了)。まとめたことを `note` に書く。
4. 動画の道具は、この時刻から各打順の切り替えと字幕の時刻を決める。時刻が無い所は、前後から割り出す。

**確かめ方**:動画を書き出すと `timing.json` ができる。各打順の開始の秒が、前の打順より後になっているか、極端に短い打順が無いかを見る。ずれていたら、その選手の `cue_text` を歌詞のとおりに直すか、締めの時刻を `outro_at` で指定する。

## 音声ファイル

- Sunoからのダウンロード(`audio-download`)は、ダウンロードクレジットを1つ使う。**使う前に依頼者に聞く。** 残りが少ないときは特に。
- 依頼者が自分でSunoからダウンロードして、会話に添付する方法もある(002〜004はこの方法。m4aでもそのまま使える)。
- 音声ファイルはリポジトリに入れない(入らない設定にしてある)。

## Sunoで作らないもの
- 画像や動画(Sunoの映像クレジットは使わない。残りは0)。
- 実在の歌手に似せた声。
