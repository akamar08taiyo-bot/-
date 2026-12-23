# 声の見本を1本にまとめる: python3 voicereal.py [組み合わせ.json] のあとで sh voicereal.sh 場所 出力 A B C …
# 例: sh voicereal.sh tmp/voicenama out/sample_voice_nama.mp4 A B C D   （札は 場所/A.png、1つ約60秒）
set -e
D=$1; O=$2; shift 2
for k in "$@"; do rm -rf $D/$k; WARP=$D/$k.json OUT=$D/$k S=.667 node render.js video; done
for k in "$@"; do (cd $D/$k && ffmpeg -v error -y -f concat -i segs.txt -i ../$k.png -i ../$k.wav -filter_complex "[0:v]scale=720:1280:flags=lanczos[v];[v][1:v]overlay=0:1080,format=yuv420p[o];[2:a]alimiter=limit=0.72:level=false,aresample=48000,aformat=channel_layouts=stereo[a]" -map "[o]" -map "[a]" -r 24 -c:v libx264 -preset fast -crf 17 -c:a pcm_s16le -shortest ../$k.mkv) & done; wait
I=""; F=""; n=0; for k in "$@"; do I="$I -i $D/$k.mkv"; F="$F[$n:v][$n:a]"; n=$((n+1)); done
ffmpeg -v error -y $I -filter_complex "${F}concat=n=$n:v=1:a=1[v][a]" -map "[v]" -map "[a]" -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -c:a aac -b:a 256k -movflags +faststart $O
echo DONE
