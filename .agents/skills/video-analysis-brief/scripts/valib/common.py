"""Small helpers used by every part."""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

# Three labels, used in every report.  measured = a number the program computed from the file.
# estimated = a judgement (by rule or by eye).  unknown = nobody could tell from the material at hand.
JP = {"measured": "【実測】", "estimated": "【推定】", "unknown": "【不明】", "created": "【創作】"}
CONF = {"high": "高", "mid": "中", "low": "低"}


def log(*a):
    """Progress goes to stderr, results go to stdout."""
    print(*a, file=sys.stderr, flush=True)


def die(msg: str, code: int = 2):
    log("エラー: " + msg)
    raise SystemExit(code)


def guard(main):
    """Run a program; a full disk or a write-protected folder ends with a sentence instead of a stack of code lines."""
    try:
        return main()
    except OSError as e:
        if isinstance(e, (PermissionError, FileExistsError, NotADirectoryError)) or e.errno in (28, 30, 122):
            die(f"書き出せません: {e.filename or ''}（{e.strerror}）。書き込める場所を -o で指定するか、空き容量と書き込みの許可を確かめてください。")
        raise


def r(x, n=2):
    """Round for the report; None for anything that is not a number."""
    if x is None:
        return None
    x = float(x)
    if math.isnan(x) or math.isinf(x):
        return None
    return round(x, n) + 0.0  # no "-0.0"


def tc(t: float) -> str:
    """12.3 -> 0:12.3"""
    t = max(0.0, float(t))
    m = int(t // 60)
    s = t - 60 * m
    if round(s, 1) >= 60:
        m, s = m + 1, 0.0
    return f"{m}:{s:04.1f}"


def read_json(p: Path):
    try:
        return json.loads(Path(p).read_text(encoding="utf-8-sig"))
    except FileNotFoundError:
        die(f"ファイルがありません: {p}")
    except json.JSONDecodeError as e:
        die(f"JSON として読めません: {p}  {e.lineno} 行目: {e.msg}")


def write_json(p: Path, d):
    Path(p).write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")


def table(head, rows) -> str:
    """Markdown table; pipes and line breaks inside cells are made harmless."""
    f = lambda v: ("" if v is None else str(v)).replace("|", "／").replace("\n", " ")
    return "\n".join(["| " + " | ".join(head) + " |", "|" + "---|" * len(head)] + ["| " + " | ".join(f(c) for c in row) + " |" for row in rows])
