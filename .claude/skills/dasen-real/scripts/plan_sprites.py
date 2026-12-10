#!/usr/bin/env python3
"""映像制作部: 選手フィギュアの絵(1人3ポーズ)の指示文を作る。

episode.json の各 slot にある "sprite"(体つき・顔・ユニホーム・用具・3つのポーズ)から、
  - sprites.json        … 画像づくりの進行表(gen_images.py --plan sprites.json が読む)
  - sprite-prompts.md   … 手で作るとき(ChatGPT など)に貼る指示文の一覧
を作る。作り直しても、できている絵の状態(合格など)は引きつぐ。

  python3 plan_sprites.py <episode_dir>
  python3 plan_sprites.py <episode_dir> --paste ref,03a   # そのまま貼れる指示文(sprite-paste.md)も作る。all で全部

絵の決まり:
  - 2.3頭身のデフォルメ3Dフィギュア(自作デザイン。既存ゲームのキャラの形はまねない)。
  - 背景は単色の緑(あとで切り抜く)。ロゴ・球団名・文字は入れない。入れてよいのは背番号だけ。
  - a=構え(投手はセット)/ b=打った瞬間(投げた瞬間)/ c=背番号が見える決めの絵。
  - 実在の選手の名前は指示文に入れない(体つき・髪・ひげ・構え・色・背番号で表す)。
  - 作る順: 基準の絵 → 全員の a → 全員の b → 全員の c(途中で利用上限になっても、a だけで動画が成り立つ)。
"""
import json
import os
import sys

KEY_COLOR = "#00FF00"

STYLE = (
    "Original character art, not based on any existing game, anime or brand. "
    "A single 3D-rendered chibi baseball player figure that looks like a premium collectible vinyl toy. "
    "Proportions: about 2.3 heads tall — a big round head, a compact sturdy body, short thick arms and legs, "
    "rounded hands with simple fingers, big rounded baseball shoes. "
    "Face: simple and charming — large oval eyes with one white highlight, short expressive eyebrows, a tiny nose, "
    "a small confident mouth, visible ears. "
    "Materials: smooth matte skin, soft cloth uniform with neat piping, belt and buttons, a glossy helmet or a cloth cap. "
    "Lighting: bright soft studio light from the upper left with a gentle rim light, clean saturated colours, "
    "soft contact shading only on the figure itself. Everything in sharp focus, high detail, no motion blur, no depth-of-field blur.\n"
    "Framing: vertical 2:3 image. The WHOLE figure and ALL of its gear (bat, glove, ball) are inside the frame with clear empty margin "
    "on every side; nothing is cropped. The figure fills about 72% of the image height and stands on an invisible floor, "
    "feet near the lower part of the image. Camera at the figure's chest height, no wide-angle distortion.\n"
    f"Background: one perfectly flat, uniform, pure chroma-key green ({KEY_COLOR}) over the entire image — no floor, no ground line, "
    "no cast shadow on the background, no gradient, no vignette, no props, no particles. Nothing on the figure is green, "
    "and there is no green reflection on the figure.\n"
    "Uniform rules: a fictional plain uniform. NO team name, NO logo, NO emblem, NO sponsor mark and NO letters anywhere; "
    "the front of the cap or helmet is blank, and the batting gloves, wristbands, shoes and bat are plain too (no marks, no symbols). "
    "The only marking allowed is the uniform number where the prompt asks for it.\n"
    "Exactly one figure. No text, no caption, no watermark, no border, no speech bubble."
)

REF_PROMPT = (
    "STYLE SAMPLE (this image fixes the look of the whole series). "
    "A generic player figure: medium build, short black hair, clean-shaven, calm friendly smile. "
    "Plain light-grey uniform with charcoal piping, charcoal batting helmet, charcoal undershirt and belt, white shoes with charcoal soles. "
    "Pose: standing relaxed, facing the camera, a natural-wood bat resting on his right shoulder, left hand on his hip. "
    "Front of the jersey is plain: no number, no letters."
)

WITH_REF = (
    "Attached reference images: the figure in the plain light-grey uniform is the STYLE SAMPLE — match its rendering style, "
    "head-to-body proportions, materials, lighting and camera exactly, but do not copy its character. "
)
WITH_SELF = (
    "The other attached image shows THIS SAME CHARACTER in another pose — keep his face, hair, skin tone, body shape, "
    "uniform colours and gear exactly the same, and draw him in the new pose below. "
)


