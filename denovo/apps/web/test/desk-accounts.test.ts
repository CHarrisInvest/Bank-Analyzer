import { bankConfig, communityUi, processingUi } from '@denovo/config';
import { createEngine } from '../../../packages/sim/src/index';
import type { AgencyView, ClientMonth, CommunityDeskView, DecisionPatch, GameState, GuaranteedView, MortgageView, ProcessingView, ServicingView, TrustView, WealthView } from '@denovo/sim';
import { describe, expect, it } from 'vitest';
import * as communityBin from '../../../packages/sim/bin/community';
import { ask as askProcessor, bench as processingBench } from '../../../packages/sim/bin/data-services';
import { openDealer } from '../../../packages/sim/bin/dealer';
import { openAgency } from '../../../packages/sim/bin/agency';
import * as small from '../../../packages/sim/bin/sba';
import * as homes from '../../../packages/sim/bin/servicing';
import { engine as desks, play, sign as signDesk } from '../../../packages/sim/bin/treasury';
import { attach, openTrust } from '../../../packages/sim/bin/trust';
import { openBroker } from '../../../packages/sim/bin/brokerage';
import { openWealth, partner } from '../../../packages/sim/bin/wealth';
import { mandate } from '../../../packages/sim/bin/agency';
import { endedIn } from '../../../packages/sim/src/businesses/companies';
import { unpack } from '../../../packages/sim/src/businesses/profit';
import { classTotal } from '../../../packages/sim/src/bank/measures';
import { businessPeople, headOfficePeople } from '../../../packages/sim/src/game/operations';
import { premiumRows } from '../src/screens/businesses/family/agency-words';
import { flowRows, monthRows, short } from '../src/screens/businesses/family/clients-words';
import { figureRows as communityFigures, limitRows, moveRows } from '../src/screens/businesses/family/community-words';
import * as lending from '../src/screens/businesses/family/lending-words';
import { chargeRows, figureRows as processingFigures, volumeRows } from '../src/screens/businesses/family/processing-words';
import { recordTexts } from '../src/screens/businesses/family/wealth-words';
import type { FamilyFigure } from '../src/screens/businesses/FamilyFigures';

