import { bankConfig, communityUiFrom, processingUiFrom } from '@denovo/config';
import { beforeAll, describe, expect, it } from 'vitest';
import type { CommunityDeskView, DecisionPatch, GameState, ProcessingView } from '../src/index';
import { ask, bench as communityBench, company, need, sub, take, terms } from '../bin/community';
import { ask as askProcessor, bench as processingBench, QUIET } from '../bin/data-services';

/** Community development and processing for other banks as their screens read them (Stage 35, E12): each figure is the desk's own record, each reason that of the order itself, what a closing drops is told, and the guidance reads its figures from the config. */
const c = communityBench(), p = processingBench();
const saves = new Map<string, Uint8Array>();
const deskOf = (s: GameState) => need(c.engine.familyView(s, need(s.entityBooks?.communities?.[0]).id)) as CommunityDeskView, processor = (s: GameState) => need(p.engine.familyView(s, need(s.entityBooks?.dataServices?.[0]).id)) as ProcessingView;
const why = (s: GameState, patch: DecisionPatch, by: { readonly submitDecisions: typeof c.engine.submitDecisions } = c.engine) => by.submitDecisions({ ...s }, patch).issues[0]?.reason ?? null;
beforeAll(() => {
  saves.set('desk', c.engine.save(c.working(terms)));
  saves.set('cdc', c.engine.save(c.working(sub, 250_000_000)));
  saves.set('cdcCompany', c.engine.save(c.working(company, 250_000_000)));
  saves.set('processing', p.engine.save(p.working()));
}, 110_000);
const open = (name: string) => (name === 'processing' ? p.engine : c.engine).load(need(saves.get(name)));

describe('community development', () => {
  it('tells its limit, its holdings and its months as the desk has them, and reading changes nothing', () => {
    for (const name of ['desk', 'cdc', 'cdcCompany']) {
      const s = open(name), [loan] = ask(s, [{ kind: 'loan', amount: 50_000_000, draws: 4 }, { kind: 'deposit' }]), before = c.engine.hash(s), first = deskOf(s);
      expect(c.engine.hash(s)).toBe(before);
      expect(first.offers.map((one) => [one.kind, one.part])).toEqual([['loan', 50_000_000], ['deposit', 25_000_000]]);
      expect([Math.round(need(first.offers[0]).over * 1e4), first.holder]).toEqual([75, name === 'desk' ? 'bank' : name === 'cdc' ? 'bankSub' : 'parentSub']);
      expect(first.limit.binds).toBe(name !== 'cdcCompany');
      c.send(s, { takes: [take(need(loan))] });
      const v = deskOf(s), [held] = v.holdings;
      expect(held).toMatchObject({ kind: 'loan', amount: 50_000_000, balance: 12_500_000, unfunded: 37_500_000, next: { month: s.meta.monthIndex + 2, amount: 12_500_000 } });
      expect(v.limit.total).toBe(name === 'desk' ? 50_000_000 : name === 'cdc' ? v.limit.within : 0);
      let stock = 0;
      for (const m of v.months) {
        const { record: r } = m, { work } = r;
        expect(r.stock).toBe(stock + r.lent + r.placed + r.drawn + r.invested - work.principal - work.returned - work.chargedOff - work.lost - work.impaired - work.amortized);
        expect(m.result).toBe(m.interest - m.losses - m.costs);
        stock = r.stock;
      }
    }
  }, 60_000);
  it('reads the paper of a tax credit fund, and adds up what the shares held should still bring to the last dollar', () => {
    const s = open('desk'), at = s.meta.monthIndex;
    ask(s, [{ kind: 'nmtc', fund: { price: 0.8, service: 1, paper: null } }]);
    expect(deskOf(s).offers[0]?.fund).toMatchObject({ fault: 'No evidence of an allocation', credits: 0, paper: null });
    const [homes] = ask(s, [{ kind: 'lihtc' }]);
    expect(deskOf(s).offers[0]?.fund).toMatchObject({ fault: '', credits: Math.round(50_000_000 / 0.84), losses: 50_000_000 });
    c.send(s, { takes: [take(need(homes))] });
    const held = deskOf(s), [share] = held.holdings, sum = (f: (row: CommunityDeskView['ahead'][number]) => number) => held.ahead.reduce((n, row) => n + f(row), 0);
    expect([sum((row) => row.credits), sum((row) => row.losses)]).toEqual([share?.fund?.credits, share?.fund?.losses]);
    expect([share?.fund?.service, share?.next]).toEqual([at + 12, { month: at + 3, amount: 12_500_000 }]);
  });
  it('says why an order is refused, what a closing drops, and what found too little room', () => {
    const s = open('desk'), at = s.meta.monthIndex, [one] = ask(s, [{ amount: 250_000_000 }, { amount: 250_000_000 }]), offer = take(need(one)), id = 1, order = (rest: object): DecisionPatch => ({ community: { id, month: at, ...rest } });
    expect(why(s, order({ takes: [{ ...offer, rate: 0.09 }] }))).toBe('Offer withdrawn or changed');
    expect(why(s, { community: { id, month: at + 1, takes: [offer] } })).toMatch(/^The order was made out for another month/);
    expect(why(s, order({ renew: { source: 'Another', expires: 400, accepted: true } }))).toMatch(/network it is with/);
    expect(why(s, order({ renew: { source: 'Example network', expires: 20, accepted: true } }))).toMatch(/run longer/);
    const small = structuredClone(s);
    (small.bank.capital as { totalCapital: number }).totalCapital = 1_000_000_000;
    expect(why(small, order({ takes: [offer] }))).toBe('Public welfare limit');
    // Signed, and the business closed in the same month: the page says that the order comes to nothing, and so it does.
    c.sign(s, order({ takes: [offer] }));
    expect(deskOf(s)).toMatchObject({ dropped: 0, closed: expect.stringMatching(/^An order of its own is signed/) as string });
    c.sign(s, c.act(s, 'runoff'));
    expect(deskOf(s).dropped).toBe(1);
    c.play(s);
    expect(deskOf(s)).toMatchObject({ dropped: 0, holdings: [], winding: true, closed: 'It is winding down, and takes no order of its own any more.' });
  });
  it('gives its guidance in the figures of the config: one changed changes the text, there and on the page', () => {
    const told = (config: typeof bankConfig) => { const b = communityBench(config), s = b.open(); return (need(b.engine.businesses(s).cases[0]) as unknown as { community: { guidance: string } }).community.guidance; };
    const usual = told(bankConfig), other: typeof bankConfig = { ...bankConfig, community: { ...bankConfig.community, limit: 0.12 }, taxCredits: { ...bankConfig.taxCredits, limit: 0.6, forward: 15 } };
    for (const text of ['over ten years', 'on seven yearly dates', 'up to 75% of the bank’s federal tax', 'carried for 20 years', 'may not pass 15%', 'in four draws, one every three months']) expect(usual).toContain(text);
    const changed = told(other);
    for (const text of ['up to 60% of the bank’s federal tax', 'carried for 15 years', 'may not pass 12%']) expect(changed).toContain(text);
    expect(communityUiFrom(other).how.bank.map((one) => one.says).join(' ')).toMatch(/may not pass 12%.*up to 60%.*for 15 years/);
    expect(processingUiFrom({ ...bankConfig, dataServices: { ...bankConfig.dataServices, notice: 8 } }).how.map((one) => one.says).join(' ')).toContain('eight months');
  }, 60_000);
});

