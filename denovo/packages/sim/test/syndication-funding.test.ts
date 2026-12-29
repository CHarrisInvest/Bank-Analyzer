/** Exercise the funding decision before making the loan. The original, thin
 * panel must be testable even when advancing the month cannot lead a credit. */
import { bankConfig, type BankConfig, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { markets, setup } from '../bin/treasury';
import { createEngine, type DecisionPatch } from '../src/index';
import { cashBalance } from '../src/bank/bank';
import { capitalRoom } from '../src/bank/capital';
import { createLoanPlan } from '../src/bank/demand';
import { fundingMix, lendingWithinLimits } from '../src/bank/liquidity';
import { advancePipeline, createClosings, loanParams } from '../src/bank/loan-book';
import { benchmarkRate } from '../src/bank/market-rates';
import { totalDeposits } from '../src/bank/measures';
import { collateralPosition } from '../src/bank/pledging';
import { clearSyndications, leadingDesk, lockSyndications } from '../src/businesses/syndications';
import { monthlyHazard } from '../src/credit/losses';
import { probabilityAt } from '../src/credit/model';
import { createConditionsWork, playerConditions } from '../src/game/credit';
import { holdToGate } from '../src/game/growth-gate';
import { saleMarketOf } from '../src/game/sales';
import { lendingCapacityOf } from '../src/game/staffing';
import { quarterlyLoanMarket, type BankOrders } from '../src/industry/loan-market';
import { subscribeLoan } from '../src/industry/loan-subscriptions';
import { createIndustryRuns } from '../src/industry/runs';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { desk as deskOf, mandate, need } from './syndication-fixture';
import { lockTermPipeline, participantIndustry } from './syndication-funding';

const lenient: BankConfig = { ...bankConfig, enforcement: { ...bankConfig.enforcement, pca: {
  ...bankConfig.enforcement.pca, restrictedFrom: 'criticallyUndercapitalized', prevailingRatesFrom: 'criticallyUndercapitalized',
} } };
const partner: BusinessTerms = { line: 'syndications', syndication: mandate,
  route: { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500_000 } };

function checkPlacement(q: BankConfig, original: boolean) {
  const assets = { ...fixtureAssets(), industry: original ? industryFixture() : participantIndustry(), markets };
  const live = createEngine(q, { assets, checkInvariants: true });
  const s = live.newGame(setup), c = live.catalog, model = need(live.industry);
  for (let b = 4; b < model.count; b++) {
    const income = assets.industry.seeds.meta.income.reduce((sum, x) => sum + x.sign * Number(model.column(x.column)[b]), 0);
    expect(income).toBe(Number(model.column('incNetIncome')[b]));
    expect(model.banks[b]).toMatchObject({ assets: 2100e6, deposits: 1800e6 });
  }
  const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
  let plans: BankOrders[] = [];
  function sign(patch: DecisionPatch) {
    expect(live.submitDecisions(s, patch).ok).toBe(true);
  }
  // First trade in this isolated auction. Carry the last quarter opening,
  // with no bids or commitments in the intervening months.
  function lockQuarter() {
    const month = s.meta.monthIndex;
    if (month % 3 === 0) plans = quarterlyLoanMarket(c, model, need(s.industry), runs, month, 'game', saleMarketOf(c, s.macro).stress);
  }
  function go() {
    lockQuarter();
    live.advance(s, { target: { months: 1 }, stopOn: [] });
  }
  sign({ modes: { securities: 'manual' } });
  go();
  sign({ business: { month: 1, id: 1, action: 'launch', terms: partner } });
  while (need(s.businesses.cases[0]).status !== 'effective') {
    if (s.meta.monthIndex > 30) throw Error('The desk never became effective');
    if (need(s.businesses.cases[0]).status === 'expired') sign({ business: { month: s.meta.monthIndex, id: 1, action: 'renew' } });
    go();
  }
  sign({ entityOrders: [{ id: 1, action: 'commit', month: s.meta.monthIndex, amount: 500_000 }] });
  go();
  sign({ modes: { staffing: 'manual' } });
  const month = s.meta.monthIndex, { bank, rates } = s, { material } = bank.loans;
  const industry = need(s.industry);
  const capital = need(bank.capital), legal = Number(BigInt(capital.totalCapital) * 15n / 100n);
  const product = c.loans.findIndex((p) => p.id === 'ci_term'), asked = 4 * legal;
  if (!original) lockTermPipeline(c, s, product);
  material.forming[product] = asked;
  material.pending[product] = asked;
  lockQuarter();
  lockSyndications(c, s);
  clearSyndications(c, s);
  const lead = need(leadingDesk(c, s, capital.totalCapital)), plan = need(deskOf(s).plan);
  expect(lead.products.has(product)).toBe(true);
  expect(plan).toMatchObject({ reason: '', legal, house: legal, policy: { hold: 0.5 }, led: [] });
  const desk = { ...plan, id: lead.desk, hold: lead.hold };
  const retained = Math.floor(legal / 2), placed = asked - retained;
  const ticket = q.syndications.panel.ticket;
  const buy = (p: BankOrders) => p.orders.find((o) => o.product === product)?.buy ?? 0;
  const capacity = (p: BankOrders) => Math.min(p.cash, p.principal, p.perBorrower, buy(p), ticket);
  const upper = plans.reduce((sum, p) => sum + capacity(p), 0);
  if (original) {
    expect(model.count).toBe(4);
    expect(upper).toBeLessThan(placed);
  } else {
    expect(plans.filter((p) => p.bank >= 4 && capacity(p) === ticket).length).toBeGreaterThanOrEqual(2);
    expect(upper).toBeGreaterThanOrEqual(placed);
  }

  // A new term application takes a month. Only the existing pipeline can
  // supply this month's terms. Use the opening staff and policy constraints.
  const decision = need(s.decisions), closing = createClosings(c);
  expect(c.loanClosingMonths[product]).toBe(1);
  advancePipeline(c, bank.loans, createLoanPlan(c), lendingCapacityOf(c, s), loanParams(c, rates), closing);
  if (decision.growthGate) holdToGate(c, bank.loans.grid, capital, decision.capitalTargets, decision.growthGate,
    s.settings.takenOver.loans, closing, s.governance.late > s.governance.creditLimit);
  const reserve = Math.round(totalDeposits(c, bank.ledger.balances) * decision.minimumCashShareOfDeposits);
  const bills = Math.round(need(s.summaries.at(-1)).noninterestExpense * q.liquidity.lendingReserveExpenseMonths);
  const mix = fundingMix(c, bank, rates, collateralPosition(c, bank, rates));
  const own = lendingWithinLimits(mix, decision.liquidityLimits, cashBalance(c, bank) - reserve, 0).capacity;
  const other = closing.volume.reduce((sum, n, row) => sum + (Math.floor(row / c.tiers) === product ? 0 : n), 0);
  const cash = own - bills - other;
  const rwa = capitalRoom(capital, decision.capitalTargets).byTarget;
  const principal = Math.min(cash, rwa.cet1 - other, rwa.total - other);
  expect(principal).toBeGreaterThanOrEqual(retained);
  const room = { plans, player: { cash, principal, perBorrower: legal } };
  const market = saleMarketOf(c, s.macro), before = structuredClone({ room, desk });
  const sheet = industry.sheet.slice(), balances = bank.ledger.balances.slice(), entries = bank.ledger.journal.length;
  const conditions = playerConditions(c, live.regional, null, s, createConditionsWork(c), false);
  const { credit } = c, id = material.nextId, borrower = 'Pine Grove Machinery';
  expect(material.loans.some((l) => l.id === id || l.borrower === borrower)).toBe(false);

  // The draw choosing the tier has not happened. Try every positive
  // closing independently as the next file, for a new name at neutral health.
  let active = 0;
  for (let tier = 0; tier < c.tiers; tier++) {
    const row = product * c.tiers + tier;
    if (!closing.volume[row]) continue;
    active++;
    const coefficient = Number(credit.scale[product]) * Number(conditions.amplify[product]) * Number(conditions.cycle[product]);
    const logit = Number(credit.intercept[row]) + Number(closing.risk[row]) + coefficient + Number(credit.seasoning[product * credit.buckets]);
    const monthlyLoss = monthlyHazard(probabilityAt(logit)) * Math.min(1, Number(credit.lgd[product]) * Number(closing.severity[row]));
    const coupon = Number(closing.coupon[row]), remaining = Number(closing.amort[row]);
    const loan = { id, made: month, asked, borrower, product, tier, health: 0, coupon, remaining, monthlyLoss };
    const result = subscribeLoan(c, model, industry, runs, { mode: 'game', month, desk, fee: desk.policy.fee, rates, market, room, book: material, loan });
    if (original) {
      expect(result).toEqual({ funded: false, reason: 'Funding', desk, remaining: room });
      continue;
    }
    if (!result.funded) throw Error('Tier ' + tier + ' refused for ' + result.reason);
    expect(result).toMatchObject({ retained, placed, desk: { room: desk.room - placed, slots: desk.slots - 1 },
      delivery: { stock: asked, match: { unfilled: 0 } } });
    expect(result.remaining.player).toEqual({ cash: cash - retained, principal: principal - retained, perBorrower: legal });
    const { fills } = result.delivery.match;
    expect(fills.reduce((sum, f) => sum + f.principal, retained)).toBe(asked);
    expect(new Set(fills.map((f) => f.buyer)).size).toBe(fills.length);
    expect(fills.length).toBeGreaterThanOrEqual(3);
    for (const fill of fills) {
      const p = need(plans.find((entry) => entry.bank === fill.buyer));
      const left = need(result.remaining.plans.find((entry) => entry.bank === fill.buyer));
      expect(p.from).toBeLessThanOrEqual(month);
      expect(p.expires).toBeGreaterThan(month);
      expect(runs.capital.measure(industry, p.bank)).toMatchObject({ reported: true, category: 'wellCapitalized' });
      // C&I term at 10% CPR, 25 bp skim, 2% liquidity discount.
      const life = 1 / (24 / remaining + 12 * (1 - 0.9 ** (1 / 12)));
      const marketYield = benchmarkRate(rates, 'ust5y') + 0.0275 + Number(q.tiers.commercial.rateAdd[tier]);
      const ordinary = monthlyHazard(probabilityAt(Number(credit.intercept[row]) +
        Number(credit.seasoning[product * credit.buckets]))) * 0.45;
      const hurdle = marketYield + 0.005 * Number(industry.loanPosture[p.bank]) +
        0.0025 + 0.02 * market.stress / life + 1.5 * 12 * Math.max(0, monthlyLoss - ordinary);
      expect(coupon).toBeGreaterThanOrEqual(hurdle);
      expect(fill.price).toBe(1);
      expect(fill.consideration).toBe(fill.principal);
      expect(fill.principal).toBeGreaterThan(0);
      expect(fill.principal).toBeLessThanOrEqual(capacity(p));
      expect(Number(industry.sheet[p.bank * model.sheet.count + model.sheet.cash])).toBeGreaterThanOrEqual(fill.principal / 100);
      expect(p.cash - left.cash).toBe(fill.principal);
      expect(p.principal - left.principal).toBe(fill.principal);
      expect(buy(p) - buy(left)).toBe(fill.principal);
    }
  }
  expect(active).toBeGreaterThan(0);
  expect({ room, desk }).toEqual(before);
  expect(industry.sheet).toEqual(sheet);
  expect(bank.ledger.balances).toEqual(balances);
  expect(bank.ledger.journal).toHaveLength(entries);
  expect(material.nextId).toBe(id);
  expect(material.loans.some((l) => l.id === id)).toBe(false);
}

for (const [name, config] of [['shipped', bankConfig], ['lenient', lenient]] as const) {
  describe(name + ' enforcement, four times the legal limit', () => {
    it('refuses the original live pipeline without reserving a cent', () => checkPlacement(config, true));
    it('fully subscribes each possible new term file at par before booking', () => checkPlacement(config, false));
  });
}
