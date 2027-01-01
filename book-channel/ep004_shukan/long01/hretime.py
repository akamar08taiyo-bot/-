"""本番の声（Kyoko、voice/hon/NN.wav）を台本の字幕に合わせ、間を詰めて少し速くする → voice/hon.wav・hcues.json・hcues.js
声の中身は切り貼りしない。無音のところだけ短くする"""
import json,subprocess,sys,numpy as np,soundfile as sf
from concurrent.futures import ThreadPoolExecutor
from serifu import S,show
from honban import ids
SR=48000;T=float(sys.argv[1]) if len(sys.argv)>1 else 1.07
KA={c[3]:c[1]-c[0] for c in json.load(open('voice/kari.json'))['cue']};ST={i:(s,g) for i,s,g in S}
def sil(x,mn=.05):
    w=int(.01*SR);e=np.sqrt(np.convolve(x**2,np.ones(w*2)/(w*2),'same')[::w]+1e-12);th=max(.003,.035*np.percentile(e,95));q=e<th;o=[];s=None
    for i,b in enumerate(list(q)+[False]):
        if b and s is None:s=i
        if not b and s is not None:
            if (i-s)*.01>=mn:o.append((s*.01,i*.01))
            s=None
    return o,len(q)*.01
def align(n):
    x,_=sf.read(f'voice/hon/{n:02d}.wav');si,L=sil(x);a0=si[0][1] if si and si[0][0]<.02 else 0.;z=si[-1][0] if si and si[-1][1]>L-.03 else L
    si=[s for s in si if s[0]>a0+.05 and s[1]<z-.02];C=[(i+'abcd'[j],j==len(ST[i][0].split('|'))-1) for i in ids[n] for j in range(len(ST[i][0].split('|')))]
    ex=[KA[c] for c,_ in C];sp=sum(s[1]-s[0] for s in si);r=(z-a0-sum(sorted([s[1]-s[0] for s in si])[-(len(C)-1):]))/sum(ex)
    # 動的計画法：字幕の長さの見込みと、文の終わりは長い無音、という2つで切れ目を選ぶ
    M=len(C);B={(-1,-1):(0,None)};lay=[{-1:(0.,None)}]
    for k in range(M-1):
        cur={}
        for j,(s,e) in enumerate(si):
            best=None
            for p,(c,_) in lay[k].items():
                if p>=j:continue
                st=a0 if p<0 else si[p][1];d=s-st
                if d<=.12:continue
                v=c+(np.log(d/(ex[k]*r))/.18)**2+(max(0,.55-(e-s))*9 if C[k][1] else max(0,.12-(e-s))*12)
                if best is None or v<best[0]:best=(v,p)
            if best:cur[j]=best
        lay.append(cur)
    fin=min(((c+(np.log((z-(a0 if p<0 else si[p][1]))/(ex[-1]*r))/.18)**2,p) for p,(c,_) in lay[-1].items()));p=fin[1];ch=[]
    for k in range(M-1,0,-1):ch.append(p);p=lay[k][p][1]
    ch=ch[::-1];st=[a0]+[si[j][1] for j in ch];en=[si[j][0] for j in ch]+[z]
    return x,[(C[k][0],C[k][1],st[k],en[k],(en[k]-st[k])/(ex[k]*r)) for k in range(M)],fin[0]/M,si
