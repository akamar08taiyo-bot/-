// 動くまんがの部品：太いインクの線・べた塗り・網点。主人公ハナ、吹き出し風船、手、花
const INK='#1b1626',PI=Math.PI,sin=Math.sin,cos=Math.cos;let c;
const cl=(x,a=0,b=1)=>x<a?a:x>b?b:x,lp=(a,b,k)=>a+(b-a)*k,pr=(t,a,b)=>cl((t-a)/(b-a));
const eo=k=>1-(1-k)**3,ei=k=>k**3,io=k=>k<.5?4*k**3:1-(-2*k+2)**3/2,back=(k,q=1.9)=>1+(q+1)*(k-1)**3+q*(k-1)**2;
const spr=(t,f=13,d=6)=>t<=0?0:1-Math.exp(-d*t)*cos(f*t),wob=(t,t0,a,f=26,d=6)=>t<t0?0:a*Math.exp(-d*(t-t0))*sin(f*(t-t0));
const hash=i=>{const x=sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x)};
function G(f){c.save();f();c.restore()}
function P(d,fill,lw=9,st=INK){const p=typeof d==='string'?new Path2D(d):d;if(fill){c.fillStyle=fill;c.fill(p)}if(lw){c.lineWidth=lw;c.strokeStyle=st;c.lineJoin=c.lineCap='round';c.stroke(p)}return p}
function EL(x,y,rx,ry,fill,lw=9,r=0,st=INK){const p=new Path2D();p.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),r,0,7);return P(p,fill,lw,st)}
function RR(x,y,w,h,r,fill,lw=9,st=INK){const p=new Path2D();p.roundRect(x,y,w,h,r);return P(p,fill,lw,st)}
function clipTo(d,f){G(()=>{c.clip(typeof d==='string'?new Path2D(d):d);f()})}
// 網点：大きさが上下（または中心から）で変わる点。1度だけ描いて使い回す
const DC={};function dots(key,w,h,sp,col,fn){if(DC[key])return DC[key];const k=1,o=document.createElement('canvas');o.width=w*k;o.height=h*k;const g=o.getContext('2d');g.scale(k,k);g.fillStyle=col;let j=0;for(let y=0;y<h+sp;y+=sp*.866,j++)for(let x=(j%2)*sp/2;x<w+sp;x+=sp){const r=fn(x/w,y/h)*sp*.62;if(r>.6){g.beginPath();g.arc(x,y,r,0,7);g.fill()}}return DC[key]=o}
// 手足：ふちつきのゴムのような曲線
function limb(a,b,len,bend,w,col,sh,lw=9){let dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1,h=Math.sqrt(Math.max(0,len*len-d*d))*.5*bend;const m=[(a[0]+b[0])/2-dy/d*h,(a[1]+b[1])/2+dx/d*h],q=[2*m[0]-(a[0]+b[0])/2,2*m[1]-(a[1]+b[1])/2];const kx=lp(m[0],q[0],.75),ky=lp(m[1],q[1],.75),thin=cl(len/d,.72,1),ww=w*thin;
 const p=new Path2D();p.moveTo(...a);p.quadraticCurveTo(kx,ky,...b);c.lineCap=c.lineJoin='round';c.lineWidth=ww+lw*2;c.strokeStyle=INK;c.stroke(p);c.lineWidth=ww;c.strokeStyle=col;c.stroke(p);if(sh){G(()=>{c.translate(ww*.16,ww*.14);c.lineWidth=ww*.42;c.strokeStyle=sh;c.stroke(p)})}return Math.atan2(b[1]-ky,b[0]-kx)}
const SK='#ffe2c8',SKS='#f9b998',HA='#4a2838',HAS='#331a28',HAL='#8a5168',YE='#ffd91f',YES='#f2a900',BL='#3f6fe0',BLS='#2b4fb4',PK='#ff3d7f',PKS='#c91e5c';
function hand(x,y,a,type,sc=1,flip=1){if(type==='none')return;G(()=>{c.translate(x,y);c.rotate(a-PI/2);c.scale(sc*flip,sc);
 if(type==='open'){for(const [an,l] of[[-.75,46],[-.28,56],[.14,58],[.55,50]])G(()=>{c.rotate(an+PI);c.lineCap='round';c.lineWidth=33;c.strokeStyle=INK;c.beginPath();c.moveTo(0,-14);c.lineTo(0,-l);c.stroke();c.lineWidth=17;c.strokeStyle=SK;c.stroke()});G(()=>{c.rotate(1.75+PI);c.lineWidth=33;c.strokeStyle=INK;c.lineCap='round';c.beginPath();c.moveTo(0,-14);c.lineTo(0,-42);c.stroke();c.lineWidth=17;c.strokeStyle=SK;c.stroke()});EL(0,12,31,29,SK,8);EL(0,12,26,24,SK,0)}
 else{EL(0,14,35,32,SK,8.5);P('M-22 2q10 -9 16 2M-6 -2q9 -9 16 3M10 1q8 -7 13 4',null,5.5);P('M-26 22C-12 34 8 34 16 22',SK,6)}})}
