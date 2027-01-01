// 高速ショート（本編へつなぐ）の場面。時刻は K('句')
const slam=(s,x,y,sz,t,t0,f='#fff',r=-.04,a=.5)=>pop(s,x,y,sz,t,t0,f,r,a);
const punch=(t,l,a=.07)=>{let z=1,x=0,y=0;for(const g of l)if(t>g){z+=a*Math.exp(-9*(t-g));const q=shake(t,g,22);x+=q[0];y+=q[1]}return f=>G(()=>{c.translate(540+x,960+y);c.scale(z,z);c.translate(-540,-960);f()})};
const streak=(t,col,n=26,v=5200,a=.8)=>G(()=>{c.globalAlpha=a;for(let i=0;i<n;i++){const x=W+300-((t*v*(.6+hash(i)*.7)+hash(i+40)*2200)%2200),y=hash(i+7)*H,w=200+hash(i+3)*380;RR(x,y,w,6+hash(i+11)*12,6,col,0)}});
const shadow=(x,s,a=.18)=>G(()=>{c.globalAlpha=a;EL(x,GY+22,150*s,18*s,INK,0)});
// 髪や足が動く、走るハナ
const runH=(x,y,s,t,o={})=>{const w=sin(t*21);return{x,y:y-172*s-Math.abs(w)*18*s,s,rot:.10,sq:1+Math.abs(w)*.03,fl:[-30-w*110,150-Math.max(0,w)*70,w*.5],fr:[30+w*110,150-Math.max(0,-w)*70,-w*.5],L:{h:[-130+w*90,-60],bend:.9},R:{h:[130-w*90,-60],bend:.9},eyes:'normal',mouth:'open',brow:[-4,.25],sway:-1.2,hup:.6,...o}};
// ---- 0：他人に、振り回されて ----
function A(t){const P_=punch(t,[K('a2')-.02,K('a2')+.80]);P_(()=>{rays(540,1010,18,'#ff3d5e','#ff5f79',t*2.4);focus(540,1010,700,54,'#ffffff',t,.55);
 const th=1.05+t*7.4,R=lp(330,372,pr(t,0,1.4)),cx=540+cos(th)*-26,cy=965+sin(th)*-26,hx=540+cos(th)*R,hy=965+sin(th)*R*1.02;
 for(let i=0;i<3;i++)G(()=>{c.lineCap='round';c.lineWidth=34-i*9;c.globalAlpha=.75-.2*i;c.strokeStyle=['#fff','#ffd91f','#fff'][i];c.beginPath();c.ellipse(540,965,R+40-i*96,(R+40-i*96)*1.02,0,th-1.7+i*.2,th-.55);c.stroke()});
 const h={x:hx+cos(th)*150,y:hy+sin(th)*150,s:.80,rot:th-PI/2-.22,eyes:'squeeze',mouth:'yell',brow:[-6,.4],sway:-1.6,hup:.5,sweat:(t*2)%1,L:{h:[-215,-150+sin(t*23)*70],len:270,bend:.3,t:'open'},R:{h:[150,-400],len:300,bend:.2},fl:[-90-sin(t*19)*30,150],fr:[70+cos(t*17)*34,164]};
 const hh=hw(h,[150,-400]);str([cx,cy+20],hh,sin(t*20)*16,t,12);hana(h);
 bub({c:'rd',x:cx,y:cy-30,w:400,h:320,r:sin(t*7.4)*.22,e:'angry',look:[cos(th)*.9,sin(th)*.9],talk:.5+.5*sin(t*16),es:1.35,t})});
 slam('他人に、',540,205,178,t,-.3,'#fff',-.045);slam('振り回されて',540,412,152,t,K('a2')-.03,'#ffe11f',-.035);slam('いませんか？',540,1560,150,t,K('a2')+.80,'#fff',-.03)}
