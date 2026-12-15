import type { Engine, GameState } from '../src/index';

/** Takes a bank's equity away, owing it instead as another liability: its books tie and its tier 1 is gone. */
export function wipe(game: GameState, bank: number, engine: Engine): void {
  const model = engine.industry;
  const state = game.industry;
  if (!model || !state) throw new Error('no banks');
  const L = model.sheet.count;
  let equity = 0;
  for (const line of model.sheet.equity) equity += state.sheet[bank * L + line] as number;
  const other = model.sheet.columns.indexOf('otherLiabilities');
  const shift = equity + 1_000_000;
  state.sheet[bank * L + model.sheet.retainedEarnings] = (state.sheet[bank * L + model.sheet.retainedEarnings] as number) - shift;
  state.sheet[bank * L + other] = (state.sheet[bank * L + other] as number) + shift;
}
