# 声を1文ずつに切り、間を整え、聞き取りやすく整音する。 出力: voice/voice.wav, timing.json
import numpy as np, json
from scipy.io import wavfile
from scipy.signal import butter, sosfilt
SR=48000
sr,x=wavfile.read('voice/raw.wav'); x=x.astype(np.float64)/32768
cuts=[0,4.5,8.35,13.2,16.2,21.2,25.1,29.3,32.4,37.4,39.9,44.2,47.8,53.1,56.7,59.4,62.84]  # 実際の無音の中で切る
turns=[(a,b-a) for a,b in zip(cuts,cuts[1:])]
gap=[.35,.30,.30,.35,.55,.35,.35,.35,.45,.45,.35,.50,.45,.35,.55,1.6]   # 文のあとの間
lead=.25
win=int(.01*SR)
def env(s): return np.sqrt(np.convolve(s*s,np.ones(win)/win,'same')+1e-12)
def eq(s,f,g,q=1.0):
    from math import pi,cos,sin
    A=10**(g/40);w=2*pi*f/SR;al=sin(w)/(2*q)
    b=np.array([1+al*A,-2*cos(w),1-al*A]);a=np.array([1+al/A,-2*cos(w),1-al/A])
    from scipy.signal import lfilter
    return lfilter(b/a[0],a/a[0],s)
out=np.zeros(int(lead*SR)); T=[]
for i,(s,d) in enumerate(turns):
    seg=x[int(s*SR):int((s+d)*SR)].copy(); e=env(seg); on=np.where(e>10**(-33/20))[0]
    a=max(0,on[0]-int(.07*SR)); b=min(len(seg),on[-1]+int(.15*SR)); seg=seg[a:b]
    # 文の中の長すぎる間は0.34秒までに詰める
    e=env(seg)>10**(-36/20); keep=np.ones(len(seg),bool); j=0
    while j<len(seg):
        if not e[j]:
            k=j
            while k<len(seg) and not e[k]: k+=1
            if k-j>.34*SR and k<len(seg): keep[j+int(.17*SR):k-int(.17*SR)]=False
            j=k
        else: j+=1
    # つなぎ目は短くなめらかに
    seg2=seg*1.0; idx=np.where(np.diff(keep.astype(int))!=0)[0]
    for c in idx:
        n=int(.012*SR); lo=max(0,c-n); hi=min(len(seg),c+n); w=np.abs(np.linspace(-1,1,hi-lo)); seg2[lo:hi]*=w
    seg=seg2[keep]
    f=int(.006*SR); seg[:f]*=np.linspace(0,1,f); seg[-f*4:]*=np.linspace(1,0,f*4)
    seg=sosfilt(butter(2,85,'hp',fs=SR,output='sos'),seg)
    seg=eq(seg,260,-1.5,.9); seg=eq(seg,3000,2.5,.8); seg=eq(seg,7500,1.0,1.0)
    # 1文ごとに音量をそろえ、軽く圧縮
    r=env(seg); g=np.where(r>10**(-24/20),(r/10**(-24/20))**(-.45),1.0)
    g=np.convolve(g,np.ones(int(.02*SR))/int(.02*SR),'same'); seg=seg*g
    act=env(seg)>10**(-40/20); seg*=10**(-19.5/20)/np.sqrt(np.mean(seg[act]**2))
    if i==2: seg*=.95
    st=len(out)/SR; out=np.concatenate([out,seg]); en=len(out)/SR
    T.append(dict(i=i,start=round(st,3),end=round(en,3)))
    out=np.concatenate([out,np.zeros(int(gap[i]*SR))])
wavfile.write('voice/voice.wav',SR,(np.clip(out,-1,1)*32767).astype(np.int16))
# 口パク用の音量(30fps)
e=env(out); fps=30; lip=[round(float(min(1,e[int(k/fps*SR):int((k+1)/fps*SR)].max()/.22)),3) for k in range(int(len(out)/SR*fps))]
# 文の中の語のかたまり（間で区切った時刻）
for t in T:
    a,b=int(t['start']*SR),int(t['end']*SR); on=e[a:b]>10**(-38/20); ch=[];j=0
    while j<b-a:
        if on[j]:
            k=j
            while k<b-a and (on[k] or on[k:k+int(.11*SR)].any()): k+=1
            ch.append([round(t['start']+j/SR,2),round(t['start']+k/SR,2)]); j=k
        else: j+=1
    t['chunks']=ch
json.dump(dict(total=round(len(out)/SR,3),turns=T,lip=lip),open('timing.json','w'))
print(round(len(out)/SR,2)); [print(t['i'],t['start'],t['end'],t['chunks']) for t in T]
