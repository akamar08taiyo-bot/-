// 高速ショートの後半：怒る人は8歳 → 友だち → 続き → 私はこうしよう → 縁を切れない人 → 本編へ
const IM={h:new Image()};IM.h.src='src/honpen.jpg';
const bgd=(a,dot,cx=.5,cy=.5,k=.3)=>fill(a,'f2',dot,mid(cx,cy,k));
// 大きな体（中に8歳の子ども）。k=おなかの扉が開く量
function bigMan(x,y,s,t,k){G(()=>{const st=sin(t*13);c.translate(x,y+Math.abs(st)*-10*s);c.scale(s,s);
 for(const j of[-1,1])RR(j*165-105,400+(j*st>0?-34*Math.abs(st):0),210,96,44,'#2b2440',12);
 for(const j of[-1,1]){const h=[j*(455+sin(t*15+j)*26),-250+cos(t*15+j*2)*60];limb([j*280,10],h,420,j*-.9,96,'#5468c4','#3c4c9e',11);EL(h[0],h[1],70,66,SK,11);for(let i=0;i<3;i++)P(`M${h[0]-30+i*26} ${h[1]-22}v34`,null,7)}
 P('M-345 440C-400 60 -290 -170 0 -170S400 60 345 440Q0 500 -345 440Z','#5468c4',14);P('M150 -150C320 -90 380 120 345 440Q270 462 190 468C260 240 250 0 150 -150Z','#3c4c9e',0);P('M-345 440C-400 60 -290 -170 0 -170S400 60 345 440Q0 500 -345 440Z',null,14);
 P('M-110 -160L0 10L110 -160Z','#fff',10);P('M-30 -128H30L20 -90L42 70L0 116L-42 70L-20 -90Z','#ff5a5a',9);
 // 頭
 G(()=>{c.translate(0,-300);c.rotate(sin(t*17)*.05);for(const j of[-1,1])EL(j*172,16,30,36,SK,10);EL(0,0,176,158,'#ffb7a0',12);for(let i=0;i<5;i++)P(`M${-110+i*44} -132q40 -44 92 -10`,null,9);for(const j of[-1,1]){EL(j*66,-6,36,40,'#fff',9);EL(j*56,4,14,17,INK,0);P(j<0?'M-124 -66L-26 -28':'M124 -66L26 -28',null,20)}P('M-70 60C-40 40 40 40 70 60C82 110 40 130 0 130S-82 110 -70 60Z','#8a1f35',10);P('M-58 62C-30 48 30 48 58 62L52 78H-52Z','#fff',5);G(()=>{c.translate(118,-92);c.rotate(.2);P('M-22 -6q14 0 16 -20M6 -24q0 18 18 18M22 8q-18 0 -18 16M-8 24q0 -16 -16 -16',null,10,'#d02c20')})});
 for(const j of[-1,1])for(let i=0;i<2;i++){const v=(t*2.4+i*.5)%1;G(()=>{c.globalAlpha=1-v;EL(j*(215+v*90),-330-v*70+i*20,20+v*26,16+v*20,'#fff',8)})}
 // おなかの扉と、中の子ども
 if(k>.01){const D='M-205 -40Q-205 -90 -155 -90H155Q205 -90 205 -40V360Q205 410 155 410H-155Q-205 410 -205 360Z';P(D,'#ffe27a',13);clipTo(D,()=>{for(let i=0;i<14;i++)G(()=>{c.translate(0,160);c.rotate(i/14*2*PI+t*.6);P('M0 0L46 -460H-46Z','#ffd13b',0)});kid8(0,150,.98,t,{cry:1})});P(D,null,13);const w=lp(1,-.62,k);G(()=>{c.translate(-205,0);c.scale(w,1);P('M0 -40Q0 -90 50 -90H360Q410 -90 410 -40V360Q410 410 360 410H50Q0 410 0 360Z',w>0?'#5468c4':'#8794dc',13);EL(360,160,17,17,'#ffd91f',8)})}})}
