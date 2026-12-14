// kanpeki-debug 共通部品（依存なし・Node 18 以上）
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

// 中を見に行かないフォルダ（生成物・依存・キャッシュ）
const IGNORE_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'out', '.next', '.nuxt', '.svelte-kit', '.cache', '.parcel-cache',
  'coverage', '__pycache__', '.venv', 'venv', 'env', '.pytest_cache', '.mypy_cache', '.ruff_cache', '.turbo',
  '.vercel', '.netlify', 'target', '.idea', '.vscode', '.DS_Store', 'tmp', '.tox', '.gradle',
]);

// 中身を読む対象にしない拡張子（画像・音・動画・書体・圧縮・帳票の実物など）
const BINARY_EXT = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.ico', '.bmp', '.tiff', '.psd', '.ai',
  '.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac', '.mp4', '.mov', '.webm', '.mkv', '.avi',
  '.woff', '.woff2', '.ttf', '.otf', '.eot', '.zip', '.gz', '.tar', '.7z', '.rar', '.skill',
  '.pdf', '.xlsx', '.xls', '.docx', '.pptx', '.exe', '.dll', '.so', '.dylib', '.bin', '.wasm', '.pyc',
]);

// 自動生成で、読んでも不具合探しにならないファイル
const GENERATED_FILES = new Set([
  'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lockb', 'bun.lock', 'poetry.lock', 'uv.lock',
  'Cargo.lock', 'composer.lock', 'Gemfile.lock',
]);

function parseArgs(argv, spec) {
  // spec: { flags: ['force'], values: ['work','out'], multi: ['url','exclude'] }
  const out = { _: [] };
  const flags = new Set(spec.flags || []);
  const values = new Set(spec.values || []);
  const multi = new Set(spec.multi || []);
  let rest = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    // 「--」の後ろは全部ただの文字として扱う。また、空白や日本語を含む「--…」は指定ではなく説明文（例: "--data で入力を変える"）
    if (rest || !a.startsWith('--') || /[\s\u0080-\uffff]/.test(a.split('=')[0])) { out._.push(a); continue; }
    if (a === '--') { rest = true; continue; }
    let key = a.slice(2);
    let val;
    const eq = key.indexOf('=');
    if (eq >= 0) { val = key.slice(eq + 1); key = key.slice(0, eq); }
    if (flags.has(key)) { out[key] = true; continue; }
    if (values.has(key) || multi.has(key)) {
      if (val === undefined) { val = argv[++i]; }
      if (val === undefined) { die(`--${key} には値が必要です`); }
      if (multi.has(key)) { (out[key] = out[key] || []).push(val); } else { out[key] = val; }
      continue;
    }
    die(`分からない指定です: --${key}（説明文として書きたいときは、その前に -- を置く: … -- "--${key} …"）`);
  }
  return out;
}

// 使い方の表示: ファイル先頭の説明コメント（#! の次から、最初の「// で始まらない行」の手前まで）をそのまま出す
function helpText(file) {
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n').slice(1)) {
    if (!line.startsWith('//')) break;
    out.push(line.replace(/^\/\/ ?/, ''));
  }
  return out.join('\n');
}

function die(msg, code = 2) {
  console.error(msg);
  process.exit(code);
}

