"""声＋自作の曲＋効果音 → tmp/mix.wav（-14 LUFS）。どの言葉でも声が曲・効果音より13dB以上大きくなるようにする（ep003 の仕上げと同じ処理）"""
import json,re,subprocess,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,sosfiltfilt,resample_poly
from scipy.ndimage import uniform_filter1d as uf,maximum_filter1d as mf
J=json.load(open('cues.json'));SR=48000;END=J['end'];N=int(END*SR);CH=[(c[0],c[1]) for c in J['cue']];K={c[4]:c[0] for c in J['cue']};E={c[4]:c[1] for c in J['cue']};o=[K[f'o{i}'] for i in range(9)];OS=o[6]+.44
def rd(p):
    x,r=sf.read(p,always_2d=True);x=x.mean(1);return x if r==SR else resample_poly(x,SR,r)
x=rd('voice/n.wav')[:N];v=np.zeros(N);v[:len(x)]=x
for i,c in enumerate(J['cue']):      # 順位を呼ぶ声は大きめに録れているので、少しだけ下げてそろえる
    if c[3]=='A':v[int((c[0]-.03)*SR):int((c[1]+.05)*SR)]*=.86
act=np.abs(v)>.01;v=v/np.sqrt(np.mean(v[act]**2))*.12
m,_=sf.read('tmp/music.wav',always_2d=True);m=np.pad(m,((0,max(0,N-len(m))),(0,0)))[:N]
lv=np.sqrt(np.maximum(uf(m.mean(1)**2,3*SR),0))+1e-4;m=m*np.clip(.075/lv,.4,2.2)[:,None]**.6
fxs=np.zeros(N+5*SR)
def fx(name,t,g,d=None,rate=1.,fi=0):
    x=rd(f'sfx/{name}.wav');x=x/np.abs(x).max()
    if rate!=1:x=np.interp(np.arange(0,len(x)-1,rate),np.arange(len(x)),x)
    if d:x=x[:int(d*SR)].copy();e=int(min(.2,d/3)*SR);x[-e:]*=np.linspace(1,0,e)
    if fi:e=int(fi*SR);x[:e]*=np.linspace(0,1,e)
    p=int(t*SR);x=x[:len(fxs)-p];fxs[p:p+len(x)]+=x*g
# はじまり
fx('boom',0,.46);fx('hit',0,.24)
fx('t_whip',o[1]-.10,.18);[fx(['s_wood','s_flick'][k%2],o[1]-.03+k*.055,.12,rate=.9+.03*k) for k in range(int((o[2]-o[1])/.055))];fx('t_land',o[2]-.03,.36)
fx('t_whip',o[3]-.12,.18);fx('hit',o[3]-.03,.34);fx('t_land',o[3]-.03,.38);fx('t_land',o[4]-.03,.30,rate=1.1);fx('riser',o[5]-.80,.14,.8,1.3,.25)
fx('boom',o[5]-.03,.58);fx('hit',o[5]-.02,.34);fx('t_shimmer',o[5]+.05,.14,1.1)
pops=lambda t,n,dt,g=.10,r=1.,dr=.1:[fx('t_pop',t+i*dt,g,rate=r+dr*i) for i in range(n)]
fx('t_whip',o[6]-.12,.18);fx('s_page1',o[6]-.09,.22);pops(o[6]+.02,8,.14,.07,1.1,.05);fx('s_stamp',OS,.44)
fx('t_whip',o[7]-.12,.18);fx('s_page2',o[7]-.10,.22);pops(o[7],10,.085,.12,.9,.07);fx('hit',o[8]-.03,.34);fx('t_land',o[8]-.03,.34);fx('t_cheer',o[8]+.02,.10)
# どの本も：ページをめくる → 順位の布が落ちる → 本が出る → 帯がつく
for k in range(10,0,-1):
    r,t=K[f'{k}r'],K[f'{k}t'];fx('page',r-.22,.34);fx('t_whip',r-.18,.10)
    if k>1:fx('t_land',r-.02,.34);fx('t_whip',t-.22,.13,rate=1.2);fx('t_boing',t-.05,.06,rate=1.4);fx('s_slide',K[f'{k}a']-.05,.10);fx('s_flick',K[f'{k}a']+.36,.18)
