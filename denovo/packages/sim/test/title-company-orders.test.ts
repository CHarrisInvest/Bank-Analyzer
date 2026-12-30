import {beforeEach,describe,expect,it,vi} from 'vitest';
import {bankConfig,CRA_RATINGS,type BusinessTerms} from '@denovo/config';
import type {DecisionPatch,GameState} from '../src/index';
import {busyBench,child,closes,desk,last,line,need,partner,route,sells} from '../bin/title-company';
import {dueOf,invalidTitleCompanies} from '../src/businesses/title-company';

// The month's mistakes written by hand, and none otherwise.
let next:number[]=[];
vi.mock('../src/businesses/title-company-book',async original=>({...await original<object>(),drawErrors:(_:unknown,closed:number)=>{const now=next.slice(0,closed);next=[];return now;}}));
beforeEach(()=>{next=[];});
const b=busyBench(),{engine,play,sign}=b,q=bankConfig.titleCompany,each=Math.round(q.salary*1.32/12),month=(s:GameState)=>s.meta.monthIndex;
const failing=(s:GameState,yes=true)=>{s.cra.ratings[0]=CRA_RATINGS.indexOf(yes?'needsToImprove':'outstanding')+1;};
const ceiling=(s:GameState)=>need(need(engine.businesses(s).cases[0]).entity).distributionCeiling;
const kept=(s:GameState)=>-Number(child(s).ledger.balances[b.c.chart.retainedEarnings]),capacity=(s:GameState)=>need(s.organization.parent?.review).capacity;
const small=(n=1,cents=2_000_000):BusinessTerms=>({...sells,route:{...route,producers:n,platformCents:cents}});
const save=(s:GameState)=>engine.save(s),make=(f:(s:GameState)=>void,s:GameState)=>{f(s);return save(s);};
const earning=save(b.start(small(),undefined,18)),earns=()=>engine.load(earning);
const thin=b.start(undefined,12_000_000);while(!last(play(thin)).unpaid);
const short=save(thin);
const taxed=(()=>{const s=b.start(small(),8_000_000,6);while(month(s)%12!==3)play(s);for(const n of [12,14]){next=Array.from({length:n},()=>1_000_000);play(s);}while(!child(s).history.at(-1)?.late)play(s);return save(s);})();
const STATES:Record<string,Uint8Array>={
 'setting up':(()=>{const s=b.licensed();sign(s,b.fund(s,'capitalize',60_000_000));return save(play(s));})(),
 'hiring':save(b.start()),
 'at work':earning,
 'its first bill unpaid':short,
 'stopped for a bill':make(s=>play(s),engine.load(short)),
 'stopped for tax':taxed,
 'stopped for no review':make(s=>{sign(s,b.policy(s,{review:false}));play(s);},earns()),
 'stopped for lost standing':make(s=>{failing(s);play(s);},earns()),
 'winding down':make(s=>{sign(s,b.act(s,'runoff'));play(s);},earns()),
 'winding down with bills unpaid':make(s=>{sign(s,b.act(s,'runoff'));play(s,2);},engine.load(short)),
 'wound down':make(s=>{sign(s,b.act(s,'runoff'));while(desk(s).completed===undefined)play(s);play(s);},earns()),
};
type Order='capital'|'advance'|'dividend'|'restart'|'exit';
/** What each state takes. Everything else is refused as it is signed. */
const TAKES:Record<string,Order[]>={
 'setting up':['capital','advance','exit'],'hiring':['capital','advance','exit'],'at work':['capital','advance','dividend','exit'],
 'its first bill unpaid':['capital','exit'],'stopped for a bill':['capital','exit'],'stopped for tax':['capital','exit'],
 'stopped for no review':['exit'],'stopped for lost standing':['exit'],
 'winding down':[],'winding down with bills unpaid':['capital'],'wound down':['dividend'],
};
const patches=(s:GameState,o:Order):DecisionPatch[]=>{
 const id=1,due=dueOf(s,id,month(s)),top=ceiling(s);
 switch(o){
  case 'capital':return [1,...(due?[due]:[]),capacity(s)].map(n=>b.fund(s,'capitalize',n,id));
  case 'advance':return [b.fund(s,'advance',1_000_000,id)];
  case 'dividend':return [...(top?[top]:[]),1].map(n=>b.fund(s,'distribute',n,id));
  case 'restart':return [b.act(s,'restart',id)];
  case 'exit':return [b.act(s,'runoff',id)];
 }
};
const NOTHING=/unavailable|blocked|Trapped|Unfunded|insufficient|arrears|restriction|quote|limit|suspended|stopped/;
/** Played through its month, saved and loaded: the order did what it said, and nothing after it says otherwise. */
function through(s:GameState,o:Order,patch:DecisionPatch){
 const at=month(s),was=line(s,1).status;sign(s,patch);const signed=engine.load(save(s));play(s);play(signed);
 expect(engine.hash(signed)).toBe(engine.hash(s));expect(engine.hash(engine.load(save(s)))).toBe(engine.hash(s));
 const told=s.businesses.events.filter(e=>e.month===at&&e.id===1).map(e=>e.message),order=patch.entityOrders?.[0];
 if(order){expect(need(child(s).history.at(-1)).order).toEqual(order);expect(told.filter(m=>m.includes(' cents ')&&m.includes(order.action)&&!m.endsWith('settled'))).toEqual([]);}
 if(o==='restart')expect([line(s,1).status,told.filter(m=>NOTHING.test(m))]).toEqual(['effective',[]]);
 if(o==='exit')expect(line(s,1).status).toBe('runoff');
 if(o!=='exit'&&was==='effective'&&!told.some(m=>NOTHING.test(m)))expect(line(s,1).status).toBe('effective');
}
// A company still being set up has no desk of its own yet.
const bare=(s:GameState)=>!s.entityBooks?.titleCompanies;
describe.each(Object.keys(STATES))('a company %s',name=>{
 const load=()=>{const s=engine.load(need(STATES[name]));return s;},child0=(s:GameState)=>need(s.entityBooks?.children[0]);
 it.each(['capital','advance','dividend','restart','exit'] as const)('is refused %s as it is signed, or sees it done',o=>{
  const offered=patches(load(),o),taken=offered.filter(p=>{const s=load();return b.allowed(s,p);});
  expect(taken.length>0).toBe(need(TAKES[name]).includes(o));
  for(const p of taken){
   const s=load();
   if(!bare(s)){through(s,o,p);continue;}
   const at=month(s);sign(s,p);play(s);expect(engine.hash(engine.load(save(s)))).toBe(engine.hash(s));
   if(p.entityOrders)expect(child0(s).history.at(-1)?.order).toEqual(p.entityOrders[0]);else expect(line(s).status).toBe('runoff');expect(month(s)).toBe(at+1);
  }
 });
 it('sends home what its view says to the cent, and takes no more money than its owner has free',()=>{
  const s=load(),top=ceiling(s);
  expect(b.allowed(s,b.fund(s,'distribute',top+1,1))).toBe(false);if(top)expect(b.allowed(s,b.fund(s,'distribute',top,1))).toBe(true);
  expect(b.allowed(s,b.fund(s,'capitalize',capacity(s)+1,1))).toBe(false);
  expect(top>0).toBe(['at work','wound down'].includes(name));
 });
});

