"""声＋自作の曲＋効果音 → tmp/mix.wav（-14 LUFS）。声を最優先：話している間は曲を約13dB下げ、声の帯域(1〜4kHz)も曲から引く"""
import json,os,re,subprocess,sys,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,resample_poly
SR=48000;J=json.load(open('timing.json'));T=J['turns'];END=J['total'];WP=json.load(open('warp.json'));inv=lambda t:float(np.interp(t,[a[1] for a in WP['anchors']],[a[0] for a in WP['anchors']]));N=int(WP['total']*SR)   # 効果音の時刻は場面の時刻で書き、inv で声の時刻に直す;rng=np.random.default_rng(5)
S=[x['start'] for x in T];cut=[0]+[s-.12 for s in S[1:]]+[END]
def rd(p):
    x,r=sf.read(p,always_2d=True);x=x.mean(1);return x if r==SR else resample_poly(x,SR,r)
v=rd('voice/voice_full.wav');v=np.pad(v,(0,max(0,N-len(v))))[:N];act=np.abs(v)>.01;v=v/np.sqrt(np.mean(v[act]**2))*.12
mus0,_r=sf.read('tmp/music.wav',always_2d=True);mus0=np.pad(mus0,((0,max(0,N+4*SR-len(mus0))),(0,0)))[:N+4*SR]
w_=int(.4*SR);from scipy.ndimage import uniform_filter1d
lv=np.sqrt(np.maximum(uniform_filter1d(mus0.mean(1)**2,3*SR),0))+1e-4;mus0=mus0*np.clip((.075/lv),.4,2.2)[:,None]**.6   # 場面ごとの音量差をならす
L,R=mus0[:,0],mus0[:,1];fxL=np.zeros(N+4*SR);fall=3.42
# 効果音：声と重なる所は小さく
def fx(name,t,g,d=None,rate=1.):
    x=rd(f'sfx/{name}.wav');x=x/np.abs(x).max()
    if rate!=1: x=np.interp(np.arange(0,len(x)-1,rate),np.arange(len(x)),x)
    if d: x=x[:int(d*SR)].copy();e=int(min(.15,d/3)*SR);x[-e:]*=np.linspace(1,0,e)
    p=max(0,int(inv(t)*SR));x=x[:len(fxL)-p];fxL[p:p+len(x)]+=x*g
fx('fall2',.12,.12,rate=1.1);fx('fall2',1.84,.12);fx('pop',1.8,.08)
fx('hit',fall-.02,.30);fx('boom',fall,.30,1.2);fx('fall',fall+.1,.13,.75);fx('whoosh',4.06,.22);fx('stomp',4.34,.34)
fx('stomp',cut[1]+.30,.34);fx('boom',cut[1]+.30,.14,.8);fx('cheer',cut[1]+.38,.15);fx('ding',cut[1]+.82,.16)
fx('whoosh',cut[2],.12);fx('whoosh',S[2]+1.95,.12);s2=S[2]+3.08
for d in(.18,.58,.98,1.38): fx('stomp',s2+d,.40);fx('boom',s2+d,.15,.5,1.3)
for i in range(27): fx('page',cut[3]+.02+i*.075+.2,.05,.2,1.2+.1*(i%3))
fx('whoosh',cut[4],.10);fx('pop',cut[4]+.22,.12);fx('sparkle',19.12,.13);fx('riser',19.15,.10,1.0,1.3);fx('magic',19.66,.17);fx('whoosh',cut[5]-.3,.14)
fx('belt',cut[5],.05,3.2);fx('belt',cut[6],.05,3.4)
t2=S[6]+2.02
for i in range(1,8): fx('pop',cut[6]+(t2-.25-cut[6])*i/7,.08,rate=.9+.07*i)
fx('fall',t2+.15,.16,.9)
import math
for i in range(4): fx('plop',cut[7]+(i+.5)*math.pi/13,.16,rate=1.25)
fx('whoosh',28.70,.14);fx('belt',28.7,.09,1.6,1.4)
fx('fall2',S[8]+1.78,.11,rate=.9);fx('fall2',S[8]+2.82,.11,rate=.8)
fx('stomp',cut[9]+.70,.30);fx('sparkle',cut[9]+.74,.14)
for i in range(1,5):
    q=math.ceil(cut[10]*4.9/math.pi)*math.pi/4.9+(i-1)*math.pi/4.9
    if q<S[10]+1.7: fx('plop',q,.14,rate=.9)
