"""テンポを上げる：録音はそのまま使い、句と句の間の無音だけを短くして（言葉の途中では切らない）、速さを5%だけ上げる。
見る人への問いかけと、いちばん強い場面（e の「いつまで、そうしてるの？」）を頭に置いた、新しい並びの声を作る。
cues_v1.json（録音そのままの時刻）→ voice/n_*.wav・cues.json・cues.js"""
import json,os,subprocess,numpy as np,soundfile as sf
R=1.05;SR=48000;C=json.load(open('cues_v1.json'));Q=C['cue'];T0={p:t for p,t,_ in C['parts']}
def src(name):                                   # 高さは変えずに速さだけ（rubberband の細かい方式）
    o=f'tmp/rb_{name}.wav'
    if not os.path.exists(o):subprocess.run(['rubberband','-q','-3','-F','-T',str(R),f'voice/{name}.wav',o],check=True)
    x,r=sf.read(o,always_2d=True);assert r==SR;return x.mean(1)
OPEN=[(.22,1.06,'どうしても、'),(1.4,2.78,'縁を切れない人が、'),(2.98,3.44,'います。'),(12.66,13.52,'だから今日は、'),(13.8,14.72,'もうひとつの手を、'),(14.86,15.74,'探しにいきます。'),
 (16.58,17.3,'手がかりは、'),(17.5,19.26,'世界で1100万部売れた、'),(19.44,19.92,'この本。'),(20.5,21.58,'レット・ゼム・セオリー。'),(22.2,22.92,'放っておこう。'),
 (23.74,25.4,'道の途中で待っているのは、'),(25.68,26.66,'四つの風船。'),(27.32,27.94,'人の目。'),(28.52,29.18,'怒る人。'),(29.72,30.3,'友だち。'),(31.16,31.74,'そして、'),(32.18,33.18,'いちばん手ごわい、'),(33.66,34.34,'家族です。')]
E=lambda i,js:[(Q['e'][i][j][0]-T0['e'],Q['e'][i][j][1]-T0['e'],Q['e'][i][j][2],Q['e'][i][j][3]) for j in js]
def cut(x,a,b,keep):                              # 無音 a〜b 秒を keep 秒にする。いちばん静かな所をぬいて、つなぎ目は 12ミリ秒でなじませる。戻り値：ぬく区間
    rm=(b-a)-keep
    if rm<.03:return None
    lo,hi=a+.05,b-.05-rm
    if hi<lo:lo=hi=(a+b-rm)/2
    h=int(.01*SR);best=min(np.arange(lo,hi+.001,.01),key=lambda s:np.sum(x[int(s*SR):int((s+rm)*SR)]**2)+1e-9*abs(s-(lo+hi)/2));return best,best+rm
def keepgap(g,end,slow=0):
    if slow:return min(g,.20+.5*g)
    return min(g,.13+.28*g) if end else min(g,.08+.5*g)
def build(name,ph,lead=.10,tailx=.35,add={},slow=()):  # ph=[(始まり,終わり,句,話す人)]（元の録音の秒）→ 音と、句の新しい時刻
    x=src(name);ph=[(s/R,e/R,t,w) for s,e,t,w in ph];s0=max(0,ph[0][0]-lead);out=[];cuts=[];sh=s0;new=[]
    for k,(s,e,t,w) in enumerate(ph):
        if k:
            a,b=ph[k-1][1],s;g=b-a;kp=min(g,keepgap(g,ph[k-1][2][-1] in '。？！',k in slow)+add.get(k,0))
            r=cut(x,a,b,kp) if g>.1 else None
            if r:cuts.append(r);sh+=r[1]-r[0]
        new.append((s-sh,e-sh,t,w))
    end=min(len(x)/SR,ph[-1][1]+tailx);pts=[s0]+[v for c in cuts for v in c]+[end];y=np.zeros(0);f=int(.012*SR)
    for a,b in zip(pts[::2],pts[1::2]):
        z=x[int(a*SR):int(b*SR)].copy()
        if len(y):
            z0=x[int(a*SR)-f:int(a*SR)] if int(a*SR)>=f else np.zeros(f);u=np.linspace(0,1,f);y[-f:]=y[-f:]*(1-u)+z0*u;y=np.concatenate([y,z])
        else:u=np.linspace(0,1,f);z[:f]*=u;y=z
    y[-f:]*=np.linspace(1,0,f);return y,new
