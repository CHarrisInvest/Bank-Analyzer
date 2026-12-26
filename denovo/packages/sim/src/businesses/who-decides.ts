import type {ControlMode,ServicePolicy} from '@denovo/config';
import type {Catalog} from '../bank/catalog';
import type {GameState} from '../game/state';
import {handedTo as underwritersHanded} from './capital-markets';
import {handedTo as communityHanded} from './community';
import {handedTo as servicesHanded} from './data-services';
import {handedTo as insurersHanded} from './insurer';
import {handedTo as trustsHanded} from './securitization';
import type {Desk as ServiceDesk} from './service';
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
 if(takenBack(s))edit(s,(line,d)=>d.pending?.policy&&d.pending.policy.mode!=='manual'?{...d,pending:{...d.pending,policy:handed(c,s,line,d,'manual',d.pending.policy)}}:d);
}
/** A service desk's: it hires by the work in hand whoever decides. A lean posture or a stop on growth that a rule had put on it stays, and an exact number of people is the player's alone. */
export function serviceHanded(s:Pick<GameState,'decisions'>,d:Pick<ServiceDesk,'policy'|'history'>,mode:Mode,terms:ServicePolicy=d.policy):ServicePolicy{
 if(mode===terms.mode)return terms;
 const h=d.history.at(-1),was=h?.policy.mode;
 const byHand=(p:ServicePolicy):ServicePolicy=>({...p,mode:'manual',producers:null,...(h&&was!=='manual'&&s.decisions?.staffingLean?{posture:'lean' as const}:{}),...(was==='delegated'&&h?.authority&&!h.growth?{growth:0}:{})});
 if(mode==='manual')return byHand(terms);
 // Given away again before the month is played: the terms it was run on.
 return {...(h&&was!=='manual'&&JSON.stringify(byHand(h.policy))===JSON.stringify(terms)?h.policy:terms),mode,producers:null};
}
