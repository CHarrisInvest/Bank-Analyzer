/** Player's side of the common settlement at 11a (06 §2.3, 07 §§9,11,
 * 10 §3). The industry book owns the rights and collection calendar. */
import { credit, debit, openPeriod, post, type Ledger, type PostingLine } from '../accounting/ledger';
import { cents } from '../core/money';
import { matchedBalances, type MatchedLoan } from '../industry/matched-loans';
import type { OpenIndustryMonth } from '../industry/month';
import { cashBalance, checkLoanLedger, type PlayerBank } from './bank';
import type { Catalog } from './catalog';

function productTotals() {
  return { face: 0, premium: 0, discount: 0, pastDue: 0, lateBasis: 0, acl: 0, loss: 0 };
}

export interface PlayerMatchedBook {
  readonly month: number;
  /** Includes mandates with only a recovery claim outstanding. */
  rights: number;
  readonly products: ReturnType<typeof productTotals>[];
}

/** From the same credit pass as the receipts. One per right with player
 * principal left or disposed of this month. ACL is the final funded CECL
 * target in cents for all player slots together, after the player's
 * forecasts and overlay. No unused commitment. Past due means 90+ or
 * nonaccrual. A defaulted note's shortfall goes through the allowance. */
export interface MatchedCredit {
  readonly id: string;
  readonly acl: number;
  readonly pastDue: boolean;
  readonly sale?: 'performing' | 'default';
}

function check(ok: boolean): asserts ok {
  if (!ok) throw new RangeError('Invalid player loan settlement');
}

function amount(n: number) {
  check(n >= 0);
  return cents(n);
}

function hold(row: ReturnType<typeof productTotals>, face: number, basis: number) {
  amount(face + cents(basis));
  check(face > 0 || !basis);
  row.face = amount(row.face + amount(face));
  row.premium = amount(row.premium + Math.max(0, basis));
  row.discount = amount(row.discount + Math.max(0, -basis));
}

type Settlement = ReturnType<OpenIndustryMonth['settle']>;
type Rights = readonly { readonly loan: MatchedLoan }[];

const owns = (loan: MatchedLoan) => loan.shares.some(s => s.owner === 'player');

/** After ordinary credit, provision and accrual, before funding and tax.
 * Keep the opening industry rights across tick.settle. Consume its result
 * once. On rejection discard both the open tick and its mutated state.
 * Player sales and retained origination require separate source delivery. */