parts=[];cue={};t=0
def put(i,y,new,groups,gap):                       # groups=句をセリフごとに分ける数
    global t
    sf.write(f'voice/n_{i}.wav',y,SR);parts.append([i,round(t,3),round(len(y)/SR,3)]);it=iter(new);cue[i]=[[[round(t+s,2),round(t+e,2),x,w] for s,e,x,w in (next(it) for _ in range(n))] for n in groups];t=cue[i][-1][-1][1]+gap
O_=lambda a,b:[(s,e,x,'N') for s,e,x in OPEN[a:b]]
# 頭：見る人への問いかけ「どうしても、縁を切れない人が、いますか？」。「います」（始まりの録音）の息だけの終わりに、「どうなると思いますか」の「か」を、無音の一瞬でつなぐ
def ask():
    a,_=sf.read('voice/open1.wav',always_2d=True);b,_=sf.read('voice/p_d.wav',always_2d=True);a=a.mean(1);b=b.mean(1);c=lambda x,s,e:x[int(s*SR):int(e*SR)].copy();rm=lambda x:np.sqrt(np.mean(x**2))
    A=c(a,.10,3.30);f=int(.03*SR);A[-f:]*=np.linspace(1,0,f);B=c(b,11.862,12.10);g=int(.004*SR);B[:g]*=np.linspace(0,1,g);g=int(.02*SR);B[-g:]*=np.linspace(1,0,g)
    B*=rm(c(a,3.0,3.17))*10**(-2/20)/rm(c(b,11.90,12.03));o=np.concatenate([A,np.zeros(int(.035*SR)),B,np.zeros(int(.4*SR))]);sf.write('voice/ask.wav',o,SR);return 3.20+.035+.21
qe=ask()
def auth():                                       # 「この本を書いたメル・ロビンズは、」の「は、」を外して、名前で言い切る。最後の「ズ」の母音は、声の波の1周期ずつ重ねて少しのばし、自然に消す
    x,_=sf.read('voice/p_b.wav',always_2d=True);x=x.mean(1);A=x[int(15.19*SR):int(16.872*SR)].copy();w=int(.02*SR);r=A[-w:]
    lag=max(range(int(SR/200),int(SR/150)),key=lambda k:float(np.dot(r,A[-w-k:-k])/np.sqrt(np.dot(A[-w-k:-k],A[-w-k:-k])+1e-9)))   # 声の高さ1周期（150〜200Hz）
    n0=len(A);u=np.linspace(0,1,lag)
    for _i in range(14):                          # 終わりの1周期を、なじませながらくり返す
        seg=A[-2*lag:].copy();A=np.concatenate([A[:-lag],A[-lag:]*(1-u)+seg[:lag]*u,seg[lag:]])
    e=np.ones(len(A));k=len(A)-(n0-int(.02*SR));e[-k:]=np.cos(np.linspace(0,np.pi/2,k))**1.6;A*=e
    sf.write('voice/auth.wav',np.concatenate([A,np.zeros(int(.4*SR))]),SR);return .10,len(A)/SR-.03
