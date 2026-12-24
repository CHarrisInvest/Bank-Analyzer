/**
 * The end of a capital markets desk (catalog 32 and 33; 9.P1, "exit"): intake stops, the book and the
 * sales in hand run to nothing, severance is paid once, and what a subsidiary has left goes back to its
 * owner. What a sale or a partner might be worth is an indication: nobody pays anything before.
 */
import {bankConfig,CRA_RATINGS,ENFORCEMENT_ACTIONS} from '@denovo/config';
import {describe,expect,it} from 'vitest';
import type {GameState} from '../src/index';
import {credit,debit,post} from '../src/accounting/ledger';
import {classTotal} from '../src/bank/measures';
import {clearUnderwriting,costUnderwriting,lockUnderwriting,settleUnderwriting} from '../src/businesses/capital-markets';
import {underwritingValuation} from '../src/businesses/capital-markets-economics';
import {homeward,settleEntities} from '../src/businesses/settle';
import {cents} from '../src/core/money';
import {createCalendar} from '../src/core/time';
import {balance,bench,child,company,desk,last,need,terms,ask as askMunicipal,take as takeMunicipal} from '../bin/capital-markets';
import {ask,bankBench,bounds,order,take} from '../bin/investment-bank';

const muni=bench(),bank=bankBench(),{engine}=muni,c=engine.catalog;
const cached=(make:()=>GameState)=>{let bytes:Uint8Array|undefined;return ()=>engine.load(bytes??=engine.save(make()));};
const department=cached(()=>muni.working()),dealer=cached(()=>muni.working(company)),banker=cached(()=>bank.working());
const act=(s:GameState,action:'runoff'|'restart')=>({business:{id:desk(s).id,month:s.meta.monthIndex,action}});
const send=(s:GameState,action:'distribute'|'advance'|'capitalize',amount:number)=>({entityOrders:[{id:desk(s).id,month:s.meta.monthIndex,action,amount}]});
const allowed=(s:GameState,p:Parameters<typeof engine.submitDecisions>[1])=>engine.submitDecisions({...s},p).ok;
const {sign}=muni;
function play(s:GameState,months=1){
 const copy=engine.load(engine.save(s));
 for(const x of [s,copy])muni.play(x,months);
 expect(engine.hash(copy)).toBe(engine.hash(s));
}
const cash=(s:GameState)=>balance(engine,child(s).ledger,'1120'),equity=(s:GameState)=>classTotal(c,child(s).ledger.balances,'equity');
const parentCash=(s:GameState)=>engine.statements(s,{scope:'parent'}).cashFlow.closing;
const groupEquity=(s:GameState)=>need(s.organization.parent?.review).capital.tangibleEquity;
/** Winds the desk down to its last month. */
function wind(s:GameState){
 sign(s,act(s,'runoff'));
 for(let i=0;desk(s).completed===undefined;i++){if(i>16)throw Error('Never wound down');muni.play(s);}
 return s;
}

