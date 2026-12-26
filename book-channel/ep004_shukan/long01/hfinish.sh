#!/bin/sh
# 本編の仕上げ：区間をつないで音を合わせる → 大きい版と携帯版を同時に
A="-f concat -safe 0 -i tmp/hfull/segs.txt -i tmp/hmix.wav -map 0:v -map 1:a -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -af alimiter=limit=0.72:level=false -c:a aac -shortest -movflags +faststart"
ffmpeg -y -v error $A -c:v libx264 -preset veryfast -crf 18 -maxrate 12M -bufsize 24M -b:a 256k $1.mp4 &
ffmpeg -y -v error $A -vf scale=1280:720:flags=lanczos -c:v libx264 -preset veryfast -crf 23 -b:a 160k $1_phone.mp4 &
wait; echo done
