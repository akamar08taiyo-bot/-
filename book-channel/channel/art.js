{
// チャンネルの絵一式：icon 丸いアイコン / banner / t1 1作目ショート / t2 3本目ショート / t3 3本目本編。写真は src/woman_st.png（白いふちどり付き）
const cv=document.getElementById('cv');cv.width=W*S;cv.height=H*S;c=cv.getContext('2d');c.scale(S,S);
const load=n=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src='src/'+n+'.png'});
const TEAL='#12a79d',CREAM='#fff6e2',RED='#e8392b',YEL='#ffd21f';
const ray2=(cx,cy,n,col,rot=0)=>{for(let i=0;i<n;i++){const a=rot+i/n*2*PI,b=a+PI/n;const p=new Path2D();p.moveTo(cx,cy);p.lineTo(cx+cos(a)*4000,cy+sin(a)*4000);p.lineTo(cx+cos(b)*4000,cy+sin(b)*4000);p.closePath();c.fillStyle=col;c.fill(p)}};
const half=(col,step,f)=>{c.fillStyle=col;let j=0;for(let y=0;y<H+step;y+=step*.866,j++)for(let x=(j%2)*step/2;x<W+step;x+=step){const r=f(x/W,y/H)*step*.5;if(r>.6){c.beginPath();c.arc(x,y,r,0,7);c.fill()}}};
const bg=col=>{c.fillStyle=col;c.fillRect(0,0,W,H)};
// 写真：顔の中心(x,y)と、もとの写真に対する倍率
const FX=835,FY=490;const lady=(im,x,y,s,r=0)=>G(()=>{c.translate(x,y);c.rotate(r);c.shadowColor='rgba(0,0,0,.28)';c.shadowBlur=26*S;c.shadowOffsetX=10*S;c.shadowOffsetY=14*S;c.drawImage(im,-FX*s,-FY*s,im.width*s,im.height*s)});
const pic=(im,x,y,h,r=0,f=1)=>G(()=>{c.translate(x,y);c.rotate(r);c.scale(f,1);c.shadowColor='rgba(0,0,0,.30)';c.shadowBlur=18*S;c.shadowOffsetY=10*S;const s=h/960;c.drawImage(im,-750*s,-1345*s,1500*s,1500*s)});
// 太い見出し：黒文字＋白ふち、または色文字＋黒ふち＋白ふち
const big=(s,x,y,sz,o={})=>G(()=>{c.translate(x,y);c.rotate(o.r||0);c.scale(o.sx||1,1);c.font=`${sz}px ${o.f||'De'}`;c.textAlign=o.al||'center';c.textBaseline='middle';c.lineJoin='round';if('letterSpacing' in c)c.letterSpacing=(o.ls||0)*sz+'px';for(const [w,col] of o.st||[[.2,'#fff']]){c.lineWidth=sz*w;c.strokeStyle=col;c.strokeText(s,0,0)}c.fillStyle=o.c||INK;c.fillText(s,0,0)});
const spines=(x0,x1,base,h,seed=1)=>{const C=['#e8392b','#ffd21f','#1f6fd1','#fff6e2','#ff8f3a','#2fb36a','#f27aa5','#7a5bd6','#12a79d'];let x=x0,i=seed;while(x<x1-26){const w=Math.min(46+hash(i)*54,x1-x),k=h*(.72+.26*hash(i+50)),col=C[Math.floor(hash(i+9)*C.length)];RR(x,base-k,w,k,5,col,7);if(hash(i+3)>.35){RR(x+w*.28,base-k+k*.14,w*.44,k*.40,3,col==='#fff6e2'?'#e9d9b4':'#fff6e2',0)}P(`M${x+4} ${base-k*.16}H${x+w-4}`,null,5);x+=w+2;i++}};
const board=(y,t=34)=>{RR(-40,y,W+80,t,0,'#d08a4a',9);c.fillStyle='#a9652c';c.fillRect(-40,y+t*.62,W+80,t*.30)};
// チャンネル名（ここだけ直せば、バナーとサムネの名札が変わる）
const NAME='しおりの|[時短]読書術|何十万部も売れた本が、アニメですぐわかる。|1',PINK='#ee4b5e';
const tag=(x,y,s,r=0)=>G(()=>{c.translate(x,y);c.rotate(r);c.scale(s,s);RR(-300,-52,600,104,52,'#fff',0);RR(-290,-42,580,84,42,PINK,0);clock(-236,6,.135,1,{r:.1});big(NAME.split('|').slice(0,2).join('').replace(/[\[\]]/g,''),38,3,50,{f:'Ma',c:'#fff',st:[]})});
// 部数の帯（本の「帯」の形）。x0〜x1 の幅いっぱいに、小さい2行＋大きい数字＋あとの言葉。数字は出どころを確かめたものだけ
const obi=(x0,x1,y,h,small,num,unit,r=0)=>G(()=>{const w=x1-x0;c.translate((x0+x1)/2,y);c.rotate(r);c.shadowColor='rgba(0,0,0,.35)';c.shadowBlur=20*S;c.shadowOffsetY=8*S;c.fillStyle='#fff';c.fillRect(-w/2,-h/2,w,h);c.shadowColor='transparent';c.fillStyle=RED;c.fillRect(-w/2,-h/2,w,h*.055);c.fillRect(-w/2,h/2-h*.055,w,h*.055);
 const m=(t,z)=>{c.font=`${z}px De`;return c.measureText(t).width},z1=h*.27,z2=h*.90,z3=h*.70,z4=h*.36,g=h*.07,A=Math.max(...small.map(t=>m(t,z1))),b=m(num,z2),d=m('万部',z3),e=m(unit,z4),L=A+b+d+e+g*3,vis=Math.min(W,x1)-Math.max(0,x0),k=Math.min(1.25,(vis-h*.28)/L);
 c.translate((Math.max(0,x0)+Math.min(W,x1))/2-(x0+x1)/2,0);c.scale(k,Math.min(k,1.04));let x=-L/2;
 small.forEach((t,i)=>big(t,x+A/2,small.length>1?(i?.19:-.16)*h:0,z1,{st:[],c:INK}));x+=A+g;big(num,x,h*.03,z2,{al:'left',st:[],c:RED});x+=b+g*.6;big('万部',x,h*.06,z3,{al:'left',st:[],c:RED});x+=d+g;big(unit,x,h*.17,z4,{al:'left',st:[],c:INK})});
