#!/bin/sh
# sh sheet.sh 0.0,0.6,... 4x3 → tmp/sheet.jpg
rm -f tmp/st/*; S=${S:-.4} node render.cjs stills "$1" && montage tmp/st/*.jpg -tile $2 -geometry +4+4 -background '#222' tmp/sheet.jpg && identify tmp/sheet.jpg
