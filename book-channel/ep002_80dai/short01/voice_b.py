"""本番の声B（やさしくて可愛い）：録った声を文ごとに整え、voice/voice_b.wav と warp.json を作る
warp.json … 声の時刻 ⇔ 場面の時刻(timing.json) の対応。動き・字幕・効果音・曲はこれで声に合わせる（場面側の時刻は直さない）"""
import json,subprocess,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,sosfiltfilt,lfilter
from scipy.ndimage import uniform_filter1d,gaussian_filter1d
from vana import chunks,f0
SR=48000;FPS=24;OLD=json.load(open('timing.json'));END0=OLD['total']
R={k:sf.read(p)[0] for k,p in dict(t='voice/try1/raw.wav',n='voice/b/raw.wav',r='voice/b/raw2.wav').items()}   # t=本人がOKした見本, n=全文, r=録り直し
# (音源, 高さ, 語の出だし…終わり, 場面の時刻)
L=[('t',1.,[15.03,16.73,17.59,18.262,18.68],[.30,1.87,2.72,3.57,3.99]),('t',1.,[19.68,20.42,23.03],[4.55,5.12,7.77]),
('r',.94,[4.01,6.20,7.29,8.32],[8.25,10.15,11.35,12.75]),('n',1.05,[12.97,15.56],[13.21,15.51]),
('n',1.05,[16.21,16.93,19.52,20.43],[16.07,16.73,19.19,20.06]),('n',1.05,[21.04,21.95,23.59,24.10],[20.76,21.57,23.12,23.61]),
('n',1.05,[24.80,26.38,27.24,28.03],[24.16,25.65,26.46,27.28]),('n',1.05,[28.86,29.67,30.93],[27.85,28.65,29.92]),
('n',1.05,[31.77,33.55,34.37,35.53,36.03],[30.49,32.10,32.84,33.92,34.45]),('n',1.05,[36.78,37.34,38.18],[35.11,35.69,36.5]),
('t',1.,[23.99,26.11,27.56],[37.17,38.92,40.33]),('r',1.,[8.72,10.30,11.72],[40.90,42.13,43.46]),
('n',1.05,[46.48,47.89,49.62,50.14,50.74],[44.12,45.44,47.25,47.84,48.43]),('n',1.05,[51.49,53.30,54.38],[49.09,50.64,51.64]),
('n',1.05,[55.06,55.70,56.53,56.79],[52.20,52.87,53.74,53.98]),('n',1.05,[57.47,58.89,59.41,60.15],[54.72,56.06,56.57,57.32])]
GAP=[.31,.27,.27,.31,.47,.31,.31,.31,.38,.38,.31,.42,.38,.31,.46,1.45];LEAD=.18;SPEED=1.09;GAP=[g*1.15 for g in GAP[:15]]+GAP[15:]
def ff(x,af): sf.write('tmp/_i.wav',x,SR,subtype='FLOAT');subprocess.run(['ffmpeg','-v','error','-y','-i','tmp/_i.wav','-af',af,'-ar',str(SR),'-c:a','pcm_f32le','tmp/_o.wav'],check=True);return sf.read('tmp/_o.wav')[0]
def eq(s,f,g,q=1.):
    A=10**(g/40);w=2*np.pi*f/SR;al=np.sin(w)/(2*q);b=np.array([1+al*A,-2*np.cos(w),1-al*A]);a=np.array([1+al/A,-2*np.cos(w),1-al/A]);return lfilter(b/a[0],a/a[0],s)
env=lambda s,w=.01:np.sqrt(np.maximum(uniform_filter1d(s*s,int(w*SR)),1e-12))
def fade(s,a,b): s=s.copy();n,m=int(a*SR),int(b*SR);s[:n]*=np.linspace(0,1,n);s[-m:]*=np.linspace(1,0,m);return s
def line(raw,ts,first):   # 長い間は.21秒まで詰める。「死ぬ」の前だけ.15秒あける
    out=[];on=[];n=0
    for k in range(len(ts)-1):
        a,b=ts[k],ts[k+1];last=k==len(ts)-2;pre=.05 if not k else .004 if first and k==3 else .03
        seg=raw[int((a-pre)*SR):int((b+(.10 if last else -.004 if first and k==2 else -.03))*SR)]
        if not last: seg=seg[:min(len(seg),np.where(env(seg)>10**(-40/20))[0][-1]+int(.05*SR))]
        seg=fade(seg,.004,.014)
        if not last: q=.15 if first and k==2 else min(ts[k+1]-.03-(a-pre+len(seg)/SR),.21);seg=np.concatenate([seg,np.zeros(max(0,int(q*SR)))])
        on.append(n/SR+pre);out.append(seg);n+=len(seg)
    return np.concatenate(out),on+[n/SR-.10]
