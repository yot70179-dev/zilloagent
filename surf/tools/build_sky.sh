#!/bin/bash
# renders the three backdrops into ../img  (needs gcc, python3 + numpy + pillow)
set -e; cd "$(dirname "$0")"; T=$(mktemp -d); gcc -Ofast -march=native -fopenmp sky.c -o $T/sky -lm 2>/dev/null; mkdir -p ../img
r(){ $T/sky clouds $2 $3 $4 $5 $6 $T/$1.c; shift 0; python3 pack_sky.py c $T/$1.c ../img/clouds-$1.jpg; rm $T/$1.c; }
i(){ $T/sky island 5 $2 $3 $4 $5 $6 $7 $8 $9 ${10} ${11} ${12} ${13} $T/$1.i; python3 pack_sky.py i $T/$1.i ../img/island-$1.webp; rm $T/$1.i; }
r day 11 -62 46 .565 7
i day -62 46  3.0 2.8 2.5  .45 .70 1.05  .36 .56 .80 13
i gold -38 11 3.4 1.7 .70  .40 .40 .60  .98 .60 .40 9
i storm -100 32 .8 .82 .85 .50 .58 .68  .40 .46 .52 6
rm -r $T
