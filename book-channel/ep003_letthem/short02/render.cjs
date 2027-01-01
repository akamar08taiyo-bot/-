// node render.cjs stills 0.1,1,2  |  node render.js video  （4並列）
const {chromium}=require('playwright'),fs=require('fs'),{spawn}=require('child_process');const serve=require('./serve.cjs');
const W0=process.env.WARP&&JSON.parse(fs.readFileSync(process.env.WARP)),W=W0&&(W0.frames||W0);   // WARP=x.json：1コマごとの場面の時刻。声の速さに合わせて動きと字幕も一緒に動かす
const D=process.env.OUT||'tmp';   // PAGE=chara.html OUT=tmp/ch のように、別の画面を別の場所へ書き出せる
const FPS=24,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'];
async function open(port,s){const b=await chromium.launch({args});const p=await b.newPage({viewport:{width:200,height:200}});p.on('pageerror',e=>console.log('ERR',e.message.slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log('LOG',m.text().slice(0,400))});await p.goto(`http://127.0.0.1:${port}/${process.env.PAGE||'scene.html'}?s=${s}&k=${process.env.K||1}${W0&&W0.lip?'&w='+process.env.WARP:''}`);await p.waitForFunction('window.ready',null,{timeout:120000});return {b,p}}
(async()=>{const [mode,a]=process.argv.slice(2),sv=await serve(),S=process.env.S||'1',N=+(process.env.N||4);
 if(mode==='stills'){const ts=a.split(',').map(Number),q=ts.map((t,i)=>[t,i]);fs.mkdirSync(D+'/st',{recursive:true});await Promise.all([...Array(Math.min(N,ts.length))].map(async()=>{const {b,p}=await open(sv.port,S);while(q.length){const [t]=q.shift();const t0=Date.now();fs.writeFileSync(`${D}/st/${t.toFixed(2).padStart(5,'0')}.jpg`,Buffer.from(await p.evaluate(t=>shot(t,.9),t),'base64'));if(process.env.V)console.log(t,Date.now()-t0,'ms')}await b.close()}))}
 else{fs.mkdirSync(D,{recursive:true});const {b,p}=await open(sv.port,'0.1');const END=await p.evaluate('END');await b.close();const T=W?W.length:Math.round(END*FPS),done={n:0},t0=Date.now();
  // 重さが偏らないよう細かい区間に分けて順に取る
  const seg=[],LEN=60;for(let f=0;f<T;f+=LEN)seg.push([f,Math.min(T,f+LEN)]);const only=(process.env.SEG||'').split(',').filter(Boolean).map(Number);const q=seg.map((s,i)=>[...s,i]).filter(s=>!only.length||only.includes(s[2]));   // SEG=4,18 のように、変えた区間(2.5秒ずつ)だけ描き直せる
  await Promise.all([...Array(N)].map(async()=>{const {b,p}=await open(sv.port,S);while(q.length){const [f0,f1,i]=q.shift(),fn=`${D}/seg${String(i).padStart(2,'0')}.mp4`;const ff=spawn('ffmpeg',['-v','error','-y','-f','mjpeg','-r',FPS,'-i','-','-c:v','libx264','-preset','fast','-crf','14','-pix_fmt','yuv420p','-g',FPS,fn],{stdio:['pipe','inherit','inherit']});
   for(let f=f0;f<f1;f++){const j=Buffer.from(await p.evaluate(t=>shot(t),W?W[f]:f/FPS),'base64');if(!ff.stdin.write(j))await new Promise(r=>ff.stdin.once('drain',r));if(++done.n%120===0)console.log(done.n+'/'+T,((Date.now()-t0)/1000|0)+'s')}
   ff.stdin.end();await new Promise(r=>ff.on('close',r))}await b.close()}));
  fs.writeFileSync(D+'/segs.txt',seg.map((_,i)=>`file 'seg${String(i).padStart(2,'0')}.mp4'`).join('\n'));console.log('done',T)}
 sv.close()})();
