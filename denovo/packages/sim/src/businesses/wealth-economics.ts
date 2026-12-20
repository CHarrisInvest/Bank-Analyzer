import { fundedRamp, type DealerOpening, type DealerQuote } from './dealer-funding';
import { dealerCosts, dealerRoom } from './dealer';
import { brokerMonth } from './brokerage';
import type { BankConfig, WealthContract } from '@denovo/config';
import { roundHalfAway as round } from '../core/money';
import { sweep, type Model } from './economics';
import type { ServiceClose } from './service';
import {
  annualAdvice,
  bankShare,
  brokerageShare,
  householdsPerUnit,
  providerWithdraws,
  type WealthClose,
} from './wealth';

interface Assumptions {
  ticket: number;
  market: number;
  retention: number;
  referral: number;
  adoption: number;
}
interface Live {
  paid: number;
  h: Pick<
    ServiceClose,
    | 'month'
    | 'stock'
    | 'opening'
    | 'lost'
    | 'authority'
    | 'staffing'
    | 'funding'
    | 'operational'
    | 'payout'
    | 'unitCost'
    | 'step'
    | 'policy'
    | 'backlog'
  >;
  w: Pick<
    WealthClose,
    | 'broker'
    | 'accounts'
    | 'total'
    | 'providerAssets'
    | 'fund'
    | 'model'
    | 'gross'
    | 'billed'
    | 'income'
    | 'referrals'
    | 'reversal'
  >;
  close?: ServiceClose;
  dealerNet?: number;
  opening?: DealerOpening;
  bank?: NonNullable<ServiceClose['custody']> & { net: number };
  terms: WealthContract;
  ftp: number;
  expense: number;
  active: boolean;
}

// Quote one original county unit at the new offer. Keep each ticket's
// marginal schedule, then weight by dollars. Admission and ongoing fees
// come from separate invoices. No assumed elections after this close.
export function incrementalBroker(
  c: BankConfig,
  h: ServiceClose,
  terms: WealthContract,
  paid: number,
  price: number,
) {
  const w = h.wealth;
  const x = w?.inputs.broker;
  if (!w?.broker || !x) throw Error('Missing brokerage close');
  let admitted = 0,
    recurring = 0,
    firstData = 0,
    recurringData = 0;
  for (const ticket of [1, c.wealth.largeTicket]) {
    const weight = (ticket === 1 ? 1 - terms.large : terms.large) / ticket;
    if (!weight) continue;
    const principal = c.service.pools.wealth.unit * ticket * 100;
    const quote = (equity: number) => brokerMonth(c, terms, h, paid, x, equity, 0, 1, 0, 0, 1);
    const flow = { accounts: 1, price, loss: 0 };
    const entry = quote(w.inputs.equityReturn).mark({
      ...flow,
      opening: 0,
      invested: 0,
      billable: c.trust.partial,
      additions: principal,
    });
    // Hold the installed ticket flat. Do not bill another admission,
    // repeat an initial token purchase or apply another market mark.
    const next = quote(0).mark({
      ...flow,
      before: entry,
      opening: entry.ending,
      invested: entry.ending,
      billable: 1,
      additions: 0,
    });
    admitted += entry.gross * weight;
    recurring += (next.gross - next.cryptoFees) * weight;
    firstData += (entry.data + (entry.clearing ?? 0)) * weight;
    recurringData += (next.data + (next.clearing ?? 0)) * weight;
  }
  return { admitted, recurring, firstData, recurringData };
}

