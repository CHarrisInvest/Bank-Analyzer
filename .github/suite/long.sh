#!/bin/bash
# long.sh ID, from denovo/: one long diagnostic of the acceptance, whole, its output and exit kept as they came.
mkdir -p .verify; ID=$1; LINE=$(grep -P "^$ID\t" ../.github/suite/long.txt | cut -f2-)
{ echo "command: $LINE"; echo "tree: $(cat ../.github/suite/tree.txt)"; echo "start: $(date -u +%FT%TZ)"; node -v; pnpm -v; grep -m1 'model name' /proc/cpuinfo; nproc; } > .verify/long-$ID.head
bash -c "$LINE" > .verify/long-$ID.log 2> .verify/long-$ID.err; X=$?
{ echo "exit: $X"; echo "end: $(date -u +%FT%TZ)"; sha256sum .verify/long-$ID.log; wc .verify/long-$ID.log; } >> .verify/long-$ID.head
cat .verify/long-$ID.head; tail -c 6000 .verify/long-$ID.log | cut -c1-600; tail -c 1500 .verify/long-$ID.err
bash ../.github/suite/pack.sh .verify/long-$ID.head .verify/long-$ID.log .verify/long-$ID.err; echo "LONG $ID exit $X"; exit 0
