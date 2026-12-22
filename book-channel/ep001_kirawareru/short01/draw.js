// 夜の配送センター（紙の立体模型・断面図）。1箱=残った仕事1件。箱の数は data.json の実際の計算結果。
const {createCanvas,GlobalFonts}=require('@napi-rs/canvas');const fs=require('fs'),path=require('path');
const here=p=>path.join(__dirname,p);
GlobalFonts.registerFromPath(here('fonts/ZenOldMincho_900Black.ttf'),'Min');
GlobalFonts.registerFromPath(here('fonts/ZenKakuGothicNew_900Black.ttf'),'Got');
GlobalFonts.registerFromPath(here('fonts/ZenKakuGothicNew_700Bold.ttf'),'Got7');
const D=JSON.parse(fs.readFileSync(here('data.json')));
const J=JSON.parse(fs.readFileSync(here('lines.json'))).lines;
let t0=0.25;const L=J.map(l=>{const o={s:t0,e:t0+l.d,cap:l.cap,mid:l.mid};t0=o.e+l.gap;return o});
const END=t0;
const W=1080,H=1920,RW=232,RH=132,GX=8,GY=12,COLS=4,ROWS=5,BW=COLS*(RW+GX)-GX,BH=ROWS*(RH+GY)-GY;
const cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),lerp=(a,b,k)=>a+(b-a)*k;
const io=k=>{k=cl(k);return k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2},out=k=>1-Math.pow(1-cl(k),3);
const seg=(t,a,d)=>cl((t-a)/d);
const mix=(a,b,k)=>{const p=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));const x=p(a),y=p(b);return '#'+x.map((v,i)=>Math.round(lerp(v,y[i],cl(k))).toString(16).padStart(2,'0')).join('')};
const C={night:'#14202e',night2:'#1c2c3d',board:'#b98f5e',edge:'#7d5c39',room:'#f0e2c6',roomD:'#5a5f66',me:'#e2622f',other:'#3c7f9e',ink:'#2a221b',cream:'#fbf3e1',A:'#e2622f',B:'#2f7391',skin:'#f3d3b0',hair:'#3a2d24'};
// 部屋の並び：先頭4人（引き受ける人）を散らす。番号→マス
const POS=[9,3,16,6, 0,1,2,4,5,7,8,10,11,12,13,14,15,17,18,19];
const xy=i=>{const p=POS[i];return [(p%COLS)*(RW+GX),Math.floor(p/COLS)*(RH+GY)]};
const HERO=0,UP=POS.indexOf(5);
function rr(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r)}
function box(c,x,y,s,col,tag){c.fillStyle='rgba(30,20,10,.28)';c.fillRect(x+s*.1,y+s*.1,s,s);c.fillStyle=col;c.fillRect(x,y,s,s);
  c.fillStyle='rgba(255,255,255,.30)';c.fillRect(x+s*.42,y,s*.16,s);c.fillStyle='rgba(0,0,0,.15)';c.fillRect(x,y+s*.86,s,s*.14);
  if(tag){c.fillStyle=C.cream;c.fillRect(x+s*.1,y+s*.26,s*.8,s*.4);c.fillStyle=C.ink;c.font=`${s*.27}px Got`;c.textAlign='center';c.textBaseline='middle';c.fillText(tag,x+s*.5,y+s*.47)}}
