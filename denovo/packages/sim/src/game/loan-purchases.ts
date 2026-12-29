/** 07 §§11,15 and 9.26.15–23. Only signed orders reach this adapter.
 * Begin on the tentative month at 5. Finish on the same month at 11a
 * before settling the desk. Never retain a continuation after a retry. */
import { openPeriod } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { payDiligence, type Closings } from '../bank/loan-book';
import { governingDesk, invalidPurchases, recordPurchases, type Plan, type PurchaseOutcome } from '../businesses/syndications';
import { cents } from '../core/money';
import { issueMatchedLoans } from '../industry/matched-loans';
import type { OpenIndustryMonth } from '../industry/month';
import { purchaseAuthority, type ClearedLoans } from './loan-orders';
import { buyParticipations, type PurchaseResults } from './programs';
import type { ChangeEntry, GameState } from './state';

type Settlement = ReturnType<OpenIndustryMonth['settle']>;
function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid signed loan settlement');
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The caller earmarks the ordinary outside budget separately from the
 * auction at lock. Only those loans use ordinary closings and waterfall.
 * Real cash is consideration plus diligence, lending room is face. */
export function beginLoanPurchases(c: Catalog, s: GameState, bids: ClearedLoans,
  outside?: { closing: Closings; spare: number }) {
  const { lock, valid, outside: draw } = purchaseAuthority(bids, s);
  const { month, offers } = lock;
  const { bank, decisions } = s, { ledger } = bank, book = s.programs.participations;
  // The desk that locked these orders. In the month one takes over from
  // another, or is suspended, the desk that governs changes under it.
  const lockedDesk = () => {
    const [found, ...rest] = s.entityBooks?.syndications?.filter(x => x.plan?.purchase) ?? [];
    check(!rest.length);
    return found;
  };
  const desk = lockedDesk(), plan = desk?.plan, p = plan?.purchase;
  const live = () => valid() && s.status === 'active' && s.meta.monthIndex === month && openPeriod(ledger) === month &&
    s.bank === bank && bank.ledger === ledger && s.programs.participations === book &&
    s.decisions?.month === month && same(s.decisions.participationOrders, lock.purchases) &&
    lockedDesk() === desk && desk?.plan === plan && plan?.purchase === p;
  check(!ledger.journal.some(x => x.period === month && x.source === 'loans.diligence'));
  check(decisions && live() && offers.length && (desk || !governingDesk(s)) && (!desk || (p && p.month === month && !plan?.quoted && !p.outcomes &&
    !p.bought && !p.declined && !p.diligence && same(p.signed.map(({ offer, amount, diligence }) =>
      ({ offer, amount, diligence })), lock.purchases))));
  const quoted: NonNullable<Plan['quoted']> = [];
  const rows: PurchaseOutcome[] = [];
  const changes: ChangeEntry[] = [];
  const out: PurchaseResults = { ...bids.purchases, byProduct: bids.purchases.byProduct.slice() };
  let spare = outside?.spare ?? 0, spent = 0, action = 0;
  check(cents(spare) >= 0);
  const outsideBought: { principal: number; borrower: string }[] = [];
  for (const { order, purchase, shortfall, look } of bids.orders) {
    const file = book.offers.find(x => x.id === order.offer && x.expires >= month);
    const posted = offers.find(x => x.id === order.offer);
    const row: PurchaseOutcome = { ...order, right: 'absent', product: -1, price: 0, title: '',
      look: null, principal: 0, consideration: 0, overLimit: 0, unfunded: 0 };
    rows.push(row);
    if (!file) {
      check(!posted && !look && !purchase);
      continue;
    }
    if (!posted) {
      check(outside && !look && !purchase && !('listing' in file) && !file.lead.startsWith('bank:'));
      const before = { ...out };
      spare = buyParticipations(c, s.programs, bank.loans.material, [order], outside.closing, s.rates,
        bank.capital?.totalCapital ?? 0, decisions.material, spare, month, draw(order.offer), changes, out);
      row.right = 'outside';
      row.product = file.product;
      row.price = 1;
      row.look = { cost: out.diligence - before.diligence, declined: out.declined > before.declined };
      row.principal = row.consideration = out.bought - before.bought;
      row.overLimit = out.overLimit - before.overLimit;
      row.unfunded = out.unfunded - before.unfunded;
      if (row.principal) outsideBought.push({ principal: row.principal, borrower: file.borrower });
      continue;
    }
    const { right, lot } = posted.listing;
    const product = right === 'part' ? file.product : lot.product;
    check(file.lead === 'bank:' + lot.owner && file.borrower === posted.listing.borrower &&
      file.tier === lot.tier && file.product === c.participationProduct[file.kind]);
    quoted.push({ cell: lot.cell, approved: purchase?.fill.principal ?? 0,
      review: look ? look.declined ? 'declined' : 'accepted' : shortfall?.unfunded ? 'unaffordable' : 'unavailable',
      offer: order.offer, right, product, price: posted.price, tier: file.tier,
      lead: file.lead, borrower: file.borrower, offered: file.amount, coupon: posted.file.coupon,
      remaining: lot.remaining, expires: file.expires });
    row.right = right;
    row.price = posted.price;
    row.product = product;
    row.look = look && { cost: look.cost, declined: look.declined };
    row.overLimit = shortfall?.overLimit ?? 0;
    row.unfunded = shortfall?.unfunded ?? 0;
    if (purchase) {
      check(purchase.product === product && purchase.fill.price === posted.price);
      row.principal = purchase.fill.principal;
      row.consideration = purchase.fill.consideration;
      spent = cents(spent + row.consideration);
    }
    if (purchase || look?.declined) {
      const change = bids.changes[action++];
      check(change);
      changes.push(change);
    }
  }
  check(action === bids.changes.length && quoted.length === offers.length);
  payDiligence(c, ledger, month, cents(out.diligence));
  const total = rows.reduce((sum, row) => cents(sum + row.consideration), 0);
  const snapshot = () => JSON.stringify([p, book.offers, book.bought, out, rows,
    ledger.journal.filter(x => x.period === month && x.source === 'loans.diligence')]);
  const pending = snapshot();
  let done = false;

  // Rebuild each sale with player participation from the sealed match
  // and actual aged delivery, including the seller and every other buyer.
  // The common player journal alone posts these purchases and their ACL.
  function settle(result: Settlement) {
    check(!done && live() && pending === snapshot());
    const issues = result.issued.filter(x => !x.primary && x.loans.some(l =>
      l.listing.lot.owner !== 'player' && l.shares.some(y => y.owner === 'player')));
    const rights = s.industry?.matched?.rights ?? [];
    const outcomes = structuredClone(rows);
    const titles = new Set<string>();
    for (const [i, receipt] of bids.orders.entries()) {
      const purchase = receipt.purchase;
      if (!purchase) continue;
      const match = bids.matches.find(x => x.look?.offer === receipt.order.offer);
      const row = outcomes[i];
      check(match && row);
      const actual = issues.find(x => x.loans.some(l => same(l.listing, match.listing)));
      const loan = actual?.loans.find(l => l.shares.some(y => y.owner === 'player'));
      check(actual && loan && !titles.has(loan.id) &&
        rights.filter(r => r.loan.id === loan.id && same(r.loan, loan)).length === 1);
      const expected = issueMatchedLoans(month, [{ match, stock: actual.sold + actual.retained, remaining: loan.remaining }])[0];
      check(same(expected, actual));
      titles.add(loan.id);
      row.title = loan.id;
    }
    check(issues.length === titles.size && rights.every(({ loan }) => loan.listing.month !== month ||
      loan.listing.lot.owner === 'player' || !loan.shares.some(x => x.owner === 'player') || titles.has(loan.id)));
    if (p) check(!invalidPurchases(c, { month, quoted, purchase: { ...p, outcomes,
      bought: out.bought, diligence: out.diligence, declined: out.declined } }));
    done = true;
    if (plan) plan.quoted = quoted;
    for (const row of outcomes) {
      if (row.right === 'outside' || row.right === 'absent') continue;
      const file = offers.find(x => x.id === row.offer)?.file;
      check(file);
      if (row.principal) {
        const previous = book.bought.find(x => x.lead === file.lead);
        if (previous) previous.count++;
        else book.bought.push({ lead: file.lead, count: 1 });
      }
      if (row.principal || row.look?.declined) book.offers = book.offers.filter(x => x.id !== row.offer);
    }
    bank.loans.sales.month.bought.set(out.byProduct);
    book.month = { diligence: out.diligence, declined: out.declined };
    if (out.declined) s.alerts.push({ kind: 'participationDeclined', severity: 'amber', month, amount: out.declined });
    s.changes.push(...changes);
    recordPurchases(s, out, outcomes);
    return outcomes;
  }
  return { purchases: out, consideration: total, realSpend: spent, outsideBought, spare,
    looks: bids.orders.flatMap(x => x.look ? [x.look] : []), settle };
}
