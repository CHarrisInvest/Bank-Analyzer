# One company's books by hand arithmetic, month by month through a storm year: from the frozen figures, the sales, the luck and the storms that were drawn, and the player's cover and bonds. No line of the engine is used.
import json,math,sys
J=json.load(open(sys.argv[1]))
r=lambda x: math.floor(x+.5)
away=lambda x: -math.floor(-x+.5) if x<0 else math.floor(x+.5)
K={'p':([(0,.65),(2,.92),(6,1)],[(0,.35),(2,.72),(5,.92),(11,1)]),'c':([(0,.25),(5,.52),(11,.72),(23,.93),(31,1)],[(0,.05),(5,.22),(11,.42),(15,.5),(23,.75),(35,1)])}
def at(xs,age):
    if age>=xs[-1][0]: return 1
    for (a,v),(b,w) in zip(xs,xs[1:]):
        if a<=age<=b: return v if age==a else w if age==b else v+(w-v)*(age-a)/(b-a)
est=lambda a,m: a['b']+r((a['u']-a['b'])*at(K[a['k']][0],m-a['m']))
due_=lambda a,m: max(0,min(est(a,m),r(a['u']*at(K[a['k']][1],m-a['m'])))-a['paid'])
bears=lambda c,x: max(0,min(x-c['retention'],c['limit']))
def split(n,w):
    t=sum(w); raw=[n*x/t for x in w]; f=[math.floor(x) for x in raw]; k=n-sum(f)
    for i in sorted(range(len(w)),key=lambda i:-(raw[i]-f[i]))[:k]: f[i]+=1
    return f
coh=[];acc=[];bonds=[];cash=J['opened']['cash'];due=0;unpaid=0;pay=None;prepaid=0;payable=0;recov=0;surplus_prev=None;worst=0;nchecks=0;big={}
tax={'nolF':0,'nolS':0};covers=J['cover'];un=0;eq=cash;ytd=0;yn=(0,0);prev_ni=0;res_prev=[0,0]
def ck(name,a,b,m):
    global nchecks; nchecks+=1; d=abs(a-b)
    if d>big.get(name,(0,0))[0]: big[name]=(d,m)
