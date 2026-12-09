#!/usr/bin/env python3
"""映像制作部: episode.json から「カット設計書」を作る。

  python3 plan_shots.py episodes/<id>/episode.json [--shots 3]

出力(episode.json と同じフォルダ):
  shots.json   全カットの一覧(id・役割・プロンプト・状態)。gen_images.py が読む
  prompts.md   同じ内容を人が読める形にしたもの。ChatGPT に1枚ずつ貼るときに使う

1人につき最大4カット。ファイル名は NN.png, NN_2.png, NN_3.png, NN_4.png(NN は打順の並び順、00 はタイトル、ref は設定画)。
  打者3カット: 構え → 打った瞬間 → 見せ場(能力に合わせて 本塁打/全力疾走/好守備/鋭い打球)。4カットは「手元」が入る
    見せ場は slot の visual.feat(本塁打/全力疾走/好守備/流し打ち/鋭い打球)で選べる。visual.action に英語で直接書いてもよい
  投手3カット: 振りかぶる → リリース → 奪三振。4カットは「ミット」が入る
顔: "faces": "show"(既定)は、本人に似せない架空の選手の顔を出す。"hide" は後ろ姿・頭が画面外の構図にして顔を出さない。
実在の選手本人に似せた顔は、どちらの設定でも作らない(プロンプトに選手名を書かない)。
既に shots.json があれば、合格済み(approved)の状態は引き継ぐ。
"""
import argparse
import json
import os

# 全カット共通のスタイル文。「実際の報道写真」として書く。
# game / CG / render / illustration / 3D / cinematic、ゲーム名、実在の選手名・球団名は書かない(絵がそちらに寄る)。
STYLE_BASEBALL = (
    "Photorealistic real photograph, professional sports wire photo of a night baseball game in a packed stadium. "
    "Full-frame camera, 400mm f/2.8 telephoto, 1/2000s, ISO 3200; compressed perspective, shallow depth of field, "
    "crowd as soft out-of-focus bokeh. Hard white LED stadium floodlights from high above, natural color, slight "
    "sensor noise, no HDR look. Real fabric weave, dirt-stained pants, scuffed helmet, pine tar on the bat. "
    "16:9 landscape, largest available size.\n"
    "Team uniform for every player: {uniform}.\n"
    "Constraints: {face_rule} Completely plain uniform, helmet and cap: no letters, no numbers, no logos, "
    "no patches. Plain dark-green outfield wall, no advertising boards, no scoreboard, no on-screen graphics, "
    "no text, no watermark. Exactly one bat and exactly one baseball where they appear. Anatomically correct hands."
)
STYLE_SOCCER = (
    "Photorealistic real photograph, professional sports wire photo of a night football match in a packed stadium. "
    "Full-frame camera, 400mm f/2.8 telephoto, 1/2000s; compressed perspective, shallow depth of field, crowd as "
    "soft out-of-focus bokeh. Hard white floodlights, natural color, slight sensor noise, no HDR look. Real fabric "
    "weave, grass stains, wet turf. 16:9 landscape, largest available size.\n"
    "Kit for every player: {uniform}.\n"
    "Constraints: {face_rule} Completely plain kit: no crests, no sponsor "
    "names, no letters, no numbers. No advertising boards, no scoreboard, no on-screen graphics, no text, "
    "no watermark. Exactly one ball. Anatomically correct hands and legs."
)
REF_PROMPT = ("Reference sheet for consistency: one anonymous player in the team uniform standing on the infield "
              "dirt, seen from behind, full body, arms relaxed, helmet on. Even stadium light, plain blurred background.")

FACE_HIDE = "face not visible (turned away, out of frame, or in deep shadow)."
FACE_SHOW = ("the face is visible, natural and in sharp focus, but it is the face of a fictional professional athlete "
             "invented for this picture (Japanese unless the player card says otherwise): he must not resemble any "
             "real player, celebrity or real person.")
# 顔を出すとき、選手ごとに固定する架空の顔立ち(同じ人の中では毎カット同じ文を使う)
FACES = ["late 20s, short black hair, clean-shaven, sharp jawline", "early 30s, light stubble, thick eyebrows, calm eyes",
         "mid 20s, round face, short cropped hair, focused eyes", "mid 30s, weathered tan skin, strong brow, short beard",
         "late 20s, narrow eyes, high cheekbones, clean-shaven", "early 30s, square face, short hair, slight sunburn",
         "mid 20s, slim face, sweat on the forehead, determined look", "late 30s, veteran, crow's feet, steady gaze"]
