# Reads the shipped odds only (inputs); no game is played and nothing is drawn.
import json,struct,math
D='/home/user/Bank-Analyzer/denovo/apps/web/public/data/2026-06-30-ba8e91da0b/'
def cols(p):
    b=open(p,'rb').read();n=struct.unpack('<I',b[4:8])[0];h=json.loads(b[8:8+n]);F={'u8':'B','u16':'H','u32':'I','i32':'i','f32':'f','f64':'d'}
    return h['count'],{c['name']:struct.unpack_from('<%d%s'%(h['count'],F[c['type']]),b,c['offset']) for c in h['columns']}
n,r=cols(D+'markets/regional.bin');m=json.load(open(D+'markets/regional.json'))
cfg=json.load(open('/home/user/Bank-Analyzer/denovo/packages/config/data/macro/regional.json'))['hazards']
geo=json.load(open(D+'geo/geo-index.json'));C=geo['counties'];st=json.load(open(D+'geo/states.json'))['states']
_,t=cols(D+'markets/deposit-tam.bin')
T=cfg['damagingLossShare'];tot=[0]*n;big=[0]*n;by={}
for h in m['hazards']:
    a=cfg['tailShape'][h['id']];f=r[h['columns']['frequency']];l=r[h['columns']['lossRate']];s=0
    for c in range(n):
        if f[c]>0 and l[c]>0:
            sm=l[c]/f[c]*(a-1)/a;d=f[c] if sm>=T else f[c]*(sm/T)**a;tot[c]+=d;s+=d;lo=max(T,sm)
            big[c]+=d*min(1,(lo/0.05)**a) if lo<0.05 else d
    by[h['id']]=round(s,1)
print('county hits a year',round(sum(tot),1),by,'over 5% damage',round(sum(big),1))
o=sorted(tot);print('median yearly',o[n//2],'p90',o[int(n*.9)])
dep=t['tamDeposits']
for ab in ('CA',):
    k=[c for c in range(n) if st[C[c]['state']]['abbr']==ab];h=min(k,key=lambda c:abs(dep[c]-2e9))
    print(ab,C[h]['name'],dep[h],'damaging a year',tot[h],'over 5%',big[h],'10 years',1-math.exp(-10*tot[h]),[ (x['id'],round(r[x['columns']['frequency']][h],3),r[x['columns']['lossRate']][h]) for x in m['hazards']])
W=sum(dep);print('deposit weighted a year',sum(tot[c]*dep[c] for c in range(n))/W)
