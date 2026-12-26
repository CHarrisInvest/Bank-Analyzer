import { authority, bankConfig, businessesUi, endOf, factsOf, fieldsOf, launchForm, termAt, type BusinessCase, type BusinessTerms } from '@denovo/config';
import type { LaunchReview, OpeningMoney } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { companyBench, need } from '../../../packages/sim/bin/company-lines';
import { stormAssets } from '../../../packages/sim/bin/insurer-market';
import { createForecastHost } from '../src/engine/host';
import { monthNameAt, share } from '../src/figures';
import { keepsText, standingIn } from '../src/screens/businesses/catalog-words';
import { AGENCY_PRODUCTS, boardText, factText, firstCapital, grantedText, hintText, laneText, rangeText, readTerm, readable, reachedText, suffixOf, takenFor, typed, type Launch } from '../src/screens/businesses/launch-words';
import { OpeningOrders } from '../src/screens/businesses/Opening';
import { Approvals, InsteadOf, Review } from '../src/screens/businesses/StartBusiness';
import { drawUp } from '../src/screens/businesses/TermFields';
import { dollars, placeOf, reviewName } from '../src/screens/businesses/words';

/** What the steps of a launch say, over the terms the game proposes for every line and way (Stage 35, B2). */
const now = { year: 2030, monthOfYear: 5, period: 46 };
const assets = stormAssets(0.02, 0.01), b = companyBench(bankConfig, true, assets);
const strong = b.opening(), month = { ...now, period: strong.meta.monthIndex };
const proposals = authority.profiles.flatMap((p) => p.modes.map((mode) => [`${p.id} ${mode}`, need(b.engine.launchProposal(strong, p.id, mode)).terms] as const));
const of = (id: string): BusinessTerms => need(proposals.find(([name]) => name === id))[1];
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);

