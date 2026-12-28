import { addOnsUi, authority, authoritySchema, bankConfig, businessCatalogUi, businessesUi, serviceConfig, serviceRoutes, type AuthorityProfile } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import type { GameState } from '../src/index';
import rawAuthority from '../../config/data/businesses/authority.json' with { type: 'json' };
import { discharged } from '../src/businesses/companies';
import { commercialCards, exposure } from '../src/businesses/powers';
import { companyBench, need } from '../bin/company-lines';
import { stormAssets } from '../bin/insurer-market';

/**
 * Phase 9's acceptance, line by line (23_roadmap.md; Stage 36, A1): "each business has config, engine, P&L, KPIs, add-ons,
 * recommendation notes, launch modes, and exit paths". The list below is copied by hand from 12_business_lines.md §§3 and 5
 * and from 9.P1b, never from the code: a line left out, added or counted twice fails here. Every business is entered by the
 * same door, on the terms the game itself proposes, and is played from its signing to the end of its winding down.
 */
type Way = 'partner' | 'build' | 'liftout' | 'buy';
const ALL: readonly Way[] = ['partner', 'build', 'liftout', 'buy'];
const OWN: readonly Way[] = ['build', 'liftout', 'buy'];
const SERVICE: readonly Way[] = ['partner', 'build'];
/** 12 §3's legend: the bank or its subsidiary, a holding company's, a financial holding company's. */
const LETTER = { bank: 'B', bank_sub: 'B', financial_sub: 'B', bhc_sub: 'H', fhc_sub: 'F' } as const;
type Letter = (typeof LETTER)[keyof typeof LETTER];

