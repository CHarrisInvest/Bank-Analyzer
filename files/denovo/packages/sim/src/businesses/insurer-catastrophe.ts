import type {EngineParts} from '../game/month/parts';
import type {GameState} from '../game/state';
import type {Desk} from './insurer';
import type {Pair} from './insurer-book';

/**
 * What each storm of the month will cost a company's policyholders, and the first estimate of it, cents. A
 * month that draws nothing, in a projection or a given economy, meets none.
 * No storm is drawn yet: that is unit D's part of Stage 29, and this is where its losses enter the month
 * (`claimsOf` books them, `insurer-cover.ts` cedes them, and a close keeps them).
 */
export function stormsOf(_parts:EngineParts,_s:GameState,_d:Desk,_month:number,_draws:boolean):Pair[]{
 return [];
}
