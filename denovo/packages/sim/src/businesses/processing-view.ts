/**
 * A processor for other banks as its own screen shows it (12 §3, ID 40; Stage 35, E12): who asks and on what contract, who is
 * served, converted or leaving, how full its platform is and how far its people reach, its last outage and what it cost, what the bank
 * charges it for people and platform beside the three prices that charge is held to, and its months, with what clients pay apart from
 * that charge. Every figure is the desk's own record or its own arithmetic. Reads alone: nothing of it is saved. Money in cents.
 */
import type { BusinessCase, BusinessTerms, ControlMode, ServicesPaper, ServicesPolicy } from '@denovo/config';
import { servicesMarket } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { roundHalfAway as round } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import type { GameState } from '../game/state';
import type { MarketModel } from '../markets/model';
import { bookOf, handedTo, servicesTaken, wageOf, type Close, type Desk } from './data-services';
import { converting, live, peopleFor, raised, work, type Cause } from './data-services-book';
import { marginOf, servicesView } from './data-services-economics';
import { DESK_ENDING, DESK_OVER } from './desk-bar';

export interface ProcessingRequest {
  /** The contract word for word, as it would be signed. */
  readonly paper: ServicesPaper;
  /** The size of the bank that asks, and whether it follows a hired team. */
  readonly assets: number;
  readonly follows: boolean;
  /** What its first month would bill. */
  readonly bill: number;
  readonly months: number;
  readonly conversion: number;
  readonly fits: boolean;
}
export interface ProcessingClient {
  readonly client: number;
  readonly stands: 'converting' | 'live' | 'leaving' | 'gone';
  readonly accounts: number;
  /** The price of an account a month as it is now, and what the last month billed it. */
  readonly price: number;
  readonly billed: number;
  /** Months of its conversion still to work, and how often it slipped. */
  readonly left: number;
  readonly slips: number;
  readonly live: number | null;
  /** The month its term ends, and the last it is served where it leaves, with why. */
  readonly term: number | null;
  readonly leaves: { readonly month: number; readonly cause: Cause } | null;
  readonly held: number;
  readonly owes: number;
}
export interface ProcessingMonth {
  readonly record: Omit<Close, 'book' | 'offers' | 'input' | 'lines'>;
  /** What clients were billed less credits, with fees for leaving; the company's own costs; and the bank's charge. */
  readonly clients: number;
  readonly costs: number;
  readonly charge: number;
  readonly result: number;
}
export interface ProcessingShortage {
  /** The most people its terms let it have, and how many the work signed for calls for. */
  readonly people: number;
  readonly needs: number;
  /** Clients still not brought over at the end of the months played, and the month all of them are served with people enough: null where that is later still. */
  readonly stuck: number;
  readonly served: number | null;
  /** The first month accounts wait, and how many. */
  readonly waits: { readonly month: number; readonly accounts: number } | null;
}
export interface ProcessingView {
  readonly family: 'processing';
  readonly id: number;
  readonly line: string;
  readonly winding: boolean;
  readonly stopped: boolean;
  readonly closed: string | null;
  /** Contracts signed for the month that a closing signed beside them drops. */
  readonly dropped: number;
  readonly policy: ServicesPolicy;
  readonly handed: Readonly<Record<ControlMode, ServicesPolicy>>;
  readonly requests: readonly ProcessingRequest[];
  readonly clients: readonly ProcessingClient[];
  /** Accounts its platform holds, with room on its way; what is spoken for; and how many its people could serve in the last month. */
  readonly platform: { readonly accounts: number; readonly spoken: number; readonly steps: number; readonly building: readonly number[]; readonly size: number; readonly lag: number; readonly setup: number; readonly monthly: number };
  readonly team: { readonly people: number; readonly joining: readonly { readonly month: number; readonly people: number }[]; readonly carry: number; readonly wage: number; readonly needs: number };
  /** What the people it may have by its terms leave undone of the work signed for; null where they are enough for it. */
  readonly short: ProcessingShortage | null;
  /** The last outage of those kept. */
  readonly outage: { readonly month: number; readonly hours: number; readonly credit: number; readonly repair: number } | null;
  /** A shared person's month: the market's price, that of the opening raised, what one costs the bank, the most the agreement allows, and what is billed. */
  readonly affiliate: { readonly market: number; readonly raised: number; readonly cost: number; readonly most: number; readonly billed: number; readonly agreed: number; readonly platform: number; readonly platformMost: number; readonly charge: number; readonly lent: number; readonly owed: number; readonly takenBack: number };
  /** One client's part of what is billed. */
  readonly largest: { readonly client: number; readonly share: number } | null;
  readonly owes: number;
  readonly months: readonly ProcessingMonth[];
}

const KEPT = 2 * MONTHS_PER_YEAR, PLAYED = 3 * MONTHS_PER_YEAR;
function monthOfDesk({ book: _book, offers: _offers, input: _input, lines: _lines, ...record }: Close): ProcessingMonth {
  const m = marginOf(record as Close), clients = m.revenue - m.credits;
  return { record, clients, costs: m.direct, charge: m.charge, result: m.margin - m.charge };
}

/**
 * The desk's own month (`work`) played on from its last close on one bound of people, with nobody new signed and nothing drawn: as a
 * forecast has it, and no game is touched. It stops nowhere for want of cash or capital, which other parts of the page tell.
 */
