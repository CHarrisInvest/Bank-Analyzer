import {describe,expect,it} from 'vitest';
import {bankConfig,CAMELS_COMPONENTS,CRA_RATINGS,type BusinessTerms} from '@denovo/config';
import type {GameState} from '../src/index';
import {balance,child,desk,last,need,terms as department,ask as askMunicipal,take as takeMunicipal,company} from '../bin/capital-markets';
import {ask,bankBench,bounds,mandate,order,partner,route,take,terms} from '../bin/investment-bank';
import {credit,debit,post} from '../src/accounting/ledger';
import {clearUnderwriting,costUnderwriting,lockUnderwriting,settleUnderwriting} from '../src/businesses/capital-markets';
import {cents} from '../src/core/money';
import {solicit} from '../src/businesses/capital-markets-book';
import {bankSolicit} from '../src/businesses/investment-bank';
import {derivedRngFromKey,parseSeed,streamKeys} from '../src/core/rng';
import {BANK_MANDATES,BANK_ORDERS,ISSUER_FAILURES,MANDATES,ORDER_BOOK} from '../src/game/month/parts';
import {setup} from '../bin/servicing';

const b=bankBench(),{engine,play,sign}=b,c=engine.catalog,q=bankConfig.investmentBank;
const opened=engine.save(b.opening()),worked=engine.save(b.working());
const ready=()=>engine.load(opened),fresh=()=>engine.load(worked);
const line=(s:GameState,id=0)=>need(id?s.businesses.cases.find(x=>x.id===id):s.businesses.cases.at(-1));
const launch=(s:GameState,t:BusinessTerms=terms,id=s.businesses.next)=>({business:{id,month:s.meta.monthIndex,action:'launch' as const,terms:t}});
const act=(s:GameState,action:'renew'|'restart'|'runoff',id=line(s).id)=>({business:{id,month:s.meta.monthIndex,action}});
const allowed=(s:GameState,p:Parameters<typeof engine.submitDecisions>[1])=>engine.submitDecisions({...s},p).ok;
const reviews=(s:GameState)=>line(s).reviews.map(r=>[r.kind,r.due-need(line(s).filed),r.cost]);
/** The game and a copy reloaded now, played on alike. */
function twins(s:GameState,months=1){
 const copy=engine.load(engine.save(s));
 expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:2})).toEqual(engine.forecast(s,{months:2}));
 play(s,months);play(copy,months);
 expect(engine.hash(copy)).toBe(engine.hash(s));
}

