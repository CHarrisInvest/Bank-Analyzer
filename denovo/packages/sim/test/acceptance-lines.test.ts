import { addOnsUi, authority, authoritySchema, bankConfig, businessCatalogUi, businessesUi, serviceConfig, serviceRoutes, type AuthorityProfile } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { createEngine, type DecisionPatch, type GameState } from '../src/index';
import rawAuthority from '../../config/data/businesses/authority.json' with { type: 'json' };
import { discharged } from '../src/businesses/companies';
import { commercialCards, exposure } from '../src/businesses/powers';
import { unpack } from '../src/businesses/profit';
import { companyBench, need } from '../bin/company-lines';
import { example as brokerage, openBroker } from '../bin/brokerage';
import { stormAssets } from '../bin/insurer-market';
import { setup as bookSetup } from '../bin/servicing';
import { engine as broker } from '../bin/treasury';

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
  /** The bank's own book from its first day (9.P1): its name in the catalog, its row in the accounts, and the products that are of it and of no other. */
  readonly books?: { readonly name: string; readonly row: string; readonly products: readonly string[] };
  /** A part of other lines' agreements: each step of the add-on trees that opens it, with the lines whose agreement has it (none for an approval of the bank's) and where it stands in the agreement. */
  readonly within?: Readonly<Record<string, readonly [lines: readonly string[], term: string | null]>>;
  /** Not built, by a decision of the owner. */
  readonly left?: string;
}
/** A million dollars, in cents. */
const M = 100_000_000;
const desk = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, ['B', ALL]] as const));
const CATALOG: readonly Catalogued[] = [
  { no: 1, name: 'Consumer deposits & debit', books: { name: 'Consumer deposits and debit cards', row: 'consumerDeposits', products: ['dda_consumer', 'checking_interest', 'savings', 'cd_3m', 'cd_60m'] } },
  { no: 2, name: 'Business deposits & cash management basics', books: { name: 'Business deposits', row: 'businessDeposits', products: ['dda_business'] } },
  { no: 3, name: 'Treasury management', lines: desk('treasury'), advice: /^\$300 million of assets, or 150 business customers/,
    services: Object.fromEntries(['achOrigin', 'remoteCapture', 'positivePay', 'lockbox', 'reconciliation', 'domesticWire', 'internationalWire', 'sweep', 'integratedPayables'].map((id) => [id, ['B', SERVICE]] as const)) },
  { no: 4, name: 'Merchant services', lines: { ...desk('merchant', 'merchantSub'), merchantCompany: ['H', ALL] }, advice: /\$1 billion of card sales a year/ },
  { no: 5, name: 'Credit cards — agent bank program', lines: desk('agentCards'), advice: /^Any size/ },
  { no: 6, name: 'Credit cards — own issuing', lines: desk('ownCards'), advice: /25,000 card accounts/ },
  { no: 7, name: 'Consumer lending', books: { name: 'Consumer lending', row: 'consumer', products: ['auto_direct', 'personal_installment'] } },
  { no: 8, name: 'Indirect auto / dealer finance', books: { name: 'Auto loans through dealers', row: 'indirect', products: ['auto_indirect'] } },
  { no: 9, name: 'Residential mortgage — portfolio', books: { name: 'Home loans kept', row: 'portfolio', products: ['res_1st_fixed30'] } },
  { no: 10, name: 'Mortgage banking', lines: { ...desk('mortgage'), mortgageOffice: ['H', OWN] }, advice: /\$250 million of home loans made in a year/ },
  { no: 11, name: 'Mortgage servicing', lines: { ...desk('servicing'), servicingOffice: ['H', OWN] }, advice: /^5,000 loans/ },
  { no: 12, name: 'FHA/VA/USDA lending; Ginnie Mae issuer', within: {
    fhaVaLender: [[], null], mortgageGovernment: [['mortgage', 'mortgageOffice'], 'mortgage.product'], ginnie: [['mortgage', 'mortgageOffice'], 'mortgage.agency'], servicingGovernment: [['servicing', 'servicingOffice'], 'servicing.government'],
  } },
  { no: 13, name: 'Mortgage warehouse lending', lines: desk('warehouse_lending'), advice: /^\$1 billion of assets/ },
  { no: 14, name: 'Commercial lending', books: { name: 'Commercial lending', row: 'commercial', products: ['ci_term', 'cre_owner_occ'] } },
  { no: 15, name: 'SBA lending (7(a), 504), USDA B&I', lines: desk('sba'), advice: /^(20|Twenty|twenty) guaranteed loans a year/ },
  { no: 16, name: 'Agricultural lending', books: { name: 'Farm lending', row: 'agriculture', products: ['farmland', 'ag_production'] } },
  { no: 17, name: 'Asset-based lending', lines: desk('abl'), advice: /^\$2 billion of assets/ },
  { no: 18, name: 'Equipment leasing', lines: { ...desk('equipment', 'leasing'), leasingCompany: ['H', ALL] }, advice: /^\$500 million of assets/ },
  { no: 19, name: 'NDFI / fund finance / specialty lending', lines: desk('fund_finance'), advice: /^\$5 billion of assets/ },
  { no: 20, name: 'Loan syndications and participations desk', lines: desk('syndications'), advice: /^\$3 billion of assets/ },
  { no: 21, name: 'Customer interest-rate derivatives', lines: desk('customerSwaps', 'swapOffice'), advice: /^\$1 billion of assets/ },
  { no: 22, name: 'Public finance', books: { name: 'Public finance', row: 'public', products: ['municipal_loans', 'public_funds'] } },
  { no: 23, name: 'Correspondent banking', lines: desk('correspondent_banking'), advice: /^\$5 billion of assets/ },
  { no: 24, name: 'Trust department', lines: desk('trust'), advice: /^\$300 million of assets, or \$250 million of clients’ assets/,
    services: Object.fromEntries(['estate', 'custody', 'institutional', 'retirement', 'collective'].map((id) => [id, ['B', ['build']]] as const)) },
  { no: 25, name: 'Wealth management / private banking', lines: { privateBanking: ['B', OWN], ria: ['H', OWN], advisory: ['B', OWN] }, advice: /^\$100 million of clients’ assets/ },
  { no: 26, name: 'Retail brokerage — networking arrangement', lines: { networking: ['B', ['partner']] }, advice: /^Any size/ },
  { no: 27, name: 'Broker-dealer subsidiary', lines: { brokerDealer: ['H', OWN] }, advice: /^\$500 million of clients’ assets/ },
  { no: 28, name: 'Annuity sales', within: { brokerAnnuity: [['brokerDealer', 'networking'], 'annuity'] } },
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
/** The same bank, to be read and never played. */
const looked = engine.load(strong);
const view = engine.businessCatalog(looked);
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
  'agentCards', 'ownCards', 'merchant', 'merchantSub', 'merchantCompany', 'mortgage', 'mortgageOffice', 'servicingOffice', 'correspondent_banking', 'trust', 'networking', 'privateBanking', 'ria', 'advisory', 'brokerDealer',
  'protection', 'localAgency', 'limitedAgency', 'agency', 'muniDealer', 'investmentBank', 'insurer', 'communityDesk', 'cdc', 'cdcCompany', 'settlement', 'title',
];
/** What has customers by then, and so something a price may be asked for. */
const SELLS: readonly string[] = ['treasury', ...EARNS];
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
    case 'mortgage': case 'mortgageOffice': case 'settlement': case 'title':
      return b.sign(s, { modes: { mortgageSales: 'manual' }, loanSales: { mortgageShare: { res_1st_fixed30: 1 } } });
    default:
  }
}
/** Income of the last month in the line's own row, or of a mortgage office's work in the bank's: fees, or interest. */
function earned(s: GameState, id: number): number {
  const month = engine.performance(s, { cut: 'line', span: 'month', books: 'company' });
  if (month.why !== null) throw Error(month.why);
  const figures = month.rows.find((one) => one.business === id)?.figures, office = month.offices.find((one) => one.id === id);
  return Math.max(figures?.fees ?? 0, figures?.interestIncome ?? 0, office?.fees ?? 0, office?.interest ?? 0);
}

