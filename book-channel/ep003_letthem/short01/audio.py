"""声＋自作の曲＋効果音 → tmp/mix.wav（-14 LUFS）。声を最優先：話している間は曲と効果音を下げ、どの言葉でも声が13dB以上大きくなるようにする。声そのものは切り貼りも速さ変更もしない"""
import json,re,subprocess,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,sosfiltfilt,resample_poly
from scipy.ndimage import uniform_filter1d as uf,maximum_filter1d as mf
SR=48000;END=66.9;N=int(END*SR)
# 声の時刻（実測）
CH=[(.04,1.88),(2.22,4.96),(5.2,5.82),(6.14,7.36),(7.62,8.32),(8.52,9.64),(9.94,11.94),(12.46,13.52),(13.66,13.86),(14.06,14.84),(15.72,16.38),(16.6,17.14),(17.3,17.48),(18.2,19.12),(19.26,20.08),(20.9,21.48),(21.7,22.0),(22.16,22.62),(23.22,23.98),(24.66,25.52),(25.74,26.92)]
O2=27.35   # 2本目の録音を置く時刻
CH+=[(a+O2,b+O2) for a,b in [(.22,.66),(1.0,3.5),(4.34,4.92),(5.78,6.42),(6.54,8.04),(8.64,9.28),(9.96,11.54),(12.06,14.24),(14.78,15.48),(15.6,16.5),(16.74,18.16),(18.48,18.68),(18.78,19.48),(19.62,20.72),(21.46,22.42),(22.56,23.54)]]
O3=51.3    # 本編へつなぐ終わり
CH+=[(a+O3,b+O3) for a,b in [(.02,.52),(.76,2.1),(2.32,3.92),(4.28,5.34),(5.74,6.42),(6.74,7.46),(7.72,8.38),(9.18,9.66),(10.22,10.94),(11.1,11.84),(12.44,13.1),(13.32,14.08)]]
def rd(p):
    x,r=sf.read(p,always_2d=True);x=x.mean(1);return x if r==SR else resample_poly(x,SR,r)
v=np.zeros(N)
for p,o,d in(('voice/one1.wav',0,99),('voice/two1.wav',O2,O3-O2),('voice/end1.wav',O3,99)):x=rd(p)[:int(d*SR)];o=int(o*SR);x=x[:N-o];v[o:o+len(x)]+=x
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
# 本
fx('whip',27.26,.14);fx('boing',27.5,.12);fx('page',27.62,.10);fx('land',28.86,.36);fx('cheer',28.95,.12);[fx('pop',28.3+i*.13,.05,rate=1.1+.08*(i%4)) for i in range(12)]
fx('pop',31.69,.26,rate=.8);fx('land',31.68,.30);fx('shimmer',31.75,.12,1.4,1.2)
# 2コマ
fx('page',32.92,.20,rate=1.2);fx('whip',34.48,.16);fx('land',35.98,.38);fx('shimmer',36.02,.14,1.4,1.1);[fx('pop',37.32+i*.10,.08,rate=1.0+.1*i) for i in range(5)]
# 携帯 → プール → さそう
fx('whip',39.2,.12);fx('tick',39.4,.10,.9);fx('whip',40.2,.18);fx('splash',40.56,.24);fx('pool',40.7,.10,1.5);fx('squeak',41.3,.05,rate=.8)
fx('pop',42.92,.12,rate=1.2);fx('send',43.46,.26);fx('whip',43.48,.12,rate=1.2);fx('chime',44.02,.13,.9);fx('boing',44.42,.12,rate=1.2)
# ちがう！
fx('whip',45.60,.14);fx('pop',46.2,.10,rate=.8);fx('pop',46.7,.10,rate=.7);fx('whip',47.44,.22,rate=1.2);fx('land',47.53,.38)
# 時計
fx('tick',48.6,.12,.85);fx('squeak2',49.46,.18,.45,.9);fx('pluck',49.90,.26,.7,1.5);fx('pop',49.91,.34);fx('upwind',49.95,.16,1.3,1.4);fx('land',50.22,.28);fx('shimmer',50.24,.16,1.6,1.1)
# 放しても、もどってくる
fx('whip',51.12,.12);[(fx('upwind',g,.16,.6,1.7),fx('pop',g,.12,rate=1.2)) for g in(52.08,52.74)];[(fx('boing',g,.22,rate=r),fx('squeak2',g,.16,rate=1.1)) for g,r in((52.62,1.),(53.32,1.15))]
fx('upwind',53.42,.16,.7,1.6);fx('squeak',54.4,.08,rate=.7);fx('whip',55.40,.18);fx('land',55.54,.26,rate=1.2);fx('chime',55.56,.08,.9)
# 家族と、上司
fx('whip',56.76,.12);[(fx('whip',g-.12,.14),fx('land',g,.32),fx('squeak',g+.05,.12,rate=.8)) for g in(57.98,58.96)]
# にぎる？ 切る？ もうひとつの手
fx('page',60.22,.18,rate=1.2);fx('squeak2',60.5,.12,rate=.6);fx('whip',61.48,.16);fx('snip',62.40,.30)
fx('whip',63.32,.12);fx('shimmer',63.5,.16,2.0);fx('land',65.5,.34);fx('pop',65.52,.24,rate=.8);[fx('pop',65.86+i*.286,.08,rate=1.3) for i in range(3)]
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
