/**
 * Catalog 20 over closed spans, in forecasts and through saves (Phase 9 stage 26; 9.P1 common
 * contract; 03 §5; W9). An invented bank, later under a holding company, that leads credits and
 * buys a part. Line and entity views are added up again here from the ledger's own periods and
 * the desk's closes, and compared to the cent.
 */
import { describe, expect, it } from 'vitest';
import { packSave, readSaveHeader, SAVE_VERSION, SaveError, type GameState, type ParticipationOffer } from '../src/index';
import { leafOf } from '../src/accounting/coa';
import { periodRecord } from '../src/accounting/ledger';
import { ask, desk, engine, last, mandate, need, openDesk, play, sign } from './syndication-fixture';

const c = engine.catalog;
const leaf = (code: string) => leafOf(c.chart, code);
const CASH = leaf(c.roles.cash), CUSTODY = leaf('2377'), FEES = leaf('7187');
const BOUGHT = c.loans.findIndex((l) => l.id === 'participation_purchased_ci');
const clone = (s: GameState) => engine.load(engine.save(s));
const month = (s: GameState) => s.meta.monthIndex;
const legalOf = (s: GameState) => Number((BigInt(need(s.bank.capital).totalCapital) * 15n) / 100n);
const order = (s: GameState, o: object) => sign(s, { syndications: { month: month(s), id: 1, ...o } as never });
const codeOf = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    return error instanceof SaveError ? error.code : String(error);
  }
  return 'no error';
};
const part = (id: number, amount: number): ParticipationOffer => ({ id, kind: 1, lead: 'nearby:0', borrower: 'Invented Borrower ' + id, industry: 0, product: BOUGHT, tier: 1, amount, share: 0.25, spread: 0.03, expires: 999, odds: 0.12, lemon: false });
function lead(s: GameState, multiple = 4) {
  ask(s, 'ci_term', Math.floor(multiple * legalOf(s)));
  play(s);
}
const SPANS = ['month', 'quarter', 'ytd', 'trailing'] as const, METHODS = ['revenue', 'rwa'] as const;

// The desk is funded at month 11 and staffed, by hand, from month 15.
const opened = openDesk();
const staffed = (() => {
  const s = clone(opened);
  sign(s, { modes: { staffing: 'manual' } });
  play(s, 3);
  return s;
})();
/**
 * A game at month 27: credits led in months 15, 20 and 26, a part bought in month 18, and a
 * holding company formed along the way. The last closed month, 26 (September), carries an agent fee.
 */
const grown = (() => {
  const s = clone(staffed);
  lead(s);
  sign(s, { filings: { bhc: true } });
  play(s);
  s.programs.participations.offers = [part(9000, 40_000_000)];
  s.programs.participations.nextId = 9001;
  order(s, { rule: { amount: 1, grade: 4, diligence: 'none', concentration: 2 } });
  play(s);
  sign(s, { participationOrders: [{ offer: 9000, amount: 40_000_000, diligence: 'standard' }] });
  play(s, 2);
  lead(s, 3);
  play(s, 5);
  // 2026-12-25, Stages 33 and 34: 4.99 in place of 5. At five times its limit the half of the limit the bank holds is exactly the tenth of the credit an agent must keep,
  // and a cent's rounding decides whether it leads: a supplier's failure, or the reserve on loans one payment behind, moves the limit by that cent.
  lead(s, 4.99);
  return s;
})();

