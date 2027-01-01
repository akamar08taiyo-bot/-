// 新しい出だし：見る人への問いかけから入る。k=縁を切れない人、いますか？ m=お母さんの電話 p=いつまで、そうしてるの？ r=こたえるんです v=もうひとつの手 w=本 n=著者 x=四つの風船
const OT=t=>{const M=OPENMAP;if(t<=M[0][1])return M[0][0]+(t-M[0][1]);for(let i=0;i+1<M.length;i++)if(t<M[i+1][1]){const [a,b]=M[i],[c2,d]=M[i+1];return a+(t-b)*(c2-a)/(d-b)}const e=M[M.length-1];return e[0]+(t-e[1])};
const shk=(t,L)=>L.map(([g,a])=>shake(t,g,a)).reduce((x,y)=>[x[0]+y[0],x[1]+y[1]],[0,0]);
const flash=(t,t0,d=.09,col='#fff')=>{const u=t-t0;if(u>=0&&u<d)tone(col,.85*(1-u/d))};
const vig=(col,a=.75)=>G(()=>{const g=c.createRadialGradient(960,480,420,960,540,1250);g.addColorStop(0,col+'00');g.addColorStop(1,col);c.globalAlpha=a;c.fillStyle=g;c.fillRect(-80,-80,W+160,H+160)});
const arrow=(tx,ty,ang,u,s=1)=>{if(u<=0)return;const d=lp(1500,0,u);G(()=>{c.translate(tx-cos(ang)*d,ty-sin(ang)*d);c.rotate(ang);c.scale(s,s);P('M0 0H-330',null,32);P('M0 0H-330',null,14,'#ffd91f');P('M40 0L-36 -38V38Z','#ff5a5a',11);for(const k of[-1,1])P(`M-300 0L-352 ${k*46}M-266 0L-318 ${k*46}`,null,13)})};
function H1(t0_){const t=t0_,T0=HOOK[2][0],u0=t-T0;                       // （お母さん）で、いつまで、そうしてるの？　画面いっぱいの顔
 const a=q('p',0,1)-.03,b=q('p',0,2)-.03,[x,y]=shk(t,[[T0+.03,46],[a,24],[b,58]]),z=lp(1.75,1,eo(cl(u0/.16)))*(1+.07*eo(pr(t,a,a+.12))+.15*eo(pr(t,b,b+.12)))+.02*u0+(t>b?.07*(t-b):0),on=CUE.p[0].some(([s,e])=>t>s-.02&&t<e-.03),tk=on?.35+.65*Math.abs(sin(t*14)):0;
 fill(t<b?'#ff5a3c':'#d3182c','h1'+(t<b),t<b?'#ec3a20':'#a50d20',mid(.5,.36,.22));focus(960,360,640,70,t<b?'#fff':'#2a0610',t,t<b?.6:.75);
 zoom(z,960,350,x+(t>b?sin(t*71)*4:0),y,()=>{const B=MOM(960,345+sin(t*9)*5,1130,t,{talk:tk,e:t<b?'normal':'angry',look:[0,.85],r:sin(t*3)*.012,hs:2});B.es=2.7;acc(B,'mom')});vig('#3a0410',t<b?.5:.85);
 strip('お母さん',250,130,64,1);
 const p1=pk(t,a,20,10),p2=pk(t,b,20,9);if(t>a)G(()=>{c.translate(720+x,735+y);c.rotate(-.05);c.scale(lp(1.35,1,cl(p1)),lp(1.35,1,cl(p1)));pop('いつまで、',0,0,190,t,a-.3,'#fff',0)});
 if(t>b)G(()=>{c.translate(960+x*.6,945+y*.6);c.rotate(-.03);c.scale(lp(1.5,1,cl(p2)),lp(1.5,1,cl(p2)));pop('そうしてるの？',0,0,232,t,b-.3,'#ffd91f',0)});flash(t,b,.07)}
