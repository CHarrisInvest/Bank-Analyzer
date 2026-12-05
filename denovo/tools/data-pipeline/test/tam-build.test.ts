import { describe, expect, it } from 'vitest';
import { BRANCH_FILE_COLUMNS, LOAN_MARKETS, decodeColumns, encodeColumns, type GeoIndex, type GeoStates } from '@denovo/data-schema';
import { buildLoanFeeTam, type TamInputs } from '../src/tam/build';
import { loadCallReportMapping } from '../src/tam/call-report';
import { loadLoanFeeTamConfig, loanFeeTamConfigSchema, type LoanFeeTamConfig } from '../src/tam/config';
import { renderTamReport } from '../src/tam/report';
import type { HmdaCut, HmdaYear } from '../src/tam/sources';

/** Ten counties: 0-5 in state AA, 6-9 in state BB, with 10,000 to 100,000 people. Every feature scales with population. */
const N = 10;
const M = 1e6;
const people = (c: number) => (c + 1) * 10_000;
const PEOPLE = 550_000;
const fips = (c: number) => `${c < 6 ? '01' : '02'}${String(c + 1).padStart(3, '0')}`;
const geoIndex: GeoIndex = {
  schemaVersion: 1, canvas: { width: 100, height: 100 }, frames: [], lods: [], neighbors: { file: 'n.bin', radiusMiles: 150, pairs: 0 },
  counties: Array.from({ length: N }, (_, idx) => ({
    idx, fips: fips(idx), name: `Vale ${idx} County`, state: idx < 6 ? 0 : 1, cbsa: null, frame: 'main', lon: 0, lat: 0, x: 0, y: 0, landSqMi: 100, pointMarket: false, adjacent: [],
  })),
};
const states: GeoStates = {
  schemaVersion: 1,
  states: [
    { idx: 0, fips: '01', abbr: 'AA', name: 'Alphaland', freelyAssociated: false, counties: [0, 1, 2, 3, 4, 5] },
    { idx: 1, fips: '02', abbr: 'BB', name: 'Betaland', freelyAssociated: false, counties: [6, 7, 8, 9] },
  ],
};
const PER_HEAD: Record<string, number> = { households: 0.4, gdp: 10 };
const CONSTANT: Record<string, number> = {
  homeownershipRate: 0.6, medianHomeValue: 200_000, vehiclesPerHousehold: 2, medianHouseholdIncome: 60_000, priceParityHousing: 1, age65to74: 0.1, age75Plus: 0.05, perCapitaPersonalIncome: 50_000,
};
const feature = (name: string): Float64Array =>
  name in CONSTANT ? new Float64Array(N).fill(CONSTANT[name] ?? 0) : Float64Array.from({ length: N }, (_, c) => people(c) * (PER_HEAD[name] ?? 1));
/** Value of owner-occupied homes per resident. */
const HOME_VALUE = 0.4 * 0.6 * 200_000;

/** Banks 0-3 with RSSD ids 101-104. Bank 2 files no call report; bank 3's offices have no adjusted deposits. */
const OFFICES = [
  { inst: 0, county: 0, adjustedDeposits: 100, deposits: 1 },
  { inst: 0, county: 1, adjustedDeposits: 300, deposits: 1 },
  { inst: 1, county: 2, adjustedDeposits: 50, deposits: 50 },
  { inst: 2, county: 3, adjustedDeposits: 10, deposits: 10 },
  { inst: 3, county: 6, adjustedDeposits: 0, deposits: 100 },
  { inst: 3, county: 7, adjustedDeposits: 0, deposits: 300 },
];
const branches = decodeColumns(
  encodeColumns(
    OFFICES.length,
    BRANCH_FILE_COLUMNS.map((spec) => ({ name: spec.name, type: spec.type, values: OFFICES.map((office) => (office as Record<string, number>)[spec.name] ?? (spec.name === 'establishedYear' ? 1990 : 0)) })),
  ),
);

