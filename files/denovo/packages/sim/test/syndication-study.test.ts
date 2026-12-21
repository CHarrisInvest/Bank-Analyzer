/**
 * Catalog 20, the break-even study (Phase 9 stage 26; 9.P1 common contract). The production
 * study is set beside the worksheet of `bin/syndications-study.ts`, which works every case
 * credit by credit from figures written out by hand, and beside sums done here on paper. The
 * bands and the study's figures were frozen in config before any of this was run.
 */
import { bankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { againstBands, study, type Quote, type Resources } from '../src/businesses/syndication-economics';
import { agree, BANDS, bankOf, FEES, PACES, SEATS, SIZES, sweep, TICKETS, worksheet } from '../bin/syndications-study';
import { engine } from './syndication-fixture';

const c = engine.catalog, q = c.config.syndications;
// An invented bank: $50,000,000.00 of cash and of capital to spare, no shared costs, and $10,000.00 to set the desk up.
const plain = { cash: 5_000_000_000, headroom: 5_000_000_000, shared: 0, setup: 1_000_000 };
const bank = (assets: number, rest: Partial<Resources> = {}) => bankOf(assets, { ...plain, ...rest });
const base = (ticket: number, rest: Partial<Quote> = {}): Quote => ({ ticket, fee: 0.005, credits: 12, staff: 1, hold: 0.5, stress: false, ...rest });

describe('the frozen figures', () => {
  it('are the config’s, and the worksheet’s by hand are the same', () => {
    expect(q.study).toEqual({ assets: SIZES, tickets: TICKETS, credits: PACES, staff: SEATS, life: 60, stress: 0.5, loss: 0.004, capital: 0.12, horizon: 120, ramp: 12 });
    expect(q.fees).toEqual(FEES);
    expect(q.bands).toEqual(BANDS);
    expect([q.staff, q.platform, q.administer, q.step, q.span, q.capacity]).toEqual([1_600_000, 900_000, 15_000, 400_000, 25, 4]);
    expect(q.panel).toMatchObject({ members: 12, ticket: 500_000_000, monthly: 20_000_000_000 });
    expect([q.skin, q.hold.standard, q.hold.least]).toEqual([0.1, 0.5, 0.1]);
    expect(bankConfig.material.lendingLimit.shareOfCapital).toBe(0.15);
    expect(bankConfig.sales.participations.servicingFee).toBe(0.0025);
    // $300,000 a year of people and platform against 50 bp is $60,000,000 placed: the hand figure the band was set about.
    expect((12 * (q.staff + q.platform)) / q.fees[1]).toBe(6_000_000_000);
  });
});

describe('one credit, by hand', () => {
  // A bank of $1 billion holds $120,000,000 of capital: a legal limit of $18,000,000 and a hold of $9,000,000.
  const z = study(c, bank(SIZES[0] as number), base(2_500_000_000));

  it('keeps the hold, places the rest and earns the fee on what is placed alone', () => {
    expect(z).toMatchObject({ legal: 1_800_000_000, house: 1_800_000_000, room: 6_000_000_000, retained: 900_000_000, placed: 1_600_000_000 });
    expect(z.terms).toEqual({ led: true, retained: 900_000_000, placed: 1_600_000_000 });
    // 50 bp of $16,000,000 is $80,000. On the whole $25,000,000 it would be $125,000.
    expect(z.fee).toBe(8_000_000);
  });

  it('earns the servicing fee on what the participants still hold, a little less for what stops paying', () => {
    // Equal steps over 60 months: the average held in month k is (121 − 2k)/120 of what was placed, 30 months' worth in all.
    // A quarter point a year on that is 0.625% of what was placed: $100,000. With 0.4% a year lost, month k pays (1 − k/3000) of it:
    // the sum of k(121 − 2k) over 60 months is 73,810, so 73,810/360,000 of a month's worth is lost.
    const whole = (1_600_000_000 * 0.0025 * 30) / 12, withLoss = (1_600_000_000 * 0.0025 * (30 - 73_810 / 360_000)) / 12;
    expect(whole).toBe(10_000_000);
    expect(Math.abs(z.skim - withLoss)).toBeLessThanOrEqual(30);
    expect(z.schedule).toHaveLength(60);
    // The first month: (16,000,000 + 15,733,333.33)/24 × 0.0025 × (1 − 0.004/12) = $3,304.45.
    expect(z.schedule[0]).toBe(330_445);
    expect(z.schedule[59]).toBeLessThan(z.schedule[58] as number);
    expect(z.unit).toBe(z.fee + z.skim);
    // Strained markets double the loss: less is serviced, never more.
    expect(study(c, bank(SIZES[0] as number), base(2_500_000_000, { stress: true })).skim).toBeLessThan(z.skim);
  });

  it('sweeps the year from no credit to what one seat can carry, every cost counted', () => {
    // One seat administers 25 credits; each lives five years: five new credits a year, against 48 it could lead.
    expect(z.bounds).toEqual({ leading: 48, span: 5, panel: 36, demand: 12 });
    expect(z).toMatchObject({ physical: 5, available: 5, binding: ['span'] });
    // A year at n credits: n × ($80,000 + servicing) − 12 × ($25,000 + $150 × 5n + $4,000 at 25 credits).
    const unit = z.unit;
    expect(z.curve.map((row) => row.annual)).toEqual([
      -30_000_000, unit - 30_900_000, 2 * unit - 31_800_000, 3 * unit - 32_700_000, 4 * unit - 33_600_000, 5 * unit - 39_300_000]);
    expect(z.curve.map((row) => row.outstanding)).toEqual([0, 5, 10, 15, 20, 25]);
    // It turns between one credit and two: $32,000,000 placed a year, inside the band of $30–120 million.
    expect(z.crossings.map((k) => [k.from.count, k.to.count, k.distance])).toEqual([[1, 2, -3]]);
    expect(z).toMatchObject({ first: 2, breakEven: 3_200_000_000, distance: -3 });
    expect(againstBands(c, z).annual).toBe('within');
  });

  it('adds the bank’s shared costs to the floor and moves the break-even with them', () => {
    // $26,000 a month of shared costs: the floor is $612,000 a year, and one credit nets about $170,000.
    const shared = study(c, bank(SIZES[0] as number, { shared: 2_600_000 }), base(2_500_000_000));
    expect(shared.curve.map((row) => row.annual)).toEqual(z.curve.map((row) => row.annual - 31_200_000));
    expect(shared.first).toBe(4);
    expect(shared.breakEven).toBe(6_400_000_000);
  });
});

describe('what cannot be led, and what never pays', () => {
  it('leads nothing the bank can hold itself, nothing the panel cannot take whole and nothing whose agent’s share is past the hold', () => {
    // $3 billion: a hold of $27,000,000. A $25,000,000 credit is simply a loan.
    expect(study(c, bank(SIZES[1] as number), base(2_500_000_000)).terms).toEqual({ led: false, reason: 'Within the hold' });
    // $1 billion and $75,000,000: $66,000,000 to place, and twelve participants take $5,000,000 each.
    expect(study(c, bank(SIZES[0] as number), base(7_500_000_000)).terms).toEqual({ led: false, reason: 'Panel' });
    // At a tenth of the legal limit the hold is $1,800,000, less than a tenth of $25,000,000.
    expect(study(c, bank(SIZES[0] as number), base(2_500_000_000, { hold: 0.1 })).terms).toEqual({ led: false, reason: 'Lending limit' });
    const none = study(c, bank(SIZES[1] as number), base(2_500_000_000));
    expect(none).toMatchObject({ unit: 0, available: 0, first: null, breakEven: null, distance: null, sustained: null, funded: null, crossings: [], led: 0 });
    // The desk still costs its floor: $300,000 a year, and ten years of it on the path.
    expect(none.curve.map((row) => row.annual)).toEqual([-30_000_000, -30_900_000, -31_800_000, -32_700_000, -33_600_000, -39_300_000]);
    expect(none.cumulative).toBe(-1_000_000 - 120 * 2_500_000);
    expect(againstBands(c, none)).toEqual({ annual: null, months: null });
  });

  it('has no attainable break-even where a credit places too little', () => {
    // $1 billion and $10,000,000: $1,000,000 placed, $5,000 of fee and about $6,200 of servicing a credit.
    const thin = study(c, bank(SIZES[0] as number), base(1_000_000_000));
    expect(thin).toMatchObject({ retained: 900_000_000, placed: 100_000_000, fee: 500_000, first: null, breakEven: null, distance: null, sustained: null, crossings: [] });
    expect(thin.unit).toBeLessThan(1_200_000);
    // Three seats carry more credits and cost more: still no pace it can reach pays.
    expect(study(c, bank(SIZES[0] as number), base(1_000_000_000, { staff: 3, credits: 24 }))).toMatchObject({ physical: 15, available: 15, first: null });
  });

  it('bounds the pace by seats, by the panel’s month and by what is on offer, and halves the offer in strained markets', () => {
    const big = (rest: Partial<Quote>) => study(c, bank(SIZES[1] as number), base(7_500_000_000, rest));
    // $48,000,000 of each credit to place: one a month fits the panel's $60,000,000.
    expect(big({}).bounds).toEqual({ leading: 48, span: 5, panel: 12, demand: 12 });
    expect(big({ staff: 3, credits: 24 })).toMatchObject({ bounds: { leading: 144, span: 15, panel: 12, demand: 24 }, available: 12, binding: ['panel'] });
    expect(big({ staff: 3, credits: 6 })).toMatchObject({ available: 6, binding: ['demand'] });
    expect(big({ staff: 3, credits: 6, stress: true })).toMatchObject({ bounds: { demand: 3, panel: 12 }, available: 3, room: 6_000_000_000 });
    // The pace on offer is short of break-even by the distance shown, and beyond it by a negative one.
    const short = study(c, bank(SIZES[0] as number, { shared: 2_600_000 }), base(2_500_000_000, { credits: 6, stress: true }));
    expect(short).toMatchObject({ available: 3, first: 4, distance: 1, sustained: null });
  });
});

describe('the path through the ramp', () => {
  it('reaches the pace on offer in equal steps over a year, in whole credits, and counts every month’s cost', () => {
    const z = study(c, bank(SIZES[0] as number), base(2_500_000_000));
    // Five a year after a year's ramp: 2.7 credits' worth in the first twelve months, then five every twelve.
    expect(z.led).toBe(Math.floor((5 * (78 + 12 * 108)) / 144));
    expect(z.led).toBe(47);
    const w = worksheet(bank(SIZES[0] as number), base(2_500_000_000));
    expect([z.trough, z.cumulative, z.losses, z.capitalNeed, z.sustained]).toEqual([w.low, w.value, w.losses, w.capital, w.sustained]);
    // The first credit comes in month 8 of the ramp: seven months of the floor and the setup come first.
    expect(z.trough).toBe(-1_000_000 - 7 * 2_500_000);
    expect(z.peak).toBe(18_500_000);
    expect(z.sustained).toBeGreaterThan(8);
    // The pieces kept need capital: twelve cents on the dollar of what they still owe, at most 25 of them at once.
    expect(z.capitalNeed).toBeLessThanOrEqual(Math.ceil(25 * 900_000_000 * 0.12));
    expect(z.capitalNeed).toBeGreaterThan(Math.ceil(12 * 900_000_000 * 0.12));
  });

  it('is funded only with the cash for its trough and the capital for the pieces kept', () => {
    const x = base(2_500_000_000);
    const rich = study(c, bank(SIZES[0] as number), x);
    expect(rich).toMatchObject({ cashGap: 0, capitalGap: 0 });
    expect(rich.funded).toBe(rich.sustained);
    const poor = study(c, bank(SIZES[0] as number, { cash: 10_000_000 }), x);
    expect(poor).toMatchObject({ cashGap: 8_500_000, funded: null, sustained: rich.sustained });
    const thin = study(c, bank(SIZES[0] as number, { headroom: 100_000_000 }), x);
    expect(thin.capitalGap).toBe(rich.capitalNeed - 100_000_000);
    expect(thin.funded).toBeNull();
    // A dearer setup is never repaid sooner.
    const dear = study(c, bank(SIZES[0] as number, { setup: 50_000_000 }), x);
    expect(dear.sustained).toBeGreaterThan(rich.sustained as number);
    expect(dear.cumulative).toBe(rich.cumulative - 49_000_000);
  });
});

describe('every case of the study', () => {
  it('agrees with the worksheet at both holds, with and without shared costs, and reports every crossing', () => {
    let cases = 0;
    for (const shared of [0, 2_600_000, 6_900_000]) for (const hold of [q.hold.standard, q.hold.least]) {
      const out = sweep(c, (assets) => bank(assets, { shared }), hold);
      cases += out.cases;
      expect(out.cases).toBe(486);
      expect(out.breakEven + out.none).toBe(486);
      // A break-even is a change of sign somewhere on the curve: each case with one has exactly one here, since no step undoes it.
      expect(out.crossings).toBe(out.breakEven);
      expect(out.reversals).toBe(0);
      expect(out.attainable).toBeLessThanOrEqual(out.breakEven);
      expect(out.funded).toBeLessThanOrEqual(out.sustained);
      for (const row of out.rows) {
        expect(row.terms.led ? row.retained + row.placed : 0).toBe(row.terms.led ? row.x.ticket : 0);
        expect(row.available).toBeLessThanOrEqual(row.physical);
        if (row.sustained !== null) expect(row.atOffer).toBeGreaterThan(0);
      }
    }
    expect(cases).toBe(2916);
  });

  it('at the house’s hold leads three of the nine banks and credits, and with the desk’s own costs alone breaks even inside the band', () => {
    const out = sweep(c, (assets) => bank(assets), q.hold.standard);
    expect(out.led).toBe(162);
    expect(out.notLed).toEqual([
      { assets: SIZES[0], ticket: TICKETS[2], reason: 'Panel' }, { assets: SIZES[1], ticket: TICKETS[0], reason: 'Within the hold' }, { assets: SIZES[1], ticket: TICKETS[1], reason: 'Within the hold' },
      { assets: SIZES[2], ticket: TICKETS[0], reason: 'Within the hold' }, { assets: SIZES[2], ticket: TICKETS[1], reason: 'Within the hold' }, { assets: SIZES[2], ticket: TICKETS[2], reason: 'Within the hold' }]);
    // Every case that breaks even on the desk's own costs does so between $30 and $120 million placed a year.
    expect(out.bands.annual).toEqual({ below: 0, within: out.breakEven, above: 0, none: out.none });
    // The base cases: $32,000,000 a year for the $1 billion bank's $25,000,000 credits, one $48,000,000 placement for the $3 billion bank's.
    const at = (assets: number, ticket: number) => agree(c, bank(assets), base(ticket));
    expect(at(SIZES[0] as number, TICKETS[1] as number).z).toMatchObject({ first: 2, breakEven: 3_200_000_000 });
    expect(at(SIZES[1] as number, TICKETS[2] as number).z).toMatchObject({ retained: 2_700_000_000, placed: 4_800_000_000, fee: 24_000_000, first: 1, breakEven: 4_800_000_000 });
    // They recover setup and ramp sooner than the band's two to six years: a miss against the frozen band, kept as measured.
    expect(at(SIZES[0] as number, TICKETS[1] as number).bands).toEqual({ annual: 'within', months: 'below' });
    expect(at(SIZES[1] as number, TICKETS[2] as number).bands).toEqual({ annual: 'within', months: 'below' });
  });
});
