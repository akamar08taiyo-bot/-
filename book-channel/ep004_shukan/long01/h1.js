// ---- 始まり ----
const TB=()=>K('ta')-.16;
function a2(t){base('#9fd3c4',.66);const a=TB(),k=pr(t,a+.02,a+.2),y=lp(-560,500,k*k),q=wb(t,a+.2,.12,24,7);
 if(k>=1)for(let i=0;i<12;i++){const p=pr(t,a+.2,a+.95),u=PI+i/11*PI;if(p<1){seed(200+i);G(()=>{c.globalAlpha=1-p;wc(el(960+cos(u)*(300+eo(p)*330),820+sin(u)*eo(p)*170,lp(46,14,p)),'#e8d9b4',{e:3})})}}
 seed(220);wc(el(960,858,390*k,40),'#4f7d70',{a:.4,wet:.8,e:2});at(960,y+360,1,-.04+q*.3,()=>G(()=>{c.scale(1+q*.5,1-q);c.translate(0,-360);hon(t)}));
 [[330,560,0],[1590,560,1]].forEach(([x,y,i])=>{const s=a+.5+i*.12,z=pk(t,s,12,8);if(t>s)tori(x,840-Math.abs(sin((t-s)*7))*50,.95*z,{id:4+i,mood:'happy',wing:[-1.5+.3*sin(t*20),-1.5-.3*sin(t*20)]})});note('本の絵は、イメージです')}
// 年間1位と、はじめの6000部
const hiramono=(x,y,w,i)=>{seed(5000+i*7);const col=['#2f6f62','#e8c25a','#c8604f','#6b9ac4','#8fb56a','#d98f4e'][i%6],o=(hash(i)-.5)*26;dr(poly([[x-w/2+o,y-34],[x+w/2+o,y-35],[x+w/2+o,y],[x-w/2+o,y+1]],1),col,4,{e:3});ln([[x-w/2+o+14,y-9],[x+w/2+o-4,y-10]],7,'#fff6df')};
function a4(t){base('#f3d48a',.6);const a=K('n1a')-.14,b=K('n2a')-.08,d=K('n3a')-.05,e=K('n3b')-.05,up=eo(pr(t,b,Ke('n2a')+.1)),n=Math.round(lp(4,22,up)),sh=io(pr(t,d,d+.4)),X=lp(960,1330,sh);
 kage(X,866,330);G(()=>{const h=24*34-690;c.translate(0,0);for(let i=0;i<n;i++){const s=b+i*.03,y=862-i*34;if(y>90||1)hiramono(X,y+(t<b+.6?-30*(1-pr(t,s,s+.12)):0),300,i)}});
 const z=pk(t,a+.08,14,8),y1=862-n*34;
 if(t<d+.3)G(()=>{c.globalAlpha=1-pr(t,d,d+.3);at(960,345,z*lp(1,.0,pr(t,b-.05,b+.2)),0,()=>{seed(5100);dr(P([[-110,40],[-128,-56],[-60,-8],[0,-92],[60,-8],[128,-56],[110,40],[0,54]],1.5),'#f6c445',6)});
  if(t<b+.15){T('2026年 年間ベストセラー',960,150,96,INK,{o:'#fff8e4',ow:20,k:pk(t,F('n1a',.4),16,9)*(1-pr(t,b-.02,b+.12))});hanko('総合 1位',960,590,190,t,K('n1b')-.04,{sd:1})}});
 if(t>b)G(()=>{c.translate(lp(480,420,sh),lp(400,250,sh));const q=lp(1,.62,sh);c.scale(q,q);seed(5120);G(()=>{const k=spr(t-b-.1,15,8);c.scale(k,k);wc(P([[-420,-100],[-160,-138],[170,-120],[430,-106],[448,30],[410,140],[90,158],[-240,146],[-436,118]],4),'#fff3b8',{a:.95,e:12})});T(up<1?Math.max(1,Math.round(lp(.6,100,up)))+'万部':'100万部',0,18,210,RED,{f:'Ka',o:'#fff8e4',ow:22});T('シリーズ累計',0,-172,96,INK,{o:'#fff8e4',ow:20,k:pk(t,b,15,9)})});
 if(t>d){at(560,866,pk(t,e-.1,13,8),0,()=>{hiramono(0,-4,300,2);hiramono(0,-38,300,4)});T('はじめは…',560,520,84,INK,{k:pk(t,F('n3a',.3),15,9)});hanko('6000部',560,690,120,t,e,{sd:2,col:'#33658a'});
  if(t>e+.4){const p=eo(pr(t,e+.4,e+.8));yaji(770,740,250*p,'#ee9a4a',5140,-.42)}}
 note('SBクリエイティブ発表（2026年12月1日、電子書籍をふくむ）','順位は日販・トーハン調べ／はじめの部数は週刊文春（2025年11月）')}
