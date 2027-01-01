#!/usr/bin/env python3
"""Fetches files whose links already came back in this session (nothing is asked of the service again, the links stay out of the chat).
  stills / edits:   getjobs.py d_3175_5=job_123... d_3176=job_456...        -> d_3175_5.jpg ...  in the current folder
  voice lines:      getjobs.py --voice job_789... --first 49 --to work/audio/vo   -> l49.wav, l50.wav ...  (48 kHz mono)
  one music track:  getjobs.py --music job_abc... --to work/audio/bgm/v4a.mp3"""
import argparse, glob, json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument('pairs', nargs='*'); a.add_argument('--voice'); a.add_argument('--music'); a.add_argument('--first', type=int, default=0); a.add_argument('--to', default='.'); o = a.parse_args()
files = sorted(glob.glob(os.path.expanduser('~/.claude/projects/**/*.jsonl'), recursive=True), key=os.path.getmtime)[-60:]
ids = [re.sub(r'^.*?=', '', p) for p in o.pairs] + [j for j in (o.voice, o.music) if j]
def lines():  # line by line: after some days the record of a session is larger than the memory
    for f in files:
        with open(f, 'rb') as h:
            for l in h:
                if len(l) < 4_000_000 and any(i.encode() in l for i in ids): yield l.decode('utf-8', 'ignore')
txt = '\n'.join(lines()).replace('\\', '')  # results are stored as escaped text
def curl(url, out): r = subprocess.run(['curl', '-sfL', '-m', '90', '-o', out, url]); return r.returncode == 0 and os.path.getsize(out) > 500
def after(job, pat, span): # the last answer about this job that holds what we look for
    hit = None
    for m in re.finditer(re.escape(job), txt):
        q = re.search(pat, txt[m.end():m.end() + span], re.S)
        if q: hit = q
    return hit
if o.voice:
    m = after(o.voice, r'"lines":\[(\{"index":0,"audioUrl":"https://.*?)\]', 40000)
    if not m: sys.exit('no voice lines found for ' + o.voice)
    L = re.findall(r'"index":(\d+),"audioUrl":"([^"]+)"', m.group(1)); os.makedirs(o.to, exist_ok=True)
    def one(q):
        n, u = int(q[0]) + o.first, q[1]; t = f'{o.to}/l{n:02d}.mp3'; ok = curl(u, t)
        if ok: subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t, '-ar', '48000', '-ac', '1', f'{o.to}/l{n:02d}.wav'], check=True); os.remove(t)
        return f'l{n:02d} ' + ('ok' if ok else 'FAILED')
    print(*ThreadPoolExecutor(6).map(one, L), sep='\n')
elif o.music:
    m = after(o.music, r'"(?:audioUrl|musicUrl|mediaUrl|url)":"(https:[^"]+)"', 4000); print(o.to, 'ok' if m and curl(m.group(1), o.to) else 'FAILED')
else:
    def one(q):
        n, job = q.split('='); m = after(job, r'"mediaUrl":"(https:[^"]+)"', 6000); return f'{n} ' + ('ok' if m and curl(m.group(1), n + '.jpg') else 'FAILED')
    print(*ThreadPoolExecutor(6).map(one, o.pairs), sep='\n')
