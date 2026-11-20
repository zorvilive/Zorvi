#!/usr/bin/env bash
# Run on a Vega SDK-supported macOS or Ubuntu development machine.
set -euo pipefail
# Generate the official SDK's current project skeleton rather than shipping an invalid fabricated VPKG.
vega project generate --template helloWorld --name ZorviVega --packageId com.zorvi.vegatv --outputDir ZorviVega
cp src/App.tsx ZorviVega/src/App.tsx
printf '%s\n' 'Generated ZorviVega. Native React Native catalog copied. Install the SDK-matched dependencies and build with vega build. Video playback still requires compatible Vega native video/player integration and a licensed direct stream.'
