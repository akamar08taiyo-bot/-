#!/usr/bin/env python3
"""Checks a filled-in brief.json and, when nothing is wrong, writes brief.md and shotlist.csv.

Run it through the launcher:  python3 scripts/va.py check work/input/brief.json
Exit code 0 = finished brief written, 1 = something to fix.  Needs only the Python standard library."""
from __future__ import annotations

import argparse
import csv
import re
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from valib import notes as notes_  # noqa: E402
from valib.common import JP, die, guard, read_json, table  # noqa: E402

TEMPLATE = Path(__file__).resolve().parents[1] / "assets" / "brief.template.md"
NONE = {"", "なし", "無し", "—", "-", "none", "None"}
VAGUE = re.compile(r"たぶん|多分|おそらく|恐らく|大丈夫|問題な|はず(?!れ|す)|と思[うい]|かもしれ|みんな(が)?(使|や)|ネットで|拾っ|どこかで|不明|わからな|分からな|未確認|確認中|probably|maybe|should be fine", re.I)
BASIS = {"measured": JP["measured"], "estimated": JP["estimated"], "unknown": JP["unknown"]}
WIDE = ("ja", "zh", "ko")  # counted in characters, not words


def plain(s):
    """Only letters and digits, lower case: for comparing wording."""
    return "".join(c for c in unicodedata.normalize("NFKC", str(s)).lower() if c.isalnum())


def spoken(s):
    """The words that are read aloud; stage directions in brackets do not count."""
    s = re.sub(r"[（(][^）)]*[）)]", "", str(s or ""))
    return "" if s.strip() in NONE else s


def shown(s):
    """The words on the screen: everything in quotation marks."""
    return re.findall(r"[「『“\"]([^」』”\"]+)[」』”\"]", str(s or ""))


def vague(s):
    """A reason nobody could check.  With an address in it, anybody can."""
    return bool(VAGUE.search(s)) and "http" not in s


def needed(p):
    """How long a run of equal characters must be to count as the same wording: 12 in Japanese, 20 in a language written with letters."""
    return 20 if p.isascii() else 12


def same(new, old, whole):
    """The first run of characters that stands in both, or None.  whole = short phrases that count only as a whole (a title, a catchphrase)."""
    p = plain(new)
    for o in whole:
        if o in p:
            return o
    for i in range(len(p) - 11):
        q = p[i : i + 12]
        q = p[i : i + 20] if q.isascii() else q
        if len(q) >= needed(q) and any(q in o for o in old):
            return q
    return None


def amount(s, lang):
    return len(plain(s)) if lang[:2] in WIDE else len(str(s).split())


