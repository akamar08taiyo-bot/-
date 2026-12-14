"""第4話「【物語で見る】"なんでもいい"言っちゃう度ランキング」の台本 src/episodes/ep04/script.json を作る。

    python3 tools/make_script_ep04.py      # 台本を書き直したら、このあと build_rank.py ep04 → render_ep.sh ep04

企画書の投稿順2番目「『ご飯なんでもいいよ』で、献立を決める仕事が残った」を、第3話と同じ
「物語＋ランキング」の形にした回。声と、各タイプの名前の読み上げ（K_〜）は第2話を引き継ぐ。
順位は16タイプのイメージで作った創作。人をタイプで決めつけない。
"""
import json, sys
from pathlib import Path
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent
e2 = json.loads((ROOT / "src/episodes/ep02/script.json").read_text())
e3 = json.loads((ROOT / "src/episodes/ep03/script.json").read_text())
L2 = e2["lines"]
L3 = e3["lines"]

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

# 「なんでもいい度」の読み（指定しないと「度」を「タビ」と読むことがある）
NDK = "ナンデモイイ'ド"

lines = {}
# ---- 物語A: 冒頭（休みの日の公園。お昼どうする？）
lines["A1"] = ln("c_ESFJ", "おなかすいたね！お昼、なに食べたい？", ["おなかすいたね！", "お昼、なに食べたい？"], hl="なに食べたい？", speed=1.1, intonation=1.7, pause=0.16)
lines["A2"] = ln("c_INFP", "なんでもいいよー！", ["なんでもいいよ〜！"], hl="なんでもいい", speed=1.04, intonation=1.75)
lines["A3"] = ln("c_ESFJ", "じゃあ、ラーメンは？", ["じゃあ、ラーメンは？"], speed=1.1, intonation=1.65)
lines["A4"] = ln("c_INFP", "ラーメンは……きのう、食べた……", ["ラーメンは…", "きのう食べた…"], speed=0.98, intonation=1.4, pause=0.22)
lines["A5"] = ln("c_ESFJ", "……なんでもいい、って、言ったのに。", ["……「なんでもいい」って", "言ったのに。"], **INNER)
lines["A6"] = N("なんでもいい。でも、なんでもよくない。", ["「なんでもいい」", "でも、なんでもよくない。"], speed=1.06, intonation=1.5, pause=0.2)
lines["A7"] = N("つい、なんでもいい、って言っちゃうのは、どのタイプ？", ["つい「なんでもいい」って", "言っちゃうのは、どのタイプ？"], speed=1.08, intonation=1.65)
# ---- タイトル・区切り
lines["TT1"] = N("全16タイプを、なんでもいい度で、ランキング！", ["全16タイプを", "なんでもいい度でランキング！"],
                 kana=f"ゼ'ンジュウ/ロ_クタ'イプオ、{NDK}デ、ランキング'", speed=1.12, intonation=1.6, pause=0.1)
lines["TT2"] = N("お題は、お昼、なに食べたい？と、聞かれたとき！", ["お題：「お昼、なに食べたい？」", "と聞かれたとき"], speed=1.1, intonation=1.6, pause=0.1)
lines["TR1"] = N("まずは、すぐ決める組から！", ["まずは「すぐ決める組」から！"], speed=1.12, intonation=1.6, pause=0.08)
lines["TR2"] = N("ここからは、ちょっと迷う組！", ["ここからは「迷う組」！"], speed=1.1, intonation=1.6, pause=0.08)
lines["TR3a"] = dict(L3["TR3a"])
lines["TR3b"] = dict(L3["TR3b"])
for r in range(1, 17):
    lines[f"R{r}"] = dict(L2[f"R{r}"])
for k, v in L2.items():
    if k.startswith("K_") or k in ("HINT_ESTP", "HINT_ESTJ", "M1", "M2", "RC2", "SE1"):
        lines[k] = dict(v)
