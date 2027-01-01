#!/bin/sh
# 書き出しの最後：区間をつないで、音を合わせる（short01 の中で実行）
ffmpeg -y -v error -f concat -safe 0 -i ${D:-tmp/full}/segs.txt -i tmp/mix.wav -map 0:v -map 1:a -c:v libx264 -preset fast -crf 21 -maxrate 12M -bufsize 24M -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -af alimiter=limit=0.72:level=false -c:a aac -b:a 256k -shortest -movflags +faststart ${O:-out/ep002_80dai_short01_v3.mp4}