describe('who may open it',()=>{
 it('is refused to a bank alone, and to a holding company without the financial election, whatever the route',()=>{
  const alone=b.opening(false);
  expect(alone.organization.parent).not.toBeNull();
  expect(alone.organization.fhcSince).toBeNull();
  for(const t of [terms,{...terms,route:partner}])expect(allowed(alone,launch(alone,t))).toBe(false);
  // The municipal subsidiary of the same holding company needs no such election.
  expect(allowed(alone,launch(alone,company))).toBe(true);
  sign(alone,{filings:{fhc:true}});play(alone,2);
  expect(alone.organization.fhcSince).not.toBeNull();
  expect(allowed(alone,launch(alone))).toBe(true);
  const bank=engine.newGame({...setup,charter:'national'});
  play(bank);
  expect(allowed(bank,launch(bank))).toBe(false);
 });
 it('goes before the board as a new activity of a financial holding company, and the board may refuse it, at launch and at each funding',()=>{
  const s=ready(),sentiment=s.governance.sentiment;
  s.governance.sentiment=0;
  expect(engine.submitDecisions(s,launch(s)).ok).toBe(false);
  expect(s.governance.minutes.at(-1)).toMatchObject({accepted:false,proposal:{kind:'fhcActivity'}});
  expect(s.businesses.cases).toEqual([]);
  s.governance.sentiment=sentiment;
  sign(s,launch(s));
  expect(s.governance.minutes.at(-1)).toMatchObject({accepted:true,proposal:{kind:'fhcActivity'}});
  const x=fresh();
  x.governance.sentiment=0;
  expect(allowed(x,b.order(x,'capitalize',100000000))).toBe(false);
 });
 it('files the plan, the notice, the license and the membership together, waits six months and then its launch: last blocked and first effective turn',()=>{
  const s=ready();
  sign(s,launch(s));play(s);
  const filed=need(line(s).filed);
  expect(reviews(s)).toEqual([['plan',2,25000],['notice',2,0],['license',3,0],['finra',6,5000]]);
  expect(line(s).earliest).toBe(filed+6+6);
  while(s.meta.monthIndex<filed+12){expect(line(s).effective).toBeNull();play(s);}
  // The board's word lasts eight months: it is asked again on the day.
  sign(s,act(s,'renew'));twins(s);
  expect(line(s)).toMatchObject({status:'effective',effective:filed+12});
  // Authority alone has no desk, no team and no client, and no money before it is paid in.
  expect(s.entityBooks).toBeUndefined();
  expect(allowed(s,{underwriting:{id:1,month:s.meta.monthIndex,policy:bounds}})).toBe(false);
 });
 it('opens in three months with a partner, prices a lift-out and leaves a purchase a proposal; size locks nothing',()=>{
  const lead=(t:BusinessTerms)=>{const s=ready();sign(s,launch(s,t));play(s);return need(line(s).earliest)-need(line(s).filed);};
  expect(lead({...terms,route:partner})).toBe(6+3);
  const lift={mode:'liftout',producers:1,rampMonths:2,signingCents:5000000,guaranteesCents:5000000,portableClients:4,disputeRisk:.1,attrition:.2} as const;
  expect(lead({...terms,route:lift})).toBe(6+6);
  const buy=ready();
  sign(buy,launch(buy,{...terms,route:{mode:'buy',seller:'seller',priceCents:5000000,incomingBookCents:5000000,integrationCents:1000000,integrationRisk:.1}}));
  play(buy,14);
  expect(['marketplace','expired']).toContain(line(buy).status);
  expect(buy.entityBooks).toBeUndefined();
  expect(engine.businesses(buy).cases[0]?.banking).toMatchObject({recommended:false,advice:1000000000000});
 });
 it('opens a lift-out like a team the bank hires, and says it brings no client',()=>{
  const lifted=b.working({...terms,route:{mode:'liftout',producers:1,rampMonths:2,signingCents:25000000,guaranteesCents:25000000,portableClients:4,disputeRisk:.1,attrition:.2}}),built=fresh();
  expect(desk(lifted)).toMatchObject({hire:desk(built).hire,seats:1});
  expect(desk(lifted).history.map(h=>[h.month,h.seats,h.offers])).toEqual(desk(built).history.map(h=>[h.month,h.seats,h.offers]));
  expect(engine.businesses(lifted).cases[0]?.banking?.guidance).toContain('A lift-out brings a signed team and no clients');
 });
 it('refuses a municipal agreement, a second desk while one runs, and an agreement declined or lapsed at the day',()=>{
  const s=ready();
  expect(allowed(s,launch(s,{line:'investmentBank',route:terms.route}))).toBe(false);
  expect(allowed(s,launch(s,{...terms,underwriter:need(department.underwriter)}))).toBe(false);
  sign(s,launch(s));play(s);
  expect(allowed(s,launch(s))).toBe(false);
  for(const change of [{accepted:false},{expires:s.meta.monthIndex+9}]){
   const x=ready();
   sign(x,launch(x,{...terms,underwriter:{...mandate,...change}}));play(x,13);
   if(line(x).status==='expired'){sign(x,act(x,'renew'));play(x);}
   expect(line(x)).toMatchObject({status:'refused',effective:null});
  }
 });
});