// ---- 本：世界で1100万部 ----
function B(t){const b=K('b2'),P_=punch(t,[K('b1'),b+.02]);P_(()=>{rays(540,980,20,'#ffd91f','#ffe766',t*.5);focus(540,980,760,40,'#fff',t,.8);
 const k=back(pr(t,K('b1')-.12,K('b1')+.16),1.6);book(540,lp(2300,1130,k),1.36,lp(.5,-.05,k)+sin(t*3)*.02);
 for(let i=0;i<10;i++){const u=t-b-.02-hash(i)*.25;if(u>0)miniBal(80+hash(i+3)*920,1900-u*(1300+hash(i+7)*900),.62,['pk','or','pu','mi','bl','li'][i%6],t+i)}});
 slam('世界で',540,225,128,t,K('b1')-.02,'#fff');if(t>b-.03){const n=Math.min(1100,Math.round(1100*eo(pr(t,b-.03,b+.30))/50)*50);txt(n+'万部',540,455,190,'#ff3d7f',{r:-.035,k:1+.5*Math.exp(-14*(t-b+.03))+wob(t,b+.30,.07,30,8)})}}
// ---- 高速で、言います ----
function B2(t){const h0=K('b4');c.fillStyle='#22c3f0';c.fillRect(0,0,W,H);c.drawImage(dots('b2',W+160,H+160,34,'#10a6d6',(x,y)=>cl(y*1.1-.2)),-80,-80);streak(t,'#fff',30,t>h0?7600:3600,.85);
 P(`M-40 ${GY-6}H${W+40}V${H+40}H-40Z`,'#ffe9b8',9);streak(t+3,'#f2cf86',8,5200,1);shadow(500,1);const w=sin(t*21),h=runH(450,GY+8,.98,t);h.R={h:[150,-250+w*14],len:255,bend:.6};h.look=[.7,0];hana(h);const p=hw(h,h.R.h);G(()=>{c.translate(p[0]+34,p[1]-20);openBook(0,0,.95,.10+w*.05)});
 for(let i=0;i<5;i++){const u=((t*2.6+i/5)%1);G(()=>{c.globalAlpha=(1-u)*.9;EL(330-u*330,GY-6-u*60+sin(i*9)*20,24+u*40,20+u*30,'#fff',7)})}
 slam('「放っておこう」',540,205,116,t,K('b3')-.02,'#fff',-.03);if(t<h0-.03)slam('中身を、',540,390,132,t,lp(K('b3'),Ke('b3'),.64),'#ffe11f',-.03);else slam('高速で！',540,405,210,t,h0-.02,'#ff3d7f',-.05,.7)
 clock(925,1130,.52,t*9,{r:.1+sin(t*30)*.05,face:'smile'})}
// ---- 放っておこう！ ×3 ----
function rnd(t,o){const {a,r,sk,b,end}=o,P_=punch(t,[r],.10);let rel=t>r;P_(()=>{sky(sk[0],sk[1],1);cloud(160+t*20,260,.8);cloud(930-t*16,1010,.6);town();if(rel)focus(540,900,680,46,'#fff',t,.9*(1-pr(t,r+.5,r+.9)));
 const u=Math.max(0,t-r),inn=back(pr(t,a-.14,a+.14),1.5),w=sin(t*(rel?12:26)),jump=rel?Math.abs(sin(Math.min(u*7,PI)))*(o.jump||40):0;shadow(540,.9-jump/300);
 const h={x:540,y:GY+8-172*.92-jump,s:.92,sq:1+wob(t,r,.10,22,7),sway:rel?sin(t*8)*.6:w*.4,hup:jump/120,L:{h:[-150,-14],len:230,bend:.7},R:{h:[96,-420],len:285,bend:.35}};
 if(!rel)Object.assign(h,{eyes:o.e1,mouth:o.m1,brow:[6,-.3],look:[.2,-1],sweat:(t*1.9)%1,rot:w*.02});else{h.eyes=o.e2;h.mouth='open';h.brow=[14,0];h.blush=1.4;h.R={h:o.rh||[230,-400],len:290,bend:.3,t:'open'};h.L={h:o.lh||[-230,-300],len:270,bend:.4,t:'open'}}
 const bb={x:540+sin(t*3)*8,y:lp(-420,470,inn),w:640,h:400,r:sin(t*4)*.03,t,...b};const HH=hw(h,[96,-420]);
 if(!rel){bb.sx=1+wob(t,a+.1,.08,24,6);bb.x+=w*4;str(knot(bb),HH,w*12,t,9);hana(h);o.dr?o.dr(bb):bub(bb)}else{hana(h);o.fly(bb,u,h)}});
 if(rel){slam('放って',540,272,176,t,r-.01,'#fff',-.045,.4);slam('おこう！',540,462,190,t,r+.12,'#ffe11f',-.045,.4)}
 G(()=>{for(let i=0;i<3;i++){const on=i<o.n-(rel?0:1),x=390+i*150,k=i===o.n-1&&rel?spr(t-r,14,8):1;EL(x,118,46,46,on?'#ff3d7f':'#ffffffcc',9);if(on)G(()=>{c.translate(x,118);c.scale(k,k);P('M-20 2L-5 18L24 -16',null,13,'#fff')})}})}