// Solve in original county units. Never infer the installed client count
// from current dollars or apply a new offer to a signed invoice.
export function wealthCurves(c: BankConfig, m: Model, live?: Live, study?: Assumptions) {
  const q = c.wealth,
    t = c.service.pools.wealth,
    network = m.share !== 1;
  const { ticket = 1, market = 1, retention = 1, referral = c.service.referral, adoption = 0 } = study ?? {};
  const { h, w, terms } = live ?? {};
  const current = h?.stock ?? 0;
  const bank = live?.bank,
    broker = w?.broker;
  const net = live?.dealerNet ?? bank?.net ?? 0;
  const observed = live
    ? {
        accounts: live.w.accounts,
        aum: live.w.total,
        fund: live.w.fund,
        model: live.w.model,
        gross: live.w.gross,
        billed: live.w.billed,
        income: live.w.income,
        expense: live.expense,
        ftp: live.ftp,
        ...(bank && broker ? { bank, broker } : {}),
        pretax: live.w.income + live.ftp + net - live.expense,
      }
    : null;
  // The comparison starts immediately after this close. A still-unknown
  // review cannot authorize earnings on the other side of the review date.
  const nextMonth = (h?.month ?? 0) + 1;
  const review = terms?.network?.review;
  const reviewMonth = live && review ? live.paid + review.afterMonths + 1 : Infinity;
  const stop = live
    ? Math.min(
        live.terms.expires,
        reviewMonth > nextMonth || providerWithdraws(live.terms, live.paid, nextMonth, live.w.providerAssets)
          ? reviewMonth
          : Infinity,
      )
    : Infinity;
  const horizon = Math.min(c.profit.paybackMonths, Math.max(0, stop - nextMonth));
  const ready = live ? live.paid + c.authority.shortMonths : 0;
  const available = live
    ? live.active &&
      horizon > 0 &&
      live.h.authority &&
      live.h.staffing &&
      live.h.funding &&
      live.h.operational &&
      (!terms?.dealer || !!broker?.enabled)
    : true;
  // Do not reuse the last lock's cash after it was advanced. For a live
  // quote, hold current costs and reserve both cash and regulatory room.
  const close = live?.close;
  const variable = close?.dealer
    ? (close.wealth?.rows.reduce((n, r) => n + (r.lot?.clearing ?? 0), 0) ?? 0)
    : 0;
  const direct = close?.dealer && close.wealth ? dealerCosts(close, close.wealth) : 0;
  const drawRoom =
    live?.opening && close?.dealer && close.wealth
      ? Math.max(
          0,
          Math.min(
            live.opening.liquid - c.dealer.minimum - direct,
            dealerRoom(c, close, close.wealth).cash - close.dealer.draw,
          ),
        )
      : 0;
  const fixed = live
    ? live.expense -
      live.h.payout -
      live.h.unitCost -
      live.h.step -
      live.w.referrals -
      (broker?.data ?? 0) -
      variable
    : m.fixed + (network ? q.networkReview : q.review + (adoption ? q.administration : 0)) * m.prices;
  const capacity = available ? Math.max(0, m.capacity * (h?.policy.utilization ?? 1) - (h?.backlog ?? 0)) : 0;
  const attrition = h?.opening ? Math.min(1, h.lost / h.opening) : 1 - retention;
  const large = terms?.large ?? Number(ticket === q.largeTicket);
  const accounts = householdsPerUnit(large, q.largeTicket);
  const aum = t.unit * 100 * market;
  return (['discount', 'standard', 'premium'] as const).flatMap((price) =>
    [false, true].map((stress) => {
      const cost = stress ? c.profit.stressCost : 1,
        demand = stress ? c.profit.stressVolume : 1;
      const fee = (size: number) =>
        annualAdvice(c, aum * size, 1, terms?.schedule ?? 'blended', c.service.pricing[price]) / size;
      const advice = fee(1) * (1 - large) + fee(q.largeTicket) * large;
      const management = aum * q.fund * (terms?.fund ?? adoption);
      const quote =
        broker && live?.close
          ? incrementalBroker(c, live.close, live.terms, live.paid, c.service.pricing[price])
          : null;
      const result = (
        n: number,
        prior = n,
        elapsed = 1,
        earlySurvivors = 0,
        record?: (v: DealerQuote) => void,
      ) => {
        const fraction = current ? Math.min(1, n / current) : 0;
        const extra = Math.max(0, n - current);
        const newUnits = Math.max(0, extra - Math.max(0, prior - current) * (1 - attrition));
        const installedRamp = current ? Math.max(0, Math.min(current, n) - prior) / current : 0;
        const base = extra - newUnits * (1 - c.trust.partial);
        const commissioned = nextMonth + elapsed - 1 >= ready;
        const offer = (advice + (commissioned ? management : 0)) / 12;
        if (broker && (bank || terms?.dealer) && live && quote) {
          // No repricing of the installed book. Its recurring invoice
          // excludes one-time premiums. Prices affect new tickets only.
          const upfront =
            (terms?.dealer ?? terms?.network)?.brokerage?.annuity?.arrangement === 'upfront'
              ? broker.insurance
              : 0;
          const installed = fraction - installedRamp * (1 - c.trust.partial);
          const continuing = extra - newUnits;
          const shareFees = terms?.dealer ? bankShare : brokerageShare;
          const receipts = shareFees(
            round(
              demand *
                (installed * (broker.gross - upfront) +
                  continuing * quote.recurring +
                  newUnits * quote.admitted),
            ),
            m.share,
          );
          const multiple = current ? installed + base / current : 0;
          const dealer = live.close?.dealer;
          const credit =
            dealer && dealer.margin ? Math.min(multiple, 1 + drawRoom / dealer.margin) : multiple;
          const funding = round(
            (live.ftp + net - live.w.reversal - (dealer?.recovered ?? 0)) * multiple -
              (dealer?.interest ?? 0) * (multiple - credit),
          );
          const costs =
            fixed +
            round(Math.min(m.capacity, n + live.h.backlog) * t.each * m.prices) +
            (n >= t.stepAt ? round(t.step * m.prices) : 0) +
            round(
              installed * (broker.data + variable) +
                continuing * quote.recurringData +
                newUnits * quote.firstData,
            ) +
            round(
              live.w.referrals * fraction + newUnits * accounts * referral * c.trust.referralCost * m.prices,
            );
          const pay = terms?.dealer ? round(receipts * t.payout) : 0;
          const profit = receipts + funding - pay - round(cost * costs);
          if (record && dealer && live.close?.wealth) {
            const obligations = pay + round(cost * Math.max(0, costs - (live.expense - direct)));
            record({
              profit,
              obligations,
              debit: round(credit * dealer.margin),
              pending: round(multiple * dealer.pending),
              claim: round(receipts * (1 - c.trust.collection)),
              standalone:
                receipts +
                round(credit * dealer.interest - (dealer.charged + live.w.reversal) * multiple) -
                obligations,
            });
          }
          return profit;
        }
        const billed =
          round((w?.billed ?? 0) * (fraction - installedRamp * (1 - c.trust.partial))) +
          bankShare(round(offer * base - (commissioned ? (earlySurvivors * management) / 12 : 0)), m.share);
        const operating =
          fixed +
          round(Math.min(m.capacity, n + (h?.backlog ?? 0)) * t.each * m.prices) +
          (n >= t.stepAt ? round(t.step * m.prices) : 0) +
          round(
            (w?.referrals ?? 0) * fraction + newUnits * accounts * referral * c.trust.referralCost * m.prices,
          );
        return (
          billed -
          round((w?.reversal ?? 0) * fraction) -
          (network ? 0 : round(billed * t.payout)) +
          (live?.ftp ?? 0) -
          round(cost * operating)
        );
      };
      // Keep pre-commissioning additions in advice as they age. Only
      // replacement clients and fresh growth can elect the fund later.
      let early = 0;
      const rampResult = (n: number, prior: number, elapsed: number) => {
        if (elapsed === 1) early = 0;
        early = nextMonth + elapsed - 1 < ready ? Math.max(0, n - current) : early * (1 - attrition);
        return result(n, prior, elapsed, early);
      };
      const curve = sweep(c.service, t, { ...m, capacity }, price, cost, horizon, demand, result, rampResult);
      const cases = curve.cases.map((a) => {
        if (!available) return { ...a, payback: null };
        const start = live?.opening;
        if (!start || !live?.close?.dealer) return a;
        const installed = (month: number) => Math.floor(a.volume * Math.min(1, month / Math.max(1, m.ramp)));
        const funding = fundedRamp(c, start, m.upfront, horizon, (month) => {
          let quote: DealerQuote | undefined;
          result(installed(month), installed(month - 1), month, 0, (value) => {
            quote = value;
          });
          if (!quote) throw Error('Missing live dealer quote');
          return quote;
        });
        if (funding.conditionalPayback !== a.payback) throw Error('Dealer ramp mismatch');
        return { ...a, payback: funding.payback, funding };
      });
      const first = available ? curve.first : null;
      const next = curve.crossings.find((x) => x.volume > current && x.after >= 0);
      const contribution = observed
        ? observed.income + observed.ftp + net - round(cost * observed.expense)
        : curve.contribution;
      const installed = first === null || !current ? 0 : Math.min(1, first / current);
      const added = first === null ? 0 : Math.max(0, first - current);
      return {
        ...curve,
        ...(quote ? { incremental: quote } : {}),
        observed,
        available,
        paybackMonths: available ? horizon : 0,
        fundReady: !!terms?.fund && nextMonth >= ready && available,
        current,
        contribution,
        first,
        attainable: first !== null,
        crossingAum: first === null ? null : round(installed * (w?.total ?? 0) + added * aum),
        crossingAccounts: first === null ? null : installed * (w?.accounts ?? 0) + added * accounts,
        capacityGap: result(curve.capacity),
        distance: contribution >= 0 ? 0 : next ? next.volume - current : null,
        cases,
      };
    }),
  );
}

