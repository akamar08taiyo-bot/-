// 切り紙の絵本の部品：線は使わず、色紙と影だけで描く。ページがめくれ、しおり（布のひも）に順位が出る
const PI=Math.PI,sin=Math.sin,cos=Math.cos,W=1080,H=1920;let c;
const cl=(x,a=0,b=1)=>x<a?a:x>b?b:x,lp=(a,b,k)=>a+(b-a)*k,pr=(t,a,b)=>cl((t-a)/(b-a)),eo=k=>1-(1-k)**3,io=k=>k<.5?4*k**3:1-(-2*k+2)**3/2;
const spr=(t,f=14,d=7)=>t<=0?0:1-Math.exp(-d*t)*cos(f*t),wob=(t,t0,a,f=30,d=7)=>t<t0?0:a*Math.exp(-d*(t-t0))*sin(f*(t-t0)),hash=i=>{const x=sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x)};
const G=f=>{c.save();f();c.restore()},INK='#23202b';
let SHD=1;                                                    // 紙の影
function sh(k=1){const s=c.getTransform().a>0?Math.hypot(c.getTransform().a,c.getTransform().b):1;c.shadowColor=`rgba(20,10,30,${.30*SHD})`;c.shadowBlur=14*k;c.shadowOffsetX=5*k;c.shadowOffsetY=9*k}
function P(d,f,k=1){G(()=>{if(k)sh(k);c.fillStyle=f;c.fill(typeof d==='string'?new Path2D(d):d)})}
function E(x,y,a,b,f,k=0,r=0){const p=new Path2D();p.ellipse(x,y,Math.max(.1,a),Math.max(.1,b),r,0,7);P(p,f,k)}
function R(x,y,w,h,r,f,k=0){const p=new Path2D();p.roundRect(x,y,w,h,r);P(p,f,k)}
function L(d,w,col){G(()=>{c.lineWidth=w;c.strokeStyle=col;c.lineCap=c.lineJoin='round';c.stroke(typeof d==='string'?new Path2D(d):d)})}
function clip(d,f){G(()=>{c.clip(typeof d==='string'?new Path2D(d):d);f()})}
// 文字：o=ふちの色、ow=ふちの太さ
function T(s,x,y,sz,f,o={}){G(()=>{c.translate(x,y);c.rotate(o.r||0);const k=o.k??1;c.scale(k,k);c.globalAlpha*=o.a??1;c.font=`${sz}px ${o.f||'Zk'}`;c.textAlign=o.al||'center';c.textBaseline='middle';if(o.o){c.lineJoin='round';c.lineWidth=o.ow||sz*.2;c.strokeStyle=o.o;c.strokeText(s,0,0)}if(o.sh)sh(o.sh);c.fillStyle=f;c.fillText(s,0,0)})}
const MW=(s,sz,f='Zk')=>{c.save();c.font=`${sz}px ${f}`;const w=c.measureText(s).width;c.restore();return w};
function V(s,x,y,sz,f,o={}){[...s].forEach((h,i)=>{const small='、。'.includes(h);T(h,x+(small?sz*.55:0),y+i*sz*(o.lh||1.04)-(small?sz*.5:0),sz,f,{f:o.f||'Zm',sh:0})})}
// どんっと出る文字
function slam(s,x,y,sz,t,t0,f,o={}){const q=t-t0;if(q<0)return;T(s,x,y,sz,f,{...o,k:(o.k||1)*(1+1.4*Math.exp(-17*q)),a:cl(q*18)})}
// 紙のざらつき（1度だけ作る）
let GR;function grain(){if(!GR){GR=document.createElement('canvas');GR.width=540;GR.height=960;const g=GR.getContext('2d'),d=g.createImageData(540,960);for(let i=0;i<540*960;i++){const v=hash(i*1.37)*255|0;d.data[i*4]=d.data[i*4+1]=d.data[i*4+2]=v;d.data[i*4+3]=17}g.putImageData(d,0,0);g.fillStyle='#fff';for(let i=0;i<260;i++){g.globalAlpha=.05;g.fillRect(hash(i)*540,hash(i+900)*960,2+hash(i+7)*22,1)}}G(()=>{c.globalCompositeOperation='overlay';c.drawImage(GR,0,0,W,H)})}
// ページの下地：色＋とじ目の影
function page(bg){c.fillStyle=bg;c.fillRect(0,0,W,H)}
function gutter(){const g=c.createLinearGradient(0,0,70,0);g.addColorStop(0,'rgba(20,10,30,.34)');g.addColorStop(.35,'rgba(20,10,30,.10)');g.addColorStop(1,'rgba(20,10,30,0)');c.fillStyle=g;c.fillRect(0,0,70,H);for(let i=0;i<4;i++){c.fillStyle=i%2?'#e9dfca':'#fffaf0';c.fillRect(W-10+i*2.5,0,2.5,H)}}
// 布のしおり：上から落ちてきて、順位が出る
function ribbon(n,t,t0,col='#e8232f',x=178,o={}){const q=t-t0;if(q<-.06)return;const y=lp(-620,0,spr(q+.06,13,8)),a=wob(t,t0,.10,11,3.2),w=o.w||262,h=o.h||492;G(()=>{c.translate(x,-20);c.rotate(a);c.translate(0,y);
 P(`M${-w/2} -300H${w/2}V${h}L0 ${h-62}L${-w/2} ${h}Z`,col,1.6);L(`M${-w/2+13} -300V${h-32}M${w/2-13} -300V${h-32}`,3,'#ffffff66');
 T('第',0,118,64,'#fff');const s=String(n),z=n>=10?206:214;T(s,-4,248,z,'#fff',{k:1+.5*Math.exp(-9*Math.max(0,q-.12))});T('位',0,h-96,62,'#fff')})}
