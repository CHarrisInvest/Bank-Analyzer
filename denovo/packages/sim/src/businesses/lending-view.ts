/**
 * The three lending lines that sell what they make, or look after what others own, as their own screens show them (12 §4.3 and 07
 * §§13 and 17; Stage 35, E4): mortgage banking, mortgage servicing and guaranteed lending. The terms each works on and why no
 * order is open, what each way of selling brings, what moved its loans and its rights, and its months beside each other. Every
 * figure is the desk's own record, or its own arithmetic on the market of the last close. Reads alone: nothing in the month reads
 * this file, and nothing of it is saved. Money in cents.
 */
import type { BusinessCase, BusinessTerms, ControlMode, DeskPolicy, MortgageMonth, SbaDesk, SbaMonth, Servicer, ServicingMonth } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { classTotal } from '../bank/measures';
import { roundHalfAway as round } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { APPROVAL, loanAddable } from '../game/programs';
import type { GameState } from '../game/state';
import { past } from '../macro/state';
import { executionPrice, mortgageBar } from './mortgage';
import { guaranteedBar } from './sba';
import { programs, quote, seven, terms as guaranteeOf } from './sba-economics';
import { servicingBar } from './servicing';
import { arrears, fixed, strip } from './servicing-economics';

const KEPT_MONTHS = 2 * MONTHS_PER_YEAR;
/** A month of a desk: its own record, and what it earned and cost by itself. What its loans earn the bank as loans is left out. */
export interface LendingMonth<H> {
  readonly record: H;
  readonly income: number;
  readonly costs: number;
  readonly result: number;
}
const monthOf = <H>(record: H, income: number, costs: number): LendingMonth<H> => ({ record, income, costs, result: income - costs });

/** What a desk makes of itself, whatever it lends. */
interface DeskView<P, H> {
  readonly id: number;
  readonly line: string;
  /** An outside company does the work. */
  readonly partner: boolean;
  readonly winding: boolean;
  /** The area whose mode decides on it, and that mode as it stands for the coming month. */
  readonly follows: 'mortgageSales' | 'loanPricing';
  readonly mode: ControlMode;
  readonly policy: P;
  /** Why its terms cannot be changed now; null where they can. */
  readonly closed: string | null;
  /** Teams or people at work, what its agreement asks for, and the month those hired start in. */
  readonly seats: number;
  readonly wanted: number;
  readonly joins: number | null;
  readonly months: readonly LendingMonth<H>[];
}

export type MortgageRoute = DeskPolicy['execution'];
export type MortgageChannel = DeskPolicy['channel'];
export interface MortgageView extends DeskView<DeskPolicy, MortgageMonth> {
  readonly family: 'mortgage';
  readonly product: string;
  readonly agency: 'aggregator' | 'gse' | 'ginnie';
  /** Why it cannot buy loans from other lenders in the coming month; null where it can. */
  readonly buying: string | null;
  /** The largest loan it reckons with, and how many files one of its people sees to in a month. */
  readonly ticket: number;
  readonly files: number;
  readonly most: number;
  /** Each way of selling open to it: what a loan brings over what an investor pays for it with the servicing, of its size. */
  readonly routes: readonly { readonly route: MortgageRoute; readonly over: number; readonly guarantee: number }[];
  /** Each door loans come in by: what one costs to see through, and why it is closed to the desk. */
  readonly channels: readonly { readonly channel: MortgageChannel; readonly each: number; readonly why: string | null }[];
  /** The rate on 30-year mortgages at the last close, and how far it has fallen in a year. */
  readonly rate: number;
  readonly fall: number;
  /** The share of these loans the bank sells, and of those sold the share sold forward (Lending, Loan sales): as set by hand, or as whoever decides had it in the last month. */
  readonly sold: number;
  readonly forward: number;
  /** Buyers leave the weakest of these loans to the bank, whatever share it sells. */
  readonly leaves: boolean;
  /** Sold into Ginnie Mae securities and still to be bought back where the first payments are missed, and the month the first of them are past that. */
  readonly answers: { readonly par: number; readonly until: number } | null;
  /** What an issuer must be worth, and what the bank is. */
  readonly issuer: { readonly needs: number; readonly has: number } | null;
}

