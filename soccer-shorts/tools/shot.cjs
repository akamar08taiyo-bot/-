// render one test page to a png:  node tools/shot.cjs <entry.js> "<query>" out.png [w h]
const { execFileSync } = require('child_process'), path = require('path'), fs = require('fs'); const { serve, open } = require('./serve.cjs');
(async () => {
  const [entry, query, out, w = 1400, h = 900] = process.argv.slice(2); const root = path.resolve(__dirname, '..'), tmp = path.join(process.env.WORK || path.join(root, 'work'), 'build'); fs.mkdirSync(tmp, { recursive: true });
  execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [entry, '--bundle', '--format=iife', `--outfile=${tmp}/test.js`, '--log-level=error', `--define:process.env.NODE_ENV="production"`], { cwd: root, stdio: 'inherit' });
  fs.writeFileSync(`${tmp}/test.html`, `<!doctype html><meta charset=utf8><style>@font-face{font-family:"Zen Kaku Gothic New";src:url(/fonts/zen-kaku-gothic-new/files/zen-kaku-gothic-new-japanese-700-normal.woff2)}@font-face{font-family:"Barlow Condensed";font-weight:700;src:url(/fonts/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2)}body{margin:0;background:#000}</style><body><script src="test.js"></script>`);
  const s = await serve([['/fig/', process.env.FIG || path.join(process.env.WORK || path.join(root, 'work'), 'fig')], ['/fonts/', path.join(root, 'node_modules/@fontsource')], ['/', tmp]]);
  const { b, p } = await open(s.port, `test.html?w=${w}&h=${h}&${query}`, +w, +h); const t = Date.now(); await p.evaluate(() => window.go()); await p.screenshot({ path: out }); console.log('done', out, Date.now() - t, 'ms'); await b.close(); s.close();
})().catch(e => { console.error(e); process.exit(1); });
