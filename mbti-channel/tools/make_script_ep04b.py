"""第4話（作り直し）「友達とごはん、注文がなかなか決まらないタイプTOP5｜口では言わない心の声」の台本
src/episodes/ep04b/script.json を作る。

    python3 tools/make_script_ep04b.py      # このあと build_rank.py ep04b → render_ep.sh ep04b

第4話（なんでもいい度ランキング）へのご意見を受けて作り直した回。
- 「なんでもいい度」は意味が分かりにくい → 「友達とごはんに行ったとき、注文がなかなか決まらない」場面にする。
- 16位まで全部は要らない → TOP5 だけ。
- 各タイプの「口で言うこと」と「心の中で思っていること（心の声）」を並べて見せる。
- キャラの動きは控えめ（画面側 Ep04b.tsx で、跳ねる・回る・揺れるをやめる）。
順位は16タイプのイメージで作った創作。人をタイプで決めつけない。迷う理由を不安・病気と結びつけない。
"""
import json, sys
from pathlib import Path
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent
e2 = json.loads((ROOT / "src/episodes/ep02/script.json").read_text())
e3 = json.loads((ROOT / "src/episodes/ep03/script.json").read_text())
e4 = json.loads((ROOT / "src/episodes/ep04/script.json").read_text())
L2, L3, L4 = e2["lines"], e3["lines"], e4["lines"]


def ln(role, text, disp, kana=None, hl=None, cue=None, fx=None, **d):
    o = {"role": role, "text": text, "disp": disp}
    if kana: o["kana"] = kana
    if hl: o["hl"] = hl
    if cue: o["cue"] = cue
    if fx: o["fx"] = fx
    o["dir"] = {"speed": 1.1, "intonation": 1.55, "pause": 0.12, **d}
    return o


N = lambda text, disp, **k: ln("N", text, disp, **k)
INNER = dict(fx="inner", speed=0.96, intonation=1.15, pause=0.2)

lines = {}
# ---- 物語A: 友達とカフェでランチ。メニューの前で
lines["A1"] = ln("c_ESFJ", "なに食べる？", ["なに食べる？"], hl="なに食べる？", speed=1.08, intonation=1.7)
lines["A2"] = ln("c_INFP", "なんでもいいよー！", ["なんでもいいよ〜！"], hl="なんでもいい", speed=1.04, intonation=1.75)
lines["A3"] = ln("c_INFP", "……ほんとは、オムライス。でも、言いにくいなあ。", ["……ほんとは、オムライス。", "でも、言いにくいなぁ。"], **INNER)
lines["A4"] = N("口では、なんでもいい。心の中では、オムライス。", ["口では「なんでもいい」", "心の中では「オムライス」"], speed=1.04, intonation=1.5, pause=0.22)
lines["A5"] = N("注文が、なかなか決まらないのは、どのタイプ？", ["注文がなかなか決まらないのは、", "どのタイプ？"], speed=1.08, intonation=1.65)
# ---- タイトル
lines["TT1"] = N("注文が、なかなか決まらないタイプ、トップファイブ！", ["注文がなかなか決まらない", "タイプ TOP5！"],
                 kana="チュ'ウモンガ、ナ'カナカ/キマラ'ナイ/タ'イ_プ、トップ'ファイブ", speed=1.1, intonation=1.6, pause=0.1)
lines["TT2"] = N("口で言うことと、心の声も、見てみよう！", ["口で言うことと", "「心の声」も見てみよう！"], speed=1.1, intonation=1.6, pause=0.1)
lines["TR3a"] = dict(L3["TR3a"])
lines["TR3b"] = dict(L3["TR3b"])
lines["TR3b"]["disp"] = ["1位は、もうわかったかな？"]  # 声（「…わかったかな？」）と画面・字幕の字をそろえる
for r in range(1, 6):
    lines[f"R{r}"] = dict(L2[f"R{r}"])
for k in ("M1", "RC2", "K_INFP", "K_ISFP", "K_ISFJ", "K_INTP", "K_ENFP"):
    lines[k] = dict(L2[k])
