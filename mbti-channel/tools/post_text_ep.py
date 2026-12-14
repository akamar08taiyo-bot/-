#!/usr/bin/env python3
"""エピソードの投稿用テキスト（題名・説明欄・チャプター・クレジット）を、台本と時刻表から作る。

    python3 tools/post_text_ep.py ep01
    python3 tools/post_text_ep.py ep02

台本を直したら作り直せば、説明欄のセリフ一覧・チャプターの時刻・声のクレジットがずれない。
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def mmss(t: float) -> str:
    return f"{int(t // 60)}:{int(t % 60):02d}"


def main(ep: str) -> None:
    if ep == "ep02":
        return ep02(ep)
    d = ROOT / "src" / "episodes" / ep
    sc = json.loads((d / "script.json").read_text())
    wide = json.loads((d / "timeline.wide.json").read_text())
    L = sc["lines"]

    def said(lid: str) -> str:
        return "".join(L[lid]["disp"])

    # チャプター（YouTube は 0:00 始まり・3つ以上・それぞれ10秒以上）
    chapters = [(0.0, "夫のひとこと")]
    for s in wide["segments"]:
        if s["kind"] == "head":
            g = sc["groups"][s["group"]]
            chapters.append((s["start"], f"{g['name']}チーム（{'・'.join(g['types'])}）"))
        elif s["kind"] == "recap":
            chapters.append((s["start"], "まとめ・頼み方のワンポイント"))
    chap = "\n".join(f"{mmss(t)} {name}" for t, name in chapters)

    lines16 = []
    for g in sc["groups"]:
        lines16.append(f"【{g['name']}チーム】")
        for t in g["types"]:
            lines16.append(f"{t}　{said(sc['types'][t]['line'])}")
    lines16_txt = "\n".join(lines16)

    voices = []
    for v in sc["voices"].values():
        if v["name"] not in voices:
            voices.append(v["name"])
    credit = "、".join(f"VOICEVOX:{n}" for n in voices)

    foot = f"""――――――――――
・登場するセリフは、性格傾向のイメージからつくった創作のたとえ話です。同じタイプでも感じ方・返し方は人それぞれ。タイプで人や相性を決めつけるものではありません。
・この動画は、公式のMBTI®や16Personalitiesの診断・解説ではなく、関係もありません。
・イラストはAI生成、音声は合成音声です。
・音声：{credit}
・BGM・効果音：自作"""

    shorts = []
    for i, g in enumerate(sc["groups"], 1):
        tl = json.loads((d / f"timeline.short{i}.json").read_text())
        body = "\n".join(f"{t}　{said(sc['types'][t]['line'])}" for t in g["types"])
        shorts.append(
            f"""### ショート{i}：{g['name']}チーム（{tl['duration']:.0f}秒）

題名：`{g['name']}チーム（{'・'.join(g['types'])}）の「言ってくれたらやるよ」への返しwww【16タイプ】`

```
夫「言ってくれたら、やるよ」
{g['name']}チームなら、どう返す？（ぜんぶ創作のたとえ話です）

{body}

ほかのタイプの返しは、本編で。
あなたの返しも、コメントで教えてください。

{foot}

#MBTI #16タイプ #夫婦 #あるある #shorts
```
"""
        )

    out = f"""# 投稿用テキスト｜第1話（本編＋ショート4本）

※公開・予約はしていません。下の文をそのまま貼れる形にしてあります。
※このファイルは `tools/post_text_ep.py {ep}` が台本から作ります（台本を直したら作り直してください）。

## 本編（横長・{mmss(wide['duration'])}）

### 題名（おすすめ順）

1. `全16タイプの「言ってくれたらやるよ」への返しが違いすぎたwww【16タイプ診断】`
2. `全MBTIの「言ってくれたらやるよ」への返しを集めたら個性が出すぎてたwww【16タイプ診断】`
3. `夫の「言ってくれたらやるよ」に全16タイプが返してみた【MBTI】`

### 説明欄

```
夫「言ってくれたら、やるよ」
……このひとことに、16タイプならどう返す？
ぜんぶ創作のたとえ話です。あなたに近いのは、どのタイプ？

▼ 目次
{chap}

▼ 全16タイプの返し
{lines16_txt}

▼ 頼み方のワンポイント
「{said('N5')}」
頼むときは「どこまで」を先に言うと、伝わりやすいかも。
（伝わり方は人それぞれ。ひとつの例です）

あなたの返しも、コメントで教えてください。

{foot}

#MBTI #16タイプ #16タイプ診断 #夫婦 #あるある
```

### 固定コメント（案）

```
あなたなら、なんて返しますか？
「うちのタイプはこう返す」も、ぜひ教えてください。
次のお題の参考にします。
```

## ショート（縦・4本）

{chr(10).join(shorts)}
## 投稿するときの設定

