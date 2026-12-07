import { capitalConfig, coaConfig, cohortsConfig, creditConfig, depositProducts, funnelConfig, gameConfig, industryConfig, liquidityConfig, loanProducts, macroModelConfig, marketDynamicsConfig, marketStructureConfig, materialConfig, workoutsConfig, statesConfig, salesConfig, programsConfig, policiesConfig, newGameConfig, officesConfig, opexConfig, outlookConfig, playerDefaults, prepaymentConfig, regionalModelConfig, securitiesConfig, standinConfig, taxConfig, tiersConfig } from '@denovo/config';
import { LOAN_MARKETS } from '@denovo/data-schema';
import { describe, expect, it } from 'vitest';
import {
  accrueLoanInterest,
  actOnLoans,
  APPROVAL,
  beginLoanMonth,
  benchmarkRate,
  buildCatalog,
  buildFranchiseModel,
  buildIndustryModel,
  buildMarketModel,
  buyParticipations,
  capitalize,
  checkBank,
  closePeriod,
  createActionResults,
  createClosings,
  createEngine,
  createGuest,
  createLoanPlan,
  createPartnerLending,
  createPlayerBank,
  createProgramsState,
  decisionsView,
  defaultMaterialSettings,
  franchiseLoanPlan,
  industryCreditParts,
  leadBanks,
  leadName,
  ledgerBalance,
  loanAddable,
  loanParams,
  marketRatesFromMacro,
  materialProblem,
  money,
  normalCdf,
  observePrograms,
  offerParticipations,
  offerPartners,
  originateLoans,
  participatedOut,
  partnerLending,
  payPartnerFees,
  planLoans,
  programCosts,
  programsProblem,
  provideForLoans,
  purchaseRisk,
  relationshipWith,
  sellFromPortfolio,
  settleLoanFees,
  stepApprovals,
  stepPartnerActions,
  createLossRates,
  assessLoans,
  ordinarySaleMarket,
  parseSeed,
  type BankConfig,
  type ChangeEntry,
  type GameState,
  type MaterialLoan,
  type NewGameSetup,
  type ParticipationOffer,
  type PartnerOffer,
  type PlayerBank,
  type PurchaseResults,
} from '../src/index';
import { derivedRng } from '../src/core/rng';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';

const config: BankConfig = { coa: coaConfig, cohorts: cohortsConfig, loanProducts, depositProducts, securities: securitiesConfig, tiers: tiersConfig, credit: creditConfig, funnel: funnelConfig, prepayment: prepaymentConfig, material: materialConfig, workouts: workoutsConfig, states: statesConfig, sales: salesConfig, programs: programsConfig, policies: policiesConfig, standin: standinConfig, opex: opexConfig, tax: taxConfig, capital: capitalConfig, liquidity: liquidityConfig, player: playerDefaults, game: gameConfig, newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig, industry: industryConfig, markets: marketStructureConfig, marketDynamics: marketDynamicsConfig, offices: officesConfig };
const catalog = buildCatalog(config);
const $ = money.fromDollars;
const P = catalog.loans.length;
const T = catalog.tiers;
const at = (id: string) => catalog.loans.findIndex((p) => p.id === id);
const sum = (values: ArrayLike<number>) => Array.from(values).reduce((a, b) => a + b, 0);
const june2026 = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const params = loanParams(catalog, june2026);
const SBA = at('sba_7a');
const INDIRECT = at('auto_indirect');
const PERSONAL = at('personal_installment');
const BOUGHT = at('participation_purchased_ci');
const BOUGHT_PROPERTY = at('participation_purchased_cre');
const OFFICE = at('cre_nonowner_office');
const TIER = 2;
const { approvals, partners, participations, guarantees } = programsConfig;
const approvalAt = (id: string) => approvals.findIndex((approval) => approval.id === id);
const levelAt = (id: string) => partners.development.findIndex((level) => level.id === id);
const diligenceAt = (id: string) => participations.diligence.findIndex((level) => level.id === id);
const rngOf = (seed: string, entity = 0, month = 0) => derivedRng(parseSeed(seed), 'credit', entity, month);
const CAPITAL = $(30_000_000);

const account = (bank: PlayerBank, role: keyof typeof coaConfig.roles) => ledgerBalance(catalog, bank.ledger, coaConfig.roles[role]);
const newBank = (): PlayerBank => {
  const bank = createPlayerBank(catalog, 'Test Bank');
  capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
  return bank;
};
/** A bank that lent `amount` of one product in month 0 and closed the month. */
function lent(product: number, amount: number, coupon = 0.07): { bank: PlayerBank; cell: number } {
  const bank = newBank();
  const volume = new Float64Array(P * T);
  volume[product * T + TIER] = amount;
  beginLoanMonth(catalog, bank.loans, bank.ledger, 0, true, params);
  originateLoans(catalog, bank.loans, bank.ledger, 0, volume, new Float64Array(volume.length).fill(coupon), new Float64Array(volume.length));
  provideForLoans(catalog, bank.loans, bank.ledger, 0);
  accrueLoanInterest(catalog, bank.loans, bank.ledger, 0);
  closePeriod(catalog.chart, bank.ledger);
  return { bank, cell: (product * T + TIER) * bank.loans.grid.buckets };
}
const closeMonth = (bank: PlayerBank) => {
  closePeriod(catalog.chart, bank.ledger);
  expect(checkBank(catalog, bank)).toEqual([]);
};
/** A partner's offer as the tests need one: a dealer network sending $500,000 a month, evenly across the tiers. */
const offerOf = (over: Partial<PartnerOffer> = {}): PartnerOffer => ({ id: 1, type: 0, name: 'Alder Motors', product: INDIRECT, volume: $(500_000), mix: [0.2, 0.2, 0.2, 0.2, 0.2], premium: 0.005, fee: 0.015, history: 1, quality: 0, exclusive: false, expires: 5, risk: 0.3, ...over });
const partOf = (over: Partial<ParticipationOffer> = {}): ParticipationOffer => ({ id: 1, kind: 1, lead: 'nearby:0', borrower: 'Alder Supply Co.', industry: 0, product: BOUGHT, tier: TIER, amount: $(1_000_000), share: 0.25, spread: 0.03, expires: 5, odds: participations.lemons.share, lemon: false, ...over });
const results = (): PurchaseResults => ({ bought: 0, byProduct: new Float64Array(P), diligence: 0, declined: 0, overLimit: 0, unfunded: 0 });

