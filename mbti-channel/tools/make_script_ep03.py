"""第3話（第2話の物語版）の台本 src/episodes/ep03/script.json を作る。声と順位は第2話を引き継ぐ。

    python3 tools/make_script_ep03.py      # 台本を書き直したら、このあと build_rank.py ep03 → render_ep.sh ep03
"""
import json, sys
from pathlib import Path
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent
e2 = json.loads((ROOT / "src/episodes/ep02/script.json").read_text())
L2 = e2["lines"]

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
# ---- 物語A: 冒頭（紅葉のおでかけ）
lines["A1"] = ln("c_ESTJ", "全員いる？次、展望台まで、行くよー！", ["全員いる？", "次、展望台まで行くよー！"], speed=1.12, intonation=1.7, pause=0.16)
lines["A2"] = ln("c_ISFJ", "うん、大丈夫！", ["うん、大丈夫！"], hl="大丈夫", speed=1.06, intonation=1.75)
lines["A3"] = ln("c_ISFJ", "……ほんとは、少し休みたい。", ["……ほんとは、", "少し休みたい。"], **INNER)
lines["A4"] = N("言わないけど、気づいてほしい。", ["言わないけど、気づいてほしい。"], speed=1.06, intonation=1.5, pause=0.18)
lines["A5"] = N("それが、察してほしい、という気持ち。", ["それが「察してほしい」", "という気持ち。"], speed=1.06, intonation=1.5)
lines["A6"] = N("いちばん察してほしいのは、どのタイプ？", ["いちばん察してほしいのは、", "どのタイプ？"], speed=1.08, intonation=1.65)
# ---- タイトル・区切り
lines["TT1"] = dict(L2["TT1"])
lines["TT2"] = N("お題は、つかれて、少し休みたいとき！", ["お題：つかれて、少し休みたいとき"], speed=1.1, intonation=1.6, pause=0.1)
lines["TR1"] = N("まずは、すぐ言える組から！", ["まずは「すぐ言える組」から！"], speed=1.12, intonation=1.6, pause=0.08)
lines["TR2"] = N("ここからは、ちょっと遠回し組！", ["ここからは「遠回し組」！"], speed=1.1, intonation=1.6, pause=0.08)
lines["TR3a"] = N("のこるは、あと3人！", ["のこるは、あと3人！"], speed=1.08, intonation=1.7, pause=0.1)
lines["TR3b"] = N("1位は、もう、わかったかな？", ["1位、もうわかった？"], speed=1.1, intonation=1.65, pause=0.1)
for r in range(1, 17):
    lines[f"R{r}"] = dict(L2[f"R{r}"])
for k, v in L2.items():
    if k.startswith("K_") or k == "K2_ESTJ" or k in ("HINT_INFP", "HINT_INFJ", "HINT_ISFJ", "HINT_ESTP", "HINT_ENTP", "HINT_ESTJ", "MH1", "MH2", "M1", "M2", "SH3", "TP1", "TP3", "RC2", "ST1"):
        lines[k] = dict(v)
