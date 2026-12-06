/**
 * Made-up county markets for tests, for the four banks of `industry-fixture.ts`: three counties in
 * two states, in the layout of the pipeline's market files. Every figure is a fixture. Amounts
 * are dollars.
 *
 *   county 0  Fir (state 0)     Alder: 2 branches, $400M.  Birch: 1 branch, $1,000M.  A credit union with $100M.
 *   county 1  Larch (state 0)   Alder: 1 branch and a drive-through, $250M.  Cedar: 1 branch, $26M.  A credit union office, $40M.
 *   county 2  Maple (state 1)   Birch: 3 branches, $2,800M.  Dogwood: an administrative office, $50M.  A credit union office, $60M.
 *
 * Birch also holds $1,500M through the digital channel in every county and $2,500M through the
 * corporate channel in state 0.
 */
import { BRANCH_FILE_COLUMNS, DEPOSIT_SEGMENTS, LOAN_MARKETS, NATIONAL_LOAN_POOLS, creditUnionsFileSchema, decodeColumns, depositModelsFileSchema, depositTamMetaSchema, encodeColumns, geoIndexSchema, geoStatesSchema, loanFeeTamMetaSchema, loanFootprintMetaSchema, type ColumnSpec } from '@denovo/data-schema';
import type { MarketAssets } from '../src/index';

const M = 1e6;
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const COUNTY_NAMES = ['Fir', 'Larch', 'Maple'] as const;
const COUNTY_STATE = [0, 0, 1];
/** Offices: bank, county, FDIC service type, deposits held for local customers. */
export const OFFICES: readonly (readonly [number, number, number, number])[] = [
  [0, 0, 11, 250 * M], [0, 0, 11, 150 * M], [0, 1, 11, 240 * M], [0, 1, 23, 10 * M],
  [1, 0, 11, 1000 * M], [1, 2, 11, 1000 * M], [1, 2, 11, 1000 * M], [1, 2, 12, 800 * M],
  [2, 1, 11, 26 * M],
  [3, 2, 21, 50 * M],
];
export const POOLS: readonly { inst: number; channel: 'corporate' | 'digital' | 'custodial'; amount: number; states: readonly number[] | null }[] = [
  { inst: 1, channel: 'digital', amount: 1500 * M, states: null },
  { inst: 1, channel: 'corporate', amount: 2500 * M, states: [0] },
];
export const WEIGHTS: Readonly<Record<'corporate' | 'digital' | 'custodial', readonly number[]>> = { corporate: [3, 1, 5], digital: [1, 1, 2], custodial: [1, 1, 1] };
/** How every county's bank deposits split over the segments, before credit unions are added. */
export const BANK_SEGMENT_SHARES = [0.12, 0.17, 0.1, 0.17, 0.31, 0.04, 0.09] as const;
export const UNBANKED = [1 * M, 0.5 * M, 2 * M] as const;
export const CREDIT_UNIONS = [
  { name: 'Fir County Teachers Credit Union', counties: [{ county: 0, branches: 2, shares: 100 * M }], byType: { drafts: 20 * M, savings: 50 * M, certificates: 30 * M } },
  { name: 'Maple Community Credit Union', counties: [{ county: 2, branches: 1, shares: 60 * M }, { county: 1, branches: 1, shares: 40 * M }], byType: { drafts: 10 * M, savings: 60 * M, certificates: 30 * M } },
] as const;

/** Banks' share of each loan market's stock, the stock by county, and where each bank's book is placed: [bank, county, dollars]. */
export const LOAN_FIXTURE: Readonly<Record<string, { bankShare: number; creditUnions: number; other: number; stock: readonly number[]; rows: readonly (readonly [number, number, number])[] }>> = {
  mortgage: { bankShare: 0.2, creditUnions: 0.05, other: 0.75, stock: [4000 * M, 1500 * M, 6000 * M], rows: [[0, 0, 150 * M], [0, 1, 100 * M], [1, 0, 500 * M], [1, 2, 1000 * M]] },
  ci: { bankShare: 0.8, creditUnions: 0.05, other: 0.15, stock: [1900 * M, 300 * M, 1812.5 * M], rows: [[0, 0, 120 * M], [0, 1, 80 * M], [1, 0, 1000 * M], [1, 2, 1500 * M], [2, 1, 10 * M]] },
  auto: { bankShare: 0.25, creditUnions: 0.25, other: 0.5, stock: [240 * M, 80 * M, 80 * M], rows: [[0, 0, 60 * M], [0, 1, 20 * M]] },
  card: { bankShare: 1, creditUnions: 0, other: 0, stock: [150 * M, 50 * M, 300 * M], rows: [[1, 2, 100 * M]] },
  creOffice: { bankShare: 0.5, creditUnions: 0, other: 0.5, stock: [100 * M, 0, 0], rows: [[0, 0, 50 * M]] },
  multifamily: { bankShare: 0.5, creditUnions: 0, other: 0.5, stock: [0, 0, 1600 * M], rows: [[1, 2, 800 * M]] },
};