/**
 * The figures of the pages of trust, wealth, the dealer, the agencies, the lending lines, community development and processing
 * (Stage 35, part E, correction round 1), set beside the accounts: what each page has left before tax is what the group's own books
 * have of the line, month by month, at work and closing, to the cent; and its lines add up to it.
 */
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
type Bench = Pick<typeof desks, 'catalog' | 'familyView' | 'submitDecisions' | 'hash'>;
type Played = readonly [engine: Bench, state: GameState, id: number, play: (s: GameState, months: number) => unknown];
const community = communityBin.bench(), processor = processingBench();
const last = (s: GameState) => need(s.businesses.cases.at(-1)).id, turn = (b: { readonly play: (s: GameState, n?: number) => unknown }) => (s: GameState, n: number) => b.play(s, n);
const desk = (make: () => GameState, months: number) => (): Played => { const s = make(); play(s, months); return [desks, s, 1, play]; };
const holding = (terms: Parameters<typeof community.working>[0], capital?: number) => (): Played => {
  const s = capital === undefined ? community.working(terms) : community.working(terms, capital);
  const [loan] = communityBin.ask(s, [{ kind: 'loan', amount: 25_000_000 }]);
  community.send(s, { takes: [communityBin.take(need(loan))] });
  community.play(s, 3);
  return [community.engine, s, last(s), turn(community)];
};
const GAMES: Record<string, () => Played> = {
  trust: desk(() => { const s = openTrust(); attach(s, 'estate'); attach(s, 'collective'); return s; }, 3), networking: desk(() => openWealth('networking'), 6), program: desk(() => openBroker(), 9), privateBanking: desk(() => openWealth(), 8), ria: desk(() => openWealth('ria'), 6),
  brokerDealer: desk(() => openDealer(), 8), agency: desk(() => openAgency(), 14), outside: desk(() => openAgency(mandate, partner), 6),
  mortgage: () => { const s = homes.funded(); homes.play(s, 9); return [homes.engine, s, 1, homes.play]; }, servicing: () => { const s = homes.funded(); homes.play(s, 9); return [homes.engine, s, 2, homes.play]; }, fair: () => { const s = homes.funded(true, true); homes.play(s, 9); return [homes.engine, s, 2, homes.play]; },
  sba: () => { const s = small.launch(); small.play(s, 9); return [small.engine, s, 1, small.play]; },
  communityDesk: holding(communityBin.terms), cdc: holding(communityBin.sub, 250_000_000), cdcCompany: holding(communityBin.company, 250_000_000),
  processing: () => {
    const s = processor.working(); askProcessor(s, { accounts: 12_900 });
    const view = need(processor.engine.familyView(s, last(s))) as ProcessingView;
    processor.sign(s, { dataServices: { id: view.id, month: s.meta.monthIndex, signs: [need(view.requests[0]).paper] } });
    processor.play(s, 14);
    return [processor.engine, s, last(s), turn(processor)];
  },
};
const order = (id: number, s: GameState) => ({ id, month: s.meta.monthIndex });
type Row = ReturnType<typeof unpack>[number];
/** What the books have of a business by itself in a month; and of a line whose loans stay with the bank, the same without their interest and losses. */
const own = (rows: readonly Row[]) => rows.reduce((n, r) => n + r.interestIncome - r.interestExpense + r.noninterestIncome + r.securitiesGains - r.provision - r.noninterestExpense, 0);
const fees = (rows: readonly Row[]) => rows.reduce((n, r) => n + r.noninterestIncome - r.noninterestExpense, 0);
const text = (rows: readonly FamilyFigure[], id = 'result') => { const row = need(rows.find((one) => one.id === id)); return [row.last, row.year]; };
type View = TrustView | WealthView | AgencyView | MortgageView | ServicingView | GuaranteedView | CommunityDeskView | ProcessingView;
/** The row the page shows, and the exact results behind it. */
function shown(view: View): { readonly rows: readonly FamilyFigure[]; readonly results: readonly { readonly month: number; readonly result: number }[] } {
  const months = view.months.map((m) => ({ month: 'month' in m ? m.month : m.record.month, result: m.result }));
  if (view.family === 'mortgage') return { rows: lending.mortgageFigures(view.months), results: months };
  if (view.family === 'servicing') return { rows: lending.servicingFigures(view.months), results: months };
  if (view.family === 'guaranteed') return { rows: lending.guaranteedFigures(view.months), results: months };
  if (view.family === 'community') return { rows: communityFigures(view.months), results: months };
  if (view.family === 'processing') return { rows: processingFigures(view.months), results: months };
  return { rows: monthRows(view.months), results: months };
}
/** What the page leaves out by its own words, or tells in another month: advertising, which stands on the bank's own line and on no company's; and interest on loans that wait for their buyer, told as they are sold. */
function apart(s: GameState, id: number, month: number): number {
  const own = s.entityBooks?.services?.desks.find((d) => d.id === id && d.bank), h = own?.history.find((one) => one.month === month), m = s.mortgages?.find((d) => d.id === id)?.history.find((one) => one.month === month);
  return ((h?.trust ?? h?.wealth ?? h?.agency)?.inputs.media ?? 0) - (m ? m.accrued - m.interest : 0);
}

