# 引き継ぎ書(もしもシリーズ/連続テレビ劇場 VIVANT)

次に担当する Claude 向け。まずこの文書、次に `PLAN.md`、`RESEARCH.md`、`.claude/skills/moshimo-shorts/SKILL.md` を読む。

## 目的
ドラマ『VIVANT』を別の時代・作風に置き換える縦長ショート(60秒)を量産し、新しい YouTube チャンネルで公開する。主軸は「昭和のテレビ初期」風。

## 利用者が決めたこと(経緯の順)
1. 最初は「Jingle Bells × VIVANT」の曲と映像 → 可愛い等身の低い15人のキャラ動画を作った(`legacy/`)。
2. 参考動画(他の人の Shorts「もし90年代深夜アニメだったら?」)を見て方針転換。**「もしも〇〇だったら」シリーズ**にする。
3. 「昭和のテレビ初期」版を「めちゃくちゃいい」と評価。**60秒**にする。
4. チャンネル名は最初 VIVANT を昭和風にもじった「美伴徒(ビバント)」だった → 後に**正式名称「連続テレビ劇場 VIVANT」**に変更(題字・説明・丸画像・バナーとも)。
5. 登場人物は最初は漢字の当て字 → 後に**全員原作の正式名称**に変更(`channel/character_names.json`)。提供の札の当て字だけ残す。
6. 音声は**日本の公共放送のアナウンサー風ナレーション**。
7. サムネも作る。ショートからどんどん作る。スキル化・シリーズ化する。
8. チャンネルの作成操作は利用者が行う。

## できているもの
| 種類 | 場所 |
|---|---|
| 60秒「昭和のテレビ初期」(無音) | `out/showa_tv_shoki.mp4`、サムネ `_thumb.jpg`、縦サムネ `_cover.jpg` |
| 60秒「90年代深夜アニメのクリスマス回」(無音) | `out/anime90_xmas.mp4` ほか |
| チャンネルの丸アイコン・バナー | `channel/icon_800.png`、`channel/banner_2560x1440.jpg` |
| LINE アイコン15人分(640x640) | `channel/line_icons/`、一覧 `channel/line_icons_ichiran.jpg` |
| 動画を作る仕組み | `make_short.py` と `episodes/*.json` |
| 旧版(15人が跳ねる横長動画、切り抜き済みキャラ) | `legacy/` |

Suno 上の音(ファイルは未取得):
- ナレーション第一回 2 テイク: https://suno.com/song/485494f3-21c9-4bd8-b811-6f37b0ee998a / https://suno.com/song/874ddb0c-5b88-4729-b094-cd84271676f4
- 主題歌「別班の男」2 テイク: https://suno.com/song/29431f3a-653e-4dba-87e5-7d580a9a3cb0 / https://suno.com/song/b65db58e-9fdf-4115-a4bb-58d356240dbd
- Jingle Bells 壮大版 2 テイク: https://suno.com/song/5d754322-ccff-436a-b78a-2b84b8a5b3b0 / https://suno.com/song/1ac6396f-5ede-45c7-80d7-42fbc927e623

## 止まっていること(利用者の返事待ち)
- **音のダウンロード**: Suno は 1 曲ごとにダウンロード用クレジットを 1 使う(残り 14)。使ってよいかの返事をまだもらっていない。返事があれば `audio-download` を `confirm: true` で呼び、動画に重ねる。
- **絵のクレジット**: Suno の映像用クレジットは残り 0。新しい場面の絵は追加購入まで作れない(https://suno.com/pricing/visuals)。vidIQ も残り 5 で動画生成は不可。
- **第2期・劇場版の内容**: 検索の要約しか取れていない。記事本文は接続先の制限で読めない。

## 守ること
- 実在の俳優の顔に似せない。役・服装・小道具・当て字の名前で伝える。
- 公式ロゴ、実際の映像、実際の劇伴は使わない。「ドラマに出てくる曲を全部作る」という依頼は、劇伴の再現ではなく場面ごとのオリジナル曲で応える。
- 「ラストクリスマス」など著作権が生きている曲は、Suno での再現が拒否されやすく、収益も権利者に行く。
- 題名に「VIVANT」を入れると公式と誤認されるおそれがある、と利用者に伝え済み。入れるかどうかは利用者の判断。
- クレジットを使う前に、使う数と残高を伝える。

## 環境の注意
- 接続先は許可制。`cdn1.suno.ai` は通る。YouTube は許可を足したが、取得操作が安全確認で止められた。一般の記事サイトは読めない(検索は使える)。
- 日本語の書体は IPA P ゴシックのみ。太字は縁取りで代用している。
- 白黒版はノイズ処理のため描き出しに数分かかる。

## 次にやること
1. 利用者の許可が出たら、ナレーションと主題歌を落として 2 本に音を付ける。
2. チャンネル開設後、説明文とキーワードを渡す(`PLAN.md`)。
3. クレジットが足されたら、第二回「もう一人の自分」から順に作る。

## 追記(キャラクター作り直し)
- ユーザー指示: キャラは全員「昭和の白黒テレビ実写風」(チャンネル丸画像と同じ作風)で統一。名前は全員漢字の当て字。
- 元絵: `assets/cast/01.png`〜`15.png`(1024角)。Figma の画像生成で作成(Suno Visuals・Canva・vidIQ は残高なし)。
  Figmaファイル「美伴徒 キャラクター」 https://www.figma.com/design/rsUNXDWtXqIqVxezaxptg0
- `python3 channel/make_cast.py` で LINEアイコン15枚・一覧・チャンネル丸画像を再生成。名前は同スクリプト内 CAST と `channel/character_names.json`。
- 当て字(確定): 能義(のぎ) 乃佐喜(のざき) 香流 銅鑼夢 若美音 野虎流(のこる) 辺輝 九炉守 陳義守(ちんぎす) 逢多 志麗 千夢 邪魔元 馬虎良可 真情 / 別人格 絵風
- プロンプト共通部: "Black-and-white still from a late-1950s Japanese television drama, grainy film look, plain pale studio backdrop. Waist-up portrait of … Soft studio lighting, slightly soft focus, vintage broadcast feel. No text, no logos. Invented face, not based on any real person."
- 次: この15人の絵で第一回動画の場面も差し替える(現状の動画は旧場面絵+新しい名前の字幕)。