export interface RightsGroup {
  readonly kind: 'conventional' | 'government' | 'contract';
  readonly loans: number;
  readonly owed: number;
  readonly late: number;
  /** What the rights to them are carried at and worth, cents; nothing for loans served by contract. */
  readonly right: number;
  readonly worth: number;
  readonly life: number;
  readonly coupon: number;
}
export interface ServicingView extends DeskView<Servicer['policy'], ServicingMonth> {
  readonly family: 'servicing';
  readonly government: boolean;
  readonly fairValue: boolean;
  /** An office of the holding company works for outside owners alone. */
  readonly office: boolean;
  /** Why no contract can be taken now, and why its loans cannot be handed to a successor; null where they can. */
  readonly contracts: string | null;
  readonly handing: string | null;
  readonly transferCost: number;
  readonly ticket: number;
  /** Loans it can carry at full pace, and what one is owed on average. */
  readonly carries: number;
  readonly groups: readonly RightsGroup[];
  /** What the rights would be worth with every interest rate moved by so much, at once. */
  readonly rates: readonly { readonly move: number; readonly worth: number }[];
  /** Paid for borrowers who are behind, by the month it comes back. */
  readonly due: readonly { readonly month: number; readonly amount: number }[];
}

export interface GuaranteedView extends DeskView<SbaDesk['policy'], SbaMonth> {
  readonly family: 'guaranteed';
  readonly handing: string | null;
  readonly transferCost: number;
  /** Whether the bank may make loans under each program, and makes them. */
  readonly programs: readonly { readonly id: string; readonly approved: 'held' | 'applied' | 'none' | null; readonly offered: boolean }[];
  /** Loans made in the last twelve months, and how many it takes, with months of approval, to be trusted to approve them itself. */
  readonly track: { readonly files: number; readonly needs: number; readonly months: number; readonly window: number };
  /** It approves its own loans, and may sell their guaranteed parts. */
  readonly trusted: boolean;
  readonly sells: boolean;
  /** An ordinary loan: what of it is guaranteed, and what a buyer pays today at each fee kept: the price over the part sold, and the right to the fee kept, shares of it. */
  readonly loan: { readonly size: number; readonly covered: number };
  readonly prices: readonly { readonly fee: number; readonly premium: number; readonly right: number }[];
  readonly leastFee: number;
  readonly mostFee: number;
}
export type LendingDeskView = MortgageView | ServicingView | GuaranteedView;

const peopleOf = (route: BusinessTerms['route']): number => ('producers' in route ? route.producers : 1);
const kept = <H>(history: readonly H[]): readonly H[] => history.slice(-KEPT_MONTHS);