X=[line(R[s],t,i==0) for i,(s,_,t,_) in enumerate(L)]
dur=[o[-1]-o[0] for _,o in X];old=[c[-1]-c[0] for *_,c in L];out=[np.zeros(int(LEAD*SR))];n=len(out[0]);P=[];T=[]
rate={s:sum(d for d,l in zip(dur,L) if l[0]==s and l[1]>=1)/sum(o for o,l in zip(old,L) if l[0]==s and l[1]>=1)*SPEED for s in 'tnr'};print('速さ',{k:round(v,3) for k,v in rate.items()})
for i,((s,p,_,sc),(x,on)) in enumerate(zip(L,X)):
    r=rate[s] if p>=1 else dur[i]/old[i]*SPEED
    if p>=1: r=.6*r+.4*dur[i]/old[i]*SPEED          # 文ごとの速さのばらつきも少しならす
    r=float(np.clip(r,.96,1.2));y=ff(x,f'rubberband=tempo={r:.4f}:pitch={p}:pitchq=quality:transients=mixed' if p!=1 else f'atempo={r:.4f}');q=len(y)/len(x)
    y=sosfilt(butter(2,95,'hp',fs=SR,output='sos'),y);y=eq(y,260,-1.,.9);y=eq(y,3000,1.8,.8)
    h=sosfiltfilt(butter(2,[5200,11000],'bp',fs=SR,output='sos'),y);y=y-h*(1-np.minimum(1,(10**(-31/20)/env(h,.006)))**.6)
    e=env(y);g=np.where(e>10**(-24/20),(e/10**(-24/20))**(-.40),1.);y=y*uniform_filter1d(g,int(.02*SR));a=env(y)>10**(-40/20);y=fade(y*10**(-19.5/20)/np.sqrt(np.mean(y[a]**2)),.006,.03)
    P+=[(n/SR+t*q,c) for t,c in zip(on,sc)];T.append(dict(i=i,start=round(n/SR+on[0]*q,3),end=round(n/SR+on[-1]*q,3)));gp=np.zeros(int((GAP[i]-(.10*q if i<15 else 0))*SR));out+=[y,gp];n+=len(y)+len(gp)
    print(i,s,'×%.3f'%r,'高さ',int(f0(y,SR)[0]),f"{T[-1]['start']:.2f}-{T[-1]['end']:.2f}")
v=np.concatenate(out);D=len(v)/SR;cs=chunks(v,SR)
for t in T:t['chunks']=[c for c in cs if c[0]>=t['start']-.1 and c[1]<=t['end']+.15]
A=[(0,max(0,P[0][1]-P[0][0]))]+P+[(D,END0-.02)];xs,ys=zip(*A);assert all(b>a for a,b in zip(xs,xs[1:])) and all(b>a for a,b in zip(ys,ys[1:]))
W=gaussian_filter1d(np.interp(np.arange(round(D*FPS))/FPS,xs,ys),3,mode='nearest');W=np.minimum(W,END0-.02);d=np.diff(W)*FPS;print('長さ',round(D,2),'動きの速さ',d.min().round(2),'〜',d.max().round(2))
# 口の動き（場面の時刻、30fps）
e=env(v);sx=np.interp(np.arange(int(END0*30))/30,ys,xs);lip=[round(float(min(1,e[int(a*SR):int(a*SR)+1600].max()/.22)),3) if int(a*SR)<len(e) else 0 for a in sx]
sf.write('voice/voice_b.wav',v,SR,subtype='PCM_16')
json.dump(dict(total=round(D,3),anchors=[[round(float(a),4),round(float(b),4)] for a,b in A],turns=T,frames=[round(float(w),4) for w in W],lip=lip),open('warp.json','w'))
