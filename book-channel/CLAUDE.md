# 本の紹介チャンネル（ショート動画）

作り方は `book-channel-studio`、進め方は `video-control-tower` の司令塔。進行表は `board.json`、使った型の台帳は `ledger.json`。

## 決まり
- 細かい確認はしない。追加のお金がかかる時と、公開する時だけ本人に聞く
- 台本OK・公開OKは、本人の返事の言葉がある時だけ進める
- **先にワンショットを見せる（本人の決まり）**：全部できる前に、まず1場面だけ（5〜10秒、声と音つき）仕上げて携帯に送る。長編動画では必ずこれを最初にやり、本人の返事を見てから残りを作る。直しの時も、大きく変えるなら同じ
  - 送り方：縦720×1280くらいの軽いmp4にして `SendUserFile`（display: render）で送る。携帯でそのまま再生できる
- **進める前に必ず一度見せる**（本人「る前に必ず一回見せて」、別の会話からの伝言）：全場面を入れ替える前に1場面、投稿・予約の前に完成版を見せて、本人のOKを待つ
- **型を作らない。本ごとに全く新しい形で作る（本人の決まり）**：「型を作らずに、次の本のタイトルに沿って全く新しい形で、分かりやすくその本の中身に合ったキャラクターや形を作りながら作成していく」
  - 次の本では、キャラ・絵の作り・舞台・たとえ・場面の並び・曲・字幕の見た目を、その本の題名と中身から考え直す。きぐるみのクッキーは『80代になると〜』だけのもの。使い回さない
  - 始める前に `ledger.json` を見て、前の回と似ていないか確かめる。使い回してよいのは裏方の道具だけ（書き出し、声を聞き取りやすくする処理、音の大きさの検査）
  - 残すのは「聞き取りやすい」「わかりやすい」「先に1場面を見せる」と、下のナレーションの声
- **いちばん強い場面を最初に置いて、一気に引きつける（本人の決まり）**：「動画は一番最初に一番インパクトの強いものを持ってくる。で、一気に引きつける。ような構成がいいです。」（2026-12-24）。本の紹介や前置きから始めない。0秒から声と絵を同時に出す
- **テンポは速めに（本人の決まり）**：「動画のテンポが若干遅いように感じます」（2026-12-24、間を入れて1分232字だった本編への言葉）。文と文の間は0.3秒前後に詰める。大事なひと言の前だけ間を残す
- **ナレーションの声は全作で同じ（本人の決まり）**：「喋りに関しては、2作目、3作目、4作目をみんな同じにしようと考えている」「真面目で、一生懸命で、可愛い、綺麗な声」「後で顔写真付きの、チャンネルのやつも作るんで、応援したくなるような綺麗な声」
  - キャラ・絵・舞台・曲は本ごとに新しくするが、語り手の声と話し方の頼み方は変えない。登場人物のセリフ（おばあちゃん等）は本ごとに別の声でよい
  - **決定：C「やわらかい声・一生懸命」**（本人「c」、2026-12-23）。vidIQ の声 Kyoko（ID `4lOQ7A2l7HPuG7UIHiKA`）。頼み方は、最初の文に `[sincere, earnest young woman doing her best, sweet clear voice, natural pace]`、その後の文は `[sincere, 気持ち]`（例 `[sincere, warm]`・`[sincere, heartfelt]`・`[bright, earnest]`）。全部の文に sincere を入れると声の調子がそろう
  - 録り方：`mcp__vidIQ__vidiq_voiceover_generate` の `dialogue`（100文字1クレジット）。話者2人以上が必要で、1人に偏ると断られるので、もう1人に登場人物のセリフを読ませる。1本ぶんで約8クレジット
- 置き場所のリポジトリは誰でも見られる。台本・声の音声ファイル・プログラムは保存してよい（本人「保存していい」、2026-12-23）。動画と画像は入れていない（入れる時は聞く）。次の本の台本を公開前に保存する時も、先にひとこと聞く
- 本人の好み：50万部級で題名が強烈な最近の本／アニメーション動画／とにかくわかりやすい／ナレーションはとにかく聞き取りやすく／サムネは美人の写真風（画像はChatGPTで作る。自動で作れない時はプロンプトを渡す）
- 部数・順位・著者の言葉は、出版社や記事の原文で確かめてから使う

