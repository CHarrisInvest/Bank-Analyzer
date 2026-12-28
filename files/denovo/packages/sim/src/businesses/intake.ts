import type {BusinessCase} from '@denovo/config';
import type {Catalog} from '../bank/catalog';
import type {GameState} from '../game/state';
import {stopsOf as communityStops} from './community';
import {stopsOf as underwritersStop} from './capital-markets';
import {servicesBehind} from './data-services';
import {found,type Finding} from './findings';
import {stopsOf as insurerStops} from './insurer';
import {stopsOf as trustsStop} from './securitization';
import {profile} from './powers';
import {stopsOf as swapsStop} from './swaps';
import {stopsOf as syndicationsStop} from './syndications';
import {stopsOf as closingsStop} from './title-company';

/** What is bound to stop a business from taking anything on at the coming lock, by what is known and signed now: each line's own rule, the one its lock asks. */
export function stopsOf(c:Catalog,s:GameState,b:Pick<BusinessCase,'id'|'terms'>):Finding[]{
 const {terms:t,id}=b;
 return [...new Set([...(t.community?communityStops(c,s,id):[]),...(t.underwriter?underwritersStop(c,s,id):[]),...(t.insurer?insurerStops(c,s,id):[]),...(t.arranger?trustsStop(c,s,id):[]),
  ...(t.swap?swapsStop(c,s,id):[]),...(t.syndication?syndicationsStop(c,s,id):[]),...(t.titleCompany?closingsStop(c,s,id):[]),...(t.dataServices?found({unpaid:servicesBehind(s,id)}):[])])];
}
export const wouldStop=(c:Catalog,s:GameState,b:Pick<BusinessCase,'id'|'terms'>):boolean=>stopsOf(c,s,b).length>0;
/** What a desk is ordered to take on in the coming month: it is lost if the lock stops the desk. */
function takesOn(s:GameState,id:number){
 const e=s.entityBooks,of=<T extends {id:number}>(xs:T[]|undefined)=>xs?.find(d=>d.id===id);
 return !!(of(e?.communities)?.pending?.takes?.length||of(e?.underwriters)?.pending?.takes?.length||of(e?.swaps)?.pending?.tickets?.length||of(e?.trusts)?.pending?.issue);
}
/** Whether the line an add-on is part of has an order of its own for the month, which would end it or leave it unsettled. */
export function hostGoing(c:Catalog,s:GameState,b:Pick<BusinessCase,'terms'>):boolean{
 const {addonOf}=profile(c,b.terms.line);
 return !!addonOf&&s.businesses.cases.some(x=>x.terms.line===addonOf&&x.status==='effective'&&(!!x.pending||hostGoing(c,s,x)));
}
/** Whether the approval of an add-on is renewed in a month in which the business it is part of has an order that ends it: the lock would let the renewal lapse. */
export function renewedInVain(c:Catalog,s:GameState){
 return s.businesses.cases.some(b=>b.pending==='renew'&&hostGoing(c,s,b));
}
/** Whether a restart, or something new to take on, signed for the month would come to nothing at the lock: asked of each order, and of whatever is signed after it. */
export function undone(c:Catalog,s:GameState){
 return s.businesses.cases.some(b=>(b.pending==='restart'||b.status==='effective'&&!b.pending&&takesOn(s,b.id))&&wouldStop(c,s,b)||b.pending==='restart'&&hostGoing(c,s,b));
}