const mapping = await loadCallReportMapping();
const ITEMS = Object.values(mapping.sections).flatMap((section) => Object.keys(section.items));
/** A bank's call report: the given items in millions of dollars, everything else zero. */
const filing = (millions: Record<string, number>) => Object.fromEntries(ITEMS.map((item) => [item, (millions[item] ?? 0) * M]));
const BIG = {
  firstLien: 800, heloc: 50, juniorLien: 50, auto: 100, card: 100, otherRevolving: 10, otherConsumer: 40, ci: 500, creOwnerOccupied: 100, creNonOwner: 200, multifamily: 60,
  construction1to4: 20, otherConstruction: 30, farmland: 40, agProduction: 30, leases: 10, municipal: 10, nonbankFinancial: 100, nonbankFinancialMortgage: 30,
  nonbankFinancialPrivateEquity: 20, securities: 25, allOther: 15, depositories: 5, foreignGovernments: 5,
  // The lines above add to 2,300 without the two parts of loans to non-bank financial companies.
  unearnedIncome: 10, totalLoans: 2290,
  smallBusinessCommercial: 60, smallBusinessRealEstate: 40, smallFarmProduction: 10, personalTrustManaged: 70,
};
const call = new Map([
  [101, filing(BIG)],
  [102, filing({ firstLien: 200, totalLoans: 200, smallBusinessCommercial: 40, smallFarmRealEstate: 5 })],
  [104, filing({ ci: 100, totalLoans: 100, smallBusinessRealEstate: 80 })],
  [999, filing({ firstLien: 50, totalLoans: 50 })],
]);

/** Counties 5, 8 and 9 are not in the HMDA files; state BB has a supplement, state AA does not. */
const REPORTED = [0, 1, 2, 3, 4, 6, 7];
const cut = (areas: readonly (readonly [string, Record<number, number>])[]): HmdaCut =>
  new Map(areas.map(([area, codes]) => [area, new Map(Object.entries(codes).map(([code, amount]) => [Number(code), amount]))]));
const hmdaYear = (year: number, purposes: Record<number, number>): HmdaYear => ({
  year,
  purposes: cut([
    ...REPORTED.map((c) => [fips(c), { ...Object.fromEntries(Object.entries(purposes).map(([code, perHead]) => [code, perHead * people(c)])), 5: 7 }] as const),
    ...(year === 2025 ? [['99999', { 1: 123 }] as const] : []),
  ]),
  types: cut(REPORTED.map((c) => [fips(c), { 1: 900 * people(c), 2: 100 * people(c) }] as const)),
  // What the whole state did: its 340,000 residents at the same rates.
  statePurposes: cut([['BB', Object.fromEntries(Object.entries(purposes).map(([code, perHead]) => [code, perHead * 340_000]))]]),
  stateTypes: cut([['BB', { 1: 80, 3: 20 }]]),
});
const hmda = [hmdaYear(2024, { 1: 1000, 31: 500, 32: 100, 2: 50 }), hmdaYear(2025, { 1: 2000, 31: 500, 32: 100, 2: 50, 4: 10 })];

const inputs: TamInputs = {
  geo: { geoIndex, states },
  asOf: '2026-06-30',
  feature,
  bankRssd: [101, 102, 103, 104],
  branches,
  call,
  creditUnionLoans: { auto: 100 * M, mortgage: 400 * M, card: 0, otherConsumer: 0, memberBusiness: 100 * M },
  hmda,
  cra: {
    years: [
      { year: 2024, smallBusiness: new Map([[fips(0), 100 * M], [fips(1), 300 * M]]), smallFarm: new Map() },
      { year: 2025, smallBusiness: new Map([[fips(0), 200 * M], [fips(1), 600 * M], ['99001', 5 * M]]), smallFarm: new Map([[fips(4), 50 * M]]) },
    ],
    reporters: new Set([101, 555]),
    reporterYear: 2025,
  },
  farm: null,
  combinedAreas: { '01901': [fips(0), fips(1)] },
  retailSales: 1e9,
};

const BASE = await loadLoanFeeTamConfig();
const CONFIG: LoanFeeTamConfig = loanFeeTamConfigSchema.parse({ ...BASE, gates: { ...BASE.gates, minBanksWithCallReport: 0.75, hmdaMinCounties: 7, craMinCounties: 2, perCapitaMinPopulation: 0 } });
const assets = buildLoanFeeTam(inputs, CONFIG);
const table = decodeColumns(assets.tam);
const col = (name: string): ArrayLike<number> => {
  const values = table.columns[name];
  if (!values) throw new Error(`no column ${name}`);
  return values;
};
/** Columns are single precision. */
const near = (actual: number | undefined, expected: number) => expect(Math.abs((actual ?? Number.NaN) - expected)).toBeLessThanOrEqual(Math.abs(expected) * 1e-6 + 1e-6);
const loan = (id: string) => {
  const entry = assets.meta.loans.find((market) => market.id === id);
  if (!entry) throw new Error(`no market ${id}`);
  return entry;
};
const total = (values: ArrayLike<number>) => Array.from(values).reduce((sum, value) => sum + value, 0);

