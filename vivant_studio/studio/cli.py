"""VIVANT Studio コマンドライン.

  python -m studio.cli status                       導入済みツールとDB件数
  python -m studio.cli seed                         人物・BGMカタログをDBへ投入
  python -m studio.cli ingest FILE --kind source_video --origin "購入元" --episode 3
  python -m studio.cli separate ASSET_ID            複数モデルで分離→品質比較→最良採用
  python -m studio.cli transcribe ASSET_ID --episode 3
  python -m studio.cli search --speaker 柚木 --keyword 医者
  python -m studio.cli analyze-bgm FILE             盛り上がり位置の推定
  python -m studio.cli render episodes/kaoru        音響→映像→検品を一括（--final で仮素材禁止 / --draft で半解像度）
  python -m studio.cli images episodes/kaoru --render 画像を自動生成（ChatGPTログインのCodex・追加課金なし）→動画化
  python -m studio.cli tier-video                   VIVANTキャラカード格付け（本編5〜10分＋ショート3本）→検品→投稿メモ
  python -m studio.cli ref-hash 参考動画.mp4         参考動画のフレームを登録（同一素材の使用をQCで検出）
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
import time
from pathlib import Path

from . import ROOT, db, mixer, pipeline, qc, tiervideo, video


def cmd_status(_):
    con = db.connect()
    print(json.dumps(pipeline.tool_status(), ensure_ascii=False, indent=1))
    for t in ("assets", "lines", "characters", "bgm_tracks", "usage_history", "error_log"):
        print(f"{t}: {con.execute(f'SELECT COUNT(*) c FROM {t}').fetchone()['c']}")


def cmd_seed(_):
    con = db.connect()
    db.seed_from_json(con, ROOT / "data" / "catalog.json")
    cmd_status(_)


def cmd_ingest(a):
    con = db.connect()
    aid = pipeline.ingest(con, a.file, a.kind, a.origin, a.official, episode=a.episode)
    print(f"asset_id={aid}")


def cmd_separate(a):
    print(json.dumps(pipeline.separate(db.connect(), a.asset_id), ensure_ascii=False, indent=1))


def cmd_transcribe(a):
    con = db.connect()
    rep = json.loads((pipeline.cache_dir(con, a.asset_id) / "separation_report.json").read_text()) \
        if (pipeline.cache_dir(con, a.asset_id) / "separation_report.json").exists() else {}
    best = rep.get("best")
    src = Path(rep["results"][best]["path"]) if best else None  # 分離済み音声を優先
    print(pipeline.transcribe(con, a.asset_id, src, a.model, a.episode), "segments")


def cmd_search(a):
    for r in db.search_lines(db.connect(), a.keyword, a.speaker, a.episode, a.min_importance):
        print(f"[{r['id']}] 第{r['episode']}話 {r['start']:.1f}-{r['end']:.1f} {r['speaker']}: "
              f"{r['text_verified'] or r['text']}  (重要度{r['importance']} 品質{r['quality']})")


def cmd_analyze(a):
    print(json.dumps(pipeline.analyze_bgm(a.file), ensure_ascii=False))


def cmd_render(a):
    ep = (ROOT / a.episode) if not Path(a.episode).is_absolute() else Path(a.episode)
    tl = json.loads((ep / "timeline.json").read_text(encoding="utf-8"))
    rights = json.loads((ep / "rights.json").read_text(encoding="utf-8")) if (ep / "rights.json").exists() else {}
    preview = not a.final
    if a.draft:  # 構成確認用の半解像度（約4倍速）
        tl["meta"]["width"] //= 2
        tl["meta"]["height"] //= 2
    stamp = time.strftime("%Y%m%d_%H%M%S")
    out = ROOT / "out" / ep.name / stamp
    out.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    ar = mixer.render_audio(tl, out / "audio", preview=preview)
    print(f"音響完了 {time.time() - t0:.0f}s  {ar['loudness']}")
    vr = video.render_video(tl, out / ("preview.mp4" if preview else "final.mp4"), Path(ar["mix"]), preview)
    print(f"映像完了 {time.time() - t0:.0f}s")
    rep = qc.check(tl, ar, vr, rights)
    (out / "qc_report.json").write_text(json.dumps(rep, ensure_ascii=False, indent=1))
    (out / "qc_report.md").write_text(qc.to_markdown(rep, tl["meta"]["title"]))
    shutil.copy(ep / "timeline.json", out / "timeline.json")
    con = db.connect()
    if not preview:
        for d in tl["audio"].get("dialogue", []):
            con.execute("INSERT INTO usage_history(project,item_type,item_ref) VALUES(?,?,?)",
                        (tl["meta"]["title"], "line", str(d.get("line_id") or d.get("file"))))
        con.commit()
    print(json.dumps(rep["verdict"], ensure_ascii=False), "→", out)
    return 0 if rep["verdict"]["preview_ok"] else 1


def cmd_images(a):
    from . import imagegen
    ep = ROOT / a.episode
    rep = imagegen.generate_all(ep, set(a.only.split(",")) if a.only else None, a.wait_on_limit)
    print(json.dumps(rep, ensure_ascii=False, indent=1))
    if rep.get("stopped"):
        return 2
    if a.render and not rep["failed"]:
        a.final = False
        a.draft = False
        return cmd_render(a)


def cmd_tier(a):
    tv = tiervideo
    d = tv.load()
    long_tl, shorts = tv.build_long(d), tv.build_shorts(d)
    jobs = ([("long", long_tl)] if a.only in ("all", "long") else []) + \
           ([(s["name"], s) for s in shorts] if a.only in ("all", "shorts") else [])
    layout = {name: tv.layout_check(tl, name) for name, tl in jobs}
    results = {}
    for name, tl in jobs:
        t0 = time.time()
        results[name] = tv.render(tl, name, workers=a.workers)
        print(f"{name}: {results[name]['file']}  {time.time() - t0:.0f}s  {results[name]['loudness']}")
    rep = tv.qc(d, long_tl, shorts, results, layout)
    md = ["# 検品レポート（キャラカード格付け）", ""] + \
         [f"- {'OK' if i['ok'] else 'NG'}：{i['check']}" + (f"（{i['detail']}）" if i['detail'] else "") for i in rep["items"]] + \
         ["", "## 注意"] + [f"- {n}" for n in rep["notes"]] + \
         ["", "## 手で確認すること", "- カードの絵はシルエット（自作）。肖像画に差し替えるなら assets/cards/<id>.png に置いて再出力",
          "- BGMは仮BGM（自作）。公式サウンドトラックを使うなら権利確認のあと差し替え",
          "- YouTubeへの投稿は手動。自動投稿はしない"]
    (tv.OUT / "qc_report.md").write_text("\n".join(md) + "\n")
    (tv.OUT / "youtube_meta.md").write_text(tv.meta(d, long_tl, shorts))
    print(json.dumps(rep, ensure_ascii=False, indent=1))


def cmd_battle(a):
    import subprocess

    from . import battle as B
    tv = tiervideo
    d, _ = B._cards()
    long_tl, short = B.build(), B.build_short()
    jobs = ([("battle_long", long_tl)] if a.only in ("all", "long") else []) + \
           ([(short["name"], short)] if a.only in ("all", "shorts") else [])
    layout = {name: tv.layout_check(tl, name) for name, tl in jobs}
    od = tv.stills(B.build_thumb(), "battle_thumb", [2.5])
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(next(od.glob("*.png"))), "-vf", "scale=1280:720",
                    "-q:v", "3", str(tv.OUT / "battle_thumbnail.jpg")], check=True)
    results = {}
    for name, tl in jobs:
        t0 = time.time()
        results[name] = tv.render(tl, name, workers=a.workers)
        print(f"{name}: {results[name]['file']}  {time.time() - t0:.0f}s  {results[name]['loudness']}")
    rep = B.qc(d, long_tl, short, results, layout)
    md = ["# 検品レポート（組織対抗カードバトル：シンシー vs テント）", ""] + \
         [f"- {'OK' if i['ok'] else 'NG'}：{i['check']}" + (f"（{i['detail']}）" if i['detail'] else "") for i in rep["items"]] + \
         ["", "## 手で確認すること", "- 試合・特殊能力・能力値は創作。所属・立場は data/vivant_cards.json の出典で確認済みのものだけ",
          "- カードの絵はシルエット（自作）。BGM・効果音も自作の仮のもの",
          "- YouTubeへの投稿は手動。自動投稿はしない"]
    (tv.OUT / "battle_qc_report.md").write_text("\n".join(md) + "\n")
    (tv.OUT / "battle_youtube_meta.md").write_text(B.meta(long_tl, short))
    print(json.dumps(rep, ensure_ascii=False, indent=1))


def cmd_grid(a):
    from . import tiergrid as G
    tv = tiervideo
    d = tv.load()
    tl = G.build()
    layout = tv.layout_check(tl, tl["name"])
    res = tv.render(tl, tl["name"], workers=a.workers)
    rep = G.qc(d, tl, res, layout)
    md = ["# 検品レポート（Tier表に当てはめるショート）", ""] + \
         [f"- {'OK' if i['ok'] else 'NG'}：{i['check']}" + (f"（{i['detail']}）" if i['detail'] else "") for i in rep["items"]] + \
         ["", "## 手で確認すること", "- カードの絵はシルエット（自作）。ChatGPTで作った絵を assets/cards/<id>.png に置けば差し替わる",
          "- YouTubeへの投稿は手動。自動投稿はしない"]
    (tv.OUT / "short4_grid_qc.md").write_text("\n".join(md) + "\n")
    print(json.dumps(rep, ensure_ascii=False, indent=1))


def cmd_refhash(a):
    """参考動画を1秒1枚でハッシュ化し、同一素材の使用をQCで自動検出できるようにする."""
    import subprocess
    import tempfile
    out = ROOT / "data" / "reference_hashes.json"
    data = json.loads(out.read_text()) if out.exists() else []
    with tempfile.TemporaryDirectory() as td:
        subprocess.run(["ffmpeg", "-v", "error", "-i", a.video, "-vf", "fps=1", f"{td}/%05d.png"], check=True)
        for f in sorted(Path(td).glob("*.png")):
            data.append({"hash": str(qc.dhash(f)), "note": f"{Path(a.video).name} {int(f.stem) - 1}s"})
    out.write_text(json.dumps(data, ensure_ascii=False))
    print(f"{len(data)} hashes → {out}")


def main(argv=None):
    p = argparse.ArgumentParser(prog="studio")
    sp = p.add_subparsers(dest="cmd", required=True)
    sp.add_parser("status").set_defaults(f=cmd_status)
    sp.add_parser("seed").set_defaults(f=cmd_seed)
    s = sp.add_parser("ingest"); s.add_argument("file"); s.add_argument("--kind", required=True)
    s.add_argument("--origin", required=True); s.add_argument("--official", action="store_true")
    s.add_argument("--episode", type=int); s.set_defaults(f=cmd_ingest)
    s = sp.add_parser("separate"); s.add_argument("asset_id", type=int); s.set_defaults(f=cmd_separate)
    s = sp.add_parser("transcribe"); s.add_argument("asset_id", type=int); s.add_argument("--episode", type=int)
    s.add_argument("--model", default="large-v3"); s.set_defaults(f=cmd_transcribe)
    s = sp.add_parser("search"); s.add_argument("--keyword"); s.add_argument("--speaker")
    s.add_argument("--episode", type=int); s.add_argument("--min-importance", type=int, default=0)
    s.set_defaults(f=cmd_search)
    s = sp.add_parser("analyze-bgm"); s.add_argument("file"); s.set_defaults(f=cmd_analyze)
    s = sp.add_parser("render"); s.add_argument("episode"); s.add_argument("--final", action="store_true")
    s.add_argument("--draft", action="store_true", help="半解像度で高速プレビュー")
    s.set_defaults(f=cmd_render)
    s = sp.add_parser("images", help="ChatGPTログインのCodexで全カット画像を生成→検品→取り込み")
    s.add_argument("episode"); s.add_argument("--only"); s.add_argument("--render", action="store_true")
    s.add_argument("--wait-on-limit", action="store_true", help="利用上限なら解除後に自動で再開（最大3回）")
    s.set_defaults(f=cmd_images)
    s = sp.add_parser("tier-video", help="キャラカード格付け動画（本編＋ショート）")
    s.add_argument("--only", choices=["all", "long", "shorts"], default="all")
    s.add_argument("--workers", type=int, default=4); s.set_defaults(f=cmd_tier)
    s = sp.add_parser("battle-video", help="組織対抗カードバトル（シンシー vs テント）本編＋ショート")
    s.add_argument("--only", choices=["all", "long", "shorts"], default="all"); s.add_argument("--workers", type=int, default=4)
    s.set_defaults(f=cmd_battle)
    s = sp.add_parser("grid-video", help="Tier表に1枚ずつ当てはめていく縦型ショート")
    s.add_argument("--workers", type=int, default=4); s.set_defaults(f=cmd_grid)
    s = sp.add_parser("ref-hash"); s.add_argument("video"); s.set_defaults(f=cmd_refhash)
    a = p.parse_args(argv)
    sys.exit(a.f(a) or 0)


if __name__ == "__main__":
    main()
