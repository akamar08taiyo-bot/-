import * as THREE from 'three';
export const T3=THREE;
const {PI,sin,cos,min,max,abs,sqrt,floor,pow}=Math;
export const clamp=(x,a=0,b=1)=>min(b,max(a,x)), lerp=(a,b,t)=>a+(b-a)*t, ss=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)};
export const back=x=>{x=clamp(x);const c=1.9;return 1+(c+1)*pow(x-1,3)+c*pow(x-1,2)}, easeOut=x=>1-pow(1-clamp(x),3);
export const rnd=i=>{const s=sin(i*127.1+311.7)*43758.5453;return s-floor(s)};
const noise=(x,y,z)=>sin(x*7.1+y*3.3)*.5+sin(y*9.7-z*5.1+1.3)*.3+sin((x+y+z)*17.3)*.2;

// ---------- 素材 ----------
function cv(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function cookieTex(){const c=cv(1024,1024),g=c.getContext('2d');g.fillStyle='#f3efe6';g.fillRect(0,0,1024,1024);
 const b=cv(1024,1024),h=b.getContext('2d');h.fillStyle='#8a8a8a';h.fillRect(0,0,1024,1024);
 for(let i=0;i<5200;i++){const x=rnd(i)*1024,y=rnd(i+.37)*1024,r=1+rnd(i+.71)*rnd(i+.11)*13,d=rnd(i+.53);
  g.fillStyle=d<.5?`rgba(150,92,40,${.05+rnd(i+.9)*.16})`:`rgba(255,250,232,${.06+rnd(i+.9)*.25})`;g.beginPath();g.ellipse(x,y,r,r*(.6+rnd(i+.2)*.5),rnd(i)*3,0,7);g.fill();
  const v=d<.5?40:220;h.fillStyle=`rgba(${v},${v},${v},${.12+rnd(i+.4)*.25})`;h.beginPath();h.ellipse(x,y,r*.9,r*.6,rnd(i)*3,0,7);h.fill()}
 h.strokeStyle='rgba(30,30,30,.35)';h.lineWidth=2.4;for(let i=0;i<26;i++){let x=rnd(i+9)*1024,y=rnd(i+9.3)*1024;h.beginPath();h.moveTo(x,y);for(let k=0;k<5;k++){x+=(rnd(i*7+k)-.5)*70;y+=(rnd(i*9+k)-.5)*70;h.lineTo(x,y)}h.stroke()}
 const t=new THREE.CanvasTexture(c),u=new THREE.CanvasTexture(b);t.colorSpace=THREE.SRGBColorSpace;for(const k of [t,u]){k.wrapS=k.wrapT=THREE.RepeatWrapping}return [t,u]}
const [CT,BT]=cookieTex();
const DZ=.31, zAt=r=>{const r0=pow(min(r,1),1/.86);return DZ*pow(sqrt(max(0,1-r0*r0)),.5)};
const bodyGeo=(()=>{const g=new THREE.SphereGeometry(1,96,64),p=g.attributes.position,uv=g.attributes.uv,col=[];
 for(let i=0;i<p.count;i++){let x=p.getX(i),y=p.getZ(i),z=p.getY(i);const r0=sqrt(x*x+y*y)||1e-6,r=pow(r0,.86),k=r/r0,a=Math.atan2(y,x);x*=k;y*=k;
  const rim=1+.018*sin(a*5+1)+.013*sin(a*11+2)+.008*sin(a*23);let Z=DZ*Math.sign(z)*pow(abs(z),.5);
  const n=noise(x*2.2,y*2.2,Z*3)*.014;x*=rim+n;y*=rim+n;Z+=n*Math.sign(Z||1);
  p.setXYZ(i,x,y,Z);uv.setXY(i,.5+x*.5,.5+y*.5);
  const e=ss(.62,1.02,r),m=1-.30*e+noise(x*3,y*3,1)*.05;col.push(m,m*(1-.10*e),m*(1-.22*e))}
 g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
 // 軸を入れ替えたので面の向きを直す
 const ix=g.index;for(let i=0;i<ix.count;i+=3){const a=ix.getX(i),b=ix.getX(i+1);ix.setX(i,b);ix.setX(i+1,a)}
 g.computeVertexNormals();return g})();
const faceGeo=(()=>{const g=new THREE.PlaneGeometry(1.62,1.62,20,20),p=g.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,zAt(min(.985,sqrt(p.getX(i)**2+p.getY(i)**2)))+.026);g.computeVertexNormals();return g})();
const M=(c,r=.6,m=0,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m,...o});
const icing=c=>new THREE.MeshPhysicalMaterial({color:c,roughness:.38,clearcoat:.55,clearcoatRoughness:.25});
const sph=new THREE.SphereGeometry(1,28,20),cyl=new THREE.CylinderGeometry(1,1,1,16,1);
export const mesh=(g,m,p=[0,0,0],s=1,sh=true)=>{const o=new THREE.Mesh(g,m);o.position.set(...p);Array.isArray(s)?o.scale.set(...s):o.scale.setScalar(s);o.castShadow=sh;o.receiveShadow=true;return o};
const choco=new THREE.MeshPhysicalMaterial({color:'#3a1a0c',roughness:.42,clearcoat:.4,clearcoatRoughness:.4});
export const gold=M('#ffc83d',.3,.5,{emissive:'#7a4a00',emissiveIntensity:.35});

