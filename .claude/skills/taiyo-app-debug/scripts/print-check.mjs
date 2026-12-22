// 印刷を PDF にして調べる：ページ数・空白のページ・紙の端の切れ・おかしな文字・印刷のあと画面が元に戻るか。
// 印刷するページは全部選ぶ。PDF と小さな画像も残す（目でも見る）。poppler-utils（pdftoppm・pdftotext）と python3 の Pillow が要る。
// usage: node print-check.mjs <サイト> <出力フォルダ> jutaku kanda,yukuhashi  ／  tokutei 行橋市,苅田町
import {execFileSync} from 'node:child_process';
import {mkdirSync, writeFileSync} from 'node:fs';
import {finish, insurer, launch, open, sample, SIZES} from './lib.mjs';

const [site, out, app, list] = process.argv.slice(2);
if (!list || !/^(jutaku|tokutei)$/.test(app)) throw new Error('usage: node print-check.mjs <サイト> <出力> jutaku|tokutei <保険者,…>');
mkdirSync(out, {recursive: true});
const PY = `
import glob, os, subprocess, sys
from PIL import Image
f = sys.argv[1]
for x in glob.glob(f + '-*.png'): os.remove(x)
subprocess.run(['pdftoppm', '-r', '40', '-png', f, f], check=True)
text = subprocess.run(['pdftotext', '-layout', f, '-'], capture_output=True, text=True).stdout
ng = ['文字 ' + w for w in ('undefined', 'NaN', '[object', 'Invalid Date') if w in text]
pages = sorted(glob.glob(f + '-*.png'))
for i, x in enumerate(pages, 1):
    g = Image.open(x).convert('L')
    box = g.point(lambda v: 255 if v < 200 else 0).getbbox()
    if not box: ng.append(f'{i}ページ目が空白')
    elif box[0] <= 1 or box[2] >= g.width - 1 or box[1] <= 1 or box[3] >= g.height - 1: ng.append(f'{i}ページ目が紙の端まで')
print(len(pages), '|', ' / '.join(ng))
`;
const browser = await launch();
const found = [];

async function print(page, name, button, file) {
  const b = page.getByRole('button', {name: button}).first();
  if (!(await b.isVisible().catch(() => false)) || !(await b.isEnabled())) return console.log(`${name} 印刷ボタンなし・押せない`);
  await b.click();
  await page.waitForTimeout(500);
  const view = page.locator('.print-overlay, .print-root').first();
  // 「このまま印刷しますか？」などを聞かれたら進める
  const go = page.getByRole('dialog').getByRole('button', {name: /(印刷|しない|いいえ|このまま)/}).first();
  if (!(await view.isVisible().catch(() => false)) && (await go.isVisible().catch(() => false))) await go.click();
  if (!(await view.waitFor({timeout: 8000}).then(() => true, () => false))) return found.push(`${name} 印刷イメージが出ない`);
  const picks = page.getByRole('group', {name: '印刷するページ'}).getByRole('checkbox');
  const n = await picks.count();
  for (let i = 0; i < n; i++) if (!(await picks.nth(i).isChecked())) await picks.nth(i).check();
  await page.waitForTimeout(1200);
  const pdf = `${out}/${file}.pdf`;
  writeFileSync(pdf, await page.pdf({printBackground: true, preferCSSPageSize: true}));
  const [pages, ng] = execFileSync('python3', ['-I', '-c', PY, pdf], {encoding: 'utf8'}).trim().split('|').map((s) => s.trim());
  console.log(`${name} ${pages}ページ ${ng || 'OK'}`);
  if (ng) found.push(`${name} ${ng}`);
  if (n && Number(pages) !== n) found.push(`${name} 選んだのは${n}枚、印刷は${pages}ページ`);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  const close = page.locator('.print-toolbar').getByRole('button', {name: /(戻る|閉じる|やめる)/}).first();
  if (await close.isVisible().catch(() => false)) await close.click();
  await page.waitForTimeout(300);
  if (await page.locator('.print-overlay').count()) found.push(`${name} 印刷イメージが閉じない`);
}
async function jutaku(ins) {
  const {page, ctx} = await sample(browser, site, SIZES.pc);
  await insurer(page, ins);
  for (const [tab, button, f] of [
    ['📝 住宅改修申請書', '🖨 申請書を印刷', 'shinsei'],
    ['📋 工事見積書', '🖨 見積書を印刷', 'mitsumori'],
    ['📄 理由書', '🖨 理由書を印刷', 'riyusho'],
  ]) {
    await page.getByRole('tab', {name: tab}).click();
    await page.waitForTimeout(700);
    await print(page, `${ins} ${tab}`, button, `${ins}-${f}`);
  }
  await ctx.close();
}
async function tokutei(name) {
  const {page, ctx} = await open(browser, site, SIZES.pc, {path: 'tokutei/index.html'});
  await page.getByRole('button', {name: '＋ ' + name, exact: true}).click();
  await page.waitForTimeout(600);
  // 架空の値だけ
  for (const [label, v] of [['お客様名', '見本 花子'], ['商品名', 'シャワーチェア 見本A'], ['品番', 'SC-01'], ['メーカー', '見本工業']]) {
    const box = page.getByLabel(label, {exact: true}).first();
    if (await box.count()) await box.fill(v).catch(() => {});
  }
  for (const [tab, button, f] of [[/申請書/, '🖨 申請書を印刷', 'shinsei'], [/見積もり/, '🖨 見積書を印刷', 'mitsumori']]) {
    const t = page.getByRole('tab', {name: tab}).first();
    if (await t.count()) await t.click();
    await page.waitForTimeout(600);
    await print(page, `${name} ${button.slice(3)}`, button, `tokutei-${name}-${f}`);
  }
  await ctx.close();
}
await Promise.all(list.split(',').map((x) => (app === 'jutaku' ? jutaku(x) : tokutei(x)).catch((e) => found.push(`${x} 止まった：${e.message.split('\n')[0]}`))));
await finish(browser, `印刷 ${app} ${list}`, found);
