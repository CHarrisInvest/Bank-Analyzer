import { describe, expect, it } from 'vitest';
import { nameBank } from '@denovo/config';
import { decodeColumns, type GeoIndex, type GeoMsas, type GeoStates } from '@denovo/data-schema';
import type { GeoContext } from '../src/geo/context';
import { buildInstitutions, institutionsConfigSchema, type InstitutionInputs } from '../src/institutions/build';
import type { NicEntity } from '../src/institutions/nic';
import type { SodBranch } from '../src/institutions/sod';

// Three counties in one state: 01001 (metro), 01003 (micro), 01005 (no CBSA), each one degree wide.
const county = (idx: number, fips: string, lon: number, cbsa: number | null): GeoIndex['counties'][number] => ({
  idx, fips, name: `County ${fips}`, state: 0, cbsa, frame: 'main', lon, lat: 40.5, x: (lon + 100) * 10, y: 5,
  landSqMi: 100, pointMarket: false, adjacent: [],
});
const geoIndex: GeoIndex = {
  schemaVersion: 1, canvas: { width: 100, height: 100 }, frames: [], lods: [],
  neighbors: { file: 'n.bin', radiusMiles: 150, pairs: 0 },
  counties: [county(0, '01001', -99.5, 0), county(1, '01003', -98.5, 1), county(2, '01005', -97.5, null)],
};
const states: GeoStates = { schemaVersion: 1, states: [{ idx: 0, fips: '01', abbr: 'AA', name: 'Alphaland', freelyAssociated: false, counties: [0, 1, 2] }] };
const msas: GeoMsas = {
  schemaVersion: 1,
  cbsas: [
    { idx: 0, code: '10000', title: 'Alpha', type: 'metro', csa: null, counties: [0], centralCounties: [0], divisions: [] },
    { idx: 1, code: '20000', title: 'Beta', type: 'micro', csa: null, counties: [1], centralCounties: [1], divisions: [] },
  ],
  csas: [],
};
const geo: GeoContext = {
  geoIndex, states, msas,
  locateInState: (state, lon) => (state === '01' ? { fips: lon < -99 ? '01001' : lon < -98 ? '01003' : '01005', method: 'contains' } : null),
  project: (_fips, lon, lat) => [(lon + 100) * 10, (lat - 40) * 10],
};

const office = (uninum: number, cert: number, extra: Partial<SodBranch> = {}): SodBranch => ({
  uninum, cert, rssd: cert * 10, hcRssd: 0, bankName: `Real Bank ${cert}`, hcName: '', hcState: 'AA', main: false, serviceType: 11,
  countyFips: '01001', lat: 40.5, lon: -99.5, established: '1950-06-01', deposits: 100, metro: true, micro: false, msaCode: '10000',
  bkClass: 'NM', regulator: 'FDIC', charter: 'STATE', specGroup: 4, communityBank: true, deNovo: false, assets: 500,
  totalDeposits: null, hqCity: 'Alpha City', hqState: 'AA', ...extra,
});

const entity = (rssd: number, extra: Partial<NicEntity> = {}): NicEntity => ({
  rssd, name: `NIC ${rssd}`, entityType: 'BHC', bhc: true, fhc: false, slhc: false, domestic: true, charterType: 500, secReportingCode: 2, ...extra,
});

const CONFIG = institutionsConfigSchema.parse({
  schemaVersion: 1, expectedInstitutions: 3, expectedOffices: 6,
  geocodeTolerance: { baseMiles: 40, perSqrtSqMile: 2 }, industrialCharterType: 340,
});

