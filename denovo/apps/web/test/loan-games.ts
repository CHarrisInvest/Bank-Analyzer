import { bankConfig, type BusinessTerms } from '@denovo/config';
import { createEngine, credit, debit, money, post, type DecisionPatch, type Engine, type EngineAssets, type GameState } from '@denovo/sim';
import { mandate } from '../../../packages/sim/bin/syndications';
import { setup } from '../../../packages/sim/bin/treasury';
import { lockTermPipeline, participantIndustry } from '../../../packages/sim/test/syndication-funding';
import { loadGameData } from '../src/data/assets';
import { buildMarketFixtureData } from './fixture-data';

/**
 * A game among seven invented banks, three of them large enough to sell parts of their loans, on the data `loanFiles` serves. The
 * bank leads a loan with others and has bought part of one, as the engine's own live tests of the loan market have it
 * (`packages/sim/test/loan-live-fixture.ts`): what those set by hand is set here too, and nothing else. The four banks of the
 * other browser games have nothing to sell.
 */
export const loanFiles = () => buildMarketFixtureData(false, participantIndustry());
export async function loanAssets(): Promise<EngineAssets> {
  const files = loanFiles(), data = await loadGameData((path) => {
    const file = files.get(path);
    if (!file) throw new Error(path);
    return Promise.resolve(new Response(file.body.slice().buffer, { headers: { 'content-type': file.contentType } }));
  });
  if (!data.industry || !data.markets) throw new Error('no banks');
  return { macro: data.macro, dataVersion: data.dataVersion, ...(data.regional ? { regional: data.regional } : {}), industry: data.industry, markets: data.markets };
}
const need = <T>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const terms: BusinessTerms = { line: 'syndications', syndication: mandate, route: { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500_000 } };

export async function loanGame(seed = 'TERM-16134'): Promise<{ readonly engine: Engine; readonly game: GameState }> {
  const engine = createEngine(bankConfig, { checkInvariants: true, assets: await loanAssets() }), model = need(engine.industry), c = engine.catalog, s = engine.newGame({ ...setup, seed });
  for (const [bank, more] of [[4, -400e6], [5, -300e6], [6, 300e6]] as const) {
    const ci = model.column('loanCi'), homes = model.column('loanMortgage');
    ci[bank] = Number(ci[bank]) + more;
    homes[bank] = Number(homes[bank]) - more;
  }
  const sign = (patch: DecisionPatch) => { const { ok, issues } = engine.submitDecisions(s, patch); if (!ok) throw new Error(JSON.stringify(issues)); };
  const go = () => engine.advanceMonth(s);
  sign({ modes: { securities: 'manual' } }); go();
  sign({ business: { month: 1, id: 1, action: 'launch', terms } });
  while (need(s.businesses.cases[0]).status !== 'effective') {
    if (s.meta.monthIndex > 30) throw new Error('its desk never opened');
    if (need(s.businesses.cases[0]).status === 'expired') sign({ business: { month: s.meta.monthIndex, id: 1, action: 'renew' } });
    go();
  }
  sign({ entityOrders: [{ id: 1, action: 'commit', month: s.meta.monthIndex, amount: 500_000 }] }); go();
  sign({ modes: { staffing: 'manual' } });
  const product = c.loans.findIndex((loan) => loan.id === 'ci_term'), led = () => s.industry?.matched?.rights.some((r) => r.loan.primary?.paying) ?? false;
  for (let k = 0; k < 8 && !led(); k++) {
    const asked = 3 * Math.floor(need(s.bank.capital).totalCapital * 0.15);
    lockTermPipeline(c, s, product);
    s.bank.loans.material.forming[product] = asked;
    s.bank.loans.material.pending[product] = asked;
    go();
  }
  const holds = () => need(engine.loanMarket(s)).held.length > 0, offers = () => engine.participations(s).offers.filter((offer) => offer.most > 0);
  for (let k = 0; k < 24 && !(holds() && offers().length > 0); k++) {
    sign({ participationOrders: holds() ? [] : offers().map((offer) => ({ offer: offer.id, amount: Math.floor(offer.most * 50), diligence: 'none' })) });
    go();
  }
  // The banks' wishes were moved by hand once the game had begun, and a save opens on the data it was made with: from here it is played on the data as served.
  const served = createEngine(bankConfig, { checkInvariants: true, assets: await loanAssets() });
  return { engine: served, game: served.load(served.save(s)) };
}

/** The bank a month on, having lost so much of its capital that it is adequately capitalized and no longer well: still open, and its desk still at work. */
export function thinned(engine: Engine, game: GameState): GameState {
  const { tier1, totalAssets } = need(game.bank.capital);
  for (let part = 0.055; part > 0.03; part -= 0.0025) {
    const s = engine.load(engine.save(game)), amount = money.cents(money.roundHalfAway(tier1 - part * totalAssets));
    post(engine.catalog.chart, s.bank.ledger, { source: 'test.loss', period: s.meta.monthIndex, phase: 'opex', lines: [debit('8390', amount), credit(engine.catalog.roles.cash, amount)] });
    engine.advanceMonth(s);
    if (!need(s.bank.capital).wellCapitalized && need(s.businesses.cases[0]).status === 'effective') return s;
  }
  throw new Error('its capital never came out thin');
}
