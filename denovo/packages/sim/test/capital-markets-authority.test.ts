import {describe,expect,it} from 'vitest';
import type {BusinessTerms} from '@denovo/config';
import type {GameState} from '../src/index';
import {ask,balance,bench,bounds,child,company,desk,last,mandate,need,partner,route,take,terms} from '../bin/capital-markets';
import {permits} from '../src/businesses/capital-markets-book';
import {clearUnderwriting,costUnderwriting,lockUnderwriting,settleUnderwriting} from '../src/businesses/capital-markets';
import {bankConfig} from '@denovo/config';
import {exampleMortgage} from '@denovo/config/business-example';
import {businessCatalog} from '../src/businesses/catalog';
import {chart,references} from '../bin/business-example';

const b=bench(),{engine,play,sign}=b,c=engine.catalog,q=bankConfig.capitalMarkets;
const line=(s:GameState)=>need(s.businesses.cases.at(-1));
const reviews=(s:GameState)=>line(s).reviews.map(r=>[r.kind,r.due-need(line(s).filed),r.cost]);

describe('municipal dealer authority',()=>{
 it('registers the bank department for three months and counts the launch only after it: last blocked and first effective turn',()=>{
  const s=b.launch(),filed=need(line(s).filed);
  // The plan review takes two months, the registration three. Six more to build.
  expect(reviews(s)).toEqual([['plan',2,25000],['license',3,25000]]);
  expect(line(s).earliest).toBe(filed+3+6);
  expect(s.organization.parent).toBeNull();
  while(s.meta.monthIndex<filed+9){expect(line(s).effective).toBeNull();play(s);}
  expect(line(s).status).not.toBe('effective');
  // The board's word lasts eight months: a longer launch asks for it again on the day.
  expect(line(s)).toMatchObject({status:'building',effective:null});
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'renew'}});
  play(s);
  expect(line(s)).toMatchObject({status:'effective',effective:filed+9});
  // Authority alone sells nothing: no desk, no team and no client before the setup is paid for.
  expect(s.entityBooks).toBeUndefined();
  expect(engine.submitDecisions(s,{underwriting:{id:1,month:s.meta.monthIndex,policy:bounds}}).ok).toBe(false);
 });
 it('asks the holding company’s subsidiary for the same registration and nothing more, and for no financial holding company',()=>{
  const s=b.launch(company),filed=need(line(s).filed);
  expect(reviews(s)).toEqual([['plan',2,25000],['notice',2,0],['license',3,25000]]);
  expect(line(s).earliest).toBe(filed+3+6);
  expect(s.organization.fhcSince).toBeNull();
  while(s.meta.monthIndex<filed+9){expect(line(s).effective).toBeNull();play(s);}
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'renew'}});play(s);
  expect(line(s)).toMatchObject({status:'effective',effective:filed+9});
  // Like any subsidiary of the holding company it is formed with its setup at least: one cent less is refused.
  const least=route.platformCents,order=(amount:number)=>({entityOrders:[{id:1,month:s.meta.monthIndex,action:'capitalize' as const,amount}]});
  expect(engine.submitDecisions(s,order(least-1)).ok).toBe(false);
  expect(engine.submitDecisions(s,order(least)).ok).toBe(true);
 });
 it('refuses the subsidiary without a holding company, and asks for no size',()=>{
  const s=b.opening();
  expect(engine.submitDecisions(s,{business:{id:1,month:1,action:'launch',terms:company}}).ok).toBe(false);
  expect(engine.submitDecisions(s,{business:{id:1,month:1,action:'launch',terms}}).ok).toBe(true);
 });
 it('launches a partner in three months, prices a lift-out and leaves a purchase a proposal',()=>{
  const earliest=(t:BusinessTerms)=>{const s=b.launch(t);return need(line(s).earliest)-need(line(s).filed);};
  expect(earliest({...terms,route:partner})).toBe(3+3);
  expect(earliest({...terms,route:{mode:'liftout',producers:1,rampMonths:2,signingCents:5000000,guaranteesCents:5000000,portableClients:4,disputeRisk:.1,attrition:.2}})).toBe(3+6);
  const buy=b.launch({...terms,route:{mode:'buy',seller:'seller',priceCents:5000000,incomingBookCents:5000000,integrationCents:1000000,integrationRisk:.1}});
  play(buy,14);
  expect(['marketplace','expired']).toContain(line(buy).status);
  expect(buy.entityBooks).toBeUndefined();
 });
 it('opens a lift-out like a team the bank hires, for either entity, and says it brings no client',()=>{
  for(const t of [terms,company]){
   const signed={mode:'liftout',producers:1,rampMonths:2,signingCents:5000000,guaranteesCents:5000000,portableClients:4,disputeRisk:.1,attrition:.2} as const;
   const lifted=b.working({...t,route:signed}),built=b.working(t);
   expect(engine.businesses(lifted).cases[0]?.underwriting?.guidance).toContain('A lift-out brings a signed team and no clients');
   // The same clients ask, month for month, and the team comes on the same day.
   expect(desk(lifted)).toMatchObject({hire:desk(built).hire,seats:1});
   expect(desk(lifted).history.map(h=>[h.month,h.seats,h.offers])).toEqual(desk(built).history.map(h=>[h.month,h.seats,h.offers]));
  }
  for(const p of bankConfig.authority.profiles)if(p.id==='muniDealer'||p.id==='muniDealerCompany')expect(p.note).toContain('A lift-out brings a team and no clients.');
 });
 it('refuses a wrong agreement, a repeated line and a declined or lapsed one',()=>{
  const s=b.opening(),launch=(t:unknown,id=1)=>engine.submitDecisions(s,{business:{id,month:1,action:'launch',terms:t as BusinessTerms}}).ok;
  expect(launch({line:'muniDealer',route})).toBe(false);
  expect(launch({...terms,line:'treasury'})).toBe(false);
  expect(launch({...terms,underwriter:{...mandate,msrb:false}})).toBe(false);
  expect(launch(terms)).toBe(true);
  play(s);
  expect(engine.submitDecisions(s,{business:{id:2,month:2,action:'launch',terms}}).ok).toBe(false);
  for(const underwriter of [{...mandate,accepted:false},{...mandate,expires:6}]){
   const x=b.launch({...terms,underwriter});
   play(x,10);
   if(line(x).status==='expired'){sign(x,{business:{id:1,month:x.meta.monthIndex,action:'renew'}});play(x);}
   expect(line(x)).toMatchObject({status:'refused',effective:null});
  }
 });
 it('cancels before it takes effect, and suspends, renews and restarts only on the player’s word',()=>{
  const gone=b.launch();
  sign(gone,{business:{id:1,month:gone.meta.monthIndex,action:'cancel'}});play(gone);
  expect(line(gone).status).toBe('cancelled');
  const s=b.working({...terms,underwriter:{...mandate,expires:20}});
  while(line(s).status==='effective')play(s);
  expect(last(s).month).toBe(20);
  expect(last(s).evidence.reason).toBe('suspended');
  const [x]=ask(s,{security:'go',par:300000000});
  expect(engine.submitDecisions(s,{underwriting:{id:1,month:s.meta.monthIndex,takes:[take(need(x))]}}).ok).toBe(false);
  expect(engine.submitDecisions(s,{business:{id:1,month:s.meta.monthIndex,action:'restart'}}).ok).toBe(false);
  b.send(s,{renew:{clearing:mandate.clearing,expires:60,accepted:true}});
  expect(line(s).status).toBe('suspended');
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'restart'}});play(s);
  expect(line(s).status).toBe('effective');
  expect(last(s)).toMatchObject({expires:60,evidence:{reason:''}});
 });
 it('settles what was signed though authority is lost the same month, and signs nothing after',()=>{
  const s=b.working(),[x]=ask(s,{security:'go',par:300000000});
  sign(s,{underwriting:{id:1,month:s.meta.monthIndex,takes:[take(need(x))]}});
  // The desk's own steps of a month, with the examiners' news between the signature and the closing.
  const mid=engine.load(engine.save(s));
  lockUnderwriting(c,mid);
  expect(desk(mid).plan?.deals).toHaveLength(1);
  line(mid).status='suspended';
  clearUnderwriting(mid,null);costUnderwriting(c,mid);settleUnderwriting(c,mid,null);
  expect(last(mid)).toMatchObject({fee:1800000,bought:300000000,failed:'',offers:[]});
  expect(last(mid).placed.map(p=>[p.issuer,p.allotment,p.sold])).toEqual([[need(x).issuer,300000000,255000000]]);
  play(s);
  const held=last(s).inventory;
  line(s).status='suspended';
  const [y]=ask(s,{security:'go',par:300000000});
  expect(engine.submitDecisions(s,{underwriting:{id:1,month:s.meta.monthIndex,takes:[take(need(y))]}}).ok).toBe(false);
  play(s);
  expect(last(s)).toMatchObject({deals:[],bought:0,fee:0});
  // The bonds already bought are still paid their coupons, sold and marked.
  expect(held).toBeGreaterThan(0);
  expect(last(s).interest).toBeGreaterThan(0);
  expect(last(s).inventory).toBeLessThan(held);
 });
 for(const [t,grade,action] of [[terms,4,'formal'],[terms,5,'consent'],[company,4,'formal'],[company,5,'consent']] as const)
  it('closes in the month runner what it signed before the examiners’ report suspended it: '+t.line+', '+action,()=>{
   const s=b.working(t),[x]=ask(s,{security:'go',par:150000000}),month=s.meta.monthIndex;
   // The report of an exam two months ago is due this month: it comes after decisions are locked.
   s.supervision.reportDue=month;s.supervision.lastExam=month-2;s.supervision.found.fill(grade);
   sign(s,{underwriting:{id:1,month,takes:[take(need(x))]}});
   const copy=engine.load(engine.save(s));
   play(s);play(copy);
   expect(engine.hash(copy)).toBe(engine.hash(s));
   expect(line(s).status).toBe('suspended');
   expect(s.businesses.events.some(e=>e.month===month&&e.message.includes('suspended. '+action))).toBe(true);
   const h=last(s);
   expect(h).toMatchObject({fee:900000,bought:150000000,failed:'',evidence:{reason:''}});
   // A consent order makes the bank adequately capitalized at best. Its own department then keeps nothing it could not sell.
   const forced=t===terms&&grade===5;
   expect(h.forced).toBe(forced);
   expect(h.inventory>0).toBe(!forced);
   const [y]=ask(s,{security:'go',par:150000000});
   expect(engine.submitDecisions(s,{underwriting:{id:1,month:s.meta.monthIndex,takes:[take(need(y))]}}).ok).toBe(false);
   play(s);
   expect(last(s)).toMatchObject({deals:[],bought:0,fee:0,evidence:{reason:'suspended',slots:0}});
  });
 it('grants a line its own list and nothing of another’s',()=>{
  for(const security of ['go','revenue','conduit','corporate','equity'] as const)for(const well of [true,false])for(const id of ['muniDealer','muniDealerCompany'])
   expect(permits(c,id,'underwriting',security,well)).toBe(security==='go'||security==='revenue'&&well);
  for(const id of ['brokerDealer','networking','securitization','syndications','customerSwaps'])
   for(const security of ['go','revenue','corporate'] as const)expect(permits(c,id,'underwriting',security,true)).toBe(false);
  expect(q.eligible.always).not.toContain('revenue');
 });
 it('leaves the desk without bonds or staff after a runoff that pays severance once',()=>{
  const s=b.working(),[x]=ask(s,{security:'go',par:300000000});
  b.send(s,{takes:[take(need(x))]});
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'runoff'}});
  play(s,4);
  const d=desk(s),wages=Math.round(85000000*1.32/12);
  expect(wages).toBe(9350000);
  expect(d.history.slice(-3).map(h=>h.payroll)).toEqual([wages,wages*4,0]);
  expect(d.completed).toBe(last(s).month);
  expect(s.bank.underwriting?.positions).toEqual([]);
  engine.load(engine.save(s));
 });
 /** The game and a copy reloaded now, played on alike: both must stay the same game. */
 function twins(s:GameState,months:number,then?:(x:GameState)=>void){
  const copy=engine.load(engine.save(s));
  expect(engine.hash(copy)).toBe(engine.hash(s));
  for(const x of [s,copy]){play(x,months);then?.(x);}
  expect(engine.hash(copy)).toBe(engine.hash(s));
 }
 it('winds the subsidiary down to no bonds, staff or arrears, frees the line only then, and goes on the same after a reload',()=>{
  const s=b.working(company),[x]=ask(s,{security:'go',par:150000000});
  b.send(s,{takes:[take(need(x))]});
  const held=last(s).inventory,cash=()=>balance(engine,child(s).ledger,'1120'),wages=9350000;
  expect(held).toBeGreaterThan(0);
  const again=()=>engine.submitDecisions({...s},{business:{id:2,month:s.meta.monthIndex,action:'launch',terms:company}}).ok;
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'runoff'}});
  twins(s,1);
  // The whole position goes in the first month, at the deeper concession, with its last coupon.
  expect(last(s)).toMatchObject({inventory:0,payroll:wages,offers:[],sales:[{issuer:need(x).issuer,all:true,kept:0}]});
  expect(balance(engine,child(s).ledger,'1350')).toBe(0);
  expect(desk(s).completed).toBeUndefined();
  expect(again()).toBe(false);
  const before=cash();
  twins(s,1);
  // A month's pay and three of severance, and the platform's two months of notice.
  const months=1+bankConfig.staffing.hiring.severanceMonths,cost=wages*months+q.platform*bankConfig.profit.terminationMonths;
  expect(months).toBe(4);
  expect(last(s)).toMatchObject({payroll:wages*months,seats:1});
  expect(last(s).cost-q.review).toBeLessThanOrEqual(cost);
  expect(cash()).toBe(before-last(s).cost);
  expect(again()).toBe(false);
  twins(s,1);
  const d=desk(s);
  expect(d).toMatchObject({seats:0,completed:last(s).month});
  expect(last(s)).toMatchObject({payroll:0,cost:0,unpaid:0,inventory:0});
  expect(again()).toBe(true);
  // What is left is the subsidiary's own cash. It takes nothing more; it may only give back what it has (`capital-markets-exit.test.ts`).
  const kept=cash(),rows=d.history.length;
  for(const action of ['advance','capitalize'] as const)expect(engine.submitDecisions({...s},{entityOrders:[{id:1,month:s.meta.monthIndex,action,amount:1000000}]}).ok).toBe(false);
  twins(s,3);
  expect(cash()).toBe(kept);
  expect(desk(s).history).toHaveLength(rows);
 });
 it('suspends a subsidiary that cannot pay its team, takes fresh equity for what it owes and restarts on the player’s word',()=>{
  const s=b.open(company,45000000),capitalize=()=>({entityOrders:[{id:1,month:s.meta.monthIndex,action:'capitalize' as const,amount:100000000}]});
  play(s);
  while(!last(s).unpaid)play(s);
  expect(line(s).status).toBe('effective');
  play(s);
  const owed=last(s).unpaid;
  expect(line(s).status).toBe('suspended');
  expect(balance(engine,child(s).ledger,c.roles.accruedExpenses)).toBe(-owed);
  expect(engine.submitDecisions({...s},{business:{id:1,month:s.meta.monthIndex,action:'restart'}}).ok).toBe(false);
  sign(s,capitalize());
  twins(s,1);
  expect(need(child(s).history.at(-1)).order).toMatchObject({action:'capitalize'});
  // The equity has come and the team is still owed: what the subsidiary may use is what is left.
  const seen=need(engine.businesses(s).cases[0]?.entity),debt=last(s).unpaid;
  expect(debt).toBeGreaterThan(0);
  expect(seen.cash).toBeGreaterThan(debt);
  expect(seen.available).toBe(seen.cash-debt-child(s).tax.payable);
  play(s);
  expect(last(s).unpaid).toBe(0);
  // Nothing is owed any more, so equity waits for the restart like any other order.
  expect(engine.submitDecisions({...s},capitalize()).ok).toBe(false);
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'restart'}});play(s);
  expect(line(s).status).toBe('effective');
  expect(engine.submitDecisions({...s},capitalize()).ok).toBe(true);
 });
 for(const t of [terms,company])it('carries a renewed clearing agreement to the partner’s application, whether renewed long before the conversion or in its month: '+t.line,()=>{
  const opened=b.working(t,250000000),bytes=engine.save(opened),first=opened.meta.monthIndex+3,renewed=first+60;
  const at=(s:GameState)=>s.meta.monthIndex,under=line;
  /** The same game, its agreement signed for three months more only. */
  const short=()=>{
   const s=engine.load(bytes),x=need(s.businesses.cases[0]);
   const text=JSON.stringify(x.terms),terms_={...x.terms,underwriter:{...need(x.terms.underwriter),expires:first}} as BusinessTerms;
   x.terms=terms_;desk(s).expires=first;for(const h of desk(s).history)h.expires=first;
   for(const m of s.governance.minutes)m.proposal.terms=m.proposal.terms.replace(text,JSON.stringify(terms_));
   return engine.load(engine.save(s));
  };
  const renew=(s:GameState,expires=renewed)=>({underwriting:{id:1,month:at(s),renew:{clearing:mandate.clearing,expires,accepted:true as const}}});
  const convert=(s:GameState)=>({business:{id:1,month:at(s),action:'convert' as const,counterparty:'lead',bankShare:.4,setupCents:1000000}});
  for(const together of [false,true]){
   const s=short();
   if(together){play(s,2);sign(s,renew(s));}
   else{sign(s,renew(s));play(s,4);expect(at(s)).toBeGreaterThan(first);expect(under(s).status).toBe('effective');}
   sign(s,convert(s));
   // On the application at once, in the board's minute and in a save made before the month is played.
   expect(under(s)).toMatchObject({id:2,converts:1,terms:{underwriter:{...t.underwriter,expires:renewed}}});
   const asked=(x:GameState,expires:number)=>{
    const c=under(x),text=JSON.stringify(c.terms);
    c.terms={...c.terms,underwriter:{...need(c.terms.underwriter),expires}} as BusinessTerms;
    for(const m of x.governance.minutes)m.proposal.terms=m.proposal.terms.replace(text,JSON.stringify(c.terms));
    return ()=>engine.load(engine.save(x));
   };
   // A save that gives the partner another date than the desk had, board's minute and all, is none of this game's.
   for(const expires of [first,renewed-1,renewed+1])expect(asked(engine.load(engine.save(s)),expires)).toThrow();
   expect(engine.hash(asked(engine.load(engine.save(s)),renewed)())).toBe(engine.hash(s));
   twins(s,1);
   expect(asked(engine.load(engine.save(s)),first-1)).toThrow();
   if(!together)expect(asked(engine.load(engine.save(s)),first)).toThrow();
   b.clear(s);
   expect(at(s)).toBeGreaterThan(first);
   expect(under(s)).toMatchObject({id:2,status:'effective'});
   const order=(action:'capitalize'|'commit',amount:number)=>({entityOrders:[{id:2,month:at(s),action,amount}]});
   if(t===company){sign(s,order('capitalize',300000000));play(s);}
   sign(s,order('commit',1000000));
   twins(s,3);
   expect(desk(s,1)).toMatchObject({id:2,expires:renewed,seats:1});
   expect(under(s).status).toBe('effective');
  }
 });
 for(const t of [terms,company])it('converts to a partner’s account: the old desk winds down, the new one waits for its own reviews and signs its share, the same after every reload: '+t.line,()=>{
  const s=b.open(t,250000000);
  play(s,4);
  const [x]=ask(s,{security:'go',par:150000000});
  b.send(s,{takes:[take(need(x))]});
  expect(last(s).inventory).toBeGreaterThan(0);
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'convert',counterparty:'lead',bankShare:.4,setupCents:1000000}});
  const signed=s.meta.monthIndex;
  twins(s,1);
  const status=()=>s.businesses.cases.map(b=>b.status);
  expect(status()).toEqual(['runoff','review']);
  expect(line(s).terms).toMatchObject({line:t.line,underwriter:t.underwriter,route:{mode:'partner',counterparty:'lead',bankShare:.4}});
  // No proceeds, no client and no bond pass to the new mandate.
  expect(last(s)).toMatchObject({inventory:0,offers:[]});
  expect(s.entityBooks?.underwriters).toHaveLength(1);
  twins(s,2);
  expect(desk(s).completed).toBe(last(s).month);
  b.clear(s);
  // Three months of registration and three to open with a partner.
  expect(need(line(s).effective)).toBe(signed+3+3);
  const order=(action:'capitalize'|'commit',amount:number)=>({entityOrders:[{id:2,month:s.meta.monthIndex,action,amount}]});
  if(t===company){sign(s,order('capitalize',300000000));play(s);}
  sign(s,order('commit',1000000));
  twins(s,3);
  const fresh=()=>desk(s,1),close=()=>need(fresh().history.at(-1));
  expect(fresh()).toMatchObject({id:2,seats:1});
  close().offers=[{issuer:s.meta.monthIndex*1000+1,kind:'underwriting',security:'go',qualified:true,par:150000000,months:120,spread:.006}];
  sign(s,{underwriting:{id:2,month:s.meta.monthIndex,takes:close().offers.map(take)}});
  twins(s,1);
  // 40% of $1,500,000, and 60 bp of it less the lead's fifth.
  expect(close()).toMatchObject({bought:60000000,fee:288000,payroll:Math.round(35000000*1.32/12)});
  twins(s,3);
  expect(desk(s).history.at(-1)?.month).toBe(desk(s).completed);
 });
});

it('lets a line of the capital markets family, and no other, name a class of security as its product',()=>{
 // The invented line of the catalog's own test, under an engine that would take the class.
 const id=bankConfig.capitalMarkets.securities.go,engineOf=need(references.engines.get('exampleSale'));
 const compile=(family:string,product:string)=>businessCatalog([{...exampleMortgage,family,products:[product]}],bankConfig,chart,
  {...references,engines:new Map([['exampleSale',{...engineOf,family,products:[product]}]])});
 expect(compile('capitalMarkets',id)[0]?.line.products).toEqual([id]);
 expect(()=>compile('mortgage',id)).toThrow('unknown or incompatible product '+id);
 expect(()=>compile('capitalMarkets','noSuchClass')).toThrow('unknown or incompatible product noSuchClass');
});