// 顔
function face(o){const e=o.eyes||'normal',[lx,ly]=o.look||[0,0],by=o.brow||[0,0];
 for(const s of[-1,1])G(()=>{c.translate(s*60,24);
  if(e==='happy')P(`M-26 8Q0 -32 26 8`,null,12);
  else if(e==='calm')P(`M-26 -4Q0 20 26 -4M${s*24} -2l${s*12} -6`,null,11);
  else if(e==='squeeze')P(s<0?'M-24 -20L18 0L-24 20':'M24 -20L-18 0L24 20',null,12);
  else if(e==='shock'){EL(0,0,37,43,'#fff',8);EL(lx*10,ly*10,9,11,INK,0)}
  else{const k=o.lid??1;EL(0,0,28,39*k,INK,0);if(k>.4){c.save();const p=new Path2D();p.ellipse(0,0,28,39*k,0,0,7);c.clip(p);EL(lx*5,26,24,22,'#a4583a',0);c.restore();EL(-8+lx*8,-14*k+ly*7,11,13*k,'#fff',0);EL(10+lx*8,13*k+ly*7,5.5,6,'#fff',0)}P(`M${s*20} ${-30*k}Q${s*34} ${-32*k} ${s*42} ${-42*k}`,null,8);if(e==='sad')P(`M-30 ${-38*k}Q0 ${-50*k} 30 ${-38*k}`,null,7)}
 });
 for(const s of[-1,1])G(()=>{c.translate(s*62,-42-by[0]);c.rotate(s*by[1]);P('M-24 4Q0 -9 24 4',null,11,HAS)});
 const bl=o.blush??1;G(()=>{c.globalAlpha=.75*bl;EL(-98,70,25,15,'#ff8f8f',0);EL(98,70,25,15,'#ff8f8f',0)});
 const m=o.mouth||'smile';G(()=>{c.translate(lx*3,82);
  if(m==='smile')P('M-26 -4Q0 24 26 -4',null,9);
  if(m==='open'){const p=P('M-38 -14Q0 -4 38 -14C40 34 18 50 0 50S-40 34 -38 -14Z','#8a1f35',8);clipTo(p,()=>{EL(0,46,28,22,'#ff7c86',0);RR(-34,-20,68,18,6,'#fff',0)});P(p,null,8)}
  if(m==='o')EL(0,10,17,22,'#8a1f35',8);
  if(m==='yell'){const p=P('M-46 -20C-20 -34 20 -34 46 -20C58 40 34 70 0 70S-58 40 -46 -20Z','#8a1f35',9);clipTo(p,()=>{EL(0,66,34,26,'#ff7c86',0);RR(-44,-36,88,24,6,'#fff',0)});P(p,null,9)}
  if(m==='wave')P('M-34 6q8 -14 17 0t17 0t17 0t17 0',null,8.5);
  if(m==='grit'){const p=RR(-40,-8,80,36,16,'#fff',8);P('M-40 10H40M-14 -8V28M14 -8V28',null,5)}
  if(m==='flat')P('M-20 6Q0 0 20 6',null,9);
  if(m==='frown')P('M-24 14Q0 -10 24 14',null,9)});
 P('M-4 50q5 7 9 1',null,5,'#d98a68');
 if(o.shades)G(()=>{for(const s of[-1,1]){P(`M${s*8} -8C${s*8} -34 ${s*122} -38 ${s*124} -10C${s*124} 40 ${s*96} 66 ${s*62} 64C${s*30} 62 ${s*8} 34 ${s*8} -8Z`,'#2b2440',9);P(`M${s*66-30} 6L${s*66-8} -18M${s*66-22} 26L${s*66+14} -14`,null,8,'#ffffffcc')}P('M-10 -6Q0 -16 10 -6',null,11)});
 if(o.sweat)G(()=>{c.translate(122,-70+o.sweat*26);P('M0 -26C16 -4 18 16 0 18S-16 -4 0 -26Z','#8fe3ff',6)});
 if(o.tear)for(const s of[-1,1])G(()=>{c.translate(s*76,62);P('M0 -12C13 6 13 22 0 23S-13 6 0 -12Z','#8fe3ff',5)});
}
const FACE='M-134 -20C-134 -120 -76 -158 0 -158S134 -120 134 -20C136 66 84 130 0 132C-84 130 -136 66 -134 -20Z';
function head(o){const sw=o.sway||0,up=o.hup||0;// 後ろ髪（はねた毛先）
 const L=sw*22,U=up*46;
 // おだんご
 G(()=>{c.translate(sw*10,-196-up*14);c.rotate(sw*.12);EL(0,-34,72,64,HA,9);P('M-34 -52C-10 -84 40 -66 36 -34C32 -8 -12 -6 -14 -30C-14 -48 14 -50 14 -34',null,7,HAL);RR(-46,10,92,34,17,PK,9);P('M-20 14v26M4 14v26',null,5,PKS)});
 P(`M-168 -30C-176 -150 -92 -196 0 -196S176 -150 168 -30C176 40 ${172+L} ${92-U} ${222+L} ${116-U*1.6}C${176+L} ${150-U} 132 142 104 106L-104 106C-132 142 ${-176+L} ${150-U} ${-222+L} ${116-U*1.6}C${-172+L} ${92-U} -176 40 -168 -30Z`,HAS,10);
 EL(-140,22,25,30,SK,8);EL(140,22,25,30,SK,8);
 const f=P(FACE,SK,0);clipTo(FACE,()=>{P('M-150 -10C-120 10 -110 -20 -92 -52C-60 -18 -20 -24 20 -30C52 -40 58 -62 64 -72C80 -30 120 -10 150 14V-200H-150Z',SKS,0);EL(118,70,70,120,'#f9b99888',0)});P(FACE,null,9);
 face(o);
 // 前髪
 const B=`M-164 26C-176 -140 -90 -190 0 -190S176 -140 164 26C150 8 142 -26 124 -62C112 -44 98 -30 76 -24C78 -52 70 -84 56 -104C36 -66 -14 -34 -66 -30C-54 -50 -50 -66 -52 -84C-82 -62 -116 -34 -128 4C-138 22 -152 34 -164 26Z`;
 P(B,HA,9);clipTo(B,()=>{G(()=>{c.globalAlpha=.9;P('M-126 -96C-76 -146 40 -150 118 -100',null,18,HAL);P('M-138 -58C-134 -72 -130 -80 -126 -86',null,14,HAL)})});
}
// ハナ：原点は腰。上がマイナス
function hana(o){G(()=>{c.translate(o.x,o.y);c.rotate(o.rot||0);const s=o.s||1,q=o.sq||1;c.scale(s/Math.sqrt(q),s*q);
 const L=o.L||{h:[-120,-30]},R=o.R||{h:[120,-30]},hd=o.head||[0,0,0];
 const leg=(sx,f,col)=>{const [fx,fy,fr=0]=f;limb([sx*44,30],[fx,fy-26],150,sx*(o.knee??.5),38,SK,SKS);G(()=>{c.translate(fx,fy-20);c.rotate(fr);P('M-34 -22C-38 8 -44 22 -38 26H48C58 26 60 6 44 -2C28 -8 20 -14 18 -24Z',PK,8);P('M-40 20H54',null,9,'#fff');P('M-41 27H52',null,6);P('M2 -14l14 -4M8 -4l14 -4',null,5,'#fff')})};
 G(()=>{if(o.face<0)c.scale(-1,1)});
 leg(-1,o.fl||[-46,170]);leg(1,o.fr||[46,170]);
 // フード
 if(!o.tee)P('M-104 -176C-120 -230 120 -230 104 -176C90 -140 -90 -140 -104 -176Z',YES,9);
 // ズボンとパーカー
 P('M-100 -14C-112 40 -116 62 -112 84L-12 90L0 54L12 90L112 84C116 62 112 40 100 -14Z',BL,9);P('M20 40L12 88L112 84C116 62 112 40 104 10Z',BLS,0);P('M-100 -14C-112 40 -116 62 -112 84L-12 90L0 54L12 90L112 84C116 62 112 40 100 -14Z',null,9);
 const T='M-80 -184C-108 -150 -116 -50 -114 12C-70 34 70 34 114 12C116 -50 108 -150 80 -184C40 -170 -40 -170 -80 -184Z';P(T,YE,0);clipTo(T,()=>{P('M46 -200C70 -120 60 -40 30 40H140V-200Z',YES,0)});P('M-112 -10C-70 12 70 12 112 -10',null,7);P('M-58 -8L-46 -72H46L58 -8',null,7);P(T,null,9);if(!o.tee){P('M-24 -170V-118M24 -170V-122',null,6,'#fff');P('M-24 -112v6M24 -116v6',null,9)}if(o.over)o.over();
 const arm=(sx,A)=>{const a=limb([sx*86,-150],A.h,A.len||250,sx*(A.bend??.7),o.tee?38:44,o.tee?SK:YE,null);if(o.tee){const S=[sx*86,-150],d=Math.hypot(A.h[0]-S[0],A.h[1]-S[1])||1;limb(S,[S[0]+(A.h[0]-S[0])/d*52+sx*14,S[1]+(A.h[1]-S[1])/d*52+10],60,0,56,YE,null)}else G(()=>{c.translate(...A.h);c.rotate(a);RR(-26,-29,24,58,10,YES,8)});hand(A.h[0]+cos(a)*8,A.h[1]+sin(a)*8,a,A.t||'fist',1,sx)};
 if(L.back)arm(-1,L);if(R.back)arm(1,R);
 G(()=>{c.translate(hd[0],-318+hd[1]);c.rotate(hd[2]);head(o)});
 if(!L.back)arm(-1,L);if(!R.back)arm(1,R)})}
