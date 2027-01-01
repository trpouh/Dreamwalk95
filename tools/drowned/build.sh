#!/bin/sh
# Rebuilds the models and the wall of The Drowned Ring. Needs Blender 5.2, node, npx and cwebp.
# Usage: build.sh [models|panels]   (both, side by side, when left out)
set -e
cd "$(dirname "$0")/../.."
BLENDER=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
C=tools/drowned/.cache
mkdir -p $C
run() { "$BLENDER" -b --factory-startup --python-exit-code 1 -P tools/drowned/$1.py > $C/$1.log 2>&1 || { tail -25 $C/$1.log; return 1; }; }
models() {
  node --experimental-strip-types --no-warnings tools/drowned/plan.mjs > $C/plan.json
  run build; grep -E "^(made|points)" $C/build.log
  npx --yes gltfpack@0.24.0 -i $C/raw.glb -o public/models/drowned.glb -cc -kn -km -kv -vpf -vtf -vc 8 -vn 8
  ls -l public/models/drowned.glb
}
panels() { run panels; grep means $C/panels.log; cwebp -quiet -q 88 -m 6 $C/panels.png -o public/textures/drowned-panels.webp; ls -l public/textures/drowned-panels.webp; }
case "$1" in models) models ;; panels) panels ;; *) panels & p=$!; models; wait $p ;; esac
