#!/bin/bash
# bookcopy_long.sh <master> <cover.jpg> <out>: the version to book: under 300 MB, the cover picture in its last 0.2 s
cd "$(dirname "$0")/.."
n=$(ffprobe -v error -select_streams v -show_entries stream=nb_frames -of csv=p=0 "$1" | tr -d ,)
nice ffmpeg -v error -y -threads 2 -i "$1" -loop 1 -framerate 30 -t 0.2 -i "$2" -filter_complex "[0:v]setsar=1,format=yuv420p[a];[1:v]scale=1920:1080:flags=lanczos:out_color_matrix=bt601:out_range=tv,setsar=1,format=yuv420p[b];[a][b]concat=n=2:v=1[o]" -map "[o]" -map 0:a -force_key_frames "expr:eq(n,$n)" -c:v libx264 -preset faster -crf 18 -maxrate 14M -bufsize 24M -c:a copy -movflags +faststart "$3" && echo "$3 cover at $(python3 -c "print(round($n/30*1000+100))") ms, $(stat -c %s "$3") bytes"
