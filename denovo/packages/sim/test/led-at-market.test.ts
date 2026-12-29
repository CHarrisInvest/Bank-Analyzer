/** Loans led at the market's rate or a little under it (item 155): the
 * borrower pays the agent on top, what the other banks are short of face
 * comes out of the arrangement fee, and the piece kept needs half of it to
 * have closed. Every cent worked by hand from the title and the journals.
 * Invented banks. Every invariant is asserted at every month end. */
import { bankConfig, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { periodRecord } from '../src/accounting/ledger';
import { leafOf } from '../src/accounting/coa';
import { benchmarkRate } from '../src/bank/market-rates';
import { retainedPrimaries } from '../src/bank/matched-book';
import { settlePlayerSales } from '../src/bank/matched-sales';
import { syndicationValuation } from '../src/businesses/syndication-routes';
import { execute, type Tape } from '../src/businesses/syndications';
import { industryFailures, type GameState } from '../src/index';
import { issueMatchedLoans, positionBalances } from '../src/industry/matched-loans';
import { agent, landlord, quiet } from './loan-live-fixture';
import { desk, last, need, OFFICE } from './syndication-fixture';

type Game = ReturnType<typeof agent>;
type Title = ReturnType<Game['led']>[number]['loan'];
const FEES = '7187', CUSTODY = '2377', FEE = 0.0025;
const sum = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);
const floorOf = (a: number, b: number, d: number) => Number(BigInt(a) * BigInt(b) / BigInt(d));
const legalOf = (s: GameState) => floorOf(need(s.bank.capital).totalCapital, 15, 100);

/** Brings a borrower for `asked`, of which `closed` has closed before this month, at a rate `over` the market's of the day. */
function borrower(x: Game, over: number, asked = 3 * legalOf(x.s), closed = asked, g = x.s) {
  const { pipeline, material } = g.bank.loans, p = x.product, slots = x.c.pipelineSlots, { rate, credit } = need(x.c.loans[p]);
  for (let tier = 0; tier < x.c.tiers; tier++) for (let i = (p * x.c.tiers + tier) * slots; i < (p * x.c.tiers + tier + 1) * slots; i++) if (Number(pipeline.volume[i]) > 0)
    pipeline.coupon[i] = benchmarkRate(g.rates, rate.benchmark) + rate.spread + Number(x.c.config.tiers[credit.tiers].rateAdd[tier]) + over;
  material.forming[p] = asked;
  material.pending[p] = closed;
}
/** A credit led at that rate, the first month there is one. */
function lead(x: Game, over: number) {
  const old = new Set(x.led().map((r) => r.loan.id));
  for (let m = 0; m < 8; m++) {
    // The stand-in's own borrowers want no loan on a property: the application is brought as the first one was.
    if (x.c.loans[x.product]?.id === OFFICE) x.ask();
    borrower(x, over);
    x.go();
    const made = x.led().find((r) => !old.has(r.loan.id));
    if (made) return made.loan;
  }
  throw Error('Not led in eight months');
}
const game = (route?: BusinessTerms['route']) => agent({ config: quiet(bankConfig), ...(route && { route }) });
/** A credit whose banks were short of face, and the game that led it. */
function short(route?: BusinessTerms['route']) {
  const x = game(route), title = lead(x, -0.001);
  // It leads no other from here, so that the months after are this credit's alone.
  const pause = (g = x.s) => x.submit({ syndications: { month: g.meta.monthIndex, id: 1, policy: { mode: 'manual', lead: false, hold: 0.5, fee: 0.005 } } }, g);
  return { ...x, title, id: need(title.primary).loan, pause };
}
const discount = (t: Title) => t.shares.reduce((n, p) => n - p.basis, 0);

