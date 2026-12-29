import {describe,expect,it} from 'vitest';
import type {GameState} from '../src/index';
import {need} from '../bin/capital-markets';
import {child,desk,insurerBench,line,terms} from '../bin/insurer';
import {credit,debit,post,type PostingLine} from '../src/accounting/ledger';
import {capitalBar,invalidInsurers} from '../src/businesses/insurer';
import {requiredOf,riskCapital,statutoryAt,heldForPolicyholders,surplusOf,type Risks} from '../src/businesses/insurer-capital';
import {cents} from '../src/core/money';
import {insuranceDeduction} from '../src/corporate/capital';
import {trial} from '../src/corporate/payout';

const b=insurerBench(),{engine,play,sign,c}=b;
const worked=engine.save(b.working()),fresh=()=>engine.load(worked);
const NONE:Risks={cash:0,bonds:{government:0,other:0},receivables:0,recoverables:0,reserves:{property:0,casualty:0},premiums:{property:0,casualty:0},catastrophe:0};
/** Entries of an open month on the company's own books: what policies and claims will post. */
function book(s:GameState,...lines:[string,number][]){
 post(c.chart,child(s).ledger,{period:s.meta.monthIndex,phase:'opex',source:'test.insurance',lines:lines.map(([code,n]):PostingLine=>(n>0?debit:credit)(code,cents(Math.abs(n))))});
}

describe('the risk-based formula',()=>{
 it('comes to the figures of a hand sum',()=>{
  // $20M of cash at 0.3% and $10M of company bonds at 1%: $160,000. $2M due from agents at 5% and $6M from reinsurers at 10%: $700,000.
  // Reserves $8M at 20% and $30M at 30%: $10,600,000. Premiums $20M at 25% and $30M at 20%: $11,000,000. A year in a hundred costs $9,000,000.
  const x=riskCapital(c,{cash:2e9,bonds:{government:5e9,other:1e9},receivables:2e8,recoverables:6e8,reserves:{property:8e8,casualty:3e9},premiums:{property:2e9,casualty:3e9},catastrophe:9e8});
  expect(Object.values(x.parts).map(n=>Math.round(n))).toEqual([16000000,70000000,1060000000,1100000000,900000000]);
  // 0.16² + 0.7² + 10.6² + 11² + 9² = 0.0256 + 0.49 + 112.36 + 121 + 81 = 314.8756, whose root is 17.7447344: half is $8,872,367.216, to the next cent.
  expect(x.authorized).toBe(887236722);
  expect(x.required).toBe(887236722);
 });
 it('adds what moves apart by the squares: two equal risks ask 1.41 times one, and never the sum',()=>{
  const one=riskCapital(c,{...NONE,catastrophe:4e9}),two=riskCapital(c,{...NONE,catastrophe:4e9,premiums:{property:16e9,casualty:0}});
  expect(one.authorized).toBe(2e9);
  expect(two.authorized).toBe(2828427125);
 });
 it('never asks for less than the surplus a license does, to the cent',()=>{
  // Half of a hundred-year loss is the authorized level: at $10,000,000 it is the $5,000,000 minimum itself.
  const at=(catastrophe:number)=>riskCapital(c,{...NONE,catastrophe});
  expect([at(0),at(999999998),at(1000000000),at(1000000002)].map(x=>[x.authorized,x.required])).toEqual([[0,500000000],[499999999,500000000],[500000000,500000000],[500000001,500000001]]);
 });
});

