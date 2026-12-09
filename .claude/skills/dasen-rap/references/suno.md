# 曲を作る、検品する(音楽制作部、品質管理部)

Sunoのコネクタ(MCP)を使う。道具の引数は、使う前にその道具の説明を読んで確かめる(変わることがある)。

## 作る前に

1. 残りを見る(`account-usage`)。見るのは、クレジットの残り、ダウンロードクレジットの残り、プランの名前と更新日・解約予定日。
2. **プランを記録する。** `episode.json` の `suno` に、作った日とプランの名前を書く。収益化に使えるのは、有料プランに入っている間に作った曲だけ。解約の予定日が近いときは、依頼者に伝える(2026-12-08の表示:Premier Plan、解約予定 2026-12-15)。
3. 会議で決めた生成回数の上限を確かめる(ふつうは2回=4テイクまで)。

## スタイル文(005のテイクDで使った形)

**1000字以内**(超えると作れない。005の最初の文は長すぎた)。

```
Cold open: zero intro, no count-in, the voice starts on the very first beat. A complete, replayable song: a short catchy chant-like rap hook returns with exactly the same words after each verse, and a final hook ends the song. Japanese fast rap, 140 BPM, steady clear flow locked to the beat, fast but never rushed, no mumbling, deep low-pitched male rapper, crisp articulation, every Japanese syllable easy to understand, a short breath at the end of each line, lead vocal loud, upfront and dry, hook doubled with gang vocals, easy to shout along, sparse beat in the verses leaving space for the voice, fuller beat on the hooks, punchy drums, deep 808 bass under the vocal, occasional stadium trumpet stabs, verses follow the hooks with no gap, no instrumental intro, no build-up, no instrumental break, no ad-libs, about 1 minute 50 seconds long, the music stops dead on the last word of the final hook, no outro, no fade-out
```

あわせて渡すもの:
- `negative_style`(入れたくないもの):
  ```
  instrumental intro, count-in, ad-libs, hey shouts, yeah, spoken intro, instrumental break, interlude, chant outro, instrumental outro, long outro, fade out, reverb tail
  ```
- `vocal_gender`: `male`
- 歌詞の最後に `[End]` の行を足す。歌詞の1行目の指示は `[Hook: the rapper starts instantly on beat one, no intro, no ad-libs, catchy chant-like rap hook, deep low voice]`。

これで、どこまで効いたか(005。4テイク):

| テイク | 文 | 歌い出し | 気になった所 |
|---|---|---|---|
| A、B | `negative_style` なし | 3〜4秒(前奏に掛け声) | Bは最初のサビのあと6.5秒の間 |
| C | 上の形 | 1.8秒 | |
| **D(採用)** | 上の形 | **0.3秒** | 最後のサビが2回くり返され、そのあと伴奏が約7秒 → 動画は100.58秒で切る |

- **文を強くしても、前奏や後奏が付くことはある。** 2テイクのうち良いほうを選び、残りは動画の道具で切る(歌い出しの0.25秒前から始める `--lead`、終わりは `suno.end_at`)。
- **歌として完成させる**(依頼者の指示、2026-12-08):サビが同じ言葉で戻ってくる。最後のサビで、きっぱり終わる。
- 毎回同じ曲に聞こえないように、回ごとに1〜2か所変える(テンポ、楽器、声の高さ)。変えた点は議事録に書く。
- 既存の曲名、歌手の名前をスタイル文に書かない。

## 生成

- `audio-create` に、題名、スタイル文、`negative_style`、`vocal_gender`、歌詞(`lyrics.txt` の中身+最後に `[End]`)を渡す。1回で2テイクできる。
- `idempotency_key` を回ごとに決めて付ける(同じ依頼を二重に出さないため)。作り直すときは末尾を変える。
- できるまで待つ(`audio-wait`)。できた曲のIDを `episode.json` の `suno.clip_ids` に書く。

## 採点(品質管理部)

### 先に、歌詞の時刻で確かめる(こちらが確か)
`audio-lyrics-alignment` の結果(言葉ごとの秒)から、次が数字で分かる。
- 歌い出しの秒(最初の言葉の開始)。
- 行の抜け(13人の合図の行が、順番どおりに全部あるか)。
- サビのあとのすき間(次の行までが何秒か)。
- 終わり方(最後の言葉の終わりと、曲の長さの差=後奏。歌詞に無いくり返しが後ろに付いていないか)。

