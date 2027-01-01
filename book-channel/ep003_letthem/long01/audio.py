"""声＋自作の曲＋効果音 → tmp/mix.wav（-14 LUFS）。声を最優先：話している間は曲と効果音を下げ、どの言葉でも声が13dB以上大きくなるようにする。声そのものは切り貼りも速さ変更もしない"""
import json,re,subprocess,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,sosfiltfilt,resample_poly
from scipy.ndimage import uniform_filter1d as uf,maximum_filter1d as mf
SR=48000;END=35.9;N=int(END*SR)
# 声の時刻（実測）
CH=[(.22,1.06),(1.4,2.78),(2.98,3.44),(4.0,5.7),(6.44,7.54),(8.02,8.76),(8.94,9.76),(10.26,10.78),(10.9,11.92),(12.66,13.52),(13.8,14.72),(14.86,15.74),(16.58,17.3),(17.5,19.26),(19.44,19.92),(20.5,21.58),(22.2,22.92),(23.74,25.4),(25.68,26.66),(27.32,27.94),(28.52,29.18),(29.72,30.3),(31.16,31.74),(32.18,33.18),(33.66,34.34)]
def rd(p):
    x,r=sf.read(p,always_2d=True);x=x.mean(1);return x if r==SR else resample_poly(x,SR,r)
v=np.zeros(N)
x=rd('voice/open1.wav')[:N];v[:len(x)]+=x
act=np.abs(v)>.01;v=v/np.sqrt(np.mean(v[act]**2))*.12
m,_=sf.read('tmp/music.wav',always_2d=True);m=np.pad(m,((0,max(0,N-len(m))),(0,0)))[:N]
lv=np.sqrt(np.maximum(uf(m.mean(1)**2,3*SR),0))+1e-4;m=m*np.clip(.075/lv,.4,2.2)[:,None]**.6
fxs=np.zeros(N+5*SR)
def fx(name,t,g,d=None,rate=1.,fi=0):
    x=rd(f'../short01/sfx/{name}.wav');x=x/np.abs(x).max()
    if rate!=1:x=np.interp(np.arange(0,len(x)-1,rate),np.arange(len(x)),x)
    if d:x=x[:int(d*SR)].copy();e=int(min(.2,d/3)*SR);x[-e:]*=np.linspace(1,0,e)
    if fi:e=int(fi*SR);x[:e]*=np.linspace(0,1,e)
    p=int(t*SR);x=x[:len(fxs)-p];fxs[p:p+len(x)]+=x*g
fx('upwind',.02,.16,.8,1.6);fx('squeak',1.5,.08,rate=.7);fx('boing',2.96,.24);fx('squeak2',2.96,.16,rate=1.1)
fx('whip',3.62,.14);fx('land',3.9,.22,rate=1.2);fx('whip',6.22,.16);fx('land',6.38,.22,rate=1.3);fx('page',6.66,.16,rate=1.3);fx('land',7.12,.42);fx('squeak2',7.14,.12,rate=.7)
fx('page',7.82,.16,rate=1.2);fx('squeak',8.3,.12,rate=.7);fx('squeak2',8.94,.18,rate=.6);fx('whip',9.96,.14);fx('snip',10.02,.32);fx('upwind',10.4,.10,1.4,1.0,.2);fx('land',10.9,.24)
fx('whip',12.1,.14);[fx('steps',12.3+i*1.2,.14,1.2) for i in range(3)];fx('birds',12.2,.08,3.8,1.,.4)
fx('whip',16.02,.14);fx('page',16.3,.16);fx('boing',16.5,.10);fx('land',17.95,.36);fx('cheer',18.0,.12);[fx('pop',18.0+i*.13,.05,rate=1.1+.08*(i%4)) for i in range(12)];fx('pop',20.44,.22,rate=.8);fx('land',22.17,.36);fx('shimmer',22.2,.14,1.2,1.2)
fx('whip',23.1,.12);fx('steps',23.5,.10,2.0);[fx('pop',25.66+i*.16,.18,rate=1.2-.12*i) for i in range(4)]
fx('whip',26.98,.14);[fx('pop',27.12+i*.05,.07,rate=1.3) for i in range(8)];fx('whip',28.18,.18);fx('land',28.5,.36);fx('squeak2',28.55,.16,.7,.6);fx('whip',29.40,.18,rate=1.1);fx('squeak',29.8,.08,rate=.7)
fx('whip',30.92,.14);fx('upwind',31.2,.16,2.4,.6,.6);fx('land',33.62,.50);fx('squeak2',33.66,.16,rate=.5);fx('land',33.9,.20,rate=.7)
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
nb=sosfilt(bp,(ml+mr)/2+f);r=[round(float(db(vb[int(a*SR):int(b*SR)])-db(nb[int(a*SR):int(b*SR)])),1) for a,b in CH];print('声と曲・効果音の差(dB) 最小',min(r),r)
gap=~(on>0);print('声',round(db(v[act]),1),'曲(すき間)',round(db(ml[gap]),1),'効果音(すき間)',round(db(f[gap]),1))
