"""Provisional lengths for lines that have no recording yet, so that a scene can be laid out before the voice is made.
usage: python3 tools/fake_vo.py work/<name>_lines.py      (that file holds L = { 'g01': ('spoken text', ['screen 1', 'screen 2', …]), … })
.130 s a character + .38 s, spread over the screens by their length.  Lines with a real recording are left alone; provisional ones carry "fake": 1
and disappear when tools/vo_timing.py writes the real times.  Measured afterwards on 42 real lines (speed 1.10): .147 s a character, so leave room."""
import json, os, re, runpy, sys
L = runpy.run_path(sys.argv[1])['L']; p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'vo.json'); v = json.load(open(p))
for k, (s, pg) in L.items():
    if k in v and not v[k].get('fake'): continue
    d = round(.130 * len(s) + .38, 2); n = [max(3, len(re.sub(r'[*| ]', '', x))) for x in pg]; t = 0; P = []
    for i, x in enumerate(pg): P.append([i, round(t, 2), x]); t += (d - .2) * n[i] / sum(n)
    v[k] = {'d': d, 'p': P, 'fake': 1}
open(p + '.n', 'w').write(json.dumps(v, ensure_ascii=False, separators=(',', ':'))); os.replace(p + '.n', p)
print({k: v[k]['d'] for k in L})
