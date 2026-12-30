# ファイルの項目

`analysis.json`（測った結果）、`notes.json`（目で見たメモ）、`brief.json`（指示書の元データ）の全項目です。時刻と長さは秒で、`--start` を付けた場合は分析した範囲の先頭を 0 とします。値が `null` なら、測れなかったという意味です（0 ではありません）。

目次: [analysis.json](#analysisjson) / [notes.json](#notesjson) / [brief.json](#briefjson) / [CSV](#csv)

## analysis.json

`analyze` が毎回書き直します。手で直しても次の実行で消えるので、訂正は `notes.json` に書きます。

| 項目 | 中身 | 区分 |
|---|---|---|
| `source` | `file`、`id`（ファイルの指紋）、`bytes`、`start`、`end` | 実測 |
| `video` | `seconds`、`fps`、`variable_fps`、`frames`、`width`、`height`、`aspect`、`rotation`、`codec` | 実測 |
| `cuts[]` | `n`、`t`、`kind`、`by`（見つけた方法）、`conf`、`state`、`content_val`・`adaptive_ratio`（PySceneDetect の値）、`link`（絵のつながり 0〜1）、`span`（重ね合わせ・暗転にかかる秒数） | `t` と値は実測、`kind` と `conf` は推定 |
| `effects[]` | カットではない急な変化。`t`、`kind`（flash / dark_flash / jump）、`link` | 同上 |
| `fades` | 始まり・終わりの暗転 `start`、`end`（それぞれ [始まり, 終わり]） | 実測 |
| `rhythm` | `shots`、`mean`、`median`、`shortest`、`longest`、`per_quarter`（4等分した平均）、`per_10s` | 実測 |
| `opening` | `cuts_0_3`（3秒間の切り替わり）、`first_cut`、`light`、`change` | 実測 |
| `loop` | `likeness`（最初と最後の絵の近さ 0〜1）、`label` | 値は実測、`label` は推定 |
| `colours[]` | `hex`、`share`（面積の割合） | 実測 |
| `sound` | 下の表。音がなければ `{"present": false}` | — |
| `transcript` | `--transcript` で渡した字幕。`source`、`timed`、`lines[]`。なければ `null` | 渡されたもの |
| `shots[]` | 下の表 | — |
| `pictures` | 書き出した画像の名前 | — |
| `tools` | 使った部品の版 | — |

`kind`: `cut` カット／`jump_cut` 一部だけ変わった／`whip` 流し撮り風／`dissolve` 重ね合わせ／`fade_black` 暗転（ゆっくり）／`black` 黒い画面をはさむ
`conf`: `high`／`mid`／`low`　　`state`: `auto` 自動／`seen` 画像で確かめた／`added` 手で足した

**`sound`**

| 項目 | 中身 | 区分 |
|---|---|---|
| `lufs`、`range`、`true_peak` | 全体の音量、幅（LU）、最大ピーク（dBTP） | 実測 |
| `loudest`、`opening` | いちばん大きい所、最初の3秒 | 実測 |
| `format` | 形式、`begin`・`end`（音が入っている範囲） | 実測 |
| `silences[]`、`drops[]` | ほとんど聞こえない所 [始まり, 終わり]、急に静かになる所（`by` が `null` なら、ほぼ聞こえない所まで下がる） | 実測 |
| `bands`、`side`、`hits` | 低中高の割合、左右の広がり、音の立ち上がり | 実測 |
| `voice` | 声らしい音。`share`（割合）、`segments[]`、`with_voice`・`without_voice`（声のある所・ない所の音量） | 推定 |
| `tempo` | `bpm`、`clear`（はっきり度 0〜1）、`alternatives`。`bpm` が `null` なら不明 | 推定 |
| `sync` | `share`（カットが強い音と重なる割合）、`chance`（偶然の割合）、`label` | 値は実測、`label` は推定 |

**`shots[]`**

| 項目 | 中身 | 区分 |
|---|---|---|
| `n`、`a`、`b`、`len` | 番号、始まり、終わり、長さ | 実測 |
| `still`、`still_t` | 代表画像のファイルと時刻（ぶれが少なく、動く被写体が入っているコマ） | — |
| `light`、`contrast`、`saturation`、`colours`、`one_hue` | 明るさ、コントラスト、鮮やかさ（%）、主な色、色合いのそろい方（0〜1。1に近いとほぼ1色、`null` はほぼ白黒） | 実測 |
| `change`、`unchanged` | コマごとの変化量（%）、まったく変わらないコマの割合 | 実測 |
| `camera.measured` | `x`（＋＝カメラが右へ）、`y`（＋＝上へ）、`zoom`（＋＝近づく）、`roll`（＋＝画面が右回り）、`shake`（揺れ）、`agree`（同じ動きに従う点の割合）、`valid`、`rest`（残りの動き）、`reach`（同じ動きの点が、画面のふちのどれだけに届いているか 0〜1）、`peak` | 実測 |
| `camera.label`、`codes`、`conf`、`parts[]` | 動きの名前、確からしさ、途中で変わる場合の内訳（`doubt` 0〜2 は疑わしさ、`slow` はゆっくり続く動き） | 推定 |
| `camera.depth` | `some`＝画面の中で動きがそろっていない（手前と奥がずれる、または人や物も動く）、`none`＝全体が1枚の絵のように動く、`null`＝どちらとも言えない | 推定 |
| `sound` | `lufs`、`hits`、`voice` | `voice` だけ推定 |
| `again` | 似た絵の、前のカットの番号 | 推定 |

## notes.json

自分で書くファイルです。`analyze` をもう一度実行しても、書いた内容は残ります。切り替わりを直してカットの番号がずれても、始まりの時刻が近いカットに付け直します。行き先がなくなったメモは `unplaced` に残ります。

```json
{
 "cuts": {"confirmed": [36.67], "remove": [5.93], "add": [12.4]},
 "overall": {
  "genre": "", "look": "", "promise": "", "hook": "",
  "structure": [{"a": 0, "b": 3.2, "name": "つかみ", "what": "結果を先に見せる"}],
  "information": "", "captions": "", "sound": "", "ending": "",
  "works": [{"what": "…", "evidence": "S03〜S05、平均 1.1 秒"}],
  "unknown": ["…"]
 },
 "shots": [{"n": 1, "a": 0.0, "b": 2.5, "shows": "", "size": "", "angle": "", "text": "", "role": "", "technique": "", "camera": "", "sure": ""}]
}
```

`cuts` の数字は秒です。`remove` と `confirmed` は、0.12 秒以内にある切り替わりに効きます。時刻だけを直すときは、今の時刻を `remove`、正しい時刻を `add` に書くと、種類（暗転など）は引き継がれます。

## brief.json

`brief` が下書きを作り、`check` が点検します。`［記入］` が残っていると合格しません。

| 項目 | 中身 | `check` が見ること |
|---|---|---|
| `title`、`theme`、`audience`、`goal`、`takeaway` | 題名、題材、見る人、見終わったあとの変化、ひとことで言うと | 空・書き残し |
| `format` | `seconds`、`aspect`、`width`、`height`、`fps`、`language`（ja / en …） | 長さがカット表と合うか |
| `reference` | 参考動画の `file`、`id`、`analysis`（場所）、`facts[]`（`what`、`value`、`basis`） | 同じ動画の分析か、`basis` があるか |
| `borrow[]` | `method`、`evidence`、`basis`、`use` | 根拠にカット番号か数字があるか、実在するか |
| `avoid[]` | `what`、`why`、`instead` | 2つ以上あるか |
| `structure[]` | `a`、`b`、`name`、`job`（起こしたいこと） | すき間・重なり、参考動画と同じ割合か |
| `shots[]` | `n`、`a`、`b`、`picture`、`camera`、`text`、`voice`、`sound`、`join`、`material` | すき間・重なり、読み上げが間に合うか、文字が読めるか、参考動画のメモ・文字起こしと同じ言い回しか |
| `sound`、`design` | 声・音楽・効果音・無音・音量／絵柄・色・書体・字幕・安全な範囲 | 書き残し |
| `claims[]` | 新しい動画で言う事実。`what`、`source`（出どころ）、`status`（確認済み / 要確認）。なければ `[]` | 出どころ、あいまいな言い方、声と文字の数字が載っているか |
| `materials[]` | `id`、`what`、`source`、`rights`、`status`（確認済み / 要確認）、`cost`（円） | 根拠、あいまいな言い方（「たぶん」など）、費用 0、参考動画の流用 |
| `steps`、`checks`、`unknown` | 作業の順番、完成前の確認、分かっていないこと | 書き残し |

- `basis`: `measured`（実測）／`estimated`（推定）／`unknown`（不明）
- `text` は、画面に出す文字を「」で囲み、その外側に位置と大きさを書きます。`／` で改行を示せます
- `voice` は読み上げる文そのもの。（ ）の中は読まない指示として数えません
- 使わない欄は「なし」と書きます

**早さの目安**（日本語）: 声は1秒 7.5 文字まで。1カットで12文字、続く3カットの平均で9文字を超えると不合格。画面の文字は1秒 10 文字まで、縦長では1行 16 文字まで（注意）。英語は1秒 3.2 語まで、5語で不合格。日本語は読み（音）ではなく**文字の数**で数えるので、漢字の多い文は実際には長くかかります。最後は声に出して計ります。

## CSV

- `shots.csv` … 参考動画のカット表（`analyze` が書く）
- `shotlist.csv` … 新しい動画のカット表（`check` が書く）

どちらも Excel と Google スプレッドシートで開ける UTF-8 です。
