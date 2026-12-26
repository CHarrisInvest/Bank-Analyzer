import type {BusinessCase} from '@denovo/config';
import type {Catalog} from '../bank/catalog';
import type {GameState} from '../game/state';
import {wouldStop as communityStops} from './community';
import {wouldStop as underwritersStop} from './capital-markets';
import {servicesBehind} from './data-services';
import {wouldStop as insurerStops} from './insurer';
import {wouldStop as trustsStop} from './securitization';
import {profile} from './powers';
import {wouldStop as swapsStop} from './swaps';
import {wouldStop as syndicationsStop} from './syndications';
import {wouldStop as closingsStop} from './title-company';

/** Whether the coming lock is bound to stop a business from taking anything on, by what is known and signed now: each line's own rule, the one its lock asks. */
export function wouldStop(c:Catalog,s:GameState,b:Pick<BusinessCase,'id'|'terms'>):boolean{
 const {terms:t,id}=b;
 return !!t.community&&communityStops(c,s,id)||!!t.underwriter&&underwritersStop(c,s,id)||!!t.insurer&&insurerStops(c,s,id)||!!t.arranger&&trustsStop(c,s,id)||
  !!t.swap&&swapsStop(c,s,id)||!!t.syndication&&syndicationsStop(c,s,id)||!!t.titleCompany&&closingsStop(c,s,id)||!!t.dataServices&&servicesBehind(s,id);
}
/** What a desk is ordered to take on in the coming month: it is lost if the lock stops the desk. */
function takesOn(s:GameState,id:number){
 const e=s.entityBooks,of=<T extends {id:number}>(xs:T[]|undefined)=>xs?.find(d=>d.id===id);
 return !!(of(e?.communities)?.pending?.takes?.length||of(e?.underwriters)?.pending?.takes?.length||of(e?.swaps)?.pending?.tickets?.length||of(e?.trusts)?.pending?.issue);
}
/** Whether the line an add-on is part of has an order of its own for the month, which would end it or leave it unsettled. */
function hostGoing(c:Catalog,s:GameState,b:Pick<BusinessCase,'terms'>):boolean{
 const {addonOf}=profile(c,b.terms.line);
 return !!addonOf&&s.businesses.cases.some(x=>x.terms.line===addonOf&&x.status==='effective'&&(!!x.pending||hostGoing(c,s,x)));
}
/** Whether a restart, or something new to take on, signed for the month would come to nothing at the lock: asked of each order, and of whatever is signed after it. */
export function undone(c:Catalog,s:GameState){
 return s.businesses.cases.some(b=>(b.pending==='restart'||b.status==='effective'&&!b.pending&&takesOn(s,b.id))&&wouldStop(c,s,b)||b.pending==='restart'&&hostGoing(c,s,b));
}
