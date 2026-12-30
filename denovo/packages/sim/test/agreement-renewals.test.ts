import { handoverOf, partnershipsUi, renewAgreement, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { owedBefore } from '../src/businesses/companies';
import { endsIn } from '../src/businesses/agreement';
import { brokerAvailable } from '../src/businesses/brokerage-books';
import type { DecisionPatch, GameState } from '../src/index';
import { example } from '../bin/brokerage';
import { application, contract as cards, partner as cardPartner } from '../bin/cards';
import { owned } from '../bin/dealer';
import { launchIssuing, processor } from '../bin/issuing';
import { engine, play, sign } from '../bin/treasury';
import { applyTrust, attach, build, contract as trust } from '../bin/trust';
import { advice, network, openWealth, partner as brokerPartner, team } from '../bin/wealth';

/** The agreement of a card program, a trust department or a wealth business made longer by an order (piece 1 before Stage 36, STATUS item 123). */
const need = <T>(x: T | undefined | null): T => { if (x === undefined || x === null) throw Error('Missing'); return x; };
const copy = (s: GameState) => structuredClone(s);
const now = (s: GameState) => s.meta.monthIndex;
const caseOf = (s: GameState, id = 1) => need(s.businesses.cases.find((b) => b.id === id));
const deskOf = (s: GameState, id = 1) => need(s.entityBooks?.services?.desks.find((d) => d.id === id));
const why = (s: GameState, patch: DecisionPatch) => engine.submitDecisions(copy(s), patch).issues[0]?.reason ?? null;
const extend = (s: GameState, company: string | null, expires: number, id = 1): DecisionPatch => ({ business: { action: 'extend', id, month: now(s), company, expires, accepted: true } });
/** Saved and opened again it is the same game, and goes on as the one that was not. */
function reopened(s: GameState): GameState {
  const x = engine.load(engine.save(s));
  expect(engine.hash(x)).toBe(engine.hash(s));
  return x;
}
const until = (s: GameState, month: number) => { while (now(s) < month) play(s); };

function paidTrust(route: BusinessTerms['route'], expires: number) {
  const s = applyTrust({ ...trust, expires }, route);
  if (caseOf(s).status === 'expired') sign(s, { business: { action: 'renew', id: 1, month: now(s) } });
  // Paid for in the first month the bank's cash covers it.
  while (!s.entityBooks?.services) {
    if ((caseOf(s).effective ?? Infinity) < now(s)) sign(s, { entityOrders: [{ action: 'commit', id: 1, amount: route.mode === 'build' ? route.platformCents : trustPartner.setupCents, month: now(s) }] });
    play(s);
  }
  return s;
}
const trustPartner = { mode: 'partner', counterparty: 'platform', bankShare: 0.6, setupCents: 100_000 } as const;
const END = 20;
/** The program with an outside broker, which sweeps cash into deposits and lends against securities. */
const serviced = (expires: number) => ({ ...network, expires, network: { ...need(network.network), brokerage: { supervised: example.supervised, policy: example.policy, sweep: need(example.sweep), credit: need(example.credit) } } });
/** Every line whose agreement the business itself makes longer: the company it is with, and what it says as the agreement runs out. */
const LINES: Readonly<Record<string, readonly [company: string | null, open: (expires: number) => GameState, end?: number]>> = {
  agentCards: ['issuer', (expires) => {
    const s = application(undefined, { ...cards, expires });
    sign(s, { entityOrders: [{ month: 11, id: 1, action: 'commit', amount: cardPartner.setupCents }] });
    play(s);
    // Leads of its own to win: the search for cardholders goes on as long as the agreement does.
    sign(s, { modes: { marketing: 'manual' }, marketing: { mode: 'advanced', lines: [{ channel: 'search', target: 'cards', monthly: 5000 }] } });
    return s;
  }],
  ownCards: ['processor', (expires) => launchIssuing(false, { ...processor, expires })],
  trust: [null, (expires) => paidTrust(build, expires)],
  'trust with a partner': ['platform', (expires) => paidTrust(trustPartner, expires)],
  privateBanking: [null, (expires) => openWealth('privateBanking', undefined, undefined, { ...advice, expires })],
  networking: ['outside', (expires) => openWealth('networking', undefined, undefined, { ...network, expires })],
  'networking with services': ['outside', (expires) => openWealth('networking', undefined, brokerPartner, serviced(expires))],
  ria: [null, (expires) => openWealth('ria', undefined, team, { ...advice, fund: 0.4, model: 0.2, expires }), 30],
  advisory: [null, (expires) => openWealth('advisory', undefined, team, { ...advice, fund: 0.4, model: 0.2, expires }), 30],
  brokerDealer: ['Example clearing', (expires) => openWealth('brokerDealer', undefined, team, { ...owned, expires }), 30],
};
const opened = new Map<string, GameState>();
const start = (line: string): GameState => {
  const [, open, end = END] = need(LINES[line]), known = opened.get(line) ?? open(end);
  opened.set(line, known);
  const s = copy(known);
  while (deskOf(s).history.length < 1) play(s);
  return s;
};
const termsEnd = ({ terms: { cards: a, issuing, trust: t, wealth } }: ReturnType<typeof caseOf>) => need(a ?? issuing ?? t ?? wealth).expires;
const names = Object.keys(LINES);

describe.each(names)('%s', (line) => {
  const [company] = need(LINES[line]);
  it('runs past its first end where it was renewed, and is stopped for it where it was not', () => {
    const s = start(line), end = termsEnd(caseOf(s)), later = end + 30, terms = JSON.stringify(caseOf(s).terms);
    until(s, end - 1);
    const left = copy(s);
    // In the last month it is still at work: the month it ends in.
    play(s);
    expect([now(s), caseOf(s).status]).toEqual([end, 'effective']);
    const before = engine.hash(s), row = () => { const v = engine.partnerships(s); return company === null ? need(v.own.find((one) => one.business === 1)) : need(v.agreements.find((one) => one.business === 1 && one.companies.includes(company))); };
    expect(row()).toMatchObject({ until: end, renewal: { how: 'order', why: null, signed: null, agreement: { least: end + 1, most: end + partnershipsUi.longest } } });
    // The order the screen draws up is the one the game takes.
    const { order } = need(row().renewal.agreement), drawn = renewAgreement(order, later);
    sign(s, { business: { ...(drawn as { business: object }).business, month: end } } as unknown as DecisionPatch);
    expect(row()).toMatchObject({ until: later, renewal: { signed: later } });
    expect(engine.businesses(s).cases[0]?.standing.next).toMatchObject({ what: 'agreement', month: later });
    expect(JSON.stringify(caseOf(s).terms)).toBe(terms);
    // Taken back in the month, it was never signed.
    const back = reopened(s);
    expect(engine.signedOrders(back).map(({ key, action, id }) => [key, action, id])).toEqual([['business', 'extend', 1]]);
    expect(engine.withdraw(back, { key: 'business', action: 'extend', id: 1 }).ok).toBe(true);
    expect(engine.hash(back)).toBe(before);
    // Played, it goes on, in the game and after a save; the change list says so.
    const other = reopened(s);
    for (const x of [s, other]) play(x);
    expect(engine.hash(other)).toBe(engine.hash(s));
    expect(caseOf(s)).toMatchObject({ status: 'effective', renewals: [{ month: end, expires: later }] });
    expect(s.changes.filter((c) => c.month === end && c.to === `${caseOf(s).terms.line} #1 agreement renewed to month ${String(later)}`)).toHaveLength(1);
    expect(deskOf(s).history.at(-1)?.authority).toBe(true);
    play(s, 6);
    reopened(s);
    expect(caseOf(s).status).toBe('effective');
    // The one that was let go stops as its end comes, and says why.
    play(left, 2);
    expect(caseOf(left).status).toBe('suspended');
    expect(left.businesses.events.findLast((e) => e.id === 1 && e.message.includes('suspended'))?.month).toBe(end);
  });
  it('comes out, renewed, as one that was signed for so long from the start: month by month, in the books and on its page', () => {
    // Every reader of the end is in it, or the two part ways once the first end is past. The signed dates alone are left out: those differ.
    const s = start(line), end = termsEnd(caseOf(s)), later = end + 40, long = copy(need(LINES[line])[1](later));
    while (now(long) < now(s)) play(long);
    sign(s, extend(s, company, later));
    const page = (x: GameState) => { const [c] = engine.businesses(x).cases; return { economics: c?.economics, next: c?.standing.next, sells: (['sweep', 'credit'] as const).map((product) => brokerAvailable(x, product)), family: engine.familyView(x, 1), own: engine.partnerships(x).agreements.map((row) => row.until) }; };
    const books = (x: GameState) => ({ desk: deskOf(x), balances: [...x.bank.ledger.balances], children: x.entityBooks?.children.map((child) => [...child.ledger.balances]), marketing: x.marketing });
    const same = (x: object) => JSON.parse(JSON.stringify(x, (key, value: unknown) => (key === 'expires' ? undefined : value))) as object;
    while (now(s) < end + 6) {
      for (const x of [s, long]) play(x);
      expect([now(s), same(books(s))]).toEqual([now(s), same(books(long))]);
    }
    expect(same(page(s))).toEqual(same(page(long)));
    expect((engine.familyView(s, 1) as { expires?: number; terms?: { expires?: number } } | null)).toMatchObject(line.endsWith('Cards') ? { expires: later } : { terms: { expires: later } });
  });
  it('stopped for it, is renewed in one month and started again the next, as the other families’', () => {
    const s = start(line), end = termsEnd(caseOf(s));
    until(s, end + 2);
    expect(caseOf(s).status).toBe('suspended');
    const restart = { business: { action: 'restart' as const, id: 1, month: now(s) } };
    expect(why(s, restart)).toContain('run out');
    expect(engine.businesses(s).cases[0]?.standing.restart?.stands.map((one) => [one.what, one.signed, one.agreement !== null])).toContainEqual(['expired', false, true]);
    sign(s, extend(s, company, end + 40));
    expect(why(s, restart)).toBe('Its agreement is renewed as the month is played. Start it the month after.');
    expect(engine.businesses(s).cases[0]?.standing.restart?.stands.map((one) => [one.what, one.signed])).toContainEqual(['expired', true]);
    play(reopened(s));
    play(s);
    expect(caseOf(s).status).toBe('suspended');
    expect(engine.businesses(s).cases[0]?.standing.restart?.stands.some((one) => one.what === 'expired')).toBe(false);
    sign(s, { business: { action: 'restart', id: 1, month: now(s) } });
    play(s);
    expect(caseOf(s).status).toBe('effective');
    play(s, 3);
    expect([caseOf(s).status, deskOf(s).history.at(-1)?.authority]).toEqual(['effective', true]);
    reopened(s);
  });
  it('is never renewed by another company, for less, for longer than ten years, twice in a month, or beside its closing', () => {
    const s = start(line), end = termsEnd(caseOf(s)), month = now(s), most = month + partnershipsUi.longest;
    expect(why(s, extend(s, company === null ? 'someone' : 'someoneElse', end + 5))).toContain('with the company that signed it');
    for (const short of [end, end - 1, month]) expect(why(s, extend(s, company, short))).toContain('longer than it does now');
    expect(why(s, extend(s, company, most + 1))).toContain('120 months');
    expect(why(s, extend(s, company, most))).toBeNull();
    const runoff: DecisionPatch = { business: { action: 'runoff', id: 1, month } }, renewed = copy(s), closing = copy(s);
    sign(renewed, extend(renewed, company, end + 5));
    expect(why(renewed, extend(renewed, company, end + 9))).toContain('signed for this month already');
    expect(why(renewed, runoff)).toContain('being renewed this month');
    sign(closing, runoff);
    expect(why(closing, extend(closing, company, end + 5))).toContain('takes no other order');
    play(closing);
    expect(why(closing, extend(closing, company, end + 5))).toContain('winding down');
  });
  it('takes no other order beside its renewal, whichever is signed first, at work or stopped, and with time left on it (review 1.2)', () => {
    const s = start(line), end = termsEnd(caseOf(s));
    // Stopped as it ran out, renewed the month after, and renewed again: a restart then finds an agreement with time left.
    until(s, end + 1);
    const stopped = copy(s);
    expect(caseOf(stopped).status).toBe('suspended');
    sign(stopped, extend(stopped, company, end + 40));
    play(stopped);
    for (const x of [start(line), stopped]) {
      const ends = need(endsIn(caseOf(x))), renew = extend(x, company, ends + 20), month = now(x), proposed = need(engine.ordersOpen(x, 1)).handover;
      const acts = (['runoff', 'restart', 'renew', 'cancel'] as const).map((action): DecisionPatch => ({ business: { action, id: 1, month } }));
      const all: [string, DecisionPatch][] = [...acts.map((patch): [string, DecisionPatch] => [(patch.business as { action: string }).action, patch]), ...(proposed ? [['convert', { business: { action: 'convert', id: 1, month, ...handoverOf(proposed) } }] as [string, DecisionPatch]] : [])];
      const taken = all.filter(([, patch]) => why(x, patch) === null);
      expect(taken.map(([name]) => name)).toContain(caseOf(x).status === 'suspended' ? 'restart' : 'runoff');
      const plays = (y: GameState) => { const other = reopened(y); engine.loadForecast(engine.forecastPacket(y)); for (const z of [y, other]) play(z); expect(engine.hash(other)).toBe(engine.hash(y)); };
      for (const [name, patch] of taken) {
        // Each alone opens again, and neither is taken beside the other.
        const first = copy(x), second = copy(x);
        sign(first, patch);
        expect([name, why(first, renew)]).toEqual([name, expect.any(String)]);
        plays(first);
        sign(second, renew);
        expect([name, why(second, patch)]).toEqual([name, expect.any(String)]);
        if (name !== 'renew' && name !== 'cancel') expect(engine.ordersOpen(second, 1)?.acts.find((act) => act.action === name)?.why).toEqual(expect.any(String));
        // Nor does a save or the lock take the two together, however they came to stand so.
        const both = copy(second);
        if (name !== 'convert') { caseOf(both).pending = name as 'runoff'; expect(() => engine.load(engine.save(both))).toThrow(); expect(() => { play(both); }).toThrow('A renewal beside another order'); }
        plays(second);
      }
    }
  });
  it('is in a forecast where it is signed, and never taken for granted where it is not', () => {
    const s = start(line), end = termsEnd(caseOf(s));
    until(s, end - 1);
    const renewed = copy(s);
    sign(renewed, extend(renewed, company, end + 40));
    const statuses = (x: GameState) => engine.forecast(x, { months: 6 }).businesses.map((rows) => need(rows.find((one) => one.id === 1)).status);
    expect(statuses(renewed)).toEqual(Array(6).fill('effective'));
    expect(statuses(s)).toEqual(['effective', ...Array(5).fill('suspended')]);
  });
  it('is held to what was signed, in a save', () => {
    const s = start(line), end = termsEnd(caseOf(s));
    sign(s, extend(s, company, end + 40));
    const signed = copy(s);
    play(s, 3);
    const spoiled = (x: GameState, f: (r: { month: number; expires: number }) => void) => {
      const t = copy(x);
      f(need(caseOf(t).renewals?.[0]));
      expect(() => engine.load(engine.save(t))).toThrow();
    };
    for (const x of [signed, s]) {
      spoiled(x, (r) => { r.expires = end; });
      spoiled(x, (r) => { r.expires = r.month + partnershipsUi.longest + 1; });
      spoiled(x, (r) => { r.month = deskOf(x).paid + 1; });
      spoiled(x, (r) => { r.month = now(x) + 1; });
    }
    spoiled(s, (r) => { r.expires += 1; });
    // Nor one of a business that was closing by then, whatever the log is made to say.
    const closed = copy(s);
    sign(closed, { business: { action: 'runoff', id: 1, month: now(closed) } });
    play(closed);
    const late = { month: need(deskOf(closed).exit), expires: end + 60 };
    caseOf(closed).renewals?.push(late);
    closed.businesses.events.push({ id: 1, month: late.month, message: `${caseOf(closed).terms.line} #1 agreement renewed to month ${String(late.expires)}` });
    expect(() => engine.load(engine.save(closed))).toThrow();
    const none = copy(s);
    delete caseOf(none).renewals;
    until(none, end);
    play(none);
    expect(caseOf(none).status).toBe('suspended');
  });
});

it('is not renewed before it has closed a month, nor while its company is down', () => {
  const s = need(LINES['networking'])[1](END);
  if (!deskOf(s).history.length) expect(why(s, extend(s, 'outside', 60))).toContain('closed its first month');
  while (!deskOf(s).history.length) play(s);
  const down = copy(s);
  const shocked = (name: string) => ({ suppliers: [{ name, month: now(s) - 1, until: now(s) + 3 }] }) as unknown as NonNullable<GameState['shocks']>;
  down.shocks = shocked('outside');
  expect(why(down, extend(down, 'outside', 60))).toContain('The company is down');
  down.shocks = shocked('another');
  expect(why(down, extend(down, 'outside', 60))).toBeNull();
});
it('is not renewed in the month its broker would leave it at the review, though the agreement ends in that month', () => {
  // The review comes in the fifth month after it was paid for: a broker whose agreement ends then has no word left to give, unless it is made longer.
  const asked = need(network.network), dated = (expires: number) => openWealth('networking', undefined, brokerPartner, { ...network, expires, network: { ...asked, review: { afterMonths: 4, minimumAssets: 1_000_000_000_000 } } });
  const month = deskOf(dated(60)).paid + 5, s = dated(month);
  until(s, month - 1);
  expect(why(s, extend(s, 'outside', month + 60))).toBeNull();
  play(s);
  expect(why(s, extend(s, 'outside', month + 60))).toBe('The outside company leaves it this month.');
  play(s);
  expect(caseOf(s).status).toBe('suspended');
});

it('stands beside a price asked for the business, whichever is signed first, and either is taken back alone', () => {
  const s = start('privateBanking'), end = termsEnd(caseOf(s));
  while (!deskOf(s).history.at(-1)?.stock) play(s);
  const offer: DecisionPatch = { business: { action: 'offer', id: 1, month: now(s), share: 0.5, askingCents: 5_000_000 } }, longer = extend(s, null, end + 30);
  const alone = [offer, longer].map((order) => { const x = copy(s); sign(x, order); return engine.hash(x); });
  for (const [first, second] of [[offer, longer], [longer, offer]] as const) {
    const x = copy(s);
    sign(x, first);
    sign(x, second);
    for (const [k, action] of (['extend', 'offer'] as const).entries()) {
      const y = reopened(x);
      expect(engine.withdraw(y, { key: 'business', action, id: 1 })).toMatchObject({ ok: true });
      expect(engine.hash(y)).toBe(alone[k]);
    }
    play(reopened(x), 2);
  }
});

describe('what stands on it', () => {
  it('accounts are still brought from the outside broker to the group’s own once the first end of both is past', () => {
    const s = openWealth('brokerDealer', undefined, team, { ...owned, expires: 36 });
    const { supervised, policy, sweep } = serviced(36).network.brokerage;
    openWealth('networking', s, brokerPartner, { ...serviced(36), network: { ...serviced(36).network, brokerage: { supervised, policy, sweep } } });
    until(s, 34);
    const left = copy(s);
    sign(s, extend(s, 'Example clearing', 90));
    sign(s, extend(s, 'outside', 90, 2));
    const bring = (x: GameState): DecisionPatch => ({ service: { month: now(x), lines: [{ id: 1, policy: { ...deskOf(x).policy, mode: 'manual', growth: 100 }, delivery: { source: 2, provider: 'outside', authorized: true, release: true, consent: 0.5, portable: 0.8, disputed: 0.25, accepted: true } }] } });
    for (const x of [s, left]) until(x, 37);
    expect(why(left, bring(left))).toContain('both at work');
    // Sales of the month before are settled first: the order is given again until they are.
    const seen: (string | null)[] = [];
    for (let k = 0; !deskOf(s).history.at(-1)?.movement && k < 4; k++) {
      const view = engine.familyView(s, 1), told = view?.family === 'wealth' ? view.dealer?.delivery : null;
      sign(s, bring(s));
      play(s);
      // The page tells which it will be: brought, or the trades of the month before to be settled first. Never that an agreement renewed long ago stands in its way.
      seen.push(need(told).stop);
      expect(need(told).stop).toBe(deskOf(s).history.at(-1)?.movement ? null : 'trades');
      expect(s.businesses.events.some((e) => e.message === 'No effective two-sided permission')).toBe(false);
    }
    expect(seen).toEqual(['trades', null]);
    expect(need(deskOf(s).history.at(-1)?.movement).large + need(deskOf(s).history.at(-1)?.movement).small).toBeGreaterThan(0);
  });
  it('the owner of a renewed company goes on paying into it once its first end is past', () => {
    const s = start('ria'), end = termsEnd(caseOf(s)), left = copy(s);
    const pay = (x: GameState): DecisionPatch => ({ entityOrders: [{ action: 'capitalize', id: 1, month: now(x), amount: 1_000_000 }] });
    sign(s, extend(s, null, end + 40));
    until(s, end + 1);
    until(left, end - 1);
    expect(why(s, pay(s))).toBeNull();
    // Unrenewed, one at work is given money to the last month before the end (item 166).
    expect(why(left, pay(left))).toBeNull();
    play(left);
    // It is behind with its bills, and may be given what cures that as if it had stopped already.
    expect([owedBefore(left, 1, now(left)) > 0, why(left, pay(left))]).toEqual([true, null]);
  });
  it('the services of the trust department go on with it, and stop with it where it is let go', () => {
    const s = paidTrust(build, 40);
    attach(s, 'custody');
    attach(s, 'institutional');
    until(s, 39);
    const left = copy(s);
    sign(s, extend(s, null, 90));
    for (const x of [s, left]) play(x, 4);
    expect(s.businesses.cases.map((b) => b.status)).toEqual(['effective', 'effective', 'effective']);
    expect(left.businesses.cases.map((b) => b.status)).toEqual(['suspended', 'suspended', 'suspended']);
    reopened(s);
  });
  it('is handed to a partner on the date it was renewed to', () => {
    const s = start('trust');
    sign(s, extend(s, null, 90));
    const convert = (x: GameState): DecisionPatch => ({ business: { action: 'convert', id: 1, month: now(x), counterparty: 'platform', bankShare: 0.6, setupCents: 0 } });
    expect(why(s, convert(s))).toContain('being renewed this month');
    play(s);
    sign(s, convert(s));
    expect(caseOf(s, 2).terms.trust).toMatchObject({ expires: 90 });
    play(reopened(s));
    const spoiled = copy(s);
    need(caseOf(spoiled, 2).terms.trust).expires = 91;
    for (const m of spoiled.governance.minutes) m.proposal.terms = m.proposal.terms.replace('"expires":90', '"expires":91');
    expect(() => engine.load(engine.save(spoiled))).toThrow();
  });
  it.each(names)('is renewed again and again for twenty years, each time from the last, and closed at the end: %s', (line) => {
    const s = start(line), [company] = need(LINES[line]), owned = line === 'ria' || line === 'advisory' || line === 'brokerDealer';
    let signed = 0;
    while (now(s) < 240) {
      // One whose company has failed waits for the next to take the agreement over.
      while (why(s, extend(s, company, now(s) + 36))?.startsWith('The company is down')) play(s);
      sign(s, extend(s, company, now(s) + 36));
      signed++;
      // A company of the group is kept in funds by its owner: what stops it here would be its bills, not its agreement.
      for (let k = 0; k < 5; k++) {
        if (owned && k < 4 && why(s, { entityOrders: [{ action: 'capitalize', id: 1, month: now(s), amount: 10_000_000 }] }) === null) sign(s, { entityOrders: [{ action: 'capitalize', id: 1, month: now(s), amount: 10_000_000 }] });
        play(s, 4);
      }
      if (signed % 4 === 0) reopened(s);
      expect(s.businesses.events.filter((e) => e.id === 1 && /suspended.*(expired)/.test(e.message))).toEqual([]);
    }
    expect(caseOf(s).renewals).toHaveLength(signed);
    expect(endsIn(caseOf(s))).toBeGreaterThan(now(s));
    sign(s, { business: { action: 'runoff', id: 1, month: now(s) } });
    play(s, 3);
    reopened(s);
  }, 120_000);
});

/** STATUS item 122: what the closing of a business would undo is refused beside it, whichever of the two is signed first. */
describe('the approval of a service renewed beside an order that ends what it is part of', () => {
  /** A service of the trust department whose approval ran out while the department was stopped, and the department at work again. */
  function waiting(line: string, before: readonly string[] = []) {
    const s = paidTrust(build, 40);
    for (const one of before) attach(s, one);
    until(s, 38);
    const id = s.businesses.next;
    sign(s, { business: { action: 'launch', month: now(s), id, terms: { line, route: { ...build, producers: 1, platformCents: 100_000 } } } });
    while (caseOf(s, id).status !== 'expired') play(s);
    sign(s, extend(s, null, now(s) + 60));
    play(s);
    for (const b of [1, ...before.map((_, k) => k + 2)]) {
      sign(s, { business: { action: 'restart', id: b, month: now(s) } });
      play(s);
    }
    expect(s.businesses.cases.slice(0, -1).every((b) => b.status === 'effective')).toBe(true);
    return { s, id };
  }
  const chain = waiting('institutional', ['custody']), alone = waiting('custody');
  const convert = (s: GameState): DecisionPatch => ({ business: { action: 'convert', id: 1, month: now(s), counterparty: 'platform', bankShare: 0.6, setupCents: 0 } });
  const close = (host: number) => (s: GameState): DecisionPatch => ({ business: { action: 'runoff', id: host, month: now(s) } });
  it.each([['its own business', alone, close(1)], ['the one that is handed over', alone, convert], ['the service it works through', chain, close(2)], ['the department at the top of the chain', chain, close(1)]] as const)('refuses each other: %s', (_, { s, id }, ends) => {
    const renew: DecisionPatch = { business: { action: 'renew', id, month: now(s) } };
    expect([why(s, renew), why(s, ends(s))]).toEqual([null, null]);
    const renewed = copy(s), ending = copy(s);
    sign(renewed, renew);
    expect(why(renewed, ends(s))).toContain('a service that is part of it is being renewed this month');
    // The renewal stands, and is what the month then plays.
    play(renewed);
    expect(caseOf(renewed, id).status).toBe('effective');
    reopened(renewed);
    sign(ending, ends(s));
    expect(why(ending, renew)).toContain('The business it is part of is to be closed or handed over this month');
    // Either may be taken back, and the other then signed.
    const second = copy(s);
    sign(second, renew);
    expect(engine.withdraw(second, { key: 'business', action: 'renew', id }).ok).toBe(true);
    expect(why(second, ends(s))).toBeNull();
  });
  it('goes on beside a longer agreement of the department', () => {
    const { s, id } = alone, x = copy(s);
    sign(x, extend(x, null, now(x) + 90));
    expect(why(x, { business: { action: 'renew', id, month: now(x) } })).toBeNull();
  });
});
