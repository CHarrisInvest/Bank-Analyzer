/**
 * The break-even studies of catalog 32 and 33 (9.P1 common contract). The production studies are set beside
 * the worksheet of `bin/capital-markets-study.ts`, which works every case from figures written out by hand,
 * beside sums done here on paper, and beside the month runner itself. The bands and the study's figures were
 * frozen in config before any of this was run: what misses them is kept as measured.
 */
import {bankConfig} from '@denovo/config';
import {describe,expect,it} from 'vitest';
import {studyIssues,studyMandates} from '../src/businesses/capital-markets-economics';
import type {GameState} from '../src/index';
import {agreeIssue,agreeMandate,bankOf,free,inShort,ISSUE_BANDS,ISSUES,issueSheet,kindsAlone,MANDATE_BANDS,MANDATES,mandateSheet,sweepIssues,sweepMandates,tally} from '../bin/capital-markets-study';
import {unpack} from '../src/businesses/profit';
import {ask as askMunicipal,bench,desk,last,need,studied,take as takeMunicipal,wouldShare} from '../bin/capital-markets';
import {ask,bankBench,take} from '../bin/investment-bank';
import {setup} from '../bin/servicing';

const c=bench().engine.catalog,q=bankConfig.capitalMarkets,ib=bankConfig.investmentBank,$=100,M=1e6*$;
// Cash and capital to spare, and the examples' setup: $100,000 and $500,000, with the filings.
const plain={cash:1000*M,headroom:1000*M,shared:0,setup:125_000*$,funding:0,rates:need(setup.rates)};
const bank=(assets:number,rest:Partial<typeof plain>={})=>bankOf(assets,{...plain,...rest});
const issue={ticket:10*M,spread:.007,unsold:.15,bankers:1,stress:false},firm={mandates:9,fees:1,unsold:.1,bankers:1,stress:false};

describe('the frozen figures',()=>{
 it('are the config’s, and the worksheet’s by hand are the same',()=>{
  expect(q.study).toEqual({assets:ISSUES.assets,tickets:ISSUES.tickets,spreads:ISSUES.spreads,unsold:ISSUES.unsold,bankers:ISSUES.bankers,rise:.02,stress:2,capital:.12,horizon:120,ramp:12});
  expect(q.bands).toEqual(ISSUE_BANDS);
  expect(ib.study).toEqual({assets:MANDATES.assets,mandates:MANDATES.mandates,fees:MANDATES.fees,unsold:MANDATES.unsold,bankers:MANDATES.bankers,rise:.02,stress:2,fall:.25,capital:.12,horizon:120,ramp:12});
  expect(ib.bands).toEqual({fees:MANDATE_BANDS.annual,months:MANDATE_BANDS.months});
  expect(bankConfig.staffing.pay.loading).toBe(1.32);
 });
});

