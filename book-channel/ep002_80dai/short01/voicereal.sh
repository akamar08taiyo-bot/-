# 声の見本を1本にまとめる: python3 voicereal.py のあとで sh voicereal.sh
set -e
for k in A B C; do rm -rf tmp/vr/$k; WARP=tmp/vr/$k.json OUT=tmp/vr/$k S=.667 node render.js video; done
for k in A B C; do (cd tmp/vr/$k && ffmpeg -v error -y -f concat -i segs.txt -i ../$k.png -i ../$k.wav -filter_complex "[0:v]scale=720:1280:flags=lanczos[v];[v][1:v]overlay=0:1080,format=yuv420p[o];[2:a]alimiter=limit=0.72:level=false,aresample=48000,aformat=channel_layouts=stereo[a]" -map "[o]" -map "[a]" -r 24 -c:v libx264 -preset fast -crf 17 -c:a pcm_s16le -shortest ../$k.mkv) & done; wait
ffmpeg -v error -y -i tmp/vr/A.mkv -i tmp/vr/B.mkv -i tmp/vr/C.mkv -filter_complex "[0:v][0:a][1:v][1:a][2:v][2:a]concat=n=3:v=1:a=1[v][a]" -map "[v]" -map "[a]" -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -c:a aac -b:a 256k -movflags +faststart out/sample_ojii_obaa.mp4
echo DONE