function H2(t){                       // …これが、いちばん、こたえるんです
 const T=[q('r',0,0)+.12,q('r',0,1)+.05,q('r',0,2)+.05],n=T.filter(g=>t>=g).length,[x,y]=shk(t,[[T[0],26],[T[1],34],[T[2],60]]);
 zoom(1.02+.09*n,960,470,x,y,()=>{fill(['#5a4a8a','#4a3a7a','#38286a','#6a1030'][n],'h2'+n,['#4a3a78','#3a2c66','#2a1c55','#4a0820'][n],mid(.5,.5,.25));if(n)focus(960,520,560-n*30,60,n>2?'#ff8f9f':'#b9a8ff',t,.5);
  const u=n?Math.exp(-7*(t-T[n-1])):0;hn(t,960,1.22,{gy:GY+290,sh:0,sq:1-.10*u,eyes:n>1?'squeeze':n?'shock':'sad',mouth:n>1?'grit':'wave',brow:[10,-.45],head:[u*30*(n%2?-1:1),n*6,.05*(n%2?1:-1)],tear:n>1?1:0,L:{h:[-34,-96],len:200,bend:-1},R:{h:[34,-86],len:200,bend:-1}});
  arrow(1075,760,2.45,eo(pr(t,T[0]-.10,T[0])),1);arrow(850,800,.62,eo(pr(t,T[1]-.10,T[1])),1.05);arrow(985,812,PI-.05,eo(pr(t,T[2]-.10,T[2])),1.35)});
 sfxT('グサッ',1560,300,130,.10,'#ffd91f',t,T[0]);sfxT('グサッ',340,330,160,-.12,'#ff9d3c',t,T[1]);if(t>T[2])sfxT('グサァッ！',1560,590,136,.05,'#ff4a5a',t,T[2]);flash(t,T[2],.08)}
function H0(t){                       // どうしても、縁を切れない人が、いますか？　見る人への問いかけ
 const a=q('k',0,0),b=q('k',0,1)-.04,d=q('k',0,2)-.04,[x,y]=shk(t,[[.03,30],[b,26],[d,56]]),z=lp(1.35,1,eo(cl(t/.16)))*(1+.03*t+.06*eo(pr(t,d,d+.12))),hot=t>=d;
 fill(hot?'#c2182f':'#3a2470','h0'+hot,hot?'#980f22':'#2a1858',mid(.5,.42,.2));focus(960,400,640,64,hot?'#ffd0d6':'#a994ff',t,.5);
 zoom(z,960,420,x,y,()=>{const F=[[960,250,560,'お母さん',MOM,'mom',.0],[330,300,430,'上司',BOSS,'boss',.06],[1590,300,430,'友だち',null,'',.12]];for(const i of[1,2,0]){const [bx,by,w,n,f,k,dl]=F[i],s=eo(pr(t,dl-.05,dl+.10)),yy=by+sin(t*3+i*2)*8,o={e:hot?'angry':i?'side':'normal',look:[0,.9],sc:lp(.6,1,s)};const B=f?f(bx,yy,w,t,o):{c:'or',x:bx,y:yy,w,h:w*.69,r:sin(t*2.6)*.03,t:t+4,es:w/390,...o};k?acc(B,k):bub(B);strip(n,bx,by+w*.345+10,i?54:64,back(cl((t-dl-.04)/.12),1.3))}});vig('#12081f',.7);
 if(t<b)strip('あなたには…',960,770,96,1+.35*(1-eo(cl(t/.12))));
 if(t>b)G(()=>{const p=pk(t,b,20,9);c.translate(960+x*.5,hot?690+y*.5:770+y*.5);c.rotate(-.02);c.scale(lp(1.4,1,cl(p)),lp(1.4,1,cl(p)));pop('縁を切れない人、',0,0,hot?150:190,t,b-.3,'#fff',0)});
 if(hot)G(()=>{const p=pk(t,d,20,9);c.translate(960+x*.6,905+y*.6);c.rotate(-.02);c.scale(lp(1.5,1,cl(p)),lp(1.5,1,cl(p)));pop('いますか？',0,0,250,t,d-.3,'#ffd91f',0)});flash(t,d,.07)}
