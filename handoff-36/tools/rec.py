import json,sys
S=open('/tmp/claude-0/s/953809121399/scratchpad/S').read().strip(); P=S+'/record.json'
r=json.load(open(P)); exec(sys.stdin.read()); json.dump(r,open(P,'w'),indent=2)
print({k:(v if not isinstance(v,list) else len(v)) for k,v in r.items()})
