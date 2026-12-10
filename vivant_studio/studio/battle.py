"""VIVANT 組織対抗カードバトル（シンシー vs テント）.

ルール：5番勝負（先鋒・次鋒・中堅・副将・大将）。毎試合「種目」（知略・武力・隠密・影響）を抽選し、
その能力値＋カードの効果で高いほうが勝ち。先に3勝した組織の勝利。
数値はカードの能力値から計算し、物語上の勝敗とずれていないかを assert で確かめる。
試合・特殊能力・能力値は創作。所属・立場は data/vivant_cards.json の確認済みの記述だけ。
"""
from __future__ import annotations

from .tiervideo import TL, load as load_cards

STAT = {"知略": 0, "武力": 1, "隠密": 2, "影響": 3}
POS = ["先鋒", "次鋒", "中堅", "副将", "大将"]

# 各試合：種目と、発動する効果（カードの効果文どおりの処理）
ROUNDS = [
    {"L": "zhou", "R": "batoraka", "event": "武力", "fx": [
        {"side": "l", "who": "zhou", "dl": 2, "text": "種目が「武力」なので、武力＋2"}],
     "cm": "先手必勝。武力勝負は周浩然の土俵だった。"},
    {"L": "li", "R": "piyo", "event": "武力", "fx": [
        {"side": "l", "who": "li", "dl": 1, "text": "同じ場にシンシーのカードがいるので、武力＋1"},
        {"side": "r", "who": "piyo", "dr": 2, "text": "同じ場にノゴーン・ベキがいるので、武力＋2"}],
     "cm": "まさかの2回連続で「武力」。大将ベキの存在が、ピヨの背中を押した。"},
    {"L": "shen", "R": "ali", "event": "隠密", "fx": [
        {"side": "l", "who": "shen", "dr": -2, "text": "テントのアリを拘束！ 能力値すべて−2"},
        {"side": "r", "who": "ali", "dr": 2, "text": "所属を「一般企業」と偽った。テントのカードではないので、拘束は空振り"}],
     "cm": "所属を偽って拘束をすり抜けた。アリ、したたかすぎる。"},
    {"L": "ryu", "R": "nokoru", "event": "影響", "fx": [
        {"side": "l", "who": "ryu", "event": "隠密", "text": "勝負の種目を「隠密」に変更！"}],
     "cm": "不利な種目を、自分の得意な種目にすり替えた。これで2勝2敗。"},
    {"L": "han", "R": "beki", "event": "影響", "fx": [
        {"side": "r", "who": "beki", "dr": 2, "text": "テントのカードの影響＋2（自分も含む）"},
        {"side": "l", "who": "han", "dr": -2, "text": "相手の大将の効果を無効にする！ ベキの影響は元の数値へ"}],
     "cm": "効果を消しても、素の数値でベキが1上回った。"},
]
EXPECT = ["l", "r", "r", "l", "r"]
MVP = ("ali", "第3戦で拘束を空振りさせ、流れを引き寄せた")


def _cards():
    d = load_cards()
    allc = {c["id"]: c for c in d["cards"]}
    for c in d["cards2"]:
        c["short"] = c["name"]
        allc[c["id"]] = c
    return d, allc


def _resolve(r, cards):
    cl, cr = cards[r["L"]], cards[r["R"]]
    ev = r["event"]
    vl, vr = cl["st"][STAT[ev]], cr["st"][STAT[ev]]
    base = {"l": vl, "r": vr}
    out = []
    for f in r["fx"]:
        g = {"side": f["side"], "who": f["who"], "title": f"効果発動！ {cards[f['who']]['name']}「{cards[f['who']]['ab']}」",
             "text": f["text"]}
        if f.get("event"):
            ev = f["event"]
            vl, vr = cl["st"][STAT[ev]], cr["st"][STAT[ev]]
            g.update(event=ev, set={"l": vl, "r": vr})
        else:
            vl += f.get("dl", 0)
            vr += f.get("dr", 0)
            g.update(dl=f.get("dl", 0), dr=f.get("dr", 0))
        out.append(g)
    assert vl != vr, (r, vl, vr)
    return base, out, {"l": vl, "r": vr}, ("l" if vl > vr else "r"), ev


def _tl(d, cards, layout):
    b = TL(d, layout, hud=False)
    b.tl["extra_cards"] = d["cards2"]
    b.tl["pack"] = "組織対抗戦"
    b.cards = cards
    return b