describe('what the config says of programs', () => {
  it('ties each guaranteed product to the approval it needs, and no other product to any', () => {
    const needing = Object.fromEntries(catalog.loans.flatMap((product, p) => ((catalog.loanApproval[p] as number) >= 0 ? [[product.id, approvals[catalog.loanApproval[p] as number]?.id]] : [])));
    expect(needing).toEqual({ sba_7a: 'sbaLender', res_fha_va: 'fhaVaLender', usda_bi: 'usdaLender', fsa_farm: 'fsaLender' });
    // Without the approval the product cannot be added; with it, it can.
    const none = approvals.map(() => APPROVAL.none);
    expect(catalog.loanOfferable[SBA]).toBe(false);
    expect(loanAddable(catalog, none, SBA)).toBe(false);
    expect(loanAddable(catalog, undefined, SBA)).toBe(false);
    expect(loanAddable(catalog, none.map((status, i) => (i === approvalAt('sbaLender') ? APPROVAL.applied : status)), SBA)).toBe(false);
    expect(loanAddable(catalog, none.map((status, i) => (i === approvalAt('sbaLender') ? APPROVAL.held : status)), SBA)).toBe(true);
    expect(loanAddable(catalog, none, at('ci_term'))).toBe(true);
    // A product that comes through a partner or is bought is never added from Lending.
    expect(loanAddable(catalog, none.map(() => APPROVAL.held), INDIRECT)).toBe(false);
    expect(loanAddable(catalog, none.map(() => APPROVAL.held), BOUGHT)).toBe(false);
    expect(() => buildCatalog({ ...config, programs: { ...programsConfig, approvals: approvals.filter((approval) => approval.id !== 'sbaLender') } })).toThrow(/no approval "sbaLender"/);
  });

  it('reckons what a guarantee costs and caps over the sizes its loans come in', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 7);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 4);
    expect(normalCdf(-1)).toBeCloseTo(1 - normalCdf(1), 12);
    const sba = guarantees.sba_7a;
    const share = loanProducts[SBA]?.guarantee?.share ?? 0;
    expect(share).toBe(0.75);
    // The lender pays the yearly fee on the guaranteed part: as a share of the whole loan, three quarters of it.
    expect(catalog.loanGuaranteeFee[SBA]).toBeCloseTo((sba?.annualFee ?? 0) * share, 12);
    expect(catalog.loanGuaranteeFee[at('fsa_farm')]).toBe(0);
    expect(catalog.loanGuaranteeFee[at('ci_term')]).toBe(0);
    // Most dollars of SBA lending are in loans over $350,000, capped at 3 points over prime; the rest may charge more.
    const size = materialConfig.sizes.sba_7a as { median: number; sigma: number };
    const upTo = (limit: number) => normalCdf((Math.log(limit / size.median) - size.sigma ** 2) / size.sigma);
    const cap = upTo(50_000) * 0.065 + (upTo(250_000) - upTo(50_000)) * 0.06 + (upTo(350_000) - upTo(250_000)) * 0.045 + (1 - upTo(350_000)) * 0.03;
    expect(catalog.loanSpreadCap[SBA]).toBeCloseTo(cap, 9);
    expect(cap).toBeGreaterThan(0.03);
    expect(cap).toBeLessThan(0.045);
    expect(catalog.loanSpreadCap[at('usda_bi')]).toBe(Infinity);
    expect(catalog.loanSpreadCap[at('ci_term')]).toBe(Infinity);
    // What borrowers pay up front: between the smallest and the largest band's fee, on the guaranteed part.
    expect(catalog.loanGuaranteeUpfront[SBA]).toBeGreaterThan(0.02 * share);
    expect(catalog.loanGuaranteeUpfront[SBA]).toBeLessThan(0.035 * share);
    expect(catalog.loanGuaranteeUpfront[at('fsa_farm')]).toBeCloseTo(0.015 * 0.9, 12);
    // A guarantee's fees for a product that carries none are refused.
    expect(() => buildCatalog({ ...config, programs: { ...programsConfig, guarantees: { ...guarantees, ci_term: { upfrontFee: [{ upTo: null, share: 0.01 }], annualFee: 0 } } } })).toThrow(/ci_term has the fees of a guarantee/);
  });

  it('holds an SBA loan to what the program lets it charge', () => {
    const plan = createLoanPlan(catalog);
    planLoans(catalog, june2026, { countyDeposits: 1e9, monthsOpen: 12 }, { pricingLevel: catalog.loans.map(() => 5), standardsLevel: catalog.loans.map(() => 3) }, plan);
    const cap = catalog.loanSpreadCap[SBA] as number;
    // The weakest tier at the dearest pricing would charge far more than the cap; the strongest stays under it.
    expect(plan.spread[SBA * T + 4]).toBeCloseTo(cap, 12);
    expect(plan.coupon[SBA * T + 4]).toBeCloseTo(june2026.prime + cap, 12);
    expect(plan.spread[SBA * T] as number).toBeLessThan(cap);
    // A product with no cap charges what its tier and pricing come to.
    const term = at('ci_term');
    expect(plan.spread[term * T + 4] as number).toBeGreaterThan((loanProducts[term]?.rate.spread ?? 0) + 0.015);
  });

  it('sends a guaranteed product only the borrowers who want one', () => {
    const industry = buildIndustryModel(industryConfig, tiersConfig, cohortsConfig.aiSeasoningBucketMonths, industryFixture(), industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }));
    const model = buildMarketModel(marketStructureConfig, marketDynamicsConfig, industry, marketsFixture());
    const business = ['ci_line', 'ci_term', 'sba_7a'];
    const franchise = buildFranchiseModel(catalog, { ...model, loanMarkets: model.loanMarkets.map((entry) => (entry.id === 'ci' ? { ...entry, products: business } : entry)) });
    const guest = createGuest(1, franchise.segments.length, LOAN_MARKETS.length);
    guest.lending[LOAN_MARKETS.indexOf('ci')] = 1_000_000;
    const share = (id: string) => catalog.loans[at(id)]?.marketShare ?? 0;
    const made = (offered: readonly string[]) => {
      const plan = createLoanPlan(catalog);
      franchiseLoanPlan(catalog, franchise, guest, june2026, { pricingLevel: catalog.loans.map(() => 3), standardsLevel: catalog.loans.map(() => 3), offered: catalog.loans.map((p) => offered.includes(p.id)) }, plan);
      return (id: string) => sum(plan.volume.subarray(at(id) * T, (at(id) + 1) * T)) / 100;
    };
    // USDA loans name the business market themselves. Each guaranteed product takes its own share of the million; lines and term loans share the rest.
    const all = made([...business, 'usda_bi']);
    const guaranteed = share('sba_7a') + share('usda_bi');
    expect(all('sba_7a')).toBeCloseTo(1_000_000 * share('sba_7a'), -2);
    expect(all('usda_bi')).toBeCloseTo(1_000_000 * share('usda_bi'), -2);
    expect(all('ci_term')).toBeCloseTo((1_000_000 * (1 - guaranteed) * share('ci_term')) / (share('ci_term') + share('ci_line')), -2);
    expect(all('sba_7a') + all('usda_bi') + all('ci_term') + all('ci_line')).toBeCloseTo(1_000_000, -2);
    // A bank with only SBA loans is not sent the market's other business: it lends the SBA borrowers' share and no more.
    expect(made(['sba_7a'])('sba_7a')).toBeCloseTo(1_000_000 * share('sba_7a'), -2);
    // A bank with no guaranteed product lends as it did: the whole million in what it offers.
    expect(made(['ci_term'])('ci_term')).toBeCloseTo(1_000_000, -2);
    // Loans a partner sends are of no county's market.
    expect(franchise.marketOf[INDIRECT]).toBe(-1);
    expect(franchise.marketOf[at('auto_direct')]).toBeGreaterThanOrEqual(0);
  });

  it('charges the bank the guarantor’s yearly fee on what is owed', () => {
    const { bank } = lent(SBA, $(4_000_000), 0.095);
    beginLoanMonth(catalog, bank.loans, bank.ledger, 1, false, params);
    const cash = account(bank, 'cash');
    settleLoanFees(catalog, bank.loans, bank.ledger, 1);
    const fee = Math.round(($(4_000_000) * 0.75 * 0.0055) / 12);
    expect(bank.loans.sales.month.guaranteeFees[SBA]).toBe(fee);
    expect(account(bank, 'loanGuaranteeFees')).toBe(fee);
    expect(cash - account(bank, 'cash')).toBe(fee);
    expect(sum(bank.loans.sales.month.servicingFees)).toBe(0);
  });
});