describe('line and entity views over closed spans (C7)', () => {
  const s = grown;
  const closes = desk(s).history;

  it('is the game the test means: three credits led, one part bought, a parent above the bank', () => {
    expect(month(s)).toBe(27);
    expect(closes.filter((h) => h.fee > 0).map((h) => h.month)).toEqual([15, 20, 26]);
    expect(closes.filter((h) => (h.purchase?.bought ?? 0) > 0).map((h) => [h.month, h.purchase?.bought, h.purchase?.diligence])).toEqual([[18, 40_000_000, 600_000]]);
    expect(s.organization.parent).toBeTruthy();
    expect(desk(s).book.credits).toHaveLength(3);
  });

  it('ties every span, allocation and scope to the statements, with offsets that net to nothing and no plug', () => {
    for (const span of SPANS) for (const method of METHODS) for (const scope of ['bank', 'parent', 'consolidated'] as const) {
      const r = engine.profitability(s, { span, method, scope });
      const book = r.statement.income.totals, t = r.totals;
      expect(r.to).toBe(26);
      expect([t.net, t.pretax, t.provision, t.tax, t.oci, t.interestIncome, t.interestExpense, t.fees, t.direct, t.gains]).toEqual(
        [book.netIncome, book.pretaxIncome, book.provision, book.incomeTax, book.otherComprehensiveIncome, book.interestIncome, book.interestExpense, book.noninterestIncome, book.noninterestExpense, book.securitiesGains]);
      // Transfer pricing and both allocations move income between rows and create none.
      expect([t.ftp, t.allocated, t.overhead]).toEqual([0, 0, 0]);
      // Cash: the span's opening balance and the rows' cash give its closing balance.
      expect(r.statement.cashFlow.opening + t.cash).toBe(r.statement.cashFlow.closing);
      // No plug: the rows add up to the totals, field by field.
      for (const key of ['net', 'pretax', 'provision', 'tax', 'oci', 'interestIncome', 'interestExpense', 'fees', 'direct', 'ftp', 'allocated', 'overhead', 'cash', 'payout'] as const)
        expect(r.health.reduce((n, row) => n + row[key], 0)).toBe(t[key]);
      const names = r.health.map((row) => row.name);
      // Treasury, shared operations and what is unassigned are rows of their own at the bank; the parent and the eliminations above it.
      if (scope === 'bank') expect(names).toEqual(expect.arrayContaining(['alm', 'shared', 'legacy', 'syndications', 'commercial']));
      if (scope === 'parent') expect(names).toEqual(['parent']);
      if (scope === 'consolidated') expect(names).toEqual(expect.arrayContaining(['alm', 'shared', 'legacy', 'syndications', 'parent', 'eliminations']));
      if (scope !== 'parent') {
        // Shared operations are charged out in full under either allocation.
        const shared = need(r.health.find((row) => row.name === 'shared'));
        expect(shared.direct).toBeGreaterThan(0);
        expect(shared.pretax).toBe(0);
        expect(shared.fees - shared.direct - shared.allocated - shared.overhead).toBe(0);
      }
      // Equity: what the span opened with, plus its income and every other entry, is what it closed with.
      const rows = r.statement.equity.rows, total = (key: string) => need(rows.find((x) => x.key === key)).total;
      expect(total('netIncome')).toBe(t.net);
      expect(rows.filter((x) => x.key !== 'end').reduce((n, x) => n + x.total, 0)).toBe(total('end'));
    }
  });

  it('adds the bank’s spans up again from the ledger’s own months', () => {
    for (const span of SPANS) {
      const r = engine.profitability(s, { span, method: 'revenue', scope: 'bank' });
      const months = Array.from({ length: r.to - r.from + 1 }, (_, i) => r.from + i);
      // September: the third month of its quarter and the ninth of the calendar year.
      expect(months.length).toBe({ month: 1, quarter: 3, ytd: 9, trailing: 12 }[span]);
      const records = months.map((m) => periodRecord(s.bank.ledger, m));
      expect(r.totals.net).toBe(records.reduce((n, p) => n + p.netIncome, 0));
      // Fee income on 5.l and servicing on 5.f as the ledger holds them: the desk's own, and no one else's on 7187.
      const mine = closes.filter((h) => months.includes(h.month));
      expect(records.reduce((n, p) => n - Number(p.activity[FEES]), 0)).toBe(mine.reduce((n, h) => n + h.fee - h.partner, 0));
      for (const p of records) expect(p.closing[CUSTODY]).toBe(0);
      expect(r.statement.cashFlow.closing - r.statement.cashFlow.opening).toBe(r.totals.cash);
      // The line's own row: fees as earned and costs as paid, nothing of the loans' interest, provision or capital.
      const line = need(r.health.find((row) => row.name === 'syndications'));
      expect(line.fees).toBe(mine.reduce((n, h) => n + h.fee - h.partner + h.skim, 0));
      expect(line.direct).toBe(mine.reduce((n, h) => n + h.cost, 0));
      expect(line.cash).toBe(line.fees - line.direct);
      expect(line).toMatchObject({ interestIncome: 0, interestExpense: 0, provision: 0, ftp: 0, rwa: 0, tax: 0 });
      expect(line.pretax).toBe(line.fees - line.direct - line.allocated - line.overhead);
      // Volume and price, payout, capital for its operational risk, and its return against the cost of equity, with the trend.
      expect(line.transactions).toBe(mine.reduce((n, h) => n + h.led.length + h.rows.length, 0));
      expect(line.payout).toBe(mine.reduce((n, h) => n + h.partner, 0));
      expect(line.capital).toBeGreaterThan(0);
      expect(line.capital).toBe(line.operational);
      expect(line.net).toBe(line.pretax - line.tax);
      expect(need(line.raroc)).toBeCloseTo((12 * line.net) / (months.length * line.capital), 9);
      expect(need(line.spread)).toBeCloseTo(need(line.raroc) - need(line.coe), 12);
      expect(line.monthly.map((x) => x.month)).toEqual(months);
      expect(line.monthly.reduce((n, x) => n + x.pretax, 0)).toBe(line.pretax);
      if (months.length > 1) expect(line.trend).toBe(need(line.monthly.at(-1)).pretax - need(line.monthly.at(-2)).pretax);
      expect(need(r.syndications).map((x) => x.month)).toEqual(mine.map((h) => h.month));
    }
    // The two allocations move the desk's share of overhead and change nothing else of it.
    const byRevenue = need(engine.profitability(s, { span: 'trailing', method: 'revenue', scope: 'bank' }).health.find((x) => x.name === 'syndications'));
    const byRwa = need(engine.profitability(s, { span: 'trailing', method: 'rwa', scope: 'bank' }).health.find((x) => x.name === 'syndications'));
    expect([byRevenue.fees, byRevenue.direct, byRevenue.allocated]).toEqual([byRwa.fees, byRwa.direct, byRwa.allocated]);
    // The desk carries no risk-weighted assets of its own: by that key it takes no overhead at all.
    expect(byRwa.overhead).toBe(0);
    expect(byRevenue.overhead).toBeGreaterThan(0);
  });

  it('reports the month’s fee on RI and HI 5.l, the servicing fee on 5.f and the custody account at nothing on RC and HC 20', () => {
    const h = last(s);
    expect(h).toMatchObject({ month: 26, partner: 0 });
    expect(h.fee).toBeGreaterThan(0);
    // The chart's own mapping to the reports: every account filed on a line, added up again from the month's ledger.
    const filed = (line: string) => c.config.coa.accounts.filter((a) => a.callReport?.line === line).map((a) => a.code);
    expect(filed('RI 5.l')).toContain('7187');
    expect(filed('RI 5.f')).toContain(c.roles.loanServicingFees);
    expect(c.config.coa.accounts.find((a) => a.code === '2377')?.callReport?.line).toBe('RC 20');
    const record = periodRecord(s.bank.ledger, 26);
    const earned = (line: string) => filed(line).reduce((n, code) => n - Number(record.activity[leaf(code)]), 0);
    expect(-Number(record.activity[FEES])).toBe(h.fee);
    for (const [scope, prefix] of [['bank', 'R'], ['consolidated', 'H']] as const) {
      const r = engine.profitability(s, { span: 'month', scope });
      if (!('schedules' in r.statement)) throw Error('Missing schedules');
      const form = need(r.statement.schedules);
      const line = (name: string) => need(form.lines.find((x) => x.line === prefix + name)).amount;
      // 5.l holds the agent fee whole beside the bank's other income of that line; 5.f the desk's skim beside the old product skim.
      expect(line('I 5.l')).toBe(earned('RI 5.l'));
      expect(line('I 5.l')).toBeGreaterThanOrEqual(h.fee);
      expect(line('I 5.f')).toBe(earned('RI 5.f'));
      expect(line('I 5.f')).toBeGreaterThanOrEqual(h.skim);
      // The agent holds nobody's money at the close: the custody account is filed, at nothing.
      expect(form.detail.filter((x) => x.account === '2377').map((x) => [x.line, x.amount])).toEqual([[prefix + 'C 20', 0]]);
    }
    // Without the fee the month's 5.l would be smaller by exactly the fee: it is in the line once.
    const before = engine.profitability(s, { span: 'month', scope: 'bank', to: 25 });
    if (!('schedules' in before.statement)) throw Error('Missing schedules');
    const prior = periodRecord(s.bank.ledger, 25);
    expect(need(need(before.statement.schedules).lines.find((x) => x.line === 'RI 5.l')).amount).toBe(filed('RI 5.l').reduce((n, code) => n - Number(prior.activity[leaf(code)]), 0));
    expect(Number(prior.activity[FEES])).toBe(0);
  });

  it('leaves the pieces kept and the part bought with their loan products, and the look with loan review', () => {
    const r = engine.profitability(s, { span: 'trailing', method: 'revenue', scope: 'bank', dimension: 'product' });
    const names = r.health.map((x) => x.name);
    expect(names).toEqual(expect.arrayContaining(['ci_term', 'participation_purchased_ci', 'business.1']));
    const bought = need(r.health.find((x) => x.name === 'participation_purchased_ci'));
    expect(bought.interestIncome).toBeGreaterThan(0);
    expect(bought.averageBalance).toBeGreaterThan(0);
    const mine = need(r.health.find((x) => x.name === 'business.1'));
    expect(mine).toMatchObject({ interestIncome: 0, provision: 0, averageBalance: 0 });
    // The $6,000.00 look was expensed once, in month 18, to loan review, and is in no later month.
    const looks = s.bank.ledger.journal.filter((e) => e.source === 'loans.diligence');
    expect(looks.map((e) => [e.period, e.lines.map((l) => l.amount)])).toEqual([[18, [600_000, -600_000]]]);
    // The desk's cash over its life is its fees and skims less its costs: nothing passed through it stayed.
    const cash = s.bank.ledger.journal.filter((e) => e.source.startsWith('syndications.')).flatMap((e) => e.lines).filter((l) => l.account === CASH).reduce((n, l) => n + l.amount, 0);
    expect(cash).toBe(closes.reduce((n, h) => n + h.fee - h.partner + h.skim - h.cost, 0));
  });
});