describe('what a page has left before tax', () => {
  it.each(Object.keys(GAMES))('is what the books have of the line, at work and closing, and its row says so: %s', (name) => {
    const [engine, s, id, on] = need(GAMES[name])(), line = need(s.businesses.cases.find((one) => one.id === id)).terms.line;
    const view = () => need(engine.familyView(s, id)) as View;
    const books = (month: number) => { const rows = unpack(engine.catalog, need(s.management.history[month])); return line === 'sba' ? fees(rows.filter((r) => r.line === line)) : own(rows.filter((r) => r.line === line && (r.entity > 2 || line === 'mortgage' || r.product === `business.${String(id)}`))); };
    const check = () => {
      const { rows, results } = shown(view()), year = results.slice(-12), told = (month: number) => books(month) + apart(s, id, month);
      for (const { month, result } of results) expect([month, result]).toEqual([month, told(month) + (setup(month) ?? 0)]);
      expect(text(rows)).toEqual([short(need(year.at(-1)).result || 0), short(year.reduce((n, one) => n + told(one.month) + (setup(one.month) ?? 0), 0) || 0)]);
    };
    // The setup of a service is paid as it is ordered and stands on the department's line; the page's note names what it leaves out.
    const setup = (month: number) => (line === 'trust' ? s.businesses.cases.filter((one) => one.id !== id && need(s.entityBooks?.services?.desks[0]).fiduciary?.some((f) => f.id === one.id && f.paid === month)).length * 100_000 : 0);
    check();
    const at = s.meta.monthIndex;
    let handed = false;
    expect(engine.submitDecisions(s, { business: { action: 'runoff', ...order(id, s) } })).toMatchObject({ ok: true });
    on(s, 1);
    for (let month = 0; month < 7; month++) {
      const v = view();
      // Those who are left are handed on, at the price the page names.
      if (month >= 3 && !handed && 'handing' in v && v.handing !== null && typeof v.handing === 'object' && v.handing.why === null) {
        const { key, cost, clients } = v.handing;
        // For everybody who is left, a part of one counted as one; at the usual price of winning one.
        expect([clients, cost]).toEqual([need((v.months as readonly ClientMonth[]).at(-1)).clients, Math.ceil(clients) * (key === 'agencyTransfer' ? bankConfig.agency.study.replacement : bankConfig.trust.referralCost)]);
        expect(clients % 1).not.toBe(0);
        handed = true;
        signDesk(s, { [key]: { action: 'transfer', ...order(id, s), counterparty: 'Another company', cost, clientConsent: true, successorQualified: true } });
        on(s, 1);
        expect(need(s.entityBooks?.services?.desks.find((d) => d.id === id)?.history.at(-1)).handoff?.cost).toBe(cost);
      } else on(s, 1);
      check();
    }
    if (['trust', 'privateBanking', 'agency', 'outside'].includes(name)) expect(handed).toBe(true);
    // Up to the month last closed, or to its own last one where it is over by then; and the books have nothing of it after that.
    const ended = endedIn(s, { id });
    expect(s.meta.monthIndex).toBeGreaterThan(at + 6);
    expect(need(shown(view()).results.at(-1)).month).toBe(ended ?? s.meta.monthIndex - 1);
    for (let month = (ended ?? s.meta.monthIndex) + 1; month < s.meta.monthIndex; month++) expect([month, books(month)]).toEqual([month, 0]);
  }, 60_000);
});

/** Dollars as a line writes them: small whole ones, so that no figure is rounded. */
const dollars = (value: string) => Number(value.replace('−', '-').replace(/[$,+]/g, ''));
/** Every line of a table but the sums and those of `beside` adds up to `to`, in both spans. */
function addsUp(rows: readonly FamilyFigure[], to: string, beside: readonly string[] = []) {
  for (const span of ['last', 'year'] as const) expect(rows.filter((row) => row.id !== to && !beside.includes(row.id)).reduce((n, row) => n + dollars(row[span]), 0), `${to} ${span}`).toBe(dollars(need(rows.find((row) => row.id === to))[span]));
}
const d = (n: number) => n * 100;
/** A record of a desk with a small figure of its own in every field a page reads. */
const record = (fields: Readonly<Record<string, number>>) => Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, d(value)]));