describe('processing for other banks', () => {
  it('tells contracts, clients, room and the bank’s charge as the desk has them', () => {
    const s = open('processing');
    askProcessor(s, { accounts: 12_900 }, { accounts: 85_200 }, { accounts: 33_600 });
    const before = p.engine.hash(s), v = processor(s);
    expect(p.engine.hash(s)).toBe(before);
    expect(v.requests.map((one) => [one.paper.accounts, one.fits, one.months])).toEqual([[12_900, true, 6], [85_200, true, 9], [33_600, true, 7]]);
    const { affiliate: a } = v;
    expect(a.billed).toBe(Math.min(a.most, Math.max(a.market, a.raised, a.cost)));
    const [first] = v.requests, order = (rest: object): DecisionPatch => ({ dataServices: { id: v.id, month: s.meta.monthIndex, ...rest } });
    expect(why(s, order({ signs: v.requests.map((one) => one.paper) }), p.engine)).toBe('Platform capacity');
    expect(why(s, order({ signs: [{ ...need(first).paper, price: 1 }] }), p.engine)).toBe('Offer withdrawn or changed');
    expect(why(s, order({ stop: [99] }), p.engine)).toMatch(/no longer served/);
    const patch = order({ signs: [need(first).paper] }), told = need(p.engine.monthAhead(s, v.id, patch).month).dataServices;
    p.sign(s, patch);
    p.play(s);
    const after = processor(s), last = need(after.months.at(-1));
    expect(last.record.signs).toEqual(told?.signs);
    expect(after.clients).toMatchObject([{ stands: 'converting', accounts: 12_900, held: need(first).paper.deposit }]);
    expect([after.platform.spoken, last.result]).toEqual([12_900, last.clients - last.costs - last.charge]);
    for (const { record: r } of after.months) expect(r.volume.opening + r.volume.arrived + r.volume.grown - r.volume.departed).toBe(r.accounts);
  });
  it('tells that a contract signed before a closing of the same month comes to nothing', () => {
    const s = open('processing');
    askProcessor(s, { accounts: 5_300 });
    const { id, requests: [asked] } = processor(s);
    p.sign(s, { dataServices: { id, month: s.meta.monthIndex, signs: [need(asked).paper] } });
    expect(processor(s).dropped).toBe(0);
    p.sign(s, { business: { id, month: s.meta.monthIndex, action: 'runoff' } });
    expect(processor(s).dropped).toBe(1);
    p.play(s);
    expect(processor(s)).toMatchObject({ dropped: 0, winding: true, clients: [] });
  });
  it('tells what too few people leave undone, and when enough of them would have it done, as the game then plays it', () => {
    const b = processingBench(QUIET), s = b.working(), at = () => s.meta.monthIndex, view = (game: GameState) => need(b.engine.familyView(game, need(game.entityBooks?.dataServices?.[0]).id)) as ProcessingView;
    askProcessor(s, { accounts: 5_300 }, { accounts: 12_900 });
    expect(view(s).short).toBeNull();
    const { id, requests } = view(s), manual = { mode: 'manual' as const, people: 2, most: 2, steps: 0 };
    b.sign(s, { dataServices: { id, month: at(), signs: requests.map((one) => one.paper), policy: manual } });
    b.play(s);
    const { short, team } = view(s), enough = b.engine.load(b.engine.save(s));
    expect(short).toMatchObject({ people: 2, needs: team.needs, stuck: 1, waits: null });
    b.sign(enough, { dataServices: { id, month: enough.meta.monthIndex, policy: { ...manual, people: team.needs, most: team.needs } } });
    b.play(enough);
    expect(view(enough).short).toBeNull();
    for (let month = 0; month < 24; month++) b.play(enough);
    const first = need(view(enough).months.find((one) => one.record.volume.arrived > 0 && one.record.accounts > 12_900)).record.month;
    expect(first).toBe(short?.served);
    b.play(s, 24);
    expect(view(s).clients.map((one) => one.stands).sort()).toEqual(['converting', 'live']);
  }, 60_000);
});
