import {monthIndex} from '../core/ids';
import type {Rng} from '../core/rng';
import type {EngineParts} from '../game/month/parts';
import type {GameState} from '../game/state';
import type {Desk} from './insurer';
import type {Pair} from './insurer-book';
import {eventsOf,lossOf,missOf,strikesFor,type Event} from './insurer-storms';

/**
 * What each storm of the month will cost a company's policyholders, and the first estimate of it, cents.
 * `property` is a year's property premium in force by county, at standard rates. `struck` is what
 * strikes the nation, the month's one list: a storm that reaches none of its policies costs it nothing. Where
 * none is drawn for the nation, `events` draws what happens in its state, the same for every company there and
 * whatever it covers; `miss` how far each first estimate is
 * out. A month that draws nothing, in a projection or a given economy, meets none and expects their average instead.
 */
export function stormsOf(parts:EngineParts,_s:GameState,d:Desk,month:number,draws:{events:()=>Rng;miss:Rng;struck?:readonly Event[]|null}|null,property:(county:number)=>number):Pair[]{
 if(!draws||!d.book)return [];
 return (draws.struck??eventsOf(strikesFor(parts,d.book.counties,parts.calendar.monthOfYear(monthIndex(month))),draws.events())).flatMap(e=>{
  const cost=lossOf(parts.config,e,property);
  return cost?[[cost,Math.round(cost*missOf(parts.config,draws.miss.normal()))] as Pair]:[];
 });
}
