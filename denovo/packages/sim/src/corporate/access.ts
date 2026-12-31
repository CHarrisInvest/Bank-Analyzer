/** Public access is a legal status. Only a prior execution supports market float.
 * Measure float with the preceding close, on the effective register at 11a. */
import { tiers, type Offering, type Tier } from '@denovo/config';
import { periodRecord, post, debit, credit } from '../accounting/ledger';
import { incomeTotals } from '../accounting/selectors';
import type { Catalog } from '../bank/catalog';
import { cents, fromDollars, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR as Y } from '../core/time';
import { restrictionsOf } from '../game/enforcement';
import type { GameState } from '../game/state';
import type { Offer } from './common';
import type { Organization } from './organization';
import { program, registeredSale, retirement, termsAt, affiliate, tenderPrice } from './programs';
import { scale, parAt } from './register';
import { table, type Register } from './register';
import { debtDefault } from './terms';

type Listing = Organization['listing'];
type Rules = Catalog['config']['access'];
export const administrative = (a: Offering['action']) => ['list', 'uplist', 'delist', 'deregister'].includes(a);
export const publicAction = (a: Offering['action']) =>
  program(a) || administrative(a) || a === 'ipo' || a === 'takePrivate';
export const privateOwners = (l: Listing) => l === 'private' || l === 'takenPrivate';
export const venue = (l: Listing): l is Tier => tiers.some((t) => t === l);
export const qualifiesTier = (r: Rules, t: Tier, equity: number) => equity >= fromDollars(r[t].equity);
export const mustRegister = (r: Rules, count: number) => count >= r.register;
export const mayExit = (r: Rules, count: number) => count < r.exit;
export function classify(r: Rules, registered: boolean, float: number | null, revenue: number | null) {
  if (!registered) return 'none';
  if (float === null) return 'unmeasured';
  if (float >= fromDollars(r.large)) return 'large';
  if (float >= fromDollars(r.accelerated) && (revenue === null || revenue >= fromDollars(r.revenue)))
    return 'accelerated';
  return 'nonaccelerated';
}
export function floatEvidence(r: Rules, row: Register, value: number | null, baseShares: number) {
  let affiliates = 0;
  for (const p of row.positions) {
    if (affiliate(p, row, r.affiliate)) affiliates += p.shares;
  }
  const shares = row.shares - affiliates;
  // Preserve the half cent even when the intermediate product exceeds 2^53.
  const float =
    value === null
      ? null
      : Number((2n * BigInt(value) * BigInt(shares) + BigInt(baseShares)) / (2n * BigInt(baseShares)));
  return { affiliates, shares, baseShares, value, float };
}
function marketFloat(
  r: Rules,
  s: GameState,
  m: number,
  row: Register,
  baseShares: number,
): ReturnType<typeof floatEvidence> & { quote: number | null; quoted: number | null } {
  const close: { price: number | null; volume: number; cap: number | null } | undefined = s.trading.rows.findLast(
    (x) => x.month === m - 1,
  );
  const quote = close?.volume && close.price ? close.price / scale(s, m - 1, m) : null;
  const prior = floatEvidence(r, row, null, baseShares);
  return {
    ...prior,
    value: close?.volume ? close.cap : null,
    quote,
    quoted: quote ? m - 1 : null,
    float: quote ? roundHalfAway(prior.shares * quote) : null,
  };
}
function annualRevenue(c: Catalog, s: GameState, m: number) {
  if (m < Y) return null;
  let total = 0;
  for (let i = m - Y; i < m; i++) {
    const a = incomeTotals(c.chart, periodRecord(s.bank.ledger, i).activity);
    total += a.interestIncome + a.noninterestIncome + a.securitiesGains;
  }
  return total;
}
export function accessGate(c: Catalog, s: GameState, t: Offering, row: Register, m: number) {
  const r = c.config.access,
    l = s.organization.listing,
    a = t.action;
  if (!publicAction(a)) return a === 'repurchase' && !privateOwners(l) ? 'Public repurchase unavailable' : null;
  const last = s.access.at(-1);
  const v = s.valuation.history.at(-1);
  const action = restrictionsOf(c, s, m).action;
  const parent = s.organization.parent;
  if (s.organization.cases.some((x) => x.kind === 'bhc' && x.status === 'approved' && x.effective === m))
    return 'Issuer exchange pending';
  if (!v || v.claim.failed || s.organization.issuer !== t.issuer || s.status !== 'active') return 'No active issuer';
  if (
    action === 'formal' ||
    action === 'consent' ||
    s.enforcement.restoration >= 0 ||
    parent?.review?.order ||
    parent?.review?.request ||
    parent?.review?.restricted ||
    debtDefault(s.bank.finance, 1) ||
    debtDefault(s.bank.finance, 2) ||
    s.bank.finance.issues.some((i) => i.retired === null && i.skipped !== null) ||
    !s.bank.capital?.wellCapitalized ||
    s.bank.capital.deNovoLeverageShortfall
  )
    return 'Standing, support or prior claims';
  if (program(a)) {
    if (!venue(l) || last?.deficient !== null || !qualifiesTier(r, l, v.claim.book))
      return 'No current listing in good standing';
    if (a === 'split')
      return t.shares !== row.shares || parAt(c, row) % 2 ? 'Require a two-for-one split at whole cent par' : null;
    if (t.tier && (tiers.indexOf(t.tier) <= tiers.indexOf(l) || !qualifiesTier(r, t.tier, v.claim.book)))
      return 'Ineligible uplist';
    if (a === 'atm' && (l === 'otc' || !last.registered)) return 'Require national or premier registration';
    if (retirement(a) && s.trading.rows.at(-1)?.restricted) return 'Restricted period';
    const x = termsAt(c, s, a, t.shares, m);
    if (
      a === 'accelerated' &&
      (l === 'otc' || (s.trading.rows.at(-1)?.cap ?? 0) < fromDollars(c.config.common.market.large))
    )
      return 'Require large cap and dealer access';
    if (!x.quote) return 'No independent preceding close';
    if (a === 'tender' && !tenderPrice(x.quote, t.price)) return 'Tender outside premium band';
    if ((a === 'market' || a === 'accelerated') && t.price < x.price) return 'Above price ceiling';
    if (registeredSale(a) && t.price > x.price) return 'Below price floor';

    return null;
  }
  if (a === 'deregister')
    return last?.registered && mayExit(r, table(row).count) && l !== 'national' && l !== 'premier'
      ? null
      : 'Continuing reporting obligation';
  if (a === 'delist') return venue(l) ? null : 'Already unlisted';
  if (a === 'takePrivate') {
    if (privateOwners(l) || row.shares !== t.shares || row.positions.some((p) => p.holder === 'sponsor'))
      return 'Require full third-party transfer';
    if (t.price * t.shares > fromDollars(r.fund)) return 'Sponsor cash insufficient';
    if (v.result.value === null || t.price < roundHalfAway((v.result.value * (1 + r.premium)) / row.shares))
      return 'Insufficient premium or unsupported value';
    if (t.price > roundHalfAway((v.result.value * (1 + r.maxPremium)) / row.shares)) return 'Above sponsor bid ceiling';
    return null;
  }
  if (!t.tier || !qualifiesTier(r, t.tier, v.claim.book)) return 'Insufficient prior tangible common equity';
  if (a !== 'ipo' && !floatEvidence(r, row, null, row.shares).shares) return 'No independent holders';
  if (a === 'uplist') return venue(l) && tiers.indexOf(t.tier) > tiers.indexOf(l) ? null : 'Require higher venue';
  if (venue(l) || (a === 'ipo' && !privateOwners(l))) return 'Already public or listed';
  if (a === 'ipo') {
    const value = v.result.value;
    if (
      !value ||
      t.price < roundHalfAway((value * (1 - r.maximumDiscount)) / row.shares) ||
      t.price > roundHalfAway((value * (1 - r.minimumDiscount)) / row.shares)
    )
      return 'Outside fair-value pricing band';
  }
  return null;
}

