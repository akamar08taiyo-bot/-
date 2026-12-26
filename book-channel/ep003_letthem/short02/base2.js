const fill=(a,key,dot,fn,sp=34)=>{c.fillStyle=a;c.fillRect(-80,-80,W+160,H+160);c.drawImage(dots(key+dot,W+160,H+160,sp,dot,fn),-80,-80)};
const mid=(cx=.5,cy=.5,k=.3)=>(x,y)=>cl(Math.hypot((x-cx)*1.5,(y-cy)*1.05)*1.25-k);
const zoom=(z,cx,cy,dx,dy,f)=>G(()=>{c.translate(cx+dx,cy+dy);c.scale(z,z);c.translate(-cx,-cy);f()});
const walk=(T,sp=8.5)=>{const a=T*sp;return{fl:[-46+sin(a)*44,170-Math.max(0,cos(a))*42,-Math.max(0,cos(a))*.35],fr:[46-sin(a)*44,170-Math.max(0,-cos(a))*42,-Math.max(0,-cos(a))*.35],bob:Math.abs(cos(a))*-12,arm:sin(a)}};
function panel(x,y,w,h,f){G(()=>{RR(x+12,y+14,w,h,6,INK,0);const p=new Path2D();p.rect(x,y,w,h);c.save();c.clip(p);c.translate(x,y);f();c.restore();P(p,null,15)})}
