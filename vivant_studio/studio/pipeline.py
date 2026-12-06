"""素材登録 → 音声抽出 → 分離 → 文字起こし → シーン検出 → セリフ切り出し.

外部ツール（Demucs / UVR / faster-whisper / PySceneDetect）は
『入っていれば使う・無ければ理由を記録して止まる』方式。すべてローカル実行・無料。
処理結果は data/cache/<sha256>/ にキャッシュし、同じ素材は二度処理しない。
"""
from __future__ import annotations

import importlib.util
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np

from . import ROOT, SR, audio_io, db

CACHE = ROOT / "data" / "cache"


def tool_status() -> dict:
    def mod(name):
        return importlib.util.find_spec(name) is not None
    return {
        "ffmpeg": shutil.which("ffmpeg") is not None,
        "demucs": mod("demucs"),
        "audio_separator(UVRモデル)": mod("audio_separator"),
        "faster_whisper": mod("faster_whisper"),
        "openai_whisper(ローカル)": mod("whisper"),
        "scenedetect": mod("scenedetect"),
    }


def probe_duration(path) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "csv=p=0", str(path)], capture_output=True, text=True).stdout.strip()
    return float(out) if out else 0.0


def cache_dir(con, asset_id: int) -> Path:
    sha = con.execute("SELECT sha256 FROM assets WHERE id=?", (asset_id,)).fetchone()["sha256"]
    d = CACHE / sha[:16]
    d.mkdir(parents=True, exist_ok=True)
    return d


def ingest(con, path, kind, origin, official=False, rights_status="unconfirmed", episode=None):
    meta = {"episode": episode} if episode else {}
    return db.register_asset(con, path, kind, origin=origin, official=official,
                             rights_status=rights_status, duration=probe_duration(path), meta=meta)


def extract_audio(con, asset_id) -> Path:
    src = con.execute("SELECT path FROM assets WHERE id=?", (asset_id,)).fetchone()["path"]
    out = cache_dir(con, asset_id) / "audio_48k.wav"
    if not out.exists():
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-vn", "-ac", "2", "-ar", str(SR),
                        "-c:a", "pcm_s24le", str(out)], check=True)
    return out


# ---------- 音声分離（複数モデルで処理→品質比較→最良を採用） ----------

SEPARATORS = {
    # 名前: (説明, 実行関数名)
    "demucs_htdemucs_ft": "Demucs htdemucs_ft（vocals/no_vocals 2stem）",
    "demucs_htdemucs": "Demucs htdemucs（高速）",
    "uvr_mdx_kim_vocal2": "UVR MDX-Net Kim_Vocal_2（audio-separator経由）",
}


def _run_demucs(wav: Path, outdir: Path, model: str) -> Path:
    subprocess.run(["python", "-m", "demucs", "-n", model, "--two-stems", "vocals",
                    "-o", str(outdir), str(wav)], check=True)
    return next(outdir.rglob("vocals.wav"))


def _run_uvr(wav: Path, outdir: Path) -> Path:
    from audio_separator.separator import Separator  # type: ignore
    sep = Separator(output_dir=str(outdir))
    sep.load_model("Kim_Vocal_2.onnx")
    files = sep.separate(str(wav))
    voc = [f for f in files if "Vocals" in f]
    return outdir / voc[0]


def separation_score(vocals: np.ndarray, mixture: np.ndarray) -> dict:
    """参照無しの簡易品質指標.

    - bgm_residue: 無声区間（セリフの合間）に残るエネルギー比。低いほど元BGMが残っていない。
    - artifact: 高域の『シュワシュワ』（スペクトル平坦度の変動）。低いほど自然。
    """
    v = vocals.mean(axis=1)
    frame = SR // 50
    n = len(v) // frame
    e = np.sqrt(np.mean(v[: n * frame].reshape(n, frame) ** 2, axis=1) + 1e-12)
    thr = np.percentile(e, 70)
    quiet = e[e < thr * 0.25]
    residue = float(np.mean(quiet) / (np.mean(e[e >= thr]) + 1e-9)) if quiet.size else 0.0
    spec = np.abs(np.fft.rfft(v[: n * frame].reshape(n, frame) * np.hanning(frame), axis=1)) + 1e-9
    flat = np.exp(np.mean(np.log(spec), axis=1)) / np.mean(spec, axis=1)
    artifact = float(np.std(flat))
    score = max(0.0, 1.0 - residue * 2 - artifact * 1.5)
    return {"bgm_residue": round(residue, 4), "artifact": round(artifact, 4), "score": round(score, 4)}