const hw=(o,h)=>{const s=o.s||1,q=o.sq||1,x=h[0]*s/Math.sqrt(q),y=h[1]*s*q,r=o.rot||0;return[o.x+x*cos(r)-y*sin(r),o.y+x*sin(r)+y*cos(r)]};
// 吹き出し風船
const COL={pk:['#ff86b3','#e8447f'],or:['#ff9c3d','#e06a00'],pu:['#a88bff','#6d47e0'],mi:['#4fe0c0','#17a98a'],bl:['#6cc6ff','#2388dd'],li:['#c6ec4a','#86b800'],rd:['#ff6b5e','#d02c20']};
function bub(b){const [A,D]=COL[b.c],w=b.w/2,h=b.h/2,T=b.t||0,sc=b.sc??1,sx=(b.sx||1)*sc,sy=(b.sy||1)*sc;if(sc<=.01)return;
 G(()=>{c.translate(b.x,b.y);c.rotate(b.r||0);c.scale(sx,sy);const p=new Path2D(),n=2.7,N=48;for(let i=0;i<=N;i++){const a=i/N*2*PI,ca=cos(a),sa=sin(a),k=1+.012*sin(3*a+T*5);const X=Math.sign(ca)*Math.abs(ca)**(2/n)*w*k,Y=Math.sign(sa)*Math.abs(sa)**(2/n)*h*k;i?p.lineTo(X,Y):p.moveTo(X,Y)}p.closePath();
  const tail=`M-34 ${h-16}C-20 ${h+22} -8 ${h+44} 0 ${h+64}C10 ${h+40} 20 ${h+20} 38 ${h-16}Z`;P(tail,D,10);P(p,A,0);
  clipTo(p,()=>{G(()=>{c.translate(-w*.10,-h*.16);c.globalAlpha=1;const q=new Path2D();q.rect(-w*3,-h*3,w*6,h*6);q.ellipse(0,0,w*.98,h*.98,0,0,7,true);c.fillStyle=D;c.globalAlpha=.55;c.fill(q,'evenodd')});P(`M${-w*.80} ${-h*.18}C${-w*.80} ${-h*.62} ${-w*.62} ${-h*.80} ${-w*.34} ${-h*.80}`,null,20,'#ffffffdd');EL(-w*.16,-h*.80,10,10,'#ffffffdd',0)});
  P(p,null,11);P(`M-22 ${h+6}C-12 ${h+30} -6 ${h+44} 0 ${h+62}C8 ${h+42} 14 ${h+28} 26 ${h+6}`,null,10);P(`M-13 ${h+60}L0 ${h+76}L14 ${h+58}Z`,D,7);
  const ey=b.txt?-h*.40:-h*.06,es=(b.es||1),lx=(b.look||[0,0])[0],ly=(b.look||[0,0])[1];
  for(const s of[-1,1])G(()=>{c.translate(s*44*es,ey);c.scale(es,es);if(b.e==='smile')P('M-22 8Q0 -26 22 8',null,10);else if(b.e==='sigh'){P('M-24 0Q0 14 24 0',null,10);P(s<0?'M-26 -28L18 -22':'M26 -28L-18 -22',null,9)}else{EL(0,0,25,29,'#fff',7);EL(lx*10,ly*12,11,13,INK,0);const an=b.e==='angry'?1:b.e==='side'?.35:0;P(s<0?`M-30 ${-34-an*6}L22 ${-30+an*16}`:`M30 ${-34-an*6}L-22 ${-30+an*16}`,null,10)}});
  if(b.txt){c.fillStyle=INK;c.textAlign='center';c.textBaseline='middle';const fs=b.fs||64;c.font=`${fs}px Yu`;b.txt.forEach((l,i)=>c.fillText(l,0,h*.30+(i-(b.txt.length-1)/2)*fs*1.12))}
  else if(b.talk!=null){const m=b.talk;G(()=>{c.translate(0,h*.24);c.scale(es*.62,es*.62);const y=lp(5,46,m),w2=lp(34,54,m),q=`M${-w2} ${y*.72}Q${-w2*1.02} ${-y} 0 ${-y}Q${w2*1.02} ${-y} ${w2} ${y*.72}Q0 ${y*.30} ${-w2} ${y*.72}Z`;P(q,'#6b0f1c',10);if(m>.35)clipTo(new Path2D(q),()=>{EL(0,y*.62,w2*.55,y*.42,'#ff8f8f',0);c.fillStyle='#fff';c.fillRect(-w2,-y,w2*2,y*.40)});P(q,null,10)})}
  else if(b.e!=='smile')P('M-16 '+(h*.36+8)+'Q0 '+(h*.36-8)+' 16 '+(h*.36+8),null,9);else P('M-18 '+h*.3+'Q0 '+(h*.3+20)+' 18 '+h*.3,null,9)})}
