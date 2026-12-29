import { ENFORCEMENT_ACTIONS, authority, bankConfig, businessCommandSchema, businessesUi, launchTerms, type AuthorityProfile, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import type { GameState } from '../src/index';
import { economics as studyPool } from '../src/businesses/abs-economics';
import { studyIssues, studyMandates } from '../src/businesses/capital-markets-economics';
import { studyInsurer } from '../src/businesses/insurer-economics';
import { lineStudies, MEASURES } from '../src/businesses/line-studies';
import { exposure, profile } from '../src/businesses/powers';
import { NO_LOAN, proposedTerms } from '../src/businesses/proposed-terms';
import { study as studySwaps } from '../src/businesses/swap-economics';
import { study as studySyndications } from '../src/businesses/syndication-economics';
import { studyTitleCompany } from '../src/businesses/title-company-economics';
import { moduleStudy, treasuryStudy } from '../src/businesses/treasury-economics';
import { bench, last as lastIssue, need, partner as lead, terms as municipal } from '../bin/capital-markets';
import { companyBench } from '../bin/company-lines';
import { insurerBench, partner as leadInsurer, terms as insurer, last as lastPolicy } from '../bin/insurer';
import { stormAssets } from '../bin/insurer-market';
import { setup } from '../bin/servicing';
import { last as lastClosing, partner as office, sells, titleBench } from '../bin/title-company';

/** The catalog and the terms the game proposes (Stage 35, B1), over every line and every way into it. */
const b = companyBench(bankConfig, true, stormAssets(0.02, 0.01));
const { engine, c } = b;
/** A financial holding company of a national bank, in county markets, with money and good standing. */
const strong = b.opening();
const { profiles } = authority;
const lines = profiles.map((p) => [p.id, p] as const);
const catalog = engine.businessCatalog(strong);
const lineOf = (id: string, view = catalog) => need(view.lines.find((line) => line.id === id));
const copy = (s: GameState) => engine.load(engine.save(s));
/** What filings of these fees made in one month cost, cents: at the month's prices, rounded once and divided so that they add up (review 3.6). */
const atPrices = (fees: readonly number[], month: number) => { const through = (n: number) => Math.round(fees.slice(0, n).reduce((sum, fee) => sum + fee, 0) * 100 * (1 + bankConfig.opex.annualGrowth) ** (month / 12)); return fees.map((_, i) => through(i + 1) - through(i)); };

describe('the terms the game proposes', () => {
  it.each(lines)('pass the schema and are complete for each way into it: %s', (_, p) => {
    for (const mode of ['partner', 'build', 'liftout', 'buy'] as const) {
      const proposed = proposedTerms(c, strong, p, mode);
      expect(!!proposed).toBe(p.modes.includes(mode));
      if (!proposed) continue;
      const { terms, lacks } = proposed;
      expect(lacks).toBeNull();
      expect(terms).toMatchObject({ line: p.id, route: { mode } });
      const command = { action: 'launch' as const, id: strong.businesses.next, month: strong.meta.monthIndex, terms };
      expect(businessCommandSchema.safeParse(command).error?.issues ?? []).toEqual([]);
      // An outside company is a kind and a number, never a name a bank might have.
      const named = (value: unknown): string[] => (value && typeof value === 'object' ? Object.entries(value).flatMap(([key, x]) => (typeof x === 'string' && ['counterparty', 'seller', 'issuer', 'processor', 'network', 'trustee', 'rater', 'servicer', 'clearing', 'carrier', 'dealer', 'panel', 'company', 'source', 'insurer', 'licensor', 'name'].includes(key) ? [x] : named(x))) : []);
      expect(named(terms).filter((name) => !/^[A-Za-z ]+ ?1$/.test(name))).toEqual([]);
    }
  });

  it('are drawn up for the month and the prices of the day', () => {
    const later = copy(strong);
    b.play(later);
    const swap = (s: GameState) => proposedTerms(c, s, profile(c, 'swapOffice'), 'build')?.terms.swap?.expires;
    expect(swap(later)).toBe(Number(swap(strong)) + 1);
    expect(swap(strong)).toBe(strong.meta.monthIndex + launchTerms.agreementMonths);
    later.staff.prices = 1.5;
    expect(proposedTerms(c, later, profile(c, 'processing'), 'build')?.terms.dataServices).toMatchObject({ person: 1.5 * bankConfig.dataServices.affiliate.person, platform: 1.5 * bankConfig.dataServices.affiliate.platform });
  });

  it('tie credit cover to loans of the bank’s in good standing that nobody covers yet, and say so where it has none', () => {
    const terms = proposedTerms(c, strong, profile(c, 'limitedAgency'), 'build');
    const files = need(terms?.terms.agency?.loans);
    expect(files.length).toBeGreaterThan(0);
    const none = copy(strong);
    for (const loan of none.bank.loans.material.loans) loan.stage = 1;
    expect(proposedTerms(c, none, profile(c, 'limitedAgency'), 'build')?.lacks).toBe(NO_LOAN);
    expect(lineOf('limitedAgency', engine.businessCatalog(none))).toMatchObject({ open: false, bars: [NO_LOAN] });
    const covered = copy(strong);
    b.sign(covered, { business: { action: 'launch', id: covered.businesses.next, month: covered.meta.monthIndex, terms: need(terms).terms } });
    expect(proposedTerms(c, covered, profile(c, 'protection'), 'build')?.lacks).toBe(NO_LOAN);
  });
});

describe('the catalog', () => {
  it('lists all sixty lines with every way they have, and changes nothing of the game', () => {
    const before = engine.hash(strong);
    const view = engine.businessCatalog(strong);
    expect(engine.hash(strong)).toBe(before);
    expect(view.lines).toHaveLength(60);
    for (const [id, p] of lines) {
      const line = lineOf(id, view);
      expect(line.ways.map((way) => way.mode)).toEqual(p.modes);
      expect(line.open).toBe(line.ways.some((way) => way.open && way.mode !== 'buy'));
      expect(line.bars.length > 0).toBe(!line.open);
      for (const way of line.ways) {
        expect(way.bars.length > 0).toBe(!way.open);
        expect(way.proposal).toBe(way.mode === 'buy');
        expect(way.setup).toBe(exposure(need(proposedTerms(c, strong, p, way.mode)).terms.route));
        expect(way.share < 1).toBe(way.mode === 'partner');
        // New business six months, a partner's or an add-on three, after the slowest of its reviews.
        expect(way.build, id).toBe(p.addonOf || way.mode === 'partner' || id === 'hsa_custodian' ? 3 : 6);
        expect(way.months).toBe(way.build + Math.max(0, ...way.reviews.map((review) => review.months)));
        expect(way.renewal).toBe(way.months >= bankConfig.governance.expires);
      }
      // The reviews are the line's: no way asks for another one.
      for (const way of line.ways) expect(way.reviews).toEqual(line.ways[0]?.reviews);
    }
    // Cents: a filing of $5,000 at the broker-dealers' association, at the month's prices, and the surplus an insurer must be given.
    expect(lineOf('brokerDealer').ways[0]).toMatchObject({ capital: 25_000_000, reviews: expect.arrayContaining([{ kind: 'finra', months: 6, cost: atPrices([25_000, 0, 0, 5_000], strong.meta.monthIndex)[3] }]) as unknown });
    expect(lineOf('insurer').ways[0]).toMatchObject({ capital: 500_000_000 });
  });

  it.each(lines)('calls a way open exactly where its launch is taken, and it is then filed as the month is played: %s', (id, p) => {
    const line = lineOf(id);
    for (const way of line.ways) {
      const opens = way === line.ways.find((one) => one.open), s = opens ? copy(strong) : { ...strong };
      const { terms } = need(proposedTerms(c, s, p, way.mode));
      const signed = engine.submitDecisions(s, { business: { action: 'launch', id: s.businesses.next, month: s.meta.monthIndex, terms } });
      expect([id, way.mode, signed.ok]).toEqual([id, way.mode, way.open]);
      if (!opens) continue;
      b.play(s);
      const filed = need(s.businesses.cases.at(-1));
      expect(['review', 'building']).toContain(filed.status);
      expect(need(filed.earliest) - need(filed.filed)).toBe(way.months);
      const costs = atPrices(filed.reviews.map((review) => review.cost), need(filed.filed));
      expect(filed.reviews.map((review, i) => ({ kind: review.kind, months: review.due - need(filed.filed), cost: costs[i] }))).toEqual(way.reviews);
    }
  });

  it('gives every reason a line is closed, those of its own beside those of the bank', () => {
    // On its first day no month has closed and there is no holding company; under a formal agreement nothing new is taken on.
    const first = engine.newGame(Object.fromEntries(Object.entries(setup).filter(([key]) => key !== 'rates')) as unknown as typeof setup);
    const closed = engine.businessCatalog(first);
    expect(closed.lines.filter((line) => line.open)).toEqual([]);
    expect(lineOf('ria', closed).bars).toEqual(expect.arrayContaining(['Await capital close', 'Parent review required']));
    const held = copy(strong);
    held.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('formal');
    expect(engine.businessCatalog(held).lines.every((line) => !line.open && line.bars.includes('formal'))).toBe(true);
    const known = new Set([...businessesUi.bars, ...businessesUi.refusals].map((entry) => entry.code));
    for (const view of [closed, catalog, engine.businessCatalog(held)])
      for (const line of view.lines) for (const way of line.ways) for (const bar of way.bars) expect(known.has(bar) || bar.startsWith('Requires active ') || /^[A-Z][^#→·_{}]+\.$/.test(bar), bar).toBe(true);
    expect(lineOf('integratedPayables').bars).toEqual(['Requires active commercial cards', 'Requires active treasury']);
  });

  it('closes a line another business of the group stands in the way of', () => {
    const s = copy(strong);
    b.sign(s, { business: { action: 'launch', id: s.businesses.next, month: s.meta.monthIndex, terms: need(proposedTerms(c, s, profile(c, 'title'), 'build')).terms } });
    const view = engine.businessCatalog(s);
    expect(lineOf('settlement', view)).toMatchObject({ open: false, bars: ['The group has proposed a title or settlement company already. One alone may close its loans.'] });
    expect(lineOf('title', view).open).toBe(false);
  });
});

describe('what a way must reach', () => {
  const study = (p: AuthorityProfile, s = strong) => engine.businessStudies(s, p.id);
  it.each(lines)('is told for every way but a purchase, by the line’s own study: %s', (_, p) => {
    const ways = study(p);
    expect(ways.map((way) => way.mode)).toEqual(p.modes.filter((mode) => mode !== 'buy'));
    for (const way of ways) {
      expect(MEASURES).toContain(way.measure);
      for (const { breakEven, most, here } of [way.usual, way.adverse]) {
        for (const volume of [breakEven, most, here]) if (volume) expect([volume.count, volume.cents].every((x) => x === null || (Number.isFinite(x) && x >= 0)) && (volume.count ?? volume.cents) !== null).toBe(true);
        // Nothing it cannot carry is said to cover its costs.
        if (breakEven) expect(breakEven.count ?? Number(breakEven.cents)).toBeLessThanOrEqual(most.count ?? Number(most.cents));
      }
    }
    // A team hired away works at the costs of one the bank hires.
    const [built, hired] = ['build', 'liftout'].map((mode) => ways.find((way) => way.mode === mode));
    if (built && hired) expect(hired.usual.breakEven).toEqual(built.usual.breakEven);
  });

  it('is the figure the desks’ own quotes give, whatever the bank’s size', () => {
    const { profiles: quoted } = engine.businesses(strong);
    for (const p of quoted) {
      const quotes = Array.isArray(p.breakEven) ? p.breakEven : [];
      for (const quote of quotes) {
        if (!('mode' in quote) || !('model' in quote)) continue;
        const usual = need(quote.curves.find((x) => x.price === 'standard' && x.cost === 1)), way = need(study(p).find((one) => one.mode === quote.mode));
        expect([p.id, way.usual.breakEven?.count ?? null, way.usual.most.count]).toEqual([p.id, usual.first, usual.capacity]);
        // The terms proposed are the ones the quote was made on.
        const terms = need(proposedTerms(c, strong, p, quote.mode)).terms;
        if (terms.route.mode === 'partner' && p.id !== 'agentCards') expect([p.id, terms.route.bankShare]).toEqual([p.id, quote.model.share]);
      }
    }
    // Asset-based lending is advised from $2 billion of assets: this bank has far less, and is told all the same.
    expect(catalog.assets).toBeLessThan(bankConfig.abl.scale);
    expect(need(study(profile(c, 'abl'))[0]).usual.breakEven).toMatchObject({ count: expect.any(Number) as unknown });
  });

  it('is not told where nobody knows how many would change insurer', () => {
    expect(lineStudies(c, strong, null, profile(c, 'insurer'))).toEqual([]);
  });

  it('reads a service of the treasury desk by itself, from the study of the desk', () => {
    // Wires inside the country: two a customer at $15, a tenth of it paid out, $1 each to send, over $100 a month of access.
    const wires = moduleStudy(c, 'domesticWire', { share: 1, capacity: 100 }, false);
    expect(wires.first).toBe(Math.ceil(10_000 / (3000 - 300 - 200)));
    expect(wires.contribution).toBe(-10_000);
    // The desk with all of them is still the study's.
    expect(treasuryStudy(c).find((x) => x.partner && !x.middle && !x.rate && x.destination === 'repo' && !x.stress && x.price === 'standard')?.first).toBe(24);
  });
});

describe('a partner’s part in the studies', () => {
  const rates = need(setup.rates), M = 1e8;
  it('is what the desk’s month gives away, and leaves the bank’s own desk as it was', () => {
    const swaps = { staff: 1, ticket: M, fee: 0.0035, ask: 0.00035, stress: 1 }, bank = { assets: 1000 * M, cash: M, capital: M, shared: 0, setup: 0, eligible: 200 * M };
    const own = studySwaps(c, bank, swaps, rates);
    expect(studySwaps(c, bank, { ...swaps, share: 1 }, rates).unit).toBe(own.unit);
    expect(own.unit - studySwaps(c, bank, { ...swaps, share: 0.6 }, rates).unit).toBe(140_000);
    const credit = { ticket: 25 * M, fee: 0.005, credits: 12, staff: 1, hold: 0.5, stress: false }, agent = { capital: 120 * M, house: 1, cash: M, headroom: M, shared: 0, setup: 0 };
    const led = studySyndications(c, agent, credit), shared = studySyndications(c, agent, { ...credit, share: 0.6 });
    expect(led.unit - shared.unit).toBe(Math.round(0.4 * led.fee));
    expect(led.cumulative - shared.cumulative).toBe(shared.led * Math.round(0.4 * led.fee));
    const q = bankConfig.securitization, room = { cash: Infinity, capital: Infinity, setup: 0, shared: 0, collateral: Infinity, physical: 300 * M, policy: 300 * M };
    const [sold, arranged] = [1, 0.6].map((share) => studyPool(q, 'mortgage', 0.0935, 1, room, { share, paths: false }).attainablePoint);
    expect(Number(sold?.gain)).toBeGreaterThan(0);
    expect(Number(sold?.net) - Number(arranged?.net)).toBe(Math.round(0.4 * Number(sold?.gain)));
  });

  it('is the bill of a month the game plays with a lead underwriter, a lead insurer or a partner’s closing office', () => {
    const desk = () => ({ capital: 600 * M, cash: M, headroom: M, shared: 0, setup: 0, funding: 0, rates });
    const x = bench(), ledger = x.working({ ...municipal, route: lead } as BusinessTerms);
    const issue = { ticket: 10 * M, spread: 0.007, unsold: 0.15, bankers: 1, stress: false };
    expect(studyIssues(c, desk(), { ...issue, share: lead.bankShare }).fixed).toBe(lastIssue(ledger).cost);
    // Its part of the issue, less the lead's fifth of the fee.
    expect(studyIssues(c, desk(), { ...issue, share: 0.4 }).unit.fee).toBe(0.4 * 10 * M * 0.007 * 0.8);
    expect(studyIssues(c, desk(), { ...issue, share: 1 })).toMatchObject({ curve: studyIssues(c, desk(), issue).curve });
    const mandates = { mandates: 9, fees: 1, unsold: 0.1, bankers: 1, stress: false };
    expect(studyMandates(c, desk(), { ...mandates, share: 0.4 }).fixed).toBeLessThan(studyMandates(c, desk(), mandates).fixed);

    const i = insurerBench(), covered = i.working({ ...insurer, route: leadInsurer } as BusinessTerms);
    const quote = { price: 'standard', volume: 1, storms: [3, 0.022], teams: 1, stress: false } as const, group = { cash: 0, headroom: Infinity, shared: 0, setup: 0, changing: 0.12, rates };
    expect(studyInsurer(c, group, { ...quote, share: leadInsurer.bankShare }).fixed).toBe(lastPolicy(covered).cost);

    const t = titleBench(), closed = t.working({ ...sells, route: office } as BusinessTerms), month = lastClosing(closed);
    const files = { files: 25, refi: 0, price: 'standard', sells: true, stress: false, share: office.bankShare } as const, z = studyTitleCompany(c, { shared: 0, setup: 0, cash: 0 }, files);
    expect(z.curve[0]?.annual).toBe(-12 * (month.payroll + month.fixed));
    // 40% of $900 and four fifths of a $2,000 premium, less what a file's mistakes cost on average.
    const mistakes = bankConfig.titleCompany.errors.odds * 1_500_000 * (1 - Math.exp(-1 / 1.5));
    expect(z.unit).toBe(Math.round(0.4 * 250_000 - mistakes));
  });
});
