"""本編ぜんたいの音：声（retime.py が作った voice/n_*.wav）＋曲＋効果音 → tmp/mix.wav。中身の計算は audio.py と同じ。時刻は cues.json から取る"""
import json,os,re
C=json.load(open('cues.json'));CU=C['cue'];q=lambda p,i,j=0:CU[p][i][j][0];z=lambda p,i,j=-1:CU[p][i][j][1];at=lambda p,i,j=0:q(p,i,j)-.22
def mp(L,t):
    if t<=L[0][0]:return L[0][1]+t-L[0][0]
    for (a,b),(c,d) in zip(L,L[1:]):
        if t<c:return b+(t-a)*(d-b)/(c-a)
    return L[-1][1]+t-L[-1][0]
M=lambda t:mp(C['map'],t);O=lambda t:mp(C['omap'],t)
o=open('audio.py').read()
a,b=o.split("fx('upwind',.02",1);op,b=b.split('fxs=fxs[:N]',1)
a=a.replace('END=35.9',f"END={C['end']}").replace("x=rd('voice/open1.wav')[:N];v[:len(x)]+=x","""
for p,t,_d in C['parts']:                          # 録音ごとの大きさだけそろえて置く
    x=rd(f'voice/n_{p}.wav');x=x*(.12/np.sqrt(np.mean(x[np.abs(x)>.01*np.abs(x).max()/.6]**2)));k=int(t*SR);x=x[:N-k];v[k:k+len(x)]+=x""").replace("rd(f'../short01/sfx/{name}.wav')","rd(f'sfx/{name}.wav' if os.path.exists(f'sfx/{name}.wav') else f'../short01/sfx/{name}.wav')")
