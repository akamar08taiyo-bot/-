#!/usr/bin/env python3
"""動画分析スキル video-analysis-brief の入り口。Python 3.10 以上だけで動きます。

  python3 scripts/va.py setup                                  最初に1回だけ。無料の部品を専用フォルダに入れる（PyPI への接続が必要）
  python3 scripts/va.py selftest                               正解の分かっている動画で、測定が正しいか確かめる
  python3 scripts/va.py analyze 参考.mp4 -o work/参考          測る。数値・代表画像・一覧画像・レポートを書き出す
  python3 scripts/va.py brief work/参考 --theme "…" --seconds 45  制作指示書の下書きを作る
  python3 scripts/va.py check work/参考/brief.json             指示書を点検し、brief.md と shotlist.csv を書き出す
  python3 scripts/va.py install --project .                    このスキルを Claude Code と Codex の場所にコピーする

くわしい使い方: 命令の後ろに --help を付ける
終了コード: 0 成功 / 1 点検で直す所がある / 2 入力の間違い / 3 準備がまだ / 4 準備に失敗"""
from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
NAME = ROOT.name
# pinned: the parts whose behaviour the measurements depend on.  ranges: libraries that need a build for each Python version
PARTS = ["scenedetect-headless==0.7.4", "av>=13", "numpy>=1.26", "opencv-python-headless>=4.9,<6", "onnxruntime>=1.18"]
VOICE = ["silero-vad==6.3"]  # without its declared dependency torch (about 1 GB): only the ONNX model is used
TOOLS = {"analyze": "analyze.py", "selftest": "selftest.py", "brief": "make_brief.py", "check": "check_brief.py"}
LIGHT = {"brief", "check"}  # run with any Python, no setup needed


def say(*a):
    print(*a, file=sys.stderr, flush=True)


def env_dir(given=None):
    if given or os.environ.get("VAB_ENV"):
        return Path(given or os.environ["VAB_ENV"]).expanduser().resolve()
    base = Path(os.environ.get("LOCALAPPDATA") or "~/AppData/Local").expanduser() if os.name == "nt" else Path(os.environ.get("XDG_CACHE_HOME") or "~/.cache").expanduser()
    return base / "video-analysis-brief" / "env"


def python_of(env: Path):
    return env / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def works(py: Path):
    """-> (ready, voice part present)"""
    if not py.exists():
        return False, False
    q = subprocess.run([str(py), "-c", "import av, cv2, numpy, scenedetect\ntry:\n import onnxruntime, importlib.util as u; print(bool(u.find_spec('silero_vad')))\nexcept Exception: print(False)"], capture_output=True, text=True)
    return q.returncode == 0, q.stdout.strip().endswith("True")


def setup(argv):
    ap = argparse.ArgumentParser(prog="va.py setup", description="測定に使う無料の部品を、専用のフォルダに入れます。パソコン全体の Python や設定は変えません。")
    ap.add_argument("--env", help="入れる場所（既定: " + str(env_dir()) + "）")
    ap.add_argument("--no-voice", action="store_true", help="声の検出（Silero VAD）を入れない")
    a = ap.parse_args(argv)
    env = env_dir(a.env)
    py = python_of(env)
    ok, voice = works(py)
    if ok and (voice or a.no_voice):
        say(f"準備はできています: {env}")
        return 0
    if env.exists() and any(env.iterdir()) and not (env / "pyvenv.cfg").exists():
        say(f"エラー: {env} には別のファイルがあります。--env で空の場所を指定してください。")
        return 2
    uv = shutil.which("uv")

    def run(cmd):
        return subprocess.run([str(c) for c in cmd], stdout=sys.stderr).returncode == 0

    if not py.exists():
        say(f"専用の場所を作っています: {env}")
        env.parent.mkdir(parents=True, exist_ok=True)
        if not (run([uv, "venv", "--python", sys.executable, env]) if uv else run([sys.executable, "-m", "venv", env])):
            say("エラー: Python の専用環境を作れませんでした。Debian / Ubuntu では python3-venv が要ることがあります（入れてよいか本人に確認してください）。")
            return 4
    pip = [uv, "pip", "install", "--python", py] if uv else [py, "-m", "pip", "install", "--disable-pip-version-check", "-q"]
    say("PyPI から無料の部品を入れています（展開後 250〜450MB、初回だけ）…")
    if not run(pip + PARTS):
        say("エラー: 部品を入れられませんでした。ネットにつながらない環境では、この1回だけ PyPI（pypi.org と files.pythonhosted.org）への接続の許可が必要です。")
        return 4
    if not a.no_voice and not (run(pip + ["packaging"]) and run(pip + ["--no-deps"] + VOICE)):
        say("注意: 声の検出の部品だけ入りませんでした。声の割合は【不明】になります。")
    ok, voice = works(py)
    if not ok:
        say("エラー: 部品は入りましたが、動かせませんでした。")
        return 4
    say(f"完了: {env}\nやめるときは、このフォルダを消すだけです。")
    return 0


