#!/usr/bin/env node
// kanpeki-debug: いまの状態を測る（型チェック・lint・テスト・ビルド・構文）。
// 直す前（--label before）と直した後（--label after --compare before）の両方で走らせ、
// 「元から壊れていたもの」と「自分が壊したもの」を機械的に区別する。
//
//   node baseline.cjs [対象フォルダ] [--work <作業フォルダ>] [--label before|after]
//                     [--compare <前回の label か json>] [--no-install] [--timeout <秒>]
//                     [--skip <id,id>] [--only <id,id>] [--exclude <フォルダ>]... [--no-snapshot]
//
// --label before のときは、測る前に対象のファイル（git が無視するもの・依存パッケージを除く）を
// <作業フォルダ>/orig/ に写す（すでにあれば写さない）。再現スクリプトを「直す前の版」でも走らせ、
// 直す前は不具合が出て、直した後は出ないことを両方確かめるために使う。
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lib.cjs');

const args = L.parseArgs(process.argv.slice(2), {
  flags: ['no-install', 'include-fixtures', 'help', 'no-snapshot'],
  values: ['work', 'label', 'compare', 'timeout', 'skip', 'only'],
  multi: ['exclude'],
});
if (args.help) {
  console.log(L.helpText(__filename));
  process.exit(0);
}
const projectDir = path.resolve(args._[0] || '.');
if (!fs.existsSync(projectDir)) L.die(`対象フォルダがありません: ${projectDir}`);
const workDir = L.resolveWorkDir(projectDir, args.work);
const label = args.label || 'before';
const outDir = path.join(workDir, 'baseline', label);
fs.mkdirSync(outDir, { recursive: true });
const timeoutSec = Number(args.timeout || 600);
const skip = new Set((args.skip || '').split(',').filter(Boolean));
const only = new Set((args.only || '').split(',').filter(Boolean));

const { files } = L.listFiles(projectDir, { exclude: args.exclude, includeFixtures: args['include-fixtures'] });
// ---------- 直す前の版を写す ----------
if (label === 'before' && !args['no-snapshot']) {
  const origDir = path.join(workDir, 'orig');
  if (fs.existsSync(origDir)) {
    console.log(`直す前の版: ${origDir}（前回写したものをそのまま使います。写し直すなら、このフォルダを消してから測り直す）`);
  } else {
    let copied = 0; let bytes = 0; const big = [];
    for (const f of files) {
      const src = path.join(projectDir, f);
      let st; try { st = fs.statSync(src); } catch { continue; }
      if (!st.isFile()) continue;
      if (st.size > 20 * 1024 * 1024 || bytes + st.size > 500 * 1024 * 1024) { big.push(f); continue; }
      fs.mkdirSync(path.dirname(path.join(origDir, f)), { recursive: true });
      fs.copyFileSync(src, path.join(origDir, f));
      copied++; bytes += st.size;
    }
    console.log(`直す前の版を写しました: ${origDir}（${copied} ファイル、${(bytes / 1024 / 1024).toFixed(1)} MB）`);
    if (big.length) console.log(`  大きすぎて写していないファイル ${big.length} 個: ${big.slice(0, 5).join(', ')}${big.length > 5 ? ' …' : ''}`);
  }
}

const checks = [];      // 実行する項目
const notes = [];       // 実行しなかったもの・気づき（利用者と実行者への申し送り）

function addCheck(id, title, cmd, cwd, extra = {}) {
  checks.push({ id, title, cmd, cwd, ...extra });
}
function rel(p) { return path.relative(projectDir, p).split(path.sep).join('/') || '.'; }
function q(s) { return /^[A-Za-z0-9_./:@=+-]+$/.test(s) ? s : `"${String(s).replace(/"/g, '\\"')}"`; }