# 相性の発表で読む名前（第2話の K2_ESTJ と同じ作り。区間の中で同じ行IDを2回使わないため）
lines["K2_ENTJ"] = {**L2["K_ENTJ"], "dir": {"speed": 1.15, "intonation": 1.3, "pause": 0.06}}
# ---- 順位ごとのひとこと（お題：「お昼、なに食べたい？」と聞かれたとき）
say = {
    "ENTJ": ("駅前のパスタ。もう、予約した。", ["駅前のパスタ。", "もう予約した。"], "予約した", dict(speed=1.1, intonation=1.45, pause=0.14)),
    "ESTJ": ("じゅうにじに、定食屋。はい、決まり！",  # 「12時に」は「ジュウ／ニジニ」と切れるので、かなで書く
              ["12時に定食屋。", "はい、決まり！"], "決まり", dict(speed=1.1, intonation=1.55)),
    "ESTP": ("肉！いますぐ、肉！", ["肉！", "いますぐ肉！"], "肉", dict(speed=1.16, intonation=1.8, pause=0.14)),
    "ESFP": ("パンケーキ！写真、とりたい！", ["パンケーキ！", "写真とりたい！"], "パンケーキ", dict(speed=1.14, intonation=1.8)),
    "ENTP": ("新しいカレー屋、行ってみない？", ["新しいカレー屋、", "行ってみない？"], "新しい", dict(speed=1.14, intonation=1.75)),
    "ISTP": ("……ラーメン。", ["……ラーメン。"], None, dict(speed=0.98, intonation=1.2, pause=0.2)),
    "ISTJ": ("いつもの、そば屋で、いいか？", ["いつものそば屋で、", "いいか？"], "いつもの", dict(speed=1.04, intonation=1.4)),
    "INTJ": ("すいてる店を、3つ、調べておいた。", ["すいてる店を、", "3つ調べておいた。"], "調べておいた", dict(speed=1.06, intonation=1.35)),
    "ENFP": ("オムライス！……あ、ラーメンも、いいなあ！", ["オムライス！…あ、", "ラーメンもいいなぁ！"], "ラーメンも", dict(speed=1.1, intonation=1.8, pause=0.2)),
    "ESFJ": ("みんなは、なにがいい？", ["みんなは、", "なにがいい？"], "みんな", dict(speed=1.1, intonation=1.7)),
    "INTP": ("おなかの空き具合と、距離によるかな。", ["おなかの空き具合と、", "距離によるかな。"], "よるかな", dict(speed=1.06, intonation=1.4)),
    "ENFJ": ("みんなが、食べたいもので、いいよ！", ["みんなが食べたい", "もので、いいよ！"], "みんな", dict(speed=1.1, intonation=1.7, pause=0.14)),
    "INFJ": ("わたしは、みんなに合わせるよ。", ["わたしは、", "みんなに合わせるよ。"], "合わせる", dict(speed=1.0, intonation=1.3, pause=0.16)),
    "ISFJ": ("あなたの好きなお店で、いいよ。", ["あなたの好きな", "お店で、いいよ。"], "あなたの", dict(speed=1.02, intonation=1.45, pause=0.14)),
    "ISFP": ("……おいしいなら、なんでも。", ["……おいしいなら、", "なんでも。"], None, dict(speed=0.98, intonation=1.25, pause=0.18)),
    "INFP": ("なんでもいいよー。あ、でも、からいのは、ちょっと……",  # 「辛い」はツライと読むので、かなで書く
              ["なんでもいいよ〜。あ、", "でも辛いのはちょっと…"], "なんでもいい", dict(speed=1.02, intonation=1.6, pause=0.16)),
}
for ty, (text, disp, hl, d) in say.items():
    lines[f"L_{ty}"] = ln(f"c_{ty}", text, disp, hl=hl, **{"pause": 0.12, **d})
