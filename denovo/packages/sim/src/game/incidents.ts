/**
 * Operational losses and incidents (13_costs_staffing_operations.md §9; appendix B §13;
 * OWNER_DECISIONS.md 7.P7). Every month the bank loses a little to what it runs on (checks kited
 * and forged, deposits returned, first-party and identity fraud on its loans, errors in booking and
 * servicing): a base rate on its deposit accounts and on each kind of loan, expected in a forecast
 * and drawn around it in the game. It rises as the staff who keep the books stand short of what
 * their work calls for, as the bank grows fast, and as its audit and loan review are done less well
 * than a vendor does them.
 *
 * Beside it, in the game alone, the tail: a cyber incident, an outage of the core or digital
 * banking, an employee's or borrower's fraud, a wire fraud, a lawsuit, a reputation event, a
 * producer team leaving. Each is drawn every month at its odds, from appendix B's base scaled by
 * size and by what it turns on (security, the compliance programs, staffing, controls, growth,
 * vendors and partners, the platforms' tiers and age, complaints, teasers and fees). Each costs a
 * drawn amount, strikes customers' satisfaction at once, and raises the odds of a finding on its
 * program at the next exam. Examiners also read a function held short of its work for long, and
 * the back office's quality. The rumour that starts a run is Phase 11's (appendix B §13).
 */
import { BACK_OFFICE_FUNCTIONS, COMPLIANCE_PROGRAMS, INCIDENT_KINDS, SATISFACTION_DRIVERS, STAFF_FUNCTIONS, STAFF_POSTURES, STAFFED_FUNCTIONS, type BackOfficeFunction, type IncidentKind, type IncidentsConfig } from '@denovo/config';
import { credit, debit, post } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { loanBalances } from '../bank/loan-book';
import { totalAssets } from '../bank/measures';
import { exp, log, pow } from '../core/dmath';
import { cents, roundHalfAway } from '../core/money';
import type { Rng } from '../core/rng';
import { MONTHS_PER_YEAR } from '../core/time';
import { priceLevel, supervisedPrograms } from './compliance';
import type { PlayerDecisions } from './decisions';
import { backOfficeQualities } from './operations';
import { complaintsAt, shockSatisfactionBy } from './satisfaction';
import { depositAccountCount, familiesLentIn } from './staffing';
import { technologyEffects, type TechnologyEffects } from './technology';
import type { Alert, GameState } from './state';

const K = INCIDENT_KINDS.length;
const F = STAFFED_FUNCTIONS.length;
const CENTS = 100;
const KIND = Object.fromEntries(INCIDENT_KINDS.map((id, k) => [id, k])) as Record<IncidentKind, number>;
const LENDING = STAFF_FUNCTIONS.indexOf('lending');
const FEES = SATISFACTION_DRIVERS.indexOf('fees');

/** An incident met: its month, its kind (`INCIDENT_KINDS`), what it cost (cents) and, for lenders leaving, the kind of loan (in the order of `catalog.families`) and how many left. */
export interface Incident {
  readonly month: number;
  readonly kind: number;
  readonly loss: number;
  readonly family: number;
  readonly lenders: number;
}

export interface IncidentsState {
  /** This month: the base losses and what incidents cost, cents. */
  base: number;
  tail: number;
  /** The last twelve months' losses, base and incidents together, cents; `at` is the slot the next month end takes, `months` how many are kept. */
  year: Float64Array;
  /** Function (`STAFFED_FUNCTIONS`) × month: the share of each short of what its work called for at the last twelve month ends. */
  shortfall: Float64Array;
  at: number;
  months: number;
  /** By program (`COMPLIANCE_PROGRAMS`): incidents on it since the last exam. */
  hits: Float64Array;
  /** By kind (`INCIDENT_KINDS`): incidents since the bank opened. */
  counts: Float64Array;
  /** The incidents met, oldest first. */
  history: Incident[];
}