export function preparation(r: Rules, a: Offering['action']) {
  return a === 'split'
    ? 0
    : a === 'ipo'
      ? fromDollars(r.legal + r.audit)
      : publicAction(a)
        ? fromDollars(r.application)
        : 0;
}
function monthly(r: Rules, l: Listing, registered: boolean, filer: ReturnType<typeof classify>) {
  const a = r.annual;
  const publicCompany = !privateOwners(l) || registered;
  const sox = filer === 'accelerated' || filer === 'large';
  const charge = (dollars: number) => fromDollars(dollars / Y);
  return {
    venue: venue(l) ? charge(r[l].annual) : 0,
    filing: registered ? charge(a.filing) : 0,
    audit: registered ? charge(a.audit) : 0,
    counsel: registered ? charge(a.counsel) : 0,
    relations: publicCompany ? charge(a.relations) : 0,
    insurance: publicCompany ? charge(a.insurance) : 0,
    committees: publicCompany ? charge(a.committees) : 0,
    executive: publicCompany ? charge(a.executive) : 0,
    staff: registered ? charge(a.staff) : 0,
    attestation: sox ? charge(a.attestation) : 0,
    largeSupplement: filer === 'large' ? charge(a.largeSupplement) : 0,
  };
}
/**
 * What being public costs the issuer in a month, as it is known now: its yearly costs by the month, and of an order signed and still
 * to come what preparing it costs as it is filed, and its entry and the new market's yearly costs from the month it takes effect.
 */
