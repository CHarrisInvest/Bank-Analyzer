import { addOnsUi, addOnsUiFrom, authority, bankConfig, businessesUi } from '@denovo/config';
import type { AddonStep, Engine, GameState } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { companyBench, need } from '../../../packages/sim/bin/company-lines';
import { DESKS, withAddons } from '../../../packages/sim/bin/every-line';
import { stormAssets } from '../../../packages/sim/bin/insurer-market';
import { idleText, kindText, leadsOf, NO_STEP_FILTERS, shownTrees, standsShort, standText, stateName, stateText, stopsOfStep, timeText } from '../src/screens/businesses/add-on-words';
import { StepDetail } from '../src/screens/businesses/AddOns';
import { stepName } from '../src/screens/businesses/words';
import { SECTIONS } from '../src/sections';

/** The trees of add-ons as the screen puts them in words (Stage 35, C1). */
const b = companyBench(bankConfig, true, stormAssets(0.02, 0.01));
const strong = b.opening();
const now = { year: 2029, monthOfYear: 5, period: strong.meta.monthIndex };
const pages = SECTIONS.flatMap((section) => section.tabs.map((tab) => tab.to));
const stepsOf = (engine: Pick<Engine, 'addonTrees'>, s: GameState) => engine.addonTrees(s).steps;
const stepIn = (steps: readonly AddonStep[], id: string) => need(steps.find((step) => step.id === id));
function read(step: AddonStep) {
  const markup = renderToStaticMarkup(<StepDetail step={step} now={now} onBack={() => undefined} />);
  return { links: [...markup.matchAll(/href="#([^"]+)"/g)].map((match) => match[1] ?? ''), text: markup.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ') };
}
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*|\block\b|explicit/);
/** Every step in full: plain, with its name, what stops it, and a place it leads to that is there. */
function whole(steps: readonly AddonStep[], cases: GameState['businesses']['cases']) {
  for (const step of steps) {
    const { text, links } = read(step);
    plain(text);
    expect(text).toContain(stepName(step.id));
    for (const stop of stopsOfStep(step.missing)) {
      expect(stop.says).not.toBe(businessesUi.unknownBar);
      expect(text).toContain(stop.says);
    }
    // A row never says that something is missing beside a step it calls open; what such a step would do nothing without, it names.
    const open = step.state === 'open' || step.state === 'atSigning', idle = step.on.filter((on) => on.asks === 'work' && !on.met);
    if (open) expect(standsShort(step), step.id).not.toContain('(missing)');
    if (open || step.state === 'atWork') {
      expect(idleText(step) !== null, step.id).toBe(idle.length > 0);
      for (const on of idle) {
        expect(standsShort(step)).toContain(`${stepName(on.step)} (idle until it is there)`);
        expect(text).toContain(`nothing until this is there too: ${idle.map((x) => stepName(x.step)).join(', ')}.`);
      }
    }
    const leads = leadsOf(step);
    expect(leads.length, step.id).toBeGreaterThan(0);
    for (const { href } of leads) expect(links).toContain(href.slice(1));
    for (const link of links) {
      const [path = '', query = ''] = link.split('?');
      const place = /^\/play\/businesses\/(start|line)\/(\w+)$/.exec(path);
      if (place?.[1] === 'start') expect(authority.profiles.some((p) => p.id === place[2])).toBe(true);
      else if (place) expect(cases.some((one) => String(one.id) === place[2])).toBe(true);
      else expect(pages, link).toContain(path);
      if (query.startsWith('step=')) expect(steps.some((one) => one.id === query.slice(5)), link).toBe(true);
    }
  }
}

