"""曲：場面に合わせて自作した楽譜を、FluidR3（MITライセンス）の楽器音で鳴らす → tmp/music.wav"""
import json,struct,subprocess
J=json.load(open('timing.json'));S=[x['start'] for x in J['turns']];END=J['total'];cut=[0]+[s-.12 for s in S[1:]]+[END]
WA=json.load(open('warp.json'))['anchors'];lin=lambda t,p:next((a[1]+(t-a[0])/(b[0]-a[0])*(b[1]-a[1]) for a,b in zip(p,p[1:]) if t<=b[0]),p[-1][1]+t-p[-1][0])
inv=lambda t:lin(t,[(b,a) for a,b in WA]);KEY=sorted(cut+[3.42,S[6]+2.02,cut[9]+.70,42.14,S[12]+3.2,S[14]+1.52]);MAP=[(k,inv(k)) for k in KEY];mt=lambda t:max(0.,lin(t,MAP))   # 曲は場面の切り替わりと決めの音だけ声に合わせ、その間は一定の速さ
TPQ=480;SEC=960   # 120BPM固定：1秒=960tick（時刻はすべて秒で置く）
P=dict(piz=(0,45),mar=(1,12),glo=(2,9),bass=(3,32),str=(4,48),cel=(5,8),flu=(6,73),clar=(7,71),tuba=(8,58),harp=(10,46),brass=(11,61),pia=(12,0),bsn=(13,70),choir=(14,52));DR=9
ev=[];
def n(i,t,p,d=.3,v=80):
    c=DR if i=='dr' else P[i][0]
    if t<0 or t>=END: return
    d=mt(t+d)-mt(t);t=mt(t)
    ev.append((int(t*SEC),1,bytes([0x90|c,p,max(1,min(127,int(v)))])));ev.append((int((t+d)*SEC),0,bytes([0x80|c,p,0])))
