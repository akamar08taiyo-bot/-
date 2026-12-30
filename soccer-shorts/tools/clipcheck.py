#!/usr/bin/env python3
"""Broken or smeared pictures inside the prepared clips (work/photo/set): a run of pictures that is suddenly much softer than its neighbours.
usage: python3 tools/clipcheck.py [clip id ...]      A run of 6 or more pictures: look at it (a gap in the source shows as coarse blocks); 1-3 pictures are the camera man's shake."""
import glob,json,os,sys,numpy as np
from PIL import Image
from scipy.ndimage import laplace
from concurrent.futures import ProcessPoolExecutor
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../work/photo/set/')
def one(k):
    F=sorted(glob.glob(f'{D}{k}_[0-9][0-9][0-9].jpg')); v=[]
    for f in F:
        im=Image.open(f); im.draft('L',(im.width//2,im.height//2)); v.append(laplace(np.asarray(im.convert('L'),float)).var())
    v=np.array(v); 
    if len(v)<4: return k,len(v),[]
    out=[]
    for i in range(len(v)):
        w=np.concatenate([v[max(0,i-20):i],v[i+1:i+21]]); m=np.percentile(w,70)
        if v[i]<.38*m: out.append((i,round(v[i]/m,2)))
    return k,len(v),out
K=[os.path.basename(f)[:-5] for f in glob.glob(D+'*.json')] if len(sys.argv) < 2 else sys.argv[1:]; K=[k for k in K if json.load(open(D+k+'.json')).get('clip')]
if __name__=='__main__':
    with ProcessPoolExecutor(3) as ex:
        for k,n,o in ex.map(one,sorted(K)):
            if o: print(k,n,'frames',o[0][0],'-',o[-1][0],len(o),'worst',min(q[1] for q in o))
    print(len(K),'clips')
