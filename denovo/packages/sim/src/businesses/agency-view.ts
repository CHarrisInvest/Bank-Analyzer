/**
 * An insurance agency as its own screen shows it (12 §4.5; Stage 35, E8): the policies it sold by kind of cover, the insurers that
 * appoint it, its state license and the filing for a new one, what brought its premium and took it away, and its months. Every
 * figure is the desk's own record, or read where the month reads it. Reads alone: nothing in the month reads this file, and nothing
 * of it is saved. Money in cents, premium by the year.
 */
import { launchTerms, type BusinessCase, type BusinessTerms, type InsuranceProduct } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { roundHalfAway as round } from '../core/money';
import { filingCents } from '../game/applications';
import type { GameState } from '../game/state';
import type { MarketModel } from '../markets/model';
import type { RegionalModel } from '../regional/model';
import { downFor } from '../shocks/interrupted';
import { appointments, creditFiles, licenseExpiry, type AgencyClose } from './agency';
import { submitLicense } from './agency-license';
import { clientMonths, handing, payrollOf, type ClientMonth, type Handing } from './client-months';

/** What moved the premium of its policies over a span: `opening` and the rest add up to `ending`. */
export interface PremiumFlows {
  readonly opening: number;
  /** New policies, and those renewed for another year. */
  readonly placed: number;
  /** Policies whose year was up, renewed or not. */
  readonly expired: number;
  readonly cancelled: number;
  readonly handed: number;
  readonly ending: number;
}
export interface AgencyProduct {
  readonly product: InsuranceProduct;
  readonly policies: number;
  readonly premium: number;
  /** What insurers pay of the premium, and of its new business the part the agreement gives it. */
  readonly rate: number;
  readonly part: number;
}
export interface AgencyInsurer {
  readonly name: string;
  readonly premium: number;
  /** The part of new policies it gets now; nothing once its appointment is over. */
  readonly part: number;
  /** The month its appointment ends as signed; null for the group's own insurer, which appoints by an order. */
  readonly until: number | null;
  readonly role: 'first' | 'second' | 'own';
  readonly down: boolean;
}
export interface AgencyView {
  readonly family: 'agency';
  readonly id: number;
  readonly line: string;
  readonly winding: boolean;
  /** Tied to the bank's own loans: those covered or to be covered, and of them those still open to it. */
  readonly loans: { readonly tied: number; readonly open: number } | null;
  readonly partner: { readonly name: string; readonly share: number } | null;
  readonly products: readonly AgencyProduct[];
  readonly insurers: readonly AgencyInsurer[];
  readonly flows: { readonly last: PremiumFlows; readonly year: PremiumFlows } | null;
  readonly license: {
    readonly state: string;
    readonly classes: readonly ('casualty' | 'life' | 'health' | 'credit' | 'contract')[];
    readonly expires: number;
    /** The last filing for a new one: when its answer falls due, and the answer. */
    readonly filed: { readonly due: number; readonly granted: boolean | null; readonly again: number } | null;
    /** Whether a new one can be filed for now, and until when it would run; what it would cost, dollars. */
    readonly open: boolean;
    readonly evidence: { readonly state: string; readonly licenses: readonly string[]; readonly expires: number };
    readonly cost: number;
    /** Why not, where it is not open. */
    readonly why: 'valid' | 'working' | 'waiting' | 'refused' | 'insurer' | 'busy' | 'barred' | null;
  };
  /** Paid by insurers for volume: a part of what one gets in a month in which that is at least so much. */
  readonly volume: { readonly paid: number; readonly least: number; readonly part: number; readonly largest: number };
  /** Of the last month: given back to insurers for policies that ended early, complaints and claims seen to. */
  readonly service: { readonly returned: number; readonly refunds: number; readonly complaints: number; readonly claims: number } | null;
  readonly score: { readonly now: number; readonly start: number } | null;
  readonly owed: number;
  /** For an agency open in a small place alone: the people in the home county as the game began, and the number it must be under. */
  readonly place: { readonly people: number; readonly under: number } | null;
  /** The month its last insurer's appointment ends: it takes nothing new after. */
  readonly expires: number;
  readonly handing: Handing;
  readonly months: readonly ClientMonth[];
}

const sum = <T>(xs: readonly T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0);
const flowsOf = (x: AgencyClose, opening: number): PremiumFlows => ({ opening, placed: x.placed, expired: x.expiredPremium, cancelled: x.cancelledPremium, handed: x.transferredPremium, ending: x.premium });

/** The filing for a new license as the screen draws it up: the same state and kinds of cover, for as long as an agreement usually runs. The month it starts from is that of the answer. */
function licenseOf(c: Catalog, regional: RegionalModel | null, s: GameState, b: BusinessCase, closing: boolean): AgencyView['license'] {
  const t = b.terms.agency, month = s.meta.monthIndex, last = b.relicensing?.at(-1), expires = licenseExpiry(b, month);
  if (!t) throw Error('No agency agreement');
  const evidence = { state: b.jurisdiction, licenses: [...t.licenses], expires: month + launchTerms.agreementMonths } as const, again = last ? last.due + c.config.applications.reapplyMonths : 0;
  const open = submitLicense(c, regional, { ...s }, { action: 'relicense', id: b.id, month, evidence: evidence as unknown as Parameters<typeof submitLicense>[3]['evidence'] });
  const why = open ? null : closing ? 'busy' as const : last?.granted === null ? 'waiting' as const : month < expires ? 'valid' as const : b.status !== 'suspended' ? 'working' as const : last?.granted === false && month < again ? 'refused' as const : !appointments(t, month + c.config.authority.licenseMonths + 1).length ? 'insurer' as const : b.pending ? 'busy' as const : 'barred' as const;
  return {
    state: b.jurisdiction, classes: [...t.licenses], expires, filed: last ? { due: last.due, granted: last.granted, again } : null, open, evidence, why,
    cost: (filingCents(c, [c.config.agency.filing * t.licenses.filter((x) => x !== 'contract').length], month)[0] ?? 0) / 100,
  };
}

