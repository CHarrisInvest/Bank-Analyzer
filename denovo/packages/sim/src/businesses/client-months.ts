/**
 * The months of a desk that serves clients for a fee (a trust department, an adviser, a broker-dealer, an insurance agency), side by
 * side, for the screens of their families (Stage 35, E7 and E8): its clients, what they paid, what it cost and what was left. Every
 * figure is the desk's own record of the month; the costs are those the month books for it (`settleServices`). Cents. Reads alone.
 */
import type { BusinessCase, ServiceTemplate } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { totalAssets } from '../bank/measures';
import { roundHalfAway as round } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { rolePay, wageIndexes } from '../game/staffing';
import type { GameState } from '../game/state';
import type { MarketModel } from '../markets/model';
import type { Desk, ServiceClose } from './service';
import { performance } from './trust';
import { clientsBusy, handoverBar } from './treasury';

export const KEPT_MONTHS = 2 * MONTHS_PER_YEAR;
export interface ClientMonth {
  readonly month: number;
  /** Clients, or policies of an agency: `won` less `lost` is what this moves by. */
  readonly clients: number;
  readonly won: number;
  readonly lost: number;
  /** What it looks after for them: assets, or yearly premium. */
  readonly held: number;
  /** What clients, or insurers for them, were billed; and what the desk kept of it, less what was never paid. */
  readonly billed: number;
  readonly kept: number;
  /** Salaries, severance and the part of the fees paid to its people. */
  readonly people: number;
  /** Systems, supervision and whatever else is paid whoever comes. */
  readonly office: number;
  /** What serving clients and winning them costs. */
  readonly work: number;
  /** Interest earned less losses, of a desk that lends its own money. */
  readonly lending: number;
  readonly result: number;
}
/** `bank`: a desk of the bank's own works on a platform its lines share, whose cost is no one line's. */
export function clientMonth(h: ServiceClose, bank: boolean): ClientMonth {
  const t = h.trust ?? h.wealth, a = h.agency, people = h.payroll + h.severance + h.payout, office = h.fixed + (bank ? 0 : h.shared) + h.step + h.termination + (t?.oversight ?? 0) + (a?.administration ?? 0), work = h.unitCost + (t?.referrals ?? 0) + (h.handoff?.cost ?? 0);
  const lending = h.dealer ? h.dealer.interest - h.dealer.charged + h.dealer.recovered : 0;
  return { month: h.month, clients: t?.accounts ?? a?.accounts ?? h.stock, won: t?.newClients ?? a?.admitted ?? h.won, lost: t?.lost ?? (a ? a.cancelled + a.lapsed + a.transferred : h.lost), held: t?.total ?? a?.premium ?? 0, billed: h.gross, kept: h.revenue, people, office, work, lending, result: h.revenue + lending - people - office - work };
}
/** The oldest first: as many as two years. */
export const clientMonths = (d: Pick<Desk, 'history' | 'bank'>): ClientMonth[] => d.history.slice(-KEPT_MONTHS).map((h) => clientMonth(h, d.bank));

/** Handing what clients are left to a successor, as things stand now. */
export interface Handing {
  readonly key: 'agencyTransfer' | 'trustTransfer' | 'wealthTransfer';
  /** Why it cannot be ordered; null where it can. */
  readonly why: string | null;
  readonly clients: number;
  /** What a successor is usually paid to take each of them, and all, cents. */
  readonly each: number;
  readonly cost: number;
}
/** What the example of an order is made out to: nobody a business deals with. */
const NOBODY = 'Nobody it deals with';
export function handing(s: GameState, b: BusinessCase, d: Desk, key: Handing['key'], clients: number, each: number): Handing {
  return { key, clients, each, cost: Math.ceil(clients) * each, why: clientsBusy(s, b, d) ?? handoverBar(s, b, d, NOBODY, key === 'agencyTransfer' ? 'agency' : 'assets') };
}

/** What a bad year for shares would take from client assets as they stand: the fall is that of the economy's adverse scenario. */
export interface Slump {
  readonly fall: number;
  readonly loss: number;
}
export function slumpOf(c: Catalog, held: number, inShares: number): Slump {
  const { equity } = c.config.outlook.scenarios.adverse;
  return { fall: -equity, loss: -performance(held, inShares, equity, 0).stock };
}

/** What a team of so many producers, with those who support and lead them, is paid a month today, as the month reckons it (`plan`): cents. */
export function payrollOf(c: Catalog, s: GameState, markets: MarketModel | null, t: Pick<ServiceTemplate, 'producer' | 'support' | 'manager' | 'supportRatio' | 'managerRatio'>, producers: number, /** What those who bring clients are paid against the usual pay of their role. */ scale = 1): number {
  const { staffing } = c.config, assets = totalAssets(c, s.bank.ledger.balances) / 100, pay = (role: string) => rolePay(staffing, role, assets);
  return round((producers * (pay(t.producer) * scale + t.supportRatio * pay(t.support) + t.managerRatio * pay(t.manager)) * s.staff.payIndex * wageIndexes(staffing, markets, s).head * 100) / MONTHS_PER_YEAR);
}
