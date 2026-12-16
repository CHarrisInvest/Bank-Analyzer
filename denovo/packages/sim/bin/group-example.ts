/** Invented H4 schedule. No market assets, saves, gameplay controls or assumptions about pricing. */
import { bankConfig } from '@denovo/config';
import { closePeriod, credit, debit, post } from '../src/accounting/ledger';
import { capitalize, cashBalance, createPlayerBank } from '../src/bank/bank';
import { measureCapital } from '../src/bank/capital';
import type { Catalog } from '../src/bank/catalog';
import { accrueIncomeTax } from '../src/bank/tax';
import { monthIndex } from '../src/core/ids';
import { cents } from '../src/core/money';
import { initialStreamStates, parseSeed } from '../src/core/rng';
import { createTickRunner, type MetaState } from '../src/core/tick';
import { createCalendar, MONTHS_PER_QUARTER } from '../src/core/time';
import { closeParent, groupCatalog, groupStatements, openingParent } from '../src/corporate/books';
import { settle, type Group, type Instruction } from '../src/corporate/settlement';
import { determineFailure } from '../src/game/month/bank';
import type { GameState } from '../src/game/state';

type Example = Group & Pick<GameState, 'criticalMonths' | 'failure'> & { meta: MetaState };

export function example(catalog: Catalog): Example {
  const bank = createPlayerBank(catalog, 'Bank 1');
  capitalize(catalog, bank, { commonStock: cents(1_000_000), surplus: cents(0), preOpeningCosts: cents(0) });
  const seed = 'GROUP';
  return { bank, parent: openingParent(catalog, bank.ledger, 1000), status: 'active', criticalMonths: 0, failure: null,
    meta: { seed, monthIndex: monthIndex(0), rng: initialStreamStates(parseSeed(seed)) } };
}

export const unrestricted = { action: 'none', eligible: cents(100_000), distributed: cents(0), parentRoom: cents(100_000) } as const;

export function exampleRunner(catalog: Catalog, schedule: readonly Instruction[], income: readonly number[]) {
  const calendar = createCalendar(catalog.config.game.startDate);
  const { chart, roles } = catalog;
  return createTickRunner<Example, Catalog>({ config: catalog, calendar, checkInvariants: true, steps: {
    accrual: [(s, ctx) => {
      const net = income[ctx.month] ?? 0;
      const value = cents(Math.abs(net));
      post(chart, s.bank.ledger, { source: 'example.operations', period: ctx.month, phase: 'accrual',
        lines: net < 0 ? [debit(roles.operationalLosses, value), credit(roles.cash, value)]
          : [debit(roles.cash, value), credit(roles.serviceCharges, value)] });
    }],
    corporate: [(s, ctx) => { settle(s, ctx, schedule.filter(o => o.execute === ctx.month), unrestricted); }],
    tax: [(s, { month }) => accrueIncomeTax(catalog, s.bank, month, {
      quarterEnd: calendar.isQuarterEnd(month), yearEnd: calendar.isYearEnd(month),
    })],
    postingAndCapital: [(s, { month }) => {
      closePeriod(chart, s.bank.ledger);
      closeParent(catalog, s.bank.ledger, s.parent);
      measureCapital(catalog, s.bank, month, { monthsOpen: month, monthsIntoQuarter: month % MONTHS_PER_QUARTER + 1 });
    }],
    riskChecks: [(s, { month }) => {
      if (!s.bank.capital) throw new Error('Missing closing capital');
      determineFailure(s, month, s.bank.capital, cashBalance(catalog, s.bank),
        catalog.config.player.failure.criticallyUndercapitalizedMonths, () => {});
    }],
  } });
}

export const schedule: Instruction[] = [
  { kind: 'debt', authorized: 0, approved: 0, execute: 0, amount: cents(200_000) },
  { kind: 'downstream', authorized: 0, approved: 0, execute: 0, amount: cents(200_000) },
  { kind: 'dividend', authorized: 0, approved: 1, execute: 1, amount: cents(40_000), pay: 2, nonObjection: true, excessApproved: false },
  { kind: 'distribution', authorized: 1, approved: 1, execute: 2, amount: cents(30_000) },
  { kind: 'issue', authorized: 1, approved: 2, execute: 2, amount: cents(100_000), fees: cents(3_000), shares: 250 },
];

export function groupExample() {
  const catalog = groupCatalog(bankConfig);
  const state = example(catalog);
  const runner = exampleRunner(catalog, schedule, [100_000]);
  return [0, 1, 2, 3].map(period => {
    runner.advanceMonth(state);
    return { period, shares: state.parent.shares, bankCet1: state.bank.capital?.cet1,
      ...groupStatements(catalog, state.bank.ledger, state.parent.ledger, period) };
  });
}