/** Null where it is not set up yet, or has no agreement with an insurer. */
export function agencyDetail(c: Catalog, s: GameState, b: BusinessCase, _: MarketModel | null, regional: RegionalModel | null): AgencyView | null {
  const d = s.entityBooks?.services?.desks.find((x) => x.id === b.id), t = b.terms.agency;
  if (!d || !t) return null;
  const { route } = b.terms, q = c.config.agency, h = d.history.at(-1), x = h?.agency, month = s.meta.monthIndex, rows = x?.rows ?? [], own = x?.inputs.company, live = appointments(t, month), down = downFor(s, b.id);
  const year = d.history.slice(-12).flatMap((one) => (one.agency ? [one.agency] : [])), before = d.history.at(-year.length - 1)?.agency ?? d.agencyOpening, prior = d.history.at(-2)?.agency ?? d.agencyOpening;
  const over = (key: Exclude<keyof PremiumFlows, 'opening' | 'ending'>) => sum(year, (one) => flowsOf(one, 0)[key]);
  const names = [...new Set([t.carrier, ...(t.alternate ? [t.alternate.carrier] : []), ...(own ? [own.name] : []), ...rows.map((r) => r.carrier)])];
  const files = t.loans ? creditFiles(s, t) : [], home = s.setup.homeCounty, people = b.terms.line === 'localAgency' && home !== null ? regional?.start.population[home] : undefined;
  return {
    family: 'agency', id: b.id, line: b.terms.line, winding: d.exit !== undefined || b.status === 'runoff', loans: t.loans ? { tied: files.length, open: files.filter((f) => f.eligible).length } : null,
    partner: route.mode === 'partner' ? { name: route.counterparty, share: route.bankShare } : null,
    products: [...new Set([...t.mix.map((m) => m.product), ...rows.map((r) => r.product)])].map((product) => {
      const mine = rows.filter((r) => r.product === product);
      return { product, policies: sum(mine, (r) => r.premium / r.ticket), premium: sum(mine, (r) => r.premium), rate: q.products[product].rate, part: t.mix.find((m) => m.product === product)?.share ?? 0 };
    }),
    insurers: names.map((name) => ({
      name, premium: sum(rows.filter((r) => r.carrier === name), (r) => r.premium), part: own?.name === name ? own.share : (live.find((one) => one.carrier === name)?.share ?? 0),
      until: name === t.carrier ? t.appointmentEnd : name === t.alternate?.carrier ? t.alternate.end : null, role: name === t.carrier ? 'first' as const : name === t.alternate?.carrier ? 'second' as const : 'own' as const, down: down.includes(name),
    })),
    flows: x ? { last: flowsOf(x, prior?.rows.reduce((n, r) => n + r.premium, 0) ?? 0), year: { opening: before?.rows.reduce((n, r) => n + r.premium, 0) ?? 0, placed: over('placed'), expired: over('expired'), cancelled: over('cancelled'), handed: over('handed'), ending: x.premium } } : null,
    license: licenseOf(c, regional, s, b, d.exit !== undefined || b.status === 'runoff'),
    volume: { paid: x?.bonus ?? 0, least: q.threshold, part: q.contingency, largest: Math.max(0, ...names.map((name) => sum(rows.filter((r) => r.carrier === name && r.effective === h?.month), (r) => r.premium))) },
    service: x ? { returned: x.clawback, refunds: x.refund, complaints: x.complaints, claims: x.claims } : null, score: x ? { now: x.score, start: c.config.satisfaction.start } : null, owed: x?.claim ?? 0,
    place: people === undefined ? null : { people, under: c.config.authority.smallPlaceExclusive }, expires: Math.max(t.appointmentEnd, t.alternate?.end ?? 0),
    handing: handing(s, b, d, 'agencyTransfer', x?.accounts ?? 0, c.config.agency.study.replacement), months: clientMonths(d),
  };
}

/** What the people of a launch cost and what the agency then spends whoever comes, at the pay and the prices of today. */
export interface AgencyTeam {
  readonly family: 'agency';
  /** People who sell; none where an outside company's do. */
  readonly sellers: number;
  readonly people: number;
  readonly payroll: number;
  readonly running: number;
  /** The yearly premium it can look after at full pace. */
  readonly capacity: number;
  /** Of what insurers pay, the part that goes to those who sell. */
  readonly payout: number;
  /** What insurers pay of the premium, over all that it sells. */
  readonly rate: number;
}
export function agencyTeam(c: Catalog, { route, agency }: BusinessTerms, s: GameState, markets: MarketModel | null): AgencyTeam {
  const { service, agency: q, staffing } = c.config, pool = service.pools.insurance, { prices } = s.staff, partner = route.mode === 'partner', sellers = partner ? 0 : Math.max(pool.minimum, 'producers' in route ? route.producers : 0);
  // Those who sell insurance are paid by a scale of their own (`plan`).
  const team = payrollOf(c, s, markets, pool, sellers, q.salary / Number(staffing.roles[pool.producer]?.salary));
  return {
    family: 'agency', sellers, people: sellers * (1 + pool.supportRatio + pool.managerRatio), payroll: team, running: round(pool.fixed * (partner ? service.partnerCost : 1) * prices) + service.sharedCents + round(q.oversight * prices),
    capacity: (partner ? service.partnerCapacity : sellers * pool.capacity) * pool.unit * 100, payout: q.payout, rate: sum(agency?.mix ?? [], (m) => m.share * q.products[m.product].rate),
  };
}