// ---------- 顔 ----------
export function drawFace(g,p){const {blink=0,lx=0,ly=0,eye='n',brow=0,browY=0,mouth='smile',m=0,blush=.6,tear=0,sweat=0,lid=0,skin='#c98a45'}=p;
 g.clearRect(0,0,512,512);g.lineCap='round';g.lineJoin='round';const ink='#35190b';
 for(const s of [-1,1]){const cx=256+s*88,cy=222;
  g.fillStyle=`rgba(240,96,70,${blush*.55})`;g.filter='blur(9px)';g.beginPath();g.ellipse(256+s*146,322,42,26,0,0,7);g.fill();g.filter='none';
  g.save();g.translate(cx,cy);g.strokeStyle=ink;
  if(eye==='happy'||(blink>.8&&eye!=='dizzy')){g.lineWidth=15;g.beginPath();if(eye==='happy')g.arc(0,20,46,PI*1.12,PI*1.88);else g.arc(0,-22,46,PI*.16,PI*.84);g.stroke()}
  else if(eye==='dizzy'){g.fillStyle='#fffdf5';g.beginPath();g.ellipse(0,0,58,62,0,0,7);g.fill();g.lineWidth=6;g.stroke();g.lineWidth=8;g.beginPath();for(let a=0;a<15;a+=.2){const r=3+a*3.1,q=a*s+m*9*s;g.lineTo(cos(q)*r,sin(q)*r)}g.stroke()}
  else{const w=eye==='wide',rx=w?62:56,ry=(w?74:66)*(1-blink*.92);g.save();g.beginPath();g.ellipse(0,0,rx,ry,0,0,7);g.fillStyle='#fffdf5';g.fill();g.clip();
   const pr=w?27:43,px=lx*20,py=ly*22,gr=g.createRadialGradient(px,py+10,4,px,py,pr);gr.addColorStop(0,'#8a4a20');gr.addColorStop(.6,'#3b1a0a');gr.addColorStop(1,'#1c0b04');g.fillStyle=gr;g.beginPath();g.arc(px,py,pr,0,7);g.fill();
   g.fillStyle='#fff';g.beginPath();g.arc(px-pr*.36,py-pr*.4,pr*.34,0,7);g.fill();g.beginPath();g.arc(px+pr*.38,py+pr*.36,pr*.15,0,7);g.fill();
   if(lid){g.fillStyle=skin;g.beginPath();const yi=-70+lid*(brow>0?62:26),yo=-70+lid*(brow>0?18:58);g.moveTo(-s*80,-90);g.lineTo(-s*80,yi);g.lineTo(s*80,yo);g.lineTo(s*80,-90);g.fill();g.lineWidth=9;g.beginPath();g.moveTo(-s*80,yi);g.lineTo(s*80,yo);g.stroke()}
   g.restore();g.lineWidth=7;g.beginPath();g.ellipse(0,0,rx,ry,0,0,7);g.stroke()}
  g.lineWidth=16;g.strokeStyle='#4a2412';g.beginPath();g.moveTo(-s*40,-94-browY+brow*24);g.quadraticCurveTo(0,-108-browY+brow*4,s*46,-92-browY-brow*16);g.stroke();
  if(tear){g.fillStyle='rgba(120,200,255,.95)';const y=58+tear*90;g.beginPath();g.moveTo(s*30,y-26);g.quadraticCurveTo(s*30+20,y+4,s*30,y+16);g.quadraticCurveTo(s*30-20,y+4,s*30,y-26);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(s*30-5,y+3,4,0,7);g.fill()}
  g.restore()}
 g.save();g.translate(256,340);g.strokeStyle=ink;g.lineWidth=11;
 const hole=(w,h,flat)=>{g.beginPath();if(flat){g.moveTo(-w,-h*.35);g.quadraticCurveTo(0,-h*.12,w,-h*.35);g.quadraticCurveTo(w*.9,h,0,h);g.quadraticCurveTo(-w*.9,h,-w,-h*.35)}else g.ellipse(0,h*.2,w,h,0,0,7);g.fillStyle='#5a1410';g.fill();g.save();g.clip();g.fillStyle='#ef6a5e';g.beginPath();g.ellipse(0,h*(flat?.95:1.05),w*.72,h*.55,0,0,7);g.fill();if(flat&&h>24){g.fillStyle='#fffaf0';g.fillRect(-w*.72,-h*.42,w*1.44,h*.3)}g.restore();g.lineWidth=8;g.stroke()};
 if(mouth==='smile'){g.beginPath();g.arc(0,-26,48,PI*.18,PI*.82);g.stroke()}
 else if(mouth==='grin')hole(66,56,true);
 else if(mouth==='o')hole(22+m*8,28+m*12,false);
 else if(mouth==='frown'){g.beginPath();g.arc(0,46,46,PI*1.2,PI*1.8);g.stroke()}
 else if(mouth==='wavy'){g.beginPath();for(let x=-56;x<=56;x+=4)g.lineTo(x,sin(x*.17+m*8)*9);g.stroke()}
 else if(mouth==='shout')m<.08?(g.beginPath(),g.arc(0,44,46,PI*1.2,PI*1.8),g.stroke()):hole(40+m*30,12+m*50,false);
 else if(mouth==='flat'){g.beginPath();g.moveTo(-30,0);g.lineTo(30,0);g.stroke()}
 g.restore();
 if(sweat){g.fillStyle='rgba(130,205,255,.95)';for(const [x,y,k] of [[430,120,1],[80,150,.8],[452,210,.7]]){const Y=y+sweat*26;g.beginPath();g.moveTo(x,Y-24*k);g.quadraticCurveTo(x+18*k,Y+6*k,x,Y+16*k);g.quadraticCurveTo(x-18*k,Y+6*k,x,Y-24*k);g.fill()}}
}