export function createIncidentsState(): IncidentsState {
  return { base: 0, tail: 0, year: new Float64Array(MONTHS_PER_YEAR), shortfall: new Float64Array(F * MONTHS_PER_YEAR), at: 0, months: 0, hits: new Float64Array(COMPLIANCE_PROGRAMS.length), counts: new Float64Array(K), history: [] };
}

export function incidentsStateProblem(state: IncidentsState | undefined): string | null {
  if (!state || typeof state !== 'object') return 'this save keeps no record of the bank’s operational losses';
  const sized = (list: unknown, length: number) => list instanceof Float64Array && list.length === length && list.every((value) => Number.isFinite(value) && value >= 0);
  if (!sized(state.year, MONTHS_PER_YEAR) || !sized(state.shortfall, F * MONTHS_PER_YEAR) || !sized(state.hits, COMPLIANCE_PROGRAMS.length) || !sized(state.counts, K)) return 'this save was made with another set of incidents or functions';
  const whole = [state.at, state.months].every((value) => Number.isInteger(value)) && state.at >= 0 && state.at < MONTHS_PER_YEAR && state.months >= 0 && state.months <= MONTHS_PER_YEAR;
  const known = Array.isArray(state.history) && state.history.every((entry) => Number.isInteger(entry?.kind) && entry.kind >= 0 && entry.kind < K && Number.isInteger(entry.month) && Number.isFinite(entry.loss));
  if (!whole || !known || !Number.isFinite(state.base) || !Number.isFinite(state.tail)) return 'the bank’s record of its operational losses is not valid';
  return null;
}

const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));

/** What the bank's size multiplies the odds of every kind but a cyber incident by. */
export function sizeFactor(config: IncidentsConfig, assets: number): number {
  const { reference, elasticity, lowest, highest } = config.size;
  return clamp(pow(Math.max(assets, 1) / reference, elasticity), lowest, highest);
}

/** The share the functions that keep the books stand short of what their work calls for, as the month's staff were set; 0 before the opening team is hired. */
export function booksShort(catalog: Catalog, state: GameState, functions = catalog.config.incidents.errors.functions): number {
  const staff = state.staff;
  if (!staff.opened) return 0;
  let have = 0;
  let need = 0;
  for (const fn of functions) {
    const k = STAFFED_FUNCTIONS.indexOf(fn);
    have += staff.headcount[k] as number;
    need += staff.required[k] as number;
  }
  return need > 0 ? Math.max(0, 1 - have / need) : 0;
}

/** What errors multiply the base losses and the odds of fraud by: staff short of their work, less what automation saves. */
export function errorFactor(catalog: Catalog, state: GameState, effects: TechnologyEffects): number {
  const { errors } = catalog.config.incidents;
  return Math.min(errors.most, 1 + errors.perShort * booksShort(catalog, state)) * effects.errors;
}

/** What growth over the last year multiplies them by; 1 before the bank has a year. */
export function growthFactor(catalog: Catalog, state: GameState): number {
  const { growth } = catalog.config.incidents;
  const summaries = state.summaries;
  const last = summaries[summaries.length - 1];
  const yearAgo = summaries[summaries.length - 1 - MONTHS_PER_YEAR];
  if (!last || !yearAgo || !(yearAgo.totalAssets > 0)) return 1;
  return Math.min(growth.most, 1 + growth.perShare * Math.max(0, last.totalAssets / yearAgo.totalAssets - 1 - growth.from));
}

/** What a back-office function's quality multiplies odds by, against a vendor's, to an elasticity. */
const against = (config: IncidentsConfig, quality: number, elasticity: number) => pow(config.controls.reference / Math.max(0.05, quality), elasticity);

const scratches = new WeakMap<Catalog, Float64Array>();
/** By loan product: an array to read balances into, made once (the base losses are reckoned every month of a forecast). */
function productScratch(catalog: Catalog): Float64Array {
  let made = scratches.get(catalog);
  if (!made) {
    made = new Float64Array(catalog.loans.length);
    scratches.set(catalog, made);
  }
  return made;
}

