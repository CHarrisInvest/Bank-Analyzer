import type {ControlMode,ServicePolicy} from '@denovo/config';
import type {Catalog} from '../bank/catalog';
import type {ChangeEntry,GameState} from '../game/state';
import {handedTo as underwritersHanded} from './capital-markets';
import {handedTo as communityHanded} from './community';
import {handedTo as servicesHanded} from './data-services';
import {handedTo as insurersHanded} from './insurer';
import {handedTo as trustsHanded} from './securitization';
import {keptOf} from '../game/kept';
import type {Desk as ServiceDesk,OwnTerms,ServiceClose} from './service';
import {handedTo as swapsHanded} from './swaps';
import {handedTo as syndicationsHanded} from './syndications';
import {handedTo as closingsHanded} from './title-company';
import {carry,differ,laid,pick,rest,type Own} from './own-terms';
import type {BoxBook} from './treasury';

/**
 * Who decides on a business when staffing changes hands (26 §1: no reset). One rule for every line. A policy or a
 * department head works inside the player's terms, and may have set some of them closer: fewer people, a dearer
 * price, a slower pace, a review the player had left out. Taken back by hand, a desk goes on with what was in force
 * at its last close, and the terms the player had signed stand for the rest. It is worked out from the last close
 * alone, so that staffing taken back and given away again before the month is played leaves nothing behind.
 *
 * A service desk, an office's safe boxes, a title company and an insurer keep the player's own beside that, term by term.
 * By hand each term is what the player signed, in that month or since, or what was in force. Their own figure of a term they have
 * not signed waits beside it until they sign that term, a rule decides again, or the desk closes: an order that names one
 * term changes that term and no other. What an order names is what it says otherwise than it was shown.
 */
type Mode=ControlMode;
interface Desk {own?:Own;history?:readonly {policy?:{mode:Mode};own?:Own}[];exit?:number|undefined;policy:{mode:Mode};pending?:{policy?:{mode:Mode}|undefined}|undefined}
/** Whether staffing is by hand for the coming month and was not in the last one played. */
export const takenBack=(s:Pick<GameState,'settings'|'decisions'>)=>s.settings.modes.staffing==='manual'&&!!s.decisions&&s.decisions.modes.staffing!=='manual';

export const LINES=['syndications','underwriters','insurers','communities','titleCompanies','dataServices','swaps','trusts'] as const;
export type Line=(typeof LINES)[number];
/** A desk's terms once `mode` decides: its standing ones, or those of an order. */
export function handed(c:Catalog,s:GameState,line:Line,d:Desk,mode:Mode,terms?:{mode:Mode}):{mode:Mode}{
 const f={syndications:syndicationsHanded,underwriters:underwritersHanded,insurers:insurersHanded,communities:communityHanded,titleCompanies:closingsHanded,
  dataServices:(_c:Catalog,_s:GameState,x:never,m:Mode,t?:never)=>servicesHanded(x,m,t),swaps:swapsHanded,trusts:trustsHanded}[line] as unknown as (c:Catalog,s:GameState,d:Desk,mode:Mode,terms?:{mode:Mode})=>{mode:Mode};
 return f(c,s,d,mode,terms);
}
const edit=(s:GameState,f:(line:Line,d:Desk)=>Desk)=>{
 const books=s.entityBooks;
 if(!books)return;
 const changed=LINES.filter(k=>books[k]).map(k=>[k,(books[k] as unknown as Desk[]).map(d=>f(k,d))]);
 if(changed.length)s.entityBooks={...books,...Object.fromEntries(changed)};
};
/** Staffing changed hands: every desk still at work follows. */
export function handOver(c:Catalog,s:GameState,mode:Mode){
 edit(s,(line,d)=>d.exit!==undefined?d:{...d,policy:handed(c,s,line,d,mode)});
}
/** What a title company or an insurer keeps of the player's own terms for a month by hand, beside those in force: read before its order is made the hand's. */
function companyOwn(c:Catalog,s:GameState,line:Line,d:Desk):Own|undefined{
 const h=d.history?.at(-1),asked=d.pending?.policy;
 if(!h?.policy||d.exit!==undefined||(takenBack(s)?'manual':(asked??d.policy).mode)!=='manual')return undefined;
 const named=asked?differ(handed(c,s,line,d,asked.mode),asked):[];
 return some(h.policy.mode==='manual'?rest(h.own,named):rest(pick(h.policy,differ(h.policy,handed(c,s,line,d,'manual'))),named));
}
/**
 * An order that names a policy, signed in the month staffing is taken back by hand, is the hand's: its bounds, and inside them what is in force.
 * As the month opens, before its decisions are set. Gives the lines of the change list that name what was kept from a rule: those terms, and no other.
 */