/** The loan catalog products that lend in each market, as the market file lists them. */
const PRODUCTS: Readonly<Record<string, string[]>> = { mortgage: ['res_1st_fixed30'], ci: ['ci_term'], auto: ['auto_direct', 'auto_indirect'] };

export interface MarketFixtureOptions {
  /** Changes to the offices, to test what the model refuses or how it counts. */
  readonly offices?: readonly (readonly [number, number, number, number])[];
  readonly pools?: readonly { inst: number; channel: string; amount: number; states: readonly number[] | null }[];
}

export function marketsFixture(options: MarketFixtureOptions = {}): MarketAssets {
  const C = COUNTY_NAMES.length;
  const offices = options.offices ?? OFFICES;
  const pools = options.pools ?? POOLS;
  const geo = geoIndexSchema.parse({
    schemaVersion: 1,
    canvas: { width: 100, height: 100 },
    frames: [{ id: 'main', label: 'Main', box: [0, 0, 100, 100] }],
    lods: [{ id: 'desktop', file: 'counties.topo.json' }],
    neighbors: { file: 'neighbors.bin', radiusMiles: 100, pairs: 0 },
    counties: COUNTY_NAMES.map((name, idx) => ({ idx, fips: `0${COUNTY_STATE[idx]}00${idx + 1}`, name, state: COUNTY_STATE[idx], cbsa: null, frame: 'main', lon: -90 + idx, lat: 35, x: 10 * idx, y: 10, landSqMi: 500, pointMarket: false, adjacent: [] })),
  });
  const branchValue = (office: readonly [number, number, number, number], name: string): number =>
    ({ inst: office[0], county: office[1], serviceType: office[2], deposits: office[3], adjustedDeposits: office[3], establishedYear: 1990 })[name] ?? 0;
  const branches = decodeColumns(encodeColumns(offices.length, BRANCH_FILE_COLUMNS.map((column) => ({ name: column.name, type: column.type, values: offices.map((office) => branchValue(office, column.name)) }))));

  // What banks hold in each county: their branches, and their pools by the channel's weights.
  const bankDeposits = new Array<number>(C).fill(0);
  for (const [, county, , amount] of offices) bankDeposits[county] = (bankDeposits[county] as number) + amount;
  for (const pool of pools) {
    const weights = WEIGHTS[pool.channel as keyof typeof WEIGHTS];
    const reached: number[] = weights.map((weight, c) => (!pool.states || pool.states.includes(COUNTY_STATE[c] as number) ? weight : 0));
    const total = reached.reduce((sum, weight) => sum + weight, 0);
    if (total > 0) reached.forEach((weight, c) => (bankDeposits[c] = (bankDeposits[c] as number) + (pool.amount * weight) / total));
  }
  const unionByCounty = (type: 'drafts' | 'savings' | 'certificates') => {
    const out = new Array<number>(C).fill(0);
    for (const union of CREDIT_UNIONS) {
      const typed = union.byType.drafts + union.byType.savings + union.byType.certificates;
      for (const place of union.counties) out[place.county] = (out[place.county] as number) + (place.shares * union.byType[type]) / typed;
    }
    return out;
  };
  const unionSegment: Partial<Record<string, number[]>> = { consumerTransaction: unionByCounty('drafts'), consumerSavings: unionByCounty('savings'), consumerTime: unionByCounty('certificates') };
  const unionTotal = Array.from({ length: C }, (_, c) => CREDIT_UNIONS.reduce((sum, union) => sum + union.counties.reduce((own, place) => own + (place.county === c ? place.shares : 0), 0), 0));
  const tamColumns: (ColumnSpec & { unit: 'dollars' | 'weight' })[] = [
    { name: 'bankDeposits', type: 'f64', unit: 'dollars', values: bankDeposits },
    { name: 'creditUnionDeposits', type: 'f64', unit: 'dollars', values: unionTotal },
    { name: 'unbankedPotential', type: 'f64', unit: 'dollars', values: [...UNBANKED] },
    // The county's whole deposit market, as the shipped file carries it: banks, credit unions and what the unbanked could bring.
    { name: 'tamDeposits', type: 'f64', unit: 'dollars', values: bankDeposits.map((amount, c) => amount + (unionTotal[c] as number) + (UNBANKED[c] as number)) },
    ...DEPOSIT_SEGMENTS.map((segment, s) => ({ name: `tam${cap(segment)}`, type: 'f64' as const, unit: 'dollars' as const, values: bankDeposits.map((amount, c) => amount * (BANK_SEGMENT_SHARES[s] as number) + (unionSegment[segment]?.[c] ?? 0)) })),
    ...(['corporate', 'digital', 'custodial'] as const).map((channel) => ({ name: `weight${cap(channel)}`, type: 'f64' as const, unit: 'weight' as const, values: [...WEIGHTS[channel]] })),
  ];
  const depositTamMeta = depositTamMetaSchema.parse({
    schemaVersion: 1,
    count: C,
    asOf: '2026-06-30',
    file: 'deposit-tam.bin',
    columns: tamColumns.map((column) => ({ name: column.name, type: column.type, unit: column.unit, label: column.name })),
    segments: [...DEPOSIT_SEGMENTS],
    channelWeights: { corporate: 'weightCorporate', digital: 'weightDigital', custodial: 'weightCustodial' },
    potential: { terms: [], fitCounties: 1 },
    nationalSegmentShares: Object.fromEntries(DEPOSIT_SEGMENTS.map((segment, s) => [segment, BANK_SEGMENT_SHARES[s]])),
    unbanked: { potentialBalance: 1200, nationalRate: 0.04 },
  });

  const stockOf = (market: string) => LOAN_FIXTURE[market]?.stock ?? new Array<number>(C).fill(0);
  const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);
  const loanTamMeta = loanFeeTamMetaSchema.parse({
    schemaVersion: 1,
    count: C,
    asOf: '2026-06-30',
    file: 'loan-fee-tam.bin',
    columns: [],
    loans: LOAN_MARKETS.map((id) => {
      const entry = LOAN_FIXTURE[id];
      const stock = total(stockOf(id));
      return {
        id,
        label: `Market ${id}`,
        products: PRODUCTS[id] ?? ['p'],
        stockColumn: `stock${cap(id)}`,
        otherShare: entry?.other ?? 0,
        national: { banks: stock * (entry?.bankShare ?? 0), creditUnions: stock * (entry?.creditUnions ?? 0), other: stock * (entry?.other ?? 0), stock },
        flow: { column: null, turnover: 0.2, national: stock * 0.2 },
      };
    }),
    mortgage: { year: 2025, purchaseColumn: 'a', refinanceColumn: 'b', governmentShareColumn: 'c', flagColumn: 'd', national: { purchase: 0, refinance: 0, governmentShare: 0 } },
    smallLoans: [],
    levels: ['reported'],
    nationalPools: NATIONAL_LOAN_POOLS.map((id) => ({ id, label: `Pool ${id}`, banks: 0 })),
    fees: [],
  });
  const loanTam = decodeColumns(encodeColumns(C, LOAN_MARKETS.map((id) => ({ name: `stock${cap(id)}`, type: 'f32' as const, values: [...stockOf(id)] }))));

  // One row for each bank and county with offices, as the pipeline writes them.
  const pairs = [...new Set(offices.map(([bank, county]) => bank * C + county))].sort((a, b) => a - b).map((key) => [Math.floor(key / C), key % C] as const);
  const placed = (market: string, bank: number, county: number) => LOAN_FIXTURE[market]?.rows.find((row) => row[0] === bank && row[1] === county)?.[2] ?? 0;
  const loanFootprint = decodeColumns(
    encodeColumns(pairs.length, [
      { name: 'inst', type: 'u16', values: pairs.map(([bank]) => bank) },
      { name: 'county', type: 'u16', values: pairs.map(([, county]) => county) },
      ...LOAN_MARKETS.map((id) => ({ name: id, type: 'f32' as const, values: pairs.map(([bank, county]) => placed(id, bank, county)) })),
    ]),
  );
  const loanFootprintMeta = loanFootprintMetaSchema.parse({
    schemaVersion: 1,
    count: pairs.length,
    file: 'loan-footprint.bin',
    instColumn: 'inst',
    countyColumn: 'county',
    markets: LOAN_MARKETS.map((id) => ({ id, column: id, remoteColumn: `remote${cap(id)}`, bankShare: LOAN_FIXTURE[id]?.bankShare ?? 0, national: { local: 0, remote: 0 } })),
  });

  const states = geoStatesSchema.parse({
    schemaVersion: 1,
    states: [
      { idx: 0, fips: '06', abbr: 'CA', name: 'California', freelyAssociated: false, counties: [0, 1] },
      { idx: 1, fips: '32', abbr: 'NV', name: 'Nevada', freelyAssociated: false, counties: [2] },
    ],
  });
  return {
    geo,
    states,
    branches,
    depositModels: depositModelsFileSchema.parse({ schemaVersion: 1, models: ['branch_retail', 'money_center_wholesale'], bankModel: [0, 1, 0, 0], pools }),
    creditUnions: creditUnionsFileSchema.parse({
      schemaVersion: 1,
      creditUnions: CREDIT_UNIONS.map((union, id) => ({
        id,
        name: union.name,
        charter: 'federal',
        hqCounty: union.counties[0]?.county ?? 0,
        counties: union.counties,
        assets: 120 * M,
        shares: total(union.counties.map((place) => place.shares)),
        sharesByType: union.byType,
        loans: { total: 0, auto: 0, mortgage: 0, card: 0, otherConsumer: 0, memberBusiness: 0 },
        members: 1000,
        potentialMembers: 5000,
        membershipCode: '00',
        sharesGrowth1y: 0.03,
        membersGrowth1y: 0.01,
      })),
    }),
    depositTam: { meta: depositTamMeta, table: decodeColumns(encodeColumns(C, tamColumns)) },
    loanTam: { meta: loanTamMeta, table: loanTam },
    loanFootprint: { meta: loanFootprintMeta, table: loanFootprint },
  };
}
