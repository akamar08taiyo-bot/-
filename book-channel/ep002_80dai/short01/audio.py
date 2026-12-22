"""声＋自作の曲＋効果音 → tmp/mix.wav（-14 LUFS）。声を最優先：話している間は曲を約13dB下げ、声の帯域(1〜4kHz)も曲から引く"""
import json,re,subprocess,sys,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,resample_poly
SR=48000;J=json.load(open('timing.json'));T=J['turns'];END=J['total'];N=int(END*SR);rng=np.random.default_rng(5)
S=[x['start'] for x in T];cut=[0]+[s-.12 for s in S[1:]]+[END]
def rd(p):
    x,r=sf.read(p,always_2d=True);x=x.mean(1);return x if r==SR else resample_poly(x,SR,r)
v=rd('voice/voice.wav');v=np.pad(v,(0,max(0,N-len(v))))[:N];act=np.abs(v)>.01;v=v/np.sqrt(np.mean(v[act]**2))*.12
L=np.zeros(N+4*SR);R=np.zeros(N+4*SR);fxL=np.zeros(N+4*SR)
midi=lambda n:440*2**((n-69)/12)
def bell(n,d,kind):
    t=np.arange(int(d*SR))/SR;f=midi(n)
    if kind=='mar': y=(np.sin(2*np.pi*f*t)+.35*np.sin(2*np.pi*f*4*t)*np.exp(-t*30)+.12*np.sin(2*np.pi*f*9.2*t)*np.exp(-t*60))*np.exp(-t*(5+f/260))
    elif kind=='piz': y=sum(np.sin(2*np.pi*f*k*t)/k**1.5*np.exp(-t*(6+3*k)) for k in range(1,7))*.8
    elif kind=='box': y=(np.sin(2*np.pi*f*t)+.5*np.sin(2*np.pi*f*3.01*t)*np.exp(-t*7)+.2*np.sin(2*np.pi*f*5.4*t)*np.exp(-t*14))*np.exp(-t*2.4)
    elif kind=='pad': y=sum(np.sin(2*np.pi*f*(1+e)*t+i)+.3*np.sin(4*np.pi*f*(1+e)*t) for i,e in enumerate((-.002,.0,.0025)))*.33*np.minimum(1,t/.35)*np.minimum(1,(d-t)/.5)
    y[:96]*=np.linspace(0,1,96);e=min(len(y),960);y[-e:]*=np.linspace(1,0,e);return y
def note(t,n,g,kind='mar',d=1.1,pan=0):
    p=int(t*SR);y=bell(n,d,kind)*g
    if p<0 or p>=N: return
    y=y[:len(L)-p];L[p:p+len(y)]+=y*(1-max(0,pan)*.6);R[p:p+len(y)]+=y*(1+min(0,pan)*.6)
def tick(t,g,hi=1):
    p=int(t*SR);n=int(.05*SR);y=sosfilt(butter(2,6000 if hi else 2500,'hp',fs=SR,output='sos'),rng.standard_normal(n))*np.exp(-np.arange(n)/SR*(110 if hi else 70))*g
    if 0<=p<N:L[p:p+n]+=y;R[p:p+n]+=y
def kick(t,g):
    p=int(t*SR);u=np.arange(int(.22*SR))/SR;y=np.sin(2*np.pi*(52*u+38*(1-np.exp(-u*32))/32))*np.exp(-u*15)*g
    if 0<=p<N:L[p:p+len(y)]+=y;R[p:p+len(y)]+=y
