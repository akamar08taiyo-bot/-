#!/bin/sh
# 書き出しの最後：映像と音を合わせる（short01 の中で実行）
ffmpeg -y -loglevel error -i tmp/video.mp4 -i tmp/mix.wav -c:v libx264 -preset fast -crf 19 -maxrate 10M -bufsize 20M -c:a aac -b:a 192k -shortest -movflags +faststart ../out/ep001_short01.mp4
