/** Deliver the player's paying whole loans and retained parts at 11a (06 §2.3, 07 §11).
 * Ordinary credit, provision and accrual are already complete. */
import { credit, debit, entriesBetween, openPeriod, post, type Ledger, type PostingLine } from '../accounting/ledger';
import { cents, roundHalfAway } from '../core/money';
import type { lockLoanOrders } from '../game/loan-orders';
import type { GameState } from '../game/state';
import { serviceLedLoan } from '../industry/led-loans';
import { positionBalances } from '../industry/matched-loans';
import { serviceRetainedParts } from '../industry/retained-parts';
import { sameListing, sameLot } from '../industry/loan-bids';
import { sliceOf, type LoanLot } from '../industry/loan-market';
import type { IndustrySettlement } from '../industry/matched-book';
import type { OpenIndustryMonth } from '../industry/month';
import { checkLoanLedger } from './bank';
import type { Catalog } from './catalog';
import { deliveryLots, playerLots } from './loan-inventory';
import { retainedPrimaries } from './matched-book';
import { materialProblem } from './material';
import { readRetainedClose } from './retained-runoff';
import { verifyWholeSales, type WholeSales } from './sale-delivery';

type Delivery = IndustrySettlement['deliveries'][number];
type Settlement = ReturnType<OpenIndustryMonth['settle']>;
type Lock = ReturnType<typeof lockLoanOrders>;
type State = Parameters<typeof playerLots>[1] & Partial<Pick<GameState, 'industry'>>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid player whole-loan sale');
}

function amount(n: number) {
  check(n >= 0);
  return cents(n);
}