def side_words(role, hand):
    """利き腕から、絵の左右の決まり文句を作る"""
    lead, rear = ("right", "left") if hand == "L" else ("left", "right")
    if role == "batter":
        away = "LEFT" if hand == "L" else "RIGHT"
        front = (f"View: three-quarter front view from the open side — his chest faces the camera. "
                 f"He bats {'LEFT' if hand == 'L' else 'RIGHT'}-handed: the pitcher is off-frame on the {away} side of the image, "
                 f"so his face and his front ({lead}) shoulder point toward the {away} side of the image. "
                 f"Both hands grip the bat handle together: the {lead} hand lower (at the knob end), the {rear} hand directly above it. "
                 "Front of the jersey is plain: no number, no letters.")
    else:
        glove = "right" if hand == "L" else "left"
        throw = "left" if hand == "L" else "right"
        away = "LEFT" if hand == "L" else "RIGHT"          # 打者と同じ決まり: 相手は、左利きなら絵の左、右利きなら絵の右
        front = (f"View: three-quarter front view from the open side — his chest and face are visible. "
                 f"He throws {'LEFT' if hand == 'L' else 'RIGHT'}-handed: the baseball is in his {throw} hand, "
                 f"the leather glove is on his {glove} hand. "
                 f"The batter is off-frame on the {away} side of the image, so he faces and throws toward the {away} side of the image, "
                 f"his glove-side ({glove}) shoulder pointing that way. He wears a cloth cap (not a helmet). "
                 "Front of the jersey is plain: no number, no letters.")
    return front


def gaze_words(role, hand, pose):
    """目線を相手(投手・打者)へ向ける念押し。episode.json の "sprite_gaze": "opponent" のときだけ、a・b に付ける。
    見本(12-09)で、体の向きは合っていても目線がカメラや反対側へ行ったため。「胸をカメラに向ける」に引っぱられると見ている"""
    away = "LEFT" if hand == "L" else "RIGHT"
    who = "pitcher" if role == "batter" else "batter"
    if pose == "b":
        target = ("the ball at the point of contact" if role == "batter" else f"the catcher's mitt toward the {away} edge of the picture")
        return (f"Gaze: his head and eyes follow {target}; his face is seen in three-quarter profile turned toward the {away} edge "
                "of the picture. He does NOT look at the camera.")
    return (f"Gaze: his head is turned so that his face is seen in three-quarter profile pointing toward the {away} edge of the picture "
            f"(the viewer's {away.lower()}), and both eyes look toward that edge, at the off-frame {who}. "
            "He does NOT look at the camera and does NOT look toward the other side.")


def grip_words(hand):
    """打った瞬間(b)の握りの念押し。12-10 の検品で、b の5枚が「握りが逆」で不合格になったため"""
    lead, rear = ("right", "left") if hand == "L" else ("left", "right")
    away = "LEFT" if hand == "L" else "RIGHT"
    back = "RIGHT" if hand == "L" else "LEFT"
    return (f"Grip check: at contact BOTH hands are still on the handle, touching each other. His {lead} hand is the LOWER hand, "
            f"at the very end of the handle against the knob; his {rear} hand is the UPPER hand, directly above it toward the barrel. "
            "The hands are not swapped and not apart. "
            # 12-10 の2回目の検品で、握りは直ったが、バットの先と球が捕手側に出た絵(04b)があったため
            f"Direction check: the barrel of the bat and the ball are out in front of him on the {away} side of the image "
            f"(toward the pitcher); the knob end of the bat points toward the {back} side. Nothing about the swing points toward the catcher.")


def back_words(number, role="batter", hand="R"):
    """背番号の決め絵(c)の見え方。12-10 の検品で、首が130〜160度ねじれて顔が正面を向く絵と、
    左右を取りちがえる絵が出たため、首は回しすぎない・背中から見たときの左右、を書く。
    打者は、ヘルメットの耳当て(投手側の耳)が背中から見て絵のどちら側かも書く(04c で耳当てだけ逆になったため)"""
    text = (f"View: seen from behind at a three-quarter angle, so the BACK of his jersey is toward the camera and the large uniform "
            f"number {number} on his back is big, centred and fully readable (digits exactly \"{number}\", no name above it). "
            "Because we see his back, his LEFT side is on the LEFT of the image and his RIGHT side is on the RIGHT of the image. "
            "His head turns only a little, together with his shoulders: we see the back and side of his head and just his cheek "
            "and the side of his face in profile. His face does NOT turn to the camera and his neck is never twisted.")
    if role == "batter":
        ear = "right" if hand == "L" else "left"
        text += (f" His batting helmet has its single ear flap on his {ear.upper()} ear only, so in this back view the ear flap is "
                 f"on the {ear.upper()} side of the image; his other ear is not covered.")
    return text


