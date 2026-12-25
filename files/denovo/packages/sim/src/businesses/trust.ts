import { interrupted } from '../shocks/interrupted';
import type { TrustRelease } from '@denovo/config';
import type { TrustConfig, TrustContract, TrustModule, BusinessCase, ServicePolicy } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { roundHalfAway as round } from '../core/money';
import type { GameState } from '../game/state';
import type { Desk, Plan, ServiceClose, Services } from './service';
import { lockHandoff } from './treasury';

type Kind = keyof TrustConfig['mix'];
const kinds: Kind[] = ['personal', 'estate', 'custody', 'institutional', 'retirement'];
type Price = ServicePolicy['pricing'];
export function personal(
  q: TrustConfig,
  amount: number,
  count: number,
  schedule: TrustContract['schedule'],
  price = 1,
) {
  let base = amount,
    fee = 0;
  for (const [size, rate] of q.tiers) {
    const slice = size === null ? base : Math.min(base, count * size);
    fee += rate * slice;
    base -= slice;
  }
  return round(Math.max(count * q.minimum, price * (schedule === 'tiered' ? fee : q.blended * amount)));
}
export const custody = (amount: number, bps: number) => round((amount * bps) / 10000);
export function performance(amount: number, equity: number, stockReturn: number, bondReturn: number) {
  const stocks = round(amount * equity);
  const stock = round(stocks * Math.max(-1, stockReturn));
  const bond = round((amount - stocks) * Math.max(-1, bondReturn));
  return { stock, bond };
}

export interface TrustLock {
  enabled: TrustModule[];
  contracts: number;
  departure: boolean;
  incident: boolean;
  exam: boolean;
  yieldStart: number;
  media: number;
  mediaWins: number;
  release?: TrustRelease;
}
export function tenYear(c: Catalog, s: GameState) {
  return Number(s.rates.curveYields[c.macro.layout.tenor10y] ?? 0);
}
export function lockTrust(c: Catalog, s: GameState, d: Desk, a: Plan, available: number) {
  const q = c.config.trust;
  const incident = interrupted(s, d.id);
  const departure = d.departed === a.month;
  const modules = d.fiduciary ?? [];
  const enabled = modules
    .filter((m) => s.businesses.cases.some((b) => b.id === m.id && b.status === 'effective' && !b.pending))
    .map((m) => m.name);
  const exam = !!a.fixed && ((a.month - d.paid) % q.examMonths === 0 || incident || !a.compliance);
  const terms = {
    media: 0,
    mediaWins: 0,
    enabled,
    contracts: modules.length,
    departure,
    incident,
    exam,
    yieldStart: tenYear(c, s),
  };
  const costs = control(q, terms, !!a.fixed, a.prices);
  const reserve = costs + round(a.prices * (q.team.step + (a.opening + a.backlog) * q.team.each));
  const free = available - a.fixed - a.payroll - a.severance - a.termination - reserve;
  a.funding &&= free >= 0;
  a.operational &&= !incident;
  if (!a.operational) a.limit = 0;
  a.room =
    a.operational && a.funding ? Math.min(a.room, free / ((q.team.each + q.referralCost) * a.prices)) : 0;
  if (!a.room) {
    a.portable = 0;
    a.transferred = !!d.history.at(-1)?.transferred;
  }
  const release = d.release;
  const handoff = lockHandoff(s, d, a, available, costs);
  return {
    terms: a.handoff && release ? { ...terms, release } : terms,
    reserve: costs + handoff + (a.handoff ? 0 : round(a.room * a.prices * q.referralCost)),
  };
}
function control(q: TrustConfig, x: TrustLock, running: boolean, prices: number) {
  return running
    ? round((q.controlCost + q.moduleCost * x.contracts + (x.exam ? q.examCost : 0)) * prices)
    : 0;
}

