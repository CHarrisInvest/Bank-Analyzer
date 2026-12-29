#!/bin/bash
# fetch-log.sh RUN DIR JOBPREFIX ID...: waits for jobs "long (ID)" and unpacks their results from their logs.
S=/tmp/claude-0/s/953809121399/scratchpad; Q=repos/CHarrisInvest/Bank-Analyzer/actions; R=$1; D=$2; shift 2; mkdir -p $D
for x in "$@"; do for i in $(seq 1 900); do J=$(gh api "$Q/runs/$R/jobs?per_page=100" --jq ".jobs[]|select(.name==\"long ($x)\")|[.id,.status,.conclusion]|@tsv" 2>/dev/null); [ "$(cut -f2 <<<"$J")" = completed ] && break; sleep 20; done
gh api $Q/jobs/$(cut -f1 <<<"$J")/logs > $D/$x.joblog && python3 $S/tools/unpack-log.py $D/$x.joblog $D | grep -v 'ok$'; echo "$x: $(grep -h '^exit\|^start\|^end' $D/long-$x.head | tr '\n' ' ')"; done
