import { savedArrearsProblem } from '../bank/arrears';
import { commitmentsProblem } from '../bank/commitments';
import { LATE } from '../kernels/loan-grid';
import { loanRecordsProblem } from './loan-records';
import type { ShockModel } from '../shocks/disasters';
import { shocksProblem } from '../shocks/shocks-validation';
import { businessProblem } from '../businesses/validation';
import { keptProblem } from '../game/kept';
import { coverOffered } from '../businesses/insurer';
import { nearOf } from '../businesses/insurer-storms';
import { monthIndex } from '../core/ids';
import { createCalendar, MONTHS_PER_YEAR } from '../core/time';
import { stormProblem } from '../businesses/insurer-validation';
import { outsideMarket } from '../businesses/insurer-policies';
import { elsewhere } from '../businesses/title-company';
import { commonProblem } from '../corporate/common-validation';
import { valuationProblem } from '../corporate/valuation-validation';
import {financeProblem} from '../corporate/instrument-validation';
import { ratingProblem } from '../corporate/rating-validation';
import { distributionProblem } from '../corporate/distribution-validation';
import { governanceProblem } from '../governance/validation';
/**
 * Save files (01_architecture.md §5, §7): a small readable header, then the game state
 * compressed with fflate.
 *
 *   bytes 0-3   "DNSV"
 *   byte  4     container version
 *   bytes 5-8   header length (little-endian)
 *   header      JSON (`saveHeaderSchema`)
 *   body        zlib of: JSON length (4 bytes), state JSON, padding to 8 bytes, array data
 *
 * The bytes of each array are regrouped before compression (see `regroupBytes`), which makes a
 * save with every bank in it about a tenth smaller. The state hash is taken over the body before
 * regrouping.
 *
 * Until the beta no save is migrated (CLAUDE.md §8.6): a save of an older version, or of a
 * catalog that differs in any product, account or series, is refused.
 */
import { insuranceStateProblem } from '../game/assessments';
import { thresholdsStateProblem } from '../game/thresholds';
import { staffStateProblem } from '../game/staffing';
import { operationsStateProblem } from '../game/operations';
import { premisesStateProblem } from '../game/premises';
import { customersStateProblem } from '../game/customers';
import { satisfactionStateProblem } from '../game/satisfaction';
import { marketingStateProblem } from '../game/marketing';
import { technologyStateProblem } from '../game/technology';
import { incidentsStateProblem } from '../game/incidents';
import { OFFICE_KINDS, savesConfig, TENURES } from '@denovo/config';
import { SAVE_VERSION, SAVE_FORMAT, saveHeaderSchema, type SaveHeader, type SaveIdentity } from '@denovo/data-schema';
import { zlibSync } from 'fflate';
import { checkBank, createPlayerBank } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { fingerprint } from '../core/hash';
import type { GameState } from '../game/state';
import type { IndustryModel } from '../industry/model';
import { createIndustryBusinesses, type BusinessParts, type IndustryBusinesses } from '../industry/businesses';
import { costsBuilt } from '../industry/costs';
import { industryFailures, industryStateProblem } from '../industry/state';
import { cblrBars } from '../bank/capital';
import { settingsProblem } from '../game/decisions';
import { programsProblem } from '../game/programs';
import { runsStateProblem } from '../game/runs';
import { creditStateProblem } from '../credit/conditions';
import type { MarketModel } from '../markets/model';
import { marketFailures, marketStateProblem } from '../markets/state';
import type { RegionalModel } from '../regional/model';
import { regionalStateProblem } from '../regional/state';
import { supervisionStateProblem } from '../game/supervision';
import { complianceStateProblem } from '../game/compliance';
import { enforcementStateProblem } from '../game/enforcement';
import { craStateProblem } from '../game/cra';
import { planProblem } from '../game/plan';
import { organizationProblem } from '../corporate/validation';
import { applicationsStateProblem } from '../game/applications';
import { inflateWithin, release } from './deflate';
import { type ArraySection,type Destination, CodecError, decodeTree, encodeTree, regroupBytes } from './codec';