const knot=b=>{const h=(b.h/2+74)*(b.sy||1)*(b.sc??1),r=b.r||0;return[b.x-sin(r)*h,b.y+cos(r)*h]};
function str(a,b,sl=0,T=0,lw=6,col=INK){const mx=(a[0]+b[0])/2+sin(T*4+a[0])*10+sl,my=(a[1]+b[1])/2+Math.abs(sl)*.4;const p=new Path2D();p.moveTo(...a);p.quadraticCurveTo(mx,my,...b);c.lineCap='round';c.lineWidth=lw+7;c.strokeStyle='#fff';c.stroke(p);c.lineWidth=lw;c.strokeStyle=col;c.stroke(p)}
// 花：life 0=しおれ 1=しゃん、bloom 0=つぼみ 1=満開
function flower(x,y,s,life,bloom,T=0){G(()=>{c.translate(x,y);c.scale(s,s);const hx=lp(96,0,life)+sin(T*2)*5*life,hy=lp(-150,-300,life),sg=life>.5?'#33b04a':'#8f9a3a';
 const st=`M0 -118C${lp(-10,-6,life)} ${lp(-260,-190,life)} ${lp(70,8,life)} ${lp(-270,-240,life)} ${hx} ${hy}`;P(st,null,24);P(st,null,11,sg);
 for(const k of[-1,1])G(()=>{c.translate(k*2,-160);c.rotate(k*lp(1.9,.95,life));P('M0 0C-30 -34 -26 -80 0 -104C26 -80 30 -34 0 0Z',sg,8);P('M0 -10V-76',null,5)});
 G(()=>{c.translate(hx,hy);c.rotate(lp(2.3,0,life)+sin(T*2.3)*.04);const r=lp(.42,1,bloom);for(let i=0;i<8;i++)G(()=>{c.rotate(i/8*2*PI);c.scale(lp(.55,1,bloom),r);EL(0,-58,27,42,life>.5?'#ff5a96':'#c98a92',8)});EL(0,0,34*lp(.8,1,bloom),34*lp(.8,1,bloom),'#ffd91f',8);if(life>.8&&bloom>.6){EL(-11,-4,4.5,6,INK,0);EL(11,-4,4.5,6,INK,0);P('M-9 9Q0 18 9 9',null,5)}});
 P('M-82 -122H82L62 0H-62Z','#f0713c',9);P('M30 -118H82L62 0H14Z','#c94c1c',0);P('M-82 -122H82L62 0H-62Z',null,9);RR(-94,-146,188,40,12,'#ff8a55',9)})}
