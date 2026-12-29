#!/bin/sh
# Rebuilds the Reading Room's clouds and the reader, one after another.
# Needs Blender 5.2, cwebp and npx. Usage: build.sh [massif|hump|tower|puffs|reader ...]
set -e
cd "$(dirname "$0")"
BLENDER=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
mkdir -p .cache
run() { "$BLENDER" -b --factory-startup --python-exit-code 1 -P "$@" > .cache/build.log 2>&1 || { tail -25 .cache/build.log; exit 1; }; tail -2 .cache/build.log; }
for name in ${@:-massif hump tower puffs reader}; do
  if [ "$name" = reader ]; then run reader.py; else run clouds.py -- "$name"; fi
done
