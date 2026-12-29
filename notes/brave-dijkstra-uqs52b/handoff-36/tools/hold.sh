#!/bin/bash
# hold.sh NAME PREFIX [minutes]: saves the main tree every 3 minutes when it changed and at least every 12, and the side copy's patch every 12; at most 60 minutes
SP=/tmp/claude-0/s/953809121399/scratchpad; S=$(cat $SP/S); rm -f $SP/hold.stop; END=$(( $(date +%s) + ${3:-58}*60 )); NP=$(( $(date +%s) + 720 )); NS=$(( $(date +%s) + 180 )); LAST=$SP/hold.$2.last; OLD=; cd /home/user/Bank-Analyzer
state() { { git diff HEAD; git ls-files -o --exclude-standard | xargs -r sha256sum; } | sha256sum; }
extra() { for n in $SP/side/*.keep; do [ -e "$n" ] || continue; m=$(basename $n .keep); p=$(cat $n); i=$p-$(date +%d%H%M); $SP/tools/side.sh patch $m $i >/dev/null || continue; h=$(sha256sum < $S/evidence/$i.txt); { [ ! -s $S/evidence/$i.txt ] || [ "$h" = "$(cat $SP/hold.$p.last 2>/dev/null)" ]; } && rm -f $S/evidence/$i.txt; echo "$h" > $SP/hold.$p.last; done; }
side() { extra; ID=$2-$(date +%d%H%M); $SP/tools/side.sh patch $1 $ID >/dev/null || { echo "patch failed"; exit 1; }; H=$(sha256sum < $S/evidence/$ID.txt); { [ ! -s $S/evidence/$ID.txt ] || [ "$H" = "$(cat $LAST 2>/dev/null)" ]; } && rm -f $S/evidence/$ID.txt; echo "$H" > $LAST; }
keep() { for k in 1 2 3 4; do OUT=$($SP/tools/save.sh | tail -2); grep -q '^exit=0' <<<"$OUT" && return; sleep $((k*7)); done; echo "save failed: $OUT"; exit 1; }
while [ $(date +%s) -lt $END ]; do [ -e $SP/hold.stop ] && { side $1 $2; keep; echo "stopped, saved"; exit 0; }; T=$(date +%s)
 if [ $T -ge $NP ]; then side $1 $2; keep; OLD=$(state); NP=$((T+720)); NS=$((T+180)); elif [ $T -ge $NS ]; then N=$(state); [ "$N" != "$OLD" ] && { keep; OLD=$N; }; NS=$((T+180)); fi; sleep 5; done; side $1 $2; keep; echo "hold window ended"
