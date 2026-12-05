import { describe, expect, it } from 'vitest';
import { nameBank } from '@denovo/config';
import {
  BRANCH_COLUMNS,
  DEPOSIT_SEGMENTS,
  decodeColumns,
  encodeColumns,
  type Bank,
  type GeoIndex,
  type GeoStates,
} from '@denovo/data-schema';
import { buildDeposits, type DepositInputs } from '../src/deposits/build';
import { depositsConfigSchema, loadDepositsConfig, type DepositsConfig } from '../src/deposits/config';
import { buildCreditUnions, normalizeCountyName } from '../src/deposits/credit-unions';
import { NCUA_ACCOUNTS, type NcuaCreditUnion, type NcuaData } from '../src/deposits/ncua';
import { renderDepositsReport } from '../src/deposits/report';
import { RCE_ITEMS, type RceTotals } from '../src/deposits/segments';
import { normalizeName } from '../src/institutions/names';

/** 60 counties: the first 40 in state AA, the rest in state BB. Everything scales with population. */
const N = 60;
const letters = (i: number) => `${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`;
const fips = (i: number) => `${i < 40 ? '01' : '02'}${String(i + 1).padStart(3, '0')}`;
const people = (i: number) => 10_000 * (1 + (i % 7));
const geoIndex: GeoIndex = {
  schemaVersion: 1, canvas: { width: 100, height: 100 }, frames: [], lods: [], neighbors: { file: 'n.bin', radiusMiles: 150, pairs: 0 },
  counties: Array.from({ length: N }, (_, idx) => ({
    idx, fips: fips(idx), name: `Vale ${letters(idx)} County`, state: idx < 40 ? 0 : 1, cbsa: null, frame: 'main', lon: 0, lat: 0, x: 0, y: 0, landSqMi: 100, pointMarket: false, adjacent: [],
  })),
};
const states: GeoStates = {
  schemaVersion: 1,
  states: [
    { idx: 0, fips: '01', abbr: 'AA', name: 'Alphaland', freelyAssociated: false, counties: Array.from({ length: 40 }, (_, i) => i) },
    { idx: 1, fips: '02', abbr: 'BB', name: 'Betaland', freelyAssociated: false, counties: Array.from({ length: 20 }, (_, i) => 40 + i) },
  ],
};

const PER_HEAD: Record<string, number> = {
  population: 1, personalIncome: 50_000, taxableInterest: 500, ordinaryDividends: 700, netCapitalGains: 300, businessPayroll: 20_000,
  establishments1to4: 1 / 50, establishments100to249: 1 / 5000, households: 0.4, gdp: 60_000, gdpMining: 1000, netEarnings: 30_000, transferReceipts: 8000,
};
const CONSTANT: Record<string, number> = {
  medianHouseholdIncome: 70_000, broadbandShare: 0.9, ageUnder18: 0.2, age18to24: 0.1, age25to34: 0.1, age35to44: 0.1, age45to54: 0.1, age65to74: 0.1, age75Plus: 0.1,
  establishments5to9: 0, establishments10to19: 0, establishments20to49: 0, establishments50to99: 0, establishments250to499: 0, establishments500Plus: 0,
};
const feature = (name: string): Float64Array => {
  if (name in PER_HEAD) return Float64Array.from({ length: N }, (_, i) => people(i) * (PER_HEAD[name] ?? 0));
  if (name in CONSTANT) return new Float64Array(N).fill(CONSTANT[name] ?? 0);
  throw new Error(`no feature ${name}`);
};

/**
 * Banks 0-59: one per county, main office holding $20,000 a head and a small branch next door.
 * Bank 60: an internet bank with $50 billion at one office in county 0.
 * Bank 61: a branch bank with $30 billion at its head office in county 5 and 19 ordinary branches.
 */
