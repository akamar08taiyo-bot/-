#!/bin/sh
# 区間をつないで音を合わせる → 1920x1080 と、携帯用 1280x720
D=${D:-tmp/full}; I="-f concat -safe 0 -i $D/segs.txt -i tmp/mix.wav -map 0:v -map 1:a -shortest -pix_fmt yuv420p -af alimiter=limit=0.72:level=false -c:a aac -movflags +faststart"
ffmpeg -y -v error $I -c:v libx264 -preset fast -crf 19 -maxrate 12M -bufsize 24M -b:a 256k ${O:-out/long01_open.mp4} &
ffmpeg -y -v error $I -vf scale=1280:720:flags=lanczos -c:v libx264 -preset fast -crf 27 -tune animation -b:a 128k ${P:-out/long01_open_phone.mp4} &
wait