function ticket(month: number, lot: LoanLot) {
  return month + ':lot:player:' + sliceOf(lot);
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

/** A part of a loan the bank goes on servicing: banks alone, each at its bid. */
function verifyPart(row: Settlement['issued'][number], delivery: Delivery) {
  const { match: { listing, fills, unfilled }, stock, remaining, follows } = delivery, { lot } = listing;
  const loan = row.loans[0];
  check(follows && loan && row.loans.length === 1 && listing.right === 'part' && !row.accrued.length && loan.id === row.ticket + ':part' &&
    remaining === lot.remaining && loan.remaining === remaining && !loan.claims.length && stock === lot.partial && sameListing(listing, loan.listing) &&
    row.sold === stock - amount(unfilled) && loan.balance === row.sold && loan.shares.length === fills.length &&
    row.cash === fills.reduce((n, f) => amount(n + f.consideration), 0) && row.gain === row.cash - row.sold &&
    same(loan.follows, { loan: lot.material, placed: row.sold, kept: follows.balance - row.sold }));
  for (const f of fills) check(loan.shares.some(x => x.owner === f.buyer && x.original === f.buyer && x.face === f.principal &&
    x.price === f.price && x.cost === f.consideration && x.basis === x.cost - x.face));
}

// The industry result is detached from both the panel and the signed
// deliveries. Rebuild service from the sealed material observations, then
// tie the resulting sales to the funded title and the sparse bank index.
function verifyRetained(c: Catalog, s: State, locked: NonNullable<Lock>, work: WholeSales,
  batch: IndustrySettlement['deliveries'], result: Settlement) {
  const { industry } = s;
  const opening = locked.sales.state.industry?.matched;
  check(industry?.matched && opening && work.runoff);
  const observed = readRetainedClose(work.runoff, c, locked.month, s);
  const affected = new Set<number>();
  const books = industry.loans.products;
  for (const sale of result.sales ?? []) {
    const id = sale.loan.id;
    const desks = s.entityBooks?.syndications?.filter(x => x.id === sale.file.agent);
    check(desks?.length === 1 && desks[0]?.completed === undefined);
    const old = opening.rights.find(x => x.loan.id === id);
    const rights = industry.matched.rights.filter(x => x.loan.id === id || x.loan.primary?.loan === sale.file.id);
    const close = rights[0];
    const observation = observed.find(x => x.title.loan.id === id);
    check(old && close && observation && rights.length === 1 && old.book === close.book &&
      same(old.loan, observation.title.loan) && same(close.loan, sale.loan) && same(observation.file, sale.file));
    const { receipt, runoff } = observation;
    const expected = runoff ? serviceRetainedParts(c, old.loan, { ...receipt, runoff })
      : serviceLedLoan(c.credit, old.loan, receipt);
    const service = result.serviced.filter(x => x.loan.id === id);
    check(service.length === 1 && same(service[0], expected));
    for (const share of close.loan.shares) if (typeof share.owner === 'number') {
      check(industry.closed[share.owner] === -1);
      affected.add(share.owner * books + close.book);
    }
  }
  const positions = new Map<number, { face: number; basis: number }>();
  for (const { loan, book } of industry.matched.rights) {
    const balances = positionBalances(loan);
    loan.shares.forEach(({ owner, basis }, i) => {
      if (typeof owner !== 'number') return;
      const bp = owner * books + book;
      if (!affected.has(bp)) return;
      const pos = positions.get(bp) ?? { face: 0, basis: 0 };
      pos.face = amount(pos.face + Number(balances[i]));
      pos.basis = cents(pos.basis + basis);
      positions.set(bp, pos);
    });
  }
  // Cash includes old receipts and any simultaneous sales. Compare gross
  // purchases independently so a sale cannot hide an unpaid subscription.
  const payments = new Map<number, { cash: number; spent: number }>();
  function payment(owner: number | 'player' | 'outside', cash: number, spent = 0) {
    if (typeof owner !== 'number') return;
    const prior = payments.get(owner);
    payments.set(owner, { cash: cents((prior?.cash ?? 0) + cents(cash)),
      spent: cents((prior?.spent ?? 0) + cents(spent)) });
  }
  for (const d of batch) for (const f of d.match.fills) {
    payment(f.buyer, -f.consideration, amount(f.consideration));
    payment(d.match.listing.lot.owner, f.consideration);
  }
  for (const x of result.serviced) for (const row of x.rows) payment(row.owner, row.cash);
  for (const row of result.servicing ?? []) payment(row.owner, row.cash);
  for (const x of result.issued) for (const row of x.accrued) payment(row.owner, row.cash);
  let prior = -1;
  for (const j of result.journal) {
    check(j.bp > prior && j.bp === j.bank * books + j.book && payments.has(j.bank));
    prior = j.bp;
    payment(j.bank, -j.cash, -amount(j.spent));
    if (!affected.delete(j.bp)) continue;
    const pos = positions.get(j.bp), actual = industry.matched.positions[j.bp];
    check(pos && actual && actual.face === pos.face && actual.basis === pos.basis &&
      j.carrying === actual.ordinary + (pos.face + pos.basis) / 100 &&
      j.gross === Math.max(0, actual.ordinary) + pos.face / 100 && industry.sheet[j.line] === j.carrying);
  }
  check(!affected.size && [...payments.values()].every(x => !x.spent && !x.cash));
}

/** Pass the final C3 batch and result together, once. The caller preserves
 * the lock, traces surviving stock through aging and remaps reservations.
 * On failure discard the entire tentative tick on both sides. */
export function settlePlayerSales(c: Catalog, s: State, locked: Lock, reserved: ReadonlyMap<number, number>,
  batch: IndustrySettlement['deliveries'], result: Settlement, work?: WholeSales): void {
  // What the bank held by title is off its other book (title-sales.ts).
  const deliveries = batch.filter(d => d.match.listing.lot.title === undefined);
  const { bank } = s, { loans, ledger } = bank, { grid, material, sales } = loans;
  const month = openPeriod(ledger);
  const resales = result.sales ?? [];
  check(result.issued.length + resales.length === deliveries.length);
  const { issued: led } = retainedPrimaries(c, bank, month, result);
  const seen = new Set<string>();
  const pending = new Map<string, Delivery>();
  for (const d of deliveries) {
    const { lot, month: date, right } = d.match.listing;
    if (lot.owner !== 'player') {
      check(!d.primary && !d.retained);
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
      check(!d.retained && led.has(id) && sale?.primary && loan && reading && sameListing(loan.listing, d.match.listing) &&
        !d.opening && !d.match.unfilled && d.stock === lot.principal && d.remaining === lot.remaining &&
        close.loan === reading.loan && close.balance === reading.balance && close.paying === reading.paying &&
        close.rate === reading.rate && servicingFee === c.config.sales.participations.servicingFee &&
        sale.primary.fee === roundHalfAway(sale.sold * agentFee) && fills.size === d.match.fills.length &&
        fills.size === loan.shares.length - 1 && loan.shares.slice(1).every(s => {
          const f = fills.get(s.owner);
          return f && f.price === s.price && f.principal === s.face && f.consideration === s.cost;
        }));
      continue;
    }
    check(!led.has(id) && (d.retained ? work && !d.opening && lot.agent !== undefined && right === 'part'
      : lot.agent === undefined && (right === 'whole' ? !d.follows : work && d.follows)));
    pending.set(id, d);
  }
  check(seen.size === led.size + pending.size);
  const issued = result.issued.filter(x => x.ticket.includes(':lot:player:') && !led.has(x.ticket));
  if (work) check(locked && work.deliveries.length === pending.size);
  if (!pending.size && !issued.length && !resales.length) return;
  check(!!locked && locked.month === month && s.meta.monthIndex === month &&
    !checkLoanLedger(c, bank).length && issued.length + resales.length === pending.size);
  // Even a divisible pool whose surviving face covers the same fill again
  // may settle only once. Keep the open journal through the whole batch.
  check(!entriesBetween(ledger, month, month).some(e => e.source === 'loans.poolSold' && e.phase === 'corporate'));
  // playerLots reads the prior close. At delivery this month's fresh
  // balance includes all individual loans made this month.
  const grants = work && verifyWholeSales(work, c, s, locked, reserved, deliveries);
  if (resales.length) {
    check(work && grants);
    verifyRetained(c, s, locked, work, batch, result);
  }
  const available = work
    ? deliveryLots(c, s, locked.sales.state, locked.sales.instructions, reserved, () => undefined)
    : playerLots(c, { ...s, meta: { monthIndex: month + 1 } }, locked.sales.instructions, reserved);
  const sources = new Map(available.map(l => [ticket(month, l), l]));
  check(sources.size === available.length);
  // Stable ceiling across a vintage roll. The caller must also tie each
  // surviving vintage to the opening lots that actually aged into it.
  const line = (l: LoanLot) => l.product + ':' + l.tier + ':' + (l.material ?? 'pool');
  const ceiling = new Map<string, number>();
  for (const l of locked.lots) if (l.whole || l.material !== undefined)
    ceiling.set(line(l), amount((ceiling.get(line(l)) ?? 0) + l.principal));
  const removed = new Set<number>(), retained = new Map<number, number>(), followed = new Map<number, number>();
  let participated = material.month.participated;
  const next = { ...loans, grid: { ...grid, balance: grid.balance.slice() }, material: { ...material },
    allowance: loans.allowance.slice(), provision: loans.provision.slice(), deferredFees: loans.deferredFees.slice(),
    sales: { ...sales, deferredCosts: sales.deferredCosts.slice(), month: { ...sales.month,
      poolSold: sales.month.poolSold.slice(), poolProceeds: sales.month.poolProceeds.slice() } } };
  const draft: Ledger = { ...ledger, balances: ledger.balances.slice(), journal: [],
    journalOffset: ledger.journalOffset + ledger.journal.length };
  const groups = new Map<number, { sold: number; cash: number; lines: PostingLine[] }>();
  const transfers = [...issued, ...resales.map(sale => ({ ...sale, ticket: sale.placement.ticket }))];
  for (const row of transfers) {
    const delivery = pending.get(row.ticket);
    check(delivery);
    // An aged ticket retains its original cell for C3 and mandates.
    // The verified grant names the current cell and its full A1 ceiling.
    const grant = grants ? grants.get(delivery) : delivery.match.listing.lot;
    check(grant);
    const source = sources.get(ticket(month, grant));
    check(source && sameLot(source, grant));
    pending.delete(row.ticket);
    if ('placement' in row) {
      check(delivery.retained && !source.whole && source.material === row.file.id &&
        delivery.stock === row.file.balance && delivery.remaining === row.loan.remaining &&
        row.sold <= source.principal && same(delivery.retained, row.file) && same(delivery.match, row.match));
      retained.set(row.file.id, amount(delivery.stock - row.sold));
      participated = amount(amount(participated) + row.sold);
    } else if (delivery.follows) {
      const file = material.loans.find(x => x.id === source.material);
      check(!delivery.retained && !source.whole && file && file.made < month && !file.participated && file.balance === delivery.follows.balance &&
        file.id === delivery.follows.loan && file.borrower === delivery.match.listing.borrower && delivery.stock <= source.principal);
      verifyPart(row, delivery);
      followed.set(file.id, amount(file.balance - row.sold));
      participated = amount(amount(participated) + row.sold);
    } else {
      check(!delivery.retained && source.whole && delivery.stock <= source.principal);
      verify(row, delivery);
    }
    ceiling.set(line(source), amount((ceiling.get(line(source)) ?? 0) - row.sold));
    const { product: p, material: id, cell } = source;
    const product = c.loans[p];
    check(!!product);
    if (id !== undefined && !delivery.retained && !delivery.follows) {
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
  next.material.loans = material.loans.filter(x => !removed.has(x.id)).map(file => {
    const balance = retained.get(file.id), rest = followed.get(file.id);
    if (rest !== undefined) return { ...file, balance: rest, share: file.share * (rest / file.balance), titled: true };
    return balance === undefined ? file : { ...file, balance };
  });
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
  const proposed = { ...bank, loans: next, ledger: draft };
  check(!checkLoanLedger(c, proposed).length);
  if (resales.length) retainedPrimaries(c, proposed, month, result);
  ledger.balances.set(draft.balances);
  for (const row of draft.journal) ledger.journal.push(row);
  grid.balance.set(next.grid.balance);
  material.loans = next.material.loans;
  material.month.participated = participated;
  for (const key of ['deferredFees', 'allowance', 'provision'] as const) loans[key].set(next[key]);
  sales.deferredCosts.set(next.sales.deferredCosts);
  sales.month.poolSold.set(next.sales.month.poolSold);
  sales.month.poolProceeds.set(next.sales.month.poolProceeds);
}