interface Holding {
  kind: Kind;
  price: Price;
  units: number;
  accounts: number;
  age: number;
  ending: number;
  collective: number;
}
interface Inputs extends TrustLock {
  equityReturn: number;
  yieldEnd: number;
}
export function allocation(
  q: TrustConfig,
  terms: TrustContract,
  h: ServiceClose,
  x: Inputs,
  prior: Holding[],
  pricing: Record<Price, number>,
) {
  const bondReturn = x.yieldStart / 12 - q.duration * (x.yieldEnd - x.yieldStart);
  const loss = h.opening ? Math.min(1, h.lost / h.opening) : 0;
  const service = h.authority && h.staffing && h.operational && h.stock ? h.served / h.stock : 0;
  const enabled = (kind: Kind) =>
    kind === 'personal' ||
    (x.enabled.includes(kind) && (kind !== 'institutional' || x.enabled.includes('custody')));
  const weight = kinds.reduce((v, k) => v + (enabled(k) ? q.mix[k][0] : 0), 0);
  const rows = [];
  // Cohorts preserve the signed fee election. County units measure
  // acquisition capacity, never the subsequent mark of a client portfolio.
  for (const kind of kinds)
    for (const price of ['discount', 'standard', 'premium'] as const) {
      const before = prior.find((r) => r.kind === kind && r.price === price);
      const [fraction, ticket] = q.mix[kind];
      const awards = price === h.price && enabled(kind) ? (h.won * fraction) / weight : 0;
      if (!awards && !before?.units) continue;
      const unitsHeld = (before?.units ?? 0) * (1 - loss);
      const units = unitsHeld + awards;
      const retained = unitsHeld / ticket,
        admitted = awards / ticket,
        accounts = units / ticket;
      const lost = (before?.accounts ?? 0) - retained;
      const age = units ? (((before?.age ?? 0) + 1) * unitsHeld) / units : 0;
      const opening = before?.ending ?? 0;
      const out = round(opening * loss);
      const transfer = h.handoff ? out : 0;
      const departed = out - transfer;
      const held = opening - out;
      const additions = round(awards * q.team.unit * 100);
      const contribution =
        kind === 'retirement' || kind === 'personal' ? round((held * q.contribution) / 12) : 0;
      const distribution =
        kind === 'personal'
          ? Math.min(held, round((held * (q.distribution + (q.aging * age) / 12)) / 12))
          : 0;
      const settlement = kind === 'estate' ? round(held * q.settle) : 0;
      const withdrawal = Math.min(held - distribution - settlement, round((held * q.withdrawal) / 12));
      const invested = held + contribution - distribution - settlement - withdrawal;
      const { stock, bond } = performance(invested, terms.equity, x.equityReturn, bondReturn);
      const ending = invested + stock + bond + additions;
      const custodial = kind === 'custody' || kind === 'institutional';
      const participants = kind === 'retirement' ? accounts * q.participants : 0;
      const delivered = enabled(kind) ? service : 0;
      const billable = (retained + admitted * q.partial) * delivered;
      const base = round((invested + additions * q.partial) * delivered);
      const rate = pricing[price];
      const trust = kind === 'personal' ? round(personal(q, base, billable, terms.schedule, rate) / 12) : 0;
      const estate = round(settlement * q.estate * rate * delivered);
      const bps = Math.max(2, Math.min(5, terms.custodyBps * rate));
      const safekeeping = custodial ? round(custody(base, bps) / 12) : 0;
      const admin =
        kind === 'retirement' ? round((billable * q.participants * q.participant * rate) / 12) : 0;
      // A fund interest is a slice of the mandate. Release it with the underlying
      // outflows. An interruption stops new subscriptions and fees, never ownership.
      const authorized = (kind === 'personal' || kind === 'retirement') && x.enabled.includes('collective');
      const openingFund = before?.collective ?? 0;
      const leaving = round(openingFund * loss);
      const retainedFund = openingFund - leaving;
      const released = held ? round((retainedFund * (withdrawal + distribution)) / held) : 0;
      const carried = retainedFund - released;
      const enrollment = authorized ? delivered : 0;
      const subscription = round(Math.max(0, invested * q.fundShare - carried) * enrollment);
      const admittedFund = round(additions * q.fundShare * enrollment);
      const fundPrincipal = carried + subscription;
      // Attribute an existing mark once, before adding this month's new awards.
      const mark = invested ? round(((stock + bond) * fundPrincipal) / invested) : 0;
      const collective = fundPrincipal + mark + admittedFund;
      const fund = {
        opening: openingFund,
        departed: h.handoff ? 0 : leaving,
        transfer: h.handoff ? leaving : 0,
        released,
        subscribed: subscription + admittedFund,
        return: mark,
      };
      // New subscriptions already reflect delivery. Apply the served share only to carried interests.
      const managedBase = authorized
        ? round(carried * delivered + subscription + admittedFund * q.partial)
        : 0;
      const management = round((managedBase * q.fund) / 12);
      const gross = trust + estate + safekeeping + admin + management;
      rows.push({
        kind,
        price,
        units,
        accounts,
        lost,
        admitted,
        age,
        opening,
        transfer,
        departed,
        additions,
        contribution,
        distribution,
        withdrawal,
        settlement,
        stock,
        bond,
        ending,
        custodial,
        participants,
        billable,
        base,
        collective,
        fund,
        managedBase,
        trust,
        estate,
        safekeeping,
        admin,
        management,
        gross,
      });
    }
  return { rows, bondReturn };
}
export function statement(
  c: Catalog,
  h: ServiceClose,
  terms: TrustContract,
  share: number,
  prior: { claim: number; linked: number; rows: Holding[] } | undefined,
  x: Inputs,
) {
  const q = c.config.trust;
  const { rows, bondReturn } = allocation(q, terms, h, x, prior?.rows ?? [], c.config.service.pricing);
  let managed = 0,
    custodial = 0,
    accounts = 0,
    participants = 0,
    collective = 0,
    gross = 0,
    returns = 0,
    largest = 0,
    opening = 0,
    newClients = 0,
    lost = 0;
  for (const r of rows) {
    if (r.custodial) custodial += r.ending;
    else managed += r.ending;
    accounts += r.accounts;
    participants += r.participants;
    collective += r.collective;
    gross += r.gross;
    returns += r.stock + r.bond;
    opening += r.opening;
    newClients += r.admitted;
    lost += r.lost;
    largest = Math.max(largest, r.ending / Math.max(1, r.accounts));
  }
  const billed = round(gross * share);
  const due = prior?.claim ?? 0;
  const reversal = x.incident || !h.compliance ? due : round(due * q.reversal);
  const collected = due - reversal;
  const immediate = round(billed * q.collection);
  const claim = billed - immediate;
  const cash = collected + immediate;
  const income = billed - reversal;
  const introductions = Math.max(0, h.referrals - x.mediaWins);
  const referrals = round(introductions * (h.won ? newClients / h.won : 0) * q.referralCost * h.prices);
  const oversight = control(q, x, !!h.fixed, h.prices);
  const total = managed + custodial;
  const payout = round(billed * q.team.payout);
  const concentration = total ? largest / total : 0;
  const ratio = h.won ? newClients / h.won : 0;
  const attorney = introductions * ratio * q.attorney;
  const cpa = introductions * ratio - attorney;
  const cross = h.cross * ratio;
  const linked = Math.min(
    accounts,
    (prior?.linked ?? 0) * (h.opening ? Math.max(0, 1 - h.lost / h.opening) : 0) + cross,
  );
  const marketingWins = x.mediaWins * ratio;
  const portable = h.moved * ratio;
  const acquisition = marketingWins ? x.media / marketingWins : null;
  const performanceLoss = opening ? Math.max(0, -returns / opening) : 0;
  const attrition = Math.min(
    1,
    q.drawdown * performanceLoss +
      (x.departure ? q.departureLoss : 0) +
      (x.exam && !h.compliance ? q.examLoss : 0),
  );
  return {
    inputs: x,
    linked,
    cross,
    marketingWins,
    portable,
    acquisition,
    rows,
    bondReturn,
    accounts,
    newClients,
    lost,
    participants,
    managed,
    custodial,
    collective,
    total,
    returns,
    concentration,
    gross,
    billed,
    due,
    reversal,
    collected,
    immediate,
    claim,
    cash,
    income,
    payout,
    referrals,
    attorney,
    cpa,
    oversight,
    attrition,
  };
}
export type TrustClose = ReturnType<typeof statement>;

