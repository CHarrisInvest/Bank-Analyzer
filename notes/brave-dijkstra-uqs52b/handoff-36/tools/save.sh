#!/bin/bash
# save.sh [cmd]: save (default) | heartbeat; updates TIP from the reply
export PATH=/opt/node24/bin:$PATH; SP=/tmp/claude-0/s/953809121399/scratchpad; cd /home/user/Bank-Analyzer
S=$(cat $SP/S); TIP=$(cat $SP/TIP)
OUT=$(node .claude/phase-9/recovery.mjs ${1:-save} "$S" "$TIP" 2>&1); E=$?
N=$(printf '%s\n' "$OUT" | python3 -c "import sys,json
for l in sys.stdin:
  try:
    j=json.loads(l)
    if j.get('tip'): print(j['tip'])
  except Exception: pass" | tail -1)
[ $E = 0 ] && [ -n "$N" ] && echo $N > $SP/TIP
printf '%s\n' "$OUT" | cut -c1-500; echo "exit=$E tip=$(cat $SP/TIP)"
