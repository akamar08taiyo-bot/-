"""声13本を並べ、間を入れ、自作の効果音を足して -14 LUFS に仕上げる。効果音は全部この中で計算して作る（素材の借用なし）。
python3 audio.py measure : 声の実際の長さを測って lines.json の d を更新する / python3 audio.py mix"""
import json, sys, numpy as np, soundfile as sf, subprocess
from scipy.signal import butter, sosfilt, resample_poly
SR=48000; J=json.load(open("lines.json")); L=J["lines"]
def load(i):
    subprocess.run(["ffmpeg","-y","-loglevel","error","-i",f"voice/l{i:02}.mp3","-ac","1","-ar",str(SR),f"tmp/l{i:02}.wav"],check=True)
    x,_=sf.read(f"tmp/l{i:02}.wav"); e=np.convolve(np.abs(x),np.ones(480)/480,"same"); on=np.where(e>max(.004,e.max()*.02))[0]
    a,b=max(0,on[0]-int(.03*SR)),min(len(x),on[-1]+int(.10*SR)); y=x[a:b].copy(); f=int(.012*SR); y[:f]*=np.linspace(0,1,f); y[-f*3:]*=np.linspace(1,0,f*3)
    return y,e[a:b]
if sys.argv[1]=="measure":
    for i,l in enumerate(L):
        y,e=load(i); l["d"]=round(len(y)/SR,3)
        q=e<e.max()*.03; runs=[];s=None
        for k in range(0,len(q),240):
            if q[k] and s is None: s=k
            if not q[k] and s is not None:
                if k-s>.12*SR and s>0: runs.append((round(s/SR,2),round(k/SR,2)))
                s=None
        print(i,l["d"],runs)
        if i==1:   # 「B」と言い始める時刻＝一番長い間の終わり
            m=max(runs,key=lambda r:r[1]-r[0]) if runs else None
            mid=[r for r in runs if .3<r[0]/l["d"]<.8]; l["mid"]=(max(mid,key=lambda r:r[1]-r[0])if mid else m)[1]
    json.dump(J,open("lines.json","w"),ensure_ascii=False,indent=1); sys.exit()
T=json.loads(subprocess.check_output(["node","-e","const d=require('./draw');console.log(JSON.stringify({L:d.L,S:d.S,END:d.END,HOLD:d.HOLD,B:d.BSAY}))"])); S=T["S"]; N=int(T["END"]*SR)
v=np.zeros(N+SR); fx=np.zeros(N+SR); rng=np.random.default_rng(3)
sos=butter(2,75,"hp",fs=SR,output="sos")
ref=[]
for i,l in enumerate(T["L"]):
    y,_=load(i); y=sosfilt(sos,y); r=np.sqrt(np.mean(y[np.abs(y)>.01]**2)); y*=(.105 if i<12 else .075)/r; p=int(l["s"]*SR); v[p:p+len(y)]+=y
def put(t,y,g): p=max(0,int(t*SR)); y=y[:len(fx)-p]; fx[p:p+len(y)]+=y*g
t_=lambda d: np.arange(int(d*SR))/SR
def nz(d,lo,hi): return sosfilt(butter(2,[lo,hi],"bp",fs=SR,output="sos"),rng.standard_normal(int(d*SR)))
def thud(f=70,d=.35): t=t_(d); return np.sin(2*np.pi*(f*t+f*.6*(1-np.exp(-t*28))/28))*np.exp(-t*13)+.5*nz(d,200,900)*np.exp(-t*60)
def tock(f=620): t=t_(.12); return (np.sin(2*np.pi*f*t)+.4*np.sin(2*np.pi*f*2.7*t))*np.exp(-t*55)+.35*nz(.12,1200,4000)*np.exp(-t*120)
def paper(d=.28): t=t_(d); return nz(d,1500,6500)*np.sin(np.pi*t/d)**2
def creak(d=.7): t=t_(d); f=95+14*np.sin(2*np.pi*2.3*t); p=np.cumsum(f)/SR; return (np.mod(p,1)-.5)*np.sin(np.pi*t/d)*(.6+.4*np.sin(2*np.pi*11*t))
def low(d=.7): t=t_(d); return np.sin(2*np.pi*(120*t-45*t*t))*np.sin(np.pi*t/d)
put(0.02,paper(.5),.10); put(T["HOLD"],tock(420),.10)
put(T["L"][1]["s"]-.02,tock(560),.055); put(T["B"]-.02,tock(500),.055)
put(S["pull"],paper(.7),.07)
for k,dt in enumerate((.9,2.0,3.1)): put(S["run"]+dt,thud(74-7*k),.11+.02*k)
put(S["zoom"]+.9,sosfilt(butter(2,1200,"lp",fs=SR,output="sos"),creak(.9)),.06)
put(S["year"],thud(52,.6),.20)
put(T["L"][7]["s"]+3.4,tock(700),.09)
put(S["bb"]+.5,tock(480),.06); put(T["L"][9]["s"]+2.9,thud(66),.13)
put(S["no"]+1.4,low(.5),.07); put(S["third"]+.75,thud(80),.12); 
room=nz(N/SR+1,60,420)[:N+SR]*.0016           # ごく薄い部屋の音。無音の「待ち」では消す
w0,w1=T["L"][1]["e"]+.1,T["L"][2]["s"]-.3; tt=np.arange(len(room))/SR; room*=1-np.clip(np.minimum((tt-w0)/.15,(w1-tt)/.15),0,1)
m=(v+fx+room)[:N]; m[-int(.25*SR):]*=np.linspace(1,0,int(.25*SR)); v=v[:N]
sf.write("tmp/voice.wav",v,SR,subtype="PCM_16"); sf.write("tmp/raw.wav",m,SR,subtype="FLOAT")
import re
o=subprocess.run(["ffmpeg","-i","tmp/raw.wav","-af","acompressor=threshold=-18dB:ratio=2.2:attack=8:release=120,loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json","-f","null","-"],capture_output=True,text=True).stderr
q=json.loads(o[o.rindex("{"):]); 
subprocess.run(["ffmpeg","-y","-loglevel","error","-i","tmp/raw.wav","-af",f"acompressor=threshold=-18dB:ratio=2.2:attack=8:release=120,volume={-14-float(q['input_i'])}dB,alimiter=limit=0.74:level=false:attack=2:release=60","-ar","48000","tmp/mix.wav"],check=True)
print("before",q["input_i"],"END",T["END"])
