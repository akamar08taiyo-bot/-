# 画像プロンプト: 1995年以降 巧打の最強打線 1-9+α【全員が首位打者】異論は認める

1枚ずつ作り、**保存名は見出しのとおり**にして `images/` に置く(横長16:9、できれば長辺1536px以上)。
実在の選手本人に似せた顔・球団ロゴ・文字・背番号は入れない。できた画像は必ず検品する(`gen_images.py check`)。
同じ選手の2枚目以降は、1枚目の画像を一緒に渡して「同じ選手・同じユニフォームで」と添える。

## 全カット共通のスタイル(毎回、最初に付ける)
```
Photorealistic real photograph, professional sports wire photo of a night baseball game in a packed stadium. Full-frame camera, 400mm f/2.8 telephoto, 1/2000s, ISO 3200; compressed perspective, shallow depth of field, crowd as soft out-of-focus bokeh. Hard white LED stadium floodlights from high above, natural color, slight sensor noise, no HDR look. Real fabric weave, dirt-stained pants, scuffed helmet, pine tar on the bat. 16:9 landscape, largest available size.
Team uniform for every player: plain off-white jersey and pants with deep-green trim, deep-green helmet and cap.
Constraints: the face is visible, natural and in sharp focus, but it is the face of a fictional professional athlete invented for this picture (Japanese unless the player card says otherwise): he must not resemble any real player, celebrity or real person. Completely plain uniform, helmet and cap: no letters, no numbers, no logos, no patches. Plain dark-green outfield wall, no advertising boards, no scoreboard, no on-screen graphics, no text, no watermark. Exactly one bat and exactly one baseball where they appear. Anatomically correct hands.
```

## ref.png  設定画 / 全カットに参照として付ける
```
Reference sheet for consistency: one anonymous player in the team uniform standing on the infield dirt, seen from behind, full body, arms relaxed, helmet on. Even stadium light, plain blurred background.
```

## 00.png  タイトル / 打球が飛ぶ(動画の最初の絵)
```
View from behind home plate just after a hit: one small white baseball flying high into the black night sky above the floodlit field, the batter seen from behind at the bottom edge of the frame in his follow-through, face not visible, the whole crowd rising to its feet. Wider framing than the other pictures, the stadium lights flaring.
```

## 00_2.png  タイトル / 総立ちの観客と球場
```
Wide view from high behind home plate a moment later: the whole floodlit field, players as small figures, the packed crowd on its feet. No face readable. Deep focus for this picture only.
```

## 01.png  1番 青木宣親 / 構え
```
Player card (keep identical in every picture of this player): left-handed batter, compact lean build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: early 30s, light stubble, thick eyebrows, calm eyes.
View from the third-base side at chest height: the batter in his stance, face in sharp focus under the helmet brim, eyes fixed on the pitcher, bat upright above his left shoulder, both hands on the handle. Catcher and umpire crouched behind home plate, out of focus.
```

## 01_2.png  1番 青木宣親 / 打った瞬間
```
Player card (keep identical in every picture of this player): left-handed batter, compact lean build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: early 30s, light stubble, thick eyebrows, calm eyes.
Telephoto view from the third-base side, framed from helmet to knees: the moment of contact, eyes locked on the ball, jaw set, arms extended, the bat barrel meeting one baseball out in front of home plate, dirt spraying from the cleats, slight motion blur only at the bat tip.
```

## 01_3.png  1番 青木宣親 / 流し打ち
```
Player card (keep identical in every picture of this player): left-handed batter, compact lean build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: early 30s, light stubble, thick eyebrows, calm eyes.
View from behind home plate: the batter seen from behind, weight kept back, bat finishing low after guiding an outside pitch the other way; one baseball shoots on a low line over the infield into left field, a blurred infielder diving in vain.
```

## 02.png  2番 坂本勇人 / 構え
```
Player card (keep identical in every picture of this player): right-handed batter, tall athletic build, helmet with a single ear flap on the left ear, black batting gloves, natural-wood bat. He bats from the third-base side of home plate with his left shoulder toward the pitcher; on the bat handle his left hand is the lower hand, next to the knob. Fictional face: mid 20s, round face, short cropped hair, focused eyes.
View from the first-base side at chest height: the batter in his stance, face in sharp focus under the helmet brim, eyes fixed on the pitcher, bat upright above his right shoulder, both hands on the handle. Catcher and umpire crouched behind home plate, out of focus.
```

