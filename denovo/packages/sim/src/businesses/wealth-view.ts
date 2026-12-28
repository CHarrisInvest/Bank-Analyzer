/**
 * An investment program, an adviser or a broker-dealer as its own screen shows it (12 §4.4; Stage 35, E7 and E8): its clients and
 * whose books their assets are on, what moved those, how clients think of it, the services of its brokerage agreement and what each
 * came to, and its months beside each other. Every figure is the desk's own record, or read where the month reads it. Reads alone:
 * nothing in the month reads this file, and nothing of it is saved. Money in cents.
 */
import { asOf } from './agreement';
import { brokerProgram, BROKER_SERVICES, type BrokeragePolicy, type BrokerService, type BusinessCase, type BusinessTerms } from '@denovo/config';
import { kindOfSegment } from '../game/customers';
import type { Catalog } from '../bank/catalog';
import { CUSTOMER_KINDS } from '@denovo/config';
import { roundHalfAway as round } from '../core/money';
import type { GameState } from '../game/state';
import type { MarketModel } from '../markets/model';
import { commissioning } from './brokerage';
import { dealerStanding } from './dealer';
import { deliveryOf, type DeliveryView } from './delivery-view';
import { clientMonths, handing, payrollOf, slumpOf, type ClientMonth, type Handing, type Slump } from './client-months';
import type { Desk, ServiceClose } from './service';
import { spanOf, type AssetFlows } from './trust-view';
import { providerDue } from './wealth';
import { termsByHand } from './who-decides';

export interface WealthClients {
  /** How their assets are looked after: `delivered` accounts came over from the outside broker. */
  readonly product: 'managed' | 'fund' | 'model' | 'delivered' | 'deliveredSweep';
  readonly clients: number;
  readonly held: number;
  readonly fees: number;
}
export interface ServiceState {
  readonly service: BrokerService;
  /** Whether it is offered to clients now. */
  readonly live: boolean;
  /** The month it starts, where nothing interrupts its preparation; null once it is offered. */
  readonly ready: number | null;
  /** The part of clients expected to take it up. */
  readonly adoption: number;
}
type Rests = 'stopped' | 'closing' | null;
const restsOf = (b: BusinessCase, d: Desk): Rests => (d.exit !== undefined || b.status === 'runoff' ? 'closing' : b.status === 'suspended' ? 'stopped' : null);
export interface BrokerageView {
  readonly policy: BrokeragePolicy;
  /** What the last month ran on: a rule may keep it closer than it is set. */
  readonly ran: BrokeragePolicy | null;
  readonly rests: Rests;
  /** The most a rule pays on clients' cash in the coming month. */
  readonly cap: number;
  readonly services: readonly ServiceState[];
  /** At the last close; null before the first. */
  readonly book: {
    readonly cash: number; readonly sweep: number; readonly insured: number; readonly uninsured: number;
    readonly securities: number; readonly managed: number; readonly crypto: number; readonly annuities: number; readonly unsettled: number;
    /** Lent on margin by whoever carries the accounts, and lent by the bank against securities pledged to it. */
    readonly margin: number; readonly credit: number; readonly line: number; readonly pledged: number;
    readonly trades: number; readonly options: number; readonly calls: number; readonly halted: boolean;
  } | null;
  /** Whether the bank may take the sweep deposits: they count as brokered. */
  readonly sweepOpen: boolean;
  /** Clients who are the bank's customers too, and what they hold there in deposits of the same ownership. */
  readonly linked: {
    readonly clients: number;
    /** The figure the last month went by; null where it had none, and took nothing of theirs for insured. */
    readonly used: number | null;
    /** What the bank's own books show such a customer to hold at the last close; null where it has none. */
    readonly holds: number | null;
    /** Recorded for the coming month already. */
    readonly recorded: number | null;
    /** Why the record cannot be made; null where it can. */
    readonly why: 'none' | 'closing' | null;
  };
}
export interface DealerView {
  /** Its net capital under the securities regulator's rule, at the last close. */
  readonly capital: { readonly equity: number; readonly deductions: number; readonly net: number; readonly required: number; readonly excess: number; readonly cash: number } | null;
  readonly clearing: string;
  readonly membership: { readonly due: number; readonly granted: boolean | null } | null;
  /** Of the last month: lent, repaid, lost and won back on margin; clients' own money and securities, which are never the company's. */
  readonly flows: { readonly draw: number; readonly repaid: number; readonly interest: number; readonly charged: number; readonly recovered: number; readonly segregated: number; readonly custody: number; readonly external: number; readonly sweep: number; readonly pending: number } | null;
  readonly delivery: DeliveryView;
}
export interface WealthView {
  readonly family: 'wealth';
  readonly id: number;
  readonly line: string;
  readonly winding: boolean;
  /** Why its clients are billed nothing and no service runs: the business is stopped, or it closes. */
  readonly rests: Rests;
  /** The outside broker that serves the clients, with the bank's part of what they pay; null where the business serves them itself. */
  readonly partner: { readonly name: string; readonly share: number } | null;
  readonly advisers: { readonly there: number; readonly left: number | null; readonly joins: number | null };
  readonly clients: readonly WealthClients[];
  /** What the largest clients have of the assets. */
  readonly large: number;
  readonly flows: { readonly last: AssetFlows; readonly year: AssetFlows } | null;
  /** How clients think of it, of 100, against where nobody complains; what a month in twenty would. */
  readonly score: { readonly now: number; readonly neutral: number; readonly complaints: number } | null;
  readonly terms: { readonly schedule: 'tiered' | 'blended'; readonly equity: number; readonly fund: number; readonly model: number; readonly expires: number };
  /** The month its funds and models are open to new clients. */
  readonly fundsFrom: number | null;
  readonly price: number;
  readonly owed: number;
  readonly atRisk: number;
  readonly slump: Slump;
  /** The outside broker looks at the clients once, and leaves where they hold too little: when, the least, and what they hold; null where the agreement has no such look, or it is past. */
  readonly look: { readonly month: number; readonly least: number; readonly held: number; readonly leaves: boolean } | null;
  readonly brokerage: BrokerageView | null;
  readonly dealer: DealerView | null;
  readonly handing: Handing;
  readonly months: readonly ClientMonth[];
}

