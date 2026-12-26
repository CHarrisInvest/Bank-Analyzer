/**
 * An order for a desk, and what is signed after it in the same month: customer swaps at the bank and at its
 * subsidiary (9.25), syndications (9.26), trusts (9.24) and a processor's agreement (9.23). Every order a desk
 * may be given is followed by each instruction its case may be given, saved, reloaded and sent to the worker
 * between the two and the month. A desk that renewed its agreement hands the new date to the partner it is
 * converted to. Repaired on 24 December 2026 (STATUS items 30 and 36).
 */
import {describe,expect,it} from 'vitest';
import type {BusinessTerms,MerchantAction,SwapOrder,SyndicationOrder} from '@denovo/config';
import type {DecisionPatch,Engine,GameState} from '../src/index';
import {leafOf} from '../src/accounting/coa';
import {classTotal} from '../src/bank/measures';
import {allocate,managementProblem,unpack} from '../src/businesses/profit';
import {businessProblem} from '../src/businesses/validation';
import {engine as swaps,openDesk as openSwaps,route as swapRoute,swap,tickets} from '../bin/customer-derivatives';
import {failedDealer} from '../bin/swap-corrections';
import {ask,engine as syndicate,legalOf,mandate,openDesk as openSyndications,terms as syndications} from '../bin/syndications';
import {arranger,openDesk as openTrust,route as trustRoute,ticket} from '../bin/securitization';
import {engine as lender,setup} from '../bin/servicing';
import {desk as merchantDesk,engine as acquirer,install,quote} from '../bin/merchant';

function need<T>(v:T|undefined|null):T{if(v===undefined||v===null)throw Error('Missing evidence');return v;}
const month=(s:GameState)=>s.meta.monthIndex;
const one=(s:GameState,id=1)=>need(s.businesses.cases.find(b=>b.id===id));
type Business=NonNullable<DecisionPatch['business']>;
type Orders=Record<string,(s:GameState)=>DecisionPatch>;
const instruct=(s:GameState,action:string,more:object={})=>({business:{id:1,month:month(s),action,...more} as Business});
const INSTRUCTIONS:Orders={
 runoff:s=>instruct(s,'runoff'),convert:s=>instruct(s,'convert',{counterparty:'lead',bankShare:.4,setupCents:1000000}),
 restart:s=>instruct(s,'restart'),offer:s=>instruct(s,'offer',{share:.5,askingCents:1000000})};

function bench(engine:Engine){
 const play=(s:GameState,months=1)=>engine.advance(s,{target:{months},stopOn:[]});
 const sign=(s:GameState,p:DecisionPatch)=>{const r=engine.submitDecisions(s,p);if(!r.ok)throw Error(JSON.stringify([month(s),p,r,s.businesses.cases]));};
 /** Saved, reloaded and sent to the worker before the month is played: each copy is the same game, then and after. */
 function survives(s:GameState,label:string,months=1){
  const before=engine.hash(s);
  let copy:GameState,packet:GameState;
  try{copy=engine.load(engine.save(s));packet=engine.loadForecast(engine.forecastPacket(s));}catch(e){throw Error(label+': '+String(e),{cause:e});}
  expect(engine.hash(copy),label).toBe(before);
  expect(engine.forecast(packet,{months:2}),label).toEqual(engine.forecast(s,{months:2}));
  expect(engine.hash(s),label).toBe(before);
  for(let i=0;i<months;i++){play(s);play(copy);expect(engine.hash(copy),label).toBe(engine.hash(s));}
  // What a load checks of the lines, without the cost of a save.
  expect(businessProblem(engine.catalog,s),label).toBeNull();
 }
 /** Every order with every instruction the case may be given: after it both stand; before it the desk takes no order. */
 function pairs(bytes:Uint8Array,orders:Orders,given:readonly string[],check?:(s:GameState,order:string,act:string)=>void){
  for(const [name,order] of Object.entries(orders))for(const act of given){
   const s=engine.load(bytes),label=name+', then '+act;
   sign(s,order(s));sign(s,need(INSTRUCTIONS[act])(s));
   survives(s,label);
   check?.(s,name,act);
   const late=engine.load(bytes);
   sign(late,need(INSTRUCTIONS[act])(late));
   const taken=engine.submitDecisions(late,order(late)).ok;
   expect(taken,act+', then '+name).toBe(act==='offer');
   if(taken)survives(late,act+', then '+name);
  }
 }
 return {play,sign,survives,pairs};
}

