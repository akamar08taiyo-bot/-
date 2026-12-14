#!/usr/bin/env node
// kanpeki-debug: 網羅台帳。「何を調べるか」を先に全部書き出し、1行ずつ決着をつける。
// 台帳に載っていないものは調べていない、決着していない行があるうちは終わっていない、という扱いにする。
//
//   node ledger.cjs init [対象フォルダ] --work <作業フォルダ> [--force] [--exclude <フォルダ>]...
//   node ledger.cjs add <A|B|C|D|E> "<対象>" [--size "<規模>"] --work <作業フォルダ>
//   node ledger.cjs mark <ID,ID-ID,...> <ok|ng|na|unk|todo> "<根拠>" --work <作業フォルダ>
//   node ledger.cjs finding <高|中|低> "<何が起きるか>" "<場所>" ["<根拠>"] --work <作業フォルダ>
//   node ledger.cjs fset <S01,S02-S04,...> <候補|再現済み|修正済み|確認済み|仕様確認|見送り|誤検出> "<根拠>" [--sev 高|中|低] --work <作業フォルダ>
//   node ledger.cjs status --work <作業フォルダ>      # 終了してよいかの判定（未決着があれば終了コード 1）
//
// 記号: [ ] 未確認  [x] 確かめて問題なし(ok)  [!] 不具合あり(ng: 根拠に所見番号 S.. を書く)
//       [-] 対象外(na: 理由)  [?] 確かめられない(unk: 理由と、利用者に頼む確認)
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lib.cjs');

const argv = process.argv.slice(2);
const cmd = argv.shift();
const args = L.parseArgs(argv, { flags: ['force', 'include-fixtures', 'help'], values: ['work', 'size', 'ledger', 'sev'], multi: ['exclude'] });
if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h' || args.help) {
  console.log(L.helpText(__filename));
  process.exit(0);
}

const SYMBOL = { ok: 'x', x: 'x', ng: '!', '!': '!', na: '-', '-': '-', unk: '?', '?': '?', todo: ' ', ' ': ' ' };
const F_STATES = ['候補', '再現済み', '修正済み', '確認済み', '仕様確認', '見送り', '誤検出'];
const F_OPEN = new Set(['候補', '再現済み', '修正済み']);
const SECTIONS = {
  A: 'A. ファイル（自動で列挙。1つ残らず最後まで読む）',
  B: 'B. 機能・画面・コマンド（使う人ができること。自分で列挙する）',
  C: 'C. データと外との境界（保存・読み込み・入出力・外部サービス）',
  D: 'D. 環境と配布（どこで・どう動かすか）',
  E: 'E. 観点表（対象に合う表を開き、当てはまる項目を実際に確かめる）',
};
const ROW = /^- \[(.)\] ([A-E]\d{2,4}) \| (.*?) \| (.*?) \| ?(.*)$/;
const FROW = /^- <(.+?)> (S\d{2,3}) \| (.*?) \| (.*?) \| (.*?) \| ?(.*)$/;
const clean = (s) => String(s == null ? '' : s).replace(/\s*\n\s*/g, ' ').replace(/\|/g, '／').trim();

function ledgerPath(projectDir) {
  if (args.ledger) return path.resolve(args.ledger);
  return path.join(L.resolveWorkDir(projectDir || '.', args.work), 'ledger.md');
}
function load(p) {
  if (!fs.existsSync(p)) L.die(`台帳がありません: ${p}\n先に init を実行してください（--work を init のときと同じにする）。`);
  return fs.readFileSync(p, 'utf8').split('\n');
}
function save(p, lines) { fs.writeFileSync(p, lines.join('\n')); }
function expandIds(spec, prefixRe) {
  const out = [];
  for (const part of String(spec).split(',').map((s) => s.trim()).filter(Boolean)) {
    const m = part.match(/^([A-ES])(\d+)-(?:([A-ES]))?(\d+)$/);
    if (m) {
      if (m[3] && m[3] !== m[1]) L.die(`範囲は同じ節の中で指定してください: ${part}`);
      const width = m[2].length;
      for (let i = Number(m[2]); i <= Number(m[4]); i++) out.push(m[1] + String(i).padStart(width, '0'));
    } else if (prefixRe.test(part)) out.push(part);
    else L.die(`ID の書き方が違います: ${part}（例: A001,A003-A010）`);
  }
  return out;
}

