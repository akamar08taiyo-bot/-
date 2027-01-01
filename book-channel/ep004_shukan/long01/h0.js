// 1：三日坊主という生きもの
function s1(t){base('#ffe39a',.62);const f=K('qb')-.02,g=pr(t,f,f+.28),n=t<.62?1:t<.98?2:3;
 // 放射の筆あと（やる気）
 if(g<1)G(()=>{c.globalAlpha=.75*(1-g);for(let i=0;i<14;i++){const u=i/14*2*PI+B*.02;seed(20+i);wc(poly([[760+cos(u-.05)*330,520+sin(u-.05)*330],[760+cos(u)*(640+40*sin(i*3+B)),520+sin(u)*(520+30*cos(i*5+B))],[760+cos(u+.05)*330,520+sin(u+.05)*330]],3),i%2?'#f39a3d':'#f6c445',{e:4})}});
 seed(60);wc(el(760,850,360,46),'#b99a6a',{a:.5,wet:.8,e:3});
 const hop=g<1?-Math.abs(sin(t*9))*36*(1-g):0;
 if(t<f+.12)tori(760,800+hop,1.62,{id:1,mood:'go',band:1,wing:[-1.9+.2*sin(t*24),.5],lean:.05*sin(t*18)});
 else{const k=spr(t-f-.12,13,8);tori(760,lp(760,832,k),1.62,{id:1,mood:t>F('qb',.5)-.05?'peek':'sleep',flat:k,band:2,wing:[.4,.4],br:.03*sin(t*5)});
  for(let i=0;i<3;i++){const p=(t*.55+i/3)%1;T('z',1010+p*110+i*8,560-p*190,40+p*56,'#6b86a6',{a:sin(p*PI),r:.2})}}
 // やるぞ！ の文字が、くたっと落ちる
 const dy=pr(t,f,f+.5);T('やるぞ！',430,lp(235,900,dy*dy),lp(168,150,dy),RED,{f:'Ka',o:'#fff8e4',ow:26,r:lp(-.12,.5,dy),k:lp(.86,1,spr(t+.08,16,9)),a:1-pr(t,f+.3,f+.5)});
 // 日めくり
 at(1440,470,1,.03+wb(t,.62,.06)+wb(t,.98,.06),()=>{seed(100);dr(poly([[-215,-262],[218,-266],[222,268],[-212,264]]),'#fffdf4',5);seed(110);dr(poly([[-222,-300],[224,-304],[222,-208],[-220,-204]]),RED,5);T('はじめて',0,-254,58,'#fff8e4');T(String(n),-34,-20,330,INK,{f:'Ka'});T('日目',0,196,86,INK,{f:'Kl'});
  [[.62,1],[.98,2]].forEach(([a,m])=>{const p=pr(t,a,a+.3);if(p>0&&p<1)G(()=>{c.translate(-40-p*420,-60-p*260+p*p*760);c.rotate(-p*1.5);c.globalAlpha=1-p*p;seed(130+m);dr(poly([[-200,-190],[200,-190],[196,230],[-198,226]],4),'#fffdf4',4);T(String(m),0,0,300,INK,{f:'Ka'})})})});
 const s=pk(t,f+.38,18,11);if(t>f+.38)at(1530,650,lp(1.8,1,Math.min(1.1,s)),-.2,()=>{seed(150);const p=poly([[-200,-66],[200,-70],[204,66],[-198,70]],2);wc(p,'#fff3e6',{a:.9,wet:.1,e:2});pen(p,11,RED);T('おしまい',0,4,92,RED,{f:'Ka'})});
 // 図鑑の札
 const l=pk(t,F('qb',.5)-.22,14,10);if(t>F('qb',.5)-.22)at(300,520,l,-.03,()=>{seed(170);dr(poly([[-250,-150],[254,-154],[250,152],[-252,148]]),'#fff9e8',4);seed(176);ln([[-224,-34],[0,-31],[226,-35]],3,'#a58a5c');T('ミッカボウズ',0,-88,66,INK,{f:'Ka'});T('（三日坊主）',0,2,46,'#7a5a36');T('生きる長さ：三日',0,86,50,RED)})}