describe('customer swaps, at the bank and at its subsidiary',()=>{
 const {play,sign,survives,pairs}=bench(swaps),desk=(s:GameState)=>need(s.entityBooks?.swaps?.[0]);
 const byHand=(o:object={})=>({mode:'manual' as const,fee:.0035,utilization:1,review:true,override:false,...o});
 const order=(s:GameState,o:Omit<SwapOrder,'id'|'month'>)=>({swaps:{id:1,month:month(s),...o}});
 const renew=(s:GameState)=>order(s,{renew:{dealer:swap.dealer,expires:300,accepted:true}});
 const policy=(s:GameState)=>order(s,{policy:byHand({fee:.003})});
 const held=(s:GameState)=>need(desk(s).book.pairs[0]).ticket.loan;
 const close=(s:GameState)=>order(s,{close:{loan:held(s),customerConsent:true,dealerConsent:true}});
 /** One swap signed, its loan's hedge in place. */
 function working(line:string){
  const s=openSwaps({line,swap,route:swapRoute});
  sign(s,order(s,{tickets:[need(tickets(s)[0])]}));play(s);
  expect(desk(s).book.pairs).toHaveLength(1);
  return s;
 }
 for(const line of ['customerSwaps','swapOffice']){
  for(const act of ['runoff','convert','offer'])it('keep a policy, a renewal, a ticket or a close through a save and a packet when a '+act+' follows it: '+line,()=>{
   const bytes=swaps.save(working(line));
   pairs(bytes,{policy,renew,close,tickets:s=>order(s,{tickets:tickets(s).slice(0,1)})},[act],(s,name)=>{
    const h=need(desk(s).history.at(-1));
    // What ends the desk ends its order, as before.
    if(act!=='offer')expect([name,h.order,h.signed,h.expires]).toEqual([name,undefined,0,swap.expires]);
    else expect(h.order).toBeDefined();
   });
  });
  it('keep a policy, a renewal, a replacement or a close when a suspended desk’s runoff or restart follows it: '+line,()=>{
   const s=working(line);
   failedDealer.advance(s,{target:{months:1},stopOn:[]});
   expect([one(s).status,desk(s).book.pairs[0]?.hedge]).toEqual(['suspended',null]);
   sign(s,order(s,{policy:byHand()}));play(s);
   const replace=(x:GameState)=>order(x,{replace:{loan:held(x),dealer:{...swap,dealer:'reserve',reset:1}}});
   expect(one(s).status).toBe('suspended');
   const bytes=swaps.save(s),orders={policy,renew,close,replace};
   pairs(bytes,orders,['runoff','offer','restart'],(x,name,act)=>{
    if(act==='restart')expect(need(desk(x).history.at(-1)).order).toMatchObject({id:1});
   });
  });
  it('keep a policy or a renewal when a restart follows it, and carry both out: '+line,()=>{
   const s=working(line);
   sign(s,order(s,{policy:byHand({review:false})}));play(s);sign(s,order(s,{policy:byHand()}));play(s);
   expect(one(s).status).toBe('suspended');
   pairs(swaps.save(s),{policy,renew,close},['restart','runoff','offer'],(x,name,act)=>{
    if(act!=='restart')return;
    expect(one(x).status).toBe('effective');
    expect(need(desk(x).history.at(-1)).order).toMatchObject(name==='renew'?{renew:{expires:300}}:name==='policy'?{policy:{fee:.003}}:{close:{loan:held(s)}});
   });
  });
 }
 it('refuse a saved order that could not have been given, with an instruction after it or none',()=>{
  const bytes=swaps.save(working('customerSwaps'));
  const spoil=(first:(s:GameState)=>DecisionPatch,f:(o:SwapOrder)=>void)=>{
   for(const act of ['','runoff','convert']){
    const s=swaps.load(bytes);
    sign(s,first(s));if(act)sign(s,need(INSTRUCTIONS[act])(s));
    swaps.load(swaps.save(s));
    f(need(desk(s).pending));
    expect(()=>swaps.load(swaps.save(s)),act).toThrow('Invalid customer swap close');
   }
  };
  const ask=(s:GameState)=>order(s,{tickets:tickets(s).slice(0,1)});
  spoil(ask,o=>{need(o.tickets?.[0]).borrower='another';});
  spoil(ask,o=>{need(o.tickets?.[0]).notional*=10;});
  spoil(ask,o=>{o.month--;});
  spoil(ask,o=>{o.id=2;});
  spoil(renew,o=>{need(o.renew).expires=swap.expires;});
  spoil(renew,o=>{need(o.renew).dealer='another';});
  spoil(close,o=>{need(o.close).loan=999;});
  spoil(policy,o=>{need(o.policy).utilization=2;});
  // A ticket for a desk that is suspended, whatever is asked of it afterwards.
  const s=swaps.load(bytes);
  sign(s,order(s,{policy:byHand({review:false})}));play(s);sign(s,order(s,{policy:byHand()}));play(s);
  expect(one(s).status).toBe('suspended');
  expect(ask(s).swaps.tickets).toHaveLength(1);
  expect(swaps.submitDecisions(s,ask(s)).ok).toBe(false);
  for(const act of ['','runoff','restart']){
   const x=swaps.load(swaps.save(s));
   if(act)sign(x,need(INSTRUCTIONS[act])(x));
   desk(x).pending=ask(x).swaps;
   expect(()=>swaps.load(swaps.save(x)),act).toThrow('Invalid customer swap close');
  }
 });
 it('are not renewed once the desk is running off, by a runoff or a conversion',()=>{
  const bytes=swaps.save(working('customerSwaps'));
  for(const act of ['runoff','convert']){
   const s=swaps.load(bytes);
   sign(s,need(INSTRUCTIONS[act])(s));play(s);
   expect([one(s).status,one(s).pending,desk(s).completed]).toEqual(['runoff',null,undefined]);
   expect(swaps.submitDecisions(s,renew(s)).ok,act).toBe(false);
  }
 });
 for(const action of ['capitalize','distribute','advance'] as const)it('go with an order for the subsidiary’s money, whichever is signed first: '+action,()=>{
  const bytes=swaps.save(working('swapOffice'));
  for(const [i,first] of [policy,renew,close].entries()){
   const s=swaps.load(bytes),patches=[first(s),{entityOrders:[{id:1,month:month(s),action,amount:1000000}]}];
   // 2026-12-25, Stage 34 (U4): what is signed is what settles. It has no earnings to pay out: a dividend is refused as it is signed, beside whatever else; until then it was accepted, and refused at 11a.
   if(action==='distribute'){expect(swaps.submitDecisions(swaps.load(bytes),need(patches[1])).ok).toBe(false);sign(s,need(patches[0]));expect(swaps.submitDecisions(s,need(patches[1])).ok).toBe(false);continue;}
   for(const p of i%2?patches.reverse():patches)sign(s,p);
   for(const act of ['runoff','convert'])expect(swaps.submitDecisions(swaps.load(swaps.save(s)),need(INSTRUCTIONS[act])(s)).ok).toBe(false);
   survives(s,action);
   expect(need(desk(s).history.at(-1)).order).toBeDefined();
  }
 });
});