describe('the company’s own books',()=>{
 it('weighs its own accounts and nobody else’s',()=>{
  const s=fresh(),x=b.standing(s),l=child(s).ledger;
  // Unit A holds cash alone. Its own equity is its surplus, dollar for dollar.
  expect(x.surplus).toBe(['3110','3120','3210'].reduce((n,code)=>n-b.balance(l,code),0));
  expect(x.surplus).toBe(b.balance(l,'1120'));
  expect(x.authorized).toBe(Math.ceil(b.balance(l,'1120')*.003/2));
  expect(x).toMatchObject({required:500000000,excess:x.surplus-500000000,level:''});
  // Dues and recoveries on its books are weighed as they are posted, and a reserve lowers its surplus.
  book(s,['1660',100000000],['1662',400000000],['2382',-500000000]);
  const y=b.standing(s),cash=b.balance(l,'1120');
  expect(y.surplus).toBe(x.surplus);
  expect(y.authorized).toBe(Math.ceil(Math.sqrt((cash*.003)**2+45000000**2)/2));
  book(s,['8396',70000000],['2382',-70000000]);
  expect(b.standing(s).surplus).toBe(x.surplus-70000000);
 });
 it('counts bonds at cost, and no tax asset, whether it is reserved in full or stands on their marks',()=>{
  // $6,000,000.00 of cash and $1,000,000.00 of bonds at cost, all of it paid in: $7,000,000.00 whatever the market and the tax on it say.
  const zero=new Float64Array(c.chart.leaves.length),with_=(...xs:[string,number][])=>{const x=zero.slice();for(const [code,v] of [['1120',600000000],['1320',100000000],['3110',-700000000],...xs] as [string,number][])x[c.chart.leafByCode.get(code) as number]=v;return surplusOf(c,x);};
  expect(with_()).toBe(700000000);
  // $50,000.01 under cost, and 27% of that a tax asset nobody reserves: $13,500.00. Counted, it would make surplus of a loss.
  expect(with_(['1325',-5000001],['1620',1350000],['3310',3650001])).toBe(700000000);
  // $50,000.00 over cost, and the tax that will be owed on it.
  expect(with_(['1325',5000000],['2340',-1350000],['3310',-3650000])).toBe(700000000);
  // A loss of $100,000.00 carried forward: its asset of $27,000.00 is reserved in full, and only the loss counts.
  expect(with_(['1120',590000000],['1620',2700000],['1625',-2700000],['3210',10000000])).toBe(690000000);
  // One cent of it not reserved is a cent too many.
  expect(with_(['1120',590000000],['1620',2700000],['1625',-2699999],['3210',9999999])).toBe(690000000);
 });
 it('keeps cash back for policyholders and reinsurers alike, less the bonds bought with it',()=>{
  const x=new Float64Array(c.chart.leaves.length),set=(code:string,v:number)=>{x[c.chart.leafByCode.get(code) as number]=v;};
  // $400.00 unearned, $300.00 of claims and $25.01 due to reinsurers; $100.00 of bonds now worth $98.00. What a reinsurer owes frees nothing.
  for(const [code,v] of [['2380',-40000],['2382',-30000],['2384',-2501],['1320',10000],['1325',-200],['1662',99999]] as const)set(code,v);
  expect(heldForPolicyholders(c,x)).toBe(40000+30000+2501-9800);
 });
 it('goes on at exactly the minimum, and stops one cent under it at the close that finds it so',()=>{
  // Its first month costs $128,600: three officers with their loading, the platform and the review.
  for(const cut of [0,1]){
   const s=b.open(terms,500000000+50000000+12860000-cut);
   expect(line(s).status).toBe('effective');
   play(s);
   expect(b.standing(s)).toMatchObject({surplus:500000000-cut,excess:-cut||0,level:cut?'authorized':''});
   expect(line(s).status).toBe(cut?'suspended':'effective');
  }
 });
 it('warns at two levels above the floor and locks nothing there',()=>{
  // Recoveries at 10% of a size that carries the formula over the minimum surplus: half of that tenth is the authorized level.
  const due=(n:number)=>{const x=fresh();book(x,['1662',n],['2382',-n]);return b.standing(x);};
  const {surplus}=b.standing(fresh());
  const near=(times:number)=>[-1e7,1e7].map(n=>due(Math.round(surplus/times/.05)+n).level);
  expect([near(2),near(1.5),near(1)]).toEqual([['','company'],['company','regulatory'],['regulatory','authorized']]);
  // Told once, when it is crossed, with the plan the state would ask for.
  const poor=b.open(terms,500000000+50000000+12860000-1);
  play(poor,2);
  const told=poor.businesses.events.filter(e=>e.message.includes('Under its required minimum'));
  expect(told).toMatchObject([{month:poor.meta.monthIndex-2}]);
  expect(told[0]?.message).toContain('Surplus 499999999 cents, required 500000000 cents');
 });
});