describe('the lines of a page', () => {
  it('add up, each with its sign: clients’ assets, their months and the premium of an agency', () => {
    const last = { opening: d(500), joined: d(40), added: d(7), paid: d(3), withdrawn: d(11), left: d(23), spent: d(2), market: d(-5), ending: d(503) };
    addsUp(flowRows({ last, year: { ...last, opening: d(400), joined: d(140) } }), 'ending');
    const premium = { opening: d(300), placed: d(80), expired: d(33), cancelled: d(9), handed: d(4), ending: d(334) };
    addsUp(premiumRows({ last: premium, year: { ...premium, opening: d(290), placed: d(90) } }), 'ending');
    expect(text(premiumRows({ last: premium, year: premium }), 'cancelled')).toEqual(['−$9', '−$9']);
    const month: ClientMonth = { month: 20, clients: 4, won: 1, lost: 1, held: 0, billed: d(90), kept: d(70), people: d(31), office: d(12), work: d(5), lending: d(-3), result: d(19) };
    addsUp(monthRows([month, { ...month, month: 21 }]), 'result', ['clients', 'won', 'lost', 'billed']);
  });
  it('add up, each with its sign: loans made, sold and serviced', () => {
    const months = (one: object) => [{ record: { month: 20, ...one }, income: 0, costs: 0, result: 0 }] as never;
    const home = record({ due: 200, fallout: 21, closed: 130, bought: 49, gain: 61, marked: 7, tba: 5, interest: 13, loss: 3, partner: 11, commission: 9, variable: 8, expense: 29, applications: 400, locked: 90, capacityLost: 17, hfi: 6, hfs: 170, delivered: 150 });
    addsUp(lending.mortgageFigures(months(home)), 'result');
    addsUp(lending.mortgageLoans(months({ ...home, channel: 'retail', reason: '' })), 'made', ['applications', 'promised', 'lost', 'kept', 'forSale', 'sold']);
    const kept = record({ beginning: 900, added: 50, external: 20, scheduled: 13, prepaid: 31, defaults: 4, transferred: 6, stock: 916, right: 61, initial: 9, amortization: 5, impairment: 3, mark: 2, advances: 40, advanced: 14, recovered: 8, writtenOff: 1, fees: 33, contractFees: 12, float: 7, ancillary: 3, loss: 5, variable: 10, partner: 6, penalty: 2, exitCost: 4, cost: 37 });
    addsUp(lending.servicedLoans(months(kept)), 'ending');
    addsUp(lending.rightsRows(months(kept)), 'ending');
    addsUp(lending.advanceRows(months(kept)), 'ending');
    addsUp(lending.servicingFigures(months(kept)), 'result');
    const covered = record({ opening: 700, sold: 60, scheduled: 11, prepaid: 17, defaulted: 5, transferred: 3, stock: 724, gain: 44, servicing: 15, amortization: 6, annualFee: 4, partner: 9, exitCost: 7, cost: 38 });
    addsUp(lending.soldRows(months(covered)), 'ending');
    addsUp(lending.guaranteedFigures(months(covered)), 'result');
    expect(text(lending.guaranteedFigures(months(covered)), 'yearly')).toEqual(['−$4', '−$4']);
  });
  it('add up, each with its sign: community development, its limit and the accounts of a processor', () => {
    const work = record({ principal: 12, returned: 7, chargedOff: 5, lost: 3, impaired: 2, amortized: 4 });
    const month = { record: { month: 20, ...record({ stock: 300, lent: 40, placed: 21, drawn: 9, invested: 8 }), work }, interest: d(33), losses: d(10), costs: d(18), result: d(5), saved: d(6), shares: d(-4) };
    addsUp(moveRows([month] as never), 'ending');
    addsUp(communityFigures([month] as never), 'result', ['saved', 'shares']);
    // What the corporation holds takes from the limit as the bank's own desk does, and so does what is chosen.
    const rows = limitRows({ holder: 'bank', limit: { cap: d(900), direct: d(100), within: d(250), total: d(350), room: d(550), share: 0.15, binds: true } }, d(50));
    expect(rows.map((row) => [row.name, row.amount])).toEqual([[communityUi.limit.cap.name, '$900'], [communityUi.limit.direct.name, '−$100'], [communityUi.limit.within.name, '−$250'], [communityUi.limit.chosen.name, '−$50'], [communityUi.limit.room.name, '$500']]);
    const costs = record({ payroll: 41, severance: 3, platform: 12, service: 9, conversion: 5, repair: 2, setup: 6, termination: 4 });
    const served = { record: { costs, lost: d(8), served: 10, gross: d(300), credit: d(7), accounts: 940, queue: 30, volume: { opening: 900, arrived: 60, grown: 5, departed: 25 } }, clients: d(293), costs: 0, charge: d(17), result: d(293 - 82 - 8 - 17) };
    addsUp(processingFigures([served] as never), 'result', ['each']);
    addsUp(volumeRows([served] as never), 'ending', ['waited']);
  });
});

