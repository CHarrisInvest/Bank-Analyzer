import { bankConfig } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  accrueLoanInterest, assessLoans, beginLoanMonth, buildCatalog, capitalize, cashBalance, checkBank,
  closePeriod, collateralPosition, createLossRates, createPlayerBank, fundBank, houseFundingPlan,
  joinHomeLoanBank, LATE, LATE_SLOTS, ledgerBalance, loanCollateral, loanParams, ORDINARY_STANDING,
  ordinarySaleMarket, originateLoans, PAYING, provideForLoans, sellFromPortfolio, settleStock, takeAdvance,
  type LoanAction, type MarketRates, type PlayerBank, type PoolSale,
} from '../src/index';
import { playerLots } from '../src/bank/loan-inventory';

const c = buildCatalog(bankConfig);
const rates: MarketRates = { fedFunds: 0.045, iorb: 0.045875, sofr: 0.045, prime: 0.075,
  mortgage30y: 0.06, curveMonths: [3, 360], curveYields: [0.04, 0.05] };
const product = (id: string) => c.loans.findIndex((x) => x.id === id);
const multi = product('multifamily'), auto = product('auto_direct'), ci = product('ci_term');
const construction = product('construction_1to4');
const pool = (product: number, share = 1): PoolSale => ({ product, kind: 'paying', share });
const list = (bank: PlayerBank, poolSales: PoolSale[], loanActions: LoanAction[] = [], reserved = new Map<number, number>()) =>
  playerLots(c, { bank, meta: { monthIndex: 2 } }, { poolSales, loanActions }, reserved);

function stock(bank: PlayerBank, product: number, amount: number, age = 0) {
  const g = bank.loans.grid, cell = (product * c.tiers + 2) * g.buckets + age;
  g.balance[cell] = amount;
  g.coupon[cell] = 0.0675;
  g.remTerm[cell] = 48;
  return cell;
}

function individual(bank: PlayerBank, amount: number) {
  const m = bank.loans.material, id = m.nextId++;
  m.loans.push({ id, borrower: 'Borrower ' + id, industry: -1, county: -1, product: multi, tier: 2, made: 0,
    cohort: m.quarter, lent: amount, participated: 0, balance: amount, stage: PAYING, health: 0, cover: 1,
    rating: 2, reviewed: 0, watch: false, secured: false, modified: false, exit: false,
    loanToValue: 0.7, debtService: 1.3, share: 1, lead: '' });
  return id;
}

/** Two closed periods on the bank's actual books. The second clears the fresh balance. */
function funded(product: number) {
  const bank = createPlayerBank(c, 'Fixture'), { loans, ledger } = bank;
  capitalize(c, bank, { commonStock: 300_000_000, surplus: 2_700_000_000, preOpeningCosts: 150_000_000 });
  const volume = new Float64Array(c.loans.length * c.tiers), row = product * c.tiers + 2;
  volume[row] = 200_000_000;
  for (let period = 0; period < 2; period++) {
    beginLoanMonth(c, loans, ledger, period, period === 0, loanParams(c, rates));
    if (period === 0) {
      originateLoans(c, loans, ledger, period, volume, new Float64Array(volume.length).fill(0.0675), new Float64Array(volume.length));
      if (product === multi) {
        joinHomeLoanBank(c, bank, period);
        takeAdvance(c, bank, period, rates, 126_000_000, 12);
        settleStock(c, bank, period);
      }
    }
    provideForLoans(c, loans, ledger, period);
    accrueLoanInterest(c, loans, ledger, period);
    if (product === auto && period === 1) {
      // The opening half-month costs 4.6875% / 24 = 1/512. A $960,000
      // window draw adds $958,125 net of $1,875 interest.
      const plan = houseFundingPlan(c, cashBalance(c, bank) + 95_812_500);
      fundBank(c, bank, period, rates, ORDINARY_STANDING, { ...plan, steps: [{ step: 'discountWindow', use: true }] });
    }
    closePeriod(c.chart, ledger);
    expect(checkBank(c, bank)).toEqual([]);
  }
  return bank;
}

