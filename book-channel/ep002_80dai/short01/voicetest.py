"""声の見本：同じ4つの文を3つの声で。声の時刻→場面の時刻の対応(warp)を作り、動き・字幕・効果音・曲を声の速さに合わせる"""
import json,re,subprocess,sys,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,sosfiltfilt,lfilter
from scipy.ndimage import uniform_filter1d
from vana import chunks
SR=48000;FPS=24;raw,_=sf.read('voice/try1/raw.wav');J=json.load(open('timing.json'));S=[x['start'] for x in J['turns']]
# 文ごと: (始まり,終わり,[ (元の声の時刻, 場面の時刻)... ]) 語の出だしを場面にそろえる
SC=[[.30,1.87,2.72,3.57,3.99],[4.55,5.12,7.77],[37.17,38.92,40.33],[40.90,42.13,43.46]]
V={'A':dict(p=1.045,l=[[.14,1.55,2.28,3.10,3.50],[4.16,4.71,7.08],[7.77,9.71,11.07],[11.76,13.05,14.40]]),
   'B':dict(p=1.,l=[[15.03,16.73,17.59,18.262,18.68],[19.68,20.42,23.03],[23.99,26.11,27.56],[28.55,29.93,31.25]]),
   'C':dict(p=1.,l=[[32.03,33.66,34.38,35.025,35.58],[35.88,36.72,39.35],[40.01,41.81,43.27],[44.01,45.31,46.72]])}
V['C']['l'][0][1]=33.66;V['C']['l'][0][2]=34.35
TARGET=12.63/1.09;GAP=[.24,.32,.26,.62];LEAD=.18
ff=lambda x,af:(sf.write('tmp/_i.wav',x,SR,subtype='FLOAT'),subprocess.run(['ffmpeg','-v','error','-y','-i','tmp/_i.wav','-af',af,'-ar',str(SR),'-c:a','pcm_f32le','tmp/_o.wav'],check=True),sf.read('tmp/_o.wav')[0])[-1]
def eq(s,f,g,q=1.):
    A=10**(g/40);w=2*np.pi*f/SR;al=np.sin(w)/(2*q);b=np.array([1+al*A,-2*np.cos(w),1-al*A]);a=np.array([1+al/A,-2*np.cos(w),1-al/A]);return lfilter(b/a[0],a/a[0],s)
env=lambda s,w=.01:np.sqrt(uniform_filter1d(s*s,int(w*SR))+1e-12)
def fade(s,a=.005,b=.02): s=s.copy();n,m=int(a*SR),int(b*SR);s[:n]*=np.linspace(0,1,n);s[-m:]*=np.linspace(1,0,m);return s
def cutline(ts,first):
    """文を語の出だしで分け、長い間は.26秒まで詰め、「死ぬ」の前は.17秒あける。返り値: 音と、語の出だし(秒)"""
    out=[];on=[];n=0
    for k in range(len(ts)-1):
        a,b=ts[k],ts[k+1];last=k==len(ts)-2;pre=.03 if k and not(first and k==3) else (.05 if not k else .004)
        seg=raw[int((a-pre)*SR):int((b+(.10 if last else -.004 if first and k==2 else -.03))*SR)]
        e=np.where(env(seg)>10**(-40/20))[0];end=min(len(seg),e[-1]+int(.05*SR)) if not last else len(seg);seg=fade(seg[:end],.004,.014)
        if not last:
            q=ts[k+1]-(a-pre+len(seg)/SR);q=min(q,.21);
            if first and k==2:q=.15
            seg=np.concatenate([seg,np.zeros(max(0,int(q*SR)))])
        on.append(n/SR+pre);out.append(seg);n+=len(seg)
    x=np.concatenate(out);return x,on+[n/SR-.10]