interface Office { inst: number; county: number; serviceType: number; main: number; deposits: number }
const OFFICES: Office[] = [
  ...Array.from({ length: N }, (_, k) => [
    { inst: k, county: k, serviceType: 11, main: 1, deposits: people(k) * 20_000 },
    { inst: k, county: (k + 1) % N, serviceType: 11, main: 0, deposits: people(k) * 2000 },
  ]).flat(),
  { inst: 60, county: 0, serviceType: 13, main: 1, deposits: 50e9 },
  { inst: 61, county: 5, serviceType: 11, main: 1, deposits: 30e9 },
  ...Array.from({ length: 19 }, (_, k) => ({ inst: 61, county: 6 + k * 2, serviceType: 11, main: 0, deposits: 50e6 })),
];
const branches = decodeColumns(
  encodeColumns(
    OFFICES.length,
    BRANCH_COLUMNS.map((spec) => ({
      name: spec.name,
      type: spec.type,
      values: OFFICES.map((office, b) =>
        spec.name === 'x' || spec.name === 'y' ? b : spec.name === 'establishedYear' ? 1990 : (office as unknown as Record<string, number>)[spec.name] ?? 0),
    })),
  ),
);
const banks: Bank[] = Array.from({ length: 62 }, (_, id) => {
  const own = OFFICES.filter((office) => office.inst === id);
  return {
    id, name: `Fictional ${id} Bank`, bkClass: 'NM', regulator: 'FDIC', charter: 'state', hc: null, hqCounty: own[0]?.county ?? 0, established: '1950-01-01',
    specGroup: 4, listing: 'private', exchange: null, offices: own.length, assets: 0, deposits: own.reduce((s, o) => s + o.deposits, 0),
    flags: { communityBank: true, mutual: false, industrial: false, sCorp: false, deNovo: false, trustPowers: false },
  };
});

const accounts = (shares: number): Record<string, number> => ({
  ...Object.fromEntries(Object.values(NCUA_ACCOUNTS).map((code) => [code, 0])),
  [NCUA_ACCOUNTS.shares]: shares, [NCUA_ACCOUNTS.assets]: shares * 1.2, [NCUA_ACCOUNTS.shareDrafts]: shares * 0.2, [NCUA_ACCOUNTS.shareCertificates]: shares * 0.25,
  [NCUA_ACCOUNTS.iraKeogh]: shares * 0.05, [NCUA_ACCOUNTS.loans]: shares * 0.8, [NCUA_ACCOUNTS.usedVehicleLoans]: shares * 0.2, [NCUA_ACCOUNTS.newVehicleLoans]: shares * 0.1,
  [NCUA_ACCOUNTS.firstMortgages]: shares * 0.3, [NCUA_ACCOUNTS.creditCardLoans]: shares * 0.05, [NCUA_ACCOUNTS.memberBusinessLoans]: shares * 0.05,
  [NCUA_ACCOUNTS.members]: 1000, [NCUA_ACCOUNTS.potentialMembers]: 50_000,
});
const cu = (cuNumber: number, type: number, shares: number, extra: Partial<NcuaCreditUnion> = {}): NcuaCreditUnion => ({
  cuNumber, type, name: `REAL CU ${cuNumber}`, state: 'AA', zip: '', fips: null, membershipCode: '66', accounts: accounts(shares), ...extra,
});
const ncua: NcuaData = {
  creditUnions: [
    // Offices in county 2 (main; 30,000 people) and county 3 (two offices; 40,000 people).
    cu(11, 1, 1e9),
    // No office rows: placed by its mailing ZIP, which is split between counties 7 and 8.
    cu(12, 2, 4e8, { zip: '90007' }),
    cu(13, 3, 7e8),
    // Loan types add to more than total loans.
    cu(14, 1, 1e8, { accounts: { ...accounts(1e8), [NCUA_ACCOUNTS.loans]: 3.5e7 } }),
  ],
  offices: [
    { cuNumber: 11, main: true, zip: '90002', state: 'AA', countyName: '', domestic: true },
    { cuNumber: 11, main: false, zip: '90003', state: 'AA', countyName: '', domestic: true },
    { cuNumber: 11, main: false, zip: '', state: 'AA', countyName: 'Vale DA', domestic: true },
    { cuNumber: 11, main: false, zip: '', state: '', countyName: '', domestic: false },
    { cuNumber: 11, main: false, zip: '99999', state: 'ZZ', countyName: 'Nowhere', domestic: true },
    { cuNumber: 13, main: true, zip: '90002', state: 'AA', countyName: '', domestic: true },
    // ZIP 90007 lies mostly in county 7, but the county is named: county 8.
    { cuNumber: 14, main: true, zip: '90007', state: 'AA', countyName: `Vale ${letters(8)}`, domestic: true },
  ],
  tradeNames: ['Real Trade Name'],
  prior: new Map([[11, { shares: 8e8, members: 800 }]]),
};
const zipCounties = new Map([
  ...[2, 3].map((i): [string, { fips: string; business: number; total: number }[]] => [`9000${i}`, [{ fips: fips(i), business: 1, total: 1 }]]),
  ['90007', [{ fips: fips(7), business: 0.7, total: 0.6 }, { fips: fips(8), business: 0.3, total: 0.4 }, { fips: '99001', business: 0, total: 0 }]] as [string, { fips: string; business: number; total: number }[]],
]);

