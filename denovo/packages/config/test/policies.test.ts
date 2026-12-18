import { describe, expect, it } from 'vitest';
import { DECISION_AREAS, depositBehaviorConfig, feesConfig, guidanceConfig, hedgesConfig, loanProducts, marketingConfig, materialConfig, opexConfig, playerDefaults, policiesConfig, policiesConfigSchema, satisfactionConfig, technologyConfig, tiersConfig, workoutsConfig, LOAN_FAMILIES } from '../src/index';

describe('policies config', () => {
  const { lending, creditAdministration, materialLoans, mortgageSales, allowance } = policiesConfig;

  it('gives every management style a mode for every area', () => {
    for (const style of Object.values(playerDefaults.styles)) expect(Object.keys(style)).toEqual([...DECISION_AREAS]);
    expect(new Set(Object.values(playerDefaults.styles.handsOn))).toEqual(new Set(['manual']));
    expect(new Set(Object.values(playerDefaults.styles.chair))).toEqual(new Set(['delegated']));
  });

  it('orders the risk appetites from the most careful to the least, each with a limit for every credit tier', () => {
    const [conservative, moderate, growth] = lending.appetites;
    expect(lending.appetites.map((entry) => entry.id)).toEqual(['conservative', 'moderate', 'growth']);
    for (const appetite of lending.appetites) {
      expect(appetite.tierLimits.length, appetite.id).toBe(tiersConfig.labels.length);
      expect(appetite.what.endsWith('.'), appetite.id).toBe(true);
      // No appetite takes more of a weaker tier than of a stronger one.
      appetite.tierLimits.forEach((limit, t) => expect(limit, `${appetite.id} tier ${t}`).toBeLessThanOrEqual(appetite.tierLimits[t - 1] ?? 1));
    }
    expect(conservative?.perDelinquencyPoint ?? 0).toBeGreaterThan(moderate?.perDelinquencyPoint ?? 0);
    expect(moderate?.perDelinquencyPoint ?? 0).toBeGreaterThan(growth?.perDelinquencyPoint ?? 0);
    expect(conservative?.mostTighter ?? 0).toBeGreaterThanOrEqual(moderate?.mostTighter ?? 0);
    expect(Object.keys(lending.delinquencyReference).sort()).toEqual([...LOAN_FAMILIES].sort());
    expect(lending.capacity.tiersKept).toBeLessThan(tiersConfig.labels.length);
    expect(policiesConfigSchema.safeParse({ ...policiesConfig, lending: { ...lending, houseAppetite: 'bold' } }).success).toBe(false);
    expect(policiesConfigSchema.safeParse({ ...policiesConfig, lending: { ...lending, returnFloor: { house: 0.9, highest: 0.5 } } }).success).toBe(false);
  });

  it('names programs, ways of selling and a review program that exist, and grades a file can carry', () => {
    const programs = new Set(workoutsConfig.programs.map((entry) => entry.id));
    const ways = new Set(workoutsConfig.dispositions.map((entry) => entry.id));
    for (const stance of creditAdministration.stances) {
      for (const id of stance.programs) expect(programs.has(id), `${stance.id}: ${id}`).toBe(true);
      expect(ways.has(stance.disposition), stance.id).toBe(true);
      // The last program of every stance is one that every kind of loan can be given, so no loan type is left without an answer.
      const last = workoutsConfig.programs.find((entry) => entry.id === stance.programs.at(-1));
      expect(last?.families, stance.id).toBeUndefined();
    }
    expect(materialConfig.review.programs.some((entry) => entry.id === materialLoans.house.program)).toBe(true);
    const grades = materialConfig.rating.criticized.length;
    for (const from of [materialLoans.house.watchFrom, materialLoans.house.secureFrom, materialLoans.house.exitFrom]) {
      if (from === null) continue;
      expect(from).toBeLessThan(grades);
      expect(from).toBeGreaterThanOrEqual(-tiersConfig.labels.length);
    }
    expect(policiesConfigSchema.safeParse({ ...policiesConfig, creditAdministration: { ...creditAdministration, houseStance: 'ruthless' } }).success).toBe(false);
    expect(opexConfig.lines.some((line) => line.id === workoutsConfig.programCostLine)).toBe(true);
  });

  it('charges for every program that modifies loans, and nothing for none', () => {
    for (const program of workoutsConfig.programs) {
      if (program.takeUp > 0) {
        expect(program.cost, program.id).toBeGreaterThan(0);
        expect(program.induced, program.id).toBeGreaterThan(0);
        // Far fewer stay behind for a program than take it once they are behind.
        expect(program.induced, program.id).toBeLessThan(program.takeUp);
      } else expect(program, program.id).toMatchObject({ cost: 0, induced: 0 });
    }
  });

  it('has rules for mortgage sales and the allowance that a player can read, and guidance for every policy control', () => {
    expect(mortgageSales.house.holdCap).toBeGreaterThan(0);
    expect(mortgageSales.house.holdCap).toBeLessThan(1);
    // Some mortgage can be made to be sold, or the rule would have nothing to do.
    expect(loanProducts.some((p) => p.family === 'residential' && p.rate.type === 'fixed')).toBe(true);
    expect(allowance.rules.map((rule) => rule.id)).toContain(allowance.houseRule);
    for (const rule of allowance.rules) expect(rule.adverseWeight + rule.severelyAdverseWeight, rule.id).toBeLessThanOrEqual(1);
    expect(policiesConfigSchema.safeParse({ ...policiesConfig, allowance: { ...allowance, rules: [{ ...allowance.rules[0], adverseWeight: 0.8, severelyAdverseWeight: 0.4 }] } }).success).toBe(false);
    for (const topic of ['riskAppetite', 'returnFloor', 'workoutStance', 'workoutDisposition', 'materialRule', 'mortgageRule', 'allowanceRule', 'mode'] as const) expect(guidanceConfig.controls[topic], topic).toBeDefined();
  });

  it('has postures from the bottom of the market to its top, with the middle bank between, and a department head at one of them', () => {
    const { depositPricing } = policiesConfig;
    expect(depositPricing.postures.map((entry) => entry.position)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(depositPricing.postures.find((entry) => entry.id === depositPricing.housePosture)?.position).toBe(0.5);
    for (const posture of depositPricing.postures) expect(posture.what.endsWith('.'), posture.id).toBe(true);
    // New money keeps its rate no longer than a promotion may run.
    expect(depositPricing.newMoney.months).toBeLessThanOrEqual(depositBehaviorConfig.promotion.mostMonths);
    expect(policiesConfigSchema.safeParse({ ...policiesConfig, depositPricing: { ...depositPricing, housePosture: 'lavish' } }).success).toBe(false);
    expect(policiesConfigSchema.safeParse({ ...policiesConfig, depositPricing: { ...depositPricing, postures: [...depositPricing.postures].reverse() } }).success).toBe(false);
  });

  it('has a funding rule, a band for the share hedged and a term its swaps can be written for', () => {
    const { funding, rateRisk, mortgageSales } = policiesConfig;
    expect(Object.keys(funding.house).sort()).toEqual(['bidForPublicFunds', 'joinHomeLoanBank', 'useNetwork']);
    expect(rateRisk.house.hedgeBand.low).toBeLessThanOrEqual(rateRisk.house.hedgeBand.high);
    for (const swap of ['payFixedSwap', 'receiveFixedSwap'] as const) {
      expect(rateRisk.house.swapMonths).toBeGreaterThanOrEqual(hedgesConfig.instruments[swap].shortestMonths);
      expect(rateRisk.house.swapMonths).toBeLessThanOrEqual(hedgesConfig.instruments[swap].longestMonths);
    }
    expect(policiesConfigSchema.safeParse({ ...policiesConfig, rateRisk: { ...rateRisk, house: { ...rateRisk.house, hedgeBand: { low: 0.8, high: 0.2 } } } }).success).toBe(false);
    // The share of mortgages sold forward is the mortgage rule's.
    expect(mortgageSales.house.forwardShare).toBeGreaterThanOrEqual(0);
    expect(mortgageSales.house.forwardShare).toBeLessThanOrEqual(1);
  });

  it('has guidance for every control of the Deposits, Treasury, Risk, Customers, Marketing, Operations and Network screens and of Bank > Capital and Liquidity', () => {
    const topics = [
      ['corporateStructure','corporateSupport','corporateIssue','corporatePublic','corporateBuy','corporateSplit','corporateDividend','corporateDebt','corporateBond','corporateRating','corporateBoard','corporateDisclosure'],
      // Deposits > Products and rates, and Fees.
      ['depositRate', 'depositPosture', 'depositMaxRate', 'depositNewMoneyOnly', 'depositOffsetVsMarket', 'fundingBand', 'depositTiers', 'depositPromotion', 'depositSpecial', 'relationshipRate', 'exceptionPricing', 'depositOffered', 'takeOver', 'feeLevel'],
      // Treasury > Securities and Trade ticket.
      ['targetCashShareOfAssets', 'securityClass', 'investMethod', 'securitiesSize', 'heldToMaturityShare', 'investmentLimits', 'securityOrder', 'securityLadder', 'securitySale', 'heldToMaturityTransfer', 'heldToMaturityRelease'],
      // Treasury > Funding and Contingency plan; Bank > Liquidity.
      ['fundingRule', 'minimumCashShareOfDeposits', 'spareCash', 'homeLoanBank', 'advanceOrder', 'wholesaleCertificates', 'publicFunds', 'reciprocal', 'cblrElected', 'waterfall', 'fundingTerms', 'liquidityLimits'],
      // Treasury > Interest-rate risk and Hedges; the forward share on Lending > Loan sales.
      ['hedgeRule', 'rateRiskLimits', 'depositAssumptions', 'hedgeSimple', 'hedgeOrder', 'hedgeClose', 'mortgageForward'],
      // Bank > Capital; the Risk screens; the cap on commercial real estate on Lending > Pricing and standards.
      ['capitalTargets', 'complianceProgram', 'complianceRule', 'craOutreach', 'craDevelopment', 'brokeredWaiver', 'charterConversion', 'planAmendment', 'concentrationCap'],
      // Phase 7: Customers > Fees and features; Marketing; Operations; Network.
      ['feeSchedule', 'feature', 'feeRule', 'marketingSettings', 'marketingBudget', 'marketingEmphasis', 'marketingFocus', 'marketingRule', 'marketingLine', 'creativeRefresh'],
      ['staffPosture', 'hiringFreeze', 'lendersHeld', 'staffingRule', 'platformTier', 'platformRefresh', 'upgrade', 'technologyRule', 'backOfficeSourcing', 'sourcingRule'],
      ['officeAction', 'networkRule', 'officeOrder', 'officeCounty', 'officeKind', 'officeTenure', 'headOfficeGrowth', 'headOfficeOrder'],
    ].flat();
    for (const topic of topics) {
      const entry = guidanceConfig.controls[topic];
      expect(entry, topic).toBeDefined();
      // Each says what it is, what it affects, and what it risks (19 §6).
      expect(entry?.what.endsWith('.'), topic).toBe(true);
      expect(entry?.risks, topic).toBeDefined();
    }
  });

  it('has Phase 7’s areas steer by figures that exist: upgrades of the technology config, the scheduled refresh when a platform is told it has aged, a fee floor among satisfaction’s thresholds', () => {
    const { staffing, fees, marketing, branchNetwork, technology } = policiesConfig;
    expect(typeof staffing.house.leanWhileLosing).toBe('boolean');
    const upgrades = new Set(technologyConfig.upgrades.map((entry) => entry.id));
    for (const id of Object.keys(technology.upgrades)) expect(upgrades.has(id), id).toBe(true);
    expect(technology.refresh.find((entry) => entry.id === 'scheduled')?.months).toBe(technologyConfig.aging.toldAtMonths);
    expect(technology.refresh.find((entry) => entry.id === 'leadingEdge')?.months).toBe(technologyConfig.aging.freshMonths);
    expect(technology.refresh.find((entry) => entry.id === 'runToFailure')?.months).toBeNull();
    for (const entry of [...technology.refresh, ...technology.sourcing]) expect(entry.what.endsWith('.'), entry.id).toBe(true);
    // The floor sits between where customers start to leave and neutral; a policy gives fees back short of neutral.
    expect(fees.house.floor).toBeGreaterThan(satisfactionConfig.thresholds.low);
    expect(fees.house.floor + fees.recover).toBeLessThanOrEqual(satisfactionConfig.neutral);
    expect(feesConfig.presets.some((preset) => preset.id === feesConfig.opening.default)).toBe(true);
    expect(marketing.leastBudget).toBeGreaterThan(0);
    expect(marketing.tilt.lowest).toBeLessThan(1);
    expect(marketing.tilt.highest).toBeGreaterThan(1);
    expect(marketingConfig.fatigue.refreshCost).toBeGreaterThan(0);
    expect(branchNetwork.house.remodelAt).toBeLessThanOrEqual(1);
    expect(policiesConfigSchema.safeParse({ ...policiesConfig, technology: { ...technology, house: { ...technology.house, refresh: 'whenever' } } }).success).toBe(false);
    expect(policiesConfigSchema.safeParse({ ...policiesConfig, fees: { ...fees, house: { floor: 95 } } }).success).toBe(false);
  });
});