# ---- 順位ごとのひとこと（お題：つかれて、少し休みたいとき）
say = {
    "ESTJ": ("つかれた。10分、休憩にしよう。", ["つかれた。", "10分、休憩にしよう。"], "休憩にしよう", dict(speed=1.1, intonation=1.5)),
    "ENTP": ("休憩しながら、作戦会議しよう！", ["休憩しながら、", "作戦会議しよう！"], "作戦会議", dict(speed=1.14, intonation=1.75)),
    "ESTP": ("つかれた！ベンチまで、競争な！", ["つかれた！", "ベンチまで競争な！"], "競争な", dict(speed=1.16, intonation=1.8, pause=0.14)),
    "ENTJ": ("全員、ここで休憩。5分後に出発。", ["全員、ここで休憩。", "5分後に出発。"], "ここで休憩", dict(speed=1.1, intonation=1.45, pause=0.14)),
    "ISTP": ("……ちょっと、休む。", ["……ちょっと、休む。"], None, dict(speed=0.98, intonation=1.2, pause=0.2)),
    "ESFP": ("つかれたー！おやつタイムにしよ！", ["つかれたー！", "おやつタイムにしよ！"], "おやつタイム", dict(speed=1.14, intonation=1.8)),
    "INTP": ("休まず登るのは、非効率だと思う。", ["休まず登るのは、", "非効率だと思う。"], "非効率", dict(speed=1.08, intonation=1.4)),
    "INTJ": ("休憩できる場所は、調べてある。", ["休憩できる場所は、", "調べてある。"], "調べてある", dict(speed=1.06, intonation=1.35)),
    "ISTJ": ("次の休憩所まで、あと何分？", ["次の休憩所まで、", "あと何分？"], "あと何分", dict(speed=1.06, intonation=1.45)),
    "ENFP": ("あのカフェ、気になるー！チラッ。", ["あのカフェ、気になるー！", "チラッ…"], "チラッ", dict(speed=1.08, intonation=1.8, pause=0.3)),
    "ENFJ": ("みんな、つかれてない？やすもっか！", ["みんな、つかれてない？", "休もっか！"], "みんな", dict(speed=1.1, intonation=1.7, pause=0.14)),
    "ESFJ": ("ふうー……けっこう、歩いたねえ。", ["ふぅ〜…", "けっこう歩いたねぇ。"], "ふぅ〜", dict(speed=1.02, intonation=1.6, pause=0.2)),
    "ISFP": ("……べつに、へいき。", ["……べつに、へいき。"], None, dict(speed=0.98, intonation=1.25, pause=0.16)),
    "INFP": ("わたしの足、もう、冬眠したいって……", ["わたしの足、もう", "冬眠したいって…"], "冬眠", dict(speed=1.0, intonation=1.55, pause=0.14)),
    "INFJ": ("ううん、平気。気にしないで。", ["ううん、平気。", "気にしないで。"], None, dict(speed=0.98, intonation=1.25, pause=0.18)),
    "ISFJ": ("大丈夫、大丈夫！みんなに合わせるよ！", ["大丈夫、大丈夫！", "みんなに合わせるよ！"], "大丈夫", dict(speed=1.06, intonation=1.6, pause=0.14)),
}
for ty, (text, disp, hl, d) in say.items():
    lines[f"L_{ty}"] = ln(f"c_{ty}", text, disp, hl=hl, **{"pause": 0.12, **d})
punch = {
    "INTP": ("休みたい、を理屈で言う！", ["「休みたい」を理屈で言う！"]),
    "INTJ": ("つかれた、とは言わない！", ["「つかれた」とは言わない！"]),
    "ISTJ": ("時間で、遠回しにアピール！", ["時間で、遠回しにアピール！"]),
    "ENFP": ("休みたい、をカフェにたくした！", ["「休みたい」を", "カフェにたくした！"]),
    "ENFJ": ("自分のことは、あと回し！", ["自分のことは、あと回し！"]),
    "ESFJ": ("ため息で、気づいてアピール！", ["ため息で、気づいてアピール！"]),
    "ISFP": ("顔に、ぜんぶ書いてある！", ["顔に、ぜんぶ書いてある！"]),
    "INFP": ("伝わるまで、ちょっと遠回り！", ["伝わるまで、ちょっと遠回り！"]),
    "INFJ": ("その平気、ほんとは、平気じゃない！", ["その「平気」、", "ほんとは平気じゃない！"]),
    "ISFJ": ("その大丈夫、たぶん、大丈夫じゃない！", ["その「大丈夫」、", "たぶん大丈夫じゃない！"]),
    "ENTJ": ("休憩まで、きっちり指示！", ["休憩まで、きっちり指示！"]),
    "ESTP": ("つかれてるのに、走る！", ["つかれてるのに、走る！"]),
    "ENTP": ("休むより、しゃべりたい！", ["休むより、しゃべりたい！"]),
    "ESTJ": ("休憩も、予定に入れる！", ["休憩も、予定に入れる！"]),
}
for ty, (text, disp) in punch.items():
    lines[f"P_{ty}"] = N(text, disp, speed=1.13, intonation=1.6, pause=0.08)