/** Version of the state layout. Raise it with every change to `GameState`: a save of an older version is refused. */
export { SAVE_VERSION };
const CONTAINER_VERSION = 2;
const MAGIC = [0x44, 0x4e, 0x53, 0x56]; // "DNSV"
const PREFIX = MAGIC.length + 1 + 4;
const ALIGN = 8;

export type SaveErrorCode = 'notASave' | 'newerVersion' | 'olderVersion' | 'corrupt' | 'incompatible' | 'tooLarge';

export class SaveError extends Error {
  constructor(
    readonly code: SaveErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'SaveError';
  }
}

const text = new TextEncoder();
const fromText = new TextDecoder('utf-8', { fatal: true });

function catalogSignature(catalog: Catalog): SaveHeader['catalog'] {
  return {
    loans: catalog.loans.map((p) => p.id),
    deposits: catalog.deposits.map((p) => p.id),
    securities: catalog.securities.map((c) => c.id),
    accounts: catalog.chart.leaves.map((a) => a.code),
    macro: [...catalog.macro.layout.names],
  };
}

/** A body laid out from its two parts; `binary` as the arrays lie, or regrouped for the file. */
function layOut(json: string, binary: Uint8Array): Uint8Array {
  const jsonBytes = text.encode(json);
  const binaryStart = Math.ceil((4 + jsonBytes.length) / ALIGN) * ALIGN;
  const body = new Uint8Array(binaryStart + binary.length);
  new DataView(body.buffer).setUint32(0, jsonBytes.length, true);
  body.set(jsonBytes, 4);
  body.set(binary, binaryStart);
  return body;
}

/** The uncompressed body of a save: what the state hash covers. */
function bodyOf(tree: unknown): Uint8Array {
  const { json, binary } = encodeTree(tree);
  return layOut(json, binary);
}

/** Sixteen hex digits that differ whenever two game states differ in any value. */
export function stateHash(state: GameState): string {
  return fingerprint(bodyOf(state));
}

/**
 * Assembles a save file from a header and a state tree. `encodeSave` is the normal way in; this
 * exists for tests, which pack a state or a header that no game would write.
 */
export function packSave(header: Omit<SaveHeader, 'stateHash'>, tree: unknown): Uint8Array {
  const { headerBytes, body } = prepare(header, tree);
  return assemble(headerBytes, zlibSync(body, { level: compressionLevel(tree) }));
}

// Use deeper dictionary search for small standalone books. Preserve the
// throughput setting for the much larger full-industry saves.
function compressionLevel(tree:unknown): CompressionLevel {
  return (tree as Partial<GameState> | null)?.industry === null ? 6 : 3;
}

function prepare(header: Omit<SaveHeader, 'stateHash'>, tree: unknown) {
  const layout:ArraySection[]=[];
  const { json, binary } = encodeTree(tree,layout);
  const body = layOut(json, binary);
  const headerBytes = text.encode(JSON.stringify({ ...header, stateHash: fingerprint(body) } satisfies SaveHeader));
  // Reuse the hashed layout as the compression buffer, retaining the original binary as source.
  regroupBytes(binary, layout, false, body.subarray(body.length - binary.length));
  release(binary);
  return { headerBytes, body };
}

function assemble(headerBytes: Uint8Array, compressed: Uint8Array) {
  const out = new Uint8Array(PREFIX + headerBytes.length + compressed.length);
  out.set(MAGIC, 0);
  out[MAGIC.length] = CONTAINER_VERSION;
  new DataView(out.buffer).setUint32(MAGIC.length + 1, headerBytes.length, true);
  out.set(headerBytes, PREFIX);
  out.set(compressed, PREFIX + headerBytes.length);
  return out;
}

/** `savedAt` is the host's timestamp for the save list; the engine has no clock of its own. */
export function encodeSave(catalog: Catalog, state: GameState, savedAt: string | null, identity: SaveIdentity, projection = false): Uint8Array {
  return packSave(headerOf(catalog, state, savedAt, identity, projection), state);
}

