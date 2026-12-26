"""人が話しているような声の見本（冒頭の4文）。加工は最小限：速さも高さも変えず、低い雑音を切り、音量をそろえ、うっすら部屋の響きを足すだけ。
言葉は切り貼りせず、録ったままの息つぎと間を残す。場面のほうを声に合わせる（warp）→ tmp/vr/<名前>.json（動き・口・字幕）と .wav（声＋曲＋効果音）"""
import json,re,subprocess,os,sys,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt
from scipy.ndimage import uniform_filter1d,gaussian_filter1d,maximum_filter1d
from vana import chunks,f0
SR=48000;FPS=24;OLD=json.load(open('timing.json'));END=16.0        # 最後の場面の終わり（build の中で決める）
SC=[[.30,1.87,2.72,3.57,3.99],[4.55,5.12,7.77],[8.25,10.15,11.35,12.75],[13.21,15.51],[16.07,16.73,19.19,20.06],[20.76,21.57,23.12,23.61],[24.16,25.65,26.46,27.28],[27.85,28.65,29.92],[30.49,32.10,32.84,33.92,34.45],[35.11,35.69,36.5],[37.17,38.92,40.33],[40.90,42.13,43.46],[44.12,45.44,47.25,47.84,48.43],[49.09,50.64,51.64],[52.20,52.87,53.74,53.98],[54.72,56.06,56.57,57.32]]   # 全16文の場面の時刻
# 名前: (音源, 切り出し(前,後), 語の出だし…終わり, 速さ=高さ)
SRC=sys.argv[1] if len(sys.argv)>1 else 'voicereal.json';V=json.load(open(SRC));O='tmp/'+('vr' if SRC=='voicereal.json' else SRC[:-5]);os.makedirs(O,exist_ok=True)   # python3 voicereal.py voicenama.json のように、別の組み合わせも作れる
CUT=[0]+[x['start']-.12 for x in OLD['turns'][1:]]
R={}
def raw(k):
    if k not in R:R[k]=sf.read(f'voice/real/{k}.wav')[0]
    return R[k]
def fade(s,a,b): s=s.copy();n,m=int(a*SR),int(b*SR);s[:n]*=np.linspace(0,1,n);s[-m:]*=np.linspace(1,0,m);return s
rng=np.random.default_rng(3);n=int(.16*SR);ir=rng.standard_normal(n)*np.exp(-np.arange(n)/SR/.035);ir[:int(.006*SR)]=0;ir=sosfilt(butter(1,[250,5000],'bp',fs=SR,output='sos'),ir);ir/=np.sqrt((ir**2).sum())
def build(k):
    global END;l=max(x[6] if len(x)>6 else i for i,x in enumerate(V[k]));END=16.0 if l==3 else (CUT+[OLD['total']])[l+1]
    out=[np.zeros(int(.12*SR))];n=len(out[0]);P=[];T=[];J=[]
    for i,(s,a,b,ts,sp,gap,*sc) in enumerate(V[k]):
        i=sc[0] if sc else i          # 7つ目＝何番目の場面か。とばした場面があれば、そこで絵も曲も飛ぶ
        if T and i!=T[-1]['i']+1:j=n/SR+(ts[0]-a)/sp-.12;P+=[(j-.002,CUT[T[-1]['i']+1]-.03),(j,CUT[i]+.02)];J.append((j,CUT[T[-1]['i']+1],CUT[i]))
        x=raw(s)[int(a*SR):int(b*SR)].copy()
        for u,w_,g in (sc[1] if len(sc)>1 else []):       # 8つ目＝大きすぎる笑い声などを、その時刻だけ下げる [始,終,dB]
            q=np.zeros(len(x));q[max(0,int((u-a)*SR)):int((w_-a)*SR)]=1;x*=10**(g*uniform_filter1d(q,int(.012*SR))/20)
        if sp!=1:x=np.interp(np.arange(0,len(x)-1,sp),np.arange(len(x)),x)     # テープの回転を変えるのと同じ。つぎはぎの音が出ない
        x=sosfilt(butter(2,80,'hp',fs=SR,output='sos'),x);e=np.sqrt(np.maximum(uniform_filter1d(x*x,480),1e-12));q=e>10**(-38/20);x=fade(x*10**(-20/20)/np.sqrt(np.mean(x[q]**2)),.012,.05)
        P+=[(n/SR+(t-a)/sp,c) for t,c in zip(ts,SC[i])];T.append(dict(i=i,start=round(n/SR+(ts[0]-a)/sp,3),end=round(n/SR+(ts[-1]-a)/sp,3)));z=np.zeros(int(gap*SR));out+=[x,z];n+=len(x)+len(z);print(k,i,s,'高さ',int(f0(x,SR)[0]),T[-1])
    v=np.concatenate(out);v=v+.04*np.convolve(v,ir)[:len(v)];D=len(v)/SR;cs=chunks(v,SR)
    for t in T:t['chunks']=[[max(c[0],t['start']-.02),min(c[1],t['end']+.08)] for c in cs if c[1]>t['start']+.05 and c[0]<t['end']-.05]
    A=[(0,max(0,P[0][1]-P[0][0]))]+P+[(D,END-.03)];xs,ys=zip(*A);assert all(b>a for a,b in zip(xs,xs[1:])) and all(b>a for a,b in zip(ys,ys[1:])),A
    t_=np.arange(round(D*FPS))/FPS
    for j,_,_ in J:t_[(t_>j-.002)&(t_<j)]=j-.002      # 飛び目の途中にコマが落ちないように
    W=np.interp(t_,xs,ys);b_=[0]+[int(np.ceil(j*FPS)) for j,_,_ in J]+[len(W)]
    for p,q in zip(b_,b_[1:]):W[p:q]=gaussian_filter1d(W[p:q],3,mode='nearest')
    W=np.minimum(W,END-.03);d=np.diff(W)*FPS;d=d[d<9];print(k,'長さ',round(D,2),'動きの速さ',d.min().round(2),'〜',d.max().round(2))
    e=np.sqrt(np.maximum(uniform_filter1d(v*v,480),1e-12));sx=np.interp(np.arange(int(OLD['total']*30))/30,ys,xs);lip=[round(float(min(1,e[int(q*SR):int(q*SR)+1600].max()/.22)),3) if int(q*SR)<len(e)-1 else 0 for q in sx]
    w=dict(jumps=J,total=round(D,3),anchors=[[round(float(a),4),round(float(b),4)] for a,b in A],turns=T,frames=[round(float(x),4) for x in W],lip=lip);json.dump(w,open(f'{O}/{k}.json','w'));sf.write(f'{O}/{k}_v.wav',v,SR,subtype='PCM_16');return w