const tailStr=(b,t)=>{const k=knot(b);str(k,[k[0]+sin(t*16)*50,k[1]+190],sin(t*13)*40,t,8)};
function C1(t){rnd(t,{n:1,a:K('c1'),r:K('c3')-.02,sk:['#58c8ff','#bdeeff'],e1:'sad',m1:'wave',e2:'happy',b:{c:'pk',e:'side',look:[0,.9],txt:['返事が来ない'],fs:90},fly(b,u){b.y-=u*900+u*u*3600;b.r=u*.8;b.e='smile';tailStr(b,t);bub(b)}})}
function C2(t){rnd(t,{n:2,a:K('d1'),r:K('d3')-.02,sk:['#ffb23d','#ffd98a'],e1:'squeeze',m1:'grit',e2:'happy',jump:55,b:{c:'bl',e:'sigh',txt:t<K('d2')-.02?['上司']:['はぁ…'],fs:140},dr:b=>{bub(b);G(()=>{c.translate(b.x,b.y);c.rotate(b.r||0);for(const s of[-1,1])RR(s*48-42,-114,84,68,18,null,9);P('M-6 -84H6',null,9);for(let i=0;i<4;i++)P(`M${-100+i*52} -196q34 ${-36-i*3} 92 -6`,null,9)})},fly(b,u){// ぴゅーっと、しぼんで飛ぶ
  const v=u*1.5,x=540+sin(v*9)*430*(1-v*.3),y=700-v*760+cos(v*9)*160;for(let i=1;i<7;i++){const q=v-i*.035;if(q>0)EL(540+sin(q*9)*430*(1-q*.3),700-q*760+cos(q*9)*160,30-i*3,24-i*2,'#fff',6)}Object.assign(b,{x,y,r:v*9,sc:Math.max(.12,.8-v*.75),txt:null,talk:1,e:'angry'});bub(b)}})}
function C3(t){rnd(t,{n:3,a:K('e1'),r:K('e3')-.02,sk:['#a88bff','#cdbcff'],e1:'shock',m1:'frown',e2:'happy',jump:70,rh:[270,-250],b:{c:'pu',e:'side',look:[-.4,.9],txt:t<K('e2')-.02?null:['ひそひそ'],fs:122},fly(b,u){// けっとばされて、星になる
  const k=eo(cl(u/.42));if(k<1){Object.assign(b,{x:540+k*380,y:470-k*240,r:u*16,sc:lp(1,.06,k),txt:null,e:'angry',talk:1});bub(b)}else{const q=u-.42,s=1.5*Math.exp(-4*q)+.35,x=920,y=230;G(()=>{c.translate(x,y);c.rotate(q*2);c.scale(s,s);P('M0 -90Q10 -10 90 0Q10 10 0 90Q-10 10 -90 0Q-10 -10 0 -90Z','#fff',9)})}}})}
// ---- どう思うかは、その人の自由 ----
function D1(t){const s=K('f1'),u=t-s;sky('#58c8ff','#bdeeff',1);cloud(150+u*50,980,.9);cloud(900-u*40,300,.9);cloud(560+u*20,130,.6);town();
 [['pk',235,520,.86,['ふーん']],['bl',850,590,.84,['へぇ〜']],['pu',545,245,.84,['そう？']]].forEach(([col,x,y,k,tx],i)=>{const q=spr(t-s+.16-i*.12,11,6);const b={c:col,x:x+sin(t*2.6+i*2)*46,y:lp(-300,y,q)+cos(t*3+i)*26,w:400,h:280,sc:k,r:sin(t*3+i)*.12,e:'smile',txt:tx,fs:88,t:t+i};tailStr(b,t+i);bub(b)});
 shadow(560,.8);const w=sin(t*9);hana({x:545,y:GY+10-172*.92-Math.abs(w)*8,s:.92,sway:w*.4,eyes:'calm',mouth:'smile',brow:[10,0],look:[0,-.6],head:[0,0,sin(t*3)*.05],L:{h:[-150,-14],len:230,bend:.7},R:{h:[200+w*26,-380],len:285,bend:.3,t:'open'}})}