// 台帳・ログ・スクリーンショットの置き場。対象のフォルダを汚さないよう、必ず対象の外に作る。
function resolveWorkDir(projectDir, explicit) {
  let dir = explicit || process.env.KANPEKI_DEBUG_DIR;
  if (!dir) {
    const abs = path.resolve(projectDir);
    const hash = crypto.createHash('sha1').update(abs).digest('hex').slice(0, 8);
    dir = path.join(os.tmpdir(), 'kanpeki-debug', `${path.basename(abs) || 'project'}-${hash}`);
  }
  dir = path.resolve(dir);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function run(cmd, opts = {}) {
  const started = Date.now();
  const r = spawnSync(cmd, {
    shell: true,
    cwd: opts.cwd,
    env: { ...process.env, ...(opts.env || {}) },
    encoding: 'utf8',
    timeout: (opts.timeoutSec || 600) * 1000,
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  const timedOut = !!(r.error && r.error.code === 'ETIMEDOUT');
  return {
    code: timedOut ? null : (r.status === null ? -1 : r.status),
    timedOut,
    stdout: r.stdout || '',
    stderr: (r.stderr || '') + (r.error && !timedOut ? `\n${r.error.message}` : ''),
    seconds,
  };
}

function hasCommand(name) {
  const probe = process.platform === 'win32' ? `where ${name}` : `command -v ${name}`;
  return run(probe, { timeoutSec: 15 }).code === 0;
}

// スキルの試験用データ（わざと不具合を入れた見本）は対象にしない
function isSkillFixture(rel) {
  const p = rel.split(path.sep).join('/');
  return /(^|\/)skills\/[^/]+\/evals\//.test(p) || /(^|\/)[^/]+-workspace\/iteration-\d+\//.test(p);
}

function walk(root, rel, acc) {
  let entries;
  try { entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (IGNORE_DIRS.has(e.name)) continue;
    const r = rel ? path.join(rel, e.name) : e.name;
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) walk(root, r, acc);
    else if (e.isFile()) acc.push(r);
  }
}

// 対象フォルダの「人が書いたファイル」を1つ残らず列挙する。
// git 管理下なら git の一覧（.gitignore を尊重、未追跡も含む）、そうでなければフォルダを歩く。
function listFiles(projectDir, opts = {}) {
  const root = path.resolve(projectDir);
  let files = null;
  let source = 'walk';
  if (!opts.noGit) {
    const g = run('git ls-files -co --exclude-standard -z', { cwd: root, timeoutSec: 60 });
    if (g.code === 0 && g.stdout) {
      files = g.stdout.split('\0').filter(Boolean).map((f) => f.split('/').join(path.sep));
      source = 'git';
    }
  }
  if (!files) { files = []; walk(root, '', files); }
  const excludes = (opts.exclude || []).map((x) => x.split(/[\\/]/).join('/').replace(/\/+$/, ''));
  const kept = [];
  const skipped = [];
  for (const f of files) {
    const posix = f.split(path.sep).join('/');
    const parts = posix.split('/');
    if (parts.some((p) => IGNORE_DIRS.has(p))) continue;
    if (!fs.existsSync(path.join(root, f))) continue; // 削除済みで未コミット
    if (!opts.includeFixtures && isSkillFixture(f)) { skipped.push({ file: posix, why: 'スキルの試験用データ（わざと不具合入り）' }); continue; }
    // 入れてあるスキル・プラグインは「道具」であって作品ではない。調べたいときは、そのフォルダ自体を対象に指定する。
    if (!opts.includeFixtures && /(^|\/)\.claude\/(skills|plugins)\//.test(posix)) { skipped.push({ file: posix, why: 'Claude のスキル・プラグイン（対象にするならそのフォルダを直接指定）' }); continue; }
    if (excludes.some((x) => posix === x || posix.startsWith(x + '/'))) { skipped.push({ file: posix, why: '--exclude 指定' }); continue; }
    kept.push(posix);
  }
  kept.sort();
  return { root, files: kept, skipped, source };
}

function classify(file) {
  const base = path.basename(file);
  const ext = path.extname(file).toLowerCase();
  if (GENERATED_FILES.has(base)) return 'generated';
  if (BINARY_EXT.has(ext)) return 'asset';
  if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(base) || /(^|\/)(tests?|__tests__)\//.test(file) || /^test_.*\.py$/.test(base) || /_test\.(py|go)$/.test(base)) return 'test';
  if (/\.(md|mdx|txt|rst)$/.test(ext) || base === 'LICENSE') return 'doc';
  if (/^\.github\//.test(file) || /^(Dockerfile|docker-compose.*|Makefile|Procfile)$/.test(base)
    || /^(vercel|netlify|firebase|wrangler|fly|render)\.(json|toml|yaml|yml)$/.test(base)) return 'deploy';
  if (/^\.(gitignore|gitattributes|npmrc|nvmrc|editorconfig|prettierignore|eslintignore|dockerignore|node-version|python-version|tool-versions)$/.test(base)) return 'config';
  if (/\.(json|jsonc|ya?ml|toml|ini|cfg|conf|env|properties)$/.test(ext) || /^\.[a-z]+rc(\..+)?$/.test(base) || /\.config\.[cm]?[jt]s$/.test(base) || base.startsWith('.env')) return 'config';
  return 'source';
}

function countLines(absPath) {
  try {
    const buf = fs.readFileSync(absPath);
    if (buf.length === 0) return 0;
    let n = 0;
    for (let i = 0; i < buf.length; i++) if (buf[i] === 10) n++;
    return buf[buf.length - 1] === 10 ? n : n + 1;
  } catch { return 0; }
}

function readText(absPath, maxBytes = 2 * 1024 * 1024) {
  try {
    const st = fs.statSync(absPath);
    if (st.size > maxBytes) return null;
    return fs.readFileSync(absPath, 'utf8');
  } catch { return null; }
}

function tail(text, lines = 25) {
  const arr = String(text || '').replace(/\r/g, '').split('\n');
  while (arr.length && arr[arr.length - 1].trim() === '') arr.pop();
  return arr.slice(-lines).join('\n');
}

module.exports = {
  IGNORE_DIRS, BINARY_EXT, GENERATED_FILES,
  parseArgs, die, helpText, resolveWorkDir, run, hasCommand, listFiles, classify, countLines, readText, tail, isSkillFixture,
};
