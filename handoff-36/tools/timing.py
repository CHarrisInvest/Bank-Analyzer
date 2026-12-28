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