export function followHand(c:Catalog,s:GameState):ChangeEntry[]{
 const {services,boxes}=s.entityBooks??{},rows:ChangeEntry[]=[];
 const says=(control:string,own:Own|undefined,now:object)=>{
  const kept=Object.entries(pick(now,Object.keys(own??{})));
  if(kept.length)rows.push({month:s.meta.monthIndex,area:'staffing',mode:'manual',kind:'action',control:'business.'+control,to:'Kept by hand: '+kept.map(([k,x])=>k+' '+String(x)).join(', '),unit:'text'});
 };
 edit(s,(line,d)=>{
  const own=line==='titleCompanies'||line==='insurers'?companyOwn(c,s,line,d):undefined;
  const next=takenBack(s)&&d.pending?.policy&&d.pending.policy.mode!=='manual'?{...d,pending:{...d.pending,policy:handed(c,s,line,d,'manual',d.pending.policy)}}:d;
  if(!own)return next;
  if(d.history?.at(-1)?.policy?.mode!=='manual')says((line==='insurers'?'insurer.':'titleCompany.')+String((d as {id?:number}).id),own,next.pending?.policy??next.policy);
  return {...next,own};
 });
 for(const d of services?.desks??[]){
  const now=termsByHand(s,d),own=ownAfter(s,d,now),line=s.businesses.cases.find(b=>b.id===d.id)?.terms.line??d.pool;
  Object.assign(d,now);
  if(own&&d.history.at(-1)?.policy.mode!=='manual'){
   says(line+'.service',own.policy,d.policy);says('treasury.modules',own.terms,d.terms??{});
   says('ownCards.terms',own.issuing,d.issuing??{});says(line+'.brokerage',own.brokerage,d.brokerage??{});
  }
  if(own)d.own=own;else delete d.own;
 }
 for(const b of boxes??[]){
  const terms=boxTermsByHand(s,b);
  if(terms.mode==='manual'&&terms!==b.terms){b.own=b.terms.rent;says('boxes',{rent:b.own},terms);}
  else if(terms.mode!=='manual'||rentSigned(s,b))delete b.own;
  b.terms=terms;
 }
 return rows;
}
/** What a rule holds against taking on more in a month, by what the last close found: a finding of the card processor's, or trouble among the lenders, borrowers or banks it lends to. By hand it is the player's to judge. */
export function ruleHolds(last:Pick<ServiceClose,'merchant'|'ndfi'|'abl'|'warehouse'|'interbank'>|undefined):boolean{
 const {merchant,ndfi,abl,warehouse,interbank}=last??{},lent=ndfi??abl;
 return !!(merchant?.finding||lent&&(lent.deficiency||lent.charged||lent.blocked||lent.late)||warehouse&&(warehouse.deficiency||warehouse.charged||warehouse.pending)||interbank&&(interbank.impaired||interbank.blocked));
}
type Terms=Pick<ServiceDesk,'terms'|'issuing'|'brokerage'>;
const CLIENTS=['terms','issuing','brokerage'] as const;
const KINDS=['policy',...CLIENTS] as const;
const some=<T extends object>(x:T):T|undefined=>Object.keys(x).length?x:undefined;
type Signing=Pick<GameState,'settings'|'decisions'|'changes'|'meta'|'businesses'>;
/** The terms of a service desk that the month's orders are seen to name, by what they replaced (`kept.ts`): `issuing.tier`. */
export function seenSigned(s:Pick<GameState,'settings'|'decisions'|'changes'>,d:ServiceDesk):string[]{
 const kept=keptOf(s,'service',d.id),desk=keptOf(s,'desk',d.id),out:string[]=[];
 const add=(k:(typeof KINDS)[number],was:object|undefined,now:object|undefined)=>{if(now)out.push(...differ(was??{},now).map(x=>k+'.'+x));};
 // One desk given to another to decide by its own order is set beside what it would then have had.
 if(kept){add('policy',kept.policy.mode===d.policy.mode?kept.policy:standing(s,{...d,policy:kept.policy},d.policy.mode,false),d.policy);add('issuing',kept.issuing,d.issuing);add('brokerage',kept.brokerage,d.brokerage);}
 if(desk)add('terms',desk.terms,d.terms);
 return out;
}
/** All that they name: a term may be signed at the very figure it stood at. */
export const signedTerms=(s:Pick<GameState,'settings'|'decisions'|'changes'>,d:ServiceDesk):string[]=>[...new Set([...seenSigned(s,d),...(keptOf(s,'service',d.id)?.said??[]),...(keptOf(s,'desk',d.id)?.said??[])])];
const of=(signed:readonly string[],kind:(typeof KINDS)[number])=>signed.filter(x=>x.startsWith(kind+'.')).map(x=>x.slice(kind.length+1));
/** What a desk still keeps of the player's own terms of a kind: those no order of the month names. */
export const ownLeft=(s:Pick<GameState,'settings'|'decisions'|'changes'>,d:ServiceDesk,k:(typeof KINDS)[number]):Own=>rest(d.own?.[k],of(signedTerms(s,d),k));
/**
 * What a service desk offers its clients (sweeps and a concession, the card terms, a broker's) once it is taken back by hand: what
 * was in force at its last close, until the player says otherwise. Once a rule decides on it again, the player's own terms, which
 * the desk kept beside them (`own`): the rule works inside those, and what an earlier one had done to them is not done twice. Read by
 * the screens for the month to come, and set as that month opens, so that staffing given away again before then leaves the desk as it
 * was. What an order of the month itself names stands as signed. Nothing where nothing else is in force than the desk has.
 */
