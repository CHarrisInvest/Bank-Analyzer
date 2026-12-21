/**
 * Invented fixture for catalog 20 (no shipped data): a bank that opens a syndications desk
 * through the real month runner, and exact credits put before its lenders.
 */
import { bankConfig, type BankConfig, type BusinessTerms } from '@denovo/config';
import { createEngine, type DecisionPatch, type GameState } from '../src/index';
import { setup } from '../bin/servicing';

export const mandate = { panel: 'Participant panel', expires: 180, accepted: true, approved: true } as const;
export const route = { mode: 'build', producers: 1, platformCents: 1000000, rampMonths: 2 } as const;
export const terms: BusinessTerms = { line: 'syndications', syndication: mandate, route };
export function need<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw Error('Missing syndication evidence');
  return v;
}
export const desk = (s: GameState) => need(s.entityBooks?.syndications?.[0]);
export const last = (s: GameState) => need(desk(s).history.at(-1));
export function commitment(t: BusinessTerms) {
  const r = t.route;
  return r.mode === 'build' ? r.platformCents : r.mode === 'partner' ? r.setupCents : r.mode === 'liftout' ? r.signingCents + r.guaranteesCents : r.priceCents + r.integrationCents;
}

/** The fixture's bank on an engine of the caller's: the same setup and the same steps, whatever config the engine was built from. */
export function benchOf(config: BankConfig) {
  const engine = createEngine(config, { checkInvariants: true });
  const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
  function sign(s: GameState, o: DecisionPatch) {
    const r = engine.submitDecisions(s, o);
    if (!r.ok) throw Error(JSON.stringify([r, o, s.businesses.cases]));
  }
  /** Launches the business in month 1 and plays until its desk is funded. Returns the game at the month after the commitment settles. */
  function launch(t: BusinessTerms = terms, seed = setup.seed) {
    const s = engine.newGame({ ...setup, seed });
    sign(s, { modes: { securities: 'manual', funding: 'manual' }, spareCash: 'reserves', securitiesPolicy: { targetCashShareOfAssets: 0.25 } });
    play(s);
    sign(s, { business: { month: 1, id: 1, action: 'launch', terms: t } });
    return s;
  }
  function openDesk(t: BusinessTerms = terms, seed = setup.seed) {
    const s = launch(t, seed);
    while (s.businesses.cases[0]?.status !== 'effective') {
      if (s.meta.monthIndex > 24) throw Error('The desk never became effective: ' + s.businesses.cases[0]?.status);
      if (s.businesses.cases[0]?.status === 'expired') sign(s, { business: { month: s.meta.monthIndex, id: 1, action: 'renew' } });
      play(s);
    }
    sign(s, { entityOrders: [{ id: 1, action: 'commit', month: s.meta.monthIndex, amount: commitment(t) }] });
    play(s);
    return s;
  }
  /** Puts one credit of exactly `asked` cents before the bank's lenders next month: the size being made up, and closings enough to make it. */
  function ask(s: GameState, product: string, asked: number) {
    const p = engine.catalog.loans.findIndex((l) => l.id === product);
    const { material } = s.bank.loans;
    material.forming[p] = asked;
    material.pending[p] = asked;
    return p;
  }
  return { engine, play, sign, launch, openDesk, ask };
}
export const { engine, play, sign, launch, openDesk, ask } = benchOf(bankConfig);

/**
 * The same invented bank in a county whose borrowers also ask for loans on office buildings. The
 * stand-in county of the shipped config asks for three kinds of loan and none on property; this
 * adds one kind to it, for tests of a led credit on commercial real estate. Nothing shipped changes.
 */
export const OFFICE = 'cre_nonowner_office';
export const propertyConfig: BankConfig = { ...bankConfig, standin: { ...bankConfig.standin, loans: { ...bankConfig.standin.loans,
  annualDemandShareOfDeposits: { ...bankConfig.standin.loans.annualDemandShareOfDeposits, [OFFICE]: 0.05 } } } };
