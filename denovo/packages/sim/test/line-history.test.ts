import { authority, bankConfig, type BusinessCase } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import type { GameState } from '../src/index';
import { companyBench, need } from '../bin/company-lines';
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
const CLOSING = 'The business the bank had in this line is still winding down. It may be proposed again once nothing is left of it.';
const SERVICES = 'The business the bank had in this line is over, but a service of it is not. Close or withdraw every service of it first.';

describe('a line the bank has, had, proposed or was refused', () => {
  it.each(lines)('gives one cause, the same in the catalog and as it is signed: %s', (line) => {
    const cases: [Partial<BusinessCase>, string, string][] = [
      [{ effective: 1 }, 'atWork', 'The bank already has this business.'],
      [{ effective: 1, status: 'suspended' }, 'atWork', 'The bank already has this business.'],
      ...(['queued', 'review', 'building', 'expired', 'marketplace'] as const).map((status): [Partial<BusinessCase>, string, string] => [{ status }, 'proposed', PROPOSED]),
      [{ status: 'refused', reviews: [{ ...REVIEW, granted: false }] }, 'refused', `It was refused in month ${String(month - 2)}. It may be proposed again from month ${String(month - 2 + wait)}.`],
      // Approved this month and never set up, it is closed: until the month is over.
      [{ effective: month, status: 'runoff' }, 'closing', CLOSING],
    ];
    for (const [how, what, why] of cases) {
      const s = having({ line, ...how }), row = heldOf(s, line);
      expect(row.held, `${line} ${String(how.status)}`).toMatchObject({ what, why, business: 1, line });
      expect(row.open).toBe(false);
      expect(row.bars[0]).toBe(why);
      for (const answer of asked(s, line)) expect(answer, line).toMatchObject({ ok: false, issues: [{ control: 'business', reason: why }] });
    }
    // Over, whichever way: withdrawn, refused long ago or by the outside company, or approved, never set up and closed.
    const over: Partial<BusinessCase>[] = [{ status: 'cancelled' }, { effective: month - 1, status: 'runoff' }, { status: 'refused', reviews: [{ ...REVIEW, due: month - wait, granted: false }] }, { status: 'refused' }];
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
    ['mortgageOffice', 'mortgage', 'runoff', 'closing', 'The group may have one mortgage business, and the one it had is still winding down.'],
    ['mortgageOffice', 'mortgage', 'effective', 'atWork', 'The group may have one mortgage business, and has one already.'],
    ['agentCards', 'ownCards', 'runoff', 'closing', 'The bank’s own cards are still winding down: until nothing is left of them it cannot sell another issuer’s.'],
    ['agentCards', 'ownCards', 'effective', 'atWork', 'The bank issues cards of its own: it cannot also sell another issuer’s.'],
    ['agentCards', 'ownCards', 'building', 'proposed', 'The bank has proposed to issue cards of its own: it cannot also sell another issuer’s.'],
    ['title', 'settlement', 'effective', 'atWork', 'The group already has a title or settlement company. One alone may close its loans.'],
    ['equipment', 'leasingCompany', 'review', 'proposed', 'The group may lease equipment through one business alone, and has proposed one already.'],
  ] as const)('tells the same of a kind the group may have one of: %s beside %s, %s', (line, other, status, what, why) => {
    const s = having({ line: other, status, effective: status === 'review' || status === 'building' ? null : status === 'runoff' ? month : 1 });
    expect(heldOf(s, line).held).toMatchObject({ what, why, business: 1, line: other });
    for (const answer of asked(s, line)) expect(answer).toMatchObject({ ok: false, issues: [{ reason: why }] });
    // Once nothing is left of it the group is free.
    expect(heldOf(having({ line: other, status: 'runoff', effective: 1 }), line).held).toBeNull();
  });

  it('says of what works through a line that is closed that it needs one at work, and is there again with the next', () => {
    for (const [closed, line] of [['treasury', 'lockbox'], ['treasury', 'achOrigin'], ['trust', 'custody'], ['trust', 'estate']] as const) {
      const s = having({ line: closed, status: 'runoff', effective: 1 }), needs = `Requires active ${closed}`;
      expect(heldOf(s, line).bars, line).toContain(needs);
      expect(need(engine.addonTrees(s).steps.find((one) => one.id === line)).missing, line).toContain(needs);
      expect(asked(s, line).every((answer) => !answer.ok)).toBe(true);
      expect(heldOf(having({ line: closed, status: 'runoff', effective: 1 }, { line: closed, effective: 2 }), line).bars, line).not.toContain(needs);
    }
  });

  it('is not open again while a service of the business it had is open: the service is named, and no service of a later one counts', () => {
    const over = { status: 'runoff', effective: 1 } as const, stopped = { status: 'suspended', effective: 2 } as const;
    for (const [line, service] of [['treasury', 'lockbox'], ['trust', 'custody'], ['custody', 'institutional']] as const) {
      const left = having({ line, ...over }, { line: service, ...stopped }), { held } = heldOf(left, line);
      expect(held, line).toMatchObject({ what: 'closing', why: SERVICES, business: 2, line: service });
      expect(need(engine.businesses(left).cases[0]).standing, line).toMatchObject({ finished: true, services: [2] });
      if (line !== 'custody') for (const answer of asked(left, line)) expect(answer, line).toMatchObject({ ok: false, issues: [{ reason: SERVICES }] });
      // Proposed and not withdrawn it stands in the way as well; closed, withdrawn or refused it does not.
      expect(heldOf(having({ line, ...over }, { line: service, status: 'expired' }), line).held?.why, line).toBe(SERVICES);
      for (const status of ['runoff', 'cancelled', 'refused'] as const) expect(heldOf(having({ line, ...over }, { line: service, status, effective: status === 'runoff' ? 2 : null }), line).held, `${line} ${status}`).toBeNull();
      // The service of the next one is that one's.
      expect(need(engine.businesses(having({ line, ...over }, { line, effective: 2 }, { line: service, ...stopped })).cases[0]).standing.services, line).toEqual([]);
    }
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
