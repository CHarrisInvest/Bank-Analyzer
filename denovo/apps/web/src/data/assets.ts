/**
 * Loads the shipped data assets the new-game flow needs. Everything comes from the app's own
 * `data/` folder, written by the data pipeline; nothing is fetched from anywhere else.
 */
import { generateName, nameBankSchema, taxConfig, type NameBank } from '@denovo/config';
import {
  assetManifestSchema,
  bankSeedsMetaSchema,
  banksFileSchema,
  countyFeaturesMetaSchema,
  creditUnionsFileSchema,
  currentDataSchema,
  decodeColumns,
  depositModelsFileSchema,
  depositTamMetaSchema,
  loanFeeTamMetaSchema,
  loanFootprintMetaSchema,
  geoIndexSchema,
  geoMsasSchema,
  geoStatesSchema,
  macroInitialStateSchema,
  regionalMetaSchema,
  type ColumnArray,
  type ColumnTable,
  type MacroInitialState,
} from '@denovo/data-schema';
import type { EngineAssets, RegionalAssets } from '@denovo/sim';
import type { ZodType } from 'zod';
import { shapesOf, type CountyShapes } from './shapes';

export interface CountyOption {
  readonly idx: number;
  readonly name: string;
  /** Two-letter state. */
  readonly state: string;
  readonly stateName: string;
  /** The deposit market: banks, credit unions and unbanked potential, dollars. */
  readonly deposits: number;
  readonly bankDeposits: number;
  readonly creditUnionDeposits: number;
  readonly population: number;
  /** Per year, decimal. */
  readonly populationGrowth: number | null;
  readonly households: number;
  /** Banks with their main office in the county. */
  readonly banksBased: number;
}

/** A county as the Economy screens name it. Position in the list is the county's index everywhere. */
export interface Place {
  readonly name: string;
  /** Two-letter state or territory. */
  readonly state: string;
  readonly stateName: string;
  /** Title of its metro or micro area; null outside one. */
  readonly area: string | null;
}

export interface GameData {
  readonly dataVersion: string;
  /** Date of the data, `YYYY-MM-DD`. */
  readonly asOf: string;
  readonly counties: readonly CountyOption[];
  readonly states: readonly { readonly abbr: string; readonly name: string }[];
  readonly nameBank: NameBank;
  /** Where the national economy stands at the start. */
  readonly macro: MacroInitialState;
  /** Every county, by index. */
  readonly places: readonly Place[];
  /** How each county responds to the nation, and its hazards; null in a data set built before the regional stage. */
  readonly regional: RegionalAssets | null;
  /**
   * Every other bank as its filings showed it, and the county markets they compete in; null in
   * a data set built before them, where a new bank is given a share of its county by rule.
   */
  readonly industry: NonNullable<EngineAssets['industry']> | null;
  readonly markets: NonNullable<EngineAssets['markets']> | null;
  /** The shapes of the counties for the map, read the first time they are asked for. Fails with a `DataError` in a data set without them. */
  countyShapes(): Promise<CountyShapes>;
  /** True when another institution already uses the name. */
  isNameTaken(name: string): boolean;
}

/** A problem with the data assets, worded for the player. */
export class DataError extends Error {
  constructor(
    readonly path: string,
    readonly reason: 'missing' | 'invalid',
    detail: string,
  ) {
    super(detail);
    this.name = 'DataError';
  }
}

export type Fetcher = (path: string) => Promise<Response>;