// 人：紙の切り抜き。slump 0-1、arm -1(下)〜1(上)
function person(c,x,y,s,col,o={}){const sl=o.slump||0,arm=o.arm??-.6;c.save();c.translate(x,y);c.scale(s,s);
  const body=(dx,dy,sh)=>{const f=k=>sh?'rgba(30,20,10,.25)':k;c.save();c.translate(dx,dy);
    c.fillStyle=f('#39424d');c.fillRect(-9,-24,7,24);c.fillRect(2,-24,7,24);
    c.save();c.translate(0,-22);c.rotate(sl*.42);
    c.fillStyle=f(col);c.beginPath();c.moveTo(-13,2);c.lineTo(13,2);c.lineTo(11,-29);c.quadraticCurveTo(0,-35,-11,-29);c.closePath();c.fill();
    c.strokeStyle=f(mix(col,'#000000',.18));c.lineWidth=6.5;c.lineCap='round';
    for(const m of[-1,1]){const a=lerp(1.25,-1.1,(arm+1)/2)-sl*.1;c.beginPath();c.moveTo(m*10,-25);c.lineTo(m*(10+Math.cos(a)*17),-25+Math.sin(a)*17);c.stroke()}
    c.save();c.translate(0,-34);c.rotate(sl*.5);
    c.fillStyle=f(C.skin);c.beginPath();c.arc(0,-9,11,0,7);c.fill();
    c.fillStyle=f(C.hair);c.beginPath();c.arc(0,-11,11.6,Math.PI,0);c.lineTo(11,-9);c.quadraticCurveTo(0,-13,-11,-9);c.fill();
    if(!sh){c.fillStyle=C.ink;if(sl>.55){c.fillRect(-6,-6.5,4,1.3);c.fillRect(2,-6.5,4,1.3)}else{c.beginPath();c.arc(-4,-6,1.4,0,7);c.arc(4,-6,1.4,0,7);c.fill()}
      c.strokeStyle=C.ink;c.lineWidth=1.1;c.beginPath();const u=o.mouth??0;c.moveTo(-3,-1.6-u);c.quadraticCurveTo(0,-1.6+u*2,3,-1.6-u);c.stroke()}
    c.restore();c.restore();c.restore()};
  body(2,2,true);body(0,0,false);c.restore()}
// 部屋（局所座標 232x132）
function room(c,x,y,o){const{q=0,sink=0,lit=1,helper=0,slump=0,alien=0,arm,mouth=0,name}=o;c.save();c.translate(x,y);
  c.fillStyle=C.edge;c.fillRect(-4,-4,RW+8,RH+8);
  c.fillStyle='#3b3128';c.fillRect(0,0,RW,RH);
  const wall=mix(C.roomD,helper?mix(C.room,'#f3b48f',.55*helper):C.room,lit);
  c.beginPath();c.rect(0,0,RW,RH);c.clip();
  c.fillStyle=wall;c.fillRect(0,0,RW,RH);c.fillStyle='rgba(60,40,20,.13)';c.fillRect(0,0,RW,7);c.fillRect(0,0,6,RH);
  // 沈む床。もとの高さを点線で残す
  const fy=100+sink*24;
  c.strokeStyle='rgba(60,40,20,.45)';c.lineWidth=1.2;c.setLineDash([5,4]);c.beginPath();c.moveTo(0,100);c.lineTo(RW,100);c.stroke();c.setLineDash([]);
  if(name){c.fillStyle='rgba(30,20,10,.25)';c.fillRect(RW-117,15,46,19);c.fillStyle=C.cream;c.fillRect(RW-119,13,46,19);c.fillStyle=C.ink;c.font='12px Got';c.textAlign='center';c.textBaseline='middle';c.fillText(name,RW-96,23)}
  person(c,RW-38,fy,.98,helper?C.me:C.other,{slump,arm,mouth});
  const n=Math.floor(q),cols=14,p=n>140?8.6:10.4,s=p*.9;
  for(let i=0;i<n;i++){const r=Math.floor(i/cols);box(c,10+(i%cols)*p,fy-(r+1)*p+p*.08,s,helper?(i<alien?C.other:C.me):'#8fa7ae')}
  c.fillStyle='rgba(30,20,10,.3)';c.fillRect(0,fy+2,RW,5);c.fillStyle='#8a6640';c.fillRect(0,fy,RW,8);c.fillStyle='#4a3726';c.fillRect(0,fy+8,RW,RH);
  if(lit<1){c.fillStyle=`rgba(16,26,40,${.5*(1-lit)})`;c.fillRect(0,0,RW,RH)}
  c.restore()}
