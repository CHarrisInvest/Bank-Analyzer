import { describe, expect, it } from 'vitest';
import { DEPOSIT_SEGMENTS, type DepositModel, type DepositSegment } from '@denovo/data-schema';
import { classifyBanks, reallocateDeposits, spreadPool, tierOf, type BankFacts, type OfficeColumns } from '../src/deposits/banks';
import { loadDepositsConfig } from '../src/deposits/config';
import { collectAccounts, parseCreditUnions, parseOffices, parseUnbanked, parseZipCounties } from '../src/deposits/ncua';
import { fitHuber, logCorrelation, nonNegativeLeastSquares, quantile } from '../src/deposits/potential';
import { RCE_ITEMS, nationalSegmentShares, parseRce, splitSegments } from '../src/deposits/segments';

const config = await loadDepositsConfig();

describe('deposit potential fit', () => {
  it('recovers known coefficients and never returns a negative one', () => {
    const x = Array.from({ length: 40 }, (_, i) => [i + 1, ((i * 7) % 11) + 1]);
    const exact = nonNegativeLeastSquares(x, x.map(([a, b]) => 2 * (a ?? 0) + 3 * (b ?? 0)), x.map(() => 1));
    expect(exact[0]).toBeCloseTo(2, 9);
    expect(exact[1]).toBeCloseTo(3, 9);
    // The unconstrained fit would give the second term a negative coefficient.
    const dropped = nonNegativeLeastSquares(x, x.map(([a, b]) => 2 * (a ?? 0) - 0.5 * (b ?? 0)), x.map(() => 1));
    expect(dropped[1]).toBe(0);
    expect(dropped[0]).toBeGreaterThan(0);
  });

  it('is not pulled by a few counties with piled-up deposits', () => {
    const x = Array.from({ length: 200 }, (_, i) => [100 + i * 10, 5 + (i % 13)]);
    const y = x.map(([a, b], i) => (0.2 * (a ?? 0) + 40 * (b ?? 0)) * (1 + 0.02 * Math.sin(i)) + (i % 50 === 0 ? 50_000 : 0));
    const fit = fitHuber(x, y, x.map(([a]) => Math.sqrt(a ?? 1)), config.potential);
    expect(fit.coefficients[0]).toBeGreaterThan(0.17);
    expect(fit.coefficients[0]).toBeLessThan(0.23);
    expect(fit.downweighted).toBeGreaterThanOrEqual(4);
  });

  it('computes quantiles and log correlation', () => {
    expect(quantile([4, 1, 3, 2], 0.5)).toBe(2.5);
    expect(quantile([], 0.99)).toBe(0);
    expect(logCorrelation([1, 10, 100, 0], [2, 20, 200, 5])).toBeCloseTo(1, 12);
  });
});

const bank = (id: number, over: Partial<BankFacts>): BankFacts => ({ id, offices: 20, deposits: 1e9, specGroup: 4, industrial: false, realName: `Bank ${id}`, hcRealName: '', ...over });

describe('deposit models', () => {
  it('applies the rules in order, with keywords and overrides first', () => {
    const banks = [
      bank(0, {}),
      bank(1, { deposits: 300e9, offices: 3000 }),
      bank(2, { deposits: 30e9, offices: 2, specGroup: 9 }),
      bank(3, { specGroup: 3, offices: 1 }),
      bank(4, { industrial: true, offices: 1 }),
      bank(5, { deposits: 9e9, offices: 3 }),
      bank(6, { deposits: 50e9, offices: 1, hcRealName: 'Charles Schwab Corporation, The' }),
      bank(7, { deposits: 5e8, offices: 2 }),
      bank(8, { offices: 1 }),
      bank(9, { deposits: 50e9, offices: 400, realName: 'Schwab Valley Bank' }),
    ];
    const offices: OfficeColumns = { inst: [7, 7, 0], county: [0, 0, 0], serviceType: [13, 13, 11], main: [1, 0, 1], deposits: [1, 1, 1] };
    const result = classifyBanks(banks, offices, config.classification, new Map<number, DepositModel>([[8, 'card_bank']]));
    expect(result.map((entry) => entry.model)).toEqual([
      'branch_retail', 'money_center_wholesale', 'custodial_trust', 'card_bank', 'ilc_or_captive', 'digital_national',
      'brokerage_sweep', 'digital_national', 'card_bank', 'branch_retail',
    ]);
    expect(result[8]?.rule).toBe('override file');
  });
});