punch = {
    "ISTJ": ("いつもの、が安心！", ["「いつもの」が安心！"]),
    "INTJ": ("下調べは、完ぺき！", ["下調べは、完ぺき！"]),
    "ENFP": ("決めたそばから、迷いだす！", ["決めたそばから、迷いだす！"]),
    "ESFJ": ("まず、みんなに聞く！", ["まず、みんなに聞く！"]),
    "INTP": ("考えるうちに、おなかがすく！", ["考えるうちに、", "おなかがすく！"]),
    "ENFJ": ("みんなの食べたい、が最優先！", ["みんなの「食べたい」が", "最優先！"]),
    "INFJ": ("希望は、心にしまってる！", ["希望は、心にしまってる！"]),
    "ISFJ": ("自分の食べたい、は、あと回し！", ["自分の「食べたい」は", "あと回し！"]),
    "ISFP": ("ほんとは、気分で決めたい！", ["ほんとは、気分で決めたい！"]),
    "INFP": ("なんでもいい、には、条件つき！", ["「なんでもいい」", "には条件つき！"]),
    # すぐ決める度（short3）
    "ESFP": ("映えで、即決！", ["映えで、即決！"]),
    "ESTP": ("迷う時間、ゼロ！", ["迷う時間、ゼロ！"]),
    "ESTJ": ("時間まで、決まってる！", ["時間まで、決まってる！"]),
    "ENTJ": ("聞く前に、予約ずみ！", ["聞く前に、予約ずみ！"]),
}
for ty, (text, disp) in punch.items():
    lines[f"P_{ty}"] = N(text, disp, speed=1.13, intonation=1.6, pause=0.08)
hint = {
    "ISFJ": ("ヒント。人の好みを、よく覚えてる。", ["人の好みを", "よく覚えてる"]),
    "ISFP": ("ヒント。その日の気分を、大事にする。", ["その日の気分を", "大事にする"]),
    "INFP": ("ヒント。なんでもいい、と言いつつ……", ["「なんでもいい」", "と言いつつ…"]),
    "ENTJ": ("ヒント。段取りが、とにかく速い。", ["段取りが", "とにかく速い"]),
}
for ty, (text, disp) in hint.items():
    lines[f"HINT_{ty}"] = N(text, disp, speed=1.08, intonation=1.4, pause=0.14)
# ---- 物語B: 30分後（まだ決まらない）
lines["B1"] = ln("c_ESFJ", "パスタ？和食？中華？カフェ？", ["パスタ？和食？", "中華？カフェ？"], speed=1.14, intonation=1.75, pause=0.1)
lines["B2"] = ln("c_INFP", "うーん……どれでも……", ["うーん…", "どれでも…"], speed=0.98, intonation=1.35, pause=0.24)
lines["B3"] = ln("c_INFP", "……ほんとは、パスタの気分。でも、みんなは、ちがうかも。", ["……ほんとは、パスタの気分。", "でも、みんなはちがうかも。"], **INNER)
lines["B4"] = ln("c_ESFJ", "……決めるの、ぜんぶ、わたし？", ["……決めるの、", "ぜんぶ、わたし？"], **INNER)
# ---- 相性
lines["MH1"] = N("ヒント1。選ぶのが、とにかく速い。", ["選ぶのが", "とにかく速い"], speed=1.08, intonation=1.4, pause=0.14)
lines["MH2"] = N("ヒント2。選択肢を、2つにしぼる。", ["選択肢を", "2つにしぼる"], speed=1.08, intonation=1.4, pause=0.14)
lines["SH3"] = N("なんでもいい度、1位のタイプと、相性がいいのは……", ["なんでもいい度1位と", "相性がいいのは…？"],
                 kana=f"{NDK}、イチイ'ノ/タ'イ_プト、アイショ'オガ/イ'イ/ノワ'", speed=1.08, intonation=1.55, pause=0.1, stretch=1.5)