const dayq=(k,d,i)=>{const a=cl(d,0,249),f=Math.floor(a),g=Math.min(249,f+1);return lerp(D[k].q[f][i],D[k].q[g][i],a-f)};
const tir=(k,d,i)=>D[k].tired[Math.round(cl(d,0,249))][i];
function building(c,k,d,o={}){
  c.fillStyle='rgba(0,0,0,.35)';c.fillRect(-10,-26,BW+44,BH+56);
  c.fillStyle=C.board;c.fillRect(-22,-34,BW+44,BH+60);c.fillStyle='rgba(255,255,255,.14)';c.fillRect(-22,-34,BW+44,6);
  c.fillStyle=C.edge;c.fillRect(-22,BH+26,BW+44,10);
  for(let i=0;i<20;i++){const[x,y]=xy(i),h=k==='A'&&i<4,q=dayq(k,d,i);
    const over=o.room&&o.room(i);if(over){room(c,x,y,over);continue}
    room(c,x,y,{q,sink:cl(q/90),helper:h?(typeof o.help==='function'?o.help(i):(o.help??1)):0,slump:cl(tir(k,d,i)/.6)*(q>3?1:.3),alien:h?Math.round(D.A.took[i]):0,lit:h?(o.lit??1):Math.min(o.lit??1,1-(o.dim||0)),arm:q>3?-.8:-.6})}}
// 画面全体の部品
const grain=(()=>{const g=createCanvas(540,960),c=g.getContext('2d'),m=c.createImageData(540,960);let s=7;for(let i=0;i<m.data.length;i+=4){s=(s*1103515245+12345)&0x7fffffff;const v=(s>>16)&255;m.data[i]=m.data[i+1]=m.data[i+2]=v;m.data[i+3]=16}c.putImageData(m,0,0);return g})();
function bg(c){c.fillStyle=C.night;c.fillRect(0,0,W,H);c.fillStyle=C.night2;c.beginPath();c.moveTo(0,1320);for(const[x,y]of[[180,1240],[330,1300],[560,1190],[760,1290],[930,1220],[1080,1280]])c.lineTo(x,y);c.lineTo(W,H);c.lineTo(0,H);c.fill();
  c.fillStyle='#101a26';c.fillRect(0,1470,W,450);c.fillStyle='#f2dfa9';c.beginPath();c.arc(910,150,44,0,7);c.fill();c.fillStyle=C.night;c.beginPath();c.arc(928,138,40,0,7);c.fill()}
function txt(c,s,x,y,size,col,o={}){c.font=`${size}px ${o.f||'Got'}`;c.textAlign=o.al||'center';c.textBaseline='middle';if(o.st){c.strokeStyle=o.st;c.lineWidth=o.lw||14;c.lineJoin='round';c.strokeText(s,x,y)}c.fillStyle=col;c.fillText(s,x,y)}
function caption(c,t){const l=L.find((l,i)=>t>=l.s-.08&&t<(i===L.length-1?END:l.e+.25));if(!l||!l.cap.length)return;l.cap.forEach((s,i)=>txt(c,s,W/2,1128+(i-(l.cap.length-1)/2)*78,62,'#fffaf0',{st:'#0c1520',lw:16}))}
function tag(c,x,y,w,h,rot,col,big,small,k,dim=0){if(k<=0)return;const e=out(k);c.save();c.translate(x,y);c.rotate(rot+(1-e)*.35*Math.sign(rot||1));c.scale(lerp(1.25,1,e),lerp(1.25,1,e));c.globalAlpha=cl(k*4);
  c.fillStyle='rgba(0,0,0,.4)';c.fillRect(-w/2+10,-h/2+12,w,h);c.fillStyle=dim?mix(col,'#59616a',dim):col;c.fillRect(-w/2,-h/2,w,h);c.strokeStyle='rgba(255,250,235,.55)';c.lineWidth=4;c.setLineDash([14,10]);c.strokeRect(-w/2+12,-h/2+12,w-24,h-24);c.setLineDash([]);
  txt(c,big,0,small?-h*.16:4,small?h*.42:h*.55,C.cream,{f:'Min'});if(small)txt(c,small,0,h*.25,Math.min(h*.24,(w-50)/small.length),C.cream);c.restore()}
