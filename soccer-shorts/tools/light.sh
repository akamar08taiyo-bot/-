#!/bin/bash
# a copy of a finished film that fits a size limit (Google Drive connector: about 7 MB a file)      usage: tools/light.sh <film.mp4> <out.mp4> [MB 6.55]
i="$1"; o="$2"; m=${3:-6.55}; L=$(mktemp -u); d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$i"); w=$(ffprobe -v error -select_streams v -show_entries stream=width -of csv=p=0 "$i" | tr -d ,)
if [ "$w" -gt 1100 ]; then s=768:432; a=40; else s=540:960; a=56; fi; v=$(python3 -c "print(int($m*8e3/$d-$a-4))")
c="-c:v libx264 -preset slow -tune animation -b:v ${v}k -pix_fmt yuv420p -vf scale=$s:flags=lanczos -g 250 -passlogfile $L"
ffmpeg -v error -y -i "$i" $c -pass 1 -an -f null /dev/null && ffmpeg -v error -y -i "$i" $c -pass 2 -c:a aac -b:a ${a}k -movflags +faststart "$o"; rm -f "$L"*; echo "$v kbps, $(stat -c %s "$o") bytes"