function G1(t){const g=K('g4')-.03,on=t>g,P_=punch(t,[K('g2'),g],.09);P_(()=>{bgd(on?'#ff8a3d':'#ff5a4a',on?'#ffa865':'#e83e30',.5,.5,.25);focus(540,960,640,50,'#fff',t,on?.9:.45);P(`M-60 ${GY+20}H${W+60}V${H+60}H-60Z`,on?'#ffd9a0':'#ffc0a8',9);shadow(540,2.2);
  bigMan(540,900,.86*lp(.7,1,back(pr(t,K('g1')-.1,K('g1')+.2),1.6)),t,on?back(pr(t,g-.02,g+.20),1.2):0)});
 if(!on)slam('怒る人は、',540,232,184,t,K('g2')-.03,'#fff',-.04);else slam('8歳の子ども！',540,250,136,t,g,'#ffe11f',-.04,.6)}
// ---- 機嫌を直すのは、あなたの仕事じゃない ----
function G2(t){const g=K('g6')-.02,x=g+.62,P_=punch(t,[x],.09);P_(()=>{bgd('#2bbfae','#16a897',.5,.5,.28);if(t>x)focus(540,900,620,46,'#fff',t,.8);
  const k=back(pr(t,K('g5')-.12,K('g5')+.16),1.5);G(()=>{c.translate(540,lp(2200,900,k));c.rotate(-.025+wob(t,x,.03,24,6));RR(-372,-350,772,760,30,INK,0);RR(-388,-366,776,760,30,'#c98a4c',13);RR(-340,-300,680,660,10,'#fffdf4',9);RR(-130,-412,260,92,22,'#dfe6f2',11);EL(0,-366,20,20,'#8b93a8',7);
   txt('わたしの仕事',0,-222,76,INK,{o:0});P('M-290 -168H290',null,9);
   txt('あの人の',0,-70,92,'#e3155f',{o:0});txt('機嫌を直す',0,56,112,'#e3155f',{o:0});
   for(const j of[-1,1])G(()=>{c.translate(-190+j*70,238);c.rotate(sin(t*16+j)*.22);P('M0 60V-10',null,24);P('M0 60V-10',null,12,'#ffd91f');EL(0,-48,54,50,'#6cc6ff',10);EL(0,-48,22,20,'#fff',7)});txt('ガラガラ',40,232,46,'#8a7f95',{o:0,f:'Ma',w:900});
   const q=eo(pr(t,x-.10,x+.04));if(q>0)G(()=>{c.scale(lp(2,1,q),lp(2,1,q));c.globalAlpha=q;for(const [w,cc] of[[96,'#fff'],[76,INK],[48,'#ff3d3d']])P('M-290 -250L290 300M290 -250L-290 300',null,w,cc)})});
  const w=sin(t*(t>x?9:22)),on=t>x;hana({x:800,y:1770-172*.86,s:.86,sway:w*.4,rot:on?0:w*.02,eyes:on?'happy':'squeeze',mouth:on?'open':'grit',sweat:on?0:(t*2)%1,brow:[10,0],L:on?{h:[-220,-330],len:275,bend:.3,t:'open'}:{h:[-140,-100],len:235,bend:.8},R:on?{h:[215,-330],len:275,bend:.3,t:'open'}:{h:[140,-100],len:235,bend:.8}})});
 slam('機嫌を直すのは',540,205,120,t,K('g5')-.02,'#fff',-.03);if(t>g)slam('あなたの仕事じゃない',540,375,96,t,g,'#ffe11f',-.03,.4)}
// ---- 離れていった友だち ----
function trip(x,y,s,t,look=0){G(()=>{c.translate(x,y);c.rotate(sin(t*2)*.05);c.scale(s,s);for(const j of[-1,1])P(`M${j*120} 150L${j*92} 330`,null,9);G(()=>{c.beginPath();c.rect(-300,100,600,236);c.clip();folk(-52,262,.62,1,t,'look',look);folk(56,266,.62,3,t+1,'look',look)});P('M-112 326H112L92 450Q0 474 -92 450Z','#d99a55',11);for(let i=0;i<3;i++)P(`M${-104+i*4} ${356+i*30}H${104-i*4}`,null,6,'#a8692c');P('M-112 326H112',null,18);
 P('M0 -230C190 -230 240 -60 190 40C160 100 140 130 120 160H-120C-140 130 -160 100 -190 40C-240 -60 -190 -230 0 -230Z','#4fe0c0',12);P('M0 -230C90 -200 110 0 60 160H-60C-110 0 -90 -200 0 -230Z','#fff',9);P('M-140 -130Q-120 -180 -70 -200',null,18,'#ffffffcc')})}
