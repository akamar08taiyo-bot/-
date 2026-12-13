#!/usr/bin/env python3
"""YouTube登録シート(youtube_touroku.html)を作る。投稿SEO部(.claude/skills/youtube-seo)の決まりに沿って VIDS を書き換えて実行する。"""
import html
CAST="乃木憂助/野崎守/柚木薫/ドラム/ジャミーン/ノコル/ノゴーン・ベキ(乃木卓)/黒須駿/チンギス/太田梨歩/櫻井里美/長野利彦/山本巧/バトラカ/新庄浩太郎"
NOTE=f"""※非公式ファンメイドです。TBS・番組公式とは関係ありません。
※映像はAIで生成した架空の人物で、実在の俳優の方々の映像ではありません。
原作:TBS 日曜劇場『VIVANT』

登場人物:{CAST}"""
CH_DESC="""もしも、あの『VIVANT』(ヴィヴァン)が「昭和三十三年の白黒テレビ」で放送されていたら?

連続テレビ劇場「VIVANT」は、ドラマ・映画『VIVANT』の名場面・総集編・予告を、昭和の白黒テレビドラマふうに作り直すショート動画のチャンネルです。

■ 登場人物は原作どおりの名前で登場
乃木憂助/野崎守/柚木薫/ドラム/ジャミーン/ノコル/ノゴーン・ベキ/黒須駿/チンギス ほか

■ このチャンネルの決まり
・ドラマ・映画本編の実際の場面だけを題材にしています
・映像はAIで作った架空の人物です(実在の俳優の方々の映像ではありません)
・TBS・番組公式とは関係のない、非公式のファンメイドです

■ 更新
新作ショートを毎日 朝7時と夜7時に公開します。

あなたの推しは誰ですか? 昭和化してほしい場面はコメントで教えてください。"""
CH_NAME='連続テレビ劇場 VIVANT'
CH_KW='VIVANT ヴィヴァン ビバント vivant 連続テレビ劇場 "VIVANT 総集編" "VIVANT 考察" "映画VIVANT" 別班 日曜劇場 もしもシリーズ 昭和レトロ 白黒テレビ ドラマ パロディ AI映像 ショート'
PL1_NAME='VIVANT 昭和三十三年版|連続テレビ劇場(全話)'
PL1_DESC='もし『VIVANT』が昭和三十三年の白黒テレビで放送されていたら? 連続テレビ劇場「VIVANT」の全ショートを公開順に。※非公式ファンメイド/映像はAIで作った架空の人物です。'
# もう一つのチャンネルへのリンク。URLが決まったら OTHER_URL に入れて実行し直す(空のあいだは説明に入らない)
OTHER_LABEL="▼ もう一つのチャンネルはこちら"
OTHER_URL="https://www.youtube.com/@duskandmellow"
LINK=f"\n\n{OTHER_LABEL}\n{OTHER_URL}" if OTHER_URL else ""
BASE="VIVANT,ヴィヴァン,ビバント,vivant"
STYLE="別班,日曜劇場,もしもシリーズ,昭和レトロ,白黒テレビ,連続テレビ劇場,AI映像,パロディ"
# 作風が違う動画は、企画・作風のタグを差し替える(白黒でない動画に「白黒テレビ」を付けない)
STYLE_FOR={"anime80_movie_yokoku.mp4":"別班,日曜劇場,もしもシリーズ,昭和レトロ,AI映像,パロディ","anime80_gekitou.mp4":"別班,日曜劇場,もしもシリーズ,昭和レトロ,AI映像,パロディ","tier_vivant.mp4":"別班,日曜劇場,AI映像","cards_vivant.mp4":"別班,日曜劇場,AI映像",**{f"cards_{t}.mp4":"別班,日曜劇場,AI映像" for t in ["B","A","S","SS","SSS"]}}
# (見出し, ファイル, 曲, タイトル, 説明の先頭, ハッシュタグ, 中身のタグ)
# ショートではない通常の動画(横長・3分超)。投稿の手順が違う(Studioで曲を付ける・サムネを入れる)。値はサムネのファイル名
LONG={"cards_vivant.mp4":"cards_vivant_thumb.jpg"}
CTA="▶ 毎日 朝7時と夜7時に新作ショート。チャンネル登録で、VIVANTの名場面を昭和の白黒テレビで振り返れます。"
# (見出し, ファイル, 曲, タイトル, 説明の先頭, ハッシュタグ, 中身のタグ)  ※並びは作った順。投稿順は make_upload_sets.py の ORDER
VIDS=[
("① 映画 予告篇(60秒)","showa_movie_yokoku.mp4","別班儀礼曲",
 "【ネタバレあり】映画VIVANT 予告|残された謎【昭和33年に公開されていたら】",
 "※映画『VIVANT』の結末に触れる「残された謎」が最後に出ます。未見の方はご注意ください。\n映画VIVANT(ヴィヴァン)の予告を、昭和の映画館でかかる劇場予告篇ふうに。核融合をめぐる争い、「世界中に散らばった謎を解け。」\nもしVIVANTが昭和の作品だったら?という「もしもシリーズ」。",
 "#VIVANT #映画VIVANT #Shorts #VIVANT考察 #昭和レトロ",
 "映画VIVANT,VIVANT 映画,VIVANT 予告,VIVANT 映画 ネタバレ,VIVANT 映画 考察,VIVANT 映画 結末,VIVANT 考察,劇場版VIVANT,乃木憂助,野崎守,柚木薫,ドラム,核融合"),
("② 黒須編(60秒)","showa_kurosu.mp4","別班儀礼曲",
 "【ネタバレあり】VIVANT 黒須編|山本・バルカ・拉致と救出【昭和33年にVIVANTが放送されていたら】",
 "※VIVANT第2期(続編)の内容に触れます。未見の方はご注意ください。\nVIVANT(ヴィヴァン)を、別班の黒須を主役にまとめた「黒須編」です。山本の始末、バルカで乃木に撃たれた日、テントでの拘束、そして続編でシンシーに拉致され、乃木に救出されるまで。\nもしVIVANTが昭和三十三年の白黒テレビで放送されていたら?という「もしもシリーズ」。",
 "#VIVANT #黒須 #Shorts #別班 #昭和レトロ",
 "VIVANT 黒須,黒須駿,黒須,VIVANT 別班,VIVANT 続編,VIVANT2,VIVANT 山本,VIVANT あらすじ,VIVANT まとめ,乃木憂助,シンシー,チンギス,テント"),
("③ 総集編 第一部(60秒)","showa_soushuhen1.mp4","別班儀礼曲",
 "VIVANT 総集編|1分でわかる前半あらすじ【昭和33年にVIVANTが放送されていたら】",
 "VIVANT(ヴィヴァン)第1期・前半のあらすじを1分でおさらいできる総集編です。誤送金、死の砂漠、別班、そして父との再会まで。\nもしVIVANTが昭和三十三年の白黒テレビで放送されていたら?という「もしもシリーズ」。",
 "#VIVANT #VIVANT総集編 #Shorts #別班 #昭和レトロ",
 "VIVANT 総集編,VIVANT あらすじ,VIVANT まとめ,VIVANT おさらい,VIVANT 1話,VIVANT ドラマ,乃木憂助,野崎守,ドラム,チンギス,死の砂漠,誤送金"),
("④ 最終回 予告(60秒)","showa_saishukai_yokoku.mp4","別班儀礼曲",
 "VIVANT 最終回 予告|父か、国か【昭和33年にVIVANTが放送されていたら】",
 "VIVANT(ヴィヴァン)第1期の最終回直前までを、昭和のテレビの次回予告ふうにまとめました。乃木とベキ、別班とテントの決着へ。父か。国か。\nもしVIVANTが昭和三十三年の白黒テレビで放送されていたら?という「もしもシリーズ」。",
 "#VIVANT #VIVANT最終回 #Shorts #別班 #昭和レトロ",
 "VIVANT 最終回,VIVANT 予告,VIVANT 次回予告,VIVANT ドラマ,VIVANT あらすじ,テント,ノゴーン・ベキ,ノコル,乃木憂助,野崎守,F,親子"),
("⑤ 総集編 90秒で全話(90秒)","showa_soushuhen_90.mp4","VIVANT <Aggressive>",
 "VIVANT 全話まとめ|90秒でわかる第1期あらすじ【昭和33年にVIVANTが放送されていたら】",
 "VIVANT(ヴィヴァン)第1期の全話あらすじを90秒でまとめました。誤送金から最終回まで、映画や続編の前のおさらいに。\nもしVIVANTが昭和三十三年の白黒テレビで放送されていたら?という「もしもシリーズ」。",
 "#VIVANT #VIVANTまとめ #Shorts #別班 #昭和レトロ",
 "VIVANT まとめ,VIVANT 全話,VIVANT 総集編,VIVANT あらすじ,VIVANT おさらい,VIVANT 最終回,VIVANT ドラマ,乃木憂助,野崎守,ドラム,チンギス,ノゴーン・ベキ,テント"),
("⑥ 敵方篇 シンシー(60秒)","showa_shinshi.mp4","別班儀礼曲",
 "【ネタバレあり】VIVANT 続編|敵シンシー側から見た第2期【昭和33年にVIVANTが放送されていたら】",
 "※VIVANT第2期(続編)の最終回に触れます。未見の方はご注意ください。\nVIVANT(ヴィヴァン)続編を、敵である中国の諜報組織「シンシー」の側からまとめました。首領ハン・リンシン、諜報員リュウ・ミンシュエン、公安に潜った鈴木、そして中央特務局の黒幕まで。\nもしVIVANTが昭和三十三年の白黒テレビで放送されていたら?という「もしもシリーズ」。\n敵方の名前:シンシー/樊林杏(ハン・リンシン)/劉銘軒(リュウ・ミンシュエン)/鈴木祥/周浩然(ジョウ・ハオラン)/李茗沢(リ・ミンヅァ)/胡天翔(コ・テンショウ)",
 "#VIVANT #VIVANT続編 #Shorts #シンシー #昭和レトロ",
 "VIVANT 続編,VIVANT2,VIVANT 第2期,VIVANT シンシー,シンシー,リュウ・ミンシュエン,劉銘軒,VIVANT 最終回,VIVANT 考察,VIVANT ネタバレ,野崎守,黒須,核融合"),
("⑦ ベキ編(60秒)","showa_beki.mp4","別班儀礼曲",
 "【ネタバレあり】VIVANT ベキ編|乃木卓の40年とテントの真実【昭和33年にVIVANTが放送されていたら】",
 "※VIVANT第1期の結末に触れます。未見の方はご注意ください。\nVIVANT(ヴィヴァン)を、テントの指導者ノゴーン・ベキを主役にまとめた「ベキ編」です。公安時代の乃木卓、バルカで見捨てられた日、ノコルとの出会い、孤児院とフローライト、息子・乃木憂助との再会、そして最後まで。\nもしVIVANTが昭和三十三年の白黒テレビで放送されていたら?という「もしもシリーズ」。",
 "#VIVANT #ベキ #Shorts #テント #昭和レトロ",
 "VIVANT ベキ,ノゴーン・ベキ,乃木卓,VIVANT テント,VIVANT 最終回,VIVANT ネタバレ,VIVANT あらすじ,VIVANT まとめ,乃木憂助,ノコル,バトラカ,フローライト,VIVANT 考察"),
("⑧ ノコル編(60秒)","showa_nokoru.mp4","別班儀礼曲",
 "【ネタバレあり】VIVANT ノコル編|父ベキと兄・乃木への想い【昭和33年にVIVANTが放送されていたら】",
 "※VIVANT第1期の結末に触れます。未見の方はご注意ください。\nVIVANT(ヴィヴァン)を、テントのナンバー2・ノコルを主役にまとめた「ノコル編」です。ベキに拾われた孤児、フローライトの事業、突然現れた実の息子・乃木への不信、そして最終回の電話まで。\nもしVIVANTが昭和三十三年の白黒テレビで放送されていたら?という「もしもシリーズ」。",
 "#VIVANT #ノコル #Shorts #テント #昭和レトロ",
 "VIVANT ノコル,ノコル,VIVANT テント,VIVANT ベキ,VIVANT 最終回,VIVANT ネタバレ,VIVANT あらすじ,VIVANT まとめ,乃木憂助,フローライト,皇天親無く惟徳を是輔く,VIVANT 考察"),
("⑨ チンギス編(60秒)","showa_chingis.mp4","別班儀礼曲",
 "VIVANT チンギス編|乃木を追い続けた警察官が味方になるまで【昭和33年にVIVANTが放送されていたら】",
 "※VIVANT第1期の内容に触れます。\nVIVANT(ヴィヴァン)を、バルカの警察官チンギスを主役にまとめた「チンギス編」です。乃木たちを追った砂漠の逃走劇、日本大使館、そして野崎と手を組みワニズ外務大臣を捕らえるまで。\nもしVIVANTが昭和三十三年の白黒テレビで放送されていたら?という「もしもシリーズ」。",
 "#VIVANT #チンギス #Shorts #バルカ #昭和レトロ",
 "VIVANT チンギス,チンギス,VIVANT バルカ,VIVANT 警察,VIVANT 野崎,VIVANT ドラム,VIVANT あらすじ,VIVANT まとめ,乃木憂助,野崎守,VIVANT 名場面,VIVANT 考察"),
("⑩ 山本編(60秒)","showa_yamamoto.mp4","別班儀礼曲",
 "【ネタバレあり】VIVANT 山本編|誤送金の黒幕が橋で消されるまで【昭和33年にVIVANTが放送されていたら】",
 "※VIVANT第1期の内容に触れます。未見の方はご注意ください。\nVIVANT(ヴィヴァン)を、丸菱商事の山本を主役にまとめた「山本編」です。誤送金事件の裏側、テントの協力者という正体、そして別班・乃木に橋で始末されるまで。\nもしVIVANTが昭和三十三年の白黒テレビで放送されていたら?という「もしもシリーズ」。",
 "#VIVANT #山本 #Shorts #別班 #昭和レトロ",
 "VIVANT 山本,山本巧,VIVANT 誤送金,VIVANT モニター,VIVANT 別班,VIVANT 橋,VIVANT ネタバレ,VIVANT あらすじ,VIVANT まとめ,乃木憂助,太田梨歩,丸菱商事,VIVANT 考察"),
("⑪ 太田編(60秒)","showa_ota.mp4","別班儀礼曲",
 "【ネタバレあり】VIVANT 太田編|天才ハッカーが誤送金から別班の協力者になるまで【昭和33年にVIVANTが放送されていたら】",
 "※VIVANT第1期の内容に触れます。未見の方はご注意ください。\nVIVANT(ヴィヴァン)を、丸菱商事の太田梨歩を主役にまとめた「太田編」です。天才ハッカーの裏の顔、誤送金の細工、監禁と救出、そしてテントのサーバーへの侵入まで。\nもしVIVANTが昭和三十三年の白黒テレビで放送されていたら?という「もしもシリーズ」。",
 "#VIVANT #太田梨歩 #Shorts #ハッカー #昭和レトロ",
 "VIVANT 太田,太田梨歩,VIVANT ハッカー,ブルーウォーカー,VIVANT 誤送金,VIVANT 別班,VIVANT ネタバレ,VIVANT あらすじ,VIVANT まとめ,乃木憂助,山本巧,丸菱商事,VIVANT 考察"),
("⑫ ドラム編(60秒)","showa_drum.mp4","別班儀礼曲",
 "【ネタバレあり】VIVANT ドラム編|地下牢・銃撃・生き埋めからの生還【昭和33年にVIVANTが放送されていたら】",
 "※VIVANT第2期(続編)の内容に触れます。未見の方はご注意ください。\nVIVANT(ヴィヴァン)を、野崎の相棒ドラムを主役にまとめた「ドラム編」です。盗聴器、警官に化けての救出、銅鑼と羊の群れ、死の砂漠、国境、ジャミーンとの来日。そして続編で野崎と地下牢に閉じ込められ、リュウに撃たれ、埋められ、チンギスに救い出されるまで。本編の場面に沿ってまとめました。\nもしVIVANTが昭和三十三年の白黒テレビで放送されていたら?という「もしもシリーズ」。",
 "#VIVANT #ドラム #Shorts #野崎 #昭和レトロ",
 "VIVANT ドラム,ドラム,VIVANT ドラム 撃たれる,VIVANT ドラム 生きてる,VIVANT 野崎,VIVANT チンギス,VIVANT 続編,VIVANT2,リュウ・ミンシュエン,VIVANT あらすじ,VIVANT まとめ,乃木憂助,野崎守,VIVANT ネタバレ"),
("⑬ 敵方篇 ロシア(60秒)","showa_russia.mp4","別班儀礼曲",
 "【ネタバレあり】映画VIVANT|敵ロシア側から見た薫の正体【昭和33年にVIVANTが放送されていたら】",
 "※ロシア編は、映画『VIVANT』のネタバレを含みます。ネタバレしたくない方は絶対に見ないでください。\n映画VIVANT(ヴィヴァン)を、敵であるロシアの側からまとめました。諜報員ダムディン、薫のもう一人の人格カリーナ、養母ヨウコ、そして核融合の記録の行方まで。\nもしVIVANTが昭和三十三年の白黒テレビで放送されていたら?という「もしもシリーズ」。\n敵方の名前:ロシア/ダムディン/カリーナ/ヨウコ(薫の養母)",
 "#VIVANT #映画VIVANT #Shorts #VIVANT考察 #昭和レトロ",
 "映画VIVANT,VIVANT 映画,VIVANT 映画 ネタバレ,VIVANT 薫 正体,VIVANT 薫,柚木薫,カリーナ,ダムディン,VIVANT ロシア,VIVANT 映画 結末,VIVANT 考察,乃木憂助,核融合"),
("⑭ 80年代アニメ版 映画予告(60秒)","anime80_movie_yokoku.mp4","別班儀礼曲",
 "映画VIVANT 予告|もし80年代の劇場アニメだったら",
 "映画VIVANT(ヴィヴァン)の予告を、80年代の劇場アニメふうに作り直しました。ネオンの東京、セル画の人物、ビデオテープの画質で、乃木憂助と野崎守の「最後の冒険」を予告します。結末には触れません。\nもしVIVANTが80年代のアニメだったら?という「もしもシリーズ」の番外編。",
 "#VIVANT #映画VIVANT #Shorts #80年代アニメ #レトロアニメ",
 "映画VIVANT,VIVANT 映画,VIVANT 予告,VIVANT アニメ,VIVANT アニメ化,80年代アニメ,昭和アニメ,セル画,レトロアニメ,乃木憂助,野崎守,柚木薫,ドラム,ノコル,ダムディン,核融合"),
("⑮ 80年代アニメ版 予告 激闘篇(50秒)","anime80_gekitou.mp4","VIVANT <Aggressive>",
 "映画VIVANT 予告 激闘篇|もし80年代の劇場アニメだったら",
 "映画VIVANT(ヴィヴァン)の予告を、80年代の劇場アニメふうに作り直した「激闘篇」。銃撃・爆破・砂漠の追跡の絵を足し、カットを曲の拍に合わせて速くつなぎました。乃木憂助と野崎守の「最後の冒険」を予告します。結末には触れません。\nもしVIVANTが80年代のアニメだったら?という「もしもシリーズ」の番外編。",
 "#VIVANT #映画VIVANT #Shorts #80年代アニメ #アニメ予告",
 "映画VIVANT,VIVANT 映画,VIVANT 予告,VIVANT アニメ,VIVANT アニメ化,80年代アニメ,昭和アニメ,セル画,レトロアニメ,アニメ予告,乃木憂助,野崎守,柚木薫,ノコル,ノゴーン・ベキ,ダムディン,核融合"),
("⑯ ドラム編 俺の名前はドラム(60秒)","showa_drum_ore.mp4","別班儀礼曲",
 "【ネタバレあり】VIVANT 俺の名前はドラム。|ドラムが語るドラム編【昭和33年にVIVANTが放送されていたら】",
 "※VIVANT第2期(続編)の内容に触れます。未見の方はご注意ください。\n「俺の名前は、ドラム。」野崎の相棒ドラムが、自分の活躍をゆるく振り返るドラム視点のドラム編です。盗聴器、警官に化けての運転、銅鑼と羊の群れ、大使館の門、死の砂漠、国境の戦車、ジャミーンとの来日。そして続編の地下牢、銃撃、土の中、チンギスによる救出まで。出来事は本編の場面に沿っています(語りは本人ふうの創作です)。\nもしVIVANTが昭和三十三年の白黒テレビで放送されていたら?という「もしもシリーズ」。",
 "#VIVANT #ドラム #Shorts #俺の名前はドラム #昭和レトロ",
 "VIVANT ドラム,ドラム,俺の名前はドラム,VIVANT ドラム 面白い,VIVANT ドラム 翻訳アプリ,VIVANT ドラム 撃たれる,VIVANT ドラム 生きてる,VIVANT 野崎,VIVANT チンギス,VIVANT 続編,VIVANT2,リュウ・ミンシュエン,野崎守,乃木憂助,VIVANT ネタバレ"),
("⑰ キャラクターTier表(60秒)","tier_vivant.mp4","別班儀礼曲",
 "【ネタバレあり】VIVANT キャラクターTier表|SSSは誰だ?全27人をランク付け",
 "※映画『VIVANT』の内容(登場人物)に触れます。未見の方はご注意ください。\nVIVANT(ヴィヴァン)の登場人物27人を、SSS・SS・S・A・Bの5段階でTier表にしました。Bランクから1人ずつ発表して、最後に最強のSSSの3人。並びはこのチャンネルの独断です。あなたのSSSは誰ですか? コメントで教えてください。",
 "#VIVANT #映画VIVANT #Shorts #Tier表 #ティア表",
 "VIVANT Tier表,VIVANT ティア表,VIVANT ランキング,VIVANT キャラ,VIVANT 登場人物,VIVANT 最強,Tier表,ティア表,キャラランキング,映画VIVANT,VIVANT ネタバレ,乃木憂助,VIVANT F,ノゴーン・ベキ,チンギス,野崎守,ドラム,黒須駿,櫻井里美,バトラカ,ノコル,ジャミーン,柚木薫"),
("⑱ 能力カード 全27人(5分・横長の通常動画)","cards_vivant.mp4","曲なし(投稿後に YouTube Studio のエディタで、オーディオライブラリの曲を付ける)",
 "【ネタバレあり】VIVANT 能力カード|全27人を5つの能力でS〜G採点",
 "※VIVANT第2期・映画『VIVANT』の内容に触れます。未見の方はご注意ください。\nVIVANT(ヴィヴァン)の登場人物27人を1人ずつカードにして、戦闘・頭脳・諜報・精神・人望の5つの能力をS〜Gで採点しました。青は長所、赤は短所の特殊能力つき。Tier表のBランクから順に、最後はSSSの3人。評価はこのチャンネルの独断です。あなたの評価はコメントで教えてください。\n\n▼チャプター\n0:00 はじめに・能力の見かた\n0:17 Bランク\n1:10 Aランク\n2:07 Sランク\n3:06 SSランク\n4:09 SSSランク\n4:44 あなたの評価は?\n",
 "#VIVANT #映画VIVANT #能力カード #Tier表 #ネタバレ",
 "VIVANT 能力,VIVANT 能力カード,VIVANT キャラ,VIVANT 登場人物,VIVANT 最強,VIVANT ランキング,VIVANT 考察,VIVANT 解説,映画VIVANT,VIVANT ネタバレ,VIVANT 第2期,乃木憂助,VIVANT F,野崎守,ドラム,ノゴーン・ベキ,チンギス,黒須駿,櫻井里美,ノコル,ジャミーン,柚木薫,太田梨歩,ブルーウォーカー,新庄浩太郎"),
("⑲ 能力カード Bランク編(60秒)","cards_B.mp4","別班儀礼曲",
 "【ネタバレあり】VIVANT 能力カード Bランク編|シチ・マタ・ジャミーンたち6人を採点",
 "※VIVANT第2期・映画『VIVANT』の内容に触れます。未見の方はご注意ください。\nVIVANT(ヴィヴァン)の登場人物を1人ずつカードにして、戦闘・頭脳・諜報・精神・人望の5つの能力をS〜Gで採点しました。Tier表でBランクに入った6人(シチ、マタ、宇佐美哲也、和久井俊作、長野利彦、ジャミーン)の能力カードです。青は長所、赤は短所の特殊能力つき。評価はこのチャンネルの独断です。全27人をまとめた5分版もチャンネルにあります。あなたの評価はコメントで教えてください。",
 "#VIVANT #映画VIVANT #Shorts #能力カード #ネタバレ",
 "VIVANT 能力カード,VIVANT 能力,VIVANT キャラ,VIVANT 登場人物,VIVANT ランキング,VIVANT Tier表,映画VIVANT,VIVANT ネタバレ,VIVANT 第2期,シチ,マタ,宇佐美哲也,和久井俊作,長野利彦,ジャミーン,テント,丸菱商事"),
("⑳ 能力カード Aランク編(60秒)","cards_A.mp4","別班儀礼曲",
 "【ネタバレあり】VIVANT 能力カード Aランク編|別班の4人と鈴木祥・柚木薫を採点",
 "※VIVANT第2期・映画『VIVANT』の内容に触れます。未見の方はご注意ください。\nVIVANT(ヴィヴァン)の登場人物を1人ずつカードにして、戦闘・頭脳・諜報・精神・人望の5つの能力をS〜Gで採点しました。Tier表でAランクに入った6人(鈴木祥、高田明敏、廣瀬瑞樹、熊谷一輝、柚木薫、和田貢)の能力カードです。青は長所、赤は短所の特殊能力つき。評価はこのチャンネルの独断です。全27人をまとめた5分版もチャンネルにあります。あなたの評価はコメントで教えてください。",
 "#VIVANT #映画VIVANT #Shorts #能力カード #ネタバレ",
 "VIVANT 能力カード,VIVANT 能力,VIVANT キャラ,VIVANT 登場人物,VIVANT ランキング,VIVANT Tier表,映画VIVANT,VIVANT ネタバレ,VIVANT 第2期,鈴木祥,高田明敏,廣瀬瑞樹,熊谷一輝,柚木薫,和田貢,別班,公安"),
("㉑ 能力カード Sランク編(60秒)","cards_S.mp4","別班儀礼曲",
 "【ネタバレあり】VIVANT 能力カード Sランク編|乃木憂助・ノコル・太田梨歩たち6人",
 "※VIVANT第2期・映画『VIVANT』の内容に触れます。未見の方はご注意ください。\nVIVANT(ヴィヴァン)の登場人物を1人ずつカードにして、戦闘・頭脳・諜報・精神・人望の5つの能力をS〜Gで採点しました。Tier表でSランクに入った6人(ノコル、東条翔太、太田梨歩、アリ、新庄浩太郎、乃木憂助)の能力カードです。青は長所、赤は短所の特殊能力つき。評価はこのチャンネルの独断です。全27人をまとめた5分版もチャンネルにあります。あなたの評価はコメントで教えてください。",
 "#VIVANT #映画VIVANT #Shorts #能力カード #ネタバレ",
 "VIVANT 能力カード,VIVANT 能力,VIVANT キャラ,VIVANT 登場人物,VIVANT ランキング,VIVANT Tier表,映画VIVANT,VIVANT ネタバレ,VIVANT 第2期,乃木憂助,ノコル,東条翔太,太田梨歩,ブルーウォーカー,アリ,新庄浩太郎,別班"),
("㉒ 能力カード SSランク編(60秒)","cards_SS.mp4","別班儀礼曲",
 "【ネタバレあり】VIVANT 能力カード SSランク編|野崎守・ドラム・黒須駿たち6人",
 "※VIVANT第2期・映画『VIVANT』の内容に触れます。未見の方はご注意ください。\nVIVANT(ヴィヴァン)の登場人物を1人ずつカードにして、戦闘・頭脳・諜報・精神・人望の5つの能力をS〜Gで採点しました。Tier表でSSランクに入った6人(バトラカ、ドラム、野崎守、カリーナ、櫻井里美、黒須駿)の能力カードです。青は長所、赤は短所の特殊能力つき。評価はこのチャンネルの独断です。全27人をまとめた5分版もチャンネルにあります。あなたの評価はコメントで教えてください。",
 "#VIVANT #映画VIVANT #Shorts #能力カード #ネタバレ",
 "VIVANT 能力カード,VIVANT 能力,VIVANT キャラ,VIVANT 登場人物,VIVANT ランキング,VIVANT Tier表,映画VIVANT,VIVANT ネタバレ,VIVANT 第2期,野崎守,ドラム,黒須駿,櫻井里美,カリーナ,バトラカ,別班,公安"),
("㉓ 能力カード SSSランク編(60秒)","cards_SSS.mp4","別班儀礼曲",
 "【ネタバレあり】VIVANT 能力カード SSSランク編|最強の3人を採点",
 "※VIVANT第2期・映画『VIVANT』の内容に触れます。未見の方はご注意ください。\nVIVANT(ヴィヴァン)の登場人物を1人ずつカードにして、戦闘・頭脳・諜報・精神・人望の5つの能力をS〜Gで採点しました。Tier表で最強のSSSランクに入った3人(ノゴーン・ベキ、チンギス、F)の能力カードです。1人ずつ「?」から登場します。青は長所、赤は短所の特殊能力つき。評価はこのチャンネルの独断です。全27人をまとめた5分版もチャンネルにあります。あなたの評価はコメントで教えてください。",
 "#VIVANT #映画VIVANT #Shorts #能力カード #ネタバレ",
 "VIVANT 能力カード,VIVANT 能力,VIVANT キャラ,VIVANT 登場人物,VIVANT ランキング,VIVANT Tier表,映画VIVANT,VIVANT ネタバレ,VIVANT 第2期,ノゴーン・ベキ,チンギス,VIVANT F,乃木憂助,VIVANT 最強,テント"),
]
n=[0]
def box(label,text,where=''):
    n[0]+=1;i=n[0]; rows=min(14,max(1,text.count('\n')+1+len(text)//30))
    return f'<div class="f"><div class="l"><b>{label}</b><span>{where}</span><button onclick="cp({i},this)">コピー</button></div><textarea id="t{i}" rows="{rows}" readonly onclick="this.select()">{html.escape(text)}</textarea></div>'
h=['''<!DOCTYPE html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>連続テレビ劇場 VIVANT YouTube登録シート</title>
<style>body{font-family:sans-serif;max-width:760px;margin:0 auto;padding:14px;background:#f6f4ef;color:#222;line-height:1.6}
h1{font-size:22px}h2{font-size:18px;margin-top:34px;border-left:6px solid #222;padding-left:10px}
.f{background:#fff;border:1px solid #ccc;border-radius:8px;padding:10px;margin:10px 0}
.l{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.l span{color:#666;font-size:13px;flex:1}
button{font-size:15px;padding:6px 16px;border-radius:6px;border:1px solid #222;background:#222;color:#fff}button.ok{background:#1a7f37;border-color:#1a7f37}
textarea{width:100%;box-sizing:border-box;margin-top:8px;font-size:15px;border:1px solid #ddd;border-radius:6px;padding:8px;background:#fafafa;resize:vertical}
ol,ul{padding-left:22px}li{margin:4px 0}.note{background:#fff8d6;border:1px solid #e3cf6a;border-radius:8px;padding:10px;font-size:14px}.warn{background:#ffe3e3;border:1px solid #d66;border-radius:8px;padding:10px;font-size:14px}</style>
<h1>連続テレビ劇場 VIVANT ― YouTube登録シート</h1>
<p>「コピー」を押して、YouTubeの同じ名前の欄に貼るだけです。コピーできないときは枠の中を押すと全部選ばれます。</p>
<div class="warn"><b>投稿の前に必ず確認</b>:チャンネルが2つあります。YouTubeアプリ右下の自分のアイコンが「ドラムとチンギスの丸画像」、ハンドルが <b>@vivant-re</b> になっていることを見てから「＋」を押してください。違っていたらアイコン →「アカウントを切り替える」。</div>
<h2>A. チャンネルの設定(最初に1回)</h2>''']
h+=[box('名前',CH_NAME,'カスタマイズ → 基本情報 → 名前'),box('ハンドル','@vivant-re','取得済み'),
box('チャンネルの説明',CH_DESC,'カスタマイズ → 基本情報 → 説明'),
box('チャンネルのキーワード(チャンネル自体のタグ)',CH_KW,'ブラウザで studio.youtube.com → 設定 → チャンネル → 基本情報 → キーワード'),
'<ul><li>丸画像: <code>channel/icon_800.png</code>(ドラムとチンギス)</li><li>バナー: <code>channel/banner_2560x1440.jpg</code>(集合写真)</li><li>設定 → チャンネル → 詳細設定 →「いいえ、子ども向けではありません」/居住国「日本」</li></ul>',
'<h2>B. 全部の動画に共通</h2>',
box('固定コメント','あなたの推しは誰? 次に昭和化してほしいVIVANTの場面をコメントで教えてください。','公開後、自分でコメントして「固定」'),
'''<div class="note"><b>投稿画面で毎回えらぶもの</b><ol>
<li>音声:「音声を追加」で下に書いた曲を<b>曲の頭(0秒)から</b>付ける(場面の切り替えを拍に合わせてあります)</li>
<li>視聴者:「いいえ、子ども向けではありません」</li>
<li>改変されたコンテンツ:<b>「はい」</b>(AIで作った実写風の人物なので必ず)</li>
<li>カテゴリ:エンターテイメント / 言語:日本語</li>
<li>サムネ:最初の1秒が集合写真の題字画面なので、いちばん最初のコマを選ぶ</li>
<li>再生リスト:D の①に必ず入れる</li>
<li>公開:まず「非公開」で確認 → 日曜20:30ごろ公開</li></ol></div>
<h2>C. 動画ごと</h2><p>タグは投稿画面の「すべて表示」→「タグ」に貼ります(スマホのアプリにタグ欄がない場合は、投稿後にブラウザの studio.youtube.com で動画を開いて貼ります)。</p>''']
for vi,(name,file,song,title,desc,hashtags,tags) in enumerate(VIDS):
    link=LINK if vi>0 else ''   # 1本目にはリンクを入れない。2本目から入れる
    alltags=f"{BASE},{tags},{STYLE_FOR.get(file,STYLE)}"; assert len(alltags)<=500,(name,len(alltags)); assert len(title)<=100 and title.find('VIVANT')<12 and hashtags.startswith('#VIVANT ') and (hashtags.split()[2]=='#Shorts' or file in LONG),name
    h.append(f'<h2 style="border-color:#b00">{name}</h2><p>ファイル: <code>out/{file}</code> / 付ける曲: <b>{html.escape(song)}</b>(頭から)</p>')
    h+=[box('タイトル',title,f'{len(title)}字'),box('説明',f"{desc}\n{CTA}{link}\n\n{NOTE}\n\n{hashtags}"),box('タグ',alltags,f'{len(alltags)}字(上限500)')]
h+=['<h2>D. ホームタブと再生リスト</h2>',
'<div class="note">スマホの「[ホーム]タブ」オン、「おすすめ」オンのままでOK。並びを決めたいときはブラウザで studio.youtube.com →「カスタマイズ」→「ホームタブ」→「セクションを追加」で、ショート動画 → 再生リスト① → 再生リスト③ の順に足します。</div>',
box('再生リスト①の名前',PL1_NAME),
box('再生リスト①の説明',PL1_DESC,'全部の動画を入れる'),
box('再生リスト②の名前','VIVANT 総集編・まとめ(昭和版)'),
box('再生リスト②の説明','『VIVANT』第1期を、昭和の連続テレビ劇場ふうに短くまとめた総集編です。※非公式ファンメイド','③と⑤を入れる'),
box('再生リスト③の名前','VIVANT 予告篇(昭和版)'),
box('再生リスト③の説明','最終回の次回予告と、映画『VIVANT』の予告を昭和ふうに。※映画予告篇は結末に触れます。※非公式ファンメイド','①と④を入れる'),
'''<script>function cp(i,b){var t=document.getElementById('t'+i);t.select();var d=function(){b.textContent='コピーしました';b.className='ok';setTimeout(function(){b.textContent='コピー';b.className=''},1500)};
if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t.value).then(d,function(){try{document.execCommand('copy');d()}catch(e){}})}else{try{document.execCommand('copy');d()}catch(e){}}}</script></html>''']
open('youtube_touroku.html','w').write('\n'.join(h))
for v in VIDS: print(v[0],len(v[3]),'字',len(f"{BASE},{v[6]},{STYLE}"),'字')
