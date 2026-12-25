import {describe,expect,it} from 'vitest';
import {bankConfig,type ServicePolicy} from '@denovo/config';
import type {GameState} from '../src/index';
import {emptyBook,work,type Input} from '../src/businesses/data-services-book';
import {plan} from '../src/businesses/service';
import {companyBench,lineOf,need} from '../bin/company-lines';
import {busyBench,closes,last,desk} from '../bin/title-company';

/** A rule looks at the cash before it lets people go: severance falls due at once (Stage 34, U4; item 97). By hand it is the player's to say. Money is in cents. */
describe('a processor',()=>{
 const wage=1_000_000,none={requests:[],slips:[],outage:[1,0] as [number,number],clients:[],late:[]};
 /** Fourteen people, one platform step, no client: a policy wants the least team, two. */
 const of=(x:Partial<Input>):Input=>({month:30,policy:{mode:'policy',people:14,most:14,steps:1},reason:'',cash:0,first:false,runoff:false,freeze:false,papers:[],step:false,stop:[],
  least:2,ramp:1,portable:0,launch:0,wage,prices:1,stress:0,charge:0,lent:0,draws:none,...x}),month=(x:Partial<Input>)=>work(bankConfig,{...emptyBook(),people:14,steps:1},of(x));
 const each=wage*bankConfig.staffing.hiring.severanceMonths;
 it.each([[0,0],[each-1,0],[each,1],[7*each-1,6],[7*each,7],[12*each,12],[100*each,12]])('with %i cents over the month’s bills lets %i of twelve go',(cash,gone)=>{
  const r=month({cash});expect([r.cuts,r.book.people,r.costs.severance,r.target]).toEqual([gone,14-gone,gone*each,2]);
 });
 it('counts a platform step it orders in the same month, and goes on the next month with those it kept',()=>{
  const step=Math.round(bankConfig.dataServices.platform.setup),r=month({cash:step+3*each,step:true});expect([r.ordered,r.cuts]).toEqual([true,3]);
  expect(work(bankConfig,r.book,of({month:31,cash:2*each,policy:{mode:'policy',people:14,most:14,steps:2}})).cuts).toBe(2);
 });
 it('does as told by hand, and pays everybody off once it closes',()=>{
  expect(month({policy:{mode:'manual',people:3,most:14,steps:1}}).cuts).toBe(11);
  expect(month({runoff:true,reason:'runoff'}).cuts).toBe(14);
 });
});

it.each([[32_000_000,1],[35_000_000,4]])('a title company formed on %i cents lets go %i of its four idle closers: as many as its last close covers',(capital,all)=>{
 const b=busyBench(),q=b.c.config.titleCompany,{loading}=b.c.config.staffing.pay,notice=b.c.config.staffing.hiring.severanceMonths,each=Math.round(q.salary*loading/12);
 const s=b.start({...closes,route:{mode:'build',producers:5,platformCents:2_000_000,rampMonths:1}},capital);
 b.play(s,2);while(last(s).seats<5)b.play(s);
 b.sign(s,b.policy(s,{mode:'policy',closers:5,price:'discount'}));
 let gone=0;
 for(let k=0;k<8&&desk(s).seats>1;k++){
  const before=desk(s).seats,due=desk(s).change,x=need(s.entityBooks?.children[0]),cash=b.balance(x.ledger,'1120')-x.tax.payable+b.balance(x.ledger,b.c.roles.accruedExpenses);
  b.play(s);const h=last(s);b.engine.load(b.engine.save(s));
  // By hand: the month's people, systems and a search for every file there is room for come first; each who goes costs their notice less the month they are not paid for.
  const most=Math.max(0,Math.floor((cash-each*before-h.fixed-before*q.files*q.search)/(each*(notice-1))));
  if(due&&due.due<=h.month){expect(h.severed).toBe(Math.min(before-due.target,most));gone+=h.severed;if(h.severed)expect(h.unpaid).toBe(0);}
  else expect(h.severed).toBe(0);
 }
 expect([gone,desk(s).seats]).toEqual([all,5-all]);
});

describe('a company of the shared service desks',()=>{
 const b=companyBench(),x=lineOf('ria'),s=b.opening(),at=need(b.authorize(s,x)[0]),{engine}=b;
 b.sign(s,{modes:{staffing:'manual'}});b.form(s,at);b.open(s,at);
 const of=(t:GameState)=>need(t.entityBooks?.services?.desks.find(d=>d.id===at)),row=(t:GameState)=>need(of(t).history.at(-1));
 const policy=(t:GameState,p:Partial<ServicePolicy>)=>({service:{month:t.meta.monthIndex,lines:[{id:at,policy:{...of(t).policy,...p}}]}});
 b.sign(s,policy(s,{producers:5,maximum:5}));b.play(s,2);while(row(s).team.producers<5)b.play(s);
 const bytes=engine.save(s);
 /** Its cash as a policy finds it: what is over goes on something that is no cash, by hand. */
 const cut=(cash:number)=>{const t=engine.load(bytes);b.sign(t,policy(t,{mode:'policy',producers:null}));spend(t,cash);b.play(t);return row(t);};
 const spend=(t:GameState,cash:number)=>{const l=b.child(t,at).ledger,over=b.cash(t,at)-cash,code=need(b.c.chart.leafByCode.get(b.c.roles.cash)),kept=need(b.c.chart.leafByCode.get('1510'));for(const v of [l.balances,need(l.periods.at(-1)).closing]){v[code]=Number(v[code])-over;v[kept]=Number(v[kept])+over;}};
 it('lets nobody go whom it cannot pay off, as many as it can, and all a policy has no work for where cash allows',()=>{
  const rich=cut(b.cash(engine.load(bytes),at)),poor=cut(rich.payroll+rich.fixed),between=cut(rich.payroll+rich.fixed+Math.round(rich.severance*.7));
  expect(rich.team.producers).toBeLessThan(5);expect(rich.severance).toBeGreaterThan(0);
  expect([poor.team.producers,poor.severance]).toEqual([5,0]);
  expect(between.team.producers).toBeGreaterThan(rich.team.producers);expect(between.team.producers).toBeLessThan(5);expect(between.severance).toBeGreaterThan(0);
  // Told to close, it keeps nobody it was only holding on to: they go in its first month, paid for or not.
  const t=engine.load(bytes);b.sign(t,policy(t,{mode:'policy',producers:null}));spend(t,rich.payroll+rich.fixed);b.play(t);expect(row(t).goal).toBe(rich.team.producers);
  const leaving=(goal:number)=>{const x=structuredClone(t);b.caseOf(x,at).status='runoff';Object.assign(row(x),{stock:10,goal});return plan(b.c,null,x,of(x),b.caseOf(x,at),x.meta.monthIndex,1e9).team.producers;};
  // One whose clients are still served keeps the team it had by right.
  expect([leaving(rich.goal),leaving(5)]).toEqual([rich.goal,5]);
  expect(between.severance+between.payroll+between.fixed).toBeLessThanOrEqual(rich.payroll+rich.fixed+Math.round(rich.severance*.7));
 });
});