// 本：文字だけの表紙＋帯。原点は中心。420x600
function book(x,y,s,r,b,t=9){G(()=>{c.translate(x,y);c.rotate(r);c.scale(s,s);R(-196,-288,412,600,8,'#f3ead6',1.6);for(let i=0;i<5;i++)R(-196+412-4-i*3,-284+i*2,2,588,0,i%2?'#d8ccb2':'#fff');R(-210,-300,412,600,8,b.bg,.6);
 clip((()=>{const p=new Path2D();p.roundRect(-210,-300,412,600,8);return p})(),()=>{b.art&&b.art(t);const g=c.createLinearGradient(-210,0,-168,0);g.addColorStop(0,'#0003');g.addColorStop(.5,'#fff3');g.addColorStop(1,'#0002');c.fillStyle=g;c.fillRect(-210,-300,42,600)});
 b.v.forEach((l,i)=>V(l,b.vx[i],b.vy[i]??b.vy[0],b.vs,b.fg||'#fff',{f:b.f,lh:b.lh}));
 const ob=spr(t-(b.obT??-1),15,8);if(ob>0){G(()=>{c.translate(lp(620,0,ob),0);R(-216,132,424,150,0,b.oc||'#fff',.8);R(-216,132,424,9,0,b.o2||'#e8232f');b.obi()})}
 T(b.au,-4,108,b.as||26,b.fg||'#fff',{f:'Zk'})})}
// 字幕：短冊。[ ] の中は色つき
function cap(txt,t,a,b,o={}){if(t<a||t>=b)return;const sz=o.sz||78,y=o.y||1440,ps=txt.split(/(\[.*?\])/).filter(Boolean),ws=ps.map(p=>MW(p.replace(/[\[\]]/g,''),sz)),w=ws.reduce((x,y)=>x+y,0)+64,k=spr(t-a,19,13);G(()=>{c.translate(o.x||W/2,y);c.rotate(o.r??-.014);c.scale(lp(.8,1,k),lp(.4,1,k));P(`M${-w/2} ${-sz*.82}L${w/2+7} ${-sz*.86}L${w/2-5} ${sz*.82}L${-w/2-6} ${sz*.86}Z`,o.bg||'#fffdf6',1.3);let X=-w/2+32;ps.forEach((p,i)=>{const h=p[0]==='[',s=p.replace(/[\[\]]/g,'');T(s,X,3,sz,h?(o.hi||'#e8232f'):(o.fg||INK),{al:'left'});X+=ws[i]})})}
// ページめくり：k=0→1 で右から左へ
function flip(k,old,nw,back='#fff6e4'){nw();if(k>=1)return;const e=io(k),X=lp(W+140,-560,e),sk=lp(190,60,e),fw=cl((W-X)*.62,0,560);
 G(()=>{const p=new Path2D(`M-10 -10H${X+sk}L${X-sk} ${H+10}H-10Z`);c.clip(p);old()});
 G(()=>{const g=c.createLinearGradient(X,0,X+230,0);g.addColorStop(0,'rgba(20,10,30,.42)');g.addColorStop(1,'rgba(20,10,30,0)');c.fillStyle=g;c.fill(new Path2D(`M${X+sk} -10L${X+sk+230} -10L${X-sk+230} ${H+10}L${X-sk} ${H+10}Z`))});
 G(()=>{const p=new Path2D(`M${X+sk} -10L${X-sk} ${H+10}L${X-sk-fw} ${H+10}L${X+sk-fw*.8} -10Z`);sh(3);c.fillStyle=back;c.fill(p);c.shadowColor='transparent';const g=c.createLinearGradient(X-fw,0,X,0);g.addColorStop(0,'rgba(80,50,20,.05)');g.addColorStop(.55,'rgba(255,255,255,.35)');g.addColorStop(.82,'rgba(80,50,20,.10)');g.addColorStop(1,'rgba(80,50,20,.36)');c.fillStyle=g;c.fill(p)})}
