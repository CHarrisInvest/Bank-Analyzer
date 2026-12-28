import { asOf } from './agreement';
import { interrupted } from '../shocks/interrupted';
import {dealerStanding,dealerRoom} from './dealer';
import {brokerProgram} from '@denovo/config';
import { brokerMonth, commissioning, type BrokerInputs, type BrokerLot } from './brokerage';
import type { BankConfig, BusinessCase, WealthContract, TrustRelease, ServicePolicy } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { roundHalfAway as round } from '../core/money';
import { complaintsAt } from '../game/satisfaction';
import type { GameState } from '../game/state';
import type { Desk, Plan, ServiceClose } from './service';
import { lockHandoff } from './treasury';
import { performance, personal, tenYear } from './trust';

export function annualAdvice(
  c: BankConfig,
  amount: number,
  count: number,
  schedule: WealthContract['schedule'],
  rate = 1,
) {
  return personal({ ...c.trust, minimum: 0, blended: c.wealth.blended }, amount, count, schedule, rate);
}
export function bankShare(gross: number, share: number) {
  if (share !== 1 && (share < 0.3 || share > 0.4)) throw Error('Invalid networking share');
  return round(gross * share);
}

// Brokerage invoices settle the signed decimal share in cents. For
// example 35% of 21,950 cents is 7,682.5 even if binary multiplication
// produces 7,682.499999999999. No change to legacy referral agreements.
export function brokerageShare(gross: number, share: number) {
  if (!Number.isSafeInteger(gross) || gross < 0 || !(share >= 0.3 && share <= 0.4))
    throw Error('Invalid brokerage invoice');
  const fraction = share.toString().slice(2);
  const denominator = BigInt('1' + '0'.repeat(fraction.length));
  return Number((BigInt(gross) * BigInt(fraction) + denominator / 2n) / denominator);
}

// The mix is a dollar weight. One large mandate consumes several county
// units, while introductions and portable relationships arrive as households.
export function householdsPerUnit(large: number, ticket: number) {
  return 1 - large + large / ticket;
}

export function providerWithdraws(t: WealthContract, paid: number, month: number, assets: number) {
  const review = t.network?.review;
  return (
    !!review && month < t.expires && month === paid + review.afterMonths + 1 && assets < review.minimumAssets
  );
}

export function providerDue(s: GameState, b: BusinessCase) {
  const t = b.terms.wealth && asOf(b.terms.wealth, b);
  if (!t?.network?.review) return false;
  const d = s.entityBooks?.services?.desks.find((x) => x.id === b.id);
  const h = d?.history.at(-1);
  return (
    !!d &&
    d.exit === undefined &&
    !!h?.wealth &&
    h.month === s.meta.monthIndex - 1 &&
    providerWithdraws(t, d.paid, s.meta.monthIndex, h.wealth.providerAssets)
  );
}

