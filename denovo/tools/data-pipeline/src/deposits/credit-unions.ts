/**
 * Credit unions (02_data_pipeline.md §4.5): internal IDs, fictional names, office counties, and
 * each credit union's shares allocated over the counties where it has offices.
 */
import { generateName, type NameBank } from '@denovo/config';
import type { CreditUnion, GeoIndex, GeoStates } from '@denovo/data-schema';
import { normalizeName } from '../institutions/names';
import type { DepositsConfig } from './config';
import { NCUA_ACCOUNTS, type NcuaData, type ZipCounty } from './ncua';

/** Comparison form of a county name: "Saint Tammany" and "St. Tammany Parish" agree. */
export function normalizeCountyName(name: string): string {
  return name
    .toUpperCase()
    .normalize('NFD')
    .replace(/[^A-Z ]+/g, '')
    .replace(/\b(SAINTE?|STE)\b/g, 'ST')
    .replace(/ (COUNTY|PARISH|BOROUGH|CENSUS AREA|MUNICIPALITY|MUNICIPIO|PLANNING REGION|CITY AND BOROUGH|ISLAND|DISTRICT)$/, '')
    .replace(/ +/g, '')
    .trim();
}

export type CountyMethod = 'zip' | 'zip+name' | 'name' | 'mailing address';

export interface CreditUnionInputs {
  ncua: NcuaData;
  zipCounties: ReadonlyMap<string, readonly ZipCounty[]>;
  geo: { geoIndex: GeoIndex; states: GeoStates };
  /** Deposit potential by county index. */
  potential: ArrayLike<number>;
  /** Normalized names already shipped (banks and holding companies). */
  takenNames: ReadonlySet<string>;
  /** Normalized real institution names. */
  realNames: ReadonlySet<string>;
  nameBank: NameBank;
}

export interface CreditUnionSummary {
  filers: number;
  kept: number;
  /** Not federally insured: left out. */
  uninsured: { count: number; shares: number };
  shares: number;
  loans: number;
  members: number;
  offices: { rows: number; abroad: number; byMethod: Record<string, number>; unresolved: string[] };
  /** Credit unions placed by their mailing address because no office resolved. */
  placedByMailingAddress: number;
  /** Credit unions whose loan types add to more than total loans; the types were scaled down. */
  loanTypesScaled: number;
  newFilers: number;
  countiesWithOffice: number;
}

export interface CreditUnionAssets {
  creditUnions: CreditUnion[];
  /** Never shipped. */
  crosswalk: { cuId: number; cuNumber: number; realName: string }[];
  /** Normalized real credit union names, added to the real-name check. */
  realNames: Set<string>;
  /** By county index, dollars. */
  countyShares: Float64Array;
  countyByType: Record<'drafts' | 'savings' | 'certificates', Float64Array>;
  summary: CreditUnionSummary;
}