describe('losing the right to work, and getting it back',()=>{
 /** Signs a bond issue and a sale the month the standing goes; the closing is still made and the sale seen out. */
 function signs(s:GameState){
  const xs=ask(s,{ask:'corporate'},{ask:'company'});
  sign(s,order(s,{takes:xs.map(take)}));
  return xs;
 }
 function settled(s:GameState,month:number){
  const h=need(desk(s).history.find(h=>h.month===month));
  expect(h).toMatchObject({failed:'',bought:600000000,fee:6000000,evidence:{reason:''}});
  expect(h.engagements).toMatchObject([{signed:month,due:month+6}]);
 }
 const refused=(s:GameState)=>{const xs=ask(s,{ask:'placement'});expect(allowed(s,order(s,{takes:xs.map(take)}))).toBe(false);};
 for(const [what,lose,cure] of [
  ['the Community Reinvestment Act rating',(s:GameState)=>{s.cra.ratings[0]=CRA_RATINGS.indexOf('needsToImprove')+1;},(s:GameState)=>{s.cra.ratings[0]=CRA_RATINGS.indexOf('satisfactory')+1;}],
  ['the examiners’ rating of management',(s:GameState)=>{s.supervision.ratings[CAMELS_COMPONENTS.indexOf('management')]=3;},(s:GameState)=>{b.rated(s);if(s.organization.parent?.review)s.organization.parent.review.restricted=false;}],
 ] as const)it('stops new work of every kind when the holding company loses its standing over '+what+', and restarts only on the player’s word once it is cured',()=>{
  const s=fresh(),month=s.meta.monthIndex;
  signs(s);play(s);
  settled(s,month);
  const kept=last(s).inventory;
  lose(s);play(s);
  expect(line(s).status).toBe('suspended');
  expect(last(s).engagements).toHaveLength(1);
  expect(s.businesses.events.at(-1)?.message).toContain('FHC powers require capital, management and CRA clearance');
  expect(s.organization.restrictedSince).toBe(month+1);
  refused(s);
  play(s);
  expect(last(s)).toMatchObject({deals:[],evidence:{reason:'suspended',slots:0}});
  expect(last(s).inventory).toBeLessThan(kept);
  expect(allowed(s,act(s,'restart'))).toBe(false);
  cure(s);play(s);
  // The cure alone restarts nothing.
  expect(s.organization.restrictedSince).toBeNull();
  expect(line(s).status).toBe('suspended');
  refused(s);
  sign(s,act(s,'restart'));play(s);
  expect(line(s).status).toBe('effective');
  // The sale signed before is still in hand, and ends on its day.
  play(s,month+7-s.meta.monthIndex);
  expect(last(s).advised).toMatchObject([{par:2500000000}]);
 });
 it('settles what it signed before an examiners’ report took the standing away in the same month',()=>{
  const s=fresh(),month=s.meta.monthIndex;
  s.supervision.reportDue=month;s.supervision.lastExam=month-2;s.supervision.found.fill(4);
  signs(s);twins(s);
  settled(s,month);
  expect(line(s).status).toBe('suspended');
  refused(s);
 });
 it('stops when its agreement runs out, sees the sale in hand to its end, and restarts once it is renewed',()=>{
  const s=b.working({...terms,underwriter:{...mandate,expires:40}});
  play(s);
  const month=s.meta.monthIndex;
  expect(month).toBe(39);
  signs(s);play(s);settled(s,month);
  play(s);
  expect(line(s).status).toBe('suspended');
  expect(last(s).engagements).toHaveLength(1);
  refused(s);
  expect(allowed(s,act(s,'restart'))).toBe(false);
  b.send(s,{renew:{clearing:mandate.clearing,expires:200,accepted:true}});
  sign(s,act(s,'restart'));play(s);
  expect(line(s).status).toBe('effective');
  play(s,month+7-s.meta.monthIndex);
  expect(last(s).advised).toHaveLength(1);
 });
});