// 3：著者のページ
const T3=()=>K('aa')-.14;
function s3(t){base('#cfe0f2',.7);const a=T3(),o=io(pr(t,a+.05,a+.5));hiraki(o);note('肩書きは、出版社の発表から');
 const b=pk(t,F('aa',.42)-.05,13,8);if(t>F('aa',.42)-.05){at(560,640,b,0,()=>daigaku(t));T('明治大学 教授',560,196,82,INK,{f:'Kl',k:b})}
 const n=pk(t,K('ab')-.05,15,9);if(t>K('ab')-.05)at(560,742,n,-.02,()=>{seed(330);dr(poly([[-330,-92],[334,-96],[330,94],[-332,90]]),'#fff4c9',5);T('ほった　しゅうご',-40,-58,32,'#7a5a36');T('堀田 秀吾',-44,16,108,INK,{f:'Ka'});T('さん',268,34,54,INK)});
 const w=pk(t,K('ba')-.05,14,8);if(t>K('ba')-.05)at(1146,352,w*.96,.03*sin(t*3),()=>{seed(350);dr(P([[-190,-110],[0,-132],[190,-108],[214,0],[180,100],[20,122],[-60,118],[-128,176],[-124,108],[-206,60],[-216,-30]]),'#fff',5);T('言葉',0,-2,132,'#2f6d9e',{f:'Ka'})});
 const h=K('ba')+.5,z=pk(t,h,14,8);if(t>h)at(1556,486,z*.94*(1+.04*Math.max(0,sin(t*8))),-.05,()=>{seed(370);dr(P([[0,-84],[70,-150],[168,-128],[186,-20],[110,90],[0,176],[-110,90],[-186,-20],[-168,-128],[-70,-150]]),'#f08f86',5);T('心',0,0,150,'#fffaf0',{f:'Ka'})});
 const m=pr(t,h+.35,K('bb')+.1);if(m>0&&t<K('bb')+.9){const u=io(m);at(lp(1080,1570,u),lp(390,520,u)+40*sin(u*7),1,-.1,()=>{seed(390);G(()=>{c.globalAlpha=.25;c.fillStyle='#bfe6f5';c.fill(el(0,0,128))});pen(el(0,0,128),17,'#7a5a36');pen(el(0,0,116),4,'#fff',.7);ln([[92,92],[190,196]],30,'#7a5a36')})}
 const g=pk(t,K('bb')-.04,17,10);if(t>K('bb')-.04)at(1340,728,lp(1.5,1,Math.min(1.08,g)),-.04,()=>{seed(400);const p=poly([[-272,-88],[276,-92],[272,90],[-274,86]],2);wc(p,'#fff3e6',{a:.92,wet:.1,e:2});pen(p,11,RED);T('言語学者',0,6,122,RED,{f:'Ka'})});
 tori(1772,872-Math.abs(sin(t*4.4))*16,.62,{id:3,mood:'look',wing:[.3,.3]})}
