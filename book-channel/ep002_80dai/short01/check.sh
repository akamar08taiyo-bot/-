# 使い方: sh check.sh 出力名 区間番号...  区間の動画から一覧画像を作る（区間は2.5秒ずつ）
o=$1; shift; for i in "$@"; do (ffmpeg -v error -y -i tmp/seg$i.mp4 -vf "fps=4.8,scale=170:-1,tile=12x1" -frames:v 1 tmp/k$i.png) & done; wait
l=""; n=0; for i in "$@"; do l="$l -i tmp/k$i.png"; n=$((n+1)); done; ffmpeg -v error -y $l -filter_complex "vstack=$n" tmp/$o.png