def make(k):
    c=V[k];L=[cutline(t,i==0) for i,t in enumerate(c['l'])];tot=sum(o[-1]-o[0] for _,o in L);r=tot/TARGET;P=[];T=[];o=[np.zeros(int(LEAD*SR))];n=len(o[0])
    for i,(x,on) in enumerate(L):
        y=ff(x,f"rubberband=tempo={r:.4f}:pitch={c['p']}:pitchq=quality:transients=mixed" if c['p']!=1 else f'atempo={r:.4f}')
        q=len(y)/len(x);y=sosfilt(butter(2,95,'hp',fs=SR,output='sos'),y);y=eq(y,260,-1.,.9);y=eq(y,3000,1.8,.8)
        h=sosfiltfilt(butter(2,[5200,11000],'bp',fs=SR,output='sos'),y);he=env(h,.006);th=10**(-31/20);y=y-h*(1-np.minimum(1,(th/he))**.6)   # サ行の刺さりをやわらげる
        e=env(y);g=np.where(e>10**(-24/20),(e/10**(-24/20))**(-.40),1.);y=y*uniform_filter1d(g,int(.02*SR));a=env(y)>10**(-40/20);y*=10**(-19.5/20)/np.sqrt(np.mean(y[a]**2));y=fade(y,.006,.03)
        P+=[(n/SR+t*q,s) for t,s in zip(on,SC[i])];T.append(dict(i=i,start=n/SR+on[0]*q,end=n/SR+on[-1]*q));gp=np.zeros(int((GAP[i]-(.10*q if i<3 else 0))*SR));o+=[y,gp];n+=len(y)+len(gp)
    v=np.concatenate(o);D=len(v)/SR;cs=chunks(v,SR)
    for t in T:t['chunks']=[c_ for c_ in cs if c_[0]>=t['start']-.1 and c_[1]<=t['end']+.15]
    ci=[i for i,p in enumerate(P) if p[1]>30][0];J1=P[ci][0]-.12     # 場面が飛ぶ所（声の.12秒前に切り替え。本編と同じ）
    A1=[(0,max(0,P[0][1]-P[0][0]*1.0))]+P[:ci]+[(J1,8.05)];A2=[(J1,36.985)]+P[ci:]+[(D,43.92)]
    f=lambda t:np.interp(t,*zip(*A1)) if t<J1 else np.interp(t,*zip(*A2));n=round(D*FPS);W=[round(float(f(j/FPS)),4) for j in range(n)]
    from scipy.ndimage import gaussian_filter1d as gf;j=sum(w<20 for w in W);W=[*gf(np.array(W[:j]),3,mode='nearest'),*gf(np.array(W[j:]),3,mode='nearest')]   # 速さの変わり目をなめらかに
    W=[min(w,8.045) if w<20 else min(w,43.9) for w in W];W=[round(float(w),4) for w in W];json.dump(W,open(f'tmp/vt/{k}.json','w'))
    rate=[(b[1]-a[1])/(b[0]-a[0]) for A in (A1,A2) for a,b in zip(A,A[1:]) if b[0]-a[0]>.02];print(k,'声の速さ×%.3f'%r,'長さ%.2f'%D,'動きの速さ',[round(float(q),2) for q in rate])
    return v,D,T,A1,A2,J1
def mix(k,v,D,T,A1,A2,J1):
    src=open('audio.py').read();ns={};N=int(D*SR)
    inv=lambda t:float(np.interp(t,[p[1] for p in A1],[p[0] for p in A1])) if t<8.0 else float(np.interp(t,[p[1] for p in A2],[p[0] for p in A2])) if 36.9<t<43.8 else None
    exec(src[src.index('import json'):src.index("def rd(p)")],ns);ns.update(N=N,END=D,v=v[:N]);exec(re.search(r"def rd\(p\):\n.*\n",src).group(0),ns)
    a=np.abs(ns['v'])>.01;ns['v']=ns['v']/np.sqrt(np.mean(ns['v'][a]**2))*.12;ns['act']=a
    m,_=sf.read('tmp/music.wav',always_2d=True);lv=np.sqrt(uniform_filter1d(m.mean(1)**2,3*SR))+1e-4;m=m*np.clip(.075/lv,.4,2.2)[:,None]**.6
    def st(a,b,d): x=m[int(a*SR):int(b*SR)];return ff(x,f'atempo={(b-a)/d:.4f}')
    x1,x2=st(0,8.05,J1),st(36.98,43.92,D-J1);n1=int(.03*SR);x1[-n1:]*=np.linspace(1,0,n1)[:,None];x2[:n1]*=np.linspace(0,1,n1)[:,None];x=np.concatenate([x1,x2]);x=np.pad(x,((0,max(0,N+4*SR-len(x))),(0,0)))
    ns['L'],ns['R']=x[:,0],x[:,1];ns['fxL']=np.zeros(N+4*SR);ns['fall']=3.42;ns['inv']=inv
    body=src[src.index('def fx('):].replace("p=max(0,int(t*SR))","t=inv(t)\n    if t is None:return\n    p=max(0,int(t*SR))").replace("tmp/raw.wav","tmp/vt/raw.wav").replace("tmp/mix.wav",f"tmp/vt/{k}.wav")
    i=body.index('# ダッキング');exec(body[:i],ns);ns['T']=T;exec(body[i:],ns)
import os;os.makedirs('tmp/vt',exist_ok=True)
for k in 'ABC': mix(k,*make(k))
