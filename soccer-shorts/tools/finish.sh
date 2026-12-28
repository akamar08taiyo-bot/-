#!/bin/bash
# finish.sh <scene> <video> <master> <phone copy> [tile size] [columns x rows]: sound, join, check, phone copy, contact sheet
cd "$(dirname "$0")/.."; set -e
nice python3 tools/mix.py $1 work/audio work/out/$1.wav | tail -3
nice ffmpeg -v error -y -i $2 -i work/out/$1.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -shortest -movflags +faststart $3
nice python3 tools/check_video.py $1 $3 | grep -v "jump at" | tail -12
nice ffmpeg -v error -y -threads 2 -i $3 -c:v libx264 -preset veryfast -crf 21 -maxrate 7M -bufsize 14M -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart "$4"
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$4")
nice ffmpeg -v error -y -threads 2 -i "$4" -vf "fps=48/$D,scale=${5:-216:384},tile=${6:-12x4}" -frames:v 1 $3.jpg
echo done $D
