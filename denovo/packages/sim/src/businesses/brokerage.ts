import type { BankConfig, BrokerageContract, BrokeragePolicy, WealthContract } from '@denovo/config';
import { roundHalfAway as round } from '../core/money';
import type { ServiceClose } from './service';
import { annualAdvice } from './wealth';

export const facilities = [
  'sweep',
  'options',
  'margin',
  'credit',
  'crypto',
  'robo',
  'research',
  'annuity',
] as const;
type Facility = (typeof facilities)[number];
export interface BrokerInputs {
  policy: BrokeragePolicy;
  operating: number;
  sofr: number;
  eligible: boolean;
  room: number;
  run: number;
  runoff: boolean;
  debt: number;
  paying: number;
}
export function commissioning(c: BankConfig, t: BrokerageContract, paid: number) {
  const q = c.brokerage;
  return facilities.flatMap((product) => {
    const feature = t[product];
    if (!feature) return [];
    const start = paid + 1 + feature.after;
    const license = product === 'annuity' ? q.license : 0;
    return [{ product, start, ready: start + Math.max(q.lead, license), adoption: feature.adoption }];
  });
}
export function coverage(
  balance: number,
  owners: number,
  linked: number,
  existing: number,
  cap: number,
  evidence: boolean,
) {
  if (!evidence || !owners) return 0;
  const per = balance / owners,
    known = Math.min(linked, owners);
  return Math.min(
    balance,
    Math.floor((owners - known) * Math.min(cap, per) + known * Math.min(Math.max(0, cap - existing), per)),
  );
}

