# sh sheet.sh 出力名 区間番号... : D(既定 tmp/full) の区間から一覧画像。できている区間だけ並べる
D=${D:-tmp/full}; o=$1; shift; l=""; n=0; for i in "$@"; do ffmpeg -v quiet -y -i $D/seg$i.mp4 -vf "fps=4.8,scale=170:-1,tile=12x1" -frames:v 1 $D/k$i.png && l="$l -i $D/k$i.png" && n=$((n+1)); done; ffmpeg -v error -y $l -filter_complex "vstack=$n" $D/$o.png; echo $n