describe('one mandate of each kind, on paper',()=>{
 it('an issue of $10,000,000 leaves $39,750 at closing, and its unsold bonds a little more or less than their keep',()=>{
  const z=studyIssues(c,bank(5000*M),issue),u=z.unit;
  // 70 bp is $70,000: a fifth to the bankers, $12,500 of closing, and a quarter point on the $1,500,000 left.
  expect(u.fee).toBe(70_000*$);
  expect(u.flow[0]).toBe((70_000-14_000-12_500-3_750)*$);
  expect(u.held[0]).toBe(1_496_250*$);
  // A month's coupon at 0.74 × 4.47% + 10 bp on $1,500,000 is $4,259.75; keeping the bonds costs $150. A third is sold at the same price.
  expect(u.flow[1]).toBe(425_975-15_000);
  expect(u.held[1]).toBe(Math.round((1_500_000-495_000)*$*.9975));
  // Charged 3.63% a year for the money, it earns less than nothing on them: 1,496,250 × 3.63% ÷ 12 is $4,526.16.
  expect(studyIssues(c,bank(5000*M,{funding:.0363}),issue).unit.flow[1]).toBe(425_975-15_000-452_616);
  // $850,000 of pay and a third on top, $240,000 of platform and $48,000 of reviews: $1,410,000 a year.
  expect(12*z.fixed).toBe(1_410_000*$);
  expect(z.curve[0]).toBe(-1_410_000*$);
  // Three a month at most is 36 a year; four asking, nine tenths of them eligible, is 43.
  expect(z.bounds).toMatchObject({team:36,demand:43});
 });
 it('a bond issue, a share issue, a placement and a sale of a company at their middle sizes',()=>{
  const rows=Object.fromEntries((['bonds','shares','placements','sales'] as const).map(only=>[only,mandateSheet(bank(10000*M),.0447,{...firm,only})]));
  // The middle sizes alone, on paper: $25M at 90 bp, $25M at 5.5%, $30M at 1.5% placed to 85%, $75M at 1.8% closing six times in ten.
  const middle={bonds:225_000-67_500-80_000-12_500,shares:1_375_000-412_500-150_000-50_000,placements:382_500-114_750-30_000,sales:810_000-243_000-25_000};
  expect(middle).toEqual({bonds:65_000,shares:762_500,placements:237_750,sales:542_000});
  const small={bonds:100_000-30_000-77_000-5_000,shares:600_000-180_000-150_000-20_000,placements:170_000-51_000-30_000,sales:390_000-117_000-25_000};
  const large={bonds:450_000-135_000-87_000-30_000,shares:2_500_000-750_000-150_000-100_000,placements:637_500-191_250-30_000,sales:1_500_000-450_000-25_000};
  for(const [k,w] of [['bonds',[.5,.35,.15]],['shares',[.5,.35,.15]],['placements',[.4,.4,.2]],['sales',[.5,.35,.15]]] as const){
   const flow=need(rows[k]).u.flow,own=k==='sales'?flow.reduce((n,v)=>n+v,0):Number(flow[0]);
   expect(own/$).toBeCloseTo(small[k]*w[0]+middle[k]*w[1]+large[k]*w[2],6);
  }
  // A small bond issue costs more to close than it pays; the sale of a company earns nothing until its ninth month.
  expect(small.bonds).toBeLessThan(0);
  expect(need(rows.sales).u.flow.slice(0,9)).toEqual([-25_000*$,...Array.from({length:8},()=>0)]);
  // $1,584,000 of pay, $720,000 of platform and $96,000 of reviews.
  expect(12*studyMandates(c,bank(10000*M),firm).fixed).toBe(2_400_000*$);
 });
});