## 02_2.png  2番 坂本勇人 / 打った瞬間
```
Player card (keep identical in every picture of this player): right-handed batter, tall athletic build, helmet with a single ear flap on the left ear, black batting gloves, natural-wood bat. He bats from the third-base side of home plate with his left shoulder toward the pitcher; on the bat handle his left hand is the lower hand, next to the knob. Fictional face: mid 20s, round face, short cropped hair, focused eyes.
Telephoto view from the first-base side, framed from helmet to knees: the moment of contact, eyes locked on the ball, jaw set, arms extended, the bat barrel meeting one baseball out in front of home plate, dirt spraying from the cleats, slight motion blur only at the bat tip.
```

## 02_3.png  2番 坂本勇人 / 好守備
```
Player card (keep identical in every picture of this player): right-handed batter, tall athletic build, helmet with a single ear flap on the left ear, black batting gloves, natural-wood bat. He bats from the third-base side of home plate with his left shoulder toward the pitcher; on the bat handle his left hand is the lower hand, next to the knob. Fictional face: mid 20s, round face, short cropped hair, focused eyes.
Defensive highlight: an infielder in the same uniform with a cap instead of a helmet, fully stretched in a diving stop on the infield dirt, glove reaching for one ground ball, face toward the ground. Frozen at the peak of the action.
```

## 03.png  3番 イチロー / 構え
```
Player card (keep identical in every picture of this player): left-handed batter, slim wiry build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: mid 30s, weathered tan skin, strong brow, short beard.
View from the third-base side at chest height: the batter in his stance, face in sharp focus under the helmet brim, eyes fixed on the pitcher, bat upright above his left shoulder, both hands on the handle. Catcher and umpire crouched behind home plate, out of focus.
```

## 03_2.png  3番 イチロー / 打った瞬間
```
Player card (keep identical in every picture of this player): left-handed batter, slim wiry build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: mid 30s, weathered tan skin, strong brow, short beard.
Telephoto view from the third-base side, framed from helmet to knees: the moment of contact, eyes locked on the ball, jaw set, arms extended, the bat barrel meeting one baseball out in front of home plate, dirt spraying from the cleats, slight motion blur only at the bat tip.
```

## 03_3.png  3番 イチロー / 全力疾走
```
Player card (keep identical in every picture of this player): left-handed batter, slim wiry build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: mid 30s, weathered tan skin, strong brow, short beard.
Low side view: the batter has just hit the ball and explodes out of the batter's box, sprinting toward first base, dirt kicking up behind his cleats, head down so the face is hidden.
```

## 04.png  4番 ロバート・ローズ / 構え
```
Player card (keep identical in every picture of this player): right-handed batter, solid broad-shouldered build, helmet with a single ear flap on the left ear, black batting gloves, natural-wood bat. He bats from the third-base side of home plate with his left shoulder toward the pitcher; on the bat handle his left hand is the lower hand, next to the knob. He is a fictional foreign-born player (not Japanese). Fictional face: late 20s, narrow eyes, high cheekbones, clean-shaven.
View from the first-base side at chest height: the batter in his stance, face in sharp focus under the helmet brim, eyes fixed on the pitcher, bat upright above his right shoulder, both hands on the handle. Catcher and umpire crouched behind home plate, out of focus.
```

## 04_2.png  4番 ロバート・ローズ / 打った瞬間
```
Player card (keep identical in every picture of this player): right-handed batter, solid broad-shouldered build, helmet with a single ear flap on the left ear, black batting gloves, natural-wood bat. He bats from the third-base side of home plate with his left shoulder toward the pitcher; on the bat handle his left hand is the lower hand, next to the knob. He is a fictional foreign-born player (not Japanese). Fictional face: late 20s, narrow eyes, high cheekbones, clean-shaven.
Telephoto view from the first-base side, framed from helmet to knees: the moment of contact, eyes locked on the ball, jaw set, arms extended, the bat barrel meeting one baseball out in front of home plate, dirt spraying from the cleats, slight motion blur only at the bat tip.
```

## 04_3.png  4番 ロバート・ローズ / 鋭い打球
```
Player card (keep identical in every picture of this player): right-handed batter, solid broad-shouldered build, helmet with a single ear flap on the left ear, black batting gloves, natural-wood bat. He bats from the third-base side of home plate with his left shoulder toward the pitcher; on the bat handle his left hand is the lower hand, next to the knob. He is a fictional foreign-born player (not Japanese). Fictional face: late 20s, narrow eyes, high cheekbones, clean-shaven.
View from behind home plate: the batter seen from behind finishing his swing as one baseball shoots on a low line toward the outfield gap, blurred infielders turning to chase.
```

