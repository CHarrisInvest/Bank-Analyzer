import { periodRecord } from '../accounting/ledger';
import { incomeTotals } from '../accounting/selectors';
import type { Catalog } from '../bank/catalog';
import { ratePositions, RATE_LINES } from '../bank/rate-positions';
import { incomeWork, staticIncome } from '../bank/rate-risk';
import { roundHalfAway as round } from '../core/money';
import { MONTHS_PER_YEAR as Y } from '../core/time';
import { decisionsOf } from '../game/month/parts';
import type { GameState } from '../game/state';
import { median } from './comparables';
import { annualFee } from './ratings';
import { parentCosts } from './operations';
import { preferredCost, resetRate } from './terms';
import type { Books } from './capital';

/** Replace the static balance sheet's rolling issue assumption with the actual
 * remaining schedule. No new issue, renewal, voluntary redemption or draw.
 * The coupon on noncumulative preferred is an economic claim even when skipped. */
export function claims(c: Catalog, s: GameState, m: number) {
  const r = c.config.instruments;
  const side = () => ({ interest: 0, amortization: 0, preferred: 0, principal: 0, accrued: 0, face: 0 });
  const bank = side(),
    parent = side();
  let preferred = 0,
    preference = 0,
    reinvestmentLost = 0;
  for (const i of s.bank.finance.issues) {
    if (i.retired !== null) continue;
    const p = i.terms.entity === 1 ? bank : parent;
    const pref = i.terms.kind === 'preferred';
    if (pref) {
      preferred += i.par - i.adjustment;
      preference += i.par;
    } else {
      p.face += i.par;
      p.accrued += i.accrued;
    }
    const remaining = i.maturity === null ? Y : Math.max(0, i.maturity - m);
    const months = Math.min(remaining, Y);
    const fixed = Math.min(months, i.nextReset === null ? months : Math.max(0, i.nextReset - m));
    const coupon = round((i.par * (fixed * i.coupon + (months - fixed) * resetRate(i, s.rates, r))) / Y);
    if (pref) {
      p.preferred += coupon;
      continue;
    }
    p.interest +=
      coupon + (i.terms.kind === 'line' ? round(((i.quote.subscribed - i.par) * r.commitment * months) / Y) : 0);
    const life = Math.max(1, (i.maturity ?? i.start + r.reset) - m);
    p.amortization += round(i.adjustment * Math.min(1, Y / life));
    if (i.maturity !== null && remaining <= Y) {
      p.principal += i.par;
      if (p === bank) reinvestmentLost += round((i.par * s.rates.iorb * (Y - months)) / Y);
    }
  }
  return { bank, parent, preferred, preference, reinvestmentLost };
}

export function observation(c: Catalog, s: GameState, m: number, group: Books | null) {
  const row = s.summaries.at(-1);
  if (!row) throw Error('Missing earnings');
  const a = incomeTotals(c.chart, periodRecord(s.bank.ledger, m).activity);
  let formation = 0;
  for (const f of s.organization.cases) {
    if (f.filed === m) formation += f.filingCents;
    if (f.status === 'effective' && f.effective === m) formation += f.closingCents;
  }
  const rating = s.ratings.bank.events.at(-1);
  const expense =
    a.noninterestExpense - (s.organization.parent ? 0 : s.access.at(-1)?.total ?? 0) - formation - (rating?.action === 'fee' && rating.month === m ? rating.cents : 0);
  const external = s.distributions.orders
    .filter((o) => o.declared === m && !o.internal && o.mandate.command.action === 'policy')
    .reduce((n, o) => n + o.amount, 0);
  const reported = group?.consolidated.netIncome ?? row.netIncome;
  const release =
    row.netIncome -
    (s.ratings.core.at(-1) ?? row.netIncome) -
    round(Math.max(0, a.securitiesGains) * (1 - row.taxRate));
  return {
    month: m,
    reported,
    bankNet: row.netIncome,
    external,
    expense,
    formation,
    fees: a.noninterestIncome,
    provision: a.provision,
    netLoss: row.netChargeOffs,
    deposits: row.deposits,
    assets: row.totalAssets,
    preferred: preferredCost(s.bank.finance, m, m + 1, false),
    gains: a.securitiesGains,
    release,
    deferred: s.bank.tax.deferredExpense,
    carry: s.bank.tax.disallowedCarry,
    premium: s.bank.tax.disallowedPremium,
    bankPretax: a.pretaxIncome,
    groupPretax: group?.consolidated.pretaxIncome ?? a.pretaxIncome,
  };
}
export type Observation = ReturnType<typeof observation>;

