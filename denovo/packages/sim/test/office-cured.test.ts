import {describe,expect,it} from 'vitest';
import type {GameState} from '../src/index';
import {exposure} from '../src/businesses/powers';
import {companyBench,LINES,lineOf,need} from '../bin/company-lines';

/** A company that was stopped for want of cash, is brought money and starts again; and a restart asks for no opening paid long ago (Stage 34, U4; items 69 and 86). Money is in cents. */
const b=companyBench(),{engine}=b,start=engine.save(b.opening());
const again=(s:GameState)=>{const t=engine.load(engine.save(s));expect(engine.hash(t)).toBe(engine.hash(s));return t;};
const short=(id:string)=>{
 const x=lineOf(id),s=engine.load(start),at=need(b.authorize(s,x)[0]);
 b.form(s,at,exposure(x.terms.route)+3_000_000);b.open(s,at);
 for(let k=0;b.caseOf(s,at).status!=='suspended';k++){if(k>30)throw Error('Never stopped');b.play(s);again(s);}
 return {s,at,unpaid:Number((b.deskAt(s,at)?.history.at(-1))?.unpaid)};
};
describe('a bill unpaid',()=>{
 it.each(['securitizationOffice','swapOffice','muniDealerCompany','settlement','cdcCompany'])('is cured by its owner’s money, whatever sum, and a restart then lasts: %s',id=>{
  const {s,at,unpaid}=short(id);expect(unpaid).toBeGreaterThan(0);
  // Not before it is cured, and never by a loan or out of its own till.
  expect(b.allowed(s,b.act(s,'restart',at))).toBe(false);for(const action of ['advance','distribute','commit'] as const)expect(b.allowed(s,b.batch(s,[at,action,1]))).toBe(false);
  // A cent helps nobody and is taken all the same: how much is enough is the owner's to judge.
  expect(b.allowed(s,b.batch(s,[at,'capitalize',1]))).toBe(true);
  b.sign(s,b.batch(s,[at,'capitalize',60_000_000]));again(s);b.play(s);expect(b.settled(s,at)).toMatchObject({action:'capitalize',amount:60_000_000});
  for(let k=0;!b.allowed(s,b.act(s,'restart',at));k++){if(k>2)throw Error('Never cured');b.play(s);}
  b.sign(s,b.act(s,'restart',at));again(s);b.play(s,2);again(s);
  expect(b.caseOf(s,at).status).toBe('effective');expect((b.deskAt(s,at)?.history.at(-1))?.unpaid).toBe(0);
 });
});
describe('a restart',()=>{
 it.each(LINES.map(x=>x.id))('puts nothing at risk that was paid at the opening: %s',id=>{
  const x=lineOf(id),s=engine.load(start),at=need(b.authorize(s,x)[0]);b.form(s,at);
  const stop=(t:GameState)=>{b.caseOf(t,at).status='suspended';return t;},minute=(t:GameState)=>{const r=engine.submitDecisions(t,b.act(t,'restart',at));return {ok:r.ok,m:need(t.governance.minutes.at(-1))};};
  // Before it is set up its opening is still to be paid, and the board weighs it.
  const {s:before,cost}=(()=>{const t=stop(engine.load(engine.save(s)));return {s:minute(t),cost:exposure(x.terms.route)};})();
  expect(before.m.proposal.cost).toBe(cost);expect(before.m.quality<before.m.sentiment).toBe(cost>0);
  b.open(s,at);const after=minute(stop(s));
  expect(after.ok).toBe(true);expect(after.m.quality).toBe(after.m.sentiment);
 });
 it('goes through for an owner whose opening was more than the board would let it risk today, or than it has',()=>{
  const x=lineOf('insurer'),s=engine.load(start),at=need(b.authorize(s,x)[0]);b.form(s,at);b.open(s,at);
  b.caseOf(s,at).status='suspended';
  // The board weighs a tenth of its worth, and the cash it has: both under what the opening cost.
  const review=need(need(s.organization.parent).review),parent=need(s.organization.parent),cash=need(b.c.chart.leafByCode.get(b.c.roles.cash)),capital=need(b.c.chart.leafByCode.get(b.c.roles.surplus));
  const gone=Number(parent.ledger.balances[cash])-1000;expect(exposure(x.terms.route)).toBeGreaterThan(1000);
  parent.ledger.balances[cash]=1000;parent.ledger.balances[capital]=Number(parent.ledger.balances[capital])+gone;expect(review.restricted).toBe(false);
  expect(b.allowed(s,b.act(s,'restart',at))).toBe(true);
  // One that was never set up is asked for it.
  need(s.entityBooks?.children[0]).committed=null;expect(b.allowed(s,b.act(s,'restart',at))).toBe(false);
 });
});