def build(layout="land"):
    d, cards = _cards()
    team_l = [r["L"] for r in ROUNDS]
    team_r = [r["R"] for r in ROUNDS]
    b = _tl(d, cards, layout)
    b.tl["score"] = {"L": "シンシー", "R": "テント"}
    results = []
    for i, r in enumerate(ROUNDS):
        base, fx, fin, win, ev = _resolve(r, cards)
        assert win == EXPECT[i], (i, fin)
        results.append((base, fx, fin, win))
    wl = sum(1 for x in results if x[3] == "l")
    wr = 5 - wl
    winner = "シンシー" if wl > wr else "テント"

    def round_seg(i, r, res, music):
        base, fx, fin, win = res
        k = {"flipL": 1.5, "flipR": 2.0, "ev0": 3.6, "ev1": 6.6, "v0": 7.2}
        t = 9.6
        for f in fx:
            f["t"] = round(t, 2)
            t += 3.4
        k["cmp"] = round(t + .3, 2)
        k["win"] = round(t + .8, 2)
        dur = round(t + 9.0, 2)
        b.music(music)
        s = b.seg(type="round", dur=dur, title=f"第{i + 1}戦　{POS[i]}",
                  sub=f"{cards[r['L']]['name']} vs {cards[r['R']]['name']}", L=r["L"], R=r["R"],
                  event0=r["event"], base=base, fx=fx, winner=win, k=k)
        st = s["start"]
        b.ev(st + .4, "whoosh", gain=-14)
        b.ev(st + k["flipL"], "flip", gain=-11)
        b.ev(st + k["flipR"], "flip", gain=-11)
        n = 0
        tt = k["ev0"]
        while tt < k["ev1"]:  # 抽選の音（だんだん遅く）
            b.ev(st + tt, "tick", gain=-20)
            n += 1
            tt += .07 + .5 * ((tt - k["ev0"]) / (k["ev1"] - k["ev0"])) ** 2.2
        b.ev(st + k["ev1"], "hit", tier="B")
        b.ev(st + k["v0"], "drop", gain=-14)
        b.ev(st + k["v0"] + .4, "drop", gain=-14)
        for f in fx:
            b.ev(st + f["t"], "whoosh", gain=-15)
            b.ev(st + f["t"] + .2, "sparkle", gain=-17)
            b.ev(st + f["t"] + 1.2, "impact", gain=-12)
        b.ev(st + k["cmp"] - 1.6, "riser", dur=1.6, gain=-13)
        b.ev(st + k["win"], "hit", tier="S" if i == 4 else "A")
        b.cap(st + k["win"] + .7, st + dur - .4, r["cm"])
        return s

    # 冒頭
    b.chapter("オープニング")
    b.music(3)
    s = b.text(3.4, [{"html": "<em>VIVANT</em> 組織対抗", "y": 330, "pop": True},
                     {"html": "カードバトル", "y": 470, "t": .25, "pop": True, "size": 130}],
               stamp={"text": "第1回", "x": 1240, "y": 650, "t": .6}, flash=0.02)
    b.ev(s["start"], "boom", gain=-6); b.ev(s["start"], "impact", gain=-8)
    s = b.text(4.2, [{"html": "シンシー", "x": 250, "y": 110, "size": 104, "color": "#c9a6f0"},
                     {"html": "テント", "x": 1290, "y": 110, "size": 104, "color": "#e7c57d"},
                     {"html": "VS", "y": 450, "size": 170, "t": .5, "pop": True}],
               backs=[{"w": 380, "x": 300, "y": 280, "glow": "#9b59d0", "shake": 2, "lbl": "シンシー"},
                      {"w": 380, "x": 1240, "y": 280, "glow": "#e7c57d", "shake": 2, "t": .15, "lbl": "テント"}], flash=.5)
    b.ev(s["start"] + .5, "hit", tier="S")
    s = b.text(3.4, [{"html": "勝つのは、どっちだ。", "y": 440, "size": 110}])
    b.ev(s["start"], "whoosh", gain=-12)
    b.music(1)
    b.text(4.6, [{"cls": "mid", "html": "※シーズン2（2026年放送）の組織「シンシー」の人物が登場します", "y": 380},
                 {"cls": "mid", "html": "※試合・特殊能力・能力値は、このチャンネルの創作です", "y": 480, "t": .4},
                 {"cls": "mid", "html": "※所属・立場は、公開情報で確認できたものだけを載せています", "y": 580, "t": .8}])
    b.chapter("ルール")
    s = b.text(12.0, [{"html": "ルール", "y": 110, "size": 84},
                      {"cls": "mid", "html": "① 5番勝負（先鋒・次鋒・中堅・副将・大将）", "y": 300, "t": .6},
                      {"cls": "mid", "html": "② 毎試合、種目を抽選（知略・武力・隠密・影響）", "y": 400, "t": 1.4},
                      {"cls": "mid", "html": "③ 種目の数値＋カードの効果で、高いほうが勝ち", "y": 500, "t": 2.2},
                      {"cls": "mid", "html": "④ 先に3勝した組織の勝利", "y": 600, "t": 3.0},
                      {"cls": "mid", "html": "どっちが勝つか、コメントで予想してから見てね", "y": 820, "t": 5.0}])
    for j, tt in enumerate((.6, 1.4, 2.2, 3.0)):
        b.ev(s["start"] + tt, "tick", gain=-16)
    b.music(3)
    b.chapter("対戦カード")
    s = b.seg(type="versus", dur=10.0, L={"fac": "シンシー", "ids": team_l}, R={"fac": "テント", "ids": team_r})
    b.ev(s["start"] + 1.8, "boom", gain=-6); b.ev(s["start"] + 1.8, "impact", gain=-9)
    for j in range(5):
        b.ev(s["start"] + .6 + j * .15 + .4, "drop", gain=-18)
    # 新カード紹介（シンシー）とテントのおさらい
    b.music(2)
    b.chapter("シンシーのカード（初公開）")
    s = b.text(3.2, [{"html": "シンシーのカード", "y": 380, "size": 110, "pop": True},
                     {"cls": "mid", "html": "第2弾から、初公開", "y": 560, "t": .4}], flash=.02)
    b.ev(s["start"], "hit", tier="A")
    for cid in ["zhou", "li", "shen", "ryu", "han"]:
        b.card(cid, dur=10.5, flip=1.0)
    b.chapter("テントのカード（おさらい）")
    s = b.text(3.0, [{"html": "迎え撃つ テント", "y": 400, "size": 110, "pop": True}])
    b.ev(s["start"], "hit", tier="B")
    for cid in team_r:
        b.card(cid, dur=6.0, flip=.6)
    # 試合
    music = [2.5, 2.5, 3, 3.5, 4]
    for i, r in enumerate(ROUNDS):
        b.chapter(f"第{i + 1}戦 {POS[i]} {cards[r['L']]['name']} vs {cards[r['R']]['name']}")
        if i == 4:
            b.music(0)
            s = b.text(6.0, [{"html": "<em>2勝2敗</em>", "y": 300, "size": 150, "pop": True},
                             {"html": "決着は、大将戦へ", "y": 520, "size": 100, "t": .8}])
            b.ev(s["start"] + .2, "heartbeat", dur=5.6, bpm=70, accel=118, gain=-8)
            b.ev(s["start"] + 3.0, "riser", dur=3.0, gain=-11)
        round_seg(i, r, results[i], music[i])
        if i == 2:  # テントが王手
            b.music(1)
            s = b.text(5.0, [{"html": "テント、<em>王手</em>", "y": 330, "size": 140, "pop": True},
                             {"cls": "mid", "html": "シンシーは、もう1敗もできない", "y": 560, "t": .9, "size": 54}])
            b.ev(s["start"], "impact", gain=-9)
            b.ev(s["start"] + .9, "heartbeat", dur=4.0, bpm=66, accel=90, gain=-10)
    # 結果
    b.music(3)
    b.chapter("結果発表")
    rows = [{"n": f"第{i + 1}戦", "l": cards[r["L"]]["name"], "r": cards[r["R"]]["name"], "w": results[i][3]}
            for i, r in enumerate(ROUNDS)]
    s = b.seg(type="result", dur=15.0, winner=winner, scoreline=f"シンシー {wl} − {wr} テント", rows=rows,
              mvp=MVP[0], mvp_why=f"MVP：{cards[MVP[0]]['name']}　{MVP[1]}")
    b.ev(s["start"] + .2, "boom", gain=-5); b.ev(s["start"] + .5, "choir", dur=5, gain=-12)
    b.ev(s["start"] + .6, "hit", tier="SS")
    b.music(2)
    b.chapter("次回予告")
    s = b.text(12.0, [{"html": "次の対決は？", "y": 230, "size": 96, "t": .4},
                      {"cls": "mid", "html": "①別班 vs シンシー　　②公安 vs テント　　③リベンジ戦", "y": 840, "t": 1.6, "size": 48},
                      {"cls": "mid", "html": "見たい対決をコメントで投票してください（数字でOK）", "y": 950, "t": 2.4}],
               backs=[{"w": 300, "x": 300 + j * 480, "y": 400, "t": .8 + j * .25, "lbl": lb, "glow": "#d9b46a"}
                      for j, lb in enumerate(["①別班vsシンシー", "②公安vsテント", "③リベンジ戦"])],
               stamp={"text": "次回予告", "x": 110, "y": 90, "t": 0})
    b.ev(s["start"], "impact", gain=-10)
    b.music(1.5)
    b.seg(type="endscreen", dur=20.0, title="最後まで見てくれてありがとう", sub="次の対決で、また会いましょう", score=False)
    for s in b.tl["segments"]:  # 点数表示は試合中だけ
        if s["type"] not in ("round",):
            s["score"] = False
    b.tl["duration"] = round(b.t, 3)
    b.tl["name"] = "battle_long"
    b.tl["result"] = {"winner": winner, "score": [wl, wr]}
    return b.tl