describe('figures a page tells beside its accounts', () => {
  const sba = () => { const s = small.launch(); small.play(s, 24); return s; };
  it('has the net worth of an issuer from the balance sheet, and the loans servicing can carry as its month has them', () => {
    const s = homes.funded(), rights = () => need(homes.engine.familyView(s, 2)) as ServicingView;
    // Its people are not at full pace at once: a longer way there than the example's, so that it is seen.
    const loose = createEngine(bankConfig, { checkInvariants: false });
    (need(s.businesses.cases[1]).terms.route as { rampMonths: number }).rampMonths = 6;
    loose.advance(s, { target: { months: 3 }, stopOn: [] });
    const seen = new Set<number>();
    for (let month = 0; month < 6; month++) {
      const told = rights().carries;
      loose.advance(s, { target: { months: 1 }, stopOn: [] });
      expect(need(s.entityBooks?.servicing?.[0]?.history.at(-1)).capacity).toBe(told);
      seen.add(told);
    }
    expect([...seen].filter((n) => n > 0).length).toBeGreaterThan(1);
    const b = need(s.businesses.cases[0]), as = structuredClone(s);
    (need(as.businesses.cases[0]).terms as { mortgage: object }).mortgage = { ...b.terms.mortgage, agency: 'ginnie' };
    const { issuer } = need(homes.engine.familyView(as, 1)) as MortgageView, all = (of: 'asset' | 'liability') => classTotal(homes.engine.catalog, as.bank.ledger.balances, of);
    expect(issuer?.has).toBe(all('asset') - all('liability'));
    expect(issuer?.has).toBeGreaterThan(0);
    expect(issuer?.needs).toBeGreaterThanOrEqual(bankConfig.mortgage.issuerBase);
  });
  it('has what an issuer must be worth grow with all it has issued, sold with the servicing and without', () => {
    // A bank that makes government loans in its stand-in markets, and issues securities on them itself.
    const e = createEngine({ ...bankConfig, standin: { ...bankConfig.standin, loans: { ...bankConfig.standin.loans, annualDemandShareOfDeposits: { res_fha_va: 0.1 } } } }, { checkInvariants: true });
    const s = e.newGame(homes.setup), at = () => s.meta.monthIndex, on = (months = 1) => e.advance(s, { target: { months }, stopOn: [] }), order = (patch: DecisionPatch) => { expect(e.submitDecisions(s, patch), JSON.stringify(patch)).toMatchObject({ ok: true }); };
    const route = { mode: 'build', producers: 2, rampMonths: 1, platformCents: 0 } as const, commit = (id: number) => ({ month: at(), id, action: 'commit' as const, amount: 0 });
    order({ approvals: ['fhaVaLender'] });
    on(5);
    order({ loanOffered: { res_fha_va: true }, modes: { mortgageSales: 'manual' }, business: { id: 1, month: at(), action: 'launch', terms: { line: 'mortgage', route, mortgage: { product: 'res_fha_va', agency: 'ginnie', rural: false } } } });
    on();
    order({ business: { id: 2, month: at(), action: 'launch', terms: { line: 'servicing', route, servicing: { government: true, fairValue: false } } } });
    on(10);
    order({ business: { id: 1, month: at(), action: 'renew' } });
    on();
    order({ business: { id: 2, month: at(), action: 'renew' }, entityOrders: [commit(1)], loanSales: { mortgageShare: { res_fha_va: 1 } } });
    on();
    order({ entityOrders: [commit(2)], mortgage: { id: 1, month: at(), policy: { channel: 'retail', hedge: 1, limit: 640_000_000, processors: 2, execution: 'ginnie' } } });
    on();
    const seen = { sold: 0, kept: 0, both: 0 }, { issuerBase, issuerShare } = bankConfig.mortgage;
    for (let month = 0; month < 16; month++) {
      // First its loans go with their servicing, and later without: some of each are then out at once.
      if (month === 6) order({ servicing: { id: 2, month: at(), policy: { retain: true, limit: 640_000_000, utilization: 1 } } });
      on();
      // Each by the last close of its own desk: the pools it still answers for, and the government loans it services.
      const sold = need(s.mortgages?.[0]?.history.at(-1)).exposure, kept = need(s.entityBooks?.servicing?.[0]?.history.at(-1)).stock, { issuer } = need(e.familyView(s, 1)) as MortgageView;
      expect(issuer?.needs).toBe(issuerBase + Math.round(issuerShare * (sold + kept)));
      seen.sold += Number(sold > 0); seen.kept += Number(kept > 0); seen.both += Number(sold > 0 && kept > 0);
    }
    expect(Math.min(seen.sold, seen.kept, seen.both)).toBeGreaterThan(0);
  });
  it('has the bank’s charge for a month made of the people lent at the price billed, and the platform', () => {
    const [engine, s, id] = need(GAMES.processing)(), view = need(engine.familyView(s, id)) as ProcessingView, { affiliate: a } = view;
    const row = (name: string) => dollars(need(chargeRows(view).find((one) => one.name === name)).amount) * 100, { billed, platform, total } = processingUi.charge;
    expect([a.lent > 0, row(platform.name) > 0]).toEqual([true, true]);
    // The people lent are told to the thousandth: that much of one is the most the two may differ by, and half a dollar for each figure written.
    expect(Math.abs(row(total.name) - row(platform.name) - a.lent * row(billed.name))).toBeLessThanOrEqual(a.billed / 1000 + 200);
    // And it is what the bank then books for the coming month.
    processor.play(s, 1);
    expect(need((need(engine.familyView(s, id)) as ProcessingView).months.at(-1)).charge).toBe(a.charge);
  });
  it('counts the bank’s record of guaranteed loans over its window and no longer', () => {
    const s = sba(), { history } = need(s.entityBooks?.sba?.[0]), view = need(small.engine.familyView(s, 1)) as GuaranteedView, count = (rows: typeof history) => rows.reduce((n, one) => n + one.files, 0);
    expect(history.length).toBeGreaterThan(bankConfig.sba.window);
    expect(view.track).toMatchObject({ files: count(history.slice(-12)), window: 12 });
    expect(view.track.files).toBeLessThan(count(history));
  });
  it('has the bank’s charge to a processor as the bank books it, and none of it in what clients pay', () => {
    const [engine, s, id] = need(GAMES.processing)(), view = need(engine.familyView(s, id)) as ProcessingView;
    for (const { record: { month }, charge, clients } of view.months) {
      const rows = unpack(engine.catalog, need(s.management.history[month])), books = (of: (r: Row) => boolean) => rows.filter((r) => r.line === 'processing' && of(r)).reduce((n, r) => n + r.noninterestIncome, 0);
      expect([charge, clients]).toEqual([books((r) => r.product === `affiliate.${String(id)}`), books((r) => r.entity > 2)]);
    }
    expect(view.months.some((one) => one.charge > 0 && one.clients > 0)).toBe(true);
  });
  it('says how much of a client’s sweep insurance still has room for', () => {
    const linked = { clients: 3, used: null, holds: 10_000_000, recorded: null, why: null };
    expect(recordTexts({ linked } as never).join(' ')).toContain(`$${((bankConfig.brokerage.cap - 10_000_000) / 100).toLocaleString('en-US')} of each one’s swept cash`);
    expect(recordTexts({ linked: { ...linked, holds: bankConfig.brokerage.cap } } as never).join(' ')).toContain('none of their swept cash is insured');
  });
  it('counts those who service loans among the people of the bank’s own lines and at its head office', () => {
    const s = homes.funded(), { catalog } = homes.engine;
    homes.play(s, 6);
    const seats = need(s.entityBooks?.servicing?.[0]?.history.at(-1)).seats, without = { ...s, entityBooks: { ...need(s.entityBooks), servicing: [] } };
    expect(seats).toBe(2);
    expect(businessPeople(s)).toContainEqual({ line: 'servicing', people: seats });
    expect(headOfficePeople(catalog, s) - headOfficePeople(catalog, without)).toBeCloseTo(seats, 9);
  });
  it('tells what tax credit funds saved in the bank’s tax, and not what they only carry forward', () => {
    for (const taxed of [false, true]) {
      const b = communityBin.bench(taxed ? communityBin.taxedConfig : undefined), s = b.working(communityBin.terms), [fund] = communityBin.ask(s, [{ kind: 'lihtc' }]);
      b.send(s, { takes: [communityBin.take(need(fund))] });
      b.play(s, 26);
      const id = need(s.entityBooks?.communities?.[0]).id, view = need(b.engine.familyView(s, id)) as CommunityDeskView, credits = need(s.bank.tax.credits);
      for (const { record: { month }, saved, shares } of view.months) expect(saved + shares).toBe(-unpack(b.engine.catalog, need(s.management.history[month])).filter((r) => r.product === `business.${String(id)}`).reduce((n, r) => n + r.incomeTax, 0) || 0);
      const sum = (f: (m: CommunityDeskView['months'][number]) => number) => view.months.reduce((n, m) => n + f(m), 0), earned = sum((m) => m.record.work.credits);
      expect([earned > 0, sum((m) => m.shares) < 0]).toEqual([true, true]);
      expect(view.carried?.carried).toBe(credits.rows.reduce((n, r) => n + r.earned - r.used - r.lost - r.expired - r.now, 0));
      if (taxed) expect(sum((m) => m.saved)).toBeGreaterThan(0);
      else expect([sum((m) => m.saved), view.carried]).toEqual([0, { carried: earned, counted: 0 }]);
    }
  }, 60_000);
});
