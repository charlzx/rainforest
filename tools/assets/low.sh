#!/bin/bash
# Run from repository root after generating source textures. Requires ImageMagick.
set -eu
for file in assets/{bark,ground,leaf,plant}_{n,d}.webp assets/sky.webp assets/wave.png assets/noise.png; do
  case "$file" in
    *sky*) width=2048 ;;
    *png) width=256 ;;
    *leaf*|*plant*) width=1024 ;;
    *) width=384 ;;
  esac
  convert "$file" -resize "${width}x" -quality 78 "assets/low-${file##*/}"
done
node tools/assets/sizes.mjs
