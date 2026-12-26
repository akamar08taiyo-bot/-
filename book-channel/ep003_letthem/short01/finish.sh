#!/bin/sh
# 区間をつないで音を合わせる → O（1080x1920）と P（携帯用 720x1280）
ffmpeg -y -v error -f concat -safe 0 -i ${D:-tmp/full}/segs.txt -i tmp/mix.wav -map 0:v -map 1:a -c:v libx264 -preset fast -crf 19 -maxrate 12M -bufsize 24M -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -af alimiter=limit=0.72:level=false -c:a aac -b:a 256k -shortest -movflags +faststart ${O:-out/ep003_letthem_short01.mp4}
ffmpeg -y -v error -i ${O:-out/ep003_letthem_short01.mp4} -vf scale=720:1280:flags=lanczos -c:v libx264 -preset medium -crf 22 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart ${P:-out/ep003_letthem_short01_phone.mp4}
