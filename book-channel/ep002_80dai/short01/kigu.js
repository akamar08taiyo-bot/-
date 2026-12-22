// クッキーのきぐるみの人（本番用）。world.js の Cookie と同じ呼び方で使える
import {T3 as THREE,rnd,mesh,sph,cyl,M,clamp,ss,lerp} from './world.js';import {Puff,soft,cream,tex,choco} from './cute.js';
const {PI,sin,cos,min,max,abs,sqrt}=Math,V=(...a)=>new THREE.Vector3(...a);
const BAKE=[[0,'#f3d7a4'],[.25,'#ecbb74'],[.5,'#e0a156'],[.72,'#cb8443'],[.88,'#b06a33'],[1,'#8d4f26']],SKIN='#ffc6a4';
export function kiguColor(b){for(let i=1;i<BAKE.length;i++)if(b<=BAKE[i][0]){const [a,c]=BAKE[i-1],[d,e]=BAKE[i];return new THREE.Color(c).lerp(new THREE.Color(e),(b-a)/(d-a))}return new THREE.Color(BAKE.at(-1)[1])}
const H=new Puff(.90,.80,.76,.06,2.15),HOOD=new Puff(1.22,1.10,.74,.03,2.4),TOR=new Puff(.60,.52,.46,.16,2.2),P=1.6,FY=-.06,gH=H.geo(0),gHood=HOOD.geo(.16),gT=TOR.geo(.12),gF=H.face(P,FY);
const E={ex:.34,ey:-.02,er:.175,cx:.56,cy:-.27,my:-.30,mw:.10};
const gRim=(()=>{const q=[];for(let i=0;i<48;i++){const a=i/48*PI*2,x=cos(a)*.84,y=sin(a)*.77;q.push(V(x,y,HOOD.z(x,y-.05)-.20))}return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q,true),90,.075,14,true)})();
export function face(g,o,p){const U=768/P,X=x=>384+x*U,Y=y=>384-(y-FY)*U,{blink=0,lx=0,ly=0,eye='n',brow=0,browY=0,mouth='smile',m=0,blush=.6,tear=0,sweat=0,lid=0}=p,ink='#4a2a1c',r=E.er*U;g.clearRect(0,0,768,768);g.lineCap=g.lineJoin='round';
 for(const s of [-1,1]){const cx=X(s*E.ex),cy=Y(E.ey);
  g.save();g.filter=`blur(${.022*U}px)`;g.fillStyle=`rgba(255,112,124,${.42+.36*blush})`;g.beginPath();g.ellipse(X(s*E.cx),Y(E.cy),.155*U,.095*U,0,0,7);g.fill();g.restore();
  g.strokeStyle='rgba(232,84,100,.7)';g.lineWidth=.012*U;for(let i=-1;i<2;i++){g.beginPath();g.moveTo(X(s*E.cx+i*.055+.012),Y(E.cy+.03));g.lineTo(X(s*E.cx+i*.055-.012),Y(E.cy-.03));g.stroke()}
  g.strokeStyle=ink;
  if(eye==='happy'){g.lineWidth=.045*U;g.beginPath();g.arc(cx,cy+r*.55,r*1.05,PI*1.14,PI*1.86);g.stroke()}
  else if(eye==='dizzy'){g.fillStyle='#fff';g.beginPath();g.arc(cx,cy,r*1.08,0,7);g.fill();g.lineWidth=.02*U;g.stroke();g.lineWidth=.026*U;g.beginPath();for(let a=0;a<15;a+=.2){const R=2+a*r*.064,q=a*s+m*9*s;g.lineTo(cx+cos(q)*R,cy+sin(q)*R)}g.stroke()}
  else if(blink>.75){g.lineWidth=.04*U;g.beginPath();g.arc(cx,cy-r*.5,r*1.0,PI*.2,PI*.8);g.stroke()}
  else{const w=eye==='wide',rx=r*(w?1.0:.86),ry=r*(w?1.2:1.12)*(1-.9*blink),k=w?.62:.93,dx=lx*r*(w?.26:.14),dy=ly*r*(w?.26:.14);g.save();g.beginPath();g.ellipse(cx,cy,rx,ry,0,0,7);g.fillStyle='#fff';g.fill();g.clip();
   const G=g.createLinearGradient(0,cy+dy-ry*k,0,cy+dy+ry*k);G.addColorStop(0,'#3a1c10');G.addColorStop(.5,'#6b3418');G.addColorStop(1,'#d98a45');g.fillStyle=G;g.beginPath();g.ellipse(cx+dx,cy+dy,rx*k,ry*k*(w?.95:1.04),0,0,7);g.fill();g.fillStyle='#26110a';g.beginPath();g.ellipse(cx+dx,cy+dy,rx*k*.48,ry*k*.52,0,0,7);g.fill();
   g.fillStyle='#fff';g.beginPath();g.ellipse(cx+dx-rx*k*.34,cy+dy-ry*k*.42,rx*k*.35,ry*k*.31,0,0,7);g.fill();g.beginPath();g.arc(cx+dx+rx*k*.36,cy+dy+ry*k*.42,rx*k*.17,0,7);g.fill();
   if(lid){const yi=cy-ry*1.05+lid*(brow>0?ry*.95:ry*.35),yo=cy-ry*1.05+lid*(brow>0?ry*.22:ry*.85);g.fillStyle=SKIN;g.beginPath();g.moveTo(cx-s*rx*1.2,cy-ry*1.4);g.lineTo(cx-s*rx*1.2,yi);g.lineTo(cx+s*rx*1.2,yo);g.lineTo(cx+s*rx*1.2,cy-ry*1.4);g.fill();g.strokeStyle=ink;g.lineWidth=.036*U;g.beginPath();g.moveTo(cx-s*rx*1.2,yi);g.lineTo(cx+s*rx*1.2,yo);g.stroke()}
   g.restore();g.strokeStyle=ink;if(w){g.lineWidth=.024*U;g.beginPath();g.ellipse(cx,cy,rx,ry,0,0,7);g.stroke()}else if(!lid){g.lineWidth=.042*U;g.beginPath();g.ellipse(cx,cy,rx,ry,0,PI*1.08,PI*1.92);g.stroke();g.lineWidth=.028*U;g.beginPath();g.moveTo(cx+s*rx*.95,cy-ry*.35);g.lineTo(cx+s*rx*1.35,cy-ry*.62);g.stroke()}}
  const by=cy-r*1.78-browY*.0028*U;g.strokeStyle=o.brow??ink;g.lineWidth=(o.bw??.038)*U;g.beginPath();g.moveTo(cx-s*r*.72,by+brow*r*.42);g.quadraticCurveTo(cx,by-r*.26,cx+s*r*.72,by-brow*r*.22+r*.08);g.stroke();
  if(tear){g.fillStyle='rgba(120,200,255,.95)';const x=cx+s*r*.55,y=cy+r*(1.0+1.5*tear),q=r*.42;g.beginPath();g.moveTo(x,y-q*1.3);g.quadraticCurveTo(x+q,y+q*.2,x,y+q*.8);g.quadraticCurveTo(x-q,y+q*.2,x,y-q*1.3);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(x-q*.22,y+q*.1,q*.18,0,7);g.fill()}}
 const mx=X(0),my=Y(E.my),w=E.mw*U;g.strokeStyle=ink;g.lineWidth=.034*U;
 const open=(W,h)=>{const pa=()=>{g.beginPath();g.moveTo(mx-W,my);g.quadraticCurveTo(mx,my+h*.12,mx+W,my);g.bezierCurveTo(mx+W*.95,my+h*1.15,mx-W*.95,my+h*1.15,mx-W,my);g.closePath()};pa();g.fillStyle='#9c3230';g.fill();g.save();g.clip();g.fillStyle='#ff8f8c';g.beginPath();g.ellipse(mx,my+h*.86,W*.66,h*.4,0,0,7);g.fill();g.restore();pa();g.lineWidth=.026*U;g.stroke()};
 if(mouth==='grin')open(w*1.3,w*1.75);else if(mouth==='shout'&&m>.08)open(w*(.8+.6*m),w*(.5+1.6*m));
 else if(mouth==='o'){g.beginPath();g.ellipse(mx,my+w*.35,w*(.42+.22*m),w*(.52+.42*m),0,0,7);g.fillStyle='#9c3230';g.fill();g.lineWidth=.026*U;g.stroke()}
 else if(mouth==='frown'||mouth==='shout'){g.beginPath();g.arc(mx,my+w*.95,w*.85,PI*1.22,PI*1.78);g.stroke()}
 else if(mouth==='wavy'){g.beginPath();for(let x=-1.5;x<=1.5;x+=.08)g.lineTo(mx+x*w,my+w*.2+sin(x*6+m*8)*w*.2);g.stroke()}
 else if(mouth==='flat'){g.beginPath();g.moveTo(mx-w*.7,my+w*.15);g.lineTo(mx+w*.7,my+w*.15);g.stroke()}
 else{for(const s of [-1,1]){g.beginPath();g.arc(mx+s*w*.46,my-w*.1,w*.46,PI*.08,PI*.92);g.stroke()}}
 if(sweat){g.fillStyle='rgba(120,200,255,.95)';for(const [x,y,k] of [[.66,.30,1],[-.68,.22,.8],[.72,.02,.7]]){const q=.075*U*k,cx=X(x),cy=Y(y)+sweat*.05*U;g.beginPath();g.moveTo(cx,cy-q*1.4);g.quadraticCurveTo(cx+q,cy+q*.3,cx,cy+q*.9);g.quadraticCurveTo(cx-q,cy+q*.3,cx,cy-q*1.4);g.fill()}}}
