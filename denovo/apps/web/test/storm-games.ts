import { bankConfig, regionalModelConfig, type BusinessTerms } from '@denovo/config';
import type { Engine, EngineAssets, GameState } from '@denovo/sim';
import { companyBench, need } from '../../../packages/sim/bin/company-lines';
import { partner, terms as insurer } from '../../../packages/sim/bin/insurer';
import { marketBench } from '../../../packages/sim/bin/insurer-market';
import { exposure } from '../../../packages/sim/src/businesses/powers';
import { regionalFixture } from '../../../packages/sim/test/regional-fixture';
import { loadGameData } from '../src/data/assets';
import { buildMarketFixtureData } from './fixture-data';

/**
 * The three counties of the browser games along a shore: a hurricane every other year or so, each destroying three buildings in a hundred
 * at the least. What strikes and who fails is drawn by the engine from the seed, as in any game: nothing is placed by hand.
 */
const each = (x: number) => [x, x, x], often = 0.5, least = 0.03;
export const stormFiles = () => {
  const shape = Number(regionalModelConfig.hazards.tailShape['hurricane']);
  return buildMarketFixtureData(true, undefined, undefined, regionalFixture({ counties: 3, columns: {
    hurricaneFrequency: each(often), hurricaneLossRate: each((often * least * shape) / (shape - 1)), hurricaneSeason: each(0),
    hailFrequency: each(0), hailLossRate: each(0), earthquakeFrequency: each(0), earthquakeLossRate: each(0),
  } }));
};
export async function stormAssets(): Promise<EngineAssets> {
  const files = stormFiles();
  const data = await loadGameData((path) => {
    const file = files.get(path);
    if (!file) throw new Error(path);
    return Promise.resolve(new Response(file.body.slice().buffer, { headers: { 'content-type': file.contentType } }));
  });
  if (!data.industry || !data.markets || !data.regional) throw new Error('no counties');
  return { macro: data.macro, dataVersion: data.dataVersion, regional: data.regional, industry: data.industry, markets: data.markets };
}

const LINES: readonly (readonly [string, BusinessTerms['route']['mode']])[] = [['muniDealer', 'build'], ['agentCards', 'partner']];
/** A bank with a dealer's desk and a card program, both of which name an outside company, played from `seed` until `there` holds of it. */
export function stormGame(assets: EngineAssets, seed: string, there: (engine: Engine, s: GameState) => boolean, most = 30): { readonly engine: Engine; readonly game: GameState } | null {
  const b = companyBench(bankConfig, true, assets), s = b.opening(seed);
  const ids = b.authorize(s, ...LINES.map(([id, mode]) => ({ id, terms: need(b.engine.launchProposal(s, id, mode)).terms, capital: 0 })));
  b.sign(s, b.batch(s, ...ids.map((id) => [id, 'commit', exposure(b.caseOf(s, id).terms.route)] as [number, 'commit', number])));
  for (let month = 0; month < most; month++) {
    b.play(s);
    if (there(b.engine, s)) return { engine: b.engine, game: s };
  }
  return null;
}

/** A holding company whose insurer, on little capital and much written at a discount, is taken over by its state after the storms this seed draws: the game as it stood before that month is played, and the business's number. */
export function takenOver(assets: EngineAssets): { readonly engine: Engine; readonly game: GameState; readonly id: number } {
  const b = marketBench(bankConfig, assets as Parameters<typeof marketBench>[1]), s = b.writer({ ...insurer, route: partner }, 0, { premium: 1_200_000_000, price: 'discount' }, { mode: 'manual' }, 'SHORE-18');
  const { id } = need(s.entityBooks?.insurers?.[0]), seized = () => b.engine.businesses(s).cases.find((one) => one.id === id)?.standing.seized;
  for (let month = 0; month < 30; month++) {
    const before = b.engine.load(b.engine.save(s));
    b.play(s);
    if (seized()) return { engine: b.engine, game: before, id };
  }
  throw new Error('its state never took it over');
}