const rceRow = (values: Partial<Record<keyof typeof RCE_ITEMS, number>>) =>
  Object.fromEntries(Object.keys(RCE_ITEMS).map((key) => [key, values[key as keyof typeof RCE_ITEMS] ?? 0])) as RceTotals['all'];
const reporters = rceRow({
  transaction: 400, nontransaction: 600, publicTransaction: 20, publicNontransaction: 30, moneyMarket: 200, otherSavings: 200, timeUnder100: 60, time100to250: 40, timeOver250: 100,
  consumerNoninterestTransaction: 120, consumerInterestTransaction: 80, consumerMoneyMarket: 150, otherMoneyMarket: 50, consumerSavings: 180, otherSavingsNonConsumer: 20,
});
const rce: RceTotals = { filers: 1, consumerReporters: 1, all: reporters, reporters };

const BASE = await loadDepositsConfig();
const CONFIG: DepositsConfig = depositsConfigSchema.parse({
  ...BASE,
  // Bank 61 swamps its small branch counties, so adjusted deposits track potential loosely here.
  gates: { ...BASE.gates, minLogCorrelation: 0.3, perCapitaMinPopulation: 0, perCapitaAllow: [], creditUnionShares: { target: 1.5e9, tolerance: 0.01 }, maxUnresolvedOfficeShare: 0.5 },
});

function inputs(overrides: Partial<DepositInputs> = {}): DepositInputs {
  return {
    geo: { geoIndex, states },
    asOf: '2026-06-30',
    banks: { schemaVersion: 1, banks },
    bankNames: banks.map((bank) => ({ realName: `Real Bank ${bank.id}`, hcRealName: '' })),
    branches,
    feature,
    modelOverrides: new Map(),
    ncua,
    zipCounties,
    unbanked: { year: 2025, rates: new Map([['All', 0.04], ['AA', 0.05]]) },
    rce,
    shippedNames: banks.map((bank) => bank.name),
    realNames: new Set(banks.map((bank) => normalizeName(`Real Bank ${bank.id}`))),
    nameBank,
    ...overrides,
  };
}