function H1(t){const g=K('h2'),x=K('h2')+.66,P_=punch(t,[x],.07),u=t-K('h1');P_(()=>{sky('#7fb4ee','#c4defa',1);cloud(150+u*30,760,.8);cloud(930-u*26,1090,.7);town();trip(lp(520,790,io(pr(t,K('h1')-.2,K('h3')))),lp(1010,770,io(pr(t,K('h1')-.2,K('h3')))),lp(1.12,.80,pr(t,K('h1'),K('h3'))),t,-1);
  const on=t>x,w=sin(t*8);shadow(250,.7);hana({x:250,y:GY+12-172*.80,s:.80,sway:w*.3,eyes:on?'normal':'sad',mouth:on?'o':'wave',brow:[8,-.3],look:[.9,-.9],R:{h:[150+w*20,-330],len:275,bend:.4,t:'open'},L:{h:[-130,-20],len:230,bend:.7}})});
 slam('離れていった友だち',540,205,102,t,K('h1')-.02,'#fff',-.03);if(t>g-.03){slam('嫌われた？',540,400,176,t,g-.02,'#ff5a96',-.04,.5);const q=eo(pr(t,x,x+.14));if(q>0)G(()=>{c.translate(540,402);c.rotate(-.06);for(const [w,cc] of[[52,'#fff'],[36,INK],[20,'#ff3d3d']])P(`M-450 0H${lp(-450,450,q)}`,null,w,cc)})}}
// ---- 引っ越し・転職・風が吹いただけ（まんが3コマ） ----
function H2(t){const T=[K('h3'),K('h4'),K('h5')];c.fillStyle='#fffdf4';c.fillRect(0,0,W,H);c.drawImage(dots('pg2',W,H,30,'#cfe6ff',(x,y)=>cl(Math.abs(y-.4)*1.5-.2)),0,0);
 for(let i=0;i<3;i++)RR(50,130+i*530,980,500,6,'#eef4ff',9,'#c9d3e6');const pn=(i,col,dot,f)=>{const k=back(pr(t,T[i]-.12,T[i]+.10),1.3);if(k<=0)return;panel(lp(i%2?1180:-1100,50,k),130+i*530,980,500,()=>{c.fillStyle=col;c.fillRect(0,0,980,500);c.drawImage(dots('pn'+i,980,500,28,dot,(x,y)=>cl(y*1.1-.35)),0,0);G(()=>{c.translate(0,46);f(t-T[i])})})};
 pn(0,'#ffd95a','#ffc21f',u=>{P('M-20 352H1000V490H-20Z','#8b93a8',9);for(let i=0;i<7;i++)RR(((i*170-u*700)%1190+1190)%1190-100,386,90,14,4,'#fff',0);const b=Math.abs(sin(t*20))*-8;G(()=>{c.translate(650,b);RR(-190,110,300,212,12,'#fff',11);home(-40,300,.44);P('M110 160H190Q222 162 232 200L250 250V322H110Z','#ff5a5a',11);P('M130 182H184L204 236H130Z','#bfeaff',8);for(const j of[-110,170]){EL(j,330,46,46,'#33304a',10);EL(j,330,18,18,'#dfe6f2',6)}});for(let i=0;i<3;i++)P(`M${380-i*26} ${190+i*50}h${-90-i*30}`,null,11,'#fff');pop('引っ越し',262,60,116,t,T[0]-.02,'#fff',-.04,.5)});
 pn(1,'#8fd3ff','#62bdf7',u=>{for(let i=0;i<3;i++){const x=600+i*140,h=[230,310,260][i];RR(x-60,380-h,126,h+80,4,['#fff','#ffe9b8','#d8f3ff'][i],10);for(let a=0;a<4;a++)for(let b=0;b<2;b++)RR(x-40+b*50,400-h+a*54,30,32,3,'#6cc6ff',6)}P('M-20 392H1000V490H-20Z','#7ed67a',9);const x=lp(330,470,pr(u,-.1,1.2)),y=Math.abs(sin(t*13))*-16;folk(x,262+y,.78,0,t,'look',1);G(()=>{c.translate(x+92,366+y);RR(-50,-34,100,72,10,'#a8662f',9);P('M-18 -34v-16h36v16',null,9);P('M-50 0H50',null,6)});pop('転職',200,60,132,t,T[1]-.02,'#fff',-.04,.5)});
 pn(2,'#5fd6c4','#3cc2ae',u=>{G(()=>{c.scale(.62,.62);wind(t*1.4,.9)});trip(lp(330,800,eo(pr(u,0,1.1))),lp(180,90,eo(pr(u,0,1.1))),.46,t);G(()=>{c.translate(500,378);pop('風が、吹いただけ',0,0,104,t,T[2]-.02,'#ffe11f',-.03,.5)})})}