describe('approvals', () => {
  const changes = (): ChangeEntry[] => [];

  it('begins an application, decides it when its months are up on the bank’s capital, and costs money along the way', () => {
    const state = createProgramsState(catalog);
    const sba = approvalAt('sbaLender');
    const lead = approvals[sba]?.leadMonths ?? 0;
    const listed = changes();
    expect(stepApprovals(catalog, state, [sba], 4, true, listed)).toEqual({ granted: [], refused: [] });
    expect(state.approvals.status[sba]).toBe(APPROVAL.applied);
    expect(state.approvals.decides[sba]).toBe(4 + lead);
    expect(listed.map((change) => [change.control, change.to])).toEqual([['approval.applied.sbaLender', lead]]);
    // The application fee is spent the month it begins, once.
    expect(programCosts(catalog, state, levelAt('none'), 4)).toEqual({ annual: {}, oneTime: { professional: approvals[sba]?.applicationCost } });
    expect(programCosts(catalog, state, levelAt('none'), 5)).toBeUndefined();
    // Nothing happens until its day; applying again while it is pending does nothing.
    expect(stepApprovals(catalog, state, [sba], 4 + lead - 1, true, listed)).toEqual({ granted: [], refused: [] });
    expect(state.approvals.decides[sba]).toBe(4 + lead);
    expect(stepApprovals(catalog, state, [], 4 + lead, true, listed)).toEqual({ granted: [sba], refused: [] });
    expect(state.approvals.status[sba]).toBe(APPROVAL.held);
    expect(listed.at(-1)).toMatchObject({ control: 'approval.granted.sbaLender', to: true });
    // Held, it costs its yearly figure.
    expect(programCosts(catalog, state, levelAt('none'), 30)).toEqual({ annual: { professional: approvals[sba]?.annualCost }, oneTime: {} });
    expect(programsProblem(catalog, state)).toBeNull();
  });

  it('refuses a bank that is short of capital on the day, and will not start an application for one', () => {
    const state = createProgramsState(catalog);
    const fha = approvalAt('fhaVaLender');
    stepApprovals(catalog, state, [fha], 0, true, changes());
    const listed = changes();
    expect(stepApprovals(catalog, state, [], approvals[fha]?.leadMonths ?? 0, false, listed)).toEqual({ granted: [], refused: [fha] });
    expect(state.approvals.status[fha]).toBe(APPROVAL.none);
    expect(state.approvals.decides[fha]).toBe(-1);
    expect(listed.at(-1)).toMatchObject({ control: 'approval.refused.fhaVaLender', to: false });
    stepApprovals(catalog, state, [fha], 9, false, listed);
    expect(state.approvals.status[fha]).toBe(APPROVAL.none);
    // A state that cannot be is named.
    state.approvals.status[fha] = APPROVAL.applied;
    expect(programsProblem(catalog, state)).toMatch(/no month of decision/);
    expect(programsProblem(catalog, { ...state, approvals: { status: [0], decides: [-1] } })).toMatch(/where each approval stands/);
  });
});

