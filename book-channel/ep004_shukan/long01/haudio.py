"""声＋自作の曲＋効果音 → tmp/hmix.wav（-14 LUFS）。どの言葉でも声が曲・効果音より13dB以上大きくなるようにする（3本目と同じ仕上げ）"""
import json,re,subprocess,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,sosfiltfilt,resample_poly
from scipy.ndimage import uniform_filter1d as uf,maximum_filter1d as mf
J=json.load(open('hcues.json'));SR=48000;END=J['end'];N=int(END*SR);CH=[(c[0],c[1]) for c in J['cue']];K={c[4]:c[0] for c in J['cue']}
def rd(p):
    x,r=sf.read(p,always_2d=True);x=x.mean(1);return x if r==SR else resample_poly(x,SR,r)
x=rd('voice/hon.wav')[:N];v=np.zeros(N);v[:len(x)]=x
act=np.abs(v)>.01;v=v/np.sqrt(np.mean(v[act]**2))*.12
m,_=sf.read('tmp/hmusic.wav',always_2d=True);m=np.pad(m,((0,max(0,N-len(m))),(0,0)))[:N]
lv=np.sqrt(np.maximum(uf(m.mean(1)**2,3*SR),0))+1e-4;m=m*np.clip(.075/lv,.4,2.2)[:,None]**.6
fxs=np.zeros(N+5*SR)
def fx(name,t,g,d=None,rate=1.,fi=0):
    x=rd(f'sfx_r/{name}.wav');x=x/np.abs(x).max()
    if rate!=1:x=np.interp(np.arange(0,len(x)-1,rate),np.arange(len(x)),x)
    if d:x=x[:int(d*SR)].copy();e=int(min(.2,d/3)*SR);x[-e:]*=np.linspace(1,0,e)
    if fi:e=int(fi*SR);x[:e]*=np.linspace(0,1,e)
    p=int(t*SR);x=x[:len(fxs)-p];fxs[p:p+len(x)]+=x*g
pops=lambda t,n,dt,g=.10,r=1.,dr=.1:[fx('t_pop',t+i*dt,g,rate=r+dr*i) for i in range(n)]
E={c[4]:c[1] for c in J['cue']};F=lambda i,k:K[i]+(E[i]-K[i])*k;V=json.load(open('hev.json'));busy=[]
def rep(name,a,b,dt,g,d=None,r=1.):
    t=a
    while t<b:fx(name,t,g,d,r);t+=dt
# 場面の変わり目（紙をめくる・風）、判子、数え札、ぽん
for i,c in enumerate(V['cut'][1:]):
    t=c;fx(['page','t_whip','s_page1','t_whip','s_page2'][i%5],t,[.22,.12,.22,.12,.2][i%5],rate=[1,1,1,.9,1][i%5]);busy.append(t)
for t,s in V['hk']:fx('s_stamp',t,.40,rate=.94+.03*(len(s)%5));busy.append(t)
for i,t in enumerate(V['hab']):fx('ding',t,.15,.7,1+.012*i);fx('t_pop',t,.10,rate=1.3);busy.append(t)
last=-9;npop=0
for t in V['pk']:
    if t-last<.13 or min(abs(t-b) for b in busy)<.12:continue
    fx('t_pop',t,.085,rate=.85+.09*(npop%6));last=t;npop+=1
