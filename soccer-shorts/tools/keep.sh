#!/bin/bash
# keep.sh <scene> <out.mp4> <w> <h> [PAR]: (re)start a long render that a restart of the machine stopped; finished parts stay
cd "$(dirname "$0")/.."; [ -f "$2" ] && { echo "done already"; exit; }
pgrep -f "render.cjs $1 video $2 " >/dev/null && { echo "running: $(tail -1 ${2%.mp4}.log)"; exit; }
Q="en=1" PAR=${5:-3} CHUNK=60 CRF=17 PRESET=medium RESUME=1 setsid nohup node tools/render.cjs $1 video $2 $3 $4 > ${2%.mp4}.log 2>&1 < /dev/null &
echo started