export function listingBill(c: Catalog, s: GameState, month: number) {
  const r = c.config.access, last = s.access.at(-1), o = s.common.orders.at(-1), now = last?.recurring ?? 0;
  if (o?.status !== 'pending' || !publicAction(o.terms.action)) return now;
  const { action, tier, settle } = o.terms, prepared = !o.previous && o.filed === month ? preparation(r, action) : 0;
  if (!tier || month < settle || o.clearance === 'denied') return now + prepared;
  const registered = !!last?.registered || action === 'ipo' || action === 'followOn' || tier === 'national' || tier === 'premier';
  const yearly = Object.values(monthly(r, tier, registered, last?.registered ? last.filer : 'none')).reduce((n, x) => n + x, 0);
  return yearly + prepared + (month === settle ? fromDollars(r[tier].entry) : 0);
}
type Prior = { listing: Listing; registered: boolean; filer: ReturnType<typeof classify>; deficient: number | null };
function measure(
  c: Catalog,
  s: GameState,
  m: number,
  prior: Prior | undefined,
  row: Register,
  orders: Offer[],
  v: { claim: { shares: number; book: number }; result: { value: number | null } },
) {
  const r = c.config.access;
  const settled = orders.find((o) => o.status === 'settled' && o.closed === m)?.terms;
  const filing = orders.find((o) => !o.previous && o.filed === m && (o.status !== 'cancelled' || o.closed !== m));
  const a = settled?.action;
  let listing: Listing =
    settled?.tier ??
    (a === 'takePrivate' ? 'takenPrivate' : a === 'delist' ? 'unlisted' : (prior?.listing ?? 'private'));
  let deficient: number | null = null;
  if (venue(listing) && !qualifiesTier(r, listing, v.claim.book)) {
    deficient = prior?.deficient ?? m;
    if (m - deficient >= r.cure) {
      listing = 'unlisted';
      deficient = null;
    }
  }
  const records = table(row).count;
  const registered =
    a !== 'deregister' &&
    (!!prior?.registered ||
      mustRegister(r, records) ||
      a === 'ipo' ||
      a === 'followOn' ||
      listing === 'national' ||
      listing === 'premier');
  const evidence = marketFloat(r, s, m, row, v.claim.shares);
  const revenue = annualRevenue(c, s, m);
  const test = classify(r, registered, evidence.float, revenue);
  // Missing evidence cannot terminate an existing attestation obligation.
  const filer = test === 'unmeasured' && prior?.registered ? prior.filer : test;
  const charges = monthly(r, listing, registered, filer);
  const recurring = Object.values(charges).reduce((n, x) => n + x, 0);
  const fixed = filing ? preparation(r, filing.terms.action) : 0;
  const entry = settled?.tier ? fromDollars(r[settled.tier].entry) : 0;
  const issuer = m >= (s.organization.entities[1]?.since ?? Infinity) ? 2 : 1;
  return {
    month: m,
    through: m - 1,
    issuer,
    listing,
    deficient,
    registered,
    filer: filer as Prior['filer'],
    records,
    evidence,
    revenue,
    sox: !!charges.attestation,
    charges,
    recurring,
    fixed,
    entry,
    total: recurring + fixed + entry,
  };
}
export type Access = ReturnType<typeof measure>;
/** Incremental amounts only. The bank and parent use the same expense leaves. */
export function publicExpenses(c: Catalog, x: Access) {
  const payroll = x.charges.staff + x.charges.executive;
  const other = x.charges.committees + x.charges.insurance;
  const cost = (id: string, amount: number) => {
    const account = c.config.opex.lines.find((l) => l.id === id)?.account;
    if (!account) throw Error('Missing public service account ' + id);
    return { kind: 'public.' + id, account, amount: cents(amount) };
  };
  return [cost('salaries', payroll), cost('other', other), cost('professional', x.total - payroll - other)];
}
export function applyAccess(c: Catalog, s: GameState, m: number) {
  const prior = s.access.at(-1),
    row = s.common.registers.at(-1),
    order = s.common.orders.at(-1);
  if (
    !row ||
    (!prior &&
      (!order || !publicAction(order.terms.action) || order.closed === order.filed) &&
      row.positions.length < c.config.access.register)
  )
    return;
  const v = s.valuation.history.at(-1) ?? { claim: { shares: row.shares, book: 0 }, result: { value: null } };
  const current = measure(c, s, m, prior, row, s.common.orders, v);
  s.access.push(current);
  s.organization.listing = current.listing;
  if (
    (prior?.listing ?? 'private') !== current.listing ||
    (prior?.registered ?? false) !== current.registered ||
    (prior?.filer ?? 'none') !== current.filer ||
    (prior?.deficient ?? null) !== current.deficient
  )
    s.alerts.push({
      kind: 'organization',
      month: m,
      severity: current.deficient === null ? 'amber' : 'red',
      policy:
        current.listing +
        ' • SEC ' +
        current.filer +
        (current.deficient === null ? '' : ' • restore equity by month ' + (current.deficient + c.config.access.cure)),
    });
  if (current.total && current.issuer === 1) {
    post(c.chart, s.bank.ledger, {
      period: m,
      phase: 'corporate',
      source: 'public.services',
      lines: [
        ...publicExpenses(c, current).map((x) => debit(x.account, x.amount)),
        credit(c.roles.cash, cents(current.total)),
      ],
    });
  }
}
export function accessProblem(c: Catalog, s: GameState, next: number, packet: boolean, tick: boolean) {
  const bad = 'Inconsistent listing, float or reporting cost';
  const rows = s.access;
  if (!Array.isArray(rows) || s.organization.listing !== (rows.at(-1)?.listing ?? 'private')) return bad;
  if (!packet && !tick && rows.length) {
    const first = s.common.orders.find((o) => o.filed < next && o.closed !== o.filed && publicAction(o.terms.action));
    const trigger = s.common.registers.find((x) => table(x).count >= c.config.access.register);
    if (rows[0]?.month !== Math.min(first?.filed ?? Infinity, Math.max(0, trigger?.month ?? Infinity))) return bad;
  }
  if (!rows.length) {
    if (
      s.common.orders.some((o) => o.filed < next && o.closed !== o.filed && publicAction(o.terms.action)) ||
      s.common.registers.some((x) => next > 0 && x.positions.length >= c.config.access.register)
    )
      return bad;
    return null;
  }
  if (rows.at(-1)?.month !== next - 1) return bad;
  for (let i = tick ? rows.length - 1 : 0; i < rows.length; i++) {
    const x = rows[i],
      prior = rows[i - 1];
    if (!x || !Number.isInteger(x.month) || x.month < 0 || (prior && prior.month + 1 !== x.month)) return bad;
    const row = s.common.registers.findLast((p) => p.month <= x.month);
    if (
      !row ||
      table(row).count !== x.records ||
      x.through !== x.month - 1 ||
      x.issuer !== (x.month >= (s.organization.entities[1]?.since ?? Infinity) ? 2 : 1) ||
      x.total !== x.fixed + x.entry + x.recurring ||
      x.recurring !== Object.values(x.charges).reduce((n, v) => n + v, 0) ||
      x.sox !== !!x.charges.attestation ||
      x.registered !== (x.filer !== 'none') ||
      ((mustRegister(c.config.access, x.records) || x.listing === 'national' || x.listing === 'premier') &&
        !x.registered)
    )
      return bad;
    if (packet) {
      const filer = classify(c.config.access, x.registered, x.evidence.float, x.revenue);
      if (
        rows.length !== 1 ||
        x.revenue !== annualRevenue(c, s, x.month) ||
        x.evidence.baseShares !== s.common.registers.findLast((p) => p.month <= x.through)?.shares ||
        (filer !== 'unmeasured' && filer !== x.filer) ||
        !['private', 'takenPrivate', 'unlisted', ...tiers].includes(x.listing) ||
        JSON.stringify(marketFloat(c.config.access, s, x.month, row, x.evidence.baseShares)) !==
          JSON.stringify(x.evidence) ||
        JSON.stringify(monthly(c.config.access, x.listing, x.registered, x.filer)) !== JSON.stringify(x.charges)
      )
        return bad;
      continue;
    }
    const v =
      x.month === 0
        ? { claim: { shares: row.shares, book: 0 }, result: { value: null } }
        : s.valuation.history[x.through];
    if (!v || JSON.stringify(x) !== JSON.stringify(measure(c, s, x.month, prior, row, s.common.orders, v))) return bad;
  }
  return null;
}

/** Explain venue capacity separately from price, consent and supervisory checks. */
export function eligibility(c: Catalog, s: GameState, row: Register) {
  const v = s.valuation.history.at(-1);
  const r = c.config.access;
  const registered = !!s.access.at(-1)?.registered;
  const l = s.organization.listing;
  return {
    through: v?.claim.month ?? null,
    issuer: s.organization.issuer,
    listing: l,
    publicOwnership: !privateOwners(l),
    registered,
    records: table(row).count,
    belowExit: mayExit(r, table(row).count),
    equity: v?.claim.book ?? null,
    venues: tiers.map((tier) => ({
      tier,
      name: r[tier].name,
      required: fromDollars(r[tier].equity),
      eligible: !!v && qualifiesTier(r, tier, v.claim.book),
      shortfall: v ? Math.max(0, fromDollars(r[tier].equity) - v.claim.book) : null,
    })),
    basis:
      'Prior closed tangible common equity. Float uses only preceding-month trading and effective nonaffiliate shares. Missing prices preserve existing obligations.',
  };
}
