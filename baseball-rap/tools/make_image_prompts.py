#!/usr/bin/env python3
"""映像制作部: 画像生成(Codex / ChatGPT など)に渡すプロンプト一覧を episode.json から作る。

  python3 make_image_prompts.py episodes/<id>/episode.json  > episodes/<id>/image_prompts.md

できた画像を episodes/<id>/images/01.jpg, 02.jpg ... (打順の並び順)に置くと、
render_spirits.py が自動で「中継風(リアル画像)モード」で動画を作る。
00.jpg はタイトル背景(任意)。
"""
import json
import sys

COMMON = ("Photorealistic screenshot from a next-generation console baseball video game, "
          "realistic lighting and skin and fabric detail, 16:9 widescreen, 1920x1080. "
          "The player is an anonymous fictional athlete: face turned away or hidden by the helmet and shadow. "
          "No text, no logos, no letters, no uniform numbers, no scoreboard, no HUD, no watermark.")
SOCCER = ("Photorealistic TV broadcast frame of a professional football match at night in a packed stadium, "
          "16:9 widescreen, 1920x1080, realistic motion and lighting. The players are anonymous fictional athletes, "
          "faces not clearly visible. No text, no logos, no sponsor names, no numbers, no scoreboard, no watermark.")
ANGLES = [
    "center-field TV camera view from behind the pitcher, looking at the batter at home plate, catcher and umpire behind him",
    "low angle from the first-base side, batter in his stance, packed stands blurred behind",
    "close over-the-shoulder view from behind the catcher, pitcher winding up in the distance",
    "side view at the moment of a full swing, ball flying off the bat, dynamic motion blur",
]


def batter(s, uni, i):
    v = s.get("visual", {})
    hand = "left-handed" if v.get("hand") == "L" else "right-handed"
    return (f"A {v.get('build', 'athletic')} {hand} Japanese professional baseball batter in a "
            f"{v.get('uniform', uni)}. Camera: {ANGLES[i % len(ANGLES)]}. Domed stadium at night, crowd in the stands.")


def pitcher(s, uni, i):
    v = s.get("visual", {})
    hand = "left-handed" if v.get("hand") == "L" else "right-handed"
    shots = ["seen from behind the batter, in a high leg kick on the mound",
             "side view at the release point, arm whipping forward",
             "low angle from the dugout, glaring toward the plate before the pitch"]
    return (f"A {v.get('build', 'athletic')} {hand} Japanese professional baseball pitcher in a "
            f"{v.get('uniform', uni)}, {shots[i % len(shots)]}. Stadium lights, crowd in the stands.")


def main():
    ep = json.load(open(sys.argv[1], encoding="utf-8"))
    uni = ep.get("uniform", "white home uniform")
    soccer = ep.get("sport") == "soccer"
    out = [f"# 画像プロンプト: {ep['title']}", "",
           "Codex / ChatGPT などで1枚ずつ生成し、`images/NN.jpg` の名前で保存してください(16:9)。",
           "選手本人に似せない(顔を出さない・ロゴや文字なし)ことで、肖像権・商標のトラブルを避けます。", ""]
    out += ["## 00.jpg タイトル背景(任意)", "```",
            (SOCCER + " Wide establishing shot of the whole stadium and pitch before kick-off, Japan fans in blue.") if soccer else
            (COMMON + f" Wide establishing shot of a packed domed baseball stadium at night, players in {uni} lined up "
             "along the baseline before the game, dramatic lights."), "```", ""]
    for i, s in enumerate(ep["slots"], 1):
        head = f"## {i:02d}.jpg {s['label']} {s['name']}"
        if soccer:
            body = SOCCER + f" A Japan national team player in a {uni}: {s['visual']['action']}."
        elif s.get("pit") or s["label"] in ("先発", "中継ぎ", "抑え"):
            body = COMMON + " " + pitcher(s, uni, i)
        else:
            body = COMMON + " " + batter(s, uni, i)
        out += [head, "```", body, "```", ""]
    print("\n".join(out))


if __name__ == "__main__":
    main()
