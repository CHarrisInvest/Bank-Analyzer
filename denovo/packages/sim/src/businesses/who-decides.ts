import type {ControlMode,ServicePolicy} from '@denovo/config';
import type {Catalog} from '../bank/catalog';
import type {GameState} from '../game/state';
import {handedTo as underwritersHanded} from './capital-markets';
import {handedTo as communityHanded} from './community';
import {handedTo as servicesHanded} from './data-services';
import {handedTo as insurersHanded} from './insurer';
import {handedTo as trustsHanded} from './securitization';
import {keptOf} from '../game/kept';
import type {Desk as ServiceDesk,ServiceClose} from './service';
import {handedTo as swapsHanded} from './swaps';
import {handedTo as syndicationsHanded} from './syndications';
import {handedTo as closingsHanded} from './title-company';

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
/** An order that names a policy, signed in the month staffing is taken back by hand, is the hand's: its bounds, and inside them what is in force. As the month opens, before its decisions are set. */
export function followHand(c:Catalog,s:GameState){
 if(!takenBack(s))return;
 edit(s,(line,d)=>d.pending?.policy&&d.pending.policy.mode!=='manual'?{...d,pending:{...d.pending,policy:handed(c,s,line,d,'manual',d.pending.policy)}}:d);
 const {services,boxes}=s.entityBooks??{};
 for(const d of services?.desks??[])Object.assign(d,termsByHand(s,d));
 for(const b of boxes??[])b.terms=boxTermsByHand(s,b);
}
/** What a rule holds against taking on more in a month, by what the last close found: a finding of the card processor's, or trouble among the lenders, borrowers or banks it lends to. By hand it is the player's to judge. */
export function ruleHolds(last:Pick<ServiceClose,'merchant'|'ndfi'|'abl'|'warehouse'|'interbank'>|undefined):boolean{
 const {merchant,ndfi,abl,warehouse,interbank}=last??{},lent=ndfi??abl;
 return !!(merchant?.finding||lent&&(lent.deficiency||lent.charged||lent.blocked||lent.late)||warehouse&&(warehouse.deficiency||warehouse.charged||warehouse.pending)||interbank&&(interbank.impaired||interbank.blocked));
}
type Terms=Pick<ServiceDesk,'terms'|'issuing'|'brokerage'>;
/**
 * What a service desk offers its clients (sweeps and a concession, the card terms, a broker's) once it is taken back by hand: what
 * was in force at its last close, until the player says otherwise. Read by the screens for the month to come, and set as that month
 * opens, so that staffing given away again before then leaves the player's own terms as they were. What an order of the month
 * itself says stands as signed. Nothing where nothing else is in force than the player has set.
 */
export function termsByHand(s:Pick<GameState,'settings'|'decisions'|'changes'|'meta'|'businesses'>,d:ServiceDesk):Terms{
 const h=d.history.at(-1);
 if(!takenBack(s)||d.exit!==undefined||d.policy.mode!=='manual'||!h||h.policy.mode==='manual')return {};
 const kept=keptOf(s,'service',d.id),signed=(k:'issuing'|'brokerage')=>!!kept&&(!!kept.said||JSON.stringify(kept[k])!==JSON.stringify(d[k]));
 const swept=!!h.modules?.some(id=>d.modules?.some(m=>m.id===id&&m.name==='sweep')),{terms}=h,out:{-readonly [K in keyof Terms]:Terms[K]}={};
 if(d.terms&&terms&&h.authority&&d.changed!==s.meta.monthIndex){
  // No sweeps where the service itself was not at work are none a rule had stopped.
  const now={...d.terms,concession:Math.min(d.terms.concession,terms.concession),fraction:swept?Math.min(d.terms.fraction,terms.fraction):d.terms.fraction};
  if(now.concession!==d.terms.concession||now.fraction!==d.terms.fraction)out.terms=now;
 }
 if(d.issuing&&h.issuing&&!signed('issuing'))out.issuing={...h.issuing.policy};
 if(d.brokerage&&h.wealth?.broker&&!signed('brokerage'))out.brokerage={...h.wealth.broker.policy};
 return out;
}
/** The rent of an office's safe boxes, by the same rule. */
export function boxTermsByHand(s:Pick<GameState,'settings'|'decisions'|'meta'>,b:Pick<NonNullable<NonNullable<GameState['entityBooks']>['boxes']>[number],'terms'|'changed'|'history'>):typeof b.terms{
 const rent=b.history.at(-1)?.rent;
 return takenBack(s)&&b.terms.mode==='manual'&&b.changed!==s.meta.monthIndex&&rent!==undefined&&rent<b.terms.rent?{...b.terms,rent}:b.terms;
}
/** A service desk's: it hires by the work in hand whoever decides. A lean posture, a stop on growth or on taking on more that a rule had put on it stays, and an exact number of people is the player's alone. */
export function serviceHanded(s:Pick<GameState,'decisions'>,d:Pick<ServiceDesk,'policy'|'history'>,mode:Mode,terms:ServicePolicy=d.policy):ServicePolicy{
 if(mode===terms.mode)return terms;
 const h=d.history.at(-1),was=h?.policy.mode;
 const byHand=(p:ServicePolicy):ServicePolicy=>({...p,mode:'manual',producers:null,...(h&&was!=='manual'&&s.decisions?.staffingLean?{posture:'lean' as const}:{}),...(h?.authority&&was!=='manual'&&(was==='delegated'&&!h.growth||ruleHolds(d.history.at(-2)))?{growth:0}:{})});
 if(mode==='manual')return byHand(terms);
 // Given away again before the month is played: the terms it was run on.
 return {...(h&&was!=='manual'&&JSON.stringify(byHand(h.policy))===JSON.stringify(terms)?h.policy:terms),mode,producers:null};
}
