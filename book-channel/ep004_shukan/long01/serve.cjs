const http=require('http'),fs=require('fs'),path=require('path');
module.exports=()=>new Promise(r=>{const s=http.createServer((q,a)=>{const f=path.join(process.env.ROOT||__dirname,decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,d)=>{if(e){a.writeHead(404);return a.end()}
a.writeHead(200,{'content-type':{'.html':'text/html;charset=utf-8','.js':'text/javascript','.json':'application/json','.ttf':'font/ttf','.png':'image/png','.jpg':'image/jpeg'}[path.extname(f)]||'application/octet-stream'});a.end(d)})});s.listen(0,'127.0.0.1',()=>r({port:s.address().port,close:()=>s.close()}))});