const sum = <T>(xs: readonly T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0);
type Row = NonNullable<ServiceClose['wealth']>['rows'][number];

function wealthFlows(rows: readonly Row[]): AssetFlows {
  // An account brought over in kind is new money once: what it was booked with is in `additions`.
  const [opening, joined, added, paid, withdrawn, left, market, ending] = [sum(rows, (r) => r.opening), sum(rows, (r) => r.additions), sum(rows, (r) => r.contribution), sum(rows, (r) => r.distribution), sum(rows, (r) => r.withdrawal), sum(rows, (r) => r.departed + r.transfer), sum(rows, (r) => r.stock + r.bond), sum(rows, (r) => r.ending)];
  return { opening, joined, added, paid, withdrawn, left, market, ending, spent: opening + joined + added - paid - withdrawn - left + market - ending };
}

/** What one of the bank's wealthy households holds in deposits there, on its books at the last close: what the record of a linked client is made of. */
export function heldAtBank(c: Catalog, s: GameState): number | null {
  const kind = CUSTOMER_KINDS.indexOf('wealth'), kinds = kindOfSegment(c), width = c.depositSegments.length, count = Number(s.customers.count[kind]);
  const all = c.deposits.reduce((n, p, i) => n + (p.source === 'customers' ? sum([...kinds.keys()].filter((k) => kinds[k] === kind), (k) => Number(s.bank.deposits.segmentBalance[i * width + k])) : 0), 0);
  return count >= 1 ? round(all / count) : null;
}

