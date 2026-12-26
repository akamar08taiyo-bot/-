"""曲：マリンバとブラスの、せわしない行進曲。声の時刻（cues.json）に合わせて自作 → tmp/music.wav（FluidR3、MITライセンス）"""
import struct,subprocess,json
J=json.load(open('cues.json'));END=J['end'];K={c[4]:c[0] for c in J['cue']};E={c[4]:c[1] for c in J['cue']};SEC=960;ev=[]
P=dict(mar=(0,12),cla=(1,71),piz=(2,45),bass=(3,32),br=(4,61),tp=(5,56),glo=(6,9),str=(7,48),tim=(8,47),tub=(10,58),xy=(11,13));DR=9
def n(i,t,p,d=.2,v=80):
    c=DR if i=='dr' else P[i][0]
    if 0<=t<END:ev.append((int(t*SEC),1,bytes([0x90|c,int(p),max(1,min(127,int(v)))])));ev.append((int(min(END,t+d)*SEC),0,bytes([0x80|c,int(p),0])))
for i,(c,g) in P.items():ev.append((0,-2,bytes([0xC0|c,g])));ev.append((0,-1,bytes([0xB0|c,91,45])))
for i,p in dict(mar=48,cla=78,piz=84,bass=64,br=54,tp=74,glo=96,str=40,xy=88).items():ev.append((0,-1,bytes([0xB0|P[i][0],10,p])))
KICK,SN,CLAP,HAT,TAM,CYM,WB=36,38,39,42,54,49,76
C=(36,[60,64,67]);G_=(43,[59,62,67]);Am=(45,[60,64,69]);F=(41,[60,65,69]);Dm=(38,[62,65,69]);E7=(40,[59,64,68]);A7=(45,[61,64,67]);D7=(38,[60,66,69]);Bb=(46,[62,65,70]);Eb=(39,[63,67,70]);Fm=(41,[60,65,68])
def groove(a,b,chs,mel,bpm=164,v=1.,lead='mar',up=0,clap=1):
    e=60/bpm/2;t=a;k=0
    while t<b-.06:
        ch=chs[(k//4)%len(chs)];r=k%4
        if r in(0,2):n('bass',t,ch[0]+(7 if r==2 else 0),.16,92*v);n('tub',t,ch[0]+(7 if r==2 else 0),.12,58*v)
        if r in(1,3):[n('piz',t,p,.1,70*v) for p in ch[1]];n('dr',t,HAT,.04,40*v)
        if r==0:n('dr',t,KICK,.1,86*v)
        if r==2 and clap:n('dr',t,CLAP,.1,78*v)
        m=mel[k%len(mel)] if mel else None
        if m:n(lead,t,m+up,e*1.1,92*v);n('xy',t,m+up+12,.1,50*v)
        t+=e;k+=1
def hit(t,ch,v=112,d=.32,cym=1):
    for p in ch[1]:n('br',t,p,d,v);n('tp',t,p+12,d*.8,v*.62)
    n('tim',t,ch[0],.5,v);n('bass',t,ch[0],d,v);n('dr',t,KICK,.2,118);n('dr',t,SN,.1,96);cym and n('dr',t,CYM,1.2,88)
def roll(a,b,v0=40,v1=96):
    k=0;t=a
    while t<b:n('dr',t,SN,.03,v0+(v1-v0)*(t-a)/(b-a));t+=.047;k+=1
# はじまり：0秒から、ドンと出す（太鼓とブラス）
def drum(a,b,v=1.,e=.1667):                                  # 太鼓の刻み
    k=0;t=a
    while t<b:n('tim',t,[40,40,43,40,45,40,43,47][k%8],.14,(96 if k%4==0 else 66)*v);n('dr',t,KICK if k%2==0 else SN,.06,(92 if k%4==0 else 52)*v);t+=e;k+=1
Em=(40,[59,64,67]);Cm=(36,[60,63,67]);Gm=(43,[58,62,67]);Ab=(44,[60,63,68]);Bdim=(47,[59,62,68]);D_=(38,[57,62,66])
o=[K[f'o{i}'] for i in range(9)];OS=o[6]+.44
glo=lambda t,ps,dt=.045,d=.35,v=84:[n('glo',t+k*dt,p,d,v) for k,p in enumerate(ps)]
UP=[84,88,91,96,100]
hit(.0,Am,127,.4)
[n('mar',o[1]-.05+k*.05,60+k,.07,64+k*2) for k in range(int((o[2]-o[1])/.05))];roll(o[1],o[2]-.04,40,104);hit(o[2]-.03,G_,118,.3)          # 本が積み上がる
hit(o[3]-.03,F,127,.45);drum(o[3]+.26,o[4]-.08,.8);hit(o[4]-.03,G_,120,.3,0);drum(o[4]+.26,o[5]-.08,.9);roll(o[4]+.30,o[5]-.06,40,104)
hit(o[5]-.03,C,127,.6);glo(o[5],UP,v=86)
hit(o[6]-.08,C,100,.2,0);roll(o[6]+.12,OS-.04,40,96);hit(OS,F,122,.3);groove(OS+.22,o[7]-.12,[F,G_],[84,None,88,91,88,None,84,None],168,.75,'glo',0)
hit(o[7]-.07,Am,114,.25);[n('xy',o[7]-.01+i*.085,[72,74,76,77,79,81,83,84,86,88][i],.09,84) for i in range(10)];drum(o[7]+.25,o[8]-.08,.7);roll(o[7]+.5,o[8]-.06,40,104)
hit(o[8]-.03,C,127,.5);glo(o[8],[84,88,91,96],.05,.4,88)
# 順位の呼びこみ：小太鼓 → じゃん。本の題名：もう一度、じゃん
def call(k,ch,ch2,mel):
    r,t,a=K[f'{k}r'],K[f'{k}t'],K.get(f'{k}a',0);roll(r-.22,r-.02);hit(r,ch,118,.26);hit(r+.30,ch,98,.2,0);hit(t-.02,ch2,112,.24,0);groove(t+.18,a-.14,[ch2,ch],mel,166,.72)
def pad(a,b,chs,v=56):                                       # 弦をのばす
    w=(b-a)/len(chs)
    for i,ch in enumerate(chs):[n('str',a+i*w,p,w-.02,v) for p in ch[1]];n('bass',a+i*w,ch[0],w*.8,70)
def tick(a,b,dt=.5,v=88):
    k=0
    while a+k*dt<b:n('dr',a+k*dt,WB,.05,v if k%2==0 else v*.7);k+=1
def run(a,b,p0,p1,i='xy',v=80):                              # かけ上がり・かけ下り
    m=max(3,int((b-a)/.07));[n(i,a+k*(b-a)/m,p0+(p1-p0)*k/m,.09,v) for k in range(int(m))]
def rec(k,key):                                              # 「私のような」：同じ短い節（3回とも）
    a,b=K[f'{k}m'],K[f'{k}m3'];hit(a-.04,key,96,.2,0);r=key[1][0]-60;groove(a+.16,b-.10,[key],[84+r,None,81+r,84+r,86+r,None,84+r,None],172,.72,'cla',-12);roll(b-.22,b-.05,40,90);hit(b-.03,key,122,.34);glo(b,[p+r for p in UP]);groove(b+.40,E[f'{k}m3']-.02,[key],[91+r,None,88+r,None],172,.7)
S=lambda ps:[int(round(p)) for p in ps]
# 10位：反応しない練習
call('10',D7,G_,[79,None,83,86,83,None,79,None]);groove(K['10a']-.04,K['10a3']-.06,[Em,Bdim],[None,71,74,None,76,None,74,71],160,.72,'cla',0,0);hit(K['10a3']+.02,Em,100,.2,0);groove(K['10a3']+.24,K['10b']-.14,[Em],[76,None,79,None],160,.66)
for k in range(9):n('str',K['10b']+k*.09,60+k,.1,60+k*6);n('tim',K['10b']+k*.09,43,.08,50+k*6)
hit(K['10b2']-.02,Eb,92,.2,0);groove(K['10b2']+.2,K['10b3']-.05,[Eb],[None,75,79,None],160,.6,clap=0);glo(K['10b3'],[91,87,84,79,75],.09,.4,68);pad(K['10b3']+.1,K['10c']-.08,[Eb],44)
glo(K['10c'],[67,79],.0,1.2,66);groove(K['10c']+.02,E['10c2']+.05,[G_,Eb,Dm,G_],[79,None,None,82,None,None,81,None,None,79,None,None],164,.72,'cla',-12,0)
# 9位：その島のひとたちは
call('9',F,Dm,[74,77,81,77,74,None,77,None]);groove(K['9a']-.04,K['9b']-.14,[Dm,Bb,F,A7],[82,None,81,79,77,None,74,None,77,79,81,None,84,None,None,None],160,.8,'cla',0)
groove(K['9b']-.02,K['9b3']-.10,[Bb,F],[82,None,81,79,77,79,81,None],166,.82);hit(K['9b3']-.02,F,120,.4);glo(K['9b3'],[77,81,84,89]);rec('9',F)
# 8位：スマホ脳
call('8',Fm,Fm,[80,None,77,None]);run(K['8a'],K['8a2'],60,72,'piz');hit(K['8a2']+.22,Fm,112,.26);groove(K['8a2']+.44,K['8b']-.14,[Fm],[80,None,77,None],164,.66)
tick(K['8b'],K['8c']-.2,.27,96);[n('piz',K['8b']+k*.135,[53,65,60,65][k%4],.1,72) for k in range(int((K['8c']-K['8b']-.2)/.135))];hit(K['8b2']+.02,Eb,100,.2,0)
groove(K['8c']-.02,K['8d']-.14,[Fm,Eb],[84,83,84,80,77,None,79,None],184,.82,'xy',0)
pad(K['8d'],K['8d3']+.38,[Fm,Ab,E7],58);[n('piz',K['8d']+k*.183,41+[12,24,19,24][k%4],.1,72) for k in range(int((K['8d3']-K['8d'])/.183))];hit(K['8d3']+.44,C,104,.2,0);[n('piz',K['8d3']+.62+k*.09,72-k,.1,80) for k in range(7)]
# 7位：暇と退屈の倫理学（狩りのラッパ → ねむい → 哲学）
call('7',D7,G_,[79,79,83,79,86,None,83,None]);groove(K['7a']-.04,K['7a3']-.10,[G_,G_,C,D7],[79,79,79,83,86,None,83,None,84,84,84,88,91,None,86,None],176,.86,'tp',-12,0)
run(K['7a3'],K['7a3']+.34,79,67,'cla');hit(K['7a3']+.38,Dm,104,.2,0);hit(K['7a4']-.02,G_,124,.4);glo(K['7a4'],[79,83,86,91,95])
[n('cla',K['7b']+k*.30,p,.32,70) for k,p in enumerate([67,66,65,64,63])];pad(K['7b'],K['7c']-.10,[Cm],44);tick(K['7b'],K['7c']-.1,.5,80);groove(K['7c']-.02,E['7c2']+.05,[Cm,Ab,Dm,G_],[None,72,None,75,None,74,None,71],160,.74,'cla',-12,0)
# 6位：居るのはつらいよ（はりきって行進 → しーん → つらい）
call('6',G_,C,[84,None,88,None,91,None,88,None]);groove(K['6a']-.04,K['6b']-.14,[C,F,G_,C],[84,86,88,None,88,86,84,None,89,88,86,None,88,None,84,None],172,.88,'tp',-12)
tick(K['6b'],K['6c']-.06,.415,100);n('bass',K['6b3'],36,.3,70);n('bass',K['6b3']+.42,36,.3,60);hit(K['6c']-.02,Bdim,122,.34);run(K['6c']+.36,K['6m']-.12,84,60,'xy');rec('6',C)
# 5位：DIE WITH ZERO（お金が飛んでいく → 今しか → 思い出）
call('5',A7,Dm,[74,None,77,81,None,79,77,None]);tick(K['5a'],K['5a2'],.18,70);run(K['5a2']-.02,K['5a3']+.26,96,72,'glo',78);groove(K['5a2'],K['5a3']-.04,[Dm],[74,None,77,None],168,.7);hit(K['5a3']+.30,Dm,122,.34)
groove(K['5b']-.04,K['5c']-.12,[Bb,C,F,F],[82,None,86,89,None,88,86,None,84,None,88,91,89,None,None,None],172,.88);pad(K['5c']-.02,K['5c2']-.06,[Bb,C,Am],62);[n('mar',K['5c']+k*.18,[70,74,77,74,72,76,79,76,69][k%9],.2,74) for k in range(int((K['5c2']-K['5c'])/.18))];hit(K['5c2']-.02,F,120,.44);glo(K['5c2'],[77,81,84,89,93],.06,.5)
# 4位：すごい習慣大百科
call('4',F,Bb,[82,None,86,None,89,None,86,None]);groove(K['4a']-.04,K['4a2']-.12,[Bb,Gm,Eb,F],[82,86,89,86,82,None,79,None,79,82,87,82,81,None,84,None],170,.82);roll(K['4a2']-.10,K['4a2']+.42,40,100);run(K['4a2']-.02,K['4a2']+.44,65,89);hit(K['4a2']+.45,Bb,124,.34)
groove(K['4b']-.04,K['4b2']-.06,[Gm,Eb],[None,74,None,77,None,75,None,72],160,.68,'cla',0,0)
for k in range(int((K['4b3']-K['4b2'])/.1428)):n('dr',K['4b2']+.05+k*.1428,WB,.05,96 if k%2==0 else 70);n('xy',K['4b2']+.05+k*.1428,[77,82][k%2],.08,66)
hit(K['4b3']-.01,F,112,.12,0);hit(K['4b3']+.13,Bb,120,.24);run(K['4c'],K['4c2']+.5,91,70,'glo',70);groove(K['4c']+.02,E['4c3']+.04,[Eb,F,Bb],[None,79,None,82,None,84,None,86],168,.76)
# 3位：弱いロボット（ピコピコ → 手伝う → つながる）
call('3',G_,C,[88,None,88,91,None,88,84,None]);[n('xy',K['3a']+k*.12,[84,91,86,93,84,91][k%6],.07,72) for k in range(6)];groove(K['3a'],K['3a']+.70,[C],[None],160,.6);hit(K['3a']+.84,Fm,104,.26,0);[n('cla',K['3a']+1.05+k*.13,p,.14,76) for k,p in enumerate([68,67,65,63,60])]
groove(K['3b']-.04,K['3c']-.12,[C,Am,F,G_],[84,None,88,91,None,88,84,None,81,84,88,84,86,None,83,None],170,.84);pad(K['3c']-.02,K['3m']-.12,[F,C],66);[n('mar',K['3c']+k*.17,[69,72,77,72,76,79,84,79][k%8],.2,78) for k in range(8)];hit(K['3c']+.50,C,108,.3,0);glo(K['3c']+.52,UP,.07,.5,74);rec('3',C)
# 2位：80代になると〜（重い太鼓 → その続きは明るく）
r=K['2r'];roll(r-.22,r-.02);hit(r,G_,118,.26);hit(r+.30,G_,98,.2,0);hit(K['2t']-.02,Cm,118,.3);drum(K['2t']+.3,K['2t2']-.06,.75);hit(K['2t2']-.02,Ab,108,.24,0);hit(K['2t3']-.02,Cm,122,.24);hit(K['2t3']+.52,Cm,126,.4)
groove(K['2a']-.02,K['2b']-.14,[Cm,G_],[None,75,74,75,None,72,None,None],160,.72,'cla',0,0);pad(K['2b'],K['2b2']+.5,[Ab],52);roll(K['2b2'],K['2b2']+.56,30,92);hit(K['2b2']+.60,Eb,116,.4);glo(K['2b2']+.62,[79,82,87,91])
run(K['2c'],K['2c3']-.10,96,72,'glo',62);pad(K['2c'],K['2c3']-.06,[Ab,Bb],58);hit(K['2c3']-.02,Eb,124,.44);glo(K['2c3'],[87,91,94,99,103])
groove(K['2d']-.04,K['2d2']-.05,[Eb,Cm],[87,None,86,84,82,None,79,None],168,.8);hit(K['2d2']+.42,Ab,96,.18,0);hit(K['2d3']-.02,Bb,120,.3);hit(K['2d4']-.01,Eb,120,.2,0)
# 1位
t=K['1r'];roll(t-.05,t+.36,50,112);hit(t+.42,G_,120,.9)
for k in range(12):n('dr',t+.75+k*.05,SN,.04,60+k*5)
hit(K['1t'],C,127,.5);glo(K['1t'],UP);groove(K['1t']+.18,K['1a']-.12,[C],[84,None,83,84],168,.85)
groove(K['1a']-.02,K['1b']-.12,[Am],[None,72,None,71],150,.62,'cla',0,0);[n('str',K['1b']+k*.12,57+k,.13,54+k*5) for k in range(8)];tick(K['1b'],K['1c']-.1,.24,76);pad(K['1c'],K['1c2']-.06,[Dm,G_],54);roll(K['1c'],K['1c2']-.05,30,96);hit(K['1c2']-.02,C,127,.5);glo(K['1c2'],UP);groove(K['1c2']+.18,K['1d']-.12,[C,F],[84,None,83,84,None,86,88,None],168,.8)
hit(K['1d']-.02,F,104,.18,0);roll(K['1d']+.1,K['1d2'],30,70);hit(K['1d2']+.38,Dm,104,.18,0);hit(K['1d3']-.02,G_,122,.4);glo(K['1d3'],[79,83,86,91])
hit(K['1e']-.02,F,114,.2);roll(K['1e']+.1,K['1e2']+.30,40,100);hit(K['1e2']+.34,C,127,.5);groove(K['1e2']+.52,K['z1']-.12,[C],[88,None,91,None],168,.8)
a,b=K['z1'],K['z2'];groove(a,b-.05,[F,G_,Am,G_],[81,84,None,81,83,86,None,83,84,88,None,84,86,None,83,None],168,.72);hit(b-.02,C,120,.3);hit(b+.36,G_,100,.12,0);hit(b+.54,C,124,.4);glo(b+.54,[84,88,91,96],.05,.4,80)
def vl(x):
    b=[x&127];x>>=7
    while x:b.insert(0,(x&127)|128);x>>=7
    return bytes(b)
ev.sort(key=lambda e:(e[0],e[1]));tr=b'\0\xff\x51\x03'+(500000).to_bytes(3,'big');last=0
for t,_,m in ev:tr+=vl(t-last)+m;last=t
tr+=vl(1900)+b'\xff\x2f\0';open('tmp/m.mid','wb').write(b'MThd'+struct.pack('>IHHH',6,0,1,480)+b'MTrk'+struct.pack('>I',len(tr))+tr)
subprocess.run('fluidsynth -ni -q -g .6 -r 48000 -F tmp/music.wav /usr/share/sounds/sf2/FluidR3_GM.sf2 tmp/m.mid',shell=True,check=True);print('music',len(ev))
