"""自動検品（制作担当とは独立したチェック）.

判定は3段階
- preview_ok : 社内プレビューとして見てよいか
- final_ok   : 完成品の品質基準を満たすか（仮素材ゼロ・重大指摘ゼロ）
- publish_ok : 公開可能か（final_ok かつ 全素材の権利が cleared）
目視が必要な項目（口の動き・顔の変化・指の破綻 等）はチェックリストとして出力し、
人間の検品担当が埋めるまで final_ok にはしない。
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image

from . import ROOT, SR, audio_io

BANNED_TEXT = ["カリーナ"]  # 薫編で表示しない文字（要望により）

MANUAL_CHECKS = [
    "セリフと人物が一致しているか（話者は本編で照合済みか）",
    "セリフと口の動きが一致しているか（口元が映るカットのみ）",
    "セリフが途中で切れていないか（聴感）",
    "人物の顔・髪型・服装がカット間で変化していないか",
    "指や手足に不自然な部分がないか",
    "背景が突然変化していないか",
    "壁や牢屋を突き破るなど物理的に不自然な描写がないか",
    "原作との矛盾・セリフの前後関係の歪曲がないか",
    "事実と考察が混同されていないか（考察は考察と分かる表現か）",
    "最後まで見たくなる構成か／リピートしたくなる余韻があるか",
]


def dhash(path: Path, size: int = 8) -> int:
    im = Image.open(path).convert("L").resize((size + 1, size), Image.LANCZOS)
    a = np.asarray(im, np.int16)
    bits = (a[:, 1:] > a[:, :-1]).flatten()
    return int("".join("1" if b else "0" for b in bits), 2)


def _ham(a: int, b: int) -> int:
    return bin(a ^ b).count("1")


def _p(rel):
    if not rel:
        return None
    q = Path(rel)
    return q if q.is_absolute() else ROOT / q


def check(tl: dict, audio_result: dict | None, video_result: dict | None, rights: dict) -> dict:
    crit, warn, info = [], [], []
    meta = tl["meta"]
    W, H, dur = meta["width"], meta["height"], meta["duration"]
    shots = sorted(tl["shots"], key=lambda s: s["start"])

    # ---- 映像構成 ----
    t = 0.0
    for s in shots:
        if s["start"] - t > 1e-3:
            crit.append(f"映像の空白: {t:.2f}〜{s['start']:.2f}秒")
        t = max(t, s["end"])
    if dur - t > 1e-3:
        crit.append(f"映像の空白: {t:.2f}〜{dur:.2f}秒")

    seen_img, hashes = {}, {}
    ref_hashes = []
    rh = ROOT / "data" / "reference_hashes.json"
    if rh.exists():
        ref_hashes = json.loads(rh.read_text())
    for s in shots:
        img = s.get("image")
        if s.get("card") is not None or not img:  # 文字だけのカットは画像チェック対象外
            continue
        if img in seen_img and not s.get("allow_reuse"):
            crit.append(f"同じ画像の再使用: {s['id']} と {seen_img[img]}（{img}）")
        seen_img.setdefault(img, s["id"])
        p = _p(img)
        if p and p.exists():
            h = dhash(p)
            for sid, oh in hashes.items():
                if _ham(h, oh) <= 6:
                    warn.append(f"ほぼ同じ絵の可能性: {s['id']} と {sid}（dHash距離 {_ham(h, oh)}）")
            hashes[s["id"]] = h
            for rhh in ref_hashes:
                if _ham(h, int(rhh["hash"])) <= 8:
                    crit.append(f"参考動画の素材と酷似: {s['id']} ≒ {rhh.get('note', '')}")
            iw, ih = Image.open(p).size
            keep = min((iw / ih) / (W / H), (W / H) / (iw / ih))
            if keep < 0.8:
                warn.append(f"{s['id']}: 画像の縦横比が出力と大きく異なり {100 - keep * 100:.0f}% がトリミングされます"
                            f"（{iw}x{ih}）→ 16:9で再生成推奨")
            if iw < W * 0.9:
                warn.append(f"{s['id']}: 解像度不足 {iw}px（拡大でボケる）")

    for tx in tl.get("texts", []):
        for b in BANNED_TEXT:
            if b in tx["text"]:
                crit.append(f"表示禁止の文字『{b}』: {tx['text']}")

    # ---- 曲の拍とカット替えのずれ（meta.bpm がある場合） ----
    bpm = meta.get("bpm")
    beats = None
    if meta.get("beats_file"):  # 実際の曲のビート位置（テンポの揺れも含む）で判定
        bf = Path(meta["beats_file"])
        for cand in (bf, ROOT / bf, ROOT / "episodes" / tl.get("_episode", "") / bf):
            if cand.exists():
                bt = json.loads(cand.read_text())["beats"]
                beats = sorted(bt + [(a + b) / 2 for a, b in zip(bt, bt[1:])])
                break
    if bpm:
        beat = 60.0 / bpm
        off = meta.get("beat_offset", 0.0)
        grid = beat / meta.get("beat_division", 2)  # 既定は半拍まで許容
        off_beat = []
        for s in shots[1:]:
            if beats:
                err = min(abs(s["start"] - b) for b in beats)
            else:
                d = (s["start"] - off) / grid
                err = abs(d - round(d)) * grid
            if err > 0.06:
                off_beat.append(f"{s['id']}({s['start']:.2f}s, {err * 1000:.0f}ms)")
        if off_beat:
            warn.append(f"拍から外れたカット替え {len(off_beat)}件（{bpm}BPM・半拍基準）: " + ", ".join(off_beat[:8]))
        else:
            info.append(f"カット替えはすべて {bpm}BPM の半拍に一致")
    for tx in tl.get("texts", []):
        if tx.get("style") == "chapter" and tx["end"] - tx["start"] < 1.0:
            warn.append(f"章題『{tx['text']}』の表示が {tx['end'] - tx['start']:.1f}秒（1秒未満は読めない）")

    # ---- セリフ・BGM 構成 ----
    used = {}
    for d in tl["audio"].get("dialogue", []):
        key = d.get("line_id") or d.get("file")
        if key and key in used:
            crit.append(f"同じセリフの重複使用: {d['id']} と {used[key]}")
        if key:
            used[key] = d["id"]
        if not d.get("verified_text") and d.get("file"):
            warn.append(f"{d['id']}: セリフ文言が本編と照合されていません（text_verified 未設定）")
        if d.get("speaker") in (None, "", "未確認"):
            crit.append(f"{d['id']}: 話者未確認のセリフは使用不可")

    # ---- 音声 ----
    if audio_result:
        L = audio_result["loudness"]
        tgt = tl.get("mix", {}).get("target_lufs", -14.0)
        if abs(L["I_LUFS"] - tgt) > 1.0:
            warn.append(f"統合ラウドネス {L['I_LUFS']} LUFS（目標 {tgt}）")
        if L["true_peak_dBFS"] > -0.9:
            crit.append(f"真のピーク超過 {L['true_peak_dBFS']} dBFS（音割れリスク）")
        info.append(f"ラウドネス: {L}")
        st = {k: audio_io.load(v) for k, v in audio_result["stems"].items()}
        raw = sum(st.values())
        clip_n = int(np.sum(np.abs(raw) > 0.999))
        if clip_n:
            warn.append(f"合成前ミックスに {clip_n} サンプルのクリップ（最終段で抑制済みだが要確認）")
        for s, e in audio_result["speech_spans"]:
            a, b = int(s * SR), int(e * SR)
            dlg = audio_io.rms_db(st["dialogue"][a:b] + st["narration"][a:b])
            bgm = audio_io.rms_db(st["bgm"][a:b])
            if dlg > -60 and dlg - bgm < 10:
                crit.append(f"{s:.1f}〜{e:.1f}秒: セリフに対しBGMが大きい（差 {dlg - bgm:.1f}dB < 10dB）")
            if dlg > -60:
                head = audio_io.rms_db(st["dialogue"][a:a + SR // 100])
                if head > dlg + 3:
                    warn.append(f"{s:.1f}秒: セリフ頭が急に始まる（切れている可能性）")
        # 急激な音量変化（短期ラウドネス3秒窓で判定。心音など意図した短い打音は除外。無音演出の前後も除外）
        mono = audio_io.load(audio_result["mix"]).mean(axis=1)
        hop = int(0.5 * SR)
        n = len(mono) // hop
        blk = np.mean(mono[: n * hop].reshape(n, hop) ** 2, axis=1)
        st3 = 10 * np.log10(np.convolve(blk, np.ones(6) / 6, mode="full")[:n] + 1e-12)
        sil = tl.get("silences", [])
        for i in range(6, n):
            ti = i * 0.5
            if any(x["start"] - 1.0 <= ti <= x["end"] + 3.0 for x in sil):
                continue
            jump = st3[i] - st3[i - 3]
            if jump > 12 and st3[i] > -40:
                warn.append(f"{ti:.1f}秒: 短期ラウドネスが1.5秒で +{jump:.0f}dB（意図した演出か確認）")
        for nt in audio_result.get("notes", []):
            warn.append("仮素材: " + nt)

    if video_result and video_result.get("placeholders"):
        warn.append(f"仮絵のカット: {', '.join(video_result['placeholders'])}")

    # ---- 権利 ----
    rights_issues = []
    for item in rights.get("items", []):
        if item.get("status") != "cleared":
            rights_issues.append(f"{item['name']}: {item.get('status')}（{item.get('note', '')}）")

    has_placeholder = bool((audio_result or {}).get("notes")) or bool((video_result or {}).get("placeholders"))
    manual_done = all(v is True for v in tl.get("manual_qc", {}).values()) and \
        len(tl.get("manual_qc", {})) >= len(MANUAL_CHECKS)
    verdict = {
        "preview_ok": not [c for c in crit if "空白" in c or "音割れ" in c],
        "final_ok": not crit and not has_placeholder and manual_done,
        "publish_ok": False,
    }
    verdict["publish_ok"] = verdict["final_ok"] and not rights_issues
    return {"verdict": verdict, "critical": crit, "warnings": warn, "info": info,
            "rights_blockers": rights_issues, "manual_checklist": MANUAL_CHECKS}


def to_markdown(rep: dict, title: str) -> str:
    v = rep["verdict"]
    mark = lambda b: "✅" if b else "❌"  # noqa: E731
    lines = [f"# 品質検品結果：{title}", "",
             f"- プレビュー可: {mark(v['preview_ok'])}",
             f"- 完成品基準: {mark(v['final_ok'])}",
             f"- 公開可: {mark(v['publish_ok'])}（権利確認完了まで YouTube 自動投稿は禁止）", "",
             "## 重大（修正必須）"] + [f"- {c}" for c in rep["critical"] or ["なし"]] + \
            ["", "## 警告"] + [f"- {w}" for w in rep["warnings"] or ["なし"]] + \
            ["", "## 権利ブロッカー"] + [f"- {r}" for r in rep["rights_blockers"] or ["なし"]] + \
            ["", "## 目視検品チェックリスト（検品担当が timeline.json の manual_qc に記入）"] + \
            [f"- [ ] {m}" for m in rep["manual_checklist"]] + ["", "## 測定値"] + [f"- {i}" for i in rep["info"]]
    return "\n".join(lines) + "\n"