describe('the terms of a launch in words', () => {
  it.each(proposals)('are typed, read back the same and read plainly: %s', (_, terms) => {
    for (const field of fieldsOf(terms, terms)) {
      const value = termAt(terms, field.path), text = typed(field, value, month.period);
      if (typeof value === 'number' && !field.choices) {
        expect([field.path, readTerm(field, text, month.period)]).toEqual([field.path, { value }]);
        expect(rangeText(field)).toMatch(field.hold ? /^From .+, .+$/ : /^Between .+ and .+$/);
      }
      const shown = readable(field, value, month);
      expect([field.path, shown]).not.toEqual([field.path, '']);
      for (const words of [shown, field.label, field.what, ...field.affects, field.risks ?? '', rangeText(field)]) plain(words);
    }
    for (const fact of factsOf(terms)) plain(factText(fact, month));
    // Nothing changed is the proposal itself.
    expect(drawUp(terms, {}, month.period)).toEqual({ terms, problems: {} });
  });

  it('take a figure as people type it, and say what is wrong with one outside its bounds', () => {
    const field = (path: string, id = 'treasury build') => need(fieldsOf(of(id), of(id)).find((one) => one.path === path));
    expect(readTerm(field('route.platformCents'), '$1,250,000.50', 0)).toEqual({ value: 125_000_050 });
    expect(readTerm(field('route.producers'), '2.5', 0)).toEqual({ problem: 'Enter a whole number between 1 and 500.' });
    expect(readTerm(field('route.producers'), '', 0)).toEqual({ problem: 'Enter a whole number between 1 and 500.' });
    expect(readTerm(field('route.platformCents'), 'a lot', 0)).toEqual({ problem: 'Enter an amount from $10,000, what it usually costs, to $100M.' });
    // An agreement is typed by the months it runs, and kept by the month it ends in.
    const until = field('syndication.expires', 'syndications build');
    expect([typed(until, 70, 10), readTerm(until, '24', 10), readable(until, 58, now)]).toEqual(['60', { value: 34 }, 'Until May 2031']);
    expect(readable(field('cards.bps', 'agentCards partner'), 15, now)).toBe('15 bps');
  });

  it.each(proposals)('say at the field what the end of the agreement means, and before signing where it is the end for good: %s', (_, terms) => {
    const end = endOf(terms), review = b.engine.launchReview(strong, terms);
    const signs = renderToStaticMarkup(<Review terms={terms} proposed={terms} now={month} review={review} launch={null} />).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    if (end) {
      expect(hintText(end)).toBe(`Between 12 and 120. ${launchForm.endings[need(end.ending)]}`);
      expect(end.risks).toBe(`It has to last beyond the opening. ${launchForm.endings[need(end.ending)]}`);
    }
    const last = end?.ending === 'once' && terms.route.mode !== 'buy';
    expect(signs.includes(launchForm.endings.once)).toBe(last);
    if (last) expect(signs).toContain(`The agreement runs until ${monthNameAt(month, Number(termAt(terms, end.path)))}.`);
  });

  it('say what an issuer pays for card spending in basis points wherever it stands', () => {
    const terms = of('agentCards partner'), field = need(fieldsOf(terms, terms).find((one) => one.path === 'cards.bps'));
    const way = need(b.engine.businessCatalog(strong).lines.find((line) => line.id === 'agentCards')?.ways[0]);
    expect([suffixOf(field), keepsText('agentCards', way)]).toEqual(['bps', `${readable(field, termAt(terms, field.path), month)} of card spending`]);
    expect(JSON.stringify(launchForm)).not.toMatch(/hundredths of a percent/);
  });

  it.each(proposals)('tell the odds of each review beside its date, and say where there are none: %s', (_, terms) => {
    const review = b.engine.launchReview(strong, terms), text = renderToStaticMarkup(<Approvals review={review} terms={terms} now={month} />).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    for (const { kind, months, cost, odds } of review.reviews) {
      expect(odds).toBeGreaterThan(0);
      expect(text).toContain(`${reviewName(terms.line, kind)} ${monthNameAt(month, month.period + months)} ${share(odds)} ${cost > 0 ? dollars(cost) : 'Nothing'}`);
    }
    expect(text).toContain(review.reviews.length > 0 ? 'The board has no odds: it answers as you sign.' : 'so there are no odds to weigh.');
    expect(/[Nn]o purchase is completed in this game/.test(text)).toBe(terms.route.mode === 'buy');
    plain(text);
  });

  it.each(proposals)('say before signing that a purchase is never completed and what its filing costs, and of no other way: %s', (_, terms) => {
    const review = b.engine.launchReview(strong, terms), text = renderToStaticMarkup(<Review terms={terms} proposed={terms} now={month} review={review} launch={null} />).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    const buy = terms.route.mode === 'buy', filing = review.reviews.reduce((sum, { cost }) => sum + cost, 0);
    expect(text.includes('No purchase is completed in this game. Signing this proposes one: nothing is bought')).toBe(buy);
    expect(text.includes(`Filing it costs ${dollars(filing)}, paid as ${monthNameAt(month, month.period)} is played, and that does not come back.`)).toBe(buy && filing > 0);
  });

  it('keep what was proposed where a figure is wrong, and drop a change whose field has gone', () => {
    const terms = of('ownCards build');
    const wrong = drawUp(terms, { 'route.producers': '0', 'issuing.policy.line': '1.5' }, 10);
    expect(Object.keys(wrong.problems)).toEqual(['route.producers']);
    expect(wrong.terms.route).toEqual(terms.route);
    expect(wrong.terms.issuing?.policy.line).toBe(1.5);
    // A yearly fee is not the player's to set: whatever a draft says of it is dropped.
    expect(drawUp(terms, { 'issuing.policy.annual': '95' }, 10)).toEqual({ terms, problems: {} });
    const none = drawUp(terms, { 'issuing.policy.reward.kind': 'none', 'issuing.policy.reward.rate': '1.5' }, 10);
    expect(none).toMatchObject({ problems: {}, terms: { issuing: { policy: { reward: { kind: 'none' } } } } });
    expect(drawUp(terms, { 'issuing.policy.reward.rate': '1.5' }, 10).terms.issuing?.policy.reward).toEqual({ kind: 'cash', rate: 0.015 });
  });

  it('take no figure better than the usual, say what is usual, and move it with the team', () => {
    const terms = of('treasury liftout'), field = (draft: BusinessTerms, path: string) => need(fieldsOf(draft, terms).find((one) => one.path === path));
    // Two people cost twice what one does, and what was typed for one is too little for them.
    const two = drawUp(terms, { 'route.signingCents': '50,000', 'route.producers': '2' }, 10);
    expect(two.problems).toEqual({ 'route.signingCents': 'Enter an amount from $100,000, what is usual for a team of 2, to $100M.' });
    expect(two.terms.route).toMatchObject({ producers: 2, signingCents: 10_000_000, guaranteesCents: 20_000_000, portableClients: 40 });
    expect(drawUp(terms, { 'route.signingCents': '125000', 'route.producers': '2' }, 10)).toMatchObject({ problems: {}, terms: { route: { signingCents: 12_500_000 } } });
    expect(rangeText(field(two.terms, 'route.guaranteesCents'))).toBe('From $200,000, what is usual for a team of 2, to $100M');
    const partner = of('treasury partner'), share = need(fieldsOf(partner, partner).find((one) => one.path === 'route.bankShare'));
    expect(rangeText(share)).toBe('From 1% to 70%, the usual share');
    expect(readTerm(share, '71', 10)).toEqual({ problem: 'Enter a figure from 1% to 70%, the usual share.' });
    // What nobody can choose is told, and follows the team.
    const given = (draft: BusinessTerms) => factsOf(draft).filter((fact) => fact.given).map((fact) => factText(fact, now));
    expect(given(two.terms)).toEqual(['Customers expected to follow the team: 40.', 'The old employer is expected to hold back 10% of those who would follow.', '20% of those who would follow are expected to stay where they are.']);
    expect(drawUp(terms, { 'route.portableClients': '900', 'route.attrition': '0' }, 10)).toEqual({ terms, problems: {} });
  });

  it.each(proposals)('say before signing that a line may be had once, and only where it may: %s', (_, terms) => {
    const review = b.engine.launchReview(strong, terms), text = renderToStaticMarkup(<Review terms={terms} proposed={terms} now={month} review={review} launch={null} />);
    const told = [launchForm.once.alone, launchForm.once.with, launchForm.endings.once].filter((says) => text.includes(says));
    // Once, whichever of the three says it: with its services where it has any.
    expect(told).toHaveLength(review.once ? 1 : 0);
    if (review.once && endOf(terms)?.ending !== 'once') expect(told).toEqual([authority.profiles.some((p) => p.addonOf === terms.line) ? launchForm.once.with : launchForm.once.alone]);
  });

  it('take a first capital of the least or more, and say what the least is', () => {
    expect(firstCapital(null, 200_000_000, 10_000_000)).toEqual({ cents: 200_000_000 });
    expect(firstCapital('$1,500,000.50', 200_000_000, 10_000_000)).toEqual({ cents: 150_000_050 });
    expect(firstCapital('100,000', 200_000_000, 10_000_000)).toEqual({ cents: 10_000_000 });
    for (const text of ['99,999.99', '10', '-5', '', 'a lot']) expect([text, firstCapital(text, 200_000_000, 10_000_000).problem]).toEqual([text, 'Enter $100,000 or more.']);
    // A desk of the bank's own has none, and nothing is wrong with it.
    expect(firstCapital(null, 0, 0)).toEqual({ cents: 0 });
  });

  it('say beside the people of a treasury service what the desk has and what so many of them serve', () => {
    const lane = { customers: 32.24, ready: 90, each: { first: 100 / 3, full: 100 }, needed: 3, team: 3, waits: null };
    expect(laneText(lane, 3)).toBe('The desk has 32 customers today, and its own people have room for 90. 3 people would serve 100 customers in the first month and 300 at full pace.');
    expect(laneText({ ...lane, customers: 192.5, ready: 192.5, needed: 6, team: 6 }, 1)).toBe('The desk has 193 customers today. One person would serve 33 customers in the first month and 100 at full pace. In the first month that is too few: the desk would take no new customer until they catch up, and lose some of its own.');
    expect(laneText({ ...lane, each: null, needed: 0, team: 0 }, 1)).toBe('');
    // Three serve a hundred, to the last of them; and the most the form takes is said to be so where even they are too few.
    expect(laneText({ ...lane, customers: 100, ready: 100 }, 3)).toBe('The desk has 100 customers today. 3 people would serve 100 customers in the first month and 300 at full pace.');
    expect(laneText({ ...lane, customers: 16_700, ready: 16_700, needed: 501, team: 500 }, 500)).toMatch(/^The desk has 16,700 customers today\. 500 people would serve 16,667 customers in the first month and 50,000 at full pace\. In the first month that is too few: .* No larger team can be named\.$/);
    // What it lacks to do anything is said again before it is signed.
    const terms = of('internationalWire build');
    for (const waits of ['remoteDeposit', 'domesticWire', 'businessCards'] as const) {
      plain(launchForm.lane.waits[waits]);
      const signs = (lacks: typeof waits | null) => renderToStaticMarkup(<Review terms={terms} proposed={terms} now={month} review={null} launch={null} waits={lacks} />).includes(launchForm.lane.waits[waits]);
      expect([signs(waits), signs(null)]).toEqual([true, false]);
    }
  });

  it('name every product of an agency, and every page a remedy leads to', () => {
    expect(AGENCY_PRODUCTS.filter((product) => !launchForm.mix[product])).toEqual([]);
    for (const { to } of [...businessesUi.bars, ...businessesUi.refusals]) if (to) expect([to, placeOf(`#${to}`)]).not.toEqual([to, 'that page']);
    expect(placeOf('#/play/businesses/catalog?line=trust')).toBe('Trust department');
    expect(placeOf('#/play/risk/applications')).toBe('Applications under Risk');
  });
});

