import {beforeEach,describe,expect,it,vi} from 'vitest';
import type {GameState} from '../src/index';
import {child,desk,last,line,partner,terms} from '../bin/insurer';
import {marketBench,need,work} from '../bin/insurer-market';
import {shortfall} from '../src/businesses/insurer';
import {statutoryAt} from '../src/businesses/insurer-capital';
import type {Pair} from '../src/businesses/insurer-book';

// Storms written by hand, as in `insurer-stress`.
let storms:Record<number,Pair[]>={};
vi.mock('../src/businesses/insurer-catastrophe',()=>({stormsOf:(_p:unknown,_s:unknown,_d:unknown,month:number,draws:unknown)=>draws?storms[month]??[]:[]}));
beforeEach(()=>{storms={};});
const b=marketBench(),{engine,sign,c}=b,month=(s:GameState)=>s.meta.monthIndex,M=100_000_000;
const calm=(s:GameState,cra=1)=>{s.compliance.strength.fill(.95);s.supervision.ratings.fill(1);s.supervision.nextExam=900;s.supervision.reportDue=-1;s.cra.ratings[0]=cra;};
const play=(s:GameState,n=1,cra=1)=>{for(let i=0;i<n;i++){calm(s,cra);b.play(s);}return s;};
const sound=(s:GameState)=>{expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:3})).toEqual(engine.forecast(s,{months:3}));};
const cash=(s:GameState)=>b.balance(child(s).ledger,'1120'),row=(s:GameState,m=month(s)-1)=>need(child(s).history.find(h=>h.period===m)),lateOf=(s:GameState)=>{const {late}=row(s);return late?late.federal+late.state:0;};
const paid=(s:GameState)=>row(s).settlement.federal.paid+row(s).settlement.state.paid;
/** At work at the dear price for over two years, with cover the reinsurer pays from the third month on; the storm of $58,000,000 is to come in this month. */
const working=(()=>{const s=b.writer({...terms,route:partner},750_000_000,{premium:30*M,price:'premium'},{mode:'manual'});play(s,26);
 sign(s,{insurer:{id:1,month:month(s),cover:need(engine.insurerCover(s,1,{retention:.3*M,limit:60*M})[0])}});play(s);return engine.save(s);})();
const struck=()=>{const s=engine.load(working);storms={[month(s)]:[[58*M,58*M]]};return s;};

describe('tax that falls due while the cash is out on claims (E4; the owner, 24 December 2026)',()=>{
 it('x',()=>{const s=struck(),out:string[]=[];for(let i=0;i<9;i++){play(s);out.push([month(s)-1,'cash',cash(s),'payable',child(s).tax.payable,'late',lateOf(s),'paid',paid(s),'unpaid',last(s).unpaid,'claims late',work(s).late,line(s).status,statutoryAt(c,s.entityBooks,1,month(s)-1)?.excess,shortfall(c,s,1,month(s))].join(' '));sound(s);}throw Error(out.join('\n'));});
});
