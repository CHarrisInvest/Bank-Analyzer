import { bankConfig, insurerUi, insurerUiFrom, launchTerms, type BankConfig } from '@denovo/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { child, desk, last, line, partner, terms } from '../bin/insurer';
import { agencyDesk, marketBench, need, stormAssets, work } from '../bin/insurer-market';
import { leafOf } from '../src/accounting/coa';
import { periodRecord } from '../src/accounting/ledger';
import type { Pair } from '../src/businesses/insurer-book';
import { ownerBills } from '../src/businesses/data-services';
import { exposure } from '../src/businesses/powers';
import type { DecisionPatch, GameState, InsurerTeam, InsurerView } from '../src/index';

/** What the screens of the group's insurer read (Stage 35, E11): the company's own records, sums that add up, and why an order is not open, in every state it can be in. */
let storms: Record<number, Pair[]> = {};
vi.mock('../src/businesses/insurer-catastrophe', () => ({ stormsOf: (_p: unknown, _s: unknown, _d: unknown, month: number, draws: unknown) => (draws ? storms[month] ?? [] : []) }));
beforeEach(() => { storms = {}; });

const M = 100_000_000, b = marketBench(), stormy = marketBench(bankConfig, stormAssets()), LAYER = { retention: 50_000_000, limit: 500_000_000 };
type Bench = typeof b;
const calm = (s: GameState) => { s.compliance.strength.fill(0.95); s.supervision.ratings.fill(1); s.supervision.nextExam = 900; s.supervision.reportDue = -1; };
const play = (s: GameState, months = 1, x: Bench = b) => { for (let i = 0; i < months; i++) { calm(s); x.play(s); } return s; };
const viewOf = (s: GameState, x: Bench = b, id = line(s, 1).id) => need(x.engine.familyView(s, id)) as InsurerView;
const answer = (s: GameState, patch: DecisionPatch, x: Bench = b) => { const { ok, issues } = x.engine.submitDecisions({ ...s }, patch); return ok ? null : (issues[0]?.reason ?? 'no reason'); };
const two = (pair: readonly [number, number]) => pair[0] + pair[1];

/** The page as it stands: every order open as it says, and the sums that must add up. */
function probe(s: GameState, x: Bench = b) {
  const hash = x.engine.hash(s), v = viewOf(s, x), month = s.meta.monthIndex, d = s.entityBooks?.insurers?.[0], h = d?.history.at(-1);
  expect(x.engine.hash(s)).toBe(hash);
  if (!d) return v;
  const policy = { insurer: { id: d.id, month, policy: { ...d.policy, margin: d.policy.margin === 2 ? 3 : 2 } } };
  const terms = answer(s, policy, x);
  if (v.stage === 'closing' || v.stage === 'funded' || v.stage === 'seized' || v.stage === 'over') expect(terms).not.toBeNull();
  else expect(terms).toBe(v.closed);
  const offer = x.engine.insurerCover(s, d.id, LAYER).find((one) => Math.round(one.premium / 4) <= (v.layer?.cash ?? 0));
  if (offer) expect(answer(s, { insurer: { id: d.id, month, cover: offer } }, x)).toBe(v.cover);
  else if (v.stage !== 'open' && v.stage !== 'stopped') expect(v.cover === null).toBe(v.stage === 'closing' && !!h?.work?.force);
  for (const one of v.agencies) { const why = answer(s, { insurer: { id: d.id, month, appointment: { agency: one.id, share: 0.25 } } }, x); expect(why === null).toBe(v.closed === null && v.stage !== 'closing' && one.why === null); }
  // The premium in force, the claims set aside and the storms are the close's own.
  const m = v.months.at(-1);
  if (m && h?.work) {
    expect([m.force, m.reserves]).toEqual([h.work.force, two(h.work.reserves)]);
    if (d.book) expect(v.claims.reduce((n, row) => n + row.reserve, 0)).toBe(m.reserves);
    for (const row of v.storms) expect(row.borne + row.kept).toBe(row.now);
    const { activity } = periodRecord(child(s).ledger, m.month), { chart, roles } = x.c, tax = [roles.currentTax, roles.deferredTax, roles.taxOnOci, x.c.config.securities.ledger.unrealizedOci].map((code) => leafOf(chart, code));
    expect(m.result).toBe(0 - activity.reduce((n, cents, at) => (tax.includes(at) ? n : n + cents), 0));
  }
  const close = need(x.engine.businesses(s).cases.find((c) => c.id === d.id)).standing.close, team = need(need(x.engine.businesses(s).cases.find((c) => c.id === d.id)).insurer).team;
  if (close && !d.exit) expect(close.people).toBe(team.reduce((n, one) => n + one, 0));
  return v;
}