describe('dividends and advances',()=>{
 it('leaves the player’s own margin over the minimum, to the cent, and lets its setup and fees go no lower than the minimum',()=>{
  const s=fresh(),x=()=>b.standing(s),order=(action:'distribute'|'commit',amount:number)=>({id:desk(s).id,month:s.meta.monthIndex,action,amount});
  // A premium earned in cash, so that there is something to pay out: twice the minimum and $1,000,000 more.
  const earned=1100000000-x().surplus;
  book(s,['1120',earned],['7192',-earned]);
  expect(x().surplus).toBe(1100000000);
  const bar=(action:'distribute'|'commit',amount:number)=>capitalBar(c,s,line(s),order(action,amount));
  expect([bar('distribute',100000000),bar('distribute',100000001)]).toEqual(['','Statutory capital']);
  desk(s).policy={...desk(s).policy,margin:1};
  expect([bar('distribute',600000000),bar('distribute',600000001)]).toEqual(['','Statutory capital']);
  expect([bar('commit',600000000),bar('commit',600000001)]).toEqual(['','Statutory capital']);
 });
 it('lets the fee of a loan take it down to the minimum and no lower',()=>{
  const s=fresh(),amount=100000000,fee=Math.round(amount*Number(s.rates.prime)/12),order={id:1,month:s.meta.monthIndex,action:'advance' as const,amount};
  const lose=b.standing(s).surplus-500000000-fee;
  book(s,['8396',lose],['2382',-lose]);
  expect(capitalBar(c,s,line(s),order)).toBe('');
  book(s,['8396',1],['2382',-1]);
  expect(capitalBar(c,s,line(s),order)).toBe('Statutory capital');
 });
 it('finds a dividend that ate into the margin of its month in a save',()=>{
  const s=fresh(),margin=(n:number)=>{const d=desk(s);d.policy={...d.policy,margin:n};d.history.forEach(h=>{h.policy={...h.policy,margin:n};});};
  need(child(s).history.at(-1)).order={id:1,month:s.meta.monthIndex-1,action:'distribute',amount:1000};
  // Every row on the same terms, so that the dividend is all there is to question.
  const bare=(n:number)=>{margin(n);const {policy}=desk(s);need(desk(s).history[0]).order={id:1,month:need(desk(s).history[0]).month,policy};return invalidInsurers(c,s,false,false);};
  // $6,819,600 of surplus is 1.36 times the minimum and a little more.
  expect(b.standing(s).surplus).toBe(681960000);
  expect([bare(1),bare(1.36),bare(1.37)]).toEqual([false,false,true]);
 });
 it('shows the player the least of what it kept, its free cash and what is over the margin',()=>{
  const s=fresh(),view=()=>need(engine.businesses(s).cases.at(-1)?.entity).distributionCeiling,l=child(s).ledger;
  expect(view()).toBe(0);
  const at=(code:string)=>c.chart.leafByCode.get(code) as number,move=(code:string,n:number)=>{l.balances[at(code)]=Number(l.balances[at(code)])+n;};
  // Books closed with $10,000,000 kept and the same in cash.
  const kept=-Number(l.balances[at('3210')]);
  move('3210',kept-1e9);move('1120',1e9-kept);
  const surplus=b.standing(s).surplus;
  expect(surplus).toBe(800000000+1000000000);
  // 2026-12-25, Stage 34 (U4): what the month ahead costs, by the last one, is kept out of it; until then the ceiling was over what could settle.
  const cost=need(desk(s).history.at(-1)).cost;expect(cost).toBeGreaterThan(0);
  expect(view()).toBe(surplus-1000000000-cost);
  desk(s).policy={...desk(s).policy,margin:1};
  expect(view()).toBe(1000000000);
  // What it holds for policyholders is not free.
  move('1662',surplus-1000-cost);move('2382',1000+cost-surplus);
  expect(view()).toBe(1000);
 });
});