interface Catalogued {
  readonly no: number;
  readonly name: string;
  /** What the game calls it, who owns it there, and the ways it has. None where the row says where it is instead. */
  readonly lines?: Readonly<Record<string, readonly [Letter, readonly Way[]]>>;
  /** Services of the line that are signed for by themselves. */
  readonly services?: Readonly<Record<string, readonly [Letter, readonly Way[]]>>;
  /** The size 12 §3 recommends, as the player reads it. */
  readonly advice?: RegExp;
  /** The bank's own books from its first day (9.P1; `productAttribution`): products that must belong to it. */
  readonly books?: readonly string[];
  /** A part of other lines' agreements, by the steps of the add-on trees that open it. */
  readonly within?: readonly string[];
  /** Not built, by a decision of the owner. */
  readonly left?: string;
}
/** A million dollars, in cents. */
const M = 100_000_000;
const desk = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, ['B', ALL]] as const));
const CATALOG: readonly Catalogued[] = [
  { no: 1, name: 'Consumer deposits & debit', books: ['Consumer deposits and debit cards'] },
  { no: 2, name: 'Business deposits & cash management basics', books: ['Business deposits'] },
  { no: 3, name: 'Treasury management', lines: desk('treasury'), advice: /^\$300 million of assets, or 150 business customers/,
    services: Object.fromEntries(['achOrigin', 'remoteCapture', 'positivePay', 'lockbox', 'reconciliation', 'domesticWire', 'internationalWire', 'sweep', 'integratedPayables'].map((id) => [id, ['B', SERVICE]] as const)) },
  { no: 4, name: 'Merchant services', lines: { ...desk('merchant', 'merchantSub'), merchantCompany: ['H', ALL] }, advice: /\$1 billion of card sales a year/ },
  { no: 5, name: 'Credit cards — agent bank program', lines: desk('agentCards'), advice: /^Any size/ },
  { no: 6, name: 'Credit cards — own issuing', lines: desk('ownCards'), advice: /25,000 card accounts/ },
  { no: 7, name: 'Consumer lending', books: ['Consumer lending'] },
  { no: 8, name: 'Indirect auto / dealer finance', books: ['Auto loans through dealers'] },
  { no: 9, name: 'Residential mortgage — portfolio', books: ['Home loans kept'] },
  { no: 10, name: 'Mortgage banking', lines: { ...desk('mortgage'), mortgageOffice: ['H', OWN] }, advice: /\$250 million of home loans made in a year/ },
  { no: 11, name: 'Mortgage servicing', lines: { ...desk('servicing'), servicingOffice: ['H', OWN] }, advice: /^5,000 loans/ },
  { no: 12, name: 'FHA/VA/USDA lending; Ginnie Mae issuer', within: ['fhaVaLender', 'mortgageGovernment', 'ginnie', 'servicingGovernment'] },
  { no: 13, name: 'Mortgage warehouse lending', lines: desk('warehouse_lending'), advice: /^\$1 billion of assets/ },
  { no: 14, name: 'Commercial lending', books: ['Commercial lending'] },
  { no: 15, name: 'SBA lending (7(a), 504), USDA B&I', lines: desk('sba'), advice: /^(20|Twenty|twenty) guaranteed loans a year/ },
  { no: 16, name: 'Agricultural lending', books: ['Farm lending'] },
  { no: 17, name: 'Asset-based lending', lines: desk('abl'), advice: /^\$2 billion of assets/ },
  { no: 18, name: 'Equipment leasing', lines: { ...desk('equipment', 'leasing'), leasingCompany: ['H', ALL] }, advice: /^\$500 million of assets/ },
  { no: 19, name: 'NDFI / fund finance / specialty lending', lines: desk('fund_finance'), advice: /^\$5 billion of assets/ },
  { no: 20, name: 'Loan syndications and participations desk', lines: desk('syndications'), advice: /^\$3 billion of assets/ },
  { no: 21, name: 'Customer interest-rate derivatives', lines: desk('customerSwaps', 'swapOffice'), advice: /^\$1 billion of assets/ },
  { no: 22, name: 'Public finance', books: ['Public finance'] },
  { no: 23, name: 'Correspondent banking', lines: desk('correspondent_banking'), advice: /^\$5 billion of assets/ },
  { no: 24, name: 'Trust department', lines: desk('trust'), advice: /^\$300 million of assets, or \$250 million of clients’ assets/,
    services: Object.fromEntries(['estate', 'custody', 'institutional', 'retirement', 'collective'].map((id) => [id, ['B', ['build']]] as const)) },
  { no: 25, name: 'Wealth management / private banking', lines: { privateBanking: ['B', OWN], ria: ['H', OWN], advisory: ['B', OWN] }, advice: /^\$100 million of clients’ assets/ },
  { no: 26, name: 'Retail brokerage — networking arrangement', lines: { networking: ['B', ['partner']] }, advice: /^Any size/ },
  { no: 27, name: 'Broker-dealer subsidiary', lines: { brokerDealer: ['H', OWN] }, advice: /^\$500 million of clients’ assets/ },
  { no: 28, name: 'Annuity sales', within: ['brokerAnnuity'] },
  { no: 29, name: 'Credit-related insurance / debt protection', lines: { protection: ['B', SERVICE] }, advice: /^Any size/ },
  // One number and three powers: a small place's bank, a holding company's credit insurance alone, and a full agency.
  { no: 30, name: 'Insurance agency', lines: { localAgency: ['B', ALL], limitedAgency: ['H', ALL], agency: ['F', ALL] }, advice: /^(\$3 million of premiums a year|Any size)/ },
  { no: 31, name: 'Insurance underwriting', lines: { insurer: ['F', ALL] }, advice: /^Very large groups only/ },
  { no: 32, name: 'Investment banking / M&A advisory / debt placement', lines: { investmentBank: ['F', ALL] }, advice: /^\$10 billion of assets/ },
  { no: 33, name: 'Municipal underwriting', lines: { ...desk('muniDealer'), muniDealerCompany: ['H', ALL] }, advice: /^\$5 billion of assets/ },
  { no: 34, name: 'Securitization program', lines: desk('securitization', 'securitizationOffice'), advice: /^\$250 million to \$500 million of loans sold/ },
  { no: 35, name: 'BaaS / sponsor bank', lines: desk('baas_sponsor'), advice: /^\$500 million of assets/ },
  { no: 36, name: 'Prepaid & payroll cards; HSA custody', lines: desk('prepaid_payroll', 'hsa_custodian'), advice: /^10,000 accounts/ },
  { no: 37, name: 'Community development', lines: { ...desk('communityDesk', 'cdc'), cdcCompany: ['H', ALL] }, advice: /^Any size/ },
  { no: 38, name: 'Title / settlement services', lines: { settlement: ['H', ALL], title: ['F', ALL] }, advice: /many home loans/ },
  { no: 39, name: 'Merchant banking', left: '9.P1b' },
  { no: 40, name: 'Data processing / tech services to other banks', lines: { processing: ['H', OWN] }, advice: /^\$10 billion of assets/ },
  { no: 41, name: 'BOLI', left: '9.P1b' },
  // The boxes are an order of the bank's; debit cards and machines are its books; check printing and new surcharges are left out.
  { no: 42, name: 'Safe deposit boxes, check printing, ATM network', left: '9.P1b, but for the boxes' },
];

