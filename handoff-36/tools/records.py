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