/** The bank with this line at work, for the services that are part of it. */
const hosts = new Map<string, Uint8Array>();
function hosting(line: string): Uint8Array {
  let saved = hosts.get(line);
  if (!saved) {
    const s = engine.load(strong);
    enter(s, line);
    hosts.set(line, (saved = engine.save(s)));
  }
  return saved;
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

  /** A bank with borrowers for each book in its county, a dealer who sends it car loans, and a town that banks with it: a year and a half of it. */
  const lender = () => {
    const demand = { auto_direct: 0.03, personal_installment: 0.02, res_1st_fixed30: 0.1, ci_term: 0.05, cre_owner_occ: 0.03, farmland: 0.03, ag_production: 0.03, municipal_loans: 0.03 };
    const { standin } = bankConfig, books = createEngine({ ...bankConfig, standin: { ...standin, loans: { ...standin.loans, annualDemandShareOfDeposits: demand } } }, { checkInvariants: true });
    const s = books.newGame(bookSetup), sign = (patch: DecisionPatch) => { expect(books.submitDecisions(s, patch)).toMatchObject({ ok: true }); };
    // A new bank's plan has none of these books in it: this is of the books, not of the plan.
    s.plan = null;
    sign({ loanOffered: Object.fromEntries(Object.keys(demand).map((id) => [id, true])), partners: { development: 'active' }, wholesale: { publicFunds: { bid: true, spread: 0.01 } } });
    for (let k = 0; k < 18; k++) {
      const { offers, programs } = s.programs.partners, dealer = offers.find((one) => books.catalog.loans[one.product]?.id === 'auto_indirect');
      if (dealer && programs.length === 0) sign({ partnerActions: [{ kind: 'accept', offer: dealer.id }] });
      books.advance(s, { target: { months: 1 }, stopOn: [] });
    }
    const accounts = books.performance(s, { cut: 'line', span: 'trailing', books: 'bank' });
    if (accounts.why !== null) throw Error(accounts.why);
    return { books, s, accounts, facts: unpack(books.catalog, need(s.management.history.at(-1))), income: books.statements(s, { scope: 'bank', span: 'trailing' }).income.totals };
  };
  let kept: ReturnType<typeof lender> | undefined;
  const bank = () => (kept ??= lender());
  const own = CATALOG.flatMap(({ no, books }) => (books ? [[no, books.name, books] as const] : []));

  it.each(own)('%i, %s, is the bank’s own book: its products, and a row of the accounts that earns', (_, name, { row, products }) => {
    expect(businessCatalogUi.books.filter((book) => book.name === name)).toHaveLength(1);
    const { accounts, facts } = bank();
    // Each product is told under this book and under no other.
    for (const id of products) expect([id, [...new Set(facts.filter((fact) => fact.product === id).map((fact) => fact.line))]]).toEqual([id, [row]]);
    const told = accounts.rows.filter((one) => one.key === row);
    expect(told).toHaveLength(1);
    expect(told[0]?.kind).toBe('book');
    const { averageBalance, interestIncome, interestExpense, fees } = need(told[0]).figures;
    expect(averageBalance).toBeGreaterThan(0);
    // Loans earn interest; deposits are paid it, or bring fees.
    expect(row.endsWith('Deposits') ? Math.min(interestExpense, fees) : interestIncome).toBeGreaterThan(0);
  });

  it('gives those eight books rows that add up to the bank’s income statement, line by line', () => {
    const { accounts, income } = bank(), of = (what: 'net' | 'interestIncome' | 'interestExpense' | 'provision') => accounts.rows.reduce((sum, one) => sum + one.figures[what], 0);
    expect(accounts.rows.filter((one) => one.kind === 'book' && one.key !== 'alm').map((one) => one.key).sort()).toEqual(own.map(([, , { row }]) => row).sort());
    expect([of('net'), of('interestIncome'), of('interestExpense'), of('provision')]).toEqual([income.netIncome, income.interestIncome, income.interestExpense, income.provision]);
    expect(of('net')).toBe(accounts.statement);
  });
});