function HP(t){                       // たとえば、お母さんからの電話。（お母さん）ごはん食べてる？ ちゃんと寝てる？
 const r0=R0+.02,a=q('m',0,0)-.03,b=q('m',0,1)-.03,on=t>=a,rg=on?0:sin(t*85)*.05,[x,y]=shk(t,[[a,18],[b,30]]);
 zoom(1+.04*pr(t,a,b)+.10*eo(pr(t,b,b+.12)),1150,480,x,y,()=>{fill(on?'#ffd23c':'#7fd6ff','hp'+on,on?'#ffc31a':'#5fc6f8',mid(.6,.5,.2));if(on)focus(1240,430,620,56,'#fff',t,.6);
  hn(t,430,1.02,{gy:GY+110,eyes:on?t>b?'squeeze':'shock':'normal',mouth:on?t>b?'grit':'wave':'smile',look:[.9,-.1],brow:on?[10,-.35]:[4,0],head:[t>b?-16:0,0,t>b?-.06:0],R:{h:[250,-70],t:'open',len:285,bend:-.3},L:{h:[-140,-20],len:230,bend:.7}});
  phone(on?900:960,on?690:540,on?1.15:1.55,on?.10:.04+rg,()=>{c.fillStyle=on?'#fff0c0':'#2b2550';c.fillRect(-90,-182,180,364);if(!on){EL(0,-70,52,52,'#ff6b5e',7);for(const k of[-1,0,1])EL(k*34,-116-(k?0:8),20,18,'#7a4a3a',6);for(const k of[-1,1])EL(k*18,-72,6,8,INK,0);txt('お母さん',0,20,40,'#fff',{o:0,f:'Ma',w:900,wh:0});for(const [k,cc] of[[-1,'#ff4a5a'],[1,'#35c46a']])EL(k*48,120,30,30,cc,6)}});
  if(on){const s=eo(pr(t,a-.05,a+.12)),w=lp(120,lp(640,900,eo(pr(t,b,b+.14))),s),tk=CUE.m[0].some(([s,e])=>t>s-.02&&t<e-.03)?.3+.6*Math.abs(sin(t*14)):0,B=MOM(lp(900,1330,s),lp(560,t>b?430:400,s),w,t,{e:'normal',look:[-.7,.5],talk:tk});P(`M905 560Q1010 ${lp(560,640,s)} ${B.x-40} ${B.y+w*.33}`,null,22,INK);P(`M905 560Q1010 ${lp(560,640,s)} ${B.x-40} ${B.y+w*.33}`,null,10,'#ff5a78');acc(B,'mom')}});
 if(!on){strip('たとえば、お母さんからの電話',620,95,70,back(pr(t,r0,r0+.14),1.2));sfxT('プルルル',1450,330,150,.08,'#ffd91f',t,r0+.06)}}
