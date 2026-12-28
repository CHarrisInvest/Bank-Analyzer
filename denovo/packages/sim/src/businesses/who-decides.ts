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
import {brokerSays} from './brokerage';
import {issueSays} from './issuing';
import type {BoxBook} from './treasury';

/**
 * Who decides on a business when staffing changes hands (26 §1: no reset). One rule for every line. A policy or a
 * department head works inside the player's terms, and may have set some of them closer: fewer people, a dearer
 * price, a slower pace, a review the player had left out. Taken back by hand, a desk goes on with what was in force
 * at its last close, and the terms the player had signed stand for the rest. It is worked out from the last close
 * alone, so that staffing taken back and given away again before the month is played leaves nothing behind.
 */
type Mode=ControlMode;
interface Desk {exit?:number|undefined;policy:{mode:Mode};pending?:{policy?:{mode:Mode}|undefined}|undefined}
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
/**
 * An order that names a policy, signed in the month staffing is taken back by hand, is the hand's: its bounds, and inside them what is in force.
 * A service desk goes on with what was in force, its own terms kept beside it until the player signs others or a rule decides again.
 * As the month opens, before its decisions are set. Gives the lines of the change list that name what was kept.
 */
export function followHand(c:Catalog,s:GameState):ChangeEntry[]{
 if(takenBack(s))edit(s,(line,d)=>d.pending?.policy&&d.pending.policy.mode!=='manual'?{...d,pending:{...d.pending,policy:handed(c,s,line,d,'manual',d.pending.policy)}}:d);
 const {services,boxes}=s.entityBooks??{},rows:ChangeEntry[]=[];
 const says=(control:string,what:string)=>rows.push({month:s.meta.monthIndex,area:'staffing',mode:'manual',kind:'action',control:'business.'+control,to:'Kept by hand: '+what,unit:'text'});
 for(const d of services?.desks??[]){
  const now=termsByHand(s,d),own=ownAfter(s,d,now);
  if(own&&!d.own){
   const line=s.businesses.cases.find(b=>b.id===d.id)?.terms.line??d.pool,{terms,issuing,brokerage}=now;
   if(own.policy)says(line+'.service',`at most ${d.policy.growth} new customers a month, ${d.policy.posture} team`);
   if(own.terms&&terms)says('treasury.modules',`Service terms → ${d.history.at(-1)?.modules?.length??0} modules, ${terms.sweep} ${terms.fraction}, concession ${terms.concession}`);
   if(own.issuing&&issuing)says('ownCards.terms',issueSays(issuing));
   if(own.brokerage&&brokerage)says(line+'.brokerage',brokerSays(brokerage));
  }
  Object.assign(d,now);
  if(own)d.own=own;else delete d.own;
 }
 for(const b of boxes??[]){
  const terms=boxTermsByHand(s,b),hand=b.terms.mode==='manual'&&b.changed!==s.meta.monthIndex;
  if(hand&&terms!==b.terms){b.own=b.terms.rent;says('boxes',`Office ${terms.office} → ${terms.capacity} boxes at ${terms.rent} cents, 0 released`);}
  else if(!hand)delete b.own;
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
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
/** Whether an order of this month sets these terms itself: they stand as signed. */
function signed(s:Pick<GameState,'changes'|'meta'>,d:ServiceDesk,k:(typeof CLIENTS)[number]):boolean{
 if(k==='terms')return d.changed===s.meta.monthIndex;
 const kept=keptOf(s,'service',d.id);
 return !!kept&&(!!kept.said||!same(kept[k],d[k]));
}
/**
 * What a service desk offers its clients (sweeps and a concession, the card terms, a broker's) once it is taken back by hand: what
 * was in force at its last close, until the player says otherwise. Once a rule decides on it again, the player's own terms, which
 * the desk kept beside them (`own`): the rule works inside those, and what an earlier one had done to them is not done twice. Read by
 * the screens for the month to come, and set as that month opens, so that staffing given away again before then leaves the desk as it
 * was. What an order of the month itself says stands as signed. Nothing where nothing else is in force than the desk has.
 */
export function termsByHand(s:Pick<GameState,'settings'|'decisions'|'changes'|'meta'|'businesses'>,d:ServiceDesk):Terms{
 const h=d.history.at(-1),out:{-readonly [K in keyof Terms]:Terms[K]}={};
 if(d.exit!==undefined||!h)return out;
 if(d.policy.mode!=='manual')return Object.fromEntries(CLIENTS.filter(k=>d.own?.[k]&&!signed(s,d,k)).map(k=>[k,d.own?.[k]]));
 if(!takenBack(s)||h.policy.mode==='manual')return out;
 // No sweeps where the service itself was not at work, or another of the desk's stood still, are none a rule had stopped.
 const swept=!!h.modules?.some(id=>d.modules?.some(m=>m.id===id&&m.name==='sweep'))&&!(!h.operational&&d.modules?.some(m=>s.businesses.cases.some(b=>b.id===m.id&&b.status==='suspended'))),{terms}=h;
 if(d.terms&&terms&&h.authority&&!signed(s,d,'terms')){
  const now={...d.terms,concession:Math.min(d.terms.concession,terms.concession),fraction:swept?Math.min(d.terms.fraction,terms.fraction):d.terms.fraction};
  if(!same(now,d.terms))out.terms=now;
 }
 if(d.issuing&&h.issuing&&!signed(s,d,'issuing'))out.issuing={...h.issuing.policy};
 if(d.brokerage&&h.wealth?.broker&&!signed(s,d,'brokerage'))out.brokerage={...h.wealth.broker.policy};
 return out;
}
/** The player's own terms that the desk keeps beside those in force by hand (`now`), as the month opens; nothing where they are the same. */
function ownAfter(s:GameState,d:ServiceDesk,now:Terms):OwnTerms|undefined{
 const h=d.history.at(-1),{own}=d;
 if(d.exit!==undefined||!h||d.policy.mode!=='manual')return undefined;
 const again=h.policy.mode==='manual',kept=again?null:serviceHanded(s,{policy:h.policy,history:d.history},'manual');
 // By hand already, they go on until the player signs others. Taken by hand now, they are what the desk had.
 const terms=again?CLIENTS.filter(k=>own?.[k]&&!signed(s,d,k)).map(k=>[k,own?.[k]]):CLIENTS.filter(k=>now[k]&&!same(now[k],d[k])).map(k=>[k,d[k]]);
 const policy=again?(same(d.policy,h.policy)?own?.policy:undefined):takenBack(s)&&kept&&same(d.policy,kept)&&(kept.growth!==h.policy.growth||kept.posture!==h.policy.posture)?h.policy:undefined;
 return terms.length||policy?{...Object.fromEntries(terms),...(policy?{policy}:{})}:undefined;
}
/** The rent of an office's safe boxes, by the same rule. */
export function boxTermsByHand(s:Pick<GameState,'settings'|'decisions'|'meta'>,b:Pick<BoxBook,'terms'|'changed'|'history'|'own'>):BoxBook['terms']{
 const rent=b.history.at(-1)?.rent;
 if(b.changed===s.meta.monthIndex)return b.terms;
 if(b.terms.mode!=='manual')return b.own===undefined?b.terms:{...b.terms,rent:b.own};
 return takenBack(s)&&rent!==undefined&&rent<b.terms.rent?{...b.terms,rent}:b.terms;
}
/**
 * A service desk's: it hires by the work in hand whoever decides, and an exact number of people is the player's alone. Taken by hand
 * with staffing, a lean posture and a stop on growth or on taking on more that a rule had put on it stay. A desk the player takes by
 * hand by itself is offered the pace it had before its rule held it: that is how its page says it may take on more again. Given to a
 * rule, it has the pace and posture it was run on before.
 */
export function serviceHanded(s:Pick<GameState,'settings'|'decisions'>,d:Pick<ServiceDesk,'policy'|'history'|'own'>,mode:Mode,terms:ServicePolicy=d.policy):ServicePolicy{
 if(mode===terms.mode)return terms;
 const h=d.history.at(-1),was=h?.policy.mode;
 const held=!!h?.authority&&was!=='manual'&&(was==='delegated'&&!h.growth||ruleHolds(d.history.at(-2)));
 const byHand=(p:ServicePolicy,stop:boolean):ServicePolicy=>({...p,mode:'manual',producers:null,...(h&&was!=='manual'&&s.decisions?.staffingLean?{posture:'lean' as const}:{}),...(stop?{growth:0}:{})});
 const byRule=(p:ServicePolicy,m:Mode):ServicePolicy=>({...(was==='manual'&&d.own?.policy&&same(p,h?.policy)?d.own.policy:p),mode:m,producers:null});
 // Handed back before the month is played: the terms it was run on.
 if(mode==='manual')return h&&was==='manual'&&same(byRule(h.policy,terms.mode),terms)?h.policy:byHand(terms,held&&takenBack(s));
 return byRule(h&&was!=='manual'&&[held,false].some(stop=>same(byHand(h.policy,stop),terms))?h.policy:terms,mode);
}
