#!/bin/sh
# sh build.sh <scratch dir> [land surfaces firs place kit]: the Snow Kingdom, from the lie of the land to what is ridden in it.
cd "$(dirname "$0")" || exit 1
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 4.5}"
out="$1"; shift
run() { "$B/blender.exe" -b --factory-startup -P "$@" 2>&1 | grep -E "in all|firs|Error|Traceback|line [0-9]+"; }
for w in ${@:-land surfaces firs place kit}; do
  case $w in
    land) "$B/4.5/python/bin/python.exe" land.py "$out" ;;
    surfaces) "$B/4.5/python/bin/python.exe" textures.py "$out" && node pack-textures.mjs "$out" ;;
    firs) run fir.py -- "$out" && node pack.mjs "$out" snow-firs ;;
    place) run snow.py -- "$out" && node pack.mjs "$out" snow snow-far ;;
    kit) run kit.py -- "$out" && run rides.py -- "$out" && node pack.mjs "$out" snow-kit snow-rides sled-far-paint sled-far-body chair-far ;;
  esac
done