describe('a syndications desk',()=>{
 const {play,sign,pairs}=bench(syndicate),desk=(s:GameState)=>need(s.entityBooks?.syndications?.[0]),q=syndicate.catalog.config.syndications;
 const order=(s:GameState,o:Omit<SyndicationOrder,'id'|'month'>)=>({syndications:{id:1,month:month(s),...o}});
 const level=need(syndicate.catalog.config.programs.participations.diligence.at(-1)).id;
 const orders:Orders={
  policy:s=>order(s,{policy:{mode:'manual',lead:false,hold:q.hold.standard,fee:q.fees[1]}}),
  renew:s=>order(s,{renew:{panel:mandate.panel,expires:300,accepted:true}}),
  rule:s=>order(s,{rule:{amount:.25,grade:2,diligence:level,concentration:.25}})};
 /** With a credit led, so that there is something to offer for sale. */
 function leading(){
  const s=openSyndications();
  ask(s,4*legalOf(s));play(s);
  expect(desk(s).book.credits).toHaveLength(1);
  return s;
 }
 for(const act of ['runoff','convert','offer'])it('keeps a policy, a renewal or its purchase rule through a save and a packet when a '+act+' follows it',()=>{
  pairs(syndicate.save(leading()),orders,[act],(x,name)=>{
   const h=need(desk(x).history.at(-1));
   if(act!=='offer')expect([name,h.order,h.expires]).toEqual([name,undefined,mandate.expires]);else expect(h.order).toBeDefined();
  });
 });
 it('keeps them when it is suspended and a restart, a runoff or an offer follows, and carries them out if it restarts',()=>{
  const s=leading();
  // Suspended for a finding of the month before, since cured.
  s.incidents.tail=1;play(s);s.incidents.tail=0;play(s);
  expect(one(s).status).toBe('suspended');
  pairs(syndicate.save(s),orders,['restart','runoff','offer'],(x,name,act)=>{
   if(act==='restart')expect([one(x).status,need(desk(x).history.at(-1)).order]).toEqual(['effective',need(orders[name])({...s}).syndications]);
  });
 });
 it('is not renewed once it is running off, by a runoff or a conversion',()=>{
  const bytes=syndicate.save(leading());
  for(const act of ['runoff','convert']){
   const s=syndicate.load(bytes);
   sign(s,need(INSTRUCTIONS[act])(s));play(s);
   expect([one(s).status,one(s).pending,desk(s).completed]).toEqual(['runoff',null,undefined]);
   expect(syndicate.submitDecisions(s,need(orders.renew)(s)).ok,act).toBe(false);
  }
 });
 it('refuses a saved order that could not have been given, with an instruction after it or none',()=>{
  const bytes=syndicate.save(openSyndications());
  const spoil=(name:string,f:(o:SyndicationOrder)=>void)=>{
   for(const act of ['','runoff','convert']){
    const s=syndicate.load(bytes);
    sign(s,need(orders[name])(s));if(act)sign(s,need(INSTRUCTIONS[act])(s));
    syndicate.load(syndicate.save(s));
    f(need(desk(s).pending));
    expect(()=>syndicate.load(syndicate.save(s)),name+act).toThrow('Invalid syndication close');
   }
  };
  spoil('policy',o=>{o.month--;});
  spoil('policy',o=>{o.id=2;});
  spoil('policy',o=>{need(o.policy).hold=2;});
  spoil('renew',o=>{need(o.renew).expires=mandate.expires;});
  spoil('renew',o=>{need(o.renew).panel='another';});
  spoil('rule',o=>{need(o.rule).grade=syndicate.catalog.tiers;});
  spoil('rule',o=>{need(o.rule).diligence='none such';});
 });
});

