import numpy as np
S=0.056444
def parse(fn):
    L=open(fn).read().split('\n'); i=0; names=[];par=[];off=[];ch=[];st=[];ends={}
    while True:
        a=L[i].split()
        if not a: i+=1; continue
        if a[0] in('ROOT','JOINT'):
            names.append(a[1]); par.append(st[-1] if st else -1); cur=len(names)-1
        elif a[0]=='End': cur=-2; endp=st[-1]
        elif a[0]=='{': st.append(cur)
        elif a[0]=='}': st.pop()
        elif a[0]=='OFFSET':
            o=[float(x)*S for x in a[1:4]]
            if cur==-2: ends[names[endp]]=o
            else: off.append(o)
        elif a[0]=='CHANNELS': ch.append(a[2:])
        elif a[0]=='MOTION': break
        i+=1
    n=int(L[i+1].split()[1]); dt=float(L[i+2].split()[-1])
    D=np.array([[float(x) for x in l.split()] for l in L[i+3:i+3+n] if l.strip()])
    return names,np.array(par),np.array(off),ch,ends,D,dt
def ax(c,a):
    a=np.radians(a); q=np.zeros((len(a),4)); q[:,3]=np.cos(a/2); q[:,'XYZ'.index(c)]=np.sin(a/2); return q   # x y z w
def qm(a,b):
    ax_,ay,az,aw=a.T; bx,by,bz,bw=b.T
    return np.stack([aw*bx+ax_*bw+ay*bz-az*by, aw*by-ax_*bz+ay*bw+az*bx, aw*bz+ax_*by-ay*bx+az*bw, aw*bw-ax_*bx-ay*by-az*bz],1)
def qr(q,v):
    u=q[:,:3]; w=q[:,3:4]; v=np.broadcast_to(v,u.shape); t=2*np.cross(u,v); return v+w*t+np.cross(u,t)
def load(fn):
    names,par,off,ch,ends,D,dt=parse(fn); c=0; Q=[];root=None
    for j,cs in enumerate(ch):
        q=np.tile([0,0,0,1.],(len(D),1))
        pos=np.zeros((len(D),3))
        for k in cs:
            v=D[:,c]; c+=1
            if k.endswith('position'): pos['XYZ'.index(k[0])==np.array([[0,1,2]]*len(D))]=v*S
            else: q=qm(q,ax(k[0],v))
        if j==0: root=pos
        Q.append(q)
    return names,par,off,ends,np.array(Q).transpose(1,0,2),root,dt
def fk(names,par,off,Q,root):
    n=len(Q); G=np.zeros((n,len(names),4)); P=np.zeros((n,len(names),3))
    for j in range(len(names)):
        if par[j]<0: G[:,j]=Q[:,j]; P[:,j]=root
        else: G[:,j]=qm(G[:,par[j]],Q[:,j]); P[:,j]=P[:,par[j]]+qr(G[:,par[j]],off[j])
    return G,P
