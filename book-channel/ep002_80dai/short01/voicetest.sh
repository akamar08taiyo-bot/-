# 声の見本を1本にまとめる: sh voicetest.sh  （先に python3 voicetest.py と、WARP=tmp/vt/A.json OUT=tmp/vt/A node render.js video をA/B/Cで）
set -e
for k in A B C; do (cd tmp/vt/$k && ffmpeg -v error -y -f concat -i segs.txt -i ../$k.png -i ../$k.wav -filter_complex "[0:v]scale=720:1280:flags=lanczos[v];[v][1:v]overlay=0:1100,format=yuv420p[o];[2:a]alimiter=limit=0.70:level=false,aresample=48000,aformat=channel_layouts=stereo[a]" -map "[o]" -map "[a]" -r 24 -c:v libx264 -preset fast -crf 19 -c:a pcm_s16le -shortest ../$k.mkv) & done; wait
ffmpeg -v error -y -i tmp/vt/A.mkv -i tmp/vt/B.mkv -i tmp/vt/C.mkv -filter_complex "[0:v][0:a][1:v][1:a][2:v][2:a]concat=n=3:v=1:a=1[v][a]" -map "[v]" -map "[a]" -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -c:a aac -b:a 224k -movflags +faststart out/voice_sample.mp4
ffprobe -v error -show_entries stream=codec_name,width,height,duration -of csv=p=0 out/voice_sample.mp4
ffmpeg -hide_banner -nostats -i out/voice_sample.mp4 -af ebur128=peak=true -f null - 2>&1 | grep -E "I:|Peak:" | tail -2
ffmpeg -v error -y -i out/voice_sample.mp4 -vf "fps=0.9,scale=216:-1,tile=12x3" -frames:v 1 tmp/vt/sheet.png
