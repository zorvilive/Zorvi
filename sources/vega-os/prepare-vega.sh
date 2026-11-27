#!/usr/bin/env bash
# SDK-generated Vega native project, with official W3C media player dependency and permissions.
set -euo pipefail
vega project generate --template helloWorld --name ZorviVega --packageId com.zorvi.vegatv --outputDir ZorviVega
cp src/App.tsx ZorviVega/src/App.tsx
cp media-setup.patch.py ZorviVega/media-setup.patch.py
(cd ZorviVega && python3 media-setup.patch.py && vega project update-manifest --os-min 2.0 --os-version 2.0 && npm install && npm run build:app)
find ZorviVega/build -name '*.vpkg' -type f -print
printf '%s\n' 'Build output must be device-tested before publication.'