// ---- 変えられるのは、自分だけ ----
function D2(t){const g=K('f3'),P_=punch(t,[g],.12);P_(()=>{const on=t>g-.02;rays(540,1000,20,on?'#ff3d7f':'#ffd91f',on?'#ff6c9d':'#ffe766',t*.5);focus(540,1000,on?760:640,46,'#fff',t,.85);
 const u=Math.max(0,t-g),k=on?1+.06*Math.exp(-7*u):1,w=sin(t*10);if(on)for(let i=0;i<9;i++){const q=spr(t-g-.02-i*.03,12,7);flower([90,215,335,450,560,668,780,895,1010][i],1800-(i%2)*50,.86*q+.001,1,cl(q),t+i)}
 const h={x:540,y:1570-172*1.22-(on?Math.abs(sin(Math.min(u*6,PI)))*50:0),s:1.22*k,sq:1+wob(t,g,.10,22,7),sway:w*.3,brow:[on?14:4,0],blush:1.5,look:[0,0]};
 if(on)Object.assign(h,{eyes:'happy',mouth:'open',L:{h:[-220,-400],len:285,bend:.3,t:'open'},R:{h:[220,-400],len:285,bend:.3,t:'open'},hup:.5*Math.exp(-3*u)});else Object.assign(h,{eyes:'normal',mouth:'smile',L:{h:[-150,-14],len:230,bend:.7},R:{h:[36,-96],len:220,bend:-.9}});hana(h)});
 slam('変えられるのは',540,205,118,t,K('f2')-.02,'#fff',-.03);slam('自分だけ。',540,405,196,t,g-.02,'#ffe11f',-.045,.4)}
// ---- 字幕 ----
function capsAll(t){const o=(a,b,s,sz=74,y=1462)=>cap(s,t,K(a)-.02,typeof b==='string'?K(b)-.02:b,y,sz);
 o('c1','c3','[返事]が、来ない。',82);o('d1','d3','上司が、[ため息]をついた。',74);o('e1','e3','かげで、[何か言われてる。]',72);
 cap('どう思うかは、',t,K('f1')-.02,K('f4')-.02,1462,84);cap('[その人の自由。]',t,K('f4')-.02,K('f2')-.12,1462,92);
 if(QM.g1){o('g1','g2','この本いわく、',80);o('g2','g3','[怒る人]は、',84);o('g3','g4','[大きな体]に入った、',78);cap('[8歳の子ども。]',t,K('g4')-.02,K('g7')-.12,1462,88);cap('で、[聞かれる]',t,lp(K('p3'),Ke('p3'),.64),K('p4')-.04,1500,80);cap('番組の、[司会者]です。',t,K('p4')-.02,K('s1')-.12,1500,80);
  cap('嫌われたとは、[かぎらない。]',t,K('h2')-.02,K('t1')-.12,1462,68);cap('じゃあ、',t,K('k1')-.02,K('k2')-.02,1790,76)}
 let nt=t<K('b1')-.1?'※絵とたとえは、この動画のオリジナルです':t<K('p1')-.1?'※本の絵はイメージです':t<K('c1')-.1?'':'※暴力やいじめは別です。一人でがまんせず、相談を',y=t<K('b1')-.1?1700:1592;
 if(t>K('f2')-.1)nt='';if(t>K('p3')-.1&&t<K('s1')-.1){nt='※肩書きは、あさ出版の著者紹介より';y=1640}if(QM.g1){if(t>K('g1')-.1&&t<K('g5')-.1)nt='※暴力やいじめは別です。一人でがまんせず、相談を';if(t>K('g7')-.1&&t<K('g5')-.1)y=1862;if(t>K('h1')-.1&&t<K('t1')-.1)nt='※絵とたとえは、この動画のオリジナルです';if(t>K('j5')-.1&&t<K('l1')-.1){nt='※暴力やいじめは別です。一人でがまんせず、相談を';y=1640}}
 if(nt)G(()=>{c.globalAlpha=.92;c.font='900 30px Ma';c.textAlign='center';c.textBaseline='middle';c.lineWidth=7;c.lineJoin='round';c.strokeStyle='#fff';c.fillStyle=INK;c.strokeText(nt,540,y);c.fillText(nt,540,y)})}
