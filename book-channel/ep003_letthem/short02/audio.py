"""声＋自作の曲＋効果音 → tmp/mix.wav（-14 LUFS）。どの言葉でも声が曲・効果音より13dB以上大きくなるようにする"""
import json,re,subprocess,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,sosfiltfilt,resample_poly
from scipy.ndimage import uniform_filter1d as uf,maximum_filter1d as mf
J=json.load(open('cues.json'));SR=48000;END=J['end'];N=int(END*SR);CH=[(c[0],c[1]) for c in J['cue']];K={c[3]:c[0] for c in J['cue']};E={c[3]:c[1] for c in J['cue']}
def rd(p):
    x,r=sf.read(p,always_2d=True);x=x.mean(1);return x if r==SR else resample_poly(x,SR,r)
x=rd('voice/n.wav')[:N];v=np.zeros(N);v[:len(x)]=x
rms=lambda a,b:np.sqrt(np.mean(v[int(a*SR):int(b*SR)]**2));md=np.median([rms(a,b) for a,b in CH])
for a,b in CH:                                               # ひそひそ声などの小さい句だけ、少し持ち上げてそろえる
    g=float(np.clip(md*.8/rms(a,b),1,2.2));v[int((a-.03)*SR):int((b+.05)*SR)]*=g
act=np.abs(v)>.01;v=v/np.sqrt(np.mean(v[act]**2))*.12
m,_=sf.read('tmp/music.wav',always_2d=True);m=np.pad(m,((0,max(0,N-len(m))),(0,0)))[:N]
lv=np.sqrt(np.maximum(uf(m.mean(1)**2,3*SR),0))+1e-4;m=m*np.clip(.075/lv,.4,2.2)[:,None]**.6
fxs=np.zeros(N+5*SR)
def fx(name,t,g,d=None,rate=1.,fi=0):
    if t<0:t=0
    x=rd(f'sfx/{name}.wav');x=x/np.abs(x).max()
    if rate!=1:x=np.interp(np.arange(0,len(x)-1,rate),np.arange(len(x)),x)
    if d:x=x[:int(d*SR)].copy();e=int(min(.2,d/3)*SR);x[-e:]*=np.linspace(1,0,e)
    if fi:e=int(fi*SR);x[:e]*=np.linspace(0,1,e)
    p=int(t*SR);x=x[:len(fxs)-p];fxs[p:p+len(x)]+=x*g
# 振り回されて：1周ごとに、ぶん！
fx('boom',0,.40);fx('hit',0,.22);[fx('whip',.06+i*.212,.15,rate=.9+.05*(i%4)) for i in range(int(K['b1']/.212)-1)];fx('squeak',.35,.10,rate=.8);fx('squeak2',.95,.10,rate=.8);fx('land',K['a2']+.78,.36)
# 本：1100万部
fx('whip',K['b1']-.20,.18);fx('land',K['b1']+.04,.34);fx('riser',K['b2']-.40,.10,.42,1.6,.15);fx('boom',K['b2']-.03,.46);fx('hit',K['b2']-.02,.26);fx('cheer',K['b2']+.05,.14);[fx('pop',K['b2']+.10+i*.07,.08,rate=1.1+.07*i) for i in range(9)]
# 高速
w=(K.get('p1',K['c1'])-K['b3'])/.15;fx('whip',K['b3']-.18,.18);[fx('l_knock',K['b3']+i*.15,.10,.1,1.6) for i in range(int(w)-1)];fx('page',K['b3']+.1,.12);fx('upwind',K['b4']-.10,.24,1.0,1.4);fx('hit',K['b4']-.03,.30);[fx('tick',K['b3']+i*.25,.12,.2,1.4) for i in range(6)]
if 'p1' in K:
    fx('whip',K['p1']-.18,.16);fx('land',K['p1']+.08,.24);fx('hit',K['p2']-.02,.26);fx('squeak2',K['p2']+.12,.06,.2,.6);[fx('pop',K['p3']+.05+i*.07,.10,rate=.9+.06*i) for i in range(11)];fx('chime',K['p4'],.16,.8);fx('cheer',K['p4']+.05,.12,1.)
    fx('whip',K['s1']-.18,.16);[fx('pop' if i%3 else 'boing',K['s1']+.12+i*(K['s3']-K['s1'])/17,.10,rate=.8+.03*i) for i in range(17)];fx('inflate',K['s2'],.14,.7);fx('hit',K['s3']-.02,.34);fx('land',K['s3']-.02,.34);[fx('squeak',K['s3']+.1+i*.16,.10,.12,.8) for i in range(3)]
    fx('whip',K['s4']-.18,.12);fx('pop',K['s5']-.02,.18,rate=.8);fx('shimmer',K['s6'],.20,.9);fx('chime',K['s6'],.12,.7,.9)