function playOn(c: Catalog, d: Desk, last: Close, people: number) {
  const policy: ServicesPolicy = { ...d.policy, people: d.policy.mode === 'manual' ? people : d.policy.people, most: people };
  let book = last.book, waits: ProcessingShortage['waits'] = null, served: number | null = null;
  for (let month = last.month + 1; month <= last.month + PLAYED; month++) {
    const r = work(c.config, book, { ...last.input, month, policy, reason: '', papers: [], step: false, stop: [], launch: 0, first: false, draws: null });
    book = r.book;
    if (r.queue > 0 && !waits) waits = { month, accounts: r.queue };
    if (served === null && book.clients.every((x) => x.gone !== null || live(x, month))) served = month;
  }
  return { waits, served, stuck: book.clients.filter(converting).length };
}
function shortageOf(c: Catalog, d: Desk, needs: number): ProcessingShortage | null {
  const last = d.history.at(-1), people = d.policy.mode === 'manual' ? d.policy.people : d.policy.most;
  if (!last || d.exit !== undefined || people >= needs) return null;
  const { waits, stuck } = playOn(c, d, last, people);
  return waits || stuck > 0 ? { people, needs, stuck, served: playOn(c, d, last, needs).served, waits } : null;
}

export function processingDetail(c: Catalog, s: GameState, b: BusinessCase, markets: MarketModel | null): ProcessingView | null {
  const d: Desk | undefined = s.entityBooks?.dataServices?.find((x) => x.id === b.id), t = b.terms.dataServices, q = c.config.dataServices, month = s.meta.monthIndex;
  if (!d || !t) return null;
  const all = servicesView({ catalog: c, markets }, s, b, d), book = bookOf(d), h = d.history.at(-1), mode = (to: ControlMode) => handedTo(d, to), { capacity: room, affiliate: a } = all, signed = month - b.signed, { prices } = s.staff;
  const up = (v: number) => raised(q, v, signed), outage = d.history.slice(-KEPT).findLast((x) => x.hours > 0), biggest = [...all.clients].sort((x, y) => y.share - x.share)[0];
  const needs = peopleFor(q, book.clients.reduce((n, x) => n + (live(x, month) ? x.accounts : 0), 0), book.clients.filter(converting).length);
  const cost = a && a.has.people > 0 ? round(a.has.pay / a.has.people) : 0, market = servicesMarket(q, prices), most = up(t.person), opened = up(q.affiliate.person);
  return {
    family: 'processing', id: b.id, line: b.terms.line, winding: d.exit !== undefined || b.status === 'runoff', stopped: b.status === 'suspended',
    closed: d.completed !== undefined ? DESK_OVER : d.exit !== undefined ? DESK_ENDING : servicesTaken(s, d), dropped: b.pending === 'runoff' ? (d.pending?.signs?.length ?? 0) : 0,
    policy: { ...d.policy }, handed: { manual: mode('manual'), policy: mode('policy'), delegated: mode('delegated') },
    requests: all.requests.map((x) => ({
      paper: { client: x.client, accounts: x.accounts, transactions: x.transactions, price: x.price, minimum: x.minimum, term: x.term, notice: x.notice, target: x.target, deposit: x.deposit, approved: true as const },
      assets: x.assets, follows: x.portable, bill: Math.max(x.minimum, x.accounts * x.price), months: x.months, conversion: x.conversion, fits: x.fits,
    })),
    clients: all.clients.map((x) => ({
      client: x.client, stands: x.gone !== null ? 'gone' : converting(x) ? 'converting' : x.leaves ? 'leaving' : live(x, month) ? 'live' : 'converting', accounts: x.volume || x.accounts, price: raised(q, x.price, x.live === null ? 0 : month - x.live),
      billed: h?.lines.find((l) => l.client === x.client)?.gross ?? 0, left: x.left, slips: x.slips, live: x.live, term: x.live === null ? null : x.live + (Math.floor(Math.max(0, month - x.live) / x.term) + 1) * x.term, leaves: x.leaves, held: x.held, owes: x.bills.reduce((n, y) => n + y.amount, 0),
    })),
    platform: { accounts: room.accounts, spoken: room.spoken, steps: room.steps, building: room.building, size: q.platform.accounts, lag: q.platform.lag, setup: round(q.platform.setup * prices), monthly: round(q.platform.step * prices) },
    team: { people: book.people, joining: book.hires.map((x) => ({ month: x.due, people: x.people })), carry: room.carry, wage: wageOf({ catalog: c, markets }, s), needs }, short: shortageOf(c, d, needs),
    outage: outage ? { month: outage.month, hours: outage.hours, credit: outage.credit, repair: outage.costs.repair } : null,
    affiliate: { market: market.person, raised: opened, cost, most, billed: Math.min(most, Math.max(opened, market.person, cost)), agreed: t.people, platform: a?.now.platform ?? 0, platformMost: up(t.platform), charge: a?.now.charge ?? 0, lent: a?.now.lent ?? 0, owed: a?.owed ?? 0, takenBack: a?.takenBack ?? 0 },
    largest: biggest && biggest.share > 0 ? { client: biggest.client, share: biggest.share } : null, owes: all.debts, months: d.history.slice(-KEPT).map(monthOfDesk),
  };
}

export interface ProcessingTeam {
  readonly family: 'processing';
  readonly people: number;
  readonly payroll: number;
  /** The platform before any step of room, a month; one step of room, once and a month; and the accounts it holds. */
  readonly platform: number;
  readonly step: number;
  readonly room: number;
  readonly each: number;
  /** What the bank may charge a month at the prices of the agreement. */
  readonly charge: number;
}
export function processingTeam(c: Catalog, { route, dataServices: t }: BusinessTerms, s: GameState, markets: MarketModel | null): ProcessingTeam {
  const q = c.config.dataServices, people = 'producers' in route ? route.producers : 0, { prices } = s.staff;
  return { family: 'processing', people, payroll: people * wageOf({ catalog: c, markets }, s), platform: round(q.platform.monthly * prices), step: round(q.platform.step * prices), room: q.platform.accounts, each: q.people.accounts, charge: t ? t.people * t.person + t.platform : 0 };
}
