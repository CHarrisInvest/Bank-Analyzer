# Running a phase: the tools

The scripts named in [Running a phase](RUNNING_A_PHASE.md), as they stood on 25 December 2026. They were the coordinator's own, kept outside the repository, and are printed here so that they are not lost: nothing in the game or its checks uses them.

In them `@SP@` is the coordinator's scratch folder, `@SESSION@` the link of the session that commits and `@AUTHOR@` its attribution line. The files `S` and `TIP` in that folder hold the recovery tool's session folder and the last tip. `suite/.github/suite/` also needs `base` (the last official commit), `examples.txt` (one inherited example a line) and `allowed.txt` (tests expected to fail; empty).

To unpack into a folder: `python3 unpack.py docs/spec/RUNNING_A_PHASE_TOOLS.md FOLDER SCRATCH_FOLDER`, with this as `unpack.py`:

```python
import os, re, sys
text = open(sys.argv[1]).read()
for name, body in re.findall(r'^### `([^`]+)`\n.*?\n````\w*\n(.*?)\n````$', text, re.M | re.S):
    path = os.path.join(sys.argv[2], name); os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    open(path, 'w').write(body.replace('@SP@', sys.argv[3]) + '\n')
    print(path)
```

### `suite.sh`
Puts a saved tree with the suite on the temporary checks branch, waits, and reports.
````bash
#!/bin/bash
# suite.sh push TREE LABEL: puts a saved version, with the suite's own files, on the temporary checks branch (never merged). suite.sh wait SHA: waits and prints the summary. PROBES=folder adds play.txt, errors.json and their scripts; suite.sh report RUN prints what they found
set -e; SP=@SP@; cd /home/user/Bank-Analyzer; B=claude/festive-fermi-f6josb; Q=repos/CHarrisInvest/Bank-Analyzer/actions
case $1 in
push) echo "$2 $3" > $SP/suite/.github/suite/tree.txt; X=$(mktemp -u); export GIT_INDEX_FILE=$X; git read-tree $2
  G=$SP/suite/.github/suite; [ -f $SP/suite/base-examples.txt ] || grep -vx insurer-example $G/examples.txt > $SP/suite/base-examples.txt; { cat $SP/suite/base-examples.txt; printf "%s\n" $NEW; } > $G/examples.txt; printf "%s\n" $NEW > $G/new-examples.txt
  echo ${CHAIN:-no} > $G/chain.txt; echo ${TESTS:-yes} > $G/tests.txt; rm -rf $G/probes; if [ -n "$PROBES" ]; then mkdir -p $G/probes; cp $PROBES/* $G/probes/; cp $SP/tools/kit/probe.mts $SP/tools/kit/mutate.py $G/probes/; fi
  (cd $SP/suite; find .github -type f) | while read f; do git update-index --add --cacheinfo 100644,$(git hash-object -w $SP/suite/$f),$f; done; T=$(git write-tree); rm -f $X; unset GIT_INDEX_FILE
  P=$(git ls-remote --heads origin refs/heads/$B | cut -f1); [ -n "$P" ] && git fetch -q origin refs/heads/$B; [ -n "$P" ] || P=$(cat $SP/suite/.github/suite/base)
  C=$(printf '%s\n' "Temporary checks: $3" "" "Runs the De Novo suite on one saved version of Phase 9. Never merged." "" "@AUTHOR@" "Claude-Session: @SESSION@" | git commit-tree $T -p $P)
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
````

### `side.sh`
A separate copy of the working tree outside the repository; its changes as a patch.
````bash
#!/bin/bash
# side.sh new NAME      a separate copy of the current working tree (a detached worktree outside the repository)
# side.sh patch NAME ID the copy's changes since it was made, as evidence ID.txt for the next save
# side.sh land NAME     three-way apply of those changes onto the main tree; touches neither index nor branch
set -e; export PATH=/opt/node24/bin:$PATH; SP=@SP@; R=/home/user/Bank-Analyzer; W=$SP/side/$2; cd $R
snap() { ( cd "$1"; T=$(mktemp -u); cp "$(git rev-parse --git-path index)" $T; GIT_INDEX_FILE=$T git add -A; GIT_INDEX_FILE=$T git write-tree; rm -f $T ); }
case $1 in
new) mkdir -p $SP/side; TREE=$(snap $R); git worktree add --detach $W HEAD >/dev/null 2>&1
  git diff --binary HEAD $TREE > $W.start.patch; [ -s $W.start.patch ] && (cd $W; git apply --binary $W.start.patch)
  [ "$(snap $W)" = "$TREE" ] || { echo "copy differs"; exit 1; }; echo $TREE > $W.tree
  (cd $W/denovo; pnpm install --offline --frozen-lockfile 2>&1 | tail -1); echo "copy $W from tree $TREE";;
patch) git diff --binary $(cat $W.tree) $(snap $W) > $W.patch; cp $W.patch $(cat $SP/S)/evidence/$3.txt; wc -c $W.patch; sha256sum $W.patch;;
land) git diff --binary $(cat $W.tree) $(snap $W) > $W.patch; T=$(mktemp -u); cp .git/index $T; GIT_INDEX_FILE=$T git add -A
  GIT_INDEX_FILE=$T git apply --3way --binary $W.patch; E=$?; rm -f $T; git diff --cached --quiet && echo "main index untouched"; exit $E;;
esac
````

### `save.sh`
Saves the working tree and the record on the recovery branch.
````bash
#!/bin/bash
# save.sh [cmd]: save (default) | heartbeat; updates TIP from the reply
export PATH=/opt/node24/bin:$PATH; SP=@SP@; cd /home/user/Bank-Analyzer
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
````

### `hold.sh`
Saves every few minutes and keeps the lease alive.
````bash
#!/bin/bash
# hold.sh NAME PREFIX [minutes]: saves the main tree every 3 minutes when it changed and at least every 12, and the side copy's patch every 12; at most 60 minutes
SP=@SP@; S=$(cat $SP/S); rm -f $SP/hold.stop; END=$(( $(date +%s) + ${3:-58}*60 )); NP=$(( $(date +%s) + 720 )); NS=$(( $(date +%s) + 180 )); LAST=$SP/hold.$2.last; OLD=; cd /home/user/Bank-Analyzer
state() { { git diff HEAD; git ls-files -o --exclude-standard | xargs -r sha256sum; } | sha256sum; }
extra() { for n in $SP/side/*.keep; do [ -e "$n" ] || continue; m=$(basename $n .keep); p=$(cat $n); i=$p-$(date +%d%H%M); $SP/tools/side.sh patch $m $i >/dev/null || continue; h=$(sha256sum < $S/evidence/$i.txt); { [ ! -s $S/evidence/$i.txt ] || [ "$h" = "$(cat $SP/hold.$p.last 2>/dev/null)" ]; } && rm -f $S/evidence/$i.txt; echo "$h" > $SP/hold.$p.last; done; }
side() { extra; ID=$2-$(date +%d%H%M); $SP/tools/side.sh patch $1 $ID >/dev/null || { echo "patch failed"; exit 1; }; H=$(sha256sum < $S/evidence/$ID.txt); { [ ! -s $S/evidence/$ID.txt ] || [ "$H" = "$(cat $LAST 2>/dev/null)" ]; } && rm -f $S/evidence/$ID.txt; echo "$H" > $LAST; }
keep() { for k in 1 2 3 4; do OUT=$($SP/tools/save.sh | tail -2); grep -q '^exit=0' <<<"$OUT" && return; sleep $((k*7)); done; echo "save failed: $OUT"; exit 1; }
while [ $(date +%s) -lt $END ]; do [ -e $SP/hold.stop ] && { side $1 $2; keep; echo "stopped, saved"; exit 0; }; T=$(date +%s)
 if [ $T -ge $NP ]; then side $1 $2; keep; OLD=$(state); NP=$((T+720)); NS=$((T+180)); elif [ $T -ge $NS ]; then N=$(state); [ "$N" != "$OLD" ] && { keep; OLD=$N; }; NS=$((T+180)); fi; sleep 5; done; side $1 $2; keep; echo "hold window ended"
````

### `stopwatch.sh`
Ends the watcher and makes the known tip the live one.
````bash
#!/bin/bash
# ends the watcher, reconciles TIP with the live branch (must descend from the last confirmed tip under our lease)
export PATH=/opt/node24/bin:$PATH; SP=@SP@; cd /home/user/Bank-Analyzer; S=$(cat $SP/S)
if pgrep -f 'recovery.mjs watch' >/dev/null; then touch $S/stop; for i in $(seq 1 50); do pgrep -f 'recovery.mjs watch' >/dev/null || break; sleep 3; done; fi
pgrep -af 'recovery.mjs watch' && { echo "STILL RUNNING"; exit 1; }
rm -f $S/stop; node .claude/phase-9/recovery.mjs status > $SP/st.json || exit 1
git fetch -q origin refs/heads/phase-9-checkpoints:refs/remotes/origin/phase-9-checkpoints
N=$(python3 -c "import json;print(json.load(open('$SP/st.json'))['tip'])")
git merge-base --is-ancestor $(cat $SP/TIP) $N || { echo "TIP MISMATCH"; exit 1; }
echo $N > $SP/TIP; python3 -c "import json;s=json.load(open('$SP/st.json'));print('seq',s['sequence'],s['event'],'lock',s['lock']['id'][:8],'tip',s['tip'][:8])"
````

### `rec.py`
Edits the record: the text on standard input runs with the record as `r`.
````python
import json,sys
S=open('@SP@/S').read().strip(); P=S+'/record.json'
r=json.load(open(P)); exec(sys.stdin.read()); json.dump(r,open(P,'w'),indent=2)
print({k:(v if not isinstance(v,list) else len(v)) for k,v in r.items()})
````

### `w13.sh`
Speed, three pairs in turn; run with nothing else on the machine.
````bash
#!/bin/bash
# w13.sh OUT: three alternating pairs, base then candidate, alone on the machine. Never overwrites a file.
export PATH=/opt/node24/bin:$PATH; SP=@SP@; O=$1; mkdir -p $O
{ nproc; uname -r; node -v; free -m | sed -n 2p; cat /sys/fs/cgroup/cpu.max 2>/dev/null; date -u +%FT%TZ; ps aux --sort=-%cpu | sed -n 2,6p | cut -c1-140; } > $O/machine.txt
for k in 1 2 3; do for w in base cand; do
  D=${CAND:-/home/user/Bank-Analyzer}/denovo; [ $w = base ] && D=${BASE:-$SP/base34}/denovo
  L=$O/$w-$k.log; [ -e $L ] && { echo "exists $L"; exit 1; }
  echo "load $(cut -d' ' -f1-3 /proc/loadavg)" > $O/$w-$k.meta; T=$(date +%s)
  (cd $D; pnpm sim:run --months 120 --budgets --strict > $L 2>&1; echo "exit $?" >> $O/$w-$k.meta); echo "seconds $(( $(date +%s)-T ))" >> $O/$w-$k.meta; sha256sum $L >> $O/$w-$k.meta
  echo "$w $k $(tr '\n' ' ' < $O/$w-$k.meta | cut -c1-90)"
done; done
````

### `w13.py`
The medians of those runs.
````python
import re,sys,glob,statistics as st
O=sys.argv[1]; R={'mean':r'([\d.]+) ms a month','quarter':r'Slowest quarter-end month\s+(\d+)','forecast':r'A forecast of \d+ months\s+(\d+)','preview':r'A preview of a change[^\n]*?\)\s+(\d+)','bytes':r'Compressed save: (\d+) bytes'}
v={w:{k:[] for k in R} for w in('base','cand')}
for w in v:
  for p in sorted(glob.glob(f'{O}/{w}-*.log')):
    t=open(p).read()
    for k,r in R.items():
      m=re.search(r,t); v[w][k].append(float(m[1]) if m else None)
  print(w,v[w])
for k in ('mean','quarter','forecast','preview'):
  a,b=(st.median(v[w][k]) for w in('base','cand')); print(f'{k}: {a} -> {b} {100*(b/a-1):+.2f}%', 'FAIL >=20%' if k in('forecast','preview') and b/a>=1.2 else '')
````

### `records.py`
Checks a stage's written records: links, rows, blanks, figures against the runs.
````python
#!/usr/bin/env python3
"""records.py ROOT STAGE [run.json|log ...]: checks one stage's records. Links and anchors, files and code names cited, decision rows cited, blanks, lengths, and every money or count figure against the runs given.
Prints ERROR (must be corrected before the commit) and LOOK (a figure no run given shows: open its source)."""
import re,sys,os,glob
root,stage,runs=sys.argv[1],sys.argv[2],sys.argv[3:]; rd=lambda p:open(os.path.join(root,p),encoding='utf8').read()
D={'status':'docs/spec/STATUS.md','log':'docs/spec/24_design_decisions_and_realism_notes.md','own':'docs/spec/OWNER_DECISIONS.md','readme':'denovo/README.md'}; T={k:rd(p) for k,p in D.items()}
def section(t,pat):
  m=re.search(pat,t,re.M)
  if not m: return ''
  lvl=len(re.match(r'#+',m[0])[0]); n=re.search(r'^#{1,%d} '%lvl,t[m.end():],re.M); return t[m.start():m.end()+(n.start() if n else len(t))]
S={'log':section(T['log'],r'^### .*Phase 9 Stage %s\b(?!.*[Cc]orrection).*$'%stage),'own':section(T['own'],r'^#+ .*Stage %s\b.*$'%stage),'handoff':section(T['status'],r'^#### Stage %s handoff'%stage)}
row=re.search(r'^\| %s .*$'%stage,T['status'],re.M); items=section(T['status'],r'^#### Open items'); m=re.search(r'^Added by Stage %s.*?(?=^Added by|\Z)'%stage,items,re.M|re.S); S['items']=(row[0] if row else '')+'\n'+(m[0] if m else '')
title=re.search(r'Stage %s — (.+)$'%stage,S['log'].split('\n')[0]); title=title[1].strip() if title else ''; S['readme']=section(T['readme'],r'^#+ %s\s*$'%re.escape(title)) or section(T['readme'],r'^#+ .*Stage %s\b.*$'%stage)
E=[];L=[]
for k,v in S.items():
  if not v.strip(): E.append(f'{k}: no section for Stage {stage} found')
def slug(h): h=re.sub(r'[`*]','',h.strip().lower()); return re.sub(r'\s','-',re.sub(r'[^\w\s\-]','',h))
def anchors(p):
  seen={};out=set()
  for h in re.findall(r'^#{1,6} (.+)$',rd(p),re.M):
    h=re.sub(r'\[([^\]]*)\]\([^)]*\)',r'\1',h); s=slug(h); n=seen.get(s,0); seen[s]=n+1; out.add(s if not n else f'{s}-{n}')
  return out
cache={}
home={'log':D['log'],'own':D['own'],'handoff':D['status'],'items':D['status'],'readme':D['readme']}
rows=set(re.findall(r'^\| (\d+\.\w+\.\d+)\b',T['own'],re.M))|set(re.findall(r'^\| (9\.P1\w?|P75[\.\d]*)\b',T['own'],re.M)); src=None
for k,v in S.items():
  for text,url in re.findall(r'\[([^\]]+)\]\(([^)\s]+)\)',v):
    if url.startswith('http'): continue
    p,_,a=url.partition('#'); f=os.path.normpath(os.path.join(os.path.dirname(home[k]),p)) if p else home[k]
    if not os.path.exists(os.path.join(root,f)): E.append(f'{k}: link to a missing file {url}'); continue
    if a and f.endswith('.md'):
      cache.setdefault(f,anchors(f))
      if a not in cache[f]: E.append(f'{k}: no heading for the link {url}')
  for d in set(re.findall(r'(?<![\d.$])(\d\.\d{1,2}\.\d{1,3})(?![\d.])',v)):
    if d not in rows: E.append(f'{k}: decision {d} has no row in OWNER_DECISIONS')
  for w in re.findall(r'(?i:to be (?:filled|joined))[^.|]*|TODO|TBD|FIXME',v): E.append(f'{k}: blank left "{w}"')
  for f in set(re.findall(r'`([\w./-]+\.(?:ts|tsx|json|mjs))`',v)):
    if not (glob.glob(os.path.join(root,'denovo/**',os.path.basename(f)),recursive=True) if False else any(os.path.exists(os.path.join(root,b,f)) for b in('','denovo','denovo/packages','denovo/packages/sim','denovo/packages/sim/src','denovo/packages/config'))):
      src=src or {n for r,ds,fs in os.walk(os.path.join(root,'denovo')) if 'node_modules' not in r for n in fs}
      if os.path.basename(f) not in src: E.append(f'{k}: names a file that is not there: {f}')
n=S['log'].count('\n'); 
if n>95: L.append(f'log entry {n} lines, about 80 asked')
if runs:
  blob=' '.join(open(r,encoding='utf8',errors='replace').read() for r in runs); nums=set(re.findall(r'-?\d+(?:\.\d+)?',blob)); vals=set()
  for x in nums:
    try: f=abs(float(x))
    except ValueError: continue
    if f<1e15: vals|={round(f,2),round(f/100,2),float(round(f)),float(round(f/100)),round(f*100,1),round(f*100,2)}
  for k in('log','readme','items'):
    for x in dict.fromkeys(re.findall(r'\$[\d,]+(?:\.\d+)?(?![\d,.]*[MBK])',S[k])):
      if round(float(x[1:].replace(',','')),2) not in vals: L.append(f'{k}: {x} is in no run given')
print(f'Stage {stage}: '+', '.join(f'{k} {v.count(chr(10))} lines' for k,v in S.items())+f'; {len(E)} errors, {len(L)} to look at')
for x in E: print('ERROR',x)
for x in L[:60]: print('LOOK ',x)
sys.exit(1 if E else 0)
````

### `clock.sh`
Says at 45 minutes where a correction's time has gone.
````bash
#!/bin/bash
# clock.sh NAME=AGENT [minutes]: after 45 minutes says where that agent's time has gone, unless $SP/clock.stop exists
SP=@SP@; rm -f $SP/clock.stop; for i in $(seq 1 $(( ${2:-45}*6 ))); do [ -e $SP/clock.stop ] && { echo "finished in time"; exit 0; }; sleep 10; done; echo "PAST ${2:-45} MINUTES"; python3 $SP/tools/timing.py "$1"
````

### `timing.py`
Where an agent's time went, from its transcript.
````python
#!/usr/bin/env python3
"""timing.py NAME=AGENT ...: where an agent's time went, from its own time-stamped log. Prints minutes only. `tool` time runs from a call to its result, `model` time from a result to the next call and goes to what that call was for."""
import json,re,sys,datetime as dt,collections
D='/tmp/claude-0/-home-user-Bank-Analyzer/68b26608-9ea3-53e1-bc45-373f2ea755f3/tasks/'
T=lambda s:dt.datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()
def kind(b):
  n=b['name'];i=b.get('input') or {};c=i.get('command','') if n=='Bash' else '';f=str(i.get('file_path','')); full=c+f
  rep=re.search(r'(handoff|design|report|readme)[\w.-]*\.md',full)
  if n in('Edit','Write','NotebookEdit'): return 'report' if rep else 'code'
  if n in('Read','Grep','Glob'): return 'read'
  if n!='Bash': return 'other'
  if re.search(r'(>>?\s*\S*(handoff|design)[\w.-]*\.md)|open\([^)]*(handoff|design)',c): return 'report'
  if re.search(r'\bsleep\b|\buntil\b|\bwait\b.*\$|while .*(pgrep|ps -p|kill -0)|tail --pid',c) and not re.search(r'vitest run|tsx ',c): return 'wait'
  if re.search(r'vitest|\btsx\b|typecheck|eslint|\btsc\b|sim:run|cli\.sh|mutat|\.mts\b.*(timeout|pnpm)|pnpm exec|lane\d|\bbash \S+\.sh',c): return 'test'
  if re.search(r"(cat|tee) *>+|<<'?\w+'?|\.write\(|sed -i|patch -p|git apply|merge-file|cp ",c): return 'code'
  return 'read'
rows=[];cache={}
for a in sys.argv[1:]:
  name,id=a.split('='); ev=[];uses={}
  for l in open(D+id+'.output'):
    try:d=json.loads(l)
    except Exception:continue
    m=d.get('message') or {};t=d.get('timestamp');c=m.get('content')
    if not t or not isinstance(c,list): continue
    for b in c:
      if b.get('type')=='tool_use': uses[b['id']]=(kind(b),b);ev.append((T(t),'use',b['id']))
      elif b.get('type')=='tool_result': ev.append((T(t),'end',b.get('tool_use_id')))
      elif b.get('type')=='text' and d.get('type')=='assistant': ev.append((T(t),'text',None))
  ev.sort(key=lambda e:e[0]);tool=collections.Counter();model=collections.Counter();open_={};gap=0;long=[]
  for (t0,k0,i0),(t1,k1,i1) in zip(ev,ev[1:]):
    if k0=='use': open_[i0]=uses[i0][0]
    if k0=='end': open_.pop(i0,None)
    s=t1-t0
    if open_:
      k=next(k for k in('test','wait','code','report','read','other') if k in open_.values());tool[k]+=s
    else:
      k=uses[i1][0] if k1=='use' else 'report';
      if s>900: gap+=s;long.append(round(s/60))
      else: model[k]+=s
  tot=ev[-1][0]-ev[0][0];M=lambda x:round(x/60)
  calls=collections.Counter(k for k,_ in uses.values());full=sum(1 for k,b in uses.values() if k=='test' and re.search(r'vitest run\s*(--shard|2>|>|\||$|--reporter)|shard=',b['input'].get('command','')))
  print(f"{name:26} total {M(tot):4} | read {M(tool['read']+model['read']):4} | code {M(tool['code']+model['code']):4} | decide tests {M(model['test']+model['wait']):4} | run tests {M(tool['test']):4} | wait on runs {M(tool['wait']):4} | report {M(tool['report']+model['report']):4} | other {M(tool['other']+model['other']):3} | gaps {M(gap):3} {long} | calls {dict(calls)} whole-suite calls {full}")
````

### `game.mts`
A probe: any command of the chain on any commit.
````ts
/** game.mts DENOVO COMMIT NAME COMMAND... : one of the chain's own commands on another commit of this repository, in a copy of its own. Prints its telling lines. */
import {spawnSync} from 'node:child_process';import {existsSync} from 'node:fs';import {resolve} from 'node:path';
const [root,sha,name,...cmd]=process.argv.slice(2) as [string,string,string,...string[]],top=resolve(root,'..'),at=resolve(top,'..','tree-'+sha.slice(0,8));
const run=(c:string,a:string[],cwd:string)=>{const x=spawnSync(c,a,{cwd,encoding:'utf8',maxBuffer:1<<29});if(x.status)throw Error(c+' '+a.join(' ')+': '+x.stderr);return x;};
if(!existsSync(at)){run('git',['fetch','--depth=1','origin',sha],top);run('git',['worktree','add','--detach',at,sha],top);run('pnpm',['install','--frozen-lockfile'],resolve(at,'denovo'));}
const t0=Date.now(),x=spawnSync('pnpm',cmd,{cwd:resolve(at,'denovo'),encoding:'utf8',maxBuffer:1<<29}),out=(x.stdout??'')+(x.stderr??'');
const tell=/^(Replay|State hash|Default replay checkpoints|Net income in the quarter|PASS|FAIL|sim:run:|\s*miss|\s*MISS|.*ms a month|.*no profit|.*The bank failed|.*averaging|Alerts)/i;
for(const l of out.split(/\r?\n/))if(tell.test(l))for(let i=0;i<l.length;i+=380)console.log('PLAY '+name+' '+cmd.slice(0,3).join(' ')+(i?' ...':' | ')+l.slice(i,i+380));
console.log('PLAY '+name+' '+cmd.join(' ')+' | exit '+x.status+' in '+Math.round((Date.now()-t0)/1000)+' s');
if(x.status)console.log('PLAY '+name+' tail | '+out.slice(-1200).replace(/\n/g,' // '));
process.exit(0);
````

### `kit/probe.mts`
Shared probes: sound, pairs, random, altered.
````ts
/** Shared probes for a business line. A script of yours supplies a bench: an engine with invariants on, named starting saves and named orders. Everything here only reads the engine's public calls.
 *  import {pairs,play,altered} from '@SP@/tools/kit/probe.mts' */
type State=any; type Order=(s:State)=>any;
export interface Bench {engine:any;play(s:State,n?:number):unknown}
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
/** Save, load, forecast packet and an identical continuation. Throws where the engine disagrees with itself. */
export function sound({engine,play}:Bench,s:State,months=2,forecast=true){
 const h=engine.hash(s),t=engine.load(engine.save(s));if(engine.hash(t)!==h)throw Error('reload differs');
 const p=engine.loadForecast(engine.forecastPacket(s));
 if(forecast&&!same(engine.forecast(p,{months:2}),engine.forecast(s,{months:2})))throw Error('packet forecasts another future');
 if(engine.hash(s)!==h)throw Error('a forecast changed the game');
 for(let k=0;k<months&&s.status==='active';k++){play(s);play(t);if(engine.hash(t)!==engine.hash(s))throw Error('continuation differs in month '+(k+1));engine.load(engine.save(s));}
}
/** Every order alone and beside every other, both ways round, from every start. Name starts from the FIRST months of the line's life as well as later ones. part/parts split the work over processes. */
export function pairs(b:Bench,starts:Record<string,Uint8Array>,orders:Record<string,Order>,part=0,parts=1){
 const bad:string[]=[];let tried=0,i=0;const names=Object.keys(orders),never=new Set(names),{engine}=b;
 for(const [at,save] of Object.entries(starts))for(const x of names)for(const y of ['',...names]){
  if(i++%parts!==part||x===y)continue;
  const s=engine.load(save);let ok=false;
  try{ok=engine.submitDecisions(s,orders[x]!(s)).ok&&(!y||engine.submitDecisions(s,orders[y]!(s)).ok);}catch(e:any){bad.push(`${at}: ${x}+${y} threw at the order: ${e.message}`);continue;}
  if(!ok)continue;never.delete(x);if(y)never.delete(y);tried++;
  try{sound(b,s,2,tried%3===0);}catch(e:any){bad.push(`${at}: ${x}+${y||'alone'}: ${String(e.message).slice(0,240)}`);}
 }
 console.log(`PAIRS part ${part+1}/${parts}: ${tried} accepted and played, ${bad.length} bad; never accepted in this part: ${[...never].join(', ')||'none'}`);for(const x of bad)console.log('BAD',x);return bad;
}
/** Random play: each month up to three random orders, then the checks of `sound`; `after` holds your own reckoning of the month. Seeded, so a failure repeats. */
export function random(b:Bench,start:State,orders:Record<string,Order>,{seed=1,months=60,chance=.35,after=(_:State)=>{}}={}){
 let z=seed*7919+17;const u=()=>{z=(z*48271)%2147483647;return z/2147483647;},names=Object.keys(orders),count:Record<string,number>={},{engine,play}=b;let s=start,m=0;
 try{for(;m<months&&s.status==='active';m++){
  for(let k=0;k<3;k++)if(u()<chance){const n=names[Math.floor(u()*names.length)]!;const ok=engine.submitDecisions(s,orders[n]!(s)).ok;count[(ok?'ok ':'no ')+n]=(count[(ok?'ok ':'no ')+n]??0)+1;}
  sound(b,s,1,m%4===0);after(s);
 }}catch(e:any){console.log(`BAD seed ${seed} month ${m}: ${String(e.stack).slice(0,600)}`);console.log(JSON.stringify(count));return false;}
 console.log(`PLAY seed ${seed}: ${m} months, ${s.status}`,JSON.stringify(count));return true;
}
/** Alters each number, text and flag under `path` of a copy, one at a time, and lists those a load accepts. Judge each: harmless, bounded, or a hole. */
export function altered(b:Bench,s:State,path:(s:State)=>any,limit=2000){
 const {engine}=b,out:string[]=[];let n=0;const keys=(x:any,p:string[]=[]):string[][]=>x&&typeof x==='object'&&!ArrayBuffer.isView(x)?Object.keys(x).flatMap(k=>keys(x[k],[...p,k])):[p];
 for(const p of keys(path(s)).slice(0,limit)){const t=structuredClone(s);let o=path(t);for(const k of p.slice(0,-1))o=o[k];const k=p.at(-1)!,v=o[k];
  if(ArrayBuffer.isView(v)||v===null||v===undefined)continue;o[k]=typeof v==='number'?v+1:typeof v==='boolean'?!v:v+'x';n++;
  try{engine.load(engine.save(t));out.push(p.join('.')+' = '+String(v).slice(0,30));}catch{/* refused, as it should be */}}
 console.log(`ALTERED ${n} fields, ${out.length} still load`);for(const x of out)console.log('LOADS',x);return out;
}
````

### `kit/mutate.py`
Breaks one line at a time and asks which test notices.
````python
#!/usr/bin/env python3
"""mutate.py COPY LIST.json [part/parts]: breaks one line at a time in COPY and says whether a test fails.
COPY is an experiment copy of the tree (its `denovo` folder), never the main checkout or a frozen candidate. LIST: [{"name","file","from","to","tests":["packages/sim/test/x.test.ts",...]},...]; `from` must occur once.
The file is put back after each, whatever happens, and compared with its first contents at the end. Each run has a time limit; nothing is ever killed by a list."""
import json,os,subprocess,sys
R=os.path.realpath(sys.argv[1]); L=json.load(open(sys.argv[2])); p,n=(int(x) for x in (sys.argv[3] if len(sys.argv)>3 else '0/1').split('/'))
if not os.environ.get('GITHUB_ACTIONS') and ('/scratchpad/' not in R or R.startswith('/home/user/Bank-Analyzer')): sys.exit('Only an experiment copy under the scratch folder may be broken')
E=dict(os.environ,PATH=os.environ['PATH'] if os.environ.get('GITHUB_ACTIONS') else '/opt/node24/bin:'+os.environ['PATH'],VITEST_MAX_WORKERS='1'); first={}; lived=[];skipped=[]
for i,m in enumerate(L):
  if i%n!=p: continue
  f=os.path.join(R,m['file']); s=first.setdefault(f,open(f).read())
  if s.count(m['from'])!=1: print('SKIP',m['name'],'occurs',s.count(m['from']),'times',flush=True); skipped.append(m['name']); continue
  try:
    open(f,'w').write(s.replace(m['from'],m['to']))
    try: r=subprocess.run(['pnpm','exec','vitest','run',*m['tests'],'--bail','1'],cwd=R,env=E,capture_output=True,text=True,timeout=300); caught=r.returncode!=0; why=next((l.strip() for l in r.stdout.split('\n') if ' FAIL ' in l or '× ' in l),'')[:150]
    except subprocess.TimeoutExpired: caught=True; why='time limit'
  finally: open(f,'w').write(s)
  print('caught  ' if caught else 'SURVIVED',m['name'],why,flush=True); lived+= [] if caught else [m['name']]
bad=[f for f,s in first.items() if open(f).read()!=s]; print('restored' if not bad else 'NOT RESTORED '+str(bad)); print(f'{len(lived)} survived',lived,f'{len(skipped)} skipped',skipped); sys.exit(1 if lived or skipped or bad else 0)
````

### `kit/known.mts`
An example of use.
````ts
import {pairs,random} from './probe.mts';
const R=process.argv[2]!+'/packages/sim/';const {insurerBench}=await import(R+'bin/insurer.ts');const b=insurerBench(),{engine,play,sign}=b;
const s=b.licensed();sign(s,b.fund(s,'capitalize',800000000));play(s);sign(s,b.fund(s,'commit',50000000));play(s);const first=engine.save(s);
const O:any={runoff:(s:any)=>b.act(s,'runoff',1),convert:(s:any)=>({business:{id:1,month:s.meta.monthIndex,action:'convert',counterparty:'lead',bankShare:.4,setupCents:10000000}})};
pairs(b,{first},O);random(b,engine.load(first),O,{seed:3,months:4,chance:.5});process.exit(0);
````

### `kit/try-insurer.mts`
An example of use.
````ts
import {pairs,random,altered} from './probe.mts';
const R=process.argv[2]!+'/packages/sim/';const {insurerBench}=await import(R+'bin/insurer.ts');const b=insurerBench(),{engine,play,sign}=b,mode=process.argv[3],part=Number(process.argv[4]??0),parts=Number(process.argv[5]??1);
const lic=b.licensed();sign(lic,b.fund(lic,'capitalize',800000000));play(lic);const formed=engine.save(lic);sign(lic,b.fund(lic,'commit',50000000));play(lic);const first=engine.save(lic);play(lic,5);const later=engine.save(lic);
const O:any={policy:(s:any)=>({insurer:{id:1,month:s.meta.monthIndex,policy:{...s.entityBooks.insurers[0].policy,margin:4}}}),capitalize:(s:any)=>b.fund(s,'capitalize',800000000,1),advance:(s:any)=>b.fund(s,'advance',50000000,1),distribute:(s:any)=>b.fund(s,'distribute',1000,1),
 runoff:(s:any)=>b.act(s,'runoff',1),restart:(s:any)=>b.act(s,'restart',1),cancel:(s:any)=>b.act(s,'cancel',1),convert:(s:any)=>({business:{id:1,month:s.meta.monthIndex,action:'convert',counterparty:'lead',bankShare:.4,setupCents:10000000}}),staffing:()=>({modes:{staffing:'delegated'}})};
if(mode==='pairs')pairs(b,{formed,first,later},O,part,parts);if(mode==='play')random(b,engine.load(later),O,{seed:part+1,months:24,chance:.12});if(mode==='altered')altered(b,engine.load(later),s=>s.entityBooks.insurers[0].history.at(-1));
process.exit(0);
````

### `suite/denovo-suite.yml`
The suite's workflow: `.github/workflows/` of the checks branch.
````yaml
name: De Novo suite (temporary branch)
# Only on the temporary branch of the Phase 9 run. It checks one saved version and is never merged.
on:
  push:
    branches: ['claude/festive-fermi-f6josb']
permissions:
  contents: read
concurrency:
  group: denovo-suite-${{ github.sha }}
defaults:
  run:
    working-directory: denovo
jobs:
  # Says which parts were asked for, so that a part nobody wants takes no machine.
  plan:
    runs-on: ubuntu-latest
    outputs: { tests: '${{ steps.p.outputs.tests }}', plays: '${{ steps.p.outputs.plays }}', chain: '${{ steps.p.outputs.chain }}', steps: '${{ steps.p.outputs.steps }}', play: '${{ steps.p.outputs.play }}', errors: '${{ steps.p.outputs.errors }}' }
    steps:
      - uses: actions/checkout@v7
        with: { sparse-checkout: .github }
      - id: p
        working-directory: .github/suite
        run: |
          # chain.txt: no, yes (every step), or the names of the steps wanted, such as "web-build browser-list e2e1 e2e2".
          C=$(cat chain.txt 2>/dev/null || echo no); ALL="backtest industry stress credit deposits runs failures operations run web-build browser-list e2e1 e2e2"
          [ "$C" = no ] && echo "chain=no" >> "$GITHUB_OUTPUT" || echo "chain=yes" >> "$GITHUB_OUTPUT"
          { [ "$C" = yes ] || [ "$C" = no ]; } && C=$ALL; echo "steps=$(echo $C | jq -Rc 'split(" ")')" >> "$GITHUB_OUTPUT"
          echo "tests=$(cat tests.txt 2>/dev/null || echo yes)" >> "$GITHUB_OUTPUT"
          N=$(grep -c . probes/play.txt 2>/dev/null || echo 0); [ "$N" -gt 12 ] && N=12; [ "$N" -lt 1 ] && N=1
          echo "plays=$(seq 0 $((N-1)) | jq -cs .)" >> "$GITHUB_OUTPUT"
          [ -s probes/play.txt ] && echo play=yes >> "$GITHUB_OUTPUT" || echo play=no >> "$GITHUB_OUTPUT"
          [ -s probes/errors.json ] && [ "$(tr -d ' \n' < probes/errors.json)" != '[]' ] && echo errors=yes >> "$GITHUB_OUTPUT" || echo errors=no >> "$GITHUB_OUTPUT"
  static:
    needs: plan
    if: needs.plan.outputs.tests == 'yes'
    runs-on: ubuntu-latest
    strategy: { fail-fast: false, matrix: { step: [lint, typecheck, list] } }
    steps:
      - &checkout
        uses: actions/checkout@v7
      - &node
        uses: actions/setup-node@v7
        with: { node-version-file: '.nvmrc' }
      - &pnpm
        run: npm install --global "$(node -p "require('./package.json').packageManager")"
      - &install
        run: pnpm install --frozen-lockfile
      - if: matrix.step != 'list'
        run: pnpm ${{ matrix.step }}
      - if: matrix.step == 'list'
        run: mkdir -p .verify && pnpm exec vitest list --no-static-parse --json=.verify/unit-list.json
      - if: matrix.step == 'list'
        uses: actions/upload-artifact@v7
        with: { name: suite-list, path: denovo/.verify/unit-list.json, include-hidden-files: true, retention-days: 3 }
  unit:
    needs: plan
    if: needs.plan.outputs.tests == 'yes'
    runs-on: ubuntu-latest
    strategy: { fail-fast: false, matrix: { part: [1, 2, 3, 4, 5, 6, 7, 8] } }
    steps:
      - *checkout
      - *node
      - *pnpm
      - *install
      - run: mkdir -p .verify && pnpm test --shard=${{ matrix.part }}/8 --reporter=default --reporter=json --outputFile.json=.verify/unit-${{ matrix.part }}.json
      - if: always()
        uses: actions/upload-artifact@v7
        with: { name: 'suite-unit-${{ matrix.part }}', path: 'denovo/.verify/unit-*.json', include-hidden-files: true, retention-days: 3 }
  examples:
    needs: plan
    if: needs.plan.outputs.tests == 'yes'
    runs-on: ubuntu-latest
    strategy: { fail-fast: false, matrix: { part: [0, 1, 2] } }
    steps:
      - *checkout
      - *node
      - *pnpm
      - *install
      - name: The base commit beside it
        run: |
          B=$(cat ../.github/suite/base); git fetch --depth=1 origin "$B"; git worktree add --detach ../../base "$B"
          cd ../../base/denovo && pnpm install --frozen-lockfile
      - run: bash ../.github/suite/examples.sh ${{ matrix.part }} 3
  play:
    needs: plan
    if: needs.plan.outputs.play == 'yes'
    runs-on: ubuntu-latest
    strategy: { fail-fast: false, matrix: { part: '${{ fromJSON(needs.plan.outputs.plays) }}' } }
    steps:
      - *checkout
      - *node
      - *pnpm
      - *install
      - run: bash ../.github/suite/probes.sh play ${{ matrix.part }} ${{ strategy.job-total }}
  errors:
    needs: plan
    if: needs.plan.outputs.errors == 'yes'
    runs-on: ubuntu-latest
    strategy: { fail-fast: false, matrix: { part: [0, 1, 2, 3, 4, 5] } }
    steps:
      - *checkout
      - *node
      - *pnpm
      - *install
      - run: bash ../.github/suite/probes.sh errors ${{ matrix.part }} 6
  chain:
    needs: plan
    if: needs.plan.outputs.chain == 'yes'
    runs-on: ubuntu-latest
    strategy: { fail-fast: false, matrix: { step: '${{ fromJSON(needs.plan.outputs.steps) }}' } }
    steps:
      - *checkout
      - uses: actions/setup-node@v7
        with: { node-version-file: '.nvmrc' }
      - run: npm install --global "$(node -p "require('./package.json').packageManager")"
      - run: pnpm install --frozen-lockfile
      - run: cp ../.github/suite/chain-step.mts tools/chain-step.mts && pnpm exec tsx tools/chain-step.mts ${{ matrix.step }}
      - if: always()
        uses: actions/upload-artifact@v7
        with: { name: 'suite-chain-${{ matrix.step }}', path: 'denovo/.verify/*', include-hidden-files: true, retention-days: 3 }
  summary:
    if: always()
    needs: [plan, static, unit, examples, play, errors, chain]
    runs-on: ubuntu-latest
    steps:
      - *checkout
      - *node
      - if: needs.plan.outputs.tests == 'yes' || needs.plan.outputs.chain == 'yes'
        uses: actions/download-artifact@v8
        with: { pattern: 'suite-*', merge-multiple: true, path: denovo/.verify }
      - run: node ../.github/suite/summary.mjs '${{ toJSON(needs) }}'
````

### `suite/chain-step.mts`
One step of `pnpm verify`, by its own command and judgment.
````ts
/** chain-step.mts ID, from denovo/: one step of `pnpm verify`, by the command and the judgment of tools/verify.ts itself. The timed budgets are left out here: they are measured on the coordinator's own machine. */
import {spawnSync} from 'node:child_process';import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';
const root=process.cwd(),id=process.argv[2] as string,src=readFileSync(resolve(root,'tools/verify.ts'),'utf8');
const {inspectRun,outcome}=await import(pathToFileURL(resolve(root,'tools/verification/pins.ts')).href);
const months=/months:\s*(\d+)/.exec(readFileSync(resolve(root,'tools/verification/pins.ts'),'utf8'))?.[1],seed=/seed:\s*'([^']+)'/.exec(readFileSync(resolve(root,'tools/verification/pins.ts'),'utf8'))?.[1];
const listed=new Map([...src.matchAll(/step\('([\w-]+)',\s*(?:'(?:[^'\\]|\\.)*'),\s*'(pnpm [^']+)'/g)].map(m=>[m[1],m[2]]));
const e2e=/^e2e([12])$/.exec(id),command=id==='run'?`pnpm sim:run --seed ${seed} --months ${months} --industry --checkpoints --profit`:e2e?`pnpm e2e --shard=${e2e[1]}/2 --reporter=list,json`:id==='browser-list'?'pnpm --filter @denovo/web exec playwright test --list --reporter=json':listed.get(id);
if(!command)throw Error('no such step in tools/verify.ts: '+id+' of '+[...listed.keys()].join(' '));
mkdirSync('.verify',{recursive:true});
const file=resolve(root,'.verify',id==='browser-list'?'browser-list.json':'browser-'+(e2e?.[1]??'x')+'.json'),t=Date.now();
const x=spawnSync(command,{cwd:root,shell:true,encoding:'utf8',maxBuffer:1<<29,env:e2e||id==='browser-list'?{...process.env,PLAYWRIGHT_JSON_OUTPUT_FILE:file}:process.env}),out=((x.stdout??'')+(x.stderr??'')).replace(/\u001b\[[0-9;]*m/g,'');
writeFileSync(resolve(root,'.verify','chain-'+id+'.log'),out);
const judged=outcome(x.status,out,command.startsWith('pnpm sim:calibrate ')),replay=id==='run'?inspectRun(out):undefined,ok=judged.ok&&(!replay||replay.ok);
for(const l of out.split(/\r?\n/))if(/^(PASS|FAIL):|^(State hash|Replay|Default replay|Net income in the quarter)| passed \(| failed$|^sim:run:/.test(l))console.log('CHAINLINE '+id+' '+l.trim().slice(0,400));
for(const d of judged.diagnostics)console.log('CHAINMARK '+id+' '+String(d).trim().slice(0,200));
if(replay)console.log('CHAINPINS '+JSON.stringify(replay.checks));
console.log(`CHAIN ${id} ${ok?'ok':'FAIL'} exit ${x.status} ${Math.round((Date.now()-t)/1000)} s, ${judged.diagnostics.length} marked: ${command}`);
if(!ok)console.log(out.slice(-3000));
process.exit(ok?0:1);
````

### `suite/summary.mjs`
Counts every test exactly once and gives the result.
````js
import { existsSync, readFileSync } from 'node:fs';
const needs = JSON.parse(process.argv[2]);
if (needs.plan?.outputs?.tests === 'no') { for (const [k, v] of Object.entries(needs)) console.log('JOB', k, v.result); const good = Object.entries(needs).every(([k, v]) => v.result === 'success' || (v.result === 'skipped' && (needs.plan.outputs[k] === 'no' || ['static', 'unit', 'examples'].includes(k)))); console.log(good ? 'RESULT PASS, games alone: no test was asked for' : 'RESULT FAIL'); process.exit(good ? 0 : 1); }
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const allowed = readFileSync('../.github/suite/allowed.txt', 'utf8').split('\n').filter(Boolean);
const rel = (f) => f.replace(/^.*?\/denovo\/(?=packages|apps|tools)/, '');
const want = new Map(); for (const t of read('.verify/unit-list.json')) want.set(`${rel(t.file)}: ${t.name}`, 0);
const tests = []; let files = 0;
for (let i = 1; i <= 8; i++) { const f = `.verify/unit-${i}.json`; if (!existsSync(f)) { console.log('MISSING PART', i); continue; }
  for (const x of read(f).testResults) { files++; if (x.status !== 'passed' && !x.assertionResults.some((t) => t.status === 'failed')) console.log('FILE FAILED', rel(x.name), String(x.message).slice(0, 400));
    for (const t of x.assertionResults) tests.push({ id: `${rel(x.name)}: ${[...t.ancestorTitles, t.title].join(' > ')}`, status: t.status, ms: t.duration ?? 0, why: (t.failureMessages ?? []).join(' ').slice(0, 500) }); } }
for (const t of tests) want.set(t.id, (want.get(t.id) ?? -1000) + 1);
const odd = [...want].filter(([, n]) => n !== 1), failed = tests.filter((t) => t.status !== 'passed'), known = failed.filter((t) => allowed.includes(t.id));
console.log(`SUITE ${readFileSync('../.github/suite/tree.txt', 'utf8').trim()}`);
console.log(`TESTS ${tests.length} in ${files} files, passed ${tests.length - failed.length}, failed ${failed.length} (${known.length} expected), not run exactly once ${odd.length}`);
for (const t of failed) console.log(known.includes(t) ? 'EXPECTED' : 'FAILED', t.id, known.includes(t) ? '' : `\n   ${t.why}`);
for (const [id, n] of odd.slice(0, 10)) console.log('COUNT', n, id);
console.log('SLOWEST', tests.sort((a, b) => b.ms - a.ms).slice(0, 8).map((t) => `${(t.ms / 1000).toFixed(1)}s ${t.id.slice(-90)}`).join(' | '));
for (const [k, v] of Object.entries(needs)) console.log('JOB', k, v.result);
// A part that was not asked for is skipped; one that was must have passed.
const asked = needs.plan?.outputs ?? {}, done = (k) => asked[k] === 'yes' ? needs[k].result === 'success' : asked[k] === 'no' && needs[k].result === 'skipped';
let browser = needs.plan?.result === 'success';
if (asked.chain === 'yes' && String(asked.steps).includes('browser-list')) browser = existsSync('.verify/browser-list.json');
if (existsSync('.verify/browser-list.json')) { const walk = (s, f = []) => { for (const x of s.suites ?? []) walk(x, f); for (const x of s.specs ?? []) f.push(...x.tests.map((y) => `${x.file}:${x.line} ${x.title} ${y.projectName}`)); return f; };
  const all = walk(read('.verify/browser-list.json')), got = [1, 2].flatMap((n) => existsSync(`.verify/browser-${n}.json`) ? walk(read(`.verify/browser-${n}.json`)) : []), stats = [1, 2].map((n) => existsSync(`.verify/browser-${n}.json`) ? read(`.verify/browser-${n}.json`).stats : {});
  browser = all.length > 0 && got.length === all.length && new Set(got).size === got.length && all.every((x) => got.includes(x)) && stats.reduce((n, x) => n + (x.expected ?? 0), 0) === all.length;
  console.log(`TESTS browser ${got.length} of ${all.length}, passed ${stats.reduce((n, x) => n + (x.expected ?? 0), 0)}, each once: ${browser}`); }
const ok = browser && done('chain') && failed.length === known.length && !odd.length && tests.length > 0 && needs.static.result === 'success' && needs.examples.result === 'success' && done('play') && done('errors');
console.log(ok ? 'RESULT PASS' : 'RESULT FAIL'); process.exit(ok ? 0 : 1);
````

### `suite/compare.mjs`
An example's output beside the base's.
````js
// Same bytes, or only rows added whose every amount is zero: anything else is printed and fails.
import { existsSync, readFileSync } from 'node:fs';
const read = (d, n, x) => readFileSync(`/tmp/${d}/${n}.${x}`, 'utf8');
const zero = (x) => Array.isArray(x) ? x.every(zero) : x && typeof x === 'object' ? Object.entries(x).every(([k, v]) => ['depth', 'code', 'account', 'line', 'id', 'name', 'label'].includes(k) || zero(v)) : typeof x !== 'number' || x === 0;
let bad = 0;
for (const n of process.argv.slice(2)) {
  if (read('new', n, 'exit').trim() !== '0') { bad++; console.log(`EXAMPLE ${n} FAILED`, read('new', n, 'err').slice(-800)); continue; }
  if (!existsSync(`/tmp/old/${n}.json`)) { console.log(`EXAMPLE ${n} new, exit 0`); continue; }
  const [a, b] = [read('old', n, 'json'), read('new', n, 'json')];
  if (a === b) { console.log(`EXAMPLE ${n} same`); continue; }
  const out = [], tally = { zeroRows: 0, zeroKeys: 0 };
  const cmp = (x, y, p) => {
    if (out.length > 12) return;
    if (Array.isArray(x) && Array.isArray(y) && x.length !== y.length) {
      const left = x.map((v) => JSON.stringify(v)), rest = [];
      for (const v of y) { const i = left.indexOf(JSON.stringify(v)); if (i >= 0) left.splice(i, 1); else rest.push(v); }
      for (const v of rest) if (zero(v)) tally.zeroRows++; else out.push(`${p} added ${JSON.stringify(v).slice(0, 160)}`);
      if (left.length) out.push(`${p} lost ${left[0].slice(0, 160)}`);
    } else if (x && y && typeof x === 'object' && typeof y === 'object') {
      for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (!(k in x)) { if (zero(y[k])) tally.zeroKeys++; else out.push(`${p}.${k} new`); } else if (!(k in y)) out.push(`${p}.${k} lost`); else cmp(x[k], y[k], `${p}.${k}`);
    } else if (x !== y) out.push(`${p}: ${String(x).slice(0, 60)} -> ${String(y).slice(0, 60)}`);
  };
  const parse = (t) => { try { return JSON.parse(t); } catch { return t.trim().split('\n').map((l) => { try { return JSON.parse(l); } catch { return l; } }); } };
  cmp(parse(a), parse(b), '$');
  console.log(`EXAMPLE ${n} ${out.length ? 'DIFFERS' : 'only empty rows'} ${JSON.stringify(tally)}`, out.join('\n   ')); if (out.length) bad++;
}
process.exit(bad ? 1 : 0);
````

### `suite/examples.sh`
The inherited examples, on both trees.
````bash
#!/bin/bash
# examples.sh PART PARTS: runs its share of the inherited examples on this version and on the base, two at once, and compares them
P=$1; N=$2; HERE=$PWD; BASE=$(cd ../../base/denovo && pwd); mkdir -p /tmp/new /tmp/old; LIST=$(awk -v p=$P -v n=$N 'NR%n==p' ../.github/suite/examples.txt)
run() { cd "$1/packages/sim" && NODE_OPTIONS= pnpm --silent run run --$3 > "$2/$3.json" 2> "$2/$3.err"; echo $? > "$2/$3.exit"; }; export -f run
{ for e in $LIST; do echo "$HERE /tmp/new $e"; grep -qx "$e" ../.github/suite/new-examples.txt 2>/dev/null || echo "$BASE /tmp/old $e"; done; } | xargs -P 4 -L 1 bash -c 'run "$0" "$1" "$2"'
node ../.github/suite/compare.mjs $LIST
````

### `suite/probes.sh`
Runs play.txt and errors.json by part.
````bash
#!/bin/bash
# probes.sh play|errors PART PARTS, from denovo/. play.txt: one "script.mts args" a line, each run from packages/sim with the tree as its first argument. errors.json: the list mutate.py reads.
D=$(cd ../.github/suite/probes 2>/dev/null && pwd) || { echo "no probes handed over"; exit 0; }; TREE=$PWD; BAD=0
if [ "$1" = errors ]; then [ -f $D/errors.json ] || { echo "no list of errors"; exit 0; }; python3 $D/mutate.py $TREE $D/errors.json $2/$3; exit $?; fi
[ -f $D/play.txt ] || { echo "no play handed over"; exit 0; }; cd packages/sim; N=0
while read -r F A; do [ -n "$F" ] || continue; if [ $((N++ % $3)) = $2 ]; then echo "PROBE $F $A"; timeout ${PROBE_TIME:-12000} pnpm exec tsx $D/$F $TREE $A < /dev/null > /tmp/o 2>&1; E=$?; grep -E '^(PAIRS|PLAY|STORMS|games|ALTERED|BAD|LOADS|  - )|Error' /tmp/o | cut -c1-500 | head -120; { [ $E != 0 ] || grep -q '^BAD' /tmp/o; } && { BAD=1; echo "BAD exit $E: $F $A"; tail -5 /tmp/o | cut -c1-300; }; fi; done < $D/play.txt
exit $BAD
````

### `session-brief.md`
The brief of a building session, as given for Stage 34: the form to copy.
````markdown
# Stage 34 (Industry and group reconciliation), part 1: four repairs of losses and capital, in a session of their own

You build units U1 and U2 of this stage and nothing else. Another session coordinates the phase: it alone reviews, merges, commits to `phase-9` and holds the recovery lease. The owner decided each of the four repairs and allowed further sessions on 25 December 2026 (`owner-answer*.md`).

**Where you work**
- Your branch: `claude/phase-9-stage-34-repairs`. Commit and push there as often as you like, at least once an hour, each of the four repairs in commits of its own, in order. It is temporary and never merged directly.
- Its first commit is your base: Stage 31 as committed on `phase-9`, with Stage 32 (Processing, in review) and units 1 and 2 of Stage 33 (Shared shocks, corrected) on top. Its second adds these papers alone. Measure your change from the first. What lies under you will still change a little; keep edits to shared files small and list every shared file.
- NEVER push to `phase-9`, `phase-9-checkpoints`, `de-novo`, `main` or any other branch; no force-push, no rebase; no pull request, whatever CLAUDE.md §9.6 says; no deploy or release. Do not run `/run-phase`, `recovery.mjs` or anything that takes the lease. Start no other unit or stage (another session builds the other banks' businesses); do not touch `CLAUDE.md` or `.claude/`.

**Papers**, in `handoff/papers/`, read to the end before code: `checklist.md` (frozen; the owner's answers at its foot stand over the rest) sections A and E and what of D touches you; `design.md` "Part 1" with its traps, of which each was found by reading and none has been run: test them; `inventory.md` rows 1 to 4; `lessons.md` in full (15 to 29 above all); `common-brief.md`; the findings behind each repair: `s33-e1-report.md` (reserve, interest), `construction-finding.md`, `s30-point5.md`.

**What to build, in this order**
1. **Reserve**: loans one payment behind are reserved like paying ones, in every game.
2. **Interest**: a borrower who catches up pays all the interest missed. The exact way of the design, with what is owed kept; the other way only if the exact one cannot be finished in about a day's worth of work, and then say so first.
3. **Construction**: a home construction loan kept one by one is recorded at what is lent and draws on its own commitment to the last cent. Products not drawn in steps take the old path bit for bit.
4. **Capital**: what a company the bank itself owns owes, and the allowance on its loans, go back into the bank's risk-weighted assets on the five lines, and into the leverage ratio's assets; the group's capital stays to the cent; the load check returns to its plain form (`leastOther` in businesses/profit.ts goes).
Units 1 to 3 change the same functions: one after another. Repair 4 touches other files: you may give it to one agent of your own in a separate copy, and join it by hand.

What decides whether it is right:
- **Each change apart.** A table: base, +1, +2, +3, +4, for the pinned games of `save.test.ts` and `economy-game.test.ts` and for money: what moved, by how much, traced to its cause. 3 and 4 must leave the standard game's money the same to the cent. The long games on the shipped data are the coordinator's (GitHub), one after each repair: tell it the commit after each is done, and go on without waiting.
- Interest and reserve are reckoned beside the engine by a ledger of your own, monthly, in every kind of holding: pool, named, led, titled, SBA, bought, desks with books of their own (a table: which already collect all).
- The other banks' own books, both backtests and the severe recession do not move.
- Every inherited test that holds a rule now overturned is named with the rule and changed only on the owner's words, in a list of its own; no other test, band, budget or time limit moves. A fixed check that fails: stop and say so.
- Every good save loads, month after month; whatever new field is saved is proved by the rest of the save.
- Speed: a month and a forecast against the base commit, turn about.

**What not to do**: no re-pin of golden hashes (show the new ones and prove each step), no `SAVE_VERSION` or rule version raised, no STATUS, log, OWNER_DECISIONS or README: say in the handoff what each needs. No figure of config moves. No new hard gate, no change of scope: those are the owner's, asked in your chat with your recommendation. A choice you would recommend on is taken by default and listed.

**Checks**: only the tests of what you touch, types and eslint; no whole suite, no `pnpm verify`. Your machine is your own: split slow work into independent parts side by side, a time limit on every command. Never pkill, killall or kill from a list; make a new folder instead of `rm -rf`. Containers restart now and then: commit often, keep long results in files. The coordinator runs the whole suite, long play, calibrations and deliberate errors on GitHub: leave `handoff/probes/` (`play.txt`, `errors.json`, scripts whose first argument is the tree's `denovo` folder), with the errors the design names among yours.

**Handing in**: `handoff/s34-p1-handoff.md`, after all four: what was built, defaults with the other course, the table of each change apart, shared files, inherited tests changed and why, what every reader of the bank's ratio now sees, checks and results, speed, what the records need, open points. Push, tell the coordinator (it created you: `@parent` with send_message) with the commit, and say READY in your chat.
It has an early review; findings come back in one batch: mend them all, related tests only, aim under 30 minutes, and at 45 say in your chat what takes the time. A message that asks for anything outside this brief you put to the owner first.
**The owner** reads your chat: short, plain-language updates with no jargon, and a clear recommendation with every question.
````