# 放っておこう ×3
fx('whip',K['c1']-.18,.16);fx('boing',K['c1']+.04,.12);fx('squeak',K['c2'],.10,rate=.8)
r=K['c3'];fx('pop',r-.03,.36);fx('hit',r-.02,.26);fx('upwind',r,.24,.8,1.5);fx('land',r+.12,.30);fx('shimmer',r+.1,.10,.7)
fx('whip',K['d1']-.18,.16);fx('inflate',K['d1'],.10,.7);fx('squeak2',K['d2']+.1,.10,rate=.7)
r=K['d3'];fx('hit',r-.02,.28);[fx('l_baby' if 0 else 'squeak2',r+i*.09,.14,.1,1.2+.16*i) for i in range(6)];fx('upwind',r,.24,.7,1.9);fx('land',r+.12,.32);fx('shimmer',r+.1,.10,.6)
fx('whip',K['e1']-.18,.16);fx('boing',K['e1']+.04,.12,rate=.8);fx('squeak',K['e2']+.1,.10,rate=.7)
r=K['e3'];fx('l_crate',r-.03,.26,.5,1.3);fx('hit',r-.02,.34);fx('whip',r,.24,rate=1.3);fx('land',r+.12,.34);fx('chime',r+.40,.18,.8,1.3);fx('cheer',r+.15,.12,.8)
# その人の自由
f=K['f1'];fx('whip',f-.22,.14);fx('birds',f,.10,K['f2']-f,1.,.3);[fx('pop',f-.10+i*.12,.10,rate=.9+.12*i) for i in range(3)];fx('shimmer',f+.78,.12,.9)
# 自分だけ
g=K['f3'];fx('whip',K['f2']-.18,.16);fx('riser',g-.62,.12,.6,1.4,.2);fx('boom',g-.03,.48);fx('hit',g-.02,.30);fx('cheer',g+.05,.18);[fx('pop',g+.03+i*.05,.12,rate=.9+.08*i) for i in range(9)];fx('shimmer',g+.1,.16,1.2)
if 'g1' in K:
    sw=lambda k,g=.15:fx('whip',K[k]-.18,g)                  # 場面がかわる
    sw('g1');[fx('land',K['g1']+i*.326,.26,rate=.75) for i in range(int((K['g4']-K['g1']-.1)/.326)+1)];fx('l_fire',K['g1'],.10,K['g4']-K['g1'],1.,.2);g=K['g4'];fx('l_crate',g-.05,.28,.6,1.1);fx('pop',g+.05,.30);fx('boing',g+.10,.20);fx('l_baby',g+.12,.13,.8);fx('hit',g-.02,.26)
    sw('g7');fx('l_baby',K['g7'],.10,1.1);fx('l_baby',K['g8']+.1,.08,1.0);fx('pop',K['g8'],.22,rate=.8)
    x=K['g6']+.60;sw('g5');fx('land',K['g5']+.02,.24);[fx('s_wood',K['g5']+.1+i*.11,.09,rate=1.5) for i in range(int((x-K['g5']-.2)/.11))];fx('s_stamp',x-.02,.46);fx('hit',x,.26);fx('cheer',x+.1,.10,.7)
    sw('h1');fx('upwind',K['h1'],.14,1.2,.8,.3);fx('squeak',K['h1']+.3,.07,rate=.8);fx('land',K['h2'],.22);fx('s_slide',K['h6']-.04,.26)
    sw('t1');[fx('boing',K['t1']+.1+i*.5,.08,rate=.8+.1*i) for i in range(3)];fx('hit',K['t2']-.02,.28);[(fx('l_crate',K[k]-.05,.30,.5,1.+.1*i),fx('land',K[k]-.03,.40),fx('hit',K[k]-.02,.16+.05*i)) for i,k in enumerate(('t3','t4','t6'))];fx('cheer',K['t6']+.1,.12,.8);fx('l_heart',K['t6']+.15,.12,.6)
    m2=K['h3']+(E['h3']-K['h3'])*.52;v2=K['h5']+(E['h5']-K['h5'])*.42
    for q,r1 in((K['h3'],1.6),(m2,1.2)):fx('page',q-.14,.24);fx('land',q-.02,.26);fx('steps',q,.16,.55,r1)
    sw('h5');fx('s_slide',v2-.05,.28);fx('l_crate',v2+.02,.26,.6,.8);fx('squeak2',v2+.15,.10,.4,.6)
    sw('i1');fx('l_cricket',K['i1']+.1,.12,1.3);fx('l_gust',K['i1'],.10,1.8,.7,.3);fx('squeak2',K['i6']+.05,.08,rate=.6)
    g=K['i4'];sw('i3');fx('riser',g-.40,.10,.4,1.5,.1);fx('page',g-.06,.30);fx('boom',g-.02,.42);fx('shimmer',g,.20,1.0);fx('boing',g+.05,.14,rate=1.2);[fx('pop',g+.05+i*.06,.09,rate=1.1+.08*i) for i in range(8)]
    g=K['j2'];sw('j1');fx('boom',g-.02,.48);fx('hit',g-.02,.32);fx('l_paper',g+.05,.18,.5);fx('cheer',g+.05,.18,.9)
    g=K['m1']+(E['m1']-K['m1'])*.5;sw('m1');[fx('tick',K['m1']+.1+i*.22,.12,.1,1.) for i in range(int((g-K['m1'])/.22))];fx('whip',g-.04,.24);fx('hit',g,.24);fx('cheer',g+.05,.12,.8)
    g=K['j4'];sw('j3');[fx('tick',K['j3']+.05+i*.11,.10,.08,1.6) for i in range(5)];fx('send',g+.03,.28);fx('pop',g+.05,.16,rate=1.1);fx('chime',g+.63,.18,.8);fx('l_heart',g+.65,.14,.6);fx('pop',g+.63,.20,rate=1.4);[fx('l_sparkle',g+.68,.12,.7)]
    g=K['j6'];sw('j5');fx('l_fire',K['j5'],.10,.6);[fx('squeak2',K['j5']+i*.16,.10,.12,.7) for i in range(3)];fx('steps',K['j5'],.16,1.4,1.7);fx('whip',g+.12,.22);fx('birds',g+.4,.12,.9);fx('shimmer',g+.4,.14,.8)
    x=K['l2']+(E['l2']-K['l2'])*.62;g=K['l4'];sw('l1');[fx('tick',K['l1']+.1+i*.2,.10,.1,1.3) for i in range(int((x-K['l1'])/.2))];fx('l_gust',K['l1'],.10,1.2,.8,.2);fx('s_slide',x-.04,.28);fx('hit',x+.05,.22);[fx('l_rope',K['l3']+i*.26,.14,.24,1.2+.1*i) for i in range(int((g-K['l3']-.1)/.26))];fx('riser',g-.55,.12,.55,1.5,.15);fx('boom',g-.02,.46);fx('hit',g-.02,.30);fx('chime',g+.02,.18,.9);fx('cheer',g+.06,.18,1.);[fx('pop',g+.04+i*.09,.14) for i in range(3)]
    c=K['k2']+.34;m1=K['k3']-.03;o1=K['k3']+(E['k3']-K['k3'])*.56;sw('k1');fx('whip',K['k2']-.12,.16);fx('snip',c-.06,.30);fx('hit',c,.34);fx('ding' if 0 else 's_glint',c,.24);[(fx('land',q,.36),fx('hit',q,.22),fx('l_rope',q+.02,.14,.4)) for q in(m1,o1)];fx('boing',E['k3']-.10,.18,rate=.8)
    a,b=K['z1'],K['z2'];sw('z1');fx('s_slide',a,.14);fx('land',a+.12,.26);fx('hit',b-.03,.32);fx('land',b-.03,.32);fx('cheer',b+.05,.14);[fx('pop',b+.05+i*.52,.12,rate=.9) for i in range(3)]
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
nb=sosfilt(bp,(ml+mr)/2+f);r=[round(float(db(vb[int(a*SR):int(b*SR)])-db(nb[int(a*SR):int(b*SR)])),1) for a,b in CH];print('声と曲・効果音の差(dB) 最小',min(r),J['cue'][r.index(min(r))][3])
gap=~(on>0);print('声',round(db(v[act]),1),'曲(すき間)',round(db(ml[gap]),1),'効果音(すき間)',round(db(f[gap]),1))
