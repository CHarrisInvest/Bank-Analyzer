/**
 * The statement of cash flows, by the source of each entry that moves cash (06 §4). A source nobody has placed stops the engine's checks
 * (`corporate/cash-sources.ts`) and, in a test, the posting itself (`vitest.setup.ts`): so every test asks it of every source it reaches.
 */
import { describe, expect, it } from 'vitest';
import { companyBench, lineOf } from '../bin/company-lines';
import { closePeriod, credit, debit, openPeriod, post } from '../src/accounting/ledger';
import { cents } from '../src/core/money';
import { cashMovements } from '../src/corporate/history';
import { workingCopy } from '../src/corporate/books';
import { cashGroup, cashSourceFailures, MISPLACED, OPERATING } from '../src/corporate/cash-sources';
import { createEngine, type GameState } from '../src/index';
import { buyer } from './loan-live-fixture';

/** Investing and financing, by the line each stands on. A number in a source stands for a business. */
const NAMED: Record<string, readonly string[]> = {
  loans: ['community.loan', 'community.recovered', 'dealer.principal', 'equipment.invest', 'loans.collateralSold', 'loans.drawn', 'loans.matchedPurchase', 'loans.matchedSale', 'loans.matchedService', 'loans.matured',
    'loans.originated', 'loans.poolSold', 'loans.principalRepaid', 'loans.recovered', 'loans.sold', 'loans.soldInDefault', 'property.sold', 'trust.principal', 'trust.sale'],
  securitiesAndPlacements: ['community.deposit', 'community.fund', 'correspondent.placement', 'fedFundsSold.lent', 'fedFundsSold.returned', 'homeLoanBank.joined', 'homeLoanBank.stockBought', 'homeLoanBank.stockRedeemed',
    'reserveBank.stockBought', 'reserveBank.stockRedeemed', 'securities.matured', 'securities.principalRepaid', 'securities.purchased', 'securities.sold', 'trust.distribution'],
  premisesAndSoftware: ['premises.bought', 'premises.closed', 'premises.sold', 'software.bought'],
  subsidiary: ['entity.advance', 'entity.invest', 'parent.invest'],
  deposits: ['deposits.certificatesBroken', 'deposits.certificatesPaidOut', 'deposits.certificatesSold', 'deposits.flows', 'treasury.sweep'],
  borrowings: ['discountWindow.borrowed', 'discountWindow.repaid', 'entity.borrowed', 'entity.repaid', 'funding.borrowed', 'funding.repaid', 'homeLoanBank.advanceTaken', 'homeLoanBank.advancesRepaid', 'homeLoanBank.borrowed',
    'homeLoanBank.repaid', 'note.borrowed', 'note.repaid', 'parent.borrow', 'treasury.repaid', 'trust.borrowed', 'trust.repaid'],
  capitalAndDistributions: ['bank.contribution', 'bank.dividendPaid', 'common.cost', 'common.excise', 'common.issue', 'common.retire', 'entity.equity', 'parent.distribution', 'parent.issue', 'parent.issueCosts', 'preferred.cost',
    'preferred.issue', 'preferred.payment', 'preferred.premium', 'preferred.retire'],
};
/** As if nobody had placed the payroll. */
function withoutPayroll(play: () => void) {
  const set = OPERATING as Set<string>;
  set.delete('staff.paid');
  try { play(); } finally { set.add('staff.paid'); }
}
type Engine = ReturnType<typeof createEngine>;
const strays = 'is placed nowhere in the statement of cash flows';