describe('the cure each stop names',()=>{
 it('is there for a bill and for tax: what is due paid in, then a restart',()=>{
  for(const name of ['its first bill unpaid','stopped for a bill','stopped for tax']){
   const s=engine.load(need(STATES[name]));sign(s,b.fund(s,'capitalize',dueOf(s,1,month(s))+20_000_000));play(s);
   for(let i=0;dueOf(s,1,month(s));i++){expect(b.allowed(s,b.act(s,'restart'))).toBe(false);if(i>2)throw Error('Never paid');play(s);}
   expect(line(s).status).toBe('suspended');through(s,'restart',b.act(s,'restart'));
  }
 });
 it('is there for file reviews, in the same month as the restart, which is refused before it',()=>{
  const s=engine.load(need(STATES['stopped for no review']));expect(b.allowed(s,b.act(s,'restart'))).toBe(false);
  sign(s,b.policy(s,{review:true}));through(s,'restart',b.act(s,'restart'));
  const x=engine.load(need(STATES['stopped for no review']));sign(x,b.policy(x,{mode:'delegated'}));through(x,'restart',b.act(x,'restart'));
 });
 it('is there for the standing and for a weak compliance program, once each is mended',()=>{
  const s=engine.load(need(STATES['stopped for lost standing']));expect(b.allowed(s,b.act(s,'restart'))).toBe(false);failing(s,false);play(s);through(s,'restart',b.act(s,'restart'));
  const x=earns();b.calm(x);x.compliance.strength[0]=q.search?bankConfig.service.compliance-.01:0;expect(ceiling(x)).toBe(0);expect(b.allowed(x,b.fund(x,'advance',1_000_000))).toBe(false);
  engine.advance(x,{target:{months:1},stopOn:[]});expect(line(x).status).toBe('suspended');
  x.compliance.strength[0]=bankConfig.service.compliance-.01;expect(b.allowed(x,b.act(x,'restart'))).toBe(false);b.calm(x);through(x,'restart',b.act(x,'restart'));
 });
});