describe('Phase 9 acceptance: the add-on trees of 12 §5', () => {
  const { steps } = engine.addonTrees(looked);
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

describe('Phase 9 acceptance: the two numbers that are parts of other lines', () => {
  const { steps } = engine.addonTrees(looked);
  const parts = CATALOG.flatMap(({ no, within = {} }) => Object.entries(within).map(([id, [lines, term]]) => [no, id, lines, term] as const));
  it.each(parts)('%i: %s is a step of the game, in the agreement of its lines', (_, id, lines, term) => {
    const found = steps.filter((one) => one.id === id);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ lines, term });
    expect(need(addOnsUi.steps[id]).name).toMatch(/^[A-Z]/);
  });

  it('12: makes, pools and services loans the government insures, once each approval is in hand and not before', () => {
    const { standin } = bankConfig, house = createEngine({ ...bankConfig, standin: { ...standin, loans: { ...standin.loans, annualDemandShareOfDeposits: { res_fha_va: 0.1 } } } }, { checkInvariants: true });
    const s = house.newGame(bookSetup), play = (months: number) => { house.advance(s, { target: { months }, stopOn: [] }); }, sign = (patch: DecisionPatch) => { expect(house.submitDecisions(s, patch)).toMatchObject({ ok: true }); };
    const offered = { loanOffered: { res_fha_va: true } }, route = { mode: 'build', producers: 2, rampMonths: 1, platformCents: 0 } as const;
    expect(house.submitDecisions({ ...s }, offered).ok).toBe(false);
    sign({ approvals: ['fhaVaLender'] });
    play(5);
    sign({ ...offered, modes: { mortgageSales: 'manual' }, loanSales: { mortgageShare: { res_fha_va: 1 } }, business: { action: 'launch', id: 1, month: 5, terms: { line: 'mortgage', route, mortgage: { product: 'res_fha_va', agency: 'ginnie', rural: false } } } });
    play(1);
    sign({ business: { action: 'launch', id: 2, month: 6, terms: { line: 'servicing', route, servicing: { government: true, fairValue: false } } } });
    // Issuing for Ginnie Mae is a review of its own.
    expect(need(s.businesses.cases[0]).reviews.map((review) => review.kind)).toContain('ginnie');
    for (const id of [1, 2]) {
      for (let k = 0; need(s.businesses.cases[id - 1]).status !== 'effective'; k++) {
        if (k > 20) throw Error('Never effective');
        play(1);
        if (need(s.businesses.cases[id - 1]).status === 'expired') sign({ business: { action: 'renew', id, month: s.meta.monthIndex } });
      }
      sign({ entityOrders: [{ action: 'commit', id, month: s.meta.monthIndex, amount: 0 }] });
      play(1);
    }
    const month = s.meta.monthIndex, policy = { limit: 640_000_000 };
    sign({ mortgage: { id: 1, month, policy: { ...policy, channel: 'retail', hedge: 1, processors: 2, execution: 'ginnie' } }, servicing: { id: 2, month, policy: { ...policy, retain: true, utilization: 1 } } });
    play(8);
    // Pooled through Ginnie Mae, with the rights to service them kept.
    const made = need(s.mortgages?.[0]).history, kept = need(s.entityBooks?.servicing?.[0]).history;
    expect(made.some((h) => h.delivered > 0 && h.delivery === 'ginnie')).toBe(true);
    expect(made.some((h) => h.msr > 0)).toBe(true);
    expect(kept.some((h) => h.fees > 0)).toBe(true);
  });

  it('28: sells annuities to the clients of a broker’s program, and earns by it', () => {
    const months = (contract: typeof brokerage) => {
      const s = openBroker(contract);
      // Its broker's licenses take three months more than its other services.
      broker.advance(s, { target: { months: 13 }, stopOn: [] });
      return need(s.entityBooks?.services?.desks[0]).history.flatMap((h) => h.wealth?.broker ?? []);
    };
    const { annuity, ...none } = brokerage, most = (closes: ReturnType<typeof months>, what: 'annuity' | 'insurance') => Math.max(...closes.map((close) => close[what]));
    expect(annuity).toBeDefined();
    const sold = months(brokerage), without = months(none);
    expect([most(sold, 'annuity') > 0, most(sold, 'insurance') > 0]).toEqual([true, true]);
    expect([most(without, 'annuity'), most(without, 'insurance')]).toEqual([0, 0]);
  });
});