export function wealthBars(c: Catalog, s: GameState, b: BusinessCase) {
  const t = b.terms.wealth && asOf(b.terms.wealth, b);
  if (!t) return [];
  const bars: string[] = [];
  if (t.expires <= s.meta.monthIndex) bars.push('Wealth agreement expired');
  if (!s.compliance.strength.length || !s.compliance.strength.every((x) => x >= c.config.service.compliance))
    bars.push('Wealth supervision unavailable');
  if(t.dealer){
    const capital=dealerStanding(c,s,b.id);
    if(capital&&capital.excess<0)bars.push('Dealer net capital deficient. Capitalize before explicit restart');
    if(!t.dealer.accepted&&b.effective!==null)bars.push('Clearing refused');
  }
  if (t.network && !t.network.accepted) bars.push('Provider declined');
  return bars;
}
function supervision(c: BankConfig, t: WealthContract, prices: number) {
  return round(
    prices *
      (t.network
        ? c.wealth.networkReview
        : c.wealth.review + c.wealth.administration * (Number(!!t.fund) + Number(!!t.model))),
  );
}
export function lockWealth(c: Catalog, s: GameState, d: Desk, a: Plan, t: WealthContract, available: number) {
  const incident = interrupted(s, d.id),
    departure = d.departed === a.month;
  const program=brokerProgram(t);
  const overhead = a.fixed
    ? supervision(c.config, t, a.prices) +
      (program
        ? round(
            commissioning(c.config, program, d.paid).filter((m) => m.start <= a.month).length *
              c.config.brokerage.oversight *
              a.prices,
          )
        : 0)
    : 0;
  const q = c.config.service.pools.wealth;
  const free =
    available -
    a.fixed -
    a.payroll -
    a.severance -
    a.termination -
    overhead -
    round(
      (q.step +
        (a.opening + a.backlog) * (q.each + (brokerProgram(t)?.research ? c.config.brokerage.data : 0))) *
        a.prices,
    );
  a.funding &&= free >= 0;
  a.operational &&= !incident;
  if (!a.operational) a.limit = 0;
  a.room =
    a.operational && a.funding
      ? Math.min(
          a.room,
          free /
            ((q.each +
              (brokerProgram(t)?.research ? c.config.brokerage.data : 0) +
              c.config.trust.referralCost) *
              a.prices),
        )
      : 0;
  if (!a.room) {
    a.portable = 0;
    a.transferred = !!d.history.at(-1)?.transferred;
  }
  const release = d.release;
  const transfer = lockHandoff(s, d, a, available, overhead);
  return {
    reserve:
      overhead +
      transfer +
      round(a.room * a.prices * c.config.trust.referralCost) +
      (brokerProgram(t)?.research
        ? round((a.opening + a.room + a.backlog) * a.prices * c.config.brokerage.data)
        : 0),
    inputs: { incident, departure, yieldStart: tenYear(c, s), ...(a.handoff && release ? { release } : {}) },
  };
}