function slip(c,s,x,y,size,o={}){c.font=`${size}px Got`;const w=c.measureText(s).width+size*1.1,h=size*1.75;c.fillStyle='rgba(0,0,0,.35)';c.fillRect(x-w/2+6,y-h/2+7,w,h);c.fillStyle=o.bg||C.cream;c.fillRect(x-w/2,y-h/2,w,h);txt(c,s,x,y+2,size,o.col||C.ink)}
// カメラ：建物座標(cx,cy)を画面(W/2,sy)に倍率zで
const cam=(c,cx,cy,z,sy,f)=>{c.save();c.translate(W/2,sy);c.scale(z,z);c.translate(-cx,-cy);f();c.restore()};
const [hx,hy]=xy(HERO),WIDE={x:BW/2,y:BH/2,z:1,sy:598};
const CLOSE={x:hx+RW/2,y:hy-GY/2,z:3.0,sy:598},ONE={x:hx+RW/2,y:hy+RH/2,z:3.9,sy:598};
const lc=(a,b,k)=>({x:lerp(a.x,b.x,k),y:lerp(a.y,b.y,k),z:a.z*Math.pow(b.z/a.z,k),sy:lerp(a.sy,b.sy,k)});
const band=(c,a)=>{c.fillStyle=`rgba(14,24,36,${.86*a})`;c.fillRect(0,1040,W,H-1040)};
const MODEL='※単純化したモデル・忙しい職場の設定';
const FALL=.0,HOLD=1.45;               // 箱が宙で止まる時刻
const S={pull:L[2].s-.25,run:L[3].s-.2,zoom:L[4].s-.3,own:L[5].s-.1,year:L[6].s-.12,tow:L[7].s-.25,bq:L[8].s-.2,bb:L[9].s-.25,no:L[10].s-.2,third:L[11].s-.25,last:L[12].s-.3};
const BSAY=L[1].mid?L[1].s+L[1].mid:L[1].s+2.05;
function openScene(c,t,o={}){ // 自分の部屋と、その上の同僚の部屋
  cam(c,CLOSE.x,CLOSE.y,CLOSE.z,CLOSE.sy,()=>{building(c,'A',0,{room:i=>i===HERO?{q:o.mine??2,helper:o.help??0,lit:1,name:'鈴木',arm:o.arm??-.6,mouth:o.mouth??0,slump:0}:i===UP?{q:o.up??7,lit:1,name:'田中',arm:t<1&&!o.still?.1:-.6}:{q:dayq('A',0,i),lit:.35}});
    // 床の穴と落ちてくる箱
    const bx=hx+76,s=40;c.fillStyle='#4a3726';c.fillRect(bx-7,hy-GY-34,s+14,GY+36);c.fillStyle=C.night2;c.fillRect(bx-4,hy-GY-32,s+8,GY+34);
    const k=o.still?1:seg(t,FALL,HOLD),yy=lerp(hy-GY-70,hy+30,k*k*(1-.0)),rot=o.still?.1:lerp(-.5,.1,k);
    c.save();c.translate(bx+s/2,yy+s/2);c.rotate(rot);box(c,-s/2,-s/2,s,C.other,'田中宛');c.restore()})}