describe('a loan led at the market’s rate', () => {
  it('is placed whole, and pays the banks what they are short of face out of the fee and no more', () => {
    const { s, c, title, journals, rights } = short(), h = last(s), [own, ...parts] = title.shares;
    const placed = title.listing.lot.partial, fee = Math.round(placed * 0.005);
    const passed = sum(parts.map((p) => p.face - p.cost));
    expect(h.led).toHaveLength(1);
    expect(sum(parts.map((p) => p.face))).toBe(placed);
    expect(need(own).face + placed).toBe(title.listing.lot.principal);
    expect(passed).toBeGreaterThan(0);
    expect(passed).toBeLessThanOrEqual(fee);
    for (const p of parts) expect(p.face - p.cost).toBeLessThanOrEqual(p.face * 0.005);
    // The partner has two fifths of what is left, not of what was passed on.
    const partner = Math.round((fee - passed) * 0.4);
    expect(h).toMatchObject({ placed, fee, passed, partner });
    const at = (code: string) => leafOf(c.chart, code), cash = at(c.roles.cash);
    const lines = (kind: string) => s.bank.ledger.journal.filter((e) => e.period === h.month && e.source === 'syndications.' + kind).flatMap((e) => e.lines).map((l) => [l.account, l.amount]);
    expect(lines('funded')).toEqual([[cash, placed], [at(CUSTODY), -placed]]);
    expect(lines('advanced')).toEqual([[at(CUSTODY), placed], [cash, -placed]]);
    expect(lines('agentFee')).toEqual([[cash, fee - partner], [at(FEES), -fee], [at(FEES), partner]]);
    expect(lines('passed')).toEqual([[at(FEES), passed], [cash, -passed]]);
    const record = periodRecord(s.bank.ledger, h.month);
    // The same rate on the bank's own piece waits with the fees not yet earned (led-fee-put-off.test.ts).
    const waits = Number((2n * BigInt(passed) * BigInt(need(own).face) + BigInt(placed)) / (2n * BigInt(placed)));
    expect(waits).toBeLessThan(fee - passed - partner);
    expect(record.activity[at(FEES)]).toBe(-(fee - passed - partner - waits));
    expect(record.closing[at(CUSTODY)]).toBe(0);
    // On each bank's own books: what it paid net, and a loan at its face less what it got back.
    const { book } = need(rights().find((r) => r.loan.id === title.id)), journal = need(journals.at(-1)), banks = need(s.industry);
    for (const p of parts) {
      const row = need(journal.find((r) => r.bank === p.owner && r.book === book)), position = need(need(banks.matched).positions[row.bp]);
      const mine = rights().flatMap(({ loan }) => { const held = positionBalances(loan); return loan.shares.flatMap((y, i) => (y.owner === p.owner ? [[Number(held[i]), y.basis] as const] : [])); });
      expect(row.spent).toBe(p.cost);
      expect(position).toMatchObject({ face: sum(mine.map(([face]) => face)), basis: sum(mine.map(([, basis]) => basis)) });
      expect(row.carrying).toBe(position.ordinary + (position.face + position.basis) / 100);
    }
    expect(JSON.stringify(s.businesses)).toContain('Paid ' + passed + ' cents of the arrangement fee to participants');
  });

  it('shows in the desk’s own row as the fee that is left and not put off, and the rows still add up to the income statement', () => {
    const x = short(), h = last(x.s), { shares, listing } = x.title;
    const kept = h.fee - need(h.passed) - h.partner - Math.round(need(h.passed) * need(shares[0]).face / listing.lot.partial);
    expect(kept).toBeGreaterThanOrEqual(0);
    const view = x.engine.performance(x.s, { cut: 'line', span: 'month', books: 'company' });
    if (view.why !== null) throw Error(view.why);
    expect(need(view.rows.find((r) => r.key === 'syndications')).figures.fees).toBe(kept + h.skim);
    expect(view.totals.net).toBeCloseTo(view.statement, 0);
    expect(h.revenue).toBe(kept + h.skim);
  });

  it('is worth to convert what is left of its fees, not what was passed on', () => {
    const { s, c } = short({ mode: 'build', producers: 1, platformCents: 1_000_000, rampMonths: 2 }), d = desk(s), closes = d.history.slice(-12);
    const { conversion } = syndicationValuation(c, s, need(s.businesses.cases[0]), d);
    const fee = sum(closes.map((h) => h.fee)), passed = sum(closes.map((h) => h.passed ?? 0));
    expect(passed).toBeGreaterThan(0);
    // Its own desk shares with no partner, so the bank keeps all that is left.
    expect(closes.every((h) => h.partner === 0)).toBe(true);
    const left = Math.round((12 / closes.length) * (fee - passed));
    expect(conversion).toMatchObject({ fees: left, kept: left });
  });

  it('is refused at each later check where a part is priced beyond the fee', () => {
    const { s, c, title } = short(), h = last(s), before = need(desk(s).history.at(-2)).book;
    const sold = need(h.tape.primary).subscriptions, { delivery } = need(sold[0]), { fills } = delivery.match, first = need(fills[0]);
    /** The same delivery with the banks paid `cents` in all, the odd ones on the first part. */
    const paid = (cents: number) => {
      const consideration = first.consideration - (cents - need(h.passed));
      return { ...delivery, match: { ...delivery.match, fills: [{ ...first, consideration, price: consideration / first.principal }, ...fills.slice(1)] } };
    };
    // The desk's close, worked out again from its tape.
    const close = (d: typeof delivery) => execute(c, h, { ...h.tape, primary: { ...need(h.tape.primary), subscriptions: [{ ...need(sold[0]), delivery: d }] } } as Tape, before);
    expect(sold).toHaveLength(1);
    expect(close(paid(h.fee)).passed).toBe(h.fee);
    expect(() => close(paid(h.fee + 1))).toThrow();
    // The title beside the bank's own file.
    const result = (d: typeof delivery) => ({ issued: issueMatchedLoans(h.month, [d]), serviced: [], journal: [] }) as never;
    expect(retainedPrimaries(c, s.bank, h.month, result(paid(h.fee))).issued.has(title.id.replace(':part', ''))).toBe(true);
    expect(() => retainedPrimaries(c, s.bank, h.month, result(paid(h.fee + 1)))).toThrow();
    // The delivery beside the title, as the month settles: its books still open.
    const { ledger } = s.bank, open = { ...s, bank: { ...s.bank, ledger: { ...ledger, periods: ledger.periods.slice(0, -1) } } };
    const settle = (d: typeof delivery) => settlePlayerSales(c, open, null as never, new Map(), [d], result(delivery));
    expect(() => settle(delivery)).not.toThrow();
    const price = 1 - (h.fee + 1) / title.listing.lot.partial;
    expect(() => settle({ ...delivery, match: { ...delivery.match, fills: [{ ...first, price }, ...fills.slice(1)] } })).toThrow();
  });

  it('leaves out a loan further under the market than the fee can make good, and the bank then makes what its limits let it alone', () => {
    const x = game(), before = x.led().length;
    // Four tenths of a point under, over two years: more than the half point of the fee.
    borrower(x, -0.004);
    const legal = legalOf(x.s);
    x.go();
    const h = last(x.s), made = x.s.bank.loans.material.loans.filter((l) => l.made === h.month && l.product === x.product);
    expect(x.led()).toHaveLength(before);
    expect(h).toMatchObject({ placed: 0, fee: 0, partner: 0 });
    expect(h.passed).toBeUndefined();
    expect(made.every((l) => l.agent === undefined && l.lent <= legal)).toBe(true);
    expect(periodRecord(x.s.bank.ledger, h.month).activity[leafOf(x.c.chart, FEES)]).toBe(0);
  });

  it('gives the discount back as interest while the loan is repaid, all of it by the payoff, and not a cent twice', () => {
    const x = short(), { s, c, id } = x, passed = discount(x.title), file = () => s.bank.loans.material.loans.find((l) => l.id === id);
    let was = x.title, earned = 0;
    x.pause();
    // It pays on time.
    const { late } = c.credit, odds = need(late[x.product]);
    late[x.product] = 0;
    const month = () => {
      const h = last(s), row = need(h.rows.find((r) => r.loan === id)), now = x.led().find((r) => r.loan.id === was.id)?.loan;
      const all = need(x.journals.at(-1)), others = x.led().filter((r) => r.loan.id !== was.id).length;
      // The borrower pays the loan's rate on what the banks hold, and a quarter point on top that the agent keeps.
      const placed = was.listing.lot.partial, kept = Number(was.shares[0]?.face), held = (n: number) => floorOf(placed, n, kept);
      const base = held(need(was.primary).balance) + held(now ? need(now.primary).balance : 0);
      expect(row).toMatchObject({ skim: Math.round(base / 24 * FEE), interest: Math.round(base / 24 * need(was.primary).rate) + Math.round(base / 24 * FEE) });
      expect(sum(row.remitted)).toBe(row.principal + row.interest - row.skim);
      const released = discount(was) - (now ? discount(now) : 0);
      // In step with what is owed, each bank's part of it to the cent.
      now?.shares.forEach((p, i) => { if (i) expect(Math.abs(p.basis - need(x.title.shares[i]).basis * Number(positionBalances(now)[i]) / p.face)).toBeLessThan(6); });
      if (!others) expect(sum(all.map((r) => r.interest))).toBe(row.interest - row.skim + released);
      earned += released;
      return now;
    };
    for (let m = 0; m < 5; m++) {
      need(file()).health = -30;
      x.go();
      was = need(month());
    }
    expect(earned).toBeGreaterThan(0);
    expect(earned).toBeLessThan(passed);
    // An invented certainty: every borrower asked for more collateral takes the loan elsewhere.
    const { material } = c.config, secure = material.actions.secure as { leaves: number }, before = secure.leaves;
    secure.leaves = 1;
    x.submit({ modes: { materialLoans: 'manual' }, loanActions: [{ loan: id, action: 'secure' }] });
    x.go();
    secure.leaves = before;
    late[x.product] = odds;
    expect(month()).toBeUndefined();
    expect(earned).toBe(passed);
    expect(industryFailures(x.model, need(s.industry))).toEqual([]);
  });

  it('shares a loss by principal, lowers it by the discount left, and gives nothing back to the agent', () => {
    const x = short(), { s, id } = x, start = x.journals.length - 1, { book } = need(x.rights().find((r) => r.loan.id === x.title.id));
    const [other] = x.led().filter((r) => r.loan.id !== x.title.id);
    const parts = { principal: 0, interest: 0, proceeds: 0, loss: 0, skim: 0 };
    let left = x.title;
    x.pause();
    for (let m = 0; m < 70; m++) {
      const file = s.bank.loans.material.loans.find((l) => l.id === id);
      if (!file) break;
      file.health = 30;
      const rest = s.bank.loans.material.loans.find((l) => l.id === other?.loan.primary?.loan);
      if (rest) rest.health = -30;
      x.go();
      const row = need(last(s).rows.find((r) => r.loan === id));
      for (const k of Object.keys(parts) as (keyof typeof parts)[]) parts[k] += row[k];
      left = x.led().find((r) => r.loan.id === x.title.id)?.loan ?? left;
      // Behind, it pays neither them nor the agent.
      if (need(left.primary).balance && !need(left.primary).paying && !row.principal && !row.proceeds) expect(row.skim).toBe(0);
    }
    expect(x.led().some((r) => r.loan.id === x.title.id)).toBe(false);
    const placed = x.title.listing.lot.partial, passed = discount(x.title);
    expect(parts.loss).toBeGreaterThan(0);
    expect(parts.principal + parts.proceeds + parts.loss).toBe(placed);
    // The desk's books keep the fee of the first month alone.
    expect(sum(desk(s).history.filter((h) => h.month > x.title.listing.month).map((h) => h.fee + (h.passed ?? 0)))).toBe(0);
    if (!other) {
      const rows = x.journals.slice(start).flat().filter((r) => r.book === book);
      expect(sum(rows.map((r) => r.cash))).toBe(sum(rows.map((r) => r.interest + r.fees - r.nco)));
      expect(sum(rows.map((r) => r.interest + r.fees - r.nco))).toBeLessThanOrEqual(parts.interest - parts.skim + passed);
    }
    expect(industryFailures(x.model, need(s.industry))).toEqual([]);
  }, 20_000);

  it('goes on the same from a save, with a forecast beside it, whoever decides, and is refused where the price was altered', () => {
    const { engine, s, submit, go, title } = short();
    for (const mode of ['manual', 'policy', 'delegated'] as const) {
      const a = engine.load(engine.save(s));
      submit({ syndications: { month: a.meta.monthIndex, id: 1, policy: { mode, lead: true, hold: 0.5, fee: 0.005 } } }, a);
      const b = engine.load(engine.save(a)), hash = engine.hash(a);
      engine.forecast(a, { months: 12 });
      expect(engine.hash(a)).toBe(hash);
      go(4, a);
      go(2, b);
      const c = engine.load(engine.save(b));
      go(2, c);
      expect(engine.hash(c)).toBe(engine.hash(a));
    }
    const forged = (change: (loan: Title) => void) => {
      const g = engine.load(engine.save(s));
      for (const list of [need(g.industry?.matched).rights, need(desk(g).book.titles), need(last(g).book.titles)]) for (const { loan } of list) if (loan.id === title.id) change(loan);
      expect(() => engine.load(engine.save(g))).toThrow();
    };
    const first = (loan: Title) => need(loan.shares[1]) as { price: number; cost: number; basis: number; face: number };
    forged((loan) => { const p = first(loan); p.basis -= 1; });
    forged((loan) => { const p = first(loan); p.cost = Math.round(p.face * 0.98); p.price = 0.98; p.basis = p.cost - p.face; });
    forged((loan) => { const p = first(loan); p.cost = p.face + 100; p.price = p.cost / p.face; p.basis = 100; });
    const g = engine.load(engine.save(s));
    (last(g) as { passed?: number }).passed = need(last(g).passed) + 1;
    expect(() => engine.load(engine.save(g))).toThrow();
  });

  it('keeps the older rule for a part sold later: its holder pays the agent out of the loan’s rate, those before it nothing', () => {
    const x = short(), { s, c } = x;
    for (const { loan } of x.led()) need(s.bank.loans.material.loans.find((l) => l.id === loan.primary?.loan)).health = -30;
    const seen = x.selldown();
    const loan = need(x.led().find((r) => r.loan.id === seen.after.loan.id)).loan, first = need(loan.placements?.[0]).first;
    for (const { loan: { primary } } of x.led()) need(s.bank.loans.material.loans.find((l) => l.id === primary?.loan)).health = -30;
    x.submit({ loanActions: [] });
    x.go();
    const after = x.led().find((r) => r.loan.id === loan.id)?.loan, row = need(last(s).rows.find((r) => r.loan === loan.primary?.loan));
    const open = positionBalances(loan), close = after ? positionBalances(after) : open.map(() => 0), rate = need(loan.primary).rate;
    const base = (from: number, to: number) => sum(open.slice(from, to)) + sum(close.slice(from, to));
    const theirs = base(1, first) / 24, later = base(first, open.length) / 24;
    expect(later).toBeGreaterThan(0);
    expect(c.config.sales.participations.servicingFee).toBe(FEE);
    expect(Math.abs(row.interest - (theirs * (rate + FEE) + later * rate))).toBeLessThanOrEqual(2);
    expect(Math.abs(row.skim - (theirs + later) * FEE)).toBeLessThanOrEqual(2);
    // By hand, part by part: the whole rate for the first, a quarter point less for the later.
    row.remitted.forEach((paid, i) => {
      const slot = i + 1, repaid = Number(open[slot]) - Number(close[slot]);
      expect(Math.abs(paid - repaid - (Number(open[slot]) + Number(close[slot])) / 24 * (slot < first ? rate : rate - FEE))).toBeLessThanOrEqual(2);
    });
    // No second fee, and nothing of one passed on.
    expect(last(s)).toMatchObject({ fee: 0, partner: 0 });
    expect(last(s).passed).toBeUndefined();
  });
});

