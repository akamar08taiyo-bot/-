"""人が話しているような声の見本（冒頭の4文）。加工は最小限：速さも高さも変えず、低い雑音を切り、音量をそろえ、うっすら部屋の響きを足すだけ。
言葉は切り貼りせず、録ったままの息つぎと間を残す。場面のほうを声に合わせる（warp）→ tmp/vr/<名前>.json（動き・口・字幕）と .wav（声＋曲＋効果音）"""
import json,re,subprocess,os,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt
from scipy.ndimage import uniform_filter1d,gaussian_filter1d,maximum_filter1d
from vana import chunks,f0
SR=48000;FPS=24;OLD=json.load(open('timing.json'));END=16.0;os.makedirs('tmp/vr',exist_ok=True)
SC=[[.30,1.87,2.72,3.57,3.99],[4.55,5.12,7.77],[8.25,10.15,11.35,12.75],[13.21,15.51]]   # 場面の時刻
# 名前: (音源, 切り出し(前,後), 語の出だし…終わり, 速さ=高さ)
V=json.load(open('voicereal.json'))
R={}
def raw(k):
    if k not in R:R[k]=sf.read(f'voice/real/{k}.wav')[0]
    return R[k]
def fade(s,a,b): s=s.copy();n,m=int(a*SR),int(b*SR);s[:n]*=np.linspace(0,1,n);s[-m:]*=np.linspace(1,0,m);return s
rng=np.random.default_rng(3);n=int(.16*SR);ir=rng.standard_normal(n)*np.exp(-np.arange(n)/SR/.035);ir[:int(.006*SR)]=0;ir=sosfilt(butter(1,[250,5000],'bp',fs=SR,output='sos'),ir);ir/=np.sqrt((ir**2).sum())
def build(k):
    out=[np.zeros(int(.12*SR))];n=len(out[0]);P=[];T=[]
    for i,(s,a,b,ts,sp,gap) in enumerate(V[k]):
        x=raw(s)[int(a*SR):int(b*SR)]
        if sp!=1:x=np.interp(np.arange(0,len(x)-1,sp),np.arange(len(x)),x)     # テープの回転を変えるのと同じ。つぎはぎの音が出ない
        x=sosfilt(butter(2,80,'hp',fs=SR,output='sos'),x);e=np.sqrt(np.maximum(uniform_filter1d(x*x,480),1e-12));q=e>10**(-38/20);x=fade(x*10**(-20/20)/np.sqrt(np.mean(x[q]**2)),.012,.05)
        P+=[(n/SR+(t-a)/sp,c) for t,c in zip(ts,SC[i])];T.append(dict(i=i,start=round(n/SR+(ts[0]-a)/sp,3),end=round(n/SR+(ts[-1]-a)/sp,3)));z=np.zeros(int(gap*SR));out+=[x,z];n+=len(x)+len(z);print(k,i,s,'高さ',int(f0(x,SR)[0]),T[-1])
    v=np.concatenate(out);v=v+.055*np.convolve(v,ir)[:len(v)];D=len(v)/SR;cs=chunks(v,SR)
    for t in T:t['chunks']=[[max(c[0],t['start']-.02),min(c[1],t['end']+.08)] for c in cs if c[1]>t['start']+.05 and c[0]<t['end']-.05]
    A=[(0,max(0,P[0][1]-P[0][0]))]+P+[(D,END-.03)];xs,ys=zip(*A);assert all(b>a for a,b in zip(xs,xs[1:])) and all(b>a for a,b in zip(ys,ys[1:])),A
    W=np.minimum(gaussian_filter1d(np.interp(np.arange(round(D*FPS))/FPS,xs,ys),3,mode='nearest'),END-.03);d=np.diff(W)*FPS;print(k,'長さ',round(D,2),'動きの速さ',d.min().round(2),'〜',d.max().round(2))
    e=np.sqrt(np.maximum(uniform_filter1d(v*v,480),1e-12));sx=np.interp(np.arange(int(OLD['total']*30))/30,ys,xs);lip=[round(float(min(1,e[int(q*SR):int(q*SR)+1600].max()/.22)),3) if int(q*SR)<len(e)-1 else 0 for q in sx]
    w=dict(total=round(D,3),anchors=[[round(float(a),4),round(float(b),4)] for a,b in A],turns=T,frames=[round(float(x),4) for x in W],lip=lip);json.dump(w,open(f'tmp/vr/{k}.json','w'));sf.write(f'tmp/vr/{k}_v.wav',v,SR,subtype='PCM_16');return w
def mix(k,w):
    """audio.py をそのまま使い、曲と効果音をこの声の時刻に合わせる"""
    m,_=sf.read('tmp/music.wav',always_2d=True);old=json.load(open('warp.json'))['anchors'];b=float(np.interp(END-.03,[a[1] for a in old],[a[0] for a in old]))
    sf.write('tmp/vr/_m.wav',m[:int(b*SR)],SR,subtype='FLOAT');subprocess.run(['ffmpeg','-v','error','-y','-i','tmp/vr/_m.wav','-af',f"atempo={b/w['total']:.4f}",'-ar',str(SR),'-c:a','pcm_f32le',f'tmp/vr/{k}_m.wav'],check=True)
    s=open('audio.py').read().replace("open('warp.json')",f"open('tmp/vr/{k}.json')").replace('voice/voice_b.wav',f'tmp/vr/{k}_v.wav').replace('tmp/music.wav',f'tmp/vr/{k}_m.wav').replace('tmp/raw.wav',f'tmp/vr/{k}_r.wav').replace('tmp/mix.wav',f'tmp/vr/{k}.wav')
    s=s.replace("    p=max(0,int(inv(t)*SR))","    if t>15.9:return\n    p=max(0,int(inv(t)*SR))");exec(compile(s,k,'exec'),{'__name__':'x'});print()
if __name__=='__main__':
    for k in V:mix(k,build(k))