describe('net capital of its own',()=>{
 // The same bank under a minimum of $5,600,000 and no house limits, so that a month's costs can bring the subsidiary to it.
 const MINIMUM=560000000,setupCost=230000000;
 const strict=bankBench({...bankConfig,dealer:{...bankConfig.dealer,minimum:MINIMUM as never},investmentBank:{...q,limits:{...q.limits,issue:1,total:1}}}),e=strict.engine;
 const equity=(s:GameState,x=e)=>['3110','3120','3210','4228','7188','7189','8110','8390'].reduce((n,code)=>n-balance(x,child(s).ledger,code),0);
 const low=(()=>{
  const s=strict.open({...terms,route:{...route,platformCents:setupCost}},800000000,undefined,1);
  strict.sign(s,strict.order(s,'capitalize',100000000));strict.play(s,5);
  return e.save(s);
 })();
 const top=(s:GameState,want:number)=>{strict.sign(s,strict.order(s,'capitalize',want-equity(s)+last(s).cost));strict.play(s);expect(equity(s)).toBe(want);};
 it('signs at the limit and not one cent under it, before the commitment is made',()=>{
  // $6,000,000 of bonds: a haircut of $420,000, $76,200 of closing costs and the month's $200,000 over the minimum.
  const least=MINIMUM+42000000+7620000+20000000;
  for(const cut of [0,1]){
   const s=e.load(low);
   top(s,least-cut);
   const xs=ask(s,{ask:'corporate'}),h=strict.send(s,{takes:xs.map(take)});
   expect(h.evidence).toMatchObject({capital:least-cut,net:least-cut-20000000});
   if(cut)expect(h).toMatchObject({deals:[],bought:0,refusals:[{by:'order',reason:'Net capital'}]});
   else expect(h).toMatchObject({bought:600000000,forced:false,failed:'',refusals:[]});
  }
 });
 it('clears what it holds rather than fall under the minimum with it, at the cent and in a month that signs nothing',()=>{
  const s=fresh();
  b.send(s,{takes:ask(s,{ask:'corporate'},{ask:'equity'}).map(take)});
  ask(s);
  const held=engine.save(s);
  const at=(want:number)=>{
   const x=engine.load(held);
   lockUnderwriting(c,x);clearUnderwriting(x,null);costUnderwriting(c,x);
   // A claim against it, not a loss of cash: only its net capital is in question.
   const l=child(x).ledger,claim=cents(equity(x,engine)-want);
   post(c.chart,l,{period:x.meta.monthIndex,phase:'opex',source:'test.claim',lines:[debit('8390',claim),credit('2310',claim)]});
   settleUnderwriting(c,x,null);
   return last(x);
  };
  const free=at(2000000000),bonds=free.book.filter(p=>p.security==='corporate').reduce((n,p)=>n+p.value,0),shares=free.inventory-bonds;
  expect(free).toMatchObject({forced:false,deals:[]});
  expect(bonds).toBeGreaterThan(0);expect(shares).toBeGreaterThan(0);
  const least=25000000+Math.ceil(Number((bonds*.07+shares*.15).toFixed(6)))-free.interest-free.trading;
  expect(at(least)).toMatchObject({forced:false,inventory:free.inventory});
  expect(at(least-1)).toMatchObject({forced:true,failed:'',inventory:0});
 });
 it('suspends at the close that falls short, sees out what is signed, and restarts only after new equity',()=>{
  const s=e.load(low);
  top(s,MINIMUM+2500000+60000000);
  const xs=ask(s,{ask:'company'});
  strict.send(s,{takes:xs.map(take)});
  expect(line(s).status).toBe('effective');
  while(line(s).status==='effective'){ask(s);strict.play(s);}
  const view=()=>need(e.businesses(s).cases[0]?.banking).netCapital;
  expect(equity(s)).toBeLessThan(MINIMUM);
  expect(view()?.excess).toBe(equity(s)-MINIMUM);
  expect(s.businesses.events.at(-1)?.message).toContain('Net capital under its minimum');
  expect(last(s).engagements).toHaveLength(1);
  e.load(e.save(s));
  // A save that calls it effective under the minimum is no save of this game.
  const bad=e.load(e.save(s));
  need(bad.businesses.cases[0]).status='effective';
  expect(()=>e.load(e.save(bad))).toThrow();
  expect(e.submitDecisions({...s},act(s,'restart')).ok).toBe(false);
  expect(e.submitDecisions({...s},order(s,{takes:ask(s,{ask:'placement'}).map(take)})).ok).toBe(false);
  strict.sign(s,strict.order(s,'capitalize',100000000));strict.play(s);
  expect(view()?.excess).toBeGreaterThan(0);
  expect(line(s).status).toBe('suspended');
  strict.sign(s,act(s,'restart'));strict.play(s);
  expect(line(s).status).toBe('effective');
 });
 it('is formed with its minimum and its setup at least, borrows nothing from the bank and pays nothing out',()=>{
  const s=b.clear((()=>{const s=ready();sign(s,launch(s));play(s);return s;})()),least=25000000+50000000;
  expect(allowed(s,b.order(s,'capitalize',least-1))).toBe(false);
  sign(s,b.order(s,'capitalize',least));play(s);
  expect(balance(engine,need(s.entityBooks?.children[0]).ledger,'1120')).toBe(least);
  for(const action of ['advance','distribute'] as const)expect(allowed(s,b.order(s,action,1000))).toBe(false);
  sign(s,b.order(s,'commit',50000000));play(s);
  expect(s.entityBooks?.underwriters).toHaveLength(1);
  const x=fresh();
  b.send(x,{takes:ask(x,{ask:'equity'}).map(take)});
  for(const action of ['advance','distribute'] as const)expect(allowed(x,b.order(x,action,1000))).toBe(false);
  expect(need(engine.businesses(x).cases[0]?.entity).distributionCeiling).toBe(0);
  // Not out of what it has earned either: a desk that costs next to nothing, after one share issue.
  const rich=bankBench({...bankConfig,investmentBank:{...q,platform:1000,review:1000,team:{...q.team,director:12,associate:12,analyst:12}}}),r=rich.working({...terms,route:{...route,platformCents:100}});
  rich.send(r,{takes:ask(r,{ask:'equity'}).map(take)});
  expect(need(rich.engine.businesses(r).cases[0]?.entity)).toMatchObject({distributionCeiling:0});
  expect(need(rich.engine.businesses(r).cases[0]?.entity).retained).toBeGreaterThan(5000000);
  expect(rich.engine.submitDecisions({...r},rich.order(r,'distribute',1000)).ok).toBe(false);
  // Nor can a save claim that it once did.
  const bad=engine.load(engine.save(x));
  need(child(bad).history.at(-1)).order={id:1,month:x.meta.monthIndex-1,action:'distribute',amount:1000};
  expect(()=>engine.load(engine.save(bad))).toThrow();
 });
});

