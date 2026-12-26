import { authority, bankConfig, beyondUsual, companiesLike, endOf, factsOf, fieldsOf, launchFieldsFrom, launchForm, launchTerms, termAt, termsHold, usualAt, usualRoute, withTerm, type BusinessTerms, type LaunchField, type TermValue } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { startsAgain } from '../src/businesses/lifecycle';
import { proposedTerms } from '../src/businesses/proposed-terms';
import { companyBench, need } from '../bin/company-lines';
import { stormAssets } from '../bin/insurer-market';

/** The form a launch is drawn up on (Stage 35, B2), over the terms the game proposes for every line and way. */
const b = companyBench(bankConfig, true, stormAssets(0.02, 0.01));
const strong = b.opening(), month = strong.meta.monthIndex;
const proposals = authority.profiles.flatMap((p) => p.modes.map((mode) => [`${p.id} ${mode}`, need(proposedTerms(b.c, strong, p, mode)).terms] as const));

const leaves = (value: unknown, path = ''): string[] =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value).flatMap(([key, x]) => leaves(x, path ? `${path}.${key}` : key)) : [path];
/** The values at the ends of a field, or each of those it offers. */
const ends = (field: LaunchField, now: unknown): TermValue[] => {
  if (field.kind === 'company') return companiesLike(String(now)).map((one) => one.value);
  if (field.kind === 'yesNo') return [true, false];
  if (field.choices) return Object.keys(field.choices).map((key) => (typeof now === 'number' ? Number(key) : key));
  const from = field.kind === 'until' ? month : 0;
  return [from + Number(field.min), from + Number(field.max)];
};
/** What the schema refuses though each part is open by itself: the screen says so and signs nothing. */
const APART = ['mortgage.product=res_fha_va', 'mortgage.agency=ginnie', 'mortgage.agency=gse'];

