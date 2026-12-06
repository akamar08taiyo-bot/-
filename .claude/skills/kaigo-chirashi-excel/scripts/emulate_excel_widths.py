#!/usr/bin/env python3
"""確認用：列幅を少し狭くした写しを作る（この環境の表計算ソフトは、Excelより列を約6%広く描くため。
狭くした写しを描画すると、Excelで見たときと同じ幅関係になる）。  使い方: in.xlsx out.xlsx"""
import re
import sys
import zipfile

FACTOR = 0.945
src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(src) as zin, zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zout:
    for item in zin.infolist():
        data = zin.read(item.filename)
        if re.match(r"xl/worksheets/sheet\d+\.xml", item.filename):
            xml = data.decode("utf-8")
            xml = re.sub(r'(<col [^>]*?\bwidth=")([0-9.]+)(")', lambda m: m.group(1) + f"{float(m.group(2)) * FACTOR:.4f}" + m.group(3), xml)
            data = xml.encode("utf-8")
        zout.writestr(item, data)