describe('a trust desk',()=>{
 const {play,sign,pairs}=bench(lender);
 const order=(x:GameState,o:object)=>({securitization:{id:1,month:month(x),...o}} as DecisionPatch);
 const orders:Orders={
  policy:x=>order(x,{policy:{mode:'manual',review:true,utilization:.5,override:false}}),
  renew:x=>order(x,{renew:{trustee:arranger.trustee,expires:300,accepted:true}})};
 it('keeps an issue, a policy or a renewal through a save and a packet, whatever is signed after it',()=>{
  const s=openTrust();
  sign(s,order(s,{issue:ticket(s)}));play(s);
  expect(need(s.entityBooks?.trusts?.[0]).deals).toHaveLength(1);
  pairs(lender.save(s),{...orders,issue:x=>order(x,{issue:ticket(x)})},['runoff','convert','offer']);
 });
 it('keeps a policy or a renewal when a restart, a runoff or an offer follows',()=>{
  const s=openTrust();
  sign(s,order(s,{issue:ticket(s)}));play(s);
  s.incidents.tail=1;play(s);s.incidents.tail=0;play(s);
  expect(one(s).status).toBe('suspended');
  sign(s,order(s,{policy:{mode:'manual',review:true,utilization:1,override:false}}));play(s);
  pairs(lender.save(s),orders,['restart','runoff','offer']);
 });
});