def separate(con, asset_id, models=("demucs_htdemucs_ft", "uvr_mdx_kim_vocal2")) -> dict:
    wav = extract_audio(con, asset_id)
    cdir = cache_dir(con, asset_id)
    mix = audio_io.load(wav)
    results = {}
    st = tool_status()
    for m in models:
        out = cdir / f"sep_{m}"
        try:
            cached = out / "vocals_final.wav"
            if not cached.exists():
                out.mkdir(exist_ok=True)
                if m.startswith("demucs"):
                    if not st["demucs"]:
                        raise RuntimeError("demucs 未導入（pip install demucs）")
                    voc = _run_demucs(wav, out, m.removeprefix("demucs_"))
                else:
                    if not st["audio_separator(UVRモデル)"]:
                        raise RuntimeError("audio-separator 未導入（pip install audio-separator）")
                    voc = _run_uvr(wav, out)
                shutil.copy(voc, cached)
            results[m] = {"path": str(cached), **separation_score(audio_io.load(cached), mix)}
        except Exception as e:  # 失敗は記録して次のモデルへ（自動フォールバック）
            db.log_error(con, "separate", f"{asset_id}:{m}", e, auto_fix="次のモデルで継続")
            results[m] = {"error": str(e)}
    ok = {k: v for k, v in results.items() if "score" in v}
    best = max(ok, key=lambda k: ok[k]["score"]) if ok else None
    report = {"asset_id": asset_id, "results": results, "best": best}
    (cdir / "separation_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2))
    return report


# ---------- 文字起こし ----------

def transcribe(con, asset_id, audio_path: Path | None = None, model_size="large-v3", episode=None):
    """faster-whisper（無ければローカルwhisper）で単語タイムスタンプ付き文字起こし.

    結果は lines テーブルへ。話者は『未確認』で登録し、人手 or 話者分離で後から確定する。
    """
    cdir = cache_dir(con, asset_id)
    cached = cdir / f"transcript_{model_size}.json"
    audio_path = audio_path or extract_audio(con, asset_id)
    if not cached.exists():
        st = tool_status()
        segs = []
        if st["faster_whisper"]:
            from faster_whisper import WhisperModel  # type: ignore
            model = WhisperModel(model_size, device="auto", compute_type="auto")
            it, _ = model.transcribe(str(audio_path), language="ja", word_timestamps=True,
                                     vad_filter=True, condition_on_previous_text=False)
            segs = [{"start": s.start, "end": s.end, "text": s.text.strip()} for s in it]
        elif st["openai_whisper(ローカル)"]:
            import whisper  # type: ignore
            r = whisper.load_model(model_size).transcribe(str(audio_path), language="ja", word_timestamps=True)
            segs = [{"start": s["start"], "end": s["end"], "text": s["text"].strip()} for s in r["segments"]]
        else:
            raise RuntimeError("Whisper 未導入（pip install faster-whisper）")
        cached.write_text(json.dumps(segs, ensure_ascii=False, indent=1))
    segs = json.loads(cached.read_text())
    already = con.execute("SELECT COUNT(*) c FROM lines WHERE asset_id=?", (asset_id,)).fetchone()["c"]
    if not already:
        for s in segs:
            con.execute("INSERT INTO lines(asset_id,episode,start,end,text) VALUES(?,?,?,?,?)",
                        (asset_id, episode, s["start"], s["end"], s["text"]))
        con.commit()
    return len(segs)


def cut_line(con, line_id, source_audio: Path, pad_pre=0.08, pad_post=0.25) -> Path:
    """セリフ単体ファイルを切り出す（息継ぎ・語尾の余韻が切れないよう前後にパディング）."""
    r = con.execute("SELECT * FROM lines WHERE id=?", (line_id,)).fetchone()
    out = ROOT / "assets" / "dialogue" / f"line_{line_id:06d}.wav"
    st = max(0.0, r["start"] - pad_pre)
    dur = (r["end"] + pad_post) - st
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{st:.3f}", "-t", f"{dur:.3f}",
                    "-i", str(source_audio), "-af", "afade=t=in:d=0.02,areverse,afade=t=in:d=0.06,areverse",
                    "-ar", str(SR), "-ac", "2", str(out)], check=True)
    con.execute("UPDATE lines SET clip_path=? WHERE id=?", (str(out), line_id))
    con.commit()
    return out


# ---------- シーン検出 ----------

def detect_scenes(con, asset_id, threshold=27.0):
    cdir = cache_dir(con, asset_id)
    cached = cdir / "scenes.json"
    if cached.exists():
        return json.loads(cached.read_text())
    if not tool_status()["scenedetect"]:
        raise RuntimeError("PySceneDetect 未導入（pip install scenedetect[opencv]）")
    from scenedetect import ContentDetector, detect  # type: ignore
    src = con.execute("SELECT path FROM assets WHERE id=?", (asset_id,)).fetchone()["path"]
    scenes = [(a.get_seconds(), b.get_seconds()) for a, b in detect(src, ContentDetector(threshold=threshold))]
    cached.write_text(json.dumps(scenes))
    return scenes


# ---------- BGMの盛り上がり分析 ----------

def analyze_bgm(path, hop=0.5) -> dict:
    """音量エンベロープから盛り上がり（急上昇点）と最大音量位置を推定."""
    a = audio_io.load(path).mean(axis=1)
    h = int(hop * SR)
    n = len(a) // h
    e = 20 * np.log10(np.sqrt(np.mean(a[: n * h].reshape(n, h) ** 2, axis=1)) + 1e-6)
    sm = np.convolve(e, np.ones(4) / 4, mode="same")
    rise = np.diff(sm, prepend=sm[0])
    peaks = [round(i * hop, 1) for i in np.argsort(rise)[-5:][::-1] if rise[i] > 3]
    return {"duration": round(n * hop, 1), "loudest_at": round(float(np.argmax(sm)) * hop, 1),
            "swells": sorted(peaks), "dynamic_range_db": round(float(sm.max() - np.percentile(sm, 10)), 1)}
