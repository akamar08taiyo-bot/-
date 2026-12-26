import sys,numpy as np,soundfile as sf
x,s=sf.read(sys.argv[1]);T=[float(a) for a in sys.argv[2].split(',')]
for a,b in zip(T[::2],T[1::2]):
    f=[]
    for t in np.arange(a,b-.04,.02):
        w=x[int(t*s):int((t+.04)*s)]
        if np.sqrt(np.mean(w**2))<.02:continue
        w=w*np.hanning(len(w));c=np.correlate(w,w,'full')[len(w)-1:];lo,hi=int(s/500),int(s/120);k=lo+int(c[lo:hi].argmax())
        if c[k]>.5*c[0]:f.append(s/k)
    print(a,b,round(float(np.median(f))) if f else None,'Hz')