export function mortgageDetail(c: Catalog, s: GameState, b: BusinessCase): MortgageView | null {
  const d = s.mortgages?.find((x) => x.id === b.id), t = b.terms.mortgage, q = c.config.mortgage, last = d?.history.at(-1);
  if (!d || !t) return null;
  const p = c.loans.findIndex((x) => x.id === t.product), partner = b.terms.route.mode === 'partner', base = executionPrice(q, 'aggregator').adjustment;
  const routes: readonly MortgageRoute[] = t.agency === 'gse' ? ['aggregator', 'cash', 'swap'] : t.agency === 'ginnie' ? ['aggregator', 'ginnie'] : ['aggregator'];
  const buys = { ...d.policy, channel: 'correspondent' as const }, rate = s.rates.mortgage30y, pools = d.pools.reduce((n, x) => n + x.par, 0);
  const issued = (s.mortgages ?? []).reduce((n, one) => n + one.pools.reduce((v, x) => v + x.par, 0), 0) + (s.entityBooks?.servicing ?? []).reduce((n, one) => n + one.cohorts.reduce((v, x) => v + (x.ginnie ? x.par : 0), 0), 0);
  return {
    family: 'mortgage', id: b.id, line: b.terms.line, partner, winding: b.status === 'runoff', follows: 'mortgageSales', mode: s.settings.modes.mortgageSales,
    policy: d.policy, closed: mortgageBar(c, s, d, { policy: { ...d.policy, channel: 'retail', execution: 'aggregator' } }), seats: d.processors, wanted: d.policy.processors, joins: d.change && d.change.target > d.processors ? d.change.due : null,
    product: t.product, agency: t.agency, buying: mortgageBar(c, s, d, { policy: buys, purchase: 1 }), ticket: q.ticket, files: q.files, most: q.files * d.policy.processors * q.ticket,
    leaves: (c.loanSale[p]?.tiers ?? c.tiers) < c.tiers, routes: routes.map((route) => { const x = executionPrice(q, route); return { route, over: x.adjustment - base, guarantee: route === 'aggregator' ? 0 : x.guarantee }; }),
    channels: (['retail', 'direct', 'broker', 'correspondent'] as const).map((channel) => ({ channel, each: q[channel], why: channel === 'correspondent' && partner ? mortgageBar(c, s, { ...d, pending: undefined }, { policy: buys }) : null })),
    rate, fall: s.macro ? past(c.macro.layout, s.macro, c.macro.layout.at.mortgage30y, MONTHS_PER_YEAR) - rate : 0,
    ...(s.settings.modes.mortgageSales === 'manual' || !last ? { sold: Number(s.settings.loanSales.mortgageShare[p]), forward: s.settings.mortgageForwardShare } : { sold: last.sell, forward: last.forwardShare }),
    answers: pools > 0 ? { par: pools, until: Math.min(...d.pools.map((x) => x.due)) } : null,
    issuer: t.agency === 'ginnie' ? { needs: q.issuerBase + round(q.issuerShare * issued), has: classTotal(c, s.bank.ledger.balances, 'equity') } : null,
    months: kept(d.history).map((h) => monthOf(h, h.gain - h.marked + h.tba + h.interest - h.loss - h.partner, h.expense + h.commission)),
  };
}

const MOVES = [-0.02, -0.01, 0, 0.01, 0.02] as const;
export function servicingDetail(c: Catalog, s: GameState, b: BusinessCase): ServicingView | null {
  const d = s.entityBooks?.servicing?.find((x) => x.id === b.id), t = b.terms.servicing, q = c.config.servicing;
  if (!d || !t) return null;
  const h = d.history.at(-1), own = d.cohorts.filter((x) => x.channel !== 'external'), partner = b.terms.route.mode === 'partner', ramp = 'rampMonths' in b.terms.route ? b.terms.route.rampMonths : 1;
  const group = (kind: RightsGroup['kind'], rows: readonly Servicer['cohorts'][number][]): RightsGroup | [] => {
    const sum = (f: (x: Servicer['cohorts'][number]) => number) => rows.reduce((n, x) => n + f(x), 0), owed = sum((x) => x.par), right = sum((x) => x.right);
    return owed > 0 ? { kind, loans: sum((x) => x.files), owed, late: sum(arrears), right, worth: sum((x) => x.value), life: right > 0 ? sum((x) => x.right * x.life) / right : 0, coupon: sum((x) => x.coupon * x.par) / owed } : [];
  };
  return {
    family: 'servicing', id: b.id, line: b.terms.line, partner, winding: b.status === 'runoff', follows: 'mortgageSales', mode: s.settings.modes.mortgageSales,
    policy: d.policy, closed: servicingBar(c, s, d, { policy: d.policy }), seats: d.seats, wanted: peopleOf(b.terms.route), joins: d.hire ?? null,
    government: t.government, fairValue: t.fairValue, office: b.terms.line === 'servicingOffice',
    contracts: servicingBar(c, s, d, { policy: { ...d.policy, limit: Number.MAX_SAFE_INTEGER }, contract: 1 }), handing: servicingBar(c, s, d, { transfer: true }), transferCost: round((h?.files ?? 0) * q.transfer), ticket: q.ticket,
    carries: Math.floor(d.seats * q.capacity * Math.min(1, Math.max(0, s.meta.monthIndex - d.paid) / ramp)),
    groups: [group('conventional', own.filter((x) => !x.ginnie)), group('government', own.filter((x) => x.ginnie)), group('contract', d.cohorts.filter((x) => x.channel === 'external'))].flat(),
    rates: own.length === 0 || !h ? [] : MOVES.map((move) => ({ move, worth: own.reduce((n, x) => n + strip(c, x, h.month - x.month, s.rates.mortgage30y + move, s.rates.sofr + move).value, 0) })),
    due: d.due, months: kept(d.history).map((x) => monthOf(x, x.fees + x.contractFees + x.float + x.ancillary + x.mark - x.amortization - x.impairment - x.loss - x.writtenOff, x.cost)),
  };
}

