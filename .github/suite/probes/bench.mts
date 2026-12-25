/** The bench, the states and the orders of an insurer (Stage 29, units A to D) for the probes beside it. TREE is the `denovo` folder. Storms come often, the state's formula asks little for them and reinsurers fail often, so that companies fall inside a few years. */
export async function setUp(tree:string){
 const R=tree+'/packages/sim/',{bankConfig}=await import(tree+'/packages/config/src/index.ts');
 const {marketBench,stormAssets,agency}=await import(R+'bin/insurer-market.ts'),{terms,desk,line,partner,liftout}=await import(R+'bin/insurer.ts'),{statutoryAt,standingOf,requiredOf}=await import(R+'src/businesses/insurer-capital.ts');
 const {company}=await import(R+'bin/capital-markets.ts'),{terms:banker}=await import(R+'bin/investment-bank.ts'),{owned}=await import(R+'bin/dealer.ts'),{team}=await import(R+'bin/wealth.ts'),{exposure}=await import(R+'src/businesses/powers.ts');
 const q=bankConfig.insurer,hard={...bankConfig,insurer:{...q,catastrophe:{...q.catastrophe,odds:.6},cover:{...q.cover,reinsurers:q.cover.reinsurers.map((x:any,i:number)=>({...x,default:[.6,.4,.2][i]}))}}};
 const b=marketBench(hard,stormAssets(1,.012)) as any,{engine,play,sign}=b,c=engine.catalog,routes:any={build:terms.route,liftout,partner};
 const month=(s:any)=>s.meta.monthIndex,code=(l:any,k:string)=>Number(l[c.chart.leafByCode.get(k)]);
 /** The bank's own record, kept clean: a test of the insurer, not of its examiners. */
 const fine=(x:any,cra=1)=>{x.compliance.strength.fill(.95);x.supervision.ratings.fill(1);x.supervision.nextExam=400;x.supervision.reportDue=-1;x.cra.ratings[0]=cra;};
 /** Two months in seventeen the bank's record costs its owner its standing. Set as the month is played, so that no save is altered. */
 const steady=(x:any,n=1)=>{for(let i=0;i<n;i++){fine(x,month(x)%17<2?3:1);play(x);}return x;};
 const go=(x:any,n=1,cra=1)=>{for(let i=0;i<n;i++){fine(x,cra);play(x);}return x;};
 const A=(s:any)=>s.entityBooks?.services?.desks.find((d:any)=>d.pool==='insurance')?.id??99,lacks=(s:any)=>Math.max(1,-(statutoryAt(c,s.entityBooks,1,month(s)-1)?.excess??0));
 /** The group's other businesses move on as a patient owner would have them: renewed, applied for again, given money and set up. The same for a game and its copy. */
 const beside=(x:any,lines:any[])=>{for(const t of lines){const k=x.businesses.cases.filter((y:any)=>y.terms.line===t.line).at(-1),has=x.entityBooks?.children.some((y:any)=>y.scope===k?.id),paid=[...(x.entityBooks?.services?.desks??[]),...(x.entityBooks?.underwriters??[])].some((d:any)=>d.id===k?.id);
  const say=(o:any)=>engine.submitDecisions(x,o);
  if(!k||['refused','cancelled'].includes(k.status))say(b.launch(x,t));else if(k.status==='expired')say(b.act(x,'renew',k.id));
  else if(k.status==='effective'&&!paid&&!x.entityBooks?.pending.length){if(!has||month(x)%3&&!t.agency)say(b.fund(x,'capitalize',t.agency?60000000:600000000,k.id));if(has&&!x.entityBooks?.pending.length)say(b.fund(x,'commit',exposure(t.route),k.id));}}};
 const orders:Record<string,(s:any)=>any>={
  bounds:s=>b.bounds(s,{premium:Number(desk(s).history.at(-1)?.work?.force??0)+100},{mode:'policy'}),wide:s=>b.bounds(s,{premium:3e10,price:'discount'},{mode:'manual'}),dear:s=>b.bounds(s,{premium:3e10,price:'premium'},{mode:'delegated'}),
  invest:s=>b.policy(s,{invest:{share:.8,own:1,other:.4,months:24}}),bare:s=>b.policy(s,{mode:'delegated',invest:{share:.3,other:0,months:12}}),
  cover:s=>({insurer:{id:1,month:month(s),cover:engine.insurerCover(s,1,{retention:3e7,limit:1e9})[1]??{reinsurer:1,retention:1,limit:10,premium:1,basis:1e8}}}),appoint:s=>b.appoint(s,1,A(s)),end:s=>b.appoint(s,0,A(s)),
  capitalize:s=>b.fund(s,'capitalize',1000,1),cure:s=>b.fund(s,'capitalize',lacks(s),1),more:s=>b.fund(s,'capitalize',lacks(s)+1,1),advance:s=>b.fund(s,'advance',50000000,1),distribute:s=>b.fund(s,'distribute',1000,1),
  home:s=>b.fund(s,'distribute',Math.max(1,engine.businesses(s).cases[0].entity?.distributionCeiling??1),1),runoff:s=>b.act(s,'runoff',1),restart:s=>b.act(s,'restart',1),
  convert:s=>({business:{id:1,month:month(s),action:'convert',counterparty:'lead',bankShare:.4,setupCents:10000000}}),offer:s=>({business:{id:1,month:month(s),action:'offer',share:1,askingCents:1000000}}),staffing:()=>({modes:{staffing:'delegated'}}),
  agRunoff:s=>b.act(s,'runoff',A(s)),agTransfer:s=>({agencyTransfer:{month:month(s),id:A(s),action:'transfer',cost:12345,counterparty:'new',clientConsent:true,successorQualified:true}})};
 const open=(route:string,more=300000000)=>{const s=b.open({...terms,route:routes[route]},800000000);sign(s,b.bounds(s));if(more)sign(s,b.fund(s,'capitalize',more));return s;};
 /** The company's states, by route: its first three months, at work with everything, suspended, without its owner's standing, winding down, handed to a partner, taken over, ended by its state, closed. */
 function states(route:string){
  const S:Record<string,Uint8Array>={},keep=(k:string,s:any)=>{S[route+' '+k]=engine.save(s);engine.load(S[route+' '+k]!);},copy=(k:string)=>engine.load(S[route+' '+k]!);
  const s=open(route);for(const n of [1,2,3]){go(s);keep('month '+n,s);}
  {const x=copy('month 2');sign(x,b.act(x,'runoff',1));go(x);keep('winding down at once',x);for(let i=0;i<6&&desk(x).completed===undefined;i++)go(x);if(desk(x).completed!==undefined)keep('closed',x);}
  // The storms are the same whatever is done, so a company that falls before it is at work is tried again with more money and less to lose.
  const say=(x:any,o:any)=>engine.submitDecisions(x,o).ok,alive=(x:any)=>desk(x).seized===undefined;
  for(let i=0;i<6&&!S[route+' at work'];i++){
   const y=i?open(route,300000000+100000000*i):s;if(i)go(y,3);
   if(i)say(y,b.bounds(y,{premium:300000000}));
   go(y,2);if(!alive(y)||!say(y,orders.invest!(y)))continue;
   go(y);if(!alive(y))continue;
   b.withAgency(y);go(y);if(!alive(y))continue;
   if(say(y,b.appoint(y,.5)))go(y);if(alive(y)&&say(y,orders.cover!(y)))go(y,2);if(alive(y))keep('at work',y);
  }
  if(!S[route+' at work'])throw Error('Never at work');
  {const x=copy('at work');if(say(x,b.policy(x,{review:false,mode:'manual'}))){go(x);keep('suspended',x);}}
  {const x=copy('at work');go(x,1,3);keep('without its standing',x);}
  {const x=copy('at work');if(say(x,b.act(x,'runoff',1))){go(x);keep('winding down 1',x);go(x,3);keep('winding down 4',x);go(x,1,3);keep('winding down without its standing',x);}}
  if(route!=='partner'){const x=copy('at work');fine(x);if(x.businesses.cases[0].status==='suspended'){engine.submitDecisions(x,orders.restart!(x));go(x);}if(engine.submitDecisions(x,orders.convert!(x)).ok){go(x,3);keep('converted',x);}}
  {const x=b.open({...terms,route:routes[route]},500000000+exposure(routes[route])+1000);sign(x,b.bounds(x));go(x,2);keep('under its minimum',x);go(x,1,3);keep('under its minimum, without its standing',x);}
  // Until its state takes one over: with storms once a year in each county that is a matter of a few tries.
  for(let i=0;i<10&&!S[route+' ended by its state'];i++){
   const x=open(route,i%2?0:300000000);if(i%3===2)go(x,2);
   for(let k=0;k<36&&desk(x).seized===undefined;k++){if(i>3&&k%3===0)engine.submitDecisions(x,orders.wide!(x));go(x);}
   if(desk(x).seized===undefined)continue;
   keep('taken over',x);go(x);if(desk(x).completed===undefined){keep('under its state',x);for(let k=0;k<60&&desk(x).completed===undefined;k++)go(x);}
   if(desk(x).completed!==undefined)keep('ended by its state',x);
  }
  return S;
 }
 /** What must hold after any month, by figures of this script's own. */
 function own(x:any){
  for(const d of x.entityBooks?.insurers??[]){const p=standingOf(c,x.entityBooks,d.id),cs=x.businesses.cases.find((y:any)=>y.id===d.id),h=d.history.at(-1),w=h?.work,ch=x.entityBooks.children.find((y:any)=>y.scope===d.id),at=(k:string)=>code(ch.ledger.balances,k);
   if(cs.status==='effective'&&p.excess<0)throw Error('open under its minimum');
   if(d.paid!==undefined&&d.history.length&&d.completed===undefined&&d.seized===undefined&&p.surplus<Math.floor(.7*p.authorized))throw Error('not taken over');
   if(d.seized!==undefined&&(cs.status==='effective'||ch.history.some((y:any)=>y.period>d.seized&&y.order)))throw Error('business after a takeover');
   if(d.seized!==undefined&&h.month>d.seized&&d.completed===undefined&&h.unpaid>0&&d.history.at(-2)?.unpaid>0)throw Error('it waits with bills unpaid');
   if(w&&(at('2382')!==-w.reserves[0]-w.reserves[1]||at('2380')!==-w.unearned||at('1660')!==w.due||w.storms&&w.expected))throw Error('books and close differ');
   if(d.completed!==undefined&&['1660','1662','1664','2380','2382','2384','1320','2320'].some(k=>at(k)))throw Error('something left in a closed company');
   for(const [k,county] of (d.book?.counties??[]).entries())if(d.book.own[k]>d.book.pool[k]+2)throw Error('more covered in a county than there is '+county);
   for(const l of [x.bank.ledger,x.organization.parent.ledger])if(['1660','1662','2380','2382','2384','7192','8396'].some(k=>code(l.balances,k)))throw Error('an insurance balance outside the insurer');}
  const g=x.organization.parent.review?.capital.insurance?.required??0;if(g!==requiredOf(c,x.entityBooks,month(x)-1))throw Error('what the group gives up');
  for(const scope of ['consolidated','bank','company','parent'])engine.statements(x,{scope});
 }
 return {b,engine,play,sign,c,terms,routes,agency,company,banker,broker:{line:'brokerDealer',wealth:owned,route:team},exposure,desk,line,month,fine,steady,go,orders,open,states,own,beside};
}
