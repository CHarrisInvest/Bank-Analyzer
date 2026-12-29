#!/bin/bash
# fetch-long.sh RUN DIR ID...: waits until the named long jobs are done and downloads their logs.
S=/tmp/claude-0/s/953809121399/scratchpad; Q=repos/CHarrisInvest/Bank-Analyzer/actions; R=$1; D=$2; shift 2; mkdir -p $D
for i in $(seq 1 700); do gh api "$Q/runs/$R/jobs?per_page=100" --jq '.jobs[]|select(.name|startswith("long"))|[.name,.status]|@tsv' > $D/jobs.txt 2>/dev/null; W=0; for x in "$@"; do grep -qP "^long \($x\)\tcompleted" $D/jobs.txt || W=1; done; [ $W = 0 ] && break; sleep 20; done
gh api "$Q/runs/$R/artifacts?per_page=100" --jq '.artifacts[]|[.id,.name]|@tsv' | while read id n; do for x in "$@"; do [ "$n" = "long-$x" ] && [ ! -e $D/long-$x.head ] && gh api "$Q/artifacts/$id/zip" > $D/$n.zip && unzip -qo $D/$n.zip -d $D; done; done; for x in "$@"; do echo "$x: $(grep -h '^exit' $D/long-$x.head) $(wc -l < $D/long-$x.log) lines, $(grep -h '^start\|^end' $D/long-$x.head | tr '\n' ' ')"; done
