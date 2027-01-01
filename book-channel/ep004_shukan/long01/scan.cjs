// 全コマを小さく描いて、エラーが出る時刻を先に探す：node scan.cjs
const {chromium}=require('playwright');const serve=require('./serve.cjs');
(async()=>{const sv=await serve(),r=[];await Promise.all([0,1,2,3].map(async k=>{const b=await chromium.launch(),p=await b.newPage();await p.goto(`http://127.0.0.1:${sv.port}/${process.env.PAGE||'scene.html'}?s=0.1`);await p.waitForFunction('window.ready');
 r.push(...await p.evaluate(k=>{const e=[];for(let f=k;f<END*24;f+=4){try{draw(f/24)}catch(x){e.push([(f/24).toFixed(2),x.message])}}return e},k));await b.close()}));console.log('エラー',r.length,r.slice(0,12));sv.close()})()
