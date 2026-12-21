// Invented local fixtures. These use the ordinary approval, funding, settlement
// and loan action paths. Stress catalogs change only the indicated event odds.
import {createEngine,type GameState} from '../src/index';
import {setup} from './servicing';
import {engine,openDesk,play,sign,swap,tickets} from './customer-derivatives';

const config=engine.catalog.config;
export const failedDealer=createEngine({...config,swaps:{...config.swaps,dealerDefault:.99999999}},{checkInvariants:true});
const payoff=createEngine({...config,material:{...config.material,actions:{...config.material.actions,
 secure:{...config.material.actions.secure,leaves:1}}}},{checkInvariants:true});
export function requireValue<T>(v:T|null|undefined){
 if(v===null||v===undefined)throw Error('Missing corrective fixture evidence');
 return v;
}
const desk=(s:GameState,i=0)=>requireValue(s.entityBooks?.swaps?.[i]);
const latest=(s:GameState,i=0)=>requireValue(desk(s,i).history.at(-1));

export function oneSwap(seed=setup.seed){
 const s=openDesk(undefined,undefined,seed);
 sign(s,{swaps:{id:1,month:17,tickets:[requireValue(tickets(s)[0])]}});
 play(s);
 if(!latest(s).signed)throw Error('Missing confirmation');
 return s;
}

export function participation(s:GameState,share:number){
 sign(s,{loanActions:[{loan:3,action:'participate',share}]});
 play(s);
}

export function prepay(s:GameState){
 sign(s,{loanActions:[{loan:3,action:'secure'}]});
 payoff.advance(s,{target:{months:1},stopOn:[]});
}

// Two facilities of one invented borrower. The narrow limit is specific
// to this experiment. No other bank, sales process or customer is added.
export function bothOffices(){
 const route={mode:'partner',counterparty:'provider',bankShare:.8,setupCents:1000000} as const;
 const s=engine.newGame(setup);
 sign(s,{modes:{securities:'manual',funding:'manual'},spareCash:'reserves',
   securitiesPolicy:{targetCashShareOfAssets:.25},loanOffered:{ci_line:true,land_development:true}});
 play(s);
 for(const [i,line] of ['customerSwaps','swapOffice'].entries()){
  sign(s,{business:{month:s.meta.monthIndex,id:i+1,action:'launch',terms:{line,swap,route}}});
  play(s);
 }
 play(s,4);
 for(const month of [7,8,9]){
  sign(s,{entityOrders:[{month,id:month===7?1:2,action:month===8?'capitalize':'commit',amount:month===8?1e8:1e6}]});
  play(s);
 }
 play(s,7);
 const files=s.bank.loans.material.loans;
 const borrower=requireValue(files.find(l=>l.id===3)).borrower;
 s.bank.loans.material.loans=files.map(l=>l.id===12?{...l,borrower}:l);
 return s;
}

export function twoOrders(s:GameState,cap:number,reverse=false,creditLimit=1e7){
 const proposed=tickets(s);
 const limit=cap/requireValue(s.bank.capital).totalCapital;
 const instance=createEngine({...config,swaps:{...config.swaps,limit}},{checkInvariants:true});
 for(const i of reverse?[1,0]:[0,1]){
  sign(s,{swaps:{id:i+1,month:17,tickets:[{...requireValue(proposed[i]),creditLimit}]}});
 }
 instance.advance(s,{target:{months:1},stopOn:[]});
 instance.load(instance.save(s));
 return [latest(s),latest(s,1)];
}

export function sold(){
 const s=oneSwap('SWAP-SALE-685');
 sign(s,{loanActions:[{action:'sell',loan:11}]});
 play(s);
 return s;
}

export function breakOffset(s:GameState,mode:'suspended'|'runoff'|'convert'){
 if(mode==='suspended'){
  sign(s,{swaps:{month:18,id:1,policy:{...desk(s).policy,mode:'manual',review:false}}});
  play(s);
  sign(s,{swaps:{month:19,id:1,policy:{...desk(s).policy,review:true}}});
 }else sign(s,{business:mode==='runoff'?{month:18,id:1,action:'runoff'}:
   {month:18,id:1,action:'convert',counterparty:'other',bankShare:.7,setupCents:1e6}});
 failedDealer.advance(s,{target:{months:1},stopOn:[]});
}

function evidence(s:GameState){
 const journal=s.bank.ledger.journal.filter(x=>x.period>=17&&x.source.startsWith('swaps.')).map(x=>({
  month:x.period,source:x.source,lines:x.lines.map(l=>[engine.catalog.chart.leaves[l.account]?.code,l.amount])}));
 return {status:s.businesses.cases[0]?.status,journal,history:desk(s).history.filter(h=>h.month>=17)};
}
export function corrections(){
 const start=engine.save(oneSwap()),before=()=>engine.load(start);
 const control=before(),partial=before(),paid=before();
 play(control);participation(partial,.5);prepay(paid);
 const joint=sold(),single=engine.load(engine.save(joint));
 play(single,5);
 failedDealer.advance(joint,{target:{months:5},stopOn:[]});
 const branches=engine.save(bothOffices());
 const limits=[154954769,154954770,154954771].map(cap=>({cap,desks:twoOrders(engine.load(branches),cap)}));
 const repairs=(['suspended','runoff','convert'] as const).map(mode=>{
  const s=before();
  breakOffset(s,mode);
  sign(s,{swaps:{id:1,month:s.meta.monthIndex,replace:{loan:3,dealer:{...swap,dealer:'reserve'}}}});
  play(s,5);
  return {mode,...evidence(s)};
 });
 return {control:evidence(control),participation:evidence(partial),payoff:evidence(paid),limits,
  borrower:evidence(single),joint:evidence(joint),repairs};
}