# 並び：問いかけ → すぐ本の題名・部数・著者（だれの話かを先に見せて、離れるのを防ぐ） → お母さんの電話 → いちばん強いひとこと → もうひとつの手 → 四つの風船
qe=ask();as_,ae=auth()
t=.04;y,nw=build('ask',[(.12,.96,'どうしても、','N'),(1.3,2.68,'縁を切れない人が、','N'),(2.88,qe,'いますか？','N')],lead=.03,tailx=.2);put('k',y,nw,[3],.36)
y,nw=build('open1',O_(6,11),lead=.06,tailx=.3);put('w',y,nw,[3,1,1],.40)
AT=16.17-15.19;y,nw=build('auth',[(as_,AT,'この本を書いた、','N'),(AT,ae,'メル・ロビンズ。','N')],lead=.04,tailx=.2);put('n',y,nw,[2],2.26)
y,nw=build('p_e',E(0,(0,1)),lead=.05,tailx=.2);put('m',y,nw,[2],.24)
y,nw=build('p_e',E(0,(2,3,4)),lead=.04,tailx=.2);put('p',y,nw,[3],.22)
y,nw=build('p_e',E(1,(0,1,2)),lead=.05,tailx=.25);put('r',y,nw,[3],.42)
y,nw=build('open1',O_(3,6),lead=.06,tailx=.3);put('v',y,nw,[3],.42)
y,nw=build('open1',O_(12,19),lead=.05,tailx=.4);put('x',y,nw,[1,1,1,1,3],.75)
idx=lambda p,i,j=0:sum(len(a) for a in Q[p][:i])+j
ADD={'a':{idx('a',12):.12},'b':{idx('b',11):.12},'c':{idx('c',9,1):.10},'d':{idx('d',6):.10},'e':{idx('e',1):.05,idx('e',8):.15},'f':{idx('f',3):.12,idx('f',3,1):.06},'g':{idx('g',5,1):.12,idx('g',6):.10,idx('g',6,3):.05},'h':{idx('h',3):.15,idx('h',5):.15}}
SLOW={'g':[idx('g',6,8),idx('g',6,9)]+[idx('g',7,j) for j in(5,6,7,8)]}   # 助けを呼ぶ所と「消えてしまいたい」は急がせない
for p,_,_ in C['parts']:
    ph=[(s-T0[p],e-T0[p],x,w) for a in Q[p] for s,e,x,w in a];y,nw=build('p_'+p,ph,lead=.06,add=ADD.get(p,{}),slow=SLOW.get(p,()))
    if p=='g':                                     # 相談先の電話番号の画面（2か所）は、読めるように止めておく
        k=idx('g',7);i=int((nw[k][0]-.10)*SR);f=int(.02*SR);A,B=y[:i].copy(),y[i:].copy();A[-f:]*=np.linspace(1,0,f);B[:f]*=np.linspace(0,1,f);y=np.concatenate([A,np.zeros(int(1.2*SR)),B]);nw=nw[:k]+[(s+1.2,e+1.2,x,w) for s,e,x,w in nw[k:]]
    put(p,y,nw,[len(a) for a in Q[p]],1.7 if p=='g' else .52)
end=round(cue['h'][-1][-1][1]+3.3,2)
# 前の時刻 → 新しい時刻（曲と効果音で、数字のまま書いてある所に使う）
W=[[s0,s1] for p in 'abcdefgh' for A,B in zip(Q[p],cue[p]) for (s0,*_),(s1,*_) in zip(A,B)]+[[C['end'],end]]
w_=[c for g in cue['w'] for c in g];x_=[c for g in cue['x'] for c in g]           # 始まりの絵（open.js）の時刻。本の場面（w）と、四つの風船（x）だけ
OT=[[a[0],n[0]] for a,n in zip(OPEN[6:11],w_)]+[[OPEN[10][1],w_[-1][1]],[OPEN[10][1]+1.05,w_[-1][1]+1.0],[OPEN[12][0]-1.05,x_[0][0]-1.0]]+[[a[0],n[0]] for a,n in zip(OPEN[12:],x_)]+[[OPEN[-1][1],x_[-1][1]]]
json.dump(dict(parts=parts,cue=cue,end=end,map=W,omap=OT),open('cues.json','w'),ensure_ascii=False)
open('cues.js','w').write('const CUE='+json.dumps(cue,ensure_ascii=False)+f';const CEND={end};const OPENMAP='+json.dumps(OT)+';\n')
print('全体',end,'（前は',C['end'],'）');[print(p,t,d,' '.join(x[2] for g in cue[p] for x in g)[:60]) for p,t,d in parts]
sp=sum(e-s for p in cue for g in cue[p] for s,e,*_ in g);print('話',round(sp,1),'間',round(end-sp,1))