export function wealthStudy(c: BankConfig) {
  const q = c.wealth,
    s = q.study,
    t = c.service.pools.wealth;
  const salary = (name: string) => c.staffing.roles[name]?.salary ?? 0;
  const pay = (seats: number) =>
    round(
      (seats *
        (salary(t.producer) + t.supportRatio * salary(t.support) + t.managerRatio * salary(t.manager)) *
        c.staffing.pay.loading *
        100) /
        12,
    );
  const paths = [];
  for (const share of [1, ...s.shares])
    for (const capacity of share === 1 ? s.capacities : [c.service.partnerCapacity])
      for (const seats of share === 1 ? [t.minimum, t.minimum * 2] : [0])
        for (const ticket of s.tickets)
          for (const market of s.market)
            for (const retention of s.retention)
              for (const referral of s.referrals)
                for (const adoption of share === 1 ? s.adoption : [0]) {
                  const model = {
                    current: 0,
                    capacity: share === 1 ? seats * capacity : capacity,
                    share,
                    prices: 1,
                    fixed:
                      (share === 1 ? pay(seats) + t.fixed : round(t.fixed * c.service.partnerCost)) +
                      c.service.sharedCents,
                    upfront: s.installation,
                    ramp: s.ramp,
                  };
                  const assumptions = { ticket, market, retention, referral, adoption };
                  const curves = wealthCurves(c, model, undefined, assumptions);
                  paths.push({ seats, model, assumptions, curves });
                }
  const curves = paths.flatMap((p) => p.curves);
  return {
    bands: [q.band, q.partnerBand, q.payback],
    crossings: curves.reduce((n, x) => n + x.crossings.length, 0),
    unattainable: curves.filter((x) => !x.attainable).length,
    recoveries: curves.flatMap((x) => x.cases).filter((x) => x.payback !== null).length,
    paths,
  };
}
