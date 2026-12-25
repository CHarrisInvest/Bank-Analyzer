import {expect,it} from 'vitest';
import {bankConfig,type BankConfig,type BusinessTerms} from '@denovo/config';
import {leafOf} from '../src/accounting/coa';
import {titledLoans} from '../src/bank/loan-book';
import {exposure} from '../src/businesses/powers';
import {playerAssessmentFigures,playerPricing} from '../src/game/assessments';
import {playerExamFigures} from '../src/game/supervision';
import {homeView} from '../src/game/views';
import {createCalendar} from '../src/core/time';
import type {DecisionPatch,GameState} from '../src/index';
import {LATE,LATE_SLOTS} from '../src/kernels/loan-grid';
import {terms as abl} from '../bin/abl';
import {ask,balance,bench,desk,last,need,takes,terms} from '../bin/community';
import {terms as ndfi} from '../bin/ndfi';
import {markets as template,setup} from '../bin/treasury';
import {terms as warehouse} from '../bin/warehouse';
import {industryFixture} from './industry-fixture';
import {fixtureAssets} from './macro-fixture';

/**
 * Every total of loans, and of late or nonperforming loans, that a read model gives a screen, beside the ledger and the
 * registers of the desks. The list is of the views and screens as searched on 25 December 2026: the monthly summary
 * (Home, Forecast, the recap, the strip at the top), Credit quality, Concentrations, Workouts, Loans kept one by one, Capital, Funding,
 * the bank's statements, the business plan, the examiners' figures and the assessment's. A view that gains a total joins it.
 */
