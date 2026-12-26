import { authority, bankConfig, type BusinessCase } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import type { GameState } from '../src/index';
import { startsAgain } from '../src/businesses/lifecycle';
import { companyBench, need } from '../bin/company-lines';
import { DESKS } from '../bin/every-line';
import { stormAssets } from '../bin/insurer-market';

/** What a bank's past in a line does to a new proposal of it, one cause for each, over every line (Stage 35, corrections of parts A to D). */
const b = companyBench(bankConfig, true, stormAssets(0.02, 0.01));
const { engine, c } = b;
const strong = b.opening(), month = strong.meta.monthIndex, wait = c.config.applications.reapplyMonths;
const lines = authority.profiles.map((p) => [p.id, p] as const);
const termsOf = (line: string) => need(need(authority.profiles.find((p) => p.id === line)).modes.map((mode) => engine.launchProposal(strong, line, mode)).find((one) => one !== null)).terms;
const REVIEW = { id: 90, kind: 'plan', due: month - 2, cost: 25_000, odds: 0.5, granted: true } as const;
/** A bank with these businesses in its book, whatever became of them. */
function having(...cases: readonly (Partial<BusinessCase> & { readonly line: string })[]): GameState {
  const s = { ...strong };
  s.businesses = {
    ...s.businesses, next: cases.length + 1,
    cases: cases.map(({ line, ...more }, i): BusinessCase => ({ id: i + 1, terms: termsOf(line), jurisdiction: s.setup.homeState, vote: false, signed: 0, consent: 0, filed: 0, earliest: 1, effective: null, reviews: [], extended: false, status: 'effective', pending: null, ...more })),
  };
  return s;
}
const heldOf = (s: GameState, line: string) => need(engine.businessCatalog(s).lines.find((one) => one.id === line));
/** The game's own answer to every way into a line. */
function asked(s: GameState, line: string) {
  return need(authority.profiles.find((p) => p.id === line)).modes.flatMap((mode) => {
    // Credit cover is drawn up for loans nobody covers yet: where the business has them all, as it was drawn up before.
    const drawn = engine.launchProposal(s, line, mode), terms = drawn?.lacks ? engine.launchProposal(strong, line, mode)?.terms : drawn?.terms;
    return terms ? [engine.submitDecisions({ ...s }, { business: { action: 'launch', id: s.businesses.next, month: s.meta.monthIndex, terms } })] : [];
  });
}
const PROPOSED = 'The bank has proposed this business already. Go on with that proposal, or withdraw it first.';
const ONCE = 'The bank has closed this business for good, and can never start it again.';

/** Lines that end for good where they are closed after their approval and before their setup is paid, though they would start again once at work: nothing then says when what is left of them is over. */
const UNPAID = ['merchant', 'merchantSub', 'merchantCompany', 'abl', 'fund_finance', 'warehouse_lending', 'correspondent_banking', 'protection', 'limitedAgency', 'agency', 'localAgency'];
const comesBack = (line: string) => startsAgain(termsOf(line)) && !UNPAID.includes(line);

