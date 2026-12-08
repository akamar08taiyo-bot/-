# 使い方: python3 -I form-compare.py <原本の xltx/xlsx> <アプリで書いた xlsx> [シート名…]（2026-12-08。「原本の形を最優先」の確かめ）
# 原本（テンプレート）と書き込んだあとの xlsx をくらべる：シートの印刷設定・列の幅・行の高さ・結合、原本の字の欄の文字・大きさ、
# 書き込んだ欄の字の大きさ（原本の欄の大きさからの変化）・折り返し・縮小・改行
import sys, zipfile, re, html
def load(p):
    z = zipfile.ZipFile(p); n = set(z.namelist())
    rd = lambda k: z.read(k).decode('utf8') if k in n else ''
    wb = rd('xl/workbook.xml'); rels = rd('xl/_rels/workbook.xml.rels')
    sheets = {}
    for name, rid in re.findall(r'<sheet\b[^>]*?name="([^"]+)"[^>]*?r:id="([^"]+)"', wb):
        t = re.search(r'Id="%s"[^>]*Target="([^"]+)"' % rid, rels) or re.search(r'Target="([^"]+)"[^>]*Id="%s"' % rid, rels)
        path = 'xl/' + t.group(1).lstrip('/').replace('xl/', '', 1)
        sheets[html.unescape(name)] = rd(path)
    ss = [ ''.join(re.findall(r'<t[^>]*>(.*?)</t>', si, re.S)) for si in re.findall(r'<si>(.*?)</si>', rd('xl/sharedStrings.xml'), re.S)]
    st = rd('xl/styles.xml')
    fonts = re.findall(r'<font\b[^>]*>.*?</font>|<font/>', re.search(r'<fonts[^>]*>(.*?)</fonts>', st, re.S).group(1), re.S)
    xfs = re.findall(r'<xf\b[^>]*/>|<xf\b.*?</xf>', re.search(r'<cellXfs[^>]*>(.*?)</cellXfs>', st, re.S).group(1), re.S)
    dn = dict((html.unescape(a), b) for a, b in re.findall(r'<definedName[^>]*name="(_xlnm\.Print_Area)"[^>]*>([^<]*)<', wb))
    pa = re.findall(r'<definedName([^>]*)>([^<]*)</definedName>', wb)
    return dict(sheets=sheets, ss=ss, fonts=fonts, xfs=xfs, pa=[(a,b) for a,b in pa if 'Print_Area' in a])
def style(b, s):
    xf = b['xfs'][s] if s < len(b['xfs']) else ''
    f = int((re.search(r'fontId="(\d+)"', xf) or [0,0])[1]) if 'fontId' in xf else 0
    font = b['fonts'][f] if f < len(b['fonts']) else ''
    sz = (re.search(r'<sz val="([\d.]+)"', font) or [None, '?'])[1]
    al = (re.search(r'<alignment([^>]*)/?>', xf) or [None, ''])[1]
    wrap = bool(re.search(r'wrapText="(1|true)"', al)); shrink = bool(re.search(r'shrinkToFit="(1|true)"', al))
    return dict(sz=sz, wrap=wrap, shrink=shrink)
def cells(b, xml):
    out = {}
    for m in re.finditer(r'<c r="([A-Z]+\d+)"([^>]*?)(?:/>|>(.*?)</c>)', xml, re.S):
        ref, attrs, body = m.group(1), m.group(2), m.group(3) or ''
        s = int((re.search(r'\ss="(\d+)"', attrs) or [0, 0])[1])
        t = (re.search(r'\st="(\w+)"', attrs) or [0, ''])[1]
        f = re.search(r'<f[^>]*>(.*?)</f>', body, re.S)
        v = re.search(r'<v>(.*?)</v>', body, re.S)
        if t == 's' and v: val = b['ss'][int(v.group(1))]
        elif t == 'inlineStr': val = ''.join(re.findall(r'<t[^>]*>(.*?)</t>', body, re.S))
        else: val = v.group(1) if v else ''
        out[ref] = dict(s=s, val=html.unescape(val), f=f.group(1) if f else None)
    return out
