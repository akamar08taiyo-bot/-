// かわいい版キャラの見本：A もちもち / B どうぶつ / C きぐるみ
import {T3 as THREE,rnd,mesh,sph,cyl,M,clamp,ss,lerp} from './world.js';
const {PI,sin,cos,min,max,abs,pow,sqrt}=Math,cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const soft=(c,o={})=>new THREE.MeshPhysicalMaterial({color:c,roughness:.62,sheen:.55,sheenRoughness:.45,sheenColor:new THREE.Color('#fff2e2'),...o});
const cream=c=>new THREE.MeshPhysicalMaterial({color:c,roughness:.42,clearcoat:.35,clearcoatRoughness:.4,sheen:.3,sheenColor:new THREE.Color('#ffffff')});
const choco=new THREE.MeshPhysicalMaterial({color:'#6b3a20',roughness:.4,clearcoat:.5,clearcoatRoughness:.3});
const tex=(()=>{const c=cv(512,512),g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,512,512);for(let i=0;i<420;i++){g.fillStyle=rnd(i)<.6?`rgba(190,120,60,${.05+.09*rnd(i+3)})`:'rgba(255,255,255,.5)';g.beginPath();g.arc(rnd(i+1)*512,rnd(i+2)*512,1+3.4*rnd(i+4),0,7);g.fill()}const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;return t})();
// ふっくらした形：a,b,c＝半分の幅・高さ・厚み、k＝下ぶくれ
class Puff{constructor(a,b,c,k=0,p=2.35){Object.assign(this,{a,b,c,k,p})}
 z(x,y){const X=x/(1-this.k*y/this.b);return this.c*pow(max(0,1-pow(abs(X/this.a),this.p)-pow(abs(y/this.b),this.p)),1/this.p)}
 geo(toast=0){const {a,b,c,k,p}=this,g=new THREE.SphereGeometry(1,72,52),q=g.attributes.position,uv=g.attributes.uv,col=[];for(let i=0;i<q.count;i++){const d=[q.getX(i),q.getY(i),q.getZ(i)],s=pow(pow(abs(d[0]/a),p)+pow(abs(d[1]/b),p)+pow(abs(d[2]/c),p),-1/p);let x=d[0]*s,y=d[1]*s,z=d[2]*s;const e=ss(.5,1.02,sqrt((x/a)**2+(y/b)**2));x*=1-k*y/b;q.setXYZ(i,x,y,z);uv.setXY(i,.5+x*.45,.5+y*.45);const m=1-toast*e;col.push(1-toast*.45*e,m,1-toast*1.7*e)}g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();return g}
 face(P,dy=0,up=.012){const g=new THREE.PlaneGeometry(P,P,40,40),q=g.attributes.position;for(let i=0;i<q.count;i++){const x=q.getX(i),y=q.getY(i)+dy;q.setXYZ(i,x,y,this.z(x,y)+up)}g.computeVertexNormals();return g}}
