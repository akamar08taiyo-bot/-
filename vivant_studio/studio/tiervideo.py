"""VIVANT キャラカード格付け動画（本編＝横長5〜10分、ショート＝縦型〜60秒）.

素材はすべて自作：カードの絵（シルエット＋所属の紋章）、効果音・仮BGM（numpyで合成）、文字。
ドラマの映像・写真・音声・公式サウンドトラックは使っていない（使う場合は権利確認が先）。

流れ: data/vivant_cards.json → タイムライン(JSON) → tier_video/render.mjs（ブラウザで1コマずつ描画）
      → tier_audio（効果音・BGM合成、-14 LUFS） → 合成 → 検品 → YouTube用メタ情報
"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

from . import ROOT

DATA = ROOT / "data" / "vivant_cards.json"
SCENE = ROOT / "tier_video"
OUT = ROOT / "out" / "tier"
SHORT = {"nogi": "乃木", "beki": "ベキ", "taku": "若き卓", "nozaki": "野崎", "kaoru": "薫", "kurosu": "黒須",
         "sakurai": "櫻井", "shinjo": "新庄", "ota": "太田", "uehara": "上原", "yamamoto": "山本", "nagano": "長野",
         "sano": "佐野", "nishioka": "西岡", "akemi": "明美", "hirose": "廣瀬", "kumagai": "熊谷", "wada": "和田",
         "takada": "高田"}
CARD_DUR = {"E": 7.0, "D": 7.0, "C": 7.5, "B": 9.0, "A": 11.0, "S": 14.0, "SS": 20.0}
FLIP_AT = {"E": .7, "D": .7, "C": .7, "B": .8, "A": 1.0, "S": 2.2, "SS": 4.0}
LEVEL = {"E": 1, "D": 1, "C": 1.5, "B": 2, "A": 2.5, "S": 3, "SS": 4}
UP = ["E", "D", "C", "B", "A", "S", "SS"]


def load():
    d = json.loads(DATA.read_text())
    for c in d["cards"]:
        c["short"] = SHORT.get(c["id"], c["name"])
    return d


class TL:
    """タイムライン組み立て係。映像の区切り・効果音・BGMの強さ・章を同じ時刻表で持つ."""

    def __init__(self, d, layout="land", hud=True):
        self.d, self.t = d, 0.0
        self.tl = {"layout": layout, "fps": 30, "hud": hud, "pack": "第1弾 シーズン1", "cards": d["cards"],
                   "tiers": d["tiers"], "stats": d["stats"], "total_cards": len(d["cards"]),
                   "segments": [], "captions": [], "events": [], "music": [], "chapters": []}
        self.cards = {c["id"]: c for c in d["cards"]}

    def seg(self, **s):
        s["start"] = round(self.t, 3)
        self.tl["segments"].append(s)
        self.t += s["dur"]
        return s

    def ev(self, t, kind, **kw):
        self.tl["events"].append({"t": round(t, 3), "kind": kind, **kw})

    def music(self, level):
        self.tl["music"].append({"t": round(self.t, 3), "level": level})

    def chapter(self, title):
        self.tl["chapters"].append({"t": round(self.t, 3), "title": title})

    def cap(self, t0, t1, text, y=None):
        c = {"t0": round(t0, 3), "t1": round(t1, 3), "text": text}
        if y is not None:
            c["y"] = y
        self.tl["captions"].append(c)

    # --- 部品 ---
    def card(self, cid, dur=None, flip=None):
        c = self.cards[cid]
        k = c["tier"]
        s = self.seg(type="card", id=cid, tier=k, dur=dur or CARD_DUR[k], flip=flip or FLIP_AT[k])
        st, f = s["start"], s["flip"]
        self.ev(st + .05, "whoosh", gain=-14)
        if k in ("S", "SS"):
            self.ev(st + .4, "riser", dur=f - .35, gain=-12 if k == "S" else -9)
        if k == "SS":
            self.ev(st + .3, "heartbeat", dur=f - .2, bpm=70, accel=118, gain=-8)
        self.ev(st + f, "flip", gain=-10)
        self.ev(st + f + .3, "hit", tier=k)
        if k in ("A", "S", "SS"):
            self.ev(st + f + .4, "sparkle", gain={"A": -16, "S": -13, "SS": -11}[k])
        if k == "SS":
            self.ev(st + f + .45, "choir", dur=5.5, gain=-12)
        if self.tl["layout"] == "land":
            for i in range(4):
                self.ev(st + f + .45 + .95 + i * .12, "tick", gain=-24)
        return s

    def tier(self, k, dur=3.4):
        s = self.seg(type="tier", tier=k, dur=dur)
        self.ev(s["start"] + .02, "boom", gain=-8 if k in ("S", "SS") else -11)
        self.ev(s["start"] + .02, "impact", gain=-12)
        return s

    def board(self, show, fresh, title, sub="", dur=3.2, zoom=False):
        s = self.seg(type="board", show=show, fresh=fresh, title=title, sub=sub, dur=dur, zoom=zoom,
                 **({"compact": True, "hud": False} if zoom else {}))
        for i, _ in enumerate(fresh):
            self.ev(s["start"] + .3 + i * .12 + .35, "drop", gain=-18)
        return s

    def text(self, dur, lines, backs=None, stamp=None, flash=None, hud=None):
        s = self.seg(type="text", dur=dur, lines=lines, **({"backs": backs} if backs else {}),
                     **({"stamp": stamp} if stamp else {}), **({"flash": flash} if flash is not None else {}),
                     **({"hud": hud} if hud is not None else {}))
        return s


def build_long(d):
    b = TL(d, "land", hud=True)
    by = {k: [c["id"] for c in d["cards"] if c["tier"] == k] for k in UP}
    n = len(d["cards"])
    # 冒頭（つかみ）
    b.chapter("オープニング")
    b.music(2)
    s = b.text(3.0, [{"html": f"<em>VIVANT</em> の登場人物 全{n}人を", "y": 390, "pop": True},
                     {"cls": "mid", "html": "トレーディングカードにして", "y": 560, "t": .6}], hud=False)
    b.ev(s["start"], "impact", gain=-10); b.ev(s["start"] + .6, "whoosh", gain=-14)
    teaser = ["chinggis", "ota", "drum", "yamamoto", "jamyang"]
    s = b.text(3.6, [{"html": "本気で格付けした", "y": 70, "size": 84, "t": 1.8}],
               backs=[{"id": cid, "w": 260, "x": 150 + i * 340, "y": 330, "t": i * .12, "flip": .3 + i * .28,
                       "rot": (i - 2) * 3} for i, cid in enumerate(teaser)], hud=False)
    for i in range(5):
        b.ev(s["start"] + .3 + i * .28, "flip", gain=-14)
    s = b.text(3.6, [{"html": "SSに入ったのは、たった<em>2枚</em>", "y": 90, "size": 88},
                     {"cls": "mid", "html": "最後まで見れば、わかる。", "y": 900, "t": 1.4}],
               backs=[{"w": 330, "x": 560, "y": 260, "shake": 3, "glow": "#ffd23f"},
                      {"w": 330, "x": 1030, "y": 260, "shake": 3, "glow": "#ff3d7f", "t": .2}], hud=False)
    b.ev(s["start"], "heartbeat", dur=3.4, bpm=72, accel=100, gain=-9)
    b.ev(s["start"] + .4, "riser", dur=3.1, gain=-12)
    b.music(3)
    s = b.text(3.6, [{"html": "<em>VIVANT</em> キャラカード", "y": 330, "pop": True},
                     {"html": "格付けバトル", "y": 470, "t": .25, "pop": True, "size": 130}],
               stamp={"text": "第1弾 シーズン1", "x": 1190, "y": 680, "t": .7}, flash=0.02, hud=False)
    b.ev(s["start"], "boom", gain=-6); b.ev(s["start"], "impact", gain=-8); b.ev(s["start"] + .7, "hit", tier="B")
    b.music(1)
    b.text(4.4, [{"cls": "mid", "html": "※第1シーズン（2023年放送）最終回までのネタバレを含みます", "y": 380},
                 {"cls": "mid", "html": "※ランク・特殊能力・能力値は、このチャンネルの独断と創作です", "y": 480, "t": .4},
                 {"cls": "mid", "html": "※所属・立場は、公開情報で確認できたものだけを載せています", "y": 580, "t": .8}], hud=False)
    b.chapter("ルール説明")
    s = b.seg(type="rules", dur=10.0, title="レア度のルール", sub="ランクが高いほど、カードもレアになる",
              foot="能力値は 知略・武力・隠密・影響 の4つ（10点満点）　発表はEティアから。SSは最後に。")
    for i in range(7):
        b.ev(s["start"] + .4 + i * .35, "tick", gain=-18)
    shown = []
    for k in UP:
        if k == "SS":
            break
        T = next(t for t in d["tiers"] if t["k"] == k)
        b.music(LEVEL[k])
        b.chapter(f"{k}ティア（{T['name']}）")
        b.tier(k)
        for cid in by[k]:
            b.card(cid)
        shown += by[k]
        b.board(list(shown), by[k], "ティア表 途中経過", f"開封 {len(shown)} / {n}")
    # 予想タイム
    b.music(0)
    b.chapter("予想タイム")
    s = b.text(10.5, [{"html": "残るは <em>SSティア</em> 2枚", "y": 70, "size": 84},
                      {"cls": "mid", "html": "誰が入ったと思う？ コメントで予想してから見てね", "y": 880, "t": 1.0},
                      {"html": "3", "y": 400, "size": 220, "t": 6.0, "t1": 7.0, "pop": True},
                      {"html": "2", "y": 400, "size": 220, "t": 7.0, "t1": 8.0, "pop": True},
                      {"html": "1", "y": 400, "size": 220, "t": 8.0, "t1": 9.0, "pop": True}],
               backs=[{"w": 330, "x": 420, "y": 250, "shake": 4, "glow": "#ffd23f"},
                      {"w": 330, "x": 1170, "y": 250, "shake": 4, "glow": "#ff3d7f", "t": .2}])
    b.ev(s["start"] + .2, "heartbeat", dur=10.0, bpm=64, accel=122, gain=-7)
    for i in range(3):
        b.ev(s["start"] + 6.0 + i, "tick", gain=-10)
    b.ev(s["start"] + 7.4, "riser", dur=3.0, gain=-10)
    T = next(t for t in d["tiers"] if t["k"] == "SS")
    b.music(4)
    b.chapter(f"SSティア（{T['name']}）")
    b.tier("SS", dur=4.0)
    for i, cid in enumerate(by["SS"]):
        s = b.card(cid)
        b.cap(s["start"] + .3, s["start"] + s["flip"], "SS 1枚目" if i == 0 else "SS 最後の1枚")
    shown += by["SS"]
    b.music(3)
    b.chapter("完成したティア表")
    b.board(list(shown), by["SS"], f"完成！ VIVANT キャラカード ティア表（全{n}枚）",
            "あなたのティア表は？ コメントで教えてください", dur=11.0, zoom=True)
    b.music(2)
    b.chapter("次回予告")
    s = b.text(14.0, [{"html": "第2弾パック、準備中", "y": 230, "size": 92, "t": .4},
                      {"cls": "mid", "html": "見たい企画をコメントで教えてください", "y": 930, "t": 2.0}],
               backs=[{"w": 300, "x": 300 + i * 480, "y": 400, "t": .8 + i * .25, "lbl": lb, "glow": "#d9b46a"}
                      for i, lb in enumerate(["シーズン2編", "別班vsテント", "最強決定戦"])],
               stamp={"text": "次回予告", "x": 110, "y": 90, "t": 0})
    b.ev(s["start"], "impact", gain=-10)
    for i in range(3):
        b.ev(s["start"] + .8 + i * .25, "whoosh", gain=-16)
    b.music(1.5)
    b.seg(type="endscreen", dur=20.0, title="最後まで見てくれてありがとう", sub="次の動画で、また会いましょう", hud=False)
    b.tl["duration"] = round(b.t, 3)
    return b.tl


def build_shorts(d):
    out = []
    n = len(d["cards"])
    ids_no_ss = [c["id"] for k in UP if k != "SS" for c in d["cards"] if c["tier"] == k]

    def hook(b, lines, dur=2.8):
        s = b.text(dur, lines)
        b.ev(s["start"], "impact", gain=-9); b.ev(s["start"] + .3, "whoosh", gain=-14)

    def cta(b, extra="▼ 関連動画から本編へ"):
        s = b.text(3.6, [{"html": "続きは本編で", "y": 560, "size": 110, "pop": True},
                         {"cls": "mid", "html": f"全{n}枚の格付け、ぜんぶ見せます", "y": 760, "t": .3, "size": 46},
                         {"cls": "mid", "html": extra, "y": 1000, "t": .7, "size": 52}])
        b.ev(s["start"], "hit", tier="A")

    # 1) SSは誰？（結論を本編に残す）
    b = TL(d, "port", hud=False); b.music(3)
    hook(b, [{"html": "VIVANTの登場人物", "y": 560, "size": 92}, {"html": f"全{n}人を<em>格付け</em>", "y": 700, "t": .3, "size": 100},
             {"cls": "mid", "html": "カードにしたら……", "y": 900, "t": .8, "size": 50}])
    b.board(ids_no_ss, ids_no_ss, "E〜Sティアはこうなった", "残るはSSの2枚", dur=5.4)
    s = b.text(5.0, [{"html": "SSは、たった<em>2枚</em>", "y": 330, "size": 100}, {"cls": "mid", "html": "1枚目、めくります", "y": 1330, "t": 1.0, "size": 54}],
               backs=[{"w": 380, "x": 120, "y": 560, "shake": 4, "glow": "#ffd23f"}, {"w": 380, "x": 580, "y": 560, "shake": 4, "glow": "#ff3d7f", "t": .2}])
    b.ev(s["start"], "heartbeat", dur=5.0, bpm=70, accel=115, gain=-8); b.ev(s["start"] + 2.2, "riser", dur=2.8, gain=-11)
    b.music(4)
    s = b.card("nogi", dur=10.0, flip=1.2)
    b.cap(s["start"] + 4.5, s["start"] + 9.6, "文句なしの頂点")
    s = b.text(6.0, [{"html": "そして最後の1枚は……", "y": 300, "size": 92}],
               backs=[{"w": 520, "x": 280, "y": 520, "shake": 7, "glow": "#ff3d7f"}],
               stamp={"text": "本編で公開", "x": 300, "y": 1330, "t": 3.4})
    b.ev(s["start"], "heartbeat", dur=5.5, bpm=80, accel=130, gain=-7); b.ev(s["start"] + 3.4, "hit", tier="S")
    cta(b)
    b.tl["duration"] = round(b.t, 3); b.tl["name"] = "short1_ss"
    b.tl["title"] = "VIVANT全30キャラを格付け、SSはたった2枚 #VIVANT #shorts"
    out.append(b.tl)

    # 2) 仲間のふりをしていた2人
    b = TL(d, "port", hud=False); b.music(2.5)
    hook(b, [{"html": "仲間のふりをしていた", "y": 560, "size": 92}, {"html": "<em>2人</em>のカード", "y": 700, "t": .3, "size": 110},
             {"cls": "mid", "html": "何ティアだと思う？", "y": 900, "t": .9, "size": 54}])
    s = b.card("shinjo", dur=10.5, flip=1.0)
    b.cap(s["start"] + .2, s["start"] + 1.1, "1人目：公安の中に")
    b.cap(s["start"] + 5.0, s["start"] + 10.2, "野崎のすぐそばにいた")
    s = b.card("yamamoto", dur=10.5, flip=1.0)
    b.cap(s["start"] + .2, s["start"] + 1.1, "2人目：丸菱商事の中に")
    b.cap(s["start"] + 5.0, s["start"] + 10.2, "正体がバレた瞬間がピーク")
    s = b.text(4.6, [{"html": "でも、もっと上がいる", "y": 300, "size": 92}, {"cls": "mid", "html": "Aティアから上は本編で", "y": 1330, "t": 1.4, "size": 54}],
               backs=[{"id": "shinjo", "w": 400, "x": 90, "y": 560, "flip": 0}, {"id": "yamamoto", "w": 400, "x": 590, "y": 560, "flip": 0, "t": .15}])
    cta(b)
    b.tl["duration"] = round(b.t, 3); b.tl["name"] = "short2_traitors"
    b.tl["title"] = "VIVANT 仲間のふりをしていた2人のカード #VIVANT #shorts"
    out.append(b.tl)

    # 3) ドラムのカード
    b = TL(d, "port", hud=False); b.music(2)
    hook(b, [{"html": "このカード", "y": 560, "size": 100}, {"html": "能力が<em>ずるい</em>", "y": 700, "t": .3, "size": 120}])
    s = b.card("drum", dur=14.0, flip=1.0)
    b.cap(s["start"] + 4.0, s["start"] + 8.5, "見た目と声のギャップ")
    b.cap(s["start"] + 8.6, s["start"] + 13.7, "癒し枠なのに実力派")
    s = b.text(5.5, [{"html": "なのにAティア止まり", "y": 300, "size": 92}, {"cls": "mid", "html": "この上に、まだ5枚いる", "y": 1330, "t": 1.4, "size": 54}],
               backs=[{"w": 300, "x": 60 + i * 330, "y": 600, "t": i * .15, "rot": (i - 1) * 5, "glow": "#ffd23f"} for i in range(3)])
    b.ev(s["start"] + 1.4, "hit", tier="S")
    cta(b)
    b.tl["duration"] = round(b.t, 3); b.tl["name"] = "short3_drum"
    b.tl["title"] = "VIVANT ドラムのカード、能力がずるい #VIVANT #shorts"
    out.append(b.tl)
    return out


def render(tl: dict, name: str, workers: int = 4, scale: float = 1.0) -> dict:
    from . import tier_audio
    from .mixer import measure
    OUT.mkdir(parents=True, exist_ok=True)
    tlp = OUT / f"{name}.timeline.json"
    tlp.write_text(json.dumps(tl, ensure_ascii=False))
    vid = OUT / f"{name}.video.mp4"
    subprocess.run(["node", str(SCENE / "render.mjs"), "--tl", str(tlp), "--out", str(vid), "--workers", str(workers),
                    "--scale", str(scale)], check=True)
    wav = tier_audio.render(tl, OUT / f"{name}.wav")
    final = OUT / f"{name}.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(vid), "-i", str(wav), "-map", "0:v", "-map", "1:a",
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(final)],
                   check=True)
    vid.unlink()
    return {"file": str(final), "loudness": measure(wav), "duration": tl["duration"]}


def stills(tl: dict, name: str, times: list[float]) -> Path:
    OUT.mkdir(parents=True, exist_ok=True)
    tlp = OUT / f"{name}.timeline.json"
    tlp.write_text(json.dumps(tl, ensure_ascii=False))
    od = OUT / f"{name}_stills"
    subprocess.run(["node", str(SCENE / "render.mjs"), "--tl", str(tlp), "--stills", ",".join(f"{t:.2f}" for t in times),
                    "--outdir", str(od)], check=True)
    return od


def layout_check(tl: dict, name: str) -> list:
    tlp = OUT / f"{name}.timeline.json"
    OUT.mkdir(parents=True, exist_ok=True)
    tlp.write_text(json.dumps(tl, ensure_ascii=False))
    rep = OUT / f"{name}.layout.json"
    subprocess.run(["node", str(SCENE / "render.mjs"), "--tl", str(tlp), "--check", str(rep)], check=True)
    return json.loads(rep.read_text())


def fmt(t: float) -> str:
    t = int(t)
    return f"{t // 60}:{t % 60:02d}"


def qc(d: dict, long_tl: dict, shorts: list, results: dict, layout: dict) -> dict:
    items = []

    def ok(name, cond, detail=""):
        items.append({"check": name, "ok": bool(cond), "detail": detail})

    ids = [c["id"] for c in d["cards"]]
    shown = [s["id"] for s in long_tl["segments"] if s["type"] == "card"]
    ok("本編に全キャラクターが登場", sorted(shown) == sorted(ids), f"{len(set(shown))}/{len(ids)}人")
    ok("本編で同じカードの使い回しなし", len(shown) == len(set(shown)))
    ok("本編の長さが5〜10分", 300 <= long_tl["duration"] <= 600, fmt(long_tl["duration"]))
    ch = long_tl["chapters"]
    gaps = [b["t"] - a["t"] for a, b in zip(ch, ch[1:])] + [long_tl["duration"] - ch[-1]["t"]]
    ok("YouTubeの章（0:00始まり・3つ以上・各10秒以上）", ch[0]["t"] == 0 and len(ch) >= 3 and min(gaps) >= 10,
       f"{len(ch)}章, 最短{min(gaps):.1f}秒")
    ok("終了画面用に最後の20秒を確保", long_tl["segments"][-1]["type"] == "endscreen" and long_tl["segments"][-1]["dur"] >= 20)
    for s in shorts:
        ok(f"ショート {s['name']}：縦型・60秒以内", s["layout"] == "port" and s["duration"] <= 60, fmt(s["duration"]))
    txt = json.dumps([long_tl, shorts], ensure_ascii=False)
    ok("禁止文字（カリーナ）が出ない", "カリーナ" not in txt)
    unverified = [c["name"] for c in d["cards"] if len(c.get("src", [])) < 2]
    ok("所属・立場は2つ以上の情報源で一致", not unverified, "、".join(unverified))
    notes = [f"{c['name']}：{c['check']}" for c in d["cards"] if c.get("check")]
    ok("文字のはみ出しなし", not any(layout.values()), json.dumps({k: len(v) for k, v in layout.items()}, ensure_ascii=False))
    for name, r in results.items():
        L = r["loudness"]
        ok(f"{name}：音量 -14 LUFS / 真のピーク -1 dBTP 以下",
           abs(L["I_LUFS"] + 14) <= 1 and L["true_peak_dBFS"] <= -0.9, f"{L['I_LUFS']} LUFS, {L['true_peak_dBFS']} dBTP")
    return {"items": items, "notes": notes, "all_ok": all(i["ok"] for i in items)}


def meta(d: dict, long_tl: dict, shorts: list) -> str:
    n = len(d["cards"])
    ch = "\n".join(f"{fmt(c['t'])} {c['title']}" for c in long_tl["chapters"])
    by = {t["k"]: [c["name"] for c in d["cards"] if c["tier"] == t["k"]] for t in d["tiers"]}
    lines = [
        "# YouTube 投稿用メモ（自動投稿はしない：公開は手動・権利確認後）", "",
        "## 本編（横長）", "",
        "### タイトル案",
        f"1. 【VIVANT】全{n}キャラをカードにして格付けしたら、SSはたった2枚だった",
        f"2. 【VIVANT】登場人物{n}人 ティア表｜別班・公安・テント 最強は誰だ",
        "3. 【VIVANT】キャラカード格付けバトル 第1弾（シーズン1編）",
        "", "### 説明文", "",
        f"ドラマ『VIVANT』第1シーズン（2023年放送）の登場人物{n}人をトレーディングカードにして、SS〜Eの7段階で格付けしました。",
        "ランク・特殊能力・能力値はこのチャンネルの独断と創作です。所属・立場は公開情報で確認できたものだけを載せています。",
        "※第1シーズン最終回までのネタバレを含みます。", "",
        "あなたのティア表もコメントで教えてください。第2弾（シーズン2編／別班vsテント／最強決定戦）、見たい企画も募集中です。", "",
        "▼ チャプター", ch, "",
        "#VIVANT #ヴィヴァン #ティア表 #格付け #日曜劇場", "",
        "### 固定コメント案",
        "SSの2枚、予想は当たりましたか？ 次はどれが見たいですか？ ①シーズン2編 ②別班vsテント ③最強決定戦（数字で投票してください）", "",
        "### サムネイル", "- out/tier/thumbnail_long.jpg（1280×720・2MB以下）", "",
        "### 終了画面（最後の20秒）", "- 左の枠：次に見てほしい動画（ショートではなく本編系）", "- 右の丸：チャンネル登録", "",
        "### 投稿の順番（本編→ショート）",
        "1. 本編を先に上げる（ショートの関連動画に本編を指定するため）",
        "2. YouTube Studio で本編に終了画面を設定",
        "3. ショート3本を上げ、それぞれの「関連動画」に本編を指定",
        "4. 本編に固定コメントを入れる",
        "5. ショートは1日1本ずつ出すと、本編への流れが続きやすい", "",
        "## ショート（縦型）", "",
    ]
    for s in shorts:
        lines += [f"### {s['name']}（{fmt(s['duration'])}）", f"- タイトル：{s['title']}",
                  "- 関連動画：本編を指定（ショートの画面に本編へのリンクが出る）",
                  "- 説明文の1行目：全30キャラの格付けは本編で → （本編のURL）", ""]
    lines += ["## 今回のティア（参考）", ""] + [f"- {k}：{'、'.join(v)}" for k, v in by.items()] + [""]
    lines += ["## 出典（所属・立場の確認に使ったページ）", ""] + [f"- {k}: {u}" for k, u in d["sources"].items()]
    lines += ["", "## 入れなかったもの", ""] + [f"- {e['name']}：{e['why']}" for e in d["excluded"]]
    return "\n".join(lines) + "\n"