def build_short():
    d, cards = _cards()
    b = _tl(d, cards, "port")
    b.music(3)
    s = b.text(2.8, [{"html": "組織対抗カードバトル", "y": 520, "size": 80},
                     {"html": "<em>2勝2敗</em>で大将戦", "y": 660, "t": .3, "size": 100}])
    b.ev(s["start"], "impact", gain=-9)
    pair = lambda fl, fr: [{"id": "han", "w": 400, "x": 80, "y": 560, "flip": fl, "glow": "#9b59d0"},  # noqa: E731
                           {"id": "beki", "w": 400, "x": 520, "y": 560, "flip": fr, "t": .1, "glow": "#e7c57d"}]
    b.music(4)
    s = b.text(6.0, [{"html": "シンシーの長", "x": 70, "y": 330, "size": 62, "color": "#c9a6f0"},
                     {"html": "テントの長", "x": 560, "y": 330, "size": 62, "color": "#e7c57d"},
                     {"html": "種目：影響", "y": 1260, "size": 92, "t": 3.0, "pop": True}],
               backs=pair(.8, 1.4))
    b.ev(s["start"] + .8, "flip", gain=-11); b.ev(s["start"] + 1.4, "flip", gain=-11); b.ev(s["start"] + 3.0, "hit", tier="B")
    s = b.text(6.5, [{"html": "ベキの効果：影響＋2", "y": 1240, "size": 70, "t": .3},
                     {"html": "<em>→ 樊林杏が無効化！</em>", "y": 1360, "size": 76, "t": 3.0, "pop": True}],
               backs=pair(-1, -1), flash=3.0)
    b.ev(s["start"] + .3, "sparkle", gain=-15); b.ev(s["start"] + 3.0, "impact", gain=-8)
    s = b.text(6.0, [{"html": "影響　9 vs ？", "y": 1260, "size": 110, "pop": True},
                     {"html": "勝ったのは……", "y": 1420, "size": 80, "t": 2.0}],
               backs=[dict(x, shake=5) for x in pair(-1, -1)])
    b.ev(s["start"], "heartbeat", dur=5.8, bpm=80, accel=130, gain=-7)
    s = b.text(3.6, [{"html": "決着は本編で", "y": 560, "size": 110, "pop": True},
                     {"cls": "mid", "html": "5番勝負、ぜんぶ見せます", "y": 760, "t": .3, "size": 46},
                     {"cls": "mid", "html": "▼ 関連動画から本編へ", "y": 1000, "t": .7, "size": 52}])
    b.ev(s["start"], "hit", tier="A")
    b.tl["duration"] = round(b.t, 3)
    b.tl["name"] = "battle_short_final"
    b.tl["title"] = "VIVANT シンシーの長 vs テントの長、勝ったのは… #VIVANT #shorts"
    return b.tl