function brokerageOf(c: Catalog, s: GameState, b: BusinessCase, d: Desk): BrokerageView | null {
  const program = brokerProgram(b.terms.wealth), h = d.history.at(-1), w = h?.wealth, r = w?.broker, month = s.meta.monthIndex;
  if (!program || !d.brokerage) return null;
  const worked = (w?.inputs.broker?.operating ?? 0) + Number(!!r?.enabled), plan = commissioning(c.config, program, d.paid), sweeps = !!program.sweep;
  // A service is prepared in months the desk has worked, and it works from the month its people come.
  const due = d.hires.filter((x) => x.team.producers > 0).map((x) => x.due), { producerMonths, staffMonths } = c.config.staffing.hiring;
  const rests = restsOf(b, d);
  const from = d.team.producers >= c.config.service.pools.wealth.minimum ? month : due.length ? Math.max(month, ...due) : month + (b.terms.route.mode === 'liftout' ? staffMonths : producerMonths);
  return {
    policy: { ...(termsByHand(s, d).brokerage ?? d.brokerage) }, ran: r ? { ...r.policy } : null, cap: (w?.inputs.broker?.sofr ?? 0) * c.config.brokerage.competition,
    rests, services: BROKER_SERVICES.flatMap((service) => {
      const at = plan.find((x) => x.product === service), live = !!r?.live.some((x) => x.product === service);
      return at ? [{ service, live, ready: live || rests ? null : from + Math.max(0, at.ready - d.paid - 1 - worked), adoption: at.adoption }] : [];
    }),
    book: r ? { cash: r.cash, sweep: r.sweep, insured: r.insured, uninsured: r.uninsured, securities: r.equities, managed: r.robo, crypto: r.crypto, annuities: r.annuity, unsettled: r.pending, margin: r.margin, credit: h?.custody?.debt ?? 0, line: r.limit, pledged: r.bankPledge, trades: r.trades, options: r.options, calls: r.bankCalls + r.dealerCalls, halted: r.halt } : null,
    sweepOpen: w?.inputs.broker?.eligible ?? true,
    linked: { clients: w?.linked ?? 0, used: w?.inputs.broker?.existing ?? null, holds: heldAtBank(c, s), recorded: d.ownership ? d.ownership.existing : null, why: !sweeps ? 'none' : d.exit !== undefined ? 'closing' : null },
  };
}
function dealerOf(c: Catalog, s: GameState, b: BusinessCase, d: Desk): DealerView | null {
  const dealer = b.terms.wealth?.dealer, h = d.history.at(-1), f = h?.dealer, review = b.reviews.find((x) => x.kind === 'finra');
  if (!dealer) return null;
  return {
    capital: dealerStanding(c, s, b.id), clearing: dealer.clearing, membership: review ? { due: review.due, granted: review.granted } : null,
    flows: f ? { draw: f.draw, repaid: f.paid, interest: f.interest, charged: f.charged, recovered: f.recovered, segregated: f.segregated, custody: f.custody, external: f.external, sweep: f.sweep, pending: f.pending } : null,
    delivery: deliveryOf(s, b, d),
  };
}

