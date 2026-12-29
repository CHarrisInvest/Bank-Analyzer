/**
 * Capital markets through the cycle (catalog 32 and 33; 12 §4.6): the same bank in a dry market and in a
 * busy one, what securities left with the desk lose and where the loss goes, and the team that is paid
 * whatever happens. The economy is the game's own, moved by its own chance of a recession; prices are
 * worked here coupon by coupon.
 */
import {bankConfig} from '@denovo/config';
import {describe,expect,it} from 'vitest';
import type {GameState} from '../src/index';
import {ratePositions} from '../src/bank/rate-positions';
import {economicValue} from '../src/bank/rate-risk';
import {spreadMultiple} from '../src/bank/securities-book';
import {activity,close,demand,fails,solicit,type Mandate,type Position} from '../src/businesses/capital-markets-book';
import {clearUnderwriting,costUnderwriting,lockUnderwriting,settleUnderwriting} from '../src/businesses/capital-markets';
import {bankActivity,bankSolicit,closing,type Market} from '../src/businesses/investment-bank';
import {Rng} from '../src/core/rng';
import {ask as askMunicipal,balance,bench,bounds as municipalBounds,child,company,desk,last,need,take as takeMunicipal} from '../bin/capital-markets';
import {ask,bankBench,bounds,order,take} from '../bin/investment-bank';
import {worth} from '../bin/capital-markets-study';
import {setup} from '../bin/servicing';

const muni=bench(),bank=bankBench(),{engine}=muni,c=engine.catalog,rates=need(setup.rates),q=bankConfig.capitalMarkets,ib=bankConfig.investmentBank;
const cached=(make:()=>GameState,load=(bytes:Uint8Array)=>engine.load(bytes),save=(s:GameState)=>engine.save(s))=>{let bytes:Uint8Array|undefined;return ()=>load(bytes??=save(make()));};
const department=cached(()=>muni.working()),dealer=cached(()=>muni.working(company)),banker=cached(()=>bank.working());
/** The Treasury curve moved by `by` and credit spreads put at so many times their usual level. */
const market=(by:number,stress=1,equity?:number):Market=>({...rates,curveYields:rates.curveYields.map(y=>y+by),
 creditSpread:bankConfig.marketDynamics.loans.nonbank.normalSpread+(stress-1)/bankConfig.sales.market.spreadSensitivity,...(equity===undefined?{}:{equity})});
const $=100;
/** The Treasury yield nine years and eleven months out, a month after a ten-year bond closed: between the curve's 4.21% at five years and 4.47% at ten. */
const ten=.0421+(.0447-.0421)*59/60;

