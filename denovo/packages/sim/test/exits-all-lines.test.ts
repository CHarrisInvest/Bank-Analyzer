import {describe,expect,it} from 'vitest';
import {groupConfig} from '@denovo/config';
import type {GameState} from '../src/index';
import {priceLevel} from '../src/game/compliance';
import {discharged} from '../src/businesses/companies';
import {exposure} from '../src/businesses/powers';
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
describe('what is left waits, and the view says why',()=>{
 const wound=(()=>{const s=engine.load(start),at=need(b.authorize(s,lineOf('settlement'))[0]);b.form(s,at);b.open(s,at);b.wind(s,at);return {bytes:engine.save(s),at};})(),{at}=wound;
 const fresh=()=>engine.load(wound.bytes),left=b.cash(fresh(),at)-b.child(fresh(),at).tax.payable;
 it('while the bank is short of capital, and goes home once it is back',()=>{
  const s=fresh(),capital=need(s.bank.capital);s.bank.capital={...capital,wellCapitalized:false};
  expect(b.entity(s,at)).toMatchObject({distributionCeiling:0,waiting:left,distributionBar:expect.stringContaining('under well capitalized') as string});
  expect(b.allowed(s,b.batch(s,[at,'distribute',left]))).toBe(false);
  s.bank.capital=capital;goesHome(s,at);
 });
 it('while the parent is in default or restricted, by name',()=>{
  const s=fresh(),parent=need(s.organization.parent),review=need(parent.review);
  parent.review={...review,restricted:true,input:{...review.input,overdue:true}};
  expect(b.entity(s,at)).toMatchObject({distributionCeiling:0,waiting:left,distributionBar:expect.stringContaining('bills or debts past their date') as string});
  expect(b.allowed(s,b.batch(s,[at,'distribute',left]))).toBe(false);
  parent.review={...review,restricted:true};expect(b.entity(s,at).distributionBar).toContain('Federal Reserve restricts');
  parent.review=review;goesHome(s,at);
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