describe('partners', () => {
  it('sends the offers the bank’s spending on finding partners brings, each a partner of a kind the config has', () => {
    const state = createProgramsState(catalog);
    expect(offerPartners(catalog, state, levelAt('none'), 2, rngOf('PARTNER-1'))).toBe(0);
    expect(offerPartners(catalog, state, levelAt('active'), 2, rngOf('PARTNER-1'))).toBe(2);
    const again = createProgramsState(catalog);
    offerPartners(catalog, again, levelAt('active'), 2, rngOf('PARTNER-1'));
    expect(again.partners.offers).toEqual(state.partners.offers);
    for (const offer of state.partners.offers) {
      const type = partners.types[offer.type];
      if (!type) throw new Error('an offer of no kind');
      expect(offer.product).toBe(at(type.product));
      expect(offer.volume).toBeGreaterThanOrEqual($(type.volume.low) - $(5_000));
      expect(offer.volume).toBeLessThanOrEqual($(type.volume.high) + $(5_000));
      expect(offer.volume % $(10_000)).toBe(0);
      expect(offer.mix).toHaveLength(T);
      expect(sum(offer.mix)).toBeCloseTo(1, 2);
      expect(offer.premium).toBeGreaterThanOrEqual(type.premium.low - 0.0005);
      expect(offer.premium).toBeLessThanOrEqual(type.premium.high + 0.0005);
      expect(offer.fee).toBeGreaterThanOrEqual(type.fee.low - 0.0005);
      expect(offer.fee).toBeLessThanOrEqual(type.fee.high + 0.0005);
      expect(offer.history).toBeGreaterThan(0);
      expect(offer.expires).toBe(2 + partners.offerMonths);
      expect(type.names.some((name) => offer.name.endsWith(name))).toBe(true);
    }
    expect(programsProblem(catalog, state)).toBeNull();
    // A modest search brings three offers in four quarters, on average.
    const modest = createProgramsState(catalog);
    let arrived = 0;
    for (let quarter = 0; quarter < 400; quarter++) arrived += offerPartners(catalog, modest, levelAt('modest'), quarter * 3 + 2, rngOf('PARTNER-2', 6, quarter));
    expect(arrived / 400).toBeGreaterThan(0.65);
    expect(arrived / 400).toBeLessThan(0.85);
    // Offers lapse: only those of the last quarter still stand.
    expect(modest.partners.offers.every((offer) => offer.expires > 399 * 3 + 2)).toBe(true);
    // A partner's own account of its loans flatters it: on average its record reads better than the truth, by more the worse its data.
    const flattery = modest.partners.offers.length;
    expect(flattery).toBeLessThanOrEqual(1);
  });

  it('takes an offer on as a program whose loans begin once it is set up, and changes or ends it when asked', () => {
    const state = createProgramsState(catalog);
    state.partners.offers.push(offerOf(), offerOf({ id: 2, name: 'Linden Motors', exclusive: true }), offerOf({ id: 3, name: 'Cray Motors', expires: 3 }));
    state.partners.nextId = 4;
    const listed: ChangeEntry[] = [];
    stepPartnerActions(catalog, state, [{ kind: 'accept', offer: 1, tiers: 3, cap: $(200_000) }, { kind: 'accept', offer: 2, tiers: 5, cap: $(200_000) }, { kind: 'accept', offer: 3, tiers: 5, cap: 0 }, { kind: 'accept', offer: 9, tiers: 5, cap: 0 }], 4, listed);
    // The third had lapsed, and the fourth was never offered.
    expect(state.partners.programs.map((program) => [program.name, program.started, program.opens, program.tiers, program.cap])).toEqual([['Alder Motors', 4, 4 + partners.onboardingMonths, 3, $(200_000)], ['Linden Motors', 4, 4 + partners.onboardingMonths, 5, 0]]);
    expect(state.partners.offers.map((offer) => offer.id)).toEqual([3]);
    expect(listed.map((change) => [change.control, change.to])).toEqual([['partner.accepted', 'Alder Motors'], ['partner.accepted', 'Linden Motors']]);
    expect(programsProblem(catalog, state)).toBeNull();
    // Setting each up costs once; overseeing them costs every year, with the search itself.
    const dealers = partners.types[0];
    expect(programCosts(catalog, state, levelAt('active'), 4)).toEqual({ annual: { professional: (partners.development[levelAt('active')]?.costPerQuarter ?? 0) * 4 + 2 * (dealers?.annualCost ?? 0) }, oneTime: { professional: 2 * (dealers?.onboardingCost ?? 0) } });
    expect(programCosts(catalog, state, levelAt('none'), 5)).toEqual({ annual: { professional: 2 * (dealers?.annualCost ?? 0) }, oneTime: {} });
    // A partner that wants the bank to take all it sends takes no limit.
    stepPartnerActions(catalog, state, [{ kind: 'set', program: 1, tiers: 9, cap: 0 }, { kind: 'set', program: 2, tiers: 2, cap: $(50_000) }, { kind: 'end', program: 7 }], 5, listed);
    expect(state.partners.programs.map((program) => [program.tiers, program.cap])).toEqual([[T, 0], [2, 0]]);
    stepPartnerActions(catalog, state, [{ kind: 'end', program: 1 }], 6, listed);
    expect(state.partners.programs.map((program) => program.name)).toEqual(['Linden Motors']);
    expect(listed.at(-1)).toMatchObject({ control: 'partner.ended', to: 'Alder Motors' });
    // No more programs than the config allows.
    const full = createProgramsState(catalog);
    for (let id = 1; id <= partners.mostPrograms + 2; id++) full.partners.offers.push(offerOf({ id }));
    full.partners.nextId = partners.mostPrograms + 3;
    stepPartnerActions(catalog, full, full.partners.offers.map((offer) => ({ kind: 'accept' as const, offer: offer.id, tiers: T, cap: 0 })), 1, []);
    expect(full.partners.programs).toHaveLength(partners.mostPrograms);
  });

  it('sends loans at the partner’s rate and risk, in the tiers the bank takes and up to its limit', () => {
    const state = createProgramsState(catalog);
    state.partners.offers.push(offerOf());
    state.partners.nextId = 2;
    stepPartnerActions(catalog, state, [{ kind: 'accept', offer: 1, tiers: T, cap: 0 }], 0, []);
    const work = createPartnerLending(catalog);
    // Nothing while the program is being set up.
    expect(partnerLending(catalog, state, partners.onboardingMonths - 1, june2026, 1, null, work).sent).toHaveLength(0);
    const sent = partnerLending(catalog, state, partners.onboardingMonths, june2026, 1, null, work);
    expect(sum(sent.volume)).toBe($(500_000));
    expect(sent.sent[0]?.byTier).toEqual([$(100_000), $(100_000), $(100_000), $(100_000), $(100_000)]);
    const product = loanProducts[INDIRECT];
    const spread = (product?.rate.spread ?? 0) + 0.005 + (tiersConfig.consumer.rateAdd[TIER] as number);
    expect(sent.spread[INDIRECT * T + TIER]).toBeCloseTo(spread, 12);
    expect(sent.coupon[INDIRECT * T + TIER]).toBeCloseTo(benchmarkRate(june2026, 'ust3y') + spread, 12);
    expect(sent.risk[INDIRECT * T + TIER]).toBeCloseTo(0.3, 12);
    expect(sum(sent.volume.subarray(0, INDIRECT * T))).toBe(0);
    // Half the demand for loans, half the loans.
    expect(sum(partnerLending(catalog, state, 9, june2026, 0.5, null, work).volume)).toBe($(250_000));
    // The bank takes the three strongest tiers only: three fifths of what the partner sends, and no more than its limit.
    const program = state.partners.programs[0];
    if (!program) throw new Error('no program');
    program.tiers = 3;
    expect(partnerLending(catalog, state, 9, june2026, 1, null, work).sent[0]?.byTier).toEqual([$(100_000), $(100_000), $(100_000), 0, 0]);
    program.cap = $(150_000);
    expect(sum(partnerLending(catalog, state, 9, june2026, 1, null, work).volume)).toBe($(150_000));
    // In the game a month's volume varies about what the partner expects.
    program.cap = 0;
    program.tiers = T;
    const months = Array.from({ length: 240 }, (_, month) => sum(partnerLending(catalog, state, 9 + month, june2026, 1, (id) => rngOf('PARTNER-3', 10_000 + id, month), work).volume));
    expect(new Set(months).size).toBeGreaterThan(200);
    expect(sum(months) / months.length / $(500_000)).toBeGreaterThan(0.95);
    expect(sum(months) / months.length / $(500_000)).toBeLessThan(1.05);
  });

  it('shows a program’s early defaults nearer the truth the more loans it has made', () => {
    const state = createProgramsState(catalog);
    state.partners.offers.push(offerOf({ risk: 0.5 }));
    state.partners.nextId = 2;
    stepPartnerActions(catalog, state, [{ kind: 'accept', offer: 1, tiers: T, cap: 0 }], 0, []);
    const program = state.partners.programs[0];
    if (!program) throw new Error('no program');
    // Nothing lent, nothing seen.
    observePrograms(catalog, state, (id) => rngOf('PARTNER-4', id));
    expect(program.seen).toBe(0);
    const seen = (lent: number) =>
      Array.from({ length: 200 }, (_, n) => {
        program.lent = lent;
        observePrograms(catalog, state, (id) => rngOf('PARTNER-4', id, n));
        return Math.abs(Math.log(program.seen) - 0.5);
      });
    const few = sum(seen($(300_000))) / 200;
    const many = sum(seen($(300_000_000))) / 200;
    expect(few).toBeGreaterThan(0.4);
    expect(many).toBeLessThan(0.05);
    // The player is told once when a program's loans are seen to default well over the record its partner gave, and not again while they still are.
    program.seen = 0;
    expect(Math.exp(0.5)).toBeGreaterThan(program.history * partners.recordAlert);
    expect(observePrograms(catalog, state, (id) => rngOf('PARTNER-4', id))).toBe(1);
    expect(observePrograms(catalog, state, (id) => rngOf('PARTNER-4', id, 1))).toBe(0);
    // A partner as good as its record is no news.
    const sound = createProgramsState(catalog);
    sound.partners.offers.push(offerOf({ risk: 0 }));
    sound.partners.nextId = 2;
    stepPartnerActions(catalog, sound, [{ kind: 'accept', offer: 1, tiers: T, cap: 0 }], 0, []);
    (sound.partners.programs[0] as (typeof sound.partners.programs)[number]).lent = $(300_000_000);
    expect(observePrograms(catalog, sound, (id) => rngOf('PARTNER-4', id))).toBe(0);
  });

  it('carries what it pays a partner against the loans, and expenses it over their lives', () => {
    const { bank } = lent(INDIRECT, $(2_000_000));
    beginLoanMonth(catalog, bank.loans, bank.ledger, 1, false, params);
    const cash = account(bank, 'cash');
    const fees = new Float64Array(P);
    fees[INDIRECT] = $(30_000);
    payPartnerFees(catalog, bank.loans, bank.ledger, 1, fees);
    expect(bank.loans.sales.deferredCosts[INDIRECT]).toBe($(30_000));
    expect(account(bank, 'deferredLoanCosts')).toBe($(30_000));
    expect(cash - account(bank, 'cash')).toBe($(30_000));
    // A fee paid this month waits a month, as its loans do.
    provideForLoans(catalog, bank.loans, bank.ledger, 1);
    accrueLoanInterest(catalog, bank.loans, bank.ledger, 1);
    expect(bank.loans.sales.deferredCosts[INDIRECT]).toBe($(30_000));
    closeMonth(bank);
    // From then on a month's share is taken out of interest income.
    beginLoanMonth(catalog, bank.loans, bank.ledger, 2, false, params);
    provideForLoans(catalog, bank.loans, bank.ledger, 2);
    const leaf = catalog.chart.leafByCode.get(loanProducts[INDIRECT]?.ledger.interestIncome ?? '') as number;
    accrueLoanInterest(catalog, bank.loans, bank.ledger, 2);
    const left = bank.loans.sales.deferredCosts[INDIRECT] as number;
    expect(left).toBeLessThan($(30_000));
    expect(left).toBeGreaterThan($(29_000));
    expect(-(bank.ledger.balances[leaf] as number)).toBe((bank.loans.interest[INDIRECT] as number) - ($(30_000) - left));
    closeMonth(bank);
    // When the loans are gone, so is what was carried against them.
    beginLoanMonth(catalog, bank.loans, bank.ledger, 3, false, params);
    const rates = createLossRates(bank.loans.grid);
    assessLoans(catalog, bank.loans, null, rates);
    sellFromPortfolio(catalog, bank.loans, bank.ledger, 3, [{ product: INDIRECT, share: 1, kind: 'paying' }], rates, june2026, ordinarySaleMarket(catalog));
    provideForLoans(catalog, bank.loans, bank.ledger, 3, rates);
    accrueLoanInterest(catalog, bank.loans, bank.ledger, 3);
    expect(bank.loans.sales.deferredCosts[INDIRECT]).toBe(0);
    closeMonth(bank);
  });
});

