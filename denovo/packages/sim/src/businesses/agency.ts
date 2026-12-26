import { interrupted } from '../shocks/interrupted';
import type {
  AgencyContract,
  BrokerageContract,
  BankConfig,
  BusinessCase,
  InsuranceProduct,
} from '@denovo/config';
import { roundHalfAway as round } from '../core/money';
import type { GameState } from '../game/state';
import type { Desk, Plan, ServiceClose } from './service';

export function appointments(t: AgencyContract, m: number) {
  const primary = m < Math.min(t.appointmentEnd, t.failure ?? Infinity, t.withdrawal ?? Infinity);
  const backup = t.alternate && m < t.alternate.end ? t.alternate : null;
  return [
    ...(primary ? [{ carrier: t.carrier, share: 1 - (backup?.share ?? 0) }] : []),
    ...(backup ? [{ carrier: backup.carrier, share: primary ? backup.share : 1 }] : []),
  ];
}
export function licenseExpiry(b: Pick<BusinessCase, 'terms' | 'relicensing'>, month: number) {
  return (
    b.relicensing?.findLast((r) => r.granted && r.due <= month)?.evidence.expires ??
    (b.terms.agency ?? b.terms.insurer ?? b.terms.titleCompany)?.expires ??
    0
  );
}
type Election = NonNullable<BrokerageContract['annuity']>;
export function matchesCarriers(t: AgencyContract, election: Election) {
  return (
    t.annuities &&
    election.carrier === t.carrier &&
    (!election.replacement || election.replacement === t.alternate?.carrier)
  );
}
// The alternate may take new introductions under a signed election. The
// original insurer keeps every outstanding contract, even through failure.
export function annuityRoute(t: AgencyContract, election: Election, month: number) {
  if (!matchesCarriers(t, election)) return null;
  const live = appointments(t, month);
  if (live.some((a) => a.carrier === election.carrier)) return 'primary';
  return live.some((a) => a.carrier === election.replacement) ? 'alternate' : null;
}

export function agencyBars(s: GameState, b: BusinessCase) {
  const t = b.terms.agency,
    m = s.meta.monthIndex;
  if (!t) return [];
  const bars: string[] = [];
  if (t.state !== s.setup.homeState || licenseExpiry(b, m) <= m) bars.push('Home license missing or expired');
  if (t.interruption && m >= t.interruption.start && m < t.interruption.end)
    bars.push('Appointment interrupted');
  if (!appointments(t, m).length) bars.push('No appointed carrier');
  return bars;
}
export function terminated(s: GameState, b: BusinessCase) {
  return (
    !!b.terms.agency &&
    b.terms.route.mode === 'partner' &&
    (b.status === 'effective' || b.status === 'suspended') &&
    !appointments(b.terms.agency, s.meta.monthIndex).length
  );
}
export function creditFiles(s: GameState, t: AgencyContract) {
  return s.bank.loans.material.loans
    .filter((l) => l.balance > 0 && !l.lead && t.loans?.includes(l.id))
    .map((l) => ({ id: l.id, county: l.county, eligible: l.stage === -1 && !l.exit, balance: l.balance }));
}
export function lockAgency(
  c: BankConfig,
  s: GameState,
  d: Desk,
  a: Plan,
  b: BusinessCase,
  available: number,
) {
  const t = b.terms.agency;
  // An authority-only case from Stage 2 can hold capital but cannot write a policy.
  const last = d.history.at(-1);
  const cost = a.fixed && t ? round(c.agency.oversight * a.prices) : 0;
  if (!t || interrupted(s, b.id) || agencyBars(s, b).length) a.operational = false;
  const team = c.service.pools.insurance;
  const mandatory =
    cost +
    a.payroll +
    a.severance +
    a.fixed +
    a.termination +
    round((team.step + (a.opening + a.backlog) * team.each) * a.prices);
  if (available < mandatory) a.funding = false;
  if (t) a.room = Math.min(a.room, Math.max(0, (available - mandatory) / Math.max(1, team.each * a.prices)));
  if (!a.operational || !a.funding) {
    a.room = a.portable = 0;
    a.transferred = !!last?.transferred;
  }
  if (interrupted(s, b.id)) a.limit = 0;
  return cost;
}
export interface Policy {
  county: number;
  product: InsuranceProduct;
  carrier: string;
  loan: number | null;
  effective: number;
  // Fixed annual price per policy, commission and net distribution share.
  ticket: number;
  rate: number;
  share: number;
  units: number;
  premium: number;
  commission: number;
}
export interface InsuranceInput {
  release?: Desk['release'];
  files: ReturnType<typeof creditFiles>;
  counties: { county: number; won: number; stock: number }[];
  interrupted: boolean;
  /** The counties a storm struck this month, in order, where it struck any: their customers claim, and the carriers owe no contingent commission on what is placed there. */
  struck?: number[];
  media: number;
  leads: number;
  // The group's own insurer, once it has appointed this agency: its share of the
  // new property and casualty premium, and how much more it can cover this month.
  company?: { name: string; share: number; room: number };
  annuity: {
    source: number;
    premium: number;
    principal: number;
    gross: number;
    carrier: string;
    replacement: string | null;
    placing: string | null;
    primaryPrincipal: number;
    primaryGross: number;
  } | null;
}
type Close = Pick<
  ServiceClose,
  | 'month'
  | 'handoff'
  | 'price'
  | 'prices'
  | 'operational'
  | 'funding'
  | 'staffing'
  | 'authority'
  | 'backlog'
  | 'limit'
  | 'fixed'
  | 'won'
  | 'served'
  | 'stock'
  | 'referrals'
  | 'cross'
