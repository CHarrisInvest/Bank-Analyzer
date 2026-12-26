import { authority, bankConfig, beyondUsual, businessCommandSchema, handoverFacts, handoverFields, handoverHolds, handoverOf, termAt, withTerm, type BusinessCase, type BusinessCommand, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import type { BusinessAct, createEngine, DecisionPatch, DeskTerms, GameState } from '../src/index';
import { companyBench, lineOf, need } from '../bin/company-lines';
import { DESKS, withAddons } from '../bin/every-line';

/** What the player may do with each business, as the screens are told it (Stage 35, B3). */
type Engine = ReturnType<typeof createEngine>;
const copyOf = (engine: Engine, s: GameState) => engine.load(engine.save(s));
const GENERIC = 'It is not open to the business as it stands.';
const openTo = (engine: Engine, s: GameState, id: number): BusinessAct[] => need(engine.ordersOpen(s, id)).acts.filter((act) => act.why === null).map((act) => act.action);
const whyOf = (engine: Engine, s: GameState, id: number, action: BusinessAct) => need(engine.ordersOpen(s, id)).acts.find((act) => act.action === action)?.why;
/** The order as the page signs it. */
function orderOf(engine: Engine, s: GameState, id: number, action: BusinessAct): DecisionPatch {
  const at = { month: s.meta.monthIndex, id };
  const business: BusinessCommand = action === 'convert' ? { action, ...at, ...handoverOf(need(need(engine.ordersOpen(s, id)).handover)) } : action === 'offer' ? { action, ...at, share: 0.5, askingCents: 25_000_000 } : { action, ...at };
  return { business };
}
const termsOf = (engine: Engine, s: GameState, id: number): DeskTerms => need(engine.deskTerms(s).find((row) => row.id === id));

describe('the orders open to a business', () => {
  const b = companyBench(), { engine } = b;
  const s = b.opening();
  const [swaps = 0, unpaid = 0] = b.authorize(s, lineOf('swapOffice'), lineOf('settlement'));
  b.form(s, swaps);
  b.open(s, swaps);
  b.play(s, 2);
  const last = s.businesses.next;
  b.sign(s, b.launch(s, need(engine.launchProposal(s, 'abl', 'build')).terms));
  const at = (id: number, change: Partial<BusinessCase>) => {
    const copy = copyOf(engine, s);
    copy.businesses = { ...copy.businesses, cases: copy.businesses.cases.map((x) => (x.id === id ? { ...x, ...change } : x)) };
    return copy;
  };
  const now = s.meta.monthIndex;

  it.each<[string, number, Partial<BusinessCase>, BusinessAct[]]>([
    ['to be filed', last, {}, ['cancel']],
    ['under review', last, { status: 'review', filed: now - 1, signed: now - 1 }, ['cancel']],
    ['being set up', last, { status: 'building', earliest: now + 2 }, ['cancel']],
    ['its approval ending in the month it could open', last, { status: 'building', earliest: now, consent: now - bankConfig.governance.expires }, ['renew', 'cancel']],
    ['its approval still standing in that month', last, { status: 'building', earliest: now, consent: now - 1 }, ['cancel']],
    ['its approval run out', last, { status: 'expired' }, ['renew', 'cancel']],
    ['refused', last, { status: 'refused' }, []],
    ['withdrawn', last, { status: 'cancelled' }, []],
    ['a purchase nobody closes', last, { status: 'marketplace' }, ['cancel']],
    ['approved and not set up', unpaid, {}, ['runoff']],
    ['at work with no customer yet', swaps, {}, ['runoff', 'convert']],
    ['stopped, and what stopped it cleared', swaps, { status: 'suspended' }, ['restart', 'runoff']],
    ['winding down', swaps, { status: 'runoff' }, []],
    ['with an order signed already', swaps, { pending: 'runoff' }, []],
  ])('are, for one %s', (_, id, change, open) => {
    const copy = at(id, change), before = engine.hash(copy);
    expect(openTo(engine, copy, id)).toEqual(open);
    // Each of the rest says why in words of its own, and asking changes nothing.
    for (const { action, why } of need(engine.ordersOpen(copy, id)).acts) if (!open.includes(action)) expect(why, action).not.toBe(GENERIC);
    expect(engine.hash(copy)).toBe(before);
  });

  it('are none where the bank has no such business, and none once the bank is closed', () => {
    expect(engine.ordersOpen(s, 999)).toBeNull();
    const closed = { ...copyOf(engine, s), status: 'closed' as GameState['status'] };
    expect(new Set(need(engine.ordersOpen(closed, swaps)).acts.map((act) => act.why))).toEqual(new Set(['The bank is closed, or the board has removed you. Nothing more can be signed.']));
  });

  it('leave a stopped business stopped while what stopped it stands', () => {
    const copy = at(swaps, { status: 'suspended' });
    copy.compliance.strength.fill(0.1);
    expect(whyOf(engine, copy, swaps, 'restart')).toBe('The bank’s compliance programs are too weak for it.');
  });
});

const games = Object.entries({ ...DESKS, ...withAddons });
describe('a business of every kind at work', () => {
  it.each(games)('takes each order said to be open, and its terms run as they are told: %s', async (_, make) => {
    const { s, engine } = await need(make)();
    engine.advanceMonth(s);
    for (const b of s.businesses.cases) {
      for (const { action, why } of need(engine.ordersOpen(s, b.id)).acts) {
        expect(why, `${b.terms.line} ${action}`).not.toBe(GENERIC);
        if (why !== null) continue;
        const copy = copyOf(engine, s);
        expect(engine.submitDecisions(copy, orderOf(engine, copy, b.id, action)), `${b.terms.line} ${action}`).toMatchObject({ ok: true });
        engine.advanceMonth(copy);
      }
      const { set, takes, service, mode, follows } = termsOf(engine, s, b.id);
      // It has terms of its own, or says why it has none.
      if (takes.mode === null) expect(mode).not.toBeNull();
      if (follows) expect(takes.mode).toContain('It has no mode of its own');
      if (service) expect(set.growth).toBe(service.policy.growth);
    }
    // Every one of them told at once to charge less, take ten a month, keep a lean team and be run by a department head.
    const ids = s.businesses.cases.map((b) => b.id), asked = { mode: 'delegated', pricing: 'discount', growth: { to: 10 }, posture: 'lean' } as const;
    const before = engine.hash(s), plan = engine.changeTerms(s, ids, asked);
    expect(engine.hash(s)).toBe(before);
    expect(plan.lines.map((row) => row.id)).toEqual(ids);
    for (const row of plan.lines) expect([...row.changes, ...row.cannot].length, row.line).toBeGreaterThan(0);
    if (!plan.patch) return;
    const copy = copyOf(engine, s);
    expect(engine.submitDecisions(copy, plan.patch)).toMatchObject({ ok: true });
    const told = engine.deskTerms(copy);
    for (const { id, changes } of plan.lines) for (const { what, to } of changes) expect(what === 'mode' ? need(told.find((row) => row.id === id)).mode : need(told.find((row) => row.id === id)).set[what]).toBe(to.set);
    // What is said to be in force is what the month then runs on.
    engine.advanceMonth(copy);
    for (const row of told) {
      const close = copy.entityBooks?.services?.desks.find((desk) => desk.id === row.id)?.history.at(-1);
      if (close && copy.businesses.cases.some((b) => b.id === row.id && b.status === 'effective')) expect({ pricing: close.price, growth: close.growth }, row.line).toEqual({ pricing: row.inForce.pricing, growth: row.inForce.growth });
    }
  }, 60_000);
});

describe('one change made to several businesses', () => {
  it('goes to those that can take it, names the rest with the reason, and asks for one patch', () => {
    const b = companyBench(), { engine } = b, s = b.opening();
    const [ria = 0, closings = 0, swaps = 0, unpaid = 0] = b.authorize(s, lineOf('ria'), lineOf('settlement'), lineOf('swapOffice'), lineOf('cdcCompany'));
    for (const id of [ria, closings, swaps]) {
      b.form(s, id);
      b.open(s, id);
    }
    b.play(s, 3);
    const { patch, lines } = engine.changeTerms(s, [ria, closings, swaps, unpaid], { mode: 'policy', pricing: 'premium', growth: { times: 0.5 }, posture: 'generous' });
    const row = (id: number) => need(lines.find((one) => one.id === id));
    const half = Math.round(bankConfig.service.defaults.growth * 0.5);
    expect(row(ria)).toMatchObject({ cannot: [], pool: 'wealth' });
    expect(row(ria).changes.map(({ what, to }) => [what, to.set])).toEqual(expect.arrayContaining([['pricing', 'premium'], ['growth', half], ['posture', 'generous']]));
    expect(row(closings).changes.map((one) => one.what)).toContain('pricing');
    expect(row(closings).cannot.map((one) => one.what)).toEqual(['growth', 'posture']);
    expect(row(swaps).cannot.map((one) => one.what)).toEqual(['pricing', 'growth', 'posture']);
    expect(row(unpaid)).toMatchObject({ changes: [], cannot: ['mode', 'pricing', 'growth', 'posture'].map((what) => ({ what, why: 'It is not set up yet. Its terms can be changed once it is.' })) });
    expect(Object.keys(need(patch)).filter((key) => key !== 'swaps').sort()).toEqual(['service', 'titleCompany']);
    b.sign(s, need(patch));
    expect(termsOf(engine, s, ria).service?.policy).toMatchObject({ mode: 'policy', pricing: 'premium', growth: half, posture: 'generous' });
    expect(termsOf(engine, s, closings)).toMatchObject({ set: { pricing: 'premium' }, takes: { pricing: 'An order of its own is signed this month, and it takes one a month. Change its terms next month.' } });
    // Asked again, nothing is left to change.
    expect(engine.changeTerms(s, [ria], { pricing: 'premium' })).toEqual({ patch: null, lines: [{ id: ria, line: 'ria', pool: 'wealth', mode: 'policy', changes: [], kept: [], cannot: [] }] });
    // An exact number of people is the hand's alone: it goes when a rule takes over.
    const desk = need(s.entityBooks?.services?.desks.find((one) => one.id === ria));
    b.sign(s, { service: { month: s.meta.monthIndex, lines: [{ id: ria, policy: { ...desk.policy, mode: 'manual', producers: 3 } }] } });
    b.sign(s, need(engine.changeTerms(s, [ria], { mode: 'delegated' }).patch));
    expect(termsOf(engine, s, ria).service?.policy).toMatchObject({ mode: 'delegated', producers: null });
  }, 60_000);

  it('says that a department head has stopped a desk from growing, beside what the player set', async () => {
    const { s, engine } = await need(DESKS['treasury'])();
    engine.advanceMonth(s);
    const id = need(s.businesses.cases[0]).id;
    expect(engine.submitDecisions(s, need(engine.changeTerms(s, [id], { mode: 'delegated', growth: { to: 12 } }).patch)).ok).toBe(true);
    s.enforcement.held = 'growth' as unknown as typeof s.enforcement.held;
    expect(termsOf(engine, s, id)).toMatchObject({ set: { growth: 12 }, inForce: { growth: 0 } });
  });
});

describe('a price asked for a business', () => {
  it('may be asked once a month of one with customers, at work or winding down', async () => {
    const { s, engine } = await need(withAddons['trust'])();
    engine.advanceMonth(s);
    const id = need(s.businesses.cases[0]).id;
    expect(openTo(engine, s, id)).toEqual(['runoff', 'convert', 'offer']);
    expect(engine.submitDecisions(s, orderOf(engine, s, id, 'offer')).ok).toBe(true);
    expect(whyOf(engine, s, id, 'offer')).toBe('A price has been asked for it this month already.');
    expect(engine.submitDecisions(s, orderOf(engine, s, id, 'runoff')).ok).toBe(true);
    engine.advanceMonth(s);
    expect(openTo(engine, s, id)).toEqual(['offer']);
  });
});

describe('what each line earned', () => {
  it('is the management close’s own, month by month, from the month the line was there', async () => {
    const { s, engine } = await need(DESKS['treasury'])();
    for (let k = 0; k < 3; k++) engine.advanceMonth(s);
    const [row] = engine.lineResults(s);
    const month = engine.profitability(s, { dimension: 'line', span: 'month' }).health.find((one) => one.name === 'treasury');
    const { months, net } = need(row);
    expect(need(row).line).toBe('treasury');
    expect(months.at(-1)).toEqual({ month: s.meta.monthIndex - 1, net: need(month).net });
    expect(months.reduce((sum, one) => sum + one.net, 0)).toBe(net);
    expect(months.map((one) => one.month)).toEqual(months.map((_, k) => need(months[0]).month + k));
  });
});

describe('the terms a business is handed over on', () => {
  const b = companyBench(), strong = b.opening();
  // As `ordersOpen` proposes them: the line's own with an outside company, and those of referrals where it advises on wealth.
  const proposed = (p: (typeof authority.profiles)[number]) => b.engine.launchProposal(strong, ['privateBanking', 'ria', 'advisory', 'brokerDealer'].includes(p.id) ? 'networking' : p.id, 'partner')?.terms ?? null;
  const handed = authority.profiles.filter((p) => !p.addonOf && !['agentCards', 'ownCards', 'networking'].includes(p.id) && p.modes.some((mode) => mode === 'build')).flatMap((p) => { const terms = proposed(p); return terms ? [[p.id, terms] as const] : []; });
  const partnerOf = (terms: BusinessTerms) => terms.route as Extract<BusinessTerms['route'], { mode: 'partner' }>;

  it('are there for each line the bank may build and an outside company may run', () => {
    expect(handed.length).toBeGreaterThan(25);
    for (const id of ['treasury', 'merchantCompany', 'leasing', 'trust', 'brokerDealer', 'insurer', 'title']) expect(handed.map(([line]) => line)).toContain(id);
  });

  it.each(handed)('cost no less than usual and leave the bank no more, whatever the player changes: %s', (_, terms) => {
    expect([handoverHolds(terms), beyondUsual(terms, terms)]).toEqual([true, []]);
    const fields = handoverFields(terms, terms), usual = partnerOf(terms), month = strong.meta.monthIndex;
    const field = (path: string) => need(fields.find((one) => one.path === path));
    expect(field('route.setupCents')).toMatchObject({ hold: 'least', min: usual.setupCents });
    // A part of the business itself, with its cost and its risk, may be larger; a part of the income alone may not.
    const risky = ['insurer', 'muniDealer', 'muniDealerCompany', 'communityDesk', 'cdc', 'cdcCompany'].includes(terms.line);
    expect(field('route.bankShare').max).toBe(risky ? 0.99 : usual.bankShare);
    for (const { path, kind, min, max } of fields) {
      if (min === undefined || max === undefined) continue;
      for (const end of [min, max]) {
        const changed = withTerm(terms, path, kind === 'until' ? month + end : end), route = partnerOf(changed);
        expect([path, end, handoverHolds(changed), beyondUsual(changed, terms), route.setupCents >= usual.setupCents, risky || route.bankShare <= usual.bankShare]).toEqual([path, end, true, [], true, true]);
        // What is signed is what was drawn up.
        expect(businessCommandSchema.parse({ action: 'convert', id: 1, month, ...handoverOf(changed) })).toMatchObject({ setupCents: route.setupCents, bankShare: route.bankShare });
      }
    }
    expect(beyondUsual(withTerm(terms, 'route.setupCents', usual.setupCents - 1), terms)).toEqual(['route.setupCents']);
    if (!risky) expect(beyondUsual(withTerm(terms, 'route.bankShare', usual.bankShare + 0.01), terms)).toEqual(['route.bankShare']);
    // Nothing nobody can choose is a field, and every such part that goes over is told.
    const given = handoverFacts(terms).filter((fact) => fact.given).map((fact) => fact.path);
    for (const path of ['merchant.concentration', 'lease.vendor.share', 'lease.vendor.dispute', 'wealth.large', 'wealth.schedule']) {
      expect([path, fields.some((one) => one.path === path)]).toEqual([path, false]);
      expect([path, given.includes(path)]).toEqual([path, termAt(terms, path) !== undefined]);
    }
  });
});