## 05.png  5番 内川聖一 / 構え
```
Player card (keep identical in every picture of this player): right-handed batter, athletic build, helmet with a single ear flap on the left ear, black batting gloves, natural-wood bat. He bats from the third-base side of home plate with his left shoulder toward the pitcher; on the bat handle his left hand is the lower hand, next to the knob. Fictional face: early 30s, square face, short hair, slight sunburn.
View from the first-base side at chest height: the batter in his stance, face in sharp focus under the helmet brim, eyes fixed on the pitcher, bat upright above his right shoulder, both hands on the handle. Catcher and umpire crouched behind home plate, out of focus.
```

## 05_2.png  5番 内川聖一 / 打った瞬間
```
Player card (keep identical in every picture of this player): right-handed batter, athletic build, helmet with a single ear flap on the left ear, black batting gloves, natural-wood bat. He bats from the third-base side of home plate with his left shoulder toward the pitcher; on the bat handle his left hand is the lower hand, next to the knob. Fictional face: early 30s, square face, short hair, slight sunburn.
Telephoto view from the first-base side, framed from helmet to knees: the moment of contact, eyes locked on the ball, jaw set, arms extended, the bat barrel meeting one baseball out in front of home plate, dirt spraying from the cleats, slight motion blur only at the bat tip.
```

## 05_3.png  5番 内川聖一 / 流し打ち
```
Player card (keep identical in every picture of this player): right-handed batter, athletic build, helmet with a single ear flap on the left ear, black batting gloves, natural-wood bat. He bats from the third-base side of home plate with his left shoulder toward the pitcher; on the bat handle his left hand is the lower hand, next to the knob. Fictional face: early 30s, square face, short hair, slight sunburn.
View from behind home plate: the batter seen from behind, weight kept back, bat finishing low after guiding an outside pitch the other way; one baseball shoots on a low line over the infield into right field, a blurred infielder diving in vain.
```

## 06.png  6番 近藤健介 / 構え
```
Player card (keep identical in every picture of this player): left-handed batter, compact solid build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: mid 20s, slim face, sweat on the forehead, determined look.
View from the third-base side at chest height: the batter in his stance, face in sharp focus under the helmet brim, eyes fixed on the pitcher, bat upright above his left shoulder, both hands on the handle. Catcher and umpire crouched behind home plate, out of focus.
```

## 06_2.png  6番 近藤健介 / 打った瞬間
```
Player card (keep identical in every picture of this player): left-handed batter, compact solid build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: mid 20s, slim face, sweat on the forehead, determined look.
Telephoto view from the third-base side, framed from helmet to knees: the moment of contact, eyes locked on the ball, jaw set, arms extended, the bat barrel meeting one baseball out in front of home plate, dirt spraying from the cleats, slight motion blur only at the bat tip.
```

## 06_3.png  6番 近藤健介 / 鋭い打球
```
Player card (keep identical in every picture of this player): left-handed batter, compact solid build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: mid 20s, slim face, sweat on the forehead, determined look.
View from behind home plate: the batter seen from behind finishing his swing as one baseball shoots on a low line toward the outfield gap, blurred infielders turning to chase.
```

## 07.png  7番 宮﨑敏郎 / 構え
```
Player card (keep identical in every picture of this player): right-handed batter, stocky build, helmet with a single ear flap on the left ear, black batting gloves, natural-wood bat. He bats from the third-base side of home plate with his left shoulder toward the pitcher; on the bat handle his left hand is the lower hand, next to the knob. Fictional face: late 30s, veteran, crow's feet, steady gaze.
View from the first-base side at chest height: the batter in his stance, face in sharp focus under the helmet brim, eyes fixed on the pitcher, bat upright above his right shoulder, both hands on the handle. Catcher and umpire crouched behind home plate, out of focus.
```

## 07_2.png  7番 宮﨑敏郎 / 打った瞬間
```
Player card (keep identical in every picture of this player): right-handed batter, stocky build, helmet with a single ear flap on the left ear, black batting gloves, natural-wood bat. He bats from the third-base side of home plate with his left shoulder toward the pitcher; on the bat handle his left hand is the lower hand, next to the knob. Fictional face: late 30s, veteran, crow's feet, steady gaze.
Telephoto view from the first-base side, framed from helmet to knees: the moment of contact, eyes locked on the ball, jaw set, arms extended, the bat barrel meeting one baseball out in front of home plate, dirt spraying from the cleats, slight motion blur only at the bat tip.
```

