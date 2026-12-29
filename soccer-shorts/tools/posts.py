#!/usr/bin/env python3
"""the list to show before scheduling, and the exact text for each upload
usage: python3 tools/posts.py <folder with the *_投稿文.txt> <first evening YYYY-MM-DD> <theme,theme,...> [out.json]
one theme = the long film at 19:30, its Short the next morning at 7:30 (Japan time). Stops when a text is over a limit of YouTube:
title 100 letters, description 5000 BYTES (a Japanese letter is 3), tags 500 letters, no < or >"""
import sys, json, re, datetime as dt
D, day, themes = sys.argv[1], dt.date.fromisoformat(sys.argv[2]), sys.argv[3].split(','); bad = 0; out = []
TAGS = json.load(open('data/tags.json')); BASE = TAGS['*']
def read(p):
    s = open(p, encoding='utf-8').read(); t = s.split('【タイトル】\n')[1].split('\n')[0].strip(); b = s.split('貼ってください）\n', 1)[1]; i = b.find('\n【'); return t, (b[:i] if i > 0 else b).strip()
for n, th in enumerate(themes):
    for kind, d, h in (('本編', day + dt.timedelta(n), '19:30'), ('ショート', day + dt.timedelta(n + 1), '07:30')):
        t, b = read(f'{D}/{th}_{kind}_投稿文.txt'); tags = TAGS[th] + BASE; e = []
        if len(t) > 100: e.append(f'title {len(t)} letters')
        if len(b.encode()) > 5000: e.append(f'description {len(b.encode())} bytes')
        if len(','.join(tags)) > 480: e.append('tags too long')
        if re.search('[<>]', t + b): e.append('< or >')
        if '（ここから' in b or '【' in b: e.append('a note for the owner is inside the description')
        bad += bool(e); out.append(dict(theme=th, kind=kind, date=f'{d}T{h}:00', title=t, text=b, tags=tags))
        print(f"{d.month}/{d.day}({'月火水木金土日'[d.weekday()]}) {h}  {kind:5} {t}   [{len(b.encode())} bytes]", '  !! ' + ', '.join(e) if e else '')
if len(sys.argv) > 4: json.dump(out, open(sys.argv[4], 'w'), ensure_ascii=False, indent=1)
print(len(out), 'films,', bad, 'to fix'); sys.exit(bool(bad))
