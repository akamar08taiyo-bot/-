#!/usr/bin/env python3
"""映像制作部・品質管理部: 画像づくりの進行表(shots.json または sprites.json)の画像を作り、検品する。

進行表は2種類:
  shots.json   … 横長の場面の絵(plan_shots.py が作る)
  sprites.json … 選手フィギュアの絵。緑の背景で作り、切り抜いて使う(plan_sprites.py が作る)。--plan sprites.json を付ける

  python3 gen_images.py gen     <episode_dir> [--engine codex|mock] [--only 04,04_2] [--max 5] [--from DIR]
                                [--attempts 4]   作り直しの上限(既定3)。上げるのは依頼者が認めたときだけ
  python3 gen_images.py ingest  <episode_dir> --from <画像を保存したフォルダ>     ChatGPT などで作った画像を取り込む
  python3 gen_images.py check   <episode_dir>                                  自動検品をやり直し、一覧シートを作る
  python3 gen_images.py approve <episode_dir> [--only 04,04_2 | --all]         目視で合格にする
  python3 gen_images.py reject  <episode_dir> --only 04_2 --reason "バットが2本"  作り直しに回す
  python3 gen_images.py status  <episode_dir>
  どの命令にも --plan sprites.json を付けると、選手フィギュアの絵のほうを扱う(切り抜きは sprites/ にできる)。

状態: pending(未作成) → auto_ok(自動検品は合格。目視待ち) → approved(目視も合格) / rejected(作り直し)
追加課金なし: Codex は ChatGPT ログインだけで使う。OPENAI_API_KEY は外して実行し、利用上限の表示が出たら止まる。
"""
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import time

from PIL import Image, ImageDraw, ImageFilter, ImageStat

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

MAX_ATTEMPTS = 3
LAST_INFO = {}                 # 直前に調べた絵の情報(元の大きさなど。選手フィギュアの絵のとき)
from codexbin import find_codex  # noqa: E402  Codex CLI の場所(Windows は Codex アプリ同梱の codex.exe も探す)
# 上限の知らせ。Codex 本体には UsageLimitExceeded / usage_limit という形もある
LIMIT_PAT = re.compile(r"(usage[ _]?limit|rate[ _]?limit|quota|too many requests|limit reached|上限)", re.I)
# やりとりは UTF-8(Windows の cp932 で化けない)。surrogateescape: 場所の文字が読めない環境でも、元のバイト列のまま渡す
RUN = dict(capture_output=True, text=True, encoding="utf-8", errors="surrogateescape")
EXTS = (".png", ".jpg", ".jpeg", ".webp")