// ---- 放っておくだけだと、ひとりぼっち ----
function I1(t){const g=K('i2')+.90;c.fillStyle='#26356f';c.fillRect(0,0,W,H);c.drawImage(dots('i1',W,H,34,'#1b2758',(x,y)=>cl(1-y*1.3)),0,0);for(let i=0;i<30;i++)EL(hash(i)*W,520+hash(i+30)*560,3+hash(i+9)*3,3+hash(i+9)*3,'#fff6c8',0);G(()=>{c.globalAlpha=.20;P('M470 520H610L860 1420H220Z','#fff6c8',0)});
 for(let i=0;i<3;i++)wave(1400+i*150,t+i,'#5f78d0',.9);P('M-60 1370Q540 1330 1140 1370V1980H-60Z','#1e2f74',9);for(let i=0;i<4;i++)wave(1450+i*120,t*1.2+i*2,'#4d66c4',.9);P('M290 1400Q340 1270 540 1262Q740 1270 790 1400Q540 1440 290 1400Z','#ffe3b0',11);
 const z=lp(1.05,.86,pr(t,K('i1'),K('i4')));hana({x:540,y:1318-172*z,s:z,rot:sin(t*2)*.015,sway:sin(t*2)*.3,eyes:'sad',mouth:t>g?'wave':'frown',brow:[10,-.35],look:[0,.7],tear:t>g?1:0,L:{h:[-62,-70],len:215,bend:.9},R:{h:[62,-70],len:215,bend:-.9}});
 slam('放っておくだけだと',540,232,106,t,K('i1')-.02,'#fff',-.03);if(t>g-.03)slam('ひとりぼっち',540,430,164,t,g-.02,'#8fc8ff',-.03,.4)}
// ---- だから、続きがあります ----
function I2(t){const g=K('i4')-.02,P_=punch(t,[g],.10),on=t>g;P_(()=>{rays(540,1130,22,on?'#ffb21f':'#ff9c3d',on?'#ffc84a':'#ffab58',t*.6);if(on)focus(540,1000,680,46,'#fff',t,.9);
  G(()=>{c.translate(540,1230);const a=back(pr(t,g-.05,g+.22),1.4);if(a>0){G(()=>{c.globalAlpha=.75*cl(a);P('M-120 0L-420 -760H420L120 0Z','#fff6c0',0)});for(let i=0;i<12;i++){const v=(t*1.3+hash(i))%1;G(()=>{c.translate((hash(i+3)-.5)*760*v,-v*720);c.rotate(t*4+i);const s=26;P(`M0 ${-s}L${s*.3} ${-s*.3}L${s} 0L${s*.3} ${s*.3}L0 ${s}L${-s*.3} ${s*.3}L${-s} 0L${-s*.3} ${-s*.3}Z`,['#ff3d7f','#fff','#22c3f0'][i%3],7)})}}
   const n=(t*7)%1;G(()=>{c.scale(2.5,2.5);openBook(0,40,1,0);G(()=>{c.scale(lp(1,-1,n),1);P('M0 -14C30 -70 90 -64 138 -40V74C90 56 40 60 0 104Z','#fffdf4',6);for(let i=0;i<4;i++)P(`M24 ${-6+i*20}Q70 ${-34+i*20} 118 ${-22+i*20}`,null,3,'#b8a7c9')})})});
  hana({x:540,y:lp(1360,990,back(pr(t,g-.04,g+.20),1.5)),s:.72,eyes:'happy',mouth:'open',blush:1.4,hup:.4,L:{h:[-220,-330],len:275,bend:.3,t:'open'},R:{h:[220,-330],len:275,bend:.3,t:'open'},sq:1+wob(t,g+.15,.1,22,7)});
  G(()=>{c.translate(540,1230);c.scale(2.5,2.5);c.beginPath();c.rect(-170,-6,340,120);c.clip();openBook(0,40,1,0)})});
 slam('だから、',540,220,140,t,K('i3')-.02,'#fff',-.03);if(on)slam('続きがある！',540,410,166,t,g,'#ff3d7f',-.04,.5)}
