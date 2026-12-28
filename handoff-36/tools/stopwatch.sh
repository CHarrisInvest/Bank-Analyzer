#!/bin/bash
# ends the watcher, reconciles TIP with the live branch (must descend from the last confirmed tip under our lease)
export PATH=/opt/node24/bin:$PATH; SP=/tmp/claude-0/s/953809121399/scratchpad; cd /home/user/Bank-Analyzer; S=$(cat $SP/S)
if pgrep -f 'recovery.mjs watch' >/dev/null; then touch $S/stop; for i in $(seq 1 50); do pgrep -f 'recovery.mjs watch' >/dev/null || break; sleep 3; done; fi
pgrep -af 'recovery.mjs watch' && { echo "STILL RUNNING"; exit 1; }
rm -f $S/stop; node .claude/phase-9/recovery.mjs status > $SP/st.json || exit 1
git fetch -q origin refs/heads/phase-9-checkpoints:refs/remotes/origin/phase-9-checkpoints
N=$(python3 -c "import json;print(json.load(open('$SP/st.json'))['tip'])")
git merge-base --is-ancestor $(cat $SP/TIP) $N || { echo "TIP MISMATCH"; exit 1; }
echo $N > $SP/TIP; python3 -c "import json;s=json.load(open('$SP/st.json'));print('seq',s['sequence'],s['event'],'lock',s['lock']['id'][:8],'tip',s['tip'][:8])"