// ---------- クッキーの人 ----------
export const BAKE=[[0,'#f4e3bb'],[.25,'#edc27c'],[.5,'#dc9f50'],[.72,'#c47f38'],[.88,'#9c5c28'],[1,'#7a431d']];
export function bakeColor(b){for(let i=1;i<BAKE.length;i++)if(b<=BAKE[i][0]){const [a,c]=BAKE[i-1],[d,e]=BAKE[i];return new THREE.Color(c).lerp(new THREE.Color(e),(b-a)/(d-a))}return new THREE.Color(BAKE.at(-1)[1])}
const BH=1.46; // 体の中心の高さ
export class Cookie{
 constructor(o={}){this.o=o;this.g=new THREE.Group();this.b=new THREE.Group();this.g.add(this.b);
  this.mat=new THREE.MeshStandardMaterial({map:CT,bumpMap:BT,bumpScale:5,roughness:.86,vertexColors:true});this.setBake(o.bake??.6);
  this.b.add(mesh(bodyGeo,this.mat));
  (o.chips??[[-.72,.42],[.76,.34],[-.66,-.52],[.62,-.6],[.1,-.86],[-.3,.8]]).forEach(([x,y],i)=>{const r=min(.93,sqrt(x*x+y*y));const c=mesh(sph,choco,[x,y,zAt(r)+.005],[.085+.03*rnd(i),.075+.02*rnd(i+3),.06]);c.rotation.z=rnd(i+5)*3;this.b.add(c)});
  this.fc=cv(512,512);this.fg=this.fc.getContext('2d');this.ft=new THREE.CanvasTexture(this.fc);this.ft.colorSpace=THREE.SRGBColorSpace;this.ft.anisotropy=4;
  this.fm=new THREE.Mesh(faceGeo,new THREE.MeshStandardMaterial({map:this.ft,transparent:true,roughness:.32,polygonOffset:true,polygonOffsetFactor:-2}));this.fm.receiveShadow=true;this.b.add(this.fm);
  this.limbM=M('#8a5226',.7);this.limbs=[];for(let i=0;i<4;i++){const L={a:mesh(cyl,this.limbM),b:mesh(cyl,this.limbM),j:mesh(sph,this.limbM),e:i<2?mesh(sph,M(o.glove??'#fff4e2',.55)):mesh(sph,M(o.shoe??'#b23a2c',.4))};this.g.add(L.a,L.b,L.j,L.e);this.limbs.push(L)}
  this.hair={};this.acc={};this.build(o)}
 setBake(b){this.mat.color=bakeColor(b);this.skin='#'+this.mat.color.clone().multiplyScalar(.93).getHexString()}
 blobs(list,m){const g=new THREE.Group();list.forEach(([x,y,z,r,sy=1])=>g.add(mesh(sph,m,[x,y,z],[r,r*sy,r*.9])));this.b.add(g);return g}
 build(o){
  if(o.hair==='tuft')this.hair.t=this.blobs([[-.34,.92,.02,.2],[-.12,1.04,.04,.24],[.13,1.05,.02,.25],[.36,.92,.04,.2],[0,1.2,0,.17],[.17,1.27,.02,.1]],icing(o.hc??'#fffdf6'));
  if(o.hair==='perm'){const L=[];for(let i=0;i<15;i++){const a=PI*(.06+.88*i/14);L.push([cos(a)*1.02,sin(a)*1.0+.04,.06*sin(i*2.1),.225+.03*sin(i*3)])}for(let i=0;i<9;i++){const a=PI*(.2+.6*i/8);L.push([cos(a)*.86,sin(a)*.86+.3,.14,.21])}this.hair.p=this.blobs(L,icing(o.hc??'#c9a3e6'))}
  if(o.hair==='bun')this.hair.b=this.blobs([[-.5,.8,.02,.24],[-.27,.93,.05,.25],[0,.98,.06,.27],[.27,.93,.05,.25],[.5,.8,.02,.24],[0,1.26,-.02,.27]],icing(o.hc??'#f3a6b4'));
  if(o.hair==='cap'){const g=new THREE.Group(),m=M(o.hc??'#2f6f8f',.7);const d=mesh(new THREE.SphereGeometry(.74,32,16,0,7,0,PI/2),m,[0,.62,0],[1,.72,.62]);const v=mesh(cyl,m,[0,.68,.42],[.5,.05,.34]);v.rotation.x=.18;g.add(d,v);this.b.add(g);this.hair.c=g}
  if(o.hair==='side')this.hair.s=this.blobs([[-.9,.42,0,.17],[-.97,.24,0,.18],[-.98,.04,0,.15],[.9,.42,0,.17],[.97,.24,0,.18],[.98,.04,0,.15]],icing('#f4f1ea'));
  if(o.hair==='short')this.hair.h=this.blobs([[-.55,.78,.02,.23],[-.32,.93,.04,.25],[-.06,1.01,.05,.27],[.22,.98,.04,.26],[.47,.85,.02,.24]],icing(o.hc??'#5b2f1a'));
  if(o.hair==='sprout'){const g=new THREE.Group();const s=mesh(cyl,M('#7a5a2a',.6),[0,1.08,0],[.025,.2,.025]);const a=mesh(sph,icing('#fff1c9'),[-.1,1.22,0],[.13,.07,.05]),b=mesh(sph,icing('#fff1c9'),[.1,1.22,0],[.13,.07,.05]);a.rotation.z=-.5;b.rotation.z=.5;g.add(s,a,b);this.b.add(g);this.hair.sp=g}
  if(o.beard){const L=[];for(let r=0;r<4;r++){const n=[7,6,4,2][r];for(let i=0;i<n;i++){const u=n>1?i/(n-1)*2-1:0;L.push([u*[.62,.5,.34,.13][r],[-.46,-.66,-.85,-1.01][r]-.1*(1-u*u)*(r<2?1:.5),[.27,.31,.29,.24][r],.155+.02*rnd(i+r*7)])}}this.acc.beard=this.blobs(L,icing('#f7f4ee'));this.acc.beard.position.y=-.04}
  if(o.must)this.acc.must=this.blobs([[-.15,-.17,.36,.1,.7],[-.29,-.2,.35,.075,.7],[.15,-.17,.36,.1,.7],[.29,-.2,.35,.075,.7]],icing('#f7f4ee'));
  if(o.glasses){const m=M(o.glasses,.25,.75),g=new THREE.Group();for(const s of [-1,1]){const t=mesh(new THREE.TorusGeometry(.245,.026,12,40),m,[s*.279,.107,.4]);if(o.cat)t.scale.set(1.06,.95,1);g.add(t);if(o.cat){const w=mesh(sph,m,[s*.52,.3,.4],[.1,.045,.03]);w.rotation.z=s*.6;g.add(w)}}const br=mesh(cyl,m,[0,.13,.41],[.022,.1,.022]);br.rotation.z=PI/2;g.add(br);this.b.add(g);this.acc.glasses=g}
  if(o.scarf){const m=M(o.scarf,.9),g=new THREE.Group();const c=new THREE.CatmullRomCurve3(Array.from({length:24},(_,i)=>{const a=i/24*PI*2;return new THREE.Vector3(cos(a)*.80,-.60-.10*sin(a),sin(a)*.33)}),true);g.add(mesh(new THREE.TubeGeometry(c,72,.115,12,true),m));const tl=mesh(new THREE.BoxGeometry(.24,.36,.07),m,[.5,-.86,.37]);tl.rotation.z=.28;const tl2=mesh(new THREE.BoxGeometry(.22,.3,.07),m,[.24,-.88,.38]);tl2.rotation.z=-.2;g.add(tl,tl2,mesh(sph,m,[.38,-.68,.4],[.16,.14,.11]));this.b.add(g);this.acc.scarf=g}
  if(o.pearl){const g=new THREE.Group(),m=new THREE.MeshPhysicalMaterial({color:'#fff6ee',roughness:.2,clearcoat:1});for(let i=0;i<15;i++){const a=PI*(1.13+.74*i/14);const x=cos(a)*.72,y=sin(a)*.42-.38;g.add(mesh(sph,m,[x,y,zAt(min(.95,sqrt(x*x+y*y)))+.05],.062))}this.b.add(g)}
  if(o.bow&&!o.beard){const m=M(o.bow,.6),g=new THREE.Group();for(const s of [-1,1]){const w=mesh(sph,m,[s*.17,-.72,.37],[.17,.12,.07]);w.rotation.z=s*.3;g.add(w)}g.add(mesh(sph,m,[0,-.72,.4],.075));this.b.add(g)}
  // むぎわら帽とサングラス（旅の場面だけ）
  const st=M('#efcf7d',.85),h=new THREE.Group();h.add(mesh(cyl,st,[0,.8,0],[.95,.05,.62]),mesh(new THREE.SphereGeometry(.56,32,16,0,7,0,PI/2),st,[0,.82,0],[1,.85,.7]),mesh(cyl,M('#d6453a',.7),[0,.88,0],[.575,.12,.405]));h.rotation.z=.08;h.visible=false;this.b.add(h);this.acc.straw=h}
 face(p){const k=JSON.stringify(p)+this.skin;if(k===this.fk)return;this.fk=k;drawFace(this.fg,{skin:this.skin,...p});this.ft.needsUpdate=true}
 // p: x,y,z,rot,ry,sq, hl,hr(体の座標), fl,fr(足もとの座標), f(顔)
 pose(p){const {x=0,y=0,z=0,rot=0,ry=0,rx=0,sq=0,s=1,bx=0,by=0}=p;this.g.visible=true;this.g.position.set(x,y,z);this.g.rotation.set(0,ry,0);this.g.scale.setScalar(s);
  this.b.position.set(bx,BH+by-sq*.55,0);this.b.rotation.set(rx,0,rot);this.b.scale.set(1+sq*.35,1-sq*.5,1+sq*.3);this.b.updateMatrix();
  const v=(a)=>new THREE.Vector3(...a),hl=p.hl??[-1.32,-.5,.25],hr=p.hr??[1.32,-.5,.25],fl=p.fl??[-.36,0,.1],fr=p.fr??[.36,0,.1];
  const sh=[[-.9,-.18,.05],[.9,-.18,.05]].map(a=>v(a).applyMatrix4(this.b.matrix)),hp=[[-.36,-.86,.03],[.36,-.86,.03]].map(a=>v(a).applyMatrix4(this.b.matrix));
  const ends=[v(hl).applyMatrix4(this.b.matrix),v(hr).applyMatrix4(this.b.matrix),v([fl[0],fl[1]+.1,fl[2]]),v([fr[0],fr[1]+.1,fr[2]])];
  const AL=p.arm??.92;[[sh[0],ends[0],-1,AL],[sh[1],ends[1],1,AL],[hp[0],ends[2],-1,.62],[hp[1],ends[3],1,.62]].forEach(([a,b,s,len],i)=>{const L=this.limbs[i],d=b.clone().sub(a),D=d.length(),half=len/2;if(D>len*1.35){d.multiplyScalar(len*1.35/D);b=a.clone().add(d)}
   const bend=sqrt(max(0,half*half-min(D,len)*min(D,len)/4)),mid=a.clone().add(b).multiplyScalar(.5),n=i<2?v([s*.75,-.55,.1]):v([s*.25,0,.95]);n.normalize();mid.addScaledVector(n,bend);
   const th=i<2?.066:.078;this.bar(L.a,a,mid,th);this.bar(L.b,mid,b,th);L.j.position.copy(mid);L.j.scale.setScalar(th*1.02);L.e.position.copy(b);
   if(i<2)L.e.scale.setScalar(.145);else{L.e.scale.set(.17,.115,.26);L.e.position.z+=.09;L.e.rotation.set(p.toe??0,s*.25,0)}});
  if(p.f)this.face(p.f)}
 bar(m,a,b,r){const d=b.clone().sub(a),l=d.length()||1e-4;m.position.copy(a).add(b).multiplyScalar(.5);m.scale.set(r,l,r);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.divideScalar(l))}
 hide(){this.g.visible=false}
}

