"""What a sound file holds, in numbers (sound cannot be listened to here).
usage: python3 tools/sfx_measure.py work/audio/sfx/*.wav
length, peak and where it sits, how bright it is (centroid), and the level in eight equal parts: a hit falls away, a riser climbs"""
import sys, subprocess, numpy as np
for f in sys.argv[1:]:
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'], capture_output=True).stdout, np.float32)
    if not len(x): print(f, 'EMPTY'); continue
    k = max(1, len(x) // 8); env = ' '.join(f'{20 * np.log10(np.sqrt((x[i * k:(i + 1) * k] ** 2).mean()) + 1e-9):4.0f}' for i in range(8))
    X = np.abs(np.fft.rfft(x)); c = (X * np.fft.rfftfreq(len(x), 1 / 48000)).sum() / (X.sum() + 1e-9)
    print(f"{f.split('/')[-1]:18s} {len(x) / 48000:5.2f}s  peak {np.abs(x).max():.2f} at {np.abs(x).argmax() / 48000:5.2f}s  {c:5.0f} Hz  {env}")
