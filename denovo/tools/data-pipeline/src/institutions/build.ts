/**
 * Institutions stage (02_data_pipeline.md §2.2-§3): Summary of Deposits offices -> banks, holding
 * companies and branches with internal IDs, fictional names and county assignments.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { gameConfig, nameBank, type NameBank } from '@denovo/config';
import {
  BRANCH_COLUMNS,
  banksFileSchema,
  encodeColumns,
  holdingCompaniesFileSchema,
  type Bank,
  type BanksFile,
  type HoldingCompaniesFile,
  type HoldingCompany,
} from '@denovo/data-schema';
import type { GeoContext } from '../geo/context';
import { greatCircleMiles } from '../geo/metrics';
import { parseCsv } from '../io/csv';
import { readFdicInstitutions, type FdicInstitution } from './fdic';
import {
  assignNames,
  findRealNames,
  normalizeName,
  readFakeNames,
  readNameOverrides,
  type AssignedName,
  type FakeNameRow,
  type NameRequest,
} from './names';
import { readNic, type NicData } from './nic';
import { readListing, type ListingRow } from './listing';
import { renderInstitutionsReport } from './report';
import { readSod, type SodBranch } from './sod';

export const institutionsConfigSchema = z.strictObject({
  schemaVersion: z.literal(1),
  /** Counts in the supplied Summary of Deposits file; the build fails on any other count. */
  expectedInstitutions: z.number().int().positive(),
  expectedOffices: z.number().int().positive(),
  /**
   * An office whose coordinates are farther than `baseMiles + perSqrtSqMile * sqrt(county land
   * area)` from its county's centroid is treated as badly geocoded and drawn at the centroid.
   */
  geocodeTolerance: z.strictObject({ baseMiles: z.number().positive(), perSqrtSqMile: z.number().nonnegative() }),
  /** NIC charter type code for an industrial bank. */
  industrialCharterType: z.number().int(),
});
export type InstitutionsConfig = z.infer<typeof institutionsConfigSchema>;

export async function loadInstitutionsConfig(): Promise<InstitutionsConfig> {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'config', 'institutions.json');
  return institutionsConfigSchema.parse(JSON.parse(await readFile(file, 'utf8')));
}

export interface InstitutionInputs {
  branches: readonly SodBranch[];
  fdic: ReadonlyMap<number, FdicInstitution>;
  nic: NicData;
  fakeNames: readonly FakeNameRow[];
  nameOverrides: readonly FakeNameRow[];
  /** Public-bank listing snapshot (optional item #16); empty when not supplied. */
  listing: readonly ListingRow[];
  /** Manual county assignments by office UNINUMBR (data/raw/overrides/county_remap.csv). */
  countyOverrides: ReadonlyMap<number, string>;
  geo: GeoContext;
  nameBank: NameBank;
}

export interface CountyRemap {
  uninum: number;
  from: string;
  to: string;
  method: 'override' | 'contains' | 'nearest';
}

export interface InstitutionsSummary {
  banks: number;
  holdingCompanies: number;
  banksWithoutHc: number;
  branches: number;
  totalDeposits: number;
  countiesWithOffice: number;
  countyRemaps: CountyRemap[];
  /** Offices drawn at their county centroid because their coordinates were missing or far away. */
  centroidPlacements: { uninum: number; county: string; miles: number | null }[];
  /**
   * Banks whose office deposits differ from the bank total in the file by more than rounding
   * ($1 thousand per office), in $ thousands. Shipped deposits are always the sum of offices.
   */
  depositMismatches: { instId: number; offices: number; reported: number }[];
  /** Banks off by rounding only. */
  roundingDifferences: number;
  /** Banks with no institution total in the file; their deposits are the sum of their offices. */
  noReportedTotal: number[];
  metroCheck: { agree: number; disagree: { county: string; sod: string; delineation: string; offices: number }[] };
  names: {
    counts: Record<string, number>;
    /** Everything not used exactly as supplied, for review. */
    review: (AssignedName & { realName: string })[];
  };
  hcTypes: Record<string, number>;
  hcStructure: {
    /** SOD holding company is the bank's top controlling parent in NIC. */
    agree: number;
    /** NIC shows a controlling parent above the SOD holding company. */
    notTopTier: { bank: number; hc: number }[];
    /** NIC control chain from the bank does not reach the SOD holding company. */
    notAncestor: { bank: number; hc: number }[];
    /** Holding company absent from the NIC attribute files. */
    missingFromNic: number[];
  };
  established: { fromFdic: number; fromMainOffice: number };
  listing: {
    supplied: boolean;
    /** Institutions by where their shares trade. */
    holdingCompanies: Record<string, number>;
    banks: Record<string, number>;
    /** SEC CIKs of listing rows that matched no holding company or bank in the Summary of Deposits. */
    unmatched: string[];
    /** Rows with no exchange in the snapshot. */
    noExchange: number;
  };
}

