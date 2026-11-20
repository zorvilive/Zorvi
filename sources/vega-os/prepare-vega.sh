#!/usr/bin/env bash
# Run on a Vega SDK-supported macOS or Ubuntu development machine.
set -euo pipefail
# Generate the official SDK's current project skeleton rather than shipping an invalid fabricated VPKG.
vega project generate --template helloWorld --name ZorviVega --packageId com.zorvi.vegatv --outputDir ZorviVega
cp src/App.tsx ZorviVega/src/App.tsx
printf '%s\n' 'Generated ZorviVega. Check the generated RN version and add the matching @amazon-devices/webview dependency using the Vega SDK package registry before running npm install and vega build.'
