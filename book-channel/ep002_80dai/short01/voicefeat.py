"""声の目安: python3 voicefeat.py nama1 0 4.2 …  高さ（中央・幅）、澄み具合(HNR、大きいほど澄んだ声)、明るさ(重心)"""
import sys,numpy as np,soundfile as sf
def feat(p,a,b):
    x,sr=sf.read(f'voice/real/{p}.wav');x=x[int(a*sr):int(b*sr)];W=2048;f=[];h=[];c=[];wn=np.hanning(W);w=np.fft.irfft(np.abs(np.fft.rfft(wn,2*W))**2)[:W];w/=w[0]
    for i in range(0,len(x)-W,480):
        s=x[i:i+W]
        if np.sqrt(np.mean(s*s))<.03:continue
        s=(s-s.mean())*wn;P=np.abs(np.fft.rfft(s));q=np.fft.rfftfreq(W,1/sr);r=np.fft.irfft(np.abs(np.fft.rfft(s,2*W))**2)[:W];r=r/r[0]/np.maximum(w,.05);lo,hi=int(sr/600),int(sr/110);k=lo+np.argmax(r[lo:hi]);c.append((P*q)[q<8000].sum()/P[q<8000].sum())
        if r[k]>.5:f.append(sr/k);h.append(10*np.log10(min(r[k],.999)/(1-min(r[k],.999))))
    return f'{p:7}{a:6.2f}-{b:5.2f} 高さ{np.median(f):4.0f} 幅{12*np.log2(np.percentile(f,90)/np.percentile(f,10)):5.1f}半音 澄み{np.mean(h):5.1f} 明るさ{np.mean(c):5.0f}'
A=sys.argv[1:]
for k,a,b in zip(A[::3],A[1::3],A[2::3]):print(feat(k,float(a),float(b)))