function H6(t){                       // だから今日は、もうひとつの手を、探しにいきます。　がまんする✕ 縁を切る✕ → もうひとつの手
 const a=q('v',0,0),m=q('v',0,1)-.05,g=q('v',0,2),x1=a+.22,x2=a+.56,[x,y]=shk(t,[[x1,20],[x2,24],[m,40]]);
 if(t<m){c.fillStyle='#fffdf4';c.fillRect(0,0,W,H);const k1=back(pr(t,a-.30,a-.08),1.05),k2=back(pr(t,a+.02,a+.24),1.05),bx=(n,A,B)=>{c.fillStyle=A;c.fillRect(0,0,900,860);c.drawImage(dots(n,900,860,30,B,(x,y)=>cl(Math.hypot(x-.5,y-.5)*1.5-.3)),0,0)};
  G(()=>{c.translate(x*.6,y*.6);panel(lp(-980,40,k1),40,900,860,()=>{bx('h6a','#8d74f5','#6a4fe0');hn(t,300,.98,{gy:800,sh:0,eyes:'squeeze',mouth:'grit',tear:1,brow:[10,-.4],L:{h:[-34,-96],len:200,bend:-1},R:{h:[34,-86],len:200,bend:-1}});const B=MOM(670,250,330,t,{e:'angry',look:[-.8,.5]});acc(B,'mom');pop('がまんする',450,765,128,t,a-.35,'#fff',-.03);X2(640,470,1.5,pk(t,x1))});
   if(k2>0)panel(lp(2000,980,k2),40,900,860,()=>{bx('h6b','#ffb0c8','#ff94b4');const B=MOM(610,220,330,t,{e:'normal',look:[-.3,.8]}),K=knot(B);P(`M${K[0]} ${K[1]}Q560 480 470 700`,null,16);P(`M${K[0]} ${K[1]}Q560 480 470 700`,null,7,'#ff5a78');acc(B,'mom');sciss(400,490,.85,1.05,.36+.1*sin(t*14));pop('縁を切る',450,765,128,t,a+.02,'#fff',-.03);X2(640,470,1.5,pk(t,x2))})});return}
 const z=1+.04*pr(t,m,g)+.22*ei(pr(t,g+.35,g+1.05));zoom(z,960,560,x,y,()=>{rays(960,560,30,'#2c1f5e','#38297a',t*.25);c.drawImage(dots('h6c',W+160,H+160,34,'#1d1346',mid(.5,.52,.30)),-80,-80);G(()=>{const r=c.createRadialGradient(960,600,20,960,600,620);r.addColorStop(0,'#fff6c0');r.addColorStop(.35,'#ffd91fcc');r.addColorStop(1,'#ffd91f00');c.globalAlpha=.9;c.fillStyle=r;c.fillRect(-80,-80,W+160,H+160)});
  const k=pk(t,m,13,7);G(()=>{c.translate(960,1010);c.scale(k,k);post(0,0,1.55,{sil:'#120b2a'})});G(()=>{c.translate(960,430+sin(t*5)*8);c.rotate(sin(t*4)*.06);c.scale(k,k);pop('？',0,0,270,t,m-.4,'#fff',0)});for(let i=0;i<7;i++)spark(500+hash(i)*920,330+hash(i+4)*560,1.1,t+i,'#fff')});
 pop('もうひとつの手',960,140,190,t,m,'#ffd91f',-.02,1.6);if(t>m+.35)strip('がまんでも、絶縁でもなく',960,815,62,back(pr(t,m+.35,m+.5),1.2));flash(t,m,.07)}