def mix(k,w):
    """audio.py をそのまま使い、曲と効果音をこの声の時刻に合わせる"""
    m,_=sf.read('tmp/music.wav',always_2d=True);old=json.load(open('warp.json'))['anchors'];b=float(np.interp(END-.03,[a[1] for a in old],[a[0] for a in old]))
    inv=lambda t:float(np.interp(t,[a[1] for a in old],[a[0] for a in old]))
    for _,c0,c1 in w['jumps'][::-1]:       # とばした場面の分だけ曲も切り、.08秒重ねてつなぐ（後ろから切る）
        p,q,h=int(inv(c0)*SR),int(inv(c1)*SR),int(.08*SR);f=np.linspace(0,1,h)[:,None];m=np.concatenate([m[:p-h],m[p-h:p]*(1-f)+m[q-h:q]*f,m[q:]]);b-=(q-p)/SR
    sf.write(f'{O}/_m.wav',m[:int(b*SR)],SR,subtype='FLOAT');subprocess.run(['ffmpeg','-v','error','-y','-i',f'{O}/_m.wav','-af',f"atempo={b/w['total']:.4f}",'-ar',str(SR),'-c:a','pcm_f32le',f'{O}/{k}_m.wav'],check=True)
    s=open('audio.py').read().replace("open('warp.json')",f"open('{O}/{k}.json')").replace('voice/voice_full.wav',f'{O}/{k}_v.wav').replace('tmp/music.wav',f'{O}/{k}_m.wav').replace('tmp/raw.wav',f'{O}/{k}_r.wav').replace('tmp/mix.wav',f'{O}/{k}.wav')
    s=s.replace("    p=max(0,int(inv(t)*SR))",f"    if t>{END-.1:.2f} or any(c0-.02<=t<c1-.02 for _,c0,c1 in WP['jumps']):return\n    p=max(0,int(inv(t)*SR))");exec(compile(s,k,'exec'),{'__name__':'x'});print()
if __name__=='__main__':
    for k in V:
        w=build(k)
        if k=='full':        # 名前が full＝本番。対応表と声を置くだけ（曲と音のまとめは music.py と audio.py）
            json.dump(w,open('warp.json','w'));subprocess.run(['cp',f'{O}/{k}_v.wav','voice/voice_full.wav'],check=True)
        else:mix(k,w)
