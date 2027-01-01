"""声の区切りの時刻と、2本の録音の声の高さ・明るさ・大きさを比べる：python3 voicechk.py a.wav b.wav"""
import sys,soundfile as sf,numpy as np
def segs(p):
    x,s=sf.read(p);h=int(.02*s);r=np.array([20*np.log10(np.sqrt(np.mean(x[i:i+h]**2))+1e-6) for i in range(0,len(x)-h,h)]);o=[];st=None
    for i,k in enumerate(np.append(r>-42,False)):
        if k and st is None:st=i
        if not k and st is not None:
            if o and st*.02-o[-1][1]<.10:o[-1][1]=i*.02
            else:o.append([st*.02,i*.02])
            st=None
    return x,s,[(round(a,2),round(b,2)) for a,b in o if b-a>.05]
def feat(x,s,spans):
    f0=[];cen=[];lv=[]
    for a,b in spans:
        for t in np.arange(a,b-.04,.02):
            w=x[int(t*s):int((t+.04)*s)];e=np.sqrt(np.mean(w**2))
            if e<.02:continue
            lv.append(e);w=w*np.hanning(len(w));c=np.correlate(w,w,'full')[len(w)-1:];lo,hi=int(s/500),int(s/120);k=lo+int(c[lo:hi].argmax())
            if c[k]>.5*c[0]:f0.append(s/k)
            S=np.abs(np.fft.rfft(w));F=np.fft.rfftfreq(len(w),1/s);m=F<8000;cen.append((S[m]*F[m]).sum()/S[m].sum())
    return dict(f0=round(float(np.median(f0))),centroid=round(float(np.median(cen))),rms=round(20*np.log10(float(np.sqrt(np.mean(np.square(lv))))),1))
for p in sys.argv[1:]:
    x,s,o=segs(p);print(p,round(len(x)/s,2),o)
x,s,_=segs('voice/one1.wav');print('1本目 語り手',feat(x,s,[(9.9,20.1),(20.9,27)]))
x,s,_=segs('voice/two1.wav');print('2本目 語り手',feat(x,s,[(0,16.6),(18.6,27.9)]))