// ---------- ベルトコンベア（右の端が x=0） ----------
export class Belt{constructor(L=60){this.L=L;const g=this.g=new THREE.Group(),r=this.r=.46,rub=M('#33302f',.82),teal=M('#2c8a86',.42,.1),cream=M('#fbf1da',.5);
  const top=mesh(new THREE.BoxGeometry(L,.1,2.5),rub,[-L/2,-.05,0]);const end=mesh(new THREE.CylinderGeometry(r,r,2.5,48),rub,[0,-r,0]);end.rotation.x=PI/2;g.add(top,end);
  g.add(mesh(new THREE.BoxGeometry(L,.62,2.72),teal,[-L/2-.32,-.52,0]),mesh(new THREE.BoxGeometry(L,.07,2.8),gold,[-L/2-.32,-.2,0]),mesh(new THREE.BoxGeometry(L,.1,2.8),cream,[-L/2-.32,-.86,0]));
  for(const z of [1.3,-1.3]){const w=mesh(new THREE.CylinderGeometry(.5,.5,.1,48),teal,[0,-r,z]);w.rotation.x=PI/2;const q=mesh(new THREE.CylinderGeometry(.2,.2,.16,32),gold,[0,-r,z]);q.rotation.x=PI/2;g.add(w,q)}
  for(let x=-1.6;x>-L;x-=1.6){const b=mesh(new THREE.CylinderGeometry(.1,.1,.06,20),gold,[x,-.54,1.38]);b.rotation.x=PI/2;g.add(b)}
  for(let x=-3.2;x>-L;x-=6.4)g.add(mesh(new THREE.BoxGeometry(.4,9,1.8),M('#1f6663',.5),[x,-5.3,0]));
  this.sp=.5;this.n=floor((L+PI*r)/this.sp);this.ribs=new THREE.InstancedMesh(new THREE.BoxGeometry(.1,.055,2.42),M('#57504c',.7),this.n);this.ribs.receiveShadow=true;g.add(this.ribs);this.d=new THREE.Object3D()}
 update(off){const {L,r,sp,n,d}=this,tot=n*sp;for(let i=0;i<n;i++){let s=((i*sp+off)%tot+tot)%tot-L;if(s<0){d.position.set(s,.012,0);d.rotation.set(0,0,0)}else{const a=s/r;d.position.set(sin(a)*(r+.012),-r+cos(a)*(r+.012),0);d.rotation.set(0,0,-a)}d.updateMatrix();this.ribs.setMatrixAt(i,d.matrix)}this.ribs.instanceMatrix.needsUpdate=true}}

