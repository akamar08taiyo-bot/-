"""声の録音（voice/p_*.mp3）と台本（serifu.json）を照らし合わせ、句ごとの時刻を出す → cues.json / cues.js
声は切らない。無音の切れ目を見つけ、句の長さ（かなの数）に合うように、切れ目を句に割り当てる。
python3 align.py          … 全部の塊をならべた時刻を書き出す
python3 align.py a --show … 1つだけ確かめる"""
import json,re,sys,os,subprocess,numpy as np,soundfile as sf
import pykakasi;K=pykakasi.kakasi()
FIX={'人の目':'ひとのめ','怒る':'おこる','今度':'こんど','私':'わたし','四人':'よにん','一人':'ひとり','八歳':'はっさい','何か':'なにか','今日中':'きょうじゅう','今日':'きょう','明日':'あした','放':'はな','はなっておこう':'ほうっておこう','空い':'あい','一本':'いっぽん','足':'あし'}
def kana(s):
    for a,b in FIX.items():s=s.replace(a,b)
    s=''.join(x['hira'] for x in K.convert(s)).replace('t','てぃー').replace('T','てぃー');return len(re.sub(r'[^ぁ-んー]','',re.sub('[ゃゅょぁぃぅぇぉ]','',s)))
def segs(x,sr,th=-42,gap=.09):
    h=int(.01*sr);r=20*np.log10(np.sqrt(np.convolve(x**2,np.ones(2*h)/2/h,'same')[::h])+1e-6);on=r>max(th,np.percentile(r,95)-34);o=[];st=None
    for i,k in enumerate(np.append(on,False)):
        if k and st is None:st=i
        if not k and st is not None:
            if o and st*.01-o[-1][1]<gap:o[-1][1]=i*.01
            else:o.append([st*.01,i*.01])
            st=None
    return [s for s in o if s[1]-s[0]>.06]
def phrases(p):
    out=[]
    for i,(who,tx) in enumerate(p['t']):
        tx=re.sub(r'\[.*?\]\s*','',tx);ph=[a for a in re.split(r'(?<=[、。？！])',tx) if a.strip(' 　')];out+=[dict(turn=i,who=who,txt=a.strip(),k=max(1,kana(a)),end=a.strip()[-1] in '。？！') for a in ph]
    return out
def align(P,S):
    # dp[i][j]：句 i 個を、音の区切り j 個までに割り当てた時の最小の食い違い。1つの組＝句のかたまり(1〜4)×区切りのかたまり(1〜5)
    n,m=len(P),len(S);tot=sum(b-a for a,b in S)/sum(p['k'] for p in P);INF=1e9;D=np.full((n+1,m+1),INF);B={};D[0,0]=0
    for i in range(n):
        for j in range(m):
            if D[i,j]>=INF:continue
            for a in range(1,5):
                if i+a>n:break
                k=sum(p['k'] for p in P[i:i+a])
                for b in range(1,6):
                    if j+b>m:break
                    du=S[j+b-1][1]-S[j][0];inner=max([S[j+x+1][0]-S[j+x][1] for x in range(b-1)] or [0]);after=S[j+b][0]-S[j+b-1][1] if j+b<m else 1
                    c=(np.log(du/(k*tot+.06)))**2*3*np.sqrt(k)+(a-1)*.7+sum(1.6 for p in P[i:i+a-1] if p['end'])+max(0,inner-.22)*9+(b-1)*.12+(max(0,.42-after)*3.2 if P[i+a-1]['end'] else max(0,after-.55)*1.5)
                    if D[i,j]+c<D[i+a,j+b]:D[i+a,j+b]=D[i,j]+c;B[i+a,j+b]=(i,j)
    i,j=n,m;out=[]
    while i or j:
        i0,j0=B[i,j];s,e=S[j0][0],S[j-1][1];k=sum(p['k'] for p in P[i0:i]);t=s
        for p in P[i0:i]:d=(e-s)*p['k']/k;p['s'],p['e']=t,t+d;t+=d
        i,j=i0,j0
    return D[n,m]
def load(i):
    w=f'voice/p_{i}.wav'
    if not os.path.exists(w) or os.path.getmtime(w)<os.path.getmtime(f'voice/p_{i}.mp3'):subprocess.run(['ffmpeg','-v','error','-y','-i',f'voice/p_{i}.mp3','-ac','1','-ar','48000',w],check=True)
    return sf.read(w)
if __name__=='__main__':
    d=json.load(open('serifu.json'));only=[a for a in sys.argv[1:] if not a.startswith('-')];O=35.9+.35;cue={};R=[]
    for p in d['parts']:
        if only and p['id'] not in only:continue
        x,sr=load(p['id']);S=segs(x,sr);P=phrases(p);TS=json.load(open('voice/turns.json'))[p['id']]+[1e9];c=0
        for i in range(len(p['t'])):  # セリフごとの始まりの時刻は録音の結果に付いてくる。その中だけで句を割り当てる
            SS=[s for s in S if TS[i]-.12<=(s[0]+min(s[1],s[0]+.2))/2<TS[i+1]-.12];c+=align([q for q in P if q['turn']==i],SS)
        if '--show' in sys.argv:
            print(p['id'],'長さ',round(len(x)/sr,2),'区切り',len(S),'句',len(P),'食い違い',round(c,2))
            for q in P:print(f"  {q['s']:6.2f}-{q['e']:6.2f} {(q['e']-q['s'])/q['k']:.3f} {q['who']} {q['txt']}")
        g=d.get('gap',{}).get(p['id'],.5);T=[[] for _ in p['t']]
        for q in P:T[q['turn']].append([round(O+q['s'],2),round(O+q['e'],2),q['txt'],q['who']])
        cue[p['id']]=T;R.append([p['id'],round(O,3),round(len(x)/sr,3)]);O+=S[-1][1]+g
    if not only:
        json.dump(dict(parts=R,cue=cue,end=round(O+d.get('tail',2.2),2)),open('cues_v1.json','w'),ensure_ascii=False);open('cues_v1.js','w').write('window.CUE='+json.dumps(cue,ensure_ascii=False)+';window.CEND='+str(round(O+d.get('tail',2.2),2)));print(R,'終わり',round(O+d.get('tail',2.2),2))
