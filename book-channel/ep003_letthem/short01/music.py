"""曲：ウクレレと口笛。場面の時刻に直接合わせて自作し、FluidR3（MITライセンス）の楽器音で鳴らす → tmp/music.wav"""
import struct,subprocess
END=28.0;TPQ=480;SEC=960;ev=[]
P=dict(uke=(0,24),wh=(1,78),piz=(2,45),bass=(3,32),str=(4,44),harp=(5,46),glo=(6,9),acc=(7,21),vla=(8,48),tim=(10,47));DR=9
def n(i,t,p,d=.3,v=80):
    c=DR if i=='dr' else P[i][0]
    if 0<=t<END:ev.append((int(t*SEC),1,bytes([0x90|c,p,max(1,min(127,int(v)))])));ev.append((int(min(END,t+d)*SEC),0,bytes([0x80|c,p,0])))
def cc(i,t,k,v):ev.append((int(t*SEC),-1,bytes([0xB0|(DR if i=='dr' else P[i][0]),k,int(v)])))
for i,(c,g) in P.items():ev.append((0,-2,bytes([0xC0|c,g])));cc(i,0,91,60)
for i,p in dict(uke=44,wh=78,piz=84,bass=64,str=58,harp=40,glo=92,acc=88,vla=54,tim=64).items():cc(i,0,10,p)
KICK,SN,CLAP,HAT,SHK,TAM,CYM,SNAP=36,38,39,42,70,54,49,37
F=(41,[65,69,72,77]);C=(36,[64,67,72,76]);Dm=(38,[65,69,74,77]);Bb=(34,[65,70,74,77]);Gm=(43,[67,70,74,79]);A7=(45,[64,67,73,76]);Bd=(47,[65,68,71,77])
def strum(t,ch,v=80,up=0,d=.28):
    for j,p in enumerate(ch[1][::-1] if up else ch[1]):n('uke',t+j*.012,p,d,v-j*3)
