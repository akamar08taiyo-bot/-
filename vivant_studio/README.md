# VIVANT Studio（シティハンター風・音響重視の動画制作基盤）

ローカル完結・追加API課金なしで「素材登録 → 音声分離 → 文字起こし → セリフDB → 音響演出 → 映像化 → 自動検品 → 権利ゲート」を回すための共通基盤です。
画像は **ChatGPT でシティハンター風に生成** して差し込みます（`episodes/kaoru/chatgpt_prompts.md`）。

## 現在の状態（2026-12-06）
| 項目 | 状態 |
|---|---|
| パイプライン（音響・映像・検品・DB・CLI） | ✅ 実装・動作確認済み（薫編プレビューを出力） |
| 効果音・環境音（心音/重低音/ライザー/砂漠の風/映画館のざわめき 等） | ✅ ローカル合成（権利フリー） |
| ダッキング・無音演出・ラウドネス -14 LUFS / -1 dBTP | ✅ 測定で確認 |
| ChatGPT 画像（11カット） | ⏳ 未生成（仮絵で表示中）→ プロンプト用意済み |
| VIVANT 本編音声（セリフ） | ⏳ 素材なし → 下記「必要な素材」 |
| 公式サウンドトラック | ⏳ 素材なし（仮BGMは自作パッド・完成品には使わない） |
| Demucs / UVR / Whisper / PySceneDetect | ⏳ この環境には未導入。`./setup_local_tools.sh` で導入（素材を扱うPCで実行） |
| 権利確認 | ❌ 未完了 → **公開・YouTube自動投稿は禁止**（QCの publish_ok が false） |

## 使い方
```bash
cd vivant_studio
./setup_local_tools.sh                       # 初回のみ（素材を処理するPCで）
python3 -m studio.cli seed                   # 人物・BGMカタログ投入
python3 -m studio.cli render episodes/kaoru --draft   # 半解像度で構成確認（約1分）
python3 -m studio.cli render episodes/kaoru           # フル解像度プレビュー
python3 -m studio.cli render episodes/trailer_template --draft --layout both   # 予告編テンプレ（16:9＋縦版）
```
出力：`out/kaoru/<日時>/` に `preview.mp4`、`audio/stem_{bgm,dialogue,narration,sfx,ambience}.wav`（単体ファイル）、`mix_final.wav`（合成済み）、`qc_report.md`、使用した `timeline.json`。

### セリフ素材の取り込み（素材入手後）
```bash
python3 -m studio.cli ingest 第3話.mp4 --kind source_video --origin "購入元を記入" --episode 3
python3 -m studio.cli separate 1        # Demucs と UVR で分離 → 品質比較 → 最良を採用（キャッシュあり）
python3 -m studio.cli transcribe 1 --episode 3
python3 -m studio.cli search --speaker 柚木 --keyword 乃木
python3 -m studio.cli ref-hash 参考動画.mp4   # 参考動画と同じ素材を使っていないか自動照合
```

## 必要な素材と適法な入手方法
| 素材 | 入手方法 | 注意 |
|---|---|---|
| 公式サウンドトラック（千住明） | CD／配信購入（TBS系 日曜劇場「VIVANT」ORIGINAL SOUNDTRACK） | **購入は視聴の権利のみ**。動画使用には作曲（音楽出版社/JASRAC等）と原盤（レコード会社）の両方の許諾が必要 |
| 本編音声（セリフ） | Blu-ray/DVD 購入・正規配信。ただし **DRM／コピーガードの回避は違法** のため、リッピングは行わない | 公開動画に使うには TBS 等の許諾が必要。許諾なしでは個人視聴用の検証止まり |
| 画像 | ChatGPT で生成（プロンプト同梱） | 作品キャラの二次創作。実在俳優の肖像に似せない |

> 結論：権利者の許諾が得られない限り、**本物のセリフ・公式BGMを使った動画は公開できません**。パイプラインは許諾取得後すぐ完成版を出せるよう、`--final` で仮素材を一切許さないモードを備えています。

## 構成
```
studio/   sfx.py（効果音合成） mixer.py（独立トラック・ダッキング・正規化） video.py（シティハンター風カメラワーク）
          qc.py（自動検品・権利ゲート） pipeline.py（分離・文字起こし・シーン検出） db.py（SQLite） cli.py
episodes/kaoru/   timeline.json（全演出の唯一の設計図） scenario.md chatgpt_prompts.md rights.json
episodes/kuroshu/ research_plan.md
data/catalog.json 人物・公式BGMカタログ（未照合は verified=0）
skills/SKILL.md   制作ノウハウ（次回以降の失敗防止）
```