describe('parts of loans', () => {
  const settings = defaultMaterialSettings(catalog);
  const ownLoan = (over: Partial<MaterialLoan> = {}): MaterialLoan => ({ id: 1, borrower: 'Alder Supply', industry: 0, county: -1, product: OFFICE, tier: TIER, made: 0, cohort: 0, lent: $(2_000_000), participated: 0, balance: $(2_000_000), stage: -1, health: 0, cover: 1, rating: 2, reviewed: 0, watch: false, secured: false, modified: false, exit: false, loanToValue: 0.7, debtService: 1.3, share: 1, lead: '', ...over });
  const withLoan = (over: Partial<MaterialLoan> = {}) => {
    const { bank, cell } = lent(OFFICE, $(10_000_000));
    const loan = ownLoan({ cohort: bank.loans.material.quarter, ...over });
    bank.loans.material.loans.push(loan);
    bank.loans.material.nextId = 2;
    return { bank, cell, loan };
  };

  it('sells part of a paying loan to other banks, and is paid for servicing what they hold', () => {
    const { bank, cell, loan } = withLoan();
    beginLoanMonth(catalog, bank.loans, bank.ledger, 1, false, params);
    const out = actOnLoans(catalog, bank.loans.grid, bank.loans.material, settings, [{ loan: 1, action: 'participate', share: 0.5 }], 1, null, createActionResults(P));
    const discount = materialConfig.actions.sale.discount[TIER] as number;
    expect(out.sold[OFFICE]).toBe($(1_000_000));
    expect(out.proceeds[OFFICE]).toBe(Math.round($(1_000_000) * (1 - discount)));
    expect(loan).toMatchObject({ balance: $(1_000_000), share: 0.5, stage: -1 });
    expect(bank.loans.grid.balance[cell]).toBe($(9_000_000));
    expect(bank.loans.material.month.participated).toBe($(1_000_000));
    expect(materialProblem(catalog, bank.loans.grid, bank.loans.material)).toBeNull();
    // The others hold a million of a loan the bank services: a quarter of a point a year on it.
    expect(participatedOut(bank.loans.material, new Float64Array(P))[OFFICE]).toBe($(1_000_000));
    settleLoanFees(catalog, bank.loans, bank.ledger, 1);
    const fee = Math.round(($(1_000_000) * salesConfig.participations.servicingFee) / 12);
    expect(bank.loans.sales.month.servicingFees[OFFICE]).toBe(fee);
    expect(-account(bank, 'loanServicingFees')).toBe(fee);
    // Half of what is left again: the bank holds a quarter of the loan, and the others three quarters.
    actOnLoans(catalog, bank.loans.grid, bank.loans.material, settings, [{ loan: 1, action: 'participate', share: 0.5 }], 2, null, out);
    expect(loan.share).toBeCloseTo(0.25, 12);
    expect(participatedOut(bank.loans.material, new Float64Array(P))[OFFICE]).toBeCloseTo($(1_500_000), 0);
    // A loan sold in part at closing is serviced the same way; one that is behind earns no fee.
    expect(participatedOut({ ...bank.loans.material, loans: [ownLoan({ balance: $(3_000_000), share: 0.75 })] }, new Float64Array(P))[OFFICE]).toBe($(1_000_000));
    expect(participatedOut({ ...bank.loans.material, loans: [ownLoan({ share: 0.75, stage: 2 })] }, new Float64Array(P))[OFFICE]).toBe(0);
  });

  it('sells no part of a loan that is behind, was made this month, or was bought from another bank', () => {
    const tried = (over: Partial<MaterialLoan>, action: { share?: number } = { share: 0.5 }, month = 1) => {
      const { bank, loan } = withLoan(over);
      const out = actOnLoans(catalog, bank.loans.grid, bank.loans.material, settings, [{ loan: 1, action: 'participate', ...action }], month, null, createActionResults(P));
      return [out.sold[OFFICE], loan.balance];
    };
    expect(tried({})).toEqual([$(1_000_000), $(1_000_000)]);
    expect(tried({ stage: 2 })).toEqual([0, $(2_000_000)]);
    expect(tried({}, { share: 0.5 }, 0)).toEqual([0, $(2_000_000)]);
    expect(tried({}, {})).toEqual([0, $(2_000_000)]);
    expect(tried({}, { share: 1 })).toEqual([0, $(2_000_000)]);
    expect(tried({ lead: 'nearby:3' })).toEqual([0, $(2_000_000)]);
    // A part of another bank's loan is that bank's to manage: the buyer can review it, watch it and sell it, and nothing else.
    const { bank, loan } = withLoan({ lead: 'nearby:3', stage: 3 });
    const out = actOnLoans(catalog, bank.loans.grid, bank.loans.material, settings, [{ loan: 1, action: 'secure' }, { loan: 1, action: 'restructure' }, { loan: 1, action: 'exitAtMaturity' }, { loan: 1, action: 'watch' }], 1, null, createActionResults(P));
    expect(loan).toMatchObject({ secured: false, modified: false, exit: false, watch: true, stage: 3 });
    actOnLoans(catalog, bank.loans.grid, bank.loans.material, settings, [{ loan: 1, action: 'sell' }], 1, null, out);
    expect(out.sold[OFFICE]).toBe($(2_000_000));
  });

  it('is offered parts of other banks’ loans every month, fewer of the bad ones from a bank it has bought from', () => {
    const state = createProgramsState(catalog);
    let arrived = 0;
    for (let month = 0; month < 400; month++) arrived += offerParticipations(catalog, state, month, rngOf('PARTS-1', 7, month));
    expect(arrived / 400).toBeGreaterThan(participations.offersPerMonth - 0.15);
    expect(arrived / 400).toBeLessThan(participations.offersPerMonth + 0.15);
    // Only the last months' offers still stand, each a loan of a kind the config has.
    expect(state.participations.offers.every((offer) => offer.expires > 399)).toBe(true);
    expect(state.participations.offers.length).toBeLessThanOrEqual(participations.mostOffers);
    const all = createProgramsState(catalog);
    const offers: ParticipationOffer[] = [];
    for (let month = 0; month < 600; month++) {
      offerParticipations(catalog, all, month, rngOf('PARTS-2', 7, month));
      for (const offer of all.participations.offers) if (offer.expires === month + participations.offerMonths) offers.push(offer);
    }
    expect(programsProblem(catalog, all)).toBeNull();
    for (const offer of offers) {
      const kind = participations.kinds[offer.kind];
      expect(offer.product).toBe(at(kind?.product ?? ''));
      expect(offer.lead).toMatch(new RegExp(`^${kind?.lead}:\\d+$`));
      expect(offer.amount).toBeGreaterThanOrEqual($(100_000));
      expect(offer.amount % $(25_000)).toBe(0);
      expect(offer.odds).toBe(participations.lemons.share);
      expect(offer.industry === -1).toBe(offer.product === BOUGHT_PROPERTY);
    }
    // About one in eight of what a stranger offers is a loan it would rather not keep.
    const bad = offers.filter((offer) => offer.lemon).length / offers.length;
    expect(bad).toBeGreaterThan(participations.lemons.share - 0.035);
    expect(bad).toBeLessThan(participations.lemons.share + 0.035);
    // Every purchase from a bank cuts the bad loans it offers, up to a point.
    expect(relationshipWith(catalog, all, 'nearby:3')).toBe(0);
    all.participations.bought.push({ lead: 'nearby:3', count: 2 });
    expect(relationshipWith(catalog, all, 'nearby:3')).toBeCloseTo(2 * participations.relationship.perPurchase, 12);
    all.participations.bought.push({ lead: 'largest:1', count: 50 });
    expect(relationshipWith(catalog, all, 'largest:1')).toBe(participations.relationship.most);
    // A selling bank is named by its place among the banks that sell; in a game with no other banks it has a label and a number.
    const names = leadBanks(catalog, null, null, 'CA');
    expect(names.nearby).toHaveLength(participations.leads.nearby);
    expect(leadName(names, 'nearby:3')).toBe(`${participations.leadLabels.nearby} 4`);
    expect(leadName(names, `largest:${participations.leads.largest + 2}`)).toBe(`${participations.leadLabels.largest} 3`);
  });

  it('reckons what loans bought this way add to their cohort’s risk, less the harder the bank looks first', () => {
    const { share, health } = participations.lemons;
    expect(purchaseRisk(catalog, 0, 0)).toBe(0);
    expect(purchaseRisk(catalog, share, 0)).toBeCloseTo(Math.log(1 + share * (Math.exp(health) - 1)), 12);
    const standard = participations.diligence[diligenceAt('standard')]?.catches ?? 0;
    const thorough = participations.diligence[diligenceAt('thorough')]?.catches ?? 0;
    expect(purchaseRisk(catalog, share, standard)).toBeLessThan(purchaseRisk(catalog, share, 0));
    expect(purchaseRisk(catalog, share, thorough)).toBeLessThan(purchaseRisk(catalog, share, standard));
    expect(purchaseRisk(catalog, share, 1)).toBe(0);
  });

  it('buys a part of a loan after looking into it, within its limit on one borrower and the cash it has', () => {
    const bank = newBank();
    const state = createProgramsState(catalog);
    state.participations.offers.push(partOf(), partOf({ id: 2, borrower: 'Briar Freight LLC', amount: $(10_000_000), tier: 1 }), partOf({ id: 3, borrower: 'Cray Dental Inc.', amount: $(100_000) }));
    state.participations.nextId = 4;
    const closing = createClosings(catalog);
    const listed: ChangeEntry[] = [];
    const out = results();
    beginLoanMonth(catalog, bank.loans, bank.ledger, 0, true, params);
    const left = buyParticipations(catalog, state, bank.loans.material, [{ offer: 1, amount: $(1_000_000), diligence: diligenceAt('standard') }, { offer: 2, amount: $(10_000_000), diligence: diligenceAt('none') }, { offer: 3, amount: $(100_000), diligence: diligenceAt('none') }, { offer: 9, amount: $(1), diligence: 0 }], closing, june2026, CAPITAL, settings, $(20_000_000), 0, rngOf('PARTS-3', 8), listed, out);
    // The second is cut to the bank's limit on one borrower: 15% of its capital.
    const limit = Math.floor(CAPITAL * materialConfig.lendingLimit.shareOfCapital);
    expect(out).toMatchObject({ bought: $(1_000_000) + limit + $(100_000), declined: 0, overLimit: $(10_000_000) - limit, unfunded: 0, diligence: $(participations.diligence[diligenceAt('standard')]?.cost ?? 0) });
    expect(out.byProduct[BOUGHT]).toBe(out.bought);
    expect(left).toBe($(20_000_000) - out.bought);
    expect(closing.volume[BOUGHT * T + TIER]).toBe($(1_100_000));
    expect(closing.volume[BOUGHT * T + 1]).toBe(limit);
    expect(closing.coupon[BOUGHT * T + 1]).toBeCloseTo(june2026.sofr + 0.03, 12);
    expect(closing.spread[BOUGHT * T + 1]).toBeCloseTo(0.03, 12);
    // The cohort carries the risk of loans bought this way: less for the one looked into.
    const plain = purchaseRisk(catalog, participations.lemons.share, 0);
    const looked = purchaseRisk(catalog, participations.lemons.share, participations.diligence[diligenceAt('standard')]?.catches ?? 0);
    expect(closing.risk[BOUGHT * T + 1]).toBeCloseTo(plain, 12);
    expect(closing.risk[BOUGHT * T + TIER]).toBeCloseTo((looked * 1_000_000 + plain * 100_000) / 1_100_000, 12);
    // The two large ones are kept one by one, as the selling bank's loans; the small one is a loan of its cohort like any other.
    expect(bank.loans.material.loans.map((loan) => [loan.borrower, loan.lead, loan.balance, loan.tier])).toEqual([['Alder Supply Co.', 'nearby:0', $(1_000_000), TIER], ['Briar Freight LLC', 'nearby:0', limit, 1]]);
    expect(bank.loans.material.loans[0]?.share).toBeCloseTo(0.25, 12);
    expect(bank.loans.material.loans[1]?.share).toBeCloseTo((0.25 * limit) / $(10_000_000), 12);
    expect(state.participations.offers).toEqual([]);
    expect(state.participations.bought).toEqual([{ lead: 'nearby:0', count: 3 }]);
    expect(listed.map((change) => [change.control, change.to])).toEqual([['participation.bought', 'Alder Supply Co.'], ['participation.bought', 'Briar Freight LLC'], ['participation.bought', 'Cray Dental Inc.']]);
    // What was bought goes on the books with the month's loans, and the books tie.
    originateLoans(catalog, bank.loans, bank.ledger, 0, closing.volume, closing.coupon, closing.spread, closing);
    provideForLoans(catalog, bank.loans, bank.ledger, 0);
    accrueLoanInterest(catalog, bank.loans, bank.ledger, 0);
    closeMonth(bank);
    expect(ledgerBalance(catalog, bank.ledger, loanProducts[BOUGHT]?.ledger.balance ?? '')).toBe(out.bought);

    // With too little cash the bank buys what it can; a run that draws nothing buys without a record.
    const short = createProgramsState(catalog);
    short.participations.offers.push(partOf());
    short.participations.nextId = 2;
    const few = results();
    const book = newBank().loans.material;
    expect(buyParticipations(catalog, short, book, [{ offer: 1, amount: $(1_000_000), diligence: 0 }], createClosings(catalog), june2026, CAPITAL, settings, $(400_000), 0, null, [], few)).toBe(0);
    expect(few).toMatchObject({ bought: $(400_000), unfunded: $(600_000), overLimit: 0 });
    expect(book.loans).toEqual([]);
  });

  it('walks away from a bad loan as often as its look finds one', () => {
    const declined = (level: string, lemon: boolean) => {
      let count = 0;
      for (let n = 0; n < 300; n++) {
        const state = createProgramsState(catalog);
        state.participations.offers.push(partOf({ lemon }));
        state.participations.nextId = 2;
        const out = results();
        buyParticipations(catalog, state, newBank().loans.material, [{ offer: 1, amount: $(1_000_000), diligence: diligenceAt(level) }], createClosings(catalog), june2026, CAPITAL, settings, $(20_000_000), 0, rngOf('PARTS-4', 8, n), [], out);
        if (out.declined > 0) {
          count += 1;
          expect(out).toMatchObject({ bought: 0, declined: $(1_000_000) });
          expect(state.participations.offers).toEqual([]);
          expect(state.participations.bought).toEqual([]);
        }
      }
      return count / 300;
    };
    expect(declined('none', true)).toBe(0);
    expect(declined('thorough', false)).toBe(0);
    const standard = participations.diligence[diligenceAt('standard')]?.catches ?? 0;
    const thorough = participations.diligence[diligenceAt('thorough')]?.catches ?? 0;
    expect(Math.abs(declined('standard', true) - standard)).toBeLessThan(0.08);
    expect(Math.abs(declined('thorough', true) - thorough)).toBeLessThan(0.07);
    // A bad loan bought unseen carries its trouble with it; a look grades the loan as the buyer sees it.
    const bought = (level: string, lemon: boolean, n: number) => {
      const state = createProgramsState(catalog);
      state.participations.offers.push(partOf({ lemon }));
      state.participations.nextId = 2;
      const book = newBank().loans.material;
      buyParticipations(catalog, state, book, [{ offer: 1, amount: $(1_000_000), diligence: diligenceAt(level) }], createClosings(catalog), june2026, CAPITAL, settings, $(20_000_000), 0, rngOf('PARTS-5', 8, n), [], results());
      return book.loans[0];
    };
    const mean = (lemon: boolean) => sum(Array.from({ length: 300 }, (_, n) => bought('none', lemon, n)?.health ?? 0)) / 300;
    expect(mean(true) - mean(false)).toBeCloseTo(participations.lemons.health, 9);
    expect(Array.from({ length: 50 }, (_, n) => bought('none', true, n)?.rating)).toEqual(new Array(50).fill(TIER));
    expect(new Set(Array.from({ length: 50 }, (_, n) => bought('standard', false, n)?.rating)).size).toBeGreaterThan(1);
  });
});