# 顔を「半分だけ」見せる: 構図は show と同じで、顔はつばの影に入れる。名前の横に別人の顔がはっきり出る違和感を減らす
FACE_SHADE = ("the face is only partly visible: it stays in the shadow of the helmet or cap brim, turned slightly away "
              "from the camera, never looking into the lens and never the focus of the picture. He is a fictional "
              "professional athlete invented for this picture and must not resemble any real player, celebrity or "
              "real person.")
SHADE_WORDS = [("face in sharp focus under the helmet brim, eyes fixed on the pitcher",
                "face in the shadow of the helmet brim, turned toward the pitcher"),
               ("calm determined face lit by the floodlights", "face in the shadow of the helmet brim"),
               ("eyes locked on the ball, jaw set, ", "face shaded by the helmet brim, "),
               ("eyes staring at the target over his glove, face in sharp focus under the cap brim",
                "face shaded by the cap brim above his glove"),
               ("roaring with his", "with his"), ("face full of emotion", "head tilted back, face half in shadow")]
SHOW = False     # main() で episode.json の "faces" から決める(show と shade は、顔が入る構図を使う)
SHADE = False

INFIELD, OUTFIELD = ("二", "三", "遊", "一"), ("中", "左", "右")


def face_of(s, i=0):
    if not SHOW or SHADE:      # 顔を出さない・影に入れる回は、顔立ちを書かない
        return ""
    # 顔立ちは、本人の特徴(髪・ひげ・目・年齢)から作らない。決まった候補から順に割り当てる
    return f" Fictional face: {s.get('visual', {}).get('face', FACES[i % len(FACES)])}."


def origin_of(s):
    """外国出身の選手の枠: 日本人ではない架空の選手、とだけ書く(本人の髪・ひげ・肌・年齢などは書かない)。"""
    return " He is a fictional foreign-born player (not Japanese)." if SHOW and s.get("visual", {}).get("foreign") else ""


def hand_of(s):
    return "L" if s.get("visual", {}).get("hand") == "L" else "R"


def batter_card(s, i=0):
    """設定カード: 毎カット同じ文を貼って、利き手・体格・用具(・顔立ち)を揃える。"""
    L = hand_of(s) == "L"
    return (f"Player card (keep identical in every picture of this player): {'left' if L else 'right'}-handed batter, "
            f"{s.get('visual', {}).get('build', 'athletic')} build, helmet with a single ear flap on the "
            f"{'right' if L else 'left'} ear, black batting gloves, natural-wood bat. He bats from the "
            f"{'first' if L else 'third'}-base side of home plate with his {'right' if L else 'left'} shoulder toward "
            f"the pitcher; on the bat handle his {'right' if L else 'left'} hand is the lower hand, next to the knob."
            + origin_of(s) + face_of(s, i))


def pitcher_card(s, i=0):
    L = hand_of(s) == "L"
    return (f"Player card (keep identical in every picture of this player): {'left' if L else 'right'}-handed pitcher, "
            f"{s.get('visual', {}).get('build', 'athletic')} build, plain cap (no helmet), leather glove on his "
            f"{'right' if L else 'left'} hand, throws with his {'left' if L else 'right'} arm."
            + origin_of(s) + face_of(s, i))


