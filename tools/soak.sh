#!/bin/bash
# lots d'essais : soak.sh <première graine> ; affiche chocs, vitesse et voitures replacées
cd "$(dirname "$0")/.."; s=$1; i=0
for a in "80 120 130 S" "120 160 90 S park" "100 120 110 S obs amb" "80 120 130 S obs j"; do i=$((i+1)); (o=$(node tools/t2.mjs ${a/S/$((s+i))} 2>&1 | tr -d '\n '); echo "$((s+i)) [$a] $(echo "$o" | grep -o "Error.*" | head -c 300) $(echo "$o" | grep -oE "hits:\{[^}]*\}+|closePairs:[0-9]+|kmh:[0-9.]+|drops:[0-9]+|stuck:[0-9]+|why:\[[^]]*\]|maxStill:[0-9]+" | tr '\n' ' ')") & done; wait
