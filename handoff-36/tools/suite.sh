#!/bin/bash
# suite.sh push TREE LABEL: puts a saved version, with the suite's own files, on the temporary checks branch (never merged). suite.sh wait SHA: waits and prints the summary. PROBES=folder adds play.txt, errors.json and their scripts; suite.sh report RUN prints what they found
set -e; SP=/tmp/claude-0/s/953809121399/scratchpad; cd /home/user/Bank-Analyzer; B=claude/brave-dijkstra-uqs52b; Q=repos/CHarrisInvest/Bank-Analyzer/actions
case $1 in
push) echo "$2 $3" > $SP/suite/.github/suite/tree.txt; X=$(mktemp -u); export GIT_INDEX_FILE=$X; git read-tree $2
  G=$SP/suite/.github/suite; [ -f $SP/suite/base-examples.txt ] || grep -vx insurer-example $G/examples.txt > $SP/suite/base-examples.txt; { cat $SP/suite/base-examples.txt; printf "%s\n" $NEW; } > $G/examples.txt; printf "%s\n" $NEW > $G/new-examples.txt
  rm -f $G/long.txt $G/relay.txt; [ -n "$RELAY" ] && echo $RELAY > $G/relay.txt; for l in $LONG; do grep -P "^$l\t" $G/long-base.txt >> $G/long.txt; done; echo ${CHAIN:-no} > $G/chain.txt; echo ${TESTS:-yes} > $G/tests.txt; rm -rf $G/probes; if [ -n "$PROBES" ]; then mkdir -p $G/probes; cp $PROBES/* $G/probes/; cp $SP/tools/kit/probe.mts $SP/tools/kit/mutate.py $G/probes/; fi
  (cd $SP/suite; find .github -type f) | while read f; do git update-index --add --cacheinfo 100644,$(git hash-object -w $SP/suite/$f),$f; done; T=$(git write-tree); rm -f $X; unset GIT_INDEX_FILE
  P=$(git ls-remote --heads origin refs/heads/$B | cut -f1); [ -n "$P" ] && git fetch -q origin refs/heads/$B; [ -n "$P" ] || P=$(cat $SP/suite/.github/suite/base)
  C=$(printf '%s\n' "Temporary checks: $3" "" "Runs the De Novo suite on one saved version of Phase 9. Never merged." "" "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>" "Claude-Session: https://claude.ai/code/session_01LWh2jNPfyrd21ZrQTQNW5X" | git commit-tree $T -p $P)
  git push -q origin $C:refs/heads/$B; echo $C;;
wait) for i in $(seq 1 270); do R=$(gh api "$Q/runs?head_sha=$2" --jq '.workflow_runs[]|select(.name|startswith("De Novo suite"))|[.id,.status,.conclusion]|@tsv' 2>/dev/null | head -1); [ "$(cut -f2 <<<"$R")" = completed ] && break; sleep 10; done; ID=$(cut -f1 <<<"$R"); echo "run $R"
  gh api "$Q/runs/$ID/jobs?per_page=50" --jq '.jobs[]|[.id,.name,.conclusion,.started_at,.completed_at]|@tsv' > $SP/suite-$ID.txt; J=$(grep -P '\tsummary\t' $SP/suite-$ID.txt | cut -f1); python3 - $SP/suite-$ID.txt <<'P'
import sys,datetime as d
r=[l.rstrip('\n').split('\t') for l in open(sys.argv[1])]; f=lambda x:d.datetime.fromisoformat(x.replace('Z','+00:00'))
print(' '.join(f"{x[1]}={x[2]}:{int((f(x[4])-f(x[3])).total_seconds())}s" for x in r)); print('wall',int((max(f(x[4]) for x in r)-min(f(x[3]) for x in r)).total_seconds()),'s')
P
  gh api $Q/jobs/$J/logs | sed 's/^[^ ]* //' | grep -E '^(SUITE|TESTS|FAILED|EXPECTED|COUNT|SLOWEST|JOB|RESULT|FILE|MISSING|   )' | cut -c1-700
  grep -qP '\tchain' $SP/suite-$ID.txt && for E in $(grep -P '\tchain' $SP/suite-$ID.txt | cut -f1); do gh api $Q/jobs/$E/logs | sed 's/^[^ ]* //' | grep -E '^CHAIN' | cut -c1-420; done
  for E in $(grep -P '\texamples' $SP/suite-$ID.txt | cut -f1); do gh api $Q/jobs/$E/logs | sed 's/^[^ ]* //' | grep -A3 '^EXAMPLE'; done | grep -v '^--' | cut -c1-300 | sort | uniq -c | sort -rn | awk '{$1="";print}' | grep -v ' same$' | head -30;;
report) ID=$2; for E in $(grep -P '\t(play|errors)' $SP/suite-$ID.txt | cut -f1); do gh api $Q/jobs/$E/logs | sed 's/^[^ ]* //' | grep -E '^(PROBE|PAIRS|PLAY|STORMS|games|ALTERED|BAD|LOADS|SURVIVED|SKIP|NOT RESTORED|[0-9]+ survived|caught|no )' | cut -c1-400; done | awk '/^caught/{n++;next}{print}END{print n+0" errors caught"}';;
esac
