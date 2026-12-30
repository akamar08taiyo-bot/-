// tiny static server + headless page helper
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const MIME = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.bin': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.webm': 'video/webm' };
exports.serve = (mounts) => new Promise(res => {
  const s = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    for (const [pre, dir] of mounts) if (u.startsWith(pre)) { const f = path.join(dir, path.normalize(u.slice(pre.length)).replace(/^(\.\.[/\\])+/, '')); if (fs.existsSync(f) && fs.statSync(f).isFile()) { r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); return fs.createReadStream(f).pipe(r); } }
    r.writeHead(404); r.end('404 ' + u);
  }).listen(0, '127.0.0.1', () => res({ port: s.address().port, close: () => s.close() }));
});
exports.open = async (port, url, w, h) => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('console', m => { const t = m.text(); if (!/GPU stall|swiftshader/i.test(t)) console.log('[page]', t.slice(0, 1500)); }); p.on('pageerror', e => console.log('[error]', e.message)); await p.goto(`http://127.0.0.1:${port}/${url}`); return { b, p };
};