# ---- 物語C: 2つにしぼって聞いてみた
lines["C1"] = ln("c_ENTJ", "パスタと、和食。どっちがいい？", ["パスタと和食。", "どっちがいい？"], hl="どっちがいい？", speed=1.06, intonation=1.5, pause=0.2)
lines["C2"] = ln("c_INFP", "……パスタ！", ["……パスタ！"], hl="パスタ", speed=1.06, intonation=1.75, pause=0.2)
lines["C3"] = ln("c_ESFJ", "え、すぐ決まった！", ["え、すぐ決まった！"], speed=1.12, intonation=1.8, pause=0.1)
lines["C4"] = ln("c_ENTJ", "2つなら、選びやすいでしょ。", ["2つなら、", "選びやすいでしょ。"], hl="2つなら", speed=1.04, intonation=1.4, pause=0.16)
lines["C5"] = N("なんでもいい、の人も、2つなら、選びやすい。", ["「なんでもいい」の人も", "2つなら選びやすい。"], speed=1.06, intonation=1.5, pause=0.14)
# 「プリンと」は「プリント」に聞こえるので、アイスを先に言う
lines["C6"] = ln("c_ESFJ", "じゃあ、デザートは、アイスと、プリン、どっち？", ["じゃあデザートは、", "アイスとプリン、どっち？"], hl="どっち？", speed=1.1, intonation=1.7, pause=0.12)
lines["C7"] = ln("c_INFP", "プリン！", ["プリン！"], speed=1.1, intonation=1.8)
lines["C8"] = ln("c_ENTJ", "……プリン。", ["……プリン。"], speed=1.0, intonation=1.3, pause=0.16)
lines["C9"] = ln("c_ESFJ", "……決める係、ちょっと、楽になった。", ["……決める係、", "ちょっと楽になった。"], **{**INNER, "intonation": 1.3})
# ---- ワンポイント（おうちでも）
lines["TP0"] = dict(L3["TP0"])
lines["TP1"] = ln("c_ESFJ", "今夜は、カレーと、おうどんなら、どっちがいい？", ["今夜は、", "カレーとおうどんなら、", "どっちがいい？"], hl="どっちがいい？", speed=1.06, intonation=1.5, pause=0.12)
lines["TP2"] = ln("c_INFP", "カレー！", ["カレー！"], speed=1.1, intonation=1.8)
# 「エーと」は「えーと」に聞こえるので、文字（AとB）は使わない
lines["TP3"] = N("なに食べたい？より、2つのうち、どっち？", ["「なに食べたい？」より", "「2つのうち、どっち？」"], speed=1.06, intonation=1.5, pause=0.16)
lines["TP4"] = N("聞かれた人は、どっちか、ひとつ、選んでみて。", ["聞かれた人は、", "どっちか1つ、選んでみて。"], speed=1.08, intonation=1.5, pause=0.12)
# ---- まとめ・切り抜き用
lines["RC1"] = dict(L3["RC1"])
# 「決める派と」は「キメル／ハト」と切れるので「人」にする。「いい人」はイイジンと読むので、かなで書く
lines["SE2"] = N("決める人と、なんでもいいひと。あなたは、どっち？", ["「決める人」と「なんでもいい人」", "あなたはどっち？"], speed=1.08, intonation=1.6, pause=0.14)
lines["SH2"] = N("反対に、すぐ決められるのは？", ["反対に、", "すぐ決められるのは？"], speed=1.1, intonation=1.65)
lines["ST1"] = N("なんでもいい度、トップフォー！", ["なんでもいい度 TOP4！"], kana=f"{NDK}、トップ'フォオ", cue="なんでもいい度 TOP4！", speed=1.1, intonation=1.6, pause=0.08)
lines["ST2"] = N("すぐ決める度、トップフォー！", ["すぐ決める度 TOP4！"], kana="ス'グ/キメ'ルド、トップ'フォオ", speed=1.1, intonation=1.6, pause=0.08)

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