lines["K2_ENTJ"] = dict(L4["K2_ENTJ"])
# ---- 各タイプ：口で言うこと（L_）と、心の声（I_）
say = {
    "ENFP": ("どれも、おいしそう！迷うー！", ["どれもおいしそう！", "迷う〜！"], "迷う", dict(speed=1.12, intonation=1.8)),
    "INTP": ("ちょっと待って。いま、くらべてる。", ["ちょっと待って。", "いま、くらべてる。"], "くらべてる", dict(speed=1.04, intonation=1.35, pause=0.16)),
    "ISFJ": ("みんな、もう決まった？", ["みんな、", "もう決まった？"], "決まった？", dict(speed=1.04, intonation=1.5)),
    "ISFP": ("うーん……", ["うーん…"], None, dict(speed=0.96, intonation=1.25, pause=0.2)),
    "INFP": ("なんでもいいよー。", ["なんでもいいよ〜。"], "なんでもいい", dict(speed=1.02, intonation=1.6)),
}
inner = {
    "ENFP": ("ひとくちずつ、ぜんぶ食べたい……", ["ひと口ずつ、", "ぜんぶ食べたい…"]),
    "INTP": ("量と、値段と……。計算が、終わらない。", ["量と、値段と…", "計算が終わらない。"]),
    "ISFJ": ("みんなより、高いのは、やめておこう。", ["みんなより高いのは、", "やめておこう。"]),
    "ISFP": ("今日は、あったかいの？つめたいの？", ["今日は、あったかいの？", "つめたいの？"]),
    "INFP": ("みんなと、同じのにしようかな。……ほんとは、オムライス。", ["みんなと同じのに", "しようかな…", "ほんとはオムライス。"]),
}
for ty, (text, disp, hl, d) in say.items():
    lines[f"L_{ty}"] = ln(f"c_{ty}", text, disp, hl=hl, **{"pause": 0.12, **d})
for ty, (text, disp) in inner.items():
    lines[f"I_{ty}"] = ln(f"c_{ty}", text, disp, **INNER)
hint = {
    "ISFJ": ("ヒント。まわりに、よく、きを、つかう。", ["まわりに", "よく気をつかう"]),  # 「気を」はケオと読むので、かなで書く
    "ISFP": ("ヒント。その日の気分を、大事にする。", ["その日の気分を", "大事にする"]),
    "INFP": ("ヒント。言わないけど、食べたいものはある。", ["言わないけど", "食べたいものはある"]),
}
for ty, (text, disp) in hint.items():
    lines[f"HINT_{ty}"] = N(text, disp, speed=1.08, intonation=1.4, pause=0.14)
# ---- 相性
lines["MH1"] = dict(L4["MH1"])
lines["MH2"] = dict(L4["MH2"])
lines["M2"] = N("すぐ決める、タイプ！", ["すぐ決めるタイプ！"], speed=1.06, intonation=1.7, pause=0.1)
lines["SH3"] = N("注文が決まらない1位と、相性がいいのは……", ["決まらない1位と", "相性がいいのは…？"],
                 speed=1.08, intonation=1.55, pause=0.1, stretch=1.5)
# ---- 物語C: 2つにしぼって聞いてみた
lines["C1"] = ln("c_ENTJ", "オムライスと、パスタ。どっちがいい？", ["オムライスとパスタ。", "どっちがいい？"], hl="どっちがいい？", speed=1.04, intonation=1.5, pause=0.2)
lines["C2"] = ln("c_INFP", "……オムライス！", ["……オムライス！"], hl="オムライス", speed=1.04, intonation=1.75, pause=0.2)
lines["C3"] = ln("c_INFP", "……2つなら、言えた。", ["……2つなら、言えた。"], **{**INNER, "intonation": 1.3})
lines["C4"] = ln("c_ESFJ", "すぐ、決まったね！", ["すぐ決まったね！"], speed=1.08, intonation=1.75)
lines["C5"] = dict(L4["C5"])
lines["C6"] = ln("c_ESFJ", "……次も、2つで、聞いてみよう。", ["……次も、2つで", "聞いてみよう。"], **{**INNER, "intonation": 1.3})
# ---- ワンポイント（おうちでも）
for k in ("TP0", "TP1", "TP2", "TP3", "TP4"):
    lines[k] = dict(L4[k])
