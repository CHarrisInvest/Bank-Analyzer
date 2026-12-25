import { bankConfig } from '@denovo/config';
import { expect, it } from 'vitest';
import { need } from '../bin/insurer-market';
import { failing } from '../bin/shocks';
import { type createEngine, type GameState } from '../src/index';
import { companiesOf } from '../src/shocks/companies';
import { interrupted } from '../src/shocks/interrupted';

/**
 * A company each kind of line named fails while the line is at work (D4): the line takes on nothing new until a
 * successor is there, and what it owes goes on. Each opens as its own worked example opens it, on that example's
 * engine, whose figures are the shipped ones: only the odds of a failure are moved, here and in no other file.
 */
const { suppliers } = bankConfig.shocks as { suppliers: { annual: number } };
suppliers.annual = 0;
type Engine = ReturnType<typeof createEngine>;
interface Case {
  readonly open: () => Promise<{ readonly s: GameState; readonly engine: Engine }>;
  readonly company: string;
  /** What the desk's last month took on, and what it still does for those it has. */
  readonly fresh: (s: GameState) => number;
  readonly served: (s: GameState) => number;
}
const service = (s: GameState) => s.entityBooks?.services?.desks[0]?.history.at(-1);
const CASES: Readonly<Record<string, Case>> = {
  equipment: {
    open: async () => {
      const m = await import('../bin/equipment');
      return { s: m.openLease(), engine: m.engine };
    },
    company: 'dealer',
    fresh: (s) => s.entityBooks?.leases?.[0]?.history.at(-1)?.capacity ?? NaN,
    served: () => 1,
  },
  agency: {
    open: async () => ({ s: (await import('../bin/agency')).openAgency(), engine: (await import('../bin/treasury')).engine }),
    company: 'first',
    fresh: (s) => service(s)?.won ?? NaN,
    served: (s) => service(s)?.agency?.premium ?? NaN,
  },
  cards: {
    open: async () => ({ s: (await import('../bin/cards')).launchCards(), engine: (await import('../bin/treasury')).engine }),
    company: 'issuer',
    fresh: (s) => service(s)?.won ?? NaN,
    served: (s) => service(s)?.stock ?? NaN,
  },
  servicing: {
    open: async () => {
      const m = await import('../bin/servicing');
      return { s: m.funded(false, true), engine: m.engine };
    },
    company: 'operator',
    fresh: (s) => s.entityBooks?.servicing?.[0]?.history.at(-1)?.room ?? NaN,
    served: (s) => s.entityBooks?.servicing?.[0]?.history.at(-1)?.fees ?? NaN,
  },
};
it.each(Object.keys(CASES))('%s', async (name) => {
  const { open, company, fresh, served } = CASES[name] as Case;
  const { s, engine } = await open();
  const play = (x: GameState) => engine.advance(x, { target: { months: 1 }, stopOn: [] });
  const line = () => need(s.businesses.cases.find((item) => companiesOf(s, item).includes(company)));
  const { id } = line();
  const month = failing(s, suppliers, company, play, true);
  const until = s.shocks?.suppliers?.find((row) => row.name === company)?.until ?? 0;
  expect(until).toBeGreaterThan(month + 1);
  // The save proves the failure by the draw that made it.
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
  suppliers.annual = 0;
  while (s.meta.monthIndex < until) {
    expect(interrupted(s, id)).toBe(true);
    play(s);
    expect(fresh(s), 'takes on nothing').toBe(0);
    expect(served(s), 'goes on with what it has').toBeGreaterThan(0);
  }
  expect(interrupted(s, id)).toBe(false);
  for (let i = 0; i < 3; i++) play(s);
  expect(line().status).toBe('effective');
  expect(fresh(s), 'takes up its work again').toBeGreaterThan(0);
}, 90_000);

it('a line whose own rules ask for a restart is suspended at the close of the month of the failure, refused one while the company is down, and may have it when it is not', async () => {
  const m = await import('../bin/ndfi');
  const s = m.opening();
  const { engine, play } = m;
  const status = () => s.businesses.cases[0]?.status;
  expect(status()).toBe('effective');
  failing(s, suppliers, 'Core provider 1', (x) => play(x));
  const until = need(s.shocks?.suppliers?.[0]).until;
  const restart = () => engine.submitDecisions(s, { business: { id: 1, month: s.meta.monthIndex, action: 'restart' } }).ok;
  while (s.meta.monthIndex < until) {
    expect(status()).toBe('suspended');
    expect(restart()).toBe(false);
    play(s);
  }
  expect(restart()).toBe(true);
  play(s);
  expect(status()).toBe('effective');
}, 60_000);
