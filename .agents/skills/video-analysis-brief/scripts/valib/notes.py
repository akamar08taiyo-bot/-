"""notes.json: what the eyes add to the numbers.  Corrections to the cuts, a line per shot, remarks on the whole."""
from __future__ import annotations

import re
from pathlib import Path

from .common import die, log, r, read_json

TEMPLATE = read_json(Path(__file__).resolve().parents[2] / "assets" / "notes.template.json")
KEYS = [k for k in TEMPLATE["shots"][0] if k not in ("n", "a", "b")]


def load(p: Path):
    if not p.exists():
        return None
    N = read_json(p)
    if not isinstance(N, dict) or "shots" not in N or "cuts" not in N:
        die(f"{p} の形が違います。cuts と shots が必要です（references/schema.md）。")
    return N


def _times(v, where):
    out = []
    for x in v or []:
        try:
            out.append(float(x))
        except (TypeError, ValueError):
            die(f"notes.json の cuts.{where} は秒の数字だけにしてください: {x!r}")
    return out


def corrections(N):
    c = (N or {}).get("cuts") or {}
    return {k: _times(c.get(k), k) for k in ("add", "remove", "confirmed")}


def blank(s):
    return dict(n=s["n"], a=s["a"], b=s["b"]) | {k: "" for k in KEYS}


def merge(N, A):
    """Keep every remark; attach it to the shot that begins at the same moment."""
    old = ((N or {}).get("shots") or []) + ((N or {}).get("unplaced") or [])  # an earlier orphan comes back when its cut does
    left = [o for o in old if any(str(o.get(k) or "").strip() for k in KEYS)]
    shots = []
    for s in A["shots"]:
        hit = min(left, key=lambda o: abs(float(o.get("a", 0)) - s["a"]), default=None)
        if hit is not None and abs(float(hit.get("a", 0)) - s["a"]) <= 0.15:
            left.remove(hit)
            shots.append(blank(s) | {k: v for k, v in hit.items() if k not in ("n", "a", "b")})
        else:
            shots.append(blank(s))
    if left:
        log("注意: 切り替わりの訂正で行き先がなくなったメモを notes.json の unplaced に残しました: " + ", ".join(f"{o.get('a')}秒" for o in left))
    out = {k: TEMPLATE[k] for k in ("schema", "guide", "overall_guide")} | dict(
        video=A["source"]["file"], cuts={k: ((N or {}).get("cuts") or {}).get(k) or [] for k in TEMPLATE["cuts"]}, overall=TEMPLATE["overall"] | ((N or {}).get("overall") or {}), shots=shots)
    if left:
        out["unplaced"] = left
    return out


def missing(N):
    n = sum(1 for s in N["shots"] for k in ("shows", "role") if not str(s.get(k) or "").strip())
    return n + sum(1 for k in ("genre", "look", "promise", "structure", "sound", "ending") if not N["overall"].get(k))


def transcript(p: Path, start=0.0):
    """Subtitles the user already has.  -> dict(source, timed, lines=[{a, b, text}])"""
    try:
        s = p.read_text(encoding="utf-8-sig")
    except (OSError, UnicodeDecodeError) as e:
        die(f"文字起こしを読めません: {p} ({type(e).__name__})。UTF-8 の .srt / .vtt / .txt にしてください。")
    sec = lambda q: sum(float(x) * 60**i for i, x in enumerate(reversed(q.replace(",", ".").split(":"))))
    pat = re.compile(r"((?:\d+:)?\d+:\d+[.,]\d+)\s*-->\s*((?:\d+:)?\d+:\d+[.,]\d+)[^\n]*\n(.*?)(?=\n\s*\n|\Z)", re.S)
    L = [dict(a=r(max(0.0, sec(a) - start)), b=r(sec(b) - start), text=re.sub(r"<[^>]+>", "", t).replace("\n", " ").strip()) for a, b, t in pat.findall(s.replace("\r\n", "\n"))]
    if L:
        return dict(source=p.name, timed=True, lines=[x for x in L if x["text"] and x["b"] > 0])
    return dict(source=p.name, timed=False, lines=[dict(text=x.strip()) for x in s.splitlines() if x.strip()])
