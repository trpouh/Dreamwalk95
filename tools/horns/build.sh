#!/bin/sh
# Rebuilds the horn station (see build.py). Needs Blender 4.2, cwebp and npx.
# Usage: build.sh [full|draft|geo]
set -e
cd "$(dirname "$0")/../.."
BLENDER=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
mode=${1:-full}
log=tools/horns/.cache
mkdir -p "$log"
extra=""
[ "$mode" = draft ] && extra="--draft"
stage() { "$BLENDER" -b --factory-startup --python-exit-code 1 -P tools/horns/build.py -- --stage="$1" $extra > "$log/$1.log" 2>&1 || { tail -20 "$log/$1.log"; return 1; }; }
if [ "$mode" != geo ]; then
  # vc runs on the CPU; the other two share the GPU, where two at once crash
  stage vc & c=$!
  stage lm || { kill $c; exit 1; }
  stage snow || { kill $c; exit 1; }
  wait $c
fi
stage geo
grep -h -E "triangles|unwrap|solids|NOTE" "$log"/*.log
npx --yes gltfpack@0.24.0 -i "$log/raw.glb" -o public/models/horns.glb -cc -kn -km -kv -vpf -vtf -vc 8 -vn 8
ls -l public/models