export interface InstitutionAssets {
  banks: BanksFile;
  holdingCompanies: HoldingCompaniesFile;
  branches: Uint8Array;
  /** Never shipped: real identifiers and names for joining other raw files. */
  crosswalk: {
    banks: { instId: number; cert: number; rssd: number; realName: string; nameSource: string }[];
    holdingCompanies: { hcId: number; rssd: number; realName: string; nameSource: string; secReportingCode: number | null }[];
    /** UNINUMBR of each branch, by BranchId. */
    branchUninum: number[];
  };
  /** Normalized real names, for scanning later assets. */
  realNames: Set<string>;
  summary: InstitutionsSummary;
}

const BK_CLASSES = ['N', 'NM', 'SM', 'SB', 'SL', 'OI'] as const;
const REGULATORS = ['OCC', 'FDIC', 'FED'] as const;
const THOUSAND = 1000;

function tally(values: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const value of values) counts[value] = (counts[value] ?? 0) + 1;
  return Object.fromEntries(Object.entries(counts).sort());
}

function oneOf<T extends string>(value: string, allowed: readonly T[], what: string): T {
  if (!(allowed as readonly string[]).includes(value)) throw new Error(`${what}: unexpected value "${value}"`);
  return value as T;
}

export function buildInstitutions(inputs: InstitutionInputs, config: InstitutionsConfig): InstitutionAssets {
  const { geo } = inputs;
  const countyByFips = new Map(geo.geoIndex.counties.map((county) => [county.fips, county]));
  const stateByAbbr = new Map(geo.states.states.map((state) => [state.abbr, state]));

  // 1. Group offices by institution; internal IDs follow CERT, RSSD and UNINUMBR order.
  const byCert = new Map<number, SodBranch[]>();
  for (const branch of inputs.branches) {
    const list = byCert.get(branch.cert);
    if (list) list.push(branch);
    else byCert.set(branch.cert, [branch]);
  }
  const certs = [...byCert.keys()].sort((a, b) => a - b);
  if (certs.length !== config.expectedInstitutions || inputs.branches.length !== config.expectedOffices) {
    throw new Error(
      `Summary of Deposits has ${certs.length} institutions and ${inputs.branches.length} offices, ` +
        `expected ${config.expectedInstitutions} and ${config.expectedOffices}`,
    );
  }
  const instIdOf = new Map(certs.map((cert, i) => [cert, i]));
  const mains = certs.map((cert) => {
    const offices = byCert.get(cert) ?? [];
    const main = offices.filter((office) => office.main);
    if (main.length !== 1 || !main[0]) throw new Error(`CERT ${cert}: expected one main office, found ${main.length}`);
    for (const office of offices) {
      if (office.rssd !== main[0].rssd || office.hcRssd !== main[0].hcRssd) {
        throw new Error(`CERT ${cert}: offices disagree on RSSD or holding company`);
      }
    }
    return main[0];
  });
  const hcRssds = [...new Set(mains.map((main) => main.hcRssd).filter((rssd) => rssd !== 0))].sort((a, b) => a - b);
  const hcIdOf = new Map(hcRssds.map((rssd, i) => [rssd, i]));
  const ordered = [...inputs.branches].sort(
    (a, b) => (instIdOf.get(a.cert) ?? 0) - (instIdOf.get(b.cert) ?? 0) || a.uninum - b.uninum,
  );
  for (let i = 1; i < ordered.length; i += 1) {
    if (ordered[i]?.uninum === ordered[i - 1]?.uninum) throw new Error(`Duplicate office UNINUMBR ${ordered[i]?.uninum}`);
  }

  const branchIdOf = new Map(ordered.map((branch, i) => [branch.uninum, i]));

  // 2. County of each office (§2.2-§2.4).
  const countyRemaps: CountyRemap[] = [];
  const unresolved: string[] = [];
  const branchCounty = ordered.map((branch) => {
    const direct = countyByFips.get(branch.countyFips);
    if (direct) return direct;
    const override = inputs.countyOverrides.get(branch.uninum);
    if (override !== undefined) {
      const county = countyByFips.get(override);
      if (!county) throw new Error(`county_remap.csv: office ${branch.uninum} -> ${override} is not a known county`);
      countyRemaps.push({ uninum: branch.uninum, from: branch.countyFips, to: override, method: 'override' });
      return county;
    }
    const located =
      branch.lon !== null && branch.lat !== null
        ? geo.locateInState(branch.countyFips.slice(0, 2), branch.lon, branch.lat)
        : null;
    const county = located ? countyByFips.get(located.fips) : undefined;
    if (!located || !county) {
      unresolved.push(`office ${branch.uninum} (county code ${branch.countyFips})`);
      return undefined;
    }
    countyRemaps.push({ uninum: branch.uninum, from: branch.countyFips, to: located.fips, method: located.method });
    return county;
  });
  if (unresolved.length > 0) {
    throw new Error(
      `Offices with a county code that is not on the map and no usable coordinates; add them to ` +
        `data/raw/overrides/county_remap.csv (columns UNINUMBR, county_fips):\n  ${unresolved.join('\n  ')}`,
    );
  }

  // 3. Metro cross-check against the delineation file (§2.5). SOD carries a CBSA code for metros only.
  const metroDisagree = new Map<string, { county: string; sod: string; delineation: string; offices: number }>();
  let metroAgree = 0;
  ordered.forEach((branch, i) => {
    const county = branchCounty[i];
    if (!county || county.fips !== branch.countyFips) return; // remapped offices keep FDIC's metro fields
    const cbsa = county.cbsa === null ? undefined : geo.msas.cbsas[county.cbsa];
    const sod = branch.metro ? `metro ${branch.msaCode ?? '?'}` : branch.micro ? 'micro' : 'none';
    const delineation = !cbsa ? 'none' : cbsa.type === 'metro' ? `metro ${cbsa.code}` : 'micro';
    if (sod === delineation) {
      metroAgree += 1;
      return;
    }
    const entry = metroDisagree.get(county.fips);
    if (entry) entry.offices += 1;
    else metroDisagree.set(county.fips, { county: county.fips, sod, delineation, offices: 1 });
  });

  // 4. Branch positions.
  const centroidPlacements: InstitutionsSummary['centroidPlacements'] = [];
  const xs: number[] = [];
  const ys: number[] = [];
  ordered.forEach((branch, i) => {
    const county = branchCounty[i];
    if (!county) return;
    let point = branch.lon !== null && branch.lat !== null ? geo.project(county.fips, branch.lon, branch.lat) : null;
    if (point && branch.lon !== null && branch.lat !== null) {
      const miles = greatCircleMiles([branch.lon, branch.lat], [county.lon, county.lat]);
      const limit = config.geocodeTolerance.baseMiles + config.geocodeTolerance.perSqrtSqMile * Math.sqrt(county.landSqMi ?? 0);
      if (miles > limit) {
        centroidPlacements.push({ uninum: branch.uninum, county: county.fips, miles: Math.round(miles) });
        point = null;
      }
    } else if (!county.pointMarket) {
      centroidPlacements.push({ uninum: branch.uninum, county: county.fips, miles: null });
    }
    xs.push(point ? point[0] : county.x);
    ys.push(point ? point[1] : county.y);
  });

  // 5. Names.
  const realNames = new Set<string>();
  const addReal = (name: string | undefined) => {
    const normalized = normalizeName(name ?? '');
    if (normalized !== '') realNames.add(normalized);
  };
  for (const main of mains) {
    addReal(main.bankName);
    addReal(main.hcName);
    addReal(inputs.fdic.get(main.cert)?.name);
    addReal(inputs.nic.entities.get(main.rssd)?.name);
    addReal(inputs.nic.entities.get(main.hcRssd)?.name);
  }
  const depositsOf = (cert: number) => (byCert.get(cert) ?? []).reduce((sum, office) => sum + office.deposits, 0);
  const banksOfHc = new Map<number, number[]>();
  mains.forEach((main, instId) => {
    if (main.hcRssd === 0) return;
    const list = banksOfHc.get(main.hcRssd);
    if (list) list.push(instId);
    else banksOfHc.set(main.hcRssd, [instId]);
  });
  const stateNameOf = (abbr: string) => stateByAbbr.get(abbr)?.name;
  const requests: NameRequest[] = [
    ...mains.map((main, instId): NameRequest => {
      const state = stateNameOf(main.hqState);
      return {
        kind: 'bank',
        id: instId,
        refId: main.cert,
        size: depositsOf(main.cert),
        places: [...(state ? [state] : []), `${main.hqCity}, ${main.hqState}`],
        savings: main.bkClass === 'SB' || main.bkClass === 'SL',
        ...(main.hcRssd !== 0 ? { hcRefId: main.hcRssd } : {}),
      };
    }),
    ...hcRssds.map((rssd, hcId): NameRequest => {
      const members = banksOfHc.get(rssd) ?? [];
      const sizes = members.map((instId) => depositsOf(certs[instId] ?? -1));
      const lead = members[sizes.indexOf(Math.max(...sizes))];
      return {
        kind: 'hc',
        id: hcId,
        refId: rssd,
        size: sizes.reduce((sum, size) => sum + size, 0),
        places: [],
        ...(lead !== undefined ? { leadBankId: lead } : {}),
      };
    }),
  ];
  const assigned = assignNames(requests, inputs.fakeNames, inputs.nameOverrides, realNames, inputs.nameBank);
  const bankName = new Map(assigned.filter((a) => a.kind === 'bank').map((a) => [a.id, a]));
  const hcName = new Map(assigned.filter((a) => a.kind === 'hc').map((a) => [a.id, a]));

  // Listing: each filer attaches to its holding company, else to a bank with no holding company.
  type Listing = Pick<Bank, 'listing' | 'exchange'>;
  const PRIVATE: Listing = { listing: 'private', exchange: null };
  const hcListing = new Map<number, Listing>();
  const bankListing = new Map<number, Listing>();
  const unmatchedListing: string[] = [];
  let noExchange = 0;
  const instIdOfRssd = new Map(mains.map((main, instId) => [main.rssd, instId]));
  for (const row of inputs.listing) {
    if (row.exchange === null) {
      noExchange += 1;
      continue;
    }
    const value: Listing = row.exchange === 'OTC' ? { listing: 'otc', exchange: null } : { listing: 'exchange', exchange: row.exchange };
    // Two filers on one institution: an exchange listing wins over OTC.
    const put = (map: Map<number, Listing>, id: number | undefined) => {
      if (id !== undefined && map.get(id)?.listing !== 'exchange') map.set(id, value);
    };
    // A filer since acquired is matched only by its own RSSD, so its listing never passes to the buyer.
    const own = row.rssd !== null ? instIdOfRssd.get(row.rssd) : undefined;
    const viaCerts = row.acquired ? [] : row.certs.flatMap((cert) => instIdOf.get(cert) ?? []);
    const members = [...new Set([...(own !== undefined ? [own] : []), ...viaCerts])];
    const parents = [...new Set(members.map((instId) => mains[instId]?.hcRssd ?? 0).filter((rssd) => rssd !== 0))];
    if (row.rssd !== null && hcIdOf.has(row.rssd)) put(hcListing, hcIdOf.get(row.rssd));
    else if (parents.length === 1 && !row.acquired) put(hcListing, hcIdOf.get(parents[0] ?? -1));
    else if (parents.length === 0 && members.length === 1) put(bankListing, members[0]);
    else unmatchedListing.push(row.cik);
  }

  // 6. Banks.
  let fromFdic = 0;
  const depositMismatches: InstitutionsSummary['depositMismatches'] = [];
  const banks: Bank[] = mains.map((main, instId) => {
    const fdic = inputs.fdic.get(main.cert);
    const nic = inputs.nic.entities.get(main.rssd);
    const where = `CERT ${main.cert}`;
    const hqCounty = branchCounty[branchIdOf.get(main.uninum) ?? -1];
    if (!hqCounty) throw new Error(`${where}: main office has no county`);
    if (fdic?.established) fromFdic += 1;
    return {
      id: instId,
      name: bankName.get(instId)?.name ?? '',
      bkClass: oneOf(main.bkClass, BK_CLASSES, `${where} BKCLASS`),
      regulator: oneOf(main.regulator, REGULATORS, `${where} REGAGNT`),
      charter: main.charter === 'FED' ? 'federal' : main.charter === 'STATE' ? 'state' : oneOf(main.charter, [], `${where} CHARTER`),
      hc: main.hcRssd === 0 ? null : (hcIdOf.get(main.hcRssd) ?? null),
      hqCounty: hqCounty.idx,
      established: fdic?.established ?? main.established,
      specGroup: main.specGroup,
      ...(bankListing.get(instId) ?? PRIVATE),
      offices: (byCert.get(main.cert) ?? []).length,
      assets: (main.assets ?? 0) * THOUSAND,
      deposits: depositsOf(main.cert) * THOUSAND,
      flags: {
        communityBank: main.communityBank,
        mutual: fdic?.mutual ?? false,
        industrial: nic?.charterType === config.industrialCharterType,
        sCorp: fdic?.sCorp ?? false,
        deNovo: main.deNovo,
        trustPowers: fdic?.trustPowers ?? false,
      },
    };
  });

  // 7. Holding companies and their place in the NIC structure.
  const children = new Map<number, number[]>();
  const parents = new Map<number, number[]>();
  for (const link of inputs.nic.controlLinks) {
    (children.get(link.parent) ?? children.set(link.parent, []).get(link.parent))?.push(link.child);
    (parents.get(link.child) ?? parents.set(link.child, []).get(link.child))?.push(link.parent);
  }
  const bankRssds = new Set(mains.map((main) => main.rssd));
  const hcTypes: Record<string, number> = {};
  const missingFromNic: number[] = [];
  const holdingCompanies: HoldingCompany[] = hcRssds.map((rssd, hcId) => {
    const entity = inputs.nic.entities.get(rssd);
    if (!entity) missingFromNic.push(hcId);
    const type = entity?.slhc ? 'SLHC' : entity?.fhc ? 'FHC' : 'BHC';
    hcTypes[type] = (hcTypes[type] ?? 0) + 1;
    const members = banksOfHc.get(rssd) ?? [];
    const counts = new Map<string, number>();
    const seen = new Set<number>([rssd]);
    const queue = [...(children.get(rssd) ?? [])];
    while (queue.length > 0) {
      const next = queue.pop();
      if (next === undefined || seen.has(next)) continue;
      seen.add(next);
      queue.push(...(children.get(next) ?? []));
      if (bankRssds.has(next)) continue;
      const kind = inputs.nic.entities.get(next)?.entityType || 'UNK';
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }
    const leadMain = mains[members[0] ?? -1];
    return {
      id: hcId,
      name: hcName.get(hcId)?.name ?? '',
      type,
      foreignOwned: entity ? !entity.domestic : false,
      ...(hcListing.get(hcId) ?? PRIVATE),
      hqState: stateByAbbr.get(leadMain?.hcState ?? '')?.idx ?? null,
      banks: members,
      nonbankSubs: [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([kind, count]) => ({ type: kind, count })),
    };
  });
  const hcStructure: InstitutionsSummary['hcStructure'] = { agree: 0, notTopTier: [], notAncestor: [], missingFromNic };
  mains.forEach((main, instId) => {
    if (main.hcRssd === 0) return;
    const hcId = hcIdOf.get(main.hcRssd) ?? -1;
    const ancestors = new Set<number>();
    const queue = [...(parents.get(main.rssd) ?? [])];
    while (queue.length > 0) {
      const next = queue.pop();
      if (next === undefined || ancestors.has(next)) continue;
      ancestors.add(next);
      queue.push(...(parents.get(next) ?? []));
    }
    if (!ancestors.has(main.hcRssd)) hcStructure.notAncestor.push({ bank: instId, hc: hcId });
    else if ((parents.get(main.hcRssd) ?? []).length > 0) hcStructure.notTopTier.push({ bank: instId, hc: hcId });
    else hcStructure.agree += 1;
  });

  // 8. Deposit tie-out per bank: office deposits against the bank's reported total.
  const noReportedTotal: number[] = [];
  let roundingDifferences = 0;
  mains.forEach((main, instId) => {
    const offices = depositsOf(main.cert);
    if (main.totalDeposits === null) noReportedTotal.push(instId);
    else if (Math.abs(offices - main.totalDeposits) > (byCert.get(main.cert) ?? []).length) {
      depositMismatches.push({ instId, offices, reported: main.totalDeposits });
    } else if (offices !== main.totalDeposits) roundingDifferences += 1;
  });

  // 9. Assemble and gate.
  const instOfBranch = ordered.map((branch) => instIdOf.get(branch.cert) ?? -1);
  const values: Record<(typeof BRANCH_COLUMNS)[number]['name'], number[]> = {
    inst: instOfBranch,
    county: branchCounty.map((county) => county?.idx ?? -1),
    x: xs,
    y: ys,
    serviceType: ordered.map((branch) => branch.serviceType),
    main: ordered.map((branch) => (branch.main ? 1 : 0)),
    establishedYear: ordered.map((branch) => Number(branch.established.slice(0, 4))),
    deposits: ordered.map((branch) => branch.deposits * THOUSAND),
  };
  const branchesBin = encodeColumns(
    ordered.length,
    BRANCH_COLUMNS.map((column) => ({ name: column.name, type: column.type, values: values[column.name] })),
  );
  const banksFile = banksFileSchema.parse({ schemaVersion: 1, banks });
  const hcFile = holdingCompaniesFileSchema.parse({ schemaVersion: 1, holdingCompanies });

  const codeKeys = new Set(['type', 'bkClass', 'regulator', 'charter', 'listing', 'exchange']);
  const leaked = [...findRealNames(banksFile, realNames, codeKeys), ...findRealNames(hcFile, realNames, codeKeys)];
  if (leaked.length > 0) {
    throw new Error(`Real institution names would be shipped: ${[...new Set(leaked)].slice(0, 20).join('; ')}`);
  }
  const shippedNames = [...banks.map((b) => b.name), ...holdingCompanies.map((h) => h.name)].map(normalizeName);
  if (new Set(shippedNames).size !== shippedNames.length) throw new Error('Shipped institution names are not unique');

  const nameCounts: Record<string, number> = {};
  for (const entry of assigned) {
    const label = `${entry.kind === 'bank' ? 'Banks' : 'Holding companies'}: ${entry.source}`;
    nameCounts[label] = (nameCounts[label] ?? 0) + 1;
  }
  const realNameOf = (entry: AssignedName) =>
    entry.kind === 'bank' ? (mains[entry.id]?.bankName ?? '') : (mains[banksOfHc.get(hcRssds[entry.id] ?? -1)?.[0] ?? -1]?.hcName ?? '');

  return {
    banks: banksFile,
    holdingCompanies: hcFile,
    branches: branchesBin,
    crosswalk: {
      banks: mains.map((main, instId) => ({
        instId,
        cert: main.cert,
        rssd: main.rssd,
        realName: main.bankName,
        nameSource: bankName.get(instId)?.source ?? '',
      })),
      holdingCompanies: hcRssds.map((rssd, hcId) => ({
        hcId,
        rssd,
        realName: mains[banksOfHc.get(rssd)?.[0] ?? -1]?.hcName ?? '',
        nameSource: hcName.get(hcId)?.source ?? '',
        secReportingCode: inputs.nic.entities.get(rssd)?.secReportingCode ?? null,
      })),
      branchUninum: ordered.map((branch) => branch.uninum),
    },
    realNames,
    summary: {
      banks: banks.length,
      holdingCompanies: holdingCompanies.length,
      banksWithoutHc: banks.filter((bank) => bank.hc === null).length,
      branches: ordered.length,
      totalDeposits: ordered.reduce((sum, branch) => sum + branch.deposits, 0) * THOUSAND,
      countiesWithOffice: new Set(branchCounty.map((county) => county?.idx)).size,
      countyRemaps,
      centroidPlacements,
      depositMismatches,
      roundingDifferences,
      noReportedTotal,
      metroCheck: { agree: metroAgree, disagree: [...metroDisagree.values()].sort((a, b) => (a.county < b.county ? -1 : 1)) },
      names: {
        counts: Object.fromEntries(Object.entries(nameCounts).sort()),
        review: assigned.filter((entry) => entry.source !== 'supplied').map((entry) => ({ ...entry, realName: realNameOf(entry) })),
      },
      hcTypes,
      hcStructure,
      established: { fromFdic, fromMainOffice: banks.length - fromFdic },
      listing: {
        supplied: inputs.listing.length > 0,
        holdingCompanies: tally(holdingCompanies.map((h) => h.exchange ?? h.listing)),
        banks: tally(banks.map((b) => b.exchange ?? b.listing)),
        unmatched: unmatchedListing,
        noExchange,
      },
    },
  };
}