a=re.sub(r'CH=\[.*?\]\n',"CH=[(s+.03,e-.03) for p in CU for T in CU[p] for s,e,_x,_w in T if e-s>.12]\n",a,count=1,flags=re.S)
exec(a)
# ---------- 出だし ----------
ka,kb=q('k',0,1)-.04,q('k',0,2)-.04;R0=q('m',0)-.70;m0,m1=q('m',0,0)-.03,q('m',0,1)-.03;p0,a_,b_=q('p',0)-.10,q('p',0,1)-.03,q('p',0,2)-.03
fx('land',.0,.56,rate=.6);[fx('pop',.02+i*.06,.16,rate=1.1-.1*i) for i in range(3)];fx('land',ka,.36,rate=.9);fx('upwind',ka+.5,.14,kb-ka-.5,1.2);fx('land',kb,.62,rate=.6);fx('crate',kb,.30,rate=.7);fx('squeak2',kb+.02,.16,rate=.6)
fx('whip',R0-.05,.16);fx('phone',R0+.06,.30,m0-R0-.06);fx('boing',m0,.24);fx('squeak2',m0+.02,.14,rate=.9);fx('squeak',m1,.14,rate=.7);fx('land',m1,.30,rate=.9)
fx('whip',p0-.12,.18);fx('land',p0,.60,rate=.6);fx('squeak2',p0+.03,.20,rate=.5);fx('land',a_,.42,rate=.8);fx('upwind',a_+.1,.18,b_-a_-.1,1.2);fx('land',b_,.70,rate=.55);fx('crate',b_,.40,rate=.6);fx('squeak2',b_+.02,.26,rate=.45);fx('heart',b_+.5,.20,.7)
for k,t in enumerate((q('r',0,0)+.12,q('r',0,1)+.05,q('r',0,2)+.05)):fx('whip',t-.12,.22+.05*k,rate=1.3-.1*k);fx('crate',t,.38+.09*k,rate=1.2-.15*k)
v0,v1=q('v',0,0),q('v',0,1)-.05;fx('page',v0-.30,.18,rate=1.2);fx('crate',v0+.22,.34,rate=1.3);fx('page',v0+.02,.16,rate=1.3);fx('crate',v0+.56,.40,rate=1.1);fx('land',v1,.44);fx('shimmer',v1+.05,.20,1.4);fx('sparkle',v1+.1,.20);fx('upwind',q('v',0,2)+.3,.16,.8,1.4)
w0=q('w',0)-.26;fx('whip',w0-.1,.16);fx('page',w0+.1,.16);n1=O(17.95);fx('land',n1,.40);fx('cheer',n1+.05,.13);[fx('pop',n1+.05+i*.12,.05,rate=1.1+.08*(i%4)) for i in range(11)];fx('pop',q('w',1)-.03,.22,rate=.8);T=q('w',2)-.03;fx('land',T,.40);fx('shimmer',T,.16,1.1,1.2)
n0,n1=q('n',0)-.20,q('n',0,1)-.03;fx('whip',n0-.05,.18);fx('page',n0+.05,.16);fx('land',n1,.50,rate=.85);fx('shimmer',n1+.03,.14,1.);fx('land',q('n',0,2)-.05,.34,rate=1.15);fx('cheer',q('n',0,2)-.01,.12);[fx('pop',q('n',0,2)+.07+i*.09,.06,rate=1.0+.05*i) for i in range(11)];fx('land',q('n',0,3)+.46,.26,rate=1.3);fx('land',q('n',0,4)-.05,.40,rate=1.);fx('sparkle',q('n',0,4)+.0,.20)
fx('whip',q('x',0)-.34,.14);[fx('pop',q('x',0)+i*.13,.18,rate=1.2-.12*i) for i in range(4)];[fx('pop',q('x',1)-.1+i*.05,.07,rate=1.3) for i in range(8)];fx('whip',q('x',2)-.25,.18);fx('land',q('x',2),.36);fx('squeak2',q('x',2)+.05,.16,.6,.6);fx('whip',q('x',3)-.22,.18,rate=1.1)
fx('whip',q('x',4)-.2,.14);x6=q('x',4,2)-.03;fx('upwind',q('x',4),.16,x6-q('x',4),.7,.4);fx('land',x6,.54);fx('squeak2',x6+.04,.16,rate=.5)
def ho(t):fx('whip',t-.05,.16);fx('land',t,.30);fx('shimmer',t+.05,.14,1.2,1.2)      # 「放っておこう」
def item(t):fx('pop',t,.16,rate=1.2);fx('sparkle',t+.05,.22);fx('shimmer',t+.45,.12,1.2,1.1)
for t in(at('a',0),at('a',5),at('a',8),at('a',13),at('b',0),at('b',4),at('b',9),at('b',12),at('c',0),at('c',4),at('c',10),at('c',12),at('d',0),at('d',5),at('d',8),at('e',3),at('e',6),at('e',10),at('f',0),at('f',6),at('g',0),at('g',5),at('h',0),at('h',2),at('h',5)):fx('whip',t-.10,.13)
# 1 人の目
fx('steps',at('a',0)+.1,.09,1.6);[fx('pop',q('a',0,1)+i*.07,.09,rate=1.2+.05*i) for i in range(5)]
f=q('a',1,1);fx('boing',f-.02,.20);fx('land',f+.28,.36);fx('coins',q('a',1,3)+.1,.20,2.2)
fx('inflate',at('a',2)+.1,.10,.8);fx('inflate',at('a',3)+.1,.10,.8,1.1);[fx('pop',q('a',4,2)+i*.24,.08,rate=1+.05*i) for i in range(9)]
[fx('pop',q('a',5,2)+i*.2,.09,rate=1.1+.12*i) for i in range(3)];fx('land',q('a',6,1),.16,rate=1.3);fx('land',q('a',7,1),.22,rate=1.1);fx('steps',q('a',7,2),.08,1.6)
fx('page',at('a',8),.12);[fx('pop',q('a',8,2)-.1+i*.05,.05,rate=1.2) for i in range(10)];fx('page',at('a',9),.12);fx('land',q('a',9,2),.32);[fx('pop',at('a',10)+i*.25,.10,rate=1.) for i in range(3)]
fx('squeak',q('a',11,2),.07,rate=.7);fx('tick',q('a',11,3),.10,.3);ho(at('a',12)+.17);fx('steps',at('a',13),.09,1.2);item(at('a',14)+.1)
# 2 怒る人
fx('inflate',at('b',0,1)-.1,.18,1.,.7);fx('land',q('b',0,1)+.05,.44,rate=.8);fx('squeak2',at('b',1)+.05,.14,rate=.6);fx('land',at('b',1)+.06,.34,rate=.9)
fx('land',q('b',2),.34);fx('gust',q('b',2,2)-.1,.10,1.2,1.3);fx('land',q('b',2,3),.24,rate=.7);fx('squeak2',q('b',3)-.1,.10,.6,.7);fx('whip',q('b',3,2)-.1,.10,rate=1.4)
fx('page',at('b',4),.12);fx('pop',q('b',4,2),.12,rate=.9);fx('pop',q('b',4,3),.12,rate=1.2);fx('land',q('b',5,1)-.1,.24);fx('shimmer',q('b',5,2)-.1,.18,1.3,1.1);fx('boing',q('b',5,2),.16)
fx('upwind',q('b',6,0)+.1,.16,2.0,1.4);fx('squeak',q('b',6,1),.12,rate=.8);fx('boing',at('b',7),.18);fx('squeak2',at('b',7)+.9,.08,rate=1.2)
[fx('tick',at('b',9)+i*.32,.10,.2,1.6) for i in range(8)];fx('land',q('b',9,2)+.1,.16,rate=1.4);fx('page',at('b',10),.10);fx('page',q('b',10,2)-.15,.12);fx('crate',q('b',10,3),.26);ho(at('b',11)+.17);item(at('b',12)+.12)
# 3 友だち
fx('birds',M(146.2),.07,2.2,1.,.3);fx('pop',q('c',0,1)-.15,.16);fx('inflate',at('c',1),.10,.8,1.1);[fx('page',at('c',2)+i*.8,.10,rate=1.2) for i in range(3)]
fx('cricket',at('c',3),.10,3.2,1.,.3);[fx('pop',q('c',4,2)+i*.2,.08) for i in range(3)];[fx('crate',q('c',5,j)-.05,.30,rate=.9) for j in(0,1,4)]
fx('cheer',at('c',6),.09,3.);[fx('pop',q('c',7,j),.14,rate=1.) for j in(1,2,3)];fx('gust',q('c',7,4)-.35,.26);fx('upwind',q('c',7,5),.12,1.6);fx('gust',at('c',8),.09,3.,.8,.3)
f=q('c',9,1);fx('squeak',at('c',9),.10,rate=.7);fx('snip',f-.05,.12);fx('upwind',f,.14,1.2,1.4);ho(at('c',9,2)+.17)
[fx('whip',at('c',10)+.2+i*.48,.07,rate=1.3) for i in range(5)];fx('whip',q('c',10,3)-.05,.20,rate=1.2);fx('pluck',q('c',10,3)+.55,.26);fx('cheer',at('c',11)+.1,.12,1.7);fx('pop',at('c',11)+.05,.20);item(q('c',12,3)-.25)
# 落とし穴
[fx('crate',q('d',0,j)-.05,.16,rate=1.3) for j in(0,1,2)];[fx('pop',q('d',0,3)+i*.2,.10,rate=1.1+.1*i) for i in range(3)];fx('steps',at('d',1),.09,1.6);fx('boing',q('d',1,2)+.1,.14);fx('land',q('d',1,3)-.02,.36,rate=.7)
fx('upwind',at('d',2),.13,1.6,1.2);[fx('pop',at('d',2)+i*.12,.06,rate=1.2) for i in range(6)];fx('gust',at('d',3),.16,3.);fx('gust',at('d',3)+2.2,.10,2.,.8,.4)
fx('page',at('d',4),.12);fx('pop',q('d',4,2),.14);fx('crate',q('d',4,3),.36,rate=.8);fx('upwind',q('d',4,4),.10,1.6,.9,.3);[fx('tick',q('d',5,2)+i*.12,.10,.12,1.5) for i in range(6)]
T=q('d',6)-.03;fx('land',T,.46);fx('cheer',T,.12);fx('shimmer',T+.1,.18);fx('whip',at('d',7)-.05,.12);fx('whip',q('d',7,1)-.2,.12);fx('crate',q('d',7,2)-.05,.34,rate=1.1);fx('shimmer',q('d',7,3),.14);fx('inflate',at('d',8),.12,1.,.7);fx('steps',at('d',8)+.2,.07,1.6)
# 4 家族
[fx('inflate',q('e',0,j)-.1,.10,.7,.8) for j in(0,1,2)];fx('land',q('e',0,4)-.03,.34,rate=.8);fx('whip',q('e',1,1)+.45,.18,rate=1.3);fx('crate',q('e',1,2)-.03,.40,rate=1.2)
fx('upwind',at('e',2),.12,1.,1.4);fx('whip',q('e',2,1)-.1,.12);fx('boing',q('e',2,1)+.3,.14);fx('snip',q('e',2,2)+.2,.16);fx('snip',q('e',2,3)-.05,.24,rate=.7);fx('crate',q('e',2,3),.28,rate=1.6)
fx('cricket',at('e',3),.07,8.5,1.,.5);[fx('pop',q('e',3,1)+i*.2,.10,rate=1.+.06*i) for i in range(5)];fx('pluck',q('e',4,5)+.02,.28);[fx('pluck',q('e',4,6)+i*.22,.13-.012*i,rate=.8+.07*(i%3)) for i in range(8)]
fx('birds',at('e',5),.05,2.6,1.,.3);[fx('gust',q('e',5,3)+i*.62,.06,.8,1.2,.15) for i in range(4)];fx('pop',q('e',6,1),.12);fx('baby',q('e',7,2)-.3,.05,1.8,1.,.2);fx('cricket',at('e',8),.07,2.9,1.,.3)
fx('pour',q('e',9,1)-.3,.0);fx('tick',at('e',9)+.4,.12,.3);[fx('pop',q('e',9,0)+.5+i*.14,.09,rate=1.5) for i in range(4)];fx('chime',q('e',9,1)-.05,.10);[fx('pop',q('e',10,1)-.1+i*.1,.07,rate=.9) for i in range(14)]
fx('pop',q('e',11,1),.16,rate=.8);fx('snip',q('e',11,2)+.1,.12)
# もうひとつの手
fx('birds',M(300.8),.06,3.,1.,.3);fx('crate',q('f',0,2)-.02,.30,rate=.8);fx('whip',q('f',0,4)-.12,.20,rate=1.1);fx('knock',q('f',0,4)-.0,.40,.22,.8);fx('crate',q('f',0,4)+.02,.55,rate=1.05);fx('land',q('f',0,4)+.02,.30)
fx('rope',at('f',1)+.4,.14,1.6);fx('rope',q('f',1,2)-.1,.30,.7,1.4);fx('boing',at('f',2)+.05,.12,rate=.8);T=q('f',3,1)-.03;fx('land',T,.48);fx('cheer',T,.16);fx('shimmer',T+.1,.20)
fx('steps',at('f',4),.08,2.6);fx('birds',q('f',4,3)-.1,.07,2.4,1.,.3);fx('steps',q('f',4,3),.09,1.6);T=q('f',5,2)-.03;fx('whip',T-.2,.16);fx('land',T,.36);fx('sparkle',T+.1,.24);fx('shimmer',T+.2,.16)
[fx('page',q('f',6,1)-.1+i*.1,.07,rate=1.4) for i in range(3)];fx('rope',q('f',6,4),.12,1.6,1.2);fx('phone',q('f',7,1)-.1,.12,1.0);fx('page',q('f',7,2)-.1,.12);fx('tick',q('f',7,3)-.05,.22,1.1);fx('chime',z('f',7)+.02,.06)
fx('inflate',at('f',8),.12,.9,.7);fx('shimmer',q('f',9,1),.12);fx('crate',q('f',9,4)-.03,.28);fx('page',at('f',10),.10);fx('squeak2',q('f',10)+.45,.12,rate=.7);fx('page',q('f',10,1)-.15,.10);fx('squeak2',q('f',10,1)+.55,.12,rate=.7)
# 上司・火
fx('crate',q('g',0,1)-.02,.34);fx('rope',q('g',0,1)+.1,.16,.7,1.4);fx('inflate',at('g',1),.12,.7,.7);fx('paper',q('g',1,1)-.1,.30);fx('land',q('g',1,1)+.08,.42);fx('page',at('g',2),.12);fx('shimmer',q('g',2,1),.10);fx('page',q('g',2,2)-.1,.12);fx('squeak2',at('g',3)+.1,.14,rate=.8)
fx('rain',at('g',4),.10,2.7,1.,.2);fx('rope',q('g',4,2),.14,.9,.9);fx('rope',q('g',4,4)-.05,.30,.7,1.4);fx('land',q('g',5)-.05,.46,rate=.7);fx('fire',q('g',5,1)-.1,.24,3.4,1.,.2);fx('squeak2',q('g',5,2)-.1,.12,rate=.5)
fx('fire',at('g',6),.20,3.9,1.,.2);fx('fire',at('g',6)+3.7,.22,3.9,.95,.3);fx('fire',at('g',6)+7.4,.24,1.7,.9,.3);[fx('land',q('g',6,j)-.04,.26,rate=.7) for j in(0,1,2)];fx('land',q('g',6,7)-.05,.50,rate=.7);fx('steps',q('g',6,8)-.1,.16,.9,1.4);fx('chime',q('g',6,9)-.05,.12)
fx('squeak',q('g',7,1),.10,rate=.8);fx('squeak2',q('g',7,4)+.02,.18,rate=.6);fx('crate',q('g',7,4)+.02,.30);fx('heart',q('g',7,5)-.1,.13,2.6);fx('chime',q('g',7,7)-.05,.12)
# おわり
fx('land',q('h',0,1)-.02,.34);fx('shimmer',q('h',0,1),.14);[fx('pop',at('h',1)+i*.12,.07,rate=1.1) for i in range(5)];fx('pop',q('h',1,1),.16,rate=.8);fx('rope',q('h',1,3)-.1,.12,1.4,1.2);fx('pop',q('h',1,4),.14)
fx('birds',at('h',2),.07,3.2,1.,.3);fx('pour',q('h',2,2)-.05,.18,1.0);fx('shimmer',q('h',2,2)+.4,.12);fx('sparkle',q('h',3,2),.12);fx('upwind',q('h',4,1),.10,1.2,1.2);fx('shimmer',q('h',4,1),.16);fx('shimmer',q('h',4,3),.12);[fx('pop',at('h',5)+i*.12,.07,rate=1.1) for i in range(6)];fx('tick',q('h',5,1),.08,.3);fx('birds',M(416.5),.06,3.6,1.,.4);fx('pop',z('h',5)+.55,.16)
b='fxs=fxs[:N]'+b;b=b.replace("e=int(.18*SR);out[-e:]","e=int(.9*SR);out[-e:]").replace("min(r),r)","min(r),[(round(a,1),x) for (a,_b),x in zip(CH,r) if x<13.2])")
exec(b)
