#!/bin/sh
# 見積書・請求書アプリのブラウザのテストを全部動かす（serve.mjs で http://localhost:5190 を配信しているあいだに。1本ずつなので長い。急ぐときは番号（PORT）と出力フォルダを分けて 3 本まで並べる）。
# usage: node serve.mjs <サイト> sh run-e2e.sh <出力フォルダ> [リポジトリ（既定 /home/user/-）]
# e2e-years.mjs は、サイトの years-demo/ に build:years のビルドを置いておく
# e2e-makercatalog.mjs は、サイトの jutaku-mitsumori/catalog/ にカタログのページの絵（リポジトリの catalog-yazaki/*.jpg・catalog-toto/*.jpg・catalog-matsu6/*.jpg）を置いておく
OUT=${1:?出力フォルダ}
REPO=${2:-/home/user/-}
mkdir -p "$OUT"
cd "$REPO" || exit 1
FAIL=0
for t in "e2e.mjs http://localhost:5190/sasaoka/index.html" "e2e-settings.mjs http://localhost:5190/sasaoka/index.html" \
  "e2e-sheet.mjs http://localhost:5190" "e2e-estimate.mjs http://localhost:5190" "e2e-sync.mjs http://localhost:5190" "e2e-order.mjs http://localhost:5190" \
  "e2e-shinsei.mjs http://localhost:5190" "e2e-riyu.mjs http://localhost:5190" "e2e-card.mjs http://localhost:5190" \
  "e2e-trash.mjs http://localhost:5190" "e2e-data.mjs http://localhost:5190" "e2e-drop.mjs http://localhost:5190" "e2e-photojump.mjs http://localhost:5190" \
  "e2e-bracket.mjs http://localhost:5190" "e2e-spots.mjs http://localhost:5190" "e2e-slots.mjs http://localhost:5190" "e2e-tokutei.mjs http://localhost:5190" "e2e-sales.mjs http://localhost:5190" \
  "e2e-photomark.mjs http://localhost:5190" "e2e-photoadd.mjs http://localhost:5190" "e2e-import-docs.mjs http://localhost:5190" "e2e-delete.mjs http://localhost:5190" "e2e-zip.mjs http://localhost:5190" \
  "e2e-toolbar.mjs http://localhost:5190" "e2e-care.mjs http://localhost:5190" "e2e-estimate-import.mjs http://localhost:5190" "e2e-place-remove.mjs http://localhost:5190" \
  "e2e-import-photos.mjs http://localhost:5190" "e2e-fukuoka.mjs http://localhost:5190" "e2e-kitakyushu.mjs http://localhost:5190" \
  "e2e-import-tokutei.mjs http://localhost:5190" "e2e-docs.mjs http://localhost:5190" "e2e-share.mjs http://localhost:5190" "e2e-cloud.mjs http://localhost:5190" "e2e-login.mjs http://localhost:5190" "e2e-admin.mjs http://localhost:5190" "e2e-otherforms.mjs http://localhost:5190" "e2e-kurume.mjs http://localhost:5190" "e2e-iizuka.mjs http://localhost:5190" "e2e-oita.mjs http://localhost:5190" "e2e-makercatalog.mjs http://localhost:5190" "e2e-fit.mjs http://localhost:5190" "e2e-madori.mjs http://localhost:5190" \
  "e2e-blank.mjs http://localhost:5190" "e2e-cost.mjs http://localhost:5190" "e2e-import-big.mjs http://localhost:5190" "e2e-import-cost.mjs http://localhost:5190" "e2e-phototouch.mjs http://localhost:5190" "e2e-madori-turn.mjs http://localhost:5190" "e2e-placeedit.mjs http://localhost:5190" "e2e-progress-done.mjs http://localhost:5190" "e2e-riyu-import.mjs http://localhost:5190" "e2e-shashin.mjs http://localhost:5190" "e2e-typing.mjs http://localhost:5190" "e2e-resync.mjs http://localhost:5190" "e2e-photodims.mjs http://localhost:5190" "e2e-printswitch.mjs http://localhost:5190" "e2e-years.mjs http://localhost:5190"; do
  set -- $t
  timeout 500 node "test/sasaoka/$1" "$2" "$OUT" > "$OUT/$1.log" 2>&1
  code=$?
  [ $code -ne 0 ] && FAIL=1
  echo "=== $1 exit $code $(tail -1 "$OUT/$1.log")"
done
exit $FAIL