function frame(c,t){bg(c);
  if(t<S.pull+.001){openScene(c,t,{});band(c,1);
    const ka=seg(t,L[1].s-.1,.32),kb=seg(t,BSAY-.1,.32);tag(c,262,428,400,236,-.045,C.A,'A','引き受ける',ka);tag(c,818,428,400,236,.045,C.B,'B','返す',kb);
  }else if(t<S.year){ // 引き→1年を回す→寄る
    const k=io(seg(t,S.pull,1.25)),z=io(seg(t,S.zoom,1.0));let v=lc(CLOSE,WIDE,k);if(z>0)v=lc(WIDE,ONE,z);
    const d=t<S.run?0:t<S.zoom?lerp(0,95,io(seg(t,S.run,S.zoom-S.run-.3))):t<S.own?lerp(95,150,seg(t,S.zoom+.7,1.6)):lerp(150,235,io(seg(t,S.own,2.0)));
    cam(c,v.x,v.y,v.z,v.sy,()=>building(c,'A',d,{help:i=>i===HERO?seg(t,S.pull+.25,.45):seg(t,S.pull+1.35+i*.12,.4),dim:.3*seg(t,S.run,.8)}));if(k<.75)cam(c,v.x,v.y,v.z,v.sy,()=>{c.globalAlpha=1-seg(k,.35,.4);const s=40;c.save();c.translate(hx+76+s/2,hy+30+s/2);c.rotate(.1);box(c,-s/2,-s/2,s,C.other,'田中宛');c.restore();c.globalAlpha=1});band(c,Math.max(1-k,z));
    if(t>S.pull+1.3&&z<.4){slip(c,'20人の職場',300,182,40);if(t>S.pull+1.8)slip(c,'赤＝Aを選ぶ4人',735,182,40,{bg:C.A,col:C.cream})}
    if(t>S.run-.1)slip(c,`${Math.max(1,Math.round(d))}日目`,W/2,994,42);
    if(t>S.zoom+1.1&&z>=1){slip(c,'青＝引き受けた分(累計)',352,262,38,{bg:C.other,col:C.cream});slip(c,'赤＝自分の分',826,262,38,{bg:C.A,col:C.cream})}
  }else if(t<S.tow){cam(c,WIDE.x,WIDE.y,1,598,()=>building(c,'A',249,{lit:.25}));txt(c,'1年後',W/2,575,190,C.cream,{f:'Min',st:C.night,lw:30})
  }else if(t<S.bq){towers(c,t)
  }else if(t<S.no){const k=out(seg(t,S.bq,.7)),lit=.3+.7*io(seg(t,S.bb,.6));
    cam(c,lerp(BW/2-960,BW/2,k),WIDE.y,1,598,()=>building(c,'B',249,{lit}));
    tag(c,W/2,184,330,116,-.02,C.B,'Bの職場','',seg(t,S.bq+.5,.3));
    if(t>L[9].s+2.85)slip(c,'残り 約500件',W/2,1000,50,{bg:C.B,col:C.cream});
  }else if(t<S.last){const g=io(seg(t,S.no,.7)),k=io(seg(t,S.third,.9));
    const mini=(kk,x,dy,z,lit)=>{c.save();c.translate(x-BW*z/2,dy);c.scale(z,z);building(c,kk,249,{lit});c.restore()};
    mini('A',lerp(-300,280,g),lerp(420,300,k),.46,lerp(1,.15,Math.max(k,seg(t,S.no+1.3,.4))));mini('B',lerp(W/2,800,g),lerp(598-BH/2,lerp(420,300,k),g),lerp(1,.46,g),lerp(1,.15,Math.max(k,seg(t,S.no+1.3,.4))));
    if(k<.05){tag(c,280,360,130,100,-.05,C.A,'A','',g,seg(t,S.no+1.3,.4));tag(c,800,360,130,100,.05,C.B,'B','',g,seg(t,S.no+1.3,.4))}
    if(k>0){c.fillStyle=`rgba(15,25,37,${.72*k})`;c.fillRect(0,0,W,H);
      const w=760,y=lerp(1500,270,k);c.fillStyle='rgba(0,0,0,.45)';c.fillRect(W/2-w/2+14,y+16,w,560);c.fillStyle=C.board;c.fillRect(W/2-w/2,y,w,560);c.fillStyle='#ffe3a1';c.fillRect(W/2-w/2+26,y+26,w-52,508);
      // 答えの「形」だけ：2人で1つの荷物を持つ影
      shadowPair(c,W/2,y+470);c.fillStyle='#6d5033';c.fillRect(W/2-w/2+26,y+470,w-52,64);
      if(k>=1)slip(c,'3つ目の答え → 本編',W/2,930,50)}
  }else{openScene(c,t,{still:true,mouth:-1.2});band(c,1);const k=seg(t,S.last,.5);c.fillStyle=`rgba(8,14,22,${.38*k})`;c.fillRect(0,0,W,H);tag(c,262,428,400,236,-.045,C.A,'A','引き受ける',1);tag(c,818,428,400,236,.045,C.B,'B','返す',1);
    slip(c,'3つ目の答え → 本編',W/2,976,44)}
  if(t>=S.pull+1&&t<S.last)txt(c,MODEL,W/2,1228,30,'rgba(251,243,225,.82)',{f:'Got7',st:'rgba(12,21,32,.8)',lw:6});
  caption(c,t);c.globalAlpha=1;c.globalCompositeOperation='overlay';c.drawImage(grain,0,0,W,H);c.globalCompositeOperation='source-over'}