describe('a processor’s agreement',()=>{
 const {play,sign,survives}=bench(acquirer);
 const order=(s:GameState,merchant:MerchantAction)=>({service:{month:month(s),lines:[{id:1,policy:need(merchantDesk(s)).policy,merchant}]}});
 const last=(s:GameState)=>need(need(merchantDesk(s)).history.at(-1)?.merchant);
 const renew=(s:GameState)=>order(s,{action:'renew',expires:300,processor:'atlas',verified:true});
 const reconcile=(s:GameState)=>order(s,{action:'reconcile',processor:'atlas',verified:true,held:last(s).restricted});
 const {merchant}=quote('referral') as Extract<BusinessTerms,{merchant?:unknown}>;
 it('renewed before a restart, or reconciled before a runoff, is kept through a save and a packet and carried out',()=>{
  const s=install('own');play(s,3);
  s.incidents.tail=1;play(s);s.incidents.tail=0;
  expect([one(s).status,last(s).carry.held]).toEqual(['suspended',true]);
  const ended=acquirer.load(acquirer.save(s));
  sign(ended,reconcile(ended));sign(ended,need(INSTRUCTIONS.runoff)(ended));
  survives(ended,'reconcile, then runoff');
  expect(last(ended).carry.held).toBe(false);
  sign(s,reconcile(s));play(s);
  sign(s,renew(s));sign(s,need(INSTRUCTIONS.restart)(s));
  survives(s,'renew, then restart');
  expect([one(s).status,last(s).carry.expires]).toEqual(['effective',300]);
  // Once the instruction is signed the desk takes no order.
  sign(s,instruct(s,'runoff'));
  expect(acquirer.submitDecisions(s,order(s,{action:'renew',expires:400,processor:'atlas',verified:true})).ok).toBe(false);
 });
 it('is not renewed for a desk that a runoff, a conversion or an upgrade ends the same month',()=>{
  const own=install('own');play(own,2);sign(own,renew(own));
  const convert=instruct(own,'convert',{counterparty:'atlas',merchant,bankShare:.2,setupCents:1000000});
  expect(acquirer.submitDecisions(own,convert).ok).toBe(false);
  expect(acquirer.submitDecisions(own,need(INSTRUCTIONS.runoff)(own)).ok).toBe(false);
  survives(own,'renew alone');
  expect(acquirer.submitDecisions(own,instruct(own,'convert',{counterparty:'atlas',merchant,bankShare:.2,setupCents:1000000})).ok).toBe(true);
  survives(own,'convert, a month on');
  const referral=install('referral');play(referral,2);
  const iso=quote('iso'),upgrade=(s:GameState)=>({business:{id:2,month:month(s),action:'launch',terms:{...iso,merchant:{...iso.merchant,upgradeFrom:1}}} as Business});
  const next=acquirer.load(acquirer.save(referral));
  sign(referral,renew(referral));
  expect(acquirer.submitDecisions(referral,upgrade(referral)).ok).toBe(false);
  sign(next,upgrade(next));
  survives(next,'upgrade');
 });
 for(const act of ['runoff','convert'])it('is refused on loading where a save holds its renewal beside the runoff of a '+(act==='runoff'?'desk that ends':'conversion'),()=>{
  const s=install('own');play(s,2);
  sign(s,act==='runoff'?need(INSTRUCTIONS.runoff)(s):instruct(s,'convert',{counterparty:'atlas',merchant,bankShare:.2,setupCents:1000000}));
  expect(one(s).pending).toBe('runoff');
  const altered=acquirer.load(acquirer.save(s));
  need(merchantDesk(altered)).merchant={action:'renew',expires:300,processor:'atlas',verified:true};
  expect(()=>acquirer.load(acquirer.save(altered))).toThrow('Invalid subsidiary books, authority or settlement');
 });
});

