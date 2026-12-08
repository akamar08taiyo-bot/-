"""ChatGPT ログインの Codex CLI で、タイムラインの全カット画像を自動生成して取り込む.

- 追加課金なし：OPENAI_API_KEY / OPENAI_BASE_URL を外して実行し、ChatGPT ログインでなければ止まる。
- 利用上限の表示を検知したら止める。--wait-on-limit のときは表示された解除時刻（読めなければ5時間＋5分）まで
  待ってから、止まったカットから自動で再開する（最大3回）。上限の回避・別アカウント・有料枠の購入はしない。
  途中経過は out/<話>/imagegen_state.json に残るので、PCを再起動しても同じコマンドで続きから再開できる。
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
DEFAULT_WAIT = 5 * 3600 + 300  # 表示から解除時刻が読めないときは5時間＋5分待つ
MAX_WAITS = 3                  # 上限待ちは最大3回（それ以上は止めて報告）


def parse_reset_seconds(text: str, now: float | None = None) -> int:
    """上限メッセージから解除までの秒数を推定. 読めなければ5時間＋5分."""
    now = now or time.time()
    for m in re.finditer(r"\b(?:in|after)\s+(?:(\d+)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m(?:in(?:utes?)?)?)?"
                         r"\s*(?:(\d+)\s*s(?:ec(?:onds?)?)?)?", text, re.I):
        if any(m.groups()):
            h, mi, se = (int(x) if x else 0 for x in m.groups())
            return h * 3600 + mi * 60 + se + 120
    m = re.search(r"(\d+)\s*時間(?:\s*(\d+)\s*分)?", text) or re.search(r"(\d+)\s*分後", text)
    if m:
        g = [int(x) if x else 0 for x in m.groups()]
        return (g[0] * 3600 + (g[1] if len(g) > 1 else 0) * 60 if "時間" in m.group(0) else g[0] * 60) + 120
    m = re.search(r"(?:at|resets?\s+at|after)\s+(\d{1,2}):(\d{2})\s*(am|pm)?", text, re.I)
    if m:
        hh, mm = int(m.group(1)), int(m.group(2))
        if m.group(3):
            hh = hh % 12 + (12 if m.group(3).lower() == "pm" else 0)
        lt = time.localtime(now)
        tgt = time.mktime((lt.tm_year, lt.tm_mon, lt.tm_mday, hh, mm, 0, 0, 0, -1))
        if tgt <= now:
            tgt += 86400
        return int(tgt - now) + 120
    return DEFAULT_WAIT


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
        # 解除時刻の推定用に上限メッセージ周辺を残す
        i = LIMIT.search(out).start()
        return False, "利用上限: " + out[max(0, i - 200): i + 300].replace("\n", " "), True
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


def _wait_for_reset(note: str, state_path: Path, waits: int) -> bool:
    """利用上限：解除時刻まで待つ（回避・別アカウントはしない）. 待てたら True."""
    if waits >= MAX_WAITS:
        return False
    sec = parse_reset_seconds(note)
    until = time.time() + sec
    state_path.write_text(json.dumps({"status": "waiting_limit_reset", "note": note[:500],
                                      "resume_at": time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(until)),
                                      "waits": waits + 1}, ensure_ascii=False, indent=1))
    print(f"利用上限のため停止。{time.strftime('%m/%d %H:%M', time.localtime(until))} ごろに自動で再開します"
          f"（{sec // 60}分待機・{waits + 1}/{MAX_WAITS}回目）", flush=True)
    _keep_awake(True)
    try:
        while time.time() < until:
            time.sleep(min(300, max(1, until - time.time())))
    finally:
        _keep_awake(False)
    return True


def _keep_awake(on: bool):
    """待機中にPCがスリープしないよう、このプロセスの間だけ要求する（設定は変更しない）."""
    if os.name == "nt":
        try:
            import ctypes
            ctypes.windll.kernel32.SetThreadExecutionState(0x80000001 if on else 0x80000000)
        except Exception:
            pass


def generate_all(episode_dir: Path, only: set | None = None, wait_on_limit: bool = False) -> dict:
    err = preflight()
    if err:
        return {"stopped": err}
    tl = json.loads((episode_dir / "timeline.json").read_text(encoding="utf-8"))
    style = tl["meta"]["image_style"]
    logs = ROOT / "out" / episode_dir.name / "imagegen_logs"
    logs.mkdir(parents=True, exist_ok=True)
    rej = ROOT / "assets" / "images" / "rejected"
    report = {"ok": [], "failed": {}, "stopped": None}

    state = logs.parent / "imagegen_state.json"
    waits = 0

    def run(prompt, target, refs, log):
        """上限なら解除まで待ってから同じ1枚をやり直す（待つのは wait_on_limit のときだけ）."""
        nonlocal waits
        while True:
            ok, note, stop = _codex(prompt, target, refs, log)
            if not stop:
                return ok, note, False
            if not (wait_on_limit and _wait_for_reset(note, state, waits)):
                return ok, note, True
            waits += 1
            err2 = preflight()
            if err2:
                return False, err2, True

    cs = tl["meta"]["character_sheet"]
    ref = ROOT / cs["file"]
    if not ref.exists():
        ok, note, stop = run(style + "\n" + cs["prompt"], ref, [], logs / "ref.txt")
        if stop or not ok:
            report["stopped"] = f"設定画: {note}"
            state.write_text(json.dumps({"status": "stopped", **report}, ensure_ascii=False, indent=1))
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
            ok, note, stop = run(style + "\n" + s["prompt"] + extra, target, refs, logs / f"{s['id']}_{attempt}.txt")
            if stop:
                report["stopped"] = f"{s['id']}: {note}"
                state.write_text(json.dumps({"status": "stopped", **report}, ensure_ascii=False, indent=1))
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
    state.write_text(json.dumps({"status": "done", **report}, ensure_ascii=False, indent=1))
    return report