def batter_shots(s, n, i=0):
    L = hand_of(s) == "L"
    back, front = ("first", "third") if L else ("third", "first")
    sh_back = "left" if L else "right"        # 構えでバットを担ぐ側の肩
    ab = s.get("ab") or [2, 60, 60, 60, 60, 60, 60]
    power, speed, defense = ab[2], ab[3], ab[5]
    pos = s.get("pos", "")
    stance = ("構え", f"Three-quarter rear view from the {back}-base side at knee height: the batter stands in the "
              f"batter's box in his stance, bat upright above his {sh_back} shoulder, both hands on the handle. "
              "Catcher and umpire crouched behind home plate, out of focus.")
    if s.get("label") == "代打":
        stance = ("登場", "Low rear view: the batter walks from the dugout toward home plate as a pinch hitter, "
                  "bat resting on his shoulder, the floodlit field and blurred crowd opening up in front of him.")
    if SHOW:
        stance = (stance[0], f"View from the {front}-base side at chest height: the batter in his stance, face in "
                  f"sharp focus under the helmet brim, eyes fixed on the pitcher, bat upright above his {sh_back} "
                  "shoulder, both hands on the handle. Catcher and umpire crouched behind home plate, out of focus.")
        if s.get("label") == "代打":
            stance = ("登場", "Front low-angle view: the batter walks from the dugout toward home plate as a pinch "
                      "hitter, bat resting on his shoulder, calm determined face lit by the floodlights, blurred "
                      "teammates and crowd behind him.")
    grip = ("手元", "Extreme close-up of the batter's two gloved hands gripping the bat handle, pine tar and dirt "
            "visible, stadium-light bokeh behind. No face in frame.")
    impact = ("打った瞬間", f"Tight telephoto crop from shoulders to knees, head out of frame, seen from the "
              f"{front}-base side: the moment of contact, arms extended, the bat barrel meeting one baseball out in "
              "front of home plate, dirt spraying from the cleats, slight motion blur only at the bat tip.")
    if SHOW:
        impact = (impact[0], f"Telephoto view from the {front}-base side, framed from helmet to knees: the moment of "
                  "contact, eyes locked on the ball, jaw set, arms extended, the bat barrel meeting one baseball out "
                  "in front of home plate, dirt spraying from the cleats, slight motion blur only at the bat tip.")
    want = s.get("visual", {}).get("feat")       # 見せ場を選手ごとに指定(省くと能力値から決める)
    if want is None:
        want = ("本塁打" if power >= 85 else "全力疾走" if speed >= 78 else
                "好守備" if defense >= 85 and pos in INFIELD + OUTFIELD + ("捕",) else "鋭い打球")
    if want == "本塁打":
        feat = ("本塁打", f"Low angle from behind home plate: the batter seen from behind in a full follow-through, "
                f"bat finishing over his {'right' if L else 'left'} shoulder, one small white baseball flying high "
                "against the black night sky and floodlight glare, blurred crowd rising to its feet.")
    elif want == "全力疾走":
        feat = ("全力疾走", "Low side view: the batter has just hit the ball and explodes out of the batter's box, "
                "sprinting toward first base, dirt kicking up behind his cleats, head down so the face is hidden.")
    elif want == "好守備":
        if pos in INFIELD:
            play = ("an infielder in the same uniform with a cap instead of a helmet, fully stretched in a diving stop "
                    "on the infield dirt, glove reaching for one ground ball, face toward the ground")
        elif pos in OUTFIELD:
            play = ("an outfielder in the same uniform with a cap instead of a helmet, seen from behind, leaping at the "
                    "plain dark-green outfield wall with his glove fully extended toward one fly ball")
        else:
            play = ("a catcher in the same uniform wearing mask, chest protector and shin guards, seen from behind, "
                    "springing up from his crouch to throw toward second base")
        feat = ("好守備", f"Defensive highlight: {play}. Frozen at the peak of the action.")
    elif want == "流し打ち":
        opp = "left" if L else "right"
        feat = ("流し打ち", f"View from behind home plate: the batter seen from behind, weight kept back, bat "
                f"finishing low after guiding an outside pitch the other way; one baseball shoots on a low line "
                f"over the infield into {opp} field, a blurred infielder diving in vain.")
    else:
        feat = ("鋭い打球", "View from behind home plate: the batter seen from behind finishing his swing as one "
                "baseball shoots on a low line toward the outfield gap, blurred infielders turning to chase.")
    act = s.get("visual", {}).get("action")       # 見せ場を英語の文で直接書く
    if act:
        feat = ("見せ場", act)
    order = {1: [impact], 2: [stance, impact], 3: [stance, impact, feat], 4: [stance, grip, impact, feat]}[n]
    return [(r, batter_card(s, i) + "\n" + t) for r, t in order]