function can(x,y,r,s=1){G(()=>{c.translate(x,y);c.rotate(r);c.scale(s,s);P('M-62 -6C-120 -40 -120 40 -60 40',null,26);P('M-62 -6C-120 -40 -120 40 -60 40',null,11,'#14b8b0');P('M50 26L128 -52L146 -34L58 58Z','#14b8b0',9);G(()=>{c.translate(142,-48);c.rotate(.78);RR(-34,-20,68,26,8,'#7ff0e4',8)});P('M-64 -46H60L66 66H-70Z','#1fd1c7',9);P('M22 -42H60L66 62H26Z','#0f9c95',0);P('M-64 -46H60L66 66H-70Z',null,9);P('M-46 -48C-40 -110 36 -110 42 -48',null,24);P('M-46 -48C-40 -110 36 -110 42 -48',null,10,'#1fd1c7')})}
// 手の大写し
function bigFist(x,y,s,T,sq=0,n=3,cols=[]){G(()=>{c.translate(x,y);c.scale(s*(1+sq*.05),s*(1-sq*.04));P('M-150 210C-170 330 -190 460 -240 1020H250C200 460 180 330 166 210Z',YE,14);P('M60 210C80 340 90 470 90 1020H250C200 460 180 330 166 210Z',YES,0);P('M-150 210C-170 330 -190 460 -240 1020H250C200 460 180 330 166 210Z',null,14);RR(-178,176,366,84,34,YES,14);
 P('M-150 -150C-190 -60 -180 120 -130 190H150C206 110 206 -70 160 -150C90 -196 -80 -196 -150 -150Z',SK,14);P('M96 -170C150 -80 150 90 100 188H150C206 110 206 -70 160 -150C140 -164 120 -170 96 -170Z',SKS,0);P('M-150 -150C-190 -60 -180 120 -130 190H150C206 110 206 -70 160 -150C90 -196 -80 -196 -150 -150Z',null,14);
 [[-186,-172,250],[-200,-86,270],[-192,2,262],[-170,88,232]].forEach(([fx,fy,w],i)=>{RR(fx-sq*8,fy,w,92,44,SK,13);P(`M${fx+w-70} ${fy+72}H${fx+50}`,null,12,SKS);P(`M${fx+30} ${fy+30}q-10 16 2 32`,null,7,'#e39a76')});
 G(()=>{c.rotate(-.22);RR(-60,-214,232,92,46,SK,13);P('M100 -196q34 4 40 40q-30 12 -52 -4Z','#ffd0c4',7)})})}