export function settlePlayerPurchases(c: Catalog, bank: PlayerBank, opening: Rights,
  result: Settlement, assessments: readonly MatchedCredit[]): void {
  const { ledger, loans } = bank;
  const month = openPeriod(ledger);
  const old = loans.matched;
  const before = new Map<string, MatchedLoan>();
  for (const { loan } of opening) if (owns(loan)) {
    check(loan.month === month - 1 && !before.has(loan.id));
    before.set(loan.id, loan);
  }
  check(month >= 0 && (!old || old.month === month - 1) && before.size === (old?.rights ?? 0));
  const reviews = new Map(assessments.map(x => [x.id, x]));
  check(reviews.size === assessments.length);
  const issues = result.issued.filter(x => x.loans.some(owns));
  const service = result.serviced.filter(x => owns(x.loan));
  check(service.length === before.size);
  if (!issues.length && !service.length) {
    check(!reviews.size);
    return;
  }
  check(!checkLoanLedger(c, bank).length);
  const matched: PlayerMatchedBook = { month, rights: 0, products: c.loans.map(productTotals) };
  const prior = c.loans.map(productTotals);
  const seen = new Set<string>();
  const next = { ...loans, matched, allowance: loans.allowance.slice(), provision: loans.provision.slice(),
    chargedOff: loans.chargedOff.slice(), recovered: loans.recovered.slice(), interest: loans.interest.slice() };
  // Post to a private balance vector and an append-only journal tail.
  // Reject overflow or a bad last ticket before writing any player entry.
  const draft: Ledger = { ...ledger, balances: ledger.balances.slice(), journal: [],
    journalOffset: ledger.journalOffset + ledger.journal.length };
  const { roles } = c;
  let spent = 0;
  function entry(product: number, id: string, source: string) {
    const p = c.loans[product];
    if (!p) throw new RangeError('Unknown matched product');
    const { id: productId, ledger: accounts } = p;
    const lines: PostingLine[] = [];
    let sum = 0;
    function line(code: string, value: number, kind: string) {
      sum = cents(sum + cents(value));
      const dims = { product: productId, right: id, kind };
      if (value) lines.push(value > 0 ? debit(code, cents(value), dims) : credit(code, cents(-value), dims));
    }
    function basis(start: number, end: number) {
      line(roles.deferredLoanCosts, Math.max(0, end) - Math.max(0, start), 'premium');
      line(roles.deferredLoanFees, Math.min(0, end) - Math.min(0, start), 'discount');
    }
    function income(interest: number, accretion: number, fee: number) {
      line(accounts.interestIncome, -amount(interest), 'interest');
      line(accounts.interestIncome, -accretion, 'accretion');
      line(roles.loanServicingFees, -amount(fee), 'servicing');
      next.interest[product] = cents(Number(next.interest[product]) + cents(interest + accretion));
    }
    function finish() {
      check(sum === 0);
      post(c.chart, draft, { period: month, phase: 'corporate', source, lines });
    }
    return { line, basis, income, finish, account: accounts.balance };
  }

  function closing(loan: MatchedLoan, disposed: number) {
    const { id, listing } = loan;
    const target = matched.products[listing.lot.product];
    if (!target) throw new RangeError('Unknown matched product');
    check(!seen.has(id) && loan.month === month);
    seen.add(id);
    const balances = matchedBalances(loan);
    let face = 0, basis = 0;
    loan.shares.forEach((s, i) => {
      if (s.owner !== 'player') return;
      const held = Number(balances[i]);
      hold(target, held, s.basis);
      face = amount(face + held);
      basis = cents(basis + s.basis);
    });
    if (loan.balance || loan.claims.length) matched.rights++;
    if (!face && !disposed) return;
    const review = reviews.get(id);
    if (!review) throw new RangeError('Missing matched credit assessment');
    reviews.delete(id);
    check(typeof review.pastDue === 'boolean' && (face > 0 || (!review.pastDue && review.acl === 0)) &&
      (disposed ? review.sale === 'default' || review.sale === 'performing' : review.sale === undefined));
    target.acl = amount(target.acl + amount(review.acl));
    if (review.pastDue) {
      target.pastDue = amount(target.pastDue + face);
      target.lateBasis = cents(target.lateBasis + basis);
    }
    return review.sale;
  }

  for (const sale of issues) {
    for (const loan of sale.loans) if (owns(loan)) {
      const { product, owner } = loan.listing.lot;
      check(owner !== 'player' && loan.listing.month === month && !before.has(loan.id));
      closing(loan, 0);
      for (const s of loan.shares) if (s.owner === 'player') {
        check(s.face > 0 && s.cost > 0 && s.basis === s.cost - s.face && !loan.claims.length &&
          loan.balance === loan.shares.reduce((n, x) => amount(n + amount(x.face)), 0));
        spent = amount(spent + amount(s.cost));
        const e = entry(product, loan.id, 'loans.matchedPurchase');
        e.line(e.account, s.face, 'purchased');
        e.basis(0, s.basis);
        e.line(roles.cash, -s.cost, 'consideration');
        e.finish();
      }
      for (const r of sale.accrued) if (r.owner === 'player') {
        check(sale.loans.length === 1);
        const e = entry(product, loan.id, 'loans.matchedOpening');
        e.line(roles.cash, amount(r.cash), 'opening');
        e.income(r.interest, 0, r.fee);
        e.finish();
      }
    }
  }
  // Never spend this month's service proceeds or assume plug funding.
  if (spent) check(spent <= cents(cashBalance(c, bank)));

  for (const { loan, rows, closed } of service) {
    const { id } = loan;
    const { product } = loan.listing.lot;
    const start = before.get(id), was = prior[product], target = matched.products[product];
    if (!start || !was || !target) throw new RangeError('Missing matched opening');
    before.delete(id);
    check(start.listing.lot.product === product && start.shares.length === rows.length &&
      rows.length === loan.shares.length && closed === (!loan.balance && !loan.claims.length));
    const first = matchedBalances(start), last = matchedBalances(loan);
    const disposed = rows.reduce((n, r) => r.owner === 'player' ? amount(n + amount(r.disposed)) : n, 0);
    const sale = closing(loan, disposed);
    rows.forEach((r, i) => {
      const s = start.shares[i], end = loan.shares[i];
      if (!s || !end || s.owner !== r.owner || end.owner !== r.owner) throw new RangeError('Wrong matched owner');
      if (r.owner !== 'player') return;
      check(r.cash === amount(amount(r.interest) + amount(r.fee) + r.repaid + amount(r.proceeds) + amount(r.recovered)) &&
        r.opening === first[i] && r.principal === last[i] && end.basis === r.basis &&
        r.opening - amount(r.repaid) - amount(r.charged) - r.disposed === r.principal && r.inKind === 0);
      hold(was, r.opening, s.basis);
      const shortfall = sale === 'default' ? Math.max(0, -r.gain) : 0;
      const loss = amount(amount(r.loss) + shortfall);
      target.loss = amount(target.loss + loss);
      next.chargedOff[product] = amount(Number(next.chargedOff[product]) + loss);
      next.recovered[product] = amount(Number(next.recovered[product]) + amount(r.recovered));
      const e = entry(product, id, 'loans.matchedService');
      e.line(roles.cash, amount(r.cash), 'received');
      e.line(e.account, r.principal - r.opening, 'principal');
      e.basis(s.basis, r.basis);
      e.income(r.interest, r.accretion, r.fee);
      e.line(roles.loanSaleGains, -(r.gain + shortfall), 'disposition');
      e.line(roles.allowance, loss, 'chargedOff');
      e.line(roles.allowance, -r.recovered, 'recovered');
      e.finish();
    });
  }
  check(!before.size && !reviews.size);
  matched.products.forEach((m, i) => {
    const opening = prior[i], held = old?.products[i];
    check(opening?.face === (held?.face ?? 0) && opening?.premium === (held?.premium ?? 0) &&
      opening?.discount === (held?.discount ?? 0));
    const delta = cents(m.acl - (held?.acl ?? 0));
    const recovered = cents(Number(next.recovered[i]) - Number(loans.recovered[i]));
    const provision = cents(delta + cents(m.loss - recovered));
    next.allowance[i] = amount(Number(loans.allowance[i]) + delta);
    next.provision[i] = cents(Number(loans.provision[i]) + provision);
    if (provision) {
      const e = entry(i, 'product', 'loans.matchedProvision');
      e.line(roles.provision, provision, 'provision');
      e.line(roles.allowance, -provision, 'allowance');
      e.finish();
    }
  });
  check(!checkLoanLedger(c, { ...bank, loans: next, ledger: draft }).length);
  ledger.balances.set(draft.balances);
  for (const row of draft.journal) ledger.journal.push(row);
  for (const key of ['allowance', 'provision', 'chargedOff', 'recovered', 'interest'] as const)
    loans[key].set(next[key]);
  loans.matched = matched;
}
