#!/bin/bash
# fetch-run.sh RUN DIR ID...: waits with one question a minute until every named long job is done, then unpacks their logs.
S=/tmp/claude-0/s/953809121399/scratchpad; Q=repos/CHarrisInvest/Bank-Analyzer/actions; R=$1; D=$2; shift 2; mkdir -p $D
for i in $(seq 1 420); do gh api "$Q/runs/$R/jobs?per_page=100" --jq '.jobs[]|select(.name|startswith("long"))|[.id,.name,.status]|@tsv' > $D/jobs.txt 2>/dev/null; W=0; for x in "$@"; do grep -qP "\tlong \($x\)\tcompleted" $D/jobs.txt || W=1; done; [ $W = 0 ] && break; sleep 60; done
for x in "$@"; do gh api $Q/jobs/$(grep -P "\tlong \($x\)\t" $D/jobs.txt | cut -f1)/logs > $D/$x.joblog && python3 $S/tools/unpack-log.py $D/$x.joblog $D | grep -v 'ok$'; echo "$x: $(grep -h '^exit\|^start\|^end' $D/long-$x.head | tr '\n' ' ') bad $(grep -c '^BAD' $D/long-$x.log)"; done; exit 0