describe('dry and booming markets',()=>{
 it('bring fewer or more clients of each line, as growth, yields, spreads and share prices do, at wider spreads when credit is tight',()=>{
  const dry=market(.02,2,.75),boom=market(-.02,1,1.2),hard={rise:.02,gap:-.03,shares:-.3},good={rise:-.02,gap:.02,shares:.15};
  expect(spreadMultiple(c,dry)).toBeCloseTo(2,12);
  // 1 − 25×2% − 30% − 5×3%, and 1 + 50% + 10%.
  expect([activity(c,dry,hard),activity(c,rates,{rise:0,gap:0}),activity(c,boom,good)].map(x=>Number(x.toFixed(12)))).toEqual([.05,1,1.6]);
  // Bonds, shares, placements and sales, by their numbers in an ordinary month.
  const hardly=(.25*.05+.1*.05+.2*.25+.2*.05)/.75,busily=(.25*1.575+.1*1.55+.2*1.375+.2*1.625)/.75;
  expect(bankActivity(c,dry,hard)).toBeCloseTo(hardly,12);
  expect(bankActivity(c,boom,good)).toBeCloseTo(busily,12);
  const rng=new Rng([7,1,2,3]),draw=()=>rng.uniform(),months=600;
  const count=(f:(m:number)=>Mandate[])=>Array.from({length:months},(_,m)=>f(m));
  const flows=[
   {of:(r:Market,x:typeof hard)=>count(m=>solicit(c,r,m,1,activity(c,r,x),1,draw)),usual:4,busy:[.05,1,1.6]},
   {of:(r:Market,x:typeof hard)=>count(m=>bankSolicit(c,r,m,1,x,1,draw)),usual:.75,busy:[hardly,1,busily]}];
  for(const {of,usual,busy} of flows){
   const runs=[of(dry,hard),of(rates,{rise:0,gap:0,shares:0}),of(boom,good)];
   runs.forEach((run,i)=>{
    const want=usual*Number(busy[i])*months,seen=run.flat().length;
    expect(Math.abs(seen-want)).toBeLessThan(5*Math.sqrt(want));
    // Lumpy: months that bring nobody and months that bring several.
    expect(new Set(run.map(x=>x.length)).size).toBeGreaterThan(1);
   });
   const wide=(xs:Mandate[][])=>{const all=xs.flat().filter(x=>x.kind==='underwriting'&&['go','corporate'].includes(x.security));return all.reduce((n,x)=>n+x.spread*x.par,0)/all.reduce((n,x)=>n+x.par,0);};
   expect(wide(need(runs[0]))).toBeGreaterThan(wide(need(runs[1])));
  }
  // A quarter of nothing is ordinary for the investment bank when markets are dry: 1 − hardly/usual chance a month.
  const quiet=need(flows[1]).of(dry,hard);
  expect(quiet.filter((_,i)=>i%3===0&&!quiet.slice(i,i+3).flat().length).length/(months/3)).toBeGreaterThan(.5);
  // The same issue finds fewer investors, and the same sale of a company closes less often.
  const deal={mandate:{issuer:1,kind:'underwriting' as const,security:'go' as const,qualified:true,par:300000000,months:120,spread:.006},allotment:300000000,coupon:.74*.0447+.001,by:'order' as const};
  // 85%, less 25 for each point the bond's own yield has risen (0.74 × 2 points and 10 bp of wider spread) and 20 for the step of stress.
  expect(demand(c,market(.02,2),deal,0)).toBeCloseTo(.85-25*(.74*.02+.001)-.2,12);
  expect(demand(c,market(-.02),deal,0)).toBe(1);
  expect([closing(c,dry,1),closing(c,{...rates,equity:1},1),closing(c,boom,1)].map(x=>Number(x.toFixed(12)))).toEqual([.1,.6,.85]);
 });
 for(const banking of [false,true])it('leave the same bank with less work, less income and the same bill, month after month of its own economy: '+(banking?'investment bank':'municipal department'),()=>{
  const x=banking?bankBench(bankConfig,true):bench(bankConfig,true),s=x.working();
  x.sign(s,{underwriting:{id:1,month:s.meta.monthIndex,policy:banking?bounds:municipalBounds}});
  const hard=x.engine.load(x.engine.save(s)),from=s.meta.monthIndex;
  // The game's own chance that an expansion ends, put near certainty for a year: the recession it then draws is one of its own.
  need(hard.macro).hazardBoosts.push({multiple:1e4,months:12,monthsLeft:12});
  for(const y of [s,hard])x.play(y,30);
  const rows=(y:GameState)=>desk(y).history.filter(h=>h.month>=from),sum=(y:GameState,f:(h:ReturnType<typeof last>)=>number)=>rows(y).reduce((n,h)=>n+f(h),0);
  expect(need(hard.macro).turningPoints.length).toBeGreaterThan(0);
  const worst=Math.min(...rows(hard).map(h=>h.busy)),best=Math.max(...rows(s).map(h=>h.busy));
  expect(worst).toBeLessThan(.5);expect(best).toBeGreaterThan(1.15);
  expect(Math.max(...rows(hard).map(h=>spreadMultiple(c,h.rates)))).toBeGreaterThan(2);
  for(const f of [(h:ReturnType<typeof last>)=>h.offers.length,(h:ReturnType<typeof last>)=>h.deals.length,(h:ReturnType<typeof last>)=>h.fee])expect(sum(hard,f)).toBeLessThanOrEqual(sum(s,f));
  expect(sum(hard,h=>h.offers.length)).toBeLessThan(sum(s,h=>h.offers.length));
  // The team costs the same in both, and is paid in full through a quarter that signs nothing and closes nothing.
  const idle=(h:ReturnType<typeof last>)=>!h.deals.length&&!h.fee,list=rows(hard),at=list.findIndex((h,i)=>i+3<=list.length&&list.slice(i,i+3).every(idle));
  expect(at).toBeGreaterThanOrEqual(0);
  for(const h of list.slice(at,at+3))expect(h).toMatchObject({payroll:banking?13200000:9350000,payout:0,execution:0,unpaid:0});
  expect(sum(hard,h=>h.payroll)).toBe(sum(s,h=>h.payroll));
  const view=x.engine.profitability(hard,{method:'revenue',span:'quarter',to:need(list[at+2]).month}).health.find(v=>v.name===(banking?'investmentBank':'muniDealer'));
  expect(need(view).pretax).toBeLessThan(0);
 });
});

