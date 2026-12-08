#!/usr/bin/env python3
"""検索用の字幕ファイル(.srt)を作る。動画の字幕と札の文をそのまま出す(古い当て字が残っていても元の名前に直す)(YouTubeは字幕の文も検索に使う)。
使い方: python3 make_srt.py episodes/x.json 出力.srt"""
import json,re,sys
REAL={'能義':'乃木','乃佐喜':'野崎','香流':'薫','銅鑼夢':'ドラム','若美音':'ジャミーン','野虎流':'ノコル','辺輝':'ベキ','九炉守':'黒須','陳義守':'チンギス','絵風':'F','邪魔元':'山本','逢多':'太田','馬虎良可':'バトラカ','螢石':'フローライト','馬留加':'バルカ','天幕':'テント','美伴徒':'VIVANT',
 '新思':'シンシー','樊林杏':'ハン・リンシン','劉銘軒':'リュウ・ミンシュエン','胡天昇':'コ・テンショウ','露西亜':'ロシア','打武伝':'ダムディン','華梨那':'カリーナ','妖子':'ヨウコ','周浩然':'周(ジョウ)','李茗沢':'李(リ)'}
def real(s):
    s=re.sub(r'\{([^|}]+)\|[^}]+\}',r'\1',s); s=re.sub(r'\((シンシー|ロシア|リュウ|バルカ|くろす|テント)\)','',s)
    for a,b in REAL.items(): s=s.replace(a,b)
    return s
cfg=json.load(open(sys.argv[1])); TL=cfg['timeline']
if cfg.get('beat'):   # make_short.py と同じ拍合わせ
    B=cfg['beat']; per=60/B['bpm']; off=B['offset']; tot=B.get('total',sum(x['dur'] for x in TL)); sc=tot/sum(x['dur'] for x in TL); acc=0; prev=0
    for k,x in enumerate(TL):
        acc+=x['dur']*sc
        if k==len(TL)-1: end=tot
        else:
            end=off+round((acc-off)/per)*per
            while end-prev<max(per*1.5,1.0 if k==0 else 0): end+=per
        x['dur']=end-prev; prev=end
ts=lambda t:'%02d:%02d:%02d,%03d'%(t//3600,t%3600//60,t%60,round(t%1*1000)%1000)
out=[];t=0;n=0
for x in TL:
    txt=x.get('cap') or (' '.join(p for p in x['card'] if p).replace('　','') if x.get('card') else (' '.join(x['cover']) if x.get('cover') else ''))
    if txt: n+=1; out.append(f"{n}\n{ts(t)} --> {ts(t+x['dur']-0.05)}\n{real(txt)}\n")
    t+=x['dur']
open(sys.argv[2],'w').write('\n'.join(out)); print(sys.argv[2],n,'行',round(t,2),'秒')
