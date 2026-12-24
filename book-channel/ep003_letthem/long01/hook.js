// 新しい出だし：いちばん強い場面から入る。p=いつまで、そうしてるの？ r=こたえるんです s=もどってくる／切れない u=縁を切れない人 v=もうひとつの手 w=本 x=四つの風船
const OT=t=>{const M=OPENMAP;if(t<=M[0][1])return M[0][0]+(t-M[0][1]);for(let i=0;i+1<M.length;i++)if(t<M[i+1][1]){const [a,b]=M[i],[c2,d]=M[i+1];return a+(t-b)*(c2-a)/(d-b)}const e=M[M.length-1];return e[0]+(t-e[1])};
const shk=(t,L)=>L.map(([g,a])=>shake(t,g,a)).reduce((x,y)=>[x[0]+y[0],x[1]+y[1]],[0,0]);
const flash=(t,t0,d=.09,col='#fff')=>{const u=t-t0;if(u>=0&&u<d)tone(col,.85*(1-u/d))};
const vig=(col,a=.75)=>G(()=>{const g=c.createRadialGradient(960,480,420,960,540,1250);g.addColorStop(0,col+'00');g.addColorStop(1,col);c.globalAlpha=a;c.fillStyle=g;c.fillRect(-80,-80,W+160,H+160)});
const arrow=(tx,ty,ang,u,s=1)=>{if(u<=0)return;const d=lp(1500,0,u);G(()=>{c.translate(tx-cos(ang)*d,ty-sin(ang)*d);c.rotate(ang);c.scale(s,s);P('M0 0H-330',null,32);P('M0 0H-330',null,14,'#ffd91f');P('M40 0L-36 -38V38Z','#ff5a5a',11);for(const k of[-1,1])P(`M-300 0L-352 ${k*46}M-266 0L-318 ${k*46}`,null,13)})};
function H1(t){                       // （お母さん）で、いつまで、そうしてるの？　画面いっぱいの顔
 const a=q('p',0,1)-.03,b=q('p',0,2)-.03,[x,y]=shk(t,[[.03,46],[a,24],[b,58]]),z=lp(1.75,1,eo(cl(t/.16)))*(1+.07*eo(pr(t,a,a+.12))+.15*eo(pr(t,b,b+.12)))+.02*t+(t>b?.07*(t-b):0),on=CUE.p[0].some(([s,e])=>t>s-.02&&t<e-.03),tk=on?.35+.65*Math.abs(sin(t*14)):0;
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
function H3(t){                       // 放しても、もどってくる。
 const f=q('s',0,0)-.02,h=q('s',0,1)+.30,u=pr(t,f,h),out=sin(PI*Math.pow(u,.8)),[x,y]=shk(t,[[h,60]]),on=t>=h,e=on?Math.exp(-5*(t-h)):0;
 zoom(1.04+.10*e,820,520,x,y,()=>{day(GY+20);if(u>0&&u<1)focus(960,420,680,46,'#fff',t,.7);const s=1.0,H0=hn(t,on?650:600,s,{gy:GY+90,rot:on?-.16*e-.05:.06*(1-u),sq:1-.16*e,eyes:on?'squeeze':u<.45?'happy':'shock',mouth:on?'grit':u<.45?'open':'o',look:[.9,-.4],brow:[10,-.2],head:on?[-30*e-10,0,-.12]:[0,0,0],R:{h:[240,-300],t:'open',len:285,bend:-.4},L:{h:on?[-230,-240]:[-150,-20],t:'open',len:260,bend:.5}});
  const w=on?600:lp(380,600,u),B=MOM(lp(860,960,u)+out*1250,lp(330,470,u)-out*170,w,t,{e:on?'smile':u<.5?'normal':'smile',look:[-.8,.4],r:on?-.10:out*.6*(u<.5?1:-1),sx:on?1-.22*e:1+.15*out,sy:on?1+.20*e:1-.08*out});B.es=w/420;
  if(u>.5&&u<1)for(let i=1;i<5;i++)G(()=>{c.globalAlpha=.22;EL(B.x+i*90,B.y-i*14,w*.42,w*.29,'#ff5a50',0)});tail(B,t*2,150);acc(B,'mom')});if(on)sfxT('ボヨンッ！',1330,170,170,.05,'#ffd91f',t,h);flash(t,h,.06)}
function H4(t){                       // 切ろうとしても、切れない。
 const k=q('s',0,2),g1=k+.24,g2=k+.62,n=q('s',0,3),b=n+.10,[x,y]=shk(t,[[g1,26],[g2,34],[b,64]]),br=t>=b;
 zoom(1.05+.05*pr(t,k,n+1),960,540,x,y,()=>{fill(br?'#7a1238':'#4a3a8a','h4'+br,br?'#58082a':'#38296e',mid(.45,.5,.2));focus(820,540,500,60,'#fff',t,br?.75:.35);
  const v=br?wob(t,b,60,40,7):wob(t,g1,20,44,9)+wob(t,g2,26,44,9),d=`M${900} -120Q${800+v} 540 ${900} 1200`;P(d,null,128);P(d,null,102,'#fff4e0');c.save();c.lineCap='butt';c.setLineDash([34,44]);c.lineDashOffset=0;c.strokeStyle='#ff5a78';c.lineWidth=102;c.stroke(new Path2D(d));c.restore();P(d,null,9,'#ffffffaa');
  const op=br?.5:Math.max(.10,.62-.52*(eo(pr(t,k,g1))-pr(t,g1+.08,g2-.12)+ei(pr(t,g2-.12,g2))));const r=br?t-b:0;G(()=>{c.translate(1210+r*760,560-r*500+r*r*2200);sciss(0,0,1.75,-1.57+r*9,op)});
  if(br)for(let i=0;i<9;i++){const a=i/9*2*PI+.3,l=eo(pr(t,b,b+.35));G(()=>{c.translate(870+cos(a)*l*520,540+sin(a)*l*400);c.rotate(a+t*9);P('M-26 -16L30 0L-20 22Z',i%2?'#dfe6f2':'#ffd91f',7)})}});
 for(const [g,xx] of[[g1,470],[g2,520]])if(t>g&&!br)sfxT('ガキッ',xx,g===g1?250:830,150,-.1,'#ffd91f',t,g);if(br)sfxT('切れないッ！',590,300,150,-.07,'#ffd91f',t,b);flash(t,b,.08)}
function H5(t){                       // どうしても、縁を切れない人が、います。
 const a=q('u',0,0),b=q('u',0,1),d=q('u',0,2);fill('#1a1236','h5','#120b28',mid(.7,.4,.1));G(()=>{const g=c.createRadialGradient(1440,560,60,1440,560,760);g.addColorStop(0,'#ff5a50');g.addColorStop(1,'#ff5a5000');c.globalAlpha=.42;c.fillStyle=g;c.fillRect(0,0,W,H)});
 zoom(1+.05*pr(t,a,d+1),1440,560,0,0,()=>{const B=MOM(1440,250+sin(t*1.6)*8,540,t,{e:'normal',look:[-.1,.9],r:sin(t*1.5)*.02,hs:1.6});B.es=1.3;const s=.62,h={x:1440,y:GY+100-172*s,s,sway:sin(t*2)*.2,sq:1,eyes:'sad',mouth:'frown',brow:[10,-.45],look:[0,-.8],L:{h:[-120,-20],len:230,bend:.6},R:{h:[190,-330],len:275,bend:.5},blush:1};EL(1440,GY+96,130,14,'#00000055',0);str(knot(B),hw(h,h.R.h),0,t,12,'#fff');str(knot(B),hw(h,h.R.h),0,t,6,'#ff3d5a');hana(h);acc(B,'mom')});
 if(t>a-.05)G(()=>{c.globalAlpha=pr(t,a-.05,a+.15);txt('どうしても、',560,270,84,'#fff',{o:0,wh:0})});if(t>b-.05)pop('縁を切れない',600,460,178,t,b-.05,'#fff',-.02);if(t>b+.55)pop('人が、いる。',600,690,178,t,Math.min(d-.05,b+.75),'#ff5a78',-.02)}
function H6(t){                       // だから今日は、もうひとつの手を、探しにいきます。
 const a=q('v',0,0),m=q('v',0,1)-.05,g=q('v',0,2),x1=a+.18,x2=a+.52,[x,y]=shk(t,[[x1,20],[x2,24],[m,40]]);
 if(t<m){c.fillStyle='#fffdf4';c.fillRect(0,0,W,H);const k1=back(pr(t,a-.15,a+.05),1.05),k2=back(pr(t,a+.16,a+.36),1.05);G(()=>{c.translate(x*.6,y*.6);panel(lp(-980,40,k1),40,900,860,()=>{c.fillStyle='#8d74f5';c.fillRect(0,0,900,860);c.drawImage(dots('l3a',900,860,30,'#6a4fe0',(x,y)=>cl(Math.hypot(x-.5,y-.5)*1.5-.3)),0,0);bigFist(450,420,.78,t,.5);pop('にぎる',450,770,140,t,a-.1,'#fff',-.03);X2(450,390,1.9,pk(t,x1))});if(k2>0)panel(lp(2000,980,k2),40,900,860,()=>{c.fillStyle='#ffb0c8';c.fillRect(0,0,900,860);c.drawImage(dots('h6b',900,860,30,'#ff94b4',(x,y)=>cl(Math.hypot(x-.5,y-.5)*1.5-.3)),0,0);sciss(450,430,1.05,.5,.36+.1*sin(t*14));pop('切る',450,770,140,t,a+.2,'#fff',-.03);X2(450,390,1.9,pk(t,x2))})});return}
 const z=1+.04*pr(t,m,g)+.22*ei(pr(t,g+.35,g+1.05));zoom(z,960,560,x,y,()=>{rays(960,560,30,'#2c1f5e','#38297a',t*.25);c.drawImage(dots('h6c',W+160,H+160,34,'#1d1346',mid(.5,.52,.30)),-80,-80);G(()=>{const r=c.createRadialGradient(960,600,20,960,600,620);r.addColorStop(0,'#fff6c0');r.addColorStop(.35,'#ffd91fcc');r.addColorStop(1,'#ffd91f00');c.globalAlpha=.9;c.fillStyle=r;c.fillRect(-80,-80,W+160,H+160)});
  const k=pk(t,m,13,7);G(()=>{c.translate(960,1010);c.scale(k,k);post(0,0,1.55,{sil:'#120b2a'})});G(()=>{c.translate(960,430+sin(t*5)*8);c.rotate(sin(t*4)*.06);c.scale(k,k);pop('？',0,0,270,t,m-.4,'#fff',0)});for(let i=0;i<7;i++)spark(500+hash(i)*920,330+hash(i+4)*560,1.1,t+i,'#fff')});
 pop('もうひとつの手',960,150,190,t,m,'#ffd91f',-.02,1.6);flash(t,m,.07)}
const HOOK=[[0,H1],[q('r',0)-.12,H2],[q('s',0)-.14,H3],[q('s',0,2)-.14,H4],[q('u',0)-.30,H5],[q('v',0)-.17,H6],[q('w',0)-.26,t=>L5(OT(t))],[q('x',0)-.24,t=>L6a(OT(t))],[q('x',1)-.14,t=>L6b(OT(t))],[q('x',4)-.16,t=>L7(OT(t))]];
