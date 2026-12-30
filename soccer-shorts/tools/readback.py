# python3 -I tools/readback.py  -> every booking that Metricool answered in this session (createScheduledPost / getScheduledPosts), field by field against work/posts.json
import json,glob,os,re
P=json.load(open('work/posts.json')); B={}
def walk(o):
    if isinstance(o,str):
        if '"publicationDate"' in o and '"youtubeData"' in o:
            try: yield from walk(json.loads(o))
            except ValueError: pass
    elif isinstance(o,dict):
        if 'publicationDate' in o and 'uuid' in o and 'youtubeData' in o: yield o
        else:
            for v in o.values(): yield from walk(v)
    elif isinstance(o,list):
        for v in o: yield from walk(v)
f=max(glob.glob('/root/.claude/projects/-home-user--/*.jsonl'),key=os.path.getmtime)
for l in open(f,encoding='utf-8',errors='ignore'):
    if 'static.metricool.com' in l and 'youtubeData' in l:
        for o in walk(json.loads(l)): B[o['publicationDate']['dateTime']]=o
for i,p in enumerate(P,1):
    o=B.get(p['date'])
    if not o: print(i,p['theme'],p['kind'],'-'); continue
    y=o['youtubeData']; L=p['kind']=='本編'
    bad=[n for n,ok in dict(text=o['text']==p['text'],title=y['title']==p['title'],tags=y['tags']==p['tags'],type=y['type']==('video' if L else 'short'),privacy=y['privacy']=='public',kids=y['madeForKids'] is False,ai=y['isAiGeneratedContent'] is False,cat=y['category']=='SPORTS',auto=o['autoPublish'] is True,draft=o['draft'] is False,tz=o['publicationDate']['timezone']=='Asia/Tokyo',media=len(o['media'])==1 and o['media'][0].startswith('https://static.metricool.com/'),net=[q['network'] for q in o['providers']]==['youtube']).items() if not ok]
    print(i,p['theme'],p['kind'],p['date'],'OK' if not bad else bad,'cover',o.get('videoCoverMilliseconds'),o['media'][0])
