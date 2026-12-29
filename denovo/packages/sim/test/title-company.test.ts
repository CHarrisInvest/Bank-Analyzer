import {describe,expect,it} from 'vitest';
import {bankConfig,titleCompanyMandate} from '@denovo/config';
import type {BusinessTerms} from '@denovo/config';
import {busy,busyBench,child,closes,desk,last,line,need,sells} from '../bin/title-company';
import {emptyBook,moveFiles,openFiles,answer,earn,meanPart} from '../src/businesses/title-company-book';
import {closersOf,flowOf,priceOf,type Close} from '../src/businesses/title-company';

const b=busyBench(),{engine,play,sign,c}=b,q=bankConfig.titleCompany,T=bankConfig.mortgage.ticket;
const opened=engine.save(b.start()),worked=engine.save(play(engine.load(opened),6)),fresh=()=>engine.load(worked);
const sum=(xs:readonly number[])=>xs.reduce((a,x)=>a+x,0);
const plan={licensed:1,price:'standard',share:1,room:99} as const,lots=(amount:number,refi=0,channel:'retail'|'direct'|'broker'|'correspondent'='retail')=>[{channel,amount,refi}];
/** The same games with every closing going wrong, or none, for the sums of a claim. */
const wrong=(odds:number,mean=q.errors.mean)=>({...busy,titleCompany:{...q,errors:{...q.errors,odds,mean}}});

describe('files follow the bank’s own closings (B1, B3, B5, B7)',()=>{
 it('opens with an application, closes with its loan, and rolls in files and in cents every month',()=>{
  const s=fresh();let open=desk(s).history.at(-1)?.stock??0;
  for(let i=0;i<4;i++){
   play(s);const h=last(s);
   expect(sum(h.closed)+sum(h.cancelled)+h.stock).toBe(open+sum(h.opened));open=h.stock;
   expect(h.bank.before+h.bank.taken).toBe(h.bank.closed+h.bank.fell+h.bank.left);
   expect(h.flow).toEqual(flowOf(c,s,h.month));
   // What the bank booked and set aside for sale that month, in its own books.
   const p=c.loans.findIndex(x=>x.id==='res_1st_fixed30');
   expect(h.flow.closed).toBe(Number(s.bank.loans.flows.originated[p])+Number(s.bank.loans.sales.month.made[p]));
   expect(sum(h.opened)*T).toBeLessThanOrEqual(h.eligible);
  }
  expect(sum(last(s).closed)).toBeGreaterThan(10);
 });
 it('takes half the files of a branch, a third online, a sixth of brokers and none of loans bought closed; never over the player’s share',()=>{
  const won=(channel:Parameters<typeof lots>[2],share=1)=>sum(moveFiles(bankConfig,5,{...plan,share},{lots:lots(100*T,0,channel),closed:0,left:100*T},emptyBook(),0).opened);
  expect(won('retail')).toBe(50);expect(won('direct')).toBe(33);expect(won('broker')).toBe(16);expect(won('correspondent')).toBe(0);
  expect(won('retail',.2)).toBe(20);expect(won('retail',0)).toBe(0);
 });
 it('cancels a file when its loan falls through, in the month it opened and in the next',()=>{
  const first=moveFiles(bankConfig,5,plan,{lots:lots(20*T),closed:0,left:0},emptyBook(),0);
  expect([first.opened,first.closed,first.cancelled,first.open]).toEqual([[10,0],[0,0],[10,0],[0,0]]);
  const on=moveFiles(bankConfig,5,plan,{lots:lots(20*T,.5),closed:0,left:20*T},emptyBook(),0),book={...emptyBook(),...on};
  expect(on.open).toEqual([5,5]);
  // One loan of twenty closes: no whole file of ten has yet left with it.
  expect(moveFiles(bankConfig,6,plan,{lots:[],closed:T,left:19*T},book,0)).toMatchObject({closed:[0,0],open:[5,5]});
  // Of the bank's twenty, eight close, eight fall through and four wait.
  const next=moveFiles(bankConfig,6,plan,{lots:[],closed:8*T,left:4*T},book,0);
  expect([next.closed,next.cancelled,next.open]).toEqual([[2,2],[2,2],[1,1]]);
  // The bank refuses to fund the rest: they are cancelled, never closed.
  const end=moveFiles(bankConfig,7,plan,{lots:[],closed:0,left:0},{...emptyBook(),...next},0);
  expect([end.closed,end.cancelled,end.open]).toEqual([[0,0],[1,1],[0,0]]);
 });
 it('opens the last file its people can take and sends the first over it elsewhere, without touching the bank’s loans',()=>{
  const at=(room:number)=>moveFiles(bankConfig,5,{...plan,room},{lots:lots(20*T),closed:0,left:20*T},emptyBook(),0);
  expect([at(10).opened,at(10).outside]).toEqual([[10,0],0]);expect([at(9).opened,at(9).outside]).toEqual([[9,0],1]);
  expect(at(9).bank).toEqual(at(10).bank);
  const s=fresh(),few=fresh();
  sign(few,b.policy(few,{closers:0}));play(s,4);play(few,4);
  expect(last(few).opened).toEqual([0,0]);expect(sum(last(s).opened)).toBeGreaterThan(10);
  expect(few.bank.ledger.balances).toEqual(s.bank.ledger.balances);
 });
 it('leaves out what a partner of the bank made: those loans had their closing elsewhere',()=>{
  const s=fresh();play(s);const p=c.loans.findIndex(x=>x.id==='res_1st_fixed30'),{closed}=flowOf(c,s,last(s).month);
  s.bank.loans.sales.month.partnerLent[p]=10*T;expect(flowOf(c,s,last(s).month).closed).toBe(closed-10*T);
 });
 it('closes the files of the loans that were taken on first',()=>{
  const old=moveFiles(bankConfig,5,plan,{lots:lots(20*T),closed:0,left:20*T},emptyBook(),0),both=moveFiles(bankConfig,6,{...plan,share:.2},{lots:lots(20*T),closed:0,left:40*T},{...emptyBook(),...old},0);
  expect(both.open).toEqual([14,0]);
  expect(moveFiles(bankConfig,7,plan,{lots:[],closed:20*T,left:20*T},{...emptyBook(),...both},0)).toMatchObject({closed:[10,0],open:[4,0]});
 });
 it('carries what is left of a file from month to month, opened and closed alike, so that the files add up to the dollars',()=>{
  // Five loans a month, of which it wins half; the month after, half of them close and half fall through.
  let book=emptyBook(),before=0,opened=0,closed=0;const files:number[][]=[];
  for(let m=1;m<=16;m++){
   const x=moveFiles(bankConfig,m,plan,{lots:m<=8?lots(5*T):[],closed:before/2,left:m<=8?5*T:0},book,0);
   book={...emptyBook(),...x};before=m<=8?5*T:0;opened+=x.opened[0];closed+=x.closed[0];files.push([x.opened[0],x.closed[0]]);
  }
  // 40 loans won by half are 20 files, two and a half at a time; the bank closed half of those dollars.
  expect(files.slice(0,8).map(x=>x[0])).toEqual([2,3,2,3,2,3,2,3]);expect(opened).toBe(20);
  expect(files.slice(1,9).map(x=>x[1])).toEqual([1,1,1,2,1,1,1,2]);expect(closed).toBe(10);
 });
 it('gives nothing to files of loans that were under way before it opened',()=>{
  const m=moveFiles(bankConfig,5,plan,{lots:[],closed:30*T,left:0},undefined,30*T);
  expect([m.opened,m.closed,m.cancelled]).toEqual([[0,0],[0,0],[0,0]]);
  expect(openFiles(undefined)).toEqual([0,0]);
 });
});