// ---- わたしは、こうしよう ----
function J1(t){const g=K('j2')-.02,on=t>g,P_=punch(t,[g],.12);P_(()=>{rays(540,1050,20,on?'#12b8a6':'#2bcdbb',on?'#2fd0bd':'#45dcca',t*.5);focus(540,1050,on?740:660,46,'#fff',t,.8);P('M-60 1560Q540 1480 1140 1560V1980H-60Z','#ffe9b8',9);
  const u=Math.max(0,t-g),w=sin(t*9),h={x:500,y:1600-172*1.2-(on?Math.abs(sin(Math.min(u*6,PI)))*40:0),s:1.2,sway:w*.4,blush:1.5,brow:[on?14:4,on?0:.2],eyes:on?'happy':'normal',mouth:on?'open':'smile',sq:1+wob(t,g,.10,22,7),L:{h:on?[-190,-40]:[-20,-96],len:225,bend:.8},R:{h:on?[190,-250]:[150,-20],len:270,bend:.4}};
  const f=hw(h,h.R.h),k=on?back(pr(t,g-.02,g+.18),1.4):0;if(k>0)G(()=>{c.translate(f[0],f[1]);c.rotate(.10+w*.03);P('M0 170V-420',null,34);P('M0 170V-420',null,16,'#d99a55');G(()=>{c.translate(0,-400);c.scale(k,1);const q=sin(t*10)*16;P(`M0 0C70 ${-30+q} 150 ${30-q} 250 ${q}V190C150 ${220-q} 70 ${160+q} 0 190Z`,'#ff3d7f',11);txt('私',124,98,120,'#fff',{wh:0})});EL(0,-432,22,22,'#ffd91f',9)});hana(h)});
 slam('わたしは、',540,215,136,t,K('j1')-.02,'#fff',-.03);if(on)slam('こうしよう。',540,405,170,t,g,'#ffe11f',-.04,.5)}
// ---- 会いたいなら、自分から誘う ----
function J2(t){const g=K('j4')-.02,s1=g+.06,s2=g+.66,P_=punch(t,[s1,s2],.05);P_(()=>{bgd('#ffb3cf','#ff9cc0',.5,.5,.3);P('M-60 1480Q540 1440 1140 1480V1980H-60Z','#fff1c9',9);phone(540,940,1.72,-.02,()=>{RR(-98,-190,196,50,14,'#ff86b3',0);EL(-68,-165,14,14,'#fff',0)});
  const a=spr(t-s1,14,8),b=spr(t-s2,14,8);if(t<s1){for(let i=0;i<3;i++)EL(480+i*60,900-Math.max(0,sin(t*12-i))*20,17,17,'#b8a7c9',0)}else G(()=>{c.translate(600,850);c.scale(a,a);msg(0,0,640,150,'#b8f07a','ごはん、行こう！',72,1)});if(t>s2)G(()=>{c.translate(430,1070);c.scale(b,b);msg(0,0,400,150,'#fff','行く！！',84,0)});
  if(t>s2)for(let i=0;i<8;i++){const v=((t-s2)*1.1+hash(i)*.5)%1;G(()=>{c.globalAlpha=1-v;heart(200+hash(i+5)*700,1420-v*800,.9+hash(i)*.7)})}
  const w=sin(t*10),on=t>s2;hana({x:225,y:1770-172*.84,s:.84,sway:w*.4,eyes:on?'happy':'normal',mouth:on?'open':'smile',brow:[8,0],blush:1.5,look:[.8,-.8],R:{h:on?[200,-340+w*16]:[150,-190],len:275,bend:.4,t:on?'open':undefined},L:{h:[-140,-40],len:230,bend:.7}});if(on)folk(lp(1300,835,back(pr(t,s2-.05,s2+.25),1.3)),1730,1.42,1,t,'look',-1)});
 slam('会いたいなら',540,205,126,t,K('j3')-.02,'#fff',-.03);if(t>g)slam('自分から、誘う',540,385,136,t,g,'#ff3d7f',-.035,.5)}