describe('what a wound-down subsidiary has left',()=>{
 for(const [name,make,client] of [['municipal dealer',dealer,()=>undefined],['investment bank',banker,(s:GameState)=>{muni.send(s,{takes:ask(s,{ask:'corporate'},{ask:'company'}).map(take)});}]] as const){
  it('goes back to its owner on a fresh order, paid-in capital and all, once every duty is paid: '+name,()=>{
   const s=make();
   client(s);
   const view=()=>need(engine.businesses(s).cases[0]?.entity);
   sign(s,act(s,'runoff'));muni.play(s);
   // Nothing while the desk still has a team, a sale or severance to see out.
   while(desk(s).completed===undefined){
    expect(allowed(s,send(s,'distribute',100))).toBe(false);
    expect(view().distributionCeiling).toBe(0);
    muni.play(s);
   }
   expect(last(s)).toMatchObject({inventory:0,seats:0,cost:0,unpaid:0});
   const owed=child(s).tax.payable,left=cash(s)-owed,paidIn=-balance(engine,child(s).ledger,'3120'),lost=paidIn-equity(s);
   expect(lost).toBeGreaterThan(0);
   expect(view()).toMatchObject({cash:cash(s),available:left,distributionCeiling:left});
   for(const action of ['advance','capitalize'] as const)expect(allowed(s,send(s,action,100000))).toBe(false);
   // One cent more than it has is not paid.
   const over=engine.load(engine.save(s));
   sign(over,send(over,'distribute',left+1));play(over);
   expect(need(child(over).history.at(-1)).order).toBeNull();
   expect(over.businesses.events.at(-1)?.message).toContain('Trapped cash or deficit');
   const before={parent:parentCash(s),group:groupEquity(s),bank:engine.statements(s,{scope:'bank'}).cashFlow.closing};
   sign(s,send(s,'distribute',left));
   // A save, and the worker's copy, hold the order as it waits.
   engine.loadForecast(engine.forecastPacket(s));
   play(s);
   const row=need(child(s).history.at(-1));
   expect(row.order).toMatchObject({action:'distribute',amount:left});
   expect(row.flows.financing.capitalAndDistributions).toBe(-left);
   expect([cash(s),equity(s)]).toEqual([owed,0]);
   // The earnings it kept are a loss, so all of it is capital paid in; the loss stays with the subsidiary, matched by what it never gave back.
   expect(-balance(engine,child(s).ledger,'3120')).toBe(paidIn-left);
   const parent=parentCash(s)-before.parent;
   expect(parent).toBeGreaterThan(left-10000000);expect(parent).toBeLessThanOrEqual(left);
   // The group is not richer for it, and the bank has no part in it.
   expect(Math.abs(groupEquity(s)-before.group)).toBeLessThan(100000000);
   expect(engine.statements(s,{scope:'consolidated'}).cashFlow.closing).toBeGreaterThan(0);
   play(s,2);
   expect(view()).toMatchObject({cash:0,distributionCeiling:0});
  });
 }
 it('comes home though the holding company has lost the standing the line needed, but waits while the bank is short of capital',()=>{
  const s=wind(banker());
  s.cra.ratings[0]=CRA_RATINGS.indexOf('needsToImprove')+1;
  muni.play(s);
  expect(engine.organization(s).structure).toBe('restrictedFhc');
  // The line could not be opened again, and what it left is not held for that.
  const left=cash(s);
  const held=engine.load(engine.save(s));
  sign(s,send(s,'distribute',left));play(s);
  expect(cash(s)).toBe(0);
  // Nor for an agreement the bank is under. While the bank is short of capital the board passes nothing, this included.
  held.enforcement.action=ENFORCEMENT_ACTIONS.indexOf('formal');
  const short=engine.load(engine.save(held));
  short.bank.capital={...need(short.bank.capital),wellCapitalized:false};
  expect(allowed(short,send(short,'distribute',left))).toBe(false);
  sign(held,send(held,'distribute',left));muni.play(held);
  expect(cash(held)).toBe(0);
 });
 it('goes with a new mandate for the same line signed in the same month, whichever comes first, and with a third part at a time',()=>{
  const wound=engine.save(wind(dealer())),results=[0,1].map(first=>{
   const s=engine.load(wound),left=cash(s)-child(s).tax.payable,m=s.meta.monthIndex;
   const orders=[send(s,'distribute',Math.floor(left/3)),{business:{id:2,month:m,action:'launch' as const,terms:company}}];
   for(const i of [first,1-first])sign(s,need(orders[i]));
   // One order a month for each subsidiary, and nothing more for one that is closed.
   for(const again of [send(s,'distribute',100),act(s,'restart'),act(s,'runoff')])expect(allowed(s,again)).toBe(false);
   engine.loadForecast(engine.forecastPacket(engine.load(engine.save(s))));
   play(s);
   expect(cash(s)).toBe(left-Math.floor(left/3)+child(s).tax.payable);
   expect(s.businesses.cases.map(b=>b.status)).toEqual(['runoff','review']);
   sign(s,send(s,'distribute',cash(s)-child(s).tax.payable));play(s);
   expect(cash(s)).toBe(child(s).tax.payable);
   return equity(s);
  });
  expect(results).toEqual([0,0]);
 });
 it('gives back what was paid in when the business was never opened',()=>{
  const s=muni.clear(muni.launch(company)),id=need(s.businesses.cases[0]).id,pay=(action:'capitalize'|'distribute',amount:number)=>({entityOrders:[{id,month:s.meta.monthIndex,action,amount}]});
  sign(s,pay('capitalize',50000000));muni.play(s);
  expect(engine.submitDecisions({...s},pay('distribute',50000000)).ok).toBe(true);
  // At work it may pay out only earnings, and it has none.
  const early=engine.load(engine.save(s));
  sign(early,pay('distribute',50000000));muni.play(early);
  expect(need(early.entityBooks?.children[0]).history.at(-1)?.order).toBeNull();
  sign(s,{business:{id,month:s.meta.monthIndex,action:'runoff'}});muni.play(s);
  sign(s,pay('distribute',50000000));play(s);
  expect(need(s.entityBooks?.children[0]).ledger.balances.every(v=>!v)).toBe(true);
 });
 it('leaves behind the income tax it still owes between two quarters',()=>{
  const s=wind(dealer());
  while(s.meta.monthIndex%3===0)muni.play(s);
  const month=s.meta.monthIndex,x=child(s),all=cash(s),{taxesPayable,currentTax}=c.roles;
  // Put there by hand: a desk's last income is always a quarter's payment behind it by now.
  post(c.chart,x.ledger,{period:month,phase:'tax',source:'test.tax',lines:[debit(currentTax,cents(100000)),credit(taxesPayable,cents(100000))]});
  x.tax.payable+=100000;x.tax.federalUnpaid+=100000;
  const paid=(amount:number)=>{
   const y=structuredClone(s);
   sign(y,send(y,'distribute',amount));
   settleEntities(c,null,y,{phase:'corporate',month,calendar:createCalendar(c.config.game.startDate)});
   return {left:cash(y),said:y.businesses.events.at(-1)?.message};
  };
  expect(paid(all-100000).left).toBe(100000);
  const over=paid(all-99999);
  expect(over.left).toBe(all);
  expect(over.said).toContain('Trapped cash or deficit');
 });
 it('is no way round the rule for a broker-dealer at work, nor for any other line',()=>{
  const s=banker();
  expect(allowed(s,send(s,'distribute',100))).toBe(false);
  const b=need(s.businesses.cases[0]),o={id:1,month:s.meta.monthIndex,action:'distribute' as const,amount:100};
  expect(homeward(s,b,o)).toBe(false);
  const wound=wind(s),done=need(wound.businesses.cases[0]),later={...o,month:wound.meta.monthIndex};
  expect(homeward(wound,done,later)).toBe(true);
  expect(homeward(wound,done,{...later,action:'advance'})).toBe(false);
  expect(homeward(wound,done,{...later,month:Number(desk(wound).completed)})).toBe(false);
  // The same subsidiary, wound down as a swap dealer: that line's money stays, as it did before.
  const {underwriter,...rest}=done.terms,swaps={...wound,entityBooks:{...wound.entityBooks,swaps:[{id:1,completed:desk(wound).completed}]}} as unknown as GameState;
  expect(underwriter).toBeDefined();
  expect(homeward(swaps,{...done,terms:{...rest,line:'swapOffice',swap:{}} as unknown as typeof done.terms},later)).toBe(false);
  // A saved distribution of a broker-dealer that was still at work is refused.
  const forged=engine.load(engine.save(wound));
  need(child(forged).history.find(h=>h.period===Number(desk(forged).completed)-1)).order={...later,month:Number(desk(forged).completed)-1};
  expect(()=>engine.load(engine.save(forged))).toThrow();
 });
});