## ショートから本編へつなぐ（本人「ショートから長編動画にひったぱってこれるようにする」、2026-12-23）
- どの本も、横長の本編（7〜10分が目安）とショートを組にする。ショートは1本で満足できるように話を終え、そのあと「もうひとつ大きな問い」を出し、答えの形だけ影で見せて「答えは、本編で」と画面に出す。声では「続きは本編で」と言わない。本編は、その問いの続きから始める
- 押せる道は、ショートの「関連動画」（チャンネル名の下に出る）。YouTube Studio → コンテンツ → ショート → 関連動画。本編を先に公開しておく。上級者向け機能が使えるチャンネルだけ（公式ヘルプ support.google.com/youtube/answer/14075157 で確認）
- 3本目の本編は、台本・声・プログラムをGitHubに保存してよい（本人「お願い」、2026-12-23。残りの制作と、声に約30〜40クレジット使うことも同じ返事でOK）

## いまの場所
1. 『80代になるとたいていボケるか死ぬ。』3Dアニメショート: **第4版（おじいちゃん・おばあちゃんのキャラ・声C・約57秒）で完成。本人のOKあり（「これがいい！」）**（`ep002_80dai/short01/out/ep002_80dai_short01_v4.mp4`、携帯用 `v4_phone.mp4`）。投稿・予約はまだ（する前に必ず聞く）。前の版は `…_v3.mp4`・`ep002_80dai_short01.mp4`
   - 決まったこと：キャラは **きぐるみ**（本人「きぐるみのキャラで進めて」）で、80代らしい可愛いおじいちゃん・おばあちゃん（本人「可愛いおじいちゃんとおばあちゃんっていう感じです」）。声は上の「決定：C」。声は本人の「c」
   - 第4版の作り：声の組み合わせ `voice_v4.json`（録音は `voice/real/maji1・c2・gma2`）→ `warp.json`・`voice/voice_full.wav`。第3版の対応表は `warp_v3.json`、声は `voice/voice_b.wav`
   - 途中で送った見本：`out/sample_ojii_obaa.mp4`（新しいキャラ）、`out/sample_voice_nama.mp4`（憎たらしい声。取りやめ）、`out/sample_voice_maji.mp4`（いまの声を選んだ聞き比べ）
2. 写真: チャンネルの顔写真・バナー・各サムネのプロンプトを `photo_prompts.md` にまとめて送付（本人「サムネなど全ての写真の、プロンプト」、2026-12-23）。本人がChatGPTで画像を作る → 届いたら題名の文字を入れて仕上げる
3. **3本目『THE LET THEM THEORY「放っておこう」』**（本人「e」、2026-12-23）：見本を見せて本人「お願い」（続きも全部作る・台本などのGitHub保存、どちらも）→ 第1版（56秒、`out/ep003_letthem_short01.mp4`）を送付 → 本人「ショートから長編動画にひったぱってこれるようにする」→ 第2版（67秒、終わりを本編へつなぐ形に。`out/ep003_letthem_short01_v2.mp4`）と、本編の始まりの見本（横長36秒）を送付 → 本人「お願い」（本編の残りも最後まで作る・声のクレジット・台本などのGitHub保存、全部OK）→ **本編の第1版（横長・7分00秒、`ep003_letthem/long01/out/ep003_letthem_long01.mp4`、携帯用 `…_phone.mp4`）を送付、本人の返事待ち**。投稿・予約はする前に必ず聞く
   - たとえ：他人のひと言＝糸のついた吹き出しの風船。にぎるほど動けなくなり、手を放すと両手が空いて、自分の花に水をやれる（レット・ゼム＝放っておこう → レット・ミー＝自分がやる）。このたとえは動画のオリジナルで、本に出てくるものではない
   - 使わないこと：「著者が考えた言葉」とは言わない（同じ題の詩を先に書いた人がいて、もめている）。「2025年に一番売れた」も出どころが弱いので使わない。使う数字は「世界1,100万部」（紀伊國屋書店の商品ページ本文「全世界1100万部突破」で確認）
   - 本の裏付けは、紀伊國屋書店・あさ出版の商品ページと melrobbins.com（本のページ、家族の回 episode-237）で読める。レット・ミーの日本語版の言い方は「私はこうしよう」
