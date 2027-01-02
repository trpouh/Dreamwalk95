#!/bin/sh
# Rebuilds the models of The Pearl Fishers. Needs Blender 5.2, cwebp and npx.
set -e
cd "$(dirname "$0")/../.."
BLENDER=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
C=tools/pearls/.cache
mkdir -p $C
node tools/pearls/plan.mjs > $C/plan.json
"$BLENDER" -b --factory-startup --python-exit-code 1 -P tools/pearls/build.py -- "$@" > $C/build.log 2>&1 || { tail -25 $C/build.log; exit 1; }
grep -E "^(made|points)" $C/build.log
case "$*" in *--try*) exit 0;; esac
npx --yes gltfpack@0.24.0 -i $C/raw.glb -o public/models/pearls.glb -cc -kn -km -kv -vpf -vtf -vc 8 -vn 8
ls -l public/models/pearls.glb