describe('a step of the trees in full', () => {
  const steps = stepsOf(b.engine, strong);
  it('reads in plain words and leads somewhere, for a strong bank with no business yet', () => {
    whole(steps, strong.businesses.cases);
    // A line starts by its launch, a way of it for each that is open.
    expect(leadsOf(stepIn(steps, 'treasury')).map((lead) => lead.href)).toEqual(['partner', 'build', 'liftout'].map((way) => `#/play/businesses/start/treasury?way=${way}`));
    expect(leadsOf(stepIn(steps, 'merchantReferral')).map((lead) => lead.href)).toEqual(['#/play/businesses/start/merchant?way=partner']);
    // A part of an agreement leads into the launch only where its form asks for it, and always says whose agreement it is.
    expect(leadsOf(stepIn(steps, 'mortgageAgencies')).map((lead) => lead.href)).toEqual(['#/play/businesses/start/mortgage?way=build']);
    expect(leadsOf(stepIn(steps, 'brokerSweep')).map((lead) => lead.href)).toEqual(['#/play/businesses/start/brokerDealer?way=build']);
    for (const step of steps.filter((one) => one.kind === 'signed')) expect(kindText(step)).toBe(`It is part of the agreement of another business: ${stepName(need(step.line))}. It is settled as that is signed, and cannot be added to an agreement already signed.`);
    // An approval is asked for on its own page.
    expect(leadsOf(stepIn(steps, 'sbaLender'))).toEqual([{ says: 'Go to Programs under Lending', href: '#/play/lending/programs' }]);
    expect(standText(need(stepIn(steps, 'syndications').on[0]))).toBe('Not there. It is the usual way, and no condition');
    expect(timeText(stepIn(steps, 'brokerSweep'))).toBe('3 months after the business opens');
  });

  it.each(Object.entries({ ...DESKS, ...withAddons }))('reads as plainly beside a business of every kind at work: %s', async (_, make) => {
    const { s, engine } = (await need(make)()) as { s: GameState; engine: Engine };
    engine.advanceMonth(s);
    whole(stepsOf(engine, s), s.businesses.cases);
  }, 30_000);

  it('says of cards in a partner’s name and their reward that both are settled as the cards are signed, and leads a sales agent to its referral', () => {
    expect(['cardRewards', 'coBrand'].map((id) => stateName(stepIn(steps, id)))).toEqual(['At signing', 'At signing']);
    expect(standsShort(stepIn(steps, 'coBrand'))).toBe('Rewards (in the same agreement)');
    expect(kindText(stepIn(steps, 'cardRewards'))).toBe('It is chosen as another business is signed, and may be changed in any month after: Own card issuing.');
    const agent = stepIn(steps, 'merchantIso');
    expect(stateName(agent)).toBe('After the step before it');
    expect(stateText(agent, now)).toBe('It begins with the step before it: Referrals to a processor. Once that is at work, its agreement may be raised to this one.');
    expect(leadsOf(agent)).toEqual([{ says: 'Start with Referrals to a processor', href: '#/play/businesses/add-ons?step=merchantReferral' }]);
    expect(shownTrees(steps, { tree: 'merchant', openOnly: true }).flatMap((tree) => tree.steps.map((step) => step.id))).toEqual(['merchantReferral', 'merchantOwn']);
  });

  it('names the step or the line that is missing, and leads to it', () => {
    const closed = stopsOfStep(stepIn(steps, 'institutional').missing);
    expect(closed).toEqual([{ says: 'It needs the custody service at work first.', mend: 'Start that line first, and wait until it is at work.', to: '#/play/businesses/catalog?line=custody' }]);
    expect(stopsOfStep(['Requires step sbaPreferred'])[0]).toMatchObject({ says: 'It stands on another step: Preferred lender status.', to: '#/play/businesses/add-ons?step=sbaPreferred' });
    expect(stateText(stepIn(steps, 'institutional'), now)).toBe('The bank cannot take it up now. This must be mended first.');
  });

  it('says of a line closed for good, and of all that stands on it, that it is, and asks for nothing first (finding R3)', () => {
    const over = structuredClone(strong), terms = need(b.engine.launchProposal(strong, 'treasury', 'build')).terms;
    over.businesses = { ...over.businesses, next: 2, cases: [{ id: 1, terms, jurisdiction: over.setup.homeState, vote: false, signed: 0, consent: 0, filed: 0, earliest: 1, effective: 1, reviews: [], extended: false, status: 'runoff', pending: null }] };
    const all = stepsOf(b.engine, over), lockbox = stepIn(all, 'lockbox'), { text } = read(lockbox);
    expect(all.filter((step) => step.gone).length).toBeGreaterThan(5);
    for (const step of all.filter((one) => one.gone)) {
      expect(stateName(step)).toBe('Closed for good');
      expect(stateText(step, now)).toBe('The bank cannot take it up any more.');
      for (const stop of stopsOfStep(step.missing)) expect([stop.mend, stop.to, stop.final]).toEqual([null, null, true]);
    }
    expect(text).not.toMatch(/Not yet|Not there yet|first|mended/);
    // The bank never had a lockbox: it cost nothing to start, and nothing a month.
    expect(text).not.toMatch(/cost to start|To start it|Each month|What it takes/);
    expect(text).toContain('Closed to the bank for good');
    plain(text);
    expect(standsShort(lockbox)).toContain('(closed for good)');
  });

  it('is found by its tree, and by what could be taken up now', () => {
    expect(shownTrees(steps, NO_STEP_FILTERS).flatMap((tree) => tree.steps)).toEqual(steps);
    expect(shownTrees(steps, { tree: 'trust', openOnly: true }).flatMap((tree) => tree.steps.map((step) => step.id))).toEqual(['trust']);
    expect(new Set(steps.map(stateName)).size).toBeGreaterThan(3);
  });

  it('writes in the figures the config holds, and refuses a figure it does not', () => {
    const effect = (config: typeof bankConfig) => addOnsUiFrom(config).steps['subservicing']?.effect;
    expect(effect(bankConfig)).toBe(addOnsUi.steps['subservicing']?.effect);
    expect(effect({ ...bankConfig, servicing: { ...bankConfig.servicing, subfee: 24_000 } })).toContain('$240 a year');
    expect(() => addOnsUiFrom(bankConfig, { ...addOnsUi, steps: { trust: { effect: '{cents:trust.nothing}' } } })).toThrow(/steps\.trust/);
  });
});