// ---------- Node (package.json があるフォルダごと) ----------
const pkgDirs = files.filter((f) => path.basename(f) === 'package.json').map((f) => path.dirname(f));
for (const d of pkgDirs) {
  const abs = path.join(projectDir, d);
  const unit = d === '.' ? '' : `${d}/`;
  let pkg;
  try { pkg = JSON.parse(fs.readFileSync(path.join(abs, 'package.json'), 'utf8')); } catch (e) {
    addCheck(`${unit}package.json`, 'package.json が読めること', `node -e "JSON.parse(require('fs').readFileSync('package.json','utf8'))"`, abs);
    continue;
  }
  const scripts = pkg.scripts || {};
  const hasDeps = Object.keys({ ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) }).length > 0;
  const pm = fs.existsSync(path.join(abs, 'pnpm-lock.yaml')) ? 'pnpm'
    : fs.existsSync(path.join(abs, 'yarn.lock')) ? 'yarn'
      : (fs.existsSync(path.join(abs, 'bun.lockb')) || fs.existsSync(path.join(abs, 'bun.lock'))) ? 'bun' : 'npm';
  const hasLock = ['package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb', 'bun.lock'].some((f) => fs.existsSync(path.join(abs, f)));
  if (hasDeps && !fs.existsSync(path.join(abs, 'node_modules'))) {
    if (args['no-install']) {
      notes.push(`${rel(abs)}: node_modules がありません（--no-install のため入れていません）。以降の失敗は依存が無いせいかもしれません。`);
    } else {
      const cmd = pm === 'pnpm' ? 'pnpm install --frozen-lockfile'
        : pm === 'yarn' ? 'yarn install --frozen-lockfile'
          : pm === 'bun' ? 'bun install --frozen-lockfile'
            : hasLock ? 'npm ci --no-audit --no-fund' : 'npm install --no-audit --no-fund --package-lock=false';
      addCheck(`${unit}install`, '依存パッケージが入ること', cmd, abs, { setup: true });
      if (!hasLock) notes.push(`${rel(abs)}: lockfile がありません。入るバージョンが毎回変わりうるので、環境差の不具合を疑うときはここを見てください。`);
    }
  }
  const runCmd = (name) => (pm === 'npm' ? `npm run ${name} --silent` : `${pm} run ${name}`);
  const used = new Set();
  const scriptText = Object.values(scripts).join(' \n ');
  for (const name of Object.keys(scripts)) {
    const body = String(scripts[name]);
    const lname = name.toLowerCase();
    const isCheck = /^(lint|typecheck|type-check|types|tsc|check|check-types|validate|test|test:unit|test:ci|unit|build|compile)(:.*)?$/.test(lname);
    const longRunning = /\b(--watch|-w\b|nodemon|vite(?!\s+build)\s*(--|$)|next dev|webpack serve|serve\b|preview|start)\b/.test(body) && !/\bbuild\b/.test(body);
    const risky = /\b(deploy|publish|release|rm -rf|clean|migrate|seed|push|firebase|gh-pages|vercel|netlify)\b/.test(body) || /^(deploy|publish|release|clean|postinstall|prepare|prepublish)/.test(lname);
    if (lname === 'test' && /no test specified/.test(body)) { notes.push(`${rel(abs)}: テストが用意されていません（npm test は雛形のまま）。`); continue; }
    if (isCheck && !longRunning && !risky) {
      used.add(name);
      addCheck(`${unit}npm:${name}`, `npm run ${name}`, runCmd(name), abs, { env: { CI: 'true', FORCE_COLOR: '0' } });
    } else {
      notes.push(`${rel(abs)}: script「${name}」は自動では走らせていません（${longRunning ? '常駐型' : risky ? '公開・削除など副作用あり' : '用途不明'}）: ${body.slice(0, 80)}`);
    }
  }
  const localBin = (b) => fs.existsSync(path.join(abs, 'node_modules', '.bin', b)) || fs.existsSync(path.join(abs, 'node_modules', '.bin', `${b}.cmd`));
  const willInstall = checks.some((c) => c.id === `${unit}install`);
  if (fs.existsSync(path.join(abs, 'tsconfig.json')) && !/\btsc\b|vue-tsc|tsgo/.test(scriptText)) {
    if (localBin('tsc') || willInstall || (pkg.devDependencies || {}).typescript || (pkg.dependencies || {}).typescript) {
      addCheck(`${unit}tsc`, '型チェック（tsc --noEmit）', 'npx --no-install tsc --noEmit -p .', abs);
    } else {
      notes.push(`${rel(abs)}: tsconfig.json がありますが typescript が入っておらず、型チェックできません。`);
    }
  }
  const eslintCfg = ['eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs', 'eslint.config.ts', '.eslintrc', '.eslintrc.js', '.eslintrc.cjs', '.eslintrc.json', '.eslintrc.yml'].some((f) => fs.existsSync(path.join(abs, f))) || pkg.eslintConfig;
  if (eslintCfg && !/\beslint\b/.test(scriptText)) addCheck(`${unit}eslint`, 'ESLint', 'npx --no-install eslint .', abs);
  if (!Object.keys(scripts).some((n) => /^test/.test(n))) notes.push(`${rel(abs)}: 自動テストがありません。動作は実際に動かして確かめるしかありません。`);
}