describe('what the launch page says of a line that cannot be proposed', () => {
  const REVIEW = { id: 90, kind: 'plan', due: strong.meta.monthIndex - 2, cost: 25_000, odds: 0.5, granted: false } as const;
  /** The page as the player opens it, with this business in the bank's book. */
  function page(line: string, how: Partial<BusinessCase>) {
    const terms = need(proposals.find(([name]) => name.startsWith(`${line} `)))[1], s = { ...strong };
    s.businesses = { ...s.businesses, next: 2, cases: [{ id: 1, terms, jurisdiction: s.setup.homeState, vote: false, signed: 0, consent: 0, filed: 0, earliest: 1, effective: null, reviews: [], extended: false, status: 'effective', pending: null, ...how }] };
    const own = standingIn(b.engine.businesses(s).cases, line), row = need(b.engine.businessCatalog(s).lines.find((one) => one.id === line));
    return renderToStaticMarkup(<InsteadOf own={own} line={row} now={month} />).replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ').trim();
  }
  it.each(authority.profiles.map((p) => [p.id]))('gives the cause, and nothing to mend where nothing can be: %s', (line) => {
    const says = (how: Partial<BusinessCase>) => {
      const text = page(line, how);
      plain(text);
      expect(text).not.toContain('mended first');
      return text;
    };
    // Approved and not yet set up, it is a proposal still.
    expect(says({ effective: 1 })).toMatch(/^The bank has proposed this business It is allowed to work, and waits for the payment .* Go to the page of /);
    expect(says({ status: 'queued' })).toMatch(/^The proposal is signed .* Go to the page of /);
    expect(says({ status: 'review' })).toMatch(/^The bank has proposed this business .* Go to the page of /);
    const refused = says({ status: 'refused', reviews: [REVIEW] });
    expect(refused).toMatch(/^Not open to the bank Closed to the bank until [A-Z][a-z]+ 20\d\d\. /);
    expect(refused).toMatch(/turned it down in [A-Z][a-z]+ 20\d\d\./);
  });
  it('says of a line closed for good that it is', () => {
    // Closed as it was approved and set up, a year and more ago: nothing is left of it.
    const over = { effective: 1, status: 'runoff' } as const;
    const once = authority.profiles.map((p) => [p.id, page(p.id, over)] as const).filter(([, text]) => text.startsWith('Not open to the bank Closed to the bank for good.'));
    expect(once.map(([id]) => id)).toEqual(expect.arrayContaining(['treasury', 'trust', 'agentCards', 'mortgage']));
    for (const [, text] of once) {
      plain(text);
      expect(text).not.toMatch(/mended first|Start that line first/);
    }
  });
});