>;
export const activeInsurance = (
  a: Pick<Plan, 'authority' | 'operational' | 'funding' | 'staffing' | 'limit' | 'opening' | 'backlog'>,
) => a.authority && a.operational && a.funding && a.staffing && a.limit >= a.opening + a.backlog;
export function ticketDensity(c: BankConfig, t: AgencyContract, price: number) {
  return t.mix.reduce(
    (n, r) =>
      n +
      (r.share * c.service.pools.insurance.unit * 100) / round(c.agency.products[r.product].premium * price),
    0,
  );
}
export function survival(
  c: BankConfig,
  t: AgencyContract,
  a: Pick<
    Plan,
    | 'month'
    | 'handoff'
    | 'authority'
    | 'operational'
    | 'funding'
    | 'staffing'
    | 'limit'
    | 'opening'
    | 'backlog'
  >,
  prior: Prior | undefined,
  files: InsuranceInput['files'],
  county: number,
) {
  const rows = prior?.rows.filter((r) => r.county === county) ?? [];
  const renewal = activeInsurance(a) && !a.handoff;
  const q = c.agency;
  const decisions = rows.map((r) => {
    const due = r.effective + 12 === a.month;
    // Ineligibility does not rescind a signed term. At anniversary a
    // fresh placement requires the same prior-file evidence as admission.
    const file = r.loan === null ? undefined : files.find((l) => l.id === r.loan);
    const ended = r.loan !== null && !file;
    const barred = r.loan !== null && !file?.eligible;
    const failed = t.failure !== undefined && a.month >= t.failure && r.carrier === t.carrier;
    const rate = due
      ? renewal && !barred
        ? q.retention * Math.min(1, (prior?.score ?? 0) / c.satisfaction.start)
        : 0
      : 1 - q.cancel;
    const keep = ended || a.handoff || (failed && !due) ? 0 : r.units * rate;
    return { r, due, ended, failed, keep, barred };
  });
  const held = decisions.reduce((n, x) => n + x.keep, 0);
  const opening = rows.reduce((n, x) => n + x.units, 0);
  const available = files.filter(
    (l) => l.eligible && l.county === county && !rows.some((x) => x.loan === l.id),
  );
  return { decisions, held, available, churn: opening ? Math.max(0, 1 - held / opening) : 0 };
}
export function splitCents(amount: number, share: number) {
  if (!Number.isSafeInteger(amount) || amount < 0 || !(share >= 0 && share <= 1))
    throw Error('Invalid commission split');
  const [decimal, exponent] = share.toString().split('e');
  const [whole = '', fraction = ''] = (decimal ?? '').split('.');
  const denominator = BigInt('1' + '0'.repeat(fraction.length - Number(exponent ?? 0)));
  return Number((BigInt(amount) * BigInt(whole + fraction) + denominator / 2n) / denominator);
}
type Prior = {
  linked: number;
  accounts: number;
  rows: Policy[];
  score: number;
  claim: number;
  annuityClaim: number;
  primaryAnnuityClaim: number;
  primaryClaim: number;
  company?: Bill;
};
/** What the group's own insurer pays this agency and its partner for the policies it holds with it, cents. Part of the agency's own figures, never beside them. */
export interface Bill {
  gross: number;
  billed: number;
  immediate: number;
  claim: number;
  collected: number;
  reversal: number;
  clawback: number;
  returned: number;
}
export function insuranceClose(
  c: BankConfig,
  t: AgencyContract,
  h: Close,
  prior: Prior | undefined,
  x: InsuranceInput,
  share: number,
) {
  const q = c.agency,
    unit = c.service.pools.insurance.unit * 100;
  const carriers = appointments(t, h.month);
  const rows: Policy[] = [];
  let placed = 0,
    renewals = 0,
    replaced = 0,
    cancelled = 0,
    lapsed = 0,
    transferred = 0,
    refund = 0,
    clawback = 0,
    terminatedLoans = 0,
    admitted = 0;
  let deniedRenewals = 0;
  let base = 0,
    bonus = 0,
    primary = 0,
    eligible = 0,
    expiredPremium = 0,
    cancelledPremium = 0,
    transferredPremium = 0;
  const received = new Map<string, number>();
  const own = x.company;
  let left = own?.room ?? 0,
    ownBase = 0,
    ownClawback = 0,
    ownReturned = 0;
  const place = (r: Policy, units: number, renew: boolean, premium = round(units * unit)) => {
    if (units <= 0) return;
    const commission = splitCents(premium, r.rate);
    const count = premium / r.ticket;
    if (renew) renewals += count;
    else admitted += count;
    placed += premium;
    base += commission;
    if (r.carrier === t.carrier) primary += commission;
    if (own && r.carrier === own.name) {
      ownBase += commission;
      left -= premium;
    }
    if (!x.struck?.includes(r.county)) received.set(r.carrier, (received.get(r.carrier) ?? 0) + premium);
    rows.push({ ...r, units, premium, commission, effective: h.month });
  };
  for (const k of x.counties) {
    const { decisions, held, available } = survival(
      c,
      t,
      { ...h, opening: decisionsOpening(prior) },
      prior,
      x.files,
      k.county,
    );
    const scale = held ? Math.max(0, Math.min(1, (k.stock - k.won) / held)) : 0;
    for (const { r, due, keep, ended, barred } of decisions) {
      const remaining = keep * scale;
      const premium = Math.min(r.premium, round(unit * remaining));
      if (h.handoff) {
        transferredPremium += r.premium;
        transferred += r.premium / r.ticket;
        continue;
      }
      if (due) {
        expiredPremium += r.premium;
        if (barred) deniedRenewals += r.premium / r.ticket;
        else eligible += r.premium / r.ticket;
        lapsed += (r.premium - premium) / r.ticket;
        const carrier = carriers.find((v) => v.carrier === r.carrier) ?? carriers[0];
        // The group's insurer renews what it still has room for. The rest go to another carrier.
        const kept = own && own.share && r.carrier === own.name ? Math.min(remaining, left / unit) : 0;
        const rest = round(remaining * unit) - round(kept * unit);
        if (kept) place(r, kept, true);
        if (carrier && remaining > kept) {
          if (r.carrier !== carrier.carrier) replaced += (kept ? rest : premium) / r.ticket;
          place({ ...r, carrier: carrier.carrier }, remaining - kept, true, rest);
        }
      } else {
        const removed = r.premium - premium;
        const commission = Math.min(r.commission, splitCents(premium, r.rate));
        cancelledPremium += removed;
        cancelled += removed / r.ticket;
        if (ended) terminatedLoans += removed / r.ticket;
        const unexpired = (r.effective + 12 - h.month) / 12;
        refund += round(removed * unexpired);
        const returned = round((r.commission - commission) * unexpired);
        clawback += splitCents(returned, r.share);
        if (own && r.carrier === own.name) {
          ownClawback += returned;
          ownReturned += splitCents(returned, r.share);
        }
        if (remaining) rows.push({ ...r, units: remaining, premium, commission });
      }
    }
    const price = c.service.pricing[h.price];
    for (const part of t.mix) {
      const product = q.products[part.product],
        ticket = round(product.premium * price);
      const casualty = product.license === 'casualty';
      const taken = own && own.share && casualty ? Math.min(k.won * part.share * own.share, left / unit) : 0;
      const sellers = taken ? [{ carrier: own?.name ?? '', share: 0 }, ...carriers] : carriers;
      for (const v of sellers) {
        const make = (units: number, loan: number | null) =>
          place(
            {
              county: k.county,
              loan,
              product: part.product,
              carrier: v.carrier,
              share,
              ticket,
              rate: product.rate,
              effective: h.month,
              units,
              premium: 0,
              commission: 0,
            },
            units,
            false,
          );
        const amount = !taken
          ? k.won * part.share * v.share
          : v.share
            ? (k.won * part.share - taken) * v.share
            : taken;
        if (!t.loans) make(amount, null);
        else for (const loan of available) make(amount / available.length, loan.id);
      }
    }
  }
  for (const [carrier, premiums] of received)
    if (premiums >= q.threshold && h.operational) {
      const add = splitCents(premiums, q.contingency);
      bonus += add;
      if (carrier === t.carrier) primary += add;
      if (own && carrier === own.name) ownBase += add;
    }
  const premium = rows.reduce((n, r) => n + r.premium, 0);
  const accounts = rows.reduce((n, r) => n + r.premium / r.ticket, 0);
  const primaryVolume = rows.reduce((n, r) => n + (r.carrier === t.carrier ? r.premium : 0), 0);
  const concentration = premium ? Math.max(primaryVolume, premium - primaryVolume) / premium : 0;
  const delivered = h.stock ? h.served / h.stock : 1;
  const claims = accounts * q.claims;
  const complaints =
    (accounts * Math.max(0, 1 - (h.operational ? delivered : 0)) + (t.failure === h.month ? cancelled : 0)) *
    q.dispute;
  const target = Math.max(
    0,
    Math.min(
      100,
      c.satisfaction.start +
        q.servicePoints * (delivered - 1) -
        q.complaintPoints * Number(!!complaints || x.interrupted || !!replaced),
    ),
  );
  const previous = prior?.score ?? c.satisfaction.start;
  const pace = c.satisfaction.pace;
  const score = previous + (target - previous) * (target > previous ? pace.rising : pace.falling);
  const administration = round(
    (claims * q.claimCost + complaints * q.complaintCost + (h.fixed ? q.oversight : 0)) * h.prices,
  );
  const annuity = x.annuity?.gross ?? 0;
  const gross = base + bonus + annuity;
  const annuityBill = splitCents(annuity, share);
  const billed = splitCents(base + bonus, share) + annuityBill;
  const immediate = splitCents(billed, q.collection);
  const claim = billed - immediate;
  const annuityClaim = Math.min(claim, splitCents(annuityBill, 1 - q.collection));
  // Settlement rounds once on the combined invoice. With no secondary
  // policy commission, every residual policy cent belongs to the primary.
  const policyClaim = claim - annuityClaim;
  const primaryClaim =
    primary === base + bonus
      ? policyClaim
      : Math.min(policyClaim, splitCents(splitCents(primary, share), 1 - q.collection));
  const primaryAnnuityClaim = Math.min(
    annuityClaim,
    splitCents(splitCents(x.annuity?.primaryGross ?? 0, share), 1 - q.collection),
  );
  const due = prior?.claim ?? 0;
  const failed = t.failure !== undefined && t.failure <= h.month;
  const annuityDue = prior?.annuityClaim ?? 0;
  const annuityBad = failed ? (prior?.primaryAnnuityClaim ?? 0) : 0;
  const bad = failed ? (prior?.primaryClaim ?? 0) + annuityBad : 0;
  const reversal = x.interrupted ? due : bad + splitCents(due - bad, q.dispute);
  const annuityCredit = x.interrupted
    ? annuityDue
    : annuityBad + splitCents(annuityDue - annuityBad, q.dispute);
  const annuityCollected = annuityDue - annuityCredit;
  const collected = due - reversal;
  const income = billed - reversal - clawback;
  const payout = splitCents(collected + immediate, q.payout);
  // The insurer's part of each figure above, so that both books say the same.
  const company = own && bill();
  function bill(): Bill {
    const due = prior?.company?.claim ?? 0;
    const invoiced = splitCents(ownBase, share);
    const paid = splitCents(invoiced, q.collection);
    const back = x.interrupted ? due : splitCents(due, q.dispute);
    return {
      gross: ownBase,
      billed: invoiced,
      immediate: paid,
      claim: invoiced - paid,
      collected: due - back,
      reversal: back,
      clawback: ownClawback,
      returned: ownReturned,
    };
  }
  const business = rows.reduce(
    (n, r) =>
      n + (['commercial', 'benefits', 'credit', 'debt'].includes(r.product) ? r.premium / r.ticket : 0),
    0,
  );
  const households = Math.max(0, accounts - business);
  const linked = t.loans
    ? accounts
    : Math.min(
        accounts,
        Math.max(0, accounts - admitted) * (prior?.accounts ? prior.linked / prior.accounts : 0) +
          (h.won ? (h.cross * admitted) / h.won : 0),
      );
  const mediaWins = h.won ? (admitted * x.leads) / h.won : 0;
  const acquisition = mediaWins ? round(x.media / mediaWins) : null;
  const provider = base + bonus + annuity - billed;
  const recurring = accounts
    ? (rows.reduce((n, r) => n + r.commission, 0) * share * (1 - q.payout) -
        12 * (administration + h.stock * c.service.pools.insurance.each * h.prices)) /
      accounts
    : null;
  const ltv = recurring === null ? null : round(recurring / (1 - q.retention));
  return {
    inputs: x,
    rows,
    accounts,
    business,
    households,
    linked,
    mediaWins,
    provider,
    expiredPremium,
    transferredPremium,
    cancelledPremium,
    admitted,
    eligible,
    deniedRenewals,
    renewals,
    replaced,
    lapsed,
    cancelled,
    transferred,
    terminatedLoans,
    placed,
    premium,
    refund,
    clawback,
    primaryVolume,
    concentration,
    claims,
    complaints,
    score,
    administration,
    base,
    bonus,
    gross,
    billed,
    due,
    immediate,
    collected,
    reversal,
    primaryClaim,
    claim,
    annuityClaim,
    primaryAnnuityClaim,
    annuityCredit,
    annuityCollected,
    annuityIncome: annuityBill - annuityCredit,
    income,
    payout,
    ...(company ? { company } : {}),
    cash: collected + immediate - clawback,
    acquisition,
    ltv,
  };
}
function decisionsOpening(prior: Prior | undefined) {
  return prior?.rows.reduce((n, r) => n + r.units, 0) ?? 0;
}
export type AgencyClose = ReturnType<typeof insuranceClose>;
