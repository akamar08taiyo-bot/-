"""the preview pictures YouTube itself shows under the time bar, joined to one sheet: python3 -I sb.py <id> <out.jpg> [first sheet] [sheets]"""
import json, math, re, subprocess, sys
from PIL import Image
v, out = sys.argv[1:3]; a = int(sys.argv[3]) if len(sys.argv) > 3 else 0; n = int(sys.argv[4]) if len(sys.argv) > 4 else 3
h = open(f'w_{v}.html', encoding='utf-8', errors='replace').read(); s = json.loads('"' + re.search(r'"playerStoryboardSpecRenderer":\{"spec":"((?:[^"\\]|\\.)*)"', h)[1] + '"').split('|'); base = s[0]; L = [x.split('#') for x in s[1:]]; i = len(L) - 1; w, hh, cnt, c, r, ms, name, sig = L[i]
print('levels', [x[:6] for x in L]); sheets = math.ceil(int(cnt) / (int(c) * int(r))); ims = []
for k in range(a, min(a + n, sheets)):
    u = base.replace('$L', str(i)).replace('$N', name).replace('$M', str(k)) + '&sigh=' + sig; f = f'sb_{v}_{k}.jpg'; q = subprocess.run(['curl', '-sS', '--max-time', '20', '-o', f, '-w', '%{http_code}', u], capture_output=True, text=True)
    if q.stdout == '200': ims.append(Image.open(f).convert('RGB'))
    else: print(k, q.stdout, q.stderr[:100])
W = max(x.width for x in ims); o = Image.new('RGB', (W * min(3, len(ims)), sum(0 for _ in ims) + max(x.height for x in ims) * math.ceil(len(ims) / 3)))
for k, x in enumerate(ims): o.paste(x, (W * (k % 3), x.height * (k // 3) if k // 3 == 0 else ims[0].height * (k // 3)))
o.save(out, quality=88); print(out, o.size, 'sheets', sheets, 'every', ms, 'ms', 'grid', c, 'x', r)
