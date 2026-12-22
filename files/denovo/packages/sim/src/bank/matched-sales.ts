/** Deliver the player's paying whole loans at 11a (06 §2.3, 07 §11).
 * Ordinary credit, provision and accrual are already complete. */
import { credit, debit, entriesBetween, openPeriod, post, type Ledger, type PostingLine } from '../accounting/ledger';
import { cents, roundHalfAway } from '../core/money';
import type { lockLoanOrders } from '../game/loan-orders';
import { sameListing, sameLot } from '../industry/loan-bids';
import type { LoanLot } from '../industry/loan-market';
import type { IndustrySettlement } from '../industry/matched-book';
import type { OpenIndustryMonth } from '../industry/month';
import { checkLoanLedger } from './bank';
import type { Catalog } from './catalog';
import { playerLots } from './loan-inventory';
import { retainedPrimaries } from './matched-book';
import { materialProblem } from './material';
import { verifyWholeSales, type WholeSales } from './sale-delivery';

type Delivery = IndustrySettlement['deliveries'][number];
type Settlement = ReturnType<OpenIndustryMonth['settle']>;
type Lock = ReturnType<typeof lockLoanOrders>;
type State = Parameters<typeof playerLots>[1];

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid player whole-loan sale');
}

function amount(n: number) {
  check(n >= 0);
  return cents(n);
}

function ticket(month: number, lot: LoanLot) {
  const key = lot.material === undefined ? lot.cell + ':' + lot.tier : 'loan:' + lot.material;
  return month + ':lot:player:' + key;
}

/** A sale paid entirely by outside buyers leaves no bank right. Check the
 * C3 receipt against its actual final delivery even in that case. */
function verify(row: Settlement['issued'][number], delivery: Delivery) {
  const { match, stock, remaining } = delivery;
  const { fills, listing, unfilled } = match;
  const { lot, month } = listing;
  check(listing.right === 'whole' && !delivery.opening && !row.accrued.length &&
    remaining === lot.remaining && stock === lot.principal && fills.length > 0);
  const buyers = new Set<(typeof fills)[number]['buyer']>();
  let cash = 0, sold = 0, rights = 0;
  for (const { buyer, price, principal, consideration } of fills) {
    check(!buyers.has(buyer) && buyer !== 'player' && amount(principal) > 0 &&
      amount(consideration) > 0 && consideration === Math.round(principal * price));
    buyers.add(buyer);
    sold = amount(sold + principal);
    cash = amount(cash + consideration);
    if (buyer === 'outside') {
      check(listing.outside);
      continue;
    }
    const loan = row.loans.find(x => x.id === row.ticket + ':whole:' + buyer);
    check(!!loan && loan.month === month && loan.remaining === remaining && !loan.claims.length &&
      loan.listing.month === month && sameListing(listing, loan.listing) &&
      loan.balance === principal && loan.shares.length === 1);
    const share = loan.shares[0];
    check(!!share && share.owner === buyer && share.original === buyer && share.face === principal &&
      share.cost === consideration && share.price === price && share.basis === consideration - principal);
    rights++;
  }
  check(rights === row.loans.length && cash === row.cash && sold === row.sold && cash - sold === row.gain &&
    amount(unfilled) === stock - sold && row.retained === unfilled &&
    (lot.material === undefined || (!unfilled && fills.length === 1)));
}

/** Pass the final C3 batch and result together, once. The caller preserves
 * the lock, traces surviving stock through aging and remaps reservations.
 * On failure discard the entire tentative tick on both sides. */
