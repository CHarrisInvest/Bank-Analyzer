/**
 * A trust department, or one of its services, as its own screen shows it (12 §4.4; Stage 35, E7): whose assets are in its care, by
 * kind of client and apart from the bank's own; what moved them in the last month and the last twelve; its officer, its reviews and
 * its services; and its months beside each other. Every figure is the desk's own record. Reads alone: nothing in the month reads
 * this file, and nothing of it is saved. Money in cents.
 */
import { asOf } from './agreement';
import { trustModules, type BusinessCase, type BusinessTerms, type TrustModule } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { roundHalfAway as round } from '../core/money';
import type { GameState } from '../game/state';
import { clientMonths, handing, payrollOf, slumpOf, type ClientMonth, type Handing, type Slump } from './client-months';
import type { MarketModel } from '../markets/model';
import type { Desk, ServiceClose } from './service';
import { hostOf } from './standing';

export type TrustKind = 'personal' | 'estate' | 'custody' | 'institutional' | 'retirement';
/** What moved client assets over a span of months: `opening` and the rest add up to `ending`. */
export interface AssetFlows {
  readonly opening: number;
  /** Brought by new clients. */
  readonly joined: number;
  /** Paid in by those it has. */
  readonly added: number;
  /** Paid to those the assets are held for: incomes, and estates settled. */
  readonly paid: number;
  readonly withdrawn: number;
  /** Gone with clients who left, or handed to a successor. */
  readonly left: number;
  /** Sold to repay what was lent against them, or put into annuities. */
  readonly spent: number;
  readonly market: number;
  readonly ending: number;
}
export interface TrustClients extends Omit<AssetFlows, 'spent'> {
  readonly kind: TrustKind;
  readonly clients: number;
  readonly members: number;
  /** Billed to them in the last month, the fee on the funds of the department's own in it. */
  readonly fees: number;
  /** Of their assets, what is signed at each price: a change of price is for new clients alone. */
  readonly prices: Readonly<Record<'discount' | 'standard' | 'premium', number>>;
}
export interface TrustService {
  readonly id: number;
  readonly name: TrustModule;
  /** Whether it may work now: its own business is open and nothing is ordered for it. */
  readonly working: boolean;
  readonly since: number;
}
export interface TrustView {
  readonly family: 'trust';
  readonly id: number;
  readonly line: string;
  /** The service of the department this business is; null for the department itself. */
  readonly module: TrustModule | null;
  /** The department's own business. */
  readonly host: number;
  readonly winding: boolean;
  /** The department or this service is stopped or closing: its clients are billed nothing (`trustMonth`, by what is delivered). */
  readonly rests: boolean;
  readonly officer: { readonly there: boolean; /** The month one last left in, while the last month closed still shows it. */ readonly left: number | null; /** The month another starts. */ readonly joins: number | null };
  readonly examiner: 'occ' | 'state';
  readonly review: { /** The next yearly review of the department. */ readonly next: number; readonly cost: number };
  readonly services: readonly TrustService[];
  readonly clients: readonly TrustClients[];
  readonly flows: { readonly last: AssetFlows; readonly year: AssetFlows } | null;
  /** Held in funds of the department's own, at the last close. */
  readonly funds: { readonly held: number; readonly fees: number } | null;
  /** What the department keeps of what clients pay: all of it, or its part beside an outside platform. */
  readonly share: number;
  readonly terms: { readonly schedule: 'tiered' | 'blended'; readonly custodyBps: number; readonly equity: number; readonly expires: number };
  /** The multiple of the usual price that new clients sign at. */
  readonly price: number;
  /** Billed and not yet paid. */
  readonly owed: number;
  /** The part of its clients that its last month puts at risk of leaving in the coming one, beside the usual. */
  readonly atRisk: number;
  /** The largest client's part of all the assets. */
  readonly largest: number;
  readonly slump: Slump;
  readonly handing: Handing;
  readonly months: readonly ClientMonth[];
}

const sum = <T>(xs: readonly T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0);

function trustFlows(rows: readonly NonNullable<ServiceClose['trust']>['rows'][number][]): AssetFlows {
  return {
    opening: sum(rows, (r) => r.opening), joined: sum(rows, (r) => r.additions), added: sum(rows, (r) => r.contribution), paid: sum(rows, (r) => r.distribution + r.settlement), withdrawn: sum(rows, (r) => r.withdrawal),
    left: sum(rows, (r) => r.departed + r.transfer), spent: 0, market: sum(rows, (r) => r.stock + r.bond), ending: sum(rows, (r) => r.ending),
  };
}
/** Nothing of a trust client's is lent against or put into annuities. */
const trustOnly = ({ spent: _, ...flows }: AssetFlows) => flows;
/** Months' flows as one span: from what the first opened with to what the last ended with. */
export function spanOf(months: readonly AssetFlows[]): AssetFlows {
  const over = (key: Exclude<keyof AssetFlows, 'opening' | 'ending'>) => sum(months, (m) => m[key]);
  return { opening: months[0]?.opening ?? 0, joined: over('joined'), added: over('added'), paid: over('paid'), withdrawn: over('withdrawn'), left: over('left'), spent: over('spent'), market: over('market'), ending: months.at(-1)?.ending ?? 0 };
}