it('says how many mandates the base case needs with the bank’s shared costs in it and without, beyond what a team could close too',()=>{
 const of=(shared:number)=>inShort(agreeIssue(c,bank(5000*M,{shared,funding:.0363}),issue)),own=of(0),all=of(15_000*$);
 // $1,410,000 a year over $36,954 an issue is 38.2 issues, and $180,000 more a year makes it 43.03. One team closes 36.
 expect(own).toMatchObject({contribution:3_695_441,costAYear:1_410_000*$,needed:39,available:36,first:null,payback:null,funded:null});
 expect(all).toMatchObject({contribution:own.contribution,costAYear:1_590_000*$,needed:44,available:36,first:null,payback:null,funded:null});
 expect(all.atOffer).toBe(own.atOffer-180_000*$);
 expect(Math.abs(own.atOffer-(36*36_954.41-1_410_000)*$)).toBeLessThan(36);
 // At the investment bank nine mandates of $284,793 cover its own $2,400,000. With the shares it would carry in the example, by revenue and by risk weight, it needs 13.02 and 12.78 of them, and nine come.
 const banker=(shared:number)=>inShort(agreeMandate(c,bank(10000*M,{shared,setup:505_000*$}),firm)),alone=banker(0);
 expect(alone).toMatchObject({costAYear:2_400_000*$,needed:9,available:9,first:9,payback:null});
 for(const [shared,needed] of [[10_907_766,14],[10_335_482,13]] as const){
  const x=banker(shared);
  expect(x).toMatchObject({costAYear:2_400_000*$+12*shared,needed,available:9,first:needed,payback:null,funded:null});
  expect(x.atOffer).toBe(alone.atOffer-12*shared);
 }
});
describe('what the investment bank would carry of the bank’s common costs',()=>{
 it('is its own part of each pool, weighed beside the bank’s lines, and the accounts charge it none of it',()=>{
  const x=bankBench(),s=x.working();
  x.send(s,{takes:ask(s,{ask:'corporate'},{ask:'placement'}).map(take)});
  for(let i=0;i<11;i++){ask(s,{ask:'placement'});x.play(s);}
  for(const method of ['revenue','rwa'] as const){
   // Each pool by hand: its cost, times what the desk counts for in it, over what the desk and every line of the bank's together do.
   const sum=s.management.history.slice(-12).reduce((n,h)=>{
    const rows=unpack(x.engine.catalog,h),own=need(rows.find(f=>f.line==='investmentBank')),lines=[own,...rows.filter(f=>f.entity===1&&!['tax','legacy','shared'].includes(f.line))];
    return n+rows.reduce((v,p)=>{
     const d=p.driver;
     if(!d)return v;
     const w=(f:typeof own)=>d!=='overhead'?f[d]:method==='rwa'?f.rwa:Math.max(0,f.interestIncome-f.interestExpense+f.noninterestIncome+f.securitiesGains+f.ftp),all=lines.reduce((k,f)=>k+w(f),0);
     return v+(all?p.noninterestExpense*w(own)/all:0);
    },0);
   },0);
   expect(sum/12).toBeGreaterThan(1_000_000);
   // A cent of rounding for a pool and a month at most.
   expect(Math.abs(wouldShare(x,s,'investmentBank')[method]-sum/12)).toBeLessThan(10);
   expect(x.engine.profitability(s,{method,span:'trailing'}).health.find(v=>v.name==='investmentBank')).toMatchObject({allocated:0,overhead:0});
  }
  const {revenue,rwa}=wouldShare(x,s,'investmentBank');
  expect(revenue).not.toBe(rwa);
  // The study says which of the two it is: a charge of the accounts, or what one would be.
  const {shared,...rest}=studied({revenue,rwa},more=>({more}),false) as {shared:string};
  expect(rest).toEqual({ownCosts:{more:0},wouldCarryByRevenue:{monthly:revenue,more:revenue},wouldCarryByRiskWeight:{monthly:rwa,more:rwa}});
  expect(shared).toContain('charge this subsidiary none');
  expect(studied({revenue,rwa},more=>({more}))).toEqual({ownCosts:{more:0},sharedByRevenue:{monthly:revenue,more:revenue},sharedByRiskWeight:{monthly:rwa,more:rwa}});
 });
});

