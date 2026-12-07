import { capitalConfig, coaConfig, cohortsConfig, creditConfig, depositProducts, funnelConfig, prepaymentConfig, materialConfig, workoutsConfig, statesConfig, salesConfig, programsConfig, policiesConfig, gameConfig, industryConfig, liquidityConfig, loanProducts, macroModelConfig, marketDynamicsConfig, marketStructureConfig, newGameConfig, officesConfig, opexConfig, outlookConfig, playerDefaults, regionalModelConfig, securitiesConfig, standinConfig, taxConfig, tiersConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  advancePipeline,
  applicantMix,
  buildCatalog,
  createClosings,
  createEngine,
  createLoanBook,
  createLoanPlan,
  defaultLoanTerms,
  lendingCapacityOf,
  loanParams,
  marketRatesFromMacro,
  money,
  packSave,
  planLoans,
  readSaveHeader,
  termEffects,
  type BankConfig,
  type GameState,
  type NewGameSetup,
} from '../src/index';
import { fixtureAssets } from './macro-fixture';

const config: BankConfig = { coa: coaConfig, cohorts: cohortsConfig, loanProducts, depositProducts, securities: securitiesConfig, tiers: tiersConfig, credit: creditConfig, funnel: funnelConfig, prepayment: prepaymentConfig, material: materialConfig, workouts: workoutsConfig, states: statesConfig, sales: salesConfig, programs: programsConfig, policies: policiesConfig, standin: standinConfig, opex: opexConfig, tax: taxConfig, capital: capitalConfig, liquidity: liquidityConfig, player: playerDefaults, game: gameConfig, newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig, industry: industryConfig, markets: marketStructureConfig, marketDynamics: marketDynamicsConfig, offices: officesConfig };
const catalog = buildCatalog(config);
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const $ = money.fromDollars;
const T = catalog.tiers;
const at = (id: string) => {
  const i = catalog.loans.findIndex((p) => p.id === id);
  if (i < 0) throw new Error(`no product ${id}`);
  return i;
};
const term = (id: string) => catalog.terms.findIndex((entry) => entry.id === id);
const option = (termId: string, optionId: string) => funnelConfig.terms[term(termId)]?.options.findIndex((entry) => entry.id === optionId) ?? -1;
const levels = (level: number) => catalog.loans.map(() => level);
const sum = (values: ArrayLike<number>) => Array.from(values).reduce((a, b) => a + b, 0);
/** The funnel of a month in which each product is asked for $1 million. */
function funnel(over: { terms?: number[]; tierLimits?: number[]; standards?: number; pricing?: number; economy?: ArrayLike<number> | null } = {}) {
  const plan = createLoanPlan(catalog);
  planLoans(catalog, rates, { countyDeposits: 0, monthsOpen: 0 }, { pricingLevel: levels(over.pricing ?? 3), standardsLevel: levels(over.standards ?? 3), ...(over.terms ? { terms: over.terms } : {}), ...(over.tierLimits ? { tierLimits: over.tierLimits } : {}) }, plan, catalog.loans.map(() => $(1_000_000)), over.economy ?? null);
  return plan;
}
const row = (values: ArrayLike<number>, id: string) => Array.from({ length: T }, (_, t) => values[at(id) * T + t] as number);
/** An economy at rest but for the series named. */
function economy(set: Record<string, number>): Float64Array {
  const values = new Float64Array(catalog.macro.layout.count);
  for (const [name, value] of Object.entries(set)) values[catalog.macro.layout.index[name] as number] = value;
  return values;
}