# ---- まとめ・切り抜き用
lines["RC1"] = N("あなたは、すぐ決める？それとも、迷う？", ["あなたは、すぐ決める？", "それとも、迷う？"], speed=1.08, intonation=1.65, pause=0.12)
lines["ST1"] = N("注文が決まらないタイプ、トップファイブ！", ["注文が決まらない", "タイプ TOP5！"],
                 kana="チュ'ウモンガ/キマラ'ナイ/タ'イ_プ、トップ'ファイブ", speed=1.1, intonation=1.6, pause=0.08)

F = {"free": True}
def g(x): return {"free": True, "gap": x}


def rank_seg(ty, r, mode, poses):
    """mode: normal = 順位→名前→口→心の声 ／ top = 順位→ヒント→（ためて）名前→口→心の声"""
    s = {"kind": "rank", "type": ty, "rank": r, "mode": mode, "poses": poses}
    tail = [[f"L_{ty}", {"gap": 0.1, "snap": 0.5}], [f"I_{ty}", {"gap": 0.3, "snap": 0.5, "sfx": "inner"}]]
    if mode == "normal":
        s["lines"] = [[f"R{r}", {}], [f"K_{ty}", {"gap": 0.04, "snap": 0.5}]] + tail
    else:
        s["lines"] = [[f"R{r}", {}], [f"HINT_{ty}", {"gap": 0.22, "snap": 1}], [f"K_{ty}", {"gap": 1.05, "snap": 2, "roll": True}]] + tail
    return s


# 1位→5位。絵：発表後／口で言うとき／心の声のとき
rank = ["INFP", "ISFP", "ISFJ", "INTP", "ENFP"]
poses = {
    "INFP": ["01", "02", "03"],
    "ISFP": ["01", "03", "03"],
    "ISFJ": ["01", "02", "03"],
    "INTP": ["01", "03", "04"],
    "ENFP": ["02", "02", "03"],
}

story_A = {"kind": "story", "scene": "cafe", "place": "友達とカフェでランチ", "time": "day",
           "cast": [{"type": "ESFJ", "x": 0.3, "pose": "01"}, {"type": "INFP", "x": 0.7, "pose": "01"}],
           "act": {"A1": {"ESFJ": "02"}, "A2": {"INFP": "02", "ESFJ": "01"}, "A3": {"INFP": "03"}},
           "chords": ["D", "Bm", "G", "A"],
           "lines": [["A1", F], ["A2", g(0.3)], ["A3", {"free": True, "gap": 0.45, "sfx": "inner"}], ["A4", g(0.4)], ["A5", g(0.3)]], "tail": 0.25}
story_C = {"kind": "story", "scene": "cafe", "time": "day",
           "marks": {"C4": {"ESFJ": "！"}, "C6": {"ESFJ": "♪"}},
           "cast": [{"type": "ESFJ", "x": 0.2, "pose": "01"}, {"type": "INFP", "x": 0.47, "pose": "03"},
                    {"type": "ENTJ", "x": 0.77, "pose": "01"}],
           "act": {"C1": {"ENTJ": "05"}, "C2": {"INFP": "02"}, "C3": {"INFP": "01"}, "C4": {"ESFJ": "02"},
                   "C6": {"ESFJ": "05"}},
           "chords": ["G", "A", "D", "Bm"],
           "lines": [["C1", {"free": True, "pre": 0.5, "sfx": "hint"}], ["C2", g(0.4)], ["C3", {"free": True, "gap": 0.35, "sfx": "inner"}],
                     ["C4", g(0.3)], ["C5", g(0.4)], ["C6", {"free": True, "gap": 0.4}]], "tail": 0.4}