describe('beside a municipal dealer of the same group',()=>{
 /** The bank's municipal department first, then the investment bank. */
 function both(){
  const s=b.clear((()=>{const s=ready();sign(s,launch(s,department));play(s);return s;})());
  sign(s,b.order(s,'commit',10000000));play(s);
  return s;
 }
 it('shares no power, no capital, no client and no chance with it: either one lost leaves the other as it was',()=>{
  const s=both(),muni=1,alone=engine.load(engine.save(s));
  sign(s,launch(s));play(s);b.clear(s);
  for(let i=0;i<4;i++){sign(s,b.order(s,'capitalize',700000000));play(s);}
  sign(s,b.order(s,'commit',50000000));play(s,6);
  play(alone,s.meta.monthIndex-alone.meta.monthIndex);
  const [d,own]=[desk(s),desk(s,1)],month=()=>s.meta.monthIndex;
  expect([d.id,own.id]).toEqual([1,2]);
  // The department hears the same clients whether or not the investment bank is there: only their numbers may differ.
  const bare=(x:typeof d)=>x.history.map(h=>h.offers.map(o=>({...o,issuer:0})));
  expect(bare(d)).toEqual(bare(desk(alone)));
  expect(d.history.some(h=>h.offers.length)).toBe(true);
  // Neither may take the other's client, at the order or at the signature.
  const [bond]=askMunicipal(s,{security:'go',par:150000000}),row=need(own.history.at(-1));
  row.offers=[{issuer:month()*1000+2,kind:'underwriting',security:'corporate',qualified:false,par:600000000,months:120,spread:.01}];
  const corporate=need(row.offers[0]);
  expect(allowed(s,{underwriting:{id:2,month:month(),takes:[{...takeMunicipal(need(bond)),kind:'underwriting'}]}})).toBe(false);
  expect(allowed(s,{underwriting:{id:1,month:month(),takes:[take(corporate)]}})).toBe(false);
  sign(s,{underwriting:{id:1,month:month(),takes:[takeMunicipal(need(bond))]}});
  play(s);
  expect(balance(engine,s.bank.ledger,'1350')).toBe(need(desk(s).history.at(-1)).inventory);
  // A month in which both close an issue and hear of clients, drawn again here: each from the generators of its own, and neither from the other's.
  const [again]=askMunicipal(s,{security:'go',par:150000000}),m=month(),second={...corporate,issuer:m*1000+2};
  need(desk(s,1).history.at(-1)).offers=[second];
  sign(s,{underwriting:{id:1,month:m,takes:[takeMunicipal(need(again))]}});
  sign(s,{underwriting:{id:2,month:m,takes:[take(second)]}});
  play(s);
  const key=streamKeys(parseSeed(s.meta.seed)).credit,draws=(entity:number)=>{const rng=derivedRngFromKey(key,entity,m);return ()=>rng.uniform();};
  const [city,bank]=[desk(s),desk(s,1)].map(d=>need(d.history.at(-1))) as [ReturnType<typeof last>,ReturnType<typeof last>];
  expect([city.noise,bank.noise]).toEqual([[2*draws(ORDER_BOOK)()-1],[2*draws(BANK_ORDERS)()-1]]);
  // What each still held was asked whether its issuer had failed from a third generator, one for all desks in turn.
  const luck=draws(ISSUER_FAILURES);
  expect(city.luck.length).toBeGreaterThan(0);
  expect([...city.luck,...bank.luck]).toEqual([...city.luck,...bank.luck].map(()=>luck()));
  const quiet={rise:0,gap:0};
  expect(bank.offers).toEqual(bankSolicit(c,bank.rates,m,1,quiet,1,draws(BANK_MANDATES)));
  expect(city.offers).toEqual(solicit(c,city.rates,m,1,1,1+bank.offers.length,draws(MANDATES)));
  expect(balance(engine,need(s.entityBooks?.children[0]).ledger,'1350')).toBe(0);
  // Without the financial holding company's standing the investment bank stops and the department goes on.
  s.cra.ratings[0]=CRA_RATINGS.indexOf('needsToImprove')+1;play(s);
  expect([line(s,muni).status,line(s,2).status]).toEqual(['effective','suspended']);
  s.cra.ratings[0]=CRA_RATINGS.indexOf('outstanding')+1;play(s);
  sign(s,act(s,'restart',2));play(s);
  expect(line(s,2).status).toBe('effective');
  // And a department wound down takes nothing from the investment bank.
  sign(s,act(s,'runoff',muni));twins(s,3);
  expect([line(s,muni).status,line(s,2).status]).toEqual(['runoff','effective']);
  expect(need(desk(s,1).history.at(-1)).evidence.reason).toBe('');
 });
});