def cc(i,t,k,v): ev.append((int(mt(max(0,t))*SEC),-1,bytes([0xB0|(DR if i=='dr' else P[i][0]),k,v])))
for i,(c,pg) in P.items(): ev.append((0,-2,bytes([0xC0|c,pg])));cc(i,0,91,70);cc(i,0,93,20)
for i,pan in dict(piz=40,mar=84,glo=92,bass=64,str=58,cel=46,flu=76,clar=50,harp=36,brass=80,pia=60,bsn=54).items(): cc(i,0,10,pan)
KICK,SN,CLAP,HAT,SHK,TRI,WB,CYM,TMB,SNAP=36,38,39,42,70,81,77,49,54,37
C=(48,[60,64,67]);Am=(45,[57,60,64]);F=(41,[57,60,65]);G=(43,[55,59,62]);Dm=(50,[57,62,65]);E=(40,[56,59,64]);Em=(40,[55,59,64]);D7=(38,[54,60,62])
def bounce(a,b,ch,mel,bpm=126,v=1.,lead='mar',drums=1,oct=0,second=None):
    e=60/bpm/2;k=0;t=a
    while t<b-.04:
        r,tr=ch[(k//4)%len(ch)];q=k%4
        if q==0:n('bass',t,r,.22,88*v);n('piz',t,r+12,.2,70*v)
        if q==2:n('bass',t,r+7 if r<45 else r-5,.2,74*v)
        if q in(1,3):[n('piz',t,x,.15,62*v) for x in tr]
        if drums:
            if q==0:n('dr',t,KICK,.1,78*v)
            if q==2:n('dr',t,SNAP if drums==1 else CLAP,.1,(58 if drums==1 else 74)*v)
            n('dr',t,SHK,.05,(44 if q%2 else 30)*v)
            if drums==2 and q%2:n('dr',t,TMB,.05,46*v)
        m=mel[k%len(mel)]
        if m:n(lead,t,m+oct,.35,92*v);second and n(second,t,m+oct+12,.35,50*v)
        t+=e;k+=1
R=0
fall=3.42
# 0 とぼけた行進（落ちるたびに一音）→「死ぬ。」で全部止まる
bounce(0,2.5,[C,G,Am,E],[76,R,79,76,74,R,71,R,72,R,76,72,71,R,68,R],bpm=120,lead='clar',second='glo')
for i in range(8): n('mar',2.58+i*.105,[76,73,75,72,74,71,73,70][i],.12,70+i*4)          # 目が回る
n('tuba',fall,28,.7,118);n('tuba',fall,34,.7,100);n('brass',fall,52,.5,104);n('brass',fall,58,.5,104);n('dr',fall,CYM,1,104);n('dr',fall,KICK,.2,120);n('str',fall,40,.6,90)
# 1 ファンファーレ
for t,ps in ((.30,[60,64,67]),(.62,[60,64,67]),(.78,[62,65,71]),(.94,[64,67,72])):[n('brass',cut[1]+t,p,.16 if t<.9 else .5,92) for p in ps]
bounce(cut[1]+1.42,cut[2]-.06,[F,G,C],[81,R,84,81,83,R,86,83,84,R,R,R],lead='mar',second='glo',drums=2)
n('dr',cut[1]+.30,CYM,1,84)
# 2 ぷんぷん行進（低い音）
t=cut[2];k=0;e=60/138/2;rf=[45,R,45,48,R,45,51,50, 45,R,45,48,R,52,51,50]
while t<cut[3]-.05:
    m=rf[k%16]
    if m:n('bsn',t,m,.16,96);n('piz',t,m-12+12,.15,82);n('tuba',t,m-12,.14,66)
    if k%2==0:n('dr',t,KICK if k%4==0 else SN,.1,70 if k%4==0 else 44)
    if k%8==6:[n('piz',t,p,.12,70) for p in(69,72,76)]
    t+=e;k+=1
# 3 手紙が降る：かけ下り
t=cut[3];k=0
while t<cut[4]-.15: n('mar',t,[88,86,84,83,81,80,77,76,74,72,71,69][k%12]-(0 if k<12 else 0),.12,64+8*(k%3==0));k%3==0 and n('piz',t,[45,41,38,40][(k//6)%4],.2,84);t+=.105;k+=1
# 4 伝えたかったのは…：ハープと弦がふくらむ
for i,(r,tr) in enumerate([Am,F,C,G]):
    t=cut[4]+i*.92;[n('str',t,x,1.0,44+7*i) for x in [r]+tr];[n('harp',t+j*.115,(tr+[x+12 for x in tr]+[tr[0]+24,tr[1]+24])[j],.6,60+4*i) for j in range(8)]
t=cut[4]+3.68;[n('str',t,x,1.1,82) for x in(41,53,60,65,69)];[n('harp',t+j*.05,[53,57,60,65,69,72,77,81,84,89,93,96][j],.8,76) for j in range(12)];[n('choir',t+.1,x,1.0,58) for x in(65,69,72)]
# 5–6 工場のベルト：カタカタ回る
bounce(cut[5],cut[6]-.03,[C,Am,F,G],[72,76,79,76,69,72,76,72,65,69,72,69,67,71,74,71],bpm=126,lead='mar',second='cel')
t2=S[6]+2.02;k=0;t=cut[6];e=(t2-.1-cut[6])/16
while k<16: n('mar',t,[60,64,67,72,62,65,69,74,64,67,71,76,65,69,72,77][k]+(k//8)*2,.15,74+k*2);k%2==0 and n('piz',t,[48,50,52,53,54,55,56,56][k//2],.18,84);k%4==0 and n('dr',t,KICK,.1,70);n('dr',t,SHK,.05,40);t+=e;k+=1
[n('mar',t2+.16+i*.055,84-i*2,.1,74-i*2) for i in range(16)];n('tuba',t2+1.05,31,.3,96);n('dr',t2+1.05,KICK,.2,104)
# 7 あせる：速い半音
t=cut[7];k=0
while t<cut[8]-.1: n('piz',t,[57,60,57,61,57,60,57,59][k%8],.09,84);k%2==0 and n('bsn',t,[45,44,45,46][(k//2)%4],.1,86);n('dr',t,WB,.05,60 if k%2 else 78);t+=.1;k+=1
# 8 夜：オルゴールとチェロ
t=cut[8]
for i,(r,ar) in enumerate([(45,[69,72,76,81]),(41,[69,72,77,81]),(38,[69,74,77,81]),(40,[68,71,76,80])]):
    n('str',t,r+12,1.25,46);n('str',t,r+19,1.25,36);[n('cel',t+j*.29,ar[j],.7,72-6*j) for j in range(4)];t+=1.16
# 9 間 → ジャン！
n('str',cut[9],52,.6,34);[n('glo',cut[9]+.30+i*.1,p,.3,60) for i,p in enumerate((76,79,83))]
t=cut[9]+.70;[n('brass',t,p,.55,98) for p in(55,59,62,67)];[n('str',t,p,.8,80) for p in(43,67,71,74,79)];n('dr',t,CYM,1,96);n('dr',t,KICK,.2,110);[n('glo',t+i*.06,p,.4,80) for i,p in enumerate((83,86,91,95))]
# 10 元気いっぱい
bounce(cut[10],cut[11]-.03,[C,F,G,C],[76,79,84,79,81,R,84,81,79,83,86,83,88,R,84,R],bpm=138,lead='mar',second='flu',drums=2,v=1.05)
# 11 天国：合唱と弦、ふたが開く所で主和音
for i,(r,tr) in enumerate([F,G]):
    t=cut[11]+i*.70;[n('str',t,x+12,.9,66) for x in tr];n('str',t,r,.9,60);[n('choir',t,x+12,.9,72) for x in tr];[n('harp',t+j*.085,(tr+[x+12 for x in tr]+[tr[0]+24,tr[1]+24])[j]+12,.6,66) for j in range(8)]
t=42.14;[n('str',t,x,1.8,92) for x in(36,48,60,64,67,72,76)];[n('choir',t,x,1.8,84) for x in(60,64,67,72)];[n('brass',t,x,.9,72) for x in(60,64,67)];n('dr',t,CYM,1.5,88);[n('glo',t+j*.07,[84,88,91,96,100,103,108][j%7],.5,82-3*j) for j in range(12)];[n('harp',t+j*.05,60+[0,4,7,12,16,19,24,28,31,36][j],.9,76) for j in range(10)]
# 12 落ちる直前：止まりかけの時計
for i in range(3): n('dr',cut[12]+i*.42,WB,.05,66-8*i);n('cel',cut[12]+i*.42,[76,72,69][i],.5,60)
for i,(r,ar) in enumerate([(38,[74,77,81]),(40,[71,76,80])]):
    t=S[12]+1.3+i*.9;n('str',t,r+12,1.0,44);n('str',t,r+19,1.0,36);[n('cel',t+j*.28,ar[j],.7,62) for j in range(3)]
tf=S[12]+3.2;[n('mar',tf+i*.05,81-i*2,.1,66-i*2) for i in range(14)]
# 13 旅と再会：いちばん明るい旋律
bounce(cut[13],cut[14]-.03,[C,G,Am,F],[79,R,84,83,81,79,R,74,76,R,84,81,81,79,77,R],bpm=132,lead='flu',second='glo',drums=2,v=1.05)
# 14 いつか→今日！
t2=S[14]+1.52;t=cut[14];k=0;e=60/132/2
while t<t2-.12: n('dr',t,SN,.05,40+8*k);n('piz',t,[55,59,62,65,67,71,74,77][k%8],.12,70+5*k);k%2==0 and n('bass',t,43,.15,84);t+=e;k+=1
for d,ps in ((0,(60,64,67,72)),(.24,(60,64,67,72)),(.48,(64,67,72,76))):[n('brass',t2+d,p,.18 if d<.4 else .4,104) for p in ps];[n('str',t2+d,p+12,.2,84) for p in ps];n('dr',t2+d,KICK,.1,110);n('dr',t2+d,CLAP,.1,90)
n('dr',t2,CYM,1.2,100)
# 15 最後：最初の行進にもどる（くり返し再生でつながる）
bounce(cut[15],END-.72,[F,G,C,Am],[81,R,R,77,79,R,R,74,76,R,79,R,84,R,79,R],bpm=120,lead='clar',second='glo',v=.85)
[n(i,END-.70,p,.12,86) for i,p in(('piz',55),('piz',59),('piz',65),('bass',43),('mar',83))];[n(i,END-.42,p,.2,92) for i,p in(('piz',60),('piz',64),('bass',36),('mar',84),('glo',96))]
# MIDIに書き出し
def vl(x):
    o=[x&127];x>>=7
    while x:o.append(x&127|128);x>>=7
    return bytes(o[::-1])
ev.sort(key=lambda e:(e[0],e[1]));b=vl(0)+b'\xff\x51\x03'+(500000).to_bytes(3,'big');p=0
for t,_,m in ev:b+=vl(t-p)+m;p=t
b+=vl(960)+b'\xff\x2f\x00'
open('tmp/music.mid','wb').write(b'MThd'+struct.pack('>IHHH',6,0,1,TPQ)+b'MTrk'+struct.pack('>I',len(b))+b)
subprocess.run(['fluidsynth','-ni','-q','-g','0.55','-r','48000','-o','synth.reverb.active=1','-o','synth.reverb.room-size=0.55','-o','synth.reverb.level=0.5','-o','synth.reverb.damp=0.35','-F','tmp/music.wav','-T','wav','/usr/share/sounds/sf2/FluidR3_GM.sf2','tmp/music.mid'],check=True)
print(len(ev),'events')
