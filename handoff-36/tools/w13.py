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
