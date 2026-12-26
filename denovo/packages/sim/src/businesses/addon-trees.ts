/**
 * The trees of add-ons as the player reads them (12_business_lines.md §5; Stage 35, C1): every step the game has from what a
 * bank does on its first day to what may grow out of it, what each stands on, whether the bank has it or could take it up now,
 * what stops it, and what it costs and takes. A step is a line of its own, a new agreement for the same business, a part of a
 * line's signed agreement, an order to a business at work, or a standing earned by its record; `STEPS` says which, and nothing
 * else does. What is open is never reckoned here a second time: each launch and each order is tried on a copy of the game by
 * the engine that would take it. Nothing in the month reads this file, and nothing of it is saved.
 */
import { addOnsUi, brokerProgram, companyKey, figureAt, launchTerms, type BrokerageContract, type BusinessCase, type BusinessTerms } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { applicationBusy } from '../game/applications';
import type { DecisionPatch } from '../game/decisions';
import { restrictionsOf } from '../game/enforcement';
import { APPROVAL } from '../game/programs';
import type { GameState } from '../game/state';
import type { RegionalModel } from '../regional/model';
import { commissioning, type facilities } from './brokerage';
import { barOf, NO_REASON, NOT_SET_UP, SIGNED, type TryOut } from './desk-terms';
import { catalogLine, launchReview, type CatalogLine } from './line-catalog';
import { barMet, GONE } from './line-history';
import { issuerBars } from './mortgage';
import { commercialCards, exposure, profile } from './powers';
import { proposedTerms } from './proposed-terms';
import { standing } from './standing';

type LaunchMode = BusinessTerms['route']['mode'];
export const TREES = ['brokerage', 'trust', 'homeLoans', 'payments', 'cards', 'merchant', 'lending'] as const;
export type TreeId = (typeof TREES)[number];
/** What a step is: held from the first day; taken up on a page of the bank's own; a line; the same business on its next agreement; a part of an agreement; an order; either, settled at signing and changed by an order after; or earned. */
export type StepKind = 'held' | 'page' | 'line' | 'raised' | 'signed' | 'order' | 'either' | 'earned';
/**
 * What a step asks of one it stands on. `start`: it cannot be taken up before that one is at work. `work`: it may be, and does nothing until
 * then. `same`: both are settled in the same agreement, and neither waits. `usual`: the usual way there, and no condition.
 */
export type StepBond = 'start' | 'work' | 'same' | 'usual';
export type StepState = 'after' | 'atWork' | 'coming' | 'earning' | 'stopped' | 'passed' | 'open' | 'atSigning' | 'closed' | 'leftOut';

interface StepRule {
  readonly id: string;
  readonly tree: TreeId;
  readonly kind: StepKind;
  /** The lines it is, or is part of: any one of them. */
  readonly lines: readonly string[];
  /** The step it grows out of, then any other it stands on. */
  readonly on: readonly { readonly step: string; readonly asks: StepBond }[];
  /** Where a signed step stands in the terms of its line. */
  readonly term?: string;
  /** What it costs a month beside its people, by where the config holds it in cents, and whether prices raise it. */
  readonly monthly?: { readonly path: string; readonly prices: boolean };
}
const asks = (bond: StepBond) => (...steps: string[]) => steps.map((step) => ({ step, asks: bond }));
const start = asks('start'), work = asks('work'), same = asks('same'), usual = asks('usual');
const MERCHANTS = ['merchant', 'merchantSub', 'merchantCompany'];
const MORTGAGES = ['mortgage', 'mortgageOffice'];
const SERVICERS = ['servicing', 'servicingOffice'];
const SERVICE = { path: 'treasury.interface', prices: false }, TRUST = { path: 'trust.moduleCost', prices: true }, OVERSIGHT = { path: 'brokerage.oversight', prices: true };
const line = (tree: TreeId, id: string, on: StepRule['on'], more: Partial<StepRule> = {}): StepRule => ({ id, tree, kind: 'line', lines: [id], on, ...more });
/** A service of a broker's agreement. The bank's credit lines are for its own program alone: no broker-dealer of the group's signs them. */
const broker = (id: string, facility: (typeof facilities)[number], on: StepRule['on'] = same('brokerDealer')): StepRule =>
  ({ id, tree: 'brokerage', kind: 'signed', lines: facility === 'credit' ? ['networking'] : ['brokerDealer', 'networking'], on, term: facility, monthly: OVERSIGHT });
