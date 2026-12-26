import {describe,expect,it} from 'vitest';
import type {GameState} from '../src/index';
import {arranger,openDesk,route} from '../bin/securitization';
import {engine,play,setup,sign} from '../bin/servicing';

/** A trust mandate and its dates (Stage 34, U4; item 37, first part). */
const need=<T>(x:T|undefined|null):T=>{if(x===undefined||x===null)throw Error('Missing trust evidence');return x;};
const again=(s:GameState)=>{const t=engine.load(engine.save(s));expect(engine.hash(t)).toBe(engine.hash(s));return t;};
/** Filed in month 1; the board's word of then is spent in month 9, before the office may open in month 9 or 10. */
function filed(expires:number){const s=engine.newGame(setup);play(s);sign(s,{business:{month:1,id:1,action:'launch',terms:{line:'securitization',arranger:{...arranger,expires},route}}});play(s,8);return s;}

describe('a mandate that runs out before a spent consent is renewed',()=>{
 it('is told refused in the month it was renewed for, and the game goes on',()=>{
  const s=filed(11);
  for(let k=0;need(s.businesses.cases[0]).status!=='expired';k++){if(k>3)throw Error('Never expired');play(s);again(s);}
  while(s.meta.monthIndex<11){play(s);again(s);}
  expect(need(s.businesses.cases[0])).toMatchObject({status:'expired',effective:null});
  sign(s,{business:{month:11,id:1,action:'renew'}});again(s);
  play(s);expect(need(s.businesses.cases[0])).toMatchObject({status:'refused',consent:11});again(s);
  play(s,3);again(s);
 });
 it('opens where its date is still ahead, and a save that says it ran out before it opened is refused',()=>{
  const s=filed(12);while(s.meta.monthIndex<11)play(s);
  sign(s,{business:{month:11,id:1,action:'renew'}});play(s);
  expect(need(s.businesses.cases[0])).toMatchObject({status:'effective',effective:11});const x=again(s);
  need(x.businesses.cases[0]).terms.arranger={...arranger,expires:11};
  for(const m of x.governance.minutes)m.proposal.terms=m.proposal.terms.replace('"expires":12','"expires":11');
  expect(()=>engine.load(engine.save(x))).toThrow();
 });
});
describe('a renewal of the office’s mandate in a save',()=>{
 it('is by the trustee it names, to a later date, whether it waits or was played',()=>{
  const s=openDesk(),month=s.meta.monthIndex,renew={trustee:'trustee',expires:240,accepted:true} as const;
  expect(engine.submitDecisions(structuredClone(s),{securitization:{id:1,month,renew:{...renew,expires:arranger.expires}}}).ok).toBe(false);
  sign(s,{securitization:{id:1,month,renew}});again(s);
  const spoil=(x:GameState,f:(o:{trustee:string;expires:number})=>void,played:boolean)=>{
   const t=structuredClone(x),d=need(t.entityBooks?.trusts?.[0]),o=need(played?need(d.history.at(-1)).order:d.pending);f(need(o.renew));
   if(played){d.expires=need(o.renew).expires;need(d.history.at(-1)).expires=d.expires;}
   expect(()=>engine.load(engine.save(t))).toThrow();
  };
  const other=(o:{trustee:string})=>{o.trustee='another';},sooner=(o:{expires:number})=>{o.expires=arranger.expires-1;};
  for(const f of [other,sooner])spoil(s,f,false);
  play(s);expect(need(s.entityBooks?.trusts?.[0]).expires).toBe(240);again(s);
  for(const f of [other,sooner])spoil(s,f,true);
 });
});
