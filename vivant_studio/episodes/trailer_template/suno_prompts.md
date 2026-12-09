# 各編の予告編曲（Suno）の指示文案 — 答えが来たらすぐ生成できるように準備

- 共通の設定（テイク1と同じ）：インストゥルメンタル（声なし）、約64秒、構成タグは下のとおり。
- 1回の生成で2曲でき、良い方を1曲だけダウンロードする（ダウンロード枠は1曲に1つ）。
- **12/15（火）の解約までにダウンロードまで済ませる。** 解約後のダウンロードには商用の権利がない。
- 雰囲気は案。本編の場面を選んだあとで変えてよい。

## 共通の構成タグ（lyrics 欄）
```
[Intro: quiet solo piano and low strings]
[Main Theme: driving strings, taiko drums, brass stabs]
[Break: sudden stop, silence]
[Build: ticking percussion, rising strings, tension]
[Climax: full orchestra, male choir, taiko]
[Stop]
[Outro: emotional piano and strings]
[Final orchestral hit]
```
除外スタイル: `vocals, lyrics, singing, EDM drop, dubstep`

## 編ごとのスタイル案（style 欄）
| 編 | 雰囲気の案 | style |
|---|---|---|
| 薫編 | やさしく切ない、決意に向かう | 1990s anime soundtrack, cinematic trailer, emotional piano lead, warm strings, soft taiko, French horn, B minor, 110 BPM, bittersweet, hopeful |
| ドラム編 | 明るく陽気、旅と友情 | 1990s anime soundtrack, adventure trailer, folk percussion, plucked strings, bright brass, hand claps, G minor, 128 BPM, playful, heroic |
| チョッキー編 | 軽快でコミカル（人物像に合わせて要調整） | 1990s anime soundtrack, comedic action trailer, pizzicato strings, woodblock, muted trumpet, funky bass, E minor, 132 BPM, mischievous, upbeat |
| 黒須編 | 鋭く速い、忠誠と緊迫 | 1990s anime soundtrack, spy action trailer, staccato strings, taiko, snare rolls, dark brass, synth bass pulse, C minor, 136 BPM, tense, relentless |

## 生成後の手順
1. Sunoの解析（ビート・頂点）でテイクを選ぶ。声が入ったものは外す。
2. 選んだ1曲だけダウンロード → `assets/music/<編>_theme.wav`。
3. その編のフォルダのタイムラインで、カット替えを曲の拍に合わせ直す（テイク1でやった手順と同じ）。