const q=bankConfig.community;
/** One bank in the county markets that lends to funds, against assets, to mortgage lenders, and to community development funds that mostly fail. */
function lender(){
 const markets=structuredClone(template),meta=markets.loanTam.meta,ci=need(meta.loans.find(x=>x.id==='ci'));
 ci.flow.turnover=1;ci.products=['ci_term','ci_line','abl','sba_7a','credit_card_business'];
 meta.mortgage.national={purchase:2e9,refinance:1e9,governmentShare:.2};
 for(const p of meta.nationalPools)if(['fundFinance','otherNonbankFinancial','mortgageWarehouse'].includes(p.id))p.banks=120e6;
 const hard:BankConfig={...bankConfig,community:{...q,loan:{...q.loan,failure:.9}}};
 const b=bench(hard,true,{...fixtureAssets(),industry:industryFixture(),markets}),{engine:e,play,sign}=b;
 const s=e.newGame({...setup,surplus:need(setup.surplus)*4 as typeof setup.surplus,charter:'national'});
 sign(s,{modes:{securities:'manual'}});play(s);
 s.supervision.ratings.fill(1);s.supervision.nextExam=200;s.supervision.reportDue=-1;
 for(const t of [ndfi,abl,warehouse,terms] as BusinessTerms[]){sign(s,{business:{id:s.businesses.next,month:s.meta.monthIndex,action:'launch',terms:t}});play(s);}
 const open=(id:number)=>!!s.entityBooks?.services?.desks.some(d=>d.id===id)||!!s.entityBooks?.communities?.some(d=>d.id===id);
 for(let k=0;k<20&&!s.businesses.cases.every(c=>open(c.id));k++){
  for(const c of s.businesses.cases)if(c.status==='expired')sign(s,b.act(s,'renew',c.id));
  const now=s.businesses.cases.filter(c=>c.status==='effective'&&!open(c.id)&&need(c.effective)<s.meta.monthIndex);
  if(now.length)sign(s,{entityOrders:now.map(c=>({id:c.id,month:s.meta.monthIndex,action:'commit' as const,amount:exposure(c.terms.route)}))});
  play(s);
 }
 play(s,5);
 return {b,s};
}
const outside=(s:GameState)=>{const g=s.bank.loans.grid;return [g.ndfi,g.abl,g.warehouse,g.interbank].flatMap(x=>x?x.positions.map(p=>({amount:p.amount,late:p.late,performing:p.performing})):[]);};
/** A borrower of each earlier desk stops paying. */
type Lines=NonNullable<DecisionPatch['service']>['lines'];
function fail(s:GameState):Lines{
 return need(s.entityBooks?.services).desks.flatMap(d=>{
  const h=need(d.history.at(-1)),book=[...(h.ndfi?.book.lines??[]).map(x=>({id:x.id,owes:x.funded,gone:x.failedAt!==undefined})),...(h.abl?.book.lines??[]).map(x=>({id:x.id,owes:x.funded,gone:x.failedAt!==undefined})),
   ...(h.warehouse?.book.lines??[]).map(x=>({id:x.id,owes:x.parcels.length,gone:x.failedAt!==undefined}))],id=book.find(x=>x.owes&&!x.gone)?.id;
  return id===undefined?[]:[{id:d.id,policy:d.policy,[d.pool]:{notices:[{id,status:'missed'}]}} as Lines[number]];
 });
}
it('every total of loans and of late loans on a screen is the ledger’s and the registers’',()=>{
 const {b,s}=lender(),{engine:e,play,sign}=b,c=e.catalog,seen={ndfi:0,abl:0,warehouse:0,late:0,drawn:0,undrawn:0,owed:0,paid:0,earlier:0,arrears:0,quarter:0};
 const calendar=createCalendar(bankConfig.game.startDate);
 // A bank that holds none of these loans has no row for them.
 expect(e.creditQuality(s).byKind.map(x=>x.kind)).not.toContain('community');
 expect(e.creditQuality(s).byKind.length).toBeGreaterThan(1);
 let told=0;
 for(let i=0;i<24;i++){
  // Loans in three months, and then a share in a housing fund: its installments are the bank's own debt, and no borrower's to draw.
  if(i<4)sign(s,b.order(s,takes(...ask(s,i===3?[{kind:'lihtc',amount:50000000}]:[{amount:50000000},{amount:50000000,draws:4}]))));
  // Once a loan of this line is late, the others join it: borrowers of the earlier desks miss payments for some months.
  if(s.bank.community?.late&&told++<4){const lines=fail(s);if(lines.length)sign(s,{service:{month:s.meta.monthIndex,lines}});}
  play(s);
  const {ledger,loans:book,community}=s.bank,g=book.grid,own=need(last(s).book),at=(code:string)=>balance(e,ledger,code),label='month '+String(s.meta.monthIndex-1);
  // The ledger: every account a loan stands on, and what is promised and drawn, from the registers.
  const accounts=[...new Set(c.loans.map(p=>p.ledger.balance))],all=accounts.reduce((n,code)=>n+at(code),0)+at(q.accounts.loans);
  const stage=(k:number)=>{let n=0;if(g.late)for(let cell=0;cell<g.cells;cell++)n+=Number(g.late[cell*LATE_SLOTS+k]);return n;};
  const titled=c.loans.reduce((n,_,p)=>n+titledLoans(book,p).late,0),mine=(least:number,most=99)=>own.reduce((n,x)=>n+(x.kind==='loan'&&x.late>=least&&x.late<=most?x.balance:0),0);
  const desks=outside(s),bad=stage(LATE.days90)+stage(LATE.liquidation)+titled+desks.reduce((n,p)=>n+(p.performing?0:p.amount),0)+mine(q.loan.late);
  const days30=stage(LATE.missed)+stage(LATE.troubled)+desks.reduce((n,p)=>n+(p.performing&&p.late===1?p.amount:0),0)+mine(1,1),days60=stage(LATE.days60)+desks.reduce((n,p)=>n+(p.performing&&p.late===2?p.amount:0),0)+mine(2,2);
  const is=(name:string,dollars:number,cents:number)=>{expect(Math.abs(100*dollars-cents),name+', '+label+': '+String(100*dollars)+' for '+String(cents)).toBeLessThan(2);};
  // The monthly summary: Home, Forecast, the recap and the strip.
  const summary=need(s.summaries.at(-1)),home=need(homeView(c,calendar,s).history.at(-1));
  is('summary',summary.loans/100,all);is('home',home.loans,all);is('home, to deposits',need(home.loansToDeposits)*home.deposits,all);
  is('home, allowance',need(homeView(c,calendar,s).credit.allowanceToLoans)*all/100,-at('1490'));
  // Credit quality.
  const credit=e.creditQuality(s);
  is('credit',credit.loans,all);is('concentrations, by kind',credit.byKind.reduce((n,x)=>n+x.balance,0),all);
  is('concentrations, this line',credit.byKind.find(x=>x.kind==='community')?.balance??0,at(q.accounts.loans));expect(credit.byKind.every(x=>x.balance>0),label).toBe(true);
  is('credit, 30 days',credit.days30,days30);is('credit, 60 days',credit.days60,days60);is('credit, 90 days',credit.days90+credit.nonaccrual,bad);
  const borrowers=own.filter(x=>x.kind==='loan'),undrawn=c.loans.reduce((n,_,p)=>n+Number(e.creditQuality(s).products.find(x=>x.id===c.loans[p]?.id)?.undrawn??0),0);
  is('credit, promised',credit.unfunded.commitments,100*undrawn+borrowers.reduce((n,x)=>n+x.amount-x.funded,0));
  is('credit, drawn',credit.unfunded.drawn,book.drawn.reduce((n,x)=>n+x,0)+last(s).drawn);
  // Workouts.
  const w=e.workouts(s).totals;
  is('workouts',w.loans,all);is('workouts, nonperforming',w.nonperformingLoans,bad);is('workouts, assets',w.nonperformingAssets,bad+100*w.carrying);
  expect(w.nonperformingAssetsRatio,label).toBeCloseTo((bad+100*w.carrying)/(all+100*w.carrying),9);
  // Loans kept one by one.
  const m=e.materialLoans(s);
  expect(m.shareOfLoans,label).toBeCloseTo(100*m.total/all,9);
  // Capital: loans and past due loans by risk, less the fees and costs still to be earned on them.
  const items=e.capital(s).riskWeighted.items,weighed=(group:string)=>items.reduce((n,x)=>n+(x.group===group?x.exposure:0),0);
  is('capital',weighed('loans')+weighed('pastDue')+items.reduce((n,x)=>n+(x.id.startsWith('deferred')&&x.id!=='deferredTaxAssets'?x.exposure:0),0),all+at('1480'));
  // A kind of loan that is late whole is weighed late less its own fees.
  const short=bad-100*weighed('pastDue');
  expect(short,label).toBeGreaterThan(-2);expect(short,label).toBeLessThan(2+(outside(s).some(p=>!p.performing)?-at('1480'):0));
  // Funding.
  is('funding',need(e.funding(s).measures.loansToDeposits)*home.deposits,all);
  // The bank's statements.
  const r=e.statements(s,{scope:'bank',span:'month'}),x=need(r.measures),schedule=need(r.schedules);
  is('statement, by account',schedule.loansByAccount.reduce((n,y)=>n+y.amount,0)/100,all);is('statement, to deposits',need(x.loansToDeposits)*home.deposits,all);
  is('statement, noncurrent',need(x.noncurrentShare)*all/100,bad);is('statement, allowance',need(x.allowanceToLoans)*all/100,-at('1490'));
  // The business plan, as each quarter is reported.
  if(s.meta.monthIndex%3===0){
   const row=e.businessPlan(s).quarters.find(y=>y.endsAt===s.meta.monthIndex-1);
   if(row?.actual){is('plan',row.actual.loans,all);seen.quarter+=1;}
  }
  // The examiners and the assessment, with the property taken. Both leave out the earlier desks' late loans (from before this line, reported on 25 December 2026 and kept for a later stage): what they do say is held here.
  const taken=Math.max(0,Number(ledger.balances[leafOf(c.chart,c.roles.otherRealEstateOwned)])),capital=need(s.bank.capital),allowance=-at('1490'),theirs=bad-desks.reduce((n,p)=>n+(p.performing?0:p.amount),0);
  is('examiners',Number(need(playerExamFigures(c,s,s.meta.monthIndex)).classified)*(capital.tier1+allowance)/100,theirs+taken);
  const gross=ledger.balances.reduce((n,y,k)=>n+(c.chart.leaves[k]?.class==='asset'?y:0),0)+allowance;
  is('assessment',Number(playerAssessmentFigures(c,s,playerPricing(c,s,s.meta.monthIndex)).nonperforming)*gross/100,theirs+taken);
  seen.ndfi+=g.ndfi?.balance?1:0;seen.abl+=g.abl?.balance?1:0;seen.warehouse+=g.warehouse?.balance?1:0;seen.late+=community?.late?1:0;seen.drawn+=last(s).drawn?1:0;
  seen.owed+=own.some(y=>y.fund&&y.funded<y.amount)?1:0;seen.paid+=i>3&&last(s).invested?1:0;seen.undrawn+=borrowers.some(y=>y.funded<y.amount)?1:0;seen.earlier+=desks.some(p=>!p.performing)&&community?.late?1:0;seen.arrears+=desks.some(p=>p.performing&&p.late)?1:0;
  expect(desk(s).id).toBe(4);
 }
 // Every kind of loan the totals are asked about was there, and late ones of this line beside late ones of the earlier lines.
 expect(Object.entries(seen).filter(([,n])=>!n)).toEqual([]);
});