if __name__=='__main__':
    with ThreadPoolExecutor(4) as ex:R=list(ex.map(align,range(len(ids))))
    # 6番目のかたまりだけは「日は、好きな」に無音がないので、文字起こしの時刻で決める
    x,A,f,si=R[5];o=96.574694;w=int(.01*SR);lo,hi=int((98.98-o)*SR),int((99.22-o)*SR);e=[np.sqrt(np.mean(x[i:i+w*2]**2)) for i in range(lo,hi,w)];v=(lo+int(np.argmin(e))*w+w)/SR;print('m8の切れ目',round(v+o,2))
    F={'m8a':(96.74-o,v),'m8b':(v,100.49-o),'m9a':(101.28-o,103.86-o),'m10a':(104.67-o,106.50-o),'m11a':(107.34-o,109.40-o)}
    R[5]=(x,[(c,l,*F.get(c,(a,b)),1.) for c,l,a,b,_ in A],0.,si)
    raw={c[0]:(n,c[2],c[3]) for n,(x,A,f,_) in enumerate(R) for c in A};json.dump(raw,open('voice/hon_raw.json','w'))
    for n,(x,A,f,_) in enumerate(R):
        bad=[f'{c[0]}:{c[4]:.2f}' for c in A if not .72<c[4]<1.38]
        print(n,round(f,2),'要確認' if bad else 'ok',bad)
    sub={f'{i}'+'abcd'[j]:show(t) for i,(s,g) in ST.items() for j,t in enumerate(s.split('|'))}
    def stretch(a):
        k,x=a;p,q=f'tmp/h{k}_s.wav',f'tmp/h{k}_t.wav';sf.write(p,x,SR);subprocess.run(['rubberband','-q','-3','-F','-T',str(T),p,q],check=True,stderr=subprocess.DEVNULL);return sf.read(q)[0]
    pcs=[];meta=[]
    for n,(x,A,f,si) in enumerate(R):
        x=x*.12/np.sqrt(np.mean(x[np.abs(x)>.01]**2));y=[];pos=0.;m=[]
        for k,(c,last,s,e,_) in enumerate(A):
            gp=s-A[k-1][3] if k else 9.;gn=A[k+1][2]-e if k<len(A)-1 else 9.
            pre=min(.035,gp/3);post=min(.07,gn*2/3);a=max(0,s-pre);b=min(len(x)/SR,e+post);seg=x[int(a*SR):int(b*SR)].copy()
            cut=[(u,v) for u,v in si if u>s+.05 and v<e-.05 and v-u>.20][::-1]
            for u,v in cut:
                i0,i1=int((u-a+.08)*SR),int((v-a-.08)*SR)
                if i1>i0:h=int(.004*SR);j=seg[i0-h:i0]*np.linspace(1,0,h)+seg[i1-h:i1]*np.linspace(0,1,h);seg=np.concatenate([seg[:i0-h],j,seg[i1:]])
            want=(ST[c[:-1]][1] if last else .13)*T;nx=min(.035,gn/3)
            if pre>.03:h=int(.005*SR);seg[:h]*=np.linspace(0,1,h)
            if post>.06:h=int(.025*SR);seg[-h:]*=np.linspace(1,0,h)
            d=len(seg)/SR;m.append((c,pos+(s-a),pos+d-(b-e)));y.append(seg);pos+=d
            if k<len(A)-1 and gn>.1:g=np.zeros(int(max(0,want-post-nx)*SR));y.append(g);pos+=len(g)/SR
        pcs.append((n,np.concatenate(y)));meta.append(m)
    with ThreadPoolExecutor(4) as ex:Z=list(ex.map(stretch,pcs))
    out=[np.zeros(int(.05*SR))];t=.05;cue=[]
    for n,(z,m) in enumerate(zip(Z,meta)):
        for c,a,b in m:cue.append([round(t+a/T,3),round(t+b/T,3),sub[c],'N',c])
        g=ST[m[-1][0][:-1]][1];g=np.zeros(int(max(0,g-.1)*SR));out+=[z,g];t+=(len(z)+len(g))/SR
    out.append(np.zeros(int(.9*SR)));y=np.concatenate(out);sf.write('voice/hon.wav',y,SR);END=round(len(y)/SR,2)
    open('hcues.js','w').write(f'const END={END},Q='+json.dumps(cue,ensure_ascii=False)+';\nconst QM=Object.fromEntries(Q.map(q=>[q[4],q])),K=i=>{if(!QM[i])throw Error("no cue "+i);return QM[i][0]},Ke=i=>QM[i][1];\n');json.dump({'end':END,'cue':cue},open('hcues.json','w'),ensure_ascii=False,indent=0)
    print('長さ',END,'合図',len(cue),'重なり',[a[4] for a,b in zip(cue,cue[1:]) if a[1]>b[0]])