describe('continued coverage of the seller at lock, in cents', () => {
  it.each([
    [multi, 'homeLoanBank', c.roles.homeLoanBankAdvances, 126_000_000, 140_000_000, 19_999_999],
    [auto, 'discountWindow', c.roles.discountWindow, 96_000_000, 120_000_000, 40_000_000],
  ] as const)('limits product %i to the last cent that still covers %s', (p, lender, account, debt, initial, safe) => {
    const bank = funded(p), loanAccount = c.loans[p]?.ledger.balance;
    if (!loanAccount) throw new Error('Missing loan account');
    expect(ledgerBalance(c, bank.ledger, loanAccount)).toBe(200_000_000);
    expect(ledgerBalance(c, bank.ledger, account)).toBe(-debt);
    expect(loanCollateral(c, bank.loans)[lender]).toBe(initial);
    const before = structuredClone(bank);
    // At 70%, the engine floors 180,000,000 × 0.7 to 125,999,999.
    // 180,000,001 is the first balance covering the advance.
    for (const share of [p === multi ? 0.1 : 0.2, 1]) {
      expect(list(bank, [pool(p, share)])).toMatchObject([{ product: p, principal: safe }]);
    }
    expect(bank).toEqual(before);
    // Independently post each candidate sale on a copy with no securities.
    // Use a share half a cent into each integer sale amount.
    for (const amount of [safe, safe + 1]) {
      const copy = structuredClone(bank), { loans, ledger } = copy;
      beginLoanMonth(c, loans, ledger, 2, false, loanParams(c, rates));
      const loss = createLossRates(loans.grid);
      assessLoans(c, loans, null, loss);
      sellFromPortfolio(c, loans, ledger, 2, [pool(p, (amount + 0.5) / 200_000_000)], loss, rates, ordinarySaleMarket(c));
      expect(loans.sales.month.poolSold[p]).toBe(amount);
      expect(ledgerBalance(c, ledger, loanAccount)).toBe(200_000_000 - amount);
      expect(ledgerBalance(c, ledger, account)).toBe(-debt);
      const after = collateralPosition(c, copy, rates);
      expect(after.loans[lender]).toBe(debt - (amount - safe));
      expect(after.spare).toBe(safe - amount);
    }
  });

  it('refuses a whole loan one cent too large without spending room on the refusal', () => {
    const bank = createPlayerBank(c, 'Fixture');
    stock(bank, multi, 200_000_000);
    const over = individual(bank, 20_000_000), exact = individual(bank, 19_999_999);
    bank.borrowings.advances.balance[11] = 120_000_000;
    bank.borrowings.advances.rate[11] = 0.04;
    bank.borrowings.overnightAdvances = 6_000_000;
    bank.borrowings.due[0] = 123;
    bank.borrowings.weighted[0] = 456;
    const before = structuredClone(bank);
    const sell = (loan: number): LoanAction => ({ loan, action: 'sell' });
    expect(list(bank, [], [sell(over)])).toEqual([]);
    expect(list(bank, [pool(multi)], [sell(over), sell(exact)])).toMatchObject([
      { material: exact, principal: 19_999_999, whole: true, partial: 0 },
    ]);
    expect(bank).toEqual(before);
  });

  it('spends one shared allowance on prior pooled claims, participations and the remaining pool', () => {
    const bank = createPlayerBank(c, 'Fixture');
    const cell = stock(bank, multi, 200_000_000);
    bank.borrowings.overnightAdvances = 126_000_000;
    const a = individual(bank, 20_000_000), b = individual(bank, 30_000_000);
    const part = (loan: number): LoanAction => ({ loan, action: 'participate', share: 0.5 });
    const claims = new Map([[cell, 1_200_000]]);
    const before = structuredClone({ bank, claims });
    // 19,999,999 safe minus 1,200,000 reserved and 10,000,000 on a.
    expect(list(bank, [pool(multi)], [part(a), part(a), part(b)], claims)).toMatchObject([
      { material: a, principal: 10_000_000, partial: 10_000_000 },
      { material: b, principal: 8_799_999, partial: 8_799_999 },
    ]);
    expect(list(bank, [pool(multi)], [part(a)], claims)).toMatchObject([
      { material: a, principal: 10_000_000 }, { cell, principal: 8_799_999, whole: true },
    ]);
    expect({ bank, claims }).toEqual(before);
  });

  it('uses the whole collateral book, shares room across products and keeps lenders separate', () => {
    const bank = createPlayerBank(c, 'Fixture');
    const car = stock(bank, auto, 100), business = stock(bank, ci, 100);
    stock(bank, construction, 100);
    stock(bank, multi, 100);
    bank.borrowings.discountWindow = 133;
    bank.borrowings.overnightAdvances = 63;
    const claims = new Map([[business, 10], [car, 10]]);
    // Construction is outside the market but still lends 40 at the window.
    // With auto held at 90 it lends 54, leaving C&I to cover 39 on 60.
    expect(list(bank, [pool(ci)], [], claims)).toMatchObject([{ product: ci, principal: 30 }]);
    // A quarter of 90 sells 22, leaving 68 auto lending 40. C&I must
    // now lend 53, requiring 82. The Home Loan Bank still needs 90.
    expect(list(bank, [pool(construction), pool(auto, 0.25), pool(ci), pool(multi)], [], claims)).toMatchObject([
      { product: auto, principal: 22 }, { product: ci, principal: 8 }, { product: multi, principal: 10 },
    ]);
    bank.borrowings.discountWindow = 153;
    expect(list(bank, [pool(auto), pool(ci), pool(multi)], [], claims)).toMatchObject([{ product: multi, principal: 10 }]);
  });