export function earningPower(
  c: Catalog,
  s: GameState,
  m: number,
  history: Observation[],
  debt: ReturnType<typeof claims>,
) {
  const d = decisionsOf(s),
    tax = c.config.tax;
  const r = c.config.valuation;
  const sum = (k: keyof Observation) => history.reduce((a, b) => a + b[k], 0);
  const annual = (k: keyof Observation) => round((sum(k) * Y) / history.length);
  // Avoid recognizing a branch premium or one large transaction in perpetuity.
  const typical = median(history.map((h) => h.fees)) ?? 0;
  const fees = Math.min(annual('fees'), round(Y * typical));
  const runRate=Y*(s.access.at(-1)?.recurring??0);
  const expense = (s.organization.parent?0:runRate) + annual('expense') + (s.ratings.bank.since === null ? 0 : annualFee);
  const provision = round(
    Math.max(0, annual('provision')) * r.provisionWeight + Math.max(0, annual('netLoss')) * (1 - r.provisionWeight),
  );
  const positions = ratePositions(
    c,
    { ...s.bank, finance: { ...s.bank.finance, issues: [] } },
    s.rates,
    m + 1,
    d.depositAssumptions,
    d.autoInvest?.maturityMonths ?? c.config.player.securitiesPolicy.maturityMonths,
  );
  const income = (p: typeof positions) => round(staticIncome(c, p, incomeWork(p, Y), s.rates, Y, null));
  const depositCost = 0 - income(positions.filter((p) => RATE_LINES[p.line]?.startsWith('deposits.')));
  const exempt = income(positions.filter((p) => p.exempt));
  const interest = income(positions) - debt.reinvestmentLost - debt.bank.interest - debt.bank.amortization;
  const parent = s.organization.parent;
  const overhead = parent
    ? runRate + parentCosts(c, m + 1, !!parent.review?.input.overdue).reduce((n, l) => n + Y * l.amount, 0) +
      (s.ratings.parent.since === null ? 0 : annualFee)
    : 0;
  const parentPretax = 0 - overhead - debt.parent.interest - debt.parent.amortization;
  const bankPretax = interest + fees - expense - provision;
  // Fully taxed sustainable profit. Timing, loss use and deferred credits are
  // finite; no transfer of a parent's loss or recognition of tax on losses.
  const charge = (base: number, relief = 0) =>
    round(Math.max(0, base - relief) * tax.federalRate + Math.max(0, base) * tax.stateRate);
  const bankTax = charge(bankPretax, exempt - annual('carry') - annual('premium'));
  const parentTax = charge(parentPretax);
  const earnings = bankPretax - bankTax + parentPretax - parentTax - debt.bank.preferred - debt.parent.preferred;
  const recurringMonths = history.map((h) => {
    const base = h.bankPretax - h.gains + h.formation + Math.min(0, typical - h.fees);
    const other = h.groupPretax - h.bankPretax;
    return base - charge(base) + other - charge(other) - h.preferred;
  });
  const recurring = recurringMonths.reduce((a, b) => a + b, 0);
  const deviation = recurringMonths.reduce((n, x) => n + Math.abs(x - recurring / history.length), 0);
  return {
    reported: sum('reported'),
    reportedCommon: sum('reported') - sum('preferred'),
    recurring,
    volatility: (Y * deviation) / Math.max(1, sum('assets')),
    months: history.length,
    gains: sum('gains'),
    release: sum('release'),
    deferred: sum('deferred'),
    formation: sum('formation'),
    observedFees: annual('fees'),
    fees,
    expense,
    observedProvision: annual('provision'),
    netLoss: annual('netLoss'),
    provision,
    interest,
    depositCost,
    exempt,
    bankPretax,
    bankTax,
    overhead,
    parentPretax,
    parentTax,
    earnings,
    ordinary: annual('external'),
  };
}
