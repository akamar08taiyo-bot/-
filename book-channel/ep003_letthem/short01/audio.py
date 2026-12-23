"""声＋自作の曲＋効果音 → tmp/mix.wav（-14 LUFS）。声を最優先：話している間は曲と効果音を下げ、どの言葉でも声が13dB以上大きくなるようにする。声そのものは切り貼りも速さ変更もしない"""
import json,re,subprocess,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,sosfiltfilt,resample_poly
from scipy.ndimage import uniform_filter1d as uf,maximum_filter1d as mf
SR=48000;END=28.0;N=int(END*SR)
# 声の時刻（実測）
CH=[(.04,1.88),(2.22,4.96),(5.2,5.82),(6.14,7.36),(7.62,8.32),(8.52,9.64),(9.94,11.94),(12.46,13.52),(13.66,13.86),(14.06,14.84),(15.72,16.38),(16.6,17.14),(17.3,17.48),(18.2,19.12),(19.26,20.08),(20.9,21.48),(21.7,22.0),(22.16,22.62),(23.22,23.98),(24.66,25.52),(25.74,26.92)]
def rd(p):
    x,r=sf.read(p,always_2d=True);x=x.mean(1);return x if r==SR else resample_poly(x,SR,r)
v=rd('voice/one1.wav');v=np.pad(v,(0,max(0,N-len(v))))[:N];act=np.abs(v)>.01;v=v/np.sqrt(np.mean(v[act]**2))*.12
m,_=sf.read('tmp/music.wav',always_2d=True);m=np.pad(m,((0,max(0,N-len(m))),(0,0)))[:N]
lv=np.sqrt(np.maximum(uf(m.mean(1)**2,3*SR),0))+1e-4;m=m*np.clip(.075/lv,.4,2.2)[:,None]**.6
fxs=np.zeros(N+5*SR)
def fx(name,t,g,d=None,rate=1.,fi=0):
    x=rd(f'sfx/{name}.wav');x=x/np.abs(x).max()
    if rate!=1:x=np.interp(np.arange(0,len(x)-1,rate),np.arange(len(x)),x)
    if d:x=x[:int(d*SR)].copy();e=int(min(.2,d/3)*SR);x[-e:]*=np.linspace(1,0,e)
    if fi:e=int(fi*SR);x[:e]*=np.linspace(0,1,e)
    p=int(t*SR);x=x[:len(fxs)-p];fxs[p:p+len(x)]+=x*g
# 題名
fx('squeak',.06,.14);fx('squeak',.46,.14,rate=1.15);fx('land',.89,.34);fx('boing',.92,.20);fx('whip',1.94,.20)
# 水やり、風船が来る、にぎる
fx('pour',2.08,.14,2.0,1.1);fx('pop',2.16,.10,rate=.8);fx('upwind',2.12,.10,.7,1.6);fx('land',4.46,.26,rate=1.3)
fx('whip',4.98,.14);fx('pop',5.08,.10,rate=.7);fx('whip',7.40,.14,rate=1.15);fx('pop',7.52,.10,rate=.6)
for t,r in((4.33,1.),(6.93,1.12),(9.03,1.25)):fx('squeak',t,.20,rate=r);fx('pluck',t,.18,.7,r)
# 糸が増える
fx('whip',9.76,.14)
for t,r in((9.87,1.),(11.12,1.12),(12.92,1.25),(13.62,1.4)):fx('pluck',t,.22,.9,r)
fx('squeak2',14.05,.24,rate=.8);fx('land',14.05,.26)
# 体が浮く
fx('whip',15.30,.14);fx('upwind',15.42,.18,1.6,1.0,.2);fx('boing',16.60,.20);fx('squeak',17.3,.10,rate=.8);fx('squeak',18.35,.10,rate=.7);fx('squeak2',19.0,.08,rate=.7)
# 放す
fx('squeak2',21.05,.12,rate=.6);fx('pop',22.155,.40);fx('upwind',22.17,.26,1.6,1.3);fx('shimmer',22.2,.16);fx('whip',22.46,.16);fx('land',23.11,.40)
fx('birds',23.2,.10,4.8,1.,.6);fx('pour',24.95,.13,2.6);fx('shimmer',25.93,.20,2.0,1.1);fx('pop',25.94,.12,rate=1.4)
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
out=np.stack([v+ml+f,v+mr+f],1);e=int(.35*SR);out[-e:]*=np.linspace(1,0,e)[:,None]
sf.write('tmp/raw.wav',out,SR,subtype='FLOAT')
o=subprocess.run(['ffmpeg','-i','tmp/raw.wav','-af','loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json','-f','null','-'],capture_output=True,text=True).stderr;q=json.loads(o[o.rindex('{'):])
subprocess.run(['ffmpeg','-y','-v','error','-i','tmp/raw.wav','-af',f"volume={-13.6-float(q['input_i'])}dB,alimiter=limit=0.8:level=false:attack=3:release=80",'-ar','48000','tmp/mix.wav'],check=True)
o=subprocess.run(['ffmpeg','-i','tmp/mix.wav','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr;print(re.findall(r'I:\s+(-?[\d.]+) LUFS',o)[-1],'LUFS',re.findall(r'Peak:\s+(-?[\d.]+)',o)[-1],'dBTP')
nb=sosfilt(bp,(ml+mr)/2+f);r=[round(float(db(vb[int(a*SR):int(b*SR)])-db(nb[int(a*SR):int(b*SR)])),1) for a,b in CH];print('声と曲・効果音の差(dB) 最小',min(r),r)
gap=~(on>0);print('声',round(db(v[act]),1),'曲(すき間)',round(db(ml[gap]),1),'効果音(すき間)',round(db(f[gap]),1))