const payment = (id: string, ...idleWithout: string[]) => line('payments', id, [...start('treasury'), ...work(...idleWithout)], { monthly: SERVICE });
const signed = (tree: TreeId, id: string, lines: readonly string[], on: StepRule['on'], term: string): StepRule => ({ id, tree, kind: 'signed', lines, on, term });
const order = (tree: TreeId, id: string, lines: readonly string[], on: StepRule['on']): StepRule => ({ id, tree, kind: 'order', lines, on });

/** Every step, each after the one it grows out of. */
export const STEPS: readonly StepRule[] = [
  line('brokerage', 'networking', []),
  line('brokerage', 'brokerDealer', usual('networking')),
  broker('brokerSweep', 'sweep'), broker('brokerOptions', 'options'), broker('brokerMargin', 'margin', same('brokerOptions')), broker('brokerRobo', 'robo'),
  broker('brokerCrypto', 'crypto'), broker('brokerResearch', 'research'), broker('brokerAnnuity', 'annuity'), broker('brokerCredit', 'credit', same('networking')),

  line('trust', 'trust', []),
  line('trust', 'estate', start('trust'), { monthly: TRUST }), line('trust', 'custody', start('trust'), { monthly: TRUST }), line('trust', 'institutional', start('custody'), { monthly: TRUST }),
  line('trust', 'retirement', start('trust'), { monthly: TRUST }), line('trust', 'collective', start('trust'), { monthly: TRUST }),

  { id: 'homeLoansKept', tree: 'homeLoans', kind: 'held', lines: [], on: [] },
  { id: 'fhaVaLender', tree: 'homeLoans', kind: 'page', lines: [], on: usual('homeLoansKept') },
  line('homeLoans', 'mortgage', work('homeLoansKept'), { lines: MORTGAGES }),
  signed('homeLoans', 'mortgageAgencies', MORTGAGES, same('mortgage'), 'mortgage.agency'),
  signed('homeLoans', 'mortgageGovernment', MORTGAGES, [...same('mortgage'), ...start('fhaVaLender')], 'mortgage.product'),
  signed('homeLoans', 'ginnie', MORTGAGES, same('mortgageGovernment'), 'mortgage.agency'),
  order('homeLoans', 'mortgageDirect', MORTGAGES, start('mortgage')), order('homeLoans', 'mortgageBroker', MORTGAGES, start('mortgage')), order('homeLoans', 'mortgageCorrespondent', MORTGAGES, start('mortgage')),
  line('homeLoans', 'servicing', usual('mortgage'), { lines: SERVICERS }),
  order('homeLoans', 'servicingKept', ['servicing'], [...start('servicing'), ...work('mortgage')]), order('homeLoans', 'subservicing', SERVICERS, start('servicing')),
  signed('homeLoans', 'servicingGovernment', SERVICERS, same('servicing'), 'servicing.government'),

  { id: 'businessDeposits', tree: 'payments', kind: 'held', lines: [], on: [] },
  { id: 'remoteDeposit', tree: 'payments', kind: 'page', lines: [], on: work('businessDeposits') },
  line('payments', 'treasury', work('businessDeposits')),
  payment('achOrigin'), payment('remoteCapture', 'remoteDeposit'), payment('positivePay'), payment('lockbox'), payment('reconciliation'), payment('domesticWire'), payment('internationalWire', 'domesticWire'), payment('sweep'),
  signed('payments', 'businessCards', ['ownCards'], usual('treasury'), 'issuing.businessShare'),
  line('payments', 'integratedPayables', start('businessCards', 'treasury'), { monthly: SERVICE }),

  line('cards', 'agentCards', []),
  line('cards', 'ownCards', usual('agentCards')),
  signed('cards', 'cardTakeover', ['ownCards'], [...same('ownCards'), ...start('agentCards')], 'issuing.conversion'),
  { id: 'cardRewards', tree: 'cards', kind: 'either', lines: ['ownCards'], on: same('ownCards'), term: 'issuing.policy.reward.kind' },
  signed('cards', 'coBrand', ['ownCards'], same('cardRewards'), 'issuing.coBrand'),

  { id: 'merchantReferral', tree: 'merchant', kind: 'line', lines: MERCHANTS, on: [] },
  { id: 'merchantIso', tree: 'merchant', kind: 'raised', lines: MERCHANTS, on: start('merchantReferral') },
  { id: 'merchantOwn', tree: 'merchant', kind: 'raised', lines: MERCHANTS, on: usual('merchantIso'), monthly: { path: 'merchant.pci', prices: true } },

  { id: 'commercialLending', tree: 'lending', kind: 'held', lines: [], on: [] },
  { id: 'sbaLender', tree: 'lending', kind: 'page', lines: [], on: usual('commercialLending') },
  line('lending', 'sba', [...work('commercialLending'), ...usual('sbaLender')]),
  { id: 'sbaPreferred', tree: 'lending', kind: 'earned', lines: ['sba'], on: start('sba', 'sbaLender') },
  order('lending', 'sbaSales', ['sba'], start('sbaPreferred')),
  line('lending', 'customerSwaps', usual('commercialLending'), { lines: ['customerSwaps', 'swapOffice'] }),
  line('lending', 'syndications', usual('customerSwaps')),
];

