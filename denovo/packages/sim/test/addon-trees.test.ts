import { addOnsUi, authority, bankConfig, businessesUi, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import type { AddonStep, createEngine, DecisionPatch, GameState } from '../src/index';
import { electedTerms, merchantTerms, orderFor, STEPS, TREES } from '../src/businesses/addon-trees';
import { NO_REASON } from '../src/businesses/desk-terms';
import { companyBench, need } from '../bin/company-lines';
import { DESKS, withAddons } from '../bin/every-line';
import { stormAssets } from '../bin/insurer-market';

/** The trees of add-ons (Stage 35, C1): every step is one the game has, and leads to an order the engine takes, to its own line's agreement, or to the bank's record. */
type Engine = ReturnType<typeof createEngine>;
interface Open { readonly s: GameState; readonly engine: Engine }
const b = companyBench(bankConfig, true, stormAssets(0.02, 0.01));
/** A financial holding company of a national bank, in county markets, with money and good standing, and none of the businesses. */
const strong = b.opening();
const copy = ({ engine, s }: Open): GameState => engine.load(engine.save(s));
const stepOf = ({ engine, s }: Open, id: string): AddonStep => need(engine.addonTrees(s).steps.find((step) => step.id === id));
const play = ({ engine, s }: Open, months = 1) => { engine.advance(s, { target: { months }, stopOn: [] }); };
const game = async (name: string): Promise<Open> => need(DESKS[name])() as Promise<Open>;
const launch = (s: GameState, terms: BusinessTerms): DecisionPatch => ({ business: { action: 'launch', id: s.businesses.next, month: s.meta.monthIndex, terms } });

/** What a step the bank could take up is taken up by: the order it leads to. */
function leadsTo({ engine, s }: Open, step: AddonStep): DecisionPatch[] {
  const c = engine.catalog;
  if (step.kind === 'order' || step.kind === 'page' || (step.kind === 'either' && step.business !== null)) return [need(orderFor(c, s, step.id, step.business))];
  if (step.kind === 'signed' || (step.kind === 'either' && step.business === null)) return [launch(s, need(electedTerms(c, s, step.id, need(step.line))))];
  if (step.kind === 'raised' && !step.ways.length) return [launch(s, need(merchantTerms(c, s, need(step.line), step.id === 'merchantOwn' ? 'own' : 'iso', s.businesses.cases.find((x) => x.id === step.business))))];
  return step.ways.map((mode) => launch(s, need(engine.launchProposal(s, need(step.line), mode)).terms));
}
/** Every step said to be open is taken by the game, and the game is not changed by asking. The steps proved, by name. */
function proved(one: Open): string[] {
  const before = one.engine.hash(one.s), open = one.engine.addonTrees(one.s).steps.filter((step) => step.state === 'open' || step.state === 'atSigning');
  expect(one.engine.hash(one.s)).toBe(before);
  for (const step of open) {
    const orders = leadsTo(one, step);
    expect(orders.length, step.id).toBeGreaterThan(0);
    for (const patch of orders) expect(one.engine.submitDecisions({ ...one.s }, patch), step.id).toEqual({ ok: true, issues: [] });
  }
  return open.map((step) => step.id);
}
const KNOWN = new Set([...businessesUi.bars, ...businessesUi.refusals].map((entry) => entry.code));
/** Whatever is not open says why, in words the screens have or a sentence of its own. */
function explained(one: Open) {
  for (const { id, state, missing, on } of one.engine.addonTrees(one.s).steps) {
    expect(missing.length > 0, `${id} ${state}`).toBe(state === 'closed');
    for (const bar of missing) {
      expect(bar, id).not.toBe(NO_REASON);
      expect(KNOWN.has(bar) || /^Requires (active|step) \w+$/.test(bar) || /^[A-Z][^#→·_{}]+\.$/.test(bar), `${id}: ${bar}`).toBe(true);
    }
    expect(on.every(({ step }) => STEPS.some((other) => other.id === step))).toBe(true);
  }
}

describe('the trees of add-ons', () => {
  it('hold each step once, after the one it grows out of, with words for each and no line the catalog lacks', () => {
    const ids = STEPS.map((step) => step.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Object.keys(addOnsUi.steps).sort()).toEqual([...ids].sort());
    expect(addOnsUi.trees.map((tree) => tree.id)).toEqual([...TREES]);
    for (const [i, step] of STEPS.entries()) {
      for (const { step: other } of step.on) expect(ids.indexOf(other), step.id).toBeLessThan(i);
      expect(ids.indexOf(step.on[0]?.step ?? step.id), step.id).toBeGreaterThanOrEqual(STEPS.findIndex((x) => x.tree === step.tree));
      const profiles = step.lines.map((line) => need(authority.profiles.find((p) => p.id === line)));
      expect(profiles.length === 0, step.id).toBe(step.kind === 'held' || step.kind === 'page');
      // A line of business is told under its own name; anything else has a name here.
      expect(!addOnsUi.steps[step.id]?.name, step.id).toBe(step.lines.includes(step.id));
      // A page is named where no business has one.
      expect(!!addOnsUi.steps[step.id]?.to, step.id).toBe(step.kind === 'held' || step.kind === 'page');
      // What the authority makes a condition is one here.
      for (const { addonOf } of profiles) if (addonOf) expect(step.on, step.id).toContainEqual({ step: addonOf, asks: 'start' });
    }
    // Every add-on the game registers is a step of its own.
    const addons = authority.profiles.filter((p) => p.addonOf).map((p) => p.id);
    expect(addons).toHaveLength(14);
    for (const id of addons) expect(STEPS.find((step) => step.id === id)).toMatchObject({ kind: 'line', lines: [id] });
  });

  it('lead from every step to an order the game takes, to the agreement it is a part of, or to the bank’s record', async () => {
    const seen = new Set<string>(), prove = (one: Open) => { explained(one); for (const id of proved(one)) seen.add(id); return one; };
    prove({ engine: b.engine, s: strong });
    // With the government's approval its loans may be made for sale.
    const lender = { engine: b.engine, s: copy({ engine: b.engine, s: strong }) };
    lender.s.programs.approvals.status.fill(2);
    // At the month's prices (review 3.6).
    expect(stepOf(lender, 'ginnie')).toMatchObject({ state: 'atSigning', kind: 'signed', ways: ['build'], cost: { least: Math.round(1_500_000 * (1 + bankConfig.opex.annualGrowth) ** (lender.s.meta.monthIndex / 12)) }, months: { least: 4, from: 'signing' } });
    prove(lender);
    const { openTreasury, engine } = await import('../bin/treasury'), { openTrust, attach } = await import('../bin/trust');
    const payments = prove({ engine, s: openTreasury() });
    // Payables by card wait for business cards; the other eight services do not.
    expect(stepOf(payments, 'integratedPayables')).toMatchObject({ state: 'closed', missing: ['Requires active commercial cards'] });
    const { processor, route } = await import('../bin/issuing');
    // In the month the worked example signs it: whether the regulator agrees is drawn.
    play(payments, 5);
    expect(engine.submitDecisions(payments.s, launch(payments.s, { line: 'ownCards', route, issuing: processor })).ok).toBe(true);
    play(payments, 6);
    expect(payments.s.businesses.cases[1]?.status).toBe('effective');
    expect(engine.submitDecisions(payments.s, { entityOrders: [{ month: payments.s.meta.monthIndex, action: 'commit', id: 2, amount: route.setupCents }] }).ok).toBe(true);
    play(payments, 2);
    expect(stepOf(prove(payments), 'integratedPayables')).toMatchObject({ state: 'open', on: [{ step: 'businessCards', asks: 'start', met: true }, { step: 'treasury', asks: 'start', met: true }] });
    const trust = prove({ engine, s: openTrust() });
    expect(stepOf(trust, 'institutional')).toMatchObject({ state: 'closed', missing: ['Requires active custody'] });
    attach(trust.s, 'custody');
    expect(prove(trust).engine.addonTrees(trust.s).steps.find((step) => step.id === 'institutional')?.state).toBe('open');
    for (const name of ['mortgage', 'ownCards', 'merchant', 'sba', 'customerSwaps']) prove(await game(name));
    const program = await game('agentCards');
    play(program);
    prove(program);
    const { install } = await import('../bin/merchant');
    prove({ engine: (await game('merchant')).engine, s: install('referral') });
    const cards = await game('ownCards'), id = need(cards.s.businesses.cases[0]).id, desk = need(cards.s.entityBooks?.services?.desks[0]);
    expect(cards.engine.submitDecisions(cards.s, { service: { month: cards.s.meta.monthIndex, lines: [{ id, policy: desk.policy, issuing: { ...need(desk.issuing), reward: { kind: 'none' } } }] } }).ok).toBe(true);
    prove(cards);
    const homes = await game('mortgage'), office = need(homes.s.entityBooks?.servicing?.[0]);
    delete office.pending;
    office.policy = { ...office.policy, retain: false };
    prove(homes);
    const guaranteed = await game('sba');
    for (let k = 0; stepOf(guaranteed, 'sbaPreferred').state !== 'atWork'; k++) { if (k > 24) throw Error('never preferred'); play(guaranteed); }
    need(guaranteed.s.entityBooks?.sba?.[0]).policy.share = 0;
    prove(guaranteed);
    const direct = STEPS.filter((step) => ['line', 'raised', 'signed', 'order', 'either', 'page'].includes(step.kind)).map((step) => step.id);
    expect(direct.filter((step) => !seen.has(step))).toEqual([]);
    // What is left is what the bank does from its first day, and what it earns.
    expect(STEPS.filter((step) => !direct.includes(step.id)).map((step) => step.id)).toEqual(['homeLoansKept', 'businessDeposits', 'commercialLending', 'sbaPreferred']);
  }, 120_000);

  it.each(['mortgageDirect', 'mortgageBroker', 'mortgageCorrespondent', 'subservicing'])('show an order as on its way once it is signed, and at work once the month is played: %s', async (id) => {
    const one = await game('mortgage');
    // The example signs its own order for the month, and its people take a quarter to come.
    play(one, 3);
    const step = stepOf(one, id);
    expect(step).toMatchObject({ state: 'open', kind: 'order' });
    expect(one.engine.submitDecisions(one.s, need(orderFor(one.engine.catalog, one.s, id, step.business))).ok).toBe(true);
    expect(stepOf(one, id)).toMatchObject({ state: 'coming', ready: one.s.meta.monthIndex });
    // One order a month: the others wait.
    if (id === 'mortgageDirect') expect(stepOf(one, 'mortgageBroker')).toMatchObject({ state: 'closed', missing: ['An order of its own is signed this month, and it takes one a month. Change its terms next month.'] });
    play(one);
    expect(stepOf(one, id).state).toBe('atWork');
  });

  it('leave out what an agreement was signed without, and say what a partner’s desk cannot do', async () => {
    const homes = await game('mortgage');
    for (const id of ['mortgageAgencies', 'mortgageGovernment', 'ginnie']) expect(stepOf(homes, id)).toMatchObject({ state: 'leftOut', business: 1, line: 'mortgage', missing: [] });
    // The servicing company of the holding company may still be signed with it.
    expect(stepOf(homes, 'servicingGovernment').line).toBe('servicingOffice');
    const partner = { ...homes, s: { ...homes.s, businesses: { ...homes.s.businesses, cases: homes.s.businesses.cases.map((x) => ({ ...x, terms: { ...x.terms, route: { mode: 'partner', counterparty: 'lender', bankShare: 0.5, setupCents: 0 } } }) as typeof x) } } };
    play(homes);
    partner.s.mortgages = need(partner.s.mortgages).map((d) => ({ ...d, pending: undefined }) as unknown as typeof d);
    expect(stepOf(partner, 'mortgageCorrespondent')).toMatchObject({ state: 'closed', missing: ['An outside company runs the business. Only a desk of the bank’s own buys loans from other lenders.'] });
  });

  it('name the month a brokerage service starts in, and are right', async () => {
    const { openBroker } = await import('../bin/brokerage'), { engine } = await import('../bin/treasury');
    const one: Open = { engine, s: openBroker() };
    play(one, 3);
    // Its people are there and it has worked a month: what is named then is what happens, with nothing in the way.
    const before = engine.addonTrees(one.s).steps.filter((step) => step.id.startsWith('broker') && step.state === 'coming');
    expect(before.length).toBeGreaterThan(0);
    for (let k = 0; k < 8; k++) {
      const month = one.s.meta.monthIndex;
      play(one);
      for (const step of before) expect(stepOf(one, step.id).state, `${step.id} ${String(month)}`).toBe(month >= need(step.ready) ? 'atWork' : 'coming');
    }
    expect(stepOf(one, 'brokerCredit')).toMatchObject({ state: 'atWork', line: 'networking' });
    expect(stepOf(one, 'brokerSweep')).toMatchObject({ kind: 'signed', term: 'sweep', lines: ['brokerDealer', 'networking'] });
  });

  it('raise a merchant business a step at a time, on a new agreement for the same line', async () => {
    const { install, engine } = await import('../bin/merchant');
    const one: Open = { engine, s: install('referral') };
    const step = stepOf(one, 'merchantIso');
    expect(step).toMatchObject({ state: 'open', kind: 'raised', business: 1, line: 'merchant', months: { least: 5, from: 'signing' } });
    expect(stepOf(one, 'merchantOwn')).toMatchObject({ state: 'closed', missing: ['Requires step merchantIso'] });
    expect(one.engine.submitDecisions(one.s, need(leadsTo(one, step)[0])).ok).toBe(true);
    play(one);
    // The referral ends with the month its next step is signed in: it leaves nothing behind.
    expect(stepOf(one, 'merchantReferral').state).toBe('passed');
    expect(stepOf(one, 'merchantIso')).toMatchObject({ state: 'coming', business: 2 });
    const own = await game('merchant');
    expect(['merchantReferral', 'merchantIso', 'merchantOwn'].map((id) => stepOf(own, id).state)).toEqual(['passed', 'passed', 'atWork']);
  });

  it('count the bank’s record towards preferred lending as the desk does', async () => {
    const one = await game('sba');
    for (let k = 0; k < 24 && stepOf(one, 'sbaPreferred').state !== 'atWork'; k++) {
      play(one);
      const { record, state } = stepOf(one, 'sbaPreferred'), last = need(one.s.entityBooks?.sba?.[0]?.history.at(-1));
      if (state === 'earning') expect(record).toEqual({ files: last.track, asked: 6, months: Math.min(6, need(one.s.entityBooks?.sba?.[0]).history.length), trial: 6 });
      expect(stepOf(one, 'sbaSales').state === 'closed').toBe(!last.plp);
    }
    expect(stepOf(one, 'sbaPreferred')).toMatchObject({ state: 'atWork', record: null });
  });

  /** No step may be open while one it asks to be at work first is not, nor closed for want of one that is only usual. */
  const consistent = (one: Open) => {
    for (const { id, state, on } of one.engine.addonTrees(one.s).steps)
      if (['open', 'atSigning'].includes(state)) expect(on.filter((x) => x.asks === 'start' && !x.met), id).toEqual([]);
  };
  it.each(Object.keys({ ...DESKS, ...withAddons }))('never call a step open while one it needs first is missing: %s', async (name) => {
    consistent({ engine: b.engine, s: strong });
    const one = (await need({ ...DESKS, ...withAddons }[name])()) as Open;
    consistent(one);
    play(one);
    consistent(one);
  }, 30_000);

  it('ask for a step first only where the game refuses it otherwise', () => {
    const one: Open = { engine: b.engine, s: strong }, { catalog } = b.engine;
    const waits = one.engine.addonTrees(strong).steps.filter((step) => step.on.some((x) => x.asks === 'start' && !x.met));
    // Each add-on of a desk that is not there, by every way it has.
    for (const step of waits.filter((x) => x.kind === 'line')) for (const mode of need(authority.profiles.find((p) => p.id === step.id)).modes) expect(b.engine.submitDecisions({ ...strong }, launch(strong, need(b.engine.launchProposal(strong, step.id, mode)).terms)).ok, step.id).toBe(false);
    for (const id of ['mortgageGovernment', 'cardTakeover']) expect(b.engine.submitDecisions({ ...strong }, launch(strong, need(electedTerms(catalog, strong, id, need(stepOf(one, id).line)))))).toMatchObject({ ok: false });
    // An order has nothing to be given to.
    for (const step of waits.filter((x) => x.kind === 'order')) expect(orderFor(catalog, strong, step.id, step.business), step.id).toBeNull();
    expect(waits.map((step) => step.id).filter((id) => !['mortgageGovernment', 'cardTakeover'].includes(id) && !['line', 'order'].includes(stepOf(one, id).kind))).toEqual(['merchantIso', 'sbaPreferred']);
  });

  it('call a service idle for want of another exactly where it does nothing without it', async () => {
    const { launch: open, engine } = await import('../bin/treasury');
    const one: Open = { engine, s: open() }, used = (name: string) => need(need(one.s.entityBooks?.services?.desks[0]?.history.at(-1)?.treasury).uses.find((x) => x.name === name));
    const idle = (id: string) => stepOf(one, id).on.filter((x) => x.asks === 'work' && !x.met).map((x) => x.step);
    play(one);
    expect([used('internationalWire').blocked, idle('internationalWire'), used('remoteCapture').blocked, idle('remoteCapture')]).toEqual([false, [], false, []]);
    const wires = need(one.s.businesses.cases.find((x) => x.terms.line === 'domesticWire')).id;
    expect(engine.submitDecisions(one.s, { business: { action: 'runoff', month: one.s.meta.monthIndex, id: wires }, features: { remoteDeposit: false } }).ok).toBe(true);
    play(one);
    for (const [id, other] of [['internationalWire', 'domesticWire'], ['remoteCapture', 'remoteDeposit']] as const) {
      expect(used(id)).toMatchObject({ blocked: true, units: 0, charge: 0 });
      expect(stepOf(one, id)).toMatchObject({ state: 'atWork' });
      expect(idle(id)).toEqual([other]);
    }
    // The desk itself takes nobody without business checking.
    expect(engine.submitDecisions(one.s, { modes: { depositPricing: 'manual' }, depositOffered: { dda_business: false } })).toEqual({ ok: true, issues: [] });
    expect(idle('treasury')).toEqual(['businessDeposits']);
    play(one);
    expect(need(one.s.entityBooks?.services?.desks[0]?.history.at(-1)).room).toBe(0);
  });

  it.each([['mortgage', 'homeLoansKept', 'Product closed'], ['sba', 'commercialLending', 'Commercial lending']] as const)('call a desk idle for want of the bank’s own loans, which its month then says: %s', async (name, book, reason) => {
    const one = await game(name);
    play(one, 4);
    const last = () => (name === 'mortgage' ? one.s.mortgages?.[0] : one.s.entityBooks?.sba?.[0])?.history.at(-1)?.reason;
    expect(last()).not.toBe(reason);
    const none = Object.fromEntries(one.engine.catalog.loans.flatMap((p, i) => (one.s.settings.loanOffered[i] && (name === 'mortgage' ? p.id.startsWith('res_1st') : p.family === 'commercial' && p.id !== 'sba_7a' && p.id !== 'usda_bi') ? [[p.id, false]] : [])));
    expect(one.engine.submitDecisions(one.s, { loanOffered: none })).toEqual({ ok: true, issues: [] });
    expect(stepOf(one, name).on.find((x) => x.step === book)).toEqual({ step: book, asks: 'work', met: false });
    play(one);
    expect(last()).toBe(reason);
  });

  it('begin a merchant business with a referral, and raise that one', () => {
    expect(stepOf({ engine: b.engine, s: strong }, 'merchantIso')).toMatchObject({ state: 'after', business: null, line: 'merchant', cost: { least: 1_000_000 }, on: [{ step: 'merchantReferral', asks: 'start', met: false }] });
    expect(need(b.engine.launchProposal(strong, 'merchant', 'partner')).terms.merchant?.model).toBe('referral');
  });

  it('close with the bank’s own bars on its first day, and explain each', () => {
    const first: Open = { engine: b.engine, s: b.engine.newGame({ seed: 'TREES-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2e9, commonStock: 3e8, surplus: 27e8, preOpeningCosts: 15e7 } as Parameters<Engine['newGame']>[0]) };
    explained(first);
    expect(stepOf(first, 'trust')).toMatchObject({ state: 'closed', missing: ['Await capital close'] });
    expect(stepOf(first, 'commercialLending').state).toBe('atWork');
  });
});