// 顔（1マス=768px、目の位置などは体の単位で渡す）
function face(g,P,o,p){const U=768/P,X=x=>384+x*U,Y=y=>384-(y-o.fy)*U,{blink=0,eye='n',mouth='smile',m=0,mad=0,lx=0,ly=0}=p,ink=o.ink??'#4a2616';g.clearRect(0,0,768,768);g.lineCap=g.lineJoin='round';
 for(const s of [-1,1]){const cx=X(s*o.ex),cy=Y(o.ey),r=o.er*U;
  g.save();g.filter=`blur(${.022*U}px)`;g.fillStyle=`rgba(255,120,130,${mad?.8:.62})`;g.beginPath();g.ellipse(X(s*o.cx),Y(o.cy),.155*U,.095*U,0,0,7);g.fill();g.restore();
  if(o.style==='C'){g.strokeStyle='rgba(235,90,105,.75)';g.lineWidth=.012*U;for(let i=-1;i<2;i++){g.beginPath();g.moveTo(X(s*o.cx+i*.055+.012),Y(o.cy+.03));g.lineTo(X(s*o.cx+i*.055-.012),Y(o.cy-.03));g.stroke()}}
  g.strokeStyle=ink;g.fillStyle=ink;
  if(eye==='happy'){g.lineWidth=.045*U;g.beginPath();g.arc(cx,cy+r*.55,r*1.15,PI*1.14,PI*1.86);g.stroke()}
  else if(blink>.75){g.lineWidth=.04*U;g.beginPath();g.arc(cx,cy-r*.5,r*1.05,PI*.2,PI*.8);g.stroke()}
  else if(o.style==='C'){const rx=r*.86,ry=r*1.12*(1-.9*blink);g.save();g.beginPath();g.ellipse(cx,cy,rx,ry,0,0,7);g.fillStyle='#fff';g.fill();g.clip();const G=g.createLinearGradient(0,cy-ry,0,cy+ry);G.addColorStop(0,'#3a1c10');G.addColorStop(.5,'#6b3418');G.addColorStop(1,'#d98a45');g.fillStyle=G;g.beginPath();g.ellipse(cx+lx*r*.2,cy+ly*r*.2,rx*.93,ry*.97,0,0,7);g.fill();g.fillStyle='#26110a';g.beginPath();g.ellipse(cx+lx*r*.2,cy+ly*r*.2,rx*.45,ry*.5,0,0,7);g.fill();
   g.fillStyle='#fff';g.beginPath();g.ellipse(cx-rx*.32,cy-ry*.42,rx*.33,ry*.3,0,0,7);g.fill();g.beginPath();g.arc(cx+rx*.34,cy+ry*.4,rx*.16,0,7);g.fill();g.restore();g.lineWidth=.042*U;g.beginPath();g.ellipse(cx,cy,rx,ry,0,PI*1.08,PI*1.92);g.stroke();g.lineWidth=.028*U;g.beginPath();g.moveTo(cx+s*rx*.95,cy-ry*.35);g.lineTo(cx+s*rx*1.35,cy-ry*.62);g.stroke()}
  else{const ry=r*1.16*(1-.9*blink);g.beginPath();g.ellipse(cx+lx*r*.25,cy,r*.9,ry,0,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.ellipse(cx-r*.26,cy-ry*.38,r*.33,r*.36,0,0,7);g.fill();g.globalAlpha=.8;g.beginPath();g.arc(cx+r*.3,cy+ry*.4,r*.15,0,7);g.fill();g.globalAlpha=1}
  const by=cy-r*(o.style==='C'?1.75:1.85);g.strokeStyle=o.brow??ink;g.lineWidth=(o.bw??.036)*U;g.beginPath();if(mad){g.moveTo(cx-s*r*.85,by+r*.62);g.lineTo(cx+s*r*.75,by-r*.05)}else{g.moveTo(cx-s*r*.55,by+r*.06);g.quadraticCurveTo(cx,by-r*.3,cx+s*r*.6,by+r*.12)}g.stroke()}
 const mx=X(0),my=Y(o.my),w=o.mw*U;g.strokeStyle=ink;g.lineWidth=.034*U;
 const open=(W,H)=>{const pa=()=>{g.beginPath();g.moveTo(mx-W,my);g.quadraticCurveTo(mx,my+H*.12,mx+W,my);g.bezierCurveTo(mx+W*.95,my+H*1.15,mx-W*.95,my+H*1.15,mx-W,my);g.closePath()};pa();g.fillStyle='#9c3230';g.fill();g.save();g.clip();g.fillStyle='#ff8f8c';g.beginPath();g.ellipse(mx,my+H*.86,W*.66,H*.4,0,0,7);g.fill();g.restore();pa();g.lineWidth=.026*U;g.stroke()};
 if(mouth==='grin')open(w*1.15,w*1.5);else if(mouth==='talk'&&m>.1)open(w*(.72+.5*m),w*(.5+1.35*m));else if(mouth==='o'){g.beginPath();g.ellipse(mx,my+w*.3,w*.42,w*.55,0,0,7);g.fillStyle='#9c3230';g.fill();g.lineWidth=.026*U;g.stroke()}
 else if(mad){g.beginPath();g.arc(mx,my+w*.95,w*.8,PI*1.22,PI*1.78);g.stroke()}
 else{g.beginPath();g.arc(mx-w*.42,my-w*.12,w*.42,PI*.08,PI*.92);g.stroke();g.beginPath();g.arc(mx+w*.42,my-w*.12,w*.42,PI*.08,PI*.92);g.stroke()}}
export class Cute{constructor(o){this.o=o;const T=o.type,g=this.g=new THREE.Group(),b=this.b=new THREE.Group(),h=this.h=new THREE.Group();g.add(b);b.add(h);
  const skin=T==='C'?'#ffe6d2':o.c,cm=soft(o.c,{map:tex,vertexColors:true}),dim=new THREE.Color(o.c).multiplyScalar(.93),lm=soft(dim);this.lm=lm;
  const add=(p,...m)=>p.add(...m),B=(p,L,m)=>L.forEach(([x,y,z,r,sy=1,sx=1])=>p.add(mesh(sph,m,[x,y,z],[r*sx,r*sy,r*.92])));
  // 体と頭
  let H,P,F;
  if(T==='A'){H=new Puff(1.06,.95,.84,.09,2.1);this.by=1.07;add(h,mesh(H.geo(.17),cm));this.sh=[1.0,-.16,.12];this.ft=.40;P=1.7;F={fy:-.05,ex:.37,ey:.0,er:.14,cx:.63,cy:-.23,my:-.18,mw:.12,style:'A'}}
  else{const t=new Puff(.60,.52,.46,.16,2.2);this.by=.70;add(b,mesh(t.geo(.12),cm));this.sh=[.50,.14,.08];this.ft=.29;h.position.y=1.16;
   if(T==='B'){H=new Puff(1.06,.84,.78,.07,2.3);add(h,mesh(H.geo(.15),cm));P=1.7;F={fy:-.1,ex:.42,ey:-.02,er:.12,cx:.67,cy:-.24,my:-.32,mw:.10,style:'A'};
    const mz=cream('#fff3df');add(h,mesh(sph,mz,[0,-.27,.66],[.33,.235,.2]));add(h,mesh(sph,choco,[0,-.17,.86],[.085,.06,.05]));add(b,mesh(sph,mz,[0,-.03,.24],[.36,.36,.26]));
    const inn=soft('#ffb9b4'),em=soft(new THREE.Color(o.c).multiplyScalar(.95));for(const s of [-1,1]){if(o.ear==='bear')add(h,mesh(sph,em,[s*.74,.72,-.05],[.33,.33,.2]),mesh(sph,inn,[s*.74,.72,.09],[.2,.2,.1]));
     if(o.ear==='rabbit'){const e=new THREE.Group();add(e,mesh(sph,em,[0,.55,0],[.215,.62,.15]),mesh(sph,inn,[0,.55,.09],[.12,.46,.08]));e.position.set(s*.42,.66,-.05);e.rotation.z=-s*.17;h.add(e);(this.ears??=[]).push([e,s])}
     if(o.ear==='cat'){const e=new THREE.Group(),cg=new THREE.LatheGeometry([[.44,-.2],[.40,.0],[.31,.2],[.2,.37],[.1,.47],[.0,.5]].map(q=>new THREE.Vector2(...q)),36),c1=mesh(cg,em,[0,.08,0],[1,1,.5]),c2=mesh(cg,inn,[0,.05,.10],[.62,.72,.36]);add(e,c1,c2);e.position.set(s*.66,.62,-.04);e.rotation.z=-s*.36;h.add(e);}}}
   else{H=new Puff(.90,.80,.76,.06,2.15);add(h,mesh(H.geo(0),soft(skin)));const hood=new Puff(1.22,1.10,.74,.03,2.4);const q=mesh(hood.geo(.16),cm,[0,.05,-.22]);h.add(q);
    // 着ぐるみのふち（アイシング）
    const pts=[];for(let i=0;i<48;i++){const a=i/40*PI*2;pts.push(new THREE.Vector3(cos(a)*.84,sin(a)*.77,hood.z(cos(a)*.84,sin(a)*.77-.05)-.20))}add(h,mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts,true),90,.075,14,true),cream('#fff6e6')));
    [[-1.03,.36],[-.74,.86],[.78,.82],[1.05,.26],[-1.03,-.36],[1.0,-.46]].forEach(([x,y],i)=>add(h,mesh(sph,choco,[x,y,hood.z(x,y-.05)-.225],[.095,.088,.065])));
    P=1.6;F={fy:-.06,ex:.34,ey:-.02,er:.175,cx:.56,cy:-.27,my:-.30,mw:.10,style:'C',ink:'#4a2a1c'}}
   add(b,mesh(sph,choco,[-.16,-.02,.45],.06),mesh(sph,choco,[.2,-.22,.42],.052))}
  this.F={...F,brow:o.brow,bw:o.bw};this.P=P;const A=T==='A';
  if(A)[[-.74,.42],[.80,.30],[-.88,-.42],[.55,.62],[.72,-.58]].forEach(([x,y],i)=>add(h,mesh(sph,choco,[x,y,H.z(x,y)-.005],[.085+.02*rnd(i),.078,.055])));
  this.c=cv(768,768);this.cg=this.c.getContext('2d');this.t=new THREE.CanvasTexture(this.c);this.t.colorSpace=THREE.SRGBColorSpace;this.t.anisotropy=8;
  const mz=T==='B'?(x,y)=>{const u=1-(x/.33)**2-((y+.27)/.235)**2;return u>0?.66+.2*sqrt(u):0}:()=>0,fg=H.face(P,F.fy);{const q=fg.attributes.position;for(let i=0;i<q.count;i++)q.setZ(i,max(q.getZ(i),mz(q.getX(i),q.getY(i))+.012));fg.computeVertexNormals()}
  const fm=new THREE.Mesh(fg,new THREE.MeshStandardMaterial({map:this.t,transparent:true,roughness:.4,polygonOffset:true,polygonOffsetFactor:-3}));fm.receiveShadow=true;h.add(fm);
  const top=A?.86:T==='B'?.78:1.12,wd=A?1:T==='B'?.86:1;
  // 髪・小物
  if(o.role==='hero'){const m=cream('#fffdf8');if(T==='C'){B(h,[[-.34,.60,.52,.17,.8],[-.10,.68,.56,.19,.8],[.16,.68,.56,.19,.8],[.38,.58,.52,.16,.8],[0,1.33,-.14,.33,.92]],m)}else {B(h,[[-.42,top-.07,.12,.22],[-.16,top+.02,.2,.26],[.14,top+.03,.2,.26],[.41,top-.06,.12,.22],[-.27,top+.0,-.14,.24],[.27,top+.0,-.14,.24],[0,top+.36,.02,.30,.92]],m)};this.glasses(H,F,'#f2b632',0);this.scarf(T,'#ff6b62')}
  if(o.role==='gma'){const m=cream('#cdb3f2'),L=[];if(T==='C'){for(let i=0;i<9;i++){const a=PI*(.04+.92*i/8);L.push([cos(a)*.76,sin(a)*.66+.12,.50-.02*abs(cos(a)),.2])}B(h,L,m)}else{const n=T==='B'?5:9,s0=T==='B'?.30:.05;for(let i=0;i<n;i++){const a=PI*(s0+(1-2*s0)*i/(n-1));L.push([cos(a)*(A?1.04:.62),sin(a)*(A?.90:.80)+(A?.06:.08),.05+.1*(i%2),A?.27:.23])}for(let i=0;i<(A?6:3);i++){const a=PI*(.24+.52*i/(A?5:2));L.push([cos(a)*(A?.72:.34),sin(a)*(A?.80:.80)+.12,.34,A?.24:.2])}B(h,L,m)}this.glasses(H,F,'#a05fd0',1);this.pearl(T,H)}
  if(o.role==='old'){const m=cream('#fffdf8'),my=F.my-(T==='B'?.20:.15),bz=T==='B'?.62:.0,bw=A?.62:.46,L=[];for(const [u,dy,k] of [[-1,.10,.8],[-.62,-.02,1],[-.2,-.07,1.12],[.24,-.07,1.1],[.64,-.02,1],[1,.10,.8],[-.42,-.22,.95],[0,-.29,1.1],[.42,-.22,.95]]){const x=u*bw,y=my-.10+dy;L.push([x,y,max(H.z(x,max(y,-H.b*.9))-.03,bz*.8),.185*k*(A?1.12:1),.9])}B(h,L,m);
   if(T==='C')B(h,[[-.72,.18,.44,.15],[-.76,-.02,.42,.13],[.72,.18,.44,.15],[.76,-.02,.42,.13]],m);else if(A)B(h,[[-.18,.95,0,.15],[0,1.02,.02,.18],[.18,.95,0,.15]],m);
   const bm=cream('#4fb3b8'),q=new THREE.Group();for(const s of [-1,1]){const w=mesh(sph,bm,[s*.17,0,0],[.17,.125,.07]);w.rotation.z=s*.35;q.add(w)}q.add(mesh(sph,bm,[0,0,.04],.07));if(A)q.position.set(0,-.80,.52);else{q.position.set(0,.22,.52)}(A?h:b).add(q)}
  // 短い手足
  const cap=new THREE.CapsuleGeometry(A?.15:.145,A?.24:.24,8,20);cap.translate(0,-(A?.17:.17),0);this.arm=[-1,1].map(s=>{const a=new THREE.Group();a.add(mesh(cap,lm));a.position.set(s*this.sh[0],this.sh[1],this.sh[2]);b.add(a);return a});
  this.leg=[-1,1].map(s=>{const l=mesh(sph,o.shoe?cream(o.shoe):lm,[0,0,0],[.2,.15,.25]);g.add(l);return l})}
 glasses(H,F,c,cat){const m=M(c,.25,.35),r=F.er*(F.style==='C'?1.42:1.75),z=H.z(F.ex,F.ey)+.05;for(const s of [-1,1]){const t=mesh(new THREE.TorusGeometry(r,.021,12,44),m,[s*F.ex,F.ey,z]);t.rotation.y=s*.28;this.h.add(t);if(cat){const w=mesh(sph,m,[s*(F.ex+r*.92),F.ey+r*.72,z-.05],[.075,.04,.03]);w.rotation.z=s*.7;this.h.add(w)}}const l=2*(F.ex-r),q=mesh(cyl,m,[0,F.ey+.03,z+.05],[.018,l+.03,.018]);q.rotation.z=PI/2;this.h.add(q)}
 scarf(T,c){const m=soft(c),A=T==='A',p=A?this.h:this.b,rx=A?1.02:.52,rz=A?.76:.44,y=A?-.60:.40,R=A?.13:.14,pt=[];for(let i=0;i<28;i++){const a=i/28*PI*2;pt.push(new THREE.Vector3(cos(a)*rx,y-.05*sin(a),sin(a)*rz))}p.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pt,true),80,R,14,true),m));const x=A?.46:.24,z=rz*(A?.92:.95)+.06;p.add(mesh(sph,m,[x,y-.05,z+.03],[.16,.14,.12]));[[.10,-.24,.35],[-.09,-.25,-.2]].forEach(([dx,dy,r])=>{const t=mesh(new THREE.CapsuleGeometry(.085,.2,6,14),m,[x+dx,y+dy,z+.03],[1,1,.6]);t.rotation.z=r;p.add(t)})}
 pearl(T,H){const m=new THREE.MeshPhysicalMaterial({color:'#fff8f2',roughness:.2,clearcoat:1}),A=T==='A',p=A?this.h:this.b,n=A?13:9;for(let i=0;i<n;i++){const u=i/(n-1)*2-1,x=u*(A?.74:.40),y=A?-.66+.16*u*u:.18+.12*u*u;p.add(mesh(sph,m,[x,y,A?H.z(x,y)+.04:.43-.12*u*u],A?.066:.058))}}
 // p: x,y,z,ry,rot,sq,al,ar(うでの上げ具合 0–1),hop(足),f(顔),hr(頭のかしげ)
 pose(p){const {x=0,y=0,z=0,ry=0,rot=0,sq=0,al=.2,ar=.2,hr=0,s=1,wb=0}=p;this.g.position.set(x,y,z);this.g.rotation.y=ry;this.g.scale.setScalar(s);this.b.position.y=this.by-sq*this.by*.42;this.b.rotation.z=rot;this.b.scale.set(1+sq*.36,1-sq*.5,1+sq*.3);this.h.rotation.z=hr;
  this.arm[0].rotation.set(-.35-.4*al,0,-lerp(.35,2.75,al));this.arm[1].rotation.set(-.35-.4*ar,0,lerp(.35,2.75,ar));this.leg.forEach((l,i)=>{const s=i?1:-1;l.position.set(s*this.ft,.14-min(y,.4)*.16,.12);l.rotation.set(min(y,.6)*.9,s*.25,0)});
  this.ears?.forEach(([e,s])=>{e.rotation.z=-s*.17+wb*.5*s;e.rotation.x=-wb});const k=JSON.stringify(p.f);if(k!==this.k){this.k=k;face(this.cg,this.P,this.F,p.f);this.t.needsUpdate=true}}}
export const CAST={A:[['old',{c:'#c98b57',shoe:'#8a5a3c'}],['gma',{c:'#dba066',shoe:'#a884e0'}],['hero',{c:'#f3c98c',shoe:'#ff8a7d'}]],B:[['old',{c:'#cf9a68',ear:'cat',shoe:'#a8744a'}],['gma',{c:'#ecc08e',ear:'rabbit',shoe:'#c9a4ee'}],['hero',{c:'#f0c07c',ear:'bear',shoe:'#e39a5c'}]],C:[['old',{c:'#b9794a',shoe:'#8a5a3c',brow:'#f4efe6',bw:.06}],['gma',{c:'#cf9358',shoe:'#a884e0'}],['hero',{c:'#eebf80',shoe:'#ff8a7d'}]]};

export {Puff,soft,cream,tex,choco};
