"""the public watch page of a video: title, channel, day, length, licence line, whether a storyboard is offered"""
import json, re, subprocess, sys
for v in sys.argv[1:]:
    f = f'w_{v}.html'; r = subprocess.run(['curl', '-sS', '--max-time', '25', '-L', '-A', 'Mozilla/5.0', '-H', 'Accept-Language: en', '-o', f, '-w', '%{http_code}', f'https://www.youtube.com/watch?v={v}&hl=en'], capture_output=True, text=True); h = open(f, encoding='utf-8', errors='replace').read()
    g = lambda p: (re.search(p, h) or [None, '-'])[1]
    print(v, r.stdout, '| status', g(r'"playabilityStatus":\{"status":"([A-Z_]+)"'), '|', g(r'<meta name="title" content="([^"]*)"'), '|', g(r'"ownerChannelName":"([^"]*)"'), '|', g(r'"publishDate":"([^"]*)"'), '|', g(r'"lengthSeconds":"(\d+)"'), 's')
    print('   licence words:', sorted(set(re.findall(r'Creative Commons[^"<\\]{0,60}', h)))[:4], '| storyboard', 'playerStoryboardSpecRenderer' in h)
    d = re.search(r'"shortDescription":"((?:[^"\\]|\\.)*)"', h)
    if d: print('   text:', json.loads('"' + d[1] + '"')[:500].replace('\n', ' / '))