/** How hard a body is compressed: fflate's levels. */
export type CompressionLevel = 3 | 6;

/**
 * Freezes all the bytes at once, so that another decision or month may start while the host
 * compresses them. The host answers with the zlib form of the body, however it makes it: a file
 * opens the same whichever way it was compressed. One larger than a load takes is refused here.
 */
export function encodeCheckpoint(catalog: Catalog, state: GameState, savedAt: string, identity: SaveIdentity, compress: (body: Uint8Array, level: CompressionLevel) => Promise<Uint8Array>): Promise<Uint8Array> {
  const { headerBytes, body } = prepare(headerOf(catalog, state, savedAt, identity), state);
  if (body.length > savesConfig.limits.decodedBytes) throw new SaveError('tooLarge', TOO_LARGE);
  return compress(body, compressionLevel(state)).then((compressed) => {
    const file = assemble(headerBytes, compressed);
    release(body);
    release(compressed);
    if (file.length > savesConfig.limits.fileBytes) throw new SaveError('tooLarge', TOO_LARGE);
    return file;
  });
}

function headerOf(catalog: Catalog, state: GameState, savedAt: string | null, identity: SaveIdentity, projection = false) {
  return {
    format: SAVE_FORMAT, identity, ...(projection ? { projection: true as const } : {}),
    saveVersion: SAVE_VERSION,
    bankName: state.setup.bankName,
    seed: state.meta.seed,
    monthIndex: state.meta.monthIndex,
    status: state.status,
    savedAt,
    catalog: catalogSignature(catalog),
  } satisfies Omit<SaveHeader, 'stateHash'>;
}

const TOO_LARGE = 'the save is larger than the game can open';

function split(bytes: Uint8Array): { header: SaveHeader; compressed: Uint8Array } {
  if (bytes.length < PREFIX || MAGIC.some((b, i) => bytes[i] !== b)) throw new SaveError('notASave', 'this is not a De Novo save file');
  const container = bytes[MAGIC.length] as number;
  if (container > CONTAINER_VERSION) throw new SaveError('newerVersion', 'this save was written by a newer version of the game');
  if (container < CONTAINER_VERSION) throw new SaveError('olderVersion', OLDER);
  const headerLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(MAGIC.length + 1, true);
  if (PREFIX + headerLength > bytes.length) throw new SaveError('corrupt', 'the save file is cut short');
  if (headerLength > savesConfig.limits.headerBytes) throw new SaveError('corrupt', 'the save header cannot be read');
  let raw: unknown;
  try {
    raw = JSON.parse(fromText.decode(bytes.subarray(PREFIX, PREFIX + headerLength)));
  } catch {
    throw new SaveError('corrupt', 'the save header cannot be read');
  }
  const parsed = saveHeaderSchema.safeParse(raw);
  if (!parsed.success) throw new SaveError('corrupt', 'the save header is not valid');
  return { header: parsed.data, compressed: bytes.subarray(PREFIX + headerLength) };
}

/** Reads the header alone, for listing saves. */
export function readSaveHeader(bytes: Uint8Array): SaveHeader {
  return split(bytes).header;
}

const OLDER = 'this save was made by an earlier build of the game and cannot be opened';

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * The first place a saved book is laid out differently from one built on today's catalog, or
 * null when they match: every array of figures must have the same type and length, and every
 * list that describes a layout (ladder lengths) the same values.
 */
