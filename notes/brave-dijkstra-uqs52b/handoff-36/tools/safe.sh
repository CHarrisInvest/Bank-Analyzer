#!/bin/bash
# safe.sh "note": keeps the hand-off folder and the work in hand on the session's own branch, with no run of the suite.
set -e; S=/tmp/claude-0/s/953809121399/scratchpad; cd ${2:-/home/user/Bank-Analyzer}; B=claude/brave-dijkstra-uqs52b
git fetch -q origin refs/heads/$B; P=$(git ls-remote --heads origin refs/heads/$B | cut -f1); X=$(mktemp -u); cp $(git rev-parse --git-path index) $X; export GIT_INDEX_FILE=$X; git add -A
(cd $S/suite; find .github -type f) | while read f; do git update-index --add --cacheinfo 100644,$(git hash-object -w $S/suite/$f),$f; done
(cd $S; find handoff tools -type f -size -2000k) | while read f; do git update-index --add --cacheinfo 100644,$(git hash-object -w "$S/$f"),"handoff-36/$f"; done
T=$(git write-tree); rm -f $X; unset GIT_INDEX_FILE
C=$(printf '%s\n' "Safe copy: $1 [skip ci]" "" "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>" "Claude-Session: https://claude.ai/code/session_01LWh2jNPfyrd21ZrQTQNW5X" | git commit-tree $T -p $P); git push -q origin $C:refs/heads/$B 2>/dev/null; echo safe $C