// あなたのせいじゃない、脳のせい
function a5(t){base('#c5d5ea',.68);const a=K('n4a')-.14,b=K('n5b')-.05,d=K('n6a')-.05,w=eo(pr(t,b,b+.5)),R=io(pr(t,d-.1,d+.25));kage(560,866,190);
 at(560,860,1.18,0,()=>hito(0,0,1,{t,id:1,mood:t<b?'sad':t<d?'wow':'happy',look:t>d?1:0,hl:t<b?[-60,-150]:[-88,-140],hr:t>d+.2?[150,-250]:[70,-150],lean:t<b?.03*sin(t*3):0}));
 if(w<1){G(()=>{c.globalAlpha*=1-w;kumo(560-w*700,170-w*40,1.25,'#8797ad',5200);for(let i=0;i<7;i++){const p=(t*1.4+i/7)%1;seed(5210+i);ln([[440+i*40-w*600,240+p*150],[434+i*40-w*600,276+p*150]],6,'#5f7fa6')}});T('わたしの せい…',560-w*700,170,52,'#fff',{f:'Kl',a:1-w})}
 const k=pk(t,a+.1,12,8);at(lp(1260,1240,R),lp(520,300,R),k*lp(1,0,R),.03*sin(t*2),()=>{hon(t)});
 if(t>b)G(()=>{c.globalAlpha=1-pr(t,d-.08,d+.1);at(1000,250,pk(t,b,15,9),-.04,()=>{seed(5230);dr(P([[-330,-90],[0,-108],[330,-92],[346,40],[280,96],[-120,100],[-210,160],[-206,96],[-330,80]]),'#fffdf4',5);T('あなたの せいじゃない',0,-4,62,RED,{f:'Ka'})})});
 if(t>d-.15){const z=spr(t-d+.1,12,7);kage(1240,868,190*z);at(1240,866,1.75*z,0,()=>nou(0,0,1,{t,id:1,mood:t<d+.55?'wow':'sorry',aL:.3,aR:t<d+.5?.3:1.5+.12*sin(t*14)}));hanko('脳の せい',1240,230,130,t,d+.18,{sd:3,r:.05})}
 note('「続けられないのはあなたのせいではなく、脳のせい」','（出版社の紹介文より）')}
// 今日の22個
const NI=[kutsu,ki2,ball,heart2,enpitsu,kotoba,tokei,ren,mittsu,sara,deko,keki2,sma,yu,te_,me_,butaban,kami,asa,clover,kasa,mega];
function ki2(n){seed(n);limb([[0,60],[0,10]],12,'#a9774a');dr(el(0,-18,48,46),'#8fc07a',4)}function ball(n){seed(n);dr(el(0,0,46),'#ee7f5c',4);ln([[-44,-8],[0,8],[44,-8]],4)}function heart2(n){heart(0,2,.8,n)}
function ren(n){seed(n);pen(el(-24,0,34,24,10),15,INK);pen(el(-24,0,34,24,10),8,'#6fb8a5');pen(el(24,0,34,24,10),15,INK);pen(el(24,0,34,24,10),8,'#f6c445')}function sara(n){seed(n);dr(el(0,6,62,40),'#fffdf4',4);dr(el(0,2,34,20),'#f3b06a',4)}
function deko(n){seed(n);dr(el(0,6,48,52),'#fbd9bb',4);ln([[-20,14],[-8,18],[2,14]],5);ln([[10,14],[20,18],[30,14]],5);ln([[44,-56],[14,-26]],16,INK);ln([[44,-56],[14,-26]],9,'#fbd9bb')}function keki2(n){cake1(n)}function sma(n){sumaho(0,0,.62,.1,n%9);batsu(0,0,34,RED,11)}function yu(n){mug(-8,14,.62,n%5,0)}
function te_(n){seed(n);limb([[0,62],[0,10]],22,'#e0a63c');dr(P([[-24,14],[-30,-20],[-26,-54],[-12,-26],[-6,-62],[6,-28],[18,-58],[20,-22],[34,-34],[26,14],[0,24]],1),'#fbd9bb',4)}function me_(n){seed(n);dr(P([[-62,0],[-30,-32],[30,-32],[62,0],[30,30],[-30,30]]),'#fff',4);c.fillStyle='#4a3020';c.fill(el(0,0,22));c.fillStyle='#fff';c.fill(el(7,-8,7))}
function kami(n){seed(n);dr(poly([[-42,-54],[42,-55],[42,54],[-42,55]],1),'#fffdf4',4);[-24,0,24].forEach((y,i)=>ln([[-26,y],[26-i*12,y]],5,'#6b86a6'))}function asa(n){seed(n);dr(el(0,14,36),'#f6b445',4);for(let i=0;i<7;i++){const u=PI+i/6*PI;ln([[cos(u)*46,14+sin(u)*46],[cos(u)*64,14+sin(u)*64]],6,'#ee8f2e')}}
function clover(n){seed(n);ln([[4,10],[14,62]],7,'#5d9a5a');[0,1,2,3].forEach(i=>G(()=>{c.rotate(i*PI/2+PI/4);dr(P([[0,0],[-26,-18],[-24,-46],[0,-38],[24,-46],[26,-18]],1),'#8cc56f',3)}))}function kasa(n){seed(n);ln([[0,-10],[0,54],[14,60],[22,48]],7,'#7a5a36');dr(P([[-62,2],[-44,-40],[0,-60],[44,-40],[62,2],[30,-8],[0,4],[-30,-8]],1),'#f6c445',4)}
function mega(n){seed(n);dr(poly([[-50,-16],[40,-52],[40,48],[-50,16]],1.5),'#ee7f5c',4);dr(poly([[-62,-18],[-46,-18],[-46,18],[-62,18]],1),'#fffdf4',4);[-26,0,26].forEach((y,i)=>ln([[52,y],[70,y*1.3]],6,RED))}
function a7(t){base('#e7d6ee',.66);const a=K('w2a')-.14,b=K('w2b')-.05,d=K('w3a')-.08,f=K('w3c')-.05,out=io(pr(t,d,d+.35));
 for(let i=0;i<22;i++){const r=i<8?0:i<15?1:2,col=r==0?i:r==1?i-8:i-15,cnt=[8,7,7][r],x=960+(col-(cnt-1)/2)*216,y=212+r*226,s=a+.2+i*.055,z=pk(t,s,14,9);if(t<s)continue;const last=i==21;if(!last&&out>=1)continue;
  const X=last?lp(x,960,out):x,Y=last?lp(y,420,out):y+out*900,k=last?lp(1,2.3,out):1;if(last){c.save();}
  at(X,Y,z*k*(1+wb(t,b+i*.02,.14)),.05*sin(t*2.4+i)+(last?0:out*(hash(i)-.5)*2),()=>{seed(5300+i*30);const flip=last&&t>d?1:0;dr(poly([[-92,-98],[92,-100],[92,98],[-92,100]],2),flip?'#fff0b8':'#fffdf4',4);if(last&&t<f+.25){T('？',0,4,150,RED,{f:'Ka'})}else G(()=>{c.scale(.95,.95);NI[i](5310+i*30)});T(String(i+1),-68,-74,30,'#a58a5c')});if(last)c.restore()}
 if(t>F('w2b',.4)&&t<d+.2)T('明日できる 22個',960,820,120,RED,{f:'Ka',o:'#fff8e4',ow:26,k:pk(t,F('w2b',.4),16,9)*(1-out)});
 if(t>d+.3){at(420,560,pk(t,K('w3b')-.05,13,8),-.04,()=>{box(0,0,470,210,'#fffdf4',5970);T('著者の 堀田さん',0,-42,54,INK);T('自分で やって…',0,42,54,'#7a5a36')});if(t>f)hanko('本当に やせた',1500,560,96,t,f,{sd:4,r:.06})}
 note('著者が実践して減量に成功（出版社の紹介より）')}
