# 画像プロンプト: 【青の逆襲】サッカー日本代表 ブラジル撃破3-2 応援歌ラップ 坂元ロスタイム弾

1枚ずつ作り、**保存名は見出しのとおり**にして `images/` に置く(横長16:9、できれば長辺1536px以上)。
実在の選手本人に似せた顔・球団ロゴ・文字・背番号は入れない。できた画像は必ず検品する(`gen_images.py check`)。
同じ選手の2枚目以降は、1枚目の画像を一緒に渡して「同じ選手・同じユニフォームで」と添える。

## 全カット共通のスタイル(毎回、最初に付ける)
```
Photorealistic real photograph, professional sports wire photo of a night football match in a packed stadium. Full-frame camera, 400mm f/2.8 telephoto, 1/2000s; compressed perspective, shallow depth of field, crowd as soft out-of-focus bokeh. Hard white floodlights, natural color, slight sensor noise, no HDR look. Real fabric weave, grass stains, wet turf. 16:9 landscape, largest available size.
Kit for every player: royal blue national team kit with white details.
Constraints: the face is visible, natural and in sharp focus, but it is the face of a fictional professional athlete invented for this picture (Japanese unless the player card says otherwise): he must not resemble any real player, celebrity or real person. Completely plain kit: no crests, no sponsor names, no letters, no numbers. No advertising boards, no scoreboard, no on-screen graphics, no text, no watermark. Exactly one ball. Anatomically correct hands and legs.
```

## ref.png  設定画 / 全カットに参照として付ける
```
Reference sheet for consistency: one anonymous player in the plain kit standing on the pitch, seen from behind, full body, arms relaxed. Even stadium light, plain blurred background.
```

## 00.png  タイトル / シュートが飛ぶ(動画の最初の絵)
```
View from behind the goal just after a shot: one football flying toward the top corner of the net, the goalkeeper at full stretch, the shooter small in the background, face not readable, the whole crowd rising to its feet. Wider framing than the other pictures, the stadium lights flaring.
```

## 00_2.png  タイトル / 総立ちの観客とピッチ
```
Wide view from high in the stand a moment later: the whole floodlit pitch, players as small figures, the packed crowd on its feet. No face readable. Deep focus for this picture only.
```

## 01.png  GK 鈴木彩艶 / プレー
```
A player in the plain kit: goalkeeper in a lime green goalkeeper kit diving to make a save, ball near his gloves.
```

## 01_2.png  GK 鈴木彩艶 / 決定的瞬間
```
Tight low-angle crop from chest to boots, head out of frame: the decisive instant of that same play, boot or goalkeeper glove meeting the ball, blades of grass and water droplets frozen in the air.
```

## 01_3.png  GK 鈴木彩艶 / 歓喜
```
The same player running toward the camera with arms spread wide and a roar of joy, blurred stand full of supporters in blue behind him, floodlight flare.
```

## 02.png  右SB 中野就斗 / プレー
```
A player in the plain kit: right back sprinting down the right flank and whipping in a low cross.
```

## 02_2.png  右SB 中野就斗 / 決定的瞬間
```
Tight low-angle crop from chest to boots, head out of frame: the decisive instant of that same play, boot or goalkeeper glove meeting the ball, blades of grass and water droplets frozen in the air.
```

## 02_3.png  右SB 中野就斗 / 歓喜
```
The same player running toward the camera with arms spread wide and a roar of joy, blurred stand full of supporters in blue behind him, floodlight flare.
```

## 03.png  CB 瀬古歩夢 / プレー
```
A player in the plain kit: center back winning a header in a crowded penalty box.
```

## 03_2.png  CB 瀬古歩夢 / 決定的瞬間
```
Tight low-angle crop from chest to boots, head out of frame: the decisive instant of that same play, boot or goalkeeper glove meeting the ball, blades of grass and water droplets frozen in the air.
```

## 03_3.png  CB 瀬古歩夢 / 歓喜
```
The same player running toward the camera with arms spread wide and a roar of joy, blurred stand full of supporters in blue behind him, floodlight flare.
```

## 04.png  CB 町田浩樹 / プレー
```
A player in the plain kit: center back calmly stepping forward with the ball at his feet.
```

## 04_2.png  CB 町田浩樹 / 決定的瞬間
```
Tight low-angle crop from chest to boots, head out of frame: the decisive instant of that same play, boot or goalkeeper glove meeting the ball, blades of grass and water droplets frozen in the air.
```

## 04_3.png  CB 町田浩樹 / 歓喜
```
The same player running toward the camera with arms spread wide and a roar of joy, blurred stand full of supporters in blue behind him, floodlight flare.
```

## 05.png  左SB 伊藤洋輝 / プレー
```
A player in the plain kit: left back passing with his left foot from deep, looking upfield.
```

## 05_2.png  左SB 伊藤洋輝 / 決定的瞬間
```
Tight low-angle crop from chest to boots, head out of frame: the decisive instant of that same play, boot or goalkeeper glove meeting the ball, blades of grass and water droplets frozen in the air.
```

