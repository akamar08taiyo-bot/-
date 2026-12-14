# Word → docx →（グリッドは残す）請求書の見出しの前で改ページ → PDF
import os, re, subprocess, sys, zipfile
work = os.path.abspath('w')
IPA = 'file://' + os.path.join(work, 'ipa')
for name in ('seikyu', 'shodaku'):
    zin = zipfile.ZipFile(os.path.join(work, name + '.docx')); g = os.path.join(work, name + '-g.docx'); zout = zipfile.ZipFile(g, 'w', zipfile.ZIP_DEFLATED)
    for item in zin.infolist():
        data = zin.read(item.filename)
        if item.filename == 'word/document.xml' and name == 'seikyu':
            t = data.decode()
            ps = list(re.finditer(r'<w:p[ >].*?</w:p>', t, re.S))
            hit = [m for m in ps if '第' in re.sub(r'<[^>]+>', '', m.group(0)) and '７号様式' in re.sub(r'<[^>]+>', '', m.group(0))]
            print('hit', len(hit), [re.sub(r'<[^>]+>', '', m.group(0)) for m in hit])
            m = hit[0]; p = m.group(0)
            p2 = p.replace('<w:pPr>', '<w:pPr><w:pageBreakBefore/>', 1) if '<w:pPr>' in p else re.sub(r'(<w:p[^>]*>)', r'\1<w:pPr><w:pageBreakBefore/></w:pPr>', p, 1)
            t = t[:m.start()] + p2 + t[m.end():]
            data = t.encode()
        zout.writestr(item, data)
    zout.close()
    subprocess.run(['soffice', f'-env:UserInstallation={IPA}', '--headless', '--convert-to', 'pdf', '--outdir', work, g], check=True, timeout=300, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
