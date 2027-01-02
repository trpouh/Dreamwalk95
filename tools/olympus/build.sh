#!/bin/sh
# Rebuilds the models of Empty Olympus ("clouds" also renders the clouds, a few minutes). Needs Blender 5.2, cwebp and npx.
set -e
cd "$(dirname "$0")/../.."
BLENDER=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
C=tools/olympus/.cache
mkdir -p $C
node tools/olympus/plan.mjs > $C/plan.json
"$BLENDER" -b --factory-startup --python-exit-code 1 -P tools/olympus/build.py -- "$@" > $C/build.log 2>&1 || { tail -25 $C/build.log; exit 1; }
grep -E "^(made|points)" $C/build.log
npx --yes gltfpack@0.24.0 -i $C/raw.glb -o public/models/olympus.glb -cc -kn -km -kv -vpf -vtf -vc 8 -vn 8
ls -l public/models/olympus.glb
if [ "$1" = clouds ]; then "$BLENDER" -b --factory-startup --python-exit-code 1 -P tools/olympus/clouds.py -- > $C/clouds.log 2>&1 || { tail -25 $C/clouds.log; exit 1; }; ls -l public/models/olympus-clouds.webp; fi