def char_block(sp, role, hand):
    parts = [f"THIS CHARACTER — a {'left' if hand == 'L' else 'right'}-handed {'pitcher' if role == 'pitcher' else 'batter'}."]
    for key, lead in (("body", "Body: "), ("skin", "Skin: "), ("face", "Head and face: "), ("uniform", "Uniform: "), ("gear", "Gear: ")):
        if sp.get(key):
            parts.append(lead + sp[key].rstrip(".") + ".")
    return " ".join(parts)


DEFAULT_POSES = {
    "batter": {
        "a": "batting stance, waiting for the pitch, knees slightly bent, bat held up behind the rear shoulder, eyes locked on the pitcher",
        "b": "the exact moment of contact — hips fully rotated, arms extended, the bat meeting a white baseball out in front of the body, "
             "front leg braced, teeth clenched, the ball squashed slightly against the bat",
        "c": "follow-through after a big hit — the bat finished over his shoulder in one hand, body still twisted, "
             "watching the ball fly away, a satisfied grin",
    },
    "pitcher": {
        "a": "set position on the mound — standing tall, glove and ball together at the chest, cold stare toward the batter",
        "b": "the instant of release — long stride, throwing arm whipping forward, the white baseball just leaving the fingertips, "
             "glove tucked to the chest, fierce face",
        "c": "after the last out — a big clenched-fist pump with the throwing hand, glove hand low, shouting in triumph",
    },
}