interface Lot {
  ending: number;
  cash: number;
  sweep: number;
  insured: number;
  crypto: number;
  pending: number;
  robo: number;
  margin: number;
  bankPledge: number;
  dealerPledge: number;
  annuity: number;
}
interface Flow {
  before?: Lot | undefined;
  opening: number;
  invested: number;
  additions: number;
  accounts: number;
  billable: number;
  price: number;
  loss: number;
}
export function brokerMonth(
  c: BankConfig,
  t: WealthContract,
  h: ServiceClose,
  paid: number,
  x: BrokerInputs,
  equity: number,
  bond: number,
  delivered: number,
  priorPledge: number,
  linked: number,
  owners: number,
) {
  const agreement = t.network?.brokerage;
  if (!agreement) throw Error('Missing signed broker agreement');
  const p = agreement;
  const q = c.brokerage,
    plan = commissioning(c, p, paid);
  const enabled = !!(h.authority && h.staffing && h.operational && h.funding);
  const live = plan.filter((a) => enabled && a.ready <= paid + 1 + x.operating);
  const adoption = (name: Facility) => live.find((a) => a.product === name)?.adoption ?? 0;
  const volatility = Math.abs(equity * q.cryptoBeta);
  const halt = !!adoption('crypto') && !!h.opening && volatility >= q.halt;
  const policy = x.policy;
  const spread = policy.rate - x.sofr * q.competition;
  const capture = Math.min(1, Math.max(0, 1 + (spread * q.sensitivity) / 100));
  const sweepRate = x.eligible ? adoption('sweep') * capture : 0;
  let room = x.room,
    remaining = x.paying;
  const lots: ReturnType<typeof mark>[] = [];
  function mark(f: Flow) {
    const b = f.before;
    const survived = 1 - f.loss;
    const carried = (v = 0) => round(v * survived);
    // Only settled securities take the market. Yesterday's unsettled sale
    // clears into cash today even if new orders have been suspended.
    const idle = Math.min(f.invested, carried((b?.cash ?? 0) + (b?.sweep ?? 0) + (b?.pending ?? 0)));
    const tokens = Math.min(f.invested - idle, carried(b?.crypto));
    const managed = Math.min(f.invested - idle - tokens, carried(b?.robo));
    const bonds = round(managed * (1 - t.equity));
    const stock = round((f.invested - idle - tokens - bonds) * Math.max(-1, equity));
    const fixed = round(bonds * Math.max(-1, bond));
    const cryptoReturn = round(tokens * Math.max(-1, equity * q.cryptoBeta));
    const marked = f.invested + stock + fixed + cryptoReturn;
    const oldMargin = carried(b?.margin);
    const backing = round(carried(b?.dealerPledge) * Math.max(0, 1 + equity));
    const marginCall = oldMargin > Math.floor(backing * (1 - q.maintenance));
    const dealerSale = marginCall ? Math.min(oldMargin, backing, marked) : 0;
    const dealerLoss = marginCall ? oldMargin - dealerSale : 0;
    const openingDebt = priorPledge ? Math.floor(x.debt * ((b?.bankPledge ?? 0) / priorPledge)) : 0;
    const value = round(carried(b?.bankPledge) * Math.max(0, 1 + equity));
    const bankCall = openingDebt > Math.floor(value * (1 - q.haircut) * policy.ltv);
    const bankSale = bankCall ? Math.min(remaining, value, openingDebt, marked - dealerSale) : 0;
    remaining -= bankSale;
    const premium = round(f.additions * adoption('annuity') * q.premium);
    const annuity = carried(b?.annuity) + premium;
    const annuityOut = (b?.annuity ?? 0) + premium - annuity;
    const net = marked + f.additions - dealerSale - bankSale - premium;
    const cashPool = enabled ? round(net * q.cash) : Math.min(net, idle);
    const oldSweep = carried(b?.sweep);
    const wanted = enabled ? round(cashPool * sweepRate) : x.runoff ? 0 : Math.min(cashPool, oldSweep);
    const insuredBefore = carried(b?.insured);
    const flight = round(
      x.run * (Math.max(0, oldSweep - insuredBefore) + insuredBefore * c.runs.run.insuredShare),
    );
    const sweep = Math.min(room, x.run ? Math.max(0, Math.min(oldSweep, wanted) - flight) : wanted);
    room -= sweep;
    const cash = cashPool - sweep;
    const settled = net - cashPool;
    const robo = Math.min(
      settled,
      enabled
        ? round(settled * adoption('robo'))
        : Math.max(0, managed + fixed + round((managed - bonds) * Math.max(-1, equity))),
    );
    const crypto = Math.min(
      settled - robo,
      !enabled || halt
        ? tokens + cryptoReturn
        : round((settled - robo) * q.cryptoShare * adoption('crypto') * (1 + volatility)),
    );
    const free = settled - robo - crypto;
    const volume = round(free * q.turnover * delivered);
    const pending = Math.min(free, round(volume * q.settling));
    const equities = free - pending;
    const dealerPledge =
      marginCall || x.runoff
        ? 0
        : enabled
          ? Math.floor(equities * adoption('margin'))
          : Math.min(equities, backing);
    const margin =
      marginCall || x.runoff
        ? 0
        : enabled
          ? round(dealerPledge * q.initial * q.marginUse)
          : Math.min(oldMargin, Math.floor(dealerPledge * (1 - q.maintenance)));
    const bankPledge = Math.min(
      equities - dealerPledge,
      bankCall
        ? Math.max(0, value - bankSale)
        : enabled
          ? Math.floor(equities * adoption('credit') * q.underwriting)
          : value,
    );
    const commissionable = free && enabled ? f.billable : 0;
    const trades = commissionable * q.orders;
    const options = trades * q.optionShare * adoption('options');
    const commissions = round((trades * q.commission + options * q.contract) * f.price);
    const marginInterest = round(((margin + oldMargin) * Math.max(0, x.sofr + q.marginSpread)) / 24);
    const turnover =
      halt || !adoption('crypto')
        ? 0
        : round((Math.abs(crypto - tokens - cryptoReturn) + crypto * volatility) * delivered);
    const cryptoFees = round(turnover * q.cryptoFee);
    const subscriptions = f.billable * adoption('research');
    const data = round(subscriptions * q.data * h.prices);
    const research = policy.free ? 0 : round(subscriptions * q.subscription);
    const advice = round(
      annualAdvice(c, round(robo * delivered), f.billable * adoption('robo'), t.schedule, f.price) / 12,
    );
    const insurance =
      p.annuity?.arrangement === 'trail'
        ? round((annuity * q.trail * delivered) / 12)
        : round(premium * q.commissionAnnuity);
    const gross = commissions + cryptoFees + research + advice + insurance + (enabled ? marginInterest : 0);
    const insured = coverage(
      sweep,
      f.accounts,
      owners ? (linked * f.accounts) / owners : 0,
      p.sweep?.existing ?? 0,
      q.cap,
      !!p.sweep && h.compliance,
    );
    return {
      flight: Math.min(flight, wanted),
      annuityOut,
      ending: net,
      cash,
      sweep,
      insured,
      crypto,
      cryptoReturn,
      robo,
      equities,
      pending,
      settled: b?.pending ?? 0,
      volume,
      trades,
      options,
      commissions,
      turnover,
      cryptoFees,
      dealerPledge,
      margin,
      marginCall,
      dealerSale,
      dealerLoss,
      marginInterest,
      bankPledge,
      bankCall,
      bankSale,
      marginDraw: Math.max(0, margin - oldMargin),
      marginRepaid: (b?.margin ?? 0) + Math.max(0, margin - oldMargin) - margin - dealerLoss,
      annuity,
      premium,
      insurance,
      subscriptions,
      data,
      research,
      advice,
      gross,
      stock,
      bond: fixed,
    };
  }
  return {
    mark(f: Flow) {
      const r = mark(f);
      lots.push(r);
      return r;
    },
    finish() {
      const sum = (key: keyof (typeof lots)[number]) => lots.reduce((n, r) => n + Number(r[key]), 0);
      const sweep = sum('sweep'),
        insured = sum('insured'),
        bankPledge = sum('bankPledge');
      const oversight = h.fixed
        ? round(plan.filter((a) => a.start <= h.month).length * q.oversight * h.prices)
        : 0;
      const limit = enabled && !sum('bankCall') ? Math.floor(bankPledge * (1 - q.haircut) * policy.ltv) : 0;
      const target = round(limit * (equity < -q.halt ? q.stressUse : q.utilization));
      const effect =
        (policy.free ? q.freeLift * adoption('research') : 0) +
        adoption('sweep') * spread * q.sensitivity -
        (halt ? q.penalty : 0);
      return {
        live,
        enabled,
        policy,
        halt,
        effect,
        flight: sum('flight'),
        cost: oversight + sum('data') + (halt ? q.incident : 0),
        cash: sum('cash'),
        sweep,
        insured,
        uninsured: sweep - insured,
        pending: sum('pending'),
        equities: sum('equities'),
        crypto: sum('crypto'),
        robo: sum('robo'),
        annuity: sum('annuity'),
        gross: sum('gross'),
        research: sum('research'),
        insurance: sum('insurance'),
        trades: sum('trades'),
        options: sum('options'),
        margin: sum('margin'),
        dealerPledge: sum('dealerPledge'),
        dealerLoss: sum('dealerLoss'),
        dealerCalls: sum('marginCall'),
        bankPledge,
        bankCalls: sum('bankCall'),
        sale: sum('bankSale'),
        limit,
        target,
      };
    },
  };
}
export type BrokerLot = ReturnType<ReturnType<typeof brokerMonth>['mark']>;
export type Brokerage = ReturnType<ReturnType<typeof brokerMonth>['finish']>;
