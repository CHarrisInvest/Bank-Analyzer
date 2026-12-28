#!/bin/bash
# accept.sh, from denovo/: the strict acceptance chain whole on this one machine, then discovery against its passes, then the financial checkpoints. Nothing else runs beside it.
lscpu | grep -E 'Model name|^CPU\(s\)'; free -g | sed -n 2p
VITEST_MAX_WORKERS=2 pnpm verify --acceptance; X=$?; echo "ACCEPT verify exit $X"
pnpm exec vitest list --no-static-parse --json=.verify/unit-list.json > /dev/null; A=$?; echo "ACCEPT unit list exit $A"
PLAYWRIGHT_JSON_OUTPUT_FILE="$PWD/.verify/browser-list.json" pnpm --filter @denovo/web exec playwright test --list --reporter=json > /dev/null; B=$?; echo "ACCEPT browser list exit $B"
node tools/partitions.ts --local; C=$?; echo "ACCEPT partitions exit $C"
pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints > .verify/checkpoints.log 2>&1; D=$?; echo "ACCEPT checkpoints exit $D"
bash ../.github/suite/pack.sh .verify/summary.json $(ls .verify/*.log | grep -v long-)
[ "$X$A$B$C$D" = 00000 ]