# ---- 物語B: そのあと（夕方）
lines["B1"] = ln("c_ESTJ", "展望台まで、あと30分！がんばろう！", ["展望台まで、あと30分！", "がんばろう！"], hl="あと30分", speed=1.12, intonation=1.7, pause=0.14)
lines["B2"] = ln("c_ISFJ", "……あと30分。もう、足が……", ["……あと30分。", "もう、足が…"], **INNER)
# ---- 物語C: 気づいて、聞いてくれた
lines["C1"] = ln("c_ESTJ", "ちょっと待って。顔、つかれてない？", ["ちょっと待って。", "顔、つかれてない？"], hl="つかれてない？", speed=1.06, intonation=1.55, pause=0.22)
lines["C2"] = ln("c_ISFJ", "え……だ、大丈夫……", ["え…だ、大丈夫…"], speed=1.0, intonation=1.3, pause=0.16)
lines["C3"] = ln("c_ESTJ", "大丈夫じゃないなら、いって。どうしたい？", ["大丈夫じゃないなら、言って。", "どうしたい？"], hl="どうしたい？", speed=1.06, intonation=1.5, pause=0.2)
lines["C4"] = ln("c_ISFJ", "……じゃあ、10分だけ、休んでもいい？", ["……じゃあ、10分だけ、", "休んでもいい？"], hl="休んでもいい？", speed=1.0, intonation=1.45, pause=0.18)
lines["C5"] = ln("c_ESTJ", "もちろん！予定、組み直すね！", ["もちろん！", "予定、組み直すね！"], hl="組み直す", speed=1.12, intonation=1.75, pause=0.14)
lines["C6"] = N("察してもらえなくても、聞いてもらえたら、言える。", ["察してもらえなくても、", "聞いてもらえたら、言える。"], speed=1.06, intonation=1.5, pause=0.14)
lines["C7"] = ln("c_ISFJ", "……言ってみて、よかった。", ["……言ってみて、よかった。"], **{**INNER, "intonation": 1.3})
# ---- ワンポイント（おうちでも）
lines["TP0"] = N("おうちでも、同じ。", ["おうちでも、同じ。"], speed=1.08, intonation=1.55)
lines["TP2"] = ln("c_ESTJ", "わかった！まかせて！", ["わかった！", "まかせて！"], speed=1.12, intonation=1.75, pause=0.14)
lines["TP4"] = N("気づいた人は、どうしたい？って、聞いてみて。", ["気づいた人は、", "「どうしたい？」って聞いてみて。"], speed=1.08, intonation=1.5, pause=0.12)
# ---- まとめ
lines["RC1"] = N("あなたと、身近な人は、何位だった？", ["あなたと身近な人は、", "何位だった？"], speed=1.08, intonation=1.6, pause=0.1)
lines["SE1"] = dict(L2["SE1"])
lines["SE2"] = dict(L2["SE2"])
lines["SH2"] = N("反対に、休みたいって、すぐ言えるのは？", ["反対に、「休みたい」を", "すぐ言えるのは？"], speed=1.1, intonation=1.65)
lines["ST2"] = N("すぐ言える度、トップフォー！", ["すぐ言える度 TOP4！"], kana="ス'グ/イエ'ルド、トップ'フォオ", speed=1.1, intonation=1.6, pause=0.08)  # 読みの指定なしだと「度」を「タビ」と読む

F = {"free": True}
def g(x): return {"free": True, "gap": x}

def rank_seg(ty, r, mode, poses):
    s = {"kind": "rank", "type": ty, "rank": r, "mode": mode, "poses": poses}
    if mode == "quick":
        s["lines"] = [[f"R{r}", {}], [f"K_{ty}", {"gap": 0.04, "snap": 0.5}], [f"L_{ty}", {"gap": 0.1, "snap": 0.5}]]
    elif mode == "normal":
        s["lines"] = [[f"R{r}", {}], [f"K_{ty}", {"gap": 0.04, "snap": 0.5}], [f"L_{ty}", {"gap": 0.1, "snap": 0.5}], [f"P_{ty}", {"gap": 0.12, "snap": 1}]]
    else:
        s["lines"] = [[f"R{r}", {}], [f"HINT_{ty}", {"gap": 0.22, "snap": 1}], [f"K_{ty}", {"gap": 1.05, "snap": 2, "roll": True}], [f"L_{ty}", {"gap": 0.1, "snap": 0.5}], [f"P_{ty}", {"gap": 0.12, "snap": 1}]]
    return s

