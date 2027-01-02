#!/bin/sh
set -eu

# Emit Vercel Build Output API v3 directly, preserving relative asset URLs.
out=.vercel/output
mkdir -p "$out/static"
cp -R index.html js assets vendor "$out/static/"
test -s "$out/static/index.html"
test -s "$out/static/js/main.js"
test -s "$out/static/vendor/three/three.module.min.js"
printf '%s\n' '{"version":3}' > "$out/config.json"
echo "Published $(find "$out/static" -type f | wc -l) static files"