describe('orders of one month that would undo each other',()=>{
 const drop=(s:GameState)=>b.policy(s,{review:false});
 it('are refused whichever comes second: no more file reviews, and money in, money out or a loan',()=>{
  for(const order of [(s:GameState)=>b.fund(s,'capitalize',1_000_000),(s:GameState)=>b.fund(s,'advance',1_000_000),(s:GameState)=>b.fund(s,'distribute',ceiling(s))]){
   const s=earns(),o=order(s),x=earns(),both=earns();
   sign(s,drop(s));expect(b.allowed(s,o)).toBe(false);
   sign(x,o);expect(b.allowed(x,drop(x))).toBe(false);expect(b.allowed(x,b.policy(x,{price:'premium'}))).toBe(true);
   expect(b.allowed(both,{...o,...drop(both)})).toBe(false);
   play(x);expect(x.businesses.events.at(-1)?.message).toContain('settled');
  }
 });
 it('are refused when a change of who decides takes the reviews away',()=>{
  const s=earns();sign(s,b.policy(s,{mode:'delegated',review:false}));play(s);expect(line(s).status).toBe('effective');
  // 2026-12-25, Stage 34 (U4): taken back by hand, the reviews a department head had put on stay, so nothing is undone. Until then the hand dropped them, and was refused here beside the advance. A policy still would.
  expect(b.allowed(s,{modes:{staffing:'policy'}})).toBe(true);
  sign(s,b.fund(s,'advance',1_000_000));expect(b.allowed(s,{modes:{staffing:'policy'}})).toBe(false);expect(b.allowed(s,{modes:{staffing:'manual'}})).toBe(true);play(s);expect(s.businesses.events.at(-1)?.message).toContain('settled');
  const x=engine.load(need(STATES['stopped for no review']));sign(x,b.policy(x,{mode:'delegated'}));sign(x,b.act(x,'restart'));
  // Terms signed this month say who decides, so that a change of the mode beside them takes nothing away.
  sign(x,{modes:{staffing:'manual'}});play(x);expect(line(x).status).toBe('effective');
  // With none signed the mode is all there is, for a restart too.
  const y=earns();sign(y,b.policy(y,{mode:'delegated',review:false}));failing(y);play(y);failing(y,false);play(y);sign(y,b.act(y,'restart'));
  expect(b.allowed(y,{modes:{staffing:'policy'}})).toBe(false);play(y);expect(line(y).status).toBe('effective');
 });
});