const RECORDS: readonly string[] = ['loans.material.loans', 'loans.workouts.properties', 'hedges.held', 'hedges.deferred'];
function layoutMismatch(saved: unknown, fresh: unknown, path: string): string | null {
  if (ArrayBuffer.isView(fresh)) {
    const length = (view: unknown) => (view as { length: number }).length;
    return ArrayBuffer.isView(saved) && saved.constructor === fresh.constructor && length(saved) === length(fresh) ? null : path;
  }
  if (Array.isArray(fresh)) {
    // The loans kept one by one, and the properties, are lists of records, as long as the bank has made them: no layout to compare.
    if (RECORDS.includes(path)) return Array.isArray(saved) ? null : path;
    if (!Array.isArray(saved) || saved.length !== fresh.length) return path;
    return fresh.every((value, i) => typeof value !== 'number' || value === saved[i]) ? null : path;
  }
  if (fresh !== null && typeof fresh === 'object') {
    if (saved === null || typeof saved !== 'object') return path;
    for (const key of Object.keys(fresh)) {
      const found = layoutMismatch((saved as Record<string, unknown>)[key], (fresh as Record<string, unknown>)[key], `${path}.${key}`);
      if (found) return found;
    }
  }
  return null;
}

/** The banks' businesses as filed are the model's: reckoned once for all the saves read on it. */
const businesses = new WeakMap<IndustryModel, { markets: MarketModel | null; made: IndustryBusinesses }>();
function businessesOf(model: IndustryModel, parts: BusinessParts): IndustryBusinesses {
  const known = businesses.get(model);
  if (known && known.markets === parts.markets) return known.made;
  const made = createIndustryBusinesses(model, parts);
  businesses.set(model, { markets: parts.markets, made });
  return made;
}

/**
 * What a save's product ids cannot show: a product whose term, a security whose longest maturity,
 * or a tier or vintage count that has changed since the save was written, and a state whose own
 * parts disagree. Returns what is wrong, or null.
 */
