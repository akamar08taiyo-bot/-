"""FFmpeg を使った音声の読み書き（numpy float32, shape=(n, 2)）."""
from __future__ import annotations

import subprocess
from pathlib import Path

import numpy as np

from . import SR


def load(path: str | Path, sr: int = SR) -> np.ndarray:
    cmd = ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "2", "-ar", str(sr), "-"]
    raw = subprocess.run(cmd, check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()


def save(path: str | Path, audio: np.ndarray, sr: int = SR) -> None:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    a = np.ascontiguousarray(audio.astype(np.float32))
    if a.ndim == 1:
        a = np.stack([a, a], axis=1)
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", "2", "-ar", str(sr), "-i", "-",
           "-c:a", "pcm_s24le", str(path)]
    subprocess.run(cmd, input=a.tobytes(), check=True)


def db_to_lin(db: float) -> float:
    return float(10 ** (db / 20))


def rms_db(x: np.ndarray) -> float:
    if x.size == 0:
        return -120.0
    r = float(np.sqrt(np.mean(np.square(x, dtype=np.float64))))
    return 20 * np.log10(max(r, 1e-6))