class Check:
    def __init__(self, B, A, N):
        self.B, self.A, self.N = B, A, N
        self.bad, self.warn, self.done = [], [], []  # done = what was compared, so that nobody trusts a check that never ran

    def run(self):
        for f in (self.form, self.gaps, self.times, self.speech, self.evidence, self.claims, self.materials, self.wording, self.pattern):
            f()
            if f == self.form and self.bad:
                return  # the rest would only repeat the same mistake
        return

    # -------------------------------------------------------------- shape
    def form(self):
        B, bad = self.B, self.bad
        want = dict(title=str, theme=str, audience=str, goal=str, takeaway=str, format=dict, reference=dict, borrow=list, avoid=list, structure=list, shots=list, claims=list, sound=dict, design=dict, materials=list, steps=list, checks=list, unknown=list)
        for k, t in want.items():
            if not isinstance(B.get(k), t):
                bad.append(f"{k} がないか、形が違います（{'文字' if t is str else '{ }' if t is dict else '[ ]'} にする）")
        if bad:
            return
        keys = dict(borrow=("method", "evidence", "basis", "use"), avoid=("what", "why", "instead"), structure=("a", "b", "name", "job"), shots=("n", "a", "b", "picture", "camera", "text", "voice", "sound", "join", "material"), claims=("what", "source", "status"), materials=("id", "what", "source", "rights", "status", "cost"))
        for k, q in keys.items():
            if not B[k] and k != "claims":
                bad.append(f"{k} が空です")
            for i, x in enumerate(B[k]):
                miss = [c for c in q if not isinstance(x, dict) or c not in x]
                if miss:
                    bad.append(f"{k}[{i}] に {'・'.join(miss)} がありません")
        for k in ("shots", "structure"):
            for i, x in enumerate(B[k]):
                if isinstance(x, dict) and not all(isinstance(x.get(c), (int, float)) for c in "ab"):
                    bad.append(f"{k}[{i}] の a と b は秒の数字にしてください")
        if not isinstance(B["format"].get("seconds"), (int, float)) or B["format"]["seconds"] <= 0:
            bad.append("format.seconds（動画の長さ・秒）がありません")

    def gaps(self):
        out = []

        def walk(x, path):
            if isinstance(x, dict):
                for k, v in x.items():
                    walk(v, f"{path}.{k}" if path else k)
            elif isinstance(x, list):
                for i, v in enumerate(x):
                    walk(v, f"{path}[{i}]")
            elif isinstance(x, str) and "［記入］" in x:
                out.append(path)

        walk({k: v for k, v in self.B.items() if k != "guide"}, "")
        if out:
            self.bad.append(f"［記入］が {len(out)} か所残っています: " + "、".join(out[:12]) + (" ほか" if len(out) > 12 else ""))

    # -------------------------------------------------------------- time
    def times(self):
        T = self.B["format"]["seconds"]
        for k, name in (("shots", "カット表"), ("structure", "構成")):
            t = 0.0
            for i, x in enumerate(self.B[k]):
                if abs(x["a"] - t) > 0.051:
                    self.bad.append(f"{name}: {i + 1} 番目の始まり {x['a']} 秒が、前の終わり {t:g} 秒とつながっていません")
                if x["b"] <= x["a"]:
                    self.bad.append(f"{name}: {i + 1} 番目の終わりが始まりより前です（{x['a']}〜{x['b']}）")
                t = x["b"]
            if abs(t - T) > 0.051:
                self.bad.append(f"{name}の終わりが {t:g} 秒で、動画の長さ {T:g} 秒と合いません")
        n = [x["n"] for x in self.B["shots"]]
        if n != list(range(1, len(n) + 1)):
            self.bad.append("shots の n は 1 から順番にしてください")

    # -------------------------------------------------------------- can it be said and read in that time?
    def speech(self):
        lang = str(self.B["format"].get("language") or "ja")
        ja = lang[:2] in WIDE
        unit, easy, three, one, cap = ("文字", 7.5, 9.0, 12.0, 10.0) if ja else ("語", 3.2, 4.0, 5.0, 4.0)
        S = self.B["shots"]
        n = [amount(spoken(s["voice"]), lang) for s in S]
        d = [max(0.01, s["b"] - s["a"]) for s in S]
        for i, s in enumerate(S):
            v = n[i] / d[i]
            w3, d3 = sum(n[max(0, i - 1) : i + 2]), sum(d[max(0, i - 1) : i + 2])
            if v > one or w3 / d3 > three:
                self.bad.append(f"カット{s['n']}: 声が長すぎます（{n[i]} {unit}を {d[i]:.1f} 秒 = 1秒 {v:.1f} {unit}）。文を短くするか、秒数を延ばす")
            elif v > easy:
                self.warn.append(f"カット{s['n']}: 声が早口です（1秒 {v:.1f} {unit}。目安は {easy:g} まで）")
            q = shown(s["text"])
            if not q and str(s["text"]).strip() not in NONE and "［記入］" not in s["text"]:
                self.warn.append(f"カット{s['n']}: 画面に出す文字を「」で囲んでください（読める速さを調べられません）")
            c = sum(amount(x, lang) for x in q)
            if c / d[i] > cap:
                self.warn.append(f"カット{s['n']}: 画面の文字が {c} {unit}あり、{d[i]:.1f} 秒では読み切れないかもしれません")
            if ja and self.B["format"].get("height", 0) > self.B["format"].get("width", 0):
                for x in q:
                    if max(len(y) for y in re.split(r"[／/\n]", x)) > 16:
                        self.warn.append(f"カット{s['n']}: 縦長の画面で1行 16 文字を超えています「{x[:18]}…」（／ で改行を指定できます）")
            if d[i] < 0.3:
                self.warn.append(f"カット{s['n']}: {d[i]:.2f} 秒は短すぎて見えないかもしれません")
        if S and str(S[0]["picture"]).strip() in NONE:
            self.bad.append("カット1の picture が空です。最初に何を見せるかが、いちばん大事です")

    # -------------------------------------------------------------- where does each claim come from?
    def evidence(self):
        A = self.A
        if len(self.B["borrow"]) < 2:
            self.warn.append("borrow（取り入れる作り方）が1つしかありません")
        nums = set()
        if A:
            nums = {float(x) for x in re.findall(r"\d+(?:\.\d+)?", str({k: v for k, v in A.items() if k not in ("tools", "made")}))}
            nums |= {round(x * 100) for x in nums if x <= 1} | {round(x, 1) for x in nums} | {round(x) for x in nums}
        for i, x in enumerate(self.B["borrow"]):
            e = str(x["evidence"])
            if "［記入］" in e:
                continue
            where = f"borrow[{i}]"
            if x["basis"] not in ("measured", "estimated"):
                self.bad.append(f"{where}.basis は measured（実測）か estimated（推定）にしてください")
            ref = [int(q) for q in re.findall(r"[SＳ](\d+)", e)]
            if A and any(q < 1 or q > len(A["shots"]) for q in ref):
                self.bad.append(f"{where}: 参考動画にないカット番号です（S01〜S{len(A['shots']):02d} まで）: {e}")
            left = re.sub(r"[SＳCＣ]\d+", " ", unicodedata.normalize("NFKC", e))
            here = [float(q) for q in re.findall(r"\d+(?:\.\d+)?", left)]
            if not ref and not here:
                self.bad.append(f"{where}.evidence に、カット番号（S03 など）か report.md の数字を入れてください: {e}")
            odd = [f"{q:g}" for q in here if q > 10 or q != int(q)]
            odd = [q for q in odd if A and float(q) not in nums]
            if odd:
                self.warn.append(f"{where}: 分析結果に見当たらない数字 {'・'.join(odd)}。自分で計算した数字なら、元の数字も書く（違っていれば直す）")
        for i, f in enumerate(self.B["reference"].get("facts") or []):
            if f.get("basis") not in BASIS:
                self.bad.append(f"reference.facts[{i}].basis は measured / estimated / unknown のどれかにしてください")
        if len(self.B["avoid"]) < 2:
            self.warn.append("avoid（まねしないもの）が1つしかありません")

    # -------------------------------------------------------------- what the new film says as a fact
    def claims(self):
        K = self.B["claims"]
        for i, x in enumerate(K):
            if "［記入］" in str(x):
                continue
            where = f"claims[{i}]（{str(x['what'])[:20]}）"
            src = str(x["source"])
            if x["status"] not in ("確認済み", "要確認"):
                self.bad.append(f"{where}: status は「確認済み」か「要確認」にしてください")
            elif x["status"] == "要確認":
                self.warn.append(f"{where}: まだ確かめていない事実です。公開前に元の資料で確かめる")
            elif src.strip() in NONE or vague(src):
                self.bad.append(f"{where}: 「確認済み」なのに出どころがはっきりしません（{src or '空'}）。資料の名前・URL・確かめた日を書くか、status を「要確認」にする")
        if "［記入］" in str(self.B["shots"]) + str(K):
            return
        have = {q for x in K for q in re.findall(r"\d+(?:\.\d+)?", unicodedata.normalize("NFKC", str(x["what"])))}
        odd = {}
        for s in self.B["shots"]:
            t = unicodedata.normalize("NFKC", spoken(s["voice"]) + " " + " ".join(shown(s["text"])))
            t = re.sub(r"\d+:\d+|\d+(?:つ|番目|本目|人目|回目|日目|枚目)|その\d+|第\d+|(?<![\d.])[1-9]\.?(?=[ 、。)]|$)", " ", t)  # clock times, counting words and list numbers are no claims
            for q in re.findall(r"\d+(?:\.\d+)?", t):
                if q not in have:
                    odd.setdefault(q, []).append(f"カット{s['n']}")
        if odd:
            self.warn.append("声や画面の文字にある数字の出どころが claims にありません: " + "、".join(f"{q}（{'・'.join(dict.fromkeys(w))}）" for q, w in list(odd.items())[:8]) + "。本当のこととして言う数字なら足す。例え話や演出の数字なら、そのままでよい")
        if not K:
            self.done.append("claims が空なので、題材の事実は確かめていません。声や文字に効果・人名・「いちばん」などの断定がないか、自分で読み返してください")

    # -------------------------------------------------------------- rights and money
    def materials(self):
        M, ids = self.B["materials"], set()
        ref = plain(Path(str(self.B["reference"].get("file") or "")).stem)
        for i, m in enumerate(M):
            where = f"素材 {m['id']}"
            if m["id"] in ids:
                self.bad.append(f"{where}: 同じ id が2つあります")
            ids.add(m["id"])
            if "［記入］" in str(m):
                continue
            if m["status"] not in ("確認済み", "要確認"):
                self.bad.append(f"{where}: status は「確認済み」か「要確認」にしてください")
            elif m["status"] == "要確認":
                self.warn.append(f"{where}（{m['what']}）: 使用条件が要確認のままです。公開前に確かめる")
            if not isinstance(m["cost"], (int, float)) or m["cost"] != 0:
                self.bad.append(f"{where}: cost が 0 ではありません。有料の素材・サービスは、本人が金額を見て承知するまで入れられません")
            s = plain(m["source"])
            if "参考動画" in str(m["source"]) or (len(ref) >= 6 and ref in s):
                self.bad.append(f"{where}: 参考動画の映像・画像・音は素材にできません")
            if str(m["rights"]).strip() in NONE:
                self.bad.append(f"{where}: rights（使ってよい根拠）が空です")
            elif m["status"] == "確認済み" and vague(str(m["rights"]) + " " + str(m["source"])):
                self.bad.append(f"{where}: 「確認済み」なのに根拠があいまいです（{m['rights']}）。自作・規約のURLと確かめた日・許可の記録などを書くか、status を「要確認」にする")
        used = set()
        for s in self.B["shots"]:
            q = str(s["material"])
            if q.strip() in NONE or "［記入］" in q:
                continue
            here = re.findall(r"[A-Za-z]+\d+", q)
            used |= set(here)
            miss = [x for x in here if x not in ids]
            if miss or not here:
                self.bad.append(f"カット{s['n']}: material は materials の id で書いてください: {q}")
        idle = [str(x) for x in ids - used if "［記入］" not in str(self.B["shots"])]
        if idle:
            self.warn.append("どのカットにも使われていない素材: " + "、".join(sorted(idle)) + "（音楽や声なら、このままでよい）")

    # -------------------------------------------------------------- is any wording taken over?
    def wording(self):
        if not self.A:
            return
        said = "".join(x["text"] for x in (self.A.get("transcript") or {}).get("lines", []))
        notes = [str(s.get("text") or "") for s in (self.N or {}).get("shots", [])]
        seen = [t for t in notes if plain(t) and t.strip() not in NONE | {"不明"}]
        quoted = [x for t in seen for x in shown(t)]
        whole = [plain(x) for x in quoted if 6 <= len(plain(x)) < needed(plain(x))]
        lines = [("題名", self.B["title"])] + [(f"カット{s['n']} の声", spoken(s["voice"])) for s in self.B["shots"]] + [(f"カット{s['n']} の文字", " ".join(shown(s["text"]))) for s in self.B["shots"]]
        for where, t in lines:
            for name, old, short in (("声", [plain(said)], []), ("画面の文字", [plain(x) for x in seen], whole)):
                hit = same(t, old, short)
                if hit:
                    self.bad.append(f"{where}: 参考動画の{name}と同じ言い回し「{hit}」があります。自分の言葉に変えてください")
                    break
        self.done.append("言い回しを比べた相手: " + (f"渡された文字起こし {len(plain(said))} 文字" if said else "声は文字起こしがないので比べていない") + "、" + (f"画面の文字のメモ {len(seen)} 件（「」の中 {len(quoted)} 件）" if seen else "画面の文字のメモもない"))
        if seen and not quoted:
            self.warn.append("notes.json の text に「」で囲んだ言葉がないので、短い題名や決めぜりふの写しは見つけられません。参考動画の題名・決めぜりふだけは「」で書いておく")

    def pattern(self):
        A = self.A
        if not A or len(A["cuts"]) < 6 or len(self.B["shots"]) < 7:
            return
        T0, T = A["video"]["seconds"], self.B["format"]["seconds"]
        old = [c["t"] / T0 for c in A["cuts"]]
        new = [s["b"] / T for s in self.B["shots"][:-1]]
        equal = sum(min(abs(x - y) for y in old) < 0.004 for x in new) / len(new)
        if equal > 0.7 and abs(len(new) - len(old)) <= 0.15 * len(old):
            self.warn.append(f"カットの切れ目が参考動画とほぼ同じです（{round(equal * 100)} % が一致）。自分の台本に合わせて切り直してください")
        old = [x["b"] / T0 for x in ((self.N or {}).get("overall") or {}).get("structure") or [] if isinstance(x, dict) and isinstance(x.get("b"), (int, float))][:-1]
        new = [x["b"] / T for x in self.B["structure"][:-1]]
        if len(old) >= 3 and len(new) == len(old) and all(abs(x - y) < 0.012 for x, y in zip(new, old)):
            self.warn.append("構成の区切りが参考動画と同じ割合のままです。題材に合わせて、順番か長さを変えてください")


