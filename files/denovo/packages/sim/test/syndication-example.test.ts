/**
 * Catalog 20, the worked example of `pnpm sim:run --syndications-example` (Phase 9 stage 26),
 * section by section. What each section should show is worked out here by hand, in whole
 * numbers from the bank's capital as last reported and the frozen figures, and compared to the cent.
 */
import { describe, expect, it } from 'vitest';
import { boundary, defaulted, funnel, installation, lead, openDesk, purchases, rows, servicing, timing, unprompted, windDown, workout } from '../bin/syndications';

const floorOf = (a: number, b: number, d: number) => Number((BigInt(a) * BigInt(b)) / BigInt(d));
/** round(amount × bps / 10,000), half away from zero, in whole numbers. */
const bpsOf = (amount: number, bps: number) => Number((BigInt(amount) * BigInt(bps) + 5000n) / 10000n);
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
const led = lead(), staffed = openDesk();

describe('the worked desk', () => {
  it('opens six monthly turns after its review, three with a partner, is funded before it exists and hires on the usual lag', () => {
    const t = timing();
    // Filed in month 1, reviewed for two months, six turns to build: month 9. The consent then needs renewing, and the commitment is accepted the month after.
    expect(t.build).toMatchObject({ filed: 1, earliest: 9, lastBlocked: 10, firstAccepted: 11, funded: 11, producer: 15 });
    expect(Number(t.build.earliest) - Number(t.build.filed) - 2).toBe(6);
    expect(t.partner).toMatchObject({ filed: 1, earliest: 6, lastBlocked: 6, firstAccepted: 7, funded: 7, producer: 8 });
    expect(Number(t.partner.earliest) - Number(t.partner.filed) - 2).toBe(3);
    // No commitment is accepted before the business is effective, and none is needed twice.
    for (const route of [t.build, t.partner]) {
      expect(route.trace.filter((x) => x.commitment === 'accepted')).toHaveLength(1);
      expect(route.trace.filter((x) => x.commitment === 'refused').every((x) => x.month <= (route.lastBlocked as number))).toBe(true);
    }
    // $3 billion is advice: this bank is a hundredth of that size and is not barred.
    expect(t.advice).toBe(300_000_000_000);
    expect(t.assets).toBeLessThan(t.advice / 50);
    expect(t.lockedBySize).toBe(false);
  });

  it('leads a credit of four legal limits and seven cents: half a limit kept, the rest in three parts, one fee', () => {
    const { s, month, legal, asked } = led;
    const h = s.entityBooks?.syndications?.[0]?.history.find((x) => x.month === month);
    const retained = Math.floor(legal / 2), placed = asked - retained, fee = bpsOf(placed, 50);
    expect(asked).toBe(4 * legal + 7);
    expect(h?.led).toEqual([{ loan: h?.led[0]?.loan, asked, retained, placed }]);
    expect(h).toMatchObject({ legal, house: legal, fee, partner: 0, room: 6_000_000_000, capacity: 4, slots: 4, cost: 2_500_000 });
    // $13.8 million in parts of at most $5,000,000: three, equal but for the odd cents.
    const parts = h?.book.credits[0]?.parts.map((x) => x.original) ?? [];
    expect(parts).toHaveLength(Math.ceil(placed / 500_000_000));
    expect(sum(parts)).toBe(placed);
    expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
    // The fee is on what was placed: 50 bp of the whole credit would be more by 50 bp of the piece kept, to the cent or one.
    expect(Math.abs(bpsOf(asked, 50) - fee - bpsOf(retained, 50))).toBeLessThanOrEqual(1);
    expect(fee).toBeLessThan(bpsOf(asked, 50));
  });

  it('accepts a piece kept at the legal limit and leads nothing a cent above', () => {
    const b = boundary(staffed), legal = b.atTheLimit.legal;
    expect(b.atTheLimit).toMatchObject({ asked: 10 * legal, agent: 1, kept: legal, sold: 9 * legal, fee: bpsOf(9 * legal, 50), overLegal: false });
    expect(b.atTheLimit.led).toEqual([{ loan: b.atTheLimit.led[0]?.loan, asked: 10 * legal, retained: legal, placed: 9 * legal }]);
    // A cent more and the agent's tenth is a cent over the limit: not led, no fee, and still nothing above the limit kept.
    expect(b.oneCentAbove).toMatchObject({ asked: 10 * legal + 1, led: [], fee: 0, agent: null, kept: legal, sold: 9 * legal + 1, overLegal: false });
  });

  it('services the parts month by month and at payoff, with nothing held at any close', () => {
    const v = servicing(led);
    let before = v.placed;
    for (const m of v.months) {
      const after = floorOf(v.placed, m.pieceKept, v.retained);
      expect(m.outstanding).toBe(after);
      expect(m.principal).toBe(before - after);
      // A quarter point a year on the average of what was held at the open and the close.
      expect(m.servicingFee).toBe(Math.round(((before + after) / 24) * 0.0025));
      expect(m.remitted).toBe(m.principal + m.interest - m.servicingFee);
      expect(m.custody).toBe(0);
      const collected = m.principal + m.interest;
      expect(m.journal.filter((e) => e.phase === 'corporate')).toEqual([
        { source: 'syndications.collected', phase: 'corporate', lines: [['1120', collected], ['2377', -collected]] },
        { source: 'syndications.remitted', phase: 'corporate', lines: [['2377', m.remitted], ['1120', -m.remitted]] },
        { source: 'syndications.servicing', phase: 'corporate', lines: [['2377', m.servicingFee], ['7160', -m.servicingFee]] }]);
      // One producer, the platform and one credit to administer: $25,150.
      expect(m.cost).toBe(1_600_000 + 900_000 + 15_000);
      before = after;
    }
    expect(v.months).toHaveLength(6);
    // The borrower leaves: every cent still held comes back, once.
    expect(v.payoff).toMatchObject({ principal: before, outstanding: 0, stillLed: false, custody: 0 });
    expect(v.payoff.remitted).toBe(before + v.payoff.interest - v.payoff.servicingFee);
    expect(v.payoff.servicingFee).toBe(Math.round((before / 24) * 0.0025));
    expect(v.after).toEqual([{ month: v.payoff.month + 1, rowsOfThisCredit: 0, custody: 0 }, { month: v.payoff.month + 2, rowsOfThisCredit: 0, custody: 0 }]);
  });

  it('shares a default in the proportion the credit closed at, every cent placed accounted for once', () => {
    const v = defaulted(led);
    expect(v.accounted).toBe(v.placed);
    expect(v.totals.loss).toBeGreaterThan(0);
    expect(v.totals.proceeds).toBeGreaterThan(0);
    // What the bank wrote off its piece, times what was placed over what was kept.
    expect(v.participantsShareOfLoss).toBe(floorOf(v.bankLoss, v.placed, v.retained));
    expect(v.roundingCents).toBeLessThanOrEqual(v.events.charged ?? 0);
    expect(v).toMatchObject({ custodyMost: 0, custodyNow: 0, pieceLeft: false });
    // No servicing fee is kept on a credit that pays no interest.
    expect(v.totals.skim).toBeLessThanOrEqual(v.totals.interest);
  });

  it('shares a workout that splits a led loan on property in two: the loss pro rata, and each later collection through custody', () => {
    const v = workout(staffed), { retained, placed } = v.led;
    expect(v.product).toBe('cre_nonowner_office');
    expect(v.program).toMatchObject({ id: 'abNote', forgiven: 0.25, recovered: 0.3, families: ['cre'] });
    expect(v.recoveries).toEqual({ fromMonth: 6, toMonth: 24 });
    // The bank keeps half its legal limit of four limits asked for.
    expect(v.led).toMatchObject({ asked: 4 * v.led.legal, retained: Math.floor(v.led.legal / 2), placed: 4 * v.led.legal - Math.floor(v.led.legal / 2) });
    // A quarter of the piece written off, and three tenths of that still expected, each to its cent.
    const { piece, writtenOff, expectedBack, participants } = v.split;
    expect(writtenOff).toBe(Number((BigInt(piece) * 25n + 50n) / 100n));
    expect(Math.abs(expectedBack * 10 - writtenOff * 3)).toBeLessThanOrEqual(5);
    expect(v.split.journal).toMatchObject([{ source: 'loans.forgiven', lines: [[expect.any(String), -writtenOff], [expect.any(String), writtenOff]] }]);
    // The participants: what came off their parts, less their share of what is still to be collected, is all they are said to lose. No cash that month for either.
    expect(participants.cameOffTheirParts).toBe(floorOf(placed, piece, retained) - floorOf(placed, piece - writtenOff, retained));
    expect(participants.stillToCollect).toBe(floorOf(placed, expectedBack, retained));
    expect(participants.forgiven).toBe(participants.cameOffTheirParts - participants.stillToCollect);
    expect(participants.cash).toBe(0);
    expect(Math.abs(participants.forgiven - v.split.proRataOfTheBanksNetLoss)).toBeLessThanOrEqual(2);
    // Months 6 to 24: nineteen equal collections by the bank on its own share, the odd cents last; the participants get floor(placed × all due ÷ kept) less what they had.
    const each = Math.floor(expectedBack / 19);
    let due = 0;
    for (const x of v.collections) {
      const bank = x.age < 6 || x.age > 24 ? 0 : x.age === 24 ? expectedBack - 18 * each : each;
      expect(x.bank).toBe(bank);
      expect(x.participants).toBe(floorOf(placed, due + bank, retained) - floorOf(placed, due, retained));
      due += bank;
      expect(x.stillToCollect).toBe(participants.stillToCollect - floorOf(placed, due, retained));
      expect(x.custody).toBe(0);
    }
    expect(v.collections.map((x) => x.age)).toEqual(Array.from({ length: 25 }, (_, k) => k + 1));
    expect(v.totals).toEqual({ bank: expectedBack, participants: participants.stillToCollect });
    // Every cent placed is accounted for once, nothing is held overnight, and the note is closed.
    expect(v.accounted).toBe(placed);
    expect(v.custodyMost).toBe(0);
    expect(v.noteLeft).toEqual([]);
  });

  it('buys only what the player signed, as signed in every mode, after the look paid for; the rule proposes inside its bounds and says what lies outside', () => {
    const v = purchases(staffed);
    // 12 bad parts in 100, each e^1.5 times as likely to default; a lead dealt with five times offers 3 in 100.
    const uplift = (bad: number) => Math.log(1 + bad * (Math.exp(1.5) - 1));
    expect(v.adverse).toMatchObject({ badShare: 0.12, relationship: 0.75, stranger: 0 });
    expect(v.adverse.uplift.stranger).toBeCloseTo(uplift(0.12), 9);
    expect(v.adverse.uplift.known).toBeCloseTo(uplift(0.03), 9);
    // A standard look finds half the bad ones, a thorough look 85 in 100: 6 of 94 and 1.8 of 89.8 are left.
    expect(v.adverse.byLook.map((x) => [x.id, x.cost])).toEqual([['none', 0], ['standard', 600_000], ['thorough', 1_800_000]]);
    expect(v.adverse.byLook[1]?.uplift).toBeCloseTo(uplift(6 / 94), 9);
    expect(v.adverse.byLook[2]?.uplift).toBeCloseTo(uplift(1.8 / 89.8), 9);
    expect(v.signed).toMatchObject({ bought: 30_000_000, diligence: 600_000, declined: 0, judged: [{ offer: 700, amount: 30_000_000, outside: '' }] });
    expect(v.signed.looks).toEqual([{ source: 'loans.diligence', phase: 'originations', lines: [['8330', 600_000], ['1120', -600_000]] }]);
    const inForce = { manual: { amount: 1, grade: 4, diligence: 0, concentration: 2 }, policy: { amount: 0.5, grade: 3, diligence: 1, concentration: 0.5 }, delegated: { amount: 0.25, grade: 2, diligence: 1, concentration: 0.25 } };
    expect(v.modes.map((m) => m.mode)).toEqual(['manual', 'policy', 'delegated']);
    for (const m of v.modes) {
      const rule = inForce[m.mode];
      expect(m.inForce).toEqual(rule);
      expect(m.own).toEqual({ amount: 1, grade: 4, diligence: 'none', concentration: 2 });
      // Every proposal is inside the rule in force; all together they are inside its share of capital.
      for (const x of m.proposed) {
        expect(x.amount).toBeLessThanOrEqual(Math.min(x.offered, Math.floor(m.legal * rule.amount)));
        expect(x.reason).toBe(x.tier > rule.grade ? 'Grade' : '');
        expect(x.diligence).toBe(rule.diligence);
      }
      expect(sum(m.proposed.map((x) => x.amount))).toBeLessThanOrEqual(Math.floor(m.capital * rule.concentration));
      // Unsigned, nothing is bought in any mode.
      expect(m.unsigned).toMatchObject({ signed: 0, bought: 0, diligence: 0 });
      // Signed outside the rule in force, the order is the player's own: bought as signed after the one look it named ($18,000.00), in every mode.
      const second = Math.floor(m.legal * rule.amount) + (m.mode === 'manual' ? 0 : 1);
      expect(m.outsideTheRule).toMatchObject({ signed: [{ offer: 903, amount: 50_000_000, outside: m.mode === 'manual' ? '' : 'Grade' }, { offer: 904, amount: second, outside: m.mode === 'manual' ? '' : 'Amount' }],
        bought: 50_000_000 + second, diligence: 1_800_000 });
      expect(m.outsideTheRule.looks).toEqual([{ source: 'loans.diligence', phase: 'originations', lines: [['8330', 1_800_000], ['1120', -1_800_000]] }]);
      expect(m.outsideTheRule.told).toHaveLength(m.mode === 'manual' ? 0 : 2);
      for (const text of m.outsideTheRule.told) expect(text).toMatch(/It is the player’s own and is carried out as signed/);
    }
    expect(v.authority).toMatch(/The rule advises\. It orders nothing/);
    expect(v.authority).toMatch(/It refuses nothing/);
  });

  it('winds down: no intake, the credit serviced to nothing, notice and termination once, then discharge', () => {
    const v = windDown(led);
    expect(v.status).toBe('runoff');
    expect(v.months.every((m) => m.reason === 'runoff' && m.led === 0 && m.custody === 0)).toBe(true);
    const paid = v.months.findIndex((m) => m.credits === 0);
    expect(paid).toBe(3);
    expect(v.months.slice(0, paid).every((m) => m.cost === 2_515_000 && m.credits === 1)).toBe(true);
    expect(v.months[paid]).toMatchObject({ stock: 0, cost: 2_515_000, seats: 1 });
    // Two months' pay as notice and one month of the platform: $41,000, once. Then nothing, and the desk is discharged.
    expect(v.months[paid + 1]).toMatchObject({ payroll: 3_200_000, cost: 4_100_000, collected: 0 });
    expect(v.months[paid + 2]).toMatchObject({ seats: 0, payroll: 0, cost: 0 });
    expect(v.completed).toBe(v.exit + paid + 2);
    expect(v.months).toHaveLength(paid + 3);
    expect(v).toMatchObject({ afterDischarge: 0, custodyNow: 0 });
  });

  it('shows the line its fees and costs in every closed span and both allocations, with the credit left to its loan product', () => {
    const v = rows(led);
    expect(v.map((x) => x.span + ':' + x.method)).toEqual(['month:revenue', 'month:rwa', 'quarter:revenue', 'quarter:rwa', 'ytd:revenue', 'ytd:rwa', 'trailing:revenue', 'trailing:rwa']);
    for (const x of v) {
      expect(x.line.fees).toBe(x.desk.fees);
      expect(x.line.direct).toBe(x.desk.costs);
      expect(x.line).toMatchObject({ interestIncome: 0, interestExpense: 0, provision: 0, rwa: 0, ftp: 0 });
      expect(x.line.pretax).toBe(x.line.fees - x.line.direct - x.line.allocated - x.line.overhead);
      expect(x.totals.ftp).toBe(0);
    }
    // The quarter the credit closed in: the fee and two months' servicing, against three months of the desk.
    const quarter = v.find((x) => x.span === 'quarter' && x.method === 'revenue');
    expect(quarter?.months).toEqual([15, 16, 17]);
    expect(quarter?.desk.costs).toBe(2_500_000 + 2 * 2_515_000);
  });
});