4. **その次は『科学的に証明された すごい習慣大百科』**（本人「fはその次」、2026-12-23）。82万部超（電子含む、日販の発表）、2026年の年間総合1位、2025年7月・SBクリエイティブ
   - 選ばれなかった候補：DIE WITH ZERO（84万部）、ケーキの切れない非行少年たち（79万部）、スマホ脳（74万部）、同志少女よ、敵を撃て（50万部）、「繊細さん」の本（60万部）、死にたいけどトッポッキは食べたい（著者が2025年に亡くなっているので、軽く扱えない）
   - 部数は検索結果で見た数字。作る前に出版社の原文で確かめる（いまのネットワーク設定では shinchosha.co.jp・nikkei.com・tohan.jp・prtimes.com などが読めない。diamond.jp・bunshun.jp は読める）
5. 『嫌われる勇気』（ep001）と『山月記』は没。引きずらない

## ショートの作り直し（`ep002_80dai/short01/` で）
- 準備: `npm i`。`sfx/` は git に入れていない（vidIQ の効果音検索で取り直す。名前は `audio.py` の `fx(...)`）
- 声を直す: `python3 voicereal.py voice_v4.json` → `voice/voice_full.wav`・`warp.json`（声の時刻⇔場面の時刻の対応。動き・字幕・効果音・曲がこれで声に合う）。`timing.json` は場面側の時刻で、もう変えない。元の録音は `voice/real/*.mp3`（48kHzモノラルのwavに直して使う）。第3版の声は `voice_b.py`
- 試し描き: `node render.js stills 3.0,12.2` → `tmp/st/`
- 書き出し: `python3 music.py` → `python3 audio.py` → `WARP=warp.json OUT=tmp/full4 S=1 node render.js video`（約7分、裏で動かす）→ `D=tmp/full4 O=out/ep002_80dai_short01_v4.mp4 sh finish.sh`
- 曲には `apt-get install fluidsynth fluid-soundfont-gm`（FluidR3、MITライセンス）が要る。Sunoは無料プランで商用に使えないので使わない
- 声の聞き取りやすさ: `audio.py` が、どの言葉でも声が曲・効果音より13dB以上大きくなるように自動で下げる
- キャラ見本: 表は `node rows.js`、動画は `PAGE=chara.html OUT=tmp/ch S=.667 node render.js video`
- きぐるみは `kigu.js`（`world.js` の Cookie と同じ呼び方）。`K=0 node render.js ...` で前のクッキーにもどせる。区間だけ描く: `SEG=0,1,2,3 OUT=tmp/kg S=.667 node render.js video`
- 60代〜80代のキャラは `cast.js`（見た目の設定）と `kigu.js` の `elder`（しわ・たれ目・白い眉とひげ・はげ頭・老眼鏡・腹巻き・ショール・割烹着・つえ・曲がった腰）。`rest:1`＝つえをついて立つ、`cane:1,cd:[x,y,z]`＝つえを持ってその向きに振る。見た目だけ確かめる：`PAGE=look.html OUT=tmp/lk node render.js stills 0,1,2,3,0.5`
- **人らしい声のやり方**：漢字かな交じりの話し言葉で書き、`[natural, relaxed, quick conversational pace]` のように話し方を頼む。録った声は言葉の切り貼り・速さ変更・圧縮をしない（それがAIっぽさの元）。息つぎと間はそのまま残し、場面のほうを声に合わせる。`voicereal.json`（どの録音のどこを使うか）→ `python3 voicereal.py [組み合わせ.json]` → `sh voicereal.sh 場所 出力 A B …`。憎たらしい声の組み合わせは `voicenama.json`（頼み方は `[professional anime voice actress, crystal clear voice, smug and teasing]` など）。言葉の出だし探しは `envshow.py`、声の高さと澄み具合は `voicefeat.py`。録音は `voice/real/`。おばあちゃんは Kyoko の `[grumpy grandma, deep raspy voice, fast]` を回転0.94で低くしたもの
- 声の見本: `python3 voicetest.py`（同じ文を3つの声で。声の時刻に動き・字幕・効果音を合わせる対応表 `WARP` を作る）→ `WARP=tmp/vt/A.json OUT=tmp/vt/A node render.js video` → `sh voicetest.sh`。声を替える時は場面側の時刻を直さず、この対応表で合わせる
- 中身: `world.js`＝クッキーなどの部品、`world2.js`＝背景・集中線・贈り物の箱、`scene.html`＝場面・字幕・カメラ、`music.py`＝楽譜、`audio.py`＝声・曲・効果音のまとめ