describe('forecasts and previews (C10)', () => {
  it('projects through the same engine, the same from a packet as from the game, and changes nothing', () => {
    const s = clone(grown), hash = engine.hash(s);
    const direct = engine.forecast(s, { months: 6 });
    const packet = engine.forecastPacket(s);
    const viaPacket = engine.forecast(engine.loadForecast(packet), { months: 6 });
    // What a worker is sent gives what the game itself gives.
    expect(viaPacket).toEqual(direct);
    expect(engine.hash(s)).toBe(hash);
    expect(direct.businesses).toHaveLength(6);
    // What the projection leaves out is said where the player reads it.
    const told = engine.businesses(s);
    expect(told.guidance.forecast).toMatch(/Conditional on likely approvals, frozen rivals/);
    expect(told.guidance.forecast).toMatch(/Reviews are conditional\. Omits new examinations/);
    expect(need(need(told.cases.find((x) => x.id === 1)).syndications).guidance).toMatch(/Forecasts lead no new credit and buy only what is already signed\. A led credit that pays is projected repaid with its cohort\./);
    const rows = direct.businesses.map((m) => need(need(m.find((x) => x.id === 1)).syndications));
    expect(rows.map((h) => h.month)).toEqual([27, 28, 29, 30, 31, 32]);
    let stock = last(s).stock;
    for (const h of rows) {
      // No credit is led and no fee projected; what is led is serviced, collected and remitted in full less the skim.
      expect(h).toMatchObject({ led: [], placed: 0, fee: 0, partner: 0, seats: 1, reason: '' });
      expect(h.rows).toHaveLength(3);
      expect(h.remitted).toBe(h.collected - h.skim);
      expect(h.collected).toBe(h.principal + h.interest + h.proceeds);
      expect(h.stock).toBe(stock - h.principal - h.loss - h.inKind);
      // Serviced with their cohorts, month by month: the participants are not paid off by the projection, and their pieces stay on record.
      expect(h.stock).toBeLessThan(stock);
      expect(h.stock).toBeGreaterThan(stock * 0.9);
      expect(h.book.credits).toHaveLength(3);
      expect(h.tape.readings).toHaveLength(3);
      expect(h.rows.every((x) => x.paying && x.loss === 0 && x.principal > 0 && x.interest > x.skim && x.skim > 0)).toBe(true);
      // People, platform and three credits administered, as in the game.
      expect(h.cost).toBe(1_600_000 + 900_000 + 3 * 15_000);
      // Nothing is bought that was not signed.
      expect(h.purchase).toMatchObject({ signed: [], bought: 0, diligence: 0 });
      stock = h.stock;
    }
  });

  it('compares a draft with what is applied on the same months, and a refused draft with nothing', () => {
    const s = clone(grown), hash = engine.hash(s);
    const draft = { month: 27, id: 1, policy: { mode: 'manual', lead: false, hold: 0.5, fee: 0.005 } } as const;
    const preview = engine.previewSyndications(s, draft, { months: 4 });
    expect(preview.result.ok).toBe(true);
    // The draft is not applied by previewing it.
    expect(engine.hash(s)).toBe(hash);
    expect(desk(s).pending).toBeUndefined();
    const baseline = need(preview.baseline), drafted = need(preview.forecast);
    expect(baseline).toEqual(engine.forecast(s, { months: 4 }));
    expect(drafted.months.map((m) => m.month)).toEqual(baseline.months.map((m) => m.month));
    const of = (f: typeof baseline) => f.businesses.map((m) => need(need(m.find((x) => x.id === 1)).syndications));
    // On the same four months: paused, the desk projects no capacity; its servicing and its costs are the same.
    expect(of(baseline).map((h) => [h.reason, h.capacity])).toEqual([['', 4], ['', 4], ['', 4], ['', 4]]);
    expect(of(drafted).map((h) => [h.reason, h.capacity])).toEqual([['Paused', 0], ['Paused', 0], ['Paused', 0], ['Paused', 0]]);
    expect(of(drafted).map((h) => [h.collected, h.remitted, h.cost])).toEqual(of(baseline).map((h) => [h.collected, h.remitted, h.cost]));
    // Applied, the game forecasts what the draft showed.
    const applied = clone(s);
    sign(applied, { syndications: draft });
    expect(engine.forecast(applied, { months: 4 })).toEqual(drafted);
    // A draft the game would refuse is compared with nothing and leaves nothing behind.
    for (const bad of [{ ...draft, month: 26 }, { ...draft, id: 2 }, { month: 27, id: 1, rule: { amount: 1, grade: 9, diligence: 'none', concentration: 1 } }] as const)
      expect(engine.previewSyndications(s, bad as never, { months: 4 })).toMatchObject({ result: { ok: false }, baseline: null, forecast: null });
    expect(engine.hash(s)).toBe(hash);
  });

  it('invents no authority: an agreement that runs out in the forecast suspends there and is not renewed, restarted or replaced', () => {
    const short = openDesk({ line: 'syndications', syndication: { ...mandate, expires: 17 }, route: { mode: 'build', producers: 1, platformCents: 1_000_000, rampMonths: 2 } });
    sign(short, { modes: { staffing: 'manual' } });
    play(short, 3);
    lead(short);
    const hash = engine.hash(short);
    const ahead = engine.forecast(short, { months: 5 });
    const cases = ahead.businesses.map((m) => need(m.find((x) => x.id === 1)));
    // Month 16 is inside the agreement; from month 17 the projection shows the desk suspended, and so to the end.
    expect(cases.map((x) => x.status)).toEqual(['effective', 'suspended', 'suspended', 'suspended', 'suspended']);
    expect(cases.map((x) => need(x.syndications).expires)).toEqual([17, 17, 17, 17, 17]);
    for (const x of cases.slice(1)) expect(need(x.syndications)).toMatchObject({ reason: 'suspended', capacity: 0, led: [] });
    // Its credit is serviced throughout, and no second case appears.
    for (const x of cases) expect(need(x.syndications).rows).toHaveLength(1);
    expect(ahead.businesses.every((m) => m.length === 1)).toBe(true);
    expect(engine.hash(short)).toBe(hash);
    expect(need(short.businesses.cases[0]).status).toBe('effective');
    // A previewed runoff projects the exit; nothing of it reaches the game until it is signed.
    const out = engine.previewBusiness(short, { month: month(short), id: 1, action: 'runoff' }, { months: 3 });
    expect(out.result.ok).toBe(true);
    expect(need(out.forecast).businesses.map((m) => need(m.find((x) => x.id === 1)).status)).toEqual(['runoff', 'runoff', 'runoff']);
    expect(need(short.businesses.cases[0])).toMatchObject({ status: 'effective', pending: null });
    expect(desk(short).exit).toBeUndefined();
    expect(engine.hash(short)).toBe(hash);
  });
});

