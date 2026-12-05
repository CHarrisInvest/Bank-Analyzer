/**
 * A small, invented data set in the layout the data pipeline ships, for tests. Three states,
 * twelve counties and a handful of banks, none of them real. Every file is checked against the
 * same schema the app reads it with, so a schema change breaks the fixture rather than the tests'
 * meaning.
 */
import { generateName, nameBank } from '@denovo/config';
import {
  assetManifestSchema,
  banksFileSchema,
  countyFeaturesMetaSchema,
  currentDataSchema,
  DEPOSIT_CHANNELS,
  DEPOSIT_SEGMENTS,
  depositTamMetaSchema,
  encodeColumns,
  geoIndexSchema,
  geoStatesSchema,
  macroInitialStateSchema,
  type ColumnSpec,
} from '@denovo/data-schema';

export const FIXTURE_VERSION = '2026-06-30-0123456789';

const STATES = [
  { fips: '05', abbr: 'AR', name: 'Arkansas' },
  { fips: '06', abbr: 'CA', name: 'California' },
  { fips: '48', abbr: 'TX', name: 'Texas' },
] as const;

/** name, state position, deposit market ($), population, households, growth per year */
const COUNTIES: readonly (readonly [string, number, number, number, number, number])[] = [
  ['Alder County', 0, 2_950_000_000, 104_000, 39_500, 0.004],
  ['Birch County', 0, 640_000_000, 31_000, 12_100, -0.006],
  ['Cedar County', 0, 14_200_000_000, 401_000, 158_000, 0.011],
  ['Dogwood County', 0, 210_000_000, 12_400, 4_900, -0.012],
  ['Elm County', 1, 48_500_000_000, 1_120_000, 402_000, 0.002],
  ['Fir County', 1, 7_300_000_000, 265_000, 91_000, 0.015],
  ['Gum County', 1, 1_150_000_000, 58_000, 20_500, 0.007],
  ['Hazel County', 1, 3_400_000_000, 142_000, 51_000, -0.001],
  ['Ivy County', 2, 96_000_000_000, 2_480_000, 884_000, 0.019],
  ['Juniper County', 2, 5_100_000_000, 187_000, 66_000, 0.023],
  ['Koa County', 2, 870_000_000, 44_000, 15_800, 0.001],
  ['Larch County', 2, 2_300_000_000, 96_000, 34_000, 0.009],
];

const MACRO: Readonly<Record<string, number>> = {
  fedFundsEffective: 0.0363,
  interestOnReserves: 0.0365,
  sofr: 0.0363,
  primeRate: 0.0675,
  mortgage30y: 0.0649,
  treasury3m: 0.0381,
  treasury6m: 0.0387,
  treasury1y: 0.0391,
  treasury2y: 0.0411,
  treasury5y: 0.0421,
  treasury10y: 0.0447,
  treasury30y: 0.0495,
};

export interface FixtureFile {
  readonly body: Uint8Array;
  readonly contentType: string;
}

const text = new TextEncoder();
const json = (value: unknown): FixtureFile => ({ body: text.encode(JSON.stringify(value)), contentType: 'application/json' });
const binary = (body: Uint8Array): FixtureFile => ({ body, contentType: 'application/octet-stream' });

