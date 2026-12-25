"""曲：ウクレレと口笛の、かけ足の曲（毎分184拍）。句の時刻（cues.json）に合わせて自作 → tmp/music.wav（FluidR3、MITライセンス）"""
import struct,subprocess,json
J=json.load(open('cues.json'));END=J['end'];K={c[3]:c[0] for c in J['cue']};E_={c[3]:c[1] for c in J['cue']};SEC=960;ev=[]
P=dict(uke=(0,24),wh=(1,78),piz=(2,45),bass=(3,32),br=(4,61),glo=(6,9),acc=(7,21),tim=(8,47),mar=(10,12));DR=9
def n(i,t,p,d=.2,v=80):
    c=DR if i=='dr' else P[i][0]
    if 0<=t<END:ev.append((int(t*SEC),1,bytes([0x90|c,int(p),max(1,min(127,int(v)))])));ev.append((int(min(END,t+d)*SEC),0,bytes([0x80|c,int(p),0])))
for i,(c,g) in P.items():ev.append((0,-2,bytes([0xC0|c,g])));ev.append((0,-1,bytes([0xB0|c,91,45])))
for i,p in dict(uke=44,wh=78,piz=84,bass=64,br=56,glo=94,acc=88,mar=40).items():ev.append((0,-1,bytes([0xB0|P[i][0],10,p])))
KICK,SN,CLAP,HAT,TAM,CYM=36,38,39,42,54,49
F=(41,[65,69,72,77]);C=(36,[64,67,72,76]);Dm=(38,[65,69,74,77]);Bb=(34,[65,70,74,77]);Gm=(43,[67,70,74,79]);A7=(45,[64,67,73,76]);C7=(36,[64,67,70,76]);D=(38,[66,69,74,78]);Eb=(39,[67,70,75,79]);G=(43,[67,71,74,79])
def strum(t,ch,v=80,up=0,d=.2):
    for j,p in enumerate(ch[1][::-1] if up else ch[1]):n('uke',t+j*.008,p,d,v-j*3)
