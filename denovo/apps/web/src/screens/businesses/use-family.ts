/** The view a family of businesses has of its own (`Engine.familyView`), for the family that asks: null while it is read, or where the business is not set up. */
import type { FamilyView } from '@denovo/sim';
import { useView } from '../../state/use-view';

export type ViewOf<F extends FamilyView['family']> = Extract<FamilyView, { family: F }>;
export function useFamily<F extends FamilyView['family']>(family: F, id: number): ViewOf<F> | null {
  const view = useView<FamilyView | null>((engine) => engine.familyView(id) as Promise<FamilyView | null>, [id]);
  return view?.family === family ? (view as ViewOf<F>) : null;
}