// ---- つらいなら、その場を離れる ----
function J3(t){const g=K('j6')-.02,cam=lp(0,1080,io(pr(t,g+.10,g+.80)));G(()=>{c.translate(-cam,0);
  // 左：とげとげしい部屋
  c.fillStyle='#5b4a9e';c.fillRect(-60,-60,1140,H+120);c.drawImage(dots('j3',1140,H,34,'#47388a',(x,y)=>cl(1-y*1.2)),-60,-60);P(`M-60 ${GY-20}H1080V${H+60}H-60Z`,'#8a78cf',9);
  [['rd',230,600,360],['bl',560,790,320],['pu',190,960,300]].forEach(([col,x,y,w],i)=>{bub({c:col,x:x+sin(t*31+i)*7,y:y+cos(t*27+i)*7,w,h:w*.68,r:sin(t*6+i)*.08,e:'angry',look:[.9,.2],talk:.5+.5*sin(t*17+i*2),t:t+i});for(let j=0;j<2;j++)P(`M${x+w*.56+j*26} ${y-50-j*12}q${22+j*8} ${50+j*12} 0 ${100+j*24}`,null,10,'#fff')});
  // 右：外
  G(()=>{c.translate(1080,0);c.beginPath();c.rect(0,-60,1200,H+120);c.clip();sky('#58c8ff','#bdeeff',1);cloud(300,640,.9);cloud(860,820,.8);town();for(let i=0;i<5;i++)flower(170+i*190,1500-(i%2)*50,.85,1,1,t+i)});
  // 出口
  G(()=>{c.fillStyle='#3a2d78';c.fillRect(1030,-60,90,H+120);P('M1030 -60V2000M1120 -60V2000',null,10);RR(1010,690,130,GY-660,6,'#fff6c8',12);G(()=>{c.globalAlpha=.35;P(`M1010 700L640 ${GY+130}H1010Z`,'#fff6c8',0)})});
  const x=lp(560,1660,io(pr(t,K('j5')-.1,g+.95))),wl=walk(t,15),out=x>1120,s=.92;EL(x,GY+22,150*s,18*s,'#00000022',0);hana({x,y:GY+14-172*s+wl.bob*s,s,sway:-.6,fl:wl.fl,fr:wl.fr,eyes:out?'happy':'sad',mouth:out?'open':'frown',brow:out?[12,0]:[6,-.3],look:[.9,0],sweat:out?0:(t*2)%1,L:{h:[-140+wl.arm*46,-30],len:225,bend:.8},R:{h:[140+wl.arm*46,-30],len:225,bend:.8}})});
 slam('つらいなら',540,215,140,t,K('j5')-.02,'#fff',-.03);if(t>g)slam('その場を、離れる',540,395,120,t,g,'#ffe11f',-.035,.5)}