def build(ep_dir):
    ep = json.load(open(os.path.join(ep_dir, "episode.json"), encoding="utf-8"))
    plan_p = os.path.join(ep_dir, "sprites.json")
    old = {}
    if os.path.exists(plan_p):
        old = {x["id"]: x for x in json.load(open(plan_p, encoding="utf-8")).get("shots", [])}
    shots = [dict(id="ref", slot=0, pose="ref", name="基準の絵(画風を決める1枚)", prompt=REF_PROMPT, no_ref=True)]
    for pose in "abc":
        for i, s in enumerate(ep["slots"], 1):
            sp = s.get("sprite") or {}
            role = (s.get("chara") or {}).get("role") or ("pitcher" if s["label"] in ("先発", "中継ぎ", "抑え") else "batter")
            hand = (s.get("chara") or {}).get("hand") or (s.get("visual") or {}).get("hand", "R")
            number = str(sp.get("number") or ((s.get("chara") or {}).get("look") or {}).get("number") or "")
            pz = sp.get(pose) or {}
            if isinstance(pz, str):
                pz = {"pose": pz}
            text = pz.get("pose") or DEFAULT_POSES[role][pose]
            view = pz.get("view") or (back_words(number, role, hand) if pose == "c" and number else side_words(role, hand))
            prompt = WITH_REF + (WITH_SELF if pose != "a" else "") + "\n" + char_block(sp, role, hand) + \
                "\nPose: " + text.rstrip(".") + ".\n" + view
            if role == "batter" and pose == "b" and not pz.get("view"):   # 握りの念押し(b だけ。a は検品で問題が無かった)
                prompt += "\n" + grip_words(hand)
            if ep.get("sprite_gaze") == "opponent" and pose in "ab":   # 目線の念押し(依頼者が選んだときだけ。既定は付けない)
                prompt += "\n" + gaze_words(role, hand, pose)
            shot = dict(id=f"{i:02d}{pose}", slot=i, pose=pose, name=f"{s['label']} {s['name']}",
                        label_ja=pz.get("ja") or {"a": "構え", "b": "打った瞬間" if role == "batter" else "投げた瞬間", "c": "決め(背番号)"}[pose],
                        prompt=prompt)
            if pose != "a":
                shot["refs"] = [f"sprites_src/{i:02d}a"]
            if pz.get("refs"):          # 足したい参照画像(例: a を作り直すとき、合格した b を付けて色の位置をそろえる)
                shot["refs"] = shot.get("refs", []) + list(pz["refs"])
                if pose == "a":         # a の指示文は「同じ人の別の絵」を前提にしていないので、その一文を足す
                    shot["prompt"] = shot["prompt"].replace(WITH_REF, WITH_REF + WITH_SELF, 1)
            if pz.get("hit"):
                shot["hit"] = pz["hit"]
            shots.append(shot)
    for x in shots:
        o = old.get(x["id"]) or {}
        x["file"] = o.get("file") or f"sprites_src/{x['id']}.png"
        x["status"] = o.get("status", "pending")
        x["attempts"] = o.get("attempts", 0)
        for k in ("note", "flip", "hit", "head", "scale", "dy", "src", "mock"):   # 人が書いた直しと、道具が付けたしるしは残す
            if k in o and k not in x:
                x[k] = o[k]
        if o and o.get("prompt") != x["prompt"] and x["status"] in ("auto_ok", "approved"):
            x["prompt_changed"] = True          # 指示文を直した。絵を作り直すかは人が決める
    plan = dict(episode=ep["id"], kind="sprite", images_dir="sprites_src", style=STYLE, refs=["sprites_src/ref"],
                format=dict(ask="縦長 2:3(1024x1536 以上)で1枚だけ作る。背景は必ず単色の緑 " + KEY_COLOR + " のままにする。",
                            min_w=640, min_h=1000, ratio=[0.5, 0.85]),
                shots=shots)
    json.dump(plan, open(plan_p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    md = [f"# 選手フィギュアの絵 指示文({ep['id']})", "",
          "- 作る順: `ref`(基準の絵)→ 全員の a → 全員の b → 全員の c。",
          "- 1枚ずつ作って、できたら `sprites_src/<番号>.png`(例: `01a.png`)の名前で保存する。",
          "- a ができたら、同じ人の b・c を作るときは、基準の絵と a の絵を参考画像として付ける。",
          "- 指示文に選手の名前は入れていない(体つき・髪・ひげ・構え・色・背番号で表している)。",
          "- ロゴ・球団名・文字は入れない。入っていたら作り直す。", "",
          "## 全部に共通の決まり(毎回、先頭に付ける)", "", "```", STYLE, "```", ""]
    for x in shots:
        md += [f"## {x['id']}  {x['name']}" + (f" — {x['label_ja']}" if x.get("label_ja") else ""), "", "```", x["prompt"], "```", ""]
    open(os.path.join(ep_dir, "sprite-prompts.md"), "w", encoding="utf-8").write("\n".join(md))
    n = {}
    for x in shots:
        n[x["status"]] = n.get(x["status"], 0) + 1
    print(json.dumps(dict(plan=plan_p, total=len(shots), **n), ensure_ascii=False))


def paste_sheet(ep_dir, ids):
    """手で作るとき用: 共通の決まりまで入れた、そのまま貼れる指示文を sprite-paste.md に書く"""
    plan = json.load(open(os.path.join(ep_dir, "sprites.json"), encoding="utf-8"))
    by = {x["id"]: x for x in plan["shots"]}
    if ids == ["all"]:
        ids = [x["id"] for x in plan["shots"]]
    miss = [i for i in ids if i not in by]
    if miss:
        sys.exit("進行表に無い番号: " + ", ".join(miss))
    md = [f"# そのまま貼れる指示文({plan['episode']})", "",
          "画像生成(ChatGPT など)に、1枚ずつ、枠の中身を全部そのまま貼る。Codex が使えないときや、見本だけ先に試すときに使う。", "",
          "- `ref`(基準の絵)を最初に作る。ほかの絵を作るときは、その `ref` の画像を付ける。",
          "- b・c を作るときは、同じ人の a の画像も付ける。",
          "- 1回に1枚。できた画像は、書いてある名前で保存する。",
          "- 緑の背景のまま保存する(切り抜きはこちらでやる)。ロゴや文字が入っていたら作り直す。", ""]
    for i in ids:
        x = by[i]
        attach = "なし" if x.get("no_ref") else "基準の絵(ref)" + (" と、同じ人の a の絵" if x.get("refs") else "")
        md += [f"## {i}  {x['name']}" + (f" — {x['label_ja']}" if x.get("label_ja") else ""), "",
               f"- 付ける画像: {attach}", f"- 保存する名前: `{i}.png`", "", "```",
               "Create ONE image, vertical 2:3 (1024x1536 or larger). Keep the background flat pure green " + KEY_COLOR + ".",
               plan["style"], x["prompt"], "```", ""]
    out = os.path.join(ep_dir, "sprite-paste.md")
    open(out, "w", encoding="utf-8").write("\n".join(md))
    print(json.dumps(dict(paste=out, count=len(ids)), ensure_ascii=False))


if __name__ == "__main__":
    import utf8io
    utf8io.setup()
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    build(os.path.abspath(sys.argv[1]))
    if "--paste" in sys.argv:
        k = sys.argv.index("--paste")
        if k + 1 >= len(sys.argv):
            sys.exit("--paste のあとに番号を書く(例: --paste ref,03a / --paste all)")
        paste_sheet(os.path.abspath(sys.argv[1]), [t.strip() for t in sys.argv[k + 1].split(",") if t.strip()])