- **公開設定**：まず「限定公開」にして、スマホで音と文字を確認してから公開。
- **サムネイル（本編）**：`thumbs/ep01_thumb_1280x720.jpg`（大きい版は `ep01_thumb_1920x1080.jpg`）。
- **表紙（ショート）**：`thumbs/ep01_short1〜4_cover.jpg`。ショートはアップロード後に動画の中のコマから選ぶ形なので、同じ絵になる3〜4秒あたりを選んでください。
- **字幕**：`captions/` の SRT をアップロード（日本語）。
- **視聴者**：「いいえ、子ども向けではありません」。
- **AIの使用**：YouTubeの公式ヘルプでは、イラストやアニメなど非現実的な内容は開示不要とされています。説明欄には念のため「AI生成・合成音声」と書いてあります。
- **関連動画**：ショート4本それぞれに、本編を「関連動画」として設定すると、ショートから本編へ進めます（「ほかのタイプの返しは、本編で」の受け皿）。
- **出す順番（案）**：本編 → その日のうちにショート1 → 以後1日1本。
- **チャットの案内**：無料で使えることを確認できていないため、入れていません。

## 素材と権利

- **イラスト**：Codexで作成した16タイプのキャラクターと夫婦の絵（ご自身の素材）。白フチはこちらで足しました。参考にした投稿者のサムネイルに出てくる 16Personalities のアバターは使っていません。
- **音声**：VOICEVOX（無料の音声合成ソフト）。上のクレジット表記が必要です。今回使った{len(voices)}人の声は、ソフトに同梱の規約文で「『VOICEVOX:名前』とクレジットを書けば、商用・非商用で利用可能」と確認しました。各キャラクターの公式サイトにある規約の詳細ページは開いていません。収益化の前に一度ご確認ください。
- **BGM・効果音**：この動画のためにプログラムで合成したもの。外部の音源は使っていません。
- **フォント**：Zen Maru Gothic／Zen Old Mincho（いずれも SIL Open Font License）。
- **動画の中の数字・研究**：使っていません（創作のたとえ話のみ）。
"""
    dst = ROOT / "deliverables" / ep
    dst.mkdir(parents=True, exist_ok=True)
    (dst / "投稿用テキスト.md").write_text(out, encoding="utf-8")
    print(f"→ {dst / '投稿用テキスト.md'}  （声 {len(voices)}人、チャプター {len(chapters)}個）")


def ep02(ep: str) -> None:
    """第2話（察してほしい度ランキング）。順位は動画の中で当ててもらうので、説明欄に全順位は書かない。"""
    d = ROOT / "src" / "episodes" / ep
    sc = json.loads((d / "script.json").read_text())
    wide = json.loads((d / "timeline.wide.json").read_text())
    L = sc["lines"]

    def said(lid: str) -> str:
        return "".join(L[lid]["disp"])

    # チャプター（YouTube は 0:00 始まり・3つ以上・それぞれ10秒以上）
    chapters = [(0.0, "察してほしい度ランキング")]
    for s in wide["segments"]:
        if s["kind"] == "tier":
            hi, lo = s["ranks"]
            chapters.append((s["start"], "TOP3" if lo == 1 else f"{hi}位〜{lo}位"))
        elif s["kind"] == "match":
            chapters.append((s["start"], "1位と相性がいいのは？"))
        elif s["kind"] == "tip":
            chapters.append((s["start"], "伝え方のワンポイント・まとめ"))
    ends = [t for t, _ in chapters[1:]] + [wide["duration"]]
    short = [name for (t, name), e in zip(chapters, ends) if e - t < 10]
    assert not short, f"10秒未満のチャプター: {short}"
    chap = "\n".join(f"{mmss(t)} {name}" for t, name in chapters)

    voices = []
    for v in sc["voices"].values():
        if v["name"] not in voices:
            voices.append(v["name"])
    credit = "、".join(f"VOICEVOX:{n}" for n in voices)

    foot = f"""――――――――――
・ランキングと相性は、16タイプの「イメージ」から作った創作です。調査やデータにもとづく順位ではありません。同じタイプでも感じ方・伝え方は人それぞれ。タイプで人や相性を決めつけるものではありません。
・この動画は、公式のMBTI®や16Personalitiesの診断・解説ではなく、関係もありません。
・イラストはAI生成、音声は合成音声です。
・音声：{credit}
・BGM・効果音：自作"""

    tip = f"""▼ 伝え方のワンポイント
「{L['TP1']['text']}」
{L['TP3']['text']}
（伝わり方は人それぞれ。ひとつの例です）"""

    sh = {p: json.loads((d / f"timeline.{p}.json").read_text()) for p in ("short1", "short2", "short3")}
    shorts = f"""### ショート1：察してほしい度 TOP4（{sh['short1']['duration']:.0f}秒）

題名：`察してほしい度TOP4！1位はどのタイプ？【16タイプ】`

```
察してほしい度、1位はどのタイプ？
ヒントつきで、4位から発表！
（16タイプのイメージで作った創作ランキングです）

5位〜16位と、1位の意外な相性は本編で。
あなたのタイプは入ってた？コメントで教えてね。

{foot}

#MBTI #16タイプ #ランキング #あるある #shorts
```

### ショート2：ぜんぶ言っちゃう度 TOP4（{sh['short2']['duration']:.0f}秒）