/** Names are compared without case, punctuation or spacing: "First  Bank & Trust" is "first bank and trust". */
export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function fetchJson<T>(fetcher: Fetcher, path: string, schema: ZodType<T>): Promise<T> {
  let response: Response;
  try {
    response = await fetcher(path);
  } catch {
    throw new DataError(path, 'missing', `Could not read ${path}.`);
  }
  // A missing file on a static host is often answered with the site's HTML page.
  const type = response.headers.get('content-type') ?? '';
  if (!response.ok || type.includes('text/html')) throw new DataError(path, 'missing', `The data file ${path} is not on this site.`);
  let raw: unknown;
  try {
    raw = await response.json();
  } catch {
    throw new DataError(path, 'invalid', `The data file ${path} is not valid JSON.`);
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new DataError(path, 'invalid', `The data file ${path} does not have the expected layout.`);
  return parsed.data;
}

async function fetchBytes(fetcher: Fetcher, path: string): Promise<Uint8Array> {
  let response: Response;
  try {
    response = await fetcher(path);
  } catch {
    throw new DataError(path, 'missing', `Could not read ${path}.`);
  }
  if (!response.ok || (response.headers.get('content-type') ?? '').includes('text/html')) throw new DataError(path, 'missing', `The data file ${path} is not on this site.`);
  return new Uint8Array(await response.arrayBuffer());
}

/** Reads a column table and hands out its columns by name, checked to hold one value per county. */
function columnsOf(path: string, bytes: Uint8Array, count: number) {
  let table: ColumnTable;
  try {
    table = decodeColumns(bytes);
  } catch {
    throw new DataError(path, 'invalid', `The data file ${path} could not be read.`);
  }
  function get(name: string): ArrayLike<number>;
  function get(name: string, optional: true): ArrayLike<number> | null;
  function get(name: string, optional = false): ArrayLike<number> | null {
    const values = table.columns[name];
    if (values && values.length === count) return values;
    if (optional) return null;
    throw new DataError(path, 'invalid', `The data file ${path} has no ${name} column for every county.`);
  }
  return get;
}

export async function loadGameData(fetcher: Fetcher): Promise<GameData> {
  const current = await fetchJson(fetcher, 'current.json', currentDataSchema);
  const root = current.dataVersion;
  const manifest = await fetchJson(fetcher, current.manifest, assetManifestSchema);
  if (manifest.dataVersion !== root) throw new DataError(current.manifest, 'invalid', 'The data release does not match its manifest.');
  const listed = new Set(manifest.assets.map((asset) => asset.path));
  const at = (path: string) => {
    if (!listed.has(path)) throw new DataError(path, 'missing', `The data set ${root} does not list ${path}.`);
    return `${root}/${path}`;
  };
  const [geo, states, tamMeta, featuresMeta, banks, nameBank, macro] = await Promise.all([
    fetchJson(fetcher, at('geo/geo-index.json'), geoIndexSchema),
    fetchJson(fetcher, at('geo/states.json'), geoStatesSchema),
    fetchJson(fetcher, at('markets/deposit-tam.json'), depositTamMetaSchema),
    fetchJson(fetcher, at('markets/county-features.json'), countyFeaturesMetaSchema),
    fetchJson(fetcher, at('institutions/banks.json'), banksFileSchema),
    fetchJson(fetcher, at('names/name-bank.json'), nameBankSchema),
    fetchJson(fetcher, at('macro/initial-state.json'), macroInitialStateSchema),
  ]);
  // The regional economy is newer than the rest: a data set without it still founds a bank, without counties.
  const regionalMeta = listed.has('markets/regional.json') ? await fetchJson(fetcher, at('markets/regional.json'), regionalMetaSchema) : null;
  const metros = listed.has('geo/msas.json') ? await fetchJson(fetcher, at('geo/msas.json'), geoMsasSchema) : null;
  let regional: RegionalAssets | null = null;
  if (regionalMeta) {
    const regionalPath = at(`markets/${regionalMeta.file}`);
    let table: ColumnTable;
    try {
      table = decodeColumns(await fetchBytes(fetcher, regionalPath));
    } catch (error) {
      if (error instanceof DataError) throw error;
      throw new DataError(regionalPath, 'invalid', `The data file ${regionalPath} could not be read.`);
    }
    if (regionalMeta.count !== geo.counties.length || table.count !== regionalMeta.count) throw new DataError(regionalPath, 'invalid', `The data file ${regionalPath} does not hold one row for every county.`);
    regional = { meta: regionalMeta, table };
  }
  const tamPath = at(`markets/${tamMeta.file}`);
  const featuresPath = at(`markets/${featuresMeta.features.file}`);
  const [tamBytes, featureBytes] = await Promise.all([fetchBytes(fetcher, tamPath), fetchBytes(fetcher, featuresPath)]);

  // The other banks and the county markets are the newest and largest part: a data set without all of it founds a bank without them.
  let industry: GameData['industry'] = null;
  let markets: GameData['markets'] = null;
  const competitors = ['institutions/seeds.json', 'institutions/branches.bin', 'institutions/deposit-models.json', 'institutions/credit-unions.json', 'markets/loan-fee-tam.json', 'institutions/loan-footprint.json'];
  if (competitors.every((path) => listed.has(path))) {
    const table = async (path: string): Promise<ColumnTable> => {
      const bytes = await fetchBytes(fetcher, path);
      try {
        return decodeColumns(bytes);
      } catch {
        throw new DataError(path, 'invalid', `The data file ${path} could not be read.`);
      }
    };
    const [seedsMeta, depositModels, creditUnions, loanTamMeta, footprintMeta, branches] = await Promise.all([
      fetchJson(fetcher, at('institutions/seeds.json'), bankSeedsMetaSchema),
      fetchJson(fetcher, at('institutions/deposit-models.json'), depositModelsFileSchema),
      fetchJson(fetcher, at('institutions/credit-unions.json'), creditUnionsFileSchema),
      fetchJson(fetcher, at('markets/loan-fee-tam.json'), loanFeeTamMetaSchema),
      fetchJson(fetcher, at('institutions/loan-footprint.json'), loanFootprintMetaSchema),
      table(at('institutions/branches.bin')),
    ]);
    const [seeds, loanTam, loanFootprint] = await Promise.all([table(at(`institutions/${seedsMeta.file}`)), table(at(`markets/${loanTamMeta.file}`)), table(at(`institutions/${footprintMeta.file}`))]);
    if (seedsMeta.count !== banks.banks.length || seeds.count !== seedsMeta.count) throw new DataError(at('institutions/seeds.json'), 'invalid', 'The data set does not hold one starting record for every bank.');
    industry = { banks, seeds: { meta: seedsMeta, table: seeds } };
    markets = { geo, states, branches, depositModels, creditUnions, depositTam: { meta: tamMeta, table: decodeColumns(tamBytes) }, loanTam: { meta: loanTamMeta, table: loanTam }, loanFootprint: { meta: footprintMeta, table: loanFootprint } };
  }
  const count = geo.counties.length;
  const tam = columnsOf(tamPath, tamBytes, count);
  const features = columnsOf(featuresPath, featureBytes, count);
  const [deposits, bankDeposits, creditUnionDeposits] = [tam('tamDeposits'), tam('bankDeposits'), tam('creditUnionDeposits')];
  const population = features('population');
  const households = features('households');
  const growth = features('populationGrowth', true);
  // What the Community Reinvestment Act reads of the counties: each one's median household income against its metropolitan area's, or its state's.
  const medianIncome = features('medianHouseholdIncome', true);
  if (markets && medianIncome) markets = { ...markets, ...(metros ? { metros } : {}), incomes: { median: medianIncome as ColumnArray, households: households as ColumnArray } };
  // What staffing reads of the counties: what each one's businesses pay against the nation's.
  const payroll = features('businessPayroll', true);
  const employment = features('businessEmployment', true);
  if (markets && payroll && employment) markets = { ...markets, wages: { payroll: payroll as ColumnArray, employment: employment as ColumnArray } };
  // What premises read: what space costs in each county against the nation.
  const housing = features('priceParityHousing', true);
  if (markets && housing) markets = { ...markets, housing: housing as ColumnArray };

  const banksBased = new Uint32Array(count);
  const taken = new Set<string>();
  for (const bank of banks.banks) {
    taken.add(normalizeName(bank.name));
    if (bank.hqCounty < count) banksBased[bank.hqCounty] = (banksBased[bank.hqCounty] as number) + 1;
  }

  const counties: CountyOption[] = [];
  for (const county of geo.counties) {
    const state = states.states[county.state];
    // A home state needs an income tax entry; the five Pacific areas without one are not offered.
    if (!state || !(state.abbr in taxConfig.stateRates)) continue;
    const market = deposits[county.idx] as number;
    if (!(market > 0)) continue;
    const g = growth ? (growth[county.idx] as number) : Number.NaN;
    counties.push({
      idx: county.idx,
      name: county.name,
      state: state.abbr,
      stateName: state.name,
      deposits: market,
      bankDeposits: bankDeposits[county.idx] as number,
      creditUnionDeposits: creditUnionDeposits[county.idx] as number,
      population: population[county.idx] as number,
      populationGrowth: Number.isFinite(g) ? g : null,
      households: households[county.idx] as number,
      banksBased: banksBased[county.idx] as number,
    });
  }
  if (counties.length === 0) throw new DataError(at('geo/geo-index.json'), 'invalid', 'The data set has no county a bank could open in.');
  // The map's shapes are large and only the map needs them: they are read when it is first opened.
  let shapes: Promise<CountyShapes> | null = null;
  const readShapes = async (): Promise<CountyShapes> => {
    const file = geo.lods[0]?.file;
    const path = `${root}/geo/${file ?? 'counties.topo.json'}`;
    if (!file || !listed.has(`geo/${file}`)) throw new DataError(path, 'missing', 'The data set has no county shapes.');
    const bytes = await fetchBytes(fetcher, path);
    try {
      return shapesOf(JSON.parse(new TextDecoder().decode(bytes)), geo.canvas);
    } catch {
      throw new DataError(path, 'invalid', `The data file ${path} could not be read.`);
    }
  };
  const offered = new Set(counties.map((c) => c.state));

  return {
    dataVersion: root,
    asOf: macro.asOf,
    counties,
    states: states.states.filter((s) => offered.has(s.abbr)).map((s) => ({ abbr: s.abbr, name: s.name })),
    nameBank,
    macro,
    places: geo.counties.map((county) => {
      const state = states.states[county.state];
      return { name: county.name, state: state?.abbr ?? '', stateName: state?.name ?? '', area: county.cbsa === null ? null : (metros?.cbsas[county.cbsa]?.title ?? null) };
    }),
    regional,
    industry,
    markets,
    countyShapes: () => {
      shapes ??= readShapes().catch((error: unknown) => {
        // A failed read is tried again the next time the map is opened.
        shapes = null;
        throw error;
      });
      return shapes;
    },
    isNameTaken: (name) => taken.has(normalizeName(name)),
  };
}

/** A few free names from the name generator, for the player to pick from or ignore. */
export function suggestNames(data: Pick<GameData, 'nameBank' | 'isNameTaken'>, seed: number, count: number): string[] {
  const names: string[] = [];
  for (let i = 0; names.length < count && i < count * 4; i++) {
    const name = generateName('bank', seed + i * 7919, data.nameBank, (candidate) => data.isNameTaken(candidate) || names.includes(candidate));
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

/** Why a bank name cannot be used, or null if it can. */
export function nameProblem(data: Pick<GameData, 'isNameTaken'>, name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) return 'Enter a name for the bank.';
  if (trimmed.length < 3) return 'Use at least three characters.';
  if (trimmed.length > 60) return 'Use 60 characters or fewer.';
  if (!/^[A-Za-z0-9][A-Za-z0-9 .,&'-]*$/.test(trimmed)) return 'Use letters, numbers, spaces and . , & \' - only.';
  if (data.isNameTaken(trimmed)) return 'Another institution already uses this name. Choose a different one.';
  return null;
}
