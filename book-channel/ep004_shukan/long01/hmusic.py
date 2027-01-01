"""本編の曲：章ごとに楽器と拍子を変えた自作の曲。声の時刻に合わせる → tmp/hmusic.wav（FluidR3、MITライセンス）"""
import struct,subprocess,json
J=json.load(open('hcues.json'));END=J['end'];K={c[4]:c[0] for c in J['cue']};SEC=960;ev=[]
P=dict(gt=(0,24),kal=(1,108),fl=(2,73),bass=(3,32),st=(4,48),glo=(5,9),cl=(6,71),pz=(7,45),pn=(8,0));DR=9
def n(i,t,p,d=.2,v=80):
    c=DR if i=='dr' else P[i][0]
    if 0<=t<END:ev.append((int(t*SEC),1,bytes([0x90|c,int(p),max(1,min(127,int(v)))])));ev.append((int(min(END,t+d)*SEC),0,bytes([0x80|c,int(p),0])))
for i,(c,g) in P.items():ev+=[(0,-2,bytes([0xC0|c,g])),(0,-1,bytes([0xB0|c,91,60])),(0,-1,bytes([0xB0|c,10,dict(gt=44,kal=84,fl=74,bass=64,st=40,glo=96,cl=54,pz=50,pn=70)[i]]))]
G=(43,[59,62,67]);C=(48,[60,64,67]);D=(50,[62,66,69]);Em=(40,[59,64,67]);Am=(45,[60,64,69]);Bm=(47,[59,62,66]);F=(41,[60,65,69]);Bb=(46,[58,62,65]);Dm=(50,[57,62,65]);A7=(45,[61,64,67]);C7=(48,[58,64,67]);Gm=(43,[58,62,67])
def band(a,b,chs,mel,bpm,lead,v=1.,beat=3,comp='gt',sh=1,oct=0):
    """beat拍子。旋律は拍ごと。2回目の繰り返しは別の楽器で重ねて、同じに聞こえないようにする"""
    e=60/bpm;t=a;k=0;L=len(mel)
    while t<b-.06:
        ch=chs[(k//beat)%len(chs)];r=k%beat;rep=(k//L)%2
        if r==0 or(beat==4 and r==2):n('bass',t,ch[0]+(7 if r==2 else 0),e*1.5,(84 if r==0 else 68)*v)
        if r==0:n(comp,t,ch[0]+12,e*1.6,72*v)
        else:[n(comp,t+.012*i,p,e*.8,58*v) for i,p in enumerate(ch[1])]
        n(comp,t+e/2,ch[1][(k+1)%3]+12,e*.5,40*v)
        if sh:
            n('dr',t,70,.05,(44 if r==0 else 30)*v);r==0 and n('dr',t,36,.1,48*v)
            if beat==4 and r in(1,3):n('dr',t,39 if sh>1 else 37,.1,34*v)
        m=mel[k%L]
        if m:n(lead,t,m+oct,e*1.2,88*v);n('glo' if rep else lead,t+(0 if rep else e/2),m+oct+(12 if rep else 0),.2,(40 if rep else 26)*v)
        t+=e;k+=1
def hit(t,ch,v=1.):[n('st',t,p,1.3,78*v) for p in(ch[0],*ch[1])];n('bass',t,ch[0]-12 if ch[0]>43 else ch[0],1.2,94*v);n('glo',t,ch[1][2]+24,1.1,66*v);n('dr',t,49,1.2,54*v)
def pad(a,b,chs,v=.5):
    q=(b-a)/len(chs)
    for i,ch in enumerate(chs):[n('st',a+i*q,p,q*.98,58*v) for p in ch[1]]
k=lambda i,d=-.13:K[i]+d
band(0,k('qb'),[G,D],[79,0,83,86,83,79,74,78,81],210,'cl',1.05);[n('cl',K['qb']+.5+i*.17,p,.2,80) for i,p in enumerate([74,72,69,66,62])]
hit(k('ta'),G);band(k('ta')+.5,k('aa'),[C,D],[84,86,88,90,93,95],200,'glo',.9)
band(k('aa'),k('n1a'),[G,Em,C,D],[74,0,79,78,0,74,76,0,72,74,0,0],180,'kal',.9)
band(k('n1a'),k('n4a'),[C,G,Am,D],[76,79,84,0,83,79,78,0,76,81,84,0,81,78,74,0],184,'fl',1.,4,sh=2);hit(K['n2a'],C,.9)
band(k('n4a'),k('n6a'),[Am,Em],[72,0,0,71,0,0],140,'pn',.62,3,'pz',0);band(k('n6a'),k('w1a'),[C,D],[76,79,84,86,84,81],190,'kal',.9)
band(k('w1a'),k('p1a'),[C,G,Am,D],[79,81,84,83,79,74,76,79,81,78,74,0],196,'fl',.95)
band(k('p1a'),k('m1a'),[Em,C,G,D],[71,0,76,79,78,0,74,71],172,'kal',.85,4,'pz')
# 1 まず、動く：足どり軽い四拍子
hit(k('m1a'),F);band(k('m1a')+.6,k('m2a'),[F,C7],[77,81,84,81],180,'glo',.9,4)
band(k('m2a'),k('m3a'),[Dm,Gm],[69,0,65,0,67,0,62,0],116,'cl',.7,4,'pz',0)
band(k('m3a'),k('m6a'),[F,Bb,Gm,C7],[77,0,81,84,82,0,77,74,79,0,82,86,84,79,76,0],178,'kal',.95,4)
band(k('m6a'),k('m8a'),[F,Dm,Bb,C7],[81,84,0,81,77,0,74,77,82,81,0,77,79,76,72,0],188,'fl',.95,4,sh=2)
band(k('m8a'),k('m11a'),[Dm,Bb,F,C7],[74,77,81,0,82,81,77,0,81,77,72,0,76,79,0,0],170,'pn',.8,4,'pz')
band(k('m11a'),k('m13a'),[F,C7],[84,0,81,79,0,76],160,'cl',.85);band(k('m13a'),k('k1a'),[Bb,F,Gm,C7],[82,86,0,81,84,0,79,82,0,76,79,84],186,'kal',.95)
# 2 くっつける：汽車のような刻み
hit(k('k1a'),C);band(k('k1a')+.6,k('k2a'),[C,G],[76,79,84,79],186,'glo',.9,4)
band(k('k2a'),k('k5a'),[C,Am,F,G],[72,76,79,76,81,79,76,0,77,81,84,81,79,74,71,0],212,'fl',.9,4,'pz',2)
band(k('k5a'),k('k8a'),[Am,F,C,G],[76,0,81,84,0,81,79,0,76,74,0,71],190,'kal',.92)
band(k('k8a'),k('e1a'),[F,G,Em,Am],[81,0,84,81,83,0,79,74,79,0,83,79,84,81,76,0],184,'cl',.9,4)
# 3 環境：やわらかい三拍子
hit(k('e1a'),D);band(k('e1a')+.6,k('e2a'),[D,A7],[78,81,86,81],180,'glo',.9,4)
band(k('e2a'),k('e6a'),[D,G,Em,A7],[78,0,81,83,0,79,76,79,0,73,76,0],168,'pn',.8,3,'pz')
band(k('e6a'),k('e9a'),[Bm,G,D,A7],[74,0,78,79,0,74,78,81,0,76,73,0],186,'kal',.9);band(k('e9a'),k('e11a'),[G,D],[83,81,79,78,0,74],150,'cl',.75,3,'pz',0)
band(k('e11a'),k('c1a'),[D,Bm,G,A7],[81,0,78,83,0,78,79,83,86,85,81,0],172,'fl',.85);band(k('c1a'),k('y1a'),[G,D,Em,A7],[79,83,0,86,81,78,0,74,79,0,76,71,73,76,81,0],186,'kal',.92,4)
band(k('y1a'),k('h1a'),[Am,Dm,G,C],[72,0,76,0,74,0,77,0,79,77,74,0,76,0,72,0],176,'cl',.88,4,'pz')
# 心：子守うた
pad(k('h1a'),k('h5a'),[F,C,Dm,Am,Bb,F],.55);band(k('h1a'),k('h5a'),[F,C,Dm,Am,Bb,F],[81,0,0,79,0,76,77,0,0,76,0,72,74,0,77,81,0,0],108,'kal',.72,3,'pn',0)
band(k('h5a'),k('h7a'),[F,Bb,C7],[84,81,77,82,0,77,79,76,72],150,'fl',.8,3,'gt',0);hit(k('h7b',-.05),F,.8);band(k('h7b')+.4,k('h9a'),[F,Dm,Bb,C7],[81,84,0,89,86,84,81,0,82,0,86,82,84,82,79,0],184,'glo',.88,4)
band(k('h9a'),k('z1a')-.1,[Dm,Bb,F,C7],[74,0,77,81,0,82,81,77,0,79,84,0],150,'pn',.8,3,'pz')
# 終わり：だんだん大きく
[n('st',k('z1a')+(k('z2a')-k('z1a'))*i/8,57+i,.5,38+5*i) for i in range(8)];n('dr',k('z1a'),41,.3,60);band(k('z1a')+.3,k('z2a')-.15,[Am,D],[69,0,72,0,74,0],150,'pz',.6,3,'pz',1)
hit(k('z2a'),G);band(k('z2a')+.4,k('z5a'),[G,D,Em,C],[83,86,91,0,90,86,81,0,83,79,76,0,84,83,79,0],186,'fl',1.,4,sh=2)
band(k('z5a'),k('z7a'),[C,G,Am,D],[79,0,76,83,0,79,81,0,76,78,81,0],176,'kal',.88);band(k('z7a'),k('z10a'),[Em,C,G,D],[71,74,79,0,72,76,79,0,74,79,83,0,78,74,69,0],168,'pn',.78,4,'pz')
band(k('z10a'),k('z11b'),[C,D,Em,D],[76,79,84,0,78,81,86,0,79,83,88,0,86,81,78,0],190,'kal',.95,4,sh=2);pad(k('z11a'),k('z11b'),[C,D],.7)
hit(k('z11b',-.02),G,1.05);pad(k('z11b'),END-1.3,[G,C,D,G],.6);band(k('z11b')+.4,END-1.3,[G,C,Em,D],[91,86,83,86,88,84,79,84,83,79,76,79,81,78,74,78],190,'fl',.98,4,sh=2)
[n(i,END-1.2,p,1.15,v) for i,p,v in[('gt',55,80),('gt',62,76),('gt',67,76),('gt',71,76),('bass',43,84),('glo',95,66),('fl',79,60),('st',62,60)]]
ev.sort(key=lambda x:(x[0],x[1]));b=b'';p=0
def vl(x):
    o=[x&127];x>>=7
    while x:o.append(x&127|128);x>>=7
    return bytes(o[::-1])
for t,_,m in ev:b+=vl(t-p)+m;p=t
b=b'\0\xff\x51\x03'+(1000000).to_bytes(3,'big')+b+b'\0\xff\x2f\0'
open('tmp/hm.mid','wb').write(b'MThd'+struct.pack('>IHHH',6,0,1,SEC)+b'MTrk'+struct.pack('>I',len(b))+b)
subprocess.run('fluidsynth -ni -q -g .6 -r 48000 -F tmp/hmusic.wav /usr/share/sounds/sf2/FluidR3_GM.sf2 tmp/hm.mid',shell=True,check=True);print('music',len(ev))