題名：`「察して」より全部言っちゃうタイプTOP4【16タイプ】`

```
「察して」より、ぜんぶ言っちゃうのはどのタイプ？
（本編の「察してほしい度」の下から4つを、逆から発表。16タイプのイメージで作った創作です）

「言う派」と「察してほしい派」、あなたはどっち？
察してほしい度ランキングの全部は本編で。

{foot}

#MBTI #16タイプ #ランキング #あるある #shorts
```

### ショート3：1位と相性がいいのは？（{sh['short3']['duration']:.0f}秒）

題名：`察してほしい度1位と相性がいいのは、まさかの最下位タイプ!?【16タイプ】`

```
察してほしい度1位のタイプと、相性がいいのは……？
ヒント1、ヒント2から当ててみて。
（16タイプのイメージで作った創作です）

{tip}

ランキングの全部は本編で。

{foot}

#MBTI #16タイプ #相性 #あるある #shorts
```
"""

    out = f"""# 投稿用テキスト｜第2話 察してほしい度ランキング（本編＋ショート3本）

※公開・予約はしていません。下の文をそのまま貼れる形にしてあります。
※このファイルは `tools/post_text_ep.py {ep}` が台本から作ります（台本を直したら作り直してください）。
※順位は動画の中で当ててもらう作りなので、説明欄には全順位を書いていません（ネタバレ防止）。

## 本編（横長・{mmss(wide['duration'])}）

### 題名（おすすめ順）

1. `{sc['title']}`
2. `【MBTI】察してほしい度ランキング！1位と相性がいいのは、まさかの…【16タイプ】`
3. `察してほしい度が高い16タイプランキング｜1位の意外な相性も`

### 説明欄

```
察してほしい度が、いちばん高いのはどのタイプ？
しかも、1位と相性がいいのは、まさかの……！？
16位から順に、シルエットとヒントで発表します。
（16タイプのイメージで作った創作ランキングです）

▼ 目次
{chap}

{tip}

あなたと身近な人の順位は、どうだった？
コメントで教えてください。

{foot}

#MBTI #16タイプ #16タイプ診断 #ランキング #相性 #あるある
```

### 固定コメント（案）

```
あなたのタイプは何位でしたか？
「察してほしい派」と「言う派」、あなたはどっち？
次にランキングしてほしいお題も、ぜひ教えてください。
```

## ショート（縦・3本）

{shorts}
## 投稿するときの設定

- **公開設定**：まず「限定公開」にして、スマホで音と文字を確認してから公開。
- **サムネイル（本編）**：`thumbs/ep02_thumb_1280x720.jpg`（大きい版は `ep02_thumb_1920x1080.png`）。
- **表紙（ショート）**：`thumbs/ep02_short1〜3_cover.jpg`。ショートはアップロード後に動画の中のコマから選ぶ形なので、同じ絵になる1〜2秒あたり（シルエットと「？」の場面）を選んでください。
- **字幕**：`captions/` の SRT をアップロード（日本語）。
- **視聴者**：「いいえ、子ども向けではありません」。
- **AIの使用**：YouTubeの公式ヘルプでは、イラストやアニメなど非現実的な内容は開示不要とされています。説明欄には念のため「AI生成・合成音声」と書いてあります。
- **関連動画**：ショート3本それぞれに、本編を「関連動画」として設定すると、ショートから本編へ進めます（「全部は本編で」の受け皿）。
- **出す順番（案）**：本編 → その日のうちにショート1 → 以後1日1本（ショート3は本編の結末を含むので最後に）。
- **チャットの案内**：無料で使えることを確認できていないため、入れていません。

## 素材と権利

- **イラスト**：Codexで作成した16タイプのキャラクター（ご自身の素材）だけを使いました。実写風の夫婦の絵は使っていません。白フチ・シルエット（黒くぬりつぶし）はこちらで足しました。参考にした投稿者のサムネイルに出てくる 16Personalities のアバターは使っていません。
- **音声**：VOICEVOX（無料の音声合成ソフト）。上のクレジット表記が必要です。今回使った{len(voices)}人の声は、ソフトに同梱の規約文で「『VOICEVOX:名前』とクレジットを書けば、商用・非商用で利用可能」と確認しました。各キャラクターの公式サイトにある規約の詳細ページは開いていません。収益化の前に一度ご確認ください。
- **BGM・効果音**：この動画のためにプログラムで合成したもの（ドラムロール・ジャンも自作）。外部の音源は使っていません。
- **フォント**：Zen Maru Gothic／Zen Old Mincho（いずれも SIL Open Font License）。
- **順位・相性の根拠**：ありません（イメージで作った創作）。動画の中と説明欄に、そう書いてあります。家事の分担や、考えすぎ・迷いやすさをタイプで順位づけする内容は入れていません。
"""
    dst = ROOT / "deliverables" / ep
    dst.mkdir(parents=True, exist_ok=True)
    (dst / "投稿用テキスト.md").write_text(out, encoding="utf-8")
    print(f"→ {dst / '投稿用テキスト.md'}  （声 {len(voices)}人、チャプター {len(chapters)}個）")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "ep01")
