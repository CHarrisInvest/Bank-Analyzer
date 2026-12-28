import { brokerProgram } from '@denovo/config';
import type {
  DealerReceipt,
  BankConfig,
  BrokerageContract,
  BrokeragePolicy,
  WealthContract,
} from '@denovo/config';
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
/** Its terms in a line of the change list. */
export const brokerSays = (p: BrokeragePolicy) => 'Sweep ' + p.rate + ', credit LTV ' + p.ltv + ', research ' + (p.free ? 'free' : 'paid');
export interface BrokerInputs {
  owned?: { cash: number; liquid?: number; equity?: number; receipt?: DealerReceipt };
  settlingOnly?: boolean;
  placing?: 'primary' | 'alternate' | null;
  policy: BrokeragePolicy;
  operating: number;
  sofr: number;
  eligible: boolean;
  room: number;
  run: number;
  runoff: boolean;
  debt: number;
  paying: number;
  deficiency: number;
  // Cents per linked owner in this month's same-category file.
  existing: number | null;
  initialFile: boolean;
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
  primaryPrincipal?: number;
}
interface Flow {
  before?: Lot | undefined;
  opening: number;
  invested: number;
  additions: number;
  accounts: number;
  admitted?: number;
  inKind?: { incoming: boolean; sweep: boolean; linked: number; cash: number; placed: number };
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
  const agreement = brokerProgram(t);
  if (!agreement) throw Error('Missing signed broker agreement');
  const p = agreement;
  const q = c.brokerage,
    plan = commissioning(c, p, paid);
  const enabled = !!(h.authority && h.staffing && h.operational && h.funding && !(x.owned && x.settlingOnly));
  const live = plan.filter((a) => enabled && a.ready <= paid + 1 + x.operating);
  const adoption = (name: Facility) => live.find((a) => a.product === name)?.adoption ?? 0;
  const volatility = Math.abs(equity * q.cryptoBeta);
  const halt = !!adoption('crypto') && !!h.opening && volatility >= q.halt;
  const policy = x.policy;
  const spread = policy.rate - x.sofr * q.competition;
  const capture = Math.min(1, Math.max(0, 1 + (spread * q.sensitivity) / 100));
  const sweepRate = x.eligible ? adoption('sweep') * capture : 0;
  let cashAvailable = x.owned?.cash ?? 0;
  let room = x.room,
    remaining = x.paying,
    unassigned = x.debt - x.deficiency,
    pledged = priorPledge;
  const lots: ReturnType<typeof book>[] = [];
  function book(f: Flow, force: boolean) {
    // Prior elections stay with the original household, even in later months.
    const elected = (name: Facility) =>
      !f.inKind || (name === 'sweep' && f.inKind.sweep) ? adoption(name) : 0;
    const b = f.before;
    const survived = 1 - f.loss;
    const carried = (v = 0) => round(v * survived);
    // Only settled securities take the market. Yesterday's unsettled sale
    // clears into cash today even if new orders have been suspended.
    const idle = Math.min(
      f.invested,
      carried((b?.cash ?? 0) + (b?.sweep ?? 0) + (b?.pending ?? 0)) +
        (f.inKind?.cash ?? 0) +
        (f.inKind?.placed ?? 0),
    );
    const tokens = Math.min(f.invested - idle, carried(b?.crypto));
    const managed = Math.min(f.invested - idle - tokens, carried(b?.robo));
    const bonds = round(managed * (1 - t.equity));
    const stock = round((f.invested - idle - tokens - bonds) * Math.max(-1, equity));
    const fixed = round(bonds * Math.max(-1, bond));
    const cryptoReturn = round(tokens * Math.max(-1, equity * q.cryptoBeta));
    const marked = f.invested + stock + fixed + cryptoReturn;
    const oldMargin = carried(b?.margin);
    const markedRobo = Math.max(0, managed + fixed + round((managed - bonds) * Math.max(-1, equity)));
    const available = Math.max(0, marked - idle - tokens - cryptoReturn - markedRobo);
    const backing = Math.min(available, round(carried(b?.dealerPledge) * Math.max(0, 1 + equity)));
    // Exiting liens settle *before* the client takes any residual.
    // Mark only the departing pledge. Never use continuing owners' assets.
    const exitDebt = x.owned ? (b?.margin ?? 0) - oldMargin : 0;
    const exitLien = exitDebt
      ? Math.min(round(f.opening * f.loss), (b?.dealerPledge ?? 0) - carried(b?.dealerPledge))
      : 0;
    const exitMark = round(exitLien * Math.max(-1, equity));
    const exitSale = Math.min(exitDebt, exitLien + exitMark);
    const marginCall =
      force || !!(x.owned && x.runoff && oldMargin) || oldMargin > Math.floor(backing * (1 - q.maintenance));
    const dealerSale = marginCall ? Math.min(oldMargin, backing, marked) : 0;
    const dealerLoss = (marginCall ? oldMargin - dealerSale : 0) + exitDebt - exitSale;
    // Allocate every cent of the continuing pool once. Already uncovered
    // claims may never attach to a new client's securities.
    const collateral = b?.bankPledge ?? 0;
    const openingDebt = pledged
      ? collateral === pledged
        ? unassigned
        : Math.floor(unassigned * (collateral / pledged))
      : 0;
    pledged -= collateral;
    unassigned -= openingDebt;
    const value = Math.min(available - backing, round(carried(collateral) * Math.max(0, 1 + equity)));
    const bankCall = openingDebt > Math.floor(value * (1 - q.haircut) * policy.ltv);
    const bankSale = bankCall ? Math.min(remaining, value, openingDebt, marked - dealerSale) : 0;
    const shortfall = bankCall ? Math.min(remaining, openingDebt) - bankSale : 0;
    remaining -= bankSale + shortfall;
    const direct = !!p.annuity?.agencyId;
    const premium = direct && !x.placing ? 0 : round(f.additions * elected('annuity') * q.premium);
    const annuity = carried(b?.annuity) + premium;
    const primaryPrincipal =
      Math.min(annuity - premium, carried(b?.primaryPrincipal)) + (x.placing === 'primary' ? premium : 0);
    const annuityOut = (b?.annuity ?? 0) + premium - annuity;
    const net = marked + f.additions - dealerSale - bankSale - premium;
    const cashPool = enabled ? round(net * q.cash) : Math.min(net, idle);
    const oldSweep = carried(b?.sweep) + (f.inKind?.placed ?? 0);
    const wanted = enabled
      ? round(cashPool * (f.inKind && !f.inKind.sweep ? 0 : sweepRate))
      : x.runoff
        ? 0
        : Math.min(cashPool, oldSweep);
    // Recheck the remaining owners before a run as well as at close.
    // An updated file can change the exposed part without moving cash.
    const insuredFor = (amount: number, accounts: number) =>
      coverage(
        amount,
        accounts,
        f.inKind ? f.inKind.linked : owners > 0 ? (linked * accounts) / owners : 0,
        f.inKind && h.movement && f.inKind.incoming
          ? Math.max(x.existing ?? q.cap, h.movement.existing ?? q.cap)
          : (x.existing ?? q.cap),
        q.cap,
        !!p.sweep && h.compliance,
      );
    const insuredBefore = insuredFor(oldSweep, Math.max(0, f.accounts - (f.inKind ? 0 : (f.admitted ?? 0))));
    const flight = round(
      x.run * (Math.max(0, oldSweep - insuredBefore) + insuredBefore * c.runs.run.insuredShare),
    );
    const sweep = Math.min(room, x.run ? Math.max(0, Math.min(oldSweep, wanted) - flight) : wanted);

    const cash = cashPool - sweep;
    const settled = net - cashPool;
    const robo = Math.min(settled, enabled ? round(settled * elected('robo')) : markedRobo);
    const crypto = Math.min(
      settled - robo,
      !enabled || halt
        ? tokens + cryptoReturn
        : round((settled - robo) * q.cryptoShare * elected('crypto') * (1 + volatility)),
    );
    const free = settled - robo - crypto;
    const volume = x.settlingOnly ? 0 : round(free * q.turnover * delivered);
    const pending = Math.min(free, round(volume * q.settling));
    const equities = free - pending;
    const desiredPledge =
      marginCall || x.runoff
        ? 0
        : enabled
          ? Math.floor(equities * elected('margin'))
          : Math.min(equities, backing);
    // Preserve existing liens through reallocation. A reduced target
    // cannot create a cash receipt. Call before releasing collateral.
    const dealerPledge =
      x.owned && !marginCall && oldMargin
        ? Math.max(desiredPledge, Math.min(backing, equities))
        : desiredPledge;
    const requested =
      marginCall || x.runoff
        ? 0
        : enabled
          ? round(desiredPledge * q.initial * q.marginUse)
          : Math.min(oldMargin, Math.floor(dealerPledge * (1 - q.maintenance)));
    // Each opening debit may renew. No recycling repayments or client funds into new draws.
    const margin =
      x.owned && !marginCall
        ? Math.max(
            oldMargin,
            Math.min(requested, oldMargin + cashAvailable, Math.floor(dealerPledge * q.initial)),
          )
        : requested;

    const bankPledge = Math.min(
      equities - dealerPledge,
      bankCall
        ? Math.max(0, value - bankSale)
        : enabled && !x.deficiency
          ? Math.floor(equities * elected('credit') * q.underwriting)
          : value,
    );
    const commissionable = free && enabled && !x.settlingOnly ? f.billable : 0;
    const trades = commissionable * q.orders;
    const options = trades * q.optionShare * elected('options');
    const commissions = round((trades * q.commission + options * q.contract) * f.price);
    const marginInterest = round(
      ((margin + (x.owned && marginCall ? 0 : oldMargin)) * Math.max(0, x.sofr + q.marginSpread)) / 24,
    );
    const turnover =
      halt || !elected('crypto')
        ? 0
        : round((Math.abs(crypto - tokens - cryptoReturn) + crypto * volatility) * delivered);
    const cryptoFees = round(turnover * q.cryptoFee);
    const subscriptions = f.billable * elected('research');
    const data = round(subscriptions * q.data * h.prices);
    const research = policy.free ? 0 : round(subscriptions * q.subscription);
    // Allocate settled robo assets after insurer premiums and collateral
    // sales. Only new principal takes the same partial month as new accounts.
    const admittedRobo = net ? round(robo * ((f.additions - premium) / net)) : 0;
    const adviceBase = round((robo - admittedRobo * (1 - c.trust.partial)) * delivered);
    const advice = round(annualAdvice(c, adviceBase, f.billable * elected('robo'), t.schedule, f.price) / 12);
    // Pay trails only on surviving principal at the appointed origin.
    const billablePrincipal = !direct
      ? annuity
      : x.placing === 'primary'
        ? primaryPrincipal
        : x.placing === 'alternate'
          ? annuity - primaryPrincipal
          : 0;
    const grossAnnuity =
      p.annuity?.arrangement === 'trail'
        ? round((billablePrincipal * q.trail * delivered) / 12)
        : round(premium * q.commissionAnnuity);
    const insurance = p.annuity?.agencyId ? 0 : grossAnnuity;
    const execution = x.owned ? round(volume * c.dealer.execution) : 0;
    const clearing = x.owned
      ? round((trades + options) * c.dealer.clearing + ((equities + robo) * c.dealer.custody) / 12)
      : 0;
    const gross =
      execution +
      commissions +
      cryptoFees +
      research +
      advice +
      insurance +
      (enabled && !x.owned ? marginInterest : 0);
    const insured = insuredFor(sweep, f.accounts);
    return {
      ...(x.owned ? { execution, clearing } : {}),
      flight: Math.min(flight, wanted),
      annuityOut,
      direct: direct && x.placing ? grossAnnuity : 0,
      ...(direct ? { primaryPrincipal } : {}),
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
      dealerSale: dealerSale + exitSale,
      ...(x.owned ? { exitMark, exitSale, exitDebt, exitLien } : {}),
      dealerLoss,
      marginInterest,
      bankPledge,
      bankCall,
      bankSale,
      shortfall,
      // Default sales may use only surviving opening collateral still
      // pledged after calls, withdrawals, rebalancing and settlement.
      availableSale: Math.min(bankPledge, value - bankSale),
      marginDraw: Math.max(0, margin - oldMargin),
      marginRepaid: x.owned
        ? dealerSale + exitSale
        : (b?.margin ?? 0) + Math.max(0, margin - oldMargin) - margin - dealerLoss,
      annuity,
      premium,
      insurance,
      subscriptions,
      data,
      research,
      adviceBase,
      advice,
      gross,
      stock,
      bond: fixed,
    };
  }
  return {
    mark(f: Flow) {
      let r = book(f, false);
      if (x.owned) {
        if (r.margin > Math.floor(r.dealerPledge * (1 - q.maintenance))) r = book(f, true);
        cashAvailable -= r.marginDraw;
      }
      room -= r.sweep;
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
      const limit =
        enabled && !x.deficiency && !sum('bankCall')
          ? Math.floor(bankPledge * (1 - q.haircut) * policy.ltv)
          : 0;
      const target = round(limit * (equity < -q.halt ? q.stressUse : q.utilization));
      const effect =
        (policy.free ? q.freeLift * adoption('research') : 0) +
        adoption('sweep') * spread * q.sensitivity -
        (halt ? q.penalty : 0);
      return {
        live,
        fileUsed: !x.initialFile || sweep > 0,
        enabled,
        policy,
        halt,
        effect,
        flight: sum('flight'),
        cost:
          oversight + lots.reduce((n, r) => n + (r.clearing ?? 0), 0) + sum('data') + (halt ? q.incident : 0),
        cash: sum('cash'),
        sweep,
        insured,
        uninsured: sweep - insured,
        pending: sum('pending'),
        equities: sum('equities'),
        crypto: sum('crypto'),
        robo: sum('robo'),
        annuity: sum('annuity'),
        premium: sum('premium'),
        direct: sum('direct'),
        ...(p.annuity?.agencyId ? { primaryPrincipal: sum('primaryPrincipal') } : {}),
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
        shortfall: sum('shortfall'),
        availableSale: sum('availableSale'),
        data: sum('data'),
        limit,
        target,
      };
    },
  };
}
export type BrokerLot = ReturnType<ReturnType<typeof brokerMonth>['mark']>;
export type Brokerage = ReturnType<ReturnType<typeof brokerMonth>['finish']>;