### そのあと、AIに聴かせる(`audio-listen`。参考まで)
```
This is a Japanese baseball lineup rap. Rate: (1) does the voice start immediately with no instrumental intro, (2) how clearly are the Japanese words and player names pronounced, (3) is the flow steady and on beat, (4) are any lyric lines skipped, repeated or garbled, (5) does the hook come back with the same words and is it catchy enough to replay, (6) does the song end cleanly on the final hook with no long outro. End with a JSON block with fields intro_seconds, clarity_1to10, flow_1to10, skipped_or_garbled_lines, hook_returns (count), hook_catchy_1to10, clean_ending (true/false), outro_seconds, overall_1to10.
```
**AIの聴き取りは外れる。** 前奏の秒や終わり方は、時刻合わせの数字と食い違うことがあった。秒は時刻合わせを信じる。聞き取りやすさと名前の読みは、**依頼者に聴いてもらう**まで合格にしない。

### 合格の基準
| 項目 | 合格 |
|---|---|
| 歌詞の抜け | 選手の合図の行が1つも抜けていない(13人全員) |
| 前奏 | 歌い出しが2秒以内。2〜6秒は、ほかが良ければ動画の道具で切って使う。6秒超は不合格 |
| サビ | 歌詞どおりの回数(4回)戻る。毎回同じ言葉 |
| すき間 | サビのあと、次の行までが2秒以内(長い間は、画面が止まって見える) |
| 終わり方 | 最後のサビ+締めの1行のあとで切れる所がある(そこで動画を切る。`suno.end_at`)。途中で歌が切れるのは不合格 |
| 長さ | 切ったあとで1分35秒〜2分30秒。**ショートで出す回は3分以内**(縦長・3分以内がショートになる) |
| 繰り返し | 選手の合図の行が二重になっていない |
| 聞き取り | AIの採点で10点中7点以上、かつ依頼者が聴いてよい |

- 結果(選んだ理由、落とした理由、切る秒)を `episode.json` の `suno.qa` に1〜3行で書く。
- どれも不合格なら、原因を見て直す。
  - 行が抜ける → 歌詞を減らす(1人3行を2行に)。
  - 名前を読み間違える → ひらがなの区切りを変える。長音や促音を書き足す。
  - 前奏が長い → `negative_style` を確かめる。歌詞の1行目の指示を強くする。
  - サビが戻らない、言葉が変わる → 歌詞の `[Hook]` の下に、サビの2行を毎回書いてあるか(「同上」と省かない)。

## 歌詞の時刻合わせ

1. 選んだ曲に `audio-lyrics-alignment` をかける。最初は「processing」と返ることがあるので、少し待ってもう一度。
2. 返ってきた `words`(言葉ごとの開始・終了の秒)を、`alignment.json` に保存する。
```
{"audio_id": "<曲のID>", "words": [{"word": "…", "start_s": 4.08, "end_s": 6.33}, …]}
```
3. **歌詞に無いくり返しが、後ろに入っていることがある**(005は、最後のサビがもう1回)。`suno.end_at` に切る秒を書けば、動画の道具がそれより後の言葉を捨てる。
4. `suno.bpm` も書く(画面の拍の動きに使う。005は139)。
5. 動画の道具は、この時刻から各打順の切りかえと演出の時刻を決める。

**確かめ方**:動画を書き出すと `timing.json` ができる。各場面の開始の秒が順番に並んでいるか、極端に短い人がいないかを見る。ずれていたら、その選手の `cue_text` を歌詞のとおりに直す。

## 音声ファイル

- Sunoからのダウンロード(`audio-download`)は、ダウンロードクレジットを1つ使う(2026-12-08時点で残り5)。**使う前に依頼者に聞く。**
- 依頼者が自分でSunoからダウンロードして、会話に添付する方法もある(002〜004はこの方法。m4aでもそのまま使える)。
- 音声ファイルはリポジトリに入れない(入らない設定)。無いあいだは、動画の道具を `--duration <秒>` で動かして、絵だけ確かめる。

## Sunoで作らないもの
- 画像や動画(Sunoの映像クレジットは使わない)。
- 実在の歌手に似せた声。
