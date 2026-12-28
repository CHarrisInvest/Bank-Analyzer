import {describe,expect,it} from 'vitest';
import {groupConfig} from '@denovo/config';
import type {GameState} from '../src/index';
import {priceLevel} from '../src/game/compliance';
import {discharged} from '../src/businesses/companies';
import {exposure} from '../src/businesses/powers';
import {fundingProposal} from '../src/businesses/settle';
import {deliberate} from '../src/governance/consent';
import {companyBench,LINES,lineOf,need} from '../bin/company-lines';

/** The way out of every company of the group (Stage 34, U4; 9.28.28 for all of them): what is left goes home to the last cent, and the ceiling says why where it waits. Money is in cents. */
const b=companyBench(),{engine}=b,start=engine.save(b.opening());
const again=(s:GameState)=>{const t=engine.load(engine.save(s));expect(engine.hash(t)).toBe(engine.hash(s));return t;};
const equity=(s:GameState)=>Number(engine.statements(s,{scope:'consolidated'}).balance.totalEquity);
/** All it has but the tax it still owes goes home in one order, a cent more is refused, and its owner is richer by just that. */
function goesHome(s:GameState,id:number){
 const x=b.child(s,id),left=b.cash(s,id)-x.tax.payable,v=b.entity(s,id);
 expect(left).toBeGreaterThan(0);expect(v).toMatchObject({distributionCeiling:left,distributionBar:'',waiting:0});
 expect(b.allowed(s,b.batch(s,[id,'distribute',left+1]))).toBe(false);
 for(const action of ['advance','capitalize','commit'] as const)expect(b.allowed(s,b.batch(s,[id,action,100000])),action).toBe(false);
 const never=again(s),owner=(t:GameState)=>b.balance(x.owner===1?t.bank.ledger:need(t.organization.parent).ledger,b.c.roles.cash);
 b.sign(s,b.batch(s,[id,'distribute',left]));again(s);b.play(s);b.play(never);
 expect(b.settled(s,id)).toMatchObject({action:'distribute',amount:left});
 expect(b.cash(s,id)).toBe(b.child(s,id).tax.payable);
 // The parent has it to the cent. The bank puts its own to work the same month: there the group's worth says that nothing was lost, and some interest was earned.
 if(x.owner===2)expect([owner(s)-owner(never),equity(s)]).toEqual([left,equity(never)]);
 else expect(equity(s)-equity(never)).toBeLessThan(left*.01);
 expect(equity(s)).toBeGreaterThanOrEqual(equity(never));
 again(s);
}
describe.each(LINES.map(x=>x.id))('%s',id=>{
 it('sends home all it was formed with where it was never set up',()=>{
  const s=engine.load(start),at=need(b.authorize(s,lineOf(id))[0]);
  b.form(s,at);const formed=b.cash(s,at);
  b.sign(s,b.act(s,'runoff',at));
  // Not in the month it is told to close: an order waits for that to be played.
  expect(b.allowed(s,b.batch(s,[at,'distribute',1]))).toBe(false);
  b.play(s);expect(b.cash(s,at)).toBe(formed);goesHome(s,at);
 });
 it('closes from the month after it was set up, before anybody works there, and pays its people off once at most',()=>{
  const s=engine.load(start),at=need(b.authorize(s,lineOf(id))[0]);
  b.form(s,at);b.open(s,at);b.sign(s,b.act(s,'runoff',at));b.play(s);
  for(let k=0;!discharged(s,b.caseOf(s,at),s.meta.monthIndex);k++){
   if(k>40)throw Error('Never wound down');
   expect(b.entity(s,at)).toMatchObject({distributionCeiling:0,distributionBar:expect.stringContaining('winding down') as string});
   expect(b.allowed(s,b.batch(s,[at,'distribute',1]))).toBe(false);b.play(s);
  }
  goesHome(s,at);
 });
});
it('closes a swap or syndication desk with nobody hired yet without a fee: no severance, no notice, no systems after it',()=>{
 for(const id of ['swapOffice','securitizationOffice']){
  const s=engine.load(start),at=need(b.authorize(s,lineOf(id))[0]);
  b.form(s,at);b.open(s,at);b.sign(s,b.act(s,'runoff',at));b.play(s);
  const h=b.deskAt(s,at)?.history.at(-1) as unknown as {seats:number;payroll?:number;cost:number};
  expect(h.seats).toBe(0);
  // The securitization office pays its fixed costs for the month it closes in, and nobody's notice.
  expect(h.cost).toBe(id==='swapOffice'?0:b.c.config.securitization.fixed);
  b.play(s);expect((b.deskAt(s,at)?.history.at(-1) as unknown as {cost:number}).cost).toBe(id==='swapOffice'?0:0);
 }
});
// 27 December 2026 (row 31, on the owner's word): it waited for these too until then (9.34.80). Money that comes in cannot hurt its owner; only the board's own no still stops it.
describe('what is left goes home past what holds its owner back, and waits for the board alone',()=>{
 const over=(id:string)=>{const s=engine.load(start),at=need(b.authorize(s,lineOf(id))[0]);b.form(s,at);b.open(s,at);b.wind(s,at);return {bytes:engine.save(s),at};};
 const wound=over('settlement'),{at}=wound,fresh=()=>engine.load(wound.bytes),left=b.cash(fresh(),at)-b.child(fresh(),at).tax.payable;
 const short=(s:GameState)=>{s.bank.capital={...need(s.bank.capital),wellCapitalized:false};};
 const parentIs=(s:GameState,review:object)=>{const parent=need(s.organization.parent);parent.review={...need(parent.review),...review};};
 const overdue=(s:GameState)=>{parentIs(s,{restricted:true,input:{...need(s.organization.parent?.review).input,overdue:true}});};
 const HELD:Record<string,(s:GameState)=>void>={
  'the bank short of capital':short,'the parent restricted':s=>{parentIs(s,{restricted:true});},'the parent in default':overdue,
  'the group short of capital':s=>{parentIs(s,{plan:{...need(s.organization.parent?.review).plan,deficient:true}});},
  'all of them at once':s=>{short(s);overdue(s);parentIs(s,{liquidityShort:true,request:true,plan:{...need(s.organization.parent?.review).plan,deficient:true}});},
 };
 it.each(Object.keys(HELD))('with %s, to the cent in both books, and nothing else moves for it',why=>{
  const s=fresh();need(HELD[why])(s);
  const never=structuredClone(s),parent=(x:GameState)=>b.balance(need(x.organization.parent).ledger,b.c.roles.cash),debts=(x:GameState)=>[...need(x.organization.parent).ledger.balances].map((v,i)=>i===need(b.c.chart.leafByCode.get(b.c.roles.cash))||i===need(b.c.chart.leafByCode.get(b.c.config.authority.books.investment))?0:v);
  expect(b.entity(s,at)).toMatchObject({distributionCeiling:left,waiting:0,distributionBar:'',asked:{what:'send',busy:false}});
  expect(engine.groupMoney(s).companies.find(x=>x.id===at)).toMatchObject({waiting:0,waits:null,orders:{distribute:{most:left,why:null}}});
  expect(b.allowed(s,b.batch(s,[at,'distribute',left+1]))).toBe(false);
  b.sign(s,b.batch(s,[at,'distribute',left]));
  b.play(s);b.play(never);
  expect(b.settled(s,at)).toMatchObject({action:'distribute',amount:left});
  expect(b.cash(s,at)).toBe(b.child(s,at).tax.payable);
  // The parent has all of it at the month's end: it sent nothing further, up, down or out, and owes nothing less or more.
  expect([parent(s)-parent(never),equity(s)]).toEqual([left,equity(never)]);
  expect(debts(s)).toEqual(debts(never));
  expect(s.bank.ledger.balances).toEqual(never.bank.ledger.balances);
 });
 it('with the parent worth less than nothing: what it asks is the board’s confidence alone',()=>{
  const s=fresh(),{balances}=need(s.organization.parent).ledger;
  // Read on made books, and not played.
  const owed=need(b.c.chart.leafByCode.get(b.c.roles.accruedExpenses));balances[owed]=Number(balances[owed])-10*Math.abs(equity(s));
  expect(b.entity(s,at)).toMatchObject({distributionCeiling:left,distributionBar:''});
  s.governance.sentiment=0;expect(b.entity(s,at)).toMatchObject({distributionCeiling:0,waiting:left});
 });
 it('to the bank, where the bank owns it and is short of capital itself',()=>{
  const own=over('swapOffice'),s=engine.load(own.bytes),sum=b.cash(s,own.at)-b.child(s,own.at).tax.payable;
  expect(b.child(s,own.at).owner).toBe(1);short(s);
  const never=structuredClone(s);
  expect(b.entity(s,own.at)).toMatchObject({distributionCeiling:sum,distributionBar:''});
  b.sign(s,b.batch(s,[own.at,'distribute',sum]));b.play(s);b.play(never);
  expect(b.settled(s,own.at)).toMatchObject({action:'distribute',amount:sum});
  expect(b.cash(s,own.at)).toBe(b.child(s,own.at).tax.payable);
  expect(equity(s)).toBeGreaterThanOrEqual(equity(never));expect(equity(s)-equity(never)).toBeLessThan(sum*.01);
 });
 it('and nothing goes home, as before, from a company at work or one still winding down, nor with an order that is none of this',()=>{
  const s=engine.load(start),[one=0,two=0]=b.authorize(s,lineOf('settlement'),lineOf('agency'));
  for(const id of [one,two]){b.form(s,id);b.open(s,id);}
  b.sign(s,b.act(s,'runoff',one));b.play(s);
  for(const k of ['the bank short of capital','the parent in default'])for(const id of [one,two]){
   const x=structuredClone(s);need(HELD[k])(x);
   expect(b.entity(x,id).distributionCeiling,k).toBe(0);expect(b.allowed(x,b.batch(x,[id,'distribute',1])),k).toBe(false);
   expect(b.allowed(x,b.batch(x,[id,'capitalize',100000]))).toBe(false);
  }
  // Nor from one at work that has earned what it would send: the board itself does not look past it, as it does for what is left.
  const c=b.c,x2=engine.load(start),mine=need(b.authorize(x2,lineOf('settlement'))[0]);b.form(x2,mine);b.open(x2,mine);
  const l=b.child(x2,mine).ledger.balances,paid=need(c.chart.leafByCode.get(c.roles.surplus)),earned=c.chart.retainedEarnings,moved=-Number(l[paid])-100000;
  l[paid]=Number(l[paid])+moved;l[earned]=Number(l[earned])-moved;
  const says=(t:GameState)=>engine.submitDecisions({...t},b.batch(t,[mine,'distribute',1])).issues.map(i=>i.reason);
  expect(says(x2)).toEqual([]);
  for(const [k,why] of [['the bank short of capital','Restore capital, cash or board confidence before expanding'],['the parent in default','Parent restricted']] as const){const t=structuredClone(x2);need(HELD[k])(t);expect(says(t),k).toEqual([why]);}
  // Money for an insurer's policyholders is let past a bank short of capital, and past no restriction on its owner; money that comes home past both.
  const votes=(k:string,relief:boolean|'home')=>{const t=structuredClone(x2);need(HELD[k])(t);return deliberate(c,t,fundingProposal(c,b.caseOf(t,mine),{id:mine,month:t.meta.monthIndex,action:'capitalize',amount:100000}),true,relief).accepted;};
  expect([false,true,'home' as const].map(r=>votes('the bank short of capital',r))).toEqual([false,true,true]);
  expect([false,true,'home' as const].map(r=>votes('the parent restricted',r))).toEqual([false,false,true]);
  // Signed as one with money that may not move, neither does.
  const x=fresh(),[more=0]=b.authorize(x,lineOf('agency'));const both=()=>b.allowed(x,b.batch(x,[at,'distribute',left],[more,'capitalize',lineOf('agency').capital]));
  expect(both()).toBe(true);
  need(HELD['the group short of capital'])(x);expect(both()).toBe(false);
  expect(b.allowed(x,b.batch(x,[at,'distribute',left]))).toBe(true);
 });
 it('while the board has no confidence',()=>{
  const s=fresh();s.governance.sentiment=0;
  expect(b.entity(s,at)).toMatchObject({distributionCeiling:0,waiting:left,distributionBar:expect.stringContaining('board does not consent') as string});
  expect(b.allowed(s,b.batch(s,[at,'distribute',left]))).toBe(false);
  // Under its bar of confidence it lets no sum go, and is not said to find this one too large (item 147).
  s.governance.sentiment=engine.catalog.config.governance.concern-1;expect(b.entity(s,at).distributionBar).toBe('The board does not consent: Board confidence allows no payment.');
 });
});
describe('a company nobody rescues',()=>{
 it('says what it lacks, what the board lets its owner bring at once, and that only the player closes it',()=>{
  const x=lineOf('settlement'),s=engine.load(start),at=need(b.authorize(s,x)[0]);
  b.form(s,at,exposure(x.terms.route)+3_000_000);b.open(s,at);
  while(b.caseOf(s,at).status!=='suspended')b.play(s);
  const v=need(b.entity(s,at).support),lacks=v.lacks;
  expect(lacks).toBe((b.deskAt(s,at)?.history.at(-1))?.unpaid);expect(v.note).toContain('Nobody closes it for you');
  // By hand: a tenth of the parent's worth at most, less where the board's confidence is low (20 points of it go with a tenth at risk, and 45 must be left).
  // Its worth is what is left once its own bills of the month are paid.
  const {professional,administration,compliance,support}=groupConfig.operations,bills=[professional,administration,compliance,support].reduce((n,x)=>n+Math.round(100*(x*priceLevel(b.c,s.meta.monthIndex)/12)),0);
  const worth=Number(engine.statements(s,{scope:'parent'}).balance.totalEquity)-bills,most=Math.floor(worth*Math.min(.1,.1*(s.governance.sentiment-45)/20));
  expect(v.board).toBe(most);expect(v.cash).toBeGreaterThan(most);
  // One settles whole; ten thousand dollars more is refused as it is signed.
  expect(b.allowed(s,b.batch(s,[at,'capitalize',most+1_000_000]))).toBe(false);const t=again(s);b.sign(t,b.batch(t,[at,'capitalize',most]));b.play(t);expect(b.settled(t,at)).toMatchObject({amount:most});
  // Where the board lets nothing in, that is what it says, and not that the company is too large.
  const low=again(s);low.governance.sentiment=0;expect(need(b.entity(low,at).support)).toMatchObject({board:0,note:expect.stringContaining('The board lets nothing go in now') as string});
  // Left alone it owes more each month.
  b.play(s,3);expect(need(b.entity(s,at).support).lacks).toBeGreaterThan(lacks);
  // Told to close, its bills are paid in one order and what is left of that goes home.
  b.sign(s,b.act(s,'runoff',at));b.play(s);
  for(let k=0;!discharged(s,b.caseOf(s,at),s.meta.monthIndex);k++){
   if(k>20)throw Error('Never wound down');
   const due=need(b.entity(s,at).support).lacks;
   if(due&&b.allowed(s,b.batch(s,[at,'capitalize',due])))b.sign(s,b.batch(s,[at,'capitalize',due]));
   b.play(s);
  }
  expect(b.cash(s,at)).toBeGreaterThanOrEqual(0);again(s);
 });
});