/** Every file of the data set, keyed by its path under the app's `data/` folder. */
export function buildFixtureData(): Map<string, FixtureFile> {
  const count = COUNTIES.length;
  const geo = geoIndexSchema.parse({
    schemaVersion: 1,
    canvas: { width: 975, height: 610 },
    frames: [{ id: 'lower48', label: 'Lower 48', box: [0, 0, 975, 610] }],
    lods: [{ id: 'desktop', file: 'counties.topo.json' }],
    neighbors: { file: 'neighbors.bin', radiusMiles: 100, pairs: 0 },
    counties: COUNTIES.map(([name, state], idx) => ({
      idx,
      fips: `${STATES[state]?.fips ?? '00'}${String(idx * 2 + 1).padStart(3, '0')}`,
      name,
      state,
      cbsa: null,
      frame: 'lower48',
      lon: -95 + idx,
      lat: 34 + idx / 10,
      x: 100 + idx * 40,
      y: 300,
      landSqMi: 600 + idx * 25,
      pointMarket: false,
      adjacent: [],
    })),
  });
  const states = geoStatesSchema.parse({
    schemaVersion: 1,
    states: STATES.map((s, idx) => ({ idx, fips: s.fips, abbr: s.abbr, name: s.name, freelyAssociated: false, counties: COUNTIES.flatMap(([, state], c) => (state === idx ? [c] : [])) })),
  });

  const tamColumns: { spec: ColumnSpec; unit: 'dollars'; label: string }[] = [
    { spec: { name: 'bankDeposits', type: 'f64', values: COUNTIES.map((c) => c[2] * 0.86) }, unit: 'dollars', label: 'Bank deposits, adjusted' },
    { spec: { name: 'creditUnionDeposits', type: 'f64', values: COUNTIES.map((c) => c[2] * 0.13) }, unit: 'dollars', label: 'Credit union shares and deposits' },
    { spec: { name: 'tamDeposits', type: 'f64', values: COUNTIES.map((c) => c[2]) }, unit: 'dollars', label: 'Deposit market: banks, credit unions and unbanked potential' },
  ];
  const tamMeta = depositTamMetaSchema.parse({
    schemaVersion: 1,
    count,
    asOf: '2026-06-30',
    file: 'deposit-tam.bin',
    columns: tamColumns.map((c) => ({ name: c.spec.name, type: c.spec.type, unit: c.unit, label: c.label })),
    segments: [...DEPOSIT_SEGMENTS],
    channelWeights: Object.fromEntries(DEPOSIT_CHANNELS.map((channel) => [channel, 'tamDeposits'])),
    potential: { terms: [{ id: 'personalIncome', label: 'Personal income', coefficient: 0.18 }], fitCounties: count },
    nationalSegmentShares: Object.fromEntries(DEPOSIT_SEGMENTS.map((segment) => [segment, 1 / DEPOSIT_SEGMENTS.length])),
    unbanked: { potentialBalance: 1200, nationalRate: 0.041 },
  });

  const flags = new Uint8Array(count);
  const featureColumns: ColumnSpec[] = [
    { name: 'population', type: 'u32', values: COUNTIES.map((c) => c[3]) },
    { name: 'households', type: 'u32', values: COUNTIES.map((c) => c[4]) },
    { name: 'populationGrowth', type: 'f32', values: COUNTIES.map((c) => c[5]) },
    { name: 'populationFlag', type: 'u8', values: flags },
    { name: 'householdsFlag', type: 'u8', values: flags },
    { name: 'populationGrowthFlag', type: 'u8', values: flags },
  ];
  const featuresMeta = countyFeaturesMetaSchema.parse({
    schemaVersion: 1,
    count,
    asOf: '2026-06',
    levels: ['reported', 'split', 'metro', 'state', 'national', 'assumed'],
    sources: [{ id: 'fixture', title: 'Invented figures for tests', period: '2026' }],
    features: {
      file: 'county-features.bin',
      columns: [
        { name: 'population', type: 'u32', unit: 'count', label: 'Resident population', source: 'fixture', flag: 'populationFlag' },
        { name: 'households', type: 'u32', unit: 'count', label: 'Households', source: 'fixture', flag: 'householdsFlag' },
        { name: 'populationGrowth', type: 'f32', unit: 'rate', label: 'Population growth per year over 5 years', source: 'fixture', flag: 'populationGrowthFlag' },
      ],
    },
    history: { file: 'county-history.bin', series: [] },
  });

  const taken = new Set<string>();
  const bankNames = Array.from({ length: 8 }, (_, id) => {
    const name = generateName('bank', id, nameBank, (candidate) => taken.has(candidate));
    taken.add(name);
    return name;
  });
  const banks = banksFileSchema.parse({
    schemaVersion: 1,
    banks: bankNames.map((name, id) => ({
      id,
      name,
      bkClass: 'NM',
      regulator: 'FDIC',
      charter: 'state',
      hc: null,
      hqCounty: id % count,
      established: '1990-01-01',
      specGroup: 4,
      listing: 'private',
      exchange: null,
      offices: 3,
      assets: 500_000_000 + id * 100_000_000,
      deposits: 400_000_000 + id * 80_000_000,
      flags: { communityBank: true, mutual: false, industrial: false, sCorp: false, deNovo: false, trustPowers: false },
    })),
  });

  const macro = macroInitialStateSchema.parse({
    schemaVersion: 1,
    asOf: '2026-06-30',
    month: '2026-06',
    values: Object.fromEntries(Object.entries(MACRO).map(([name, value]) => [name, { value, estimated: false }])),
    recent: { start: '2026-06', months: 1, series: Object.fromEntries(Object.entries(MACRO).map(([name, value]) => [name, [value]])) },
    regime: {
      state: 'expansion_mid',
      inRecession: false,
      lastPeak: '2020-02',
      lastTrough: '2020-04',
      ageMonths: 74,
      indicators: { unemploymentRise: 0.001, termSpread: 0.008, curveInversionMonths: 0, curveInversionWindowMonths: 18, realPolicyRate: 0.009, oilPriceChange12m: -0.04, equityDrawdown: -0.03, creditToGdpGap: -0.01, creditToGdpGapYears: 10 },
    },
  });

  const files = new Map<string, FixtureFile>();
  const root = FIXTURE_VERSION;
  files.set(`${root}/geo/geo-index.json`, json(geo));
  files.set(`${root}/geo/states.json`, json(states));
  files.set(`${root}/markets/deposit-tam.json`, json(tamMeta));
  files.set(`${root}/markets/deposit-tam.bin`, binary(encodeColumns(count, tamColumns.map((c) => c.spec))));
  files.set(`${root}/markets/county-features.json`, json(featuresMeta));
  files.set(`${root}/markets/county-features.bin`, binary(encodeColumns(count, featureColumns)));
  files.set(`${root}/institutions/banks.json`, json(banks));
  files.set(`${root}/names/name-bank.json`, json(nameBank));
  files.set(`${root}/macro/initial-state.json`, json(macro));
  const manifest = assetManifestSchema.parse({
    schemaVersion: 1,
    dataVersion: root,
    assets: [...files.entries()].map(([path, file]) => ({ path: path.slice(root.length + 1), bytes: file.body.byteLength, gzipBytes: file.body.byteLength, sha256: '0'.repeat(64), variant: 'all' })),
  });
  files.set(`${root}/manifest.json`, json(manifest));
  files.set('current.json', json(currentDataSchema.parse({ schemaVersion: 1, dataVersion: root, manifest: `${root}/manifest.json` })));
  return files;
}

/** The name of one bank in the fixture, for tests of the name-collision check. */
export function fixtureBankName(): string {
  return generateName('bank', 0, nameBank, () => false);
}