export interface Span {
  readonly least: number;
  readonly most: number;
}
export interface AddonStep {
  readonly id: string;
  readonly tree: TreeId;
  readonly kind: StepKind;
  readonly depth: number;
  readonly on: readonly { readonly step: string; readonly asks: StepBond; readonly met: boolean; /** Whether that step can never be there any more. */ readonly gone: boolean }[];
  readonly state: StepState;
  /** Whether the bank can never have it any more: its line, or the one that carries it, is closed for good. */
  readonly gone: boolean;
  /** The line it is, or is part of: the one the bank has, or the one it could sign for first; null where it is none's. */
  readonly line: string | null;
  readonly lines: readonly string[];
  /** The bank's business that has it or would take it; null while the bank has none. */
  readonly business: number | null;
  /** What stops the bank from taking it up now, in the engine's words and codes; nothing where it could, or has it. `Requires step x` names another step. */
  readonly missing: readonly string[];
  /** The ways the launch of its line may be signed now, a purchase left out. */
  readonly ways: readonly LaunchMode[];
  /** Where it stands in the terms of its line, where it is a part of them. */
  readonly term: string | null;
  /** What starting it costs once, cents: of a line with the setup, of an approval with the filing. Null where it costs nothing by itself. */
  readonly cost: Span | null;
  /** Cents a month beside its people. */
  readonly monthly: number | null;
  /** Months it takes, and from when; null once the bank has it on its way, or where it takes none. */
  readonly months: (Span & { readonly from: 'signing' | 'opening' }) | null;
  /** The month of the game it starts in, where that is settled. */
  readonly ready: number | null;
  /** How far the bank's record goes towards a standing it earns: loans closed in the last year and months of trying, each with what is asked. */
  readonly record: { readonly files: number; readonly asked: number; readonly months: number; readonly trial: number } | null;
}
export interface AddonTrees {
  readonly month: number;
  readonly steps: readonly AddonStep[];
}

interface Living {
  readonly b: BusinessCase;
  readonly at: 'atWork' | 'coming' | 'stopped';
  readonly ready: number | null;
}
const model = (b: BusinessCase) => b.terms.merchant?.model ?? 'referral';
const MODELS = ['referral', 'iso', 'own'] as const;
const modelOf = (step: string) => MODELS[['merchantReferral', 'merchantIso', 'merchantOwn'].indexOf(step)];
const NOT_NOW = 'The business it belongs to is stopped or winding down.';
const PARTNER_BUYS = 'An outside company runs the business. Only a desk of the bank’s own buys loans from other lenders.';
const PARTNER_SERVICES = 'An outside company runs the business. Only a desk of the bank’s own takes contracts from other owners.';
const NOT_OFFERED = 'The bank offers none of these now.';
const ACTIVE = 'Requires active ';
const stepNeeded = (step: string) => 'Requires step ' + step;

