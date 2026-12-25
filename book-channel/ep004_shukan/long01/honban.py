"""本番の声（Kyoko）に渡す文。章ごとにまとめる → honban.json"""
import json
from serifu import S,read
G=['q','n1','w1','p1','m1','m8','k1','k8','e1','e9','c1','h1','h7','z1','z7']   # かたまりの始まり
TAG={'q':'[sincere, earnest young woman, sweet clear voice, natural pace]','p1':'[bright]','m1':'[bright]','h1':'[warm]','z1':'[bright, earnest]','z7':'[heartfelt]'}
FIX=[('力を、出し','ちからを、出し'),('明日','あした'),('今日','きょう'),('刷られた','すられた'),('体が、先','からだが、先'),('体を動かす','からだを動かす')]
L=[];ids=[]
for i,s,g in S:
    if i in G:L.append(TAG.get(i,'[sincere]')+' ');ids.append([])
    r=read(s).replace('|','')
    for a,b in FIX:r=r.replace(a,b)
    L[-1]+=r;ids[-1].append(i)
if __name__=='__main__':
    json.dump(dict(lines=L,ids=ids),open('honban.json','w'),ensure_ascii=False);print(len(L),sum(map(len,L)));print(json.dumps(L,ensure_ascii=False))