// 4：世界の研究から112
const T4=()=>K('w1a')-.14,IC=[butaban,cake1,enpitsu,tokei,kotoba,mittsu,tsuki,kutsu];
function s4(t){base('#ffd9b8',.62);const a=T4(),b=K('w1b')-.06,k=spr(t-a-.05,11,7),big=pk(t,b,15,8);chikyu(960,470,lp(.5,1,Math.min(1.05,k))*350,t,t>b?lp(1,.42,pr(t,b,b+.2)):1);
 IC.forEach((f,i)=>{const s=a+.42+i*.13;if(t<s)return;const p=eo(pr(t,s,s+.5)),u=-PI/2+(i+.5)/8*2*PI+.05*(t-a),R=1.0;at(960+cos(u)*lp(120,690,p)*R,470+sin(u)*lp(80,345,p)*R,lp(.2,1,p)*(1+wb(t,b+i*.03,.18)),.06*sin(t*3+i),()=>{seed(500+i*20);wc(el(0,0,104,98),'#fffdf4',{a:.96,wet:.12,e:5});pen(el(0,0,104,98),4);G(()=>{c.scale(.92,.92);f(520+i*20)})})});
 if(t>b)G(()=>{c.translate(960,440);c.scale(big,big);T('112',0,0,400,RED,{f:'Ka',o:'#fff8e4',ow:40,ls:-8});T('の 習慣術',0,232,100,INK,{f:'Ka',o:'#fff8e4',ow:22})})}
// 5：おでこトントン
const T5=()=>K('e6a')-.14;
function s5(t){base('#f9cfd0',.6);const a=T5(),h=K('e7a')-.05,q=K('e8b')-.06,tap=t>h+.3&&t<q-.05,tp=tap?Math.max(0,sin((t-h-.3)*2*PI*4)):0,dn=io(pr(t,q+.05,F('e8b',.45)+.35)),ap=lp(1,.42,dn);
 G(()=>{c.translate(0,24*(1-spr(t-a,12,8)));
  keki(1370,846,ap,t,1+wb(t,a+.1,.1));
  onna(540,560,1.12,{t,mood:t<h?'want':t<q?'tap':'relief',look:t<h?1:t<q?0:.6,tap:tp,arm:io(pr(t,h,h+.28))*(1-io(pr(t,q+.02,q+.35)))})});
 if(t>h+.1&&t<q+.1){const p=pr(t,h+.25,q-.1),z=pk(t,h+.1,15,9)*(1-pr(t,q-.05,q+.1));at(1010,250,z,0,()=>{seed(620);dr(el(0,0,138),'#fffdf4',5);G(()=>{c.strokeStyle='#4f9d8b';c.lineWidth=24;c.lineCap='round';c.beginPath();c.arc(0,0,112,-PI/2,-PI/2+p*2*PI);c.stroke()});T(String(Math.round(p*30)),0,-12,118,INK,{f:'Ka'});T('秒',0,64,44,INK)})}
 [0,1].forEach(i=>{const s=F('e7a',.72)-.03+i*.2,p=pr(t,s,s+.75);if(p>0&&p<1)T('トン',i?715:300,(i?150:190)-p*30,108,RED,{f:'Ka',o:'#fff8e4',ow:20,r:i?.14:-.14,k:pk(t,s,18,10),a:1-pr(p,.8,1)})});
 // 食欲のめもり
 at(1756,500,pk(t,a+.12,13,9),0,()=>{seed(640);dr(poly([[-44,-300],[46,-302],[44,302],[-46,300]]),'#fffdf4',5);const y=lp(-284,290-574*.42,dn);seed(650);wc(poly([[-34,y],[35,y+2],[34,290],[-35,289]],1),dn>.3?'#6fb8a5':'#ee7f5c',{e:5});T('食欲',0,-342,62,INK);[[.5,'½'],[1/3,'⅓']].forEach(([v,s])=>{const yy=290-574*v;ln([[-44,yy],[-14,yy]],4);T(s,-84,yy,54,'#7a5a36')})});
 if(t>F('e8b',.45)-.02)T('半分〜3分の1に',1330,262,88,RED,{f:'Ka',o:'#fff8e4',ow:22,k:pk(t,F('e8b',.45)-.02,15,9)});
 if(t>q)note('ニューヨーク市 聖路加病院 ウェイルらの研究（本の紹介より）','感じ方には個人差があります');
 tori(1000,884-(tap?tp*10:0),.6,{id:5,mood:t<h?'look':t<q?'go':'happy',wing:tap?[-2.35+tp*.35,.3]:[.3,.3]})}