describe('no second loan (B2, C3, E2)',()=>{
 it('leaves the bank’s loans, applications, fees, cost and commission the same to the cent',()=>{
  const s=engine.load(opened),none=engine.load(opened);
  sign(none,b.policy(none,{share:0}));
  play(s,12);play(none,12);
  expect(sum(last(s).opened)).toBeGreaterThan(0);expect(desk(none).history.every(h=>!h.income)).toBe(true);
  expect(s.bank.ledger.balances).toEqual(none.bank.ledger.balances);
  expect(s.bank.ledger.periods.map(p=>[...p.activity])).toEqual(none.bank.ledger.periods.map(p=>[...p.activity]));
  expect(s.bank.loans).toEqual(none.bank.loans);expect(s.staff).toEqual(none.staff);expect(s.franchise).toEqual(none.franchise);
  // Nothing of the company's was ever posted at the bank or named between the two.
  expect(s.bank.ledger.journal.some(j=>j.source.startsWith('title.'))).toBe(false);
 });
});

describe('what a closing pays (B4)',()=>{
 it('is $900 and four fifths of the premium, by hand: a purchase leaves $2,500 and owes $400, a refinancing $1,700 and $200',()=>{
  expect(earn(bankConfig,[1,0],'standard',true)).toEqual({fees:90_000,premium:200_000,commission:160_000,owed:40_000,income:250_000});
  expect(earn(bankConfig,[0,1],'standard',true)).toEqual({fees:90_000,premium:100_000,commission:80_000,owed:20_000,income:170_000});
  // Without a title insurer behind it, the fee alone; and the state's price of a policy does not move with the fee.
  expect(earn(bankConfig,[1,1],'premium',false)).toEqual({fees:220_000,premium:0,commission:0,owed:0,income:220_000});
  expect(earn(bankConfig,[1,1],'discount',true).premium).toBe(300_000);
 });
 it('is booked once on line 5.l; the insurer’s part is owed, and sent on the month after',()=>{
  const s=fresh(),before=last(s).held;play(s);
  const h=last(s),r=need(child(s).ledger.periods.at(-1)),at=(code:string)=>need(c.chart.leafByCode.get(code));
  expect(h.income).toBe(sum(h.closed)*q.fee.standard+.8*(h.closed[0]*200_000+h.closed[1]*100_000));
  expect(r.activity[at('7190')]).toBe(-h.income);expect(h.remitted).toBe(before);expect(h.held).toBe(h.premium-h.commission);
  expect(c.chart.leaves[at('7190')]).toMatchObject({name:'Other noninterest income'});
  expect(bankConfig.coa.accounts.find(a=>a.code==='7190')?.y9c?.line).toBe('HI 5.l');
  expect(b.balance(child(s).ledger,'2320')).toBe(-(h.held+h.unpaid+sum(h.book.claims.map(x=>x.amount))));
  play(s);expect(last(s).remitted).toBe(h.held);
 });
 it('sells no policy in a company of a holding company without its financial election',()=>{
  const s=b.start(closes,undefined,6),h=last(s);
  expect(s.organization.fhcSince).toBeNull();expect(h.closed[0]).toBeGreaterThan(0);
  expect([h.premium,h.commission,h.held]).toEqual([0,0,0]);expect(h.income).toBe(sum(h.closed)*q.fee.standard);
 });
});