/** 12 §5's trees, by the step the game has for each name in them and the step it is drawn under. */
const TREES: Readonly<Record<string, string | null>> = {
  networking: null, brokerDealer: 'networking', brokerSweep: 'brokerDealer', brokerOptions: 'brokerDealer', brokerMargin: 'brokerOptions', brokerRobo: 'brokerDealer', brokerCrypto: 'brokerDealer', brokerResearch: 'brokerDealer',
  trust: null, estate: 'trust', custody: 'trust', institutional: 'custody', retirement: 'trust',
  homeLoansKept: null, mortgage: 'homeLoansKept', servicing: 'mortgage', servicingKept: 'servicing', subservicing: 'servicing', mortgageGovernment: 'mortgage', ginnie: 'mortgageGovernment', mortgageCorrespondent: 'mortgage', mortgageBroker: 'mortgage',
  businessDeposits: null, treasury: 'businessDeposits', achOrigin: 'treasury', remoteCapture: 'treasury', positivePay: 'treasury', lockbox: 'treasury', reconciliation: 'treasury', domesticWire: 'treasury', internationalWire: 'treasury', sweep: 'treasury', businessCards: 'treasury', integratedPayables: 'businessCards',
  agentCards: null, ownCards: 'agentCards', cardRewards: 'ownCards', coBrand: 'cardRewards',
  merchantReferral: null, merchantIso: 'merchantReferral', merchantOwn: 'merchantIso',
  commercialLending: null, sba: 'commercialLending', sbaPreferred: 'sba', sbaSales: 'sbaPreferred', customerSwaps: 'commercialLending', syndications: 'customerSwaps',
};

const entries = CATALOG.flatMap(({ no, lines = {}, services = {}, advice }) => [
  ...Object.entries(lines).map(([id, [owner, ways]]) => ({ no, id, owner, ways, advice, service: false })),
  ...Object.entries(services).map(([id, [owner, ways]]) => ({ no, id, owner, ways, advice: /^Any size, once /, service: true })),
]);
const table = entries.map((entry) => [entry.no, entry.id, entry] as const);

/** A financial holding company of a national bank, in a small place and in county markets, with money and good standing. */
const assets = stormAssets(0.02, 0.01);
Object.assign(assets.regional.table.columns, { population: Float64Array.from([4000, 4000, 4000]) });
const b = companyBench(bankConfig, true, assets);
const { engine } = b;
const strong = engine.save(b.opening());
const view = engine.businessCatalog(engine.load(strong));
const profileOf = (id: string): AuthorityProfile => need(authority.profiles.find((one) => one.id === id));

/** Takes a desk's first customers in at the pace a player may set. */
function welcome(s: GameState, id: number, months: number) {
  b.sign(s, { service: { month: s.meta.monthIndex, lines: [{ id, policy: { ...serviceConfig.defaults, growth: 150 } }] } });
  b.play(s, months);
}
/** Signs for a line on the terms the game proposes, waits for its approvals, forms its company and pays for its setup; first whatever it is part of. */
function enter(s: GameState, line: string): number {
  const p = profileOf(line), before = s.businesses.cases.find((one) => one.terms.line === line && one.status === 'effective');
  if (before) return before.id;
  if (p.addonOf) enter(s, p.addonOf);
  if (line === 'integratedPayables') { welcome(s, enter(s, 'ownCards'), 6); expect(commercialCards(s)).toBeGreaterThan(0); }
  const { terms } = need(engine.launchProposal(s, line, p.modes.includes('build') ? 'build' : 'partner')), id = s.businesses.next;
  b.sign(s, { business: { action: 'launch', id, month: s.meta.monthIndex, terms } });
  for (let k = 0; b.caseOf(s, id).status !== 'effective'; k++) {
    if (k > 30 || ['refused', 'cancelled'].includes(b.caseOf(s, id).status)) throw Error(`${line} never effective: ${b.caseOf(s, id).status}`);
    b.play(s);
    if (b.caseOf(s, id).status === 'expired') b.sign(s, b.act(s, 'renew', id));
  }
  if (p.entity !== 'bank') b.form(s, id);
  b.sign(s, b.batch(s, [id, 'commit', exposure(terms.route)]));
  b.play(s);
  return id;
}

