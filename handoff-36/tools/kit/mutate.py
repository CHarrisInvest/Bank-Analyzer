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