describe('buildDeposits', () => {
  const assets = buildDeposits(inputs(), CONFIG);
  const s = assets.summary;
  const tam = decodeColumns(assets.tam);
  const col = (name: string) => Array.from(tam.columns[name] ?? []);
  const total = (name: string) => col(name).reduce((sum, v) => sum + v, 0);
  const reported = OFFICES.reduce((sum, office) => sum + office.deposits, 0);

  it('classifies banks and fits a potential close to ordinary deposits per head', () => {
    expect(assets.depositModels.bankModel.filter((model) => model !== 0).length).toBe(1);
    expect(assets.depositModels.models[assets.depositModels.bankModel[60] ?? -1]).toBe('digital_national');
    expect(s.classified.map((entry) => [entry.inst, entry.rule])).toEqual([[60, 'most offices are internet offices']]);
    // County 0 is left out of the fit: the internet bank holds nearly all its deposits.
    expect(s.potential.excludedCounties).toBe(1);
    expect(s.potential.fitCounties).toBe(59);
    // Ordinary counties hold about $22,000 a head; county 5 carries a $30 billion head office.
    const potential = col('depositPotential');
    for (const c of [1, 20, 59]) {
      expect((potential[c] ?? 0) / people(c)).toBeGreaterThan(19_000);
      expect((potential[c] ?? 0) / people(c)).toBeLessThan(26_000);
    }
  });

  it('keeps every bank and the national total unchanged', () => {
    const shipped = decodeColumns(assets.branches);
    expect(Object.keys(shipped.columns)).toEqual([...BRANCH_COLUMNS.map((spec) => spec.name), 'adjustedDeposits']);
    const adjusted = Array.from(shipped.columns['adjustedDeposits'] ?? []);
    for (const bank of banks) {
      const atOffices = OFFICES.reduce((sum, office, b) => sum + (office.inst === bank.id ? (adjusted[b] ?? 0) : 0), 0);
      const pooled = assets.depositModels.pools.filter((pool) => pool.inst === bank.id).reduce((sum, pool) => sum + pool.amount, 0);
      expect(Math.abs(atOffices + pooled - bank.deposits)).toBeLessThan(1);
    }
    expect(Math.abs(total('bankDeposits') - reported)).toBeLessThan(1);
    expect(total('reportedBankDeposits')).toBe(reported);
    expect(Math.abs(s.totals.branch + s.totals.channels.digital - reported)).toBeLessThan(1);
  });

  it('sends the internet bank to every county and the branch bank to its own offices', () => {
    const [pool] = assets.depositModels.pools;
    expect(pool).toMatchObject({ inst: 60, channel: 'digital', states: null });
    expect(pool?.amount).toBeGreaterThan(49e9);
    const digital = col('bankDigitalDeposits');
    const weight = col('weightDigital');
    const weightTotal = weight.reduce((sum, v) => sum + v, 0);
    for (const c of [0, 17, 59]) expect(digital[c]).toBeCloseTo(((pool?.amount ?? 0) * (weight[c] ?? 0)) / weightTotal, 2);
    expect(col('bankCorporateDeposits').every((v) => v === 0)).toBe(true);
    // Corporate weight is GDP without mining.
    expect(col('weightCorporate')[3]).toBe(people(3) * 59_000);
    const adjusted = Array.from(decodeColumns(assets.branches).columns['adjustedDeposits'] ?? []);
    const [head, ...others] = OFFICES.map((office, i) => (office.inst === 61 ? (adjusted[i] ?? 0) : -1)).filter((v) => v >= 0);
    expect(head).toBeLessThan(30e9);
    for (const value of others) expect(value).toBeGreaterThan(50e6);
    expect((head ?? 0) + others.reduce((sum, v) => sum + v, 0)).toBeCloseTo(30.95e9, 0);
    // The one-county banks also sit a little above the office limit; bank 61 moves by far the most.
    expect(s.branchBanksMoved.banks).toBeGreaterThan(0);
    expect(s.largestMoves[0]?.inst).toBe(60);
    expect(s.largestMoves[1]?.inst).toBe(61);
  });

  it('builds credit unions with fictional names and county allocations', () => {
    const list = assets.creditUnions.creditUnions;
    expect(assets.creditUnionCrosswalk.map((entry) => entry.cuNumber)).toEqual([11, 12, 14]);
    expect(s.creditUnions).toMatchObject({ filers: 4, kept: 3, uninsured: { count: 1, shares: 7e8 }, placedByMailingAddress: 1, loanTypesScaled: 1, newFilers: 2 });
    expect(s.creditUnions.offices).toMatchObject({ rows: 6, abroad: 1, byMethod: { name: 1, zip: 2, 'zip+name': 1 } });
    expect(s.creditUnions.offices.unresolved.length).toBe(1);
    const first = list[0];
    expect(first).toMatchObject({ id: 0, charter: 'federal', hqCounty: 2, members: 1000, membershipCode: '66' });
    expect(first?.sharesGrowth1y).toBeCloseTo(0.25, 12);
    expect(list[1]?.sharesGrowth1y).toBeNull();
    // Weights: county 2 = 1 office x potential x 1.5 (main office); county 3 = 2 offices x potential.
    const potential = col('depositPotential');
    const w2 = 1.5 * (potential[2] ?? 0);
    const w3 = 2 * (potential[3] ?? 0);
    expect(first?.counties.map((entry) => [entry.county, entry.branches])).toEqual([[2, 1], [3, 2]]);
    expect(first?.counties[0]?.shares).toBeCloseTo((1e9 * w2) / (w2 + w3), 3);
    expect(first?.sharesByType).toEqual({ drafts: 2e8, savings: 5e8, certificates: 3e8 });
    expect(first?.loans).toEqual({ total: 8e8, auto: 3e8, mortgage: 3e8, card: 5e7, otherConsumer: 1e8, memberBusiness: 5e7 });
    expect(list[1]).toMatchObject({ charter: 'state', hqCounty: 7 });
    expect(list[2]).toMatchObject({ hqCounty: 8 });
    expect(list[2]?.loans.total).toBe(3.5e7);
    expect(list[2]?.loans.otherConsumer).toBe(0);
    expect((list[2]?.loans.auto ?? 0) + (list[2]?.loans.mortgage ?? 0) + (list[2]?.loans.card ?? 0) + (list[2]?.loans.memberBusiness ?? 0)).toBeCloseTo(3.5e7, 3);
    const names = list.map((entry) => entry.name);
    expect(new Set(names).size).toBe(3);
    for (const name of names) expect(name).toMatch(/Credit Union/);
    expect(total('creditUnionDeposits')).toBeCloseTo(1.5e9, 3);
    expect(col('creditUnionDeposits')[8]).toBeCloseTo(1e8, 6);
  });

  it('adds up the deposit market and its segments in every county', () => {
    const bank = col('bankDeposits');
    const unions = col('creditUnionDeposits');
    const unbanked = col('unbankedPotential');
    const market = col('tamDeposits');
    for (let c = 0; c < N; c += 1) {
      expect(market[c]).toBeCloseTo((bank[c] ?? 0) + (unions[c] ?? 0) + (unbanked[c] ?? 0), 3);
      const segments = DEPOSIT_SEGMENTS.reduce((sum, segment) => sum + (tam.columns[`tam${segment.charAt(0).toUpperCase()}${segment.slice(1)}`]?.[c] ?? 0), 0);
      expect(segments).toBeCloseTo((bank[c] ?? 0) + (unions[c] ?? 0), 2);
    }
    // State AA is in the survey (5%); state BB takes the national rate (4%).
    expect(unbanked[1]).toBeCloseTo(people(1) * 0.4 * 0.05 * 1200, 6);
    expect(unbanked[50]).toBeCloseTo(people(50) * 0.4 * 0.04 * 1200, 6);
    expect(s.unbanked.statesAtNationalRate).toEqual(['BB']);
    for (const entry of s.segments) expect(entry.fittedShare).toBeCloseTo(entry.nationalShare, 4);
    expect(assets.tamMeta.columns.map((column) => column.name)).toEqual(Object.keys(tam.columns));
    expect(Object.values(assets.tamMeta.nationalSegmentShares).reduce((sum, v) => sum + v, 0)).toBeCloseTo(1, 12);
  });

  it('reports its checks and renders the report', () => {
    expect(s.gates.map((gate) => gate.pass)).toEqual([true, true, true, true]);
    const strict = buildDeposits(inputs(), depositsConfigSchema.parse({ ...CONFIG, gates: { ...CONFIG.gates, perCapitaMaxOverMedian: 1.01, creditUnionShares: { target: 9e9, tolerance: 0.01 } } }));
    expect(strict.summary.gates.map((gate) => gate.pass)).toEqual([false, true, false, true]);
    const html = renderDepositsReport(assets, { geoIndex, states }, { banks: banks.map((bank) => ({ instId: bank.id, cert: bank.id, rssd: bank.id, realName: `Real Bank ${bank.id}`, nameSource: 'supplied' })) });
    expect(html).toContain('Real Bank 60');
    expect(html).toContain('Digital national');
    expect(html).not.toContain('undefined');
    expect(html).not.toContain('NaN');
  });

  it('honours overrides and refuses real names', () => {
    const forced = buildDeposits(inputs({ modelOverrides: new Map([[60, 'branch_retail']]) }), CONFIG);
    expect(forced.depositModels.pools).toEqual([]);
    expect(forced.summary.classified).toEqual([]);
    // A generated credit union name can never be a real name or a name already shipped.
    const taken = new Set(assets.creditUnions.creditUnions.map((entry) => normalizeName(entry.name)));
    const again = buildDeposits(inputs({ realNames: taken }), CONFIG);
    for (const entry of again.creditUnions.creditUnions) expect(taken.has(normalizeName(entry.name))).toBe(false);
    const shipped = buildDeposits(inputs({ shippedNames: [...taken] }), CONFIG);
    for (const entry of shipped.creditUnions.creditUnions) expect(taken.has(normalizeName(entry.name))).toBe(false);
  });

  it('fails when a credit union cannot be placed', () => {
    const lost: NcuaData = { ...ncua, creditUnions: [cu(15, 1, 1e6, { zip: '00000' })], offices: [] };
    expect(() => buildCreditUnions({ ncua: lost, zipCounties, geo: { geoIndex, states }, potential: new Float64Array(N).fill(1), takenNames: new Set(), realNames: new Set(), nameBank }, CONFIG.creditUnions)).toThrow(/charter 15/);
    expect(normalizeCountyName('St. Tammany Parish')).toBe(normalizeCountyName('Saint Tammany'));
    expect(normalizeCountyName('Doña Ana County')).toBe('DONAANA');
  });
});
