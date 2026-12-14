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
        out.append({"kana": kana, "start": round(start, 3), "end": round(end, 3), "accent": ap.get("accent", 0)})
    return out


def render(
    text: str,
    speaker: int,
    *,
    kana: str | None = None,
    speed: float = 1.0,
    pitch: float = 0.0,
    intonation: float = 1.0,
    pause: float | None = None,
    stretch: float | None = None,
    end: float | None = None,
    emph: list | None = None,
    lens: list | None = None,
    pre: float = 0.05,
    post: float = 0.07,
    sr: int = 48000,
) -> tuple[bytes, list[dict], float]:
    """演技の指示つきで1文を合成する。戻り値は (WAVのバイト列, 文節ごとの時刻, 最初の母音が鳴る時刻)。

    speed      … 話す速さ（1.0 がその声のふつう）
    pitch      … 声の高さ（-0.15〜0.15）
    intonation … 抑揚の大きさ（1.0 がふつう。大きいほど上げ下げが大きい）
    pause      … 読点の間（できあがりの秒数）
    stretch    … 最後の音をのばす倍率（「やるよー」の「ー」）
    end        … 文末の高さを上げ下げする量（+で上げる、-で下げる）
    emph       … [[文節の番号, 高さを足す量], …] 強く言いたい文節を持ち上げる
    lens       … [[文節の番号, 拍の番号, のばす倍率], …]
    """
    q = audio_query(text, speaker)
    if kana:
        q["accent_phrases"] = json.loads(_post("/accent_phrases", {"text": kana, "speaker": speaker, "is_kana": "true"}))
    aps = q["accent_phrases"]
    for i, d in emph or []:
        for m in aps[i]["moras"]:
            if m["pitch"] > 0:
                m["pitch"] += d
    for i, j, f in lens or []:
        aps[i]["moras"][j]["vowel_length"] *= f
    if aps and stretch:
        aps[-1]["moras"][-1]["vowel_length"] *= stretch
    if aps and end:
        voiced = [m for m in aps[-1]["moras"] if m["pitch"] > 0]
        if voiced:
            voiced[-1]["pitch"] += end
            if len(voiced) > 1:
                voiced[-2]["pitch"] += end * 0.4
    q.update(
        speedScale=round(speed, 3),
        pitchScale=pitch,
        intonationScale=intonation,
        volumeScale=1.0,
        prePhonemeLength=pre,
        postPhonemeLength=post,
        outputSamplingRate=sr,
        outputStereo=False,
    )
    if pause is not None:
        q.update(pauseLength=pause * q["speedScale"], pauseLengthScale=1.0)
    raw = synthesis(q, speaker)
    first = aps[0]["moras"][0] if aps else None
    onset = (pre + (first.get("consonant_length") or 0.0)) / q["speedScale"] if first else 0.0
    return raw, phrase_times(q), onset