/** Lines that earn within fourteen months of their opening on the orders below. The others earn on orders of their own, in tests of their own (`docs/spec/phase_9_acceptance.md`). */
const EARNS: readonly string[] = [
  'agentCards', 'ownCards', 'merchant', 'merchantSub', 'merchantCompany', 'mortgage', 'servicingOffice', 'correspondent_banking', 'trust', 'networking', 'privateBanking', 'ria', 'advisory', 'brokerDealer',
  'protection', 'localAgency', 'limitedAgency', 'agency', 'muniDealer', 'investmentBank', 'insurer', 'communityDesk', 'cdc', 'cdcCompany', 'settlement', 'title',
];
/** What a player signs a month after the desk stands, so that work may come: wide bounds, a contract, or the bank's home loans sold. */
function ask(s: GameState, line: string, id: number) {
  const at = { id, month: s.meta.monthIndex }, by = { mode: 'policy', review: true } as const;
  switch (line) {
    case 'muniDealer': case 'investmentBank':
      return b.sign(s, { underwriting: { ...at, policy: { ...by, utilization: 1, commitment: 50 * M, inventory: 100 * M, spread: 0, revenue: true, override: false, ...(line === 'investmentBank' ? { equity: true, services: true } : {}) } } });
    case 'insurer':
      return b.sign(s, { insurer: { ...at, policy: { ...by, margin: bankConfig.insurer.capital.margin, writing: { price: 'standard', premium: 100 * M, utilization: 1 }, invest: { share: 0.8, other: 0.4, months: 24 } } } });
    case 'communityDesk': case 'cdc': case 'cdcCompany':
      return b.sign(s, { community: { ...at, policy: { ...by, total: 20 * M, each: 2.5 * M, spread: 0, loans: true, deposits: true } } });
    case 'servicingOffice':
      return b.sign(s, { servicing: { ...at, policy: { retain: false, limit: 6.4 * M, utilization: 1 }, contract: 2 * M } });
    case 'mortgage': case 'settlement': case 'title':
      return b.sign(s, { modes: { mortgageSales: 'manual' }, loanSales: { mortgageShare: { res_1st_fixed30: 1 } } });
    default:
  }
}
/** Income of the last month in the line's own row: fees, or interest. */
function earned(s: GameState, id: number): number {
  const month = engine.performance(s, { cut: 'line', span: 'month', books: 'company' });
  if (month.why !== null) throw Error(month.why);
  const figures = month.rows.find((one) => one.business === id)?.figures;
  return Math.max(figures?.fees ?? 0, figures?.interestIncome ?? 0);
}

