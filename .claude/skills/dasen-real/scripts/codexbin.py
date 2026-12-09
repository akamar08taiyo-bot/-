"""Codex CLI の場所を探す(gen_images.py と check_env.py が使う)。

探す順:
  1. 環境変数 DASEN_CODEX(ファイルの場所を直接指定したいとき)
  2. PATH の codex(Windows は codex.cmd / codex.exe も)
  3. Windows: Microsoft Store 版の Codex アプリに入っている app/resources/codex.exe
     (アプリを更新すると場所が変わるので、決め打ちせず毎回 Get-AppxPackage でたずねる)

Windows では、codex.cmd(バッチ)より codex.exe を先に使う。バッチ経由だと、改行を含む指示文が途中で切れるおそれがあるため。
"""
import os
import shutil
import subprocess


def find_codex():
    p = os.environ.get("DASEN_CODEX")
    if p and os.path.exists(p):
        return p
    for name in (("codex.exe", "codex.cmd", "codex") if os.name == "nt" else ("codex",)):
        p = shutil.which(name)
        if p:
            return p
    if os.name == "nt":
        try:
            out = subprocess.run(["powershell", "-NoProfile", "-Command", "(Get-AppxPackage OpenAI.Codex).InstallLocation"],
                                 capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60).stdout
            for loc in out.splitlines():
                p = os.path.join(loc.strip(), "app", "resources", "codex.exe")
                if loc.strip() and os.path.exists(p):
                    return p
        except Exception:
            pass
    return None
