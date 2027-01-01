// 本編の場面で共通に使う道具。q(塊,何番目のセリフ,何番目の句)＝その句を言い始める時刻、z()＝言い終わる時刻
const q=(p,i,j=0)=>CUE[p][i][Math.min(j,CUE[p][i].length-1)][0],z=(p,i,j=99)=>CUE[p][i][Math.min(j,CUE[p][i].length-1)][1];
const hn=(t,x,s,o={})=>{const gy=o.gy??GY+16,h={x,y:gy-172*s,s,sway:sin(t*3)*.3,sq:1+.010*sin(t*5),look:[0,0],brow:[6,0],blush:1.1,L:{h:[-150,-14],len:230,bend:.7},R:{h:[150,-14],len:230,bend:.7},...o};if(o.sh!==0)EL(x,gy+6,150*s,15*s,'#00000022',0);hana(h);return h};
const wk=(t,x,s,o={},sp=8.5)=>{const w=walk(t,sp);return hn(t,x,s,{y:(o.gy??GY+16)-172*s+w.bob*s,sway:w.arm*.5,head:[0,w.bob*-.3,w.arm*.03],fl:w.fl,fr:w.fr,knee:.7,L:{h:[-150+w.arm*26,-14-Math.abs(w.arm)*16],len:225,bend:.8},R:{h:[150+w.arm*26,-14-Math.abs(w.arm)*16],len:225,bend:.8},...o})};
// 吹き出し：しっぽの先(tx,ty)
function say(x,y,w,h,lines,fs,tx,ty,k=1,col='#fff',o={}){if(k<=.01)return;G(()=>{c.translate(x,y);c.rotate(o.r||0);c.scale(k,k);const dx=tx-x,dy=ty-y,a=Math.atan2(dy,dx),px=cos(a+PI/2)*34,py=sin(a+PI/2)*34,bx=cl(dx*.4,-w*.34,w*.34),by=dy>0?h*.36:-h*.36;P(`M${bx-px} ${by-py}L${dx} ${dy}L${bx+px} ${by+py}Z`,col,10);RR(-w/2,-h/2,w,h,Math.min(h*.45,70),col,10);P(`M${bx-px*.8} ${by-py*.8}L${bx+px*.8} ${by+py*.8}`,null,24,col);RR(-w/2+7,-h/2+7,w-14,h-14,Math.min(h*.42,64),col,0);lines.forEach((l,i)=>txt(l,0,(i-(lines.length-1)/2)*fs*1.25+3,fs,o.ink||INK,{o:0,f:'Ma',w:900}))})}
const room=(A,B,fl='#e9c08a',y=GY-20)=>{c.fillStyle=A;c.fillRect(-80,-80,W+160,H+160);c.drawImage(dots('rm'+A,W+160,H+160,40,B,(x,y)=>cl(y*.9-.05)),-80,-80);P(`M-80 ${y}H${W+80}V${H+80}H-80Z`,fl,9);P(`M-80 ${y}H${W+80}V${y+22}H-80Z`,'#00000018',0)};
const win=(x,y,w,h,col='#bfeaff')=>{RR(x-w/2,y-h/2,w,h,8,col,11);P(`M${x} ${y-h/2}v${h}M${x-w/2} ${y}h${w}`,null,8);P(`M${x-w*.36} ${y-h*.1}l${w*.16} ${-h*.26}`,null,10,'#ffffffcc')};
const desk=(x,y,w,h=190,col='#d99a55')=>{RR(x-w/2,y,w,34,8,col,10);for(const k of[-1,1])RR(x+k*(w/2-34)-14,y+34,28,h,4,col,9)};
const deskFr=(x,y,w,h=190,col='#d99a55')=>{RR(x-w/2,y,w,44,8,col,10);RR(x-w/2+20,y+44,w-40,h,4,'#c0803e',10)};
function badge(n,label){G(()=>{c.font='46px De';const w=c.measureText(label).width+134;c.globalAlpha=.96;RR(38,34,w,84,42,'#fffdf4',8);EL(82,76,34,34,'#ffd91f',8);txt(String(n),82,78,40,INK,{o:0});txt(label,132,79,46,INK,{o:0,al:'left'})})}
const tone=(col,a)=>G(()=>{c.globalAlpha=a;c.fillStyle=col;c.fillRect(-80,-80,W+160,H+160)});
const night=(y=GY-10)=>{fill('#26356f','nt','#1b2758',(x,y)=>cl(y*1.2-.1));for(let i=0;i<34;i++)EL(hash(i)*W,hash(i+30)*560,2.5+hash(i+9)*3,2.5+hash(i+9)*3,'#fff6c8',0)};
const spark=(x,y,s,t,col='#fff')=>{const k=.5+.5*Math.abs(sin(t*4+x));P(`M${x} ${y-30*s*k}Q${x} ${y} ${x+30*s*k} ${y}Q${x} ${y} ${x} ${y+30*s*k}Q${x} ${y} ${x-30*s*k} ${y}Q${x} ${y} ${x} ${y-30*s*k}Z`,col,5)};
const hill=(y0,col='#7ed67a',top=130)=>P(`M-80 ${y0}C300 ${y0-top*.6} 660 ${y0-top} 1000 ${y0-top}C1400 ${y0-top} 1700 ${y0-top*.5} 2000 ${y0-10}V1300H-80Z`,col,10);
const X2=(x,y,s,k)=>k>0&&G(()=>{c.translate(x,y);c.scale(s*k,s*k);for(const [w,cc] of[[66,'#fff'],[50,INK],[28,'#ff3d3d']])P('M-90 -90L90 90M90 -90L-90 90',null,w,cc)});
const O2r=(x,y,s,k)=>k>0&&G(()=>{c.translate(x,y);c.scale(s*k,s*k);for(const [w,cc] of[[62,'#fff'],[46,INK],[26,'#1fae5a']])EL(0,0,100,100,null,w,0,cc)});
const ease=(t,a,d=.5)=>io(pr(t,a,a+d)),pk=(t,a,f=12,d=7)=>spr(t-a,f,d);
const coin=(x,y,r,a)=>{EL(x,y,r*Math.max(.15,Math.abs(cos(a))),r,'#ffd91f',7);if(Math.abs(cos(a))>.5)EL(x,y,r*.55*Math.abs(cos(a)),r*.55,null,5)};
