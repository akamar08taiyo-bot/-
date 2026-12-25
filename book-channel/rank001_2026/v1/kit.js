// 10冊の場面で使う、切り紙の部品
const RED='#e8232f',YEL='#ffc83a',GRN='#1f9d6b',DK='#23202bcc';
// 場面の切りかえ：a で下から入り、b で左へ抜ける
function sub(t,a,b,f){if(t<a-.14||t>=b)return;const k=eo(pr(t,a-.14,a+.16)),o=io(pr(t,b-.16,b));G(()=>{c.translate(-1250*o,lp(1000,0,k));f(t-a)})}
// 字幕をまとめて：[句の名前か時刻, 文, 設定]
function caps(t,end,l){const v=x=>typeof x==='string'?K(x):x;l.forEach(([a,s,o],i)=>s&&cap(s,t,v(a)-.02,i+1<l.length?v(l[i+1][0])-.02:v(end),{sz:88,...o}))}
// 人：col=服 h=髪の色 hs=髪型 a=手の先[左x,y,右x,y] e=目 m=口 run=走る
function per(x,y,s,o={}){const t=o.t||0,rn=o.run?sin(t*17)*24:0,sk=o.sk||SK,h=o.h||'#3b2a3a',a=o.a||[-66,56,66,56];G(()=>{c.translate(x,y);c.scale(s*(o.fx||1),s);c.rotate(o.rot||0);
 if(!o.sit){L(`M-18 60L${-18-rn} ${104-Math.max(0,rn)*.5}`,15,o.leg||'#4a4458');L(`M18 60L${18+rn} ${104-Math.max(0,-rn)*.5}`,15,o.leg||'#4a4458')}else L('M-18 66L-40 74V112M18 66L42 74V112',15,o.leg||'#4a4458');
 if(o.hs==='bob')P('M-62 -60C-66 -120 -30 -130 0 -130S66 -120 62 -60C66 -30 60 -10 50 -2H-50C-60 -10 -66 -30 -62 -60Z',h,.5);if(o.hs==='bun')E(0,-126,24,22,h,.4);
 P('M-46 78C-50 20 -30 -10 0 -10S50 20 46 78Z',o.col||RED,.9);if(o.coat)P('M-12 -8L0 30L12 -8Z',o.coat,0);
 L(`M-34 16L${a[0]} ${a[1]}`,15,o.slv||o.col||RED);L(`M34 16L${a[2]} ${a[3]}`,15,o.slv||o.col||RED);E(a[0],a[1],11,11,sk);E(a[2],a[3],11,11,sk);
 E(0,-58,50,52,sk,.8);E(-31,-38,10,7,CH);E(31,-38,10,7,CH);
 if(o.hs==='bald'){E(-49,-58,10,20,h);E(49,-58,10,20,h)}else P('M-54 -54C-58 -110 -30 -124 0 -124S58 -110 54 -54C30 -70 -20 -84 -54 -54Z',h,.4);
 if(o.beard)P('M-44 -46C-46 10 -20 34 0 34S46 10 44 -46C30 -24 -30 -24 -44 -46Z',o.beard,.4);
 const e=o.e||'open';for(const q of[-1,1]){if(e==='open'){E(q*17,-54,6,8,INK)}else if(e==='smile')L(`M${q*17-9} -50Q${q*17} -62 ${q*17+9} -50`,5,INK);else if(e==='shut')L(`M${q*17-9} -54Q${q*17} -46 ${q*17+9} -54`,5,INK);else L(`M${q*17-8} ${-54-q*-5}L${q*17+8} ${-54-q*5}`,6,INK)}
 const m=o.m||'smile';if(m==='smile')L('M-11 -30Q0 -20 11 -30',5,o.beard?'#a33':INK);else if(m==='o')E(0,-27,8,8+Math.abs(sin(t*12))*5,'#9c2b2b');else if(m==='sad')L('M-11 -24Q0 -34 11 -24',5,INK);else L('M-9 -28H9',5,INK);
 if(o.gl){G(()=>{c.lineWidth=5;c.strokeStyle='#444';c.beginPath();c.arc(-18,-54,16,0,7);c.moveTo(34,-54);c.arc(18,-54,16,0,7);c.stroke()})}
 if(o.cap){P('M-74 -116L0 -146L74 -116L0 -88Z','#23202b',.6);L('M64 -116V-78',5,YEL);E(64,-74,8,10,YEL)}
 if(o.sw){sweat(-62,-86,.55,t);sweat(62,-96,.5,t+.3)}})}