print('判子',len(V['hk']),'ぽん',npop)
# 場面だけの音
fx('hit',0,.30);[fx('t_boing',.35*i+.02,.07,rate=1.3) for i in range(4)];fx('t_upwind',K['qb'],.12,.5,.7);fx('t_boing',K['qb']+.2,.12,rate=.7)
a=K['ta']-.13;fx('boom',a+.2,.48);fx('t_land',a+.2,.34,rate=.8);fx('sparkle',a+1.0,.12,1.)
fx('l_heart',F('ab',.4),.16,.9);fx('hit',K['n2a']-.02,.34);fx('t_cheer',K['n2a'],.08);fx('riser',K['n3a']-.1,.12,.9,1.2,.2);fx('boom',K['n3b'],.42);fx('t_shimmer',K['n3b'],.13,1.1);fx('s_wood',K['n4a']+.3,.16)
fx('s_wood',K['n5a']+.4,.16);fx('t_boing',K['n6a'],.12,rate=.8);fx('riser',K['w1b']-.7,.12,.7,1.3,.2);fx('hit',K['w1b'],.34);fx('t_shimmer',K['w1b'],.14,1.1)
rep('t_pop',K['w2a'],K['w2a']+1.3,.06,.05,r=1.4);fx('sparkle',K['w3b'],.12,1.)
for i in('m1a','k1a','e1a'):fx('boom',K[i]-.05,.40);fx('t_land',K[i]-.05,.3,rate=.8);fx('sparkle',K[i]+.5,.10,1.)
rep('t_tick',K['m2a']+.2,E['m2a']+1.8,.5,.09);fx('l_cricket',F('m2a',.9),.07,1.6);fx('s_slide',K['m3a']+1.,.12);fx('t_upwind',K['m5b'],.13,.6,1.1);fx('t_boing',K['m5b']+.1,.12);rep('t_steps',K['m6a'],K['m6a']+2.6,1.3,.12,1.2);fx('t_birds',K['m6a'],.08,2.4);fx('t_shimmer',K['m7a'] if 'm7a' in K else K['m7ba']-1.5,.10,1.)
[fx('t_squeak2',K['m7ba']+.35*i,.07,.3) for i in range(3)];fx('l_heart',F('m8b',.4),.18,.9);rep('l_paper',K['m9a'],K['m9a']+1.6,.8,.09,.6);fx('t_splash',F('m13b',.4),.10,.8);rep('t_tick',K['m14a'],K['m14a']+2.4,.4,.08)
rep('l_knock',K['k2a'],K['k3b'],.42,.05,.2,.8);fx('t_upwind',K['k2b'],.10,.9,.6);fx('l_crate',K['k3b']+.12,.34);fx('hit',K['k3b']+.12,.22)
rep('t_squeak2',K['k5a']+.2,E['k5a'],.28,.05,.2,1.4);fx('t_boing',K['k5b'],.10,rate=.9);fx('l_gust',K['k6a'],.07,1.);fx('s_page1',K['k6b']+.15,.2);fx('s_slide',K['k7a']+.2,.10);fx('l_crate',K['k7b'],.14,rate=1.3);fx('s_wood',K['k8b'],.2);rep('t_steps',K['k9a'],K['k9a']+1.3,1.3,.12,1.2);[fx('s_slide',K['k10b']+.1+i*.55,.09,rate=1.2) for i in range(3)]
fx('t_boing',K['e2a'],.10,rate=.8);fx('t_upwind',K['e2b'],.09,.8,.6);fx('l_crate',K['e3a']+.1,.12,rate=1.5);fx('s_slide',K['e4a']-.05,.13);fx('t_shimmer',K['e4a']+.4,.10,.9)
h=K['e7a']-.05;q=K['e8b']-.06;fx('t_whip',h,.14);rep('l_knock',h+.36,q-.1,.25,.12,.2,1.35);fx('t_upwind',q+.1,.12,.9,.7)
fx('t_chime',K['e9b'],.10,.9);rep('t_pop',K['e9b']+.5,K['e10a'],.5,.06,r=.7);fx('l_phone',K['e12a'],.10,.7);fx('s_slide',F('e11b',.35),.13);fx('t_upwind',K['e12b'],.10,.9,.6);fx('t_splash',K['e13a'],.08,.7);fx('l_heart',K['e14b'],.18,.9);fx('t_cheer',F('c1b',.5),.07,1.2);fx('hit',K['c2b'],.20)
rep('l_coins',K['y1a']+.1,K['y1a']+1.5,.9,.12,.8);[fx('t_pop',K['y1b']+.1+i*.09,.18,rate=1+.3*i) for i in range(2)];fx('t_squeak2',K['y2a']+.4,.09,.5);fx('l_heart',K['y2b'],.18,.9)
fx('l_cricket',K['h2a'],.07,2.6);rep('l_paper',K['h3a']+.2,E['h4a'],.75,.08,.6);fx('t_shimmer',K['h4b'],.10,1.1);fx('t_birds',K['h5a'],.10,2.6);fx('t_chime',K['h5b'],.10,.9);fx('hit',K['h7b'],.28);fx('t_shimmer',K['h7b'],.13,1.1);rep('t_steps',K['h8a'],K['h9a']-1.2,1.3,.10,1.2);[fx('sparkle',K['h8a']+x,.10,.6,1.2) for x in(2.5,4.8)]
fx('l_gust',K['h9a'],.09,1.4);fx('t_whip',F('h9a',.42),.16);fx('t_land',F('h9a',.42)+.1,.24)
fx('riser',K['z1a'],.13,1.3,1.,.3);fx('boom',K['z2a']-.02,.44);fx('t_cheer',F('z2a',.5),.10);[fx('s_wood',F('z3a',.45)+i*.09,.20,rate=1-.05*i) for i in range(5)];[fx('t_splash',F('z3a',.45)+.6+i*.09,.10,.7,1+.06*i) for i in range(4)];fx('l_gust',K['z4a'],.13,2.)
rep('s_flick',K['z6a'],E['z6a'],.13,.07);fx('t_pop',K['z6b']-.05,.2);rep('t_pop',K['z7a'],K['z7a']+.6,.05,.05,r=1.5);fx('t_upwind',K['z7b'],.10,.7,1.1);fx('s_slide',K['z8b']+.2,.12);fx('page',K['z10b']-.25,.34);fx('t_chime',K['z10b']+.2,.14,.9)
a=F('z11a',.35);rep('t_pop',a,E['z11a']+.1,.07,.05,r=1.2);fx('riser',K['z11b']-1.1,.14,1.1,1.1,.3);fx('boom',K['z11b'],.50);fx('hit',K['z11b'],.34);fx('t_cheer',K['z11b']+.05,.15);fx('t_shimmer',K['z11b']+.1,.14,1.2);fx('sparkle',K['z12b'],.12,1.);fx('t_chime',K['z13a'],.13,1.);fx('t_shimmer',END-1.2,.10,1.)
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
sf.write('tmp/hraw.wav',out,SR,subtype='FLOAT')
o=subprocess.run(['ffmpeg','-i','tmp/hraw.wav','-af','loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json','-f','null','-'],capture_output=True,text=True).stderr;q=json.loads(o[o.rindex('{'):])
subprocess.run(['ffmpeg','-y','-v','error','-i','tmp/hraw.wav','-af',f"volume={-13.6-float(q['input_i'])}dB,alimiter=limit=0.8:level=false:attack=3:release=80",'-ar','48000','tmp/hmix.wav'],check=True)
o=subprocess.run(['ffmpeg','-i','tmp/hmix.wav','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr;print(re.findall(r'I:\s+(-?[\d.]+) LUFS',o)[-1],'LUFS',re.findall(r'Peak:\s+(-?[\d.]+)',o)[-1],'dBTP')
nb=sosfilt(bp,(ml+mr)/2+f);r=[round(float(db(vb[int(a*SR):int(b*SR)])-db(nb[int(a*SR):int(b*SR)])),1) for a,b in CH];print('声と曲・効果音の差(dB) 最小',min(r),J['cue'][r.index(min(r))][4])
gap=~(on>0);print('声',round(db(v[act]),1),'曲(すき間)',round(db(ml[gap]),1),'効果音(すき間)',round(db(f[gap]),1))