function inputs(overrides: Partial<InstitutionInputs> = {}): InstitutionInputs {
  return {
    branches: [
      // CERT 30: two offices, holding company 900, total matches.
      office(5, 30, { main: true, hcRssd: 900, hcName: 'REAL HOLDING INC', totalDeposits: 300, deposits: 200 }),
      office(9, 30, { hcRssd: 900, hcName: 'REAL HOLDING INC', countyFips: '01003', lon: -98.5, metro: false, micro: true, msaCode: null }),
      // CERT 20: main office on a legacy county code, located by coordinates; second office badly geocoded.
      office(7, 20, { main: true, countyFips: '01999', lon: -97.5, metro: false, msaCode: null, bkClass: 'SB', totalDeposits: 250 }),
      office(3, 20, { countyFips: '01005', lon: -60, metro: false, msaCode: null, deposits: 150 }),
      // CERT 40: industrial bank, same holding company, no totals in the file.
      office(8, 40, { main: true, hcRssd: 900, hcName: 'REAL HOLDING INC', assets: null, charter: 'FED', regulator: 'OCC', bkClass: 'N' }),
      office(2, 40, { hcRssd: 900, hcName: 'REAL HOLDING INC', lat: null, lon: null }),
    ],
    fdic: new Map([
      [20, { cert: 20, name: 'Real Bank 20', mutual: true, sCorp: false, trustPowers: false, established: '1901-02-03' }],
      [30, { cert: 30, name: 'Real Bank 30', mutual: false, sCorp: true, trustPowers: true, established: null }],
    ]),
    nic: {
      entities: new Map([[900, entity(900, { fhc: true, entityType: 'FHD' })], [400, entity(400, { charterType: 340, entityType: 'NMB' })], [77, entity(77, { entityType: 'DEO' })], [78, entity(78, { entityType: 'DEO' })], [79, entity(79, { entityType: 'SBD' })]]),
      controlLinks: [{ parent: 900, child: 300 }, { parent: 900, child: 400 }, { parent: 900, child: 77 }, { parent: 77, child: 78 }, { parent: 77, child: 79 }],
    },
    fakeNames: [{ kind: 'bank', refId: 30, fakeName: 'Zed Bank' }, { kind: 'bank', refId: 20, fakeName: 'Real Bank 40' }, { kind: 'hc', refId: 900, fakeName: 'Zed HoldCo' }],
    nameOverrides: [],
    listing: [],
    countyOverrides: new Map(),
    geo,
    nameBank,
    ...overrides,
  };
}