const mic=(x,y,s,t)=>G(()=>{c.translate(x,y);c.scale(s,s);P('M0 210V330M-120 340H120',null,40);P('M0 210V330M-120 340H120',null,18,'#8a93a8');P('M-170 0C-170 270 170 270 170 0',null,38);P('M-170 0C-170 270 170 270 170 0',null,17,'#8a93a8');RR(-110,-290,220,430,110,'#5b6ee1',13);for(let i=0;i<5;i++)P(`M-84 ${-190+i*54}H84`,null,7,'#fff')});
const kata=(x,y,k,a,b,col,ic)=>{if(k<=.01)return;G(()=>{c.translate(x,y);c.scale(k,k);RR(-540+12,-105+14,1080,210,26,INK,0);RR(-540,-105,1080,210,26,'#fffdf4',12);RR(-540,-105,200,210,26,col,12);ic();txt(a,90,-48,46,'#5a4a8a',{o:0,f:'Ma',w:900});txt(b,90,32,b.length>8?74:88,INK,{o:0})})};
function NA(t){                       // この本を書いた、メル・ロビンズ。　どんな人かを、出版社の著者紹介の言葉で見せる（似顔は出さない）
 const a=q('n',0,0),b=q('n',0,1)-.03,b1=NB1,b2=NB2,b1b=q('n',0,3)+.46,[x,y]=shk(t,[[b,34],[b1,18],[b1b,14],[b2,28]]);
 zoom(1+.004*(t-a)+.03*eo(pr(t,b,b+.12)),960,540,x,y,()=>{rays(430,560,26,t<b?'#ffc31a':'#ffb0c8',t<b?'#ffb400':'#ff9cba',t*.14);c.drawImage(dots('na'+(t<b),W+160,H+160,34,t<b?'#f39a00':'#ff7fa8',mid(.25,.5,.42)),-80,-80);
  if(t>b1)G(()=>{const s=pk(t,b1,11,8);c.translate(372,560);c.scale(s,s);EL(0,0,352,352,'#4fb8ff',13);c.save();c.beginPath();c.arc(0,0,346,0,7);c.clip();const o=(t-b1)*46;for(const [gx,gy,gs] of[[-430,-190,1.15],[-150,120,.95],[120,-230,1.2],[330,90,1.1],[-640,60,1]])G(()=>{c.translate(gx+o,gy);c.scale(gs,gs);P('M-90 -40C-60 -110 40 -100 70 -50C130 -40 120 40 60 50C50 110 -20 120 -30 60C-90 60 -120 0 -90 -40Z','#6fd36b',9)});c.restore();
   for(let i=0;i<11;i++){const A=-2.75+i*.42,g=b1+.12+i*.09,k_=pk(t,g,16,9);if(t>g)G(()=>{c.translate(cos(A)*352,sin(A)*352);c.scale(k_,k_);EL(0,0,30,30,['#ffd91f','#ff6b5e','#ffffff','#b48cff'][i%4],8);EL(-9,-2,4,6,INK,0);EL(9,-2,4,6,INK,0);c.beginPath();c.arc(0,0,33,PI*1.05,PI*1.95);c.lineWidth=8;c.strokeStyle='#5b6ee1';c.stroke();EL(-32,2,8,12,'#5b6ee1',5);EL(32,2,8,12,'#5b6ee1',5)})}});
  for(let i=0;i<3;i++){const u=(t*1.1+i/3)%1;if(t>b1)G(()=>{c.globalAlpha=(1-u)*.8;EL(372,560,240+u*330,240+u*330,null,14,'#fff')})}
  book(372,lp(1500,560,eo(cl((t-a+.18)/.2)))+sin(t*2.2)*6,1.06,-.06+sin(t*1.7)*.012)});
 strip('この本を書いたのは',1240,120,62,back(pr(t,a-.05,a+.12),1.2));
 if(t>b)G(()=>{const p=pk(t,b,20,9);c.translate(1250+x*.5,270+y*.5);c.rotate(-.02);c.scale(lp(1.4,1,cl(p)),lp(1.4,1,cl(p)));pop('メル・ロビンズ',0,0,168,t,b-.3,'#ffd91f',0)});
 if(t>b1&&t<b1b)G(()=>{const p=pk(t,b1,20,9);c.translate(1250+x*.6,600+y*.6);c.rotate(-.02);c.scale(lp(1.4,1,cl(p)),lp(1.4,1,cl(p)));pop('世界',0,-130,120,t,b1-.3,'#fff',0);pop('194か国',0,50,236,t,b1-.3,'#6cf0ff',0)});
 kata(1250+x*.3,505,t<b1b?0:pk(t,b1b,18,9),'世界194か国で聞かれる','番組の司会者','#6cc6ff',()=>mic(-440,-6,.23,t));
 kata(1250+x*.3,765,pk(t,b2,18,9),'世界的に知られる','行動を変える専門家','#ffd91f',()=>{G(()=>{c.translate(-440,0);P('M-52 40C-70 -10 -58 -70 0 -72S66 -20 48 10L60 26L46 34V56H10V76H-40Z','#ff8fb8',9);P('M-26 -8L-6 14L30 -30',null,14,'#fff')})});
 if(t>b2+.2)txt('※あさ出版の著者紹介より',1250,918,32,INK,{o:0,f:'Ma',w:900});flash(t,b,.07)}
const NB1=q('n',0,2)-.05,NB2=q('n',0,4)-.05,R0=q('m',0)-.70,HOOK=[[0,H0],[q('w',0)-.24,t=>L5(OT(t))],[q('n',0)-.20,NA],[R0,HP],[q('p',0)-.10,H1],[q('r',0)-.12,H2],[q('v',0)-.34,H6],[q('x',0)-.24,t=>L6a(OT(t))],[q('x',1)-.14,t=>L6b(OT(t))],[q('x',4)-.16,t=>L7(OT(t))]],T_W=HOOK[1][0],T_N=HOOK[2][0],T_M=HOOK[3][0],T_V=HOOK[6][0],T_X=HOOK[7][0],T_X4=HOOK[9][0];