describe('Phase 9 acceptance: every business, from its proposal to its end', () => {
  it.each(table)('%i %s: its note, its owner, its ways in and what each must reach', (_, id, { owner, ways, advice }) => {
    const p = profileOf(id), s = looked, words = need(businessesUi.lines[id]);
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
    const p = profileOf(id), s = engine.load(p.addonOf ? hosting(p.addonOf) : strong), at = enter(s, id);
    // As it stands once it is open, for closing it at once below: a save of it opens as the same game.
    const soon = engine.load(engine.save(s));
    expect(engine.hash(soon)).toBe(engine.hash(s));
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
    // The licensed mortgage office finds borrowers for the bank, which makes and sells the loans (9.6.2): what its work earns and costs is in the bank's row of mortgage banking, and is told as the office's own beside it. It is the only such line.
    const bank = accounts.rows.find((one) => one.key === 'mortgage')?.figures;
    expect(accounts.offices.map((one) => [one.id, one.line, one.fees, one.interest, one.direct])).toEqual(id === 'mortgageOffice' ? [[at, id, bank?.fees, bank?.interestIncome, bank?.direct]] : []);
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
    // Selling it: a price asked while it has customers, or why not. Until Phase 10 nobody answers (9.P1a): it stays the bank's and no cent moves.
    expect(act('offer').why === null).toBe(SELLS.includes(id));
    if (act('offer').why !== null) expect(act('offer').why).toMatch(/^There is nothing to sell/);
    else {
      const asked = structuredClone(s), never = s;
      b.sign(asked, { business: { action: 'offer', id: at, month: s.meta.monthIndex, share: 1, askingCents: M } });
      b.play(asked);
      b.play(never);
      expect(b.caseOf(asked, at)).toMatchObject({ status: b.caseOf(never, at).status, offer: { askingCents: M, share: 1 } });
      expect(asked.bank.ledger.balances).toEqual(never.bank.ledger.balances);
      expect(asked.entityBooks?.children.map((child) => child.ledger.balances)).toEqual(never.entityBooks?.children.map((child) => child.ledger.balances));
    }
    b.sign(s, b.act(s, 'runoff', at));
    b.play(s);
    expect(b.caseOf(s, at).status).toBe('runoff');
    // Closed as soon as it stands, nothing is left of it within a year; a service of the trust department ends with the department.
    b.sign(soon, b.act(soon, 'runoff', at));
    b.play(soon);
    if (host !== at) { b.sign(soon, b.act(soon, 'runoff', host)); b.play(soon); }
    for (let k = 0; !discharged(soon, b.caseOf(soon, at), soon.meta.monthIndex); k++) {
      if (k > 12) throw Error(`${id} never ends`);
      b.play(soon);
    }
  });
});
