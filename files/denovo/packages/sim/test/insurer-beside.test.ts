import {expect,it,vi} from 'vitest';
import {marketBench,need} from '../bin/insurer-market';
import {desk,last} from '../bin/insurer';
import {ask,take,terms as banker} from '../bin/investment-bank';
import {exposure} from '../src/businesses/powers';
import type {Pair} from '../src/businesses/insurer-book';
import type * as Payout from '../src/corporate/payout';
import type {GameState} from '../src/index';

let storms:Record<number,Pair[]>={};
vi.mock('../src/businesses/insurer-catastrophe',()=>({stormsOf:(_p:unknown,_s:unknown,_d:unknown,month:number,draws:unknown)=>draws?storms[month]??[]:[]}));
// What each trial of the group's books was shown of the insurer: its last row.
const tried:(readonly [number,number|undefined,boolean])[]=[];
vi.mock('../src/corporate/payout',async load=>{const real=await load<typeof Payout>();return {...real,trial:(...x:Parameters<typeof real.trial>)=>{const h=(x[1] as GameState).entityBooks?.insurers?.[0]?.history.at(-1);if(h)tried.push([h.month,h.estate,!!h.work]);return real.trial(...x);}};});

it('an insurer its state winds up in the very month the group’s investment bank is tried on its books: both close, and every statement ties (D2, D3)',()=>{
 const b=marketBench(),{engine,sign}=b,s=b.writer(undefined,0);
 const play=(n=1)=>{for(let i=0;i<n;i++){s.compliance.strength.fill(.95);s.supervision.ratings.fill(1);s.supervision.nextExam=400;s.supervision.reportDue=-1;s.cra.ratings[0]=1;b.play(s);}};
 sign(s,b.launch(s,banker));play();b.clear(s);
 for(let i=0;i<4;i++){sign(s,b.fund(s,'capitalize',700_000_000,2));play();}
 sign(s,b.fund(s,'commit',exposure(banker.route),2));play(5);
 const sold=()=>{b.send(s,{takes:ask(s,{ask:'corporate'}).map(take)});};
 storms={[s.meta.monthIndex]:[[4_000_000_000,4_000_000_000]]};
 // The issue is bought in the storm's month and again in the month the insurer is handed over, each after the group's capital is tried.
 for(let i=0;i<4&&desk(s).completed===undefined;i++){s.compliance.strength.fill(.95);s.cra.ratings[0]=1;sold();engine.load(engine.save(s));}
 expect(last(s).estate).toBeLessThan(0);expect(desk(s).completed).toBe(s.meta.monthIndex-1);
 // In the month of the hand-over the group is tried with it made, before the insurer's own row is written.
 const seen=tried.filter(x=>x[0]===desk(s).completed);
 expect(seen.length).toBeGreaterThan(0);for(const x of seen)expect(x).toEqual([desk(s).completed,last(s).estate,false]);
 const bank=need(s.entityBooks?.underwriters?.[0]?.history.at(-1));
 expect(bank.month).toBe(s.meta.monthIndex-1);expect(bank.deals.length).toBe(1);
 for(const scope of ['consolidated','bank','company','parent'] as const)engine.statements(s,{scope});
 expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