unF=unS=0;curF=curS=0;refund=0;paidtax=0;nol=[0,0];open_=[0,0];Y=[0,0];un_=[0,0];cur=[0,0];rec=0;late_=[0,0]
lastreq=None;warned=False
for h in J['rows']:
    m=h['month'];E=h['engine'];cal=(6+m)%12+1
    # taxes that move at 11a: the quarter's estimate and April's refund are settled after claims and bills
    c=next((x for x in covers if x['from']<=m<x['from']+12),None)
    # policies
    ending=sum(x['p'] for x in coh if x['m']==m-12);kept=[x for x in coh if x['m']>m-12]
    cancel=r((sum(x['p'] for x in coh)-ending)*.002);ck('cancelled',cancel,h['cancelled'],m);back=0
    if cancel:
        for x,n in zip(kept,split(cancel,[x['p'] for x in kept])):
            if n: q=x['p']-n;b=r(x['u']*((x['p']-q)/x['p']));back+=b;x['u']-=b;x['b']=r(x['b']*(q/x['p']));x['p']=q
    sold=h['won']+h['renewed']
    if sold: kept.append({'m':m,'p':sold,'b':r(sold/{'discount':.9,'standard':1,'premium':1.1}[h['price']]),'u':sold})
    coh=kept;earned=0
    for x in coh: e=r(x['u']/(x['m']+12-m));earned+=e;x['u']-=e
    force=sum(x['p'] for x in coh);base=sum(x['b'] for x in coh);un=sum(x['u'] for x in coh);cov=r(base/12)
    ck('refunds',back,h['refunds'][0],m);ck('force',force,h['force'],m);ck('earned',earned,E['earned'],m);ck('unearned',un,E['unearned'],m)
    com=r(sold*.14)-r(back*.14);pt=r(.02*(sold-back));ck('commission',com,E['commission'],m);ck('premium tax',pt,E['tax'],m)
    # claims and the storms of the month
    dev=[0,0]
    for a in acc: dev['pc'.index(a['k'])]+=est(a,m)-est(a,m-1)
    inc=[0,0];borne=sum((bears(a['c'],est(a,m))-bears(a['c'],est(a,m-1))) for a in acc if a.get('c'))
    new=[]
    for i,(k,mix,ra) in enumerate((('p',.45,.58),('c',.55,.74))):
        u=r(cov*mix*ra*h['luck'][i])
        if u: a={'k':k,'m':m,'u':u,'b':r(u*h['error'][i]),'paid':0};new.append(a);inc[i]+=est(a,m)
    for u,b in h['storms']:
        a={'k':'p','m':m,'u':u,'b':b,'paid':0,'got':0,**({'c':c} if c else {})};new.append(a);inc[0]+=est(a,m)
        if c: borne+=bears(c,est(a,m))
    # what reinsurers pay from the third month, on claims paid by the last close
    got=0
    for a in acc:
        if a.get('c') and m>=a['m']+3: n=bears(a['c'],a['paid'])-a['got'];a['got']+=n;got+=n
    acc+=new;recov+=borne-got
    ck('incurred',sum(inc),sum(E['incurred']),m);ck('developed',sum(dev),sum(E['developed']),m)
    # cover: a twelfth of its premium, more over the property premium it was priced for; a quarter ahead
    ccost=cpaid=0;x=E.get('cession') or {}
    if c:
        k=m-c['from'];by=lambda n:r(c['premium']*n/12);part=by(k+1)-by(k);ccost=r(part*max(1,r(force*.45)/c['basis']));ahead=k-k%3+3
        cpaid=(0 if k%3 else by(ahead)-by(k))+payable;prepaid=by(ahead)-by(k+1);payable=ccost-part
    else: ccost=prepaid;cpaid=payable;prepaid=payable=0
    for n,v,e in (('cover cost',ccost,'cost'),('cover paid',cpaid,'paid'),('prepaid',prepaid,'prepaid'),('payable',payable,'payable'),('borne',borne,'borne'),('collected',got,'collected'),('recoverable',recov,'recoverable')): ck(n,v,x.get(e,0),m)
    # bonds: the Treasury's, two years, at the yield of the month they were bought in
    coupon=away(0);coupon=sum(b['par']*b['y']/12 for b in bonds);coupon=sum(away(b['par']*b['y']/12) for b in bonds);mat=sum(b['par'] for b in bonds if b['due']==m);bonds=[b for b in bonds if b['due']!=m]
    f=E.get('float') or {'coupons':[0,0],'matured':0,'bought':[0,0],'held':[0,0],'sold':[0,0]};ck('coupons',coupon,sum(f['coupons']),m)
    owing=pay[0]+pay[1] if pay else 0
    wage=r((h['officers']*22e6+h['seats']*17e6)*1.32/12);cost=wage+5e6+6e5
    need=sum(due_(a,m) for a in acc);left=cash-owing+due+(r(back*.14)-pt-back)+coupon+mat+got-cpaid
    # Cash that will not reach claims and bills: bonds go before their time, the soonest due first, at what the month's market gives for the coupons and the par that are left. The gain or loss is income now.
    short=max(0,need+cost-left);soldpar=soldfor=0
    if short and bonds:
        cv=h['market']['curve'];ms=J['curveMonths']
        def yat(n):
            if n<=ms[0]: return cv[0]
            i=next(i for i,v in enumerate(ms) if v>=n);return cv[i] if ms[i]==n else cv[i-1]+(cv[i]-cv[i-1])*(n-ms[i-1])/(ms[i]-ms[i-1])
        for b in sorted(bonds,key=lambda b:b['due']):
            if short<=0: break
            n=b['due']-m;y=yat(n)/12;v=sum(b['y']/12/(1+y)**k for k in range(1,n+1))+1/(1+y)**n
            par=min(b['par'],math.ceil(short/v));gets=away(par*v);b['par']-=par;soldpar+=par;soldfor+=gets;short-=gets
        bonds=[b for b in bonds if b['par']]
    left+=soldfor;ck('sold early',soldpar,f['sold'][0],m);ck('and brought',soldfor,f['sold'][1],m)
    paid=[0,0]
    for a in acc: n=due_(a,m);a['paid']+=n;paid['pc'.index(a['k'])]+=n
    left-=need+cost;ck('paid',sum(paid),sum(E['paid']),m)
    due=sold-r(sold*.14);ck('due',due,E['due'],m)
    res=[sum(est(a,m)-a['paid'] for a in acc if a['k']==k) for k in 'pc'];ck('reserves',sum(res),sum(E['reserves']),m)
    openp=sum(bears(a['c'],est(a,m))-bears(a['c'],a['paid']) for a in acc if a.get('c'))
    acc=[a for a in acc if not (a['paid']==a['u'] and m-a['m']>=(11 if a['k']=='p' else 35) and (not a.get('c') or bears(a['c'],a['u'])==a['got']))]
    # month end: bonds up to four fifths of what is held for policyholders and half of the surplus over the minimum at the last close, in lots of $10,000, with three months of claims and costs left in cash
    inv=h['policy'].get('invest');bought=0
    # A department head buys nothing while the last close would have had the state ask for a plan.
    if inv and h['reason']!='runoff' and not (h['policy']['mode']=='delegated' and warned):
        fl=max(0,un+sum(res)-due-recov);most=math.floor(inv['share']*fl+(inv.get('own') or 0)*max(0,lastreq));held=sum(b['par'] for b in bonds);bought=max(0,math.floor(min(most-held,left-3*(sum(paid)+cost))/1e6))*10**6
        if bought:
            cv=h['market']['curve'];ms=J['curveMonths'];i=next(i for i,v in enumerate(ms) if v>=24);y=cv[i] if ms[i]==24 else cv[i-1]+(cv[i]-cv[i-1])*(24-ms[i-1])/(ms[i]-ms[i-1]);bonds.append({'par':bought,'due':m+24,'y':y})
    ck('bought',bought,sum(f['bought']),m);ck('held',sum(b['par'] for b in bonds),sum(f['held']),m)
    left-=bought
    # owner's money and income tax: 21% and 6% on the year's profit after a loss carried forward, 80% of profit at the most; quarters in January, April, July, October; a year's refund in April
    o=h['order'];own=o['amount'] if o and o['action']=='capitalize' else 0
    pre=earned-ccost-sum(inc)-sum(dev)+borne-com-pt+coupon-cost+soldfor-soldpar
    if cal==1: open_=nol[:];Y=[0,0];un2=un_[:];rec=sum(-min(0,v) for v in un_);cur=[0,0];owed_prior=[max(0,v) for v in un_];un_=[max(0,v) for v in un_]
    ref=0
    if cal==4: ref=rec;rec=0
    # Tax past its date waits for cash, the federal part first.
    dues=[p if (cal-1)%3==0 else min(l,p) for l,p in zip(late_,pay)] if pay else [0,0]
    have=max(0,left+owing+ref);fed=min(dues[0],have);sta=min(dues[1],have-fed);tpaid=fed+sta
    un_=[un_[0]-fed,un_[1]-sta];late_=[dues[0]-fed,dues[1]-sta]
    ck('tax that waits',sum(late_),E.get('taxLate',0),m)
    exp=0
    for i,t in enumerate((.21,.06)):
        Y[i]+=pre;use=min(open_[i],away(max(0,Y[i])*.8));nol[i]=open_[i]-use-min(0,Y[i]);n=away(max(0,Y[i]-use)*t);un_[i]+=n-cur[i];exp+=n-cur[i];cur[i]=n
    pay=[max(0,v) for v in un_]
    cash=left+owing-tpaid+ref+own
    ck('cash',cash,E['cash'],m);ck('net income',pre-exp,E['ni'],m)
    eq+=pre-exp+own
    ck('surplus',eq,E['surplus'],m)
    # the state's formula
    prop,cas=.45*force,.55*force;hit=r(h['worst'][1]*force*.45);net=hit-(bears(c,hit) if c else 0)
    parts=(.003*max(0,cash),.05*due+.1*(recov+prepaid),.2*(res[0]-openp)+.3*res[1],.25*max(0,prop-(c['premium'] if c else 0))+.2*cas,net)
    acl=math.ceil(round(math.sqrt(sum(p*p for p in parts))/2,4));req=max(5*10**8,acl);ck('authorized',acl,E['authorized'],m);ck('required',req,E['required'],m);lastreq=eq-req;warned=eq<req or eq<2*acl
print(len(J['rows']),'months,',nchecks,'checks. Largest difference in cents and its month, by figure:')
for k,v in big.items(): print(' ',k,v)
if not big: print('  none')
for h in J['rows']:
    if h['storms']: print(h['month'],'storm',[x[0]/1e8 for x in h['storms']],'first put at',[x[1]/1e8 for x in h['storms']],'surplus',h['engine']['surplus']/1e8)
