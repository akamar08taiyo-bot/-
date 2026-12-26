"""録音の、声が出ている区間を並べて出す： python3 segs.py r5 [すき間の秒]"""
import sys,soundfile as sf,numpy as np
def segs(f,gap=.09,th=34):
    x,s=sf.read(f'voice/{f}.wav');h=480;n=len(x)//h;e=20*np.log10(np.sqrt((x[:n*h].reshape(n,h)**2).mean(1))+1e-6);on=e>np.percentile(e,99)-th;i=0;out=[]
    while i<n:
        if on[i]:
            j=i
            while j<n and on[j:j+int(gap*100)].any():j+=1
            while not on[j-1]:j-=1
            if j-i>5:out.append((i/100,j/100))
            i=j
        i+=1
    return out
if __name__=='__main__':
    o=segs(sys.argv[1],float(sys.argv[2]) if len(sys.argv)>2 else .09);p=0
    for a,b in o:print(f'{a:.2f}-{b:.2f}({b-a:.2f}) 前{a-p:.2f}',end=' | ');p=b
