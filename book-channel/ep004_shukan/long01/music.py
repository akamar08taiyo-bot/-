"""曲：つまびきギターとカリンバと笛の、うきうきした三拍子。声の時刻に合わせて自作 → tmp/music.wav（FluidR3、MITライセンス）"""
import struct,subprocess,json
J=json.load(open('cues.json'));END=J['end'];K={c[4]:c[0] for c in J['cue']};SEC=960;ev=[]
P=dict(gt=(0,24),kal=(1,108),fl=(2,73),bass=(3,32),st=(4,48),glo=(5,9),cl=(6,71));DR=9
def n(i,t,p,d=.2,v=80):
    c=DR if i=='dr' else P[i][0]
    if 0<=t<END:ev.append((int(t*SEC),1,bytes([0x90|c,int(p),max(1,min(127,int(v)))])));ev.append((int(min(END,t+d)*SEC),0,bytes([0x80|c,int(p),0])))
for i,(c,g) in P.items():ev+=[(0,-2,bytes([0xC0|c,g])),(0,-1,bytes([0xB0|c,91,60])),(0,-1,bytes([0xB0|c,10,dict(gt=44,kal=84,fl=74,bass=64,st=40,glo=96,cl=54)[i]]))]
G_=(43,[59,62,67]);C=(48,[60,64,67]);D=(50,[62,66,69]);Em=(40,[59,64,67]);Am=(45,[60,64,69]);Bm=(47,[59,62,66]);D7=(50,[60,66,69])
def waltz(a,b,chs,mel,bpm=186,lead='kal',v=1.,sh=1):
    e=60/bpm;t=a;k=0
    while t<b-.05:
        ch=chs[(k//3)%len(chs)];r=k%3
        if r==0:n('bass',t,ch[0],e*1.6,84*v);n('gt',t,ch[0]+12,e*2,76*v)
        else:[n('gt',t+.012*i,p,e*.9,62*v) for i,p in enumerate(ch[1])]
        n('gt',t+e/2,ch[1][(k+1)%3]+12,e*.6,44*v)
        if sh:n('dr',t,70,.05,(46 if r==0 else 32)*v);r==0 and n('dr',t,36,.1,50*v)
        m=mel[k%len(mel)]
        if m:n(lead,t,m,e*1.2,88*v);n('glo',t,m+12,.2,34*v)
        t+=e;k+=1
t1,a1,w1,w2,k1,k2,k4=[K[i] for i in('t1','a1','w1','w2','k1','k2','k4')]
waltz(0,K['q3'],[G_,D],[79,0,83,86,83,79,74,78,81],210,'cl',1.05)
[n('cl',K['q3']+i*.17,p,.2,84) for i,p in enumerate([74,72,69,66,62])];[n('st',K['q3']+.9,p,1.5,40) for p in(50,57,62)]
[n(i,t1+.05,p,1.4,v) for i,p,v in[('st',43,84),('st',55,80),('st',62,76),('st',67,76),('bass',31,96),('glo',91,70)]];n('dr',t1+.05,49,1.2,58)
waltz(t1+.72,a1-.2,[C,D7],[84,86,88,90,93,95],200,'glo',.95)
waltz(a1-.14,w1-.2,[G_,Em,C,D],[74,0,79,78,0,74,76,0,72,74,0,0],176,'kal',.9)
waltz(w1-.14,w2-.05,[C,D],[79,81,83,84,86,88],200,'fl',.95);[n('st',w1+(w2-w1)*i/5,60+2*i,.5,40+7*i) for i in range(5)]
[n('st',w2,p,1.3,80) for p in(43,55,59,62,67)];n('dr',w2,49,1.2,60);waltz(w2+.06,k1-.15,[G_,C],[91,86,83,88,84,79],200,'glo',1.)
waltz(k1-.14,k2-.1,[Am,D7],[0,76,75,0,76,75,72,0,0],170,'cl',.85)
waltz(k2-.05,k4-.1,[Em,Bm],[71,0,0,74,0,0],176,'kal',.62,0)
waltz(k4-.05,END-.95,[C,G_,D7],[76,79,84,83,79,74,78,81,84],186,'fl',.95)
[n(i,END-.92,p,.9,v) for i,p,v in[('gt',55,80),('gt',62,76),('gt',67,76),('gt',71,76),('bass',43,84),('glo',95,66),('fl',79,60)]]
ev.sort(key=lambda x:(x[0],x[1]));b=b'';p=0
def vl(x):
    o=[x&127];x>>=7
    while x:o.append(x&127|128);x>>=7
    return bytes(o[::-1])
for t,_,m in ev:b+=vl(t-p)+m;p=t
b=b'\0\xff\x51\x03'+(1000000).to_bytes(3,'big')+b+b'\0\xff\x2f\0'
open('tmp/m.mid','wb').write(b'MThd'+struct.pack('>IHHH',6,0,1,SEC)+b'MTrk'+struct.pack('>I',len(b))+b)
subprocess.run('fluidsynth -ni -q -g .6 -r 48000 -F tmp/music.wav /usr/share/sounds/sf2/FluidR3_GM.sf2 tmp/m.mid',shell=True,check=True);print('music',len(ev))