describe('what the business might fetch',()=>{
 it('is an indication by earnings, quality, growth and the cycle, and an offer brings no buyer and no money',()=>{
  const s=banker(),profit=bankConfig.profit,view=()=>need(need(engine.businesses(s).cases[0]).banking).valuation;
  expect(view()).toMatchObject({quality:0,sale:{indication:0,adverse:0,buyer:null,proceeds:0}});
  const first=ask(s,{ask:'placement'},{ask:'company'});
  muni.send(s,{takes:first.map(take)});
  sign(s,order(s,{takes:ask(s,{ask:'corporate'},{ask:'placement'}).map(take)}));muni.play(s,6);
  // The sale either closed or fell through by now; everything else came to a close.
  const rows=desk(s).history.slice(-12),closed=rows.flatMap(h=>h.advised??[]).map(a=>a.completed),v=view();
  expect(closed).toHaveLength(1);
  expect(v.quality).toBeCloseTo((3+Number(closed[0]))/4,12);
  // Fees, coupons and marks of the year, and the costs with the shared ones: on the statements of the line.
  const facts=rows.map(h=>need(engine.profitability(s,{method:'revenue',span:'month',to:h.month}).health.find(x=>x.name==='investmentBank')));
  expect(v.revenue).toBe(Math.round(12/rows.length*facts.reduce((n,x)=>n+x.revenue,0)));
  expect(v.pretax).toBe(Math.round(12/rows.length*facts.reduce((n,x)=>n+x.pretax,0)));
  // A business that lost money over the year is worth a discounted multiple of its sales.
  expect(v.pretax).toBeLessThan(0);
  const factor=1+Math.max(-profit.growthCap,Math.min(profit.growthCap,v.growth)),sales=2*v.revenue*profit.distress*factor*v.quality;
  expect(Math.abs(v.sale.indication-sales)).toBeLessThanOrEqual(1);
  expect(Math.abs(v.sale.adverse-sales*(1-profit.cycleDiscount))).toBeLessThanOrEqual(1);
  const before=engine.save(s),offer={business:{id:1,month:s.meta.monthIndex,action:'offer' as const,share:1,askingCents:v.sale.indication}};
  sign(s,offer);
  const twin=engine.load(before);
  for(const x of [s,twin])muni.play(x);
  expect(view().sale).toMatchObject({offer:{askingCents:v.sale.indication},buyer:null,proceeds:0});
  expect(s.businesses.cases[0]?.status).toBe('effective');
  // Not a cent moves, and no client is lost.
  expect([...child(s).ledger.balances]).toEqual([...child(twin).ledger.balances]);
  expect([...s.bank.ledger.balances]).toEqual([...twin.bank.ledger.balances]);
  expect(last(s).offers).toEqual(last(twin).offers);
 });
 it('counts a closing that failed for want of cash against the quality of the business',()=>{
  const s=dealer(),b=()=>need(s.businesses.cases[0]),issue=()=>({takes:askMunicipal(s,{security:'go',par:150000000}).map(takeMunicipal)});
  muni.send(s,issue());
  expect(underwritingValuation(c,s,b(),desk(s)).quality).toBe(1);
  muni.send(s,{clear:last(s).book.map(p=>p.issuer)});
  expect(last(s).inventory).toBe(0);
  // The next is signed, and then nearly all the money is gone before the closing.
  sign(s,{underwriting:{id:1,month:s.meta.monthIndex,...issue()}});
  lockUnderwriting(c,s);clearUnderwriting(s,null);costUnderwriting(c,s);
  const gone=cents(cash(s)-100000);
  post(c.chart,child(s).ledger,{period:s.meta.monthIndex,phase:'opex',source:'test.loss',lines:[debit('8390',gone),credit('1120',gone)]});
  settleUnderwriting(c,s,null);
  expect(last(s).failed).not.toBe('');
  expect(underwritingValuation(c,s,b(),desk(s)).quality).toBe(1/2);
 });
 it('names no share where even all of a partner’s mandates would leave less than the desk keeps',()=>{
  const s=department(),d=desk(s),rows=d.history.slice(-12),b=need(s.businesses.cases[0]);
  const at=(fee:number)=>need(underwritingValuation(c,s,b,{...d,history:rows.map(h=>({...h,fee}))}).conversion);
  // The lead takes a fifth of what is left of the fees: a partner's account can match the desk only while the pay it saves is at least that fifth.
  const saved=at(0).saved,even=saved/(.8*.2)/12;
  expect(saved).toBeGreaterThan(0);
  expect(at(0).evenShare).toBeNull();
  expect(at(Math.floor(even)).evenShare).toBeCloseTo(1,6);
  expect(need(at(Math.floor(even)).evenShare)).toBeLessThanOrEqual(1);
  expect(at(Math.ceil(even)+1).evenShare).toBeNull();
  expect(at(2*Math.ceil(even)).evenShare).toBeNull();
  // Where the pay saved is more than all it keeps, any share will do.
  expect(at(Math.floor(saved/.8/12)-1).evenShare).toBe(0);
 });
 it('sets a partner’s account beside the desk: the pay it saves, and the share at which it leaves as much',()=>{
  const s=department(),v0=need(need(engine.businesses(s).cases[0]).underwriting).valuation;
  // With no fee earned nothing is given up.
  expect(v0.conversion).toMatchObject({fees:0,evenShare:null,proceeds:0});
  for(let i=0;i<6;i++)muni.send(s,{takes:askMunicipal(s,{security:'go',par:600000000,spread:.0066}).map(takeMunicipal)});
  const v=need(need(engine.businesses(s).cases[0]).underwriting).valuation,rows=desk(s).history.slice(-12),a=12/rows.length;
  expect(rows.length).toBeLessThan(12);
  const fees=Math.round(a*6*3960000),payroll=Math.round(a*rows.filter(h=>h.seats).length*9350000),partner=Math.round(a*rows.filter(h=>h.seats).length*3850000);
  expect(v.conversion).toMatchObject({fees,payroll,partnerPayroll:partner,saved:payroll-partner});
  // (80% of the fees, less the pay saved) over 80% of the fees at four fifths of the spread.
  expect(need(v.conversion).evenShare).toBeCloseTo(Math.min(1,Math.max(0,(.8*fees-(payroll-partner))/(.8*fees*.8))),12);
  expect(v.obligations).toEqual({inventory:last(s).inventory,sales:0,unpaid:0});
  // The investment bank after a good month of placements earns more than the pay it would save: a partner must leave it a good part.
  const t=banker();
  muni.send(t,{takes:ask(t,...Array.from({length:4},()=>({ask:'placement' as const,par:4400000000,spread:.0165}))).map(take)});
  const w=need(need(need(engine.businesses(t).cases[0]).banking).valuation.conversion),kept=.7*12/desk(t).history.length*desk(t).history.reduce((n,h)=>n+h.fee,0);
  const share=(kept-w.saved)/(kept*.8);
  expect(share).toBeGreaterThan(.1);expect(share).toBeLessThan(1);
  expect(w.evenShare).toBeCloseTo(share,8);
 });
 it('pays severance once and nothing of the book to a partner that follows',()=>{
  const s=banker();
  muni.send(s,{takes:ask(s,{ask:'corporate'}).map(take)});
  sign(s,{business:{id:1,month:s.meta.monthIndex,action:'convert',counterparty:'lead',bankShare:.4,setupCents:10000000}});
  play(s,3);
  const rows=desk(s).history,months=1+bankConfig.staffing.hiring.severanceMonths;
  expect(rows.filter(h=>h.payroll===13200000*months)).toHaveLength(1);
  expect(last(s)).toMatchObject({inventory:0,book:[],offers:[]});
  expect(need(engine.businesses(s).cases[1]?.banking).valuation).toMatchObject({conversion:null,obligations:{inventory:0,sales:0}});
 });
});

describe('intake once the runoff is signed',()=>{
 it('stops for both lines whatever the policy, and a book left open runs to nothing',()=>{
  for(const [s,policy] of [[department(),undefined],[banker(),bounds]] as const){
   const b=need(s.businesses.cases[0]);
   if(policy){sign(s,order(s,{policy}));muni.play(s);}
   const xs=policy?ask(s,{ask:'corporate'},{ask:'equity'}):askMunicipal(s,{security:'go',par:300000000});
   muni.send(s,{takes:policy?xs.map(take):xs.map(takeMunicipal)});
   expect(last(s).inventory).toBeGreaterThan(0);
   if(policy)ask(s,{ask:'placement'});else askMunicipal(s,{security:'go',par:300000000});
   sign(s,act(s,'runoff'));muni.play(s);
   expect(last(s)).toMatchObject({deals:[],offers:[],inventory:0,all:true});
   expect(last(s).evidence.reason).toBe('runoff');
   expect(allowed(s,{underwriting:{id:b.id,month:s.meta.monthIndex,policy:last(s).policy}})).toBe(false);
   muni.play(s,2);
   expect(desk(s).completed).toBe(last(s).month);
  }
  expect(terms.line).toBe('muniDealer');
 });
});