function stateProblem(catalog: Catalog, header: SaveHeader, state: GameState, regional: RegionalModel | null, industry: IndustryModel | null, markets: MarketModel | null, shocks: ShockModel | null): { code: SaveErrorCode; message: string } | null {
  const fresh = createPlayerBank(catalog, state.bank.name);
  const moved = layoutMismatch(state.bank.loans, fresh.loans, 'loans') ?? layoutMismatch(state.bank.deposits, fresh.deposits, 'deposits') ?? layoutMismatch(state.bank.securities, fresh.securities, 'securities') ?? layoutMismatch(state.bank.fees, fresh.fees, 'fees') ?? layoutMismatch(state.bank.borrowings, fresh.borrowings, 'borrowings') ?? layoutMismatch(state.bank.rateRisk, fresh.rateRisk, 'rateRisk') ?? layoutMismatch(state.bank.hedges, fresh.hedges, 'hedges');
  if (moved) return { code: 'incompatible', message: `this save was made with products of a different shape (${moved})` };
  const { macro } = state;
  if (macro) {
    const { layout } = catalog.macro;
    const whole = macro.values.length === layout.count && macro.history.length % layout.count === 0 && macro.historyRows * layout.count <= macro.history.length && macro.curveResidual.length === layout.tenors.length && macro.observedFrom.length === layout.count && macro.outlook.path.length === macro.outlook.pathMonths * layout.count && macro.outlook.errors.length === catalog.macro.outlook.series.length;
    if (!whole) return { code: 'incompatible', message: 'this save was made with a different set of economic series' };
  }
  if (state.regional) {
    if (!macro) return { code: 'corrupt', message: 'the save has a regional economy and no national one' };
    if (!regional) return { code: 'incompatible', message: 'this save has a regional economy, and the game was started here without regional data' };
    const wrong = regionalStateProblem(regional, state.regional);
    if (wrong) return { code: 'incompatible', message: wrong };
  }
  if (!state.credit || !Array.isArray(state.credit.factor) || !Array.isArray(state.credit.local)) return { code: 'corrupt', message: 'the save does not hold the credit factors' };
  if (!state.programs || typeof state.programs !== 'object') return { code: 'corrupt', message: 'the save does not hold the bank’s approvals and partners' };
  const programsWrong = programsProblem(catalog, state.programs);
  if (programsWrong) return { code: 'incompatible', message: `this save was made with different programs: ${programsWrong}` };
  const creditWrong = creditStateProblem(catalog.credit, state.credit, state.regional && regional ? regional.areaCount : null);
  if (creditWrong) return { code: 'incompatible', message: `this save was made with a different credit model: ${creditWrong}` };
  const runsWrong = runsStateProblem(state.runs);
  if (runsWrong) return { code: 'corrupt', message: runsWrong };
  const supervisionWrong = supervisionStateProblem(state.supervision);
  if (supervisionWrong) return { code: 'corrupt', message: supervisionWrong };
  const complianceWrong = complianceStateProblem(catalog, state.compliance);
  if (complianceWrong) return { code: 'incompatible', message: complianceWrong };
  const enforcementWrong = enforcementStateProblem(state.enforcement);
  if (enforcementWrong) return { code: 'corrupt', message: enforcementWrong };
  const craWrong = craStateProblem(state.cra);
  if (craWrong) return { code: 'incompatible', message: craWrong };
  const planWrong = planProblem(catalog, state.plan);
  if (planWrong) return { code: 'incompatible', message: planWrong };
  const applicationsWrong = applicationsStateProblem(state.applications);
  if (applicationsWrong) return { code: 'corrupt', message: applicationsWrong };
  const issue = keptProblem(state) ?? businessProblem(catalog,state,!!header.projection) ?? commonProblem(catalog,state,!!header.projection) ?? valuationProblem(catalog,state,!!header.projection) ?? financeProblem(catalog,state,industry,!!header.projection) ?? ratingProblem(state,header.projection) ?? organizationProblem(catalog, state, header.projection) ?? governanceProblem(catalog, state, header.projection, false, markets) ?? distributionProblem(catalog,state,header.projection);
  if (issue) return { code: 'corrupt', message: issue };
  const insuranceWrong = insuranceStateProblem(state.insurance) ?? thresholdsStateProblem(state.thresholds);
  if (insuranceWrong) return { code: 'corrupt', message: insuranceWrong };
  const staffWrong = staffStateProblem(catalog, state.staff);
  if (staffWrong) return { code: 'incompatible', message: staffWrong };
  const operationsWrong = operationsStateProblem(state.operations);
  if (operationsWrong) return { code: 'incompatible', message: operationsWrong };
  const customersWrong = customersStateProblem(catalog, state.customers);
  if (customersWrong) return { code: 'incompatible', message: customersWrong };
  const satisfactionWrong = satisfactionStateProblem(state.satisfaction);
  if (satisfactionWrong) return { code: 'incompatible', message: satisfactionWrong };
  const marketingWrong = marketingStateProblem(state.marketing);
  if (marketingWrong) return { code: 'incompatible', message: marketingWrong };
  const technologyWrong = technologyStateProblem(catalog.config.technology, state.technology) ?? incidentsStateProblem(state.incidents);
  if (technologyWrong) return { code: 'incompatible', message: technologyWrong };
  const premisesWrong = premisesStateProblem(state.premises);
  if (premisesWrong) return { code: 'incompatible', message: premisesWrong };
  if (state.industry) {
    if (!industry) return { code: 'incompatible', message: 'this save has other banks in it, and the game was started here without their data' };
    const wrong = industryStateProblem(industry, state.industry);
    if (wrong) return { code: 'incompatible', message: wrong };
    // A game that has built the banks' costs has had their businesses since the same month.
    const { industryBusinesses, service, staffing, resolution, game } = catalog.config;
    const calendar = createCalendar(game.startDate);
    const january = calendar.nextOccurrence(monthIndex(0), 1);
    const played = state.meta.monthIndex - january;
    const business = businessesOf(industry, { config: industryBusinesses, service, markets, severanceMonths: staffing.hiring.severanceMonths }).problem(state.industry, {
      expected: industryBusinesses.on && costsBuilt(state.industry),
      months: state.meta.monthIndex,
      januaries: played > 0 ? Math.floor((played - 1) / MONTHS_PER_YEAR) + 1 : 0,
      sinceJanuary: played > 0 ? ((played - 1) % MONTHS_PER_YEAR) + 1 : 0,
      failuresKept: resolution.historyKept,
    });
    if (business) return { code: 'corrupt', message: business };
    const untied = industryFailures(industry, state.industry, 1);
    if (untied.length > 0) return { code: 'corrupt', message: `the save does not tie out: ${untied[0]}` };
  }
  if (state.markets) {
    if (!state.industry || !industry) return { code: 'corrupt', message: 'the save has county markets and no banks to hold them' };
    if (!markets) return { code: 'incompatible', message: 'this save has county markets in it, and the game was started here without their data' };
    const wrong = marketStateProblem(markets, industry, state.markets);
    if (wrong) return { code: 'incompatible', message: wrong };
    const untied = marketFailures(markets, industry, state.markets, state.industry, 1, state.franchise);
    if (untied.length > 0) return { code: 'corrupt', message: `the save does not tie out: ${untied[0]}` };
  }
  if (!header.projection && outsideMarket(markets?.assets, state)) return { code: 'corrupt', message: 'the insurer of the save covers another market' };
  if (!header.projection && elsewhere(markets, catalog, state)) return { code: 'corrupt', message: 'the title company of the save works in other states than its bank' };
  if (state.entityBooks?.insurers?.some((d) => d.pending?.cover && !coverOffered(catalog, regional, nearOf(markets), state, d, d.pending.cover))) return { code: 'corrupt', message: 'the insurer of the save has signed a cover nobody offers' };
  if (stormProblem({ config: catalog.config, regional, markets, calendar: createCalendar(catalog.config.game.startDate) }, state)) return { code: 'corrupt', message: 'the insurer of the save faces other storms than its counties have' };
  const shocksWrong = shocksProblem(shocks, catalog.config.shocks, createCalendar(catalog.config.game.startDate), state, !!header.projection);
  if (shocksWrong) return { code: 'corrupt', message: shocksWrong };
  const loansWrong = loanRecordsProblem(catalog, state, industry, markets, !!header.projection);
  if (loansWrong) return { code: 'corrupt', message: loansWrong };
  const missedWrong = savedArrearsProblem(state.bank.loans.grid, state.bank.loans.material, state.meta.monthIndex);
  const drawnWrong = commitmentsProblem(catalog.credit, state.bank.loans.grid, state.bank.loans.material, state.meta.monthIndex, LATE.liquidation);
  if (drawnWrong) return { code: 'corrupt', message: drawnWrong };
  if (missedWrong) return { code: 'corrupt', message: missedWrong };
  if (state.franchise) {
    if (!markets) return { code: 'incompatible', message: 'this save has the bank in the county markets, and the game was started here without their data' };
    const S = markets.segments.length;
    const M = markets.loanMarkets.length;
    const guest = state.franchise;
    const k = Array.isArray(guest.counties) ? guest.counties.length : -1;
    const whole = k > 0 && guest.counties.every((county, i) => Number.isInteger(county) && county >= 0 && county < markets.counties && (i === 0 || county > (guest.counties[i - 1] as number)));
    const sized = whole && [guest.branches, guest.loanOffices, guest.limited, guest.condition].every((list) => Array.isArray(list) && list.length === k) && [guest.deposits, guest.depositLost, guest.depositGained, guest.depositLostRate, guest.depositGainedRate].every((list) => Array.isArray(list) && list.length === k * S) && [guest.loans, guest.lending].every((list) => Array.isArray(list) && list.length === k * M) && Array.isArray(guest.perceivedRate) && guest.perceivedRate.length === S && typeof guest.survey === 'object' && guest.survey !== null && typeof guest.surveyRange === 'object' && guest.surveyRange !== null && [guest.depositMarket, guest.loanMarket, guest.surveyAhead].every(Array.isArray) && typeof guest.followLag === 'object' && guest.followLag !== null && typeof guest.followLag.kinds === 'object' && guest.followLag.kinds !== null && Array.isArray(guest.followLag.segments);
    if (!sized) return { code: 'incompatible', message: 'this save was made with a different set of markets' };
    const kinds: readonly string[] = OFFICE_KINDS;
    const planned = (office: { county?: unknown; kind?: unknown }) => Number.isInteger(office?.county) && (office.county as number) >= 0 && (office.county as number) < markets.counties && kinds.includes(office.kind as string);
    if (!Array.isArray(guest.opening) || !guest.opening.every((office) => planned(office) && [office.id, office.started, office.opens, office.approved, office.replaces].every(Number.isInteger) && (TENURES as readonly string[]).includes(office.tenure) && guest.counties.includes(office.county))) return { code: 'corrupt', message: 'the save does not say which offices the bank is opening' };
    if (!Array.isArray(state.settings.offices) || !state.settings.offices.every(planned)) return { code: 'corrupt', message: 'the save does not say which offices the bank means to open' };
  }
  const band = state.settings.fundingBand;
  const moves = state.settings.loanPricingMoves;
  const automated = state.automation;
  if (!band || !(band.low < band.high) || !moves || !Number.isInteger(moves.down) || !Number.isInteger(moves.up) || !automated || !Number.isFinite(automated.depositPremium) || !Number.isFinite(automated.loanPosture)) return { code: 'corrupt', message: 'the save does not say how the bank prices by policy' };
  // Every setting a bank opens with is there, and each list by product is as long as the catalog has it.
  const unset = settingsProblem(catalog, state.settings);
  if (unset !== null) return { code: 'corrupt', message: `the save does not hold a setting for every product (${unset})` };
  if (state.settings.cblrElected && cblrBars(catalog, state.bank).length) return { code: 'corrupt', message: 'the save elects the community bank leverage ratio for a bank that does not meet its tests' };
  const decided = state.decisions;
  if (decided && (!Array.isArray(decided.depositRates) || decided.depositRates.length !== catalog.deposits.length || !Array.isArray(decided.loanPricingLevel) || decided.loanPricingLevel.length !== catalog.loans.length)) return { code: 'corrupt', message: 'the save does not hold a decision for every product' };
  if (state.meta.monthIndex !== header.monthIndex || state.meta.seed !== header.seed ||
      state.setup.bankName !== header.bankName || state.bank.name !== header.bankName || state.status !== header.status) {
    return { code: 'corrupt', message: 'the save header does not describe the game inside it' };
  }
  // The calendar advances past the closing month, even for a terminal close.
  const { failure } = state;
  if (state.status !== 'failed' ? failure !== null :
      !failure || failure.month !== header.monthIndex - 1 || failure.month < 0 ||
      (failure.reason !== 'capital' && failure.reason !== 'liquidity')) {
    return { code: 'corrupt', message: 'the closure record disagrees with the bank status or calendar' };
  }
  // One period for opening and one for each month played.
  if (state.bank.ledger.periods.length !== state.meta.monthIndex + 1) return { code: 'corrupt', message: 'the ledger and the calendar of the save disagree' };
  return null;
}

