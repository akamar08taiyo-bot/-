import re,subprocess,sys
# 使い方: python3 -I kanren.py ショートID … → 関連動画（ショートの画面に出る、押せるリンク）の行き先を出す
for v in sys.argv[1:]:
    t=subprocess.run(['curl','-sL','-A','Mozilla/5.0','-H','Accept-Language: ja',f'https://www.youtube.com/shorts/{v}'],capture_output=True,text=True,errors='ignore').stdout
    m=re.search(r'"(\w*[vV]iewModel)":\{"onTap":\{"innertubeCommand":\{"clickTrackingParams":"[^"]*","commandMetadata":\{"webCommandMetadata":\{"url":"/watch\?v=([\w-]{11})".{0,600}?"accessibilityText":"([^"]*)"',t)
    ti=re.search(r'<title>(.*?)</title>',t)
    print(v,len(t),(ti[1][:40] if ti else '題名なし'),'→',m.groups() if m else 'なし')
