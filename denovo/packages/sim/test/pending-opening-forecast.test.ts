import {bankConfig,type BusinessTerms} from '@denovo/config';
import {describe,expect,it} from 'vitest';
import {terms as municipal} from '../bin/capital-markets';
import {lineOf} from '../bin/company-lines';
import {today} from '../bin/data-services';
import {agency,stormAssets,writing} from '../bin/insurer-market';
import {need,titleBench} from '../bin/title-company';
import {ticketOf} from '../src/businesses/insurer-book';
import {exposure} from '../src/businesses/powers';
import type {GameState} from '../src/index';

/**
 * A group with an insurer at work and no service desk yet signs for the opening of a line (Stage 34, F1): until the month is played the
 * projection makes the counties' pools for it, and they are as large as the insurer knows them by then, not as they were at the start.
 */
const b=titleBench(bankConfig,true,stormAssets(.02,.01)),{engine}=b;
const LINES:Record<string,{terms:BusinessTerms;capital:number}>={agency:{terms:agency,capital:100_000_000},muniDealer:{terms:municipal,capital:0},cdcCompany:lineOf('cdcCompany')};
const INSURER=1,ids=Object.fromEntries(Object.keys(LINES).map((x,i)=>[x,i+2]));
const caseOf=(s:GameState,id:number)=>need(s.businesses.cases.find(x=>x.id===id)),book=(s:GameState)=>need(need(s.entityBooks?.insurers?.[0]).book);
/** Signs as soon as the board lets it. */
const fund=(s:GameState,action:'capitalize'|'commit',amount:number,id:number)=>{for(let k=0;!b.allowed(structuredClone(s),b.fund(s,action,amount,id));k++){if(k>12)throw Error('Never allowed');b.play(s);}b.sign(s,b.fund(s,action,amount,id));b.play(s);};
/** The insurer has written for some months, and each of the three is approved and has its capital: none is open. */
const ready=(()=>{
 const s=b.opening(true,'GROUP-1171');
 for(const t of [lineOf('insurer').terms,...Object.values(LINES).map(x=>x.terms)])b.sign(s,b.launch(s,today(s,t)));
 for(let k=0;s.businesses.cases.some(x=>x.status!=='effective');k++){if(k>30)throw Error('Never effective');for(const x of s.businesses.cases)if(x.status==='expired')b.sign(s,b.act(s,'renew',x.id));b.play(s);}
 fund(s,'capitalize',lineOf('insurer').capital,INSURER);
 fund(s,'commit',exposure(caseOf(s,INSURER).terms.route),INSURER);
 b.sign(s,{insurer:{id:INSURER,month:s.meta.monthIndex,policy:{...need(s.entityBooks?.insurers?.[0]).policy,writing}}});
 for(const [name,x] of Object.entries(LINES))if(x.capital)fund(s,'capitalize',x.capital,need(ids[name]));
 b.play(s,6);b.calm(s);return engine.save(s);
})();
describe('the projection of a month in which a line is to open beside an insurer',()=>{
 it.each(Object.keys(LINES))('%s',name=>{
  const s=engine.load(ready),id=need(ids[name]);
  expect(s.entityBooks?.services).toBeUndefined();
  engine.loadForecast(engine.forecastPacket(s));
  b.sign(s,b.fund(s,'commit',exposure(caseOf(s,id).terms.route),id));
  const never=engine.load(engine.save(s)),copy=engine.loadForecast(engine.forecastPacket(s));
  // The insurance pools are the insurer's own, and no longer the size they had at the start.
  const {counties,pool}=book(copy),pools=need(copy.entityBooks?.services).markets.filter(p=>p.pool==='insurance');
  expect(pools.length).toBeGreaterThan(0);
  for(const p of pools)expect(p.tam*ticketOf(bankConfig)).toBe(pool[counties.indexOf(p.county)]);
  const start=pools.map(p=>Number(engine.markets?.assets.loanTam.table.columns['insurance']?.[p.county])*100);
  expect(pools.some((p,k)=>Math.abs(p.tam*ticketOf(bankConfig)/Number(start[k])-1)>1e-4)).toBe(true);
  expect(engine.forecast(copy,{months:3}).months).toHaveLength(3);
  expect(JSON.stringify(engine.forecast(copy,{months:3}))).toBe(JSON.stringify(engine.forecast(s,{months:3})));
  // Asking changed nothing: the month plays as it would have, and loads.
  for(const x of [s,never])b.play(x);
  expect(engine.hash(s)).toBe(engine.hash(never));expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
  engine.loadForecast(engine.forecastPacket(s));
 });
});