// 三つの原理
function b1(t){base('#cfe6c9',.66);const a=K('p1a')-.14,q=['p2a','p3a','p4a'].map(i=>K(i)-.05),z=K('p5a')-.05;hiraki(io(pr(t,a,a+.4)));
 T('続けるための',960,190,70,INK,{k:pk(t,K('p1b')-.05,15,9)*(1-.0)});
 [['まず 動く','#ee9a4a',kutsu],['くっつける','#6fb8a5',ren],['環境を 使う','#6b9ac4',sara]].forEach(([s,col,ic],i)=>{const x=440+i*520,e=a+.55+i*.18,on_=t>q[i],k=pk(t,e,13,8);if(t<e)return;at(x,520,k*(1+wb(t,q[i],.16)),(i-1)*.03,()=>{seed(5400+i*20);dr(poly([[-220,-240],[222,-244],[220,240],[-222,242]],2),on_?'#fffdf4':'#e9e0c8',5);seed(5410+i*20);wc(el(0,-70,128,118),col,{a:on_?.85:.3,e:8});if(on_){G(()=>{c.translate(0,-70);c.scale(1.5,1.5);ic(5430+i*40)});T(s,0,150,s.length>5?72:84,INK,{f:'Ka',k:pk(t,q[i],16,9)})}else T('？',0,-64,150,'#b09a74',{f:'Ka'});T(String(i+1),-176,-190,64,RED,{f:'Ka'})})});
 if(t>z){const k=pk(t,z,12,8),g=pr(t,F('p5a',.42),F('p5a',.42)+.3);G(()=>{c.globalAlpha=.55*pr(t,z,z+.2);c.fillStyle='#fff6df';c.fillRect(0,0,W,900)});tori(960,860,1.75*k,{id:6,mood:g>0?'peek':'go',band:g>0?2:1,wing:g>0?[.4,.4]:[-1.8+.2*sin(t*22),.5]});T('気合い',1440,330,170,RED,{f:'Ka',o:'#fff8e4',ow:26,k,r:.05});if(g>0){seed(5490);ln([[1180,400-8],[1180+520*eo(g),262]],26,'#3f4a5c')}}
 note('三つの原理は、週刊文春の紹介記事（2025年11月）より')}
