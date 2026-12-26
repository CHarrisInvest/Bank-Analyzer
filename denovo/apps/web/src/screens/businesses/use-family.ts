/** What a family's screens read of the engine (`family-views.ts` of the simulation), told from every other family's by its name: null while it is read, and where the line is of another family. */
import type { BusinessTerms } from '@denovo/config';
import type { FamilyTeam, FamilyView } from '@denovo/sim';
import { useAsk } from '../../state/use-ask';
import { useView } from '../../state/use-view';

type Named = { readonly family: string };
/** The worker's answer is a promise of each family by itself, which no list of them is: it is read as one. */
const one = <T>(answer: Promise<unknown>) => answer as Promise<T | null>;
const only = <T extends Named, F extends T['family']>(value: T | null, family: F) => (value?.family === family ? (value as Extract<T, { readonly family: F }>) : null);

export const useFamilyView = <F extends FamilyView['family']>(id: number, family: F) => only(useView((engine) => one<FamilyView>(engine.familyView(id)), [id]), family);
/** Of a launch on these terms: what its people cost and can do. */
export const useFamilyTeam = <F extends FamilyTeam['family']>(terms: BusinessTerms, family: F) => only(useAsk((engine) => one<FamilyTeam>(engine.familyTeam(terms)), JSON.stringify(terms), 0).value, family);