# 各順位の絵の動き（発表後・ひとこと・ツッコミ）は第2話のものを使う
P2 = {}
for p in e2["programs"].values():
    for s in p["seq"]:
        if s["kind"] == "rank":
            P2[s["type"]] = s["poses"]

# なんでもいい度（1位→16位）
rank = ["INFP", "ISFP", "ISFJ", "INFJ", "ENFJ", "INTP", "ESFJ", "ENFP", "INTJ", "ISTJ", "ISTP", "ENTP", "ESFP", "ESTP", "ESTJ", "ENTJ"]
assert sorted(rank) == sorted(e2["rank"])

crowd_day = ["ENFP", "ESTP", "ISFJ", "ENTP", "ISTJ"]
story_A = {"kind": "story", "place": "休みの日、みんなで公園へ", "time": "day", "crowd": crowd_day,
           "cast": [{"type": "ESFJ", "x": 0.3, "pose": "01"}, {"type": "INFP", "x": 0.72, "pose": "01"}],
           "act": {"A1": {"ESFJ": "02"}, "A2": {"INFP": "02", "ESFJ": "01"}, "A3": {"ESFJ": "05"}, "A4": {"INFP": "04"}, "A5": {"ESFJ": "04"}},
           "marks": {"A4": {"ESFJ": "？"}},
           "chords": ["D", "Bm", "G", "A"],
           "lines": [["A1", F], ["A2", g(0.3)], ["A3", g(0.3)], ["A4", g(0.3)], ["A5", {"free": True, "gap": 0.45, "sfx": "inner"}],
                     ["A6", g(0.4)], ["A7", g(0.3)]], "tail": 0.25}
story_B = {"kind": "story", "place": "30分後……", "time": "day", "crowd": ["ENFP", "ISFJ", "ENTP"],
           "cast": [{"type": "ESFJ", "x": 0.3, "pose": "03"}, {"type": "INFP", "x": 0.72, "pose": "03"}],
           "act": {"B1": {"ESFJ": "02"}, "B2": {"INFP": "04"}, "B3": {"INFP": "03"}, "B4": {"ESFJ": "04"}},
           "chords": ["Bm", "G", "Bm", "A"],
           "lines": [["B1", F], ["B2", g(0.3)], ["B3", {"free": True, "gap": 0.4, "sfx": "inner"}], ["B4", {"free": True, "gap": 0.35}]], "tail": 0.2}
# ENTJ が歩いてくる。最初の行の前に間（pre）をとって、歩く姿が見えるようにする
story_C = {"kind": "story", "time": "day",
           "marks": {"C3": {"ESFJ": "！"}, "C9": {"ESFJ": "♪"}},
           "cast": [{"type": "ESFJ", "x": 0.2, "pose": "04"}, {"type": "INFP", "x": 0.46, "pose": "03"},
                    {"type": "ENTJ", "x": 0.95, "pose": "01", "far": 0.86, "walk": {"to": 0.76, "at": "C1"}}],
           "act": {"C1": {"ENTJ": "05"}, "C2": {"INFP": "02"}, "C3": {"ESFJ": "02"}, "C4": {"ENTJ": "01"},
                   "C6": {"ESFJ": "05"}, "C7": {"INFP": "01"}, "C8": {"ENTJ": "02"}, "C9": {"ESFJ": "05", "INFP": "02"}},
           "chords": ["G", "A", "D", "Bm"],
           "lines": [["C1", {"free": True, "pre": 0.9, "sfx": "hint"}], ["C2", g(0.4)], ["C3", g(0.2)], ["C4", g(0.3)], ["C5", g(0.4)],
                     ["C6", g(0.4)], ["C7", g(0.25)], ["C8", g(0.25)], ["C9", {"free": True, "gap": 0.45}]], "tail": 0.4}