def build_thumb():
    d, cards = _cards()
    b = _tl(d, cards, "land")
    b.text(3.0, [{"html": "シンシー", "x": 120, "y": 60, "size": 120, "color": "#c9a6f0"},
                 {"html": "テント", "x": 1380, "y": 60, "size": 120, "color": "#e7c57d"},
                 {"html": "VS", "y": 380, "size": 230, "pop": True},
                 {"html": "勝つのは<em>どっち</em>？", "y": 860, "size": 120}],
           backs=[{"id": "han", "w": 430, "x": 130, "y": 230, "flip": -1, "glow": "#9b59d0", "rot": -4},
                  {"id": "beki", "w": 430, "x": 1360, "y": 230, "flip": -1, "glow": "#e7c57d", "rot": 4}])
    b.tl["duration"] = round(b.t, 3)
    return b.tl


def qc(d: dict, tl: dict, short: dict, results: dict, layout: dict) -> dict:
    import json as _j
    from .tiervideo import fmt
    items = []

    def ok(name, cond, detail=""):
        items.append({"check": name, "ok": bool(cond), "detail": detail})

    rounds = [s for s in tl["segments"] if s["type"] == "round"]
    ids = [x for r in rounds for x in (r["L"], r["R"])]
    ok("両チーム5人ずつ、全員が1回ずつ出場", len(ids) == 10 and len(set(ids)) == 10, f"{len(set(ids))}人")
    _, cards = _cards()
    for i, (r, s) in enumerate(zip(ROUNDS, rounds)):
        _, _, fin, win, _ = _resolve(r, cards)
        ok(f"第{i + 1}戦の勝敗が数値と一致", s["winner"] == win, f"{fin['l']} vs {fin['r']}")
    ok("本編の長さが5〜10分", 300 <= tl["duration"] <= 600, fmt(tl["duration"]))
    ch = tl["chapters"]
    gaps = [b["t"] - a["t"] for a, b in zip(ch, ch[1:])] + [tl["duration"] - ch[-1]["t"]]
    ok("YouTubeの章（0:00始まり・3つ以上・各10秒以上）", ch[0]["t"] == 0 and len(ch) >= 3 and min(gaps) >= 10,
       f"{len(ch)}章, 最短{min(gaps):.1f}秒")
    ok("終了画面用に最後の20秒を確保", tl["segments"][-1]["type"] == "endscreen" and tl["segments"][-1]["dur"] >= 20)
    ok("ショート：縦型・60秒以内", short["layout"] == "port" and short["duration"] <= 60, fmt(short["duration"]))
    ok("ショートで決着を見せない（本編へつなぐ）", "勝者" not in _j.dumps(short, ensure_ascii=False))
    ok("禁止文字（カリーナ）が出ない", "カリーナ" not in _j.dumps([tl, short], ensure_ascii=False))
    weak = [c["name"] for c in d["cards2"] if len(c.get("src", [])) < 2]
    ok("シンシーの所属・立場は2つ以上の情報源で一致", not weak, "、".join(weak))
    ok("文字のはみ出しなし", not any(layout.values()), _j.dumps({k: len(v) for k, v in layout.items()}, ensure_ascii=False))
    for name, r in results.items():
        L = r["loudness"]
        ok(f"{name}：音量 -14 LUFS / 真のピーク -1 dBTP 以下",
           abs(L["I_LUFS"] + 14) <= 1 and L["true_peak_dBFS"] <= -0.9, f"{L['I_LUFS']} LUFS, {L['true_peak_dBFS']} dBTP")
    return {"items": items, "all_ok": all(i["ok"] for i in items)}