describe('mistakes (B6)',()=>{
 it('costs up to the deductible where it sold the policy and all of it where it sold none, at and over it by a cent',()=>{
  const book=(loss:number,sold:boolean)=>{const a=answer(bankConfig,5,1,[loss],sold,[],0);return [a.incurred,a.insured,a.claims];};
  expect(book(1_000_000,true)).toEqual([1_000_000,0,[{due:11,amount:1_000_000,memo:0}]]);
  expect(book(1_000_001,true)).toEqual([1_000_000,1,[{due:11,amount:1_000_000,memo:1}]]);
  expect(book(1_000_001,false)).toEqual([1_000_001,0,[{due:11,amount:1_000_001,memo:0}]]);
 });
 it('rolls: opening, booked and paid make the closing reserve; six months pass; the insurer’s part is nobody’s income or cost here',()=>{
  const x=busyBench(wrong(1)),s=x.start(undefined,300_000_000,5);let reserve=0,first=0;
  for(const h of desk(s).history){reserve+=h.incurred-h.claimsPaid;if(!first&&h.incurred)first=h.month;}
  for(let i=0;i<9;i++){
   x.play(s);const h=last(s);reserve+=h.incurred-h.claimsPaid;first||=h.incurred?h.month:0;
   expect(sum(h.book.claims.map(y=>y.amount))).toBe(reserve);
   expect(h.mistakes).toBe(sum(h.closed));expect(h.claimsPaid>0).toBe(first>0&&h.month>=first+6);
   expect(need(child(s).ledger.periods.at(-1)).activity[need(c.chart.leafByCode.get('8395'))]).toBe(h.incurred);
  }
  expect(last(s).insured).toBeGreaterThan(0);expect(last(s).claimsPaid).toBeGreaterThan(0);
  // The bank has no loss of it.
  expect(s.bank.ledger.journal.some(j=>j.source.startsWith('title.'))).toBe(false);
 });
 it('counts the average in a forecast and draws none',()=>{
  const s=fresh(),f=engine.forecast(s,{months:1});
  expect(f).toEqual(engine.forecast(s,{months:1}));
  expect(meanPart(bankConfig,true)).toBeCloseTo(1_500_000*(1-Math.exp(-2/3)),3);
  const a=answer(bankConfig,5,100,null,true,[],0);
  expect(a.incurred).toBe(Math.round(100*.004*meanPart(bankConfig,true)));expect(a.mistakes).toBeNull();
 });
});