/** The proposed terms of a line with a step chosen as they are signed: what the engine would be asked. Null where the line has no such terms. */
export function electedTerms(c: Catalog, s: GameState, step: string, line: string): BusinessTerms | null {
  const p = profile(c, line), terms = proposedTerms(c, s, p, p.modes.includes('build') ? 'build' : 'partner')?.terms;
  if (!terms) return null;
  const { wealth, issuing, mortgage, servicing } = terms, facility = STEPS.find((x) => x.id === step && x.monthly === OVERSIGHT)?.term as (typeof facilities)[number] | undefined;
  if (facility && wealth) {
    const { rate, ltv } = launchTerms.terms.brokerage, taken = { after: 0, adoption: addOnsUi.adoption, approved: true } as const;
    const services = {
      sweep: { ...taken, records: true, agencyTitle: true, beneficialOwners: true, existing: 0 }, options: { ...taken, suitable: true, principal: true }, margin: { ...taken, after: c.config.brokerage.lead, regT: true },
      credit: { ...taken, perfected: true, dailyMarks: true, nonPurpose: true }, robo: { ...taken, registered: true }, research: taken, crypto: { ...taken, outsideCustody: true, aml: true },
      annuity: { ...taken, licensed: true, suitable: true, arrangement: 'trail' },
    } as const satisfies Required<Pick<BrokerageContract, (typeof facilities)[number]>>;
    const brokerage: BrokerageContract = { ...(brokerProgram(wealth) ?? { policy: { rate, free: false, ltv }, supervised: true }), [facility]: services[facility], ...(facility === 'margin' ? { options: services.options } : {}) };
    return { ...terms, wealth: { ...wealth, ...(wealth.dealer ? { dealer: { ...wealth.dealer, brokerage } } : wealth.network ? { network: { ...wealth.network, brokerage } } : {}) } };
  }
  const agent = s.businesses.cases.findLast((b) => b.terms.cards && b.status === 'effective');
  switch (step) {
    case 'coBrand': return issuing ? { ...terms, issuing: { ...issuing, coBrand: companyKey('Card partner 1') } } : null;
    // With no program of the bank's to take over, it names one the bank does not have, and the engine says so.
    case 'cardTakeover': return issuing ? { ...terms, issuing: { ...issuing, conversion: { agent: agent?.id ?? s.businesses.next, issuer: agent?.terms.cards?.issuer ?? companyKey('Card issuer 1'), release: true } } } : null;
    // The proposal has both in it.
    case 'businessCards': case 'cardRewards': return issuing ? terms : null;
    case 'mortgageAgencies': return mortgage ? { ...terms, mortgage: { ...mortgage, agency: 'gse' } } : null;
    case 'mortgageGovernment': return mortgage ? { ...terms, mortgage: { ...mortgage, product: 'res_fha_va' } } : null;
    case 'ginnie': return mortgage ? { ...terms, mortgage: { ...mortgage, product: 'res_fha_va', agency: 'ginnie' } } : null;
    case 'servicingGovernment': return servicing ? { ...terms, servicing: { ...servicing, government: true } } : null;
    default: return null;
  }
}
/** Whether a signed agreement has the step in it. */
function elected(step: StepRule, { wealth, issuing, mortgage, servicing }: BusinessTerms): boolean {
  switch (step.id) {
    case 'coBrand': return !!issuing?.coBrand;
    case 'cardTakeover': return !!issuing?.conversion;
    case 'businessCards': return !!issuing?.businessShare;
    case 'cardRewards': return !!issuing && issuing.policy.reward.kind !== 'none';
    case 'mortgageAgencies': return mortgage?.agency === 'gse';
    case 'mortgageGovernment': return mortgage?.product === 'res_fha_va';
    case 'ginnie': return mortgage?.agency === 'ginnie';
    case 'servicingGovernment': return !!servicing?.government;
    default: return !!brokerProgram(wealth)?.[step.term as (typeof facilities)[number]];
  }
}
/** A merchant business on this kind of agreement: a new one, or the next step of the one named. */
export function merchantTerms(c: Catalog, s: GameState, line: string, kind: (typeof MODELS)[number], from?: BusinessCase): BusinessTerms | null {
  const own = kind === 'own', terms = proposedTerms(c, s, profile(c, line), own ? 'build' : 'partner')?.terms, processor = from?.terms.merchant?.processor ?? terms?.merchant?.processor;
  if (!terms?.merchant || !processor) return null;
  const { route, merchant } = terms;
  return {
    ...terms,
    route: route.mode === 'partner' ? { ...route, counterparty: processor, bankShare: kind === 'iso' ? c.config.merchant.isoShare : route.bankShare } : route,
    merchant: { ...merchant, model: kind, processor, ...(from ? { upgradeFrom: from.id } : {}) },
  };
}
/** The order that takes up a step of the kind `order` or `page`, on terms that change nothing else; null where nothing stands to be ordered. */
export function orderFor(c: Catalog, s: GameState, step: string, id: number | null): DecisionPatch | null {
  const month = s.meta.monthIndex;
  if (step === 'sbaLender' || step === 'fhaVaLender') return { approvals: [step] };
  if (step === 'remoteDeposit') return { features: { remoteDeposit: true } };
  if (id === null) return null;
  const desk = s.mortgages?.find((d) => d.id === id), office = s.entityBooks?.servicing?.find((d) => d.id === id), sba = s.entityBooks?.sba?.find((d) => d.id === id);
  const cards = s.entityBooks?.services?.desks.find((d) => d.id === id), { capacity, ticket } = c.config.servicing;
  const channel = ({ mortgageDirect: 'direct', mortgageBroker: 'broker', mortgageCorrespondent: 'correspondent' } as const)[step];
  if (channel) return desk ? { mortgage: { id, month, policy: { ...desk.policy, channel } } } : null;
  // An office opens with a limit of nothing: it is raised to what one person carries where it would take nothing.
  const policy = office && { ...office.policy, limit: office.policy.limit || capacity * ticket };
  if (step === 'servicingKept') return policy ? { servicing: { id, month, policy: { ...policy, retain: true } } } : null;
  if (step === 'subservicing') return policy ? { servicing: { id, month, policy, contract: ticket } } : null;
  if (step === 'cardRewards') return cards?.issuing ? { service: { month, lines: [{ id, policy: cards.policy, issuing: { ...cards.issuing, reward: { kind: 'cash', rate: launchTerms.terms.cards.reward } } }] } } : null;
  if (step === 'sbaSales') return sba ? { sba: { id, month, policy: { ...sba.policy, share: sba.policy.share || c.config.sba.shares[1] } } } : null;
  return null;
}

