import {expect,it,vi} from 'vitest';
import {marketBench,need} from '../bin/insurer-market';
import {desk,last} from '../bin/insurer';
import {ask,take,terms as banker} from '../bin/investment-bank';
import {exposure} from '../src/businesses/powers';
import type {Pair} from '../src/businesses/insurer-book';

let storms:Record<number,Pair[]>={};
vi.mock('../src/businesses/insurer-catastrophe',()=>({stormsOf:(_p:unknown,_s:unknown,_d:unknown,month:number,draws:unknown)=>draws?storms[month]??[]:[]}));

it('an insurer its state winds up in the very month the group’s investment bank is tried on its books: both close, and every statement ties (D2, D3)',()=>{
 const b=marketBench(),{engine,sign}=b,s=b.writer(undefined,0);
 const play=(n=1)=>{for(let i=0;i<n;i++){s.compliance.strength.fill(.95);s.supervision.ratings.fill(1);s.supervision.nextExam=400;s.supervision.reportDue=-1;s.cra.ratings[0]=1;b.play(s);}};
 sign(s,b.launch(s,banker));play();b.clear(s);
 for(let i=0;i<3;i++){sign(s,b.fund(s,'capitalize',400_000_000,2));play();}
 sign(s,b.fund(s,'commit',exposure(banker.route),2));play(5);
 const sold=()=>{b.send(s,{takes:ask(s,{ask:'corporate',par:200_000_000}).map(take)});};
 storms={[s.meta.monthIndex]:[[4_000_000_000,4_000_000_000]]};
 // The issue is bought in the storm's month and again in the month the insurer is handed over, each after the group's capital is tried.
 for(let i=0;i<4&&desk(s).completed===undefined;i++){s.compliance.strength.fill(.95);s.cra.ratings[0]=1;sold();engine.load(engine.save(s));}
 expect(last(s).estate).toBeLessThan(0);expect(desk(s).completed).toBe(s.meta.monthIndex-1);
 const bank=need(s.entityBooks?.underwriters?.[0]?.history.at(-1));
 expect(bank.month).toBe(s.meta.monthIndex-1);expect(bank.deals.length).toBe(1);
 for(const scope of ['consolidated','bank','company','parent'] as const)engine.statements(s,{scope});
 expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