const drop='M0 -34C18 -8 24 2 24 14A24 24 0 0 1 -24 14C-24 2 -18 -8 0 -34Z';
function sweat(x,y,s,t){const u=(t*1.6)%1;G(()=>{c.globalAlpha*=1-u*u;c.translate(x,y+u*44);c.scale(s,s);P(drop,'#6cc8f2',.3)})}
// ふきだし
function bub(s,x,y,sz,k,o={}){if(k<=0)return;G(()=>{c.translate(x,y);c.rotate(o.r||0);c.scale(k,k);const ls=s.split('\n'),w=Math.max(...ls.map(l=>MW(l,sz,o.f||'Po')))+sz*1.1,h=sz*(1.15*ls.length+.7);R(-w/2,-h/2,w,h,Math.min(h/2,60),o.bg||'#fffdf6',1.1);const d=o.d??-1;if(o.up)P(`M${d*30-16} ${-h/2+6}L${d*56} ${-h/2-44}L${d*30+20} ${-h/2+6}Z`,o.bg||'#fffdf6',0);else if(!o.no)P(`M${d*30-16} ${h/2-6}L${d*56} ${h/2+44}L${d*30+20} ${h/2-6}Z`,o.bg||'#fffdf6',0);ls.forEach((l,i)=>T(l,0,(i-(ls.length-1)/2)*sz*1.15+2,sz,o.fg||INK,{f:o.f||'Po'}))})}
function cloud(x,y,s,txt,col='#8f98a6',fg='#fff',sz=64){G(()=>{c.translate(x,y);c.scale(s,s);G(()=>{sh(1.2);c.fillStyle=col;c.beginPath();for(const[a,b,r]of[[-86,14,62],[-30,-32,76],[46,-26,70],[96,18,56],[0,30,74]]){c.moveTo(a+r,b);c.arc(a,b,r,0,7)}c.fill()});T(txt,2,4,sz,fg)})}
const cross=(x,y,r,k,w=34)=>{if(k<=0)return;G(()=>{c.translate(x,y);c.scale(k,k);L(`M${-r} ${-r}L${r} ${r}M${r} ${-r}L${-r} ${r}`,w+18,'#fff');L(`M${-r} ${-r}L${r} ${r}M${r} ${-r}L${-r} ${r}`,w,RED)})};
const maru=(x,y,r,k,w=30,col=RED)=>{if(k<=0)return;G(()=>{c.translate(x,y);c.rotate(-1.4);c.lineCap='round';for(const[l,s]of[[w+18,'#fff'],[w,col]]){c.lineWidth=l;c.strokeStyle=s;c.beginPath();c.arc(0,0,r,0,2*PI*cl(k));c.stroke()}})};
const pk=(t,h,f=15,d=9)=>t<h?0:spr(t-h+.02,f,d);
function ck(x,y,r,h,m,o={}){G(()=>{c.translate(x,y);E(0,0,r,r,o.rim||'#4a4458',1.2);E(0,0,r*.88,r*.88,'#fffdf6');for(let i=0;i<12;i++)G(()=>{c.rotate(i*PI/6);R(-r*.02,-r*.82,r*.04,r*.12,2,INK)});o.pie&&o.pie();G(()=>{c.rotate(h);L(`M0 0V${-r*.46}`,r*.075,INK)});G(()=>{c.rotate(m);L(`M0 0V${-r*.68}`,r*.05,RED)});E(0,0,r*.06,r*.06,INK)})}
function phone(x,y,s,o={}){G(()=>{c.translate(x,y);c.rotate(o.r||0);c.scale(s,s);R(-130,-230,260,460,38,'#23202b',1.6);R(-114,-208,228,416,20,o.bg||'#dff4ff');clip((()=>{const p=new Path2D();p.roundRect(-114,-208,228,416,20);return p})(),()=>o.in&&o.in())})}
function gift(x,y,s,col=RED,lid=0){G(()=>{c.translate(x,y);c.scale(s,s);R(-70,-40,140,110,8,col,1);R(-14,-40,28,110,0,'#fff3c4');G(()=>{c.translate(0,-lid*150);c.rotate(lid*.5);R(-82,-70,164,40,8,col,1);R(-14,-70,28,40,0,'#fff3c4');E(-26,-84,28,16,'#fff3c4',.3,.5);E(26,-84,28,16,'#fff3c4',.3,-.5)})})}
const heart=(x,y,s,col=RED)=>G(()=>{c.translate(x,y);c.scale(s,s);P('M0 44C-70 -4 -52 -52 -22 -52C-8 -52 0 -40 0 -30C0 -40 8 -52 22 -52C52 -52 70 -4 0 44Z',col,.8)});
const coin=(x,y,s,r=0)=>G(()=>{c.translate(x,y);c.scale(s*Math.max(.12,Math.abs(cos(r))),s);E(0,0,46,46,'#e09a00',.8);E(0,0,37,37,'#ffd23f');T('¥',0,3,50,'#b97800')});
// 写真（ポラロイド）：中の絵は kind
function pola(x,y,s,r,kind){G(()=>{c.translate(x,y);c.rotate(r);c.scale(s,s);R(-120,-135,240,282,6,'#fffdf6',1.4);clip('M-102 -117H102V73H-102Z',()=>{
 if(kind==='山'){R(-102,-117,204,190,0,'#8fd3f5');E(58,-74,24,24,'#fff2a8');P('M-120 80L-34 -60L50 80Z','#3f8f6b',0);P('M-10 80L60 -20L130 80Z','#2c6e57',0);P('M-34 -60L-54 -28L-34 -36L-14 -28Z','#fff',0)}
 if(kind==='海'){R(-102,-117,204,190,0,'#ffb27a');E(0,-10,44,44,'#ffe9a0');R(-102,-6,204,90,0,'#2f86c4');L('M-80 24q20 -14 40 0t40 0t40 0t40 0',6,'#fff')}
 if(kind==='家族'){R(-102,-117,204,190,0,'#ffe08a');per(-44,20,.72,{col:'#5a4fcf',e:'smile',a:[-60,60,40,40]});per(46,20,.72,{col:'#ff8fb0',hs:'bob',h:'#5a3a22',e:'smile',a:[-40,40,60,60]})}
 if(kind==='ごはん'){R(-102,-117,204,190,0,'#ffcad4');E(0,14,80,40,'#fff',.6);E(0,6,60,28,'#ffd98a');E(-20,-4,20,14,'#7a4a22');E(22,0,18,14,'#58b368');L('M-20 -44q10 -14 0 -30M10 -44q10 -14 0 -30',6,'#fff')}});T({山:'山へ',海:'海へ',家族:'家族と',ごはん:'友だちと'}[kind],0,110,44,INK,{f:'Po'})})}