const SC=.84,BY=.70,HY=1.16,PV=1.48,cap=(()=>{const c=new THREE.CapsuleGeometry(.135,.22,8,20);c.translate(0,-.15,0);return c})();
export class Kigu{constructor(o={}){this.o=o;this.g=new THREE.Group();const i=this.i=new THREE.Group();i.scale.setScalar(SC);this.g.add(i);const v=this.piv=new THREE.Group(),b=this.b=new THREE.Group(),h=this.h=new THREE.Group();v.add(b);b.add(h);i.add(v);h.position.y=HY;
  this.cm=soft('#fff',{map:tex,vertexColors:true});this.lm=soft('#fff');this.setBake(o.bake??.6);
  b.add(mesh(gT,this.cm),mesh(sph,choco,[-.16,-.02,.45],.06),mesh(sph,choco,[.2,-.22,.42],.052));h.add(mesh(gHood,this.cm,[0,.05,-.22]),mesh(gH,soft(SKIN,{sheen:.15,emissive:'#ff8a66',emissiveIntensity:.07})),mesh(gRim,cream('#f7e9d2')));
  [[-1.03,.36],[-.74,.86],[.78,.82],[1.05,.26],[-1.03,-.36],[1.0,-.46]].forEach(([x,y])=>h.add(mesh(sph,choco,[x,y,HOOD.z(x,y-.05)-.225],[.095,.088,.065])));
  this.c=document.createElement('canvas');this.c.width=this.c.height=768;this.cg=this.c.getContext('2d');this.t=new THREE.CanvasTexture(this.c);this.t.colorSpace=THREE.SRGBColorSpace;this.t.anisotropy=8;const fm=new THREE.Mesh(gF,new THREE.MeshStandardMaterial({map:this.t,transparent:true,roughness:.4,polygonOffset:true,polygonOffsetFactor:-3}));fm.receiveShadow=true;h.add(fm);
  const mit=cream(o.glove??'#f6e8d4');this.arm=[-1,1].map(()=>{const a=new THREE.Group(),c=mesh(cap,this.lm),e=mesh(sph,mit,[0,-.36,0],.155);a.add(c,e);a.c=c;a.e=e;b.add(a);return a});this.leg=[-1,1].map(()=>{const l=mesh(sph,cream(o.shoe??'#ff8a7d'),[0,0,0],[.2,.15,.25]);i.add(l);return l});
  this.hair={};this.acc={};this.build(o)}
 setBake(b){const c=kiguColor(b);this.cm.color.copy(c);this.lm.color.copy(c).multiplyScalar(.94)}
 bl(p,L,m){const g=new THREE.Group();L.forEach(([x,y,z,r,sy=1])=>g.add(mesh(sph,m,[x,y,z],[r,r*sy,r*.92])));p.add(g);return g}
 build(o){const h=this.h,hc=c=>cream(o.hc??c),bang=m=>this.bl(h,[[-.42,.56,.50,.15,.85],[-.22,.66,.54,.18,.82],[0,.69,.56,.19,.8],[.22,.66,.54,.18,.82],[.42,.56,.50,.15,.85]],m);
  if(o.hair==='tuft'){const m=hc('#f4ede3');this.hair.f=bang(m);this.hair.t=this.bl(h,[[0,1.33,-.14,.32,.92]],m);if(this.hair.sp)this.hair.t=(q=>{q.add(this.hair.f);h.add(q);return q})(this.hair.t)}
  if(o.hair==='bun'){const m=hc('#f7b3c2');bang(m);this.hair.b=this.bl(h,[[0,1.30,-.14,.29,.92]],m)}
  if(o.hair==='short')this.hair.h=this.bl(h,[[-.50,.48,.48,.15,1.1],[-.34,.62,.52,.18],[-.10,.70,.55,.20,.85],[.16,.68,.55,.20,.85],[.38,.58,.51,.17]],hc('#6b3f28'));
  if(o.hair==='perm'){const L=[];for(let i=0;i<9;i++){const a=PI*(.04+.92*i/8);L.push([cos(a)*.76,sin(a)*.66+.12,.50-.02*abs(cos(a)),.2])}this.hair.p=this.bl(h,L,hc('#cdb3f2'))}
  if(o.hair==='side')this.hair.s=this.bl(h,[[-.72,.18,.44,.15],[-.76,-.02,.42,.13],[.72,.18,.44,.15],[.76,-.02,.42,.13]],cream('#f4ede3'));
  if(o.hair==='cap'){const g=new THREE.Group(),m=soft(o.hc??'#4f8fb8');g.add(mesh(new THREE.SphereGeometry(.80,32,16,0,7,0,PI/2),m,[0,.86,-.16],[1,.58,.72]));const v=mesh(cyl,m,[0,.94,.40],[.54,.06,.32]);v.rotation.x=.22;g.add(v,mesh(sph,m,[0,1.33,-.16],.075));h.add(g);this.hair.c=g;this.bl(h,[[-.70,.24,.45,.14],[-.75,.05,.42,.12],[.70,.24,.45,.14],[.75,.05,.42,.12]],cream(o.side??'#f4efe8'))}
  if(o.hair==='sprout'){const g=new THREE.Group(),m=cream('#a8d58a'),a=mesh(sph,m,[-.15,1.42,-.12],[.18,.09,.07]),b=mesh(sph,m,[.15,1.42,-.12],[.18,.09,.07]);a.rotation.z=-.5;b.rotation.z=.5;g.add(mesh(cyl,m,[0,1.25,-.12],[.03,.26,.03]),a,b,this.bl(h,[[-.14,.70,.55,.13],[.06,.72,.56,.14]],cream('#8a5a3c')));h.add(g);this.hair.sp=g}
  const fluff=cream('#f4ede3');
  if(o.beard){const L=[];for(const [u,dy,k] of [[-1,.10,.8],[-.62,-.02,1],[-.2,-.07,1.12],[.24,-.07,1.1],[.64,-.02,1],[1,.10,.8],[-.42,-.22,.95],[0,-.29,1.1],[.42,-.22,.95]]){const x=u*.46,y=E.my-.25+dy;L.push([x,y,H.z(x,max(y,-H.b*.9))-.03,.185*k,.9])}this.acc.beard=this.bl(h,L,fluff)}
  if(o.must)this.acc.must=this.bl(h,[[-.09,E.my+.075,.79,.085,.7],[-.21,E.my+.045,.76,.075,.7],[.09,E.my+.075,.79,.085,.7],[.21,E.my+.045,.76,.075,.7]],fluff);
  if(o.glasses){const m=M(o.glasses,.25,.35),r=E.er*1.42,z=H.z(E.ex,E.ey)+.05,g=new THREE.Group();for(const s of [-1,1]){const t=mesh(new THREE.TorusGeometry(r,.021,12,44),m,[s*E.ex,E.ey,z]);t.rotation.y=s*.28;g.add(t);if(o.cat){const w=mesh(sph,m,[s*(E.ex+r*.92),E.ey+r*.72,z-.05],[.075,.04,.03]);w.rotation.z=s*.7;g.add(w)}}const q=mesh(cyl,m,[0,E.ey+.03,z+.05],[.018,2*(E.ex-r)+.03,.018]);q.rotation.z=PI/2;g.add(q);h.add(g);this.acc.glasses=g}
  if(o.scarf){const m=soft(o.scarf),q=[],b=this.b;for(let i=0;i<28;i++){const a=i/28*PI*2;q.push(V(cos(a)*.52,.40-.05*sin(a),sin(a)*.44))}b.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q,true),80,.14,14,true),m),mesh(sph,m,[.24,.35,.51],[.16,.14,.12]));[[.10,.16,.35],[-.09,.15,-.2]].forEach(([dx,y,r])=>{const t=mesh(new THREE.CapsuleGeometry(.085,.2,6,14),m,[.24+dx,y,.51],[1,1,.6]);t.rotation.z=r;b.add(t)})}
  if(o.pearl){const m=new THREE.MeshPhysicalMaterial({color:'#fff8f2',roughness:.2,clearcoat:1});for(let i=0;i<9;i++){const u=i/4-1;this.b.add(mesh(sph,m,[u*.40,.18+.12*u*u,.43-.12*u*u],.058))}}
  if(o.bow){const m=cream(o.bow),q=new THREE.Group();for(const s of [-1,1]){const w=mesh(sph,m,[s*.17,0,0],[.17,.125,.07]);w.rotation.z=s*.35;q.add(w)}q.add(mesh(sph,m,[0,0,.04],.07));q.position.set(0,.22,.52);this.b.add(q)}
  if(!this.acc.straw){const st=M('#f3d68c',.85),q=new THREE.Group();q.add(mesh(cyl,st,[0,.98,-.14],[1.12,.05,.86]),mesh(new THREE.SphereGeometry(.66,32,16,0,7,0,PI/2),st,[0,1.0,-.14],[1,.78,.8]),mesh(cyl,soft('#ff6b62'),[0,1.07,-.14],[.67,.13,.54]));q.rotation.z=.08;q.visible=false;h.add(q);this.acc.straw=q}}
 pose(p){const {x=0,y=0,z=0,rot=0,ry=0,rx=0,sq=0,s=1,bx=0,by=0}=p;this.g.visible=true;this.g.position.set(x,y,z);this.g.rotation.set(0,ry,0);this.g.scale.setScalar(s);
  this.piv.position.set(bx/SC,PV+by/SC,0);this.piv.rotation.set(rx,0,rot);const q=clamp(sq,-.25,.5);this.b.position.set(0,BY-PV-q*.62,0);this.b.scale.set(1+q*.3,1-q*.45,1+q*.26);this.h.rotation.z=-rot*.12;this.piv.updateMatrix();this.b.updateMatrix();
  // うで：ねらう方向へ。上げる時は、きぐるみの頭の前に手が見えるようにする
  [p.hl??[-1.32,-.5,.25],p.hr??[1.32,-.5,.25]].forEach((e,i)=>{const n=i?1:-1,a=this.arm[i],d=V(e[0]-n*.9,e[1]+.18,e[2]-.05),D=d.length()||1;let L=clamp(D/.8,.85,1.35);a.position.set(n*.50,.13,.10);d.normalize();const up=ss(-.1,.75,d.y);
    if(p.arm){const T=V(e[0]/SC,(1.46+e[1])/SC-PV,e[2]/SC).applyMatrix4(this.b.matrix.clone().invert()).sub(a.position);L=max(.9,T.length()/.40);d.copy(T).normalize()}
    else if(up>0){a.position.set(n*lerp(.50,.60,up),lerp(.13,.16,up),lerp(.10,.34,up));d.set(n*max(.42,abs(d.x))*lerp(1,1.5,up),d.y*lerp(1,.95,up),max(d.z,lerp(d.z,.52,up)));L=lerp(L,1.62,up);d.normalize()}
    a.quaternion.setFromUnitVectors(V(0,-1,0),d);a.c.scale.set(1,L,1);a.e.position.y=-.36*L});
  // 足：立っている時は床に、体が大きく回る時は体といっしょに動く
  const k=ss(.22,.5,abs(rot)+abs(rx));[p.fl??[-.36,0,.1],p.fr??[.36,0,.1]].forEach((f,i)=>{const n=i?1:-1,dx=clamp((f[0]-n*.38)*.5,-.24,.24),dy=f[1]*.42,dz=(f[2]-.1)*.75,l=this.leg[i],A=V(n*.29+dx+bx/SC*.6,.14+dy-(y>.15?.03:0),.12+dz),B=V(n*.27+dx,-.60-.02+dy*.5,.10+dz).applyMatrix4(this.b.matrix).applyMatrix4(this.piv.matrix);l.position.copy(A).lerp(B,k);l.rotation.set((p.toe??0)+dz*.9+rx*k,n*.25,rot*k)});
  if(p.f){const j=JSON.stringify(p.f);if(j!==this.fk){this.fk=j;face(this.cg,this.o,p.f);this.t.needsUpdate=true}}}
 hide(){this.g.visible=false}}