def sheetinfo(xml):
    g = lambda tag: (re.search(r'<%s\b[^>]*/?>' % tag, xml) or [''])[0]
    rows = dict(re.findall(r'<row r="(\d+)"[^>]*?\sht="([\d.]+)"', xml))
    cols = re.findall(r'<col\b[^>]*/>', xml)
    colw = [(re.search(r'min="(\d+)"', c).group(1), re.search(r'max="(\d+)"', c).group(1), (re.search(r'width="([\d.]+)"', c) or [0,''])[1]) for c in cols]
    merges = set(re.findall(r'<mergeCell ref="([^"]+)"', xml))
    norm = lambda s: re.sub(r'\s+(r:id|horizontalDpi|verticalDpi|copies|useFirstPageNumber|firstPageNumber|blackAndWhite|draft|cellComments|pageOrder)="[^"]*"', '', s)
    return dict(page=norm(g('pageSetup')), margins=g('pageMargins'), fit=g('pageSetUpPr'), rows=rows, cols=colw, merges=merges, breaks=re.findall(r'<brk id="(\d+)"', xml))
def main(a, b, only=None):
    A, B = load(a), load(b)
    for name in A['sheets']:
        if only and name not in only: continue
        if name not in B['sheets']: print(f'  [{name}] シートがない'); continue
        xa, xb = A['sheets'][name], B['sheets'][name]
        ia, ib = sheetinfo(xa), sheetinfo(xb)
        rep = []
        for k in ('page', 'margins', 'fit'):
            if ia[k] != ib[k]: rep.append(f'印刷設定 {k}: {ia[k]} → {ib[k]}')
        if ia['breaks'] != ib['breaks']: rep.append(f'改ページ: {ia["breaks"]} → {ib["breaks"]}')
        if ia['cols'] != ib['cols']: rep.append('列の幅が変わった')
        rd = [(r, ia['rows'].get(r), ib['rows'].get(r)) for r in sorted(set(ia['rows']) | set(ib['rows']), key=int) if ia['rows'].get(r) != ib['rows'].get(r)]
        if rd: rep.append('行の高さ: ' + ', '.join(f'{r}行 {x}→{y}' for r, x, y in rd[:12]) + (' …' if len(rd) > 12 else ''))
        if ia['merges'] != ib['merges']: rep.append(f'結合: なくなった {sorted(ia["merges"]-ib["merges"])[:8]} 増えた {sorted(ib["merges"]-ia["merges"])[:8]}')
        ca, cb = cells(A, xa), cells(B, xb)
        for ref in sorted(set(ca) | set(cb), key=lambda r: (int(re.sub(r'\D', '', r)), len(re.sub(r'\d', '', r)), r)):
            x, y = ca.get(ref), cb.get(ref)
            if not y: continue
            sa = style(A, x['s']) if x else None; sb = style(B, y['s'])
            fixed = x and x['val'] and not x['f']
            changed = (x['val'] if x else '') != y['val'] or (x and x['f'] != y['f'])
            if fixed and changed and not y['f']:
                rep.append(f'原本の字が変わった {ref}: {x["val"][:30]!r} → {y["val"][:30]!r}')
            if sa and (sa['sz'] != sb['sz']):
                kind = '原本の字' if fixed and not changed else '書いた字'
                rep.append(f'{kind}の大きさ {ref}: {sa["sz"]}pt → {sb["sz"]}pt  {y["val"][:24]!r}')
            if sa and sb['wrap'] and not sa['wrap']: rep.append(f'折り返しを足した {ref}: {y["val"][:24]!r}')
            if sa and sb['shrink'] and not sa['shrink']: rep.append(f'縮小して全体を表示を足した {ref}: {y["val"][:24]!r}')
            if changed and '\n' in y['val'] and not (x and '\n' in x['val']): rep.append(f'改行を入れた {ref}: {y["val"][:40]!r}')
        if rep:
            print(f'  [{name}]'); [print('    ' + r) for r in rep]
if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3:] or None)