/** The base losses expected this month, dollars at today's prices. */
export function expectedBaseLoss(catalog: Catalog, state: GameState, decided: Pick<PlayerDecisions, 'backOffice'>, effects: TechnologyEffects): number {
  const config = catalog.config.incidents;
  const prices = state.staff.prices;
  const accounts = depositAccountCount(catalog, state, prices);
  const byProduct = productScratch(catalog);
  loanBalances(state.bank.loans, byProduct);
  let year = config.base.perAccount * accounts * priceLevel(catalog, state.meta.monthIndex);
  catalog.loans.forEach((_, i) => {
    const family = catalog.families[catalog.loanFamily[i] as number];
    if (family) year += (config.base.perLoans[family] * (byProduct[i] as number)) / CENTS;
  });
  const quality = backOfficeQualities(catalog, state, decided);
  const controls = against(config, (quality.internalAudit + quality.loanReview) / 2, 1);
  return (year / MONTHS_PER_YEAR) * errorFactor(catalog, state, effects) * growthFactor(catalog, state) * controls;
}

/** The odds a year of each kind of incident, from what each turns on; for lenders leaving, of each business line (`lines`: the kinds of loan of the catalog with lenders on staff). */
export interface IncidentOdds {
  readonly annual: Float64Array;
  readonly lines: readonly number[];
}

export function incidentOdds(catalog: Catalog, state: GameState, decided: Pick<PlayerDecisions, 'backOffice' | 'features' | 'upgrades' | 'staffing' | 'loanOffered' | 'loanOpens'>, effects = technologyEffects(catalog, state.technology)): IncidentOdds {
  const config = catalog.config.incidents;
  const { kinds } = config;
  const assets = totalAssets(catalog, state.bank.ledger.balances) / CENTS;
  const size = sizeFactor(config, assets);
  const quality = backOfficeQualities(catalog, state, decided);
  const strength = (id: (typeof COMPLIANCE_PROGRAMS)[number]) => Math.max(0.05, state.compliance.strength[COMPLIANCE_PROGRAMS.indexOf(id)] as number);
  const errors = errorFactor(catalog, state, effects);
  const satisfaction = catalog.config.satisfaction;
  const complaints = complaintsAt(satisfaction, state.satisfaction.score[0] as number) / satisfaction.effects.complaints.atNeutral;
  const teaser = state.marketing.teaser;
  const annual = new Float64Array(K);
  // A cyber incident: odds from a small bank's to a large one's, on the logarithm of assets.
  const c = kinds.cyber;
  const along = clamp(log(Math.max(assets, 1) / c.from) / log(c.to / c.from), 0, 1);
  let vendors = 3 + (catalog.config.fees.features.filter((_, i) => decided.features[i]).length) + decided.upgrades.filter(Boolean).length;
  BACK_OFFICE_FUNCTIONS.forEach((_, i) => (vendors += (decided.backOffice[i] ?? 0) === 0 ? 1 : 0));
  const providers=state.entityBooks?.services?.desks.reduce((n,d)=>n+(d.history.at(-1)?.program?.book.programs.length??0),0)??0;
  annual[KIND.cyber] = (c.annual + (c.largest - c.annual) * along) * against(config, quality.itSecurity, c.security) * pow(strength('itCyber'), -c.programElasticity) * (1 + c.perVendor * Math.max(0, vendors - c.vendorsFree)) * (1 + c.perPartner * (supervisedPrograms(state)+providers)) * effects.cyber;
  annual[KIND.outage] = kinds.outage.annual * size * effects.outage * against(config, quality.itSecurity, kinds.outage.security);
  annual[KIND.fraud] = kinds.fraud.annual * size * errors * growthFactor(catalog, state) * against(config, quality.internalAudit, kinds.fraud.audit) * against(config, quality.loanReview, kinds.fraud.loanReview) * effects.fraud;
  annual[KIND.wireFraud] = kinds.wireFraud.annual * size * errors * against(config, quality.internalAudit, kinds.wireFraud.audit) * pow(strength('bsaAml'), -kinds.wireFraud.programElasticity);
  for(const d of state.entityBooks?.services?.desks??[]){
    const uses=d.history.at(-1)?.treasury?.uses;
    if(uses?.some(u=>u.units&&(u.name==="domesticWire"||u.name==="internationalWire")))annual[KIND.wireFraud]=Number(annual[KIND.wireFraud])*(1+catalog.config.treasury.wireRisk);
  }
  annual[KIND.lawsuit] = kinds.lawsuit.annual * size * pow(strength('consumer'), -kinds.lawsuit.programElasticity) * pow(complaints, kinds.lawsuit.complaints) * (1 + kinds.lawsuit.perTeaser * teaser);
  const feePoints = Math.max(0, -(state.satisfaction.drivers[FEES] as number));
  annual[KIND.reputation] = kinds.reputation.annual * size * pow(complaints, kinds.reputation.complaints) * (1 + kinds.reputation.perTeaser * teaser) * (1 + kinds.reputation.perFeePoint * feePoints);
  const posture = STAFF_POSTURES[decided.staffing.postures[LENDING] ?? 1] ?? 'standard';
  annual[KIND.keyPerson] = kinds.keyPerson.annual * kinds.keyPerson.postures[posture];
  for (let k = 0; k < K; k++) annual[k] = Math.min(0.9, annual[k] as number);
  const lent = familiesLentIn(catalog, decided);
  const lines = catalog.families.flatMap((_, f) => (lent[f] && (state.staff.lenders[f] as number) > 0 ? [f] : []));
  return { annual, lines };
}