/** Whether what an order asks for is in force, or ordered for the month to be played. */
function ordered(s: GameState, step: string, id: number): 'atWork' | 'coming' | null {
  const desk = s.mortgages?.find((d) => d.id === id), office = s.entityBooks?.servicing?.find((d) => d.id === id), sba = s.entityBooks?.sba?.find((d) => d.id === id);
  const channel = ({ mortgageDirect: 'direct', mortgageBroker: 'broker', mortgageCorrespondent: 'correspondent' } as const)[step];
  if (channel) return (desk?.pending?.policy ?? desk?.policy)?.channel !== channel ? null : desk?.policy.channel === channel ? 'atWork' : 'coming';
  switch (step) {
    case 'servicingKept': return office?.pending?.policy?.retain ? 'coming' : office?.policy.retain ? 'atWork' : null;
    case 'subservicing': return office?.cohorts.some((x) => x.channel === 'external') ? 'atWork' : office?.pending?.contract ? 'coming' : null;
    case 'cardRewards': return (s.entityBooks?.services?.desks.find((d) => d.id === id)?.issuing?.reward.kind ?? 'none') === 'none' ? null : 'atWork';
    case 'sbaSales': return sba?.history.at(-1)?.secondary && sba.policy.share > 0 ? 'atWork' : null;
    default: return null;
  }
}
/** Why the desks that only say no would not take it, in words: what the engine asks of each, once it has refused. */
function whyNot(c: Catalog, s: GameState, step: string, b: BusinessCase): string[] {
  const desk = s.mortgages?.find((d) => d.id === b.id) ?? s.entityBooks?.servicing?.find((d) => d.id === b.id) ?? s.entityBooks?.sba?.find((d) => d.id === b.id), partner = b.terms.route.mode === 'partner';
  if (b.pending || desk?.pending) return [SIGNED];
  if (partner && step === 'mortgageCorrespondent') return [PARTNER_BUYS];
  if (partner && step === 'subservicing') return [PARTNER_SERVICES];
  const bars = issuerBars(c, s, b);
  return bars.length ? bars : [NO_REASON];
}

const span = (xs: readonly number[]): Span | null => (xs.length ? { least: Math.min(...xs), most: Math.max(...xs) } : null);
type Now = Pick<AddonStep, 'state' | 'line' | 'business' | 'missing'> & Partial<Pick<AddonStep, 'ways' | 'cost' | 'months' | 'ready' | 'record'>>;

