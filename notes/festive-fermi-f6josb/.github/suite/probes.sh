#!/bin/bash
# probes.sh play|errors PART PARTS, from denovo/. play.txt: one "script.mts args" a line, each run from packages/sim with the tree as its first argument. errors.json: the list mutate.py reads.
D=$(cd ../.github/suite/probes 2>/dev/null && pwd) || { echo "no probes handed over"; exit 0; }; TREE=$PWD; BAD=0
if [ "$1" = errors ]; then [ -f $D/errors.json ] || { echo "no list of errors"; exit 0; }; python3 $D/mutate.py $TREE $D/errors.json $2/$3; exit $?; fi
[ -f $D/play.txt ] || { echo "no play handed over"; exit 0; }; cd packages/sim; N=0
while read -r F A; do [ -n "$F" ] || continue; if [ $((N++ % $3)) = $2 ]; then echo "PROBE $F $A"; timeout ${PROBE_TIME:-12000} pnpm exec tsx $D/$F $TREE $A < /dev/null > /tmp/o 2>&1; E=$?; grep -E '^(PAIRS|PLAY|STORMS|games|ALTERED|BAD|LOADS|  - )|Error' /tmp/o | cut -c1-500 | head -120; { [ $E != 0 ] || grep -q '^BAD' /tmp/o; } && { BAD=1; echo "BAD exit $E: $F $A"; tail -5 /tmp/o | cut -c1-300; }; fi; done < $D/play.txt
exit $BAD
