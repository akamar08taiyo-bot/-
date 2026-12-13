#!/usr/bin/env node
// kanpeki-debug: 静的ファイルを配る小さなサーバー。公開先と同じ条件を手元で再現するために使う。
//   - GitHub Pages のような「サブパス配信」: --base /リポジトリ名/ （この外への要求は 404 になる）
//   - 「どの URL でも index.html を返す」書き換えはしない（GitHub Pages と同じ。直リンクや再読み込みの 404 を再現できる）
//
//   node serve.cjs <配るフォルダ> [--port <番号。省略時は空いている番号>] [--base /sub/] [--spa]
//
// 起動すると 1 行目に URL を出す。止めるときは、起動時に表示される PID を指定して止める。
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');
const L = require('./lib.cjs');

const args = L.parseArgs(process.argv.slice(2), { flags: ['spa', 'help'], values: ['port', 'base'] });
if (args.help || !args._[0]) {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 9).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(args.help ? 0 : 2);
}
const root = path.resolve(args._[0]);
if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) L.die(`フォルダがありません: ${root}`);
let base = args.base || '/';
if (!base.startsWith('/')) base = `/${base}`;
if (!base.endsWith('/')) base += '/';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.map': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8', '.xml': 'application/xml', '.pdf': 'application/pdf', '.wasm': 'application/wasm',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.webmanifest': 'application/manifest+json',
};

function send(res, code, body, type) {
  res.writeHead(code, { 'Content-Type': type || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}
function notFound(res) {
  const p404 = path.join(root, '404.html');
  if (fs.existsSync(p404)) return send(res, 404, fs.readFileSync(p404), TYPES['.html']);
  return send(res, 404, '404 Not Found');
}

const server = http.createServer((req, res) => {
  let urlPath;
  try { urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return send(res, 400, 'bad request'); }
  if (base !== '/' && urlPath === base.slice(0, -1)) { res.writeHead(301, { Location: base }); return res.end(); }
  if (!urlPath.startsWith(base)) return notFound(res); // サブパスの外は公開先でも存在しない
  const relPath = urlPath.slice(base.length);
  let file = path.join(root, relPath);
  if (!file.startsWith(root)) return send(res, 403, 'forbidden');
  try {
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) {
      if (args.spa && !path.extname(relPath)) file = path.join(root, 'index.html'); else return notFound(res);
    }
    const data = fs.readFileSync(file);
    return send(res, 200, data, TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream');
  } catch (e) {
    return send(res, 500, String(e.message));
  }
});
server.on('error', (e) => L.die(`サーバーを起動できません: ${e.message}`));
server.listen(Number(args.port || 0), '127.0.0.1', () => {
  const { port } = server.address();
  console.log(`http://127.0.0.1:${port}${base}`);
  console.log(`PID ${process.pid} / 配っているフォルダ: ${root} / base: ${base}${args.spa ? ' / SPA 書き換えあり' : ''}`);
});
