import sys
from PIL import Image
import subprocess, os, tempfile
pdf = sys.argv[1]
out = tempfile.mkdtemp()
subprocess.run(["pdftoppm", "-r", "144", "-f", "1", "-l", "2", "-png", pdf, os.path.join(out, "m")], check=True)
for n in (1, 2):
    im = Image.open(os.path.join(out, f"m-{n}.png")).convert("L")
    w, h = im.size
    bw = im.point(lambda v: 255 if v < 250 else 0)
    x0, y0, x1, y1 = bw.getbbox()
    k = 72 / 144
    print(f"page {n}: 左 {x0*k:.1f}pt  右 {(w-x1)*k:.1f}pt  上 {y0*k:.1f}pt  下 {(h-y1)*k:.1f}pt  幅 {(x1-x0)*k:.1f}pt  高さ {(y1-y0)*k:.1f}pt")