describe('a line the bank has, had, proposed or was refused', () => {
  it.each(lines)('gives one cause, the same in the catalog and as it is signed: %s', (line) => {
    const again = comesBack(line);
    const cases: [Partial<BusinessCase>, string, string][] = [
      [{ effective: 1 }, 'atWork', 'The bank already has this business.'],
      [{ effective: 1, status: 'suspended' }, 'atWork', 'The bank already has this business.'],
      ...(['queued', 'review', 'building', 'expired', 'marketplace'] as const).map((status): [Partial<BusinessCase>, string, string] => [{ status }, 'proposed', PROPOSED]),
      [{ status: 'refused', reviews: [{ ...REVIEW, granted: false }] }, 'refused', `It was refused in month ${String(month - 2)}. It may be proposed again from month ${String(month - 2 + wait)}.`],
      // Approved this month and never set up, it is closed: only a line that starts again waits for what is left of it.
      [{ effective: month, status: 'runoff' }, again ? 'closing' : 'once', again ? 'The business the bank had in this line is still winding down. It may be proposed again once nothing is left of it.' : ONCE],
    ];
    for (const [how, what, why] of cases) {
      const s = having({ line, ...how }), row = heldOf(s, line);
      expect(row.held, `${line} ${String(how.status)}`).toMatchObject({ what, why, business: 1, line });
      expect(row.open).toBe(false);
      expect(row.bars[0]).toBe(why);
      // Closed for good, there is nothing beside it to mend.
      if (what === 'once') expect(row.bars).toEqual([ONCE]);
      for (const answer of asked(s, line)) expect(answer, line).toMatchObject({ ok: false, issues: [{ control: 'business', reason: why }] });
    }
    const over: Partial<BusinessCase>[] = [{ status: 'cancelled' }, { status: 'refused', reviews: [{ ...REVIEW, due: month - wait, granted: false }] }, { status: 'refused' }];
    for (const how of over) expect(heldOf(having({ line, ...how }), line).held, `${line} ${String(how.status)}`).toBeNull();
  });

  it('says who refused it, when, what the filing cost, and is open again in the month it names and not before', () => {
    const reviews = [{ ...REVIEW, granted: false }, { ...REVIEW, id: 91, kind: 'license', due: month - 1, cost: 500, granted: false }] as const;
    const s = having({ line: 'agency', status: 'refused', reviews: [...reviews] }), refusal = { reviews: [{ kind: 'plan', month: month - 2 }, { kind: 'license', month: month - 1 }], cost: 25_500_00, again: month - 1 + wait };
    expect(heldOf(s, 'agency').held?.refusal).toEqual(refusal);
    expect(need(engine.businesses(s).cases[0]).standing).toMatchObject({ finished: true, refusal });
    const at = (when: number) => ({ ...s, meta: { ...s.meta, monthIndex: when as typeof s.meta.monthIndex } });
    expect([refusal.again - 1, refusal.again].map((when) => heldOf(at(when), 'agency').held?.what ?? null)).toEqual(['refused', null]);
    // Nothing refused by a review was declined by the outside company: that may be asked again at once.
    expect(need(engine.businesses(having({ line: 'agency', status: 'refused' })).cases[0]).standing.refusal).toEqual({ reviews: [], cost: 0, again: month });
  });

  it.each([
    ['mortgageOffice', 'mortgage', 'runoff', 'once', 'The group may have one mortgage business in all, and has closed the one it had for good.'],
    ['mortgageOffice', 'mortgage', 'effective', 'atWork', 'The group may have one mortgage business, and has one already.'],
    ['agentCards', 'ownCards', 'runoff', 'once', 'The bank has issued cards of its own, and can no longer sell another issuer’s.'],
    ['title', 'settlement', 'effective', 'atWork', 'The group already has a title or settlement company. One alone may close its loans.'],
    ['equipment', 'leasingCompany', 'review', 'proposed', 'The group may lease equipment through one business alone, and has proposed one already.'],
  ] as const)('tells the same of a kind the group may have one of: %s beside %s, %s', (line, other, status, what, why) => {
    const s = having({ line: other, status, effective: status === 'review' ? null : 1 });
    expect(heldOf(s, line).held).toMatchObject({ what, why, business: 1, line: other });
    for (const answer of asked(s, line)) expect(answer).toMatchObject({ ok: false, issues: [{ reason: why }] });
  });

  it('says that what works through a line closed for good can never be there again, down to the services of a service', () => {
    const missing = (s: GameState, step: string) => need(engine.addonTrees(s).steps.find((one) => one.id === step)).missing;
    const of = (line: string) => having({ line, status: 'runoff', effective: 1 });
    for (const [closed, line] of [['treasury', 'lockbox'], ['treasury', 'achOrigin'], ['trust', 'custody'], ['trust', 'institutional'], ['ownCards', 'integratedPayables']] as const) {
      const s = of(closed);
      expect(heldOf(s, line).bars, line).toContain(`Closed for good ${closed}`);
      expect(missing(s, line), line).toContain(`Closed for good ${closed}`);
      expect(missing(s, line).filter((bar) => bar.startsWith('Requires active')).map((bar) => bar.replace('Requires active ', ''))).not.toContain(closed);
      expect(asked(s, line).every((answer) => !answer.ok)).toBe(true);
    }
    // Among the add-ons it is gone, whatever else it lacks, and so is all that stands on it (finding R3).
    const steps = engine.addonTrees(of('treasury')).steps, gone = new Set(steps.filter((step) => step.gone).map((step) => step.id));
    for (const id of ['treasury', 'lockbox', 'achOrigin', 'positivePay', 'domesticWire']) expect(gone, id).toContain(id);
    for (const id of ['businessDeposits', 'trust', 'agentCards', 'merchantReferral']) expect(gone, id).not.toContain(id);
    for (const step of steps) {
      if (step.gone) expect(step.missing.every((bar) => bar.startsWith('Closed for good ') || bar === ONCE), step.id).toBe(true);
      for (const on of step.on) expect(on.gone, `${step.id} on ${on.step}`).toBe(gone.has(on.step));
    }
    const payables = need(engine.addonTrees(of('ownCards')).steps.find((one) => one.id === 'integratedPayables'));
    expect(payables).toMatchObject({ gone: true, missing: ['Closed for good ownCards'] });
    // With one company of a kind closed for good, the bank's other way into it still stands.
    expect(engine.addonTrees(of('servicing')).steps.find((one) => one.id === 'servicing')).toMatchObject({ gone: false, line: 'servicingOffice' });
    // Stopped, the line comes back, and the service waits for it.
    expect(heldOf(having({ line: 'treasury', status: 'suspended', effective: 1 }), 'lockbox').bars).toContain('Requires active treasury');
  });

  it.each(lines)('tells one approved and not set up, before it is closed, whether its line may be started again: %s', (line) => {
    // Closing is the only order open to it, so what it is told is all that stands between the player and the loss of the line.
    const open = having({ line, effective: month }), { standing } = need(engine.businesses(open).cases[0]);
    const closed = having({ line, effective: month, status: 'runoff' });
    // The game's own answer, as long after as one likes.
    const later = { ...closed, meta: { ...closed.meta, monthIndex: (month + 600) as typeof closed.meta.monthIndex } };
    expect(standing.again, line).toBe(heldOf(later, line).held === null);
    expect(standing.again, line).toBe(comesBack(line));
    expect(need(engine.businesses(closed).cases[0]).standing.again, line).toBe(standing.again);
  });

  it.each(Object.entries(DESKS))('tells one that is set up the same: %s', async (_, make) => {
    const { s, engine: own } = await need(make)();
    for (const { terms, standing } of own.businesses(s).cases) expect(standing.again, terms.line).toBe(startsAgain(terms));
  });
});

describe('the months the catalog counts to the first month at work', () => {
  it.each(['abl', 'syndications', 'swapOffice', 'ria', 'treasury'])('are those of the launch itself, paid for as soon as it may be: %s', (line) => {
    const { terms, capital } = need(engine.launchProposal(strong, line, 'build')), way = need(heldOf(strong, line).ways.find((one) => one.mode === 'build'));
    const { ahead } = engine.previewLaunch(strong, { terms, capital }, { months: 24 });
    expect(need(ahead).orders.filter((order) => order.what === 'capital').length).toBeLessThanOrEqual(1);
    expect(month + way.works).toBe(need(need(ahead).opens) + 1);
  });
});