## 07_3.png  7番 宮﨑敏郎 / 流し打ち
```
Player card (keep identical in every picture of this player): right-handed batter, stocky build, helmet with a single ear flap on the left ear, black batting gloves, natural-wood bat. He bats from the third-base side of home plate with his left shoulder toward the pitcher; on the bat handle his left hand is the lower hand, next to the knob. Fictional face: late 30s, veteran, crow's feet, steady gaze.
View from behind home plate: the batter seen from behind, weight kept back, bat finishing low after guiding an outside pitch the other way; one baseball shoots on a low line over the infield into right field, a blurred infielder diving in vain.
```

## 08.png  8番 阿部慎之助 / 構え
```
Player card (keep identical in every picture of this player): left-handed batter, big solid build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: late 20s, short black hair, clean-shaven, sharp jawline.
View from the third-base side at chest height: the batter in his stance, face in sharp focus under the helmet brim, eyes fixed on the pitcher, bat upright above his left shoulder, both hands on the handle. Catcher and umpire crouched behind home plate, out of focus.
```

## 08_2.png  8番 阿部慎之助 / 打った瞬間
```
Player card (keep identical in every picture of this player): left-handed batter, big solid build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: late 20s, short black hair, clean-shaven, sharp jawline.
Telephoto view from the third-base side, framed from helmet to knees: the moment of contact, eyes locked on the ball, jaw set, arms extended, the bat barrel meeting one baseball out in front of home plate, dirt spraying from the cleats, slight motion blur only at the bat tip.
```

## 08_3.png  8番 阿部慎之助 / 本塁打
```
Player card (keep identical in every picture of this player): left-handed batter, big solid build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: late 20s, short black hair, clean-shaven, sharp jawline.
Low angle from behind home plate: the batter seen from behind in a full follow-through, bat finishing over his right shoulder, one small white baseball flying high against the black night sky and floodlight glare, blurred crowd rising to its feet.
```

## 09.png  9番 秋山翔吾 / 構え
```
Player card (keep identical in every picture of this player): left-handed batter, lean athletic build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: early 30s, light stubble, thick eyebrows, calm eyes.
View from the third-base side at chest height: the batter in his stance, face in sharp focus under the helmet brim, eyes fixed on the pitcher, bat upright above his left shoulder, both hands on the handle. Catcher and umpire crouched behind home plate, out of focus.
```

## 09_2.png  9番 秋山翔吾 / 打った瞬間
```
Player card (keep identical in every picture of this player): left-handed batter, lean athletic build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: early 30s, light stubble, thick eyebrows, calm eyes.
Telephoto view from the third-base side, framed from helmet to knees: the moment of contact, eyes locked on the ball, jaw set, arms extended, the bat barrel meeting one baseball out in front of home plate, dirt spraying from the cleats, slight motion blur only at the bat tip.
```

## 09_3.png  9番 秋山翔吾 / 好守備
```
Player card (keep identical in every picture of this player): left-handed batter, lean athletic build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: early 30s, light stubble, thick eyebrows, calm eyes.
Defensive highlight: an outfielder in the same uniform with a cap instead of a helmet, seen from behind, leaping at the plain dark-green outfield wall with his glove fully extended toward one fly ball. Frozen at the peak of the action.
```

## 10.png  代打 川端慎吾 / 登場
```
Player card (keep identical in every picture of this player): left-handed batter, lean athletic build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: mid 20s, round face, short cropped hair, focused eyes.
Front low-angle view: the batter walks from the dugout toward home plate as a pinch hitter, bat resting on his shoulder, calm determined face lit by the floodlights, blurred teammates and crowd behind him.
```

## 10_2.png  代打 川端慎吾 / 打った瞬間
```
Player card (keep identical in every picture of this player): left-handed batter, lean athletic build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: mid 20s, round face, short cropped hair, focused eyes.
Telephoto view from the third-base side, framed from helmet to knees: the moment of contact, eyes locked on the ball, jaw set, arms extended, the bat barrel meeting one baseball out in front of home plate, dirt spraying from the cleats, slight motion blur only at the bat tip.
```

## 10_3.png  代打 川端慎吾 / 鋭い打球
```
Player card (keep identical in every picture of this player): left-handed batter, lean athletic build, helmet with a single ear flap on the right ear, black batting gloves, natural-wood bat. He bats from the first-base side of home plate with his right shoulder toward the pitcher; on the bat handle his right hand is the lower hand, next to the knob. Fictional face: mid 20s, round face, short cropped hair, focused eyes.
View from behind home plate: the batter seen from behind finishing his swing as one baseball shoots on a low line toward the outfield gap, blurred infielders turning to chase.
```

