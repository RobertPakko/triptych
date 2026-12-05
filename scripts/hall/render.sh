#!/bin/sh
# Renders the entrance hall and writes the web assets. Needs Blender (BLENDER=path to override).
# Takes about 20 minutes on a recent GPU.
set -e
cd "$(dirname "$0")/../.."
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
OUT="${1:-scripts/.cache/hall}"
EXPOSURE=-0.6
"$B" -b --factory-startup -P scripts/hall/build_hall.py -- out="$OUT/hi" res=4800 samples=384 variants=base exposure=$EXPOSURE
"$B" -b --factory-startup -P scripts/hall/build_hall.py -- out="$OUT/lo" res=2400 samples=256 variants=base,1,2,3,4,5,6,model exposure=$EXPOSURE
"$B" -b --factory-startup -P scripts/hall/finish_hall.py -- src="$OUT"
