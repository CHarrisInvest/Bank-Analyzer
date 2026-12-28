import { COST_PARTS } from '../src/game/operations';
import { supervisedPrograms, partnerYear, programNeeds } from '../src/game/compliance';
import { ENFORCEMENT_ACTIONS } from '@denovo/config';
import { recheck } from '../src/businesses/lifecycle';
import { it, expect } from 'vitest';
import fc from 'fast-check';
import { equipmentConfig as q, equipmentSchema, businessCommandSchema, DECISION_AREAS } from '@denovo/config';
import { engine, lease, route, play, sign, openLease } from '../bin/equipment';
import { batchStages, type BatchStages } from '../bin/batch-a';
import { payment, vintage, collectLease, flows, sellEquipment } from '../src/businesses/lease-book';
import { leaseStudy, leaseCurves, installation } from '../src/businesses/lease-economics';
import { setup } from '../bin/servicing';
import type { GameState } from '../src';
function need<T>(x: T | undefined | null) {
  if (!x) throw Error('Missing evidence');
  return x;
}
const desk = (s: GameState) => need(s.entityBooks?.leases?.[0]);
const close = (s: GameState) => need(desk(s).history.at(-1));

it('keeps product, title, vendor and funding separate from ordinary lending and premises', () => {
  expect(equipmentSchema.safeParse({ ...q, unknown: true }).success).toBe(false);
  for (const t of [
    { ...lease, months: 35 },
    { ...lease, months: 85 },
    { ...lease, residual: 0.5 },
    { ...lease, rate: 1 },
  ]) {
    expect(
      businessCommandSchema.safeParse({
        action: 'launch',
        id: 1,
        month: 1,
        terms: { line: 'equipment', route, lease: t },
      }).success,
    ).toBe(false);
  }
  const s = engine.newGame(setup);
  play(s);
  expect(engine.submitDecisions(s, { loanOffered: { equipment_lease: true } }).ok).toBe(false);
  expect(
    engine.submitDecisions(s, {
      business: { month: 1, id: 1, action: 'launch', terms: { line: 'leasingCompany', lease, route } },
    }).ok,
  ).toBe(false);
  sign(s, { business: { month: 1, id: 1, action: 'launch', terms: { line: 'equipment', lease, route } } });
  play(s, 9);
  expect(s.businesses.cases[0]?.status).toBe('expired');
  expect(s.bank.loans.equipment).toBeUndefined();
  expect(
    engine.submitDecisions(s, { entityOrders: [{ id: 1, action: 'commit', month: 10, amount: 10000 }] }).ok,
  ).toBe(false);
});
it('hand reconciles rents, return, zero bid, disposal and immediate payoff', () => {
  // 36 payments of $30 leave a $120 option on a $1,200 machine.
  expect(payment(120000, 12000, 36, 0)).toBe(3000);
  const x = vintage(lease, 0, 1, 120000, 0, 0, 0, 1),
    h = flows();
  for (let i = 0; i < 36; i++) collectLease(q, x, h, 0, 0.4, 0, false);
  expect(h).toMatchObject({ principal: 108000, interest: 0, rents: 108000, returned: 12000, chargeOff: 0 });
  expect(x.investment).toBe(0);
  expect(sellEquipment(h.returned, 1, q)).toEqual({ gain: -600, proceeds: 11400 });
  expect(sellEquipment(h.returned, 0, q)).toEqual({ gain: -12000, proceeds: 0 });
  const y = vintage(lease, 0, 0, 120000, 0.06, 600, 0, 1),
    early = flows();
  collectLease(q, y, early, 0, 0.4, 1, false);
  expect(early).toMatchObject({ early: 119400, penalty: 1200, interest: 600, returned: 0, rents: 0 });
  expect(y.investment).toBe(0);
});
it('charges off two defaulted pools once with no maturity recovery on repossessed equipment', () => {
  const a = flows();
  for (const cost of [100000, 200000]) {
    const x = vintage(lease, 0, 0, cost, 0.06, 0, 0, 1);
    for (const hazard of [1, 0, 0, 0]) collectLease({ ...q, cure: 0 }, x, a, hazard, 0.4, 0, false);
    expect(x.investment).toBe(0);
  }
  expect(a).toMatchObject({
    interest: 0,
    rents: 0,
    chargeOff: 300000,
    repo: 180000,
    returned: 0,
    purchase: 0,
  });
});
it('conserves net investment and cash across amortization, exercise and one renewal', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 100000, max: 50000000 }),
      fc.integer({ min: 36, max: 84 }),
      fc.constantFrom('purchase' as const, 'return' as const, 'renew' as const),
      (cost, months, option) => {
        const fee = Math.round(cost / 200),
          x = vintage({ ...lease, months, option }, 1, 0, cost, 0.07, fee, 0, 1);
        const a = flows();
        for (let i = 0; i < months + (option === 'renew' ? 12 : 0); i++)
          collectLease(q, x, a, 0, 0.4, 0, false);
        expect(x.investment).toBe(0);
        expect(a.principal + a.returned + a.purchase + fee).toBe(cost);
        expect(a.rents).toBe(a.principal + a.interest);
        expect(a.renewed).toBe(option === 'renew' ? Math.round(cost / 10) : 0);
      },
    ),
  );
});
it('retains actual misses and every sign change in a separate discrete installation study', () => {
  const study = leaseStudy(engine.catalog);
  expect(study.paths.length).toBe(432);
  expect(study.misses).toBeGreaterThan(0);
  expect(study.sustained).toBeGreaterThan(0);
  const curves = leaseCurves(engine.catalog, installation(engine.catalog));
  for (const x of curves) for (const pair of x.crossings) expect(pair.before < 0).not.toBe(pair.after < 0);
});
it('applies dated controls, prior risk, hiring and set-all, and isolates the draft', () => {
  const s = openLease();
  play(s, 12);
  expect(close(s).stock).toBeGreaterThan(0);
  expect(close(s).mode).toBe('manual');
  sign(s, {
    loanPricingLevel: { equipment_lease: 4 },
    loanStandardsLevel: { equipment_lease: 2 },
    style: 'chair',
  });
  play(s);
  expect(close(s).mode).toBe('delegated');
  sign(s, { modes: Object.fromEntries(DECISION_AREAS.map((k) => [k, 'policy'])) });
  play(s);
  expect(close(s).mode).toBe('policy');
  const order = { month: s.meta.monthIndex, id: 1, policy: { review: false, modify: false, utilization: 0 } };
  const hash = engine.hash(s),
    draft = engine.previewLease(s, order, { months: 2 });
  expect(draft.result.ok).toBe(true);
  expect(engine.hash(s)).toBe(hash);
  sign(s, { lease: order });
  expect(engine.forecast(s, { months: 2 })).toEqual(draft.forecast);
  play(s);
  expect(close(s).opened).toBe(0);
  expect(close(s).rents).toBeGreaterThan(0);
});
it('does not duplicate subsidiary assets and preserves arrears, separate tax and unpaid costs', () => {
  const s = openLease({ line: 'leasing', route, lease });
  play(s, 25);
  const a = close(s),
    x = need(s.entityBooks?.children[0]);
  expect(a.stock).toBeGreaterThan(0);
  expect(a.unpaid).toBeGreaterThan(0);
  expect(s.bank.loans.equipment?.investment).toBe(0);
  expect(x.tax.allowanceForLoansAtLastStep).toBe(a.acl + a.face + a.returned - a.stock);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
it('protects long vintages, validates history, bounds packets and replays through withdrawal', () => {
  const s = openLease({
    line: 'equipment',
    lease: { ...lease, vendor: { ...lease.vendor, expires: 52 } },
    route,
  });
  play(s, 42);
  expect(close(s).reason).toBe('runoff');
  const hash = engine.hash(s),
    copy = engine.load(engine.save(s)),
    packet = engine.loadForecast(engine.forecastPacket(s));
  expect(desk(packet).history.length).toBeLessThan(desk(s).history.length);
  expect(engine.forecast(packet, { months: 3 })).toEqual(engine.forecast(s, { months: 3 }));
  expect(engine.hash(s)).toBe(hash);
  play(s, 3);
  play(copy, 3);
  expect(engine.hash(s)).toBe(engine.hash(copy));
  need(desk(copy).cohorts[0]).residual++;
  expect(() => engine.load(engine.save(copy))).toThrow();
  need(desk(s).history[4]).cash++;
  expect(() => engine.load(engine.save(s))).toThrow();
});
// One Batch A game of 270 months, checked in three consecutive parts. Each part plays on from
// where the last one stopped, and plays the earlier months itself when it is run alone.
const batch = batchStages();
const reached: Partial<BatchStages> = {};
function batchTo(stage: keyof BatchStages): BatchStages {
  while (!reached[stage]) {
    const next = batch.next();
    if (next.done) throw Error('Batch A stopped before ' + stage);
    Object.assign(reached, next.value);
  }
  return reached as BatchStages;
}
type BatchStage = BatchStages[keyof BatchStages];
function reconcileBatch(stage: BatchStage) {
  expect(stage.status).toBe('active');
  const { statement, facilities, spending, collateral } = stage;
  expect(facilities.people).toBeCloseTo(facilities.counted, 8);
  expect(facilities.occupied).toBeCloseTo(facilities.head, 8);
  for (const p of stage.pools) expect(p.accounted).toBeCloseTo(p.available, 5);
  for (const d of stage.duties) {
    expect(d.won).toBeCloseTo(d.credited, 7);
    if (d.payable !== null) expect(d.unpaid).toBeCloseTo(d.payable, 5);
  }
  expect(stage.duties.filter((x) => x.bank && x.shared)).toHaveLength(stage.month < 68 ? 1 : 0);
  expect(spending.booked).toBe(spending.marketing);
  const cashCosts = spending.operating.reduce(
    (v, n, i) => v + (COST_PARTS[i] === 'depreciation' || COST_PARTS[i] === 'amortization' ? 0 : n),
    0,
  );
  expect(spending.platforms).toBe(cashCosts);
  expect(stage.leaseFunding).toBe(stage.loanInvestment);
  expect(stage.leaseWeight).toBe(
    need(stage.equipment).stock +
      (stage.leaseDelinquent ?? 0) * (engine.catalog.config.capital.riskWeights.pastDue - 1),
  );
  expect(
    collateral.spare +
      collateral.required +
      collateral.pledged.repurchase +
      collateral.pledged.discountWindow +
      collateral.pledged.advances,
  ).toBe(collateral.availableForSale + collateral.heldToMaturity);
  for (const r of stage.allocations)
    expect(r).toMatchObject({
      pretax: statement.pretaxIncome,
      tax: statement.incomeTax,
      fees: statement.noninterestIncome,
      salaryAndExpenses: statement.noninterestExpense,
      yield: statement.interestIncome,
      funding: statement.interestExpense,
      losses: statement.provision,
      commissions: stage.compensation,
      cash: stage.change,
      net: statement.netIncome,
      ftp: 0,
      allocated: 0,
      overhead: 0,
      taxShare: 0,
    });
}
it('reconciles all Batch A lines under common capacity and interruption', () => {
  const x = batchTo('independent');
  expect(x.active.cases).toHaveLength(11);
  expect(x.active.cases.every(([, status]) => status === 'effective')).toBe(true);
  expect(x.active.shared.marketing).toBeGreaterThan(0);
  expect(x.active.shared.footprint.some((n) => n > 0)).toBe(true);
  expect(x.active.equipment?.campaign).toBeGreaterThan(0);
  expect(x.active.equipment?.media).toBeGreaterThan(0);
  expect(x.interruption.equipment?.provision).toBeGreaterThan(need(x.active.equipment).provision);
  for (const a of x.active.allocations) {
    const h = need(x.active.equipment);
    const owned = a.byLine.filter((f) => f.line === 'equipment');
    expect(owned).toHaveLength(1);
    expect(owned[0]).toMatchObject({
      balance: h.stock,
      payout: h.commission,
      fte: h.seats + h.support,
      noninterestExpense: h.cost + h.campaign,
      interestIncome: h.interest + h.penalty,
      provision: h.provision,
      cash: h.cash - h.campaign,
    });
    expect(a.other.every((f) => f.product !== 'equipment_lease' || !f.balance)).toBe(true);
    expect(
      a.other.concat(a.byLine).reduce((n, f) => n + f.noninterestExpense + f.allocated + f.overhead, 0),
    ).toBe(a.salaryAndExpenses);
    expect(a.net + a.tax).toBe(a.pretax);
  }
  expect(x.active.equipment?.queue).toBeGreaterThan(0);
  expect(x.active.sba?.held).toBeGreaterThan(0);
  expect(x.active.servicing?.stock).toBeGreaterThan(0);
  expect(x.interruption.equipment).toMatchObject({ opened: 0, reason: 'Service interruption' });
  expect(x.independent.equipment?.opened).toBe(0);
  expect(x.independent.servicing?.added).toBeGreaterThan(0);
  for (const stage of [x.active, x.interruption, x.independent]) reconcileBatch(stage);
  expect(x.active.facilities.specialists).toBe(5);
});
// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 25176231, 26224882.
it('reconciles Batch A through runoff, an unfunded obligation and its cure', () => {
  const x = batchTo('cured');
  for (const stage of [x.unfunded, x.cured]) reconcileBatch(stage);
  // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 25049499, 19210857, 25049499;
  // with repair 1 alone 25049243, 19210858, 25049243.
  // 2026-12-26, Stage 34, on the owner’s word: an agency with no cash now keeps an idle person where it left their severance unpaid, which is nearly all
  // of the first and the third; the rest, and the second, are the other banks’ fees by their own volume, and 11 cents of missed interest paid. Was
  // 25050839, 19210780, 25050839.
  // 27 December 2026 (STATUS item 104): the incident set before month 63 now stops mortgage banking, servicing and guaranteed lending for the month after it, as it
  // stops the other lines. Was 25719223, 19210827, 25719223.
  expect(x.unfunded.duties[0]).toMatchObject({ stock: 0, completed: null, unpaid: 25719330 });
  expect(x.unfunded.sba?.held).toBe(16245359);
  expect(x.cured.runoffEquity).toEqual([25719330]);
  expect(x.cured.duties[0]).toMatchObject({ completed: 152, unpaid: 0 });
});
it('reconciles Batch A to the last guaranteed loan and a full exit', () => {
  const x = batchTo('exit');
  reconcileBatch(x.exit);
  expect(x.exit.duties.every((d) => d.completed !== null && !d.unpaid && !d.stock && !d.queue)).toBe(true);
  expect(x.exit.equipment).toMatchObject({ stock: 0, acl: 0, unpaid: 0 });
  expect(x.exit.servicing?.stock).toBe(0);
  expect(x.exit.sba).toMatchObject({ held: 0, unpaid: 0, insured: 0, arrears: 0 });
  expect(x.exit.services?.every(([, stock]) => !stock)).toBe(true);
});

it('requires a funded parent and separate notice for a BHC leasing company', () => {
  const s = engine.newGame(setup);
  sign(s, { filings: { bhc: true } });
  play(s, 4);
  const quote = engine.common(s).prices.find((p) => p.action === 'placement')?.quote;
  sign(s, {
    common: {
      action: 'placement',
      authorized: true,
      issuer: 2,
      shares: 300000,
      price: need(quote).price,
      minimum: 1,
      settle: 6,
    },
  });
  play(s, 4);
  sign(s, {
    business: { id: 1, month: 8, action: 'launch', terms: { line: 'leasingCompany', lease, route } },
  });
  play(s, 11);
  if (s.businesses.cases[0]?.status === 'expired')
    sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'renew' } });
  play(s);
  sign(s, { entityOrders: [{ id: 1, month: 20, action: 'capitalize', amount: 20000000 }] });
  play(s);
  sign(s, { entityOrders: [{ id: 1, month: 21, action: 'commit', amount: 10000 }] });
  play(s, 11);

  expect(s.businesses.cases[0]?.reviews.some((x) => x.kind === 'notice' && x.granted)).toBe(true);
  expect(close(s).stock).toBeGreaterThan(0);
  expect(s.bank.loans.equipment?.investment).toBe(0);
  expect(s.entityBooks?.children[0]?.owner).toBe(2);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
it('keeps a portable team inside awards and requires fresh partner authority on conversion', () => {
  const s = openLease({
    line: 'equipment',
    lease,
    route: {
      mode: 'liftout',
      producers: 1,
      rampMonths: 1,
      signingCents: 5000,
      guaranteesCents: 5000,
      portableClients: 20,
      disputeRisk: 0.25,
      attrition: 0.2,
    },
  });
  play(s, 12);
  expect(desk(s).history.reduce((n, h) => n + h.portable, 0)).toBe(12);
  expect(desk(s).history.every((h) => h.opened <= h.approved)).toBe(true);
  const month = s.meta.monthIndex;
  sign(s, { business: { id: 1, month, action: 'offer', askingCents: 500000, share: 1 } });
  expect(engine.businesses(s).cases[0]?.equipment?.proceeds).toBe(0);
  sign(s, {
    business: {
      id: 1,
      month,
      action: 'convert',
      counterparty: 'dealer',
      vendor: lease.vendor,
      bankShare: 0.8,
      setupCents: 10000,
    },
  });
  play(s);
  expect(close(s).opened).toBe(0);
  expect(close(s).stock).toBeGreaterThan(0);
  expect(s.entityBooks?.leases).toHaveLength(1);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
it('keeps a rejected vendor and a Buy indication outside production', () => {
  for (const buy of [false, true]) {
    const s = engine.newGame(setup);
    play(s);
    sign(s, {
      business: {
        month: 1,
        id: 1,
        action: 'launch',
        terms: {
          line: 'equipment',
          lease: { ...lease, vendor: { ...lease.vendor, accepted: buy } },
          route: buy
            ? {
                mode: 'buy',
                seller: 'dealer',
                priceCents: 500000,
                incomingBookCents: 5000000,
                integrationCents: 5000,
                integrationRisk: 0.2,
              }
            : { mode: 'partner', counterparty: 'dealer', bankShare: 0.8, setupCents: 10000 },
        },
      },
    });
    play(s, 10);
    if (s.businesses.cases[0]?.status === 'expired') {
      sign(s, { business: { month: 11, id: 1, action: 'renew' } });
      play(s);
    }
    expect(s.businesses.cases[0]?.status).toBe(buy ? 'marketplace' : 'refused');
    expect(s.entityBooks?.leases).toBeUndefined();
  }
});
it('renews only performing residuals and leaves 90-day workout intact', () => {
  const x = vintage({ ...lease, option: 'renew' }, 0, 0, 120000, 0, 0, 0, 1);
  const f = flows();
  for (let i = 0; i < 35; i++) collectLease(q, x, f, 0, 0.4, 0, false);
  expect(x.investment).toBe(15000);
  x.late = [0, 3000, 0];
  Object.assign(need(x.arrears[1]), { basis: 3000, residual: 2400, rent: 600, units: x.units / 5 });
  const h = flows();
  collectLease(q, x, h, 0, 0.4, 0, false);
  expect(h).toMatchObject({ renewed: 9600, rents: 2400, purchase: 0, late: 3000, interest: 0 });
  expect(x.investment).toBe(12600);
  for (let i = 0; i < 12; i++) collectLease(q, x, h, 0, 0.4, 0, false);
  expect(h).toMatchObject({ rents: 12000, chargeOff: 3000, repo: 1800, returned: 0 });
  expect(x.investment).toBe(0);
});
it('holds signed dealer files during a bar, resumes only on restart and transfers servicing once', () => {
  const s = openLease({
    line: 'equipment',
    lease,
    route: { mode: 'partner', counterparty: 'dealer', bankShare: 0.8, setupCents: 10000 },
  });
  play(s, 6);
  const a = close(s);
  expect(a.vendor).toBeGreaterThan(0);
  expect(supervisedPrograms(s)).toBe(1);
  expect(programNeeds(engine.catalog, s).reduce((sum, t) => sum + t.partners, 0)).toBe(180000);
  expect(partnerYear(s)).toBe(desk(s).history.reduce((sum, h) => sum + h.vendor, 0));
  expect(a.commission).toBe(Math.round(a.vendor / 100) + Math.round(a.fees / 5));
  s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('formal');
  recheck(engine.catalog, null, s);
  s.enforcement.action = 0;
  play(s);
  expect(close(s)).toMatchObject({ opened: 0, reason: 'suspended' });
  expect(close(s).rents).toBeGreaterThan(0);
  sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'restart' } });
  play(s);
  expect(close(s).opened).toBeGreaterThan(0);
  sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } });
  play(s);
  const order = {
    id: 1,
    month: s.meta.monthIndex,
    successor: { name: 'Servicer', approved: true as const, acceptsArrears: false },
  };
  expect(close(s).late).toBeGreaterThan(0);
  expect(engine.submitDecisions(s, { lease: order }).ok).toBe(false);
  sign(s, { lease: { ...order, successor: { ...order.successor, acceptsArrears: true } } });
  play(s);
  expect(close(s)).toMatchObject({ successor: 'Servicer', seats: 0, support: 0, opened: 0 });
  expect(s.bank.loans.equipment?.investment).toBe(close(s).stock);
  expect(close(s).cost).toBeGreaterThan(q.exit);
  expect(supervisedPrograms(s)).toBe(0);
  expect(partnerYear(s)).toBeGreaterThan(0);
  const launch = () =>
    engine.submitDecisions(s, {
      business: {
        month: s.meta.monthIndex,
        action: 'launch',
        id: 2,
        terms: { line: 'equipment', lease, route },
      },
    });
  expect(launch().ok).toBe(false);
  play(s, 43);
  expect(desk(s).completed).toBeDefined();
  expect(launch().ok).toBe(true);
  expect(s.entityBooks?.leases).toHaveLength(1);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
