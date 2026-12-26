/** What the people of a launch cost and can do on these terms (`Engine.familyTeam`), for the family that asks: null while it is worked out, and where the line is of another family. */
import type { BusinessTerms } from '@denovo/config';
import type { FamilyTeam } from '@denovo/sim';
import { useAsk } from '../../state/use-ask';

export type TeamOf<F extends FamilyTeam['family']> = Extract<FamilyTeam, { family: F }>;
export function useFamilyTeam<F extends FamilyTeam['family']>(family: F, terms: BusinessTerms): TeamOf<F> | null {
  const team = useAsk<FamilyTeam | null>((engine) => engine.familyTeam(terms) as Promise<FamilyTeam | null>, JSON.stringify(terms), 0).value;
  return team?.family === family ? (team as TeamOf<F>) : null;
}