describe('buildInstitutions', () => {
  const assets = buildInstitutions(inputs(), CONFIG);
  const { banks } = assets.banks;

  it('assigns internal ids by CERT, holding company RSSD and office number', () => {
    expect(assets.crosswalk.banks.map((b) => [b.instId, b.cert])).toEqual([[0, 20], [1, 30], [2, 40]]);
    expect(assets.crosswalk.holdingCompanies.map((h) => [h.hcId, h.rssd])).toEqual([[0, 900]]);
    expect(assets.crosswalk.branchUninum).toEqual([3, 7, 5, 9, 2, 8]);
    expect(banks.map((b) => b.hc)).toEqual([null, 0, 0]);
  });

  it('writes branches as columns in BranchId order', () => {
    const table = decodeColumns(assets.branches);
    expect(table.count).toBe(6);
    expect([...(table.columns['inst'] ?? [])]).toEqual([0, 0, 1, 1, 2, 2]);
    expect([...(table.columns['county'] ?? [])]).toEqual([2, 2, 0, 1, 0, 0]);
    expect([...(table.columns['main'] ?? [])]).toEqual([0, 1, 1, 0, 0, 1]);
    expect([...(table.columns['deposits'] ?? [])]).toEqual([150000, 100000, 200000, 100000, 100000, 100000]);
    expect([...(table.columns['establishedYear'] ?? [])]).toEqual([1950, 1950, 1950, 1950, 1950, 1950]);
  });

  it('relocates an office on an unknown county code using its coordinates', () => {
    expect(assets.summary.countyRemaps).toEqual([{ uninum: 7, from: '01999', to: '01005', method: 'contains' }]);
    expect(banks[0]?.hqCounty).toBe(2);
  });

  it('draws badly geocoded and coordinate-less offices at the county centroid', () => {
    expect(assets.summary.centroidPlacements).toEqual([
      { uninum: 3, county: '01005', miles: expect.any(Number) as number },
      { uninum: 2, county: '01001', miles: null },
    ]);
    const table = decodeColumns(assets.branches);
    expect(table.columns['x']?.[0]).toBeCloseTo(25, 5); // centroid of 01005, not the projected -60
    expect(table.columns['x']?.[4]).toBeCloseTo(5, 5);
    expect(table.columns['x']?.[2]).toBeCloseTo(5, 5); // a good geocode is projected
    expect(table.columns['y']?.[2]).toBeCloseTo(5, 5);
  });

  it('fills bank attributes from each source', () => {
    expect(banks[0]).toMatchObject({ bkClass: 'SB', charter: 'state', established: '1901-02-03', offices: 2, deposits: 250000, assets: 500000 });
    expect(banks[0]?.flags).toMatchObject({ mutual: true, industrial: false });
    expect(banks[1]).toMatchObject({ established: '1950-06-01', deposits: 300000 });
    expect(banks[1]?.flags).toMatchObject({ sCorp: true, trustPowers: true });
    expect(banks[2]).toMatchObject({ charter: 'federal', regulator: 'OCC', assets: 0, deposits: 200000 });
    expect(banks[2]?.flags.industrial).toBe(true);
    expect(assets.summary.established).toEqual({ fromFdic: 1, fromMainOffice: 2 });
  });

  it('checks office deposits against the file total', () => {
    expect(assets.summary.depositMismatches).toEqual([]);
    expect(assets.summary.noReportedTotal).toEqual([2]);
    expect(assets.summary.totalDeposits).toBe(750000);
    const off = inputs();
    const wrong = buildInstitutions({ ...off, branches: off.branches.map((b) => (b.uninum === 5 ? { ...b, totalDeposits: 290 } : b)) }, CONFIG);
    expect(wrong.summary.depositMismatches).toEqual([{ instId: 1, offices: 300, reported: 290 }]);
    const rounding = buildInstitutions({ ...off, branches: off.branches.map((b) => (b.uninum === 5 ? { ...b, totalDeposits: 301 } : b)) }, CONFIG);
    expect(rounding.summary.depositMismatches).toEqual([]);
    expect(rounding.summary.roundingDifferences).toBe(1);
  });

  it('builds the holding company from NIC: type, members and non-bank subsidiaries', () => {
    expect(assets.holdingCompanies.holdingCompanies).toEqual([
      { id: 0, name: 'Zed HoldCo', type: 'FHC', foreignOwned: false, listing: 'private', exchange: null, hqState: 0, banks: [1, 2], nonbankSubs: [{ type: 'DEO', count: 2 }, { type: 'SBD', count: 1 }] },
    ]);
    expect(assets.summary.hcStructure).toMatchObject({ agree: 2, notTopTier: [], notAncestor: [], missingFromNic: [] });
  });

  it('never ships a real name and keeps the review list', () => {
    const names = banks.map((b) => b.name);
    expect(names[1]).toBe('Zed Bank');
    // The supplied name for CERT 20 is CERT 40's real name, so it is replaced; it is a savings bank.
    expect(names[0]).toMatch(/Savings/);
    expect(names.some((n) => /^Real Bank/.test(n))).toBe(false);
    expect(assets.summary.names.review.map((r) => [r.kind, r.id, r.source, r.realName])).toEqual([
      ['bank', 0, 'generated (supplied name is a real name)', 'Real Bank 20'],
      ['bank', 2, 'generated', 'Real Bank 40'],
    ]);
  });

  it('compares metro status with the delineation file', () => {
    expect(assets.summary.metroCheck).toEqual({ agree: 5, disagree: [] });
    const base = inputs();
    const off = buildInstitutions({ ...base, branches: base.branches.map((b) => (b.uninum === 9 ? { ...b, micro: false } : b)) }, CONFIG);
    expect(off.summary.metroCheck.disagree).toEqual([{ county: '01003', sod: 'none', delineation: 'micro', offices: 1 }]);
  });

  it('fails on unexpected counts, an unlocatable office, or structural errors in the file', () => {
    const base = inputs();
    expect(() => buildInstitutions({ ...base, branches: base.branches.slice(1) }, CONFIG)).toThrow(/expected 3 and 6/);
    const lost = base.branches.map((b) => (b.uninum === 7 ? { ...b, lat: null, lon: null } : b));
    expect(() => buildInstitutions({ ...base, branches: lost }, CONFIG)).toThrow(/county_remap.csv[\s\S]*office 7/);
    const fixed = buildInstitutions({ ...base, branches: lost, countyOverrides: new Map([[7, '01003']]) }, CONFIG);
    expect(fixed.summary.countyRemaps).toEqual([{ uninum: 7, from: '01999', to: '01003', method: 'override' }]);
    const twoMains = base.branches.map((b) => (b.uninum === 9 ? { ...b, main: true } : b));
    expect(() => buildInstitutions({ ...base, branches: twoMains }, CONFIG)).toThrow(/CERT 30: expected one main office, found 2/);
    const badClass = base.branches.map((b) => (b.uninum === 5 ? { ...b, bkClass: 'ZZ' } : b));
    expect(() => buildInstitutions({ ...base, branches: badClass }, CONFIG)).toThrow(/CERT 30 BKCLASS: unexpected value "ZZ"/);
  });

  it('is deterministic and independent of input row order', () => {
    const base = inputs();
    const again = buildInstitutions({ ...base, branches: [...base.branches].reverse() }, CONFIG);
    expect(JSON.stringify(again.banks)).toBe(JSON.stringify(assets.banks));
    expect([...again.branches]).toEqual([...assets.branches]);
  });
});

