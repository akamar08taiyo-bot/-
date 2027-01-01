#!/bin/bash
# booking encode of a Short: bookcopy_short.sh <master> <out>
cd "$(dirname "$0")/.."
nice -n 12 ffmpeg -v error -y -threads 2 -i "$1" -c:v libx264 -preset faster -crf 18 -maxrate 16M -bufsize 24M -pix_fmt yuv420p -c:a copy -movflags +faststart "$2.tmp.mp4" </dev/null && mv "$2.tmp.mp4" "$2" && echo "done $2 $(stat -c %s "$2")"