describe('the piece the bank keeps', () => {
  it('needs half of the loan to have closed, exactly as the same loan of a bank that leads none', () => {
    const x = game(), { s, engine } = x, twin = engine.load(engine.save(s));
    x.submit({ syndications: { month: s.meta.monthIndex, id: 1, policy: { mode: 'manual', lead: false, hold: 0.5, fee: 0.005 } } }, twin);
    const n = x.c.tiers * x.c.pipelineSlots, asked = Math.floor(legalOf(s) * 0.7);
    // The month's own closings are a few dollars, so that what has closed is what is said here.
    for (const g of [s, twin]) for (let i = x.product * n; i < (x.product + 1) * n; i++) g.bank.loans.pipeline.volume[i] = Math.min(1000, Number(g.bank.loans.pipeline.volume[i]));
    const kept = Math.floor(legalOf(s) * 0.5);
    for (const part of [0.45, 0.499, 0.501, 0.6, 1]) {
      const made = [s, twin].map((g) => {
        const copy = engine.load(engine.save(g));
        borrower(x, 0, asked, Math.floor(asked * part), copy);
        const due = copy.meta.monthIndex;
        x.go(1, copy);
        return copy.bank.loans.material.loans.filter((l) => l.made === due && l.product === x.product && l.lent + l.participated === asked);
      });
      // More than has closed, where only half or six tenths of the loan has.
      if (part > 0.5 && part < 0.7) expect(kept).toBeGreaterThan(asked * part);
      expect(made.map((loans) => loans.length)).toEqual(part > 0.5 ? [1, 1] : [0, 0]);
      if (part < 0.5) continue;
      expect(need(need(made[0])[0])).toMatchObject({ agent: 1, lent: kept, participated: asked - kept });
      expect(need(need(made[1])[0])).toMatchObject({ lent: asked, participated: 0 });
      expect(need(need(made[1])[0]).agent).toBeUndefined();
    }
  });

  it('counts what the bank’s own lenders closed, and what it lent ahead of them, and not what a partner sent', () => {
    const x = game(), { s, engine, c } = x, p = x.product, slots = c.pipelineSlots, legal = legalOf(s), asked = Math.floor(legal * 0.7), kept = Math.floor(legal * 0.5);
    const mix = Array.from({ length: c.tiers }, () => 1 / c.tiers);
    /** The month played on a copy: the bank's own closings, a partner's as large as the loan itself, and what stood over from before. */
    const played = (own: number, pending: number, size = asked) => {
      const g = engine.load(engine.save(s)), { pipeline } = g.bank.loans;
      borrower(x, 0.01, size, pending, g);
      for (let tier = 0; tier < c.tiers; tier++) for (let i = (p * c.tiers + tier) * slots, first = i; i < first + slots; i++) pipeline.volume[i] = Number(pipeline.volume[i]) > 0 && i - first < c.pipelineDue ? own : 0;
      g.programs.partners.programs.push({ id: 90, type: 0, name: 'Sender', product: p, opens: 0, started: 0, tiers: c.tiers, mix, cap: asked, volume: asked * 1000, premium: 0.01, fee: 0, risk: 0, lent: 0, lastMonth: 0, seen: 0 } as never);
      const month = g.meta.monthIndex;
      x.go(1, g);
      return { g, made: g.bank.loans.material.loans.filter((l) => l.made === month && l.product === p && l.lent + l.participated === asked), pending: Number(g.bank.loans.material.pending[p]) };
    };
    // What the bank's own lenders close of it: all that stands over where no loan is made, less the partner's.
    const per = 10_000_000, own = played(per, 0, 1e13).pending - asked;
    expect(own).toBeGreaterThan(0);
    const closed = (share: number) => Math.round((per * share * kept) / own);
    const agents = (share: number, ahead: number) => played(closed(share), -Math.floor(kept * ahead)).made.map((l) => l.agent);
    // The partner's closings would do for the whole loan. The kept piece wants half of itself from the bank's own.
    expect(agents(0.45, 0)).toEqual([undefined]);
    expect(agents(0.55, 0)).toEqual([1]);
    // Six tenths closed, of which two tenths were lent already: four are left.
    expect(agents(0.6, 0.2)).toEqual([undefined]);
    expect(agents(0.6, 0.05)).toEqual([1]);
  });
});

describe('a loan on a property', () => {
  it('is led at the market’s rate too, where the discount for resale once kept every bank away', () => {
    const x = landlord(), title = lead(x, 0), { lot } = title.listing;
    expect(x.c.loans[lot.product]?.id).toBe(OFFICE);
    expect(lot.coupon).toBeLessThan(0.0675);
    expect(industryFailures(x.model, need(x.s.industry))).toEqual([]);
  });
});