describe('a year that earns something',()=>{
 /** Interest of $9,000,000, posted by hand and carried through the month by the engine: premium would have to come from policies. */
 const rich=(()=>{const s=b.working();book(s,['1120',900000000],['4210',-900000000]);play(s);return engine.save(s);})();
 it('pays a dividend up to the margin and not a cent more, and the save that holds it loads',()=>{
  const s=engine.load(rich),ceiling=()=>need(engine.businesses(s).cases.at(-1)?.entity).distributionCeiling;
  // The next month's own $147,300 comes off before the order is settled.
  const most=b.standing(s).surplus-14730000-1000000000;
  // 2026-12-25, Stage 34 (U4): the ceiling is what settles. Until then it was over it by those costs, and a cent over was accepted and refused at 11a.
  expect(ceiling()).toBe(most);
  const paid=(amount:number)=>{const x=engine.load(engine.save(s));sign(x,b.fund(x,'distribute',amount));play(x);return x;};
  const at=paid(most);
  expect(child(at).history.at(-1)?.order).toMatchObject({action:'distribute',amount:most});
  expect(engine.submitDecisions(engine.load(engine.save(s)),b.fund(s,'distribute',most+1)).ok).toBe(false);
  // What is left is the margin, and the 27% of the month's loss that the year's earlier earnings give back at its close.
  expect(b.standing(at).surplus).toBe(1000000000+3977100);
  engine.load(engine.save(at));
 });
 it('taxes it on its own return, and holds the required minimum against it alone',()=>{
  const s=engine.load(rich),row=need(engine.profitability(s,{method:'revenue',span:'month'}).health.find(x=>x.name==='insurer'));
  expect(row).toMatchObject({fees:0,capital:500000000,operational:0});
  expect(row.tax).toBeGreaterThan(0);
  const interest=(scope:'consolidated'|'bank',name:string)=>need(need(engine.statements(s,{scope}).schedules).lines.find(l=>l.line===name)).amount;
  expect(interest('consolidated','HI 1.c')-interest('bank','RI 1.c')).toBe(900000000);
  // No insurance balance may stand on the bank's books or its holding company's.
  for(const of of ['bank','parent'] as const){
   const x=engine.load(rich),l=of==='bank'?x.bank.ledger:need(x.organization.parent).ledger;
   expect(invalidInsurers(c,x,false,false)).toBe(false);
   l.balances[c.chart.leafByCode.get('2382') as number]=-1;
   expect(invalidInsurers(c,x,false,false)).toBe(true);
  }
 });
});