function shadowPair(c,x,y){c.save();c.translate(x,y);c.fillStyle=c.strokeStyle='#4b3524';c.lineCap='round';for(const m of[-1,1]){c.save();c.scale(m,1);c.translate(-190,0);c.fillRect(-26,-120,22,120);c.fillRect(6,-120,22,120);c.beginPath();c.moveTo(-36,-108);c.lineTo(38,-108);c.lineTo(34,-238);c.quadraticCurveTo(0,-256,-32,-238);c.fill();c.beginPath();c.arc(4,-290,40,0,7);c.fill();c.lineWidth=24;c.beginPath();c.moveTo(22,-215);c.lineTo(108,-150);c.stroke();c.restore()}c.fillRect(-95,-255,190,150);c.fillStyle='#8b6a47';c.fillRect(-12,-255,24,60);c.restore()}
function towers(c,t){const bA=D.mean[1][0],bB=D.mean[0][0],full=540,y0=910,g=out(seg(t,S.tow+.15,1.5)),w=250;
  c.fillStyle=C.board;c.fillRect(90,y0,900,26);c.fillStyle=C.edge;c.fillRect(90,y0+26,900,10);
  const st=(x,n,col)=>{const h=full*n/bB*g,m=Math.floor(h/12.4);for(let i=0;i<m;i++){const o=((i*37)%7)-3;c.fillStyle='rgba(0,0,0,.25)';c.fillRect(x-w/2+o+5,y0-(i+1)*12.4+4,w,11);c.fillStyle=i%2?col:mix(col,'#ffffff',.22);c.fillRect(x-w/2+o,y0-(i+1)*12.4,w,11)}const r=h-m*12.4;if(r>1){c.fillStyle=col;c.fillRect(x-w/2,y0-h,w,r)}return y0-h};
  const ya=st(330,bA,C.A),yb=st(750,bB,C.B);
  txt(c,'A',330,y0-70,110,C.cream,{f:'Min'});txt(c,'B',750,y0-70,110,C.cream,{f:'Min'});
  slip(c,'1年で仕上がった仕事',W/2,190,42);
  const k=io(seg(t,L[7].s+3.05,.35));if(k>0){c.strokeStyle=C.cream;c.lineWidth=5;c.setLineDash([16,11]);c.beginPath();c.moveTo(750-w/2,yb);c.lineTo(lerp(750-w/2,190,k),yb);c.stroke();c.setLineDash([]);
    if(k>=1){c.fillStyle='rgba(255,240,205,.32)';c.fillRect(330-w/2,yb,w,ya-yb);slip(c,'7%少ない',330,yb-62,58,{bg:C.cream,col:C.A})}}}
module.exports={frame,L,END,S,W,H,HOLD,BSAY,createCanvas};
