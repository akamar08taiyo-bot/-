"""Tier表に1枚ずつ当てはめていく縦型ショート（参考：縦長のTier表ショートのUI）.

左にティアの札（SS〜E、3行の説明つき）、右にカード（名前・演者・赤帯の一言）。
カードが画面の中央に大きく出てから、表の枠に飛んでいってはまる。Eから始めてSSで終わり、最後に表の全体を見せる。
絵はシルエット（自作）。assets/cards/<id>.png を置けばその絵に差し替わる。
"""
from __future__ import annotations

from .tiervideo import TL, UP, load

TOP_DOWN = ["SS", "S", "A", "B", "C", "D", "E"]
PER = {"E": 1.0, "D": 1.0, "C": 1.0, "B": 1.1, "A": 1.35, "S": 1.8, "SS": 2.9}
MUSIC = {"E": 2, "D": 2, "C": 2, "B": 2.5, "A": 3, "S": 3.5, "SS": 4}


def build():
    d = load()
    n = len(d["cards"])
    tiers = {t["k"]: t for t in d["tiers"]}
    by = {k: [c["id"] for c in d["cards"] if c["tier"] == k] for k in UP}
    b = TL(d, "port", hud=False)
    place, cam, texts, active = [], [], [], []
    t = 0.0
    b.music(2)
    cam.append({"t": 0, "at": "top"})
    texts.append({"t0": .35, "t1": 2.5, "html": f"全{n}人を<em>当てはめていく</em>", "y": 1220, "size": 80, "pop": True, "band": True})
    b.ev(0.0, "impact", gain=-9); b.ev(.35, "whoosh", gain=-14); b.ev(.65, "hit", tier="B")
    t = 2.5
    cam.append({"t": t, "at": "top"})
    for k in UP:  # E → SS
        ids = by[k]
        pan = .65
        if k == "SS":  # 残り2枠の溜め
            cam.append({"t": t + pan, "at": k})
            b.music(0)
            b.ev(t, "whoosh", gain=-13)
            texts.append({"t0": t + .5, "t1": t + 2.4, "html": "残るは <em>SS</em> の2枠", "y": 1220, "size": 92, "pop": True, "band": True})
            b.ev(t + .5, "heartbeat", dur=2.2, bpm=72, accel=110, gain=-8)
            b.ev(t + 1.0, "riser", dur=1.6, gain=-11)
            t += 2.6
        else:
            b.ev(t, "whoosh", gain=-14)
            t += pan
            cam.append({"t": t, "at": k})
        b.music(MUSIC[k])
        b.ev(t, "impact", gain=-13)
        t0 = t
        for cid in ids:
            dur = PER[k]
            q = {"id": cid, "t": round(t, 3)}
            if k == "SS":
                q["flip"] = round(t + .9, 3)
                q["fly"] = round(t + 2.15, 3)
            else:
                q["fly"] = round(t + dur * .58, 3)
            q["land"] = round(q["fly"] + (.36 if k in ("S", "SS") else .3), 3)
            place.append(q)
            b.ev(t, "whoosh", gain=-17 if k in "EDC" else -15)
            if k == "SS":
                b.ev(t + .1, "heartbeat", dur=.9, bpm=90, accel=120, gain=-9)
                b.ev(q["flip"], "flip", gain=-9)
                b.ev(q["flip"] + .2, "sparkle", gain=-11)
                b.ev(q["flip"] + .25, "choir", dur=2.2, gain=-13)
            b.ev(q["land"], "hit", tier=k)
            if k in ("S", "SS"):
                b.ev(q["land"], "boom", gain=-9 if k == "SS" else -12)
            t += dur
        active.append({"k": k, "t0": round(t0 - .2, 3), "t1": round(t + .1, 3)})
        cam.append({"t": round(t, 3), "at": k})
    # 完成 → 全体
    t += .2
    cam.append({"t": round(t, 3), "at": "SS"})
    cam.append({"t": round(t + 1.1, 3), "at": "all"})
    b.music(3)
    b.ev(t, "whoosh", gain=-11); b.ev(t + 1.1, "boom", gain=-6); b.ev(t + 1.2, "choir", dur=3.5, gain=-13)
    stamp = {"text": "完成！", "x": 800, "y": 30, "t": t + 1.2, "t1": t + 6.6}
    texts.append({"t0": t + 1.6, "t1": t + 6.6, "html": "あなたのTier表は？", "y": 108, "size": 60, "cls": "mid"})
    texts.append({"t0": t + 2.0, "t1": t + 6.6, "html": "コメントで教えてください", "y": 182, "size": 42, "cls": "mid"})
    t += 6.6
    veil = [t, t + 3.6]
    texts.append({"t0": t + .1, "t1": t + 3.6, "html": "全員の解説は本編で", "y": 640, "size": 100, "pop": True})
    texts.append({"t0": t + .5, "t1": t + 3.6, "html": f"全{n}枚の特殊能力・能力値", "y": 820, "size": 50, "cls": "mid"})
    texts.append({"t0": t + .9, "t1": t + 3.6, "html": "▼ 関連動画から本編へ", "y": 1000, "size": 56, "cls": "mid"})
    b.ev(t, "hit", tier="A")
    t += 3.6
    b.seg(type="grid", dur=round(t, 3), title1="VIVANTの<span class=\"r\">全30人</span>", title2="キャラTier表",
          sub="別班・公安・テント……頂点に立つのは誰だ ―",
          tiers=[{"k": k, "ids": by[k], "desc": tiers[k]["desc"]} for k in TOP_DOWN],
          place=place, cam=cam, texts=texts, active=active, veil=veil, stamp=stamp, holdY=800)
    b.tl["duration"] = round(b.t, 3)
    b.tl["name"] = "short4_grid"
    b.tl["title"] = "VIVANT全30キャラをTier表に当てはめたら… #VIVANT #shorts"
    return b.tl


def qc(d, tl, result, layout):
    import json
    from .tiervideo import fmt
    seg = tl["segments"][0]
    ids = [q["id"] for q in seg["place"]]
    allids = [c["id"] for c in d["cards"]]
    items = []

    def ok(name, cond, detail=""):
        items.append({"check": name, "ok": bool(cond), "detail": detail})

    ok("全キャラクターを1回ずつ当てはめた", sorted(ids) == sorted(allids) and len(ids) == len(set(ids)), f"{len(set(ids))}/{len(allids)}人")
    ok("各カードが自分のティアの枠に入る",
       all(c["id"] in next(x["ids"] for x in seg["tiers"] if x["k"] == c["tier"]) for c in d["cards"]))
    ok("縦型・60秒以内", tl["layout"] == "port" and tl["duration"] <= 60, fmt(tl["duration"]))
    ok("一言（赤帯）が全員分ある", all(c.get("tag") for c in d["cards"]))
    ok("禁止文字（カリーナ）が出ない", "カリーナ" not in json.dumps(tl, ensure_ascii=False))
    ok("文字のはみ出しなし", not layout, f"{len(layout)}件")
    L = result["loudness"]
    ok("音量 -14 LUFS / 真のピーク -1 dBTP 以下", abs(L["I_LUFS"] + 14) <= 1 and L["true_peak_dBFS"] <= -0.9,
       f"{L['I_LUFS']} LUFS, {L['true_peak_dBFS']} dBTP")
    return {"items": items, "all_ok": all(i["ok"] for i in items)}