match = {"kind": "match", "lines": [["M1", {}], ["MH1", {"gap": 0.3, "snap": 1}], ["MH2", {"gap": 0.24, "snap": 1}], ["M2", {"gap": 1.05, "snap": 2, "roll": True}], ["K2_ENTJ", {"gap": 0.05, "snap": 0.5}]], "minBeats": 10}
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

# 切り抜きの冒頭（お昼なに食べたい？ → なんでもいい → ラーメンは？ → きのう食べた）
hook_l = [["A1", F], ["A2", g(0.25)], ["A3", g(0.25)], ["A4", g(0.25)]]
short1 = [dict(story_A, lines=hook_l + [["A6", g(0.35)]]),
          {"kind": "title", "lines": [["ST1", {}]], "minBeats": 4}]
for r in range(4, 0, -1):
    short1.append(rank_seg(rank[r - 1], r, "normal" if r == 4 else "top", P2[rank[r - 1]]))
short1.append({"kind": "recap", "lines": [["SE1", {}], ["RC2", {"gap": 0.16, "snap": 1}]], "minBeats": 8, "last": True})

short2 = [dict(story_A, lines=hook_l + [["A5", {"free": True, "gap": 0.4, "sfx": "inner"}]]),
          dict(match, lines=[["SH3", {}]] + match["lines"][1:], minBeats=6),
          story_C,
          {"kind": "recap", "lines": [["SE2", {}], ["RC2", {"gap": 0.16, "snap": 1}]], "minBeats": 6, "last": True}]

quick = ["ENTJ", "ESTJ", "ESTP", "ESFP"]  # すぐ決める度 1位→4位
short3 = [dict(story_A, lines=hook_l[:2] + [["SH2", g(0.35)]]),
          {"kind": "title", "lines": [["ST2", {}]], "minBeats": 4}]
for r in range(4, 0, -1):
    ty = quick[r - 1]
    short3.append(rank_seg(ty, r, "normal" if r == 4 else "top", P2[ty]))
short3.append({"kind": "recap", "lines": [["SE2", {}], ["RC2", {"gap": 0.16, "snap": 1}]], "minBeats": 8, "last": True})

ODAI = "お題：「お昼、なに食べたい？」"
sc = {
    "id": "ep04",
    "title": "【物語で見る】「なんでもいい」言っちゃう度ランキング｜決める係がラクになるひとこと【16タイプ】",
    "note": "企画書の投稿順2番目（「ご飯なんでもいいよ」で、献立を決める仕事が残った）。お題は「お昼、なに食べたい？」と聞かれたとき。順位は16タイプのイメージで作った創作。人をタイプで決めつけない。",
    "fps": 30, "bpm": 124, "leadIn": 0.3, "endHold": 1.2,
    "rank": rank,
    "voices": e2["voices"],
    "types": e2["types"],
    "programs": {
        "wide": {"layout": "wide", "width": 1920, "height": 1080, "theme": "なんでもいい度ランキング", "odai": ODAI, "board": rank, "seq": wide},
        "short1": {"layout": "tall", "width": 1080, "height": 1920, "theme": "なんでもいい度 TOP4", "odai": ODAI, "board": rank[:4], "seq": short1},
        "short2": {"layout": "tall", "width": 1080, "height": 1920, "theme": "1位と相性がいいのは？", "odai": None, "board": None, "seq": short2},
        "short3": {"layout": "tall", "width": 1080, "height": 1920, "theme": "すぐ決める度 TOP4", "odai": ODAI, "board": quick, "seq": short3},
    },
    "lines": lines,
}
out = ROOT / "src/episodes/ep04/script.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(sc, ensure_ascii=False, indent=1))
used = {lid for p in sc["programs"].values() for s in p["seq"] for lid, _ in s["lines"]}
missing = used - set(lines)
print("lines", len(lines), "used", len(used), "missing", missing, "unused", sorted(set(lines) - used))
