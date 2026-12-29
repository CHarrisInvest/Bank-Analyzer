#!/usr/bin/env python3
"""exact-figures.py TREE: test files under packages/*/test that play a game and hold an exact figure of five digits or more (with or without separators), a decimal of six places or more, or a hash in an expectation, and
that were not run at each step (base, +1, +2, final) with every expectation seen. By text alone: some figures it names are inputs of the test, not results. TREE is the `denovo` folder."""
import glob,os,re,sys
SEEN=set('agency customer-derivatives dealer-corrections desk-orders equipment issuing merchant securitization syndication-reconciliation title-company-study trading trust warehouse warehouse-corrections wealth-corrections save economy-game data-services-study syndication-lifecycle'.split())
plays=re.compile(r"createEngine|advanceMonth|\.advance\(|\bplay\(|from '\.\./bin/|-fixture'|-bench'")
figure=re.compile(r'(?<![\w.])-?(?:\d{1,3}(?:_\d{3})+|\d{5,})(?:\.\d+)?(?![\w])|(?<![\w.])-?\d+\.\d{6,}|[\'"`][0-9a-f]{16}[\'"`]')
n=0
for p in sorted(glob.glob(sys.argv[1]+'/packages/*/test/**/*.test.ts*',recursive=True)):
    s=open(p).read();name=os.path.basename(p).split('.test.')[0]
    if name in SEEN or not plays.search(s): continue
    # the value an expectation is held to, not what stands inside expect(...)
    hits=[]
    for m in re.finditer(r'\.(?:toBe|toEqual|toStrictEqual|toBeCloseTo|toMatchObject|toMatchInlineSnapshot)\(',s):
        i,d=m.end(),1
        while i<len(s) and d: d+=(s[i]=='(')-(s[i]==')');i+=1
        hits+=figure.findall(s[m.end():i-1])
    if hits: n+=1;print(os.path.relpath(p,sys.argv[1]),len(hits),' '.join(hits[:4]))
print(n,'files')