describe('reallocation', () => {
  // Counties 0 and 1 are in state 0, county 2 in state 1. Potentials 100, 300, 600.
  const base = {
    potential: [100, 300, 600],
    population: [1000, 1000, 1000],
    countyState: [0, 0, 1],
    weights: { corporate: [1, 1, 2], digital: [1, 3, 6], custodial: [0, 1, 1] },
  };
  const settings = {
    split: { ...config.split, populationTiers: [5000], capQuantile: 1, kLocal: 1, nonBranchLocalShare: 0.1 },
    reallocation: { ...config.reallocation, nationalFootprintStates: 2 },
  };

  it('moves a branch bank\'s head-office excess to its own offices and keeps its total', () => {
    // Bank 0: main office in county 0 holds 1,000; branches in counties 0 and 1 hold 40 and 60.
    const offices: OfficeColumns = { inst: [0, 0, 0], county: [0, 0, 1], serviceType: [11, 11, 11], main: [1, 0, 0], deposits: [1000, 40, 60] };
    const out = reallocateDeposits({ ...base, models: ['branch_retail'], offices }, settings);
    // Cap in county 0 = max(60, 100 / 2) = 60, so 940 leaves the main office.
    expect(out.tierCaps[0]).toBe(60);
    expect(out.adjusted.reduce((s, v) => s + v, 0)).toBeCloseTo(1100, 9);
    // County weights: 2 offices x 100 against 1 office x 300.
    expect((out.adjusted[0] ?? 0) + (out.adjusted[1] ?? 0)).toBeCloseTo(100 + 940 * 0.4, 9);
    expect(out.adjusted[2]).toBeCloseTo(60 + 940 * 0.6, 9);
    expect(out.pools).toEqual([]);
    expect(out.movedWithinBank[0]).toBeCloseTo(940 * 0.4 * 0.4 + 940 * 0.6, 6);
  });

  it('pools the deposits of non-branch banks by channel and footprint', () => {
    const offices: OfficeColumns = { inst: [0, 1, 2], county: [0, 0, 2], serviceType: [11, 11, 11], main: [1, 1, 1], deposits: [500, 500, 50] };
    const out = reallocateDeposits({ ...base, models: ['digital_national', 'money_center_wholesale', 'custodial_trust'], offices }, settings);
    // Digital bank keeps 10% of county potential (10); 490 spreads nationally 1:3:6.
    expect(out.adjusted[0]).toBe(10);
    expect([...out.countyVirtual.digital]).toEqual([49, 147, 294]);
    // Money center: office limit is county potential over its two deposit offices (50). It is present
    // in one state of two, so the rest spreads over that state's counties only.
    expect(out.pools[1]).toEqual({ inst: 1, channel: 'corporate', amount: 450, states: [0] });
    expect([...out.countyVirtual.corporate]).toEqual([225, 225, 0]);
    // The custodial bank is under its local limit (60): nothing moves.
    expect(out.pools.length).toBe(2);
    expect(out.pooled[2]).toBe(0);
  });

  it('spreads pools and assigns population tiers', () => {
    const target = new Float64Array(3);
    spreadPool(target, 90, [1, 2, 6], [0, 0, 1], [0]);
    expect([...target]).toEqual([30, 60, 0]);
    expect(() => spreadPool(target, 1, [0, 0, 0], [0, 0, 1], null)).toThrow(/no county weight/);
    expect([24_999, 25_000, 3_000_000].map((people) => tierOf(people, [25_000, 100_000]))).toEqual([0, 1, 2]);
  });
});

describe('NCUA and crosswalk readers', () => {
  it('finds accounts in whichever file has them, whatever the header case', () => {
    const accounts = collectAccounts(
      [
        [{ CU_NUMBER: '7', ACCT_018: '100' }, { CU_NUMBER: '9', ACCT_018: '' }],
        [{ CU_NUMBER: '7', Acct_997: '5' }],
      ],
      ['ACCT_018', 'ACCT_997'],
    );
    expect(accounts.get(7)).toEqual({ ACCT_018: 100, ACCT_997: 5 });
    expect(accounts.get(9)).toEqual({ ACCT_018: 0 });
    expect(() => collectAccounts([[{ CU_NUMBER: '7', ACCT_018: '1' }]], ['ACCT_010'])).toThrow(/ACCT_010 not found/);
    expect(() => collectAccounts([[{ CU_NUMBER: '7', ACCT_018: 'x' }]], ['ACCT_018'])).toThrow(/not a number/);
  });

  it('reads credit unions, offices, ZIP shares and unbanked rates', () => {
    const [cu] = parseCreditUnions(
      [{ CU_NUMBER: '6', CU_TYPE: '1', CU_NAME: 'FIREMEN ', STATE: 'la', ZIP_CODE: '70004-1234', STATE_CODE: '22', COUNTY_CODE: '51', TOM_CODE: '36  ' }],
      new Map([[6, { ACCT_018: 5 }]]),
    );
    expect(cu).toEqual({ cuNumber: 6, type: 1, name: 'FIREMEN', state: 'LA', zip: '70004', fips: '22051', membershipCode: '36', accounts: { ACCT_018: 5 } });
    expect(
      parseOffices([
        { CU_NUMBER: '6', MainOffice: 'Yes', PhysicalAddressPostalCode: '70458', PhysicalAddressStateCode: 'LA', PhysicalAddressCountyName2: 'Saint Tammany', PhysicalAddressCountry: 'United States' },
        { CU_NUMBER: '6', MainOffice: 'No', PhysicalAddressPostalCode: '', PhysicalAddressStateCode: '', PhysicalAddressCountyName2: '', PhysicalAddressCountry: 'Germany' },
      ]),
    ).toEqual([
      { cuNumber: 6, main: true, zip: '70458', state: 'LA', countyName: 'Saint Tammany', domestic: true },
      { cuNumber: 6, main: false, zip: '', state: '', countyName: '', domestic: false },
    ]);
    const zips = parseZipCounties([{ ZIP: '501', COUNTY: '36103', BUS_RATIO: '1', TOT_RATIO: '1' }]);
    expect(zips.get('00501')).toEqual([{ fips: '36103', business: 1, total: 1 }]);
    const unbanked = parseUnbanked([{ geography: 'All', unbanked_pct_2023: '4.2', unbanked_pct_2025: '4.1' }, { geography: 'AL', unbanked_pct_2023: '5.2', unbanked_pct_2025: '6.4' }], 'file');
    expect(unbanked.year).toBe(2025);
    expect(unbanked.rates.get('AL')).toBeCloseTo(0.064, 12);
    expect(() => parseUnbanked([{ geography: 'AL', unbanked_pct_2025: '6.4' }], 'file')).toThrow(/no national/);
  });
});

