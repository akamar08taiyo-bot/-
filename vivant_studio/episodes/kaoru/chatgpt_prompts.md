# 薫編：ChatGPT 画像生成プロンプト（シティハンター風）

画像は **ChatGPT（画像生成）で作成** し、`vivant_studio/assets/images/` に下表のファイル名で保存してください。
保存後 `python -m studio.cli render episodes/kaoru` を再実行すると、仮絵が自動で差し替わります。

## 使い方のコツ（画像の切れ・顔の変化を防ぐ）
1. **同じチャットで続けて生成**する（キャラの一貫性が保たれる）。最初に「キャラクター設定画」を作り、以降は「さっきの設定画の女性で」と指示。
2. サイズは毎回 **横長 1792×1024（16:9に近い）** を指定。縦長・正方形だと上下左右が切れる。
3. 被写体は **画面中央寄り・周囲に余白** を指定（カメラワークでズームするため）。
4. 作品名や実在俳優名は書かない（拒否・肖像の類似を避ける）。画風は下の「共通スタイル」で指定。
5. **文字を入れない**（看板・写真・メモも無地）。例外は S11 のスクリーン上の題字のみ。
6. 生成後に検品：指の本数、顔の左右差、服装の一貫性、背景の破綻、壁や鉄格子を突き抜ける等の物理的違和感。

## 共通スタイル（毎回、先頭に貼る）
```
Style: 1980s Japanese TV anime, hand-drawn cel animation look, clean confident ink outlines,
two-tone cel shading, hand-painted gouache backgrounds, city-pop color palette
(deep navy night, magenta and cyan neon, warm sodium streetlights), subtle film grain,
cinematic 16:9 composition, original character design that does not resemble any real person,
no text, no letters, no logos, no watermark. Landscape 1792x1024. Keep the subject centered with
generous margins on all sides.
```

## 0. キャラクター設定画（最初に1回だけ）
```
[共通スタイル]
Character model sheet of an original adult woman, early 30s, a calm and intelligent doctor.
Shoulder-length dark hair, determined eyes with a hint of sadness, practical clothes
(khaki field jacket over a simple shirt). Front view, 3/4 view, side profile, and an extreme
close-up of her eyes. Plain light background.
```

## カット別
| ファイル名 | 秒 | プロンプト（共通スタイルの後に） |
|---|---|---|
| `kaoru_S01_eye.png` | 0–5 | Extreme close-up of the woman's left eye filling the frame, the reflection of a distant desert campfire glowing in her iris, eyelashes in crisp ink lines, dark moody lighting. |
| `kaoru_S02_profile.png` | 5–10 | Night, a hospital corridor window in a big city. The woman in a white doctor's coat stands in side profile, neon light from outside painting magenta and cyan stripes across her face, thoughtful and secretive expression. |
| `kaoru_S03_clinic.png` | 10–15 | A small field clinic tent in a vast Central Asian desert at golden hour. The woman kneels to examine a shy young girl (about 8 years old) who clutches her sleeve. Warm, tender, dust in the air. |
| `kaoru_S04_city.png` | 15–20 | Rainy city night street with reflective asphalt and neon signs (blank, no text). The woman holds a clear umbrella in the foreground left, watching the back of a man in a dark suit walking away into the distance. |
| `kaoru_S05_hands.png` | 20–25 | Close-up of the woman's hands holding an old faded photograph; the photo shows only blurred silhouettes of two people in a desert (no faces visible, no writing). Shallow focus, dramatic lamp light. |
| `kaoru_S06_desert.png` | 25–30 | Wide shot of a desert at sunset, huge red sun on the horizon, two small silhouettes (a woman and a man) standing side by side on a dune, long shadows. Epic and lonely. |
| `kaoru_S07_phone.png` | 30–35 | Late night, an old glass phone booth glowing under a single streetlight on an empty city corner. Inside, the woman holds the receiver close, glancing over her shoulder with tension. |
| `kaoru_S08_turn.png` | 35–39 | Dramatic close-up of the woman's face, her gaze suddenly turning sharp and cold toward the viewer, strong rim light, high contrast shadows, wind in her hair. |
| `kaoru_S09_rooftop.png` | 39–43 | The woman stands on the edge-safe area of a skyscraper rooftop at night (behind a railing), her hair and coat blowing in the wind, a sea of neon city lights below. Seen from behind at a low angle. |
| `kaoru_S10_lookback.png` | 43–46 | Medium shot: the woman glances back over her shoulder toward the viewer with an ambiguous, unreadable half-smile, night city bokeh behind her. Composition suitable for a final freeze-frame. |
| `kaoru_S11_theater.png` | 46–50 | Wide shot from far behind the last row of a completely full movie theater: about 20 seats per row, about 20 rows, every seat occupied by silhouetted audience members, some leaning toward each other whispering. On the big screen: a vast desert scene with the large white title text "VIVANT". Dim aisle lights, projector beam visible. |

> S11 は文字化けしやすいので、題字が崩れたら「題字なしの砂漠シーン」で生成し、こちらで題字を合成する方針に切り替えます（timeline の `texts` で位置指定）。

## 生成しない／修正するもの（前回の指摘事項）
- 「カリーナ」等、不要な文字・テロップは入れない。
- 同じ構図の使い回しをしない（QC が dHash で近似画像を検出）。
- 牢屋・壁を突き破る等の不自然な描写は作らない。
- 参考動画と同じ絵・同じ構図のトレースはしない（参考動画のフレームハッシュを `data/reference_hashes.json` に登録すると QC が自動照合）。