match = {"kind": "match", "lines": [["M1", {}], ["MH1", {"gap": 0.3, "snap": 1}], ["MH2", {"gap": 0.24, "snap": 1}], ["M2", {"gap": 1.05, "snap": 2, "roll": True}], ["K2_ENTJ", {"gap": 0.05, "snap": 0.5}]], "minBeats": 10}
tip = {"kind": "tip", "lines": [["TP0", {}], ["TP1", {"gap": 0.2, "snap": 1}], ["TP2", {"gap": 0.12, "snap": 0.5}], ["TP3", {"gap": 0.2, "snap": 1}], ["TP4", {"gap": 0.2, "snap": 1}]]}
recap = {"kind": "recap", "lines": [["RC1", {}], ["RC2", {"gap": 0.16, "snap": 1}]], "minBeats": 10, "last": True}

wide = [story_A, {"kind": "title", "lines": [["TT1", {}], ["TT2", {"gap": 0.22, "snap": 1}]], "minBeats": 8}]
for r in (5, 4):
    wide.append(rank_seg(rank[r - 1], r, "normal", poses[rank[r - 1]]))
wide.append({"kind": "tier", "lines": [["TR3a", {}], ["TR3b", {"gap": 0.22, "snap": 1}]], "ranks": [3, 1], "minBeats": 6})
for r in (3, 2, 1):
    wide.append(rank_seg(rank[r - 1], r, "top", poses[rank[r - 1]]))
wide += [match, story_C, tip, recap]

# 切り抜きの冒頭（なに食べる？ → なんでもいい → 心の声）
hook_l = [["A1", F], ["A2", g(0.25)], ["A3", {"free": True, "gap": 0.35, "sfx": "inner"}]]
short1 = [dict(story_A, lines=hook_l + [["A4", g(0.35)]]), {"kind": "title", "lines": [["ST1", {}]], "minBeats": 4}]
for r in (5, 4, 3, 2, 1):
    short1.append(rank_seg(rank[r - 1], r, "top" if r == 1 else "normal", poses[rank[r - 1]]))
short1.append(dict(recap, minBeats=6))

short2 = [dict(story_A, lines=hook_l),
          dict(match, lines=[["SH3", {}]] + match["lines"][1:], minBeats=6),
          story_C,
          dict(recap, minBeats=6)]

ODAI = "友達とランチ。メニューを見て…"
sc = {
    "id": "ep04b",
    "title": "【16タイプ】友達とごはん、注文がなかなか決まらないタイプTOP5｜口では言わない「心の声」",
    "note": "第4話の作り直し。友達とカフェでランチ、メニューを見ているときの「口で言うこと」と「心の声」。TOP5 だけ。順位は16タイプのイメージで作った創作。人をタイプで決めつけない。",
    "fps": 30, "bpm": 124, "leadIn": 0.3, "endHold": 1.2,
    "rank": rank,
    "matchCap": "すぐ決めるタイプ！",
    "voices": e2["voices"],
    "types": e2["types"],
    "programs": {
        "wide": {"layout": "wide", "width": 1920, "height": 1080, "theme": "注文が決まらないタイプ TOP5", "odai": ODAI, "board": rank, "seq": wide},
        "short1": {"layout": "tall", "width": 1080, "height": 1920, "theme": "注文が決まらない TOP5", "odai": ODAI, "board": rank, "seq": short1},
        "short2": {"layout": "tall", "width": 1080, "height": 1920, "theme": "1位と相性がいいのは？", "odai": None, "board": None, "seq": short2},
    },
    "lines": lines,
}
out = ROOT / "src/episodes/ep04b/script.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(sc, ensure_ascii=False, indent=1))
used = {lid for p in sc["programs"].values() for s in p["seq"] for lid, _ in s["lines"]}
missing = used - set(lines)
print("lines", len(lines), "used", len(used), "missing", missing, "unused", sorted(set(lines) - used))