describe('who decides (D5)',()=>{
 const row=(result:number,asked=10,reason='')=>({reason,income:Math.max(0,result),incurred:0,cost:Math.max(0,-result),opened:[asked,0],outside:0} as unknown as Close);
 const p=(mode:'manual'|'policy'|'delegated',price:'discount'|'standard'|'premium'='discount')=>({mode,review:true,price,closers:4,share:1} as const);
 it('raises the fee after a losing quarter, twice for a department head after a losing half-year, never by hand and never past the top',()=>{
  const bad=Array.from({length:6},()=>row(-1)),good=[...bad.slice(1),row(9)];
  expect((['manual','policy','delegated'] as const).map(m=>priceOf(c,p(m),bad))).toEqual(['discount','standard','premium']);
  expect(priceOf(c,p('delegated','premium'),bad)).toBe('premium');expect(priceOf(c,p('policy'),good)).toBe('discount');
  expect(priceOf(c,p('policy'),[...bad.slice(1),row(-1,1,'Hiring')])).toBe('discount');
 });
 it('hires for the files that came: their average by a policy, their busiest month by a department head, never over the player’s',()=>{
  const rows=[row(1,10),row(1,60),row(1,20)];
  expect(closersOf(c,p('manual'),1,rows)).toBe(4);expect(closersOf(c,p('policy'),1,rows)).toBe(2);expect(closersOf(c,p('delegated'),1,rows)).toBe(3);
  expect(closersOf(c,p('delegated'),1,[row(1,500),row(1,1),row(1,1)])).toBe(4);
 });
 it('tells what moved and why, and signs nothing by itself',()=>{
  const s=fresh(),told:string[]=[];sign(s,b.policy(s,{mode:'policy',price:'discount'}));
  for(let i=0;i<9;i++){play(s);told.push(...s.changes.filter(x=>x.control==='business.titleCompany.1'&&x.mode==='policy').map(x=>String(x.to)));}
  expect(told.some(x=>x.includes('as many as recent files call for'))).toBe(true);
  expect(last(s).seats).toBe(1);expect(desk(s).history.some(h=>h.severed===2&&h.payroll===Math.round(q.salary*1.32/12)*(1+2*3))).toBe(true);
  expect(desk(s).licenses).toEqual([]);expect(line(s).status).toBe('effective');expect(child(s).history.slice(-9).every(h=>!h.order)).toBe(true);
 });
 it('refuses more closers than were signed, a late order and a second one, and changes nothing by looking',()=>{
  const s=fresh();
  expect(b.allowed(s,b.policy(s,{closers:4}))).toBe(false);
  expect(b.allowed(s,{titleCompany:{...b.policy(s,{}).titleCompany,month:s.meta.monthIndex-1}})).toBe(false);
  const before=engine.hash(s),look=engine.previewTitleCompany(s,b.policy(s,{share:0}).titleCompany,{months:3});
  expect(look.result.ok).toBe(true);expect(engine.hash(s)).toBe(before);
  sign(s,b.policy(s,{closers:2}));expect(b.allowed(s,b.policy(s,{closers:1}))).toBe(false);
 });
});

it('signs an insurer for the one kind of company and none for the other, brings no clients, and keeps its own word (A1, D3)',()=>{
 const s=engine.load(engine.save(b.opening())),may=(t:object)=>b.allowed(s,b.launch(s,t as BusinessTerms));
 const {insurer,...alone}=need(sells.titleCompany);
 expect(insurer).toBeTruthy();expect(titleCompanyMandate.safeParse(alone).success).toBe(true);
 expect(may(sells)).toBe(true);expect(may(closes)).toBe(true);
 expect(may({...sells,titleCompany:alone})).toBe(false);expect(may({...closes,titleCompany:sells.titleCompany})).toBe(false);
 expect(may({...sells,route:{mode:'liftout',producers:2,rampMonths:1,signingCents:1,guaranteesCents:1,portableClients:5,disputeRisk:0,attrition:0}})).toBe(false);
});
it('opens and shuts by whole cents: profit, cash and equity of the group tie every month (C2, C4)',()=>{
 const s=fresh();play(s,3);
 const to=s.meta.monthIndex-1;
 for(const method of ['revenue','rwa'] as const){
  const found=need(engine.profitability(s,{method,span:'quarter',to}).health.find(v=>v.name==='title')),rows=desk(s).history.slice(-3);
  // 2026-12-25, Stage 34 (C5): its line carries a share of the bank’s common costs, and without that is what the company’s own books made.
  expect(found.allocated).toBeGreaterThan(0);
  expect(found.pretax+found.allocated+found.overhead).toBe(sum(rows.map(h=>h.income-h.incurred-h.cost)));
 }
 const v=need(engine.businesses(s).cases.at(-1)?.titleCompany);
 expect(v.guidance).toContain('Borrowers may always choose another company');expect(v.study?.breakEven).toBe(8);
});