async function readCountyOverrides(rawDir: string): Promise<Map<number, string>> {
  let content: Buffer;
  try {
    content = await readFile(path.join(rawDir, 'overrides', 'county_remap.csv'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return new Map();
    throw error;
  }
  return new Map(
    parseCsv(content, 'overrides/county_remap.csv', ['UNINUMBR', 'county_fips']).map((row) => {
      const uninum = Number(row['UNINUMBR']);
      const fips = (row['county_fips'] ?? '').padStart(5, '0');
      if (!Number.isInteger(uninum) || !/^\d{5}$/.test(fips)) throw new Error(`overrides/county_remap.csv: bad row ${JSON.stringify(row)}`);
      return [uninum, fips];
    }),
  );
}

export async function runInstitutionsStage(
  rawDir: string,
  processedDir: string,
  geo: GeoContext,
  config: InstitutionsConfig,
): Promise<{ assets: InstitutionAssets; files: string[] }> {
  const asOf = Number(gameConfig.dataAsOf.replaceAll('-', ''));
  const [branches, fdic, nic, fakeNames, nameOverrides, countyOverrides, listing] = await Promise.all([
    readSod(rawDir),
    readFdicInstitutions(rawDir),
    readNic(rawDir, asOf),
    readFakeNames(rawDir),
    readNameOverrides(rawDir),
    readCountyOverrides(rawDir),
    readListing(rawDir),
  ]);
  const assets = buildInstitutions(
    { branches, fdic, nic, fakeNames, nameOverrides, listing, countyOverrides, geo, nameBank },
    config,
  );

  const dirs = ['institutions', 'names', 'private', 'reports'].map((name) => path.join(processedDir, name));
  for (const dir of dirs) await mkdir(dir, { recursive: true });
  const [institutionsDir, namesDir, privateDir, reportDir] = dirs as [string, string, string, string];
  const outputs: [string, string | Uint8Array][] = [
    [path.join(institutionsDir, 'banks.json'), JSON.stringify(assets.banks)],
    [path.join(institutionsDir, 'holding-companies.json'), JSON.stringify(assets.holdingCompanies)],
    [path.join(institutionsDir, 'branches.bin'), assets.branches],
    [path.join(namesDir, 'name-bank.json'), JSON.stringify(nameBank)],
    [path.join(privateDir, 'id-crosswalk.json'), JSON.stringify(assets.crosswalk)],
    [path.join(reportDir, 'institutions.html'), renderInstitutionsReport(assets, geo)],
  ];
  for (const [file, content] of outputs) await writeFile(file, content);
  return { assets, files: outputs.map(([file]) => file) };
}