def groove(a,b,chs,mel,bpm,v=1.,drums=1,lead='wh',oct=12):
    e=60/bpm/2;t=a;k=0
    while t<b-.05:
        ch=chs[(k//8)%len(chs)];q=k%8
        if q in(0,3,4,6):strum(t,ch,(86 if q in(0,4) else 66)*v,q in(3,6))
        if q in(0,4):n('bass',t,ch[0]+(12 if ch[0]<36 else 0),.25,90*v)
        if q in(3,7):n('bass',t,ch[0]+7,.18,66*v)
        if drums:
            n('dr',t,SHK,.05,(42 if q%2 else 28)*v)
            if q in(0,4):n('dr',t,KICK,.1,70*v)
            if q in(2,6):n('dr',t,CLAP if drums>1 else SNAP,.1,(80 if drums>1 else 56)*v)
            if drums>1 and q%2:n('dr',t,TAM,.05,44*v)
        m=mel[k%len(mel)] if mel else None
        if m:n(lead,t,m+oct,e*1.7,84*v);drums>1 and n('glo',t,m+12,.3,56*v)
        t+=e;k+=1
# 0 題名：引っぱり合い → どん
for k in range(8):strum(.02+k*.108,Bd if k%2 else F,64+k*5,k%2,.1);n('piz',.02+k*.108,[53,54][k%2],.1,86)
strum(.90,F,118,0,.9);n('bass',.90,41,.8,115);n('tim',.90,41,.8,110);n('dr',.90,CYM,1,96);n('dr',.90,KICK,.2,118)
for k,p in enumerate([72,74,77,81]):n('wh',1.42+k*.11,p,.13,78)
# 1 のんきな水やり
groove(2.10,4.35,[F,C],[69,None,72,None,77,76,74,None, 72,None,70,69,67,None,None,None],138,.95)
def grab(t,p):
    for d in(0,6,11):n('piz',t,p+d,.12,104);n('uke',t,p+d+12,.18,96)
    n('dr',t,KICK,.1,100)
grab(4.35,53);groove(4.78,6.95,[Dm,Gm],[62,None,65,None,69,None,68,None, 67,None,None,None,65,None,None,None],138,.78)
grab(6.95,55);groove(7.38,9.05,[A7,Bd],[61,None,64,None,67,None,65,None],138,.74);grab(9.05,58)
for k in range(6):n('str',9.05+k*.12,[59,62,65,68,71,74][k],.5,58)
# 2 糸が1本ずつ増える：間の多いピチカート
for i,(t,p) in enumerate([(9.85,50),(11.1,53),(12.92,56),(13.62,59)]):
    n('piz',t,p,.2,100);n('piz',t+.02,p+12,.2,84);n('harp',t,p+24,.6,70);n('str',t,p+12,14.02-t,42+i*8)
for k in range(8):n('bass',10.0+k*.52,[38,41,44,41][k%4],.16,64)
for p in(38,50,56,59,65):n('str',14.06,p,.5,96);n('piz',14.06,p,.2,112)
n('tim',14.06,38,.7,108)
# 3 体が浮く → 花がしおれる
for k in range(10):n('harp',15.42+k*.075,[50,53,56,59,62,65,68,71,74,77][k],.4,58+k*3)
for k in range(9):n('piz',15.75+k*.25,[50,57,51,58,52,59,53,60,54][k],.14,66);n('bass',15.75+k*.25,[38,38,39,39,40,40,41,41,42][k],.14,50)
for p in(56,62,68):n('str',16.62,p,1.35,62)
for t,p,d in((18.22,74,.42),(18.66,72,.42),(19.10,70,.42),(19.54,69,.8)):n('wh',t,p,d,58)
for p in(46,53,62):n('vla',18.22,p,1.0,52)
for p in(45,52,61):n('vla',19.26,p,1.1,54)
# 4 だから、手を… → 息をのむ
for k in range(4):n('tim',20.62+k*.36,38,.2,66+k*9);n('tim',20.74+k*.36,38,.2,48+k*8)
for k in range(12):
    for p in(57,61,64):n('str',20.62+k*.12,p+k//3,.13,34+k*5)
# 5 放す → ぱっと開ける
B=22.16
for k in range(14):n('harp',B+k*.028,[53,57,60,65,69,72,77,81,84,89,93,96,101,105][k],.8,92-k*2)
strum(B,F,124,0,.8);strum(B+.24,F,92,1);strum(B+.48,C,104);n('bass',B,41,.6,116);n('dr',B,CYM,1.6,108);n('dr',B,KICK,.2,120);n('tim',B,41,.6,104)
for p in(53,60,65,69,77):n('vla',B,p,.9,82)
for k,p in enumerate([84,82,81,79,77,76,74]):n('glo',B+.34+k*.085,p,.2,74)
n('dr',23.12,KICK,.2,118);n('bass',23.12,41,.4,112)
groove(23.22,26.72,[F,C,Dm,Bb],[69,72,77,None,76,74,72,None, 67,None,72,None,76,None,74,None, 69,74,77,None,81,79,77,None, 74,None,77,None,82,81,79,None],138,1.08,2)
for a,b,ps in((23.22,24.95,(53,60,69)),(24.95,26.70,(50,57,65)),):[n('vla',a,p,b-a,50) for p in ps]
for t,ch in((26.72,C),(26.94,F)):strum(t,ch,112,0,.2 if t<26.9 else 1.0);n('bass',t,ch[0],.2 if t<26.9 else .9,104);n('dr',t,KICK,.1,96)
n('dr',26.94,CLAP,.1,92);n('glo',26.94,89,.8,84);n('glo',27.05,93,.8,76);n('wh',26.94,89,.5,70)
ev.sort(key=lambda e:(e[0],e[1]));o=bytearray();l=0
def vl(x):
    b=[x&127];x>>=7
    while x:b.append(x&127|128);x>>=7
    return bytes(b[::-1])
o+=vl(0)+b'\xff\x51\x03'+(500000).to_bytes(3,'big')
for t,_,d in ev:o+=vl(t-l)+d;l=t
o+=vl(SEC)+b'\xff\x2f\x00'
open('tmp/m.mid','wb').write(b'MThd'+struct.pack('>IHHH',6,0,1,TPQ)+b'MTrk'+struct.pack('>I',len(o))+o)
subprocess.run('fluidsynth -ni -g 0.7 -r 48000 -F tmp/music.wav /usr/share/sounds/sf2/FluidR3_GM.sf2 tmp/m.mid',shell=True,check=True,capture_output=True)