describe('the words of the insurer', () => {
  it('follow the figures of the config wherever they are told, on its page and in the engine’s guidance', () => {
    const { insurer: q } = bankConfig, changed: BankConfig = { ...bankConfig, insurer: { ...q, policies: { ...q.policies, team: 6000, leverage: 2.5 }, rule: { months: 9, dearer: 0.85, dearest: 0.95 }, capital: { ...q.capital, takeover: 0.6 }, float: { ...q.float, cushion: 5 }, cover: { ...q.cover, delay: 4 }, study: { ...q.study, horizon: 96 } } };
    const now = JSON.stringify(insurerUi), then = JSON.stringify(insurerUiFrom(changed));
    for (const [before, after] of [['5,000 policies each team', '6,000 policies each team'], ['over 90% of premium', 'over 85% of premium'], ['price over 100%', 'price over 95%'], ['less than 70% of the level', 'less than 60% of the level'], ['premium over 3 times', 'premium over 2.5 times'], ['Cash for three months', 'Cash for five months'], ['three months after the storm', 'four months after the storm'], ['earn that back in 120 months', 'earn that back in 96 months']] as const) {
      expect(now).toContain(before); expect(then).toContain(after); expect(then).not.toContain(before);
    }
    expect(now).not.toMatch(/\{[a-z]+:|·|→|\bcents\b/);
    const other = marketBench(changed), s = other.licensed();
    expect(need(other.engine.businesses(s).cases[0]?.insurer).guidance).toContain('the 6,000 policies each team can look after');
  });
});

describe('the first payment', () => {
  it('is the least that forms the company, is taken to the cent, and opens it: a cent less is refused', () => {
    for (const route of [undefined, partner] as const) {
      const of = route ? { ...terms, route } : terms, s = b.licensed(of), first = need(probe(s).first), id = line(s).id;
      expect(first.amount).toBe(first.surplus + first.setup);
      expect((need(b.engine.familyTeam(s, of)) as InsurerTeam).first).toEqual(first);
      expect(answer(s, b.fund(s, 'capitalize', first.amount - 1))).not.toBeNull();
      b.sign(s, b.fund(s, 'capitalize', first.amount)); play(s);
      expect(probe(s).stage).toBe('funded');
      b.sign(s, b.fund(s, 'commit', exposure(line(s).terms.route), id)); play(s);
      expect(probe(s).stage).toBe('open');
      expect(desk(s).paid).toBe(s.meta.monthIndex - 1);
    }
  });
  it('is turned down by the board of a group worth less than it says is needed, this month’s bills taken off', () => {
    const s = b.licensed(), first = need(viewOf(s).first), cash = b.c.chart.leafByCode.get('1120') as number;
    const worth = (equity: number) => { const x = b.engine.load(b.engine.save(s)), { balances } = need(x.organization.parent).ledger; balances[cash] = Number(balances[cash]) + equity - first.equity; x.governance.sentiment = first.calm + 5; return x; };
    const enough = worth(first.needs), less = worth(first.needs - 1000), signing = worth(first.needs - ownerBills(b.c, s) - 1000);
    expect(viewOf(enough).first?.equity).toBe(first.needs);
    expect([enough, less, signing].map((x) => viewOf(x).owner.board >= first.amount)).toEqual([true, false, false]);
    // As it is signed the board does not see the bills yet: it weighs the payment again as the month settles.
    expect([enough, less, signing].map((x) => answer(x, b.fund(x, 'capitalize', first.amount)) === null)).toEqual([true, true, false]);
  });
});

describe('the insurer month by month', () => {
  it('has orders open as its page says and sums that add up, from its setup over a storm under cover to its last claim', () => {
    const s = stormy.open(), seen = new Set<string>(), go = (months = 1) => { for (let i = 0; i < months; i++) { play(s, 1, stormy); seen.add(probe(s, stormy).stage); } };
    probe(s, stormy);
    stormy.sign(s, stormy.bounds(s, {}, { invest: { share: 0.8, own: 0.5, other: 0.4, months: 24 } }));
    expect(probe(s, stormy).closed).toMatch(/signed this month already/);
    stormy.sign(s, stormy.fund(s, 'capitalize', 400_000_000));
    go(4);
    // What the page proposes for cover is offered, and carried by the month as signed.
    const layer = need(viewOf(s, stormy).layer);
    expect(layer.worst).toBeGreaterThan(0);
    expect(layer.retention + layer.limit).toBeGreaterThanOrEqual(layer.worst);
    const offer = need(stormy.engine.insurerCover(s, 1, layer)[1]);
    expect(offer.basis).toBe(layer.basis);
    stormy.sign(s, { insurer: { id: 1, month: s.meta.monthIndex, cover: offer } });
    storms = { [s.meta.monthIndex]: [[layer.retention * 2, layer.retention * 3]] };
    go();
    const [storm] = viewOf(s, stormy).storms;
    // The first estimate alone is told, not what the storm will come to.
    expect(need(storm).first).toBeGreaterThan(layer.retention * 2);
    expect(JSON.stringify([viewOf(s, stormy), stormy.engine.businesses(s).cases[0]?.insurer])).not.toMatch(/"(luck|error|ultimate|booked)"/);
    go(14);
    const v = viewOf(s, stormy), flows = v.months.slice(-12);
    expect(need(v.months.at(-13)).force + flows.reduce((n, m) => n + m.renewed + m.won + m.placed - m.ended, 0)).toBe(need(v.months.at(-1)).force);
    expect(v.cover).toBeNull();
    stormy.sign(s, stormy.act(s, 'runoff', 1));
    expect(viewOf(s, stormy).closed).toMatch(/^Its closing is signed/);
    while (desk(s).completed === undefined) go();
    expect([...seen]).toEqual(expect.arrayContaining(['open', 'closing', 'over']));
  }, 60_000);
  it('tells of one its state takes over, and of what is left once the fund has it', () => {
    const s = b.writer({ ...terms, route: partner }, 2 * M, { premium: 8 * M }, { mode: 'manual' });
    play(s, 4);
    storms = { [s.meta.monthIndex]: [[12 * M, 12 * M]] };
    play(s);
    const v = probe(s);
    expect([v.stage, v.closed]).toEqual(['seized', expect.stringMatching(/taken it over/)]);
    expect(need(b.engine.businesses(s).cases[0]?.entity).distributionCeiling).toBe(0);
    while (desk(s).completed === undefined) play(s);
    expect([probe(s).stage, viewOf(s).estate]).toEqual(['over', last(s).estate]);
  });
  it('has room in the coming month as said before it is played, whoever decides, and appoints the agency it says it may', () => {
    const s = b.withAgency(b.writer());
    play(s, 2);
    for (const mode of ['manual', 'policy', 'delegated'] as const) {
      const v = viewOf(s), patch: DecisionPatch = { insurer: { id: 1, month: s.meta.monthIndex, policy: { ...need(v.handed)[mode], writing: { price: 'discount', premium: 9 * M, utilization: 0.9 } } } };
      const ahead = need(b.engine.monthAhead(s, 1, patch).month?.insurer);
      b.sign(s, patch); play(s);
      expect([ahead.reason, ahead.work?.price, ahead.work?.cause, ahead.work?.room]).toEqual([last(s).reason, work(s).price, work(s).cause, work(s).room]);
      expect(viewOf(s).policy?.mode).toBe(mode);
    }
    const [agency] = viewOf(s).agencies;
    expect(agency).toMatchObject({ id: agencyDesk(s).id, share: 0, why: null });
    b.sign(s, b.appoint(s, 0.4)); play(s, 9);
    expect(viewOf(s).agencies[0]).toMatchObject({ share: 0.4, why: null });
    expect(viewOf(s).months.reduce((n, m) => n + m.placed, 0)).toBeGreaterThan(0);
    probe(s);
    b.sign(s, b.appoint(s, 0)); play(s);
    expect(answer(s, b.appoint(s, 0))).toBe(viewOf(s).agencies[0]?.share === 0 && desk(s).appointment ? null : 'No agency is appointed, so there is no appointment to end.');
  });
  it('stops for want of its review, says why, and files for a new license once the old one is out, as the game takes it', () => {
    const s = b.open({ ...terms, insurer: { ...need(terms.insurer), expires: 40 } }), seen = new Set<string>();
    for (let k = 0; k < 24 && s.meta.monthIndex < 60; k++) {
      const { license, stage } = probe(s), patch = { business: { action: 'relicense', id: 1, month: s.meta.monthIndex, evidence: license.evidence } } as unknown as DecisionPatch;
      expect(b.engine.submitDecisions({ ...s }, patch).ok).toBe(license.open);
      expect(license.open).toBe(license.why === null);
      seen.add(`${stage} ${license.why ?? 'open'}`);
      if (license.open) {
        b.sign(s, patch);
        const filed = need(line(s, 1).relicensing?.at(-1));
        expect([filed.due, Math.round(filed.cost * 100 * (1 + bankConfig.opex.annualGrowth) ** (s.meta.monthIndex / 12)), filed.evidence.expires]).toEqual([license.due, license.cost, s.meta.monthIndex + launchTerms.agreementMonths]);
      }
      play(s);
    }
    expect([...seen]).toEqual(expect.arrayContaining(['open valid', 'stopped open', 'stopped waiting']));
  });
  it('may be given what it lacks while it winds down, to the cent and no more, and is then short of nothing it was short of', () => {
    const s = b.writer({ ...terms, route: partner }, 2 * M, { premium: 8 * M }, { mode: 'manual' });
    play(s, 4);
    expect(viewOf(s).owner).toMatchObject({ lacks: 0, winding: false, busy: false, why: null });
    b.sign(s, b.act(s, 'runoff', 1)); play(s);
    expect(viewOf(s).owner).toMatchObject({ lacks: 0, winding: true, why: expect.any(String) as string });
    const { surplus, required } = need(need(b.engine.businesses(s).cases[0]?.insurer).statutory);
    storms = { [s.meta.monthIndex]: [[surplus - required + 0.5 * M, surplus - required + 0.5 * M]] };
    play(s);
    const { owner } = viewOf(s);
    expect(viewOf(s).stage).toBe('closing');
    expect(owner.lacks).toBeGreaterThan(0);
    expect(owner.why).toBeNull();
    expect([answer(s, b.fund(s, 'capitalize', owner.lacks)), answer(s, b.fund(s, 'capitalize', owner.lacks + 1)) === null]).toEqual([null, false]);
    const none = b.engine.load(b.engine.save(s));
    b.sign(s, b.fund(s, 'capitalize', owner.lacks));
    expect(viewOf(s).owner.busy).toBe(true);
    play(s); play(none);
    const excess = (x: GameState) => need(need(b.engine.businesses(x).cases[0]?.insurer).statutory).excess;
    expect(excess(s) - excess(none)).toBe(owner.lacks);
  });
  it('takes the most the page says may go home, keeps the margin, and takes no cent more', () => {
    const s = b.writer(undefined, undefined, {}, { mode: 'manual', margin: 1 });
    play(s, 3);
    const home = () => need(b.engine.businesses(s).cases[0]?.entity);
    expect(home().distributionCeiling).toBe(0);
    expect(home().distributionBar).toBeTruthy();
    // Wound down, all it has left may go.
    b.sign(s, b.act(s, 'runoff', 1));
    while (desk(s).completed === undefined || home().distributionCeiling === 0) play(s);
    const most = home().distributionCeiling;
    expect([answer(s, b.fund(s, 'distribute', most + 1, 1)) === null, answer(s, b.fund(s, 'distribute', most, 1))]).toEqual([false, null]);
  });
});
