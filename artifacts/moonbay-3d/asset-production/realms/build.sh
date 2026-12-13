#!/bin/sh
# sh build.sh <scratch dir> [olympus|balloon|undersea|deeds|surfaces ...]: model in Blender, then publish for the game.
cd "$(dirname "$0")" || exit 1
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 4.5}"
out="$1"; shift
for w in ${@:-surfaces olympus balloon undersea deeds}; do
  if [ $w = surfaces ]; then
    "$B/4.5/python/bin/python.exe" olympus_textures.py "$out/tex" && "$B/4.5/python/bin/python.exe" undersea_textures.py "$out/tex" && node pack-textures.mjs "$out/tex"
    continue
  fi
  "$B/blender.exe" -b --factory-startup -P $w.py -- "$out" > "$out/$w.log" 2>&1
  grep -E "Error|Traceback|in all|line [0-9]+" "$out/$w.log"
  case $w in olympus) node pack.mjs "$out" olympus olympus-far ;; balloon) node pack.mjs "$out" sky-balloon ;; *) node pack.mjs "$out" $w ;; esac
done