const D={
 async icon(){const w=await load('woman_st');bg('#ff8d9a');ray2(400,430,18,'#ff9ca7',.1);lady(w,400,338,.64)},
 async banner(){const [w,g,h,o]=await Promise.all(['woman_st','gma_joy','hero_joy','old_joy'].map(load));
  const Q=new URLSearchParams(location.search),SOFT=Q.get('soft')||(Q.get('n')?'':NAME);bg(SOFT?'#ffe6e4':'#f7dca8');half(SOFT?'#ffd6d5':'#f1cd8c',30,(x,y)=>.42);
  // 上の棚・下の棚（テレビで見える所）
  spines(-10,2570,440,330,3);board(440);spines(-10,2570,1400,330,40);board(1400);
  // まん中の棚（どの画面でも見える所。文字と顔は 508〜2052 × 508〜931 の中）
  spines(-10,150,936,300,77);spines(2420,2570,936,300,95);
  G(()=>{const p=new Path2D();p.rect(0,0,W,938);c.clip(p);lady(w,1790,700,.445)});
  hana({x:205,y:936-172*.62,s:.62,face:1,eyes:'happy',mouth:'open',look:[.4,0],brow:[4,0],blush:1.1,sway:.2,L:{h:[-150,-14],len:230,bend:.7},R:{h:[180,-330],t:'open',len:270,bend:-.4}});
  pic(g,415,948,285,-.02);pic(h,2165,948,300,.02);
  const B={c:'rd',x:2385,y:640,w:220,h:153,r:.10,e:'smile',look:[0,0],t:1,es:.6};str(knot(B),[2272,800],16,1,6);bub(B);
  board(936);
  // やわらかい見た目：?soft=小さい行|大きい行（[ ]の中は色つき）|帯の言葉|時計を入れるなら1
  if(SOFT){const [s1,s2,s3,s4]=SOFT.split('|'),seg=s2.split(/(\[[^\]]*\])/).filter(Boolean).map(s=>s[0]==='['?[s.slice(1,-1),'#ee4b5e']:[s,'#3a2a2e']);
   c.font='900 100px Ma';const w0=seg.reduce((s,[t])=>s+c.measureText(t).width,0),z=Math.min(172,960/w0*100);
   const line=(L,y,z,K)=>G(()=>{c.font=`900 ${z}px Ma`;c.textAlign='left';c.textBaseline='middle';c.lineJoin='round';const x0=1030-L.reduce((s,[t])=>s+c.measureText(t).width,0)/2;for(const k of K){let x=x0;for(const [t,col] of L){if(!k){c.lineWidth=z*.26;c.strokeStyle='#fff';c.strokeText(t,x,y)}else{c.fillStyle=col;c.fillText(t,x,y)}x+=c.measureText(t).width}}});
   for(const K of[[0],[1]]){if(s4&&K[0])clock(1316,570,.195,1,{r:.1});line([[s1,'#3a2a2e']],567,88,K);line(seg,708,z,K)};G(()=>{c.translate(1030,850);c.font='900 46px Ma';const bw=Math.min(950,Math.max(840,c.measureText(s3).width*.9+90));RR(-bw/2,-42,bw,84,42,'#ee4b5e',0);big(s3,0,3,Math.min(46,46*(bw-70)/c.measureText(s3).width),{f:'Ma',c:'#fff',st:[]})});return}
  const NM=(new URLSearchParams(location.search).get('n')||'').split('／');   // ?n=名前（／で2行）
  if(NM.length>1){const z=Math.min(116,930/Math.max(...NM.map(s=>s.length)));NM.forEach((s,i)=>big(s,1030,581+i*z*1.13,z,{st:[[.20,'#fff']],c:INK}))}else big(NM[0],1030,668,Math.min(158,950/NM[0].length),{st:[[.20,'#fff']],c:INK});
  G(()=>{c.translate(1030,NM.length>1?853:815);c.rotate(-.008);if(NM.length>1)c.scale(.86,.86);RR(-430,-50,860,100,14,RED,0);big('売れた本を、アニメでサクッと。',0,3,55,{f:'Ma',c:'#fff',st:[]})})},
 async t1(){const [w,o,g]=await Promise.all(['woman_st','old_shock','gma_mad'].map(load));
  bg(YEL);ray2(540,1250,20,'#ffc400',.07);
  big('80代になると',540,175,146);big('たいてい',540,365,178);big('ボケるか',540,585,232);
  lady(w,540,1372,.76);
  big('死ぬ。',570,868,392,{r:-.03,c:RED,st:[[.26,'#fff'],[.10,INK]]});
  pic(o,150,1700,400,-.05);pic(g,930,1700,400,.05);obi(-40,1120,1745,232,['発売から','約半年で'],'42','突破',-.02);tag(540,54,.72)},
 async t2(){const w=await load('woman_st');
  bg('#1aa7ee');ray2(540,1250,20,'#38b6f5',.07);
  big('他人のことは',540,190,150);
  big('放って',540,455,300,{r:-.03,c:YEL,st:[[.28,'#fff'],[.16,INK]]});
  lady(w,540,1372,.76);
  big('おけ。',590,785,330,{r:-.03,c:YEL,st:[[.28,'#fff'],[.16,INK]]});
  const h={x:140,y:1690-172*.70,s:.70,eyes:'happy',mouth:'open',look:[.3,-.4],brow:[4,0],blush:1.1,sway:.2,L:{h:[-130,-20],len:230,bend:.7},R:{h:[150,-300],t:'open',len:270,bend:-.4}};hana(h);
  const B=MOM(925,1455,290,1,{e:'angry',look:[-.6,-.2],r:.1});acc(B,'mom');const k=knot(B);str(k,[k[0]-60,k[1]+130],30,1,7);obi(-40,1120,1745,232,['世界','累計'],'1100','突破',-.02);tag(540,62,.72)},
 async t3(){const w=await load('woman_st');
  bg('#c2182f');ray2(1360,480,24,'#d42a40',.05);
  lady(w,1400,470,.96);
  const B=MOM(290,215,400,1,{e:'angry',look:[.7,.5],r:-.06});const K=knot(B);
  P(`M${K[0]} ${K[1]}C${K[0]-20} 560 150 620 -40 640`,null,46);P(`M${K[0]} ${K[1]}C${K[0]-20} 560 150 620 -40 640`,null,28,'#fff');acc(B,'mom');
  big('縁を',800,285,290,{r:-.02,c:'#fff',st:[[.24,INK]]});
  big('切れない人。',690,768,226,{r:-.02,c:YEL,st:[[.30,'#fff'],[.18,INK]]});
  sciss(330,520,.62,-1.2,.34);obi(-60,1190,980,178,['世界','累計'],'1100','突破',-.012);tag(800,66,.72)},
 async t4(){const w=await load('woman_st'),n=await load('nou');
  bg('#0d6a63');ray2(1360,480,24,'#157d74',.05);
  lady(w,1400,470,.96);
  G(()=>{c.translate(222,520);c.rotate(-.05);c.shadowColor='rgba(0,0,0,.35)';c.shadowBlur=22*S;c.shadowOffsetY=12*S;const s=.44;c.drawImage(n,-750*s,-1180*s,1500*s,1300*s)});
  big('習慣が',770,222,196,{r:-.02,c:'#fff',st:[[.24,INK]]});big('続かないのは',770,455,132,{r:-.02,c:'#fff',st:[[.30,INK]]});
  big('脳のせい。',690,752,268,{r:-.02,c:YEL,st:[[.28,'#fff'],[.17,INK]]});
  obi(-60,1190,980,178,['シリーズ','累計'],'100','突破',-.012);tag(760,66,.72)}};
(async()=>{await Promise.all(['De','Yu','Po'].map(f=>document.fonts.load(`40px ${f}`,'本80')).concat(document.fonts.load('900 40px Ma','本80')));await D[PIECE]();window.ready=true})();
}
