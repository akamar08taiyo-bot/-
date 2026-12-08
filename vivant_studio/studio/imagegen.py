"""ChatGPT ログインの Codex CLI で、タイムラインの全カット画像を自動生成して取り込む.

- 追加課金なし：OPENAI_API_KEY / OPENAI_BASE_URL を外して実行し、ChatGPT ログインでなければ止まる。
- 利用上限の表示を検知したら即停止（待機・回避・別アカウントはしない）。
- まずキャラクター設定画を1枚作り、人物カットにはそれを参照画像として付ける（顔の一貫性）。
- 1カット生成→すぐ検品（開ける・横長・解像度・既存カットとの近似・参考動画との一致）→不合格は最大3回作り直し。
- 既にある合格画像は作り直さない（キャッシュ）。
"""
from __future__ import annotations

import glob
import json
import os
import re
import shutil
import subprocess
import time
from pathlib import Path

from PIL import Image

from . import ROOT, qc

CODEX = shutil.which("codex") or "codex"
LIMIT = re.compile(r"(usage limit|rate limit|quota|too many requests|limit reached|上限)", re.I)
MAX_ATTEMPTS = 3


def _env():
    return {k: v for k, v in os.environ.items() if k not in ("OPENAI_API_KEY", "OPENAI_BASE_URL")}


def preflight() -> str | None:
    if not shutil.which("codex"):
        return "Codex CLI がありません: npm install -g @openai/codex@latest"
    st = subprocess.run([CODEX, "login", "status"], capture_output=True, text=True, env=_env())
    if "chatgpt" not in (st.stdout + st.stderr).lower():
        return "Codex が ChatGPT でログインしていません: codex login（本人が実行）"
    return None


def _codex(prompt: str, target: Path, refs: list[Path], log: Path) -> tuple[bool, str, bool]:
    target.parent.mkdir(parents=True, exist_ok=True)
    full = ("$imagegen " + prompt + f"\n生成した最終PNGを {target} に保存し、ほかのファイルは作らないこと。")
    cmd = [CODEX, "exec", "--skip-git-repo-check", "-s", "workspace-write", "-C", str(target.parent),
           "--json", "-o", str(log)]
    for r in refs:
        if r.exists():
            cmd += ["-i", str(r)]
    cmd.append(full)
    t0 = time.time()
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=600, env=_env())
        out = (p.stdout or "") + (p.stderr or "")
    except subprocess.TimeoutExpired:
        return False, "timeout", False
    if not target.exists():  # Codex 側の保存先から今回の新しい画像を拾う
        home = os.environ.get("CODEX_HOME", os.path.expanduser("~/.codex"))
        cand = [f for f in glob.glob(os.path.join(home, "generated_images", "*", "*.png")) if os.path.getmtime(f) >= t0]
        if cand:
            shutil.copy2(max(cand, key=os.path.getmtime), target)
    if not target.exists() and LIMIT.search(out):
        return False, "利用上限: " + LIMIT.search(out).group(0), True
    return target.exists(), "ok" if target.exists() else f"画像が出力されませんでした（{log}）", False


def inspect(path: Path, others: dict, W=1920, H=1080) -> list[str]:
    """機械で分かる不合格理由（目視検品は別途）."""
    try:
        im = Image.open(path)
        im.load()
    except Exception as e:
        return [f"破損: {e}"]
    iw, ih = im.size
    bad = []
    if iw < ih * 1.4:
        bad.append(f"横長でない {iw}x{ih}（切れの原因）")
    if iw < W * 0.85:
        bad.append(f"解像度不足 {iw}px")
    h = qc.dhash(path)
    for sid, oh in others.items():
        if bin(h ^ oh).count("1") <= 6:
            bad.append(f"{sid} とほぼ同じ絵")
    rh = ROOT / "data" / "reference_hashes.json"
    if rh.exists():
        for r in json.loads(rh.read_text()):
            if bin(h ^ int(r["hash"])).count("1") <= 8:
                bad.append(f"参考動画と一致: {r.get('note')}")
    return bad


def generate_all(episode_dir: Path, only: set | None = None) -> dict:
    err = preflight()
    if err:
        return {"stopped": err}
    tl = json.loads((episode_dir / "timeline.json").read_text(encoding="utf-8"))
    style = tl["meta"]["image_style"]
    logs = ROOT / "out" / episode_dir.name / "imagegen_logs"
    logs.mkdir(parents=True, exist_ok=True)
    rej = ROOT / "assets" / "images" / "rejected"
    report = {"ok": [], "failed": {}, "stopped": None}

    cs = tl["meta"]["character_sheet"]
    ref = ROOT / cs["file"]
    if not ref.exists():
        ok, note, stop = _codex(style + "\n" + cs["prompt"], ref, [], logs / "ref.txt")
        if stop or not ok:
            report["stopped"] = f"設定画: {note}"
            return report

    hashes = {}
    for s in tl["shots"]:
        target = ROOT / s["image"]
        if target.exists() and not inspect(target, hashes):
            hashes[s["id"]] = qc.dhash(target)
            continue
        if only and s["id"] not in only:
            continue
        for attempt in range(1, MAX_ATTEMPTS + 1):
            refs = [ref] if s.get("use_character_ref") else []
            extra = "" if attempt == 1 else "\n前回の画像は不合格。指示を厳密に守り、構図を変えて描き直すこと。"
            ok, note, stop = _codex(style + "\n" + s["prompt"] + extra, target, refs, logs / f"{s['id']}_{attempt}.txt")
            if stop:
                report["stopped"] = f"{s['id']}: {note}"
                return report
            bad = inspect(target, hashes) if ok else [note]
            if not bad:
                hashes[s["id"]] = qc.dhash(target)
                report["ok"].append(s["id"])
                print(f"{s['id']} 合格（{attempt}回目）", flush=True)
                break
            print(f"{s['id']} 不合格: {bad}", flush=True)
            if target.exists():
                rej.mkdir(parents=True, exist_ok=True)
                shutil.move(str(target), rej / f"{target.stem}_try{attempt}{target.suffix}")
        else:
            report["failed"][s["id"]] = bad
    (logs / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))
    return report