/** The odds of an event in a month, from its odds a year. */
export const monthlyOdds = (annual: number): number => 1 - pow(1 - Math.min(0.99, Math.max(0, annual)), 1 / MONTHS_PER_YEAR);

/** By program (`COMPLIANCE_PROGRAMS`): what the incidents met since the last exam multiply its odds of a finding there by. */
export function incidentFindingOdds(catalog: Catalog, state: GameState): Float64Array {
  const { perIncident, most } = catalog.config.incidents.findingOdds;
  const odds=Float64Array.from(state.incidents.hits, (hits) => Math.min(most, 1 + perIncident * hits));
  for(const d of state.entityBooks?.services?.desks??[]){
    const h=d.history.at(-1),x=h?.program;
    if(h?.merchant?.finding){
      for(const key of ['bsaAml','thirdParty'] as const){
        const index=COMPLIANCE_PROGRAMS.indexOf(key);
        odds[index]=Math.min(most,Number(odds[index])*catalog.config.merchant.stress);
      }
    }
    if(!x||!x.balance)continue;
    const q=catalog.config.baas;
    for(const key of ['bsaAml','thirdParty'] as const){
      const index=COMPLIANCE_PROGRAMS.indexOf(key);
      if(x.largest>q.alert*x.balance||!h?.staffing||x.uninsured>0)
        odds[index]=Math.min(most,Number(odds[index])*q.workload);
    }
  }
  return odds;
}

/** An exam has been held: incidents before it have been read. */
export function clearIncidentHits(state: GameState): void {
  state.incidents.hits.fill(0);
}

/** How the month's incidents are drawn: a generator for the base losses, and one for each kind and each business line (null in a forecast, which draws nothing). */
export interface IncidentDraws {
  readonly base: Rng;
  kind(k: number): Rng;
  line(f: number): Rng;
}

/**
 * The month's operational losses (opex phase): the base losses, expected in a forecast and drawn
 * around it in the game, and, in the game alone, each kind of incident drawn at its odds: what it
 * costs, posted with the base losses; what it does to satisfaction at once; its program's count for
 * the next exam; a producer team's lenders gone. Returns what the player is told.
 */