for i in range(9): fx('ding',S[10]+1.75+.3+i*.05,.05,.4,1.5+.08*(i%4))
fx('magic',cut[11]+.02,.15);fx('sparkle',cut[11]+.5,.08);fx('pop',42.12,.20,rate=.8);fx('sparkle',42.18,.17);fx('cheer',42.3,.08)
fx('plop',cut[12]+.35,.08,rate=.7);fx('fall',S[12]+3.26,.16,1.1);fx('whoosh',cut[13],.12);fx('whoosh',S[13]+1.42,.10);fx('sparkle',S[13]+1.85,.14);fx('pop',S[13]+1.82,.13)
fx('whoosh',cut[14]+.62,.15);fx('stomp',S[14]+1.52,.34);fx('boom',S[14]+1.52,.16,.8);fx('cheer',S[14]+1.55,.22);fx('sparkle',S[14]+1.6,.12)
for i in range(1,11): fx('pop',cut[15]+i/2.4,.055,rate=1.0+.06*(i%4))
fx('ding',cut[15]+2.98,.10)
T=WP['turns']
# ダッキング
from scipy.ndimage import uniform_filter1d,maximum_filter1d
e=uniform_filter1d(np.abs(v),2400);on=(e>.012).astype(float);h=int(.22*SR);on=maximum_filter1d(on,h);sm=butter(1,3.2,'lp',fs=SR,output='sos')
from scipy.signal import sosfiltfilt
duck=1-(1-10**(-11/20))*np.clip(sosfiltfilt(sm,on),0,1)
room=lambda x:x+.22*np.concatenate([np.zeros(int(.041*SR)),x[:-int(.041*SR)]])+.12*np.concatenate([np.zeros(int(.083*SR)),x[:-int(.083*SR)]])
notch=butter(1,[900,4200],'bp',fs=SR,output='sos')
def mus(x): x=x[:N];return (x-.45*sosfilt(notch,x))*duck
fd=1-(1-10**(-4/20))*np.clip(sosfiltfilt(sm,on),0,1)
MG=.70;ml,mr=mus(L)*MG,mus(R)*MG;f=fxL[:N]*fd
# どの言葉でも声が13dB以上大きくなるまで、曲と効果音だけを下げる
bp=butter(3,[300,4000],'bp',fs=SR,output='sos');db=lambda x:20*np.log10(np.sqrt(np.mean(x**2))+1e-9);vb,nb=sosfilt(bp,v),sosfilt(bp,ml+f);gd=np.zeros(N)
for x in T:
    for a_,b_ in x['chunks']:
        m_=a_
        while m_<b_:   # 0.35秒ずつ見る
            e_=min(b_,m_+.35);q=slice(int(m_*SR),int(e_*SR));need=13-(db(vb[slice(int(a_*SR),int(b_*SR))])-db(nb[q]))
            if need>0: gd[int((m_-.03)*SR):int((e_+.04)*SR)]=np.maximum(gd[int((m_-.03)*SR):int((e_+.04)*SR)],need+.8)
            m_+=.35
from scipy.ndimage import uniform_filter1d as uf
g_=10**(-uf(maximum_filter1d(gd,int(.03*SR)),int(.03*SR))/20);ml,mr,f=ml*g_,mr*g_,f*g_
out=np.stack([v+ml+f,v+mr+f],1);out[-int(.12*SR):]*=np.linspace(1,0,int(.12*SR))[:,None]
db=lambda x:20*np.log10(np.sqrt(np.mean(x**2))+1e-9)
w=act;print('声',round(db(v[w]),1),'曲(声の間)',round(db(ml[w]),1),'曲(すき間)',round(db(ml[~(on>0)]),1),'効果音(声の間)',round(db(f[w]),1))
sf.write('tmp/raw.wav',out,SR,subtype='FLOAT')
o=subprocess.run(['ffmpeg','-i','tmp/raw.wav','-af','loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json','-f','null','-'],capture_output=True,text=True).stderr;q=json.loads(o[o.rindex('{'):])
subprocess.run(['ffmpeg','-y','-v','error','-i','tmp/raw.wav','-af',f"volume={-13.6-float(q['input_i'])}dB,alimiter=limit=0.8:level=false:attack=3:release=80",'-ar','48000','tmp/mix.wav'],check=True)
o=subprocess.run(['ffmpeg','-i','tmp/mix.wav','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr;print(re.findall(r'I:\s+(-?[\d.]+) LUFS',o)[-1],'LUFS',re.findall(r'Peak:\s+(-?[\d.]+)',o)[-1],'dBTP')
# 文ごとの聞き取りやすさ：声の帯域(300〜4000Hz)で、声が曲＋効果音より何dB大きいか
bp=butter(3,[300,4000],'bp',fs=SR,output='sos');vb,nb=sosfilt(bp,v),sosfilt(bp,ml+f)
for i,x in enumerate(T):
    r_=[]
    for a_,b_ in x['chunks']:
        q=slice(int(a_*SR),int(b_*SR));r_.append(float(round(db(vb[q])-db(nb[q]),1)))
    print(i,r_,end=' | ')