/** Null where the department, or the service, is not set up yet. */
export function trustDetail(c: Catalog, s: GameState, b: BusinessCase): TrustView | null {
  const module = trustModules.find((m) => m === b.terms.line) ?? null, desks = s.entityBooks?.services?.desks ?? [];
  // A service keeps its place at the department after it has closed: that is where its clients are.
  const d: Desk | undefined = module ? desks.find((x) => x.fiduciary?.some((m) => m.id === b.id)) : desks.find((x) => x.id === b.id), owner = module ? (hostOf(c, s, b) ?? s.businesses.cases.find((x) => x.id === d?.id)) : b;
  if (!d || !owner?.terms.trust) return null;
  const q = c.config.trust, h = d.history.at(-1), t = h?.trust, month = s.meta.monthIndex, { route, trust } = owner.terms;
  const mine = (rows: readonly NonNullable<ServiceClose['trust']>['rows'][number][]) => (module && module !== 'collective' ? rows.filter((r) => r.kind === module) : rows);
  const rows = mine(t?.rows ?? []), kinds = (['personal', 'estate', 'custody', 'institutional', 'retirement'] as const).filter((kind) => rows.some((r) => r.kind === kind));
  const year = d.history.slice(-12).flatMap((x) => (x.trust ? [trustFlows(mine(x.trust.rows))] : []));
  const total = sum(rows, (r) => r.ending), since = month - d.paid, exam = d.paid + Math.ceil(Math.max(1, since) / q.examMonths) * q.examMonths;
  const collective = d.fiduciary?.some((m) => m.name === 'collective') || rows.some((r) => r.collective > 0);
  return {
    family: 'trust', id: b.id, line: b.terms.line, module, host: d.id, winding: d.exit !== undefined || b.status === 'runoff', rests: d.exit !== undefined || b.status !== 'effective' || owner.status !== 'effective',
    officer: { there: d.team.producers > 0, left: d.departed !== undefined && !d.team.producers ? d.departed : null, joins: d.hires.filter((x) => x.team.producers > 0).map((x) => x.due).sort((x, y) => x - y)[0] ?? null },
    examiner: s.setup.charter === 'national' ? 'occ' : 'state', review: { next: exam, cost: round(q.examCost * s.staff.prices) },
    services: (d.fiduciary ?? []).map(({ id, name, paid }) => ({ id, name, since: paid, working: s.businesses.cases.some((x) => x.id === id && x.status === 'effective' && !x.pending) })),
    clients: kinds.map((kind) => {
      const own = rows.filter((r) => r.kind === kind), flows = trustOnly(trustFlows(own)), at = (price: 'discount' | 'standard' | 'premium') => sum(own.filter((r) => r.price === price), (r) => r.ending);
      return { kind, ...flows, clients: sum(own, (r) => r.accounts), members: sum(own, (r) => r.participants), fees: sum(own, (r) => r.gross), prices: { discount: at('discount'), standard: at('standard'), premium: at('premium') } };
    }),
    flows: rows.length > 0 || year.length > 0 ? { last: trustFlows(rows), year: spanOf(year) } : null,
    funds: collective ? { held: sum(rows, (r) => r.collective), fees: sum(rows, (r) => r.management) } : null,
    share: route.mode === 'partner' ? route.bankShare : 1, terms: { schedule: trust.schedule, custodyBps: trust.custodyBps, equity: trust.equity, expires: asOf(trust, owner).expires }, price: c.config.service.pricing[d.policy.pricing],
    owed: t?.claim ?? 0, atRisk: t?.attrition ?? 0, largest: t?.concentration ?? 0, slump: slumpOf(c, total, trust.equity),
    handing: handing(s, owner, d, 'trustTransfer', t?.accounts ?? 0, q.referralCost), months: clientMonths(d),
  };
}

/** What the people of a launch cost and what the department then spends whoever comes, at the pay and the prices of today; and for a service of it, what it adds. */
export interface TrustTeam {
  readonly family: 'trust';
  readonly module: TrustModule | null;
  readonly officers: number;
  readonly people: number;
  readonly payroll: number;
  readonly running: number;
  /** The clients its people can look after at full pace, counted as personal trusts of the usual size. */
  readonly capacity: number;
  /** For a service: the part of new clients who would come for it, were every service offered. */
  readonly part: number;
}
export function trustTeam(c: Catalog, { line, route }: BusinessTerms, s: GameState, markets: MarketModel | null): TrustTeam {
  const q = c.config.trust, module = trustModules.find((m) => m === line) ?? null, { team } = q, { prices } = s.staff, officers = Math.max(team.minimum, 'producers' in route ? route.producers : 0);
  if (module) return { family: 'trust', module, officers: 0, people: 0, payroll: 0, running: round(q.moduleCost * prices), capacity: 0, part: module === 'collective' ? 0 : q.mix[module][0] };
  return { family: 'trust', module, officers, people: officers * (1 + team.supportRatio + team.managerRatio), payroll: payrollOf(c, s, markets, team, officers), running: round(team.fixed * (route.mode === 'partner' ? c.config.service.partnerCost : 1) * prices) + c.config.service.sharedCents + round(q.controlCost * prices), capacity: officers * team.capacity, part: q.mix.personal[0] };
}