def meta(tl: dict, short: dict) -> str:
    from .tiervideo import fmt
    ch = "\n".join(f"{fmt(c['t'])} {c['title']}" for c in tl["chapters"])
    return "\n".join([
        "# YouTube 投稿用メモ：組織対抗カードバトル（投稿は保留中）", "",
        "## 本編", "", "### タイトル案",
        "1. 【VIVANT】シンシー vs テント 組織対抗カードバトル｜5番勝負の結末は",
        "2. 【VIVANT】もしもシンシーとテントがカードで戦ったら",
        "", "### 説明文", "",
        "ドラマ『VIVANT』の組織「シンシー」と「テント」のキャラクターをカードにして、5番勝負で対決させました。",
        "試合・特殊能力・能力値はこのチャンネルの創作です。所属・立場は公開情報で確認できたものだけを載せています。",
        "※シーズン2（2026年放送）の人物が登場します。", "",
        "次に見たい対決をコメントで教えてください。①別班vsシンシー ②公安vsテント ③リベンジ戦", "",
        "▼ チャプター", ch, "",
        "#VIVANT #ヴィヴァン #シンシー #テント #日曜劇場", "",
        "### 固定コメント案",
        "予想は当たりましたか？ 次の対決はどれがいい？ ①別班vsシンシー ②公安vsテント ③リベンジ戦（数字で投票）", "",
        "### サムネイル", "- out/tier/battle_thumbnail.jpg（1280×720）", "",
        "### 投稿の順番", "1. 本編を先に上げる", "2. 本編に終了画面（最後の20秒）と固定コメントを設定",
        "3. ショートを上げ、関連動画に本編を指定", "",
        "## ショート", f"- {short['name']}（{fmt(short['duration'])}）：{short['title']}",
        "- 関連動画：この本編を指定", ""]) + "\n"