/** Null where it is not set up yet. */
export function wealthDetail(c: Catalog, s: GameState, b: BusinessCase): WealthView | null {
  const d = s.entityBooks?.services?.desks.find((x) => x.id === b.id), t = b.terms.wealth;
  if (!d || !t) return null;
  const { route } = b.terms, h = d.history.at(-1), w = h?.wealth, rows = w?.rows ?? [], month = s.meta.monthIndex, year = d.history.slice(-12).flatMap((x) => (x.wealth ? [wealthFlows(x.wealth.rows)] : []));
  const total = w?.total ?? 0, review = t.network?.review, looks = review && d.paid + review.afterMonths + 1, opens = d.paid + c.config.authority.shortMonths;
  return {
    family: 'wealth', id: b.id, line: b.terms.line, winding: d.exit !== undefined || b.status === 'runoff', rests: restsOf(b, d), partner: route.mode === 'partner' ? { name: route.counterparty, share: route.bankShare } : null,
    advisers: { there: d.team.producers, left: w?.inputs.departure ? (d.departed ?? null) : null, joins: d.hires.filter((x) => x.team.producers > 0).map((x) => x.due).sort((x, y) => x - y)[0] ?? null },
    clients: (['managed', 'fund', 'model', 'delivered', 'deliveredSweep'] as const).flatMap((product) => {
      const own = rows.filter((r) => r.product === product);
      return own.length ? [{ product, clients: sum(own, (r) => r.accounts), held: sum(own, (r) => r.ending), fees: sum(own, (r) => r.gross) }] : [];
    }),
    large: total > 0 ? sum(rows.filter((r) => r.ticket > 1), (r) => r.ending) / total : 0,
    flows: year.length > 0 ? { last: wealthFlows(rows), year: spanOf(year) } : null,
    score: w ? { now: w.score, neutral: c.config.satisfaction.neutral, complaints: w.complaints } : null,
    terms: { schedule: t.schedule, equity: t.equity, fund: t.fund, model: t.model, expires: asOf(t, b).expires }, fundsFrom: t.fund + t.model > 0 && month < opens && b.status === 'effective' && d.exit === undefined ? opens : null, price: c.config.service.pricing[d.policy.pricing],
    owed: w?.claim ?? 0, atRisk: w?.attrition ?? 0, slump: slumpOf(c, w?.broker ? w.broker.equities + w.broker.pending : total, w?.broker ? 1 : t.equity),
    look: review && looks !== undefined && month <= looks ? { month: looks, least: review.minimumAssets, held: w?.providerAssets ?? 0, leaves: providerDue(s, b) } : null,
    brokerage: brokerageOf(c, s, b, d), dealer: dealerOf(c, s, b, d),
    handing: handing(s, b, d, 'wealthTransfer', w?.accounts ?? 0, c.config.trust.referralCost), months: clientMonths(d),
  };
}

/** What the people of a launch cost and what the business then spends whoever comes, at the pay and the prices of today. */
export interface WealthTeam {
  readonly family: 'wealth';
  readonly advisers: number;
  readonly people: number;
  readonly payroll: number;
  readonly running: number;
  /** The clients it can serve at full pace, counted as so many of the usual size. */
  readonly capacity: number;
  /** Whether an outside broker's people serve the clients, and the bank hires nobody. */
  readonly outside: boolean;
  /** The services in the agreement, each with the months its people work before it is offered, and what looking after each costs a month. */
  readonly services: readonly { readonly service: BrokerService; readonly months: number }[];
  readonly oversight: number;
}
export function wealthTeam(c: Catalog, { line, route, wealth }: BusinessTerms, s: GameState, markets: MarketModel | null): WealthTeam {
  const { service, wealth: q, brokerage } = c.config, pool = service.pools.wealth, { prices } = s.staff, program = brokerProgram(wealth), partner = route.mode === 'partner';
  // With services of its own a program is worked by the bank's people too, beside the outside broker.
  const outside = partner && !program, advisers = outside ? 0 : Math.max(pool.minimum, 'producers' in route ? route.producers : 0), reviews = partner ? q.networkReview : q.review + q.administration * (Number(!!wealth?.fund) + Number(!!wealth?.model));
  return {
    family: 'wealth', advisers, people: advisers * (1 + pool.supportRatio + pool.managerRatio), payroll: payrollOf(c, s, markets, pool, advisers), outside,
    running: round(pool.fixed * (partner ? service.partnerCost : 1) * prices) + service.sharedCents + round(reviews * prices),
    capacity: outside ? service.partnerCapacity : Math.min(line === 'networking' ? service.partnerCapacity : Infinity, advisers * pool.capacity),
    services: program ? commissioning(c.config, program, 0).map((x) => ({ service: x.product, months: x.ready - 1 })) : [], oversight: round(brokerage.oversight * prices),
  };
}