describe('the end of a desk',()=>{
 it('sees the sale in hand to its end while it winds down, then pays severance once',()=>{
  const s=fresh(),month=s.meta.monthIndex;
  b.send(s,{takes:ask(s,{ask:'corporate'},{ask:'company'}).map(take)});
  sign(s,act(s,'runoff'));twins(s);
  // The bonds go at once. The team stays for the sale it signed, and takes no other client.
  expect(last(s)).toMatchObject({inventory:0,offers:[],payroll:13200000});
  expect(last(s).engagements).toHaveLength(1);
  play(s,5);
  expect(last(s)).toMatchObject({month:month+6,engagements:[]});
  expect(last(s).advised).toHaveLength(1);
  expect(desk(s).completed).toBeUndefined();
  twins(s);
  expect(last(s).payroll).toBe(13200000*(1+bankConfig.staffing.hiring.severanceMonths));
  expect(allowed(s,launch(s))).toBe(false);
  play(s);
  expect(desk(s)).toMatchObject({completed:month+8,seats:0});
  expect(desk(s).history.reduce((n,h)=>n+Number(h.payroll>13200000),0)).toBe(1);
  engine.load(engine.save(s));
  expect(allowed(s,launch(s))).toBe(true);
 });
 it('converts to a partner’s desk, which waits for its own reviews and signs its share of each kind',()=>{
  const s=fresh();
  // The clearing agreement was renewed a month before: the partner's application has the new date, and so has the desk it opens.
  b.send(s,{renew:{clearing:mandate.clearing,expires:300,accepted:true}});
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'convert',counterparty:'lead',bankShare:.4,setupCents:10000000}});
  expect(line(s).terms.underwriter).toEqual({...mandate,expires:300});
  const signed=s.meta.monthIndex;
  twins(s);
  expect(s.businesses.cases.map(x=>x.status)).toEqual(['runoff','review']);
  b.clear(s);
  // Six months of membership and three to open. The board's word lasts eight, and is asked again on the day.
  expect(line(s)).toMatchObject({earliest:signed+6+3,effective:signed+6+3+1});
  sign(s,b.order(s,'capitalize',300000000));play(s);
  sign(s,b.order(s,'commit',10000000));play(s,3);
  expect(desk(s,1).expires).toBe(300);
  const at=need(desk(s,1).history.at(-1));
  at.offers=[{issuer:s.meta.monthIndex*1000+1,kind:'advice',security:'company',qualified:false,par:2500000000,months:6,spread:.026}];
  sign(s,{underwriting:{id:2,month:s.meta.monthIndex,takes:at.offers.map(take)}});
  twins(s);
  expect(need(desk(s,1).history.at(-1)).engagements).toMatchObject([{par:1000000000}]);
  expect(q.lead).toBe(.2);
 });
});