def groove(a,b,ch,bpm=126,g=1.,mel=None,drum=1,style='bounce'):
    """a〜bをはずむ伴奏で埋める。ch=コード(根音, 構成音)を2拍ずつ"""
    q=60/bpm;k=0;t=a
    while t<b-.05:
        root,tri=ch[(k//4)%len(ch)];e=k%4   # k=8分
        if style=='bounce':
            if e in(0,2): note(t,root-12 if e==0 else root-5,.20*g,'piz',.5)
            if e in(1,3):
                for i,n in enumerate(tri): note(t,n,.085*g,'mar',.5,(-.4,0,.4)[i%3])
        elif style=='march':
            if e==0:kick(t,.22*g)
            note(t,root-12,.2*g,'piz',.35)
            if e==2:
                for n in tri: note(t,n-12,.07*g,'piz',.3)
        elif style=='motor':
            note(t,(tri+[tri[1]])[k%4],.12*g,'mar',.5,.4 if k%2 else -.4)
            if e==0: note(t,root-12,.2*g,'piz',.6)
        if drum:
            if e in(0,) and style!='march':kick(t,.16*g)
            tick(t,.030*g if e%2 else .016*g)
        if mel:
            n=mel[k%len(mel)]
            if n: note(t+.004,n,.15*g,'mar',.9,.15)
        t+=q/2;k+=1
C=(60,[64,67,72]);Am=(57,[60,64,69]);F_=(53,[60,65,69]);G=(55,[59,62,67]);Dm=(62,[62,65,69]);E7=(52,[59,64,68]);Em=(52,[59,64,67])
fall=S[0]+3.31
groove(0,fall-.1,[C,Am,F_,G],mel=[79,0,76,79, 0,72,76,0, 77,0,76,74, 72,0,71,0])
groove(cut[1],cut[2]-.1,[C,F_,G,C],g=1.05,mel=[72,76,79,84, 0,81,79,0, 83,0,79,83, 84,0,0,0])
groove(cut[2],cut[4]-.1,[Am,Am,Dm,E7],bpm=138,g=.85,style='march')
for i,(r,tri) in enumerate([Am,F_,C,G]):       # 伝えたかったのは…：静かに
    t=cut[4]+i*1.14
    for n in tri: note(t,n-12,.05,'pad',1.6)
    note(t,tri[2]+12,.09,'box',1.6,.2);note(t+.57,tri[1]+12,.07,'box',1.4,-.2)
groove(cut[5],cut[7],[C,Am,F_,G],bpm=126,style='motor')
groove(cut[7],cut[8]-.08,[Am,Dm,Am,E7],bpm=150,style='motor',g=.95)
sad=[(57,[69,72,76]),(53,[69,72,77]),(50,[69,74,77]),(52,[68,71,76])]
t=cut[8];
for i,(r,tri) in enumerate(sad):
    note(t,r,.08,'pad',1.7)
    for j,n in enumerate(tri): note(t+j*.38,n,.10,'box',1.8,(-.3,0,.3)[j])
    t+=1.16
note(cut[9]+.1,55,.06,'pad',1.5);note(cut[9]+.72,79,.12,'box',1.4);note(cut[9]+.90,83,.12,'box',1.4)
groove(cut[10],cut[11]-.05,[C,F_,G,C],bpm=132,g=1.05,mel=[76,79,84,0, 81,0,84,81, 79,83,86,0, 88,0,84,0])
for i,(r,tri) in enumerate([F_,G,Am,C]):
    t=cut[11]+i*.80
    for n in tri+[r]: note(t,n,.055,'pad',1.5)
    for j in range(4): note(t+j*.2,(tri+[tri[0]+12])[j]+12,.075,'box',1.5,(-.5,.5,-.2,.2)[j])
for i,(r,tri) in enumerate([sad[0],sad[2]]):    # 落ちる直前に
    t=cut[12]+i*1.4;note(t,r,.08,'pad',1.9)
    for j,n in enumerate(tri): note(t+j*.46,n,.09,'box',1.6,(-.3,0,.3)[j])
groove(cut[13],cut[15],[C,G,Am,F_],bpm=132,g=1.15,mel=[84,0,79,84, 86,0,83,79, 84,0,88,0, 86,84,81,0])
groove(cut[15],END,[F_,G,C,Am],bpm=126,g=.85,mel=[81,0,0,77, 79,0,0,74, 76,0,79,0, 84,0,79,0])
# 効果音：声と重なる所は小さく
def fx(name,t,g,d=None,rate=1.):
    x=rd(f'sfx/{name}.wav');x=x/np.abs(x).max()
    if rate!=1: x=np.interp(np.arange(0,len(x)-1,rate),np.arange(len(x)),x)
    if d: x=x[:int(d*SR)].copy();e=int(min(.15,d/3)*SR);x[-e:]*=np.linspace(1,0,e)
    p=max(0,int(t*SR));x=x[:len(fxL)-p];fxL[p:p+len(x)]+=x*g
fx('pop',.02,.12);fx('pop',1.8,.12,rate=1.1);fx('horn',2.62,.0)
fx('fall',fall+.02,.20,.85);fx('plop',fall+.86,.22)
fx('whoosh',cut[1],.10);fx('stomp',cut[1]+.32,.30);fx('cheer',cut[1]+.38,.10);fx('ding',cut[1]+.8,.13)
for s in (S[2]+2.05,S[2]+3.25,S[2]+4.1): fx('stomp',s,.24)
for i in range(9): fx('page',cut[3]+.05+i*.17+.35,.05,.25,1.2+.1*(i%3))
fx('riser',S[4]+2.75,.08,1.5);fx('magic',S[4]+3.1,.14);fx('whoosh',cut[5]-.3,.12)
fx('belt',cut[5],.05,3.2);fx('belt',cut[6],.05,3.4)
t2=S[6]+2.02
for i in range(1,8): fx('pop',cut[6]+(t2-.25-cut[6])*i/7,.07,rate=.9+.07*i)
fx('fall',t2+.15,.16,.8);fx('belt',cut[7],.07,2.6,1.35)
fx('fall2',S[8]+1.78,.11,rate=.9);fx('fall2',S[8]+2.82,.11,rate=.8)
fx('ding',cut[9]+.74,.16)
for i in range(4): fx('plop',cut[10]+.12+i*.64,.08,rate=1.1)
for i in range(8): fx('ding',S[10]+1.75+.3+i*.05,.045,.4,1.5+.08*(i%4))
fx('magic',cut[11]+.05,.15);fx('sparkle',cut[11]+1.2,.08)
fx('fall',S[12]+3.3,.16,1.1);fx('whoosh',cut[13],.10);fx('sparkle',S[13]+1.9,.13);fx('pop',S[13]+1.9,.12)
fx('whoosh',cut[14]+.62,.12);fx('stomp',S[14]+1.52,.26);fx('cheer',S[14]+1.55,.16);fx('sparkle',S[14]+1.6,.10)
import math
for i in range(1,9): fx('pop',cut[15]+i/2.2,.055,rate=1.0+.06*(i%4))
# ダッキング
from scipy.ndimage import uniform_filter1d,maximum_filter1d
e=uniform_filter1d(np.abs(v),2400);on=(e>.012).astype(float);h=int(.22*SR);on=maximum_filter1d(on,h);sm=butter(1,3.2,'lp',fs=SR,output='sos')
from scipy.signal import sosfiltfilt
duck=1-(1-10**(-11/20))*np.clip(sosfiltfilt(sm,on),0,1)
room=lambda x:x+.22*np.concatenate([np.zeros(int(.041*SR)),x[:-int(.041*SR)]])+.12*np.concatenate([np.zeros(int(.083*SR)),x[:-int(.083*SR)]])
notch=butter(1,[900,4200],'bp',fs=SR,output='sos')
def mus(x): x=room(x)[:N];return (x-.45*sosfilt(notch,x))*duck
fd=1-(1-10**(-4/20))*np.clip(sosfiltfilt(sm,on),0,1)
MG=.74;ml,mr=mus(L)*MG,mus(R)*MG;f=fxL[:N]*fd
out=np.stack([v+ml+f,v+mr+f],1);out[-int(.12*SR):]*=np.linspace(1,0,int(.12*SR))[:,None]
db=lambda x:20*np.log10(np.sqrt(np.mean(x**2))+1e-9)
w=act;print('声',round(db(v[w]),1),'曲(声の間)',round(db(ml[w]),1),'曲(すき間)',round(db(ml[~(on>0)]),1),'効果音(声の間)',round(db(f[w]),1))
sf.write('tmp/raw.wav',out,SR,subtype='FLOAT')
o=subprocess.run(['ffmpeg','-i','tmp/raw.wav','-af','loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json','-f','null','-'],capture_output=True,text=True).stderr;q=json.loads(o[o.rindex('{'):])
subprocess.run(['ffmpeg','-y','-v','error','-i','tmp/raw.wav','-af',f"volume={-13.6-float(q['input_i'])}dB,alimiter=limit=0.8:level=false:attack=3:release=80",'-ar','48000','tmp/mix.wav'],check=True)
o=subprocess.run(['ffmpeg','-i','tmp/mix.wav','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr;print(re.findall(r'I:\s+(-?[\d.]+) LUFS',o)[-1],'LUFS',re.findall(r'Peak:\s+(-?[\d.]+)',o)[-1],'dBTP')