interface Inputs {
  broker?: BrokerInputs;
  incident: boolean;
  departure: boolean;
  yieldStart: number;
  yieldEnd: number;
  equityReturn: number;
  media: number;
  mediaWins: number;
  release?: TrustRelease;
}
interface Position {
  lot?: BrokerLot;
  ticket: number;
  price: ServicePolicy['pricing'];
  product: 'fund' | 'model' | 'managed' | 'delivered' | 'deliveredSweep';
  inheritedLinks?:number;
  units: number;
  ending: number;
  age: number;
}
interface Opening {
  rows: Position[];
  claim: number;
  linked: number;
  insuranceClaim?: number;
  dataClaim?: number;
  score: number;
  total: number;
}
export function wealthStatement(
  c: BankConfig,
  h: ServiceClose,
  t: WealthContract,
  share: number,
  paid: number,
  prior: Opening | undefined,
  x: Inputs,
) {
  const q = c.wealth,
    f = c.trust,
    team = c.service.pools.wealth;
  const bondReturn = x.yieldStart / 12 - f.duration * (x.yieldEnd - x.yieldStart);
  const loss = h.opening ? Math.min(1, h.lost / h.opening) : 0;
  const delivered =
    (!x.broker || h.funding) && h.authority && h.staffing && h.operational && h.stock
      ? h.served / h.stock
      : 0;
  const incoming=t.dealer?h.movement:undefined;
  const outgoing=t.network?h.movement:undefined;
  const inherited=(prior?.rows??[]).reduce((n,r)=>n+(r.inheritedLinks??0),0);
  const inheritedOwners=(prior?.rows??[]).reduce((n,r)=>n+(r.inheritedLinks===undefined?0:r.units/r.ticket),0);
  const ready = h.month >= paid + c.authority.shortMonths;
  const desk = x.broker
    ? brokerMonth(
        c,
        t,
        h,
        paid,
        x.broker,
        x.equityReturn,
        bondReturn,
        delivered,
        prior?.rows.reduce((n, r) => n + (r.lot?.bankPledge ?? 0), 0) ?? 0,
        Math.max(0,(prior?.linked ?? 0)-inherited) * (1 - loss) + h.cross * householdsPerUnit(t.large, q.largeTicket),
        (h.stock-(incoming?.units??0)) * householdsPerUnit(t.large, q.largeTicket)-inheritedOwners*(1-loss),
      )
    : null;
  const rows = [];
  // Each dollar has exactly one ticket, signed price and vehicle. Admissions
  // occur after the market mark. An interrupted mandate keeps its vehicle.
  for (const ticket of [1, q.largeTicket])
    for (const price of ['discount', 'standard', 'premium'] as const)
      for (const product of ['managed', 'fund', 'model','delivered','deliveredSweep'] as const) {
        const inKind=product==='delivered'||product==='deliveredSweep';
        if(inKind&&!t.dealer)continue;
        const fraction=ticket===1?1-t.large:t.large;
        const receipt=inKind&&incoming&&price===h.price&&incoming.basis.sweep===(product==='deliveredSweep')
          ?incoming.basis.tickets.find(r=>r.ticket===ticket):undefined;
        const moved=receipt&&incoming?incoming.units*fraction:0;
        const before = prior?.rows.find(
          (r) => r.ticket === ticket && r.price === price && r.product === product,
        );
        const weight = product === 'managed' ? 1 - (ready ? t.fund + t.model : 0) : !inKind&&ready ? t[product] : 0;
        const won = inKind ? moved : price === h.price ? Math.max(0,h.won-(incoming?.units??0))*weight*fraction : 0;
        if (!before?.units && !won) continue;
        const carried = (before?.units ?? 0) * (1 - loss),
          units = carried + won;
        const age = units ? (((before?.age ?? 0) + 1) * carried+((receipt?.age??0)+1)*moved) / units : 0;
        const opening = before?.ending ?? 0,
          out = round(opening * loss),
          held = opening - out+(receipt?.value??0);
        const transfer = h.handoff ? out : outgoing&&before?.units ? (ticket===1?outgoing.small:outgoing.large):0,
          departed = out - transfer;
        const contribution = round((held * f.contribution) / 12);
        const distribution = Math.min(held, round((held * (f.distribution + (f.aging * age) / 12)) / 12));
        const withdrawal = Math.min(held - distribution, round((held * f.withdrawal) / 12));
        const invested = held + contribution - distribution - withdrawal;

        const additions = receipt?.value??round(won*team.unit*100);
        const inheritedLinks=(before?.inheritedLinks??0)*(1-loss)+(receipt&&incoming?incoming.linked*fraction/ticket/householdsPerUnit(t.large,q.largeTicket):0);

        const accounts = units / ticket,
          admitted = won / ticket,
          lost = ((before?.units ?? 0) * loss) / ticket;
        const billable = ((carried + won * f.partial) / ticket) * delivered;
        const base = round((invested + additions * f.partial) * delivered);
        const lot = desk?.mark({
          before: before?.lot,
          opening,
          invested,
          additions:inKind?0:additions,
          accounts,
          admitted,
          ...(inKind?{inKind:{incoming:!!receipt,sweep:product==='deliveredSweep',linked:inheritedLinks,cash:receipt?.cash??0,placed:receipt?.sweep??0}}:{}),
          billable,
          price: c.service.pricing[price],
          loss,
        });
        const { stock, bond } = lot
          ? { stock: lot.stock + lot.cryptoReturn, bond: lot.bond }
          : performance(invested, t.equity, x.equityReturn, bondReturn);
        const ending = lot?.ending ?? invested + stock + bond + additions;
        const advisory = lot
          ? lot.advice
          : round(annualAdvice(c, base, billable, t.schedule, c.service.pricing[price]) / 12);
        // Model construction is paid out of the advisory invoice. A proprietary
        // fund has a separately elected management charge on its own principal.
        const internal = product === 'model' ? Math.min(advisory, round((base * q.model) / 12)) : 0;
        const management = product === 'fund' ? round((base * q.fund) / 12) : 0;
        rows.push({
          ticket,
          price,
          product,
          ...(inKind?{inheritedLinks}:{}),
          age,
          units,
          accounts,
          admitted,
          lost,
          opening,
          transfer,
          departed:departed+(lot?.exitMark??0)-(lot?.exitSale??0),
          contribution,
          distribution,
          withdrawal,
          stock:stock+(lot?.exitMark??0),
          bond,
          additions,
          ending,
          billable,
          base,
          advisory,
          internal,
          management,
          ...(lot ? { lot } : {}),
          gross: lot?.gross ?? advisory + management,
        });
      }
  const broker = desk?.finish();
  const positions = rows;
  const sum = (key: keyof (typeof positions)[number]) => positions.reduce((n, r) => n + Number(r[key]), 0);
  const total = sum('ending'),
    accounts = sum('accounts'),
    newClients = sum('admitted'),
    lost = sum('lost');
  const fund = rows.reduce((n, r) => n + (r.product === 'fund' ? r.ending : 0), 0);
  const model = rows.reduce((n, r) => n + (r.product === 'model' ? r.ending : 0), 0);
  const returns = sum('stock') + sum('bond'),
    gross = sum('gross'),
    billed = t.dealer?gross:broker ? brokerageShare(gross, share) : bankShare(gross, share);
  const due = prior?.claim ?? 0,
    reversal = x.incident || !h.compliance ? due : round(due * f.reversal);
  const collected = due - reversal,
    immediate = round(billed * f.collection),
    claim = billed - immediate;
  const insurance = t.dealer?(broker?.insurance??0):broker ? brokerageShare(broker.insurance, share) : 0,
    data = t.dealer?(broker?.research??0):broker ? Math.min(billed - insurance, brokerageShare(broker.research, share)) : 0;
  const insuranceClaim = Math.min(claim, round(insurance * (1 - f.collection)));
  const dataClaim = Math.min(claim - insuranceClaim, round(data * (1 - f.collection)));
  const insuranceCredit = due ? round((reversal * (prior?.insuranceClaim ?? 0)) / due) : 0;
  const dataCredit = due
    ? Math.min(reversal - insuranceCredit, round((reversal * (prior?.dataClaim ?? 0)) / due))
    : 0;
  const income = billed - reversal,
    cash = immediate + collected;
  const payout = t.network ? 0 : round(billed * team.payout);
  const ratio = h.won ? newClients / h.won : 0,
    cross = h.cross * ratio,
    portable = h.moved * ratio;
  const linked = Math.min(accounts, (prior?.linked ?? 0) * (1 - loss) + cross+(incoming?.linked??0));
  const marketingWins = x.mediaWins * ratio,
    introductions = Math.max(0, h.referrals - x.mediaWins) * ratio;
  const attorney = introductions * f.attorney,
    cpa = introductions - attorney;
  const referrals = round(introductions * f.referralCost * h.prices);
  const oversight = (h.fixed ? supervision(c, t, h.prices) : 0) + (broker?.cost ?? 0);
  const sat = c.satisfaction,
    previous = prior?.score ?? sat.start;
  const movement = prior?.total ? returns / prior.total : 0;
  const premium = total
    ? rows.reduce((n, r) => n + r.ending * (c.service.pricing[r.price] - 1), 0) / total
    : 0;
  const service = h.stock ? delivered : 1;
  const raw =
    sat.neutral +
    (broker?.effect ?? 0) +
    q.servicePoints * (service - 1) +
    q.performancePoints * movement -
    q.pricingPoints * premium -
    (x.departure ? q.departurePoints : 0) -
    (x.incident || !h.compliance ? q.controlPoints : 0);
  const threshold = sat.neutral + sat.mostInFull;
  const target = Math.min(
    100,
    Math.max(0, raw > threshold ? threshold + (raw - threshold) * sat.keepPastMost : raw),
  );
  const complaints = complaintsAt(sat, target);
  const delta = target - q.complaintPoints * (complaints - complaintsAt(sat, sat.neutral)) - previous;
  const score = Math.max(
    0,
    Math.min(100, previous + delta * (delta > 0 ? sat.pace.rising : sat.pace.falling)),
  );
  const attrition = Math.min(1, (x.departure ? f.departureLoss : 0) + Math.max(0, -movement) * f.drawdown);
  const retention = h.opening ? 1 - loss : null;
  const relationshipMargin = income - payout - h.unitCost - (broker?.cost ?? 0)+
    (t.dealer?rows.reduce((n,r)=>n+(r.lot?.marginInterest??0)-(r.lot?.dealerLoss??0),0):0);
  const annualLoss = retention === null ? 0 : Math.min(1, (1 - retention) * 12);
  const value = c.customers.value;
  const ltv = accounts
    ? (relationshipMargin * 12) / accounts / (Math.max(value.leastAttrition, annualLoss) + value.discount)
    : null;
  return {
    ...(broker
      ? {
          broker,
          insuranceClaim,
          dataClaim,
          insuranceIncome: insurance - insuranceCredit,
          dataIncome: data - dataCredit,
        }
      : {}),
    inputs: x,
    rows,
    total,
    retention,
    ltv,
    households: accounts,
    clients: accounts,
    providerAssets: t.network ? total - (broker?.sweep ?? 0) : 0,
    providerTerminated:
      !!prior &&
      h.termination > 0 &&
      providerWithdraws(
        t,
        paid,
        h.month,
        prior.total - prior.rows.reduce((n, r) => n + (r.lot?.sweep ?? 0), 0),
      ),
    managed: t.dealer?(broker?.robo??0):t.network ? 0 : total,
    fund,
    model,
    accounts,
    newClients,
    lost,
    cross,
    linked,
    portable,
    marketingWins,
    attorney,
    cpa,
    referrals,
    oversight,
    delivered,
    returns,
    bondReturn,
    gross,
    billed,
    provider: gross - billed,
    due,
    reversal,
    collected,
    immediate,
    claim,
    income,
    cash,
    payout,
    score,
    complaints,
    attrition,
    acquisition: newClients ? (referrals + x.media) / newClients : null,
  };
}
export type WealthClose = ReturnType<typeof wealthStatement>;
export function closeWealth(
  c: Catalog,
  s: GameState,
  d: Desk,
  h: ServiceClose,
  t: WealthContract,
  share: number,
  inputs: ReturnType<typeof lockWealth>['inputs'],
  media: number,
  mediaWins: number,
  broker?: BrokerInputs,
) {
  const prior = d.history.at(-1)?.wealth;
  const invoice = () => wealthStatement(c.config, h, t, share, d.paid, prior, {
    ...inputs,
    ...(broker ? { broker } : {}),
    media,
    mediaWins,
    equityReturn: Number(s.macro?.values[c.macro.layout.at.equityReturn] ?? 0),
    yieldEnd: tenYear(c, s),
  });
  let w=invoice();
  if(broker?.owned){
    // First price service and calls with no new debits. Freeze optional
    // trading when there is no settlement capacity at those commitments.
    if(!dealerRoom(c.config,h,w).ready){
      broker.settlingOnly=true;
      w=invoice();
    }
    broker.owned.cash=broker.settlingOnly?0:dealerRoom(c.config,h,w).cash;
    if(broker.owned.cash)w=invoice();
  }
  h.wealth = w;
  h.gross = w.gross;
  h.revenue = w.income;
  h.payout = w.payout;
  if (
    inputs.departure ||
    inputs.incident !== !!prior?.inputs.incident ||
    !!w.total !== !!prior?.total ||
    !!h.handoff
  ) {
    const message =
      'Wealth ' +
      (inputs.departure ? 'advisor left. ' : '') +
      (inputs.incident ? 'Service interrupted. ' : '') +
      w.accounts.toFixed(2) +
      ' mandates, score ' +
      w.score.toFixed(2) +
      ', fees ' +
      w.income +
      ' cents';
    s.businesses.events.push({ month: h.month, id: d.id, message });
    s.alerts.push({
      month: h.month,
      kind: 'organization',
      severity: inputs.incident ? 'red' : 'amber',
      policy: message,
    });
  }
}
