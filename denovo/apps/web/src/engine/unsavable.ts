/** A position the game would refuse to open again. No save of it is written: it would take the place of one that opens. */
const NAME = 'UnsavablePosition';

export function unsavable(found: string): Error {
  return Object.assign(new Error(`This position cannot be saved: the game could not open a save of it again. The check found this: ${found}.`), { name: NAME });
}

/** Known by its name: the engine's worker sends an error as its name and its words. */
export const isUnsavable = (error: unknown): error is Error => error instanceof Error && error.name === NAME;