def script(B):
    """The spoken words in one piece, with the second at which each part begins."""
    q = [(s["a"], spoken(s["voice"]).strip()) for s in B["shots"]]
    q = [(a, v) for a, v in q if v]
    n = sum(amount(v, str(B["format"].get("language") or "ja")) for _, v in q)
    unit = "文字" if str(B["format"].get("language") or "ja")[:2] in WIDE else "語"
    return "\n".join(f"- **{a:g} 秒** {v}" for a, v in q) + f"\n\n合計 {n} {unit}（動画の長さ {B['format']['seconds']:g} 秒）" if q else "読み上げはありません。"


def bullets(x):
    return "\n".join(f"- {v}" for v in x) or "- なし"


def render(B):
    f = B["format"]
    sec = lambda x: f"{x:g}"
    S = B["shots"]
    need = [m for m in B["materials"] if m["status"] == "要確認"]
    ref = ["参考動画の同じあたり（数字）"] if any(x.get("reference") for x in B["structure"]) else []
    P = dict(
        title=B["title"], theme=B["theme"], audience=B["audience"], goal=B["goal"], takeaway=B["takeaway"],
        format=f"{sec(f['seconds'])} 秒・{f['aspect']}（{f['width']}×{f['height']}、1秒 {f['fps']:g} コマ）・{len(S)} カット（平均 {f['seconds'] / len(S):.1f} 秒）",
        facts=f"参考: `{B['reference']['file']}`（{B['reference']['seconds']} 秒）\n\n" + table(["項目", "内容", "区分"], [[x["what"], x["value"], BASIS[x["basis"]]] for x in B["reference"]["facts"]]),
        script=script(B), claims=table(["この動画で言うこと", "出どころ", "確認"], [[x["what"], x["source"], x["status"]] for x in B["claims"]]) if B["claims"] else "この動画では、事実として言い切ることはありません。",
        borrow=table(["作り方", "根拠（参考動画）", "区分", "今回の使い方 【創作】"], [[x["method"], x["evidence"], BASIS[x["basis"]], x["use"]] for x in B["borrow"]]),
        avoid=table(["まねしないもの", "理由", "代わりにすること"], [[x["what"], x["why"], x["instead"]] for x in B["avoid"]]),
        structure=table(["秒", "部分", "ここで起こしたいこと"] + ref, [[f"{sec(x['a'])}–{sec(x['b'])}", x["name"], x["job"]] + ([x.get("reference")] if ref else []) for x in B["structure"]]),
        shots=table(["#", "秒", "長さ", "絵", "カメラ", "画面の文字", "声", "音", "つなぎ", "素材"], [[s["n"], f"{sec(s['a'])}–{sec(s['b'])}", f"{s['b'] - s['a']:.1f}", s["picture"], s["camera"], s["text"], s["voice"], s["sound"], s["join"], s["material"]] for s in S]),
        sound=table(["", "内容"], [[n, B["sound"].get(k)] for k, n in (("voice", "声"), ("music", "音楽"), ("effects", "効果音"), ("silence", "音を引く所"), ("loudness", "音量"))]),
        design=table(["", "内容"], [["絵柄", B["design"].get("look")], ["色", "、".join(B["design"].get("colours") or [])], ["書体", B["design"].get("font")], ["字幕", B["design"].get("captions")], ["安全な範囲", B["design"].get("safe")]]),
        materials=table(["id", "素材", "用意のしかた", "使ってよい根拠", "確認", "費用"], [[m["id"], m["what"], m["source"], m["rights"], m["status"], "無料" if m["cost"] == 0 else f"{m['cost']} 円"] for m in B["materials"]]) + ("\n\n**公開前に確認すること**: " + "、".join(f"{m['id']} {m['what']}" for m in need) if need else ""),
        steps="\n".join(f"{i + 1}. {x}" for i, x in enumerate(B["steps"])), checks="\n".join(f"- [ ] {x}" for x in B["checks"]), unknown=bullets(B["unknown"]),
    )
    return re.sub(r"\{\{(\w+)\}\}", lambda m: str(P[m.group(1)]), TEMPLATE.read_text(encoding="utf-8"))