describe('the origination funnel', () => {
  it('turns applications into approvals by tier and approvals into loans', () => {
    const plan = funnel();
    for (const id of ['auto_direct', 'ci_term']) {
      const kind = catalog.loans[at(id)]?.credit.tiers ?? 'consumer';
      const applications = row(plan.applications, id);
      // Every dollar asked for is an application of some tier, in the mix of the kind of borrower.
      expect(sum(applications)).toBeCloseTo($(1_000_000), -1);
      applications.forEach((applied, t) => expect(applied).toBeCloseTo($(1_000_000) * (tiersConfig[kind].applicantMix[t] as number), -1));
      // Standard credit standards approve each tier's share, and seven in ten of those approved take the loan.
      row(plan.approved, id).forEach((approved, t) => expect(approved).toBeCloseTo((applications[t] as number) * (tiersConfig.standards[2]?.approval[t] ?? 0), -1));
      row(plan.volume, id).forEach((booked, t) => expect(booked).toBeCloseTo((row(plan.approved, id)[t] as number) * funnelConfig.pullThrough, -1));
    }
    // A product the bank does not offer draws no applications.
    const closed = createLoanPlan(catalog);
    planLoans(catalog, rates, { countyDeposits: 0, monthsOpen: 0 }, { pricingLevel: levels(3), standardsLevel: levels(3), offered: catalog.loans.map((p) => p.id !== 'auto_direct') }, closed, catalog.loans.map(() => $(1_000_000)));
    expect(sum(row(closed.applications, 'auto_direct'))).toBe(0);
    expect(sum(row(closed.volume, 'auto_direct'))).toBe(0);
  });

  it('weakens the applicants and tightens every lender in a downturn', () => {
    const mix = applicantMix(catalog, 'consumer', 0.1, []);
    const base = tiersConfig.consumer.applicantMix;
    expect(mix.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    // Ten points of applicants leave the two strongest tiers for the two weakest.
    expect((mix[0] as number) + (mix[1] as number)).toBeCloseTo((base[0] as number) + (base[1] as number) - 0.1, 12);
    expect((mix[3] as number) + (mix[4] as number)).toBeCloseTo((base[3] as number) + (base[4] as number) + 0.1, 12);
    expect(mix[2]).toBeCloseTo(base[2] as number, 12);
    expect(applicantMix(catalog, 'commercial', 0, [])).toEqual(tiersConfig.commercial.applicantMix);

    const calm = funnel();
    const slump = funnel({ economy: economy({ applicantShift: 0.1, tighteningConsumer: 0.5, tighteningBusiness: 0.5, tighteningCommercialRealEstate: 0.5 }) });
    for (const id of ['auto_direct', 'ci_term', 'cre_nonowner_office']) {
      // The same applications, weaker; fewer approved of every tier, by the share the config gives to tightening.
      expect(sum(row(slump.applications, id))).toBeCloseTo(sum(row(calm.applications, id)), -1);
      expect(row(slump.applications, id)[0]).toBeLessThan(row(calm.applications, id)[0] as number);
      expect(row(slump.applications, id)[4]).toBeGreaterThan(row(calm.applications, id)[4] as number);
      expect(sum(row(slump.volume, id))).toBeLessThan(sum(row(calm.volume, id)) * (1 - funnelConfig.tightening.effect * 0.5) + 1);
    }
    // Where lenders ease, the same standard approves more, and never more than every applicant.
    const easy = funnel({ economy: economy({ tighteningConsumer: -0.3 }) });
    expect(sum(row(easy.approved, 'auto_direct'))).toBeGreaterThan(sum(row(calm.approved, 'auto_direct')));
    row(easy.approved, 'auto_direct').forEach((approved, t) => expect(approved).toBeLessThanOrEqual((row(easy.applications, 'auto_direct')[t] as number) + 1));
    // Only the kind of lender that tightened.
    expect(sum(row(easy.approved, 'ci_term'))).toBe(sum(row(calm.approved, 'ci_term')));
  });

  it('holds back the tiers the bank limits', () => {
    const limits = new Array<number>(catalog.loans.length * T).fill(1);
    limits[at('auto_direct') * T + 4] = 0;
    limits[at('auto_direct') * T + 3] = 0.5;
    const plan = funnel({ tierLimits: limits });
    const open = funnel();
    expect(row(plan.volume, 'auto_direct')[4]).toBe(0);
    expect(row(plan.volume, 'auto_direct')[3]).toBeCloseTo((row(open.volume, 'auto_direct')[3] as number) / 2, -1);
    expect(row(plan.volume, 'auto_direct').slice(0, 3)).toEqual(row(open.volume, 'auto_direct').slice(0, 3));
    expect(row(plan.volume, 'ci_term')).toEqual(row(open.volume, 'ci_term'));
    // The applications still come; they are not approved.
    expect(row(plan.applications, 'auto_direct')).toEqual(row(open.applications, 'auto_direct'));
  });

  it('gives each term of the term sheet to the products it is a term of, with what each choice does', () => {
    const applies = (termId: string, id: string) => catalog.terms[term(termId)]?.applies[at(id)];
    expect(applies('loanToValue', 'res_1st_fixed30')).toBe(true);
    expect(applies('loanToValue', 'auto_direct')).toBe(true);
    expect(applies('loanToValue', 'personal_installment')).toBe(false);
    expect(applies('loanToValue', 'ci_term')).toBe(false);
    expect(applies('debtService', 'personal_installment')).toBe(true);
    expect(applies('guarantee', 'ci_term')).toBe(true);
    expect(applies('guarantee', 'auto_direct')).toBe(false);
    expect(applies('covenants', 'cre_owner_occ')).toBe(true);
    // An appraisal is a term of every loan on real property, a junior lien among them, and of no other.
    expect(applies('appraisal', 'res_1st_fixed30')).toBe(true);
    expect(applies('appraisal', 'heloc')).toBe(true);
    expect(applies('appraisal', 'cre_owner_occ')).toBe(true);
    expect(applies('appraisal', 'farmland')).toBe(true);
    expect(applies('appraisal', 'auto_direct')).toBe(false);
    expect(applies('appraisal', 'ci_term')).toBe(false);
    const every = funnelConfig.terms[term('appraisal')]?.options.find((entry) => entry.id === 'every');
    expect(every?.demand).toBeLessThan(1);
    expect(every?.lgd).toBeLessThan(1);

    const standard = defaultLoanTerms(catalog, catalog.loans.length);
    expect(termEffects(catalog, at('ci_term'), standard)).toEqual({ demand: 1, approval: 1, pd: 1, lgd: 1 });
    const chosen = [...standard];
    const count = catalog.terms.length;
    chosen[at('res_1st_fixed30') * count + term('loanToValue')] = option('loanToValue', 'high');
    chosen[at('ci_term') * count + term('guarantee')] = option('guarantee', 'waived');
    chosen[at('ci_term') * count + term('covenants')] = option('covenants', 'heavy');
    // A term that is not the product's does nothing, whatever is put in its place.
    chosen[at('personal_installment') * count + term('loanToValue')] = option('loanToValue', 'high');
    const high = funnelConfig.terms[term('loanToValue')]?.options[option('loanToValue', 'high')];
    expect(termEffects(catalog, at('res_1st_fixed30'), chosen)).toEqual({ demand: high?.demand, approval: high?.approval, pd: high?.pd, lgd: high?.lgd });
    expect(termEffects(catalog, at('ci_term'), chosen).demand).toBeCloseTo(1.15 * 0.9, 12);
    expect(termEffects(catalog, at('personal_installment'), chosen)).toEqual({ demand: 1, approval: 1, pd: 1, lgd: 1 });

    const plain = funnel();
    const plan = funnel({ terms: chosen });
    // A higher loan to value brings more borrowers and approves more of them, and each loan is likelier to default and loses more when it does.
    expect(sum(row(plan.applications, 'res_1st_fixed30'))).toBeCloseTo(sum(row(plain.applications, 'res_1st_fixed30')) * (high?.demand ?? 0), -1);
    expect(sum(row(plan.volume, 'res_1st_fixed30'))).toBeGreaterThan(sum(row(plain.volume, 'res_1st_fixed30')) * (high?.demand ?? 0));
    expect(row(plan.risk, 'res_1st_fixed30')[2]).toBeCloseTo(Math.log(high?.pd ?? 1), 12);
    expect(row(plan.severity, 'res_1st_fixed30')[2]).toBeCloseTo(high?.lgd ?? 0, 12);
    expect(row(plan.volume, 'auto_direct')).toEqual(row(plain.volume, 'auto_direct'));
    expect(() => termEffects(catalog, at('ci_term'), chosen.map(() => 9))).toThrow(/no such option/);
  });
});

describe('the pipeline', () => {
  const params = loanParams(catalog, rates);
  const plenty = Float64Array.from(catalog.families, () => 1e18);
  const book = () => createLoanBook(catalog);
  /** A plan that books `amount` of the middle tier of each product named. */
  const booking = (amounts: Record<string, number>, coupon = 0.07) => {
    const plan = createLoanPlan(catalog);
    for (const [id, amount] of Object.entries(amounts)) {
      plan.volume[at(id) * T + 2] = amount;
      plan.coupon[at(id) * T + 2] = coupon;
      plan.spread[at(id) * T + 2] = 0.02;
      plan.risk[at(id) * T + 2] = 0.1;
      plan.severity[at(id) * T + 2] = 1.1;
    }
    return plan;
  };
  const none = createLoanPlan(catalog);

  it('closes each kind of loan when its time comes, at the rate it was approved at', () => {
    const loans = book();
    const closing = createClosings(catalog);
    advancePipeline(catalog, loans, booking({ auto_direct: 1000, res_1st_fixed30: 2000, cre_nonowner_office: 3000, ci_line: 4000 }), plenty, params, closing);
    // A consumer loan closes the month it is approved; the others wait.
    expect(closing.volume[at('auto_direct') * T + 2]).toBe(1000);
    expect(closing.coupon[at('auto_direct') * T + 2]).toBeCloseTo(0.07, 12);
    expect(closing.risk[at('auto_direct') * T + 2]).toBeCloseTo(0.1, 12);
    expect(closing.severity[at('auto_direct') * T + 2]).toBeCloseTo(1.1, 12);
    expect(sum(closing.volume)).toBe(1000);
    expect(sum(loans.pipeline.volume)).toBe(9000);
    expect(sum(loans.booked)).toBe(10000);
    // A month on, the mortgage and the business line; two months on, the office loan. Rates have moved in between.
    const later = loanParams(catalog, { ...rates, prime: rates.prime + 0.01 });
    advancePipeline(catalog, loans, none, plenty, later, closing);
    expect(closing.volume[at('res_1st_fixed30') * T + 2]).toBe(2000);
    expect(closing.coupon[at('res_1st_fixed30') * T + 2]).toBeCloseTo(0.07, 12);
    // A floating rate is the month's: prime as it now stands, plus the spread the loan was approved at.
    expect(closing.volume[at('ci_line') * T + 2]).toBe(4000);
    expect(closing.coupon[at('ci_line') * T + 2]).toBeCloseTo(rates.prime + 0.01 + 0.02, 12);
    expect(closing.volume[at('cre_nonowner_office') * T + 2]).toBe(0);
    advancePipeline(catalog, loans, none, plenty, later, closing);
    expect(closing.volume[at('cre_nonowner_office') * T + 2]).toBe(3000);
    expect(sum(loans.pipeline.volume)).toBe(0);
    expect(sum(loans.waitedOut)).toBe(0);
  });

  it('closes no more than the bank’s lenders can, keeps the rest waiting, and loses some of them', () => {
    const loans = book();
    const closing = createClosings(catalog);
    const consumer = catalog.families.indexOf('consumer');
    const capacity = Float64Array.from(catalog.families, (_, f) => (f === consumer ? 600 : 1e18));
    const { falloutPerMonth, patienceMonths } = funnelConfig.pipeline;
    // Two consumer products asked for 1,000 between them; the lenders can close 600.
    advancePipeline(catalog, loans, booking({ auto_direct: 800, personal_installment: 200 }), capacity, params, closing);
    expect(closing.volume[at('auto_direct') * T + 2]).toBe(480);
    expect(closing.volume[at('personal_installment') * T + 2]).toBe(120);
    // Of the 400 left, a quarter go elsewhere at once and the rest wait.
    expect(sum(loans.waitedOut)).toBe(400 * falloutPerMonth);
    expect(sum(loans.pipeline.volume)).toBe(400 * (1 - falloutPerMonth));
    // With nothing new, those waiting close the next month.
    advancePipeline(catalog, loans, none, capacity, params, closing);
    expect(sum(closing.volume)).toBe(300);
    expect(sum(loans.pipeline.volume)).toBe(0);

    // A bank that can close nothing: borrowers wait as long as they will, fewer each month, and then all are gone.
    const stuck = book();
    const shut = Float64Array.from(catalog.families, () => 0);
    advancePipeline(catalog, stuck, booking({ auto_direct: 1024 }), shut, params, closing);
    let gone = sum(stuck.waitedOut);
    for (let month = 0; month < patienceMonths; month++) {
      expect(sum(stuck.pipeline.volume)).toBeGreaterThan(0);
      advancePipeline(catalog, stuck, none, shut, params, closing);
      expect(sum(closing.volume)).toBe(0);
      gone += sum(stuck.waitedOut);
    }
    expect(sum(stuck.pipeline.volume)).toBe(0);
    expect(gone).toBe(1024);
  });

  it('sizes what the bank can close by its offices', () => {
    const alone = lendingCapacityOf(catalog, null);
    catalog.families.forEach((family, f) => expect(alone[f]).toBe($(funnelConfig.capacity.branch[family])));
    const network = { counties: [1, 2], branches: [2, 0], loanOffices: [0, 3] } as never;
    const many = lendingCapacityOf(catalog, network);
    catalog.families.forEach((family, f) => expect(many[f]).toBe($(2 * funnelConfig.capacity.branch[family] + 3 * funnelConfig.capacity.lpo[family])));
  });
});

describe('the funnel in a game', () => {
  const engine = createEngine(config, { checkInvariants: true, assets: fixtureAssets() });
  const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'FUNNEL-1', bankName: 'Cedar Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), ...over });
  const played = (months: number, change?: (game: GameState) => void) => {
    const game = engine.newGame(setup({ style: 'handsOn' }));
    change?.(game);
    engine.advance(game, { target: { months }, stopOn: [] });
    return game;
  };

  it('books every loan that is approved and taken up, once and no more', () => {
    const game = engine.newGame(setup());
    let booked = 0;
    let closed = 0;
    let left = 0;
    for (let month = 0; month < 30; month++) {
      const turn = engine.advanceMonth(game);
      booked += sum(game.bank.loans.booked);
      closed += sum(game.bank.loans.flows.originated);
      left += sum(game.bank.loans.waitedOut) + turn.alerts.filter((alert) => alert.kind === 'loansTurnedAway').reduce((total, alert) => total + (alert.amount ?? 0), 0);
      // Of the loans made one at a time: what was sold to other banks at closing, and what was turned away for being over the bank's limit.
      left += game.bank.loans.material.month.participated + game.bank.loans.material.month.overLimit;
    }
    expect(booked).toBeGreaterThan(0);
    // What has closed and waits to make up the next loan of its kind is lent yet (and where a loan was made ahead of its closings, lent already).
    expect(booked).toBe(closed + left + sum(game.bank.loans.pipeline.volume) + sum(game.bank.loans.material.pending));
    // A mortgage approved last month is in the pipeline now.
    expect(sum(game.bank.loans.pipeline.volume)).toBeGreaterThan(0);
  });

  it('shows the funnel, the pipeline, what the lenders can close and what a new loan is expected to return', () => {
    const game = played(12);
    const view = engine.lending(game);
    expect(view.tiers.map((tier) => tier.label)).toEqual(tiersConfig.labels);
    expect(view.offices).toEqual({ branches: 1, loanOffices: 0 });
    const auto = view.products.find((p) => p.id === 'auto_direct');
    const mortgage = view.products.find((p) => p.id === 'res_1st_fixed30');
    if (!auto || !mortgage) throw new Error('products missing');
    // Last month's funnel: more applied than were approved, more approved than took the loan, tier by tier.
    auto.applications.forEach((applied, t) => {
      expect(applied).toBeGreaterThan(auto.approved[t] as number);
      expect(auto.approved[t]).toBeGreaterThan(auto.booked[t] as number);
    });
    expect(auto.closed).toBeCloseTo(sum(auto.booked), 2);
    expect(auto.pipeline).toEqual([0, 0]);
    expect(mortgage.pipeline[0]).toBeCloseTo(sum(mortgage.booked), 2);
    expect(mortgage.closingMonths).toBe(1);
    // What its standards approve of each tier today, as lenders everywhere have tightened or eased.
    const tightening = (game.macro?.values ?? [])[catalog.loanTighteningAt[at('auto_direct')] as number] ?? 0;
    auto.approvalRates.forEach((rate, t) => expect(rate).toBeCloseTo(Math.min(1, (tiersConfig.standards[2]?.approval[t] ?? 0) * (1 - funnelConfig.tightening.effect * tightening)), 12));
    expect(auto.terms.map((entry) => entry.id)).toEqual(['loanToValue', 'debtService']);
    expect(mortgage.terms.every((entry) => entry.chosen === funnelConfig.terms.find((spec) => spec.id === entry.id)?.default)).toBe(true);
    // What a new loan earns: its rate and fee, less expected losses, the cost of the money and servicing; and that as a return on the capital held against it.
    for (const product of [auto, mortgage]) {
      const r = product.returns;
      if (!r) throw new Error(`${product.id} has no return`);
      expect(r.margin).toBeCloseTo(r.rate + r.fee - r.loss - r.funding - r.servicing, 12);
      expect(r.returnOnCapital).toBeCloseTo(r.margin / r.capital, 12);
      expect(r.loss).toBeCloseTo(r.lifetimeLoss / r.lifeYears, 12);
      expect(r.lifeYears).toBeGreaterThan(1);
      expect(r.loss).toBeGreaterThan(0);
      expect(r.funding).toBeGreaterThan(0.01);
    }
    expect(mortgage.returns?.lifeYears).toBeGreaterThan(auto.returns?.lifeYears ?? 0);
    expect(mortgage.returns?.capital).toBeCloseTo(0.5 * funnelConfig.returns.capitalShareOfRiskWeightedAssets, 12);
    expect(view.products.find((p) => p.id === 'credit_card_consumer')?.returns).toBeNull();
    const consumer = view.capacity.find((entry) => entry.family === 'consumer');
    expect(consumer?.perMonth).toBe(funnelConfig.capacity.branch.consumer);
    expect(consumer?.closed).toBeCloseTo(view.products.filter((p) => p.family === 'consumer').reduce((total, p) => total + p.closed, 0), 2);
    // Reading it changes nothing.
    const hash = engine.hash(game);
    engine.lending(game);
    expect(engine.hash(game)).toBe(hash);
  });

  it('takes the term sheet and the tier limits as decisions, and lends by them', () => {
    const game = engine.newGame(setup({ style: 'handsOn' }));
    const refused = (patch: Parameters<typeof engine.submitDecisions>[1]) => engine.submitDecisions(game, patch).issues.map((issue) => `${issue.control}:${issue.code}`);
    expect(refused({ loanTerms: { auto_direct: { guarantee: 'waived' } } })).toEqual(['loanTerms.auto_direct.guarantee:notAllowed']);
    expect(refused({ loanTerms: { auto_direct: { loanToValue: 'sky' } } })).toEqual(['loanTerms.auto_direct.loanToValue:unknown']);
    expect(refused({ loanTerms: { nothing: { loanToValue: 'high' } } })).toEqual(['loanTerms.nothing:unknown']);
    expect(refused({ loanTerms: { credit_card_consumer: { debtService: 'strict' } } })).toEqual(['loanTerms.credit_card_consumer.debtService:notAllowed']);
    expect(refused({ loanTierLimits: { auto_direct: [1, 1, 1] } })).toEqual(['loanTierLimits.auto_direct:unknown']);
    expect(refused({ loanTierLimits: { auto_direct: [1, 1, 1, 1.2, 0] } })).toEqual(['loanTierLimits.auto_direct.3:outOfRange']);
    expect(game.settings.loanTierLimits.every((limit) => limit === 1)).toBe(true);

    engine.advanceMonth(game);
    expect(engine.submitDecisions(game, { loanTerms: { auto_direct: { loanToValue: 'high' } }, loanTierLimits: { auto_direct: [1, 1, 1, 0.5, 0] } }).ok).toBe(true);
    const turn = engine.advanceMonth(game);
    expect(turn.changes.filter((change) => change.control.startsWith('loanTerm') || change.control.startsWith('loanTierLimit'))).toEqual([
      { month: 1, area: 'loanPricing', mode: 'manual', kind: 'setting', control: 'loanTerm.auto_direct.loanToValue', from: 'Standard', to: 'High', unit: 'text' },
      { month: 1, area: 'loanPricing', mode: 'manual', kind: 'setting', control: 'loanTierLimit.auto_direct.T4', from: 1, to: 0.5, unit: 'share' },
      { month: 1, area: 'loanPricing', mode: 'manual', kind: 'setting', control: 'loanTierLimit.auto_direct.T5', from: 1, to: 0, unit: 'share' },
    ]);
    const view = engine.lending(game).products.find((p) => p.id === 'auto_direct');
    expect(view?.terms.find((entry) => entry.id === 'loanToValue')?.chosen).toBe('high');
    expect(view?.tierLimits).toEqual([1, 1, 1, 0.5, 0]);
    expect(view?.booked[4]).toBe(0);
    expect(view?.applications[4]).toBeGreaterThan(0);
    // The loans it made that month carry the term: likelier to default, and losing more when they do.
    const cell = (at('auto_direct') * T + 2) * game.bank.loans.grid.buckets;
    expect((game.bank.loans.grid.severity ?? [])[cell]).toBeGreaterThan(1);
    expect((game.bank.loans.grid.risk ?? [])[cell]).toBeGreaterThan(0);
  });

  it('opens a version 18 save, which closed every loan the month it was approved', () => {
    const state = played(7);
    const { stateHash: _hash, ...rest } = readSaveHeader(engine.save(state));
    const { pipeline: _a, applied: _b, approved: _c, booked: _d, waitedOut: _e, ...loans } = state.bank.loans;
    const { loanTerms: _f, loanTierLimits: _g, ...settings } = state.settings;
    const { loanTerms: _h, loanTierLimits: _i, ...decisions } = state.decisions as NonNullable<GameState['decisions']>;
    void [_hash, _a, _b, _c, _d, _e, _f, _g, _h, _i];
    const loaded = engine.load(packSave({ ...rest, saveVersion: 18 }, { ...state, bank: { ...state.bank, loans }, settings, decisions }));
    expect(sum(loaded.bank.loans.pipeline.volume)).toBe(0);
    expect(loaded.settings.loanTerms).toEqual(defaultLoanTerms(catalog, catalog.loans.length));
    expect(loaded.settings.loanTierLimits).toEqual(new Array<number>(catalog.loans.length * T).fill(1));
    expect(loaded.decisions?.loanTerms).toEqual(loaded.settings.loanTerms);
    expect(Object.keys(loaded.bank.loans)).toEqual(Object.keys(state.bank.loans));
    expect(Object.keys(loaded.settings)).toEqual(Object.keys(state.settings));
    engine.advance(loaded, { target: { months: 6 }, stopOn: [] });
    expect(loaded.status).toBe('active');
  });
});