describe('every case of the studies',()=>{
 it('agrees with the worksheet on the desk’s own costs and under both ways of sharing the bank’s, with every change of sign',()=>{
  let cases=0;
  for(const shared of [0,1_500_000,4_000_000]){
   for(const rows of [sweepIssues(c,a=>bank(a,{shared,funding:.0363})),sweepMandates(c,a=>bank(a,{shared,setup:505_000*$}))]){
    const t=tally(rows);
    cases+=t.cases;
    expect(t.cases).toBe(486);
    for(const {z} of rows){
     expect(z.available).toBe(Math.min(...Object.values(z.bounds)));
     // One team has one break-even at most, since every mandate adds the same; hiring as the pace grows can undo it and find it again.
     expect(z.crossings.length).toBe(z.first===null?0:1);
     if(z.sustained!==null)expect(z.atOffer).toBeGreaterThan(0);
     if(z.funded!==null)expect(z.sustained).toBe(z.funded);
     expect(z.trough).toBeLessThanOrEqual(-125_000*$);
    }
    // Shared costs only move a break-even up.
    expect(t.adverse.sustained).toBe(0);
   }
  }
  expect(cases).toBe(2916);
 });
 it('municipal issues: breaks even inside the band only with large issues or wide spreads, and is paid back sooner than the band or not at all',()=>{
  const rows=sweepIssues(c,a=>bank(a,{funding:.0363})),t=tally(rows);
  expect(t).toMatchObject({breakEven:246,attainable:88,sustained:77,annual:{below:0,within:132,above:114,none:240},months:{below:60,within:16,above:1,none:409},undone:108,
   ordinary:{breakEven:123,sustained:77},adverse:{breakEven:123,attainable:6,sustained:0}});
  // The base case misses by a hair: 36 issues of $10,000,000 at 70 bp fall $80,000 a year short of the team.
  const base=agreeIssue(c,bank(5000*M,{funding:.0363}),issue);
  expect(base.z).toMatchObject({available:36,binding:['team'],first:null,sustained:null});
  expect(base.z.atOffer/$).toBeCloseTo(-79_641,-1);
  // No small issue ever pays. At 90 bp the base size breaks even at $270 million a year, and issues of $30,000,000 at $240 to $510 million.
  expect(rows.filter(x=>'ticket' in x.z.x&&x.z.x.ticket===3*M).every(x=>x.z.first===null)).toBe(true);
  expect(agreeIssue(c,bank(5000*M,{funding:.0363}),{...issue,spread:.009})).toMatchObject({z:{breakEven:270*M,sustained:24},bands:{annual:'within',months:'within'}});
  expect(agreeIssue(c,bank(5000*M,{funding:.0363}),{...issue,ticket:30*M})).toMatchObject({z:{breakEven:330*M,sustained:8},bands:{annual:'within',months:'below'}});
  // Nothing turns on the bank's size but what it may sign: at $1 billion, under the $5 billion advised, the same desk pays the same.
  const small=agreeIssue(c,bank(1000*M,{funding:.0363}),{...issue,ticket:30*M}),big=agreeIssue(c,bank(15000*M,{funding:.0363}),{...issue,ticket:30*M});
  expect(small.z.breakEven).toBe(big.z.breakEven);
  expect(small.z.bounds.capital).toBeLessThan(big.z.bounds.capital);
  expect(agreeIssue(c,bank(999*M,{funding:.0363}),{...issue,ticket:30*M}).z).toMatchObject({available:0,binding:['capital'],sustained:null});
  // A second banker undoes the profit of the first until there is work for two.
  const stepped=agreeIssue(c,bank(5000*M,{funding:.0363}),{...issue,spread:.009}).z.stepped;
  expect(stepped.crossings).toEqual([27,37,48]);
  expect([26,27,36,37,47,48].map(n=>Number(stepped.curve[n])>=0)).toEqual([false,true,true,false,false,true]);
 });
 it('counts what is paid back and what there is money for, on each line’s own costs and with the bank’s shared by either method',()=>{
  // The shares are the example's, by revenue and by risk weight; a bank has 2% of its assets free, in cash and in capital.
  const of=(shared:number)=>tally(sweepIssues(c,a=>bank(a,{shared,funding:.0363,cash:free(c,a),headroom:free(c,a)}))),sizes=(...xs:[number,number][])=>ISSUES.assets.map((assets,i)=>({assets,sustained:need(xs[i])[0],funded:need(xs[i])[1]}));
  expect(free(c,5000*M)).toBe(100*M);
  expect(of(0)).toMatchObject({breakEven:246,attainable:88,sustained:77,funded:34,bySize:sizes([13,0],[32,5],[32,29])});
  expect(of(7_064_776)).toMatchObject({breakEven:189,attainable:56,sustained:56,funded:24,annual:{within:51,above:138},months:{below:41,within:11,above:4},bySize:sizes([4,0],[26,0],[26,24])});
  expect(of(6_871_044)).toMatchObject({breakEven:192,attainable:56,sustained:56,funded:24,annual:{within:54,above:138},months:{below:43,within:9,above:4},bySize:sizes([4,0],[26,0],[26,24])});
  // The investment bank on its own costs, and with what it would carry of the bank's by either method.
  const banker=(shared:number)=>tally(sweepMandates(c,a=>bank(a,{shared,setup:505_000*$,cash:free(c,a),headroom:free(c,a)}))),by=(paid:number)=>MANDATES.assets.map((assets,i)=>({assets,sustained:paid,funded:i===2?paid:0}));
  expect(banker(0)).toMatchObject({breakEven:486,attainable:123,sustained:108,funded:36,annual:{within:288,above:198},months:{below:54,within:54,above:0},bySize:by(36)});
  expect(banker(10_907_766)).toMatchObject({breakEven:486,attainable:81,sustained:72,funded:24,annual:{within:153,above:333},months:{below:15,within:48,above:9},bySize:by(24),adverse:{sustained:0}});
  expect(banker(10_335_482)).toMatchObject({breakEven:486,attainable:81,sustained:72,funded:24,annual:{within:153,above:333},months:{below:18,within:48,above:6},bySize:by(24),adverse:{sustained:0}});
 });
 it('investment banking: breaks even at nine mandates, all that one banker hears of, and pays back only with more work or better fees',()=>{
  const rows=sweepMandates(c,a=>bank(a,{setup:505_000*$})),t=tally(rows);
  expect(t).toMatchObject({breakEven:486,attainable:123,sustained:108,annual:{below:0,within:288,above:198,none:0},months:{below:54,within:54,above:0,none:378},ordinary:{sustained:108},adverse:{attainable:0,sustained:0}});
  const base=agreeMandate(c,bank(10000*M,{setup:505_000*$}),firm);
  // $4.5 million of fees a year, inside the band; the year then leaves $163,000, too little to repay a ramp of over $2,000,000 in ten years.
  expect(base).toMatchObject({z:{first:9,distance:0,sustained:null},bands:{annual:'within',months:null}});
  expect(need(base.z.breakEven)/M).toBeCloseTo(4.501,3);
  expect(base.z.atOffer/$).toBeCloseTo(163_141,-1);
  expect(base.z.trough/$).toBeLessThan(-2_000_000);
  expect(agreeMandate(c,bank(10000*M,{setup:505_000*$}),{...firm,fees:1.2})).toMatchObject({z:{first:7},bands:{annual:'within',months:'within'}});
  expect(agreeMandate(c,bank(10000*M,{setup:505_000*$}),{...firm,mandates:18})).toMatchObject({bands:{annual:'within',months:'below'}});
  // At $3 billion, under the $10 billion advised, the same mandates pay the same.
  expect(agreeMandate(c,bank(3000*M,{setup:505_000*$}),firm).z.breakEven).toBe(base.z.breakEven);
  // Each kind alone: bonds need more issues than the market brings, sales nearly all one team can see to at once.
  expect(kindsAlone(c,bank(10000*M)).map(x=>[x.kind,x.offered,x.team,x.first])).toEqual([['bonds',3,72,35],['shares',1,72,5],['placements',2,72,12],['sales',2,7,6]]);
 });
 it('shows what cash and capital a path needs, and calls it unfunded where a bank has less',()=>{
  const x={...issue,ticket:30*M},rich=agreeIssue(c,bank(5000*M),x).z,poor=agreeIssue(c,bank(5000*M,{cash:100*M}),x).z,thin=agreeIssue(c,bank(5000*M,{headroom:10*$}),x).z;
  expect(rich).toMatchObject({cashGap:0,capitalGap:0});
  expect(rich.funded).toBe(rich.sustained);
  // Three issues a month are bought before they are sold: $90 million, with the ramp's losses and the bonds still held.
  expect(poor.cashGap).toBeGreaterThan(0);expect(poor.funded).toBeNull();expect(poor.sustained).toBe(rich.sustained);
  expect(thin.capitalGap).toBe(rich.capitalNeed-10*$);expect(thin.funded).toBeNull();
  const dear=agreeIssue(c,bank(5000*M,{setup:1000_000*$}),x).z;
  expect(dear.cumulative).toBeCloseTo(rich.cumulative-875_000*$,-1);
  expect(Number(dear.sustained)).toBeGreaterThan(Number(rich.sustained));
 });
 it('takes the fall once in the adverse case: a month’s work at the old price and all that is held',()=>{
  const z=agreeIssue(c,bank(5000*M),{...issue,stress:true}).z,w=issueSheet(bank(5000*M),.0447,{...issue,stress:true});
  // Ten-year bonds at 3.51% lose about an eighth of their price when their yield rises by 1.48 points.
  expect(z.unit.shock/(10*M)).toBeGreaterThan(.11*1.35);expect(z.unit.shock/(10*M)).toBeLessThan(.13*2.2);
  expect(z.available).toBe(8);
  expect(w.u.shock).toBeCloseTo(z.unit.shock,-2);
  // 20% as many clients, at a quarter wider a spread.
  expect(z.unit.fee).toBe(87_500*$);
 });
});