describe('funded installations beside the study', () => {
  it('leads a year of $25,000,000 credits at the $1 billion bank on the study’s own terms and costs', () => {
    const v = installation(100_000_000_000);
    // $10,000 of platform commitment and three months of the platform before the producer joined.
    expect(v).toMatchObject({ equity: 12_000_000_000, ticket: 2_500_000_000, asked: 12, led: 12, setup: 3_700_000, exactTermsAndCosts: true });
    // Two years of the desk: $25,000 a month, $150 a credit on the books at each open, no step under 25 credits.
    expect(v.actual.costs).toBe(24 * 2_500_000 + 15_000 * (66 + 12 * 12));
    expect(v.actual.fees).toBe(sum(v.months.map((m) => bpsOf(m.placed, 50))));
    for (const m of v.months.slice(0, 12)) expect(m.placed).toBe(2_500_000_000 - Math.floor(m.legal / 2));
    // The study, on this bank's own capital, leads the same first credit to the cent.
    const first = v.months[0];
    expect(v.conditional?.[0]?.terms).toEqual({ led: true, retained: 2_500_000_000 - (first?.placed ?? 0), placed: first?.placed });
    expect(v.resources[0]?.capital).toBe(v.capital);
    expect(Math.floor(v.capital * 0.15)).toBe(first?.legal);
    // Fees differ from the study's only as the limit moved with capital month by month: under 2%.
    const expected = v.conditional?.[0]?.expected;
    expect(Math.abs(v.actual.fees / (expected?.fees ?? 0) - 1)).toBeLessThan(0.02);
    // The loans repaid faster than sixty equal steps, so two years of servicing fees came in under the study's, within a fifth.
    expect(v.actual.servicingFees).toBeLessThan(expected?.servicingFees ?? 0);
    expect(v.actual.servicingFees).toBeGreaterThan(0.8 * (expected?.servicingFees ?? 0));
    // On its own costs the desk is ahead from the first fee; the pace the study allows one seat is five a year.
    expect(v.paybackMonths.direct).toBe(1);
    expect(v.conditional?.map((x) => [x.method, x.available, x.binding])).toEqual([['revenue', 5, ['span']], ['rwa', 5, ['span']]]);
    expect(v.months.at(-1)?.credits).toBe(12);
  });

  it('leads nothing at the $10 billion bank, whose hold is above every credit of the study, and still pays the floor', () => {
    const v = installation(1_000_000_000_000);
    expect(v).toMatchObject({ ticket: null, asked: 0, led: 0, conditional: null, piecesKept: 0, exactTermsAndCosts: true });
    expect(v.actual).toEqual({ fees: 0, servicingFees: 0, costs: 24 * 2_500_000 });
    expect(v.paybackMonths.direct).toBeNull();
    expect(Math.floor(v.legal / 2)).toBeGreaterThan(7_500_000_000);
  });

  it('is offered nothing by the invented bank’s own lending, and little of any product at the advised size and the house’s hold', () => {
    expect(unprompted(300_000_000_000)).toEqual({ months: 24, led: 0, placed: 0, fees: 0 });
    // $3 billion at half the legal limit: a hold of $27,000,000. Hotels, at a median of $3,500,000, pass it one time in two hundred.
    const half = funnel(36_000_000_000, 0.5), tenth = funnel(36_000_000_000, 0.1);
    expect(half).toMatchObject({ limit: 2_700_000_000, most: 8_700_000_000 });
    const share = (v: typeof half, id: string) => v.products.find((x) => x.id === id)?.share ?? NaN;
    expect(share(half, 'cre_nonowner_hotel')).toBeCloseTo(0.0053, 3);
    expect(Math.max(...half.products.map((x) => x.share))).toBeLessThan(0.006);
    // At a tenth of the limit the hold is $5,400,000 and the agent's tenth caps a credit at $54,000,000.
    expect(tenth).toMatchObject({ limit: 540_000_000, most: 5_400_000_000 });
    expect(share(tenth, 'cre_nonowner_hotel')).toBeCloseTo(0.2936, 3);
    // $1 billion at the house's hold of $9,000,000: about one hotel credit in eight.
    expect(share(funnel(12_000_000_000, 0.5), 'cre_nonowner_hotel')).toBeCloseTo(0.1188, 3);
  });
});