export function settlePlayerSales(c: Catalog, s: State, locked: Lock, reserved: ReadonlyMap<number, number>,
  deliveries: IndustrySettlement['deliveries'], result: Settlement, work?: WholeSales): void {
  const { bank } = s, { loans, ledger } = bank, { grid, material, sales } = loans;
  const month = openPeriod(ledger);
  check(result.issued.length === deliveries.length);
  const { issued: led } = retainedPrimaries(c, bank, month, result);
  const seen = new Set<string>();
  const pending = new Map<string, Delivery>();
  for (const d of deliveries) {
    const { lot, month: date, right } = d.match.listing;
    if (lot.owner !== 'player') {
      check(!d.primary);
      continue;
    }
    const id = ticket(month, lot);
    check(date === month && !seen.has(id));
    seen.add(id);
    if (d.primary) {
      const sale = result.issued.find(x => x.ticket === id);
      const loan = sale?.loans[0], reading = loan?.primary;
      const { close, agentFee, servicingFee } = d.primary;
      const fills = new Map(d.match.fills.map(f => [f.buyer, f]));
      check(led.has(id) && sale?.primary && loan && reading && sameListing(loan.listing, d.match.listing) &&
        !d.opening && !d.match.unfilled && d.stock === lot.principal && d.remaining === lot.remaining &&
        close.loan === reading.loan && close.balance === reading.balance && close.paying === reading.paying &&
        close.rate === reading.rate && servicingFee === c.config.sales.participations.servicingFee &&
        sale.primary.fee === roundHalfAway(sale.sold * agentFee) && fills.size === d.match.fills.length &&
        fills.size === loan.shares.length - 1 && loan.shares.slice(1).every(s => {
          const f = fills.get(s.owner);
          return f && f.price === 1 && f.principal === s.face && f.consideration === s.cost;
        }));
      continue;
    }
    check(!led.has(id) && lot.agent === undefined && right === 'whole');
    pending.set(id, d);
  }
  check(seen.size === led.size + pending.size);
  const issued = result.issued.filter(x => x.ticket.includes(':lot:player:') && !led.has(x.ticket));
  if (work) check(locked && work.deliveries.length === pending.size);
  if (!pending.size && !issued.length) return;
  check(!!locked && locked.month === month && s.meta.monthIndex === month &&
    !checkLoanLedger(c, bank).length && issued.length === pending.size);
  // Even a divisible pool whose surviving face covers the same fill again
  // may settle only once. Keep the open journal through the whole batch.
  check(!entriesBetween(ledger, month, month).some(e => e.source === 'loans.poolSold' && e.phase === 'corporate'));
  // playerLots reads the prior close. At delivery this month's fresh
  // balance includes all individual loans made this month.
  const grants = work && verifyWholeSales(work, c, s, locked, reserved, deliveries);
  const available = playerLots(c, { ...s, meta: { monthIndex: month + 1 } }, locked.sales.instructions, reserved);
  const sources = new Map(available.map(l => [ticket(month, l), l]));
  check(sources.size === available.length);
  // Stable ceiling across a vintage roll. The caller must also tie each
  // surviving vintage to the opening lots that actually aged into it.
  const line = (l: LoanLot) => l.product + ':' + l.tier + ':' + (l.material ?? 'pool');
  const ceiling = new Map<string, number>();
  for (const l of locked.lots) if (l.whole)
    ceiling.set(line(l), amount((ceiling.get(line(l)) ?? 0) + l.principal));
  const removed = new Set<number>();
  const next = { ...loans, grid: { ...grid, balance: grid.balance.slice() }, material: { ...material },
    allowance: loans.allowance.slice(), provision: loans.provision.slice(), deferredFees: loans.deferredFees.slice(),
    sales: { ...sales, deferredCosts: sales.deferredCosts.slice(), month: { ...sales.month,
      poolSold: sales.month.poolSold.slice(), poolProceeds: sales.month.poolProceeds.slice() } } };
  const draft: Ledger = { ...ledger, balances: ledger.balances.slice(), journal: [],
    journalOffset: ledger.journalOffset + ledger.journal.length };
  const groups = new Map<number, { sold: number; cash: number; lines: PostingLine[] }>();
  for (const row of issued) {
    const delivery = pending.get(row.ticket);
    check(delivery);
    // An aged ticket retains its original cell for C3 and mandates.
    // The verified grant names the current cell and its full A1 ceiling.
    const grant = grants ? grants.get(delivery) : delivery.match.listing.lot;
    check(grant);
    const source = sources.get(ticket(month, grant));
    check(source && source.whole && sameLot(source, grant) && delivery.stock <= source.principal);
    pending.delete(row.ticket);
    verify(row, delivery);
    ceiling.set(line(source), amount((ceiling.get(line(source)) ?? 0) - row.sold));
    const { product: p, material: id, cell } = source;
    const product = c.loans[p];
    check(!!product);
    if (id !== undefined) {
      const loan = material.loans.find(x => x.id === id);
      check(!!loan && loan.made < month && loan.borrower === delivery.match.listing.borrower &&
        loan.balance === row.sold && !loan.participated && !removed.has(id));
      removed.add(id);
    }
    next.grid.balance[cell] = amount(Number(next.grid.balance[cell]) - row.sold);
    const group = groups.get(p) ?? { sold: 0, cash: 0, lines: [] as PostingLine[] };
    group.sold = amount(group.sold + row.sold);
    group.cash = amount(group.cash + row.cash);
    const dims = { product: product.id, right: row.ticket };
    group.lines.push(debit(c.roles.cash, cents(row.cash), dims), credit(product.ledger.balance, cents(row.sold), dims));
    groups.set(p, group);
  }
  next.material.loans = material.loans.filter(x => !removed.has(x.id));
  check(!pending.size && !materialProblem(c, next.grid, next.material, true));

  // Round once per product, half away, like a trust assignment. Use the
  // original ordinary stock and its remaining bases after this month's
  // yield. Matched principal and both acquisition bases live off-grid.
  for (const [p, { sold, cash, lines }] of [...groups].sort(([a], [b]) => a - b)) {
    const product = c.loans[p];
    check(!!product);
    const width = grid.tiers * grid.buckets;
    let stock = 0;
    for (let i = p * width; i < (p + 1) * width; i++) stock = amount(stock + Number(grid.balance[i]));
    check(stock >= sold);
    const part = (n: number) => Number((BigInt(amount(n)) * BigInt(sold) + BigInt(stock) / 2n) / BigInt(stock));
    const fees = part(Number(loans.deferredFees[p])), costs = part(Number(sales.deferredCosts[p]));
    const acl = part(Number(loans.allowance[p]) - (loans.matched?.products[p]?.acl ?? 0));
    next.deferredFees[p] = amount(Number(loans.deferredFees[p]) - fees);
    next.sales.deferredCosts[p] = amount(Number(sales.deferredCosts[p]) - costs);
    next.allowance[p] = amount(Number(loans.allowance[p]) - acl);
    next.provision[p] = cents(Number(loans.provision[p]) - acl);
    next.sales.month.poolSold[p] = amount(Number(sales.month.poolSold[p]) + sold);
    next.sales.month.poolProceeds[p] = amount(Number(sales.month.poolProceeds[p]) + cash);
    const gain = cents(cents(cash - sold) + cents(fees - costs));
    const { roles, chart } = c, dims = { product: product.id };
    lines.push(debit(roles.deferredLoanFees, cents(fees), dims), credit(roles.deferredLoanCosts, cents(costs), dims),
      gain < 0 ? debit(roles.loanSaleGains, cents(-gain), dims) : credit(roles.loanSaleGains, gain, dims));
    post(chart, draft, { period: month, phase: 'corporate', source: 'loans.poolSold', lines });
    post(chart, draft, { period: month, phase: 'corporate', source: 'loans.provision', lines: [
      debit(roles.allowance, cents(acl), dims), credit(roles.provision, cents(acl), dims)] });
  }
  check(!checkLoanLedger(c, { ...bank, loans: next, ledger: draft }).length);
  ledger.balances.set(draft.balances);
  for (const row of draft.journal) ledger.journal.push(row);
  grid.balance.set(next.grid.balance);
  material.loans = next.material.loans;
  for (const key of ['deferredFees', 'allowance', 'provision'] as const) loans[key].set(next[key]);
  sales.deferredCosts.set(next.sales.deferredCosts);
  sales.month.poolSold.set(next.sales.month.poolSold);
  sales.month.poolProceeds.set(next.sales.month.poolProceeds);
}
