/**
 * The statement of cash flows, by the source of each entry that moves cash (06 §4). Whatever `cashGroup` does not name is operating: so
 * every source is named here, and a new one fails until someone has said where it belongs.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { companyBench } from '../bin/company-lines';
import { DESKS } from '../bin/every-line';
import { leafOf } from '../src/accounting/coa';
import { closePeriod, credit, debit, openPeriod, post } from '../src/accounting/ledger';
import { cents } from '../src/core/money';
import { cashGroup, cashMovements } from '../src/corporate/history';
import { workingCopy } from '../src/corporate/books';
import type { createEngine, GameState } from '../src/index';
import { group, GROUPS } from './every-line-groups';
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
/** Operating on purpose. */
const OPERATING = new Set([
  // Interest and dividends, received and paid.
  'bond.interestPaid', 'cash.interestEarned', 'dealer.interest', 'deposits.interestPaid', 'discountWindow.interestPaid', 'fedFundsSold.interestEarned', 'funding.interestPaid', 'homeLoanBank.dividend', 'homeLoanBank.interestPaid',
  'insurer.coupon', 'loans.interest', 'loans.interestCollected', 'loans.interestOnCatchingUp', 'loans.heldForSaleInterest', 'note.interestPaid', 'parent.dividendCollected', 'reserveBank.dividend', 'securities.interestCollected', 'treasury.interest',
  'trust.coupon', 'trust.interest', 'underwriting.coupon', 'community.interest',
  // Fees and costs, those put off over a loan's life with them.
  'bhc.application', 'bhc.formation', 'business.commit', 'business.officer', 'business.powers', 'compliance.penalty', 'deposits.feesCollected', 'deposits.feesPaid', 'depositInsurance.paid', 'enforcement.penalty', 'entity.commit', 'entity.fee',
  'loans.diligence', 'loans.feesCollected', 'loans.guaranteeFees', 'loans.partnerFeesPaid', 'loans.prepaymentPenalties', 'loans.reviewed', 'loans.servicingFees', 'marketing.paid', 'operations.losses', 'operations.paid', 'operations.storms', 'operations.suppliers', 'opex.paid',
  'parent.paid', 'property.costs', 'property.rent', 'public.services', 'rating.fee', 'staff.paid',
  // The lines of business: their fees, their people and what they owe and are owed by the month.
  'business.abl', 'business.cards', 'business.correspondent', 'business.insurance', 'business.merchant', 'business.ndfi', 'business.programs', 'business.treasury', 'business.warehouse', 'business.wealth', 'community.office', 'equipment.N',
  'insurer.collected', 'insurer.cover', 'insurer.office', 'insurer.premium', 'insurer.settlement', 'merchant.bounty', 'merchant.recovery', 'merchant.residual', 'mortgage.operations', 'processing.collection', 'processing.deposit', 'processing.paid', 'processing.settled', 'processing.termination', 'sba.N', 'servicing.N', 'swaps.office',
  'syndications.advanced', 'syndications.agentFee', 'syndications.collected', 'syndications.funded', 'syndications.office', 'syndications.passed', 'syndications.remitted', 'title.closings', 'title.mistakes', 'title.office', 'title.remitted', 'treasury.boxes', 'trust.advance', 'trust.collection', 'trust.custody', 'trust.execution', 'trust.failed', 'trust.office', 'trust.service', 'underwriting.office',
  // Loans made to be sold, bonds and swaps dealt in, and hedges with the cash posted on them.
  'hedges.closed', 'hedges.collateralInterest', 'hedges.collateralPosted', 'hedges.collateralReturned', 'hedges.premiumPaid', 'hedges.settled', 'loans.heldForSaleSold', 'loans.madeForSale', 'mortgage.tba', 'swaps.trading', 'underwriting.agency',
  'underwriting.distribution', 'underwriting.execution', 'underwriting.purchase', 'underwriting.sale',
  // Taxes, the holding company paying as the bank's agent.
  'agent.from.authority', 'agent.from.bank', 'agent.to.authority', 'agent.to.bank', 'tax.paid', 'tax.refund',
  // Before the first month, in no statement.
  'opening.capitalRaised', 'opening.preOpeningCosts', 'opening.premises',
]);
/** Shown as operating and not meant to be: the guaranteed parts of loans to small businesses, sold. Told with the review of Phase 9, 29 December 2026, and left as it is until it is decided. */
const MISPLACED = new Set(['sba.delivery']);
/** Entries that move no cash. */
const NO_CASH = new Set(['correspondent.failure', 'depositInsurance.accrued', 'deposits.interestAccrued', 'deposits.movedBetweenAccounts', 'entity.pickup', 'hedges.marked', 'hedges.undesignated', 'loans.chargedOff', 'loans.feesEarned', 'loans.foreclosed',
  'loans.forgiven', 'loans.heldForSaleWrittenDown', 'loans.heldForSaleWrittenUp', 'loans.interestAccrued', 'loans.matchedProvision', 'loans.partnerFeesExpensed', 'loans.provision', 'parent.dividendDeclared', 'parent.equityMethod', 'parent.exchange', 'parent.preferredShare',
  'sba.discountApplied', 'securities.heldToMaturityTainted', 'securities.interestAccrued', 'securities.marked', 'securities.transferAmortized', 'securities.transferReleased', 'securities.transferred', 'software.retired', 'tax.current', 'tax.deferred', 'tax.onOci']);