describe('what a launch takes for granted, beside its figures', () => {
  const approval = { id: 3, line: 'settlement', reviews: [{ kind: 'notice' as const, due: 48, granted: true }, { kind: 'license' as const, due: 49, granted: true }], allowed: 52, ends: 'effective' as const, paid: false };
  const base: Launch = { orders: [{ what: 'renew', month: 52, amount: 0 }, { what: 'capital', month: 53, amount: 60_000_000 }, { what: 'setup', month: 54, amount: 7_500_000 }], opens: 54, refused: null, stops: null, approval, purchase: false, months: 60, from: 46 };

  it('tells each answer and each order still to be signed, in the order they fall due', () => {
    expect(takenFor(base, 'settlement').map(({ what, month: at, whose }) => [what, at, whose])).toEqual([
      ['The notice to the regulator is granted', 48, 'answer'],
      ['The state license to close home loans is granted', 49, 'answer'],
      ['You renew the board’s approval, which has run out by then', 52, 'order'],
      ['The holding company pays $600,000 of capital into its company', 53, 'order'],
      ['The company pays $75,000 to set it up', 54, 'order'],
    ]);
    expect(grantedText(base, 'settlement', now)).toBe('This takes for granted that the 2 reviews it waits for are granted. It counts what you have yet to sign: in November 2030 you renew the board’s approval, which has run out by then; in December 2030 the holding company pays $600,000 of capital into its company; in January 2031 the company pays $75,000 to set it up.');
    expect(grantedText({ ...base, orders: [], approval: null }, 'settlement', now)).toBe('');
  });

  it.each<[string, Partial<Launch>, string]>([
    ['open', {}, 'It is set up in January 2031 and works from the month after.'],
    ['open and stopped', { stops: { month: 70, event: 'settlement #3 suspended. Title license missing or expired' } }, 'It is set up in January 2031 and works from the month after. In May 2032 it would stop, and take nothing new until it is started again:'],
    ['beyond the months shown', { opens: null, orders: [], months: 12 }, 'It does not open within these 12 months, so only what its approval costs is in them.'],
    ['without the money', { opens: null, refused: 'Risk exceeds mandate' }, 'It does not open within these 60 months: an order it needs would be refused. The board says it is too large for the bank'],
    ['likely refused', { opens: null, orders: [], approval: { ...approval, reviews: [{ kind: 'license', due: 49, granted: false }], ends: 'refused' } }, 'As the bank stands, the state license to close home loans would be refused. It would not open.'],
    ['a purchase', { opens: null, orders: [], approval: { ...approval, ends: 'marketplace' } }, 'No purchase is completed in this game, so it earns nothing.'],
  ])('says how far the projection carries it: %s', (_, change, expected) => {
    const text = reachedText({ ...base, ...change }, 'settlement', now);
    expect(text).toContain(expected);
    plain(text);
  });

  it.each<[string, Partial<Launch>]>([
    ['an answer still to come', {}],
    ['a renewal refused for the bank’s capital', { refused: 'Adequate capital, compliant parent and no enforcement action required' }],
    ['a renewal refused for its cost', { refused: 'Risk exceeds mandate' }],
    ['a review likely refused', { approval: { ...approval, reviews: [{ kind: 'notice', due: 48, granted: false }], ends: 'refused' } }],
  ])('blames nothing of the bank’s for a purchase that is never completed: %s', (_, change) => {
    const text = reachedText({ ...base, orders: [], opens: null, purchase: true, ...change }, 'settlement', now);
    expect(text).toMatch(/[Nn]o purchase is completed in this game/);
    expect(text).not.toMatch(/an order it needs|too large|It does not open/);
    plain(text);
  });

  it('says what the board weighs, for a line of the bank’s and one of the holding company’s', () => {
    const review = b.engine.launchReview(strong, of('settlement build'));
    expect(boardText(review)).toMatch(/^The board would approve it\. Setting it up costs \$75,000\. That is [\d.]+% of the equity of the holding company, of which the board lets no more than 10% go into one proposal, and the holding company has \$[\d,]+ in cash\.$/);
    expect(boardText({ ...review, owner: 'bank', board: { ...need(review.board), accepted: false } } satisfies LaunchReview)).toMatch(/^The board would not approve it\. .* the bank has /);
    expect(boardText({ ...review, board: null })).toContain('does not reach the board');
  });
});