it('keeps the coming month’s bills out of a dividend where its cash is the lesser, and all it has earned where it is not',()=>{
 const rich=earns();expect(ceiling(rich)).toBe(kept(rich));
 // Five closers on $60,000 paid in: their pay, the systems and audits, and a search for each of 125 files.
 const s=b.start(small(5,0),6_000_000);sign(s,b.policy(s,{closers:1}));play(s,16);sign(s,b.policy(s,{closers:5}));play(s,4);expect(last(s).seats).toBe(5);
 const bills=5*each+q.platform.own+q.review+125*q.search;expect(bills).toBeGreaterThan(6_000_000);
 expect(kept(s)).toBeGreaterThan(0);expect(ceiling(s)).toBe(Math.max(0,kept(s)+6_000_000-bills-Math.max(0,child(s).tax.receivable)));through(s,'dividend',b.fund(s,'distribute',ceiling(s)||1));
});
it('commits nothing its cash cannot cover once an advance has cost its fee',()=>{
 const s=b.licensed();sign(s,b.fund(s,'capitalize',7_500_000));play(s);sign(s,b.fund(s,'advance',1_000_000));play(s);
 expect(s.businesses.events.at(-1)?.message).toContain('settled');expect(b.allowed(s,b.fund(s,'commit',7_500_000))).toBe(false);
 sign(s,b.fund(s,'capitalize',100_000));play(s);sign(s,b.fund(s,'commit',7_500_000));play(s);expect(desk(s).paid).toBe(month(s)-1);
 const p=b.start({...sells,route:partner});expect(ceiling(p)).toBe(0);
});
it('takes from its owner what is free there and not what is only in its cash',()=>{
 // Part of the holding company's cash is spoken for: its own bills, debt or dividends.
 const s=earns(),{parent}=s.organization;need(parent?.review).capacity=1_000_000;expect(b.balance(need(parent).ledger,'1120')).toBeGreaterThan(1_000_001);
 expect(b.allowed(s,b.fund(s,'capitalize',1_000_000))).toBe(true);expect(b.allowed(s,b.fund(s,'capitalize',1_000_001))).toBe(false);
});
it('knows of what the month ahead brings: a fee signed for, closers who come or go, and tax owed',()=>{
 // Little paid in and earnings kept, so that its cash is the lesser and every bill ahead is seen in it.
 const s=b.start(small(3,0),6_000_000);sign(s,b.policy(s,{closers:1}));play(s,20);
 const own=(x:GameState)=>b.balance(child(x).ledger,'1120')-child(x).tax.payable-last(x).held,bills=(n:number,let_=0)=>n*each+3*let_*each+q.platform.own+q.review+n*q.files*q.search;
 const thin=(x:GameState)=>{const at=need(b.c.chart.leafByCode.get('1120')),{closing}=need(child(x).ledger.periods.at(-1)),spare=own(x)-8_000_000;(closing as Float64Array)[at]=Number(closing[at])-spare;child(x).ledger.balances[at]=Number(child(x).ledger.balances[at])-spare;return x;};
 const a=thin(engine.load(save(s)));expect(kept(a)).toBeGreaterThan(8_000_000-bills(1));expect(child(a).tax.payable).toBeGreaterThan(0);
 expect(own(a)).toBe(8_000_000);expect(ceiling(a)).toBe(8_000_000-bills(1));
 need(a.entityBooks?.titleCompanies?.[0]).pending={id:1,month:month(a),license:'NV'};expect(ceiling(a)).toBe(8_000_000-bills(1)-Math.round(q.state.filing*(1+bankConfig.opex.annualGrowth)**(month(a)/12)));
 const more=engine.load(save(s));sign(more,b.policy(more,{closers:3}));play(more,3);expect(need(desk(more).change).due).toBe(month(more));thin(more);expect(ceiling(more)).toBe(8_000_000-bills(3));
 const less=engine.load(save(s));sign(less,b.policy(less,{closers:3}));play(less,4);expect(last(less).seats).toBe(3);sign(less,b.policy(less,{closers:1}));play(less,2);
 expect(need(desk(less).change).due).toBe(month(less));thin(less);expect(ceiling(less)).toBe(8_000_000-bills(1,2));
});
describe('a save nobody could have made',()=>{
 it('with both kinds of company at work is refused, and with the other called off is not',()=>{
  const s=earns(),other=structuredClone(line(s,1));Object.assign(other,{id:2,terms:closes,status:'review',effective:null,signed:month(s)-1});s.businesses.cases.push(other);
  expect(invalidTitleCompanies(b.c,s,false,false)).toBe(true);other.status='cancelled';expect(invalidTitleCompanies(b.c,s,false,false)).toBe(false);
 });
 it('with somebody deciding whom nobody chose is refused',()=>{
  const s=earns();expect(s.settings.modes.staffing).toBe('manual');expect(desk(s).policy.mode).toBe('manual');
  desk(s).policy={...desk(s).policy,mode:'delegated'};expect(()=>engine.load(save(s))).toThrow(/title company/i);
 });
});
it('refuses a change of style that takes the reviews from a signed order, and terms beside a signed end',()=>{
 const s=earns();sign(s,b.policy(s,{mode:'delegated',review:false}));play(s);expect(b.allowed(s,{style:'handsOn'})).toBe(true);
 // 2026-12-25, Stage 34 (U4): the hands-on style takes staffing by hand, which keeps the reviews in force. Until then it dropped them, and was refused.
 sign(s,b.fund(s,'advance',1_000_000));expect(b.allowed(s,{style:'handsOn'})).toBe(true);expect(b.allowed(s,{modes:{staffing:'policy'}})).toBe(false);expect(b.allowed(s,{style:'chair'})).toBe(true);
 // The end of a company drops what is signed for it, so that terms signed after it would come to nothing.
 const x=earns();sign(x,b.act(x,'runoff'));expect(b.allowed(x,b.policy(x,{price:'premium'}))).toBe(false);
});
it('stays run by hand where terms are signed by hand as staffing is handed over, until the next change, as the guidance says',()=>{
 for(const first of ['terms','staffing'] as const){
  const s=earns(),steps=[()=>sign(s,b.policy(s,{price:'premium',mode:'manual'})),()=>sign(s,{modes:{staffing:'delegated'}})];
  for(const f of first==='terms'?steps:steps.reverse())f();play(s,3);expect(last(s).policy).toMatchObject({mode:'manual',price:'premium'});
  sign(s,{modes:{staffing:'delegated'}});play(s);expect(last(s).policy.mode).toBe('delegated');
 }
 expect(need(engine.businesses(earns()).cases[0]?.titleCompany).guidance).toContain('leave the company run by hand until the next change');
});