type Engine = ReturnType<typeof createEngine>;
const plain = (source: string) => source.replace(/\d+/g, 'N');
const sources = new Map<string, ReturnType<typeof cashGroup>>();
/** Every source of the months still kept that moved cash, in the books of the bank, its holding company and their companies. */
function gather({ catalog }: Engine, s: GameState) {
  const cash = leafOf(catalog.chart, catalog.roles.cash);
  for (const ledger of [s.bank.ledger, s.organization.parent?.ledger, ...(s.entityBooks?.children ?? []).map((x) => x.ledger)])
    for (const { source, lines } of ledger?.journal ?? []) if (lines.reduce((n, x) => (x.account === cash ? n + x.amount : n), 0)) sources.set(plain(source), cashGroup(source));
}
/** Of these, those nobody has placed, and those placed elsewhere than this list says. */
const strays = () => [...sources].filter(([source, at]) => (at ? !NAMED[at]?.includes(source) : !OPERATING.has(source) && !MISPLACED.has(source)));

describe('every source that moves cash is placed', () => {
  it('as this list has it', () => {
    for (const [at, names] of Object.entries(NAMED)) for (const source of names) expect([source, cashGroup(source)]).toEqual([source, at]);
    for (const source of [...OPERATING, ...MISPLACED, ...NO_CASH]) expect([source, cashGroup(source)]).toEqual([source, null]);
  });
  it('in the entries the engine writes under a name of their own', () => {
    const root = join(__dirname, '../src'), known = new Set([...Object.values(NAMED).flat(), ...OPERATING, ...MISPLACED, ...NO_CASH]);
    const written = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'))
      .flatMap((f) => [...readFileSync(join(root, f), 'utf8').matchAll(/\bsource: ?'([\w.]+\.\w+)'/g)].map((m) => String(m[1])));
    expect(written.length).toBeGreaterThan(80);
    expect([...new Set(written)].filter((source) => !known.has(source))).toEqual([]);
  });
  it.each(Object.keys(DESKS))('in a bank with this desk at work: %s', async (id) => {
    const { s, engine } = await (DESKS[id] as (typeof DESKS)[string])();
    engine.advance(s, { target: { months: 8 }, stopOn: [] });
    gather(engine, s);
    expect(strays()).toEqual([]);
  }, 60_000);
  it.each(GROUPS)('in a group with its companies at work: %s', (_, ids, unfunded) => {
    const b = companyBench(), s = group(b, ids, unfunded);
    b.sign(s, { instrument: { action: 'issue', entity: 2, kind: 'term', rate: 'floating', months: 60, authorized: true, amount: 200_000_000, callable: false, minimum: 100 } } as never);
    b.play(s, 6);
    gather(b.engine, s);
    expect(strays()).toEqual([]);
  }, 60_000);
  it('and the games reach every group of the statement', () => {
    expect([...new Set(sources.values())].map(String).sort()).toEqual([...Object.keys(NAMED), 'null'].sort());
    expect(sources.size).toBeGreaterThan(90);
  });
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