export function termsByHand(s:Signing,d:ServiceDesk):Terms{
 const h=d.history.at(-1),out:{-readonly [K in keyof Terms]:Terms[K]}={};
 if(d.exit!==undefined||!h)return out;
 const signed=signedTerms(s,d),put=<K extends keyof Terms>(k:K,now:Own|undefined)=>{
  const terms=d[k],next=terms&&now&&laid(terms,rest(now,of(signed,k)));
  if(terms&&next&&differ(terms,next).length)out[k]=next;
 };
 if(d.policy.mode!=='manual')for(const k of CLIENTS)put(k,d.own?.[k]);
 if(d.policy.mode!=='manual'||!takenBack(s)||h.policy.mode==='manual')return out;
 // No sweeps where the service itself was not at work, or another of the desk's stood still, are none a rule had stopped.
 const swept=!!h.modules?.some(id=>d.modules?.some(m=>m.id===id&&m.name==='sweep'))&&!(!h.operational&&d.modules?.some(m=>s.businesses.cases.some(b=>b.id===m.id&&b.status==='suspended'))),{terms}=h;
 if(d.terms&&terms&&h.authority)put('terms',{concession:Math.min(d.terms.concession,terms.concession),...(swept?{fraction:Math.min(d.terms.fraction,terms.fraction)}:{})});
 if(h.issuing)put('issuing',{...h.issuing.policy});
 if(h.wealth?.broker)put('brokerage',{...h.wealth.broker.policy});
 return out;
}
/** The player's own terms that the desk keeps beside those in force by hand (`now`), as the month opens; nothing where they are the same. */
function ownAfter(s:GameState,d:ServiceDesk,now:Terms):OwnTerms|undefined{
 const h=d.history.at(-1),signed=signedTerms(s,d);
 if(d.exit!==undefined||!h||d.policy.mode!=='manual')return undefined;
 // By hand already, each goes on until the player signs it. Taken by hand now, they are what the desk had.
 if(h.policy.mode==='manual')return some(Object.fromEntries(KINDS.flatMap(k=>{const own=some(ownLeft(s,d,k));return own?[[k,own]]:[];})));
 if(!takenBack(s))return undefined;
 const held=unsigned(s,d,'manual'),policy=differ(h.policy,held).filter(k=>k!=='producers'&&!of(signed,'policy').includes(k)&&!differ(held,d.policy).includes(k));
 const own:Record<string,Own|undefined>={policy:some(pick(h.policy,policy)),...Object.fromEntries(CLIENTS.map(k=>[k,d[k]&&now[k]&&some(pick(d[k],differ(d[k],now[k])))]))};
 return some(Object.fromEntries(Object.entries(own).filter(([,x])=>x)));
}
/** Whether an order of this month names the rent of an office's boxes. */
function rentSigned(s:Pick<GameState,'changes'|'meta'>,b:Pick<BoxBook,'terms'|'changed'>):boolean{
 if(b.changed!==s.meta.monthIndex)return false;
 const kept=keptOf(s,'boxes',b.terms.office);
 return !kept?.contract||!!kept.said||kept.contract.terms.rent!==b.terms.rent;
}
/** The rent of an office's safe boxes, by the same rule. */
export function boxTermsByHand(s:Pick<GameState,'settings'|'decisions'|'meta'|'changes'>,b:Pick<BoxBook,'terms'|'changed'|'history'|'own'>):BoxBook['terms']{
 const rent=b.terms.mode!=='manual'?b.own:takenBack(s)?Math.min(b.terms.rent,b.history.at(-1)?.rent??b.terms.rent):undefined;
 return rent===undefined||rent===b.terms.rent||rentSigned(s,b)?b.terms:{...b.terms,rent};
}
/** A service desk's policy once `mode` decides, by its last close alone, as if no order of the month named any of it. `stop`: a stop on taking on more stays. */
function standing(s:Pick<GameState,'settings'|'decisions'>,d:Pick<ServiceDesk,'policy'|'history'|'own'>,mode:Mode,stop:boolean):ServicePolicy{
 const h=d.history.at(-1);
 if(!h)return mode===d.policy.mode?d.policy:{...d.policy,mode,producers:null};
 if(h.policy.mode==='manual')return mode==='manual'?h.policy:{...laid(h.policy,d.own?.policy),mode,producers:null};
 return {...h.policy,mode,producers:null,...(mode==='manual'&&s.decisions?.staffingLean?{posture:'lean' as const}:{}),...(mode==='manual'&&stop?{growth:0}:{})};
}
/** The same as staffing now stands. */
export function unsigned(s:Pick<GameState,'settings'|'decisions'>,d:Pick<ServiceDesk,'policy'|'history'|'own'>,mode:Mode):ServicePolicy{
 const h=d.history.at(-1);
 return standing(s,d,mode,takenBack(s)&&!!h?.authority&&(h.policy.mode==='delegated'&&!h.growth||ruleHolds(d.history.at(-2))));
}
/**
 * A service desk's: it hires by the work in hand whoever decides, and an exact number of people is the player's alone. Taken by hand
 * with staffing, a lean posture and a stop on growth or on taking on more that a rule had put on it stay. A desk the player takes by
 * hand by itself is offered the pace it had before its rule held it: that is how its page says it may take on more again. Given to a
 * rule, it has the pace and posture it was run on before. What the month's orders name stands as signed, whoever decides: `terms`,
 * where an order says them now.
 */
export function serviceHanded(s:Pick<GameState,'settings'|'decisions'|'changes'>,d:ServiceDesk,mode:Mode,terms:ServicePolicy=d.policy):ServicePolicy{
 if(mode===terms.mode)return terms;
 const signed=of(signedTerms(s,d),'policy'),kept=keptOf(s,'service',d.id)?.policy;
 if(terms!==d.policy)signed.push(...differ(serviceHanded(s,d,terms.mode),terms));
 const out=carry(unsigned(s,{...d,policy:kept??d.policy},mode),terms,signed);
 return {...out,mode,...(mode==='manual'?{}:{producers:null})};
}