describe('what a business’s page says opens it', () => {
  const page = (money: OpeningMoney, line = 'settlement') => renderToStaticMarkup(<OpeningOrders money={money} business={{ terms: of(`${line} build`) }} now={now} />).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  const forming: OpeningMoney = { company: true, least: 7_500_000, proposed: 60_000_000, held: null, setup: 7_500_000, from: 47, next: { action: 'capitalize', amount: 60_000_000, signed: false, why: 'It was approved this month.' } };
  it('names each payment, its amount and the first month it may be signed in', () => {
    const text = page(forming);
    expect(text).toContain('The holding company forms the company on its first capital At least $75,000. $600,000 would also carry its first months. From June 2030');
    expect(text).toContain('The company pays to set it up $75,000, exactly as signed The month after its capital');
    // It is only the month that is early: nothing has to be mended.
    expect(text).not.toContain('would be refused');
    plain(text);
  });
  it('says what holds the first capital to less than would carry its first months', () => {
    expect(page({ ...forming, held: 'board', proposed: 50_000_000 })).toContain('At least $75,000. $500,000 is the most the board lets its owner put in at once.');
    expect(page({ ...forming, held: 'cash', proposed: 50_000_000 })).toContain('At least $75,000. $500,000 is the most its owner can spare now.');
  });
  it('says what would stop the next one, and that one is signed', () => {
    expect(page({ ...forming, from: 46, next: { ...forming.next, why: 'Risk exceeds mandate' } })).toContain('The first capital would be refused in May 2030. The board says it is too large for the bank');
    const desk: OpeningMoney = { company: false, least: 0, proposed: 0, held: null, setup: 1_000_000, from: 40, next: { action: 'commit', amount: 1_000_000, signed: true, why: null } };
    expect(page(desk, 'treasury')).toContain('One payment opens it. Nobody is hired and nothing is earned before. Payment Amount When The bank pays to set it up $10,000, exactly as signed Signed for May 2030');
  });
});

