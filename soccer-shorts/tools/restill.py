#!/usr/bin/env python3
"""A small, coarse version of a video gets back the detail of a few full-size still frames OF THE SAME VIDEO.

  python3 -I tools/restill.py small.webm out.mp4 --from 0 --to 1.4 --still 0=s0.jpg --still 1=s1.jpg [--fps 30]

When it helps: the full-size file cannot be fetched, but the page offers single frames of any second in full size (Wikimedia Commons does:
  .../commons/thumb/<1>/<2>/<name>.webm/1920px-seek%3D12-<name>.webm.jpg   whole seconds only).
How: every still is found again in the small video, then carried to the frames before and after it along the movement that really took place there (optical flow).
Where the movement cannot be followed (an arm uncovers what was behind it) the small video itself shows.  Nothing is made up, no picture generator is involved.
One still carries about half a second in each direction when things move, a second or more when the camera stands still.
Between two frames of a 15 fps video the movement is divided, so the result runs smoothly at 30.
Needs OpenCV (pip install opencv-python-headless) and ffmpeg.  About 12 s of computing for one still and 1.5 s of video."""
import argparse, subprocess, sys, time
import numpy as np
import cv2


def main():
    p = argparse.ArgumentParser(); p.add_argument('src'); p.add_argument('out'); p.add_argument('--from', dest='a', type=float, required=True); p.add_argument('--to', dest='b', type=float, required=True); p.add_argument('--still', action='append', required=True); p.add_argument('--fps', type=float, default=30); p.add_argument('--fade', type=float, default=.14); o = p.parse_args()
    st = {float(s.split('=', 1)[0]): cv2.imread(s.split('=', 1)[1]) for s in o.still}
    if any(v is None for v in st.values()): sys.exit('a still could not be read')
    w, h, fr = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height,r_frame_rate', '-of', 'csv=p=0', o.src], capture_output=True, text=True, check=True).stdout.strip().split(',')[:3]
    W, H = int(w), int(h); FPS = eval_rate(fr); FH, FW = next(iter(st.values())).shape[:2]; Q = 2; R = FW / W / Q; t0 = time.time()
    lo = max(0., min([o.a, *st]) - 2 / FPS); lo = round(lo * FPS) / FPS; n = int(round((max([o.b, *st]) - lo) * FPS)) + 3
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{lo:.4f}', '-i', o.src, '-frames:v', str(n), '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], capture_output=True, check=True).stdout
    F = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3); n = len(F); big = lambda m: cv2.resize(m, (W * Q, H * Q), interpolation=cv2.INTER_CUBIC); full = lambda m: cv2.resize(m, (FW, FH), interpolation=cv2.INTER_CUBIC)
    small = [cv2.cvtColor(f, cv2.COLOR_BGR2GRAY) for f in F]; cl = cv2.createCLAHE(2.0, (8, 8)); g = [cl.apply(big(q)) for q in small]; col = [big(f).astype(np.float32) for f in F]
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); dis.setFinestScale(0); dis.setPatchSize(12); dis.setPatchStride(4); dis.setGradientDescentIterations(32); dis.setVariationalRefinementIterations(8)
    y, x = np.mgrid[0:H * Q, 0:W * Q].astype(np.float32); win = cv2.createHanningWindow((W * Q, H * Q), cv2.CV_32F); soft = lambda m: cv2.GaussianBlur(m, (0, 0), 2).astype(np.float32); ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)); K = {}
    for k, im in st.items():
        s = cv2.cvtColor(cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY).astype(np.float32); d = [float(np.abs(s - q.astype(np.float32)).mean()) for q in small]; i = int(np.argmin(d))
        if d[i] > 14: sys.exit(f'the still of second {k:g} is not in the small video between {lo:.2f} and {lo + n / FPS:.2f} s (nearest frame differs by {d[i]:.0f})')
        B, E = {i: np.zeros((H * Q, W * Q, 2), np.float32)}, {i: np.zeros((H * Q, W * Q), np.float32)}
        for step in (1, -1):
            f, j = B[i], i + step
            while 0 <= j < n:
                (sx, sy), _ = cv2.phaseCorrelate(soft(cv2.remap(g[i], x + f[..., 0], y + f[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)), soft(g[j]), win) # the shake of the whole picture first
                f = dis.calc(g[j], g[i], (f - np.float32([sx, sy]) if abs(sx) + abs(sy) < 60 else f).copy()); B[j] = f # then the finer movement: where was this point in the still?
                e = np.abs(cv2.remap(col[i], x + f[..., 0], y + f[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(-999,) * 3) - col[j]).mean(2)
                E[j] = np.maximum(cv2.GaussianBlur(np.minimum(e, 200), (0, 0), 6), .55 * cv2.GaussianBlur(cv2.dilate(cv2.GaussianBlur(np.minimum(e, 200), (0, 0), 1.6), ker), (0, 0), 3))
                bend = sum(np.abs(cv2.Sobel(f[..., c], cv2.CV_32F, a, 1 - a, ksize=3, scale=.125)) for c in (0, 1) for a in (0, 1)) # torn or stretched there: the edge of somebody who moves before the rest
                E[j] += 26 * cv2.GaussianBlur(cv2.dilate(np.clip(bend - .45, 0, 1), ker), (0, 0), 2); j += step
        K[k] = (lo + i / FPS, im, B, E); print(f'still {k:g} s = frame {lo + i / FPS:.3f} s, matches to {d[i]:.1f} of 255   {time.time() - t0:.0f} s')
    Y, X = np.mgrid[0:FH, 0:FW].astype(np.float32); ts = np.arange(o.a, o.b - 1e-6, 1 / o.fps); own = []
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{FW}x{FH}', '-r', f'{o.fps:g}', '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'fast', '-crf', '10', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', o.out], stdin=subprocess.PIPE)
    for t in ts:
        q = (t - lo) * FPS; j = int(np.clip(np.floor(q + 1e-6), 0, n - 2)); u = float(np.clip(q - j, 0, 1)); base = full(F[j if u < .5 else j + 1]).astype(np.float32); base += .5 * (base - cv2.GaussianBlur(base, (0, 0), 2.4))
        near = sorted(K, key=lambda k: abs(t - K[k][0]))[:2]; gap = abs(t - K[near[1]][0]) - abs(t - K[near[0]][0]) if len(near) > 1 else 9; hi = min(1., .5 + gap / 2 / o.fade); num, den = 0, 0
        for k, tw in zip(near, (hi, 1 - hi)):
            _, im, B, E = K[k]; e = E[j] * (1 - u) + E[j + 1] * u
            if tw <= 0: tw = 1e-3 # stands in where the nearer still has nothing to show
            m = np.clip(1.5 - full(e) / 24, 0, 1); f = full(B[j] * (1 - u) + B[j + 1] * u) * R
            im = cv2.remap(im, X + f[..., 0], Y + f[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).astype(np.float32); m = (m * tw)[..., None]; num = num + im * m; den = den + m
        c = np.clip(den / max(hi, 1e-6), 0, 1); pic = np.where(den > 1e-6, num / np.maximum(den, 1e-6), base) * c + base * (1 - c); own.append(float(c.mean())); enc.stdin.write(np.clip(pic, 0, 255).astype(np.uint8).tobytes())
    enc.stdin.close(); enc.wait(); print(f'{o.out}: {len(ts)} pictures {FW}x{FH}, {100 * np.mean(own):.0f} % of the area from the stills (least {100 * min(own):.0f} %)   {time.time() - t0:.0f} s')


def eval_rate(s):
    a, _, b = s.partition('/'); return float(a) / float(b or 1)


if __name__ == '__main__': main()
