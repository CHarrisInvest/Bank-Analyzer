import { bankConfig } from '@denovo/config';
import { leafOf } from '../src/accounting/coa';
import { entriesBetween, periodRecord } from '../src/accounting/ledger';
import { borrowingBase } from '../src/businesses/abl';
import type { GameState } from '../src/index';
import { contract, desk, engine, notices, opening, play, row } from './abl';

// Trace real receipts separately from the servicing tape. A recovery
// debits cash and credits ACL. It never restores principal or earns yield.
function checkpoint(s: GameState) {
  const h = row(s), x = h?.abl, target = x?.book.lines.find(f => f.id === 1);
  const prior = desk(s)?.history.at(-2)?.reserves;
  if (!h?.reserves || !x || !prior) throw Error('Missing ABL register or reserves');
  const { chart, roles } = engine.catalog;
  const ledger = s.bank.ledger, rows = entriesBetween(ledger, h.month, h.month);
  const receipts = rows.filter(e => e.source === 'loans.recovered' && e.lines.some(l => l.dims?.product === 'abl'));
  const posted = (code: string) => receipts.flatMap(e => e.lines).reduce((n, l) =>
    n + (l.account === leafOf(chart, code) ? l.amount : 0), 0);
  const cash = posted(roles.cash), allowance = posted(roles.allowance);
  const principal = periodRecord(ledger, h.month).closing[leafOf(chart, '1423')];
  const provision = h.reserves.acl + h.reserves.unused - prior.acl - prior.unused + x.charged - cash;
  if (principal !== x.balance || provision !== h.reserves.provision || cash !== x.recovered ||
    allowance !== -cash || receipts.length !== Number(cash > 0) || posted('1423') || posted('4120'))
    throw Error('Unreconciled ABL receipt');
  return {
    month: h.month, claim: target?.estate ?? 0, defect: target?.defect, verificationAt: target?.verificationAt,
    proceedsAt: target?.proceedsAt, proceeds: target?.proceeds, audit: x.tape.find(t => t.id === 1)?.audit,
    auditCost: x.cost, frozen: x.frozen, discharged: x.discharged, charged: x.charged,
    cash, allowance, provision, principal, entries: receipts.length
  };
}

export function corrections() {
  const start = opening();
  // Held inside its board's floor on liquid assets, this bank opens its first line in month 20 (the review of Phase 9, 2.5: it was 21).
  play(start, 15);
  const initial = row(start)?.abl?.book.lines[0];
  if (!initial || initial.funded !== 56971104 || initial.inventory !== 120000000) throw Error('Unexpected opening file');
  const proceeds = initial.funded;
  notices(start, { notices: [{ id: 1, status: 'failed', collateral: 'junior' }] });
  const failure = checkpoint(start);
  const sale = { id: 1, status: 'liquidate', failedAt: 27, verified: true, collateral: 'verified', proceeds } as const;
  const release = { id: 1, status: 'discharge', failedAt: 27, verified: true } as const;
  const snapshot = engine.save(start);
  const paths = [false, true].map(hold => {
    const s = engine.load(snapshot);
    notices(s, { notices: [{ ...sale, hold }] });
    const tender = checkpoint(s), reopened = engine.load(engine.save(s));
    play(s); play(reopened);
    if (engine.hash(s) !== engine.hash(reopened)) throw Error('Divergent ABL continuation');
    const next = checkpoint(reopened);
    notices(reopened, { notices: [release] });
    const final = checkpoint(reopened);
    if (tender.cash !== (hold ? 0 : proceeds) || tender.claim !== (hold ? proceeds : 0) ||
      next.cash !== (hold ? proceeds : 0) || next.claim || next.frozen !== initial.pending ||
      final.cash || final.frozen || final.discharged !== initial.pending)
      throw Error('Missing or repeated ABL claim or discharge');
    return { hold, tender, next, final };
  });

  // No receivables survive to 30. Use integer ratios independent of
  // the engine's decimal conversion and revalue after the hold.
  const marked = 120000000n * 5000006n / 10000000n, value = marked * 92n / 100n;
  const advance = value / 2n, available = Number(advance - (advance * 3n + 50n) / 100n);
  const recovery = Number(value * 85n / 100n);
  const s = engine.load(snapshot);
  notices(s, { notices: [{ ...sale, hold: true }] });
  notices(s, { notices: [{ id: 1, status: 'review', failedAt: 27, hold: true, mark: 0.5000006 }] });
  const pending = checkpoint(s);
  play(s);
  const settled = checkpoint(s);
  play(s);
  const after = checkpoint(s);
  const pool = borrowingBase(bankConfig.abl, contract, 0, initial.inventory, 0.5000006, 0, true);
  if (pool.available !== available || pending.cash || pending.claim !== proceeds || settled.cash !== recovery ||
    settled.claim || after.cash || settled.frozen !== initial.pending) throw Error('Incorrect ABL collateral limit');
  return { failure, paths, repriced: { marked: Number(marked), eligible: Number(value), available, recovery, pending, settled, after } };
}