## 3本目の作り直し（`ep003_letthem/short01/` で）
- 2Dの動くまんが。`toon.js`＝主人公ハナ・風船・手・花、`toon2.js`＝本・時計・携帯・うきわ、`scene.html`＝場面と字幕（時刻は声の時刻そのまま。対応表はいらない）、台本は `daihon.md`
- 声：`voice/one1.mp3`（0秒から）と `voice/two1.mp3`（27.35秒から）を、切り貼りせずそのまま置く。先に `ffmpeg -i voice/one1.mp3 -ac 1 -ar 48000 voice/one1.wav`（two1も同じ）。声の区切りは `python3 voicechk.py voice/two1.wav`
- 第2版の終わり（51.3秒から）の声は `voice/end1.mp3`、絵は `toon3.js` と `scene.html` の Z1〜Z4
- `python3 music.py` → `python3 audio.py` → `OUT=tmp/full S=1 node render.js video`（約1〜2分）→ `O=out/ep003_letthem_short01_v2.mp4 P=out/ep003_letthem_short01_v2_phone.mp4 sh finish.sh`。一部だけ描き直す時は `SEG=13,14`（2.5秒ずつ）
- `sfx/` は git に入れていない。名前と元の効果音は `sfx.json`（vidIQ の効果音検索で取り直す）

## 3本目の本編の作り直し（`ep003_letthem/long01/` で）
- **第2版（見本を送って本人の返事待ち）**：`python3 retime.py`（録音はそのまま、無音だけ短くして速さを5%上げ、いちばん強い場面を頭に置いた声 `voice/n_*.wav`・`cues.json`・`cues.js` を作る。`rubberband-cli` が要る）→ `music_full.py` → `audio_full.py` → 書き出し。新しい出だしの絵は `hook.js`。全体は5分46秒になる。第1版の時刻は `cues_v1.json`。見本は `out/ep003_letthem_long01_v2_mihon.mp4`（頭から1章の終わりまで、77秒）
- 台本は `daihon.md`（公開の時の題名・概要欄の案も）、録音の元は `serifu.json`。声は `voice/open1.mp3`（0秒から）と `voice/p_a〜p_h.mp3`。切り貼りせず、録音ごとに `cues.json` の `parts` の時刻へそのまま置く。声に使ったのは合計40クレジット（本人のOKの上限ちょうど。録り直すなら聞く）
- 声の時刻：`python3 align.py` → `cues_v1.json`・`cues_v1.js`（wavもここで作る。`open1.wav` だけは `ffmpeg -i voice/open1.mp3 -ac 1 -ar 48000 voice/open1.wav`）
- 絵：`main.html` がまとめ役。`open.js`＝始まり、`body1.js`・`body2.js`＝章ごとの場面、`kit.js`・`toon4.js`＝部品、`cuts.js`＝場面の並びと字幕。一覧で見る：`rm -f tmp/sheet_*; node sheet.cjs '場面名' .35,.88 3x4`
- 音：`python3 music_full.py`（曲）→ `python3 audio_full.py`（声・曲・効果音。約30秒）。中で `music.py`・`audio.py`（見本36秒ぶん）を読む。効果音の名前は `sfx.json` と `../short01/sfx.json`（vidIQ の検索で取り直す。無料）
- 書き出し：`ROOT=$(cd ..;pwd) PAGE=long01/main.html OUT=tmp/full S=1 node ../short01/render.js video`（約7分、裏で動かす。一部だけは `SEG=番号`、2.5秒ずつ）→ `O=out/ep003_letthem_long01.mp4 P=out/ep003_letthem_long01_phone.mp4 sh finish.sh` → `python3 verify.py out/ep003_letthem_long01.mp4`
