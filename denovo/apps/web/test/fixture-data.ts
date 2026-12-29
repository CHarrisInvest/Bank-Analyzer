/**
 * A small, invented data set in the layout the data pipeline ships, for tests. Three states,
 * twelve counties and a handful of banks, none of them real. Every file is checked against the
 * same schema the app reads it with, so a schema change breaks the fixture rather than the tests'
 * meaning.
 */
import { generateName, nameBank, serviceConfig, servicePools } from '@denovo/config';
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
  geoMsasSchema,
  geoStatesSchema,
  macroInitialStateSchema,
  type ColumnSpec,
  type ColumnTable,
} from '@denovo/data-schema';
import { industryFixture } from '../../../packages/sim/test/industry-fixture';
import { macroFixture } from '../../../packages/sim/test/macro-fixture';
import { marketsFixture } from '../../../packages/sim/test/markets-fixture';
import { regionalFixture } from '../../../packages/sim/test/regional-fixture';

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

export interface FixtureFile {
  readonly body: Uint8Array;
  readonly contentType: string;
}

const text = new TextEncoder();
const json = (value: unknown): FixtureFile => ({ body: text.encode(JSON.stringify(value)), contentType: 'application/json' });
const binary = (body: Uint8Array): FixtureFile => ({ body, contentType: 'application/octet-stream' });

/**
 * Shapes for `count` counties on a canvas: upright strips side by side, with a margin round
 * them, in the layout of the pipeline's `geo/counties.topo.json`. County `i` is the i-th strip
 * from the left.
 */
export function stripTopology(count: number, canvas: { readonly width: number; readonly height: number }): unknown {
  const margin = 0.1;
  const left = canvas.width * margin;
  const top = canvas.height * margin;
  const wide = (canvas.width * (1 - 2 * margin)) / count;
  const tall = canvas.height * (1 - 2 * margin);
  return {
    type: 'Topology',
    objects: { counties: { type: 'GeometryCollection', geometries: Array.from({ length: count }, (_, i) => ({ type: 'Polygon', arcs: [[i]], id: i })) } },
    arcs: Array.from({ length: count }, (_, i) => {
      const [x0, x1, y0, y1] = [left + i * wide, left + (i + 1) * wide, top, top + tall];
      return [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
    }),
  };
}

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
      // The first three counties of each state share a metro area.
      cbsa: idx % 4 < 3 ? state : null,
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

  const macro = macroInitialStateSchema.parse(macroFixture());
  const metros = geoMsasSchema.parse({
    schemaVersion: 1,
    cbsas: STATES.map((s, idx) => ({ idx, code: `${10000 + idx * 100}`, title: `${COUNTIES[idx * 4]?.[0].replace(' County', '') ?? 'Metro'} City, ${s.abbr}`, type: 'metro', csa: null, counties: [idx * 4, idx * 4 + 1, idx * 4 + 2], centralCounties: [idx * 4], divisions: [] })),
    csas: [],
  });
  const regional = regionalFixture({ counties: count });

  const files = new Map<string, FixtureFile>();
  const root = FIXTURE_VERSION;
  files.set(`${root}/geo/geo-index.json`, json(geo));
  files.set(`${root}/geo/counties.topo.json`, json(stripTopology(count, geo.canvas)));
  files.set(`${root}/geo/states.json`, json(states));
  files.set(`${root}/markets/deposit-tam.json`, json(tamMeta));
  files.set(`${root}/markets/deposit-tam.bin`, binary(encodeColumns(count, tamColumns.map((c) => c.spec))));
  files.set(`${root}/markets/county-features.json`, json(featuresMeta));
  files.set(`${root}/markets/county-features.bin`, binary(encodeColumns(count, featureColumns)));
  files.set(`${root}/institutions/banks.json`, json(banks));
  files.set(`${root}/names/name-bank.json`, json(nameBank));
  files.set(`${root}/macro/initial-state.json`, json(macro));
  files.set(`${root}/geo/msas.json`, json(metros));
  files.set(`${root}/markets/regional.json`, json(regional.meta));
  files.set(`${root}/markets/${regional.meta.file}`, binary(encodeColumns(count, Object.entries(regional.table.columns).map(([name, values]) => ({ name, type: 'f64' as const, values })))));
  const manifest = assetManifestSchema.parse({
    schemaVersion: 1,
    dataVersion: root,
    assets: [...files.entries()].map(([path, file]) => ({ path: path.slice(root.length + 1), bytes: file.body.byteLength, gzipBytes: file.body.byteLength, sha256: '0'.repeat(64), variant: 'all' })),
  });
  files.set(`${root}/manifest.json`, json(manifest));
  files.set('current.json', json(currentDataSchema.parse({ schemaVersion: 1, dataVersion: root, manifest: `${root}/manifest.json` })));
  return files;
}