describe('listing', () => {
  const row = (cik: string, exchange: 'NYSE' | 'NASDAQ' | 'TXSE' | 'OTC' | null, rssd: number | null, certs: number[] = [], acquired = false) => ({ cik, rssd, certs, exchange, acquired });
  const run = (listing: ReturnType<typeof row>[]) => buildInstitutions(inputs({ listing }), CONFIG);

  it('marks everything private when no snapshot is supplied', () => {
    const assets = run([]);
    expect(assets.summary.listing).toMatchObject({ supplied: false, holdingCompanies: { private: 1 }, banks: { private: 3 } });
  });

  it('attaches a filer to its holding company by RSSD, or through its banks', () => {
    for (const listing of [[row('c1', 'NYSE', 900)], [row('c1', 'NYSE', 12345, [30, 40])], [row('c1', 'NYSE', 300)]]) {
      const assets = run(listing);
      expect(assets.holdingCompanies.holdingCompanies[0]).toMatchObject({ listing: 'exchange', exchange: 'NYSE' });
      // The banks themselves stay private: the holding company is what trades.
      expect(assets.banks.banks.map((b) => b.listing)).toEqual(['private', 'private', 'private']);
    }
  });

  it('attaches a filer to a bank that has no holding company', () => {
    const assets = run([row('c2', 'OTC', null, [20])]);
    expect(assets.banks.banks[0]).toMatchObject({ listing: 'otc', exchange: null });
    expect(assets.summary.listing.banks).toEqual({ otc: 1, private: 2 });
  });

  it('prefers an exchange listing when two filers map to one institution, in either order', () => {
    for (const listing of [[row('a', 'OTC', 900), row('b', 'NASDAQ', 900)], [row('b', 'NASDAQ', 900), row('a', 'OTC', 900)]]) {
      expect(run(listing).holdingCompanies.holdingCompanies[0]).toMatchObject({ listing: 'exchange', exchange: 'NASDAQ' });
    }
  });

  it('matches an acquired filer only by its own RSSD', () => {
    // CERT 30 now belongs to holding company 900; the old filer's listing must not pass to it.
    const stale = run([row('old', 'NYSE', 12345, [30], true), row('oldbank', 'NYSE', 300, [], true)]);
    expect(stale.summary.listing).toMatchObject({ unmatched: ['old', 'oldbank'], holdingCompanies: { private: 1 } });
    expect(run([row('still', 'NYSE', 900, [], true)]).holdingCompanies.holdingCompanies[0]?.listing).toBe('exchange');
  });

  it('reports rows that match nothing or have no exchange', () => {
    const assets = run([row('lost', 'NYSE', 555, [999]), row('blank', null, 900)]);
    expect(assets.summary.listing).toMatchObject({ unmatched: ['lost'], noExchange: 1, holdingCompanies: { private: 1 } });
  });
});
