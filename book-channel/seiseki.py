"""動画の数字（だれでも見られるものだけ）を seiseki.json に足して、同じくらいの経過時間でくらべる。ネットには出ない。
数の取り方：vidIQ の vidiq_get_videos_by_ids に seiseki.json の id を全部わたす（何本でも1回5クレジット。1時間ほど遅れることがある）。
  YouTube のページを続けて開くと、ロボット確認の画面に送られるので、数はページから取らない。
使い方: python3 -I seiseki.py 動画ID=再生/高評価 …      いまの時刻で記録する
        python3 -I seiseki.py                          記録ずみの数字で、くらべた表を出すだけ
        python3 -I seiseki.py --at 2026-12-26T11:17+09:00 動画ID=再生/高評価   時刻を指定して記録する
動画を足す時: seiseki.json の videos に id・kind（long / short）・title・pub（公開の時刻）・aite（ショートの相手の本編）・kiri（切り口）を書く
"""
import json,os,sys,datetime as D
P=os.path.join(os.path.dirname(os.path.abspath(__file__)),'seiseki.json');J=json.load(open(P));T=D.datetime.fromisoformat;now=D.datetime.now(D.timezone(D.timedelta(hours=9)));A=sys.argv[1:]
if A[:1]==['--at']:now=T(A[1]).astimezone(D.timezone(D.timedelta(hours=9)));A=A[2:]
V={v['id']:v for v in J['videos']}
for x in A:
    i,r=x.split('=',1);v,l=(r.split('/')+[''])[:2];h=(now-T(V[i]['pub'])).total_seconds()/3600
    g=V[i].setdefault('log',[]);g.append({'at':now.strftime('%Y-%m-%d %H:%M'),'hours':round(h,1),'views':int(v),'likes':int(l) if l else None});g.sort(key=lambda r:r['hours'])
if A:json.dump(J,open(P,'w'),ensure_ascii=False,indent=1)
def nari(v,h):                                               # 経過h時間の時の再生数（前後の記録から直線で出す。記録がない時間は出さない）
    g=v['log'];p=[(r['hours'],r['views']) for r in g]
    for (a,x),(b,y) in zip(p,p[1:]):
        if a<=h<=b:return round(x+(y-x)*(h-a)/max(.01,b-a))
    return next((y for a,y in p if abs(a-h)<=max(.5,h*.06)),None)
for k,n in(('short','ショート'),('long','本編')):
    print('\n■',n,'（公開からの時間をそろえた再生数。— は記録なし）');HS=(5,12,24,72,168,336)
    for v in sorted([v for v in J['videos'] if v['kind']==k and v.get('log')],key=lambda v:-v['log'][-1]['views']):
        r=v['log'][-1];print(f"  {v['title'][:32]}\n      いま {r['views']}回（{r['hours']}時間） 高評価 {r['likes']} ｜ "+' '.join(f"{h}時間 {nari(v,h) if nari(v,h) is not None else '—'}" for h in HS))