def pitcher_shots(s, n, i=0):
    L = hand_of(s) == "L"
    arm, glove = ("left", "right") if L else ("right", "left")
    role = {"先発": "starting pitcher", "中継ぎ": "relief pitcher", "抑え": "closer"}.get(s.get("label"), "pitcher")
    windup = ("振りかぶる", f"Center-field telephoto view from behind the mound: the {role} seen from behind at the "
              f"top of his leg lift, {glove} knee raised to the belt, hands together in the glove at the chest, "
              f"{arm} foot on the white pitching rubber; batter, catcher and umpire small and out of focus beyond.")
    release = ("リリース", f"Low rear three-quarter view: the pitcher at the release point, long stride, {glove} foot "
               f"planted, {arm} arm fully extended forward, one baseball just leaving his {arm} fingertips, dirt "
               "flying from the mound. 1/4000s, frozen perfectly sharp.")
    mitt = ("ミット", "Close-up of a catcher's mitt on the catcher's left hand as one baseball smacks into the pocket "
            "with a puff of dust; a blurred bat finishing a swing-and-miss in the foreground; catcher in mask, chest "
            "protector and shin guards, face hidden by the mask.")
    react = ("奪三振", f"Low rear three-quarter view: the pitcher stepping off the mound with his {arm} fist clenched "
             "in a fist pump, head turned away toward the outfield, floodlight flare behind.")
    if SHOW:
        windup = (windup[0], f"Telephoto view from behind home plate, over the blurred catcher's shoulder: the {role} "
                  f"on the mound at the top of his leg lift, {glove} knee raised to the belt, eyes staring at the "
                  "target over his glove, face in sharp focus under the cap brim.")
        react = (react[0], f"Front low-angle view: the pitcher steps off the mound roaring with his {arm} fist "
                 "clenched in a fist pump, face full of emotion, floodlight flare behind.")
    if s.get("visual", {}).get("action"):
        react = ("見せ場", s["visual"]["action"])
    order = {1: [release], 2: [windup, release], 3: [windup, release, react], 4: [windup, release, mitt, react]}[n]
    return [(r, pitcher_card(s, i) + "\n" + t) for r, t in order]