describe('the group’s regulatory capital',()=>{
 it('gives up half from each tier, an odd cent and what Tier 2 lacks from Tier 1',()=>{
  expect(insuranceDeduction(1000,9000)).toEqual({required:1000,tier1:500,tier2:500});
  expect(insuranceDeduction(1001,9000)).toEqual({required:1001,tier1:501,tier2:500});
  expect(insuranceDeduction(1000,300)).toEqual({required:1000,tier1:700,tier2:300});
  expect(insuranceDeduction(1000,0)).toEqual({required:1000,tier1:1000,tier2:0});
  expect(insuranceDeduction(0,300)).toEqual({required:0,tier1:0,tier2:0});
 });
 it('takes the required minimum out on a line of its own, and leaves the bank’s ratios as they were',()=>{
  const s=fresh(),twin=fresh();
  play(s);
  const group=need(s.organization.parent?.review).capital,line=need(group.insurance);
  expect(line).toEqual({required:500000000,tier1:500000000-line.tier2,tier2:line.tier2});
  // Tier 2 is the allowance alone, all of it given up here.
  expect(line.tier2).toBeGreaterThan(0);expect(line.tier2).toBeLessThan(250000000);
  expect(group.tier2).toBe(0);
  const equity=need(engine.statements(s,{scope:'consolidated'})).balance.totalEquity;
  expect(group.cet1).toBe(equity-need(s.bank.capital).accumulatedOci+need(s.bank.capital).accumulatedOciIncluded-group.deductedLossCarryforwardDta-group.deductedTimingDta-(group.deductedInvestments??0)-line.tier1);
  expect(group.totalCapital).toBe(group.tier1+group.tier2);
  const assets=need(s.organization.parent?.review).quarter;
  expect(group.leverageAssets).toBe(assets.reduce((n,v)=>n+v,0)/assets.length-group.deductedLossCarryforwardDta-group.deductedTimingDta-(group.deductedInvestments??0)-line.tier1);
  // HC-R shows it beside the capital it leaves; the company's own assets are still weighed.
  expect(need(engine.statements(s,{scope:'consolidated'}).schedules).holdingCapital?.insurance).toEqual(line);
  expect(need(engine.businesses(s).cases.at(-1)?.insurer).group).toMatchObject({...line,small:true});
  // The bank has no such line, and its capital is what it was with the company closed or open, rich or poor.
  const {ledger}=child(twin);
  ledger.balances[c.chart.retainedEarnings]=Number(ledger.balances[c.chart.retainedEarnings])+1000;ledger.balances[c.chart.leafByCode.get('1120') as number]=Number(ledger.balances[c.chart.leafByCode.get('1120') as number])-1000;
  const at=(x:GameState)=>trial(c,x,x.meta.monthIndex,{entity:1,amount:0,internal:false},false,false,false).cap;
  expect(at(twin)).toEqual(at(fresh()));
  expect('insurance' in need(s.bank.capital)).toBe(false);
 });
 it('counts it in a trial that leaves the subsidiaries’ books closed, as in one that closes them',()=>{
  const s=fresh(),group=need(trial(c,s,s.meta.monthIndex,{entity:2,amount:0,internal:false},false,false,false).group).capital;
  expect(group.insurance).toMatchObject({required:500000000});
  expect(group.cet1).toBeLessThan(need(s.organization.parent?.review).capital.common-400000000);
 });
 it('begins the month the company is formed and ends once its last claim is paid',()=>{
  const s=b.licensed();
  const seen=()=>requiredOf(c,s.entityBooks,s.meta.monthIndex-1),group=()=>need(s.organization.parent?.review).capital.insurance?.required??0;
  expect([seen(),group()]).toEqual([0,0]);
  sign(s,b.fund(s,'capitalize',600000000));play(s);
  expect([seen(),group()]).toEqual([500000000,500000000]);
  expect(statutoryAt(c,s.entityBooks,desk(s).id,s.meta.monthIndex-2)).toBeNull();
  sign(s,b.act(s,'runoff'));play(s);
  expect(desk(s)).toMatchObject({exit:s.meta.monthIndex-1,completed:s.meta.monthIndex-1});
  expect([seen(),group()]).toEqual([0,0]);
 });
 it('does not end the small holding company’s exemption, which is one of size',()=>{
  const s=fresh();
  play(s);
  expect(need(s.organization.parent?.review).size.small).toBe(true);
  expect(need(s.organization.parent?.review).plan.deficient).toBe(false);
  expect(need(engine.businesses(s).cases.at(-1)?.insurer).guidance).toContain('owning an insurer does not end that exemption here');
 });
});