// 花丸
function hana(x,y,s,k){if(k<=0)return;G(()=>{c.translate(x,y);c.rotate(-.12);c.scale(s,s);for(const[w,col]of[[34,'#fff'],[17,RED]]){c.lineWidth=w;c.strokeStyle=col;c.lineCap='round';c.beginPath();for(let i=0;i<9*cl(k*1.4);i++){const a=i/9*2*PI-1.5;c.arc(cos(a)*168,sin(a)*168,58,a-1.6,a+1.6)}c.stroke()}E(0,0,150,150,'#fff');for(const[y,z,s]of[[-44,64,'とても'],[36,68,'おすすめ']])T(s,0,y,z,RED,{f:'Po',k:.6+.4*cl(k)})})}
// 「私のような、〇〇な人には、とてもおすすめです」：白い台紙が上がってきて、そこに私がいる
function rec(n,t,end,bg,ray,f){const a=K(n+'m'),d=K(n+'m3');if(t<a-.18)return;const k=spr(t-a+.18,11,9);G(()=>{c.translate(0,lp(1350,0,k));P('M34 716L1034 700L1042 1356L42 1370Z','#fffdf6',2.2);clip('M58 740L1010 724L1018 1334L66 1346Z',()=>{c.fillStyle=bg;c.fillRect(0,690,W,700);rays(540,1050,18,t*.25,ray,150);f(t-a)});strip('私のような',268,716,82,RED,'#fff',-.04)});
 if(t>d-.04)G(()=>{const z=1+1.3*Math.exp(-16*(t-d+.04));c.translate(780,930);c.scale(z,z);hana(0,0,1.12,(t-d+.04)*4.5)})}
// 〇〇位の場面の、共通の仕上げ
function fin(n,t,col,nt,nt2,fg='#ffffffcc'){const a=K(n+'a');bookAct(BK['r'+n],t,K(n+'t'),a);rank(+n,t,K(n+'r'),K(n+'t'),col);note(nt||'※本の絵はイメージです　※絵は、この動画のオリジナルです',fg);if(nt2)T(nt2,W/2-30,1606,27,fg)}