# 第2話の各順位の絵の動き（発表後・ひとこと・ツッコミ）を引き継ぐ
P2 = {}
for p in e2["programs"].values():
    for s in p["seq"]:
        if s["kind"] == "rank":
            P2[s["type"]] = s["poses"]
rank = e2["rank"]

def mode_of(r):
    return "quick" if r >= 11 else "normal" if r >= 4 else "top"

cast_A = [
    {"type": "ISFJ", "x": 0.3, "pose": "01"},
    {"type": "ESTJ", "x": 0.72, "pose": "05"},
]
crowd_day = ["ENFP", "ESTP", "INFP", "ENTP", "ESFJ"]
crowd_eve = ["ENFP", "INFP", "ESFJ"]
act_A = {"A1": {"ESTJ": "02"}, "A2": {"ISFJ": "02", "ESTJ": "05"}, "A3": {"ISFJ": "04"}}
story_A = {"kind": "story", "place": "紅葉を見に、みんなでおでかけ", "time": "day", "cast": cast_A, "crowd": crowd_day, "act": act_A,
           "chords": ["D", "Bm", "G", "A"],
           "lines": [["A1", F], ["A2", g(0.3)], ["A3", {"free": True, "gap": 0.45, "sfx": "inner"}], ["A4", g(0.4)], ["A5", g(0.28)], ["A6", g(0.3)]], "tail": 0.25}
story_B = {"kind": "story", "place": "1時間後……", "time": "evening", "crowd": crowd_eve,
           "cast": [{"type": "ISFJ", "x": 0.26, "pose": "04"}, {"type": "ESTJ", "x": 0.8, "pose": "05", "far": 0.82}],
           "act": {"B1": {"ESTJ": "02"}, "B2": {"ESTJ": "05"}},
           "chords": ["Bm", "G", "Bm", "A"],
           "lines": [["B1", F], ["B2", {"free": True, "gap": 0.4, "sfx": "inner"}]], "tail": 0.2}
story_C = {"kind": "story", "time": "evening", "bench": True, "marks": {"C1": {"ESTJ": "！"}, "C5": {"ESTJ": "♪"}},
           "cast": [{"type": "ISFJ", "x": 0.3, "pose": "04"}, {"type": "ESTJ", "x": 0.8, "pose": "01", "far": 0.82, "walk": {"to": 0.68, "at": "C1"}}],
           "act": {"C1": {"ESTJ": "03"}, "C2": {"ISFJ": "04"}, "C3": {"ESTJ": "01"}, "C4": {"ISFJ": "03"}, "C5": {"ESTJ": "05", "ISFJ": "02"}, "C7": {"ISFJ": "02", "ESTJ": "02"}},
           "chords": ["G", "A", "D", "Bm"],
           "lines": [["C1", {"free": True, "sfx": "hint"}], ["C2", g(0.3)], ["C3", g(0.32)], ["C4", g(0.4)], ["C5", g(0.3)], ["C6", g(0.45)], ["C7", {"free": True, "gap": 0.4}]], "tail": 0.4}
match = {"kind": "match", "lines": [["M1", {}], ["MH1", {"gap": 0.3, "snap": 1}], ["MH2", {"gap": 0.24, "snap": 1}], ["M2", {"gap": 1.05, "snap": 2, "roll": True}], ["K2_ESTJ", {"gap": 0.05, "snap": 0.5}]], "minBeats": 10}
tip = {"kind": "tip", "lines": [["TP0", {}], ["TP1", {"gap": 0.2, "snap": 1}], ["TP2", {"gap": 0.12, "snap": 0.5}], ["TP3", {"gap": 0.2, "snap": 1}], ["TP4", {"gap": 0.2, "snap": 1}]]}

wide = [story_A,
        {"kind": "title", "lines": [["TT1", {}], ["TT2", {"gap": 0.22, "snap": 1}]], "minBeats": 10},
        {"kind": "tier", "lines": [["TR1", {}]], "ranks": [16, 11], "minBeats": 4}]
for r in range(16, 10, -1):
    wide.append(rank_seg(rank[r - 1], r, "quick", P2[rank[r - 1]]))
