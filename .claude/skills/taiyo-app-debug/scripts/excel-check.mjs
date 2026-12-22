// 「📗 Excelで保存」で出る全部のファイルを開いて、開けない値（undefined・NaN・#REF! など）・ファイル名・シートの数を見る。
// usage: node excel-check.mjs <サイト> <出力フォルダ> kanda,kouiki   （リポジトリの中で動かす。fflate を使う）
import {mkdirSync, readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {finish, insurer, launch, sample, SIZES} from './lib.mjs';

const {unzipSync, strFromU8} = createRequire(process.cwd() + '/package.json')('fflate');
const [site, out, list] = process.argv.slice(2);
if (!list) throw new Error('usage: node excel-check.mjs <サイト> <出力> <保険者,…>');
mkdirSync(out, {recursive: true});
const BAD = />[^<]{0,30}(undefined|NaN|\[object|Invalid Date|#REF!|#NAME\?|#VALUE!|Infinity)[^<]{0,20}</g;
// 役所の原本にもともとある、こわれた「名前の定義」（xl/workbook.xml の #REF!。表では使っていない）。原本のまま残す決まりなので数えない
const original = (file, text) => file === 'xl/workbook.xml' && /#REF!/.test(text);

const browser = await launch();
const found = [];
for (const ins of list.split(',')) {
  const {page, ctx} = await sample(browser, site, {...SIZES.pc, acceptDownloads: true});
  await insurer(page, ins);
  // 特定福祉用具の書類も選べるように、一度そのタブを開いておく
  await page.getByRole('tab', {name: '🛁 特定福祉用具申請書'}).click();
  await page.frameLocator('iframe[data-tokutei]').locator('button').first().waitFor();
  await page.waitForTimeout(900);
  const got = [];
  page.on('download', (d) => got.push(d));
  await page.getByRole('button', {name: '📗 Excelで保存'}).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.waitFor();
  for (const c of await dlg.getByRole('checkbox').all()) if ((await c.isEnabled()) && !(await c.isChecked())) await c.check();
  await dlg.getByRole('button', {name: /つ保存する/}).click();
  await dlg.waitFor({state: 'detached', timeout: 40000}).catch(() => found.push(`${ins} 保存の画面が閉じない`));
  await page.waitForTimeout(500);
  if (!got.length) found.push(`${ins} 1つも保存されない`);
  for (const d of got) {
    const name = d.suggestedFilename();
    const file = `${out}/${ins}-${name}`;
    await d.saveAs(file);
    if (!/\.xlsx$/.test(name)) {
      console.log(`${ins} ${name}`);
      continue;
    }
    const zip = unzipSync(new Uint8Array(readFileSync(file)));
    const ng = Object.entries(zip).flatMap(([n, u]) => (/\.xml$/.test(n) ? (strFromU8(u).match(BAD) ?? []).filter((m) => !original(n, m)).map((m) => `${n} ${m}`) : []));
    console.log(`${ins} ${name} ${Object.keys(zip).filter((n) => /worksheets\/sheet/.test(n)).length}枚 ${ng.length ? 'NG' : 'OK'}`);
    if (ng.length) found.push(`${ins} ${name} ${ng.slice(0, 3).join(' | ')}`);
  }
  await ctx.close();
}
await finish(browser, `Excel ${list}`, found);