## 05_3.png  左SB 伊藤洋輝 / 歓喜
```
The same player running toward the camera with arms spread wide and a roar of joy, blurred stand full of supporters in blue behind him, floodlight flare.
```

## 06.png  ボランチ 田中碧 / プレー
```
A player in the plain kit: defensive midfielder controlling the ball in midfield, scanning the pitch.
```

## 06_2.png  ボランチ 田中碧 / 決定的瞬間
```
Tight low-angle crop from chest to boots, head out of frame: the decisive instant of that same play, boot or goalkeeper glove meeting the ball, blades of grass and water droplets frozen in the air.
```

## 06_3.png  ボランチ 田中碧 / 歓喜
```
The same player running toward the camera with arms spread wide and a roar of joy, blurred stand full of supporters in blue behind him, floodlight flare.
```

## 07.png  ボランチ 鎌田大地 / プレー
```
A player in the plain kit: midfielder hitting a vertical through pass, body leaning forward.
```

## 07_2.png  ボランチ 鎌田大地 / 決定的瞬間
```
Tight low-angle crop from chest to boots, head out of frame: the decisive instant of that same play, boot or goalkeeper glove meeting the ball, blades of grass and water droplets frozen in the air.
```

## 07_3.png  ボランチ 鎌田大地 / 歓喜
```
The same player running toward the camera with arms spread wide and a roar of joy, blurred stand full of supporters in blue behind him, floodlight flare.
```

## 08.png  右 堂安律 / プレー
```
A player in the plain kit: captain with an armband running hard on the right wing.
```

## 08_2.png  右 堂安律 / 決定的瞬間
```
Tight low-angle crop from chest to boots, head out of frame: the decisive instant of that same play, boot or goalkeeper glove meeting the ball, blades of grass and water droplets frozen in the air.
```

## 08_3.png  右 堂安律 / 歓喜
```
The same player running toward the camera with arms spread wide and a roar of joy, blurred stand full of supporters in blue behind him, floodlight flare.
```

## 09.png  トップ下 久保建英 / プレー
```
A player in the plain kit: left-footed attacking midfielder cutting inside and shooting at the near post.
```

## 09_2.png  トップ下 久保建英 / 決定的瞬間
```
Tight low-angle crop from chest to boots, head out of frame: the decisive instant of that same play, boot or goalkeeper glove meeting the ball, blades of grass and water droplets frozen in the air.
```

## 09_3.png  トップ下 久保建英 / 歓喜
```
The same player running toward the camera with arms spread wide and a roar of joy, blurred stand full of supporters in blue behind him, floodlight flare.
```

## 10.png  左 中村敬斗 / プレー
```
A player in the plain kit: left winger celebrating a goal with arms wide open in front of the fans.
```

## 10_2.png  左 中村敬斗 / 決定的瞬間
```
Tight low-angle crop from chest to boots, head out of frame: the decisive instant of that same play, boot or goalkeeper glove meeting the ball, blades of grass and water droplets frozen in the air.
```

## 10_3.png  左 中村敬斗 / 歓喜
```
The same player running toward the camera with arms spread wide and a roar of joy, blurred stand full of supporters in blue behind him, floodlight flare.
```

## 11.png  1トップ 前田大然 / プレー
```
A player in the plain kit: striker in full sprint pressing a defender in a yellow kit.
```

## 11_2.png  1トップ 前田大然 / 決定的瞬間
```
Tight low-angle crop from chest to boots, head out of frame: the decisive instant of that same play, boot or goalkeeper glove meeting the ball, blades of grass and water droplets frozen in the air.
```

## 11_3.png  1トップ 前田大然 / 歓喜
```
The same player running toward the camera with arms spread wide and a roar of joy, blurred stand full of supporters in blue behind him, floodlight flare.
```

## 12.png  途中出場 伊東・坂元・南野・小川 / プレー
```
A player in the plain kit: four substitutes in tracksuits stepping onto the pitch at the touchline, fourth official holding a board without numbers.
```

## 12_2.png  途中出場 伊東・坂元・南野・小川 / 決定的瞬間
```
Tight low-angle crop from chest to boots, head out of frame: the decisive instant of that same play, boot or goalkeeper glove meeting the ball, blades of grass and water droplets frozen in the air.
```

## 12_3.png  途中出場 伊東・坂元・南野・小川 / 歓喜
```
The same player running toward the camera with arms spread wide and a roar of joy, blurred stand full of supporters in blue behind him, floodlight flare.
```

## 13.png  決勝弾 坂元達裕 / プレー
```
A player in the plain kit: player sliding on his knees celebrating a stoppage-time winning goal, teammates rushing in, crowd exploding.
```

## 13_2.png  決勝弾 坂元達裕 / 決定的瞬間
```
Tight low-angle crop from chest to boots, head out of frame: the decisive instant of that same play, boot or goalkeeper glove meeting the ball, blades of grass and water droplets frozen in the air.
```

## 13_3.png  決勝弾 坂元達裕 / 歓喜
```
The same player running toward the camera with arms spread wide and a roar of joy, blurred stand full of supporters in blue behind him, floodlight flare.
```