describe('the study beside the month runner',()=>{
 const flat=need(setup.rates).curveYields.map(()=>.0447);
 /** The desk's own figures for a month: what it earned of its mandates, and what keeping them cost, without the team. */
 const flows=(s:GameState,from:number,platform:number)=>desk(s).history.filter(h=>h.month>=from).map(h=>h.fee+h.interest+h.trading-h.execution-h.payout-(h.cost-h.payroll-platform));
 it('an issue the game signs, closes and sells off is the study’s to the cent, and so is the month’s bill',()=>{
  // The game's market made to stand still: one level of yields, and investors who take what they usually do.
  const x=bench({...bankConfig,capitalMarkets:{...q,distribution:{...q.distribution,noise:0}}}),s=x.working();
  s.rates={...s.rates,curveYields:flat};askMunicipal(s);x.play(s);
  const from=s.meta.monthIndex,par=5*M;
  x.send(s,{takes:askMunicipal(s,{security:'go',par,spread:.0066}).map(takeMunicipal)});
  for(let i=0;i<13;i++){askMunicipal(s);x.play(s);}
  const w=issueSheet(bank(5000*M),.0447,{...issue,ticket:par,spread:.0066}),seen=flows(s,from,24_000*$);
  expect(seen.slice(0,w.u.flow.length)).toEqual(w.u.flow);
  expect(seen.slice(w.u.flow.length).every(v=>v===0)).toBe(true);
  expect(last(s).cost).toBe(studyIssues(c,bank(5000*M),issue).fixed);
 });
 it('so are bonds, shares and a placement of the investment bank',()=>{
  const d=ib.distribution,x=bankBench({...bankConfig,investmentBank:{...ib,distribution:{bonds:{...d.bonds,noise:0},shares:{...d.shares,noise:0}},placement:{...ib.placement,noise:0}}}),start=x.working();
  start.rates={...start.rates,curveYields:flat};ask(start);x.play(start);
  const bytes=x.engine.save(start);
  for(const [kind,o] of [['corporate',{par:6*M,months:84,spread:.01}],['equity',{par:6*M,spread:.06}],['placement',{par:10*M,months:84,spread:.02}]] as const){
   const s=x.engine.load(bytes),from=s.meta.monthIndex;
   x.send(s,{takes:ask(s,{ask:kind,...o}).map(take)});
   for(let i=0;i<7;i++){ask(s);x.play(s);}
   // On paper: the closing, and for what is left over a coupon of 5.57%, $500 of keep, and no gain or loss while nothing moves.
   const [fee,closing]=kind==='corporate'?[60_000,76_200]:kind==='equity'?[360_000,150_000]:[170_000,30_000],left=kind==='placement'?0:600_000,bid=kind==='corporate'?.005:.02;
   const want=[(fee*.7-closing-left*bid)*$];
   for(let par=left,age=1;par>0;age++){
    const all=age>=(kind==='corporate'?6:3),out=all?par:Math.max(1000,Math.floor(par*(kind==='corporate'?.33:.5)/1000)*1000);
    want.push(Math.round((kind==='corporate'?par*.0557/12:0)*$)-(500+(all?out*((kind==='corporate'?.015:.05)-bid):0))*$);
    par-=out;
   }
   const seen=flows(s,from,68_000*$);
   expect(seen.length).toBe(8);
   seen.forEach((v,i)=>expect(Math.abs(v-(want[i]??0))).toBeLessThanOrEqual(2));
   expect(last(s).cost).toBe(200_000*$);
  }
 });
});