export function closeTrust(
  c: Catalog,
  s: GameState,
  h: ServiceClose,
  b: BusinessCase,
  prior: TrustClose | undefined,
  lock: TrustLock,
  share: number,
) {
  if (!b.terms.trust) throw Error('Missing trust engagement');
  const x = {
    ...lock,
    equityReturn: Number(s.macro?.values[c.macro.layout.at.equityReturn] ?? 0),
    yieldEnd: tenYear(c, s),
  };
  const t = statement(c, h, b.terms.trust, share, prior, x);
  h.trust = t;
  h.gross = t.gross;
  h.revenue = t.income;
  h.payout = t.payout;
  if (lock.exam || lock.departure || !!t.total !== !!prior?.total || t.reversal) {
    const message =
      'Trust ' +
      (lock.exam ? 'targeted review. ' : '') +
      t.accounts.toFixed(2) +
      ' mandates, ' +
      t.total +
      ' client cents, reversals ' +
      t.reversal;
    s.businesses.events.push({ month: h.month, id: b.id, message });
    if (lock.exam || lock.departure)
      s.alerts.push({
        month: h.month,
        kind: 'organization',
        severity: h.compliance ? 'amber' : 'red',
        policy: message,
      });
  }
}
export function trustClaims(book: Services | undefined, m: number) {
  return (book?.desks ?? []).reduce(
    (n,d)=>{const h=d.history.findLast(h=>h.month===m);return n+(d.bank?(h?.agency?.claim??h?.trust?.claim??h?.wealth?.claim??0):0);},
    0,
  );
}