// ---------- パン屋の背景（ぼかした絵） ----------
export function bakery(){const c=cv(4096,2048),g=c.getContext('2d');let q=g.createLinearGradient(0,0,0,2048);q.addColorStop(0,'#f7dfae');q.addColorStop(.55,'#f3cd8e');q.addColorStop(1,'#c98a4a');g.fillStyle=q;g.fillRect(0,0,4096,2048);
 g.strokeStyle='rgba(190,130,70,.30)';g.lineWidth=5;for(let y=0;y<1240;y+=92){g.beginPath();g.moveTo(0,y);g.lineTo(4096,y);g.stroke();for(let x=(y/92%2)*92;x<4096;x+=184){g.beginPath();g.moveTo(x,y);g.lineTo(x,y+92);g.stroke()}}
 g.fillStyle='#9a5a2c';g.fillRect(0,1240,4096,810);g.fillStyle='#b8733b';g.fillRect(0,1240,4096,46);for(let x=0;x<4096;x+=420){g.fillStyle='#87491f';g.fillRect(x+30,1330,360,560);g.fillStyle='#a5632f';g.fillRect(x+60,1360,300,500)}
 const loaf=(x,y,w,h,k)=>{const G=g.createLinearGradient(0,y-h,0,y);G.addColorStop(0,['#d98a3c','#e6a552','#b5682a'][k%3]);G.addColorStop(1,'#8a4a1c');g.fillStyle=G;g.beginPath();g.ellipse(x,y-h/2,w/2,h/2,0,0,7);g.fill();g.strokeStyle='rgba(255,225,170,.7)';g.lineWidth=9;for(let i=-1;i<2;i++){g.beginPath();g.moveTo(x+i*w*.2-16,y-h*.75);g.lineTo(x+i*w*.2+16,y-h*.35);g.stroke()}};
 for(const y of [430,780,1110]){for(let x=-824;x<4400;x+=1024){g.fillStyle='#8c5128';g.fillRect(x-130,y,760,34);g.fillStyle='rgba(80,40,10,.25)';g.fillRect(x-130,y+34,760,20);for(let k=0;k<4;k++)loaf(x-20+k*175,y+2,150+30*rnd((x+4096)%4096+k+y),88+40*rnd(k+y),floor(rnd((x+4096)%4096+y+k*3)*3))}}
 for(let x=-154;x<4400;x+=1024){const G=g.createRadialGradient(x+170,880,20,x+170,880,330);G.addColorStop(0,'#fff0b0');G.addColorStop(.35,'#ffb347');G.addColorStop(1,'rgba(255,140,40,0)');g.fillStyle='#7a5a4a';g.beginPath();g.roundRect(x,640,340,520,150);g.fill();g.fillStyle='#ff9a35';g.beginPath();g.roundRect(x+50,730,240,300,110);g.fill();g.fillStyle=G;g.fillRect(x-200,540,740,680)}
 for(let x=-584;x<4700;x+=1024){const G=g.createRadialGradient(x,210,8,x,210,260);G.addColorStop(0,'rgba(255,250,220,1)');G.addColorStop(.2,'rgba(255,232,160,.8)');G.addColorStop(1,'rgba(255,220,140,0)');g.fillStyle='#5a4035';g.fillRect(x-4,0,8,150);g.beginPath();g.moveTo(x-70,200);g.lineTo(x+70,200);g.lineTo(x+22,140);g.lineTo(x-22,140);g.fill();g.fillStyle=G;g.fillRect(x-270,-60,540,540)}
 const d=cv(2048,1024),h=d.getContext('2d');h.filter='blur(5px)';for(const o of [-2048,2048,0])h.drawImage(c,o,-8,2048,1040);const t=new THREE.CanvasTexture(d);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=THREE.RepeatWrapping;t.repeat.set(3,1);
 const m=new THREE.MeshBasicMaterial({map:t});const o=new THREE.Mesh(new THREE.PlaneGeometry(132,22),m);o.position.set(-26,2.4,-11);return o}