def install(argv):
    ap = argparse.ArgumentParser(prog="va.py install", description="このスキルのフォルダを、Claude Code と Codex が読む場所にコピーします。設定ファイルは変えず、同じ名前のフォルダがあれば何もしません。",
                                 formatter_class=argparse.RawDescriptionHelpFormatter, epilog="例:\n  va.py install --project .        この作業フォルダだけで使う\n  va.py install --user             自分のすべての作業で使う\n  va.py install --user --for codex")
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--project", type=Path, metavar="DIR", help="作業フォルダ（リポジトリのいちばん上）")
    g.add_argument("--user", action="store_true", help="ホームフォルダ")
    ap.add_argument("--for", dest="who", choices=("both", "claude", "codex"), default="both")
    ap.add_argument("--dry-run", action="store_true", help="何をするかだけ表示する")
    a = ap.parse_args(argv)
    base = Path.home() if a.user else a.project.resolve()
    if not base.is_dir():
        say(f"エラー: フォルダがありません: {base}")
        return 2
    places = [base / d / "skills" / NAME for d, w in ((".agents", "codex"), (".claude", "claude")) if a.who in ("both", w)]
    done = 0
    for p in places:
        if p.is_file():  # git on Windows may turn a link between folders into a small text file
            say(f"注意: フォルダではなくファイルがあります。消してよければ消してから、もう一度実行してください: {p}")
            continue
        if p.exists() or p.is_symlink():
            print(f"そのまま（もうあります）: {p}")
            continue
        if ROOT in p.parents:
            say(f"エラー: スキル自身の中にはコピーできません: {p}")
            return 2
        print(("コピーする予定: " if a.dry_run else "コピーしました: ") + str(p))
        if not a.dry_run:
            p.parent.mkdir(parents=True, exist_ok=True)
            shutil.copytree(ROOT, p, ignore=shutil.ignore_patterns("__pycache__", "*.pyc", ".DS_Store"))
        done += 1
    if done and not a.dry_run:
        print("新しい会話（セッション）から使えます。やめるときは、コピーしたフォルダを消すだけです。")
    return 0


def main():
    if sys.version_info < (3, 10):
        say("エラー: Python 3.10 以上が必要です。今は " + sys.version.split()[0])
        return 3
    a = sys.argv[1:]
    if not a or a[0] in ("-h", "--help"):
        print(__doc__)
        return 0 if a else 2
    cmd, rest = a[0], a[1:]
    if cmd == "setup":
        return setup(rest)
    if cmd == "install":
        return install(rest)
    if cmd not in TOOLS:
        say(f"エラー: {cmd} という命令はありません。setup / selftest / analyze / brief / check / install から選んでください。")
        return 2
    script = str(HERE / TOOLS[cmd])
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE="1", PYTHONIOENCODING="utf-8")
    if cmd in LIGHT or {"-h", "--help"} & set(rest) and works(Path(sys.executable))[0]:
        return subprocess.run([sys.executable, script, *rest], env=env).returncode
    py = python_of(env_dir())
    if not py.exists():
        if works(Path(sys.executable))[0]:  # already inside a suitable environment
            py = Path(sys.executable)
        else:
            say("エラー: まだ準備ができていません。最初に1回だけ実行してください:\n  python3 " + str(Path(sys.argv[0])) + " setup")
            return 3
    return subprocess.run([str(py), script, *rest], env=env).returncode


if __name__ == "__main__":
    raise SystemExit(main())
