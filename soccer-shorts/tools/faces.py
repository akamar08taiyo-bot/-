# Who is to be seen in the real clips?  Finds every face in the clips of the films (one picture every .3 s), follows each person through the clip and
# puts the largest view of everybody on contact sheets, clip by clip -> look at the sheets: NO CHILD may be recognisable (then: other seconds, or a tighter crop in data/clips.json).
#   python3 -m venv work/venvf && work/venvf/bin/pip install --no-deps deface onnx ml_dtypes typing_extensions onnxruntime opencv-python-headless numpy flatbuffers protobuf packaging
#   work/venvf/bin/python tools/faces.py <folder of pictures> <out folder> clip1,clip2,...      (several at once: give each its own share of the clips)
import cv2, glob, json, os, re, sys, numpy as np, onnxruntime as ort
so = ort.SessionOptions; _i = ort.InferenceSession
def _one(*a, **k): o = so(); o.intra_op_num_threads = 1; k['sess_options'] = o; k['providers'] = ['CPUExecutionProvider']; return _i(*a, **k)
ort.InferenceSession = _one
from deface.centerface import CenterFace
P, OUT, names = sys.argv[1], sys.argv[2], sys.argv[3].split(','); os.makedirs(OUT, exist_ok=True); cf = CenterFace(backend='onnxrt'); MIN = 22
def iou(a, b):
    w = min(a[2], b[2]) - max(a[0], b[0]); h = min(a[3], b[3]) - max(a[1], b[1])
    return 0 if w <= 0 or h <= 0 else w * h / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - w * h)
def people(k):
    fs = sorted(f for f in glob.glob(f'{P}/{k}_*.jpg') if re.fullmatch(re.escape(k) + r'_\d+\.jpg', os.path.basename(f))); tr = []
    if not fs and os.path.exists(f'{P}/{k}.jpg'): fs = [f'{P}/{k}.jpg']
    for i in sorted(set(list(range(0, len(fs), 9)) + [len(fs) - 1])) if fs else []:
        im = cv2.imread(fs[i]); s = 1280 / max(im.shape[:2]); sm = cv2.resize(im, None, fx=s, fy=s, interpolation=cv2.INTER_AREA) if s < 1 else im; s = min(s, 1); d, _ = cf(sm, threshold=.35)
        for x0, y0, x1, y1, sc in d:
            if y1 - y0 < MIN: continue
            b = [v / s for v in (x0, y0, x1, y1)]; q = next((t for t in tr if i - t['last'] <= 20 and iou(t['box'], b) > .12), None)
            if q is None: q = dict(box=b, last=i, first=i, best=0); tr.append(q)
            q['box'] = b; q['last'] = i; a = (b[3] - b[1]) * min(1, sc + .3)
            if a > q['best']:
                h = (b[3] - b[1]) * .75; cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2; Y0, Y1, X0, X1 = [int(max(0, v)) for v in (cy - h, cy + h, cx - h, cx + h)]
                q['best'] = a; q['pic'] = cv2.resize(im[Y0:Y1, X0:X1], (150, 150), interpolation=cv2.INTER_CUBIC); q['at'] = i; q['h'] = int(b[3] - b[1])
    return tr, len(fs)
cells = []; log = {}
for k in names:
    tr, n = people(k); log[k] = dict(pictures=n, people=[dict(at=t['at'], first=t['first'], last=t['last'], h=t['h'], box=[int(v) for v in t['box']]) for t in tr]); print(k, n, len(tr), flush=True)
    cells += [(k, t) for t in sorted(tr, key=lambda t: -t['h'])[:60]]
for p in range(0, len(cells), 14 * 9):
    S = np.zeros((9 * 170, 14 * 152, 3), np.uint8)
    for j, (k, t) in enumerate(cells[p:p + 14 * 9]):
        x, y = j % 14 * 152, j // 14 * 170; S[y:y + 150, x:x + 150] = t['pic']; cv2.putText(S, f"{k} {t['at']} h{t['h']}", (x + 2, y + 163), 0, .42, (255, 255, 255), 1, cv2.LINE_AA)
    cv2.imwrite(f'{OUT}/{names[0]}_{p // 126}.jpg', S, [1, 90])
json.dump(log, open(f'{OUT}/{names[0]}.json', 'w'))
