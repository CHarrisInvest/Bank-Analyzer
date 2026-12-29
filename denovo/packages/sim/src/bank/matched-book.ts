/** Player's side of the common settlement at 11a (06 §2.3, 07 §§9,11,
 * 10 §3). The industry book owns the rights and collection calendar. */
import { leafOf } from '../accounting/coa';
import { credit, debit, entriesBetween, openPeriod, post, type Ledger, type PostingLine } from '../accounting/ledger';
import { cents, roundHalfAway } from '../core/money';
import { sameListing } from '../industry/loan-bids';
import type { LedRight } from '../industry/matched-book';
import { retainedServicer } from '../industry/led-loans';
import { placeRetainedPart, retainedBalances } from '../industry/retained-parts';
import { LATE } from '../kernels/loan-grid';
import { scheduledPrincipalShare } from '../kernels/loan-kernels';
import { cellOf, materialProblem, PAYING } from './material';
import { matchedBalances, type MatchedLoan } from '../industry/matched-loans';
import type { OpenIndustryMonth } from '../industry/month';
import { cashBalance, checkLoanLedger, type PlayerBank } from './bank';
import type { Catalog } from './catalog';
import type { MarketRates } from './market-rates';
import { titleMonth, titlePays, type TitleRate } from './title-rates';

const DAY_COUNT_BASIS = 365;

function productTotals() {
  return { face: 0, premium: 0, discount: 0, pastDue: 0, lateBasis: 0, acl: 0, loss: 0 };
}

export interface PlayerMatchedBook {
  readonly month: number;
  /** Includes mandates with only a recovery claim outstanding. */
  rights: number;
  readonly products: ReturnType<typeof productTotals>[];
  /** What pays, right by right, for what the bank's rates earn and risk. */
  readonly positions?: readonly MatchedPosition[];
}

export interface MatchedPosition extends TitleRate {
  /** The title's. */
  readonly id: string;
  readonly product: number;
  readonly tier: number;
  readonly amount: number;
  /** What it pays the bank now, a year, net of what its servicer keeps. */
  readonly rate: number;
  readonly months: number;
  /** Share of what is left repaid early in a month. */
  readonly smm: number;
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
  /** What it pays now, and the pace it is repaid ahead of its terms. */
  readonly rate?: number;
  readonly smm?: number;
  /** How that rate goes on. Fixed where it does not say. */
  readonly floats?: number;
  readonly over?: number;
  readonly resets?: NonNullable<TitleRate['resets']>;
}

