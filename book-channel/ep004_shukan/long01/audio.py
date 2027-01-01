"""声＋自作の曲＋効果音 → tmp/mix.wav（-14 LUFS）。どの言葉でも声が曲・効果音より13dB以上大きくなるようにする（3本目と同じ仕上げ）"""
import json,re,subprocess,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,sosfiltfilt,resample_poly
from scipy.ndimage import uniform_filter1d as uf,maximum_filter1d as mf
J=json.load(open('cues.json'));SR=48000;END=J['end'];N=int(END*SR);CH=[(c[0],c[1]) for c in J['cue']];K={c[4]:c[0] for c in J['cue']}
def rd(p):
    x,r=sf.read(p,always_2d=True);x=x.mean(1);return x if r==SR else resample_poly(x,SR,r)
x=rd('voice/n.wav')[:N];v=np.zeros(N);v[:len(x)]=x
act=np.abs(v)>.01;v=v/np.sqrt(np.mean(v[act]**2))*.12
m,_=sf.read('tmp/music.wav',always_2d=True);m=np.pad(m,((0,max(0,N-len(m))),(0,0)))[:N]
lv=np.sqrt(np.maximum(uf(m.mean(1)**2,3*SR),0))+1e-4;m=m*np.clip(.075/lv,.4,2.2)[:,None]**.6
fxs=np.zeros(N+5*SR)
def fx(name,t,g,d=None,rate=1.,fi=0):
    x=rd(f'sfx_r/{name}.wav');x=x/np.abs(x).max()
    if rate!=1:x=np.interp(np.arange(0,len(x)-1,rate),np.arange(len(x)),x)
    if d:x=x[:int(d*SR)].copy();e=int(min(.2,d/3)*SR);x[-e:]*=np.linspace(1,0,e)
    if fi:e=int(fi*SR);x[:e]*=np.linspace(0,1,e)
    p=int(t*SR);x=x[:len(fxs)-p];fxs[p:p+len(x)]+=x*g
pops=lambda t,n,dt,g=.10,r=1.,dr=.1:[fx('t_pop',t+i*dt,g,rate=r+dr*i) for i in range(n)]
# 1 三日坊主
fx('hit',0,.30);fx('t_whip',0,.16);[fx('t_boing',.35*i+.02,.07,rate=1.3) for i in range(4)];fx('page',.70,.26);fx('page',1.18,.26)
f=K['q3']-.02;fx('t_upwind',f,.12,.5,.7);fx('t_land',f+.14,.36,rate=.8);fx('t_boing',f+.2,.12,rate=.7);fx('s_stamp',f+.40,.42);fx('t_pop',K['q4']-.22,.16,rate=.8);fx('s_flick',K['q4']-.2,.16)
# 2 本
a=K['t1']-.16;fx('t_whip',a,.18);fx('boom',a+.2,.52);fx('t_land',a+.2,.38,rate=.8);fx('t_whip',a+.74,.12);fx('hit',a+.96,.34);fx('sparkle',a+1.0,.14,1.0);fx('s_stamp',a+1.30,.40)
# 3 著者
a=K['a1']-.14;fx('page',a,.34);fx('s_page1',a+.25,.22);fx('t_land',K['a2']-.03,.26);fx('t_pop',K['a3']-.05,.18);fx('s_wood',K['a3']-.02,.20);fx('t_pop',K['a4']-.03,.16);fx('l_heart',K['a4']+.48,.20,.9);fx('t_pop',K['a4']+.5,.14,rate=1.3);fx('s_slide',K['a4']+.85,.10);fx('s_stamp',K['a5']-.02,.42)
# 4 112
a=K['w1']-.14;fx('t_upwind',a,.16,.7,1.1);pops(a+.42,8,.13,.13,.8,.08);b=K['w2']-.06;fx('riser',b-.7,.12,.7,1.3,.2);fx('hit',b,.36);fx('t_shimmer',b+.05,.15,1.1);fx('t_cheer',b+.05,.08)
# 5 トントン
a=K['k1']-.14;fx('t_land',a+.1,.26);fx('t_boing',a+.15,.10,rate=.9);h=K['k2']-.05;q=K['k4']-.06;fx('t_whip',h,.14);[fx('l_knock',h+.36+i*.25,.13,.2,1.35) for i in range(int((q-h-.45)/.25)+1)];[fx('t_tick',h+.25+i*.5,.10) for i in range(3)]
fx('ding',q-.02,.22);fx('t_upwind',q+.1,.12,.9,.7);fx('t_pop',K['k5']-.03,.18);fx('t_chime',K['k5'],.12,.8);fx('t_shimmer',END-.9,.10,.85)
fxs=fxs[:N]
e=uf(np.abs(v),2400);on=mf((e>.012).astype(float),int(.22*SR));sm=butter(1,3.2,'lp',fs=SR,output='sos');k=np.clip(sosfiltfilt(sm,on),0,1)
notch=butter(1,[900,4200],'bp',fs=SR,output='sos');duck=1-(1-10**(-11/20))*k
ml,mr=[(m[:,i]-.45*sosfilt(notch,m[:,i]))*duck*.72 for i in(0,1)];f=fxs*(1-(1-10**(-4/20))*k)
bp=butter(3,[300,4000],'bp',fs=SR,output='sos');db=lambda x:20*np.log10(np.sqrt(np.mean(x**2))+1e-9);vb=sosfilt(bp,v)
for _ in(0,1):
    nb=sosfilt(bp,(ml+mr)/2+f);gd=np.zeros(N)
    for a,b in CH:
        t=a
        while t<b:
            t2=min(b,t+.35);need=13.5-(db(vb[int(a*SR):int(b*SR)])-db(nb[int(t*SR):int(t2*SR)]))
            if need>0:q=slice(max(0,int((t-.03)*SR)),int((t2+.04)*SR));gd[q]=np.maximum(gd[q],need+.6)
            t+=.35
    g=10**(-uf(mf(gd,int(.03*SR)),int(.03*SR))/20);ml,mr,f=ml*g,mr*g,f*g
out=np.stack([v+ml+f,v+mr+f],1);e=int(.18*SR);out[-e:]*=np.linspace(1,0,e)[:,None]
sf.write('tmp/raw.wav',out,SR,subtype='FLOAT')
o=subprocess.run(['ffmpeg','-i','tmp/raw.wav','-af','loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json','-f','null','-'],capture_output=True,text=True).stderr;q=json.loads(o[o.rindex('{'):])
subprocess.run(['ffmpeg','-y','-v','error','-i','tmp/raw.wav','-af',f"volume={-13.6-float(q['input_i'])}dB,alimiter=limit=0.8:level=false:attack=3:release=80",'-ar','48000','tmp/mix.wav'],check=True)
o=subprocess.run(['ffmpeg','-i','tmp/mix.wav','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr;print(re.findall(r'I:\s+(-?[\d.]+) LUFS',o)[-1],'LUFS',re.findall(r'Peak:\s+(-?[\d.]+)',o)[-1],'dBTP')
nb=sosfilt(bp,(ml+mr)/2+f);r=[round(float(db(vb[int(a*SR):int(b*SR)])-db(nb[int(a*SR):int(b*SR)])),1) for a,b in CH];print('声と曲・効果音の差(dB) 最小',min(r),J['cue'][r.index(min(r))][4])
gap=~(on>0);print('声',round(db(v[act]),1),'曲(すき間)',round(db(ml[gap]),1),'効果音(すき間)',round(db(f[gap]),1))