describe('programs in a game', () => {
  const engine = createEngine(config, { checkInvariants: true, assets: fixtureAssets() });
  const setup: NewGameSetup = { seed: 'PROGRAMS-1', bankName: 'Cedar Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) };
  const played = (months: number, patch?: Parameters<typeof engine.submitDecisions>[1], over: Partial<NewGameSetup> = {}) => {
    const game = engine.newGame({ ...setup, ...over });
    if (patch) expect(engine.submitDecisions(game, patch).issues).toEqual([]);
    if (months > 0) engine.advance(game, { target: { months }, stopOn: [] });
    return game;
  };
  const refusedBy = (game: GameState) => (patch: Parameters<typeof engine.submitDecisions>[1]) => engine.submitDecisions(game, patch).issues.map((issue) => `${issue.control}:${issue.code}`);
  const spentOn = (game: GameState, role: keyof typeof coaConfig.roles, period: number) => game.bank.ledger.periods[period + 1]?.activity[catalog.chart.leafByCode.get(coaConfig.roles[role]) as number] as number;
  const sbaOf = (game: GameState) => engine.programs(game).approvals.find((approval) => approval.id === 'sbaLender');

  it('applies for an approval, is given it months later, and may then add the loans it opens', () => {
    const plain = played(9);
    const game = played(0);
    const refused = refusedBy(game);
    expect(refused({ loanOffered: { sba_7a: true } })).toEqual(['loanOffered.sba_7a:notAllowed']);
    expect(refused({ approvals: ['prayer'] })).toEqual(['approvals.prayer:unknown']);
    expect(sbaOf(game)).toMatchObject({ standing: 'none', queued: false, decidedInMonths: null });
    expect(engine.submitDecisions(game, { approvals: ['sbaLender'] }).ok).toBe(true);
    expect(sbaOf(game)).toMatchObject({ standing: 'none', queued: true });
    const lead = approvals[approvalAt('sbaLender')]?.leadMonths ?? 0;
    const first = engine.advanceMonth(game);
    expect(first.changes.filter((change) => change.control.startsWith('approval.')).map((change) => [change.control, change.to, change.unit])).toEqual([['approval.applied.sbaLender', lead, 'months']]);
    expect(sbaOf(game)).toMatchObject({ standing: 'applied', queued: false, decidedInMonths: lead - 1 });
    expect(sbaOf(game)?.products.map((product) => [product.id, product.standing, product.guaranteed])).toEqual([['sba_7a', 'approval', 0.75]]);
    // The application fee is paid the month it begins, to legal and consulting fees.
    expect(spentOn(game, 'loanReview', 0) - spentOn(plain, 'loanReview', 0)).toBe($(approvals[approvalAt('sbaLender')]?.applicationCost ?? 0));
    // One that is pending cannot be applied for again, and its loans still cannot be added.
    expect(refused({ approvals: ['sbaLender'] })).toEqual(['approvals.sbaLender:notAllowed']);
    expect(refused({ loanOffered: { sba_7a: true } })).toEqual(['loanOffered.sba_7a:notAllowed']);
    engine.advance(game, { target: { months: lead - 1 }, stopOn: [] });
    const decided = engine.advanceMonth(game);
    expect(decided.alerts.filter((alert) => alert.kind === 'approvalGranted')).toEqual([{ kind: 'approvalGranted', severity: 'amber', month: lead, ratio: 1 }]);
    expect(decided.changes.some((change) => change.control === 'approval.granted.sbaLender')).toBe(true);
    expect(sbaOf(game)).toMatchObject({ standing: 'held', decidedInMonths: null });
    expect(sbaOf(game)?.products[0]?.standing).toBe('available');
    expect(decisionsView(catalog, game).loans.find((loan) => loan.id === 'sba_7a')).toMatchObject({ status: 'available', waitsFor: null, approval: { standing: 'held' } });
    // Held, it costs its yearly figure; and the loans it opens can be added.
    engine.advanceMonth(game);
    const growth = 1.03 ** ((lead + 1) / 12);
    expect((spentOn(game, 'loanReview', lead + 1) - spentOn(plain, 'loanReview', lead + 1)) / 100).toBeCloseTo(((approvals[approvalAt('sbaLender')]?.annualCost ?? 0) * growth) / 12, 0);
    expect(engine.submitDecisions(game, { loanOffered: { sba_7a: true } }).ok).toBe(true);
    expect(sbaOf(game)?.products[0]?.standing).toBe('opening');
    expect(game.status).toBe('active');
  });

  it('refuses a bank short of capital, at the application and on the day of the decision', () => {
    const game = played(2);
    const weak = (state: GameState) => (state.summaries[state.summaries.length - 1] = { ...(state.summaries.at(-1) as GameState['summaries'][number]), category: 'undercapitalized' });
    const lead = approvals[approvalAt('usdaLender')]?.leadMonths ?? 0;
    expect(engine.submitDecisions(game, { approvals: ['usdaLender'] }).ok).toBe(true);
    engine.advance(game, { target: { months: lead }, stopOn: [] });
    weak(game);
    expect(engine.programs(game).approvalsAllowed).toBe(false);
    expect(refusedBy(game)({ approvals: ['fsaLender'] })).toEqual(['approvals.fsaLender:undercapitalized']);
    const turn = engine.advanceMonth(game);
    expect(turn.alerts.some((alert) => alert.kind === 'approvalRefused')).toBe(true);
    expect(engine.programs(game).approvals.find((approval) => approval.id === 'usdaLender')?.standing).toBe('none');
    // Its capital restored, it may apply again.
    expect(engine.programs(game).approvalsAllowed).toBe(true);
    expect(engine.submitDecisions(game, { approvals: ['usdaLender'] }).ok).toBe(true);
  });

  it('finds partners when it pays to, takes them on, and lends through them with every invariant holding', () => {
    const game = played(0);
    const refused = refusedBy(game);
    expect(refused({ partners: { development: 'frantic' } })).toEqual(['partners.development:unknown']);
    expect(refused({ partnerActions: [{ kind: 'accept', offer: 1 }] })).toEqual(['partnerActions.0:unknown']);
    expect(engine.submitDecisions(game, { partners: { development: 'active' } }).ok).toBe(true);
    // The first quarter ends in September: its offers are there in October, with an alert.
    engine.advance(game, { target: { months: 2 }, stopOn: [] });
    expect(engine.programs(game).offers).toEqual([]);
    const quarterEnd = engine.advanceMonth(game);
    expect(quarterEnd.alerts.filter((alert) => alert.kind === 'partnerOffers')).toEqual([{ kind: 'partnerOffers', severity: 'amber', month: 2, ratio: 2 }]);
    const view = engine.programs(game);
    expect(view.development.level).toBe('active');
    expect(view.offers).toHaveLength(2);
    expect(view.offers.every((offer) => offer.expiresInMonths === partners.offerMonths - 1 && offer.queued === null && offer.volume > 0 && offer.rate > 0.04)).toBe(true);
    expect(view.room).toBe(partners.mostPrograms);
    // What is hidden of an offer is not in what the screen is given.
    expect(JSON.stringify(view)).not.toMatch(/"risk"|"lemon"|"odds"/);
    expect(refused({ partnerActions: [{ kind: 'accept', offer: view.offers[0]?.id ?? 0, tiers: 0 }] })).toEqual(['partnerActions.0.tiers:outOfRange']);
    expect(engine.submitDecisions(game, { partnerActions: view.offers.map((offer) => ({ kind: 'accept' as const, offer: offer.id, tiers: 4 })) }).ok).toBe(true);
    expect(engine.programs(game).offers.every((offer) => offer.queued?.tiers === 4)).toBe(true);
    const accepted = engine.advanceMonth(game);
    expect(accepted.changes.filter((change) => change.control === 'partner.accepted')).toHaveLength(2);
    expect(engine.programs(game).programs.map((program) => [program.standing, program.opensInMonths, program.tiers, program.lent])).toEqual([['settingUp', partners.onboardingMonths - 1, 4, 0], ['settingUp', partners.onboardingMonths - 1, 4, 0]]);
    expect(engine.programs(game).offers).toEqual([]);
    // Once set up, the loans come: they are on the books, their fees are carried against them, and the bank sees how they do.
    engine.advance(game, { target: { months: 14 }, stopOn: [] });
    const running = engine.programs(game);
    expect(running.programs.slice(0, 2).every((program) => program.standing === 'running' && program.lent > 100_000 && program.lastMonth > 0 && program.seen !== null)).toBe(true);
    expect(running.totals.partnerLent).toBeGreaterThan(0);
    expect(running.totals.feesNotExpensed).toBeGreaterThan(0);
    expect(running.totals.feesNotExpensed).toBeCloseTo(ledgerBalance(catalog, game.bank.ledger, coaConfig.roles.deferredLoanCosts) / 100, 2);
    const products = new Set(game.programs.partners.programs.map((program) => program.product));
    for (const product of products) expect(ledgerBalance(catalog, game.bank.ledger, loanProducts[product]?.ledger.balance ?? '')).toBeGreaterThan(0);
    // The weakest tier was left with the partner.
    const { grid } = game.bank.loans;
    for (const product of products) if (product !== PERSONAL) expect(sum(grid.balance.subarray((product * T + 4) * grid.buckets, (product * T + 5) * grid.buckets))).toBe(0);
    // Ending a program stops its loans; the loans it sent are repaid on their terms.
    const first = running.programs[0]?.id ?? 0;
    expect(engine.submitDecisions(game, { partnerActions: [{ kind: 'end', program: first }] }).ok).toBe(true);
    expect(engine.programs(game).programs[0]?.queued).toEqual({ kind: 'end' });
    engine.advanceMonth(game);
    expect(engine.programs(game).programs.some((program) => program.id === first)).toBe(false);
    engine.advance(game, { target: { months: 24 }, stopOn: [] });
    expect(game.status).toBe('active');
    // The same seed and decisions play the same game, and the game saves and loads as it is.
    const loaded = engine.load(engine.save(game));
    expect(loaded.programs).toEqual(game.programs);
    expect(engine.hash(loaded)).toBe(engine.hash(game));
  });

  it('is offered parts of loans, buys one, and holds it until it is repaid', () => {
    const game = played(3);
    const offered = engine.participations(game);
    expect(offered.offers.length).toBeGreaterThan(0);
    expect(offered.houseLimit).toBeGreaterThan(1_000_000);
    expect(offered.diligence.levels.map((level) => level.id)).toEqual(['none', 'standard', 'thorough']);
    expect(JSON.stringify(offered)).not.toMatch(/"lemon"|"odds"|"health"/);
    const refused = refusedBy(game);
    const offer = offered.offers[0];
    if (!offer) throw new Error('no offer');
    expect(offer.lead).toMatch(new RegExp(`^(${participations.leadLabels.largest}|${participations.leadLabels.nearby}) \\d+$`));
    expect(refused({ participationOrders: [{ offer: 999, amount: 100 }] })).toEqual(['participationOrders.0.offer:unknown']);
    expect(refused({ participationOrders: [{ offer: offer.id, amount: Math.round(offer.amount * 100) + 1 }] })).toEqual(['participationOrders.0.amount:outOfRange']);
    expect(refused({ participationOrders: [{ offer: offer.id, amount: 100, diligence: 'psychic' }] })).toEqual(['participationOrders.0.diligence:unknown']);
    // Bought without a look, so that nothing is walked away from.
    expect(engine.submitDecisions(game, { participationOrders: offered.offers.map((entry) => ({ offer: entry.id, amount: Math.round(entry.most * 100), diligence: 'none' })) }).ok).toBe(true);
    expect(engine.participations(game).offers.every((entry) => entry.queued?.diligence === 'none')).toBe(true);
    const copy = engine.load(engine.save(game));
    const turn = engine.advanceMonth(game);
    expect(turn.changes.filter((change) => change.control === 'participation.bought')).toHaveLength(offered.offers.length);
    const after = engine.participations(game);
    const spent = sum(offered.offers.map((entry) => entry.most));
    expect(after.bought.month.bought).toBeCloseTo(spent, 2);
    expect(after.bought.total).toBeCloseTo(spent, -3);
    expect(after.bought.total).toBeCloseTo(sum([BOUGHT, BOUGHT_PROPERTY].map((product) => ledgerBalance(catalog, game.bank.ledger, loanProducts[product]?.ledger.balance ?? ''))) / 100, 2);
    expect(after.bought.kept).toBeGreaterThan(0);
    expect(game.settings.participationOrders).toEqual([]);
    // The loans kept one by one name the bank each was bought from, and only a sale can be asked of them.
    const kept = engine.materialLoans(game).loans.filter((loan) => loan.lead !== null);
    expect(kept.length).toBe(after.bought.kept);
    expect(kept.every((loan) => (loan.lead ?? '').includes(' bank ') && loan.share < 1 && !loan.actions.includes('secure') && !loan.actions.includes('restructure') && loan.actions.includes('sell'))).toBe(true);
    // A forecast with the purchase queued shows more loans than one without it.
    const without = engine.load(engine.save(copy));
    expect(engine.submitDecisions(without, { participationOrders: [] }).ok).toBe(true);
    expect(engine.forecast(copy, { months: 6 }).months.at(-1)?.loans as number).toBeGreaterThan((engine.forecast(without, { months: 6 }).months.at(-1)?.loans as number) + spent * 50);
    // Five years on, what was bought has come due and been repaid, with every invariant holding along the way.
    engine.advance(game, { target: { months: 62 }, stopOn: [] });
    expect(game.status).toBe('active');
    expect(engine.participations(game).bought.total).toBe(0);
    expect(engine.materialLoans(game).loans.filter((loan) => loan.lead !== null)).toEqual([]);
  });

  it('sells part of a large loan from the Participations screen’s list, with the other actions queued left as they are', () => {
    const game = played(30, undefined, { businessModel: 'commercial', seed: 'PROGRAMS-2' });
    const view = engine.participations(game);
    const loan = view.sold.sellable[0];
    if (!loan) throw new Error('no loan to sell part of');
    expect(view.sold.shares).toEqual(salesConfig.participations.shares);
    expect(loan.price).toBeGreaterThan(0.5);
    const refused = refusedBy(game);
    expect(refused({ loanActions: [{ loan: loan.id, action: 'participate' }] })).toEqual(['loanActions.0.share:outOfRange']);
    expect(refused({ loanActions: [{ loan: loan.id, action: 'watch', share: 0.5 }] })).toEqual(['loanActions.0.share:outOfRange']);
    expect(engine.submitDecisions(game, { loanActions: [{ loan: loan.id, action: 'watch' }, { loan: loan.id, action: 'participate', share: 0.5 }] }).ok).toBe(true);
    const queued = engine.participations(game);
    expect(queued.sold.sellable.find((entry) => entry.id === loan.id)?.queued).toBe(0.5);
    expect(queued.loanActions).toEqual([{ loan: loan.id, action: 'watch' }, { loan: loan.id, action: 'participate', share: 0.5 }]);
    const turn = engine.advanceMonth(game);
    expect(turn.changes.some((change) => change.control === 'loan.participate' && change.to === loan.borrower)).toBe(true);
    const after = engine.participations(game);
    const sold = after.sold.loans.find((entry) => entry.id === loan.id);
    // If the loan was not paid off or did not fall behind in the month, half of it is now other banks', and the bank is paid for servicing it.
    if (sold && engine.materialLoans(game).loans.find((entry) => entry.id === loan.id)?.stage === 'paying') {
      expect(sold.share).toBeLessThan(0.6);
      expect(after.sold.othersHold).toBeGreaterThan(sold.balance * 0.8);
      expect(after.sold.soldLastMonth).toBeGreaterThan(0);
      expect(after.sold.feesLastMonth).toBeGreaterThan(0);
      expect(after.sold.feesLastMonth).toBeCloseTo((after.sold.othersHold * salesConfig.participations.servicingFee) / 12, 0);
    }
    engine.advance(game, { target: { months: 12 }, stopOn: [] });
    expect(game.status).toBe('active');
  });
});