export function stepIncidents(catalog: Catalog, state: GameState, decided: PlayerDecisions, month: number, draws: IncidentDraws | null): Alert[] {
  const config = catalog.config.incidents;
  const record = state.incidents;
  const effects = technologyEffects(catalog, state.technology);
  const expected = expectedBaseLoss(catalog, state, decided, effects);
  const { noise } = config.base;
  // A lognormal around the expected losses, its mean the expected.
  const base = draws && noise > 0 ? expected * exp(noise * draws.base.normal() - (noise * noise) / 2) : expected;
  record.base = Math.max(0, roundHalfAway(base * CENTS));
  record.tail = 0;
  const alerts: Alert[] = [];
  if (draws) {
    const odds = incidentOdds(catalog, state, decided, effects);
    const assets = totalAssets(catalog, state.bank.ledger.balances) / CENTS;
    const prices = priceLevel(catalog, month);
    const strike = (points: { readonly retail: number; readonly commercial: number }) => {
      if (points.retail > 0 || points.commercial > 0) shockSatisfactionBy(catalog, state.satisfaction, points.retail, points.commercial);
    };
    INCIDENT_KINDS.forEach((kind, k) => {
      if (kind === 'keyPerson') return;
      const rng = draws.kind(k);
      if (!(rng.uniform() < monthlyOdds(odds.annual[k] as number))) return;
      const spec = config.kinds[kind];
      const loss = Math.max(0, roundHalfAway((spec.severity.fixed * prices + spec.severity.perAssets * assets) * exp(spec.severity.spread * rng.normal()) * CENTS));
      record.tail += loss;
      record.counts[k] = (record.counts[k] as number) + 1;
      const at = COMPLIANCE_PROGRAMS.indexOf(spec.program);
      record.hits[at] = (record.hits[at] as number) + 1;
      strike(spec.satisfaction);
      record.history.push({ month, kind: k, loss, family: -1, lenders: 0 });
      alerts.push({ kind: 'operationalIncident', severity: kind === 'outage' || kind === 'reputation' ? 'amber' : 'red', month, policy: kind, amount: loss });
    });
    // A producer team leaves: each business line with lenders on staff, drawn alone.
    const team = config.kinds.keyPerson;
    for (const f of odds.lines) {
      const rng = draws.line(f);
      if (!(rng.uniform() < monthlyOdds(odds.annual[KIND.keyPerson] as number))) continue;
      const left = (state.staff.lenders[f] as number) * team.share;
      state.staff.lenders[f] = (state.staff.lenders[f] as number) - left;
      record.counts[KIND.keyPerson] = (record.counts[KIND.keyPerson] as number) + 1;
      strike(team.satisfaction);
      record.history.push({ month, kind: KIND.keyPerson, loss: 0, family: f, lenders: left });
      alerts.push({ kind: 'operationalIncident', severity: 'amber', month, policy: `keyPerson:${catalog.families[f] ?? ''}`, ratio: left });
    }
    if (record.history.length > config.historyKept) record.history.splice(0, record.history.length - config.historyKept);
  }
  const total = record.base + record.tail;
  if (total > 0) post(catalog.chart, state.bank.ledger, { period: month, phase: 'opex', source: 'operations.losses', lines: [debit(catalog.roles.operationalLosses, cents(total)), credit(catalog.roles.cash, cents(total))] });
  return alerts;
}

/** Month end, in the game: the month's losses join the year's, and how far each function stood short of its work joins what examiners read. */
export function recordIncidentsMonth(state: GameState, storms = 0): void {
  const record = state.incidents;
  const staff = state.staff;
  record.year[record.at] = record.base + record.tail + storms;
  for (let k = 0; k < F; k++) {
    const need = staff.required[k] as number;
    record.shortfall[k * MONTHS_PER_YEAR + record.at] = staff.opened && need > 0 ? Math.max(0, 1 - (staff.headcount[k] as number) / need) : 0;
  }
  record.at = (record.at + 1) % MONTHS_PER_YEAR;
  record.months = Math.min(MONTHS_PER_YEAR, record.months + 1);
}

/** By function of `STAFFED_FUNCTIONS`: how far it stood short of its work on average over the months kept. */
export function averageShortfall(state: GameState): Float64Array {
  const record = state.incidents;
  return Float64Array.from({ length: F }, (_, k) => {
    if (record.months === 0) return 0;
    let sum = 0;
    for (let m = 0; m < record.months; m++) sum += record.shortfall[k * MONTHS_PER_YEAR + ((record.at - 1 - m + MONTHS_PER_YEAR) % MONTHS_PER_YEAR)] as number;
    return sum / record.months;
  });
}

