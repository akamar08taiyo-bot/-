import numpy as np,soundfile as sf,sys
from scipy.ndimage import uniform_filter1d
def f0(s,sr):
    o=[];W=2048
    for i in range(0,len(s)-W,720):
        f=s[i:i+W]
        if np.sqrt(np.mean(f*f))<.02: continue
        f=f-f.mean();r=np.fft.irfft(np.abs(np.fft.rfft(f*np.hanning(W),2*W))**2)[:W];lo,hi=int(sr/520),int(sr/110);k=lo+np.argmax(r[lo:hi])
        if r[k]>.45*r[0]:o.append(sr/k)
    return (np.median(o),np.percentile(o,10),np.percentile(o,90)) if o else (0,0,0)
def chunks(x,sr,gap=.12,th=-38):
    e=np.sqrt(np.maximum(uniform_filter1d(x*x,480),1e-12));on=np.where(e>10**(th/20))[0];ch=[];a=p=on[0]
    for k in on[1:]:
        if k-p>gap*sr: ch.append([a/sr,p/sr]);a=k
        p=k
    ch.append([a/sr,p/sr]);return [[round(q,2) for q in c] for c in ch if c[1]-c[0]>.04]
if __name__=='__main__':
    x,sr=sf.read(sys.argv[1])
    for a,b in chunks(x,sr): print(a,b,[int(q) for q in f0(x[int(a*sr):int(b*sr)],sr)])
