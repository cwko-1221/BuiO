#!/bin/sh
# sh build.sh <scratch dir> <folder with the five source models> [surfaces|city|rides ...]: the Future City and what can be ridden there.
cd "$(dirname "$0")" || exit 1
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 4.5}"
out="$1"; from="$2"; shift 2
run() { "$B/blender.exe" -b --factory-startup -P "$@" 2>&1 | grep -E "CHARTS|RIGGED|in all|Error|Traceback"; }
for w in ${@:-surfaces city rides}; do
  case $w in
    surfaces) "$B/4.5/python/bin/python.exe" textures.py "$out/tex" && node pack-textures.mjs "$out/tex" ;;
    city) run city.py -- "$out/city" && node pack.mjs "$out/city" future future-far ;;
    rides)
      run thin.py -- "$from/mech robot 3d model.glb" "$out" mech-red mech 28000; run rig.py -- "$out" mech-red
      run thin.py -- "$from/giant battle mech 3d model.glb" "$out" mech-blue mech 30000; run rig.py -- "$out" mech-blue
      # The last two numbers: a wheel's radius and how far in it reaches, in car lengths.
      run thin.py -- "$from/Car.glb" "$out" car-blue car 16000 .0735 .012; run car.py -- "$out" car-blue
      run thin.py -- "$from/sports car 3d model.glb" "$out" car-stripe car 16000 .0745 .012; run car.py -- "$out" car-stripe
      run thin.py -- "$from/white racing car 3d model.glb" "$out" car-race car 18000 .076 .012; run car.py -- "$out" car-race
      node pack-rides.mjs "$out" ;;
  esac
done
