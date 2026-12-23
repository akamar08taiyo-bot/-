"""声の大きさを0.02秒ごとに並べて、言葉の出だしを探す: python3 envshow.py kuon2 0 4.2 [kuon2 4.2 8.4 …]"""
import sys,numpy as np,soundfile as sf
from scipy.ndimage import uniform_filter1d
A=sys.argv[1:]
for k,a,b in zip(A[::3],A[1::3],A[2::3]):
    a,b=float(a),float(b);x,s=sf.read(f'voice/real/{k}.wav');e=20*np.log10(np.sqrt(np.maximum(uniform_filter1d(x*x,480),1e-12))+1e-6);print('==',k,a,b)
    for t in np.arange(a,b,.8):print(f'{t:6.2f} '+' '.join(f'{int(-e[min(len(e)-1,int(q*s))]):2d}' for q in np.arange(t,min(b,t+.8),.02)))