// ---------- init ----------
function scanHints(root, files) {
  const pats = {
    '保存・読み込み': /localStorage|sessionStorage|indexedDB|\bfs\.(write|read|append|rm|unlink)|open\(|json\.dump|pickle|sqlite|openpyxl|csv\.(reader|writer|DictReader|DictWriter)|shutil\./g,
    '通信・外部サービス': /\bfetch\(|axios|XMLHttpRequest|WebSocket|requests\.(get|post|put|delete)|urllib|firebase|supabase|openai|anthropic|googleapis|stripe/g,
    '外部コマンド': /child_process|execSync|spawn(Sync)?\(|subprocess\.|os\.system|ffmpeg|ffprobe/g,
    '環境変数・設定': /process\.env\.[A-Z_a-z0-9]+|import\.meta\.env\.[A-Z_a-z0-9]+|os\.environ|os\.getenv/g,
    '日付・時刻': /new Date\(|Date\.now|toISOString|getTimezoneOffset|toLocale(Date|Time)?String|datetime\.|strftime|strptime|timedelta|dayjs|date-fns|moment\(/g,
    '数値・お金・丸め': /toFixed|Math\.(round|floor|ceil|trunc)|parseInt|parseFloat|Number\(|\bround\(|Decimal|税|円|price|amount|total/g,
    '画面の切り替え': /<Route\b|createBrowserRouter|createHashRouter|location\.hash|history\.(push|replace)State|useNavigate|window\.location/g,
    '危ない書き方（要確認）': /innerHTML|dangerouslySetInnerHTML|\beval\(|new Function\(|shell\s*=\s*True|@ts-ignore|@ts-expect-error|as any\b|eslint-disable|except\s*:|except Exception\s*:\s*pass|catch\s*(\([^)]*\))?\s*\{\s*\}/g,
  };
  const res = {};
  for (const k of Object.keys(pats)) res[k] = [];
  const entries = [];
  for (const f of files) {
    const kind = L.classify(f);
    if (kind === 'asset' || kind === 'generated') continue;
    const text = L.readText(path.join(root, f), 600 * 1024);
    if (text == null) continue;
    if (/\.html?$/.test(f)) entries.push(`${f}（ブラウザで開く入口）`);
    if (/^#!/.test(text) || /if __name__\s*==\s*['"]__main__['"]/.test(text) || /argparse|click\.command|commander|yargs|process\.argv/.test(text)) {
      if (kind === 'source') entries.push(`${f}（コマンドとして実行できる入口）`);
    }
    if (kind === 'doc') continue;
    for (const [k, re] of Object.entries(pats)) {
      const m = text.match(re);
      if (m) res[k].push({ f, n: m.length, sample: [...new Set(m)].slice(0, 4).join(', ') });
    }
  }
  return { res, entries };
}

function detectTraits(root, files) {
  const t = { web: false, script: false, python: false, node: false, media: false, server: false, deploy: false, subpath: false, tests: false, pkgScripts: [], deployFiles: [] };
  const depsAll = {};
  for (const f of files.filter((x) => path.basename(x) === 'package.json')) {
    try {
      const p = JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
      Object.assign(depsAll, p.dependencies || {}, p.devDependencies || {});
      for (const [k, v] of Object.entries(p.scripts || {})) t.pkgScripts.push(`${path.dirname(f) === '.' ? '' : path.dirname(f) + ': '}${k} → ${String(v).slice(0, 70)}`);
      if (p.bin) t.script = true;
      t.node = true;
    } catch { /* 壊れた package.json は baseline が報告する */ }
  }
  const has = (...names) => names.some((n) => n in depsAll);
  if (files.some((f) => /\.html?$/.test(f)) || has('react', 'vue', 'svelte', 'preact', 'solid-js', 'vite', 'next', 'astro')) t.web = true;
  if (files.some((f) => f.endsWith('.py'))) { t.python = true; t.script = true; }
  if (files.some((f) => /\.(sh|bash|ps1|bat|cmd)$/.test(f))) t.script = true;
  if (has('remotion', '@remotion/cli', 'fluent-ffmpeg') || files.some((f) => /remotion\.config|\.(mp4|mov|wav|mp3)$/.test(f))) t.media = true;
  if (has('express', 'fastify', 'koa', 'hono', '@nestjs/core', 'firebase-admin', 'firebase-functions', '@supabase/supabase-js', 'prisma', 'pg', 'mysql2', 'mongoose', 'better-sqlite3')
    || files.some((f) => /(^|\/)(api|functions|server|backend)\//.test(f) || /firestore\.rules$/.test(f))) t.server = true;
  t.tests = files.some((f) => L.classify(f) === 'test');
  for (const f of files) {
    if (L.classify(f) === 'deploy') { t.deploy = true; t.deployFiles.push(f); }
    if (L.classify(f) !== 'asset' && L.classify(f) !== 'generated') {
      const text = L.readText(path.join(root, f), 300 * 1024) || '';
      if (!t.media && /ffmpeg|ffprobe|remotion/i.test(text) && L.classify(f) === 'source') t.media = true;
      if (!t.server && /from flask|import flask|fastapi|django|http\.server|createServer\(/.test(text) && L.classify(f) === 'source') t.server = true;
      if (/--base[= ]|base:\s*['"`]\/|github\.io|upload-pages-artifact|deploy-pages|homepage"\s*:/.test(text)) t.subpath = true;
    }
  }
  return t;
}

function cmdInit() {
  const projectDir = path.resolve(args._[0] || '.');
  if (!fs.existsSync(projectDir)) L.die(`対象フォルダがありません: ${projectDir}`);
  const lp = ledgerPath(projectDir);
  if (fs.existsSync(lp) && !args.force) L.die(`台帳は既にあります: ${lp}\n作り直すなら --force（今の内容は消えます）。続きなら status を使ってください。`);
  const { files, skipped, source } = L.listFiles(projectDir, { exclude: args.exclude, includeFixtures: args['include-fixtures'] });
  const t = detectTraits(projectDir, files);
  const { res: hints, entries } = scanHints(projectDir, files);
  const out = [];
  out.push('# デバッグ網羅台帳', '');
  out.push(`対象: ${projectDir}`);
  out.push(`作成: ${new Date().toISOString()}（ファイル一覧の取り方: ${source === 'git' ? 'git（.gitignore を尊重、未追跡も含む）' : 'フォルダを直接走査'}）`);
  out.push('');
  out.push('記号: `[ ]` 未確認 / `[x]` 確かめて問題なし / `[!]` 不具合あり（根拠に所見番号）/ `[-]` 対象外（理由）/ `[?]` 確かめられない（理由と、利用者に頼む確認）');
  out.push('行の形: `- [記号] ID | 対象 | 規模 | 根拠（何を実行・操作して、何を見たか）`');
  out.push('終了の条件: `ledger.cjs status` が「完了」を返すこと（未確認の行なし・根拠の空欄なし・所見がすべて決着）。', '');

  // A
  out.push(`## ${SECTIONS.A}`, '');
  const rows = files.map((f) => ({ f, kind: L.classify(f) }));
  const order = { source: 0, test: 1, config: 2, deploy: 3, doc: 4 };
  const readable = rows.filter((r) => r.kind in order).sort((a, b) => order[a.kind] - order[b.kind] || a.f.localeCompare(b.f));
  const kindJa = { source: 'コード', test: 'テスト', config: '設定', deploy: '公開・CI', doc: '説明書（仕様として読む）' };
  let n = 0; let totalLines = 0;
  for (const r of readable) {
    const lines = L.countLines(path.join(projectDir, r.f));
    totalLines += lines;
    out.push(`- [ ] A${String(++n).padStart(3, '0')} | ${r.f} | ${kindJa[r.kind]}・${lines}行 | `);
  }
  if (!n) out.push('（読む対象のファイルが見つかりませんでした。対象フォルダの指定を確かめてください）');
  const assets = rows.filter((r) => r.kind === 'asset');
  const gen = rows.filter((r) => r.kind === 'generated');
  out.push('');
  out.push(`読む対象: ${n} ファイル・計 ${totalLines} 行。行として載せていないもの: 画像・音・動画などの素材 ${assets.length} 個、自動生成（lockfile 等）${gen.length} 個${skipped.length ? `、除外 ${skipped.length} 個（${[...new Set(skipped.map((s) => s.why))].join('・')}）` : ''}。`);
  if (assets.length) out.push(`素材は「参照されているのに無い／あるのに壊れている」を実動作で確かめる: ${assets.slice(0, 12).map((a) => a.f).join(', ')}${assets.length > 12 ? ' ほか' : ''}`);
  out.push('');

  // B
  out.push(`## ${SECTIONS.B}`, '');
  out.push('<!-- 書き方: 「使う人ができること」を1行に1つ。画面ごと・コマンドごとに、ふつうの操作だけでなく「直す・消す・やり直す・戻る・出力する」も行にする。');
  out.push('     追加: node ledger.cjs add B "体重を記録すると一覧とグラフに出る" --work <作業フォルダ>');
  out.push('     下の手がかりと、README・画面の実物（browser-check.cjs が出すボタン・入力欄の一覧）から漏れなく拾う。 -->');
  out.push('手がかり（入口）:');
  for (const e of entries.slice(0, 30)) out.push(`  - ${e}`);
  if (t.pkgScripts.length) { out.push('手がかり（package.json の scripts）:'); for (const s of t.pkgScripts.slice(0, 20)) out.push(`  - ${s}`); }
  if (hints['画面の切り替え'].length) out.push(`手がかり（画面の切り替えがあるファイル）: ${hints['画面の切り替え'].map((h) => h.f).slice(0, 12).join(', ')}`);
  out.push('');

  // C
  out.push(`## ${SECTIONS.C}`, '');
  out.push('<!-- 書き方: データが出入りする場所を1行に1つ（保存キー・ファイル・API・外部コマンド・環境変数）。それぞれ「空・壊れている・古い形式・巨大・失敗する」を確かめる。 -->');
  for (const k of ['保存・読み込み', '通信・外部サービス', '外部コマンド', '環境変数・設定']) {
    if (!hints[k].length) continue;
    out.push(`手がかり（${k}）:`);
    for (const h of hints[k].sort((a, b) => b.n - a.n).slice(0, 12)) out.push(`  - ${h.f} ×${h.n}（${h.sample}）`);
  }
  out.push('');

  // D
  out.push(`## ${SECTIONS.D}`, '');
  let d = 0;
  const addD = (s) => out.push(`- [ ] D${String(++d).padStart(2, '0')} | ${s} |  | `);
  addD('説明書（README 等）の手順どおりに、まっさらな状態から動かせる');
  if (t.web) {
    addD('本番用のビルドを作り、それを開いて全画面が動く（開発サーバーだけで確かめない）');
    if (t.subpath || t.deploy) addD('公開先と同じ条件（サブパス配信など）を手元で再現して開く');
    addD('スマホ幅（375px）と PC 幅（1280px）の両方で全画面を見る');
    addD('日本時間で、日付が変わる前後（0:00〜8:59）・月末・年末の表示と保存');
    addD('初めて開いた状態（データ0件）と、保存データが壊れている・古い形式の状態');
  }
  if (t.script) {
    addD('空白や日本語を含むフォルダ・ファイル名で動く');
    addD('2回続けて実行しても、途中で止めてやり直しても壊れない');
    addD('利用者の環境（Windows の自宅 PC とクラウドの Linux など、実際に使う全部）で動く書き方か');
    addD('失敗したときに失敗と分かる（メッセージ・終了コード・中途半端な出力が残らない）');
  }
  if (t.media) addD('完成物（動画・音声・画像）を実測して検品する（尺・解像度・音声の有無・コマの目視）');
  if (t.deploy) addD(`公開・CI の設定（${t.deployFiles.slice(0, 5).join(', ')}）の各手順が、手元で同じコマンドを打って通る`);
  out.push('<!-- 対象に合わせて行を足す・対象外なら na にする（理由を書く）。利用者が実際に使う環境を必ず入れる。 -->', '');

  // E
  out.push(`## ${SECTIONS.E}`, '');
  let e = 0;
  const addE = (file, why) => out.push(`- [ ] E${String(++e).padStart(2, '0')} | references/${file} | ${why} | `);
  addE('lenses-common.md', 'どの対象でも');
  if (t.web) addE('lenses-web.md', 'ブラウザで動く画面がある');
  if (t.script) addE('lenses-scripts.md', 'スクリプト・コマンドがある');
  if (t.web || t.script || hints['日付・時刻'].length || hints['数値・お金・丸め'].length) addE('lenses-data-ja.md', '日付・数値・お金・日本語・CSV/Excel を扱う');
  if (t.media) addE('lenses-media.md', '動画・音声・画像を作る');
  if (t.deploy || t.web) addE('lenses-deploy.md', 'ビルド・公開・環境の違いがある');
  if (t.server) addE('lenses-server.md', 'サーバー・API・DB・認証がある');
  out.push('<!-- 根拠には「当てはまった項目のうち実際に確かめたもの」と結果を書く。自動判定が外れていたら行を足す・na にする。 -->');
  for (const k of ['日付・時刻', '数値・お金・丸め', '危ない書き方（要確認）']) {
    if (!hints[k].length) continue;
    out.push(`手がかり（${k}）: ${hints[k].sort((a, b) => b.n - a.n).slice(0, 10).map((h) => `${h.f}×${h.n}`).join(', ')}`);
  }
  out.push('');

  // 所見
  out.push('## 所見（見つけた不具合とその決着）', '');
  out.push('行の形: `- <状態> S番号 | 重大度 | 何が起きるか（使う人から見て） | 場所 | 根拠（再現手順 → 原因 → 直し方 → 直った証拠）`');
  out.push(`状態: ${F_STATES.join(' / ')}（候補・再現済み・修正済みは未決着。終わるまでに 確認済み／仕様確認／見送り／誤検出 のどれかにする）`);
  out.push('');
  save(lp, out);
  console.log(`台帳を作りました: ${lp}`);
  console.log(`  A ファイル ${n} 行（計 ${totalLines} 行のコード等）/ D 環境 ${d} 行 / E 観点表 ${e} 行 を自動で入れました。`);
  console.log('  B（機能）と C（データの出入り）は自動では埋まりません。手がかりを見て add で列挙してください。');
  console.log(`  対象の種類: ${[t.web && 'Web画面', t.python && 'Python', t.node && 'Node', t.script && 'スクリプト', t.media && '動画・音声', t.server && 'サーバー', t.deploy && '公開設定あり', t.tests ? 'テストあり' : 'テストなし'].filter(Boolean).join(' / ')}`);
}

// ---------- add / mark / finding / fset ----------
function sectionBounds(lines, letter) {
  const start = lines.findIndex((l) => l.startsWith(`## ${letter}. `));
  if (start < 0) L.die(`台帳に ${letter} の節がありません。`);
  let end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  if (end < 0) end = lines.length;
  return { start, end };
}
function cmdAdd() {
  const letter = String(args._[0] || '').toUpperCase();
  const text = clean(args._[1]);
  if (!SECTIONS[letter] || !text) L.die('使い方: ledger.cjs add <A|B|C|D|E> "<対象>" [--size "<規模>"] --work <作業フォルダ>');
  const lp = ledgerPath(); const lines = load(lp);
  const { start, end } = sectionBounds(lines, letter);
  let max = 0; let lastRow = -1; let width = letter === 'A' ? 3 : 2;
  for (let i = start; i < end; i++) { const m = lines[i].match(ROW); if (m && m[2][0] === letter) { max = Math.max(max, Number(m[2].slice(1))); lastRow = i; width = m[2].length - 1; } }
  const id = letter + String(max + 1).padStart(width, '0');
  let at = lastRow >= 0 ? lastRow + 1 : end;
  if (lastRow < 0) { while (at > start + 1 && lines[at - 1].trim() === '') at--; }
  lines.splice(at, 0, `- [ ] ${id} | ${text} | ${clean(args.size)} | `);
  save(lp, lines);
  console.log(`${id} を追加: ${text}`);
}
function cmdMark() {
  const ids = expandIds(args._[0] || '', /^[A-E]\d{2,4}$/);
  const sym = SYMBOL[String(args._[1] || '').toLowerCase()];
  const ev = clean(args._[2]);
  if (!ids.length || sym === undefined) L.die('使い方: ledger.cjs mark <ID,ID-ID> <ok|ng|na|unk|todo> "<根拠>" --work <作業フォルダ>');
  if (sym !== ' ' && !ev) L.die('根拠が空です。何を実行・操作して何を見たか（対象外・確認不能なら理由）を書いてください。');
  if (sym === '!' && !/S\d{2,3}/.test(ev)) L.die('ng には所見番号（例: S03）を根拠に入れてください。先に finding で所見を登録します。');
  const lp = ledgerPath(); const lines = load(lp);
  const want = new Set(ids); const done = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(ROW);
    if (m && want.has(m[2])) { lines[i] = `- [${sym}] ${m[2]} | ${m[3]} | ${m[4]} | ${ev}`; done.push(m[2]); want.delete(m[2]); }
  }
  if (want.size) L.die(`台帳に無い ID: ${[...want].join(', ')}（何も書き換えていません）`);
  save(lp, lines);
  console.log(`${done.length} 行を [${sym}] に更新: ${done.length > 6 ? `${done[0]} … ${done[done.length - 1]}` : done.join(', ')}`);
}
function cmdFinding() {
  const sev = clean(args._[0]); const what = clean(args._[1]); const where = clean(args._[2]); const ev = clean(args._[3]);
  if (!['高', '中', '低'].includes(sev) || !what) L.die('使い方: ledger.cjs finding <高|中|低> "<何が起きるか>" "<場所>" ["<根拠>"] --work <作業フォルダ>');
  const lp = ledgerPath(); const lines = load(lp);
  let max = 0; for (const l of lines) { const m = l.match(FROW); if (m) max = Math.max(max, Number(m[2].slice(1))); }
  const id = `S${String(max + 1).padStart(2, '0')}`;
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
  lines.push(`- <候補> ${id} | ${sev} | ${what} | ${where} | ${ev}`, '');
  save(lp, lines);
  console.log(`${id} を登録（候補）: ${what}`);
}
function cmdFset() {
  const ids = expandIds(args._[0] || '', /^S\d{2,3}$/);
  const state = clean(args._[1]); const ev = clean(args._[2]);
  if (!ids.length || !F_STATES.includes(state)) L.die(`使い方: ledger.cjs fset <S01,S02-S04> <${F_STATES.join('|')}> "<根拠>" --work <作業フォルダ>`);
  if (state !== '候補' && !ev) L.die('根拠が空です。再現手順・原因・直し方・直った証拠（誤検出や見送りなら理由）を書いてください。');
  const sev = args.sev ? clean(args.sev) : null;
  if (sev && !['高', '中', '低'].includes(sev)) L.die('--sev は 高・中・低 のどれかです');
  const lp = ledgerPath(); const lines = load(lp);
  const want = new Set(ids); const done = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(FROW);
    if (m && want.has(m[2])) {
      const merged = m[6] && ev && !m[6].includes(ev) ? `${m[6]} ／【${state}】${ev}` : (ev ? `【${state}】${ev}` : m[6]);
      const newSev = sev || m[3];
      const sevNote = sev && sev !== m[3] ? `（重大度 ${m[3]}→${sev}）` : '';
      lines[i] = `- <${state}> ${m[2]} | ${newSev} | ${m[4]} | ${m[5]} | ${merged}${sevNote}`; done.push(m[2] + sevNote); want.delete(m[2]);
    }
  }
  if (want.size) L.die(`台帳に無い所見: ${[...want].join(', ')}（何も書き換えていません）`);
  save(lp, lines);
  console.log(`${done.join(', ')} → ${state}`);
}

// ---------- status ----------
function cmdStatus() {
  const lp = ledgerPath(); const lines = load(lp);
  const rows = []; const finds = [];
  for (const l of lines) {
    let m = l.match(ROW);
    if (m) { rows.push({ sym: m[1], id: m[2], what: m[3], ev: m[5].trim() }); continue; }
    m = l.match(FROW);
    if (m) finds.push({ state: m[1], id: m[2], sev: m[3], what: m[4], where: m[5], ev: m[6].trim() });
    else if (/^- \[.\] [A-E]\d|^- <.+> S\d/.test(l)) rows.push({ sym: '#', id: l.slice(0, 30), what: '行の形が崩れています', ev: '' });
  }
  const problems = [];
  console.log(`台帳: ${lp}\n`);
  for (const letter of Object.keys(SECTIONS)) {
    const rs = rows.filter((r) => r.id[0] === letter);
    const c = (s) => rs.filter((r) => r.sym === s).length;
    console.log(`  ${letter}: 全${String(rs.length).padStart(3)} 行  問題なし ${c('x')} / 不具合 ${c('!')} / 対象外 ${c('-')} / 確認不能 ${c('?')} / 未確認 ${c(' ')}   ${SECTIONS[letter].split('（')[0]}`);
    if (letter === 'B' && rs.length === 0) problems.push('B（機能・画面・コマンド）が1行もありません。使う人ができることを列挙してください。');
    if (letter === 'C' && rs.length === 0) problems.push('C（データの出入り）が1行もありません。保存・入出力・外部とのやりとりが本当に無いなら、その旨を1行 add して na にしてください。');
  }
  const broken = rows.filter((r) => r.sym === '#');
  if (broken.length) problems.push(`行の形が崩れているものが ${broken.length} 行あります（mark / add で書き直してください）: ${broken.map((b) => b.id).join(' ; ')}`);
  const todo = rows.filter((r) => r.sym === ' ');
  if (todo.length) problems.push(`未確認が ${todo.length} 行: ${todo.slice(0, 40).map((r) => r.id).join(', ')}${todo.length > 40 ? ' …' : ''}`);
  const noEv = rows.filter((r) => 'x!-?'.includes(r.sym) && !r.ev);
  if (noEv.length) problems.push(`根拠が空の行が ${noEv.length} 行: ${noEv.slice(0, 40).map((r) => r.id).join(', ')}`);
  const ngNoRef = rows.filter((r) => r.sym === '!' && !/S\d{2,3}/.test(r.ev));
  if (ngNoRef.length) problems.push(`不具合ありなのに所見番号が無い行: ${ngNoRef.map((r) => r.id).join(', ')}`);
  console.log(`\n  所見: ${finds.length} 件  ${F_STATES.map((s) => `${s} ${finds.filter((f) => f.state === s).length}`).join(' / ')}`);
  const badState = finds.filter((f) => !F_STATES.includes(f.state));
  if (badState.length) problems.push(`状態の書き方が違う所見: ${badState.map((f) => `${f.id}<${f.state}>`).join(', ')}`);
  const open = finds.filter((f) => F_OPEN.has(f.state));
  if (open.length) problems.push(`未決着の所見が ${open.length} 件: ${open.map((f) => `${f.id}<${f.state}>`).join(', ')}`);
  const noEvF = finds.filter((f) => !F_OPEN.has(f.state) && !f.ev);
  if (noEvF.length) problems.push(`根拠が空の所見: ${noEvF.map((f) => f.id).join(', ')}`);
  for (const f of finds) console.log(`    ${f.id} <${f.state}> [${f.sev}] ${f.what.slice(0, 70)}  @ ${f.where.slice(0, 50)}`);
  const unk = rows.filter((r) => r.sym === '?');
  if (unk.length) { console.log('\n  確かめられなかった行（報告で利用者に確認を頼む）:'); for (const r of unk) console.log(`    ${r.id} ${r.what.slice(0, 50)} — ${r.ev.slice(0, 90)}`); }
  if (problems.length) {
    console.log('\n判定: まだ終わっていません');
    for (const p of problems) console.log(`  - ${p}`);
    process.exit(1);
  }
  console.log('\n判定: 完了（未確認の行なし・根拠の空欄なし・所見はすべて決着）');
}

({ init: cmdInit, add: cmdAdd, mark: cmdMark, finding: cmdFinding, fset: cmdFset, status: cmdStatus }[cmd] || (() => L.die(`分からない命令です: ${cmd}（init / add / mark / finding / fset / status）`)))();
