import {it,vi} from 'vitest';import {writeFileSync} from 'node:fs';
import {marketBench,desk,last,work} from '../bin/insurer-market';
let storms:any={};vi.mock('../src/businesses/insurer-catastrophe',()=>({stormsOf:(_p:unknown,_s:unknown,_d:unknown,month:number,draws:unknown)=>draws?storms[month]??[]:[]}));
it('x',()=>{const b=marketBench(),out:any[]=[];const s:any=b.writer();const calm=()=>{s.compliance.strength.fill(.95);s.supervision.ratings.fill(1);s.supervision.nextExam=400;s.cra.ratings[0]=1;};const play=(n=1)=>{for(let i=0;i<n;i++){calm();b.play(s);}};play(9);
 b.withAgency(s);play();b.sign(s,b.appoint(s,1));play(8);storms={[s.meta.monthIndex]:[[4e9,4e9]]};for(let i=0;i<3;i++){play();const h=last(s),w=h.work;out.push([s.meta.monthIndex-1,desk(s).seized,desk(s).exit,h.unpaid,h.estate,w?.late,w?.storms,w?.force,s.businesses.cases.map((c:any)=>c.status)]);}
 writeFileSync('/tmp/claude-0/s/672673455311/scratchpad/s29/d1/zz.json',JSON.stringify(out));void work;});