describe('the form of a launch', () => {
  it.each(proposals)('shows every part of the terms once, as a field, a fact or the same thing said twice: %s', (_, terms) => {
    const { line, ...rest } = terms;
    expect(line).toBeTruthy();
    const fields = fieldsOf(terms, terms).map((field) => field.path);
    expect(new Set(fields).size).toBe(fields.length);
    const told = new Set(launchForm.facts.filter((fact) => (!fact.lines || fact.lines.includes(line)) && !fact.except?.includes(line) && (!fact.ways || fact.ways.includes(terms.route.mode))).flatMap((fact) => fact.paths));
    for (const path of leaves(rest)) {
      if (path === 'route.mode') continue;
      const partner = terms.route.mode === 'partner';
      const ways = [fields.includes(path), told.has(path), launchForm.hidden.includes(path), partner && launchForm.linked.includes(path)].filter(Boolean).length;
      // What the bank is paid for card spending is its share, written another way.
      expect([path, ways]).toEqual([path, path === 'route.bankShare' && line === 'agentCards' ? 0 : 1]);
    }
    for (const { says, value } of factsOf(terms)) expect([says, value === undefined || value === false]).toEqual([says, false]);
  });

  it.each(proposals)('keeps to what the game takes at the ends of each field: %s', (_, terms) => {
    expect(termsHold(terms)).toBe(true);
    for (const field of fieldsOf(terms, terms)) {
      for (const value of ends(field, termAt(terms, field.path))) {
        const changed = withTerm(terms, field.path, value);
        const apart = APART.includes(`${field.path}=${String(value)}`);
        if (!apart) expect([field.path, value, termsHold(changed)]).toEqual([field.path, value, true]);
      }
    }
  });

  it('changes a partner’s name wherever the agreement says it, and the share with what is paid for card spending', () => {
    const of = (id: string) => need(proposals.find(([name]) => name === id))[1];
    for (const [id, path] of [['merchant partner', 'merchant.processor'], ['ownCards partner', 'issuing.processor'], ['agentCards partner', 'cards.issuer'], ['equipment partner', 'lease.vendor.name']] as const) {
      const now = String(termAt(of(id), 'route.counterparty')), other = need(companiesLike(now)[3]);
      expect(other.label).toMatch(/^[A-Z][a-z ]+ 4$/);
      const changed = withTerm(of(id), 'route.counterparty', other.value);
      expect([termAt(changed, 'route.counterparty'), termAt(changed, path), termsHold(changed)]).toEqual([other.value, other.value, true]);
    }
    const cards = withTerm(of('agentCards partner'), 'cards.bps', 18);
    expect(cards.route).toMatchObject({ bankShare: 0.0018 });
    expect(termsHold(cards)).toBe(true);
    // Rewards that are not cash back have no rate, and cash back gets one again.
    const none = withTerm(of('ownCards build'), 'issuing.policy.reward.kind', 'none');
    expect(none.issuing?.policy.reward).toEqual({ kind: 'none' });
    expect(fieldsOf(none, of('ownCards build')).some((field) => field.path === 'issuing.policy.reward.rate')).toBe(false);
    expect(withTerm(none, 'issuing.policy.reward.kind', 'cash').issuing?.policy.reward).toEqual({ kind: 'cash', rate: 0.01 });
    // The proposal itself is never changed.
    expect(of('ownCards build').issuing?.policy.reward).toEqual({ kind: 'cash', rate: 0.01 });
  });

  it('refuses parts that do not go together, and reads a bound from the config that holds it', () => {
    const office = need(proposals.find(([name]) => name === 'mortgage build'))[1];
    expect(termsHold(withTerm(office, 'mortgage.agency', 'ginnie'))).toBe(false);
    expect(termsHold(withTerm(withTerm(office, 'mortgage.product', 'res_fha_va'), 'mortgage.agency', 'ginnie'))).toBe(true);
    const platform = (config = bankConfig) => launchFieldsFrom(config).fields.find((field) => field.path === 'route.platformCents' && field.lines?.includes('processing'))?.min;
    expect(platform()).toBe(bankConfig.dataServices.platform.launch);
    const { dataServices } = bankConfig;
    expect(platform({ ...bankConfig, dataServices: { ...dataServices, platform: { ...dataServices.platform, launch: 7 } } })).toBe(7);
    const missing = { ...launchForm, schemaVersion: 1, fields: [{ paths: ['route.setupCents'], kind: 'money', label: 'A', what: 'B.', affects: ['C'], min: 'nowhere.at', max: 1 }] };
    expect(() => launchFieldsFrom(bankConfig, missing)).toThrow(/no figure of the config/);
  });

  it('offers no rural home loans, which would cost a review and change nothing else', () => {
    for (const [name, terms] of proposals.filter(([, one]) => one.mortgage)) {
      expect(fieldsOf(terms, terms).map((field) => field.path), name).not.toContain('mortgage.rural');
      expect(terms.mortgage?.rural, name).toBe(false);
    }
  });

  /** The services of the treasury desk, each paid for by the people who work it. */
  const ofTheDesk = authority.profiles.filter((p) => p.addonOf === 'treasury').map((p) => p.id);
  /** What each held side is measured by here, worked out again from the reference terms and not by the form's own rule. */
  const cheaper = (terms: BusinessTerms, proposed: BusinessTerms): string[] => {
    const now = terms.route, was = proposed.route, people = 'producers' in now && 'producers' in was ? now.producers / was.producers : 1, found: string[] = [];
    const less = (name: string, value: number, usual: number) => (value < usual - 1e-9 ? found.push(name) : 0), more = (name: string, value: number, usual: number) => less(name, -value, -usual);
    // A company takes its part of the cost and the risk with its part of the income: there a larger part has its price.
    const risky = ['insurer', 'muniDealer', 'muniDealerCompany', 'communityDesk', 'cdc', 'cdcCompany'].includes(terms.line);
    if (now.mode === 'partner' && was.mode === 'partner') { less('setup', now.setupCents, was.setupCents); if (!risky) more('share', now.bankShare, was.bankShare); }
    if (now.mode === 'build' && was.mode === 'build') { less('systems', now.platformCents, was.platformCents * (ofTheDesk.includes(terms.line) ? people : 1)); less('ramp', now.rampMonths, was.rampMonths); }
    if (now.mode === 'liftout' && was.mode === 'liftout') {
      less('signing', now.signingCents, was.signingCents * people); less('promised', now.guaranteesCents, was.guaranteesCents * people); less('ramp', now.rampMonths, was.rampMonths);
      more('followers', now.portableClients, was.portableClients * people); less('disputes', now.disputeRisk, was.disputeRisk); less('lost', now.attrition, was.attrition);
    }
    if (now.mode === 'buy' && was.mode === 'buy') { less('price', now.priceCents, was.priceCents); less('joining', now.integrationCents, was.integrationCents); more('book', now.incomingBookCents, was.incomingBookCents); less('risk', now.integrationRisk, was.integrationRisk); }
    const both = (name: string, read: (t: BusinessTerms) => number | undefined, sign: 1 | -1) => { const [a, b2] = [read(terms), read(proposed)]; if (a !== undefined && b2 !== undefined) less(name, sign * a, sign * b2); };
    both('processor', (t) => t.issuing?.processing, 1); both('interchange', (t) => t.issuing?.interchange, -1);
    both('yearly fee', (t) => t.issuing?.policy.annual, -1); both('interest', (t) => t.issuing?.policy.spread, -1); both('business cards', (t) => t.issuing?.businessShare, -1);
    both('idle cash', (t) => t.wealth?.dealer?.brokerage?.policy.rate, 1);
    both('card spending', (t) => t.cards?.bps, -1); both('bounty', (t) => t.cards?.bounty, -1);
    both('merchants', (t) => t.merchant?.margin, -1); both('one merchant', (t) => t.merchant?.concentration, 1);
    both('dealer’s part', (t) => t.lease?.vendor?.share, 1); both('dealer’s disputes', (t) => t.lease?.vendor?.dispute, 1); both('lease', (t) => t.lease?.ticket, -1);
    both('custody', (t) => t.trust?.custodyBps, -1);
    for (const read of [(t: BusinessTerms) => t.wealth?.schedule, (t: BusinessTerms) => t.wealth?.large, (t: BusinessTerms) => t.trust?.schedule, (t: BusinessTerms) => t.trust?.engagement]) if (read(terms) !== read(proposed)) found.push('clients');
    return found;
  };

  it.each(proposals)('takes no draft that costs less than usual or claims more, whatever its team: %s', (_, terms) => {
    expect(beyondUsual(terms, terms)).toEqual([]);
    const teams = 'producers' in terms.route && fieldsOf(terms, terms).some((field) => field.path === 'route.producers') ? [need(fieldsOf(terms, terms).find((field) => field.path === 'route.producers')).min as number, 2, 7, 500] : [0];
    for (const team of teams) {
      const base = team ? withTerm(terms, 'route.producers', team) : terms;
      expect([team, cheaper(base, terms), beyondUsual(base, terms), termsHold(base)]).toEqual([team, [], [], true]);
      for (const field of fieldsOf(base, terms)) for (const value of ends(field, termAt(base, field.path))) {
        const changed = withTerm(base, field.path, value);
        if (APART.includes(`${field.path}=${String(value)}`)) continue;
        expect([team, field.path, value, cheaper(changed, terms), beyondUsual(changed, terms), termsHold(changed)]).toEqual([team, field.path, value, [], [], true]);
        // One step past a held end is past the usual, and is caught however the terms were drawn up.
        if (!field.hold || field.hold === 'team' || field.path === 'route.producers') continue;
        const past = field.hold === 'most' ? Number(field.max) * 1.01 : Number(field.min) * 0.99, usual = Number(usualAt(base, terms, field.path));
        if (field.hold === 'most' ? Number(field.max) < usual : Number(field.min) > usual) continue;
        const worse = withTerm(base, field.path, field.kind === 'percent' ? past : Math.floor(past) === field.min ? past - 1 : past);
        expect([team, field.path, beyondUsual(worse, terms)]).toEqual([team, field.path, [field.path]]);
        expect([field.path, cheaper(worse, terms)]).not.toEqual([field.path, []]);
      }
    }
  });

  it('names any better fact than the proposal’s, though a form of a family’s own were to draw it up', () => {
    const better: Record<string, TermValue> = { 'route.portableClients': 9999, 'route.disputeRisk': 0, 'route.attrition': 0, 'route.incomingBookCents': 9e12, 'route.integrationRisk': 0, 'issuing.interchange': 0.022, 'issuing.policy.annual': 100_000, 'merchant.concentration': 0.01, 'lease.vendor.share': 0.01, 'lease.vendor.dispute': 0, 'wealth.large': 0, 'wealth.schedule': 'tiered', 'trust.schedule': 'tiered', 'trust.engagement': 'trainee', 'route.producers': 40, 'route.rampMonths': 40 };
    const seen = new Set<string>();
    for (const [name, terms] of proposals) for (const fact of factsOf(terms).filter((one) => one.given)) for (const path of need(launchForm.facts.find((one) => one.says === fact.says)).paths.filter((one) => termAt(terms, one) !== undefined)) {
      seen.add(path);
      expect([name, path, beyondUsual(withTerm(terms, path, need(better[path])), terms)]).toEqual([name, path, [path]]);
    }
    expect([...seen].sort()).toEqual(Object.keys(better).sort());
  });

  it('leaves a card of the bank’s own no term that earns more without fewer customers or balances', () => {
    const run = b.engine.load(b.engine.save(strong)), { terms, capital } = need(b.engine.launchProposal(run, 'ownCards', 'partner'));
    // It takes customers on once somebody runs it.
    b.sign(run, { modes: { staffing: 'policy' } });
    const carried = (drawn: BusinessTerms) => {
      const { forecast, id } = b.engine.previewLaunch(run, { terms: drawn, capital }, { months: 54 }), months = need(forecast).profitability.map((rows) => rows.filter((row) => row.line === 'ownCards'));
      return { net: months.flat().reduce((sum, row) => sum + row.net, 0), balance: need(months.at(-1)).reduce((sum, row) => sum + row.balance, 0), customers: need(forecast).businesses.at(-1)?.find((one) => one.id === id)?.service?.stock ?? 0 };
    };
    const usual = carried(terms);
    expect(usual.customers).toBeGreaterThan(100);
    // Free of charge in the game, and so not on the form: a dear card gains as much as these and loses nobody.
    for (const [path, dear] of [['issuing.policy.annual', 100_000], ['issuing.policy.spread', 0.3], ['issuing.businessShare', 1]] as const) {
      expect(carried(withTerm(terms, path, dear)).net).toBeGreaterThan(usual.net + 1_000_000);
      expect(beyondUsual(withTerm(terms, path, dear), terms)).toEqual([path]);
    }
    for (const field of fieldsOf(terms, terms).filter(({ kind, path }) => !['company', 'until'].includes(kind) && !path.startsWith('route.'))) for (const value of ends(field, termAt(terms, field.path))) {
      const now = carried(withTerm(terms, field.path, value));
      if (now.net > usual.net) expect([field.path, value, now.customers < usual.customers * 0.95 || now.balance < usual.balance * 0.95]).toEqual([field.path, value, true]);
    }
  }, 60_000);

  it('moves what a team costs and brings with its size, by one source, and sets a cost raised before again', () => {
    const desk = need(proposals.find(([name]) => name === 'treasury liftout'))[1], three = withTerm(desk, 'route.producers', 3);
    expect(three.route).toEqual({ ...usualRoute(bankConfig, 'treasury', 'liftout', 3) });
    expect(three.route).toMatchObject({ signingCents: 15_000_000, guaranteesCents: 30_000_000, portableClients: 60 });
    const signing = (terms: BusinessTerms) => need(fieldsOf(terms, desk).find((field) => field.path === 'route.signingCents'));
    expect([signing(desk).min, signing(three).min, signing(three).because]).toEqual([5_000_000, 15_000_000, 'what is usual for a team of 3']);
    // A service of the desk is paid for by each person who works it. A desk of its own system costs the same whoever comes.
    const service = need(proposals.find(([name]) => name === 'lockbox build'))[1];
    expect(withTerm(service, 'route.producers', 4).route).toMatchObject({ platformCents: 2_000_000 });
    expect(withTerm(need(proposals.find(([name]) => name === 'treasury build'))[1], 'route.producers', 4).route).toMatchObject({ platformCents: 1_000_000 });
    // A processor’s team brings no more banks than one may in all.
    expect(withTerm(need(proposals.find(([name]) => name === 'processing liftout'))[1], 'route.producers', 400).route).toMatchObject({ portableClients: bankConfig.dataServices.lift.most });
    // A trust department opens with its officer, and an adviser’s desk with two people.
    const least = (name: string) => { const terms = need(proposals.find(([one]) => one === name))[1]; return fieldsOf(terms, terms).find((field) => field.path === 'route.producers')?.min; };
    expect([least('trust build'), least('ria build'), least('sba build')]).toEqual([1, 2, 1]);
  });

  it('says of the end of every agreement what the game’s own rules make of it, and proposes the longest where it is the end for good', () => {
    const seen = new Map<string, Set<string>>();
    for (const [name, terms] of proposals) {
      // The case as it would stand once signed, read by the view of every agreement and by the rule a second launch meets.
      const id = strong.businesses.next, item = { id, terms, jurisdiction: strong.setup.homeState, vote: false, signed: month, consent: month, filed: null, earliest: null, effective: null, reviews: [], extended: false, status: 'queued' as const, pending: null };
      const { agreements } = b.engine.partnerships({ ...strong, businesses: { ...strong.businesses, next: id + 1, cases: [item] } });
      // A purchase is never completed, so the bank has no agreement of it to follow: what its form asks of one is not held against the view.
      if (terms.route.mode === 'buy') {
        expect([name, agreements]).toEqual([name, []]);
        continue;
      }
      const end = endOf(terms), dated = agreements.filter((row) => row.until !== null);
      // Every end an outside company's agreement has is one the form tells, at the month the terms say.
      if (!end) {
        expect([name, dated]).toEqual([name, []]);
        continue;
      }
      const until = termAt(terms, end.path);
      expect([name, dated.map((row) => row.until)]).toEqual([name, dated.map(() => until)]);
      const rule = agreements.some((row) => row.renewal.how === 'order') ? 'renewed' : startsAgain(terms) ? 'again' : 'once';
      expect([name, end.ending]).toEqual([name, rule]);
      expect([name, until]).toEqual([name, month + (rule === 'once' ? Number(end.max) : launchTerms.agreementMonths)]);
      expect(end.risks).toContain(launchForm.endings[rule]);
      seen.set(rule, (seen.get(rule) ?? new Set()).add(terms.line));
    }
    // The longest is the form's own, and nobody is left out by mistake.
    expect(launchTerms.onceMonths).toBe(Math.max(...launchForm.fields.filter((field) => field.kind === 'until').map((field) => Number(field.max))));
    expect(Object.fromEntries([...seen].map(([rule, lines]) => [rule, [...lines].sort()]))).toEqual({
      once: ['advisory', 'agentCards', 'brokerDealer', 'networking', 'ownCards', 'privateBanking', 'ria', 'trust'],
      renewed: ['cdc', 'cdcCompany', 'communityDesk', 'customerSwaps', 'investmentBank', 'merchant', 'merchantCompany', 'merchantSub', 'muniDealer', 'muniDealerCompany', 'securitization', 'securitizationOffice', 'swapOffice', 'syndications'],
      again: ['abl', 'agency', 'correspondent_banking', 'equipment', 'fund_finance', 'leasing', 'leasingCompany', 'limitedAgency', 'localAgency', 'protection', 'warehouse_lending'],
    });
  });

  it('moves no study and no figure of the catalog by the length of an agreement that ends for good', () => {
    for (const [name, terms] of proposals) {
      const end = endOf(terms);
      if (end?.ending !== 'once' || terms.route.mode === 'buy') continue;
      const five = withTerm(terms, end.path, month + launchTerms.agreementMonths);
      expect([name, b.engine.businessStudies(strong, terms.line, five)]).toEqual([name, b.engine.businessStudies(strong, terms.line, terms)]);
      expect([name, b.engine.launchReview(strong, five)]).toEqual([name, b.engine.launchReview(strong, terms)]);
    }
  });
});