/** What examiners read of a function held short of its work for long: the most any of the functions named stood short on average over the last year; null before a month end has been kept. */
export function staffingFigure(catalog: Catalog, state: GameState): number | null {
  if (state.incidents.months === 0) return null;
  const average = averageShortfall(state);
  let worst = 0;
  for (const fn of catalog.config.incidents.lean.functions) worst = Math.max(worst, average[STAFFED_FUNCTIONS.indexOf(fn)] as number);
  return worst;
}

/** What examiners read of the back office: its functions' quality, weighed. */
export function controlsFigure(catalog: Catalog, state: GameState, decided: Pick<PlayerDecisions, 'backOffice'> = state.decisions ?? state.settings): number {
  const quality = backOfficeQualities(catalog, state, decided);
  let sum = 0;
  let weight = 0;
  for (const [fn, w] of Object.entries(catalog.config.incidents.controls.weights) as [BackOfficeFunction, number][]) {
    sum += w * quality[fn];
    weight += w;
  }
  return weight > 0 ? sum / weight : catalog.config.incidents.controls.reference;
}

/** Read model for Operations > Incidents (19 §3). Dollars at today's prices. */
export interface IncidentsView {
  /** The base losses expected a year at the bank's size and books now, and last month's base and incidents. */
  readonly expectedYear: number;
  readonly month: { readonly base: number; readonly incidents: number };
  /** The last twelve months' losses, base and incidents together. */
  readonly year: number;
  /** What multiplies the base losses and the odds of fraud: staff short of their work, growth, controls. */
  readonly factors: { readonly errors: number; readonly growth: number; readonly booksShort: number };
  /** Each kind's odds a year now, and how many the bank has met. For lenders leaving, the odds of each business line. */
  readonly kinds: readonly { readonly id: IncidentKind; readonly annual: number; readonly met: number }[];
  /** The incidents met, the latest last. */
  readonly history: readonly { readonly month: number; readonly kind: IncidentKind; readonly loss: number; readonly family: string | null; readonly lenders: number }[];
  /** What examiners read: the most a control function stood short of its work over the year, the back office's quality; and by program what incidents multiply its odds of a finding at the next exam by. */
  readonly staffing: number | null;
  readonly controls: number;
  readonly findingOdds: readonly { readonly program: (typeof COMPLIANCE_PROGRAMS)[number]; readonly multiple: number }[];
  /** The teasers' share of marketing, which the odds of a lawsuit and a reputation event read. */
  readonly teaser: number;
}

export function incidentsView(catalog: Catalog, state: GameState): IncidentsView {
  const decided = state.decisions ?? state.settings;
  const effects = technologyEffects(catalog, state.technology);
  const record = state.incidents;
  const odds = incidentOdds(catalog, state, decided, effects);
  const multiples = incidentFindingOdds(catalog, state);
  let year = 0;
  for (const value of record.year) year += value;
  return {
    expectedYear: expectedBaseLoss(catalog, state, decided, effects) * MONTHS_PER_YEAR,
    month: { base: record.base / CENTS, incidents: record.tail / CENTS },
    year: year / CENTS,
    factors: { errors: errorFactor(catalog, state, effects), growth: growthFactor(catalog, state), booksShort: booksShort(catalog, state) },
    kinds: INCIDENT_KINDS.map((id, k) => ({ id, annual: odds.annual[k] as number, met: record.counts[k] as number })),
    history: record.history.map((entry) => ({ month: entry.month, kind: INCIDENT_KINDS[entry.kind] ?? 'fraud', loss: entry.loss / CENTS, family: entry.family >= 0 ? (catalog.families[entry.family] ?? null) : null, lenders: entry.lenders })),
    staffing: staffingFigure(catalog, state),
    controls: controlsFigure(catalog, state, decided),
    findingOdds: COMPLIANCE_PROGRAMS.map((program, i) => ({ program, multiple: multiples[i] as number })),
    teaser: state.marketing.teaser,
  };
}