describe('an agreement renewed at the desk goes with it to the partner it is converted to',()=>{
 const LINES={
  customerSwaps:{engine:swaps,kind:'swap',invalid:'customer swap',open:()=>openSwaps({line:'customerSwaps',swap:{...swap,expires:24},route:swapRoute}),desk:(s:GameState)=>s.entityBooks?.swaps?.[0],
   renew:(s:GameState,expires:number):DecisionPatch=>({swaps:{id:1,month:month(s),renew:{dealer:swap.dealer,expires,accepted:true}}})},
  swapOffice:{engine:swaps,kind:'swap',invalid:'customer swap',open:()=>openSwaps({line:'swapOffice',swap:{...swap,expires:24},route:swapRoute}),desk:(s:GameState)=>s.entityBooks?.swaps?.[0],
   renew:(s:GameState,expires:number):DecisionPatch=>({swaps:{id:1,month:month(s),renew:{dealer:swap.dealer,expires,accepted:true}}})},
  syndications:{engine:syndicate,kind:'syndication',invalid:'syndication',open:()=>openSyndications(30_000_000,{...syndications,syndication:{...mandate,expires:24}} as BusinessTerms),desk:(s:GameState)=>s.entityBooks?.syndications?.[0],
   renew:(s:GameState,expires:number):DecisionPatch=>({syndications:{id:1,month:month(s),renew:{panel:mandate.panel,expires,accepted:true}}})},
  securitization:{engine:lender,kind:'arranger',invalid:'trust',open:()=>openTrust({line:'securitization',arranger:{...arranger,expires:24},route:trustRoute}),desk:(s:GameState)=>s.entityBooks?.trusts?.[0],
   renew:(s:GameState,expires:number):DecisionPatch=>({securitization:{id:1,month:month(s),renew:{trustee:arranger.trustee,expires,accepted:true}}})},
 } as const;
 for(const [line,x] of Object.entries(LINES))for(const same of [false,true])
 it(line+(same?', renewed in the month of the conversion':', renewed months before'),()=>{
  const {play,sign,survives}=bench(x.engine),s=x.open(),until=(id:number)=>(one(s,id).terms[x.kind] as {expires:number}).expires;
  if(!same){sign(s,x.renew(s,120));play(s);while(month(s)<26)play(s);}
  else{while(month(s)<20)play(s);sign(s,x.renew(s,120));}
  expect(one(s).status).toBe('effective');
  sign(s,need(INSTRUCTIONS.convert)(s));
  expect([until(1),until(2)]).toEqual([24,120]);
  // Only the date the desk's agreement has now, not the one first signed, and nothing else of the agreement.
  const spoilt=(change:object)=>{
   const y=x.engine.load(x.engine.save(s)),b=one(y,2),terms=()=>JSON.stringify(b.terms),before=terms();
   Object.assign(b.terms[x.kind] as object,change);
   const minute=need(y.governance.minutes.find(m=>m.proposal.terms.includes(before)));
   minute.proposal.terms=minute.proposal.terms.replace(before,terms());
   return ()=>x.engine.load(x.engine.save(y));
  };
  expect(spoilt({expires:119})).toThrow('Invalid business mandate');
  expect(spoilt({expires:121})).toThrow('Invalid business mandate');
  expect(spoilt({approved:false})).toThrow('Invalid business mandate');
  expect(spoilt({expires:24})).toThrow('Invalid business mandate');
  survives(s,line);
  if(!same)expect(spoilt({expires:24})).toThrow('Invalid business mandate');
  for(let i=0;i<12&&!['effective','refused'].includes(one(s,2).status);i++){
   if(one(s,2).status==='expired')sign(s,{business:{id:2,month:month(s),action:'renew'}});
   play(s);
  }
  expect(month(s)).toBeGreaterThan(24);
  expect(one(s,2)).toMatchObject({status:'effective',terms:{[x.kind]:{expires:120}}});
  // The partner's desk opens with that date.
    while(x.desk(s)?.completed===undefined&&month(s)<40)play(s);
  play(s);
  if(line==='swapOffice'){sign(s,{entityOrders:[{id:2,month:month(s),action:'capitalize',amount:10000000}]});play(s);}
  sign(s,{entityOrders:[{id:2,month:month(s),action:'commit',amount:1000000}]});play(s);
  const opened=[...(s.entityBooks?.swaps??[]),...(s.entityBooks?.syndications??[]),...(s.entityBooks?.trusts??[])].find(d=>d.id===2);
  expect(opened).toMatchObject({expires:120});
  survives(s,line+' partner');
 });
});

/**
 * A swaps office no one capitalizes goes on paying its people and leaves its bill unpaid. What it owes above what
 * it has comes off the bank's other assets, and once these are gone the weight Treasury carries falls under nothing.
 */