wide.append({"kind": "tier", "lines": [["TR2", {}]], "ranks": [10, 4], "minBeats": 4})
for r in range(10, 3, -1):
    wide.append(rank_seg(rank[r - 1], r, "normal", P2[rank[r - 1]]))
wide.append({"kind": "tier", "lines": [["TR3a", {}], ["TR3b", {"gap": 0.22, "snap": 1}]], "ranks": [3, 1], "minBeats": 6})
for r in range(3, 0, -1):
    wide.append(rank_seg(rank[r - 1], r, "top", P2[rank[r - 1]]))
wide += [story_B, match, story_C, tip,
         {"kind": "recap", "lines": [["RC1", {}], ["RC2", {"gap": 0.16, "snap": 1}]], "minBeats": 14, "last": True}]

hook_s = {**story_A, "act": {"A2": {"ISFJ": "02"}, "A3": {"ISFJ": "04"}}, "lines": [["A2", F], ["A3", {"free": True, "gap": 0.4, "sfx": "inner"}], ["A4", g(0.35)]]}
short1 = [dict(hook_s, lines=hook_s["lines"] + [["A6", g(0.28)]]),
          {"kind": "title", "lines": [["ST1", {}]], "minBeats": 4}]
for r in range(4, 0, -1):
    short1.append(rank_seg(rank[r - 1], r, "normal" if r == 4 else "top", P2[rank[r - 1]]))
short1.append({"kind": "recap", "lines": [["SE1", {}], ["RC2", {"gap": 0.16, "snap": 1}]], "minBeats": 8, "last": True})

short2 = [dict(hook_s, lines=hook_s["lines"]),
          dict(match, lines=[["SH3", {}]] + match["lines"][1:], minBeats=6),
          story_C,
          {"kind": "recap", "lines": [["SE2", {}], ["RC2", {"gap": 0.16, "snap": 1}]], "minBeats": 6, "last": True}]

talk = ["ENTJ", "ESTP", "ENTP", "ESTJ"]
short3 = [dict(hook_s, lines=hook_s["lines"][:2] + [["SH2", g(0.35)]]),
          {"kind": "title", "lines": [["ST2", {}]], "minBeats": 4}]
for i, ty in enumerate(talk):
    r = 4 - i
    short3.append(rank_seg(ty, r, "normal" if r == 4 else "top", P2[ty]))
short3.append({"kind": "recap", "lines": [["SE2", {}], ["RC2", {"gap": 0.16, "snap": 1}]], "minBeats": 8, "last": True})

sc = {
    "id": "ep03",
    "title": "【物語で見る】察してほしい度ランキング｜「大丈夫」の本当の意味【16タイプ】",
    "note": "第2話（察してほしい度ランキング）を、物語でわかるように作り直した版。お題は「つかれて、少し休みたいとき」。順位は16タイプのイメージで作った創作。人をタイプで決めつけない。",
    "fps": 30, "bpm": 124, "leadIn": 0.3, "endHold": 1.2,
    "rank": rank,
    "voices": e2["voices"],
    "types": e2["types"],
    "programs": {
        "wide": {"layout": "wide", "width": 1920, "height": 1080, "theme": "察してほしい度ランキング", "odai": "お題：つかれて、少し休みたいとき", "board": rank, "seq": wide},
        "short1": {"layout": "tall", "width": 1080, "height": 1920, "theme": "察してほしい度 TOP4", "odai": "お題：つかれて、少し休みたいとき", "board": rank[:4], "seq": short1},
        "short2": {"layout": "tall", "width": 1080, "height": 1920, "theme": "1位と相性がいいのは？", "odai": None, "board": None, "seq": short2},
        "short3": {"layout": "tall", "width": 1080, "height": 1920, "theme": "すぐ言える度 TOP4", "odai": "お題：つかれて、少し休みたいとき", "board": talk[::-1], "seq": short3},
    },
    "lines": lines,
}
(ROOT / "src/episodes/ep03/script.json").write_text(json.dumps(sc, ensure_ascii=False, indent=1))
used = {lid for p in sc["programs"].values() for s in p["seq"] for lid, _ in s["lines"]}
missing = used - set(lines)
print("lines", len(lines), "used", len(used), "missing", missing, "unused", sorted(set(lines) - used))