describe('loan and fee TAM build', () => {
  it('passes its checks and writes every column the description names', () => {
    expect(assets.summary.gates.filter((gate) => !gate.pass)).toEqual([]);
    expect(assets.meta.count).toBe(N);
    expect(Object.keys(table.columns).sort()).toEqual(assets.meta.columns.map((column) => column.name).sort());
    expect(assets.meta.loans.map((market) => market.id)).toEqual([...LOAN_MARKETS]);
    for (const market of assets.meta.loans) near(total(col(market.stockColumn)), market.national.stock);
  });

  it('builds national stocks from bank loans, credit union loans and the share held elsewhere', () => {
    expect(loan('mortgage').national).toEqual({ banks: 1000 * M, creditUnions: 300 * M, other: 3900 * M, stock: 5200 * M });
    expect(loan('homeEquity').national.stock).toBeCloseTo((100 * M + 100 * M) / 0.9, 3);
    expect(loan('ci').national.banks).toBe(600 * M);
    expect(loan('ci').national.creditUnions).toBeCloseTo(20 * M, 3);
    expect(loan('creOffice').national.stock).toBeCloseTo((40 * M + 5 * M) / 0.6, 3);
    expect(loan('auto').national.stock).toBe(400 * M);
    expect(loan('auto').flow).toEqual({ column: null, turnover: 0.45, national: 180 * M });
    expect(assets.meta.nationalPools.map((pool) => [pool.id, pool.banks])).toEqual([
      ['mortgageWarehouse', 30 * M], ['fundFinance', 20 * M], ['otherNonbankFinancial', 50 * M], ['securitiesBased', 25 * M], ['otherLoans', 25 * M],
    ]);
  });

  it('reconciles the loans it places with total loans, and counts filers outside the game', () => {
    const summary = assets.summary.callReport;
    expect(summary.totalLoans).toBe(2600 * M);
    expect(summary.assigned).toBeCloseTo(2600 * M, 3);
    expect(summary).toMatchObject({ filers: 4, banks: 4, banksMatched: 3, unmatchedBanks: [2], filersOutsideGame: { count: 1, loans: 50 * M } });
    const off = buildLoanFeeTam({ ...inputs, call: new Map([...call, [102, filing({ firstLien: 200, totalLoans: 300 })]]) }, CONFIG);
    expect(off.summary.gates[0]?.pass).toBe(false);
  });

  it('spreads a market over counties by its driver', () => {
    for (let c = 0; c < N; c += 1) {
      near(col('stockAuto')[c], (400 * M * people(c)) / PEOPLE);
      near(col('stockMortgage')[c], (5200 * M * people(c)) / PEOPLE);
    }
    // 15% of business loans follow small business balances, of which county 3 has none and county 1 has 75 of 220.
    const ci = loan('ci').national.stock;
    near(col('stockCi')[3], ci * 0.85 * (people(3) / PEOPLE));
    near(col('stockCi')[1], ci * (0.85 * (people(1) / PEOPLE) + 0.15 * (75 / 220)));
  });

  it('takes mortgage lending from HMDA: latest level, all years for the county pattern, gaps filled', () => {
    for (let c = 0; c < N; c += 1) {
      near(col('flowMortgagePurchase')[c], 2000 * people(c));
      near(col('flowMortgageRefinance')[c], 600 * people(c));
      near(col('flowMortgage')[c], 2600 * people(c));
      near(col('flowHomeEquity')[c], 60 * people(c));
    }
    // County 5 from its state's ratio to home values; counties 8 and 9 from what the state total leaves over.
    expect(Array.from(col('mortgageFlowFlag'))).toEqual([0, 0, 0, 0, 0, 3, 0, 0, 1, 1]);
    const summary = assets.summary.hmda;
    expect(summary.levels).toEqual([7, 2, 0, 1, 0, 0]);
    expect(summary.groups[0]).toEqual({ group: 'purchase', byYear: [300 * M, 600 * M], national: 2000 * PEOPLE });
    expect(summary.stateSplits).toEqual([{ state: 'BB', counties: 2, amount: 190_000 * (3000 + 1200 + 110) }]);
    expect(summary.leftOut).toEqual([{ code: 5, amount: 49 }]);
    expect(summary.unmatched).toEqual({ codes: 1, amount: 123 });
    expect(loan('mortgage').flow).toMatchObject({ column: 'flowMortgage', national: 2600 * PEOPLE });
    expect(loan('mortgage').flow.turnover).toBeCloseTo((2600 * PEOPLE) / (5200 * M), 12);
    expect(assets.summary.mortgageLoanToValue).toBeCloseTo((5200 * M) / (HOME_VALUE * PEOPLE), 12);
  });

  it('estimates the government-guaranteed share where HMDA has no county figure', () => {
    Array.from(col('mortgageGovernmentShare')).forEach((value, c) => near(value, c >= 8 ? 0.2 : 0.1));
    expect(assets.meta.mortgage.national.governmentShare).toBeCloseTo((0.1 * 360_000 + 0.2 * 190_000) / PEOPLE, 12);
  });

  it('places small loans of CRA reporters by CRA lending and of other banks by their offices', () => {
    // Bank 0 reports (100 by CRA pattern 1:3), bank 1 does not (40 at its office), bank 3 does not (80 by reported deposits 1:3).
    const stock = Array.from(col('stockSmallBusiness'));
    [25, 75, 40, 0, 0, 0, 20, 60, 0, 0].forEach((millions, c) => near(stock[c], millions * M));
    // Reporters lent 800 on 100 owed, so other banks are taken to lend 8 times what they are owed.
    const flow = Array.from(col('flowSmallBusiness'));
    [200, 600, 320, 0, 0, 0, 160, 480, 0, 0].forEach((millions, c) => near(flow[c], millions * M));
    expect(assets.summary.smallLoans[0]).toMatchObject({ id: 'smallBusiness', bankStock: 220 * M, reporterStock: 100 * M, otherBanks: 120 * M, turnover: 8, bankFlow: 1760 * M });
    near(col('stockSmallFarm')[4], 10 * M);
    near(col('stockSmallFarm')[2], 5 * M);
    near(col('flowSmallFarm')[2], 25 * M);
    expect(assets.summary.cra).toMatchObject({ years: [2024, 2025], counties: 2, reporters: 2, reportersInGame: 1, unmatched: { codes: 1, amount: 5 * M } });
    expect(assets.meta.smallLoans.map((entry) => entry.id)).toEqual(['smallBusiness', 'smallFarm']);
  });

  it('sizes the fee pools', () => {
    const fee = (id: string) => assets.meta.fees.find((entry) => entry.id === id);
    expect(fee('wealth')).toMatchObject({ nationalBanks: 70 * M, switchRate: 0.055, poolColumn: 'poolWealth' });
    expect(fee('wealth')?.national).toBeCloseTo(700 * M, 3);
    expect(fee('merchant')?.national).toBe(0.65e9);
    expect(fee('treasury')).toMatchObject({ unit: 'count', national: 5 * PEOPLE, nationalBanks: null });
    for (let c = 0; c < N; c += 1) {
      near(col('poolTreasury')[c], 5 * people(c));
      near(col('poolMerchant')[c], (0.65e9 * people(c)) / PEOPLE);
    }
    near(total(col('poolInsurance')), 1.04e12);
  });

  it('uses farm output when the farm income file is absent, and the file when it is there', () => {
    expect(assets.summary.farm.levels).toEqual([0, 0, 0, 0, 0, N]);
    const receiptsOnly = loanFeeTamConfigSchema.parse({
      ...CONFIG,
      loans: CONFIG.loans.map((market) => (market.id === 'farmland' ? { ...market, driver: [{ weight: 1, factors: { farmCashReceipts: 1 } }] } : market)),
    });
    // Counties 0 and 1 are one combined area (300, divided 1:2); county 9 is absent and takes its state's ratio to farm output.
    const cashReceipts = new Map<string, number>([['01901', 300], ...[2, 3, 4, 5, 6, 7, 8].map((c): [string, number] => [fips(c), (c + 1) * 10])]);
    const withFarm = buildLoanFeeTam({ ...inputs, farm: { years: [2022], cashReceipts, productionExpenses: new Map(geoIndex.counties.map((county) => [county.fips, 1])) } }, receiptsOnly);
    const farmland = decodeColumns(withFarm.tam).columns['stockFarmland'] ?? [];
    const national = (40 * M) / 0.35;
    [100, 200, 30, 40, 50, 60, 70, 80, 90, 100].forEach((receipts, c) => near(farmland[c], (national * receipts) / 820));
    expect(withFarm.summary.farm.levels).toEqual([7, 2, 0, 1, 0, 0]);
  });

  it('stops on a call report item the mapping does not define', () => {
    const bad = { ...CONFIG, loans: CONFIG.loans.map((market) => (market.id === 'auto' ? { ...market, banks: [{ item: 'nope', share: 1 }] } : market)) };
    expect(() => buildLoanFeeTam(inputs, bad)).toThrow(/call report item nope/);
  });

  it('renders the validation report', () => {
    const html = renderTamReport(assets, { geoIndex, states });
    expect(html).toContain('Home mortgages (first liens)');
    expect(html).toContain('Vale 1 County, AA');
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
  });
});