def soccer_shots(s, n):
    act = s.get("visual", {}).get("action", "a player driving forward with the ball")
    a = ("プレー", f"A player in the plain kit{'' if SHOW else ', face not visible'}: {act}.")
    b = ("決定的瞬間", "Tight low-angle crop from chest to boots, head out of frame: the decisive instant of that same "
         "play, boot or goalkeeper glove meeting the ball, blades of grass and water droplets frozen in the air.")
    c = ("歓喜", ("The same player running toward the camera with arms spread wide and a roar of joy, blurred stand "
                  "full of supporters in blue behind him, floodlight flare.") if SHOW else
         ("The same player seen from behind, arms spread wide, running toward a blurred stand full of "
          "supporters in blue, floodlight flare."))
    return {1: [b], 2: [a, b], 3: [a, b, c], 4: [a, b, c, c]}[n][:3]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("episode")
    ap.add_argument("--shots", type=int, default=3, choices=[1, 2, 3, 4], help="1人あたりのカット数")
    ap.add_argument("--faces", choices=["show", "shade", "hide"],
                    help="show=架空の顔を出す(本人には似せない) / shade=顔はつばの影に入れる / hide=顔を出さない。"
                         "省略時は episode.json の faces、無ければ show")
    a = ap.parse_args()
    ep = json.load(open(a.episode, encoding="utf-8"))
    ep_dir = os.path.dirname(os.path.abspath(a.episode))
    global SHOW, SHADE
    faces = a.faces or ep.get("faces", "show")
    SHOW, SHADE = faces in ("show", "shade"), faces == "shade"
    soccer = ep.get("sport") == "soccer"
    uniform = ep.get("uniform", "plain white uniform with dark trim")
    style = (STYLE_SOCCER if soccer else STYLE_BASEBALL).format(uniform=uniform, face_rule=FACE_SHADE if SHADE else FACE_SHOW if SHOW else FACE_HIDE)

    old = {}
    sj = os.path.join(ep_dir, "shots.json")
    if os.path.exists(sj):
        old = {x["id"]: x for x in json.load(open(sj, encoding="utf-8")).get("shots", [])}

    shots = [dict(id="ref", slot=-1, name="設定画", role="全カットに参照として付ける", prompt=REF_PROMPT),
             # 動画の0秒目に出る絵。「結果」から見せる(打球が夜空へ飛んでいく)。挨拶や全景から入らない
             dict(id="00", slot=0, name="タイトル", role="打球が飛ぶ(動画の最初の絵)",
                  prompt=("View from behind home plate just after a hit: one small white baseball flying high into "
                          "the black night sky above the floodlit field, the batter seen from behind at the bottom "
                          "edge of the frame in his follow-through, face not visible, the whole crowd rising to its "
                          "feet. Wider framing than the other pictures, the stadium lights flaring.")),
             # タイトルの2枚目。1枚を長く見せない(前奏とサビの間に切り替える)
             dict(id="00_2", slot=0, name="タイトル", role="総立ちの観客と球場",
                  prompt=("Wide view from high behind home plate a moment later: the whole floodlit field, players "
                          "as small figures, the packed crowd on its feet. No face readable. Deep focus for this "
                          "picture only."))]
    if soccer:      # サッカーの回は、設定画とタイトルの絵もサッカーにする(野球の絵を混ぜない)
        shots[0]["prompt"] = ("Reference sheet for consistency: one anonymous player in the plain kit standing on the "
                              "pitch, seen from behind, full body, arms relaxed. Even stadium light, plain blurred "
                              "background.")
        shots[1].update(role="シュートが飛ぶ(動画の最初の絵)", prompt=(
            "View from behind the goal just after a shot: one football flying toward the top corner of the net, the "
            "goalkeeper at full stretch, the shooter small in the background, face not readable, the whole crowd "
            "rising to its feet. Wider framing than the other pictures, the stadium lights flaring."))
        shots[2].update(role="総立ちの観客とピッチ", prompt=(
            "Wide view from high in the stand a moment later: the whole floodlit pitch, players as small figures, "
            "the packed crowd on its feet. No face readable. Deep focus for this picture only."))
    for i, s in enumerate(ep["slots"], 1):
        if soccer:
            cuts = soccer_shots(s, a.shots)
        elif s.get("pit") or s.get("label") in ("先発", "中継ぎ", "抑え"):
            cuts = pitcher_shots(s, a.shots, i)
        else:
            cuts = batter_shots(s, a.shots, i)
        for j, (role, prompt) in enumerate(cuts):
            sid = f"{i:02d}" + ("" if j == 0 else f"_{j + 1}")
            u = s.get("visual", {}).get("uniform")
            if SHADE:      # 顔をはっきり見せる言い回しを、つばの影に入れる言い回しに替える
                for w_show, w_shade in SHADE_WORDS:
                    prompt = prompt.replace(w_show, w_shade)
            x = dict(id=sid, slot=i, name=f"{s['label']} {s['name']}", role=role, prompt=prompt)
            if u:          # この選手だけ別のユニフォーム。全体の設定画は付けない
                x["prompt"] += f"\nThis player's uniform instead of the team uniform: {u}."
                x["no_ref"] = True
            if j > 0:      # 2枚目以降は、その選手の1枚目を参照に付けて顔と姿を揃える
                x["refs"] = [f"images/{i:02d}.png"]
            shots.append(x)
    for x in shots:
        o = old.get(x["id"], {})
        x["file"] = o.get("file", f"images/{x['id']}.png")
        x["status"] = o.get("status", "pending") if o.get("prompt") == x["prompt"] else "pending"
        x["attempts"] = o.get("attempts", 0) if x["status"] != "pending" or o.get("prompt") == x["prompt"] else 0
        if o.get("note"):
            x["note"] = o["note"]
    json.dump(dict(episode=ep["id"], style=style, refs=["images/ref.png"], shots=shots), open(sj, "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)

    md = [f"# 画像プロンプト: {ep['title']}", "",
          "1枚ずつ作り、**保存名は見出しのとおり**にして `images/` に置く(横長16:9、できれば長辺1536px以上)。",
          "実在の選手本人に似せた顔・球団ロゴ・文字・背番号は入れない。できた画像は必ず検品する(`gen_images.py check`)。",
          "同じ選手の2枚目以降は、1枚目の画像を一緒に渡して「同じ選手・同じユニフォームで」と添える。", "",
          "## 全カット共通のスタイル(毎回、最初に付ける)", "```", style, "```", ""]
    for x in shots:
        md += [f"## {x['id']}.png  {x['name']} / {x['role']}", "```", x["prompt"], "```", ""]
    open(os.path.join(ep_dir, "prompts.md"), "w", encoding="utf-8").write("\n".join(md))
    print(f"{len(shots)} カット → {sj}")


if __name__ == "__main__":
    import utf8io
    utf8io.setup()
    main()
