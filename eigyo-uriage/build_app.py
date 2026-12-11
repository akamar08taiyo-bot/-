# 1ファイルの index.html を組み立てる：python3 build_app.py <出力のindex.html> [test]（test＝ログインを飛ばす試験用）
# 本体（app-main.html の main）は type="text/x-taiyo-main" に入れて、ログインと資料の読み込みのあとで boot.js が動かす
import sys, datetime
out = sys.argv[1]; test = len(sys.argv) > 2 and sys.argv[2] == 'test'
code = open('app-main.html', encoding='utf8').read()
i = code.index('<script>\nconst DATA'); j = code.index('</script>', i)
head, main, tail = code[:i], code[i + len('<script>\n'):j], code[j + len('</script>'):]
assert '</script' not in main
rd = lambda f: open(f, encoding='utf8').read()
build = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
boot = rd('boot.js').replace("'__BUILD__'", repr(build))
imp = '\n'.join(rd(f) for f in ['importer.js', 'importer2.js', 'importer3.js', 'importer4.js', 'importer5.js', 'importer6.js', 'importer7.js'])
for s in (boot, imp, rd('empty.js')): assert '</script' not in s
head = head.replace('<!doctype html><html><head>', '<!doctype html><html lang="ja"><head>' + ('<script>window.__TAIYO_TEST=1;</script>' if test else ''), 1)
html = (head + '<script>\n' + rd('empty.js') + '\n</script>\n<script>\n' + imp + '\n</script>\n'
        + '<script type="text/x-taiyo-main" id="mainCode">\n' + main + '\nwindow.__TAIYO_MAIN_OK = true;\n</script>\n'
        + '<script>\n' + boot + '\n</script>' + tail)
open(out, 'w', encoding='utf8').write(html)
if not test: open(out.rsplit('/', 1)[0] + '/version.json' if '/' in out else 'version.json', 'w').write('{"build":"%s"}\n' % build)
print(out, len(html), build)