// ---- 縁を切れない、お母さんや、上司は？ ----
function Kk(t){const cut=K('k2')+.34,m=K('k3')-.03,o=K('k3')+.52,q=K('k3')+.86,P_=punch(t,[cut,m,o],.06);P_(()=>{bgd('#7a1f3d','#5e1430',.5,.42,.25);if(t>m)focus(540,820,680,46,'#ffd3a0',t,.5);P('M-60 1540Q540 1490 1140 1540V1980H-60Z','#a83256',9);
  const w=sin(t*24),h={x:540,y:1640-172*.95,s:.95,rot:w*.02,sway:w*.4,eyes:t>m?'shock':'squeeze',mouth:t>m?'wave':'grit',brow:[10,-.3],look:[0,-1],sweat:(t*2)%1,L:{h:[-200,-330+w*8],len:285,bend:.4},R:{h:[200,-330-w*8],len:285,bend:.4}};
  const A_={c:'rd',x:285+sin(t*2)*8,y:760+sin(t*2.3)*10,w:430,h:300,r:-.05,e:'angry',look:[.5,.8],t,es:1.1},B_={c:'bl',x:800+sin(t*1.8)*8,y:760+cos(t*2.1)*10,w:430,h:300,r:.05,e:'side',look:[-.5,.8],t:t+2,es:1.1};
  for(const [b,hd,kd,tt] of[[A_,h.L.h,'mom',m],[B_,h.R.h,'boss',o]]){const p=hw(h,hd),k0=knot(b);if(kd==='boss')k0[1]+=80;
   // 切れない太い縄
   const d=`M${k0[0]} ${k0[1]}L${p[0]} ${p[1]}`;P(d,null,50);P(d,null,30,'#e9c48a');G(()=>{c.setLineDash([12,22]);P(d,null,30,'#b9854a');c.setLineDash([])});
   if(t<tt)G(()=>{c.filter='brightness(0.12)';acc(b,kd);c.filter='none';txt('？',b.x,b.y,170,'#fff',{wh:0})});else{b.sc=1+wob(t,tt,.16,20,6);acc(b,kd)}}
  hana(h);
  if(t>K('k2')-.15&&t<m+.02){const u=pr(t,K('k2')-.15,K('k2')+.1),j=t>cut?sin((t-cut)*60)*14*Math.exp(-5*(t-cut)):0;sciss(lp(-300,105,eo(u))+j,1190,.8,PI/2-.25,t<cut?.44-.30*pr(t,cut-.14,cut):.16);if(t>cut)sfxT('カキン！',270,1440,112,-.08,'#ffe11f',t,cut)}});
 slam('縁を切れない、',540,215,132,t,K('k2')-.02,'#fff',-.03);if(t>m)slam('お母さん',285,480,112,t,m+.02,'#ff86b3',-.05,.7);if(t>o)slam('上司',800,480,132,t,o+.02,'#6cc6ff',.05,.7);if(t>q){slam('？',190,1370,270,t,q,'#ffe11f',-.12,.9);slam('？',890,1370,270,t,q+.10,'#ffe11f',.12,.9)}}
// ---- 本編へ ----
function Z(t){const a=K('z1'),b=K('z2');rays(540,850,22,'#ffd91f','#ffe766',t*.4);if(t>b)focus(540,850,820,40,'#fff',t,.7);
 const k=spr(t-a+.06,13,9);G(()=>{c.translate(540,lp(2300,830,k));c.rotate(-.02+wob(t,b,.03,20,5));const z=1+wob(t,b,.05,22,6);c.scale(z,z);RR(-462,-252,960,552,26,INK,0);RR(-480,-272,960,552,26,'#fff',13);c.save();const p=new Path2D();p.roundRect(-460,-252,920,512,14);c.clip(p);c.drawImage(IM.h,-460,-255,920,517.5);c.restore();EL(0,4,84,84,'#ff3d7f',12);P('M-26 -40L48 4L-26 48Z','#fff',0)});
 slam('本編動画が',540,235,146,t,a-.03,'#fff',-.025,.5);slam('気になる方は',540,420,134,t,a+.42,'#fff',-.025,.5);
 slam('こちらへ！',540,1250,196,t,b-.03,'#ff3d7f',-.035,.6);
 if(t>b-.05){const j=Math.abs(sin((t-b)*6))*34,s=spr(t-b+.05,14,8),w=sin(t*12);G(()=>{c.translate(230-j*.3,1490+j);c.rotate(.35);c.scale(s,s);P('M-46 -130H46V10H112L0 136L-112 10H-46Z','#ff3d7f',13)});G(()=>{c.globalAlpha=pr(t,b+.05,b+.2);txt('画面の下のリンクから',610,1395,54,INK,{o:0})});
  hana({x:800,y:1908-172*.56,s:.56,sway:w*.4,eyes:'happy',mouth:'open',blush:1.4,rot:-.05,brow:[12,0],L:{h:[-250,-60+w*14],len:285,bend:.3,t:'open'},R:{h:[190,-320],len:275,bend:.4,t:'open'}})}}