describe('securities left with the desk',()=>{
 it('lose what their price does, once: a department’s bonds through the bank’s earnings, capital, risk weights and economic value',()=>{
  const s=department();
  muni.send(s,{takes:askMunicipal(s,{security:'go',par:500000000}).map(takeMunicipal)});
  const [p]=last(s).book,x=need(p),calm=engine.load(engine.save(s)),month=s.meta.monthIndex;
  askMunicipal(s);askMunicipal(calm);
  s.rates=market(.02,2);
  // Bond by bond: a third sold at the new price less twice the usual concession, the rest marked there.
  const price=worth(x.coupon,.74*(ten+.02)+.002,x.due-month),out=Math.floor(x.par*.33/500000)*500000,left=x.par-out;
  const sold=Math.round(out*price*(1-.005)),kept=Math.round(left*price*(1-.005)),loss=sold+kept-x.value;
  expect(price).toBeLessThan(.9);
  for(const y of [s,calm])muni.play(y);
  expect(last(s)).toMatchObject({inventory:kept,trading:loss,fee:0,book:[{par:left,value:kept}]});
  expect(balance(engine,s.bank.ledger,'1350')).toBe(kept);
  const month_=need(engine.profitability(s,{method:'revenue',span:'month'}).health.find(v=>v.name==='muniDealer'));
  expect(month_.fees).toBe(loss);
  // Marked once: the bank's income before tax differs from its twin's by the desk's own difference and by what the move in rates did elsewhere, which the desk's row leaves out.
  const cap=need(s.bank.capital),item=cap.items.filter(i=>i.id.startsWith('underwriting:'));
  expect(item).toMatchObject([{exposure:kept,weight:.2}]);
  expect(cap.totalCapital).toBeLessThan(need(calm.bank.capital).totalCapital);
  // Economic value: another two points on what is left.
  const positions=ratePositions(c,s.bank,s.rates,month+1,s.settings.depositAssumptions,36);
  const none={...s.bank,underwriting:undefined} as unknown as typeof s.bank,scenario={id:'up',label:'up',kind:'parallel',shift:.02} as const;
  const change=economicValue(c,s.bank,positions,s.rates,scenario)-economicValue(c,none,positions,s.rates,scenario);
  expect(change).toBeCloseTo(Math.round(left*worth(x.coupon,.74*(ten+.04)+.002,x.due-month)*(1-.005))-kept,3);
  expect(change).toBeLessThan(0);
  // Sold down to nothing on the player's word.
  muni.send(s,{clear:[x.issuer]});
  expect(last(s)).toMatchObject({inventory:0,book:[]});
  expect(s.bank.underwriting?.positions).toEqual([]);
  expect(need(s.bank.capital).items.some(i=>i.id.startsWith('underwriting:'))).toBe(false);
  engine.load(engine.save(s));
 });
 it('takes the loss out of a subsidiary’s own equity and net capital and the group’s capital, and leaves the bank’s alone',()=>{
  const s=banker();
  muni.send(s,{takes:ask(s,{ask:'corporate'},{ask:'equity'}).map(take)});
  const calm=engine.load(engine.save(s)),[bond,shares]=last(s).book.map(p=>p),month=s.meta.monthIndex,x=need(bond),y=need(shares);
  expect([x.security,y.security]).toEqual(['corporate','equity']);
  ask(s);ask(calm);
  s.rates=market(.02,2);
  // The runner has no economy here, so shares stand still; what they lose is worked on the desk's own month below.
  const third=(par:number,share:number)=>Math.floor(par*share/100000)*100000,price=worth(x.coupon,ten+.02+.022,x.due-month);
  const parts=(par:number,at:number,share:number,bid:number)=>{const out=third(par,share);return [Math.round(out*at*(1-bid)),Math.round((par-out)*at*(1-bid))] as const;};
  const [a,b]=parts(x.par,price,.33,.01),[d,e]=parts(y.par,1,.5,.04);
  for(const z of [s,calm])muni.play(z);
  expect(last(s)).toMatchObject({trading:a+b-x.value+d+e-y.value,inventory:b+e});
  expect(last(s).rwa).toBeCloseTo(b+3*e,4);
  const gap=last(s).trading-last(calm).trading;
  expect(gap).toBeLessThan(0);
  const net=(z:GameState)=>need(need(engine.businesses(z).cases[0]).banking?.netCapital),kept=(z:GameState,k:'corporate'|'equity')=>last(z).book.filter(p=>p.security===k).reduce((n,p)=>n+p.value,0);
  expect(net(s).equity-net(calm).equity).toBe(gap);
  expect(net(s).haircut).toBe(Math.ceil(Number((.07*kept(s,'corporate')+.15*kept(s,'equity')).toFixed(6))));
  const group=(z:GameState)=>need(z.organization.parent?.review).capital;
  expect(group(s).items.filter(i=>i.id.startsWith('underwriting:'))).toEqual([{id:'underwriting:1:1',exposure:b,weight:1},{id:'underwriting:1:3',exposure:e,weight:3}]);
  // The subsidiary has no tax to save on a loss: the group's equity falls by all of it, beside whatever the bank's own books did.
  const banks=need(s.bank.capital).cet1-need(calm.bank.capital).cet1;
  expect(group(s).cet1-group(calm).cet1).toBe(gap+banks);
  // The bank's own ratios, trading test and economic value never hear of it.
  expect(need(s.bank.capital).items.some(i=>i.id.startsWith('underwriting:'))).toBe(false);
  expect(s.bank.underwriting).toBeUndefined();
  // Shares 40% down: 48% off the price, half sold, marked at the usual 2%.
  const r=close(c,{month,deals:[],partner:false,clears:[],all:false,rates:{...rates,equity:.6},noise:[],forced:false,line:'investmentBank'},[y]);
  const [f,g]=parts(y.par,1-1.2*.4,.5,.02);
  expect(r).toMatchObject({inventory:g,trading:f+g-y.value});
 });
 it('can be written down to nothing: shares of a market that has gone, and an issuer that fails',()=>{
  const shares:Position={issuer:1,security:'equity',qualified:false,coupon:0,due:0,opened:0,par:100000000,value:98000000,index:1},base={month:1,deals:[],partner:false,clears:[],all:false,noise:[],forced:false,line:'investmentBank'};
  const r=close(c,{...base,rates:{...rates,equity:.1}},[shares]);
  expect(r).toMatchObject({inventory:0,trading:-98000000,book:[{par:50000000,value:0}]});
  expect(close(c,{...base,month:3,rates:{...rates,equity:.1}},r.book)).toMatchObject({inventory:0,trading:0,book:[]});
  // An issuer that fails: no coupon, and all of it gone that month for what is left of it.
  const bond:Position={issuer:2,security:'corporate',qualified:false,coupon:.0557,due:121,opened:0,par:100000000,value:99500000};
  const go:Position={issuer:3,security:'go',qualified:true,coupon:.034,due:121,opened:0,par:100000000,value:99750000};
  const failed=close(c,{...base,rates:{...rates,equity:1},luck:[0,0]},[shares,bond]);
  expect(failed.sales).toEqual([{issuer:1,interest:0,par:100000000,basis:98000000,proceeds:0,kept:0,all:true,defaulted:true,taxed:true},{issuer:2,interest:0,par:100000000,basis:99500000,proceeds:40000000,kept:0,all:true,defaulted:true,taxed:true}]);
  expect(failed).toMatchObject({inventory:0,book:[],interest:0,trading:-157500000,cash:40000000});
  expect(close(c,{...base,line:'muniDealer',rates,luck:[0]},[go])).toMatchObject({inventory:0,interest:0,trading:60000000-99750000});
  // The chance is a twelfth of a year's, times the credit market's stress, and nothing where no luck is drawn.
  for(const [security,yearly] of [['go',.0002],['revenue',.001],['corporate',.005],['equity',.005]] as const)for(const stress of [1,2.5]){
   const at=yearly*stress/12;
   expect([fails(c,market(0,stress),security,at*.999),fails(c,market(0,stress),security,at*1.001),fails(c,market(0,stress),security)]).toEqual([true,false,false]);
  }
 });
 it('fails an issuer in the game now and then, on its books once, and never in a forecast',()=>{
  // The same bank where nearly every company fails within a year of its issue.
  const x=bankBench({...bankConfig,investmentBank:{...ib,failure:{yearly:.99,recovery:.4}}}),s=x.working();
  let h=last(s);
  for(let i=0;!h.sales.some(v=>v.defaulted);i++){
   if(i>40)throw Error('No failure');
   if(!h.book.length)h=x.send(s,{takes:ask(s,{ask:'corporate',par:750000000},{ask:'equity'}).map(take)});
   else{ask(s);x.play(s);h=last(s);}
  }
  const v=need(h.sales.find(v=>v.defaulted)),before=need(desk(s).history.at(-2)),p=need(before.book.find(p=>p.issuer===v.issuer));
  expect(v).toMatchObject({par:p.par,basis:p.value,proceeds:p.security==='equity'?0:Math.round(p.par*.4),interest:0,kept:0});
  expect(h.book.some(b=>b.issuer===v.issuer)).toBe(false);
  expect(s.businesses.events.some(e=>e.month===h.month&&e.message.includes('Client '+v.issuer+' failed'))).toBe(true);
  // The ledger has it once: the balance is what is still held.
  expect(balance(x.engine,child(s).ledger,'1350')).toBe(h.inventory);
  const saved=x.engine.save(s),spoil=(f:(s:GameState)=>void)=>{const y=x.engine.load(saved);f(y);expect(()=>x.engine.load(x.engine.save(y))).toThrow();};
  spoil(y=>{last(y).luck=last(y).luck.map(()=>1);});
  spoil(y=>{last(y).luck.push(1);});
  spoil(y=>{last(y).luck=last(y).luck.map(()=>-1);});
  spoil(y=>{delete need(last(y).sales.find(v=>v.defaulted)).defaulted;});
  // What is held goes on in a forecast, and nobody fails there.
  const again=x.engine.load(saved);
  x.send(again,{takes:ask(again,{ask:'corporate'}).map(take)});
  const ahead=x.engine.forecast(again,{months:6}).businesses.map(m=>need(m[0]?.underwriting));
  expect(ahead.flatMap(m=>m.sales).some(v=>v.defaulted)).toBe(false);
  expect(ahead.flatMap(m=>m.luck).every(u=>u===1)).toBe(true);
  expect(ahead.at(-1)?.inventory).toBe(0);
 });
 it('must leave the group its own minimum capital once a subsidiary’s closing is on its books, or nothing unsold is kept',()=>{
  // The holding company taken for a large one, whose capital is tested whole, with a minimum of leverage that is met or not.
  const large=(leverage:number)=>({...c,thresholds:c.thresholds.map(t=>t.id==='midsize'?{...t,assets:1}:t),config:{...c.config,capital:{...c.config.capital,pca:c.config.capital.pca.map(r=>r.category==='adequatelyCapitalized'?{...r,leverage}:r)}}}) as typeof c;
  for(const [make,xs] of [[dealer,(s:GameState)=>askMunicipal(s,{security:'go',par:150000000}).map(takeMunicipal)],[banker,(s:GameState)=>ask(s,{ask:'corporate'}).map(take)]] as const){
   const s=make();
   muni.sign(s,{underwriting:{id:1,month:s.meta.monthIndex,takes:xs(s)}});
   const bytes=engine.save(s),settle=(k:typeof c)=>{
    const x=engine.load(bytes);
    lockUnderwriting(c,x);clearUnderwriting(x,null);costUnderwriting(c,x);
    const books=[x.bank.ledger.balances.slice(),need(x.organization.parent).ledger.balances.slice()];
    settleUnderwriting(k,x,null,'subsidiary');
    // The trial leaves no mark on the bank or its parent.
    expect([x.bank.ledger.balances,need(x.organization.parent).ledger.balances]).toEqual(books);
    expect(child(x).history.at(-1)?.period).toBe(x.meta.monthIndex-1);
    return last(x);
   };
   const usual=settle(c);
   expect(usual).toMatchObject({forced:false,failed:''});
   expect(usual.inventory).toBeGreaterThan(0);
   expect(settle(large(.0001))).toMatchObject({forced:false,inventory:usual.inventory});
   expect(settle(large(.99))).toMatchObject({forced:true,failed:'',inventory:0,bought:usual.bought,fee:usual.fee});
   // By hand: the last close's capital and assets, both moved by what the desk's month earned and cost, over the quarter's average assets so far.
   const {capital,quarter}=need(engine.load(bytes).organization.parent?.review),earned=usual.fee+usual.trading+usual.interest-usual.execution-usual.payout-usual.cost;
   const past=need(desk(engine.load(bytes)).history.at(-1)).month%3===2?[]:quarter,now=capital.totalAssets+earned;
   const leverage=(capital.tier1+earned)/((past.reduce((n,v)=>n+v,0)+now)/(past.length+1));
   // With a minimum there, the bonds stay; a hair over it, they go.
   expect([settle(large(leverage-1e-9)).forced,settle(large(leverage+1e-9)).forced]).toEqual([false,true]);
  }
 });
});

