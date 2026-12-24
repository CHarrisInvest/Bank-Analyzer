#!/bin/bash
# examples.sh PART PARTS: runs its share of the inherited examples on this version and on the base, two at once, and compares them
P=$1; N=$2; HERE=$PWD; BASE=$(cd ../../base/denovo && pwd); mkdir -p /tmp/new /tmp/old; LIST=$(awk -v p=$P -v n=$N 'NR%n==p' ../.github/suite/examples.txt)
run() { cd "$1/packages/sim" && NODE_OPTIONS= pnpm --silent run run --$3 > "$2/$3.json" 2> "$2/$3.err"; echo $? > "$2/$3.exit"; }; export -f run
{ for e in $LIST; do echo "$HERE /tmp/new $e"; grep -qx "$e" ../.github/suite/new-examples.txt 2>/dev/null || echo "$BASE /tmp/old $e"; done; } | xargs -P 4 -L 1 bash -c 'run "$0" "$1" "$2"'
node ../.github/suite/compare.mjs $LIST
