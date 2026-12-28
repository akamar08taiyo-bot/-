"""one search page of YouTube with the filter 'Creative Commons': prints id, length, title, channel, age"""
import json, re, subprocess, sys, urllib.parse
q, out = sys.argv[1], sys.argv[2]
u = 'https://www.youtube.com/results?search_query=' + urllib.parse.quote_plus(q) + '&sp=EgIwAQ%253D%253D&hl=en&gl=US'
r = subprocess.run(['curl', '-sS', '--max-time', '25', '-L', '-A', 'Mozilla/5.0', '-H', 'Accept-Language: en', '-o', out, '-w', '%{http_code}', u], capture_output=True, text=True); print('#', q, r.stdout, r.stderr.strip()[:120])
h = open(out, encoding='utf-8', errors='replace').read(); m = re.search(r'var ytInitialData = (\{.*?\});</script>', h, re.S)
if not m: print('   no data', len(h)); sys.exit()
D = json.loads(m.group(1)); L = []
def walk(x):
    if isinstance(x, dict):
        for k in ('videoRenderer', 'reelItemRenderer'):
            if k in x: L.append(x[k])
        for v in x.values(): walk(v)
    elif isinstance(x, list):
        for v in x: walk(v)
walk(D); t = lambda o: ''.join(r_.get('text', '') for r_ in o.get('runs', [])) or o.get('simpleText', '') if o else ''
for v in L[:18]: print('  ', v.get('videoId'), (t(v.get('lengthText')) or '-').rjust(7), t(v.get('title') or v.get('headline'))[:88], '|', t(v.get('ownerText'))[:26], '|', t(v.get('publishedTimeText')), '|', t(v.get('viewCountText'))[:14])