function check(ok: unknown): asserts ok {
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

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const dated = retainedServicer(retainedBalances);

// Only an actual retained material credit can bypass ordinary delivery
// and purchase. A departed file must have zero face, including while
// collecting the last workout notes. Check before either book writes.
export function retainedPrimaries(c: Catalog, bank: PlayerBank, month: number, result: Settlement) {
  const { grid, material } = bank.loans;
  const issued = new Set<string>(), serviced = new Map<string, MatchedLoan>();
  // Service belongs entirely to the opening slots. A subsequent sale
  // changes only the stock checked against the file after 11a delivery.
  const sales = new Map(result.sales?.map(x => [x.loan.id, x]));
  check(sales.size === (result.sales?.length ?? 0));
  const posted = sales.size ? entriesBetween(bank.ledger, month, month)
    .filter(e => e.phase === 'corporate' && e.source === 'loans.poolSold') : [];
  const seen = new Set<number>();
  const files = new Map(material.loans.map(file => [file.id, file]));
  function retained(loan: LedRight, desk: NonNullable<Settlement['issued'][number]['primary']>,
    balances = retainedBalances(c, loan)) {
    const sale = sales.get(loan.id);
    const { primary, listing } = loan, { lot } = listing;
    const { credit, row } = desk;
    check(primary && loan.month === month && credit.primary && !seen.has(primary.loan) &&
      credit.loan === primary.loan && credit.opened === listing.month && credit.product === lot.product &&
      credit.tier === lot.tier && credit.borrower === listing.borrower && credit.asked === lot.principal &&
      credit.retained === loan.shares[0]?.face && credit.placed === lot.partial &&
      credit.balance === primary.balance && credit.paying === primary.paying && credit.rate === primary.rate &&
      row.loan === credit.loan && row.balance === primary.balance && row.rate === primary.rate &&
      row.paying === primary.paying && row.outstanding === loan.balance - primary.balance);
    seen.add(primary.loan);
    const original = loan.placements?.[0]?.first ?? loan.shares.length;
    check(loan.placements ? same(dated.view(c, loan), credit) : credit.placements === undefined);
    check(credit.parts.length === original - 1 && row.holding.length === balances.length - 1 &&
      row.holding.every((n, i) => n === balances[i + 1]) &&
      credit.parts.every((p, i) => p.member === loan.shares[i + 1]?.original &&
        p.original === loan.shares[i + 1]?.face && row.holding[i] === balances[i + 1]));
    const file = files.get(primary.loan);
    let held = primary.balance;
    if (sale) {
      check(file && listing.month < month && sale.match.listing.month === month &&
        sale.match.listing.lot.coupon === primary.rate && sale.match.listing.lot.remaining === loan.remaining &&
        sale.match.listing.lot.cell === cellOf(grid, material, file));
      const expected = placeRetainedPart(c, loan, sale.file, sale.match);
      check(same(sale, { ...expected, file: sale.file, match: sale.match }));
      if (posted.length) {
        const lines = posted.flatMap(x => x.lines).filter(x => x.dims?.right === expected.placement.ticket);
        const product = c.loans[lot.product];
        check(product && lines.length === 2 && lines[0]?.amount === expected.cash && lines[1]?.amount === -expected.sold &&
          lines[0]?.account === leafOf(c.chart, c.roles.cash) && lines[1]?.account === leafOf(c.chart, product.ledger.balance));
        held = expected.credit.balance;
      }
      check(same(file, { ...sale.file, balance: held }));
      sales.delete(loan.id);
    }
    if (!primary.balance) {
      check(!file && !loan.liquidating);
      return;
    }
    check(file && file.agent === lot.agent && file.product === lot.product && file.tier === lot.tier &&
      file.borrower === listing.borrower && file.made === listing.month && file.lent === credit.retained &&
      file.participated === lot.partial && file.share === credit.retained / credit.asked &&
      (file.made !== month || file.rating === listing.grade) && !file.lead && !file.sbaSold && file.balance === held &&
      (file.stage === PAYING) === primary.paying && (file.stage === LATE.liquidation) === !!loan.liquidating &&
      grid.coupon[cellOf(grid, material, file)] === primary.rate);
  }
  for (const sale of result.issued) {
    if (!sale.primary) {
      check(!sale.loans.some(l => l.primary || l.listing.lot.agent !== undefined));
      continue;
    }
    const loan = sale.loans[0];
    check(loan && sale.loans.length === 1 && loan.id === sale.ticket + ':part' &&
      !loan.placements && loan.listing.month === month && loan.remaining === loan.listing.lot.remaining &&
      sale.sold === sale.primary.credit.placed && sale.cash <= sale.sold && sale.sold - sale.cash <= sale.primary.fee && sale.gain === sale.cash - sale.sold &&
      sale.retained === sale.primary.credit.retained && !issued.has(sale.ticket) &&
      sale.accrued.length === loan.shares.length && loan.shares.every((s, i) =>
        s.original === s.owner && s.owner === sale.accrued[i]?.owner));
    retained(loan, sale.primary);
    issued.add(sale.ticket);
  }
  for (const service of result.serviced) {
    const { loan } = service;
    if (!('desk' in service)) {
      check(!loan.primary && loan.listing.lot.agent === undefined);
      continue;
    }
    const { rows } = service;
    const balances = retainedBalances(c, loan);
    check(service.desk.fee === 0 && loan.listing.month < month && !serviced.has(loan.id) &&
      (loan.placements?.at(-1)?.month ?? loan.listing.month) < month &&
      rows.length === loan.shares.length && rows.every((r, i) => r.owner === loan.shares[i]?.owner &&
        r.slot === i && r.principal === balances[i] && r.basis === loan.shares[i]?.basis) &&
      service.closed === (!loan.balance && !loan.claims.length));
    retained(loan, service.desk, balances);
    serviced.set(loan.id, loan);
  }
  check(!sales.size);
  if (seen.size) check(files.size === material.loans.length && !materialProblem(c, grid, material) &&
    !checkLoanLedger(c, bank).length);
  return { issued, serviced };
}

const owns = (loan: MatchedLoan) => !loan.primary && loan.shares.some(s => s.owner === 'player');

/** After ordinary credit, provision and accrual, before funding and tax.
 * Keep the opening industry rights across tick.settle. Consume its result
 * once. On rejection discard both the open tick and its mutated state.
 * Player sales and retained origination require separate source delivery. */
export function settlePlayerPurchases(c: Catalog, bank: PlayerBank, opening: Rights,
  result: Settlement, assessments: readonly MatchedCredit[], funds = cashBalance(c, bank)): void {
  const { ledger, loans } = bank;
  const month = openPeriod(ledger);
  const { serviced } = retainedPrimaries(c, bank, month, result);
  for (const { loan } of opening) if (loan.primary) {
    const balances = retainedBalances(c, loan);
    const closed = serviced.get(loan.id);
    const service = result.serviced.find(x => x.loan === closed);
    check(service && 'desk' in service && same(loan.placements, closed?.placements));
    check(closed && loan.month === month - 1 && loan.listing.month === closed.listing.month &&
      sameListing(loan.listing, closed.listing) && loan.shares.length === closed.shares.length &&
      loan.shares.every((s, i) => {
        const r = service.rows[i], end = closed.shares[i];
        return r && end && r.opening === balances[i] && s.original === end.original && s.owner === end.owner &&
          s.face === end.face && s.cost === end.cost && s.price === end.price &&
          cents(r.principal + r.basis + r.repaid + r.loss + r.proceeds + r.inKind) ===
          cents(r.opening + s.basis + r.accretion + r.gain);
      }));
    serviced.delete(loan.id);
  }
  check(!serviced.size);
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
  const positions: MatchedPosition[] = [];
  const matched: PlayerMatchedBook = { month, rights: 0, products: c.loans.map(productTotals), positions };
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
    } else if (face) {
      const rate = review.rate ?? listing.lot.coupon, { smm = 0, floats = 0, over = rate, resets } = review;
      positions.push({ id, product: listing.lot.product, tier: listing.lot.tier, amount: face, rate, months: loan.remaining, smm, floats, over, ...(resets && { resets }) });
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
  // Never spend this month's service proceeds. The caller may add what the
  // approved waterfall, which runs next, has been measured to cover.
  if (spent) check(spent <= cents(funds));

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

/** A projection carries no other banks, and so no titles to service: what
 * the bank holds pays its interest and its scheduled and early principal at
 * the terms last read. As with a led credit behind on its payments (9.26.34)
 * nothing new falls behind, cures or is lost, and what is behind stays as it
 * is. The reserve is released with the principal it was held against.
 * `daysInMonth` and `rates` are the month's: a title earns on what it owed
 * at either end of the month, by the day, at the rate it is then set at. */
export function projectMatched(c: Catalog, bank: PlayerBank, rates: MarketRates, daysInMonth: number): void {
  const { ledger, loans } = bank, old = loans.matched, { roles } = c;
  if (!old?.positions?.length) return;
  const month = openPeriod(ledger);
  const products = old.products.map(m => ({ ...m }));
  const positions: MatchedPosition[] = [];
  const flows = products.map(() => ({ interest: 0, repaid: 0 }));
  for (const x of old.positions) {
    const rate = titlePays(c, x.product, x, rates);
    const flow = flows[x.product];
    check(flow);
    const scheduled = x.amount * Math.min(1, scheduledPrincipalShare(rate, x.months));
    const repaid = cents(Math.min(x.amount, roundHalfAway(scheduled + (x.amount - scheduled) * x.smm)));
    flow.repaid = cents(flow.repaid + repaid);
    flow.interest = cents(flow.interest + roundHalfAway((x.amount - repaid / 2) * rate * daysInMonth / DAY_COUNT_BASIS));
    if (x.amount > repaid) positions.push({ ...x, ...titleMonth(c, x.product, x, rates), amount: x.amount - repaid, rate, months: Math.max(1, x.months - 1) });
  }
  flows.forEach(({ interest, repaid }, i) => {
    const p = c.loans[i], m = products[i];
    if (!p || !m || !(interest || repaid)) return;
    const paying = m.face - m.pastDue, basis = m.premium - m.discount - m.lateBasis;
    const left = (n: number) => repaid < paying ? cents(roundHalfAway(n * ((paying - repaid) / paying))) : 0;
    const premium = left(m.premium - Math.max(0, m.lateBasis)) + Math.max(0, m.lateBasis);
    const discount = left(m.discount - Math.max(0, -m.lateBasis)) + Math.max(0, -m.lateBasis);
    const face = m.face - repaid, acl = face ? cents(roundHalfAway(m.acl * (face / m.face))) : 0;
    const accretion = cents(premium - discount - m.lateBasis - basis);
    const dims = { product: p.id, kind: 'projected' };
    const lines: PostingLine[] = [];
    const line = (code: string, n: number, kind = 'projected') => {
      if (n) lines.push(n > 0 ? debit(code, cents(n), { ...dims, kind }) : credit(code, cents(-n), { ...dims, kind }));
    };
    line(roles.cash, cents(interest + repaid), 'received');
    line(p.ledger.balance, -repaid, 'principal');
    line(roles.deferredLoanCosts, premium - m.premium, 'premium');
    line(roles.deferredLoanFees, m.discount - discount, 'discount');
    line(p.ledger.interestIncome, -interest, 'interest');
    line(p.ledger.interestIncome, -accretion, 'accretion');
    post(c.chart, ledger, { period: month, phase: 'corporate', source: 'loans.matchedService', lines });
    const released = cents(m.acl - acl);
    if (released) post(c.chart, ledger, { period: month, phase: 'corporate', source: 'loans.matchedProvision',
      lines: [debit(roles.allowance, released, dims), credit(roles.provision, released, dims)] });
    loans.allowance[i] = cents(Number(loans.allowance[i]) - released);
    loans.provision[i] = cents(Number(loans.provision[i]) - released);
    loans.interest[i] = cents(Number(loans.interest[i]) + interest + accretion);
    Object.assign(m, { face, premium, discount, acl });
  });
  loans.matched = { ...old, month, products, positions };
}