def main():
    ap = argparse.ArgumentParser(prog="va.py check", description="制作指示書（brief.json）を点検し、問題がなければ brief.md と shotlist.csv を書き出します。", formatter_class=argparse.RawDescriptionHelpFormatter, epilog="例:\n  va.py check work/参考/brief.json")
    ap.add_argument("brief", type=Path)
    ap.add_argument("-o", "--out", type=Path, help="brief.md の書き出し先（既定: brief.json と同じ場所）")
    a = ap.parse_args()
    B = read_json(a.brief)
    if not isinstance(B, dict) or "shots" not in B:
        die(f"{a.brief} は制作指示書の形ではありません。先に va.py brief で作ってください。")
    p = a.brief.parent / str((B.get("reference") or {}).get("analysis") or "analysis.json")
    A = read_json(p) if p.exists() else None
    N = notes_.load(p.parent / "notes.json") if A else None
    if A and A["source"]["id"] != B["reference"].get("id"):
        die(f"{p} は、この指示書の元になった分析と違う動画のものです。")
    c = Check(B, A, N)
    c.run()
    if not A:
        c.warn.append(f"分析結果 {p} が見つからないため、根拠・言い回し・切れ目の比較はしていません")
    for x in c.bad:
        print("✗ " + x)
    for x in c.warn:
        print("△ " + x)
    for x in c.done:
        print("・ " + x)
    if c.bad:
        print(f"直す所 {len(c.bad)}、注意 {len(c.warn)}。直してからもう一度実行してください（brief.md はまだ書き出していません）。")
        return 1
    md = a.out or a.brief.with_suffix(".md")
    md.parent.mkdir(parents=True, exist_ok=True)
    md.write_text(render(B), encoding="utf-8")
    sheet = md.with_name("shotlist.csv")
    with sheet.open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["カット", "開始秒", "終了秒", "長さ秒", "絵", "カメラ", "画面の文字", "声", "音", "つなぎ", "素材"])
        for s in B["shots"]:
            w.writerow([s["n"], s["a"], s["b"], round(s["b"] - s["a"], 2)] + [s[k] for k in ("picture", "camera", "text", "voice", "sound", "join", "material")])
    print(f"合格（注意 {len(c.warn)}）。書き出し先: {md} / {sheet}")
    return 0


if __name__ == "__main__":
    raise SystemExit(guard(main))
