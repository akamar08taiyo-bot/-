// 水彩と色鉛筆の部品。線は1秒に8回ゆれて、手で描いた感じになる
const W=1920,H=1080,qs=new URLSearchParams(location.search),S=+(qs.get('s')||1),cv=document.querySelector('canvas');cv.width=W*S;cv.height=H*S;let c=cv.getContext('2d');
const INK='#40352a',RED='#c8402f',PI=Math.PI,sin=Math.sin,cos=Math.cos;
const cl=x=>Math.max(0,Math.min(1,x)),lp=(a,b,k)=>a+(b-a)*k,pr=(t,a,b)=>cl((t-a)/(b-a)),eo=x=>1-Math.pow(1-cl(x),3),io=x=>{x=cl(x);return x*x*(3-2*x)},hash=i=>{const x=sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x)};
const spr=(t,w=14,z=8)=>t<=0?0:1-Math.exp(-z*t)*cos(w*t),pk=(t,t0,w=15,z=8)=>Math.max(0,spr(t-t0,w,z)),wb=(t,t0,a=.08,w=22,z=6)=>t<t0?0:a*Math.exp(-z*(t-t0))*sin(w*(t-t0));
const G=f=>{c.save();f();c.restore()};let B=0;                                  // B＝いまの「ゆれ」の番号
const at=(x,y,s,r,f)=>G(()=>{c.translate(x,y);c.rotate(r||0);c.scale(s,s);f()});
// ---- 紙と、水彩のにじみ ----
const mk=(w,h,f)=>{const o=document.createElement('canvas');o.width=w;o.height=h;f(o.getContext('2d'),w,h);return o};
const cloudy=(w,h,lv,seed,con)=>mk(w,h,(x)=>{const d=x.createImageData(w,h),g=lv.map((n,k)=>[...Array(n*n)].map((_,i)=>hash(i+seed+k*977)));for(let j=0;j<h;j++)for(let i=0;i<w;i++){let v=0,a=.5;lv.forEach((n,k)=>{const u=i/w*n,q=j/h*n,x0=u|0,y0=q|0,fx=io(u-x0),fy=io(q-y0),p=(a,b)=>g[k][(b%n)*n+a%n];v+=a*lp(lp(p(x0,y0),p(x0+1,y0),fx),lp(p(x0,y0+1),p(x0+1,y0+1),fx),fy);a*=.5});v=cl((v-.46)*con+.5);const o=(j*w+i)*4;d.data[o]=255-v*120;d.data[o+1]=255-v*165;d.data[o+2]=255-v*215;d.data[o+3]=255}x.putImageData(d,0,0)});
const WET=cloudy(512,512,[4,9,21,47],7,3.2),FIB=cloudy(512,512,[60,120,250],91,1.6);
const PAPER=mk(W,H,(x)=>{x.fillStyle='#f7efdc';x.fillRect(0,0,W,H);x.globalCompositeOperation='multiply';x.globalAlpha=.07;for(let i=0;i<4;i++)for(let j=0;j<3;j++)x.drawImage(FIB,i*512,j*512);x.globalAlpha=.07;x.drawImage(WET,0,0,W,H);x.globalAlpha=1;const g=x.createRadialGradient(W/2,H/2,500,W/2,H/2,1180);g.addColorStop(0,'#fff0');g.addColorStop(1,'#d9c39a55');x.fillStyle=g;x.fillRect(0,0,W,H)});
// ---- 形 ----  点の列をなめらかにつなぐ。j＝ゆれの大きさ
let sd=0;const seed=n=>{sd=n*50};
function P(pts,j=2.2,open=0){const q=pts.map(([x,y],i)=>[x+(hash(sd+i*2+B*131)-.5)*2*j,y+(hash(sd+i*2+1+B*131)-.5)*2*j]);sd+=pts.length*2;const n=q.length,p=new Path2D(),g=i=>open?q[Math.max(0,Math.min(n-1,i))]:q[(i+n)%n];p.moveTo(...q[0]);for(let i=0;i<(open?n-1:n);i++){const a=g(i-1),b=g(i),d=g(i+1),e=g(i+2);p.bezierCurveTo(b[0]+(d[0]-a[0])/6,b[1]+(d[1]-a[1])/6,d[0]-(e[0]-b[0])/6,d[1]-(e[1]-b[1])/6,...d)}if(!open)p.closePath();return p}
const el=(x,y,a,b=a,n=11,r=0,j)=>P([...Array(n)].map((_,i)=>{const u=i/n*2*PI;return[x+cos(u)*a*cos(r)-sin(u)*b*sin(r),y+cos(u)*a*sin(r)+sin(u)*b*cos(r)]}),j);
const poly=(pts,j=1.6)=>{const q=pts.map(([x,y],i)=>[x+(hash(sd+i*2+B*131)-.5)*2*j,y+(hash(sd+i*2+1+B*131)-.5)*2*j]);sd+=pts.length*2;const p=new Path2D();q.forEach((v,i)=>i?p.lineTo(...v):p.moveTo(...v));p.closePath();return p};
const dark=(h,k)=>{const n=parseInt(h.slice(1),16);return`rgb(${[n>>16,n>>8&255,n&255].map(v=>v*k|0)})`};
function wc(p,col,{a=.94,dx=3,dy=3,wet=.42,e=7}={}){G(()=>{c.translate(dx,dy);c.globalAlpha*=a;c.fillStyle=col;c.fill(p);c.clip(p);const A=c.globalAlpha;c.globalCompositeOperation='multiply';c.globalAlpha=A*wet*.5;const o=hash(sd)*400,pt=c.createPattern(WET,'repeat');pt.setTransform(new DOMMatrix([2.4,0,0,2.4,-o,-o*.6]));c.fillStyle=pt;c.fill(p);c.globalCompositeOperation='source-over';c.globalAlpha=A*.34;c.strokeStyle=dark(col,.62);c.lineWidth=e;c.stroke(p)})}   // 絵の具：むらと、ふちの濃いたまり
function pen(p,w=4,col=INK,a=.92){G(()=>{c.lineCap=c.lineJoin='round';c.strokeStyle=col;c.globalAlpha*=a;c.lineWidth=w;c.stroke(p);c.globalAlpha*=.4;c.translate(1.6,-1.2);c.lineWidth=w*.55;c.stroke(p)})}
const dr=(p,col,w=4,o)=>{wc(p,col,o);pen(p,w)};const ln=(pts,w=4,col=INK,a)=>pen(P(pts,1.6,1),w,col,a);
function T(s,x,y,z,col=INK,{f='Kl',o,ow=0,al='center',r=0,k=1,a=1,ls=0}={}){if(k<=0||a<=0)return;G(()=>{c.translate(x,y);c.rotate(r);c.scale(k,k);c.globalAlpha*=a;c.font=`${z}px ${f}`;c.letterSpacing=ls+'px';c.textAlign=al;c.textBaseline='middle';c.lineJoin='round';if(o){c.strokeStyle=o;c.lineWidth=ow;c.strokeText(s,0,0)}c.fillStyle=col;c.fillText(s,0,0)})}
const TW=(s,z,f='Kl')=>{c.font=`${z}px ${f}`;return c.measureText(s).width};
// 地の色をさっとぬる（刷毛あと）
function wash(col,y0,y1,a=.55,s=0){G(()=>{c.globalAlpha=a;const p=P([[-60,y0],[300,y0-16+s],[760,y0+14],[1240,y0-12],[1680,y0+16-s],[1990,y0],[1990,y1],[1400,y1+18],[800,y1-10],[-60,y1+8]],0);wc(p,col,{a:1,wet:.3,e:14})})}
// ---- 字幕：マスキングテープの上に、手書き ----  [ ] の中は赤
function cap(t){let i=-1;CAP.forEach((q,j)=>{if(t>=K(q[0])-.03)i=j});if(i<0||t>Ke(CAP[i][2]||CAP[i][0])+.55)return;const [id,s,,z=66]=CAP[i],k=pk(t,K(id)-.05,17,11),w=s.split(/\[|\]/),ws=w.map(v=>TW(v,z)),tw=ws.reduce((a,b)=>a+b,0);
 at(W/2,985,lp(.9,1,k),0,()=>{seed(900+i);const p=poly([[-tw/2-50,-56],[tw/2+46,-58],[tw/2+38,-28],[tw/2+50,2],[tw/2+40,30],[tw/2+48,58],[-tw/2-44,56],[-tw/2-38,26],[-tw/2-50,-4],[-tw/2-40,-30]],1);G(()=>{c.globalAlpha=.94;c.fillStyle='#fff9e6';c.fill(p);c.globalAlpha=.5;c.fillStyle='#ffd86b';c.fill(p)});let x=-tw/2;w.forEach((v,j)=>{T(v,x,2,z,j%2?RED:INK,{al:'left'});x+=ws[j]})})}
const note=(...s)=>s.forEach((v,i)=>T(v,W-34,34+i*32,23,'#7a6a52',{al:'right'}));
// 場面の変わり目：絵の具がにじんで広がる
function bleed(k,x,y,f,col='#fff6df'){if(k>=1)return f();const R=eo(k)*1500,mkp=(d)=>{sd=4000;return P([...Array(16)].map((_,i)=>{const u=i/16*2*PI,q=Math.max(0,R+d)*(1+.22*(hash(i+x)-.5)+.1*sin(i*2.6+k*5));return[x+cos(u)*q*1.1,y+sin(u)*q*.86]}),3)};const p=mkp(0),o=mkp(46);G(()=>{c.fillStyle=col;c.globalAlpha=.9;c.fill(o)});G(()=>{c.clip(p);f()});G(()=>{c.globalAlpha=.5*(1-k);c.strokeStyle='#8a6d3f';c.lineWidth=16;c.stroke(p)})}