// ---------- Python ----------
const pyFiles = files.filter((f) => f.endsWith('.py'));
if (pyFiles.length) {
  const py = ['python3', 'python', 'py -3'].find((c) => L.run(`${c} -c "import sys; sys.exit(0 if sys.version_info[0]==3 else 1)"`, { timeoutSec: 20 }).code === 0);
  if (!py) {
    notes.push('Python ファイルがありますが、python が見つからず構文チェックもテストもできていません。');
  } else {
    const listFile = path.join(outDir, 'py-files.txt');
    fs.writeFileSync(listFile, pyFiles.join('\n'));
    const code = "import ast,sys,io\nbad=0\nfor f in io.open(sys.argv[1],encoding='utf-8').read().splitlines():\n    try:\n        ast.parse(io.open(f,encoding='utf-8-sig').read(), f)\n    except Exception as e:\n        bad+=1; print('NG', f, '-', type(e).__name__, e)\nprint('構文チェック: %d ファイル中 %d 件の誤り' % (len(io.open(sys.argv[1],encoding='utf-8').read().splitlines()), bad))\nsys.exit(1 if bad else 0)\n";
    const codeFile = path.join(outDir, 'py-syntax.py');
    fs.writeFileSync(codeFile, code);
    addCheck('py:syntax', `Python の構文（${pyFiles.length} ファイル）`, `${py} ${q(codeFile)} ${q(listFile)}`, projectDir, { env: { PYTHONDONTWRITEBYTECODE: '1', PYTHONUTF8: '1' } });
    if (L.hasCommand('ruff')) {
      addCheck('py:ruff', 'Python の明白な誤り（未定義の名前など。ruff）', 'ruff check --no-cache --select E9,F63,F7,F82 --output-format concise .', projectDir);
    } else if (L.run(`${py} -m pyflakes --version`, { timeoutSec: 20 }).code === 0) {
      addCheck('py:pyflakes', 'Python の明白な誤り（pyflakes）', `${py} -m pyflakes .`, projectDir);
    } else {
      notes.push('ruff も pyflakes も無いため、未定義の名前などの静的チェックは省いています（精読で補うこと）。');
    }
    const hasTests = pyFiles.some((f) => /(^|\/)(tests?)\//.test(f) || /(^|\/)test_[^/]*\.py$/.test(f) || /_test\.py$/.test(f));
    if (hasTests) {
      const usePytest = L.run(`${py} -m pytest --version`, { timeoutSec: 30 }).code === 0;
      addCheck('py:test', usePytest ? 'Python のテスト（pytest）' : 'Python のテスト（unittest）',
        usePytest ? `${py} -m pytest -q -p no:cacheprovider` : `${py} -m unittest discover -v`, projectDir,
        { env: { PYTHONDONTWRITEBYTECODE: '1', PYTHONUTF8: '1' } });
    } else {
      notes.push('Python の自動テストがありません。動作は実際に動かして確かめるしかありません。');
    }
  }
}

// ---------- 素の JavaScript（ビルド無しで動かすもの）の構文 ----------
// node --check は ES モジュール構文の .js を誤って「問題なし」と返すことがあるため、
// 一時的に .mjs / .cjs として写してから検査する。JSX を含みうる .js（React 等のプロジェクト内）は対象外。
const jsxPkgDirs = pkgDirs.filter((d) => {
  try {
    const p = JSON.parse(fs.readFileSync(path.join(projectDir, d, 'package.json'), 'utf8'));
    const deps = { ...(p.dependencies || {}), ...(p.devDependencies || {}) };
    return ['react', 'preact', 'solid-js', 'vue', 'svelte'].some((k) => k in deps);
  } catch { return false; }
});
const inJsxPkg = (f) => jsxPkgDirs.some((d) => d === '.' || f === d || f.startsWith(`${d}/`));
const plainJs = files.filter((f) => /\.(mjs|cjs)$/.test(f) || (/\.js$/.test(f) && !inJsxPkg(f)));
if (plainJs.length) {
  const listFile = path.join(outDir, 'js-files.txt');
  fs.writeFileSync(listFile, plainJs.join('\n'));
  const codeFile = path.join(outDir, 'js-syntax.cjs');
  fs.writeFileSync(codeFile, [
    "const fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process');",
    "const fl=fs.readFileSync(process.argv[2],'utf8').split('\\n').filter(Boolean);let bad=0;",
    "const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'kd-js-'));",
    "for(const f of fl){let src;try{src=fs.readFileSync(f,'utf8')}catch(e){continue}",
    " const esm=/\\.mjs$/.test(f)||(!/\\.cjs$/.test(f)&&/^\\s*(import\\s[^(]|export\\s)/m.test(src));",
    " const t=path.join(tmp,'check'+(esm?'.mjs':'.cjs'));fs.writeFileSync(t,src.replace(/^#!.*/,''));",
    " const r=cp.spawnSync(process.execPath,['--check',t],{encoding:'utf8'});",
    " if(r.status!==0){bad++;console.log('NG',f,'-',(r.stderr||'').split('\\n').filter(l=>/Error/.test(l))[0]||'構文エラー');console.log((r.stderr||'').split('\\n').slice(1,4).join('\\n'))}}",
    "fs.rmSync(tmp,{recursive:true,force:true});",
    "console.log(`JavaScript: ${fl.length} ファイル中 ${bad} 件の構文エラー`);process.exit(bad?1:0)",
  ].join('\n'));
  addCheck('js:syntax', `素の JavaScript の構文（${plainJs.length} ファイル）`, `node ${q(codeFile)} ${q(listFile)}`, projectDir);
}

// ---------- シェルスクリプト ----------
const shFiles = files.filter((f) => /\.(sh|bash)$/.test(f));
if (shFiles.length && L.hasCommand('bash')) {
  addCheck('sh:syntax', `シェルスクリプトの構文（${shFiles.length} ファイル）`, shFiles.map((f) => `bash -n ${q(f)}`).join(' && '), projectDir);
}

// ---------- 設定ファイルの構文 ----------
const jsonFiles = files.filter((f) => f.endsWith('.json') && !L.GENERATED_FILES.has(path.basename(f)) && !/(^|\/)tsconfig[^/]*\.json$/.test(f) && !/\.vscode\//.test(f));
if (jsonFiles.length) {
  const listFile = path.join(outDir, 'json-files.txt');
  fs.writeFileSync(listFile, jsonFiles.join('\n'));
  const codeFile = path.join(outDir, 'json-syntax.cjs');
  fs.writeFileSync(codeFile, "const fs=require('fs');let bad=0;const fl=fs.readFileSync(process.argv[2],'utf8').split('\\n').filter(Boolean);for(const f of fl){try{JSON.parse(fs.readFileSync(f,'utf8').replace(/^\\uFEFF/,''))}catch(e){bad++;console.log('NG',f,'-',e.message)}}console.log(`JSON: ${fl.length} ファイル中 ${bad} 件の誤り`);process.exit(bad?1:0)");
  addCheck('json:syntax', `JSON の構文（${jsonFiles.length} ファイル）`, `node ${q(codeFile)} ${q(listFile)}`, projectDir);
}
const ymlFiles = files.filter((f) => /\.ya?ml$/.test(f) && !/lock\.ya?ml$/.test(f));
if (ymlFiles.length) {
  const py = ['python3', 'python'].find((c) => L.run(`${c} -c "import yaml"`, { timeoutSec: 20 }).code === 0);
  if (py) {
    const listFile = path.join(outDir, 'yaml-files.txt');
    fs.writeFileSync(listFile, ymlFiles.join('\n'));
    const codeFile = path.join(outDir, 'yaml-syntax.py');
    fs.writeFileSync(codeFile, "import sys,io,yaml\nbad=0\nfl=[l for l in io.open(sys.argv[1],encoding='utf-8').read().splitlines() if l]\nfor f in fl:\n    try:\n        list(yaml.safe_load_all(io.open(f,encoding='utf-8-sig')))\n    except Exception as e:\n        bad+=1; print('NG', f, '-', str(e).replace('\\n',' ')[:200])\nprint('YAML: %d ファイル中 %d 件の誤り' % (len(fl), bad))\nsys.exit(1 if bad else 0)\n");
    addCheck('yaml:syntax', `YAML の構文（${ymlFiles.length} ファイル）`, `${py} ${q(codeFile)} ${q(listFile)}`, projectDir, { env: { PYTHONUTF8: '1' } });
  } else {
    notes.push(`YAML が ${ymlFiles.length} ファイルありますが、検査の手段（python の yaml）が無いため構文は未確認です。`);
  }
}
if (!pkgDirs.length && !pyFiles.length) {
  notes.push('package.json も Python ファイルも無い対象です。自動で測れることが少ないので、実際に動かす確認（references/exercise.md）が主役になります。');
}

// ---------- 実行 ----------
const selected = checks.filter((c) => (only.size ? only.has(c.id) || c.setup : true) && !skip.has(c.id));
const results = [];
console.log(`対象: ${projectDir}`);
console.log(`作業フォルダ: ${workDir}`);
console.log(`測定「${label}」: ${selected.length} 項目\n`);
for (const c of selected) {
  if (process.stdout.isTTY) process.stdout.write(`  … ${c.id}  (${c.title})\r`);
  const r = L.run(c.cmd, { cwd: c.cwd, env: c.env, timeoutSec });
  const status = r.timedOut ? 'timeout' : r.code === 0 ? 'pass' : 'fail';
  const logFile = path.join(outDir, `${c.id.replace(/[^A-Za-z0-9_.-]+/g, '_')}.log`);
  fs.writeFileSync(logFile, `$ ${c.cmd}\n(cwd: ${c.cwd})\n\n--- stdout ---\n${r.stdout}\n--- stderr ---\n${r.stderr}\n--- exit: ${r.code} ${r.timedOut ? '(時間切れ)' : ''}\n`);
  results.push({ id: c.id, title: c.title, cmd: c.cmd, cwd: rel(c.cwd), status, exitCode: r.code, seconds: r.seconds, log: logFile, tail: status === 'pass' ? '' : L.tail(`${r.stdout}\n${r.stderr}`, 30) });
  const mark = status === 'pass' ? 'OK ' : status === 'timeout' ? '時間切れ' : 'NG ';
  console.log(`  ${mark} ${c.id.padEnd(22)} ${String(r.seconds).padStart(6)}秒  ${c.title}`);
}

const summary = {
  label, projectDir, workDir, when: new Date().toISOString(),
  totals: { pass: results.filter((r) => r.status === 'pass').length, fail: results.filter((r) => r.status === 'fail').length, timeout: results.filter((r) => r.status === 'timeout').length },
  results, notes,
};
const jsonPath = path.join(workDir, 'baseline', `${label}.json`);
fs.writeFileSync(jsonPath, JSON.stringify(summary, null, 2));

const failed = results.filter((r) => r.status !== 'pass');
if (failed.length) {
  console.log('\n===== 通らなかった項目（そのまま所見の候補にする） =====');
  for (const f of failed) {
    console.log(`\n■ ${f.id} — ${f.title}   [${f.status}]  全文: ${f.log}`);
    console.log(f.tail.split('\n').map((l) => `    ${l}`).join('\n'));
  }
}
if (notes.length) {
  console.log('\n===== 申し送り（自動では測っていないこと） =====');
  for (const n of notes) console.log(`  - ${n}`);
}
console.log(`\n結果: OK ${summary.totals.pass} / NG ${summary.totals.fail} / 時間切れ ${summary.totals.timeout}   記録: ${jsonPath}`);

// ---------- 前回との比較 ----------
let worsened = 0;
if (args.compare) {
  const prevPath = fs.existsSync(args.compare) ? args.compare : path.join(workDir, 'baseline', `${args.compare}.json`);
  if (!fs.existsSync(prevPath)) L.die(`比較対象が見つかりません: ${prevPath}`);
  const prev = JSON.parse(fs.readFileSync(prevPath, 'utf8'));
  const prevMap = new Map(prev.results.map((r) => [r.id, r]));
  console.log(`\n===== 「${prev.label}」との比較 =====`);
  for (const r of results) {
    const p = prevMap.get(r.id);
    if (!p) { console.log(`  新規   ${r.id}: ${r.status}`); continue; }
    if (p.status === 'pass' && r.status !== 'pass') { worsened++; console.log(`  悪化   ${r.id}: 前は通っていたのに今は ${r.status} ← 自分の変更が原因。必ず直す`); }
    else if (p.status !== 'pass' && r.status === 'pass') console.log(`  改善   ${r.id}: ${p.status} → pass`);
    else if (r.status !== 'pass') console.log(`  未解決 ${r.id}: ${r.status} のまま`);
  }
  for (const p of prev.results) if (!results.find((r) => r.id === p.id)) console.log(`  消えた ${p.id}: 前回はあった項目が今回ありません（設定やファイルを消していないか確認）`);
  if (!worsened) console.log('  悪化した項目はありません。');
}
process.exit(worsened ? 3 : 0);