describe('a swaps office left owing its bill for ten years',()=>{
 const c=swaps.catalog,{play,sign}=bench(swaps);
 function owing(){
  const s=swaps.newGame(setup);
  play(s);sign(s,{business:{id:1,month:1,action:'launch',terms:{line:'swapOffice',route:{...swapRoute,producers:3},swap}}});play(s,9);
  sign(s,{business:{id:1,month:10,action:'renew'}});play(s);
  sign(s,{entityOrders:[{id:1,month:11,action:'capitalize',amount:swapRoute.platformCents+15000000}]});play(s);
  sign(s,{entityOrders:[{id:1,month:12,action:'commit',amount:swapRoute.platformCents}]});play(s);
  return s;
 }
 // 2026-12-25, Stage 34, repair 4 (the owner): what the office owes is back in the bank's risk-weighted assets, so Treasury's row no longer
 // falls below nothing, as it did here for more than 48 months. What the repair promises is held in its place: no row is ever below nothing.
 it('loads every month, the accounts by line still tie, and no row is ever below nothing',()=>{
  let s=owing();const debts:number[]=[];
  while(month(s)<132){
   play(s);
   if(month(s)%12===0)s=swaps.load(swaps.save(s));else expect(businessProblem(c,s)).toBeNull();
   debts[month(s)-1]=Math.max(0,-classTotal(c,need(s.entityBooks?.children[0]).ledger.balances,'equity'));
  }
  const rows=(m:number)=>unpack(c,need(s.management.history[m])),treasury=(m:number)=>need(rows(m).find(r=>r.line==='alm'));
  // It is still the scene meant: for years Treasury's row would be below nothing without what the office owes. With it, every row stands at nothing or above.
  expect(debts.filter((owed,m)=>treasury(m).rwa-owed<0).length).toBeGreaterThan(48);
  for(let m=13;m<132;m++)expect(rows(m).filter(r=>r.capital<0||r.rwa<0),String(m)).toEqual([]);
  const child=need(s.entityBooks?.children[0]),last=need(s.entityBooks?.swaps?.[0]?.history.at(-1));
  expect(-Number(child.ledger.balances[leafOf(c.chart,c.roles.accruedExpenses)])).toBe(last.unpaid);
  // No row is given a cost for having less than nothing at risk, in either allocation, and the costs are all given out.
  for(const method of ['revenue','rwa'] as const){
   const all=allocate(rows(131),method),pools=all.filter(r=>r.driver==='overhead');
   expect(all.filter(r=>!r.driver).every(r=>r.overhead>=0)).toBe(true);
   expect(all.reduce((n,r)=>n+r.overhead,0)).toBe(0);
   expect(pools.length).toBeGreaterThan(0);
   // With capital at risk again, Treasury has a return on it; below nothing it had none.
   expect(need(swaps.profitability(s,{method,span:'month'}).health.find(r=>r.name==='alm')).raroc).toBeGreaterThan(0);
  }
  // Less than nothing is refused in any row, whatever the office owes.
  const owed=Math.max(0,-classTotal(c,child.ledger.balances,'equity')),h=need(s.management.history.at(-1));
  expect(owed).toBeGreaterThan(1000);
  expect(treasury(131).rwa).toBeGreaterThan(0);
  const alter=(line:string,rwa:number)=>{
   const x=swaps.load(swaps.save(s)),row=need(x.management.history.at(-1)),i=row.keys.findIndex(k=>k.split('/')[1]===line),at=i*19+12;
   const data=[...row.data],pos=data.findIndex((v,j)=>j%2===0&&v>=at);
   if(data[pos]===at)data[pos+1]=rwa;else data.splice(pos,0,at,rwa);
   row.data=Float64Array.from(data);
   expect(need(unpack(c,row)[i]).rwa).toBe(rwa);
   return managementProblem(c,x,false,false);
  };
  expect(h.keys.some(k=>k.split('/')[1]==='alm')).toBe(true);
  expect(alter('alm',treasury(131).rwa)).toBeNull();
  expect(alter('alm',-1000)).toBe('Invalid management dimension');
  expect(alter('legacy',-1000)).toBe('Invalid management dimension');
 });
});
