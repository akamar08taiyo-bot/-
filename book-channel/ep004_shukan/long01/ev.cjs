// 絵の中の「判子」「ぽんと出る」「場面の変わり目」の時刻を拾う → hev.json（効果音をこれに合わせる）
const {chromium}=require('playwright'),fs=require('fs'),serve=require('./serve.cjs');
(async()=>{const sv=await serve(),b=await chromium.launch(),N=4;const run=async(i)=>{const p=await b.newPage();
 await p.route('**/*.js',r=>{const f=__dirname+'/'+new URL(r.request().url()).pathname.slice(1);let s=fs.readFileSync(f,'utf8');
  if(f.endsWith('sui.js')){if(!s.includes(',pk=(t,t0,w=15,z=8)=>'))throw 'pk';s=s.replace(',pk=(t,t0,w=15,z=8)=>',',pk=(t,t0,w=15,z=8)=>(window.EV&&t>=t0&&t-t0<.3&&EV.pk.add(t0.toFixed(2)),0)||')}
  if(f.endsWith('buhin.js')){if(!s.includes('if(t<t0)return;const k=pk(t,t0,17,10);'))throw 'hk';s=s.replace('if(t<t0)return;const k=pk(t,t0,17,10);','if(t<t0)return;window.EV&&EV.hk.add(t0.toFixed(2)+"|"+s);const k=pk(t,t0,17,10);')}
  r.fulfill({body:s,contentType:'text/javascript;charset=utf-8'})});
 await p.goto(`http://127.0.0.1:${sv.port}/honpen.html?s=0.05`);await p.waitForFunction('window.ready');
 return p.evaluate(([i,N])=>{window.EV={pk:new Set,hk:new Set};const a=END*i/N,z=END*(i+1)/N;for(let t=a;t<z;t+=.21)draw(t);return {pk:[...EV.pk],hk:[...EV.hk],cut:CUT.map(x=>x[0]),hab:HABIT.map(h=>K(h)-.05)}},[i,N])};
 const R=await Promise.all([...Array(N).keys()].map(run));const u=k=>[...new Set(R.flatMap(r=>r[k]))];
 fs.writeFileSync('hev.json',JSON.stringify({hk:u('hk').map(s=>[+s.split('|')[0],s.split('|')[1]]).sort((a,b)=>a[0]-b[0]),pk:u('pk').map(Number).sort((a,b)=>a-b),cut:R[0].cut,hab:R[0].hab}));await b.close();sv.close();const j=JSON.parse(fs.readFileSync('hev.json'));console.log('判子',j.hk.length,'ぽん',j.pk.length,'場面',j.cut.length)})();
