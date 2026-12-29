#!/bin/bash
# w13.sh OUT: three alternating pairs, base then candidate, alone on the machine. Never overwrites a file.
export PATH=/opt/node24/bin:$PATH; SP=/tmp/claude-0/s/953809121399/scratchpad; O=$1; mkdir -p $O
{ nproc; uname -r; node -v; free -m | sed -n 2p; cat /sys/fs/cgroup/cpu.max 2>/dev/null; date -u +%FT%TZ; ps aux --sort=-%cpu | sed -n 2,6p | cut -c1-140; } > $O/machine.txt
for k in 1 2 3; do for w in base cand; do
  D=${CAND:-/home/user/Bank-Analyzer}/denovo; [ $w = base ] && D=${BASE:-$SP/base34}/denovo
  L=$O/$w-$k.log; [ -e $L ] && { echo "exists $L"; exit 1; }
  echo "load $(cut -d' ' -f1-3 /proc/loadavg)" > $O/$w-$k.meta; T=$(date +%s)
  (cd $D; pnpm sim:run --months 120 --budgets --strict > $L 2>&1; echo "exit $?" >> $O/$w-$k.meta); echo "seconds $(( $(date +%s)-T ))" >> $O/$w-$k.meta; sha256sum $L >> $O/$w-$k.meta
  echo "$w $k $(tr '\n' ' ' < $O/$w-$k.meta | cut -c1-90)"
done; done