describe('a team paid by the month and not by the mandate',()=>{
 it('costs its floor with no client at all, at appendix B’s pay',()=>{
  for(const [make,head] of [[department,[1,1,1]],[banker,[1,2,2]]] as const){
   const s=make();
   if(make===banker)ask(s);else askMunicipal(s);
   muni.play(s);
   // $500,000 a managing director, $200,000 an associate, $150,000 an analyst, and 32% on top, by twelfths.
   const pay=Math.round((head[0]*500000+head[1]*200000+head[2]*150000)*$*1.32/12),platform=make===banker?6800000:2400000;
   expect(last(s)).toMatchObject({payroll:pay,cost:pay+platform,fee:0,payout:0,execution:0,deals:[]});
  }
 });
 it('takes what it can close and turns the rest away as a queue, best fee first, and earns a share of fees on top of its pay',()=>{
  const s=department();
  // Three issues a month at most. The policy takes the dearest three of five.
  const xs=askMunicipal(s,{security:'go',par:150000000},{security:'go',par:300000000},{security:'go',par:200000000},{security:'go',par:250000000},{security:'go',par:160000000});
  muni.sign(s,{underwriting:{id:1,month:s.meta.monthIndex,policy:{...municipalBounds,inventory:1200000000}}});
  muni.play(s);
  const h=last(s),of=(i:number)=>need(xs[i]).issuer;
  expect(h.deals.map(d=>d.mandate.issuer)).toEqual([of(1),of(3),of(2)]);
  expect(h.refusals).toEqual([{issuer:of(4),by:'policy',reason:'Team capacity'},{issuer:of(0),by:'policy',reason:'Team capacity'}]);
  expect(h.queue).toBe(2);
  // A fifth of 60 bp on $7,500,000.
  expect([h.fee,h.payout]).toEqual([4500000,900000]);
  expect(h.payroll).toBe(9350000);
  const t=banker();
  // Six at once, and a sale of a company holds its place for months.
  const ys=ask(t,...Array.from({length:4},()=>({ask:'company' as const})),...Array.from({length:4},()=>({ask:'placement' as const})));
  muni.send(t,{takes:ys.map(take)});
  expect(last(t)).toMatchObject({queue:2,evidence:{slots:6}});
  expect(last(t).engagements).toHaveLength(4);
  expect(last(t).payout).toBe(Math.round(last(t).fee*.3));
  muni.send(t,{takes:ask(t,...Array.from({length:3},()=>({ask:'placement' as const}))).map(take)});
  expect(last(t)).toMatchObject({queue:1,evidence:{slots:2}});
  expect(q.payout+ib.payout).toBe(.5);
  expect(order(t,{}).underwriting.id).toBe(1);
 });
});