sw=lambda k,g=.12:fx('t_whip',K[k]-.14,g,rate=1.15)          # 場面がかわる
def rec(k,xs,dt):                                            # 「私のような」→ 花丸
    a,b=K[f'{k}m'],K[f'{k}m3'];fx('s_page2',a-.18,.24);fx('t_land',a-.02,.16,rate=1.4);[fx('t_pop',a+x,.10,rate=1+.1*i) for i,x in enumerate(xs)];fx('s_stamp',b-.03,.38);fx('t_shimmer',b+.05,.12,1.0)
fx('t_boing',K['10a'],.10);pops(K['10a2'],3,.12,.10,.8);fx('t_land',K['10a3']+.02,.24);sw('10b');fx('t_upwind',K['10b']-.02,.24,.8,1.2);fx('t_land',K['10b']+.12,.20,rate=1.3);fx('s_wood',K['10b2'],.20);fx('t_upwind',K['10b3'],.10,.6,.8);fx('t_chime',K['10c']+.02,.12,1.0);fx('t_upwind',K['10c']+.55,.10,.7,1.7)
fx('t_splash',K['9a']-.02,.16);pops(K['9a'],2,.3,.10);fx('t_splash',K['9a2']+.02,.10,rate=.8);[fx('ding',K['9a2']+.45+i*.14,.10,.6,1+.12*i) for i in range(3)]
for h in(K['9b'],K['9b']+.26,K['9b2'],K['9b2']+.3,K['9b2']+.55):fx('t_whip',h,.09,rate=1.4);fx('t_pop',h+.53,.12,rate=1.3)
fx('ding',K['9b3'],.16);fx('t_cheer',K['9b3'],.08,1.0);rec('9',[0,.2,.42,.66],.2)
fx('s_slide',K['8a']+.1,.12);fx('s_stamp',K['8a2']+.22,.34);sw('8b');[fx('t_pop',K['8b']+.02+i*.27,.08,rate=1.5) for i in range(int((K['8c']-K['8b']-.1)/.27))];fx('t_land',K['8b2'],.24);sw('8c');fx('t_steps',K['8c'],.14,K['8d']-K['8c']-.1,1.6);fx('t_pop',K['8c2'],.12);fx('t_boing',K['8d']+.1,.10,rate=1.3);fx('t_upwind',K['8d3']+.42,.18,.6,1.4);pops(K['8d3']+.55,3,.12,.14,.7,.12)
fx('t_steps',K['7a'],.14,K['7a3']-K['7a'],1.5);fx('t_pop',K['7a2'],.14,rate=.8);fx('t_boing',K['7a3']-.02,.14,rate=.8);fx('s_stamp',K['7a3']+.35,.30);fx('t_land',K['7a4']-.03,.28);fx('t_cheer',K['7a4']+.02,.12);sw('7b');[fx('t_tick',K['7b']+i*.5,.12) for i in range(3)];pops(K['7b2'],3,.13,.11,.7);sw('7c');fx('t_pop',K['7c']+.1,.12,rate=.7);pops(K['7c2'],4,.12,.10,.8)
fx('t_steps',K['6a'],.14,K['6b']-K['6a']-.3,1.5);fx('t_pop',K['6a2'],.14);fx('t_land',K['6a3']+.62,.20);sw('6b');[fx('t_tick',K['6b']+i*.415,.20,rate=1 if i%2 else .85) for i in range(4)];fx('l_cricket',K['6b3']+.2,.14,.8);fx('hit',K['6c']-.02,.30);fx('t_boing',K['6c'],.16,rate=.7);rec('6',[i*.16 for i in range(12)],.1)
fx('t_pop',K['5a'],.12);fx('l_coins',K['5a2']-.05,.22,1.5);fx('t_land',K['5a3']+.30,.34);sw('5b');[fx('s_flick',K['5b']+.05+i*.24,.22) for i in range(3)];fx('l_coins',K['5b2'],.14,.8,1.2);sw('5c');[fx('s_flick',K['5c']+.10+i*.30,.22,rate=1+.05*i) for i in range(4)];fx('t_shimmer',K['5c2'],.16,1.1);fx('t_land',K['5c2']-.02,.20,rate=1.3)
[fx(['s_flick','l_paper'][i%2],K['4a']+.1+i*.14,.10,.4,1+.04*i) for i in range(12)];fx('riser',K['4a2']-.25,.10,.7,1.4);fx('hit',K['4a2']+.44,.30);fx('ding',K['4a2']+.46,.14);sw('4b');fx('t_boing',K['4b']+.05,.12,rate=1.2)
[fx('l_knock',K['4b2']+.05+i*.2856,.16,.25,1.3) for i in range(int((K['4b3']-K['4b2']-.1)/.2856)+1)];fx('t_land',K['4b3']-.02,.22,rate=1.4);fx('t_land',K['4b3']+.13,.24,rate=1.3);sw('4c');fx('t_upwind',K['4c2'],.12,.7,.7)
fx('s_slide',K['3a'],.12);fx('ding',K['3a']+.2,.12,.5,1.5);fx('t_boing',K['3a']+.84,.18,rate=.75);fx('s_stamp',K['3a']+.86,.22);sw('3b');fx('t_steps',K['3b2']-.15,.12,.7,1.5);fx('t_pop',K['3b2']+.25,.12)
[(fx('t_whip',K['3b3']+h,.10,rate=1.3),fx('s_wood',K['3b3']+h+.40,.20,rate=1.1)) for h in(0,.22,.42)];sw('3c');fx('t_shimmer',K['3c']+.45,.16,1.2);fx('t_pop',K['3c']+.45,.14,rate=.8);rec('3',[0,.12,.24,.35,.6],.1)
fx('boom',K['2t3']-.02,.34);fx('hit',K['2a']+.02,.24);fx('t_boing',K['2a']+.04,.12,rate=.8);sw('2b');fx('l_paper',K['2b2']-.02,.20,.8);fx('t_land',K['2b2']+.60,.26);sw('2c');fx('t_upwind',K['2c'],.10,.9,.7);fx('t_land',K['2c']+.35,.18,rate=1.2);fx('t_pop',K['2c3']-.02,.20,rate=.7);fx('sparkle',K['2c3'],.18,1.1);fx('t_cheer',K['2c3']+.05,.08)
sw('2d');fx('t_pop',K['2d']+.2,.12);fx('s_stamp',K['2d2']+.40,.28);fx('s_page1',K['2d3']-.12,.28);fx('t_land',K['2d3']-.02,.30);fx('t_steps',K['2d4']-.05,.12,.5,1.6)
# 1位
t=K['1r'];fx('riser',t-.35,.12,.75,1.4);fx('boom',t+.42,.34);t=K['1t'];fx('t_land',t-.02,.36);fx('t_cheer',t+.05,.16);pops(t+.2,6,.11,.06,1.2,.05);fx('s_flick',t+.36,.20)
fx('l_phone',K['1a'],.10,.5);pops(K['1a']+.18,2,.22,.10,1.4);sw('1b');[fx('t_boing',K['1b']+h,.10,rate=.8) for h in(0,.32,.62)];sw('1c');fx('t_upwind',K['1c2']-.02,.20,.9,1.3);pops(K['1c2']+.05,8,.09,.08,1.2,.04);fx('t_chime',K['1c2']+.05,.10,1.0)
sw('1d');fx('s_stamp',K['1d2']+.36,.30);fx('t_land',K['1d3']-.02,.30);fx('sparkle',K['1d3'],.12,.9);fx('t_land',K['1e']-.02,.28);[fx('s_wood',K['1e2']+i*.05,.07,rate=1.2+.05*i) for i in range(7)];fx('hit',K['1e2']+.34,.28);fx('t_cheer',K['1e2']+.36,.14)
a,b=K['z1'],K['z2'];fx('page',a-.22,.30);fx('s_slide',a,.14);fx('t_land',b-.04,.30);fx('ding',b+.02,.16);[fx('t_pop',b+.52+i*.52,.10,rate=.9) for i in range(2)]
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