describe('segments', () => {
  const codes = Object.values(RCE_ITEMS);
  const line = (values: Partial<Record<keyof typeof RCE_ITEMS, number>>, rssd: number) =>
    [rssd, ...Object.keys(RCE_ITEMS).map((key) => values[key as keyof typeof RCE_ITEMS] ?? '')].join('\t');
  const text = [
    ['"IDRSSD"', ...codes].join('\t'),
    ['', ...codes.map(() => 'description')].join('\t'),
    // A large bank reporting the consumer breakdown: half its transaction accounts are consumer.
    line({ transaction: 400, nontransaction: 600, publicTransaction: 20, publicNontransaction: 30, moneyMarket: 200, otherSavings: 200, timeUnder100: 60, time100to250: 40, timeOver250: 100,
      consumerNoninterestTransaction: 120, consumerInterestTransaction: 80, consumerMoneyMarket: 150, otherMoneyMarket: 50, consumerSavings: 180, otherSavingsNonConsumer: 20 }, 1),
    // A small bank that does not.
    line({ transaction: 100, nontransaction: 100, moneyMarket: 40, otherSavings: 40, timeUnder100: 20 }, 2),
    '',
  ].join('\r\n');

  it('sums the deposit schedule and derives national shares that add to one', () => {
    const rce = parseRce(text, 'rce');
    expect(rce.filers).toBe(2);
    expect(rce.consumerReporters).toBe(1);
    expect(rce.all.transaction).toBe(500);
    expect(rce.reporters.transaction).toBe(400);
    const shares = nationalSegmentShares(rce, config.segments);
    expect(Object.values(shares).reduce((s, v) => s + v, 0)).toBeCloseTo(1, 12);
    // Consumer share of transaction accounts among reporters (200 / 400) applied to all 500.
    expect(shares.consumerTransaction).toBeCloseTo(250 / 1200, 12);
    expect(shares.publicFunds).toBeCloseTo(50 / 1200, 12);
    expect(shares.consumerTime).toBeCloseTo(120 / 1200, 12);
    expect(() => parseRce(text.replace('RCON2215', 'RCONXXXX'), 'rce')).toThrow(/RCON2215 not found/);
  });

  it('splits county totals so rows are exact and columns match the national split', () => {
    const shares = Object.fromEntries(DEPOSIT_SEGMENTS.map((segment, k) => [segment, [0.1, 0.2, 0.1, 0.15, 0.3, 0.05, 0.1][k]])) as Record<DepositSegment, number>;
    const totals = [100, 400, 500, 0, 50];
    const drivers = Object.fromEntries(DEPOSIT_SEGMENTS.map((segment, k) => [segment, [1 + k, 4, 5 - k * 0.5, 2, 0]])) as Record<DepositSegment, number[]>;
    const out = splitSegments(totals, shares, drivers, 80);
    totals.forEach((total, c) => {
      expect(DEPOSIT_SEGMENTS.reduce((s, segment) => s + (out[segment][c] ?? 0), 0)).toBeCloseTo(total, 9);
    });
    for (const segment of DEPOSIT_SEGMENTS) {
      expect(out[segment].reduce((s, v) => s + v, 0) / 1050).toBeCloseTo(shares[segment], 6);
    }
    // County 4 has deposits but no driver: it starts from the national split, so every segment is present.
    for (const segment of DEPOSIT_SEGMENTS) expect(out[segment][4]).toBeGreaterThan(0);
  });
});