export function buildCreditUnions(inputs: CreditUnionInputs, config: DepositsConfig['creditUnions']): CreditUnionAssets {
  const { ncua, geo, potential } = inputs;
  const counties = geo.geoIndex.counties;
  const byFips = new Map(counties.map((county) => [county.fips, county]));
  const stateIdx = new Map(geo.states.states.map((state) => [state.abbr, state.idx]));
  const byStateName = new Map<string, number>();
  for (const county of counties) byStateName.set(`${county.state}|${normalizeCountyName(county.name)}`, county.idx);

  const methods: Record<string, number> = {};
  const unresolved: string[] = [];
  /** County index of an address, or null. */
  const locate = (zip: string, state: string, countyName: string): { county: number; method: CountyMethod } | null => {
    const candidates = (inputs.zipCounties.get(zip) ?? []).flatMap((entry) => {
      const county = byFips.get(entry.fips);
      return county ? [{ ...entry, county }] : [];
    });
    const wanted = normalizeCountyName(countyName);
    if (candidates.length > 0) {
      const named = wanted === '' ? undefined : candidates.find((entry) => normalizeCountyName(entry.county.name) === wanted);
      if (named && candidates.length > 1) return { county: named.county.idx, method: 'zip+name' };
      const best = [...candidates].sort((a, b) => b.business - a.business || b.total - a.total || (a.fips < b.fips ? -1 : 1))[0];
      if (best) return { county: best.county.idx, method: 'zip' };
    }
    const viaName = byStateName.get(`${stateIdx.get(state) ?? -1}|${wanted}`);
    return viaName === undefined || wanted === '' ? null : { county: viaName, method: 'name' };
  };

  const kept = ncua.creditUnions.filter((cu) => config.insuredTypes.includes(cu.type));
  const keptNumbers = new Set(kept.map((cu) => cu.cuNumber));
  const officesOf = new Map<number, { county: number; main: boolean }[]>();
  let abroad = 0;
  let rows = 0;
  for (const office of ncua.offices) {
    if (!keptNumbers.has(office.cuNumber)) continue;
    rows += 1;
    if (!office.domestic) {
      abroad += 1;
      continue;
    }
    const hit = locate(office.zip, office.state, office.countyName);
    if (!hit) {
      unresolved.push(`charter ${office.cuNumber}: ZIP "${office.zip}", ${office.countyName || '?'}, ${office.state || '?'}`);
      continue;
    }
    methods[hit.method] = (methods[hit.method] ?? 0) + 1;
    const list = officesOf.get(office.cuNumber);
    if (list) list.push({ county: hit.county, main: office.main });
    else officesOf.set(office.cuNumber, [{ county: hit.county, main: office.main }]);
  }

  const realNames = new Set<string>();
  for (const cu of ncua.creditUnions) {
    for (const form of [cu.name, `${cu.name} CREDIT UNION`, `${cu.name} FEDERAL CREDIT UNION`]) realNames.add(normalizeName(form));
  }
  for (const name of ncua.tradeNames) realNames.add(normalizeName(name));
  realNames.delete('');
  const used = new Set<string>();
  const taken = (name: string) => {
    const key = normalizeName(name);
    return used.has(key) || inputs.takenNames.has(key) || inputs.realNames.has(key) || realNames.has(key);
  };

  const countyShares = new Float64Array(counties.length);
  const countyByType = { drafts: new Float64Array(counties.length), savings: new Float64Array(counties.length), certificates: new Float64Array(counties.length) };
  let placedByMailingAddress = 0;
  let loanTypesScaled = 0;
  let newFilers = 0;
  const A = NCUA_ACCOUNTS;
  const creditUnions = kept.map((cu, id): CreditUnion => {
    const a = (code: string) => {
      const value = cu.accounts[code];
      if (value === undefined) throw new Error(`NCUA call report: credit union ${cu.cuNumber} has no financial row`);
      return value;
    };
    let offices = officesOf.get(cu.cuNumber) ?? [];
    if (offices.length === 0) {
      const hit = locate(cu.zip, cu.state, '') ?? (cu.fips && byFips.has(cu.fips) ? { county: byFips.get(cu.fips)?.idx ?? -1 } : null);
      if (!hit) throw new Error(`Credit union charter ${cu.cuNumber}: no office or mailing address resolves to a county`);
      offices = [{ county: hit.county, main: true }];
      placedByMailingAddress += 1;
    }
    const hqCounty = (offices.find((office) => office.main) ?? offices[0])?.county ?? -1;
    const branches = new Map<number, number>();
    for (const office of offices) branches.set(office.county, (branches.get(office.county) ?? 0) + 1);
    const footprint = [...branches].sort((x, y) => x[0] - y[0]);

    const shares = a(A.shares);
    const weigh = (usePotential: boolean) =>
      footprint.map(([county, n]) => n * (usePotential ? (potential[county] ?? 0) : 1) * (county === hqCounty ? config.mainOfficeWeight : 1));
    let weights = weigh(true);
    if (!(weights.reduce((sum, w) => sum + w, 0) > 0)) weights = weigh(false);
    const weightTotal = weights.reduce((sum, w) => sum + w, 0);

    const drafts = Math.min(shares, a(A.shareDrafts));
    const certificates = Math.min(shares - drafts, a(A.shareCertificates) + a(A.iraKeogh));
    const byType = { drafts, savings: shares - drafts - certificates, certificates };
    const allocation = footprint.map(([county, n], k) => {
      const part = (weights[k] ?? 0) / weightTotal;
      countyShares[county] = (countyShares[county] ?? 0) + shares * part;
      for (const key of ['drafts', 'savings', 'certificates'] as const) countyByType[key][county] = (countyByType[key][county] ?? 0) + byType[key] * part;
      return { county, branches: n, shares: shares * part };
    });

    const total = a(A.loans);
    let auto = a(A.usedVehicleLoans) + a(A.newVehicleLoans);
    let mortgage = a(A.firstMortgages) + a(A.juniorLiens) + a(A.otherRealEstate);
    let card = a(A.creditCardLoans);
    let memberBusiness = a(A.memberBusinessLoans);
    const named = auto + mortgage + card + memberBusiness;
    if (named > total) {
      const factor = named > 0 ? total / named : 0;
      [auto, mortgage, card, memberBusiness] = [auto * factor, mortgage * factor, card * factor, memberBusiness * factor];
      loanTypesScaled += 1;
    }
    const prior = ncua.prior.get(cu.cuNumber);
    if (!prior) newFilers += 1;
    const name = generateName('creditUnion', id, inputs.nameBank, taken);
    used.add(normalizeName(name));
    return {
      id,
      name,
      charter: cu.type === 1 ? 'federal' : 'state',
      hqCounty,
      counties: allocation,
      assets: a(A.assets),
      shares,
      sharesByType: byType,
      loans: { total, auto, mortgage, card, otherConsumer: Math.max(0, total - auto - mortgage - card - memberBusiness), memberBusiness },
      members: Math.round(a(A.members)),
      potentialMembers: Math.round(a(A.potentialMembers)),
      membershipCode: cu.membershipCode,
      sharesGrowth1y: prior && prior.shares > 0 ? shares / prior.shares - 1 : null,
      membersGrowth1y: prior && prior.members > 0 ? a(A.members) / prior.members - 1 : null,
    };
  });

  const dropped = ncua.creditUnions.filter((cu) => !keptNumbers.has(cu.cuNumber));
  return {
    creditUnions,
    crosswalk: kept.map((cu, cuId) => ({ cuId, cuNumber: cu.cuNumber, realName: cu.name })),
    realNames,
    countyShares,
    countyByType,
    summary: {
      filers: ncua.creditUnions.length,
      kept: kept.length,
      uninsured: { count: dropped.length, shares: dropped.reduce((sum, cu) => sum + (cu.accounts[A.shares] ?? 0), 0) },
      shares: creditUnions.reduce((sum, cu) => sum + cu.shares, 0),
      loans: creditUnions.reduce((sum, cu) => sum + cu.loans.total, 0),
      members: creditUnions.reduce((sum, cu) => sum + cu.members, 0),
      offices: { rows, abroad, byMethod: Object.fromEntries(Object.entries(methods).sort()), unresolved },
      placedByMailingAddress,
      loanTypesScaled,
      newFilers,
      countiesWithOffice: new Set(creditUnions.flatMap((cu) => cu.counties.map((entry) => entry.county))).size,
    },
  };
}