// ---------- 本 ----------
export class Book{constructor(font){const c=cv(900,1280),g=c.getContext('2d');g.fillStyle='#fff8e8';g.fillRect(0,0,900,1280);g.fillStyle='#d9382e';g.fillRect(0,0,900,70);g.fillRect(0,1010,900,270);g.textAlign='center';g.fillStyle='#231208';
  g.font=`900 118px ${font}`;g.fillText('80代になると',450,235);g.fillText('たいてい',450,390);g.font=`900 178px ${font}`;g.fillText('ボケるか',450,600);g.fillStyle='#d9382e';g.font=`900 250px ${font}`;g.fillText('死ぬ。',470,870);
  g.fillStyle='#fff8e8';g.font=`900 56px ${font}`;g.fillText('70代は神様から',450,1100);g.fillText('与えられた特別な時間',450,1175);g.font=`700 40px ${font}`;g.fillText('林 真理子 著',450,1245);g.fillStyle='#8a6a4a';g.font=`700 36px ${font}`;g.fillText('幻冬舎新書',450,975);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;const w=2.25,h=3.2,d=.42,cov=M('#fff8e8',.5),pg=M('#fdf6e3',.9),G=this.g=new THREE.Group();
  this.in=new THREE.Group();G.add(this.in);this.in.add(mesh(new THREE.BoxGeometry(w-.08,h-.1,d-.1),pg,[0,h/2,0]),mesh(new THREE.BoxGeometry(w,h,.05),M('#d9382e',.5),[0,h/2,-d/2+.02]),mesh(new THREE.BoxGeometry(.05,h,d),M('#d9382e',.5),[-w/2,h/2,0]));
  this.hinge=new THREE.Group();this.hinge.position.set(-w/2,h/2,d/2);const fr=mesh(new THREE.BoxGeometry(w,h,.05),[cov,cov,cov,cov,M('#ffffff',.45,0,{map:t}),M('#fff3d2',.7)],[w/2,0,0]);this.hinge.add(fr);this.in.add(this.hinge);
  this.glow=new THREE.Mesh(new THREE.PlaneGeometry(w-.1,h-.12),new THREE.MeshBasicMaterial({color:new THREE.Color(3,2.5,1.5),transparent:true,opacity:0}));this.glow.position.set(0,h/2,d/2-.02);this.in.add(this.glow);this.h=h}}