describe('a launch asked of the forecast worker', () => {
  it('answers with the bank’s figures, the line’s own and what they take for granted, and refuses with the reason', () => {
    const worker = createForecastHost();
    worker.setStartingData(need(assets.macro), need(assets.industry), need(assets.markets));
    worker.setGame(b.engine.forecastPacket(strong), 1);
    const terms = of('abl partner'), rivals = b.engine.launchRivals(strong, terms);
    const answer = worker.previewLaunch({ terms, capital: 0 }, 1, rivals);
    expect(answer.issues).toEqual([]);
    expect(answer.launch).toMatchObject({ months: 12, from: strong.meta.monthIndex, refused: null, approval: { line: 'abl' } });
    expect(answer.launch?.purchase).toBe(false);
    const bought = need(proposals.find(([name, one]) => name.endsWith(' buy') && b.engine.launchReview(strong, one).open))[1];
    expect(worker.previewLaunch({ terms: bought, capital: 0 }, 1, b.engine.launchRivals(strong, bought)).launch).toMatchObject({ purchase: true, opens: null });
    expect(answer.businesses?.lines[0]).toMatchObject({ line: 'abl', before: 0 });
    // The launch itself is told by `launch`, and not once more as a business that nobody has paid for.
    expect(answer.businesses?.ahead).toEqual([]);
    expect(worker.previewLaunch({ terms, capital: 0 }, 5, rivals).launch?.months).toBe(60);
    const dear = worker.previewLaunch({ terms: { ...terms, route: { ...terms.route, setupCents: 9_000_000_000 } as BusinessTerms['route'] }, capital: 0 }, 1, rivals);
    expect(dear).toMatchObject({ impact: null, businesses: null, launch: null });
    expect(dear.issues[0]?.reason).toBeTruthy();
  });
});