function bigOpen(x,y,s,k){G(()=>{c.translate(x,y);c.scale(s,s);P('M-120 170C-150 330 -180 460 -240 1020H250C200 460 170 330 140 170Z',YE,14);P('M60 210C80 340 90 470 90 1020H250C200 460 170 330 140 170Z',YES,0);P('M-120 170C-150 330 -180 460 -240 1020H250C200 460 170 330 140 170Z',null,14);RR(-158,176,322,84,34,YES,14);
 const F=[[-104,-96,-.42,270],[-36,-140,-.13,320],[40,-140,.12,310],[110,-96,.38,256]];const fg=(x,y,a,l,w=82)=>G(()=>{c.translate(x,y);c.rotate(a);RR(-w/2,-l*k,w,l*k+60,w/2,SK,14)});F.forEach(f=>fg(...f));fg(-140,60,-1.05,230,88);
 const Pm='M-150 -90C-180 20 -150 140 -118 190H136C176 120 186 0 156 -96C90 -140 -90 -140 -150 -90Z';P(Pm,SK,14);F.concat([[-140,60,-1.05,230]]).forEach(([x,y,a],i)=>G(()=>{c.translate(x,y);c.rotate(a);RR(-33,-60,i==4?70:66,130,30,SK,0)}));P('M100 -110C150 -40 150 80 96 186H136C176 120 186 0 156 -96Z',SKS,0);P('M-90 20C-40 -30 40 -30 110 -10M-60 150C-70 60 0 10 60 0',null,9,'#e39a76')})}