export function guaranteedDetail(c: Catalog, s: GameState, b: BusinessCase): GuaranteedView | null {
  const d = s.entityBooks?.sba?.find((x) => x.id === b.id), q = c.config.sba, h = d?.history.at(-1), loan = c.loans[seven(c)];
  if (!d || !loan) return null;
  const { status } = s.programs.approvals, { covered } = guaranteeOf(c, q.ticket);
  const approvalOf = (id: string) => {
    const gate = c.loans.find((x) => x.id === id)?.gates?.find((x) => x.kind === 'approval'), at = c.config.programs.approvals.findIndex((x) => x.id === gate?.value);
    return gate ? (status[at] === APPROVAL.held ? 'held' : status[at] === APPROVAL.applied ? 'applied' : 'none') : null;
  };
  return {
    family: 'guaranteed', id: b.id, line: b.terms.line, partner: b.terms.route.mode === 'partner', winding: b.status === 'runoff', follows: 'loanPricing', mode: s.settings.modes.loanPricing,
    policy: d.policy, closed: guaranteedBar(s, d, {}), seats: d.seats, wanted: peopleOf(b.terms.route), joins: d.hire ?? null,
    handing: guaranteedBar(s, d, { transfer: true }), transferCost: q.transfer,
    programs: programs.map((id) => { const p = c.loans.findIndex((x) => x.id === id); return { id, approved: approvalOf(id), offered: !!s.settings.loanOffered[p] && loanAddable(c, status, p) }; }),
    track: { files: d.history.slice(-q.window).reduce((n, x) => n + x.files, 0), needs: q.record, months: q.season, window: q.window }, trusted: h?.plp ?? false, sells: h?.secondary ?? false,
    loan: { size: q.ticket, covered },
    prices: [q.minimum, (q.minimum + q.maximum) / 2, q.maximum].map((fee) => { const x = quote(c, q.ticket, covered, 1, fee, q.referenceSpread, loan.term.months); return { fee, premium: x.rate, right: x.right / x.sold }; }),
    leastFee: q.minimum, mostFee: q.maximum,
    months: kept(d.history).map((x) => monthOf(x, x.gain + x.servicing - x.amortization, x.cost + x.annualFee)),
  };
}

/** What the people of a launch cost and can do on the terms as they are drafted. */
export interface LendingTeam {
  readonly family: 'lending';
  readonly kind: 'mortgage' | 'servicing' | 'guaranteed';
  readonly people: number;
  /** Loans a month, or loans in its care, at full pace, and what so many come to. */
  readonly loans: number;
  readonly amount: number;
  /** Paid a month for its people, and for systems and supervision, whatever it does. */
  readonly payroll: number;
  readonly running: number;
  /** Paid for each loan: as it is made, or a year for looking after it. */
  readonly each: number;
}
export function lendingTeam(c: Catalog, { route, line }: BusinessTerms): LendingTeam {
  const people = peopleOf(route), own = route.mode === 'partner' ? 0 : 1, { mortgage: m, servicing: v, sba: g } = c.config;
  if (line === 'sba') return { family: 'lending', kind: 'guaranteed', people, loans: people * g.files, amount: people * g.files * g.ticket, payroll: own * people * g.seat, running: own * g.platform, each: g.processing };
  if (line.startsWith('servicing')) return { family: 'lending', kind: 'servicing', people, loans: people * v.capacity, amount: people * v.capacity * v.ticket, payroll: own * people * v.seat, running: own * fixed(v, 0, 0), each: own ? v.performing : v.outsourced };
  return { family: 'lending', kind: 'mortgage', people, loans: people * m.files, amount: people * m.files * m.ticket, payroll: own * people * m.seat, running: own * m.fixed, each: m.retail };
}