## 11.png  先発 上原浩治 / 振りかぶる
```
Player card (keep identical in every picture of this player): right-handed pitcher, tall lean build, plain cap (no helmet), leather glove on his left hand, throws with his right arm. Fictional face: mid 30s, weathered tan skin, strong brow, short beard.
Telephoto view from behind home plate, over the blurred catcher's shoulder: the starting pitcher on the mound at the top of his leg lift, left knee raised to the belt, eyes staring at the target over his glove, face in sharp focus under the cap brim.
```

## 11_2.png  先発 上原浩治 / リリース
```
Player card (keep identical in every picture of this player): right-handed pitcher, tall lean build, plain cap (no helmet), leather glove on his left hand, throws with his right arm. Fictional face: mid 30s, weathered tan skin, strong brow, short beard.
Low rear three-quarter view: the pitcher at the release point, long stride, left foot planted, right arm fully extended forward, one baseball just leaving his right fingertips, dirt flying from the mound. 1/4000s, frozen perfectly sharp.
```

## 11_3.png  先発 上原浩治 / 奪三振
```
Player card (keep identical in every picture of this player): right-handed pitcher, tall lean build, plain cap (no helmet), leather glove on his left hand, throws with his right arm. Fictional face: mid 30s, weathered tan skin, strong brow, short beard.
Front low-angle view: the pitcher steps off the mound roaring with his right fist clenched in a fist pump, face full of emotion, floodlight flare behind.
```

## 12.png  中継ぎ 宮西尚生 / 振りかぶる
```
Player card (keep identical in every picture of this player): left-handed pitcher, tall lean build, plain cap (no helmet), leather glove on his right hand, throws with his left arm. Fictional face: late 20s, narrow eyes, high cheekbones, clean-shaven.
Telephoto view from behind home plate, over the blurred catcher's shoulder: the relief pitcher on the mound at the top of his leg lift, right knee raised to the belt, eyes staring at the target over his glove, face in sharp focus under the cap brim.
```

## 12_2.png  中継ぎ 宮西尚生 / リリース
```
Player card (keep identical in every picture of this player): left-handed pitcher, tall lean build, plain cap (no helmet), leather glove on his right hand, throws with his left arm. Fictional face: late 20s, narrow eyes, high cheekbones, clean-shaven.
Low rear three-quarter view: the pitcher at the release point, long stride, right foot planted, left arm fully extended forward, one baseball just leaving his left fingertips, dirt flying from the mound. 1/4000s, frozen perfectly sharp.
```

## 12_3.png  中継ぎ 宮西尚生 / 奪三振
```
Player card (keep identical in every picture of this player): left-handed pitcher, tall lean build, plain cap (no helmet), leather glove on his right hand, throws with his left arm. Fictional face: late 20s, narrow eyes, high cheekbones, clean-shaven.
Front low-angle view: the pitcher steps off the mound roaring with his left fist clenched in a fist pump, face full of emotion, floodlight flare behind.
```

## 13.png  抑え 佐々木主浩 / 振りかぶる
```
Player card (keep identical in every picture of this player): right-handed pitcher, tall broad build, plain cap (no helmet), leather glove on his left hand, throws with his right arm. Fictional face: early 30s, square face, short hair, slight sunburn.
Telephoto view from behind home plate, over the blurred catcher's shoulder: the closer on the mound at the top of his leg lift, left knee raised to the belt, eyes staring at the target over his glove, face in sharp focus under the cap brim.
```

## 13_2.png  抑え 佐々木主浩 / リリース
```
Player card (keep identical in every picture of this player): right-handed pitcher, tall broad build, plain cap (no helmet), leather glove on his left hand, throws with his right arm. Fictional face: early 30s, square face, short hair, slight sunburn.
Low rear three-quarter view: the pitcher at the release point, long stride, left foot planted, right arm fully extended forward, one baseball just leaving his right fingertips, dirt flying from the mound. 1/4000s, frozen perfectly sharp.
```

## 13_3.png  抑え 佐々木主浩 / 奪三振
```
Player card (keep identical in every picture of this player): right-handed pitcher, tall broad build, plain cap (no helmet), leather glove on his left hand, throws with his right arm. Fictional face: early 30s, square face, short hair, slight sunburn.
Front low-angle view: the pitcher steps off the mound roaring with his right fist clenched in a fist pump, face full of emotion, floodlight flare behind.
```
