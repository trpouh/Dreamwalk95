#!/bin/sh
# Rebuilds the models of The Woodpecker. Needs Blender 5.2 and npx.
set -e
cd "$(dirname "$0")/../.."
BLENDER=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
C=tools/woodpecker/.cache
mkdir -p $C
node tools/woodpecker/plan.mjs > $C/plan.json
"$BLENDER" -b --factory-startup --python-exit-code 1 -P tools/woodpecker/build.py > $C/build.log 2>&1 || { tail -25 $C/build.log; exit 1; }
grep -E "^(made|points)" $C/build.log
npx --yes gltfpack@0.24.0 -i $C/raw.glb -o public/models/woodpecker.glb -cc -kn -km -kv -vpf -vtf -vc 8 -vn 8
ls -l public/models/woodpecker.glb