export const MARKET_FIXTURE_VERSION = '2026-06-30-0123456790';

/**
 * A second invented data set, with the other banks and the county markets in it: the three
 * counties and four banks the engine's own tests use. A bank founded on it competes in its
 * county and can open offices in the others.
 */
/** `regional`: the counties' own economies and hazards, without which no storm is drawn. `clients`: the counties have clients for the businesses that serve them for a fee (wealth, insurance, treasury management, card sales), as the engine's own worked examples do, and small firms that seek government guaranteed loans; without it such a business finds nobody. `industry`: the other banks, where a test needs more than the four. `change` alters the counties' markets first. */
export function buildMarketFixtureData(clients = false, industry = industryFixture(), change?: (markets: ReturnType<typeof marketsFixture>) => void, regional?: ReturnType<typeof regionalFixture>): Map<string, FixtureFile> {
  const markets = marketsFixture();
  change?.(markets);
  if (clients) {
    markets.loanTam.meta.loans = markets.loanTam.meta.loans.map((one) => (one.id === 'ci' ? { ...one, products: [...one.products, 'sba_7a'] } : one));
    const { loanTam } = markets, unit = (id: (typeof servicePools)[number]) => serviceConfig.pools[id].unit;
    loanTam.meta.fees = servicePools.map((id) => ({ id, label: id, unit: id === 'treasury' ? 'count' : 'dollars', poolColumn: id, national: 30_000 * unit(id), nationalBanks: id === 'wealth' ? 3_000 * unit(id) : null, switchRate: 0.12 }));
    for (const id of servicePools) {
      Object.assign(loanTam.table.columns, { [id]: new Float64Array(3).fill(10_000 * unit(id)) });
      loanTam.table.types[id] = 'f64';
    }
  }
  const count = markets.geo.counties.length;
  const packed = (table: ColumnTable): FixtureFile => binary(encodeColumns(table.count, Object.entries(table.columns).map(([name, values]) => ({ name, type: table.types[name] as ColumnSpec['type'], values }))));
  const flags = new Uint8Array(count);
  const featureColumns: ColumnSpec[] = [
    { name: 'population', type: 'u32', values: [212_000, 61_000, 880_000] },
    { name: 'households', type: 'u32', values: [78_000, 23_500, 331_000] },
    { name: 'populationGrowth', type: 'f32', values: [0.006, -0.002, 0.017] },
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

  const files = new Map<string, FixtureFile>();
  const root = MARKET_FIXTURE_VERSION;
  files.set(`${root}/geo/geo-index.json`, json(markets.geo));
  files.set(`${root}/geo/counties.topo.json`, json(stripTopology(count, markets.geo.canvas)));
  files.set(`${root}/geo/states.json`, json(markets.states));
  files.set(`${root}/markets/deposit-tam.json`, json(markets.depositTam.meta));
  files.set(`${root}/markets/${markets.depositTam.meta.file}`, packed(markets.depositTam.table));
  files.set(`${root}/markets/county-features.json`, json(featuresMeta));
  files.set(`${root}/markets/county-features.bin`, binary(encodeColumns(count, featureColumns)));
  files.set(`${root}/markets/loan-fee-tam.json`, json(markets.loanTam.meta));
  files.set(`${root}/markets/${markets.loanTam.meta.file}`, packed(markets.loanTam.table));
  files.set(`${root}/institutions/banks.json`, json(industry.banks));
  files.set(`${root}/institutions/seeds.json`, json(industry.seeds.meta));
  files.set(`${root}/institutions/${industry.seeds.meta.file}`, packed(industry.seeds.table));
  files.set(`${root}/institutions/branches.bin`, packed(markets.branches));
  files.set(`${root}/institutions/deposit-models.json`, json(markets.depositModels));
  files.set(`${root}/institutions/credit-unions.json`, json(markets.creditUnions));
  files.set(`${root}/institutions/loan-footprint.json`, json(markets.loanFootprint.meta));
  files.set(`${root}/institutions/${markets.loanFootprint.meta.file}`, packed(markets.loanFootprint.table));
  files.set(`${root}/names/name-bank.json`, json(nameBank));
  files.set(`${root}/macro/initial-state.json`, json(macroInitialStateSchema.parse(macroFixture())));
  if (regional) {
    files.set(`${root}/markets/regional.json`, json(regional.meta));
    files.set(`${root}/markets/${regional.meta.file}`, binary(encodeColumns(count, Object.entries(regional.table.columns).map(([name, values]) => ({ name, type: 'f64' as const, values })))));
  }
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