describe('every source that moves cash is placed', () => {
  it('on the line this list has it on, or as operating by name', () => {
    for (const [at, names] of Object.entries(NAMED)) for (const source of names) expect([source, cashGroup(source)]).toEqual([source, at]);
    for (const source of [...OPERATING, ...MISPLACED]) expect([source, cashGroup(source)]).toEqual([source, null]);
  });

  /** A month with one more entry of cash in one of the group's books, of a source as given, played by an engine that checks or does not. */
  function posted(engine: Engine, s: GameState, source: string, book: 'bank' | 'parent' | 'company') {
    const x = engine.load(engine.save(s)), { roles } = engine.catalog;
    const ledger = book === 'bank' ? x.bank.ledger : book === 'parent' ? x.organization.parent?.ledger : x.entityBooks?.children[0]?.ledger;
    if (!ledger) throw Error('No such books');
    post(engine.catalog.chart, ledger, { period: openPeriod(ledger), phase: 'opex', source, lines: [debit('8390', cents(100)), credit(roles.cash, cents(100))] });
    return () => { engine.advanceMonth(x); return cashSourceFailures(engine.catalog, x); };
  }
  it('or stops the checks of the engine, in whichever books it is, and never the game as it ships', () => {
    const b = companyBench(), s = b.opening(), [id = 0] = b.authorize(s, lineOf('merchantCompany')), web = createEngine(b.engine.catalog.config, { checkInvariants: false });
    b.form(s, id);
    for (const book of ['bank', 'parent', 'company'] as const) {
      // A placed source under a new name, as a careless hand would leave it.
      expect(posted(b.engine, s, 'trust.failedAgain', book), book).toThrow(strays);
      expect(posted(web, s, 'trust.failedAgain', book)(), book).toHaveLength(1);
    }
    expect(posted(b.engine, s, 'trust.failed', 'bank')()).toEqual([]);
    // In a test the engine's own posting is refused at once, checks or none. One a test makes by hand, as those above, is its own.
    withoutPayroll(() => { for (const x of [b.engine, web]) expect(() => { x.advanceMonth(x.load(x.save(s))); }).toThrow(strays); });
    // One that moves no cash need not be placed.
    expect(cashSourceFailures(b.engine.catalog, s)).toEqual([]);
  }, 60_000);
});

describe('a loan bought and sold on', () => {
  const sold = (seed: string, office = 0) => {
    const x = buyer({ seed, ...(office && { office }) });
    x.submit({ participationOrders: [] });
    x.go();
    const twin = x.engine.load(x.engine.save(x.s));
    x.submit({ loanActions: [{ loan: 0, action: 'sell', title: x.id }] });
    x.go(1, twin);
    x.go();
    return { ...x, twin };
  };
  it('classifies the resale of a purchased loan as investing', () => {
    const x = sold('TRADES-1');
    const receipt = x.posted('loans.matchedSale', x.cash);
    expect(receipt).toBeGreaterThan(0);
    const invested = (s: GameState) => x.engine.statements(s).cashFlow.detail.investing.loans;
    expect(invested(x.s) - invested(x.twin)).toBe(receipt);
    // The review's own figure: $20,065.99.
    expect(receipt).toBe(2006599);
  });
  it.each([['TRADES-1', 0, 'loss'], ['OFF-1', 300e6, 'gain']] as const)('takes its gain or loss out of operations, as other loan sales do: %s', (seed, office, kind) => {
    const x = sold(seed, office), gain = -x.posted('loans.matchedSale', x.c.roles.loanSaleGains);
    expect(Math.sign(gain)).toBe(kind === 'gain' ? 1 : -1);
    const [now, was] = [x.s, x.twin].map((s) => x.engine.statements(s, { scope: 'bank' }).cashFlow) as [ReturnType<Engine['statements']>['cashFlow'], ReturnType<Engine['statements']>['cashFlow']];
    expect(now.detail.adjustments.gains - was.detail.adjustments.gains).toBe(-gain);
    expect(now.investing - was.investing).toBe(x.posted('loans.matchedSale', x.cash));
  });
  it.each([['a premium', 40_000, 1_020_000], ['a discount', -40_000, 990_000]] as const)('ties to the journal where the loan stands at %s', (_, basis, price) => {
    const x = buyer({ seed: 'TRADES-1' }), { chart, roles } = x.c, ledger = workingCopy(x.s.bank.ledger), period = openPeriod(ledger), face = 1_000_000, gain = price - face - basis;
    const line = (code: string, n: number) => (n > 0 ? debit : credit)(code, cents(Math.abs(n)));
    post(chart, ledger, { period, phase: 'corporate', source: 'loans.matchedSale', lines: [line(roles.cash, price), line('1420', -face), line(basis > 0 ? roles.deferredLoanCosts : roles.deferredLoanFees, -basis), line(roles.loanSaleGains, -gain)] });
    closePeriod(chart, ledger);
    const flows = cashMovements(x.c, ledger, period);
    expect(flows.investing.loans).toBe(price);
    expect(flows.adjustments).toMatchObject({ gains: -gain, other: 0 });
  });
});
