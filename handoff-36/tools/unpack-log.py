# unpack-log.py JOBLOG DIR: takes the packed files out of a job's log and proves each against its checksum.
import sys,re,base64,lzma,hashlib,os
os.makedirs(sys.argv[2],exist_ok=True); buf={}; sums={}
for l in open(sys.argv[1],errors='replace'):
    l=re.sub(r'^\S+Z ','',l.rstrip('\n'))
    if l.startswith('PACKSUM '): _,n,h,b=l.split(' '); sums[n]=(h,int(b)); buf[n]=[]
    elif l.startswith('PACK '):
        _,n,d=l.split(' ',2)
        if n in buf: buf[n].append(d)
    elif l.startswith('PACKEND '):
        n=l.split(' ')[1]
        if n not in buf: continue
        raw=lzma.decompress(base64.b64decode(''.join(buf[n]))) if buf[n] else b''
        ok=hashlib.sha256(raw).hexdigest()==sums[n][0]; print(n,len(raw),'ok' if ok else 'BAD SUM'); open(os.path.join(sys.argv[2],n),'wb').write(raw)
