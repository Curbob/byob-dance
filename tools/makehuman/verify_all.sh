#!/bin/sh
# verify_all.sh — run the three app checks for every MakeHuman dancer; logs to $1 (dir)
cd "$(dirname "$0")/../.." || exit 1
OUT=${1:-$TMPDIR/mh-verify}; mkdir -p "$OUT"; S=${TMPDIR:-.}
for k in mh_jay mh_kenji mh_lena mh_priya; do
  node tools/vrm-check.mjs Enter_the_Party.mp3 $k $S/mh-$k > "$OUT/vrm-$k.log" 2>&1
  node tools/makehuman/closeup.mjs $k $S/cu-$k auto > "$OUT/cu-$k.log" 2>&1
  node tools/playcheck.mjs "Funkorama.mp3&coach=$k" 6 /tmp/pc > "$OUT/pc-$k.log" 2>&1
done
node tools/vrm-check.mjs Enter_the_Party.mp3 shino $S/mh-shino > "$OUT/vrm-shino.log" 2>&1
echo done