describe('Phase 9 acceptance: the catalog of 12 §3', () => {
  it('has each of the 42 numbers once, and says of each what it is', () => {
    expect(CATALOG.map((row) => row.no)).toEqual(Array.from({ length: 42 }, (_, i) => i + 1));
    for (const { no, lines, books, within, left } of CATALOG) expect([no, [lines, books, within, left].filter(Boolean).length]).toEqual([no, 1]);
    expect(CATALOG.filter((row) => row.lines).map((row) => row.no)).toHaveLength(29);
    expect(CATALOG.filter((row) => row.books).map((row) => row.no)).toEqual([1, 2, 7, 8, 9, 14, 16, 22]);
    expect(CATALOG.filter((row) => row.within).map((row) => row.no)).toEqual([12, 28]);
    expect(CATALOG.filter((row) => row.left).map((row) => row.no)).toEqual([39, 41, 42]);
  });

  it('is what the game offers, no line more and none twice', () => {
    const ids = entries.map((entry) => entry.id), sorted = [...ids].sort();
    expect(new Set(ids).size).toBe(60);
    expect(authority.profiles.map((p) => p.id).sort()).toEqual(sorted);
    expect(businessesUi.families.flatMap((family) => family.lines).sort()).toEqual(sorted);
    expect(view.lines.map((line) => line.id).sort()).toEqual(sorted);
    // Every add-on of the game is a service in the list above, and is signed for beside its host alone.
    expect(authority.profiles.filter((p) => p.addonOf).map((p) => p.id).sort()).toEqual(entries.filter((entry) => entry.service).map((entry) => entry.id).sort());
    // The two left out are nowhere under another name.
    expect(JSON.stringify([businessesUi.lines, businessCatalogUi.books])).not.toMatch(/merchant banking|private equity|life insurance the bank owns/i);
  });

  it('reads its config by its schema, and refuses it with a way that is none', () => {
    expect(authoritySchema.parse(rawAuthority).profiles).toHaveLength(60);
    const broken = structuredClone(rawAuthority) as { profiles: { modes: string[] }[] };
    need(broken.profiles[0]).modes = ['franchise'];
    expect(authoritySchema.safeParse(broken).success).toBe(false);
  });

  it.each(CATALOG.flatMap((row) => (row.books ?? []).map((name) => [row.no, name] as const)))('%i is the bank’s own book from its first day: %s', (_, name) => {
    expect(businessCatalogUi.books.filter((book) => book.name === name)).toHaveLength(1);
  });

  it('gives those books a result of their own in the bank’s accounts, beside its businesses', () => {
    const s = engine.load(strong), accounts = engine.performance(s, { cut: 'line', span: 'trailing', books: 'bank' });
    if (accounts.why !== null) throw Error(accounts.why);
    expect(accounts.rows.some((row) => row.kind === 'book')).toBe(true);
    expect(accounts.rows.reduce((sum, row) => sum + row.figures.net, 0)).toBe(accounts.statement);
  });
});

describe('Phase 9 acceptance: the add-on trees of 12 §5', () => {
  const { steps } = engine.addonTrees(engine.load(strong));
  it.each(Object.entries(TREES))('has %s, under %s', (id, under) => {
    const step = need(steps.find((one) => one.id === id));
    expect(steps.filter((one) => one.id === id)).toHaveLength(1);
    // The step it grows out of, or one it stands on by another road that leads back to it.
    const above = (from: string): string[] => need(steps.find((one) => one.id === from)).on.flatMap((on) => [on.step, ...above(on.step)]);
    if (under === null) expect(step.on).toEqual([]);
    else expect(above(id)).toContain(under);
    // What cannot be taken up says why.
    if (step.state === 'closed') expect(step.missing.length).toBeGreaterThan(0);
    // A step that is a line has the line's one name; any other has its own.
    expect(addOnsUi.steps[id]?.name ?? businessesUi.lines[id]?.name).toMatch(/^[A-Z]/);
  });
});