def arg(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv and sys.argv.index(name) + 1 < len(sys.argv) else default


def plan_name():
    return arg("--plan", "shots.json")


def load(ep):
    return json.load(open(os.path.join(ep, plan_name()), encoding="utf-8"))


def save(ep, sj):
    json.dump(sj, open(os.path.join(ep, plan_name()), "w", encoding="utf-8"), ensure_ascii=False, indent=1)


def cut_path(ep, shot):
    """切り抜いた絵の置き場所(選手フィギュアの絵のとき)"""
    return os.path.join(ep, "sprites", shot["id"] + ".png")


def log(ep, **kw):
    os.makedirs(os.path.join(ep, "logs"), exist_ok=True)
    kw["at"] = time.strftime("%F %T")
    open(os.path.join(ep, "logs", "gen.log"), "a", encoding="utf-8").write(json.dumps(kw, ensure_ascii=False) + "\n")


def dhash(img, n=12):
    g = img.convert("L").resize((n + 1, n), Image.LANCZOS)
    px = list(g.tobytes())
    return [px[r * (n + 1) + c] > px[r * (n + 1) + c + 1] for r in range(n) for c in range(n)]


def ham(a, b):
    return sum(x != y for x, y in zip(a, b))


def auto_check(path, others, sj=None, cut_to=None):
    """自動で分かる不良を調べる。(合格か, 理由, 注意点の一覧) を返す。"""
    try:
        im = Image.open(path)
        im.load()
    except Exception as e:
        return False, f"開けない画像: {e}", []
    w, h = im.size
    fmt = (sj or {}).get("format") or {}
    if (sj or {}).get("kind") == "sprite":      # 選手フィギュアの絵: 緑を抜けるか、体が切れていないか
        from sprite import check_sprite
        lo, hi = fmt.get("ratio", [0.5, 0.85])
        if not lo <= w / h <= hi:
            return False, f"縦長2:3に近くない({w}x{h})", []
        ok, why, warns, cut, info = check_sprite(path, fmt.get("min_h", 1000))
        LAST_INFO.clear()
        LAST_INFO.update(info or {})
        if not ok:
            return False, why, []
        hsh = dhash(im)
        for oid, opath in others:
            try:
                if ham(hsh, dhash(Image.open(opath))) <= 4:
                    return False, f"{oid} とほぼ同じ絵(重複)", []
            except Exception:
                pass
        if cut_to:
            os.makedirs(os.path.dirname(cut_to), exist_ok=True)
            cut.save(cut_to)
        return True, "ok", warns
    if w < 1280 or h < 720:
        return False, f"小さすぎる({w}x{h})。長辺1536px以上で作る", []
    if not 1.3 <= w / h <= 1.95:
        return False, f"横長16:9に近くない({w}x{h})", []
    g = im.convert("L")
    if ImageStat.Stat(g).stddev[0] < 12:
        return False, "ほぼ単色(真っ暗・真っ白)", []
    hsh = dhash(im)
    for oid, opath in others:
        try:
            if ham(hsh, dhash(Image.open(opath))) <= 8:
                return False, f"{oid} とほぼ同じ絵(重複)", []
        except Exception:
            pass
    warns = []
    sharp = ImageStat.Stat(g.resize((960, int(960 * h / w))).filter(ImageFilter.FIND_EDGES)).stddev[0]
    if sharp < 9:
        warns.append(f"全体にぼけ気味(鮮明さ {sharp:.1f})")
    if ImageStat.Stat(g).mean[0] < 45:
        warns.append("かなり暗い")
    return True, "ok", warns


def image_of(ep, shot):
    p = os.path.join(ep, shot["file"])
    if os.path.exists(p):
        return p
    stem = os.path.splitext(p)[0]
    for e in EXTS:
        if os.path.exists(stem + e):
            return stem + e
    return None


def accept(ep, sj, shot, src):
    """届いた画像を自動検品し、合格なら images/ に、不合格なら rejected/ に置く。"""
    others = [(x["id"], image_of(ep, x)) for x in sj["shots"] if x["id"] != shot["id"] and image_of(ep, x)]
    ok, why, warns = auto_check(src, others, sj, cut_path(ep, shot))
    ext = os.path.splitext(src)[1].lower()
    idir = sj.get("images_dir", "images")
    if ok:
        dst = os.path.join(ep, idir, shot["id"] + ext)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        old = image_of(ep, shot)
        if old and os.path.abspath(old) != os.path.abspath(dst):
            os.remove(old)
        if os.path.abspath(src) != os.path.abspath(dst):
            shutil.move(src, dst)
        shot.update(file=f"{idir}/{shot['id']}{ext}", status="auto_ok", note="; ".join(warns))
        if LAST_INFO.get("size"):
            shot["src"] = LAST_INFO["size"]
    else:
        rj = os.path.join(ep, "rejected")
        os.makedirs(rj, exist_ok=True)
        shutil.move(src, os.path.join(rj, f"{shot['id']}_{shot.get('attempts', 0)}{ext}"))
        shot.update(status="rejected", note=why)
    log(ep, kind="check", shot=shot["id"], ok=ok, note=why, warns=warns)
    return ok, why


def gen_codex(ep, sj, shot):
    env = {k: v for k, v in os.environ.items() if k not in ("OPENAI_API_KEY", "OPENAI_BASE_URL")}  # 従量課金に落とさない
    codex = find_codex()
    if not codex:
        return None, "Codex CLI が見つからない(check_env.py で確かめる。場所の指定は環境変数 DASEN_CODEX)", True
    try:
        st = subprocess.run([codex, "login", "status"], env=env, stdin=subprocess.DEVNULL, timeout=60, **RUN)
    except (OSError, subprocess.TimeoutExpired) as e:
        return None, f"Codex を動かせません({type(e).__name__})。`codex --version` が通るか確かめる", True
    if "chatgpt" not in (st.stdout + st.stderr).lower():
        return None, "Codex が ChatGPT でログインしていません(`codex login` を本人が実行)", True
    inc = os.path.join(ep, "incoming")
    os.makedirs(inc, exist_ok=True)
    os.makedirs(os.path.join(ep, "logs"), exist_ok=True)
    target = os.path.join(inc, shot["id"] + ".png")
    prompt = ("$imagegen " + sj["style"] + "\n" + shot["prompt"] +
              "\n" + ((sj.get("format") or {}).get("ask") or "横長16:9で1枚だけ作る。") +
              f"\n生成した最終PNGを {target} に保存し、ほかのファイルは作らないこと。")
    cmd = [codex, "exec", "--skip-git-repo-check", "-s", "workspace-write", "-C", inc, "--json",
           "-o", os.path.join(ep, "logs", f"codex_{shot['id']}.txt")]
    refs = [] if shot["id"] == "ref" or shot.get("no_ref") else sj.get("refs", [])
    for r in shot.get("refs", []) + refs:      # 設定画を参照として付ける(揃い方は未検証)
        rp = r if os.path.isabs(r) else os.path.join(ep, r)
        rp = next((os.path.splitext(rp)[0] + e for e in EXTS if os.path.exists(os.path.splitext(rp)[0] + e)), None)
        if rp:
            cmd += ["-i", rp]
    t0 = time.time()
    try:
        # 「--」は、いくつでも受ける -i の画像の並びをそこで終える区切り。
        # codex.exe(Windows の Codex アプリ同梱)と Linux/Mac の codex には、指示文を引数で渡す(PCの実機で、参照画像と指示文が届くことを確認・12-09)。
        # codex.cmd / .bat(npm で入れた Windows 版)だけは標準入力で渡す(最後の「-」が合図)。cmd.exe が改行や記号で文を切るため。
        # 標準入力の形は、クラウドの 0.175.0 で受け付けまで確認(実機の codex.cmd では未確認)。
        if os.path.splitext(codex)[1].lower() in (".cmd", ".bat"):
            p = subprocess.run(cmd + ["--", "-"], input=prompt, timeout=600, env=env, **RUN)
        else:
            p = subprocess.run(cmd + ["--", prompt], stdin=subprocess.DEVNULL, timeout=600, env=env, **RUN)
        out = (p.stdout or "") + (p.stderr or "")
    except subprocess.TimeoutExpired:
        return None, "時間切れ(10分)", False
    if LIMIT_PAT.search(out) and not os.path.exists(target):
        return None, "利用上限の表示: " + LIMIT_PAT.search(out).group(0), True
    if not os.path.exists(target):   # 指定の場所に置かれなかったら、Codex 自身の保存先から今回の分を拾う
        home = os.environ.get("CODEX_HOME", os.path.expanduser("~/.codex"))
        # Codex 本体の説明では「$CODEX_HOME/generated_images/...」。下のフォルダの段数は書かれていないので、何段でも探す
        cand = [f for e in EXTS for f in glob.glob(os.path.join(home, "generated_images", "**", "*" + e), recursive=True)
                if os.path.getmtime(f) >= t0]
        if cand:
            shutil.copy2(max(cand, key=os.path.getmtime), target)
    return (target, "ok", False) if os.path.exists(target) else (None, f"画像ができなかった(logs/codex_{shot['id']}.txt)", False)


def attempts_limit():
    """1枚の作り直しの上限。既定は3回。--attempts 4 のように上げるのは、依頼者が上限を超えるのを認めたときだけ
    (12-10 に 02b・04c で初めて使った)。上げた値は残さない(その回の命令だけ)"""
    return int(arg("--attempts", str(MAX_ATTEMPTS)))


def pending(sj, only):
    return [x for x in sj["shots"] if (not only or x["id"] in only)
            and x["status"] in ("pending", "rejected") and x.get("attempts", 0) < attempts_limit()]


def cmd_gen(ep):
    sj = load(ep)
    engine = arg("--engine", "codex")
    only = arg("--only").split(",") if arg("--only") else None
    done, stopped = [], None
    for shot in pending(sj, only)[:int(arg("--max", "999"))]:
        shot["attempts"] = shot.get("attempts", 0) + 1
        if engine == "mock":       # 試験用: --from のフォルダから同じ番号の画像を持ってくる
            src = [f for e in EXTS for f in glob.glob(os.path.join(arg("--from", ""), shot["id"] + e))]
            tmp = None
            if src:
                os.makedirs(os.path.join(ep, "incoming"), exist_ok=True)
                tmp = shutil.copy2(src[0], os.path.join(ep, "incoming", os.path.basename(src[0])))
            got, note, stop = tmp, ("ok" if tmp else "試験用の画像がない"), False
            shot["mock"] = True        # 仮の絵のしるし(動画に「仮の絵」と出る。公開に使わない)
        else:
            got, note, stop = gen_codex(ep, sj, shot)
            shot.pop("mock", None)
        log(ep, kind="gen", engine=engine, shot=shot["id"], ok=bool(got), note=note)
        if got:
            ok, why = accept(ep, sj, shot, got)
            if ok:
                done.append(shot["id"])
        else:
            shot["note"] = note
        save(ep, sj)
        if stop:
            stopped = note
            break
    left = [x["id"] for x in sj["shots"] if x["status"] in ("pending", "rejected")]
    gave_up = [x["id"] for x in sj["shots"] if x["status"] in ("pending", "rejected") and x.get("attempts", 0) >= attempts_limit()]
    print(json.dumps(dict(engine=engine, made=done, remaining=left, gave_up=gave_up, stopped=stopped), ensure_ascii=False))


def cmd_ingest(ep):
    sj = load(ep)
    src = arg("--from")
    got = []
    for shot in sj["shots"]:
        for e in EXTS:
            f = os.path.join(src, shot["id"] + e)
            if os.path.exists(f) and shot["status"] != "approved":
                shot["attempts"] = shot.get("attempts", 0) + 1
                os.makedirs(os.path.join(ep, "incoming"), exist_ok=True)
                ok, why = accept(ep, sj, shot, shutil.copy2(f, os.path.join(ep, "incoming", shot["id"] + e)))
                got.append(f"{shot['id']}: {'合格' if ok else '不合格 ' + why}")
                break
    save(ep, sj)
    print("\n".join(got) or "取り込める画像がありませんでした(ファイル名を 04_2.png のようにカット番号にする)")
    cmd_check(ep)


def sheet(ep, sj):
    """目視検品用の一覧。1行=1人、左から 構え→打った瞬間→見せ場。"""
    if sj.get("kind") == "sprite":             # 切り抜いた絵を、市松もようの上に並べる(抜け残りが見える)
        from sprite import contact
        shots = sorted(sj["shots"], key=lambda x: (x["slot"], x["id"]))
        os.makedirs(os.path.join(ep, "check"), exist_ok=True)
        return contact([cut_path(ep, x) if os.path.exists(cut_path(ep, x)) else None for x in shots],
                       os.path.join(ep, "check", "sprites.jpg"), cols=6, cell=(360, 520),
                       labels=[f"{x['id']} {x['status']} {x.get('note', '')[:22]}" for x in shots])
    slots = sorted({x["slot"] for x in sj["shots"]})
    cols = max(sum(1 for x in sj["shots"] if x["slot"] == s) for s in slots)
    tw, th = 640, 360
    img = Image.new("RGB", (cols * tw, len(slots) * (th + 34)), (18, 18, 24))
    d = ImageDraw.Draw(img)
    color = dict(approved=(90, 220, 120), auto_ok=(240, 220, 80), rejected=(240, 90, 90), pending=(150, 150, 160))
    for r, s in enumerate(slots):
        for c, x in enumerate([x for x in sj["shots"] if x["slot"] == s]):
            p = image_of(ep, x)
            ox, oy = c * tw, r * (th + 34)
            if p:
                im = Image.open(p).convert("RGB")
                k = max(tw / im.width, th / im.height)
                im = im.resize((int(im.width * k) + 1, int(im.height * k) + 1), Image.LANCZOS)
                img.paste(im.crop(((im.width - tw) // 2, (im.height - th) // 2, (im.width + tw) // 2, (im.height + th) // 2)), (ox, oy))
            d.rectangle([ox, oy + th, ox + tw, oy + th + 34], fill=(0, 0, 0))
            d.text((ox + 8, oy + th + 8), f"{x['id']}  {x['status']}  {x.get('note', '')[:40]}", fill=color.get(x["status"], (255, 255, 255)))
    os.makedirs(os.path.join(ep, "check"), exist_ok=True)
    out = os.path.join(ep, "check", "sheet.jpg")
    img.save(out, quality=88)
    return out


def cmd_check(ep):
    sj = load(ep)
    for shot in sj["shots"]:
        p = image_of(ep, shot)
        if p and shot["status"] in ("pending", "auto_ok", "rejected"):
            shot["file"] = os.path.relpath(p, ep).replace(os.sep, "/")
            others = [(x["id"], image_of(ep, x)) for x in sj["shots"] if x["id"] != shot["id"] and image_of(ep, x)]
            ok, why, warns = auto_check(p, others, sj, cut_path(ep, shot))
            shot.update(status="auto_ok" if ok else "rejected", note=why if not ok else "; ".join(warns))
            if ok and LAST_INFO.get("size"):
                shot["src"] = LAST_INFO["size"]
        elif p and shot["status"] == "approved" and sj.get("kind") == "sprite" and not os.path.exists(cut_path(ep, shot)):
            auto_check(p, [], sj, cut_path(ep, shot))           # 切り抜きだけ作り直す
        elif not p and shot["status"] in ("auto_ok", "approved"):
            shot.update(status="pending", note="画像が見つからない")
    save(ep, sj)
    print("一覧シート:", sheet(ep, sj))
    cmd_status(ep)


def cmd_mark(ep, status):
    sj = load(ep)
    only = arg("--only").split(",") if arg("--only") else None
    if not only and "--all" not in sys.argv:
        sys.exit("--only 04,04_2 か --all を付ける")
    for shot in sj["shots"]:
        if (only and shot["id"] in only) or (not only and shot["status"] == "auto_ok"):
            if status == "rejected":
                p = image_of(ep, shot)
                if p:      # 消さずに rejected/ へ移す
                    os.makedirs(os.path.join(ep, "rejected"), exist_ok=True)
                    shutil.move(p, os.path.join(ep, "rejected", f"{shot['id']}_{shot.get('attempts', 0)}{os.path.splitext(p)[1]}"))
                if os.path.exists(cut_path(ep, shot)):
                    os.remove(cut_path(ep, shot))
                shot.update(status="rejected", note=arg("--reason", "目視で不合格"))
            elif image_of(ep, shot):
                shot.update(status="approved")
            log(ep, kind=status, shot=shot["id"], note=shot.get("note", ""))
    save(ep, sj)
    cmd_status(ep)


def cmd_status(ep):
    sj = load(ep)
    n = {}
    for x in sj["shots"]:
        n[x["status"]] = n.get(x["status"], 0) + 1
    print(json.dumps(dict(total=len(sj["shots"]), **n,
                          todo=[x["id"] for x in sj["shots"] if x["status"] in ("pending", "rejected")],
                          notes={x["id"]: x["note"] for x in sj["shots"] if x.get("note")}), ensure_ascii=False))


if __name__ == "__main__":
    import utf8io
    utf8io.setup()
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    c, ep = sys.argv[1], os.path.abspath(sys.argv[2])
    {"gen": cmd_gen, "ingest": cmd_ingest, "check": cmd_check, "status": cmd_status,
     "approve": lambda e: cmd_mark(e, "approved"), "reject": lambda e: cmd_mark(e, "rejected")}[c](ep)
