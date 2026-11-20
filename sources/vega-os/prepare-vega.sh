#!/usr/bin/env bash
# SDK-generated Vega native project, with official W3C media player dependency and permissions.
set -euo pipefail
vega project generate --template helloWorld --name ZorviVega --packageId com.zorvi.vegatv --outputDir ZorviVega
cp src/App.tsx ZorviVega/src/App.tsx
cp media-setup.patch.py ZorviVega/media-setup.patch.py
(cd ZorviVega && python3 media-setup.patch.py && npm install)
printf '%s\n' 'Vega project created. Run the SDK-supported React Native Vega build. Verify video and remote controls on simulator and Fire TV before public release.'