def groove(a,b,chs,mel=None,bpm=184,v=1.,lead='wh',up=0):
    e=60/bpm/2;t=a;k=0
    while t<b-.06:
        ch=chs[(k//8)%len(chs)];q=k%8
        if q in(0,3,4,6,7):strum(t,ch,(88 if q in(0,4) else 64)*v,q in(3,7))
        if q in(0,4):n('bass',t,ch[0]+(12 if ch[0]<38 else 0),.2,94*v);n('dr',t,KICK,.1,90*v)
        if q in(2,6):n('dr',t,CLAP,.1,82*v);n('bass',t,ch[0]+7,.14,66*v)
        n('dr',t,HAT,.03,(48 if q%2 else 34)*v)
        m=mel[k%len(mel)] if mel else None
        if m:n(lead,t,m+up,e*1.2,88*v);n('mar',t,m+up-12,.1,52*v)
        t+=e;k+=1
def hit(t,ch,v=112,d=.3,cym=1):
    strum(t,ch,v,0,d)
    for p in ch[1][:3]:n('br',t,p,d,v*.9)
    n('tim',t,ch[0],.4,v);n('bass',t,ch[0]+(12 if ch[0]<38 else 0),d,v);n('dr',t,KICK,.2,118);n('dr',t,SN,.1,92)
    if cym:n('dr',t,CYM,1.,84)
def roll(a,b,v0=36,v1=92):
    t=a
    while t<b:n('dr',t,SN,.03,v0+(v1-v0)*(t-a)/(b-a));t+=.047
def swirl(a,b,ps,dt=.055,v=62):                             # ぐるぐる回る音
    t=a;k=0
    while t<b:n('mar',t,ps[k%len(ps)],.07,v+14*(k%len(ps)==0));k+=1;t+=dt
glo=lambda t,ps,dt=.045,d=.35,v=80:[n('glo',t+k*dt,p,d,v) for k,p in enumerate(ps)]
# 振り回されて：半音でぐるぐる → 問いかけでぴたっ
hit(0,A7,122,.3);swirl(.10,K['a2']+.80,[69,70,72,73,75,73,72,70]);roll(K['a2'],K['a2']+.78);hit(K['a2']+.80,Bb,116,.3,0);swirl(K['a2']+.95,K['b1']-.1,[70,73,77,73],.07,48)
# 本：1100万部
hit(K['b1']-.03,C7,110,.25,0);roll(K['b1']+.1,K['b2']-.04,40,104);hit(K['b2']-.02,F,127,.5);glo(K['b2']+.02,[77,81,84,89,93])
# 高速：かけ足
MEL=[77,None,81,84,None,81,77,None,74,None,77,79,None,77,72,None]
groove(K['b3']-.02,K['b4']-.04,[Dm,Bb],None,184);hit(K['b4']-.02,C,112,.2,0);groove(K['b4']+.143,K['c1']-.06,[C,C7],[84,83,84,86,84,83,84,88],205)
# 3回の「放っておこう」：しずめて → 手を放すとはじける。1回ごとに半音ずつ上がる
def let(a,r,b,lo,hi,mel,tr):
    t=a-.02;k=0
    while t<r-.10:n('piz',t,lo[1][k%3]-12,.1,60);n('bass',t,lo[0]+(12 if lo[0]<38 else 0),.1,54) if k%2==0 else 0;t+=.163;k+=1
    U=lambda ch:(ch[0]+tr,[p+tr for p in ch[1]])
    hit(r-.02,U(hi),122,.25);glo(r,[84+tr,88+tr,91+tr,96+tr],.04);groove(r+.163,b-.10,[U(hi)],[m and m+tr for m in mel],184)
let(K['c1'],K['c3'],K['d1'],Dm,F,[84,81,84,89],0);let(K['d1'],K['d3'],K['e1'],Gm,F,[84,81,84,89],1);let(K['e1'],K['e3'],K['f1'],Dm,F,[84,81,84,89],2)
# その人の自由：ふわっと、口笛
groove(K['f1']-.02,K['f2']-.10,[G,C],[79,None,83,None,86,84,83,None,84,None,88,None,86,84,79,None],184,.8)
roll(K['f2'],K['f3']-.04,34,104);[strum(K['f2']+i*.163,D,70+i*8,i%2) for i in range(int((K['f3']-K['f2']-.05)/.163))]
hit(K['f3']-.02,G,127,.5);glo(K['f3'],[79,83,86,91,95,98]);groove(K['f3']+.326,min(END-.30,K.get('g1',99)-.1),[G,D],[86,83,86,91,None,90,88,86],184)
if 'g1' not in K:hit(END-.62,G,116,.5)
else:
    Am=(45,[64,69,72,76]);Em=(40,[64,67,71,76]);E7=(40,[64,68,71,74]);Cm=(36,[63,67,72,75])
    # 怒る人：のっしのっし → 扉が開いて、8歳
    t=K['g1']-.02;k=0
    while t<K['g4']-.12:n('bass',t,[40,46,40,45][k%4],.2,104);n('br',t,[52,58,52,57][k%4],.18,92);n('tim',t,40,.2,96);n('dr',t,KICK,.1,96);n('dr',t+.163,CLAP,.05,54);t+=.326;k+=1
    roll(K['g3'],K['g4']-.06,34,96);hit(K['g4']-.02,F,124,.3);glo(K['g4'],[89,86,89,86,91],.07);groove(K['g4']+.24,K['g5']-.08,[F,C7],[77,81,84,81,77,81,84,None],184)
    # あなたの仕事じゃない：せかせか → バツ
    x=K['g6']+.60;t=K['g5']-.02;k=0
    while t<x-.10:n('piz',t,[62,69,65,69,62,70,67,70][k%8],.08,82);n('mar',t+.055,[74,77,81,77][k%4],.06,54);n('bass',t,38,.1,72) if k%2==0 else 0;n('dr',t,HAT,.03,44);t+=.163;k+=1
    hit(x,G,122,.3);glo(x+.05,[83,86,91],.05)
    # 離れていった友だち：ゆったり、口笛
    groove(K['h1']-.02,K['h2']+.55,[Am,Dm],[81,None,84,None,83,81,79,None,77,None,81,None,79,77,74,None],168,.72);hit(K['h2']+.66,F,104,.25,0);groove(K['h2']+.82,K['h3']-.08,[F],None,184,.8)
    for i,(k,ch) in enumerate((('h3',F),('h4',G),('h5',C))):hit(K[k]-.02,ch,116,.22,i==2);groove(K[k]+.163,(K['h4'],K['h5'],K['i1'])[i]-.07,[ch],[[81,84],[83,86],[84,88,91,88,84,88,91,96]][i],184)
    # ひとりぼっち：音が減る
    for j,p in enumerate((69,72,76,74,72,71,69)):n('wh',K['i1']+j*.27,p,.26,66)
    for j in range(4):strum(K['i1']+j*.5,Am,44,0,.45);n('bass',K['i1']+j*.5,45-12*(j%2),.4,56)
    # 続きがある → こうしよう
    roll(K['i3'],K['i4']-.05,34,108);hit(K['i4']-.02,C,125,.35);glo(K['i4'],[84,88,91,96,100,103]);groove(K['i4']+.326,K['j1']-.08,[C,G],[84,88,91,None,90,91,95,None],184)
    roll(K['j1'],K['j2']-.05,40,110);[strum(K['j1']+i*.163,D,72+i*10,i%2) for i in range(3)];hit(K['j2']-.02,G,127,.4);glo(K['j2'],[79,83,86,91,95,98])
    groove(K['j2']+.326,K['j4']-.06,[G,Em],[83,86,91,None,90,88,86,83],192);hit(K['j4']-.02,C,116,.2,0);groove(K['j4']+.156,K['j5']-.08,[C,D],[88,91,96,None,95,93,91,88],192);glo(K['j4']+.64,[91,95,98],.05)
    # つらいなら：暗く → 外に出て、ぱっと明るく
    t=K['j5']-.02;k=0
    while t<K['j6']-.06:n('br',t,[51,52][k%2],.14,84);n('bass',t,[39,40][k%2],.12,96);n('dr',t,KICK,.1,84);t+=.134;k+=1
    hit(K['j6']-.02,D,112,.2,0);groove(K['j6']+.156,K['k1']-.12,[D,G],[86,90,93,None,91,93,95,98],192)
    # 縁を切れない人：じわじわ
    t=K['k1']-.02;k=0
    while t<K['z1']-.10:n('piz',t,[57,58,57,56][k%4],.09,72);n('dr',t,HAT,.03,40);t+=.11;k+=1
    hit(K['k2']+.34,E7,104,.15,0);hit(K['k3']-.02,Cm,118,.3);hit(K['k3']+.52,Bb,118,.3);n('tim',K['k3']+.86,43,.5,110);roll(K['k3']+.86,K['z1']-.08,34,92)
    # 本編へ
    hit(K['z1']-.04,F,118,.25);groove(K['z1']+.12,K['z2']-.10,[F,Bb,C],[77,81,84,None,86,84,81,None],192);hit(K['z2']-.03,C,124,.3);glo(K['z2'],[84,88,91,96,100]);groove(K['z2']+.312,END-.48,[C7],[91,88,91,96],192);hit(END-.44,F,122,.4)
ev.sort(key=lambda e:(e[0],e[1]));b=bytearray();last=0
def vl(x):
    o=[x&127];x>>=7
    while x:o.insert(0,x&127|128);x>>=7
    return bytes(o)
for t,_,d in ev:b+=vl(max(0,t-last))+d;last=max(last,t)
b+=b'\x00\xff\x2f\x00';tr=b'\x00\xff\x51\x03'+(500000).to_bytes(3,'big')+bytes(b)
open('tmp/m.mid','wb').write(b'MThd'+struct.pack('>IHHH',6,0,1,480)+b'MTrk'+struct.pack('>I',len(tr))+tr)
subprocess.run('fluidsynth -ni -g 0.6 -r 48000 -F tmp/music.wav /usr/share/sounds/sf2/FluidR3_GM.sf2 tmp/m.mid',shell=True,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
