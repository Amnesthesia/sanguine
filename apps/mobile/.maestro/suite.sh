#!/usr/bin/env bash
# Runs every Maestro flow on one platform. Usage: [CLIENT=dev] ITEM=P2-15 .maestro/suite.sh ios|android
# Prerequisites: Metro running (`npx expo start --port 8090`), the simulator/emulator booted, Expo Go installed.
set -uo pipefail
cd "$(dirname "$0")/.."
platform="${1:?ios or android}"
flows=(shell onboarding onboarding-agegate today splash logging calendar calendar-guidance insights settings language backup discretion delete notifications)
[ "$platform" = ios ] && flows+=(export share-calendar how pattern pregnancy report quick-actions moon health cloud-backup teen) # health sync needs HealthKit: iOS only until P3-14
failed=()
if [ "$platform" = ios ]; then # the app lock test enrols Face ID; every other flow runs on a phone without a screen lock
  dev="${IOS_UDID:-1C4C0CE9-4A7A-441F-8FCA-5EDBD373D757}"
  xcrun simctl spawn "$dev" notifyutil -s com.apple.BiometricKit.enrollmentChanged 0 >/dev/null; xcrun simctl spawn "$dev" notifyutil -p com.apple.BiometricKit.enrollmentChanged >/dev/null
fi
for f in "${flows[@]}"; do
  echo "=== $f ($platform)"
  ITEM="${ITEM:-suite}" .maestro/run.sh "$platform" "$f.yaml" > "/tmp/maestro-$platform-$f.log" 2>&1 || failed+=("$f")
  grep -E "FAILED|Assertion is" "/tmp/maestro-$platform-$f.log" | head -2
done
if [ "$platform" = ios ]; then
  echo "=== app lock (ios, simulated Face ID)"
  .maestro/lock-ios.sh > /tmp/maestro-ios-lock.log 2>&1 || failed+=(lock)
fi
if [ "${CLIENT:-expogo}" = dev ]; then # SQLCipher needs the dev client (P3-2)
  echo "=== database at rest ($platform)"
  .maestro/at-rest.sh "$platform" || failed+=(at-rest)
fi
if [ ${#failed[@]} -eq 0 ]; then echo "SUITE GREEN ($platform): ${flows[*]}"; else echo "SUITE RED ($platform): ${failed[*]}"; exit 1; fi