export function addonTrees(c: Catalog, regional: RegionalModel | null, s: GameState, tryOut: TryOut): AddonTrees {
  const month = s.meta.monthIndex, { cases } = s.businesses, lines = new Map<string, CatalogLine>(), known = new Map<string, Living | null>();
  const lineOf = (id: string): CatalogLine => {
    const row = lines.get(id) ?? catalogLine(c, regional, s, profile(c, id));
    lines.set(id, row);
    return row;
  };
  /** The business the bank has in a line, on its way, at work or stopped: none once it is refused, withdrawn or over, nor for a purchase, which is never completed and only keeps the line closed. */
  function living(id: string): Living | null {
    const found = known.get(id);
    if (found !== undefined) return found;
    const b = cases.findLast((x) => x.terms.line === id && x.status !== 'refused' && x.status !== 'cancelled' && x.terms.route.mode !== 'buy'), at = b && standing(c, regional, s, b);
    const one: Living | null = !b || !at || at.finished ? null
      : { b, at: ['suspended', 'runoff'].includes(b.status) ? 'stopped' : b.status === 'effective' && at.opened ? 'atWork' : 'coming', ready: at.next?.what === 'opening' ? at.next.month : null };
    known.set(id, one);
    return one;
  }
  /** Of the lines a step is part of, those the bank has, one at work first. */
  const had = (rule: StepRule) => rule.lines.flatMap((id) => living(id) ?? []).sort((a, b) => Number(b.at === 'atWork') - Number(a.at === 'atWork'));
  const has = ({ b, at, ready }: Living): Now => ({ state: at, line: b.terms.line, business: b.id, missing: [], cost: span([exposure(b.terms.route)]), ready });
  /** Whether the bank has closed a line, or the one it is part of, for good. */
  const lost = (id: string) => lineOf(id).held?.what === 'once' || barMet(c, s, ACTIVE + id) !== ACTIVE + id;
  /** A line the bank does not have, by the ways of it a step is started in. */
  function toStart(rule: StepRule, modes: readonly LaunchMode[] = ['partner', 'build', 'liftout']): Now {
    const rows = rule.lines.filter((id) => !living(id)).map((id) => ({ id, ways: lineOf(id).ways.filter((way) => modes.includes(way.mode)) })), row = rows.find(({ ways }) => ways.some((way) => way.open)) ?? rows.find(({ id }) => !lost(id)) ?? rows[0];
    if (!row) return { state: 'closed', line: rule.lines[0] ?? null, business: null, missing: [] };
    const ways = row.ways.filter((way) => way.open).map((way) => way.mode), months = span(row.ways.map((way) => way.months));
    return { state: ways.length ? 'open' : 'closed', line: row.id, business: null, missing: ways.length ? [] : [...new Set(row.ways.flatMap((way) => way.bars))], ways, cost: span(row.ways.map((way) => way.setup)), months: months && { ...months, from: 'signing' } };
  }
  /** What a launch on given terms would meet, as a step's cost, months and bars. */
  function launched(terms: BusinessTerms, business: number | null): Now {
    const { open, bars, setup, months } = launchReview(c, regional, s, terms);
    return { state: open ? 'open' : 'closed', line: terms.line, business, missing: bars, cost: { least: setup, most: setup }, months: { least: months, most: months, from: 'signing' } };
  }

  function ofMerchant(rule: StepRule): Now {
    const rank = MODELS.indexOf(modelOf(rule.id) ?? 'referral'), all = had(rule), own = all.find(({ b }) => MODELS.indexOf(model(b)) === rank);
    if (own) return has(own);
    const past = all.find(({ b }) => MODELS.indexOf(model(b)) > rank), before = all.find(({ b }) => MODELS.indexOf(model(b)) === rank - 1), first = all[0];
    if (past) return { state: 'passed', line: past.b.terms.line, business: past.b.id, missing: [] };
    if (before) {
      const terms = merchantTerms(c, s, before.b.terms.line, MODELS[rank] ?? 'iso', before.b);
      if (before.at === 'atWork' && terms) return launched(terms, before.b.id);
      return { state: 'closed', line: before.b.terms.line, business: before.b.id, missing: [before.at === 'coming' ? NOT_SET_UP : NOT_NOW] };
    }
    if (first) return { state: 'closed', line: first.b.terms.line, business: first.b.id, missing: [stepNeeded('merchantIso')] };
    if (rank !== 1) return toStart(rule, rank ? ['build', 'liftout'] : ['partner']);
    // The engine would take it from the start too, but a launch begins with a referral (`ui/launch-terms.json`): that is the way there.
    const { state, line: begins, missing } = toStart(rule, ['partner']), terms = begins && merchantTerms(c, s, begins, 'iso');
    return { ...(terms ? launched(terms, null) : {}), state: state === 'open' ? 'after' : 'closed', line: begins, business: null, missing };
  }

  function ofSigned(rule: StepRule): Now {
    const all = had(rule), own = all.find(({ b }) => elected(rule, b.terms));
    if (own) {
      const now = { ...has(own), cost: null }, desk = s.entityBooks?.services?.desks.find((d) => d.id === own.b.id), program = brokerProgram(own.b.terms.wealth);
      if (now.state !== 'atWork') return now;
      if (rule.id === 'businessCards') return { ...now, state: commercialCards(s) > 0 ? 'atWork' : 'coming' };
      if (!program || !desk) return now;
      // A service opens once its months of preparation are over, counted in months the desk has worked.
      const last = desk.history.at(-1)?.wealth, taken = commissioning(c.config, program, desk.paid).find((x) => x.product === rule.term);
      if (last?.broker?.live.some((x) => x.product === rule.term) || !taken) return now;
      const worked = (last?.inputs.broker?.operating ?? 0) + Number(!!last?.broker?.enabled);
      return { ...now, state: 'coming', ready: month + Math.max(0, taken.ready - desk.paid - 1 - worked) };
    }
    // The group has one mortgage business. Any other line it does not have yet may still be signed with the step in it.
    const free = all.length && rule.lines === MORTGAGES ? [] : rule.lines.filter((id) => !living(id)), first = all[0];
    if (!free.length) return { state: 'leftOut', line: first?.b.terms.line ?? null, business: first?.b.id ?? null, missing: [] };
    const tried = free.flatMap((id) => {
      const terms = electedTerms(c, s, rule.id, id), p = profile(c, id), mode: LaunchMode = p.modes.includes('build') ? 'build' : 'partner', base = lineOf(id).ways.find((way) => way.mode === mode);
      if (!terms || !base) return [];
      const asked = launchReview(c, regional, s, terms), extra = asked.reviews.filter((review) => !base.reviews.some((x) => x.kind === review.kind));
      return [{ id, mode, missing: base.open ? asked.bars : base.bars, extra, facility: rule.monthly === OVERSIGHT }];
    });
    const one = tried.find(({ missing }) => !missing.length) ?? tried.find(({ id }) => !lost(id)) ?? tried[0];
    if (!one) return { state: 'closed', line: free[0] ?? null, business: null, missing: [] };
    const { lead, license } = c.config.brokerage, wait = rule.id === 'brokerAnnuity' ? Math.max(lead, license) : rule.id === 'brokerMargin' ? 2 * lead : lead, reviewed = one.extra.map((review) => review.months);
    return {
      state: one.missing.length ? 'closed' : 'atSigning', line: one.id, business: null, missing: one.missing, ways: one.missing.length ? [] : [one.mode],
      cost: one.extra.some((review) => review.cost) ? span([one.extra.reduce((sum, review) => sum + review.cost, 0)]) : null,
      months: one.facility ? { least: wait, most: wait, from: 'opening' } : reviewed.length ? { least: Math.max(...reviewed), most: Math.max(...reviewed), from: 'signing' } : null,
    };
  }

  function ofOrder(rule: StepRule): Now {
    const own = had(rule)[0];
    const line = rule.lines.find((id) => !lost(id)) ?? rule.lines[0] ?? null;
    if (!own) return { state: 'closed', line, business: null, missing: [ACTIVE + String(line)] };
    const at = { line: own.b.terms.line, business: own.b.id };
    if (own.at !== 'atWork') return { ...at, state: 'closed', missing: [own.at === 'coming' ? NOT_SET_UP : NOT_NOW] };
    const now = ordered(s, rule.id, own.b.id);
    if (now) return { ...at, state: now, missing: [], ready: now === 'coming' ? month : null };
    if (rule.id === 'sbaSales' && !s.entityBooks?.sba?.find((d) => d.id === own.b.id)?.history.at(-1)?.plp) return { ...at, state: 'closed', missing: [stepNeeded('sbaPreferred')] };
    const patch = orderFor(c, s, rule.id, own.b.id), bar = patch ? barOf(tryOut(patch)) : NO_REASON;
    return { ...at, state: bar === null ? 'open' : 'closed', missing: bar === null ? [] : bar === NO_REASON ? whyNot(c, s, rule.id, own.b) : [bar] };
  }

  /** An approval asked for on a page of the bank's own, or a feature bought there. */
  function ofPage(rule: StepRule): Now {
    const at = { line: null, business: null }, q = c.config.programs.approvals, i = q.findIndex((x) => x.id === rule.id), approval = q[i], bar = barOf(tryOut(orderFor(c, s, rule.id, null) ?? {}));
    if (!approval) {
      const f = c.config.fees.features.findIndex((x) => x.id === rule.id);
      return s.settings.features[f] ? { ...at, state: 'atWork', missing: [] } : { ...at, state: bar === null ? 'open' : 'closed', missing: bar === null ? [] : [bar] };
    }
    const { status, decides } = s.programs.approvals, cost = span([approval.applicationCost * 100]);
    if (status[i] === APPROVAL.held) return { ...at, state: 'atWork', missing: [], cost };
    if (status[i] === APPROVAL.applied || s.settings.applications.includes(i)) return { ...at, state: 'coming', missing: [], cost, ready: status[i] === APPROVAL.applied ? (decides[i] ?? null) : month + approval.leadMonths };
    const barred = applicationBusy(c, s, 'guaranteedLending', approval.id) ? 'It was turned down too lately to be asked for again.' : (restrictionsOf(c, s, month).activitiesBarredBy ?? bar);
    return { ...at, state: bar === null ? 'open' : 'closed', missing: bar === null || barred === null ? [] : [barred], cost, months: { least: approval.leadMonths, most: approval.leadMonths, from: 'signing' } };
  }

  /** What the bank does from its first day: at work while it offers one of the products. */
  function ofBook(rule: StepRule): Now {
    const offered = (of: (typeof c.loans)[number], i: number) => s.settings.loanOffered[i] === true && (rule.id === 'homeLoansKept' ? of.id.startsWith('res_1st') : of.family === 'commercial' && of.id !== 'sba_7a' && of.id !== 'usda_bi');
    const on = rule.id === 'businessDeposits' ? s.settings.depositOffered[c.deposits.findIndex((p) => p.id === 'dda_business')] === true : c.loans.some(offered);
    return { state: on ? 'atWork' : 'closed', line: null, business: null, missing: on ? [] : [NOT_OFFERED] };
  }

  function ofRecord(rule: StepRule): Now {
    const own = had(rule)[0], h = own && s.entityBooks?.sba?.find((d) => d.id === own.b.id)?.history, last = h?.at(-1), q = c.config.sba;
    if (!own) return { state: 'closed', line: 'sba', business: null, missing: [ACTIVE + 'sba'] };
    const at = { line: own.b.terms.line, business: own.b.id, missing: [] };
    if (last?.plp) return { ...at, state: 'atWork' };
    if (own.at !== 'atWork') return { ...at, state: 'closed', missing: [own.at === 'coming' ? NOT_SET_UP : NOT_NOW] };
    return { ...at, state: last?.lender ? 'earning' : 'closed', missing: last?.lender ? [] : [stepNeeded('sbaLender')], record: { files: last?.track ?? 0, asked: q.record, months: Math.min(q.season, h?.length ?? 0), trial: q.season } };
  }

  const gone = new Set<string>(), now = new Map<string, Now>(), depths = new Map<string, number>();
  const steps = STEPS.map((rule): AddonStep => {
    const own = had(rule)[0];
    const seen = rule.tree === 'merchant' ? ofMerchant(rule) : rule.kind === 'line' ? (own ? has(own) : toStart(rule)) : rule.kind === 'signed' || (rule.kind === 'either' && !own) ? ofSigned(rule) : rule.kind === 'order' || rule.kind === 'either' ? ofOrder(rule) : rule.kind === 'page' ? ofPage(rule) : rule.kind === 'earned' ? ofRecord(rule) : ofBook(rule);
    // What waits for a line that is closed for good waits for ever, and says so.
    const missing = [...new Set(seen.missing.map((bar) => barMet(c, s, bar)))], once = seen.line !== null && seen.business === null && seen.state === 'closed' ? lineOf(seen.line).held : null;
    // Beside that nothing is to be mended.
    const ever = missing.filter((bar) => bar.startsWith(GONE) || (once?.what === 'once' && bar === once.why)), at: Now = { ...seen, missing: ever.length ? ever : missing };
    now.set(rule.id, at);
    if (ever.length) gone.add(rule.id);
    const depth = rule.on[0] ? (depths.get(rule.on[0].step) ?? 0) + 1 : 0, monthly = rule.monthly && figureAt(c.config, rule.monthly.path);
    depths.set(rule.id, depth);
    return {
      id: rule.id, tree: rule.tree, kind: rule.kind, depth, lines: rule.lines, term: rule.term ?? null, on: rule.on.map(({ step, asks: bond }) => ({ step, asks: missing.includes(stepNeeded(step)) ? ('start' as const) : bond, met: ['atWork', 'passed'].includes(now.get(step)?.state ?? ''), gone: gone.has(step) })),
      ways: [], cost: null, months: null, ready: null, record: null, ...at, gone: gone.has(rule.id), monthly: monthly === undefined ? null : Math.round(monthly * (rule.monthly?.prices ? s.staff.prices : 1)),
    };
  });
  return { month, steps };
}