/** Why a save of the game as it stands would not be opened, or null: the checks of `decodeSave`, without the file. */
export function gameProblem(catalog: Catalog, state: GameState, identity: SaveIdentity, regional: RegionalModel | null, industry: IndustryModel | null, markets: MarketModel | null, shocks: ShockModel | null): string | null {
  try {
    const header = { ...headerOf(catalog, state, null, identity), stateHash: '' };
    return stateProblem(catalog, header, state, regional, industry, markets, shocks)?.message ?? checkBank(catalog, state.bank)[0] ?? null;
  } catch {
    return 'the game is not complete';
  }
}

export function decodeSave(catalog: Catalog, bytes: Uint8Array, regional: RegionalModel | null, industry: IndustryModel | null, markets: MarketModel | null, identity: SaveIdentity, forecast = false, shocks: ShockModel | null = null): GameState {
  if (bytes.length > savesConfig.limits.fileBytes) throw new SaveError('tooLarge', TOO_LARGE);
  const { header, compressed } = split(bytes);
  if (header.saveVersion > SAVE_VERSION) throw new SaveError('newerVersion', 'this save was written by a newer version of the game');
  if (header.saveVersion < SAVE_VERSION) throw new SaveError('olderVersion', OLDER);
  // The catalog the save was written on must be today's, product for product and account for account.
  const now = catalogSignature(catalog);
  for (const [key, what] of [['loans', 'loans'], ['deposits', 'deposits'], ['securities', 'securities'], ['accounts', 'accounts'], ['macro', 'economic series']] as const) {
    if (!same(header.catalog[key] ?? [], now[key] ?? [])) throw new SaveError('incompatible', `this save was made with a different set of ${what}`);
  }
  const prior = header.identity;
  if (!forecast && prior && prior.economy !== identity.economy) {
    throw new SaveError('incompatible', regional
      ? 'this save was made with a different set of counties or starting economic data'
      : 'the starting economy does not match this build without regional data');
  }
  if (!prior || prior.rules !== identity.rules || prior.config !== identity.config || prior.markets !== identity.markets ||
      (!forecast && (header.projection || prior.dataVersion !== identity.dataVersion))) {
    throw new SaveError('incompatible', 'this file requires different rules or starting data');
  }
  let wire: Uint8Array | null;
  try {
    wire = inflateWithin(compressed, savesConfig.limits.decodedBytes);
  } catch {
    throw new SaveError('corrupt', 'the save file is damaged');
  }
  if (!wire) throw new SaveError('tooLarge', TOO_LARGE);
  let tree: Record<string, unknown>;
  try {
    if (wire.length < 4) throw new CodecError('the save is cut short');
    const jsonLength = new DataView(wire.buffer, wire.byteOffset, wire.byteLength).getUint32(0, true);
    const binaryStart = Math.ceil((4 + jsonLength) / ALIGN) * ALIGN;
    if (binaryStart > wire.length) throw new CodecError('the save is cut short');
    const json = fromText.decode(wire.subarray(4, 4 + jsonLength));
    const packed=wire.subarray(binaryStart);
    const binary=new Uint8Array(packed.length);
    // Decode into a private tree. Record destinations while checking the
    // markers so restoring their bytes needs no second tree traversal.
    const sections:Destination[]=[];
    tree=decodeTree(json,binary,sections) as Record<string,unknown>;
    regroupBytes(packed,sections,true,binary);
    for(let i=4+jsonLength;i<binaryStart;i++) if(wire[i]) throw new CodecError('invalid padding');
    wire.set(binary,binaryStart);
    for(const {bytes,offset} of sections)bytes.set(binary.subarray(offset,offset+bytes.length));
    if (fingerprint(wire) !== header.stateHash) throw new SaveError('corrupt', 'the save file is damaged');
    release(wire);
    release(binary);
  } catch (error) {
    if (error instanceof CodecError || error instanceof TypeError || error instanceof RangeError) throw new SaveError('corrupt', 'the save file is damaged');
    throw error;
  }
  const state = tree as unknown as GameState;
  // The books must be laid out as today's catalog lays them out, and tie exactly as they did when the save was written.
  let failures: string[];
  let problem: ReturnType<typeof stateProblem>;
  try {
    if (header.projection) {
      // Preserve absolute indexing for periodRecord and openPeriod. Unavailable periods
      // stay absent so an unexpected lookback throws instead of returning a false zero.
      const { periods } = state.bank.ledger;
      const restored = new Array<typeof periods[number]>(header.monthIndex + 1);
      for (const record of periods) restored[record.period + 1] = record;
      state.bank.ledger.periods = restored;
    }
    problem = stateProblem(catalog, header, state, regional, industry, markets, shocks);
    failures = problem ? [] : checkBank(catalog, state.bank,header.projection);
  } catch {
    throw new SaveError('corrupt', 'the save does not hold a complete game');
  }
  if (problem) throw new SaveError(problem.code, problem.message);
  if (failures.length > 0) throw new SaveError('corrupt', `the save does not tie out: ${failures[0]}`);
  return state;
}
