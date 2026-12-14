"""VOICEVOX ENGINE (ローカルで動かす無料の音声合成) への最小クライアント。

エンジンは http://127.0.0.1:50021 で起動している前提。
使い方は tools/build_audio.py を参照。
"""
from __future__ import annotations

import json
import urllib.parse
import urllib.request

BASE = "http://127.0.0.1:50021"
_opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def _post(path: str, params: dict, body: bytes | None = None, timeout: int = 300) -> bytes:
    url = f"{BASE}{path}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, data=body if body is not None else b"", method="POST")
    if body is not None:
        req.add_header("Content-Type", "application/json")
    with _opener.open(req, timeout=timeout) as r:
        return r.read()


def version() -> str:
    with _opener.open(f"{BASE}/version", timeout=10) as r:
        return json.loads(r.read())


def audio_query(text: str, speaker: int) -> dict:
    return json.loads(_post("/audio_query", {"text": text, "speaker": speaker}))


def synthesis(query: dict, speaker: int) -> bytes:
    return _post("/synthesis", {"speaker": speaker}, json.dumps(query).encode("utf-8"))


def phrase_times(query: dict) -> list[dict]:
    """アクセント句ごとの開始・終了時刻（秒）。吹き出しの強調を声に合わせるために使う。"""
    speed = query.get("speedScale", 1.0) or 1.0
    pause_scale = query.get("pauseLengthScale", 1.0) or 1.0
    t = query.get("prePhonemeLength", 0.1)
    out = []
    for ap in query["accent_phrases"]:
        start = t
        kana = ""
        for m in ap["moras"]:
            t += ((m.get("consonant_length") or 0.0) + (m.get("vowel_length") or 0.0)) / speed
            kana += m["text"]
        end = t
        pm = ap.get("pause_mora")
        if pm:
            base = query.get("pauseLength")
            if base is None:
                base = pm.get("vowel_length") or 0.0
            t += base * pause_scale / speed
        out.append({"kana": kana, "start": round(start, 3), "end": round(end, 3)})
    return out