describe('saves, interruptions and packets (C11)', () => {
  it('finishes interrupted instructions exactly as if never interrupted', () => {
    const s = clone(grown);
    s.programs.participations.offers = [part(9100, 30_000_000)];
    s.programs.participations.nextId = 9101;
    // Three instructions signed and not yet locked: a desk order, a purchase and an exit of the business.
    order(s, { policy: { mode: 'policy', lead: true, hold: 0.4, fee: 0.0075 } });
    sign(s, { participationOrders: [{ offer: 9100, amount: 30_000_000, diligence: 'thorough' }] });
    const saved = engine.save(s), reloaded = engine.load(saved);
    expect(engine.hash(reloaded)).toBe(engine.hash(s));
    expect(desk(reloaded).pending).toEqual(desk(s).pending);
    expect(reloaded.settings.participationOrders).toEqual(s.settings.participationOrders);
    ask(s, 'ci_term', 4 * legalOf(s));
    ask(reloaded, 'ci_term', 4 * legalOf(reloaded));
    play(s, 3);
    play(reloaded, 3);
    expect(engine.hash(reloaded)).toBe(engine.hash(s));
    expect(need(desk(s).history.find((h) => h.month === 27))).toMatchObject({ policy: { mode: 'policy', hold: 0.4, fee: 0.0075 }, purchase: { bought: 30_000_000, diligence: 1_800_000 } });
    expect(desk(reloaded).history).toEqual(desk(s).history);
    // The same with an exit pending.
    const leaving = clone(grown);
    sign(leaving, { business: { month: 27, id: 1, action: 'runoff' } });
    const twin = engine.load(engine.save(leaving));
    play(leaving, 2);
    play(twin, 2);
    expect(engine.hash(twin)).toBe(engine.hash(leaving));
    expect(desk(twin)).toMatchObject({ exit: 27 });
  });

  it('refuses the same instruction twice, before and after a reload, and one replayed in a later month', () => {
    const s = clone(grown);
    const policy = { mode: 'manual', lead: true, hold: 0.25, fee: 0.01 } as const;
    order(s, { policy });
    const once = engine.hash(s);
    const again = () => engine.submitDecisions(s, { syndications: { month: 27, id: 1, policy } }).ok;
    expect(again()).toBe(false);
    expect(engine.hash(s)).toBe(once);
    const reloaded = clone(s);
    expect(engine.submitDecisions(reloaded, { syndications: { month: 27, id: 1, policy } }).ok).toBe(false);
    expect(engine.submitDecisions(reloaded, { syndications: { month: 27, id: 1, rule: { amount: 1, grade: 4, diligence: 'none', concentration: 2 } } }).ok).toBe(false);
    expect(engine.hash(reloaded)).toBe(once);
    play(s);
    // Last month's order, sent again as it was: refused, and the desk is as the first one left it.
    expect(again()).toBe(false);
    expect(desk(s).policy).toEqual(policy);
    expect(desk(s).pending).toBeUndefined();
    // A purchase signed twice in one patch is refused whole, and nothing is queued.
    s.programs.participations.offers = [part(9200, 10_000_000)];
    s.programs.participations.nextId = 9201;
    expect(engine.submitDecisions(s, { participationOrders: [{ offer: 9200, amount: 10_000_000 }, { offer: 9200, amount: 10_000_000 }] }).ok).toBe(false);
    expect(s.settings.participationOrders).toEqual([]);
    // A business instruction, too.
    expect(engine.submitDecisions(s, { business: { month: 28, id: 1, action: 'runoff' } }).ok).toBe(true);
    expect(engine.submitDecisions(s, { business: { month: 28, id: 1, action: 'runoff' } }).ok).toBe(false);
  });

  it('exports the current game, reloads it and continues identically through leading, servicing and buying', () => {
    const s = clone(grown);
    const bytes = engine.save(s, '2026-12-21T12:00:00Z');
    expect(readSaveHeader(bytes)).toMatchObject({ format: 'denovo-save', saveVersion: SAVE_VERSION, monthIndex: 27, status: 'active', stateHash: engine.hash(s) });
    const twin = engine.load(bytes);
    for (const g of [s, twin]) {
      ask(g, 'ci_term', 4 * legalOf(g));
      play(g);
      g.programs.participations.offers = [part(9300, 20_000_000)];
      g.programs.participations.nextId = Math.max(g.programs.participations.nextId, 9301);
      sign(g, { participationOrders: [{ offer: 9300, amount: 20_000_000, diligence: 'standard' }] });
      play(g, 5);
    }
    expect(engine.hash(twin)).toBe(engine.hash(s));
    expect(desk(twin).history).toEqual(desk(s).history);
    expect(Array.from(twin.bank.ledger.balances)).toEqual(Array.from(s.bank.ledger.balances));
    expect(desk(s).book.credits).toHaveLength(4);
  });

  it('refuses a stale save, a damaged one and a projection offered as a game', () => {
    const s = clone(grown);
    const bytes = engine.save(s);
    const header: Partial<ReturnType<typeof readSaveHeader>> = { ...readSaveHeader(bytes) };
    delete header.stateHash;
    const rest = header as Omit<ReturnType<typeof readSaveHeader>, 'stateHash'>;
    // The version before this stage's, and any older: refused by number, with no migration.
    // 23 December 2026, 9.28: 110 became 111 with the capital markets desks.
    // 24 December 2026, 9.29: 111 became 112 with the insurer.
    // 25 December 2026, 9.30: 112 became 113 with community development.
    // 25 December 2026, 9.31: 113 became 114 with the title company.
    // 25 December 2026, 9.32: 114 became 115 with data processing.
    // 25 December 2026, 9.33: 115 became 116 with shared shocks.
    // 26 December 2026, Stage 34: 116 became 117 with interest missed, construction commitments and owned companies’ debts.
    // 26 December 2026, the rest of Stage 34: 117 became 118 with the other banks’ businesses, interest missed at the desks and the allowance of owned companies.
    // 27 December 2026, before Stage 36’s acceptance: 118 became 119 with the renewals of a business’s own agreement.
    expect(SAVE_VERSION).toBe(120);
    for (const saveVersion of [111, 110, 109, 108, 1]) expect(codeOf(() => engine.load(packSave({ ...rest, saveVersion }, s)))).toBe('olderVersion');
    expect(() => engine.load(packSave({ ...rest, saveVersion: 109 }, s))).toThrow(/made by an earlier build/);
    expect(codeOf(() => engine.load(packSave({ ...rest, saveVersion: SAVE_VERSION + 1 }, s)))).toBe('newerVersion');
    // Damaged in transit.
    expect(codeOf(() => engine.load(bytes.subarray(0, bytes.length - 64)))).toBe('corrupt');
    // A desk that could not be: each is a valid file whose game does not follow from its own records.
    const broken = (change: (g: GameState) => void) => {
      const g = engine.load(bytes);
      change(g);
      return codeOf(() => engine.load(packSave(rest, g)));
    };
    expect(broken(() => undefined)).toBe('no error');
    expect(broken((g) => { desk(g).expires += 1; })).toBe('corrupt');
    expect(broken((g) => { desk(g).history.pop(); })).toBe('corrupt');
    expect(broken((g) => { (need(desk(g).book.credits[0]) as { placed: number }).placed += 1; })).toBe('corrupt');
    expect(broken((g) => { desk(g).pending = { month: 26, id: 1, policy: { mode: 'manual', lead: true, hold: 0.5, fee: 0.005 } }; })).toBe('corrupt');
    expect(broken((g) => { desk(g).pending = { month: 27, id: 1, rule: { amount: 1, grade: 9, diligence: 'none', concentration: 1 } }; })).toBe('corrupt');
    expect(broken((g) => { desk(g).completed = 20; })).toBe('corrupt');
    // A forecast packet is not a game: it loads only as a projection.
    const packet = engine.forecastPacket(s);
    expect(codeOf(() => engine.load(packet))).not.toBe('no error');
    expect(() => engine.loadForecast(packet)).not.toThrow();
    // And a game is not taken for a packet's worth of authority: loading it as a projection changes nothing of it.
    expect(engine.hash(s)).toBe(readSaveHeader(bytes).stateHash);
  });

  it('keeps a long history whole in the save and bounded in a forecast packet, with the same forecast from both', () => {
    const s = clone(grown);
    play(s, 30);
    expect(month(s)).toBe(57);
    // Every close since the desk was funded is in the save.
    expect(desk(s).history).toHaveLength(57 - 12);
    expect(desk(s).history.map((h) => h.month)).toEqual(Array.from({ length: 45 }, (_, i) => 12 + i));
    const reloaded = clone(s);
    expect(desk(reloaded).history).toEqual(desk(s).history);
    const packet = engine.forecastPacket(s), projection = engine.loadForecast(packet);
    // The packet carries the last three years of closes and no more.
    expect(desk(projection).history).toHaveLength(36);
    expect(desk(projection).history.at(-1)).toEqual(desk(s).history.at(-1));
    expect(packet.length).toBeLessThan(engine.save(s).length);
    expect(engine.forecast(projection, { months: 3 })).toEqual(engine.forecast(s, { months: 3 }));
    // The bounded packet is refused as a game.
    expect(codeOf(() => engine.load(packet))).not.toBe('no error');
    // Custody has been empty at every one of the 45 closes.
    for (let m = 12; m < 57; m++) expect(periodRecord(s.bank.ledger, m).closing[CUSTODY]).toBe(0);
    play(s, 2);
    play(reloaded, 2);
    expect(engine.hash(reloaded)).toBe(engine.hash(s));
  });
});