describe('Phase 9 acceptance: every business, from its proposal to its end', () => {
  it.each(table)('%i %s: its note, its owner, its ways in and what each must reach', (_, id, { owner, ways, advice }) => {
    const p = profileOf(id), s = engine.load(strong), words = need(businessesUi.lines[id]);
    expect(LETTER[p.entity]).toBe(owner);
    expect(words.name).toMatch(/^[A-Z]/);
    expect(words.what).toMatch(/\.$/);
    // The recommendation, with 12's own scale in it, is told and locks nothing: this bank is far smaller than most of them.
    expect(need(businessCatalogUi.advice[id]).says).toMatch(need(advice));
    const line = need(view.lines.find((one) => one.id === id));
    expect(line.ways.map((way) => way.mode)).toEqual(ways);
    for (const mode of ALL) {
      const reasons = businessCatalogUi.notOffered.filter((one) => one.lines.includes(id) && one.modes.includes(mode));
      expect([mode, reasons.length]).toEqual([mode, ways.includes(mode) ? 0 : 1]);
      const proposal = engine.launchProposal(s, id, mode);
      expect([mode, proposal !== null]).toEqual([mode, ways.includes(mode)]);
    }
    // A purchase is a proposal alone (9.P1a): nothing is told of what it must reach. Every other way has its study.
    expect(line.ways.filter((way) => way.proposal).map((way) => way.mode)).toEqual(ways.filter((mode) => mode === 'buy'));
    expect(engine.businessStudies(s, id).map((study) => study.mode)).toEqual(ways.filter((mode) => mode !== 'buy'));
  });

  it.each(table)('%i %s: works in the month, has accounts and measures of its own, and an end', (_, id, { service }) => {
    const s = engine.load(strong), at = enter(s, id), p = profileOf(id);
    const early = engine.save(s);
    if (serviceRoutes[id] && !service) welcome(s, at, 4);
    else b.play(s, 2);
    ask(s, id, at);
    if (EARNS.includes(id)) for (let k = 0; earned(s, at) <= 0; k++) {
      if (k > 14) throw Error(`${id} earns nothing`);
      b.play(s);
    }
    expect(b.caseOf(s, at).status).toBe('effective');
    // The accounts: a row of its own with what it spent, or its host's, and all of them the income statement to the cent.
    const accounts = engine.performance(s, { cut: 'line', span: 'trailing', books: 'company' });
    if (accounts.why !== null) throw Error(accounts.why);
    expect(accounts.rows.reduce((sum, row) => sum + row.figures.net, 0)).toBe(accounts.statement);
    const host = p.addonOf ? need(s.businesses.cases.find((one) => one.terms.line === (p.addonOf === 'custody' ? 'trust' : p.addonOf))).id : at;
    const row = need(accounts.rows.find((one) => one.business === host));
    expect(row.figures.direct).toBeGreaterThan(0);
    // The licensed mortgage office finds borrowers for the bank, which makes and sells the loans (9.6.2): what the office earns and costs once set up is in the bank's row of mortgage banking.
    if (id === 'mortgageOffice') expect(need(accounts.rows.find((one) => one.key === 'mortgage')).figures.direct).toBeGreaterThan(0);
    expect(row.months.some((month) => month.pretax !== 0)).toBe(true);
    const health = engine.businessHealth(s, 'trailing');
    if (health.why !== null) throw Error(health.why);
    expect(health.rows.filter((one) => one.business === host)).toHaveLength(1);
    // Its measures: what it is counted in, what it has now, and its page's own.
    const reach = need(engine.breakEvens(s).find((one) => one.id === at));
    expect(Object.keys(businessCatalogUi.measures)).toContain(reach.measure);
    expect(reach.now).not.toBeNull();
    expect(reach.reached || reach.at !== null || reach.why !== null).toBe(true);
    // A service of the treasury desk is read on the desk's page, as that service.
    expect(engine.familyView(s, at)).toMatchObject(p.addonOf === 'treasury' ? { id: host, service: id } : { id: at });
    // The ways out: closing it, and handing it over where a partner could run it, or why not.
    const orders = need(engine.ordersOpen(s, at)), act = (action: string) => need(orders.acts.find((one) => one.action === action));
    expect(act('runoff').why).toBeNull();
    if (act('convert').why === null) expect(orders.handover?.route.mode).toBe('partner');
    else expect(act('convert').why).toMatch(/^[A-Z].*\.$/);
    b.sign(s, b.act(s, 'runoff', at));
    b.play(s);
    expect(b.caseOf(s, at).status).toBe('runoff');
    // Closed as soon as it stands, nothing is left of it within a year; a service of the trust department ends with the department.
    const soon = engine.load(early);
    b.sign(soon, b.act(soon, 'runoff', at));
    b.play(soon);
    if (host !== at) { b.sign(soon, b.act(soon, 'runoff', host)); b.play(soon); }
    for (let k = 0; !discharged(soon, b.caseOf(soon, at), soon.meta.monthIndex); k++) {
      if (k > 12) throw Error(`${id} never ends`);
      b.play(soon);
    }
    expect(engine.hash(engine.load(engine.save(soon)))).toBe(engine.hash(soon));
  });
});