export function envelope(){const c=cv(512,340),g=c.getContext('2d');g.fillStyle='#fffaf0';g.fillRect(0,0,512,340);g.strokeStyle='#c9b79a';g.lineWidth=8;g.strokeRect(4,4,504,332);g.beginPath();g.moveTo(0,0);g.lineTo(256,190);g.lineTo(512,0);g.stroke();
  g.strokeStyle='#d8261c';g.lineWidth=24;g.lineCap='round';for(let k=0;k<4;k++){g.save();g.translate(256,175);g.rotate(k*PI/2);g.beginPath();g.moveTo(16,60);g.quadraticCurveTo(20,20,62,14);g.stroke();g.restore()}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const e=M('#fff4e0',.8);return ()=>mesh(new THREE.BoxGeometry(1.15,.76,.05),[e,e,e,e,M('#fff',.7,0,{map:t}),e])}
export function palm(){const g=new THREE.Group();for(let i=0;i<7;i++)g.add(mesh(cyl,M('#a8743c',.8),[sin(i*.28)*.55-.1,.35+i*.62,0],[.2-.012*i,.66,.2-.012*i]));for(let i=0;i<7;i++){const a=i/7*PI*2,l=new THREE.Group();{const m=M(i%2?'#3f9e4d':'#57b85f',.6);for(let k=0;k<10;k++)l.add(mesh(sph,m,[.12+k*.16,.12+.05*k-.0135*k*k,0],[.17,.055,.27*sin((k+1.2)/11*PI)+.03]))};l.rotation.y=a;l.position.set(.43,4.5,0);g.add(l)}for(let i=0;i<3;i++)g.add(mesh(sph,choco,[.43+.2*cos(i*2.1),4.3,.2*sin(i*2.1)],.15));return g}
export function fuji(){const g=new THREE.Group(),m=M('#5b86b8',.9),w=M('#fbfdff',.8);const pts=[];for(let i=0;i<=20;i++){const k=i/20;pts.push(new THREE.Vector2(3.6*pow(1-k,1.6)+.42,k*3.6))}g.add(mesh(new THREE.LatheGeometry(pts,64),m));const p2=[];for(let i=0;i<=10;i++){const k=.62+.38*i/10;p2.push(new THREE.Vector2(3.6*pow(1-k,1.6)+.46,k*3.6+.01))}p2.push(new THREE.Vector2(0,3.62));const s=mesh(new THREE.LatheGeometry(p2,64),w);g.add(s);return g}
export function suitcase(){const g=new THREE.Group();g.add(mesh(new THREE.BoxGeometry(1.0,1.2,.5),M('#e2873a',.45),[0,.72,0]),mesh(new THREE.BoxGeometry(1.03,.1,.53),M('#fff1d6',.6),[0,.95,0]),mesh(new THREE.BoxGeometry(1.03,.1,.53),M('#fff1d6',.6),[0,.5,0]),mesh(new THREE.TorusGeometry(.2,.04,10,24,PI),M('#5a3a22',.5),[0,1.32,0]));for(const x of [-.35,.35])g.add(mesh(sph,M('#33302f',.6),[x,.09,.1],.1));return g}
export function lamp(){const g=new THREE.Group();g.add(mesh(cyl,M('#4a3a34',.5),[0,2.2,0],[.03,3.2,.03],false),mesh(new THREE.ConeGeometry(.72,.62,40,1,true),M('#d2493c',.4,.1,{side:THREE.DoubleSide}),[0,.4,0],1,false),new THREE.Mesh(new THREE.SphereGeometry(.24,24,16),new THREE.MeshBasicMaterial({color:new THREE.Color(4,2.2,.9)})));g.children[2].position.y=.18;
  const k=new THREE.Mesh(new THREE.ConeGeometry(1.35,3.2,40,1,true),new THREE.MeshBasicMaterial({color:'#ffb45a',transparent:true,opacity:.085,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));k.position.y=-1.4;g.add(k);return g}
export function coin(){const g=new THREE.Group();const a=mesh(new THREE.CylinderGeometry(.42,.42,.1,40),gold);a.rotation.x=PI/2;const r=mesh(new THREE.TorusGeometry(.34,.035,10,40),gold,[0,0,.05]);g.add(a,r);const b=mesh(new THREE.BoxGeometry(.07,.36,.05),gold,[0,-.02,.06]);g.add(b,mesh(new THREE.BoxGeometry(.3,.05,.05),gold,[0,.0,.06]),mesh(new THREE.BoxGeometry(.3,.05,.05),gold,[0,-.1,.06]));for(const s of [-1,1]){const l=mesh(new THREE.BoxGeometry(.06,.22,.05),gold,[s*.08,.15,.06]);l.rotation.z=-s*.6;g.add(l)}return g}
export function heart(){const s=new THREE.Shape();s.moveTo(0,-.42);s.bezierCurveTo(-.65,0,-.5,.5,-.2,.45);s.bezierCurveTo(-.05,.43,0,.3,0,.24);s.bezierCurveTo(0,.3,.05,.43,.2,.45);s.bezierCurveTo(.5,.5,.65,0,0,-.42);const g=new THREE.ExtrudeGeometry(s,{depth:.12,bevelSize:.05,bevelThickness:.05,bevelSegments:4});return ()=>mesh(g,new THREE.MeshPhysicalMaterial({color:'#f0455a',roughness:.3,clearcoat:.8}))}
export {sph,cyl,M,icing,zAt};
