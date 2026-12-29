#!/bin/sh
# Rebuilds Mushroom Hollow (see build.py). Needs Blender 5.2 and npx.
# Usage: build.sh [draft] [geo]
set -e
cd "$(dirname "$0")/../.."
BLENDER=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
extra=""
for a in "$@"; do extra="$extra --$a"; done
mkdir -p tools/hollow/.cache
"$BLENDER" -b --factory-startup --python-exit-code 1 -P tools/hollow/build.py -- $extra > tools/hollow/.cache/build.log 2>&1 || { tail -25 tools/hollow/.cache/build.log; exit 1; }
grep -E "triangles|baked|trees" tools/hollow/.cache/build.log
npx --yes gltfpack@0.24.0 -i tools/hollow/.cache/raw.glb -o public/models/hollow.glb -cc -kn -km -kv -vpf -vtf -vc 8 -vn 8
ls -l public/models/hollow.glb
