/**
 * One month of the national economy (04_macro_economy.md §2-§3): the business cycle, output and
 * jobs, prices, the Federal Reserve, the yield curve, markets, property and the credit cycle.
 *
 * With a generator the month has its random parts, shocks and the chance of a recession. Without
 * one (expectation mode) every random part is zero, nothing new arrives, and a recession already
 * under way runs to its planned end: the path the outlook and forecasts are built from.
 */
import type { MacroModelConfig, ShockDefinition } from '@denovo/config';
import { exp, log, pow } from '../core/dmath';
import type { Rng } from '../core/rng';
import { MONTHS_PER_YEAR } from '../core/time';
import {
  announcementLag,
  drawRecession,
  drawRecessionOfType,
  easedShare,
  equityPath,
  fallShare,
  humpShare,
  isCrisis,
  probabilityWithinYear,
  recessionFrom,
  recessionHazard,
} from './regime';
import { past, paymentFactor, recordMonth, regimeOf, type MacroModel, type MacroNews, type MacroState, type RecessionOrder } from './state';

export interface MacroStepContext {
  /** The month being resolved. */
  readonly month: number;
  /** 1 = January. */
  readonly monthOfYear: number;
  /** Null in expectation mode. */
  readonly rng: Rng | null;
  /** Starts this recession this month, whatever the hazard says (scenarios and tests). */
  readonly order?: RecessionOrder | null;
  /** The banking industry's yearly loan loss rate over its normal rate; standards tighten with it. */
  readonly industryLossRate?: number;
}

const SQRT_MONTHS_PER_YEAR = Math.sqrt(MONTHS_PER_YEAR);
/** Bounds that keep arithmetic sane whatever the config; no path of the model comes near them. */
const MIN_UNEMPLOYMENT = 0.015;
const MIN_VACANCY = 0.01;
const MAX_VACANCY = 0.9;
const LARGEST_FALL = -0.9;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** What this month's shocks do, gathered before the parts of the model that they move. */
interface Jolt {
  equity: number;
  volatility: number;
  spread: number;
  office: number;
  order: RecessionOrder | null;
}

function arrive(model: MacroModel, state: MacroState, ctx: MacroStepContext, rng: Rng, jolt: Jolt): void {
  const { config, layout } = model;
  const { at } = layout;
  const v = state.values;
  const scale = config.volatilitySettings[state.setting];
  for (const shock of config.shocks) {
    if (!rng.chance(1 - exp(-(shock.perYear * scale.shockRate) / MONTHS_PER_YEAR))) continue;
    const size = rng.range(config.shockSize.lowest, config.shockSize.highest);
    const sized = (effect: number | undefined) => (effect ?? 0) * size;
    const change = (effect: number | undefined) => log(1 + Math.max(LARGEST_FALL, sized(effect)));
    state.oilImpulse += change(shock.oilChange);
    state.farmImpulse += change(shock.farmPrices);
    v[at.supplyPressure] = (v[at.supplyPressure] as number) + sized(shock.supply);
    v[at.termPremium] = (v[at.termPremium] as number) + sized(shock.termPremium);
    v[at.bankStress] = Math.min(1, Math.max(v[at.bankStress] as number, sized(shock.bankStress)));
    jolt.equity += change(shock.equity);
    jolt.volatility += sized(shock.volatility);
    jolt.spread += sized(shock.spread);
    jolt.office += change(shock.officePrices);
    state.hazardBoosts.push({ multiple: 1 + (shock.hazardMultiple - 1) * size, months: shock.hazardMonths, monthsLeft: shock.hazardMonths });
    if (shock.crisis) state.crisisMonths = Math.max(state.crisisMonths, shock.hazardMonths);
    if (shock.recession && !state.inRecession && !jolt.order && rng.chance(shock.recession.probability)) jolt.order = drawRecessionOfType(config, state, shock.recession.type, rng);
    tell(model, state, { month: ctx.month, kind: 'shock', shock: shock.id });
  }
}

function tell(model: MacroModel, state: MacroState, news: MacroNews): void {
  state.news.push(news);
  const extra = state.news.length - model.config.newsKept;
  if (extra > 0) state.news.splice(0, extra);
}

function startRecession(model: MacroModel, state: MacroState, order: RecessionOrder, ctx: MacroStepContext): void {
  const { config, layout } = model;
  const { at } = layout;
  const v = state.values;
  const recession = recessionFrom(config, order, v[at.outputGapCore] as number, v[at.laborWedge] as number);
  const type = config.regime.types.find((t) => t.id === recession.type) as MacroModelConfig['regime']['types'][number];
  state.recession = recession;
  state.inRecession = true;
  state.turningPoints.push({ kind: 'peak', at: ctx.month - 1 });
  state.pendingAnnouncements.push({ kind: 'peak', at: ctx.month - 1, announceIn: announcementLag(config.regime.dating.peakLagMonths, ctx.rng) });
  v[at.supplyPressure] = (v[at.supplyPressure] as number) + type.supplyAdd;
  v[at.termPremium] = (v[at.termPremium] as number) + type.termPremiumAdd;
  state.oilDrift = { perMonth: log(1 + type.oilChange) / recession.duration, monthsLeft: recession.duration };
  const houseMonths = Math.round(recession.duration * config.housing.recessionAftermathMultiple);
  state.houseDrag = { total: log(1 + recession.housePrices), months: houseMonths, monthsLeft: houseMonths };
  const creMonths = Math.round(recession.duration * config.commercialRealEstate.recessionAftermathMultiple);
  state.creDrag = { perMonth: config.commercialRealEstate.types.map((t) => log(1 + Math.max(LARGEST_FALL, recession.crePrices * t.recessionMultiple)) / creMonths), monthsLeft: creMonths };
  if (isCrisis(config, recession)) state.crisisMonths = Math.max(state.crisisMonths, recession.duration);
}

function endRecession(model: MacroModel, state: MacroState, ctx: MacroStepContext): void {
  const { config, layout } = model;
  const { at } = layout;
  const v = state.values;
  const recession = state.recession;
  if (!recession) return;
  // What the recession still adds to volatility and spreads at its end fades from here like any other disturbance.
  const left = config.volatility.recessionEndShare;
  v[at.volatilityResidual] = (v[at.volatilityResidual] as number) + (recession.volatilityPeak - config.volatility.mean) * left;
  v[at.bbbResidual] = (v[at.bbbResidual] as number) + recession.spreadAdd * left;
  state.recoverySpeed = recession.recoverySpeed;
  state.recession = null;
  state.inRecession = false;
  state.expansionAge = 0;
  state.turningPoints.push({ kind: 'trough', at: ctx.month - 1 });
  state.pendingAnnouncements.push({ kind: 'trough', at: ctx.month - 1, announceIn: announcementLag(config.regime.dating.troughLagMonths, ctx.rng) });
}

/** A slow level: back toward its mean, plus a small random step, inside its bounds. */
function drift(value: number, spec: { mean: number; persistence: number; sd: number; min: number; max: number }, shock: number): number {
  return clamp(spec.mean + spec.persistence * (value - spec.mean) + shock, spec.min, spec.max);
}

export function stepNational(model: MacroModel, state: MacroState, ctx: MacroStepContext): void {
  const { config, layout } = model;
  const { at } = layout;
  const v = state.values;
  const { rng } = ctx;
  const noise = rng ? config.volatilitySettings[state.setting].noise : 0;
  const draw = (sd: number): number => (rng ? rng.normal() * sd * noise : 0);
  const get = (name: keyof typeof at): number => v[at[name]] as number;
  const put = (name: keyof typeof at, value: number): void => {
    v[at[name]] = value;
  };

  // ---- 0. Shocks ----
  const jolt: Jolt = { equity: 0, volatility: 0, spread: 0, office: 0, order: null };
  if (rng) arrive(model, state, ctx, rng, jolt);

  // ---- 1. The cycle ----
  const hazard = recessionHazard(model, state);
  put('recessionHazard', hazard);
  put('recessionProbability12m', state.inRecession ? 1 : probabilityWithinYear(hazard));
  if (!state.inRecession) {
    let order = ctx.order ?? jolt.order;
    if (!order && rng && rng.chance(hazard)) order = drawRecession(config, state, rng);
    if (order) startRecession(model, state, order, ctx);
    else state.expansionAge += 1;
  } else if (state.recession) {
    state.recession.month += 1;
    if (state.recession.month > state.recession.duration) endRecession(model, state, ctx);
  }
  const recession = state.recession;
  const stage = regimeOf(model, state);
  const through = recession ? recession.month / recession.duration : 0;

  // ---- 2. Slow-moving levels and the Federal Reserve's lean ----
  const { real, prices, fed } = config;
  put('potentialGrowth', drift(get('potentialGrowth'), real.potentialGrowth, draw(real.potentialGrowth.sd)));
  put('nairu', clamp(get('nairu') + draw(real.nairu.driftSdAnnual / SQRT_MONTHS_PER_YEAR), real.nairu.min, real.nairu.max));
  put('neutralRealRate', drift(get('neutralRealRate'), fed.neutralReal, draw(fed.neutralReal.sd)));
  let stance = fed.stance.persistence * get('fedStance') + draw(fed.stance.sd);
  if (rng && rng.chance(fed.stance.changesPerYear / MONTHS_PER_YEAR)) {
    stance = rng.normal() * fed.stance.changeSd;
    tell(model, state, { month: ctx.month, kind: 'fedLeadership' });
  }
  put('fedStance', clamp(stance, -fed.stance.limit, fed.stance.limit));

  // ---- 3. Output gap ----
  const gapBefore = get('outputGap');
  let core = get('outputGapCore');
  if (recession) {
    const trough = recession.startGap - ((1 - config.regime.wedgeShare) * recession.unemploymentRise) / real.okun;
    core = recession.startGap + (trough - recession.startGap) * fallShare(through, recession.frontLoading);
  } else {
    const target = stage === 'recovery' ? real.expansionGapTargets.recovery : stage === 'expansion_early' ? real.expansionGapTargets.early : stage === 'expansion_mid' ? real.expansionGapTargets.mid : real.expansionGapTargets.late;
    // A gap left by a recession closes at the recovery's own pace, however long that takes.
    const recovering = core < target && core < 0;
    const persistence = recovering ? Math.max(0.5, 1 - (1 - real.recoveryGapPersistence) * state.recoverySpeed) : real.gapPersistence;
    core = persistence * core + (1 - persistence) * target;
  }
  const gapNoise = real.gapNoisePersistence * get('outputGapNoise') + draw(real.gapNoiseSd);
  const gap = core + gapNoise;
  const gapChange = (gap - gapBefore) * MONTHS_PER_YEAR;
  put('outputGapCore', core);
  put('outputGapNoise', gapNoise);
  put('outputGap', gap);

  // ---- 4. Jobs, output and income ----
  let wedge = get('laborWedge');
  if (recession) wedge = recession.startWedge + config.regime.wedgeShare * recession.unemploymentRise * fallShare(through, recession.frontLoading);
  else wedge *= pow(real.wedgePersistence, state.recoverySpeed);
  put('laborWedge', wedge);
  const unemployment = Math.max(MIN_UNEMPLOYMENT, get('nairu') - real.okun * gap + wedge + draw(real.unemploymentNoiseSd));
  put('unemploymentRate', unemployment);
  const growth = get('potentialGrowth') + gapChange;
  put('realGdpGrowth', growth);
  put('realGdp', get('realGdp') * exp(growth / MONTHS_PER_YEAR));
  const incomeGrowth = real.income.gdpBeta * growth + (1 - real.income.gdpBeta) * get('potentialGrowth') + (recession ? real.income.recessionTransfers : 0) + draw(real.income.noiseSd);
  put('realDisposableIncome', get('realDisposableIncome') * exp(incomeGrowth / MONTHS_PER_YEAR));

  // ---- 5. Prices ----
  const supply = prices.supply.persistence * get('supplyPressure') + draw(prices.supply.noiseSd);
  put('supplyPressure', supply);
  let trendSum = 0;
  const lookback = Math.min(prices.expectationsLookbackMonths, state.historyRows);
  for (let ago = 0; ago < lookback; ago++) trendSum += past(layout, state, at.trendInflation, ago);
  const credibility = get('credibility');
  const expectations = credibility * prices.target + (1 - credibility) * (trendSum / lookback);
  put('inflationExpectations', expectations);
  const trend = clamp(prices.persistence * get('trendInflation') + (1 - prices.persistence) * (expectations + supply) + prices.phillipsSlope * gap + draw(prices.noiseSd), prices.minTrend, prices.maxTrend);
  put('trendInflation', trend);
  const oilAt = layout.index.oilPrice;
  // Last month's move in oil shows in this month's prices.
  const oilChange = oilAt === undefined ? 0 : log(past(layout, state, oilAt, 0) / past(layout, state, oilAt, 1));
  const inflation = trend + prices.oilPassThrough * oilChange * MONTHS_PER_YEAR + draw(prices.measurementNoiseSd);
  put('cpiInflation', inflation);
  const priceIndex = get('consumerPriceIndex') * exp(inflation / MONTHS_PER_YEAR);
  put('consumerPriceIndex', priceIndex);
  const inflation12m = priceIndex / past(layout, state, at.consumerPriceIndex, MONTHS_PER_YEAR - 1) - 1;
  put('cpiInflation12m', inflation12m);
  put('nominalGdp', get('nominalGdp') * exp((growth + trend) / MONTHS_PER_YEAR));
  put('disposableIncome', get('disposableIncome') * exp((incomeGrowth + inflation) / MONTHS_PER_YEAR));
  state.highInflationMonths = inflation12m > prices.credibility.erodeAbove ? state.highInflationMonths + 1 : 0;
  if (state.highInflationMonths > prices.credibility.erodeAfterMonths) put('credibility', Math.max(prices.credibility.min, credibility - prices.credibility.erodePerMonth));
  else if (inflation12m < prices.credibility.recoverBelow) put('credibility', Math.min(1, credibility + prices.credibility.recoverPerMonth));

  // ---- 6. Equities and volatility ----
  const equityBefore = get('equityIndex');
  let equityReturn: number;
  if (recession) {
    const low = log(1 + recession.equity);
    const path = (x: number) => equityPath(x, low, recession.frontLoading, config.equity.troughAtShare, config.equity.reboundShare);
    equityReturn = path(through) - path((recession.month - 1) / recession.duration) + draw(config.equity.volatility.recession / SQRT_MONTHS_PER_YEAR);
  } else {
    const recovery = stage === 'recovery';
    equityReturn = (recovery ? config.equity.drift.recovery : config.equity.drift.expansion) / MONTHS_PER_YEAR + draw((recovery ? config.equity.volatility.recovery : config.equity.volatility.expansion) / SQRT_MONTHS_PER_YEAR);
  }
  equityReturn += jolt.equity;
  put('equityReturn', equityReturn);
  put('equityIndex', equityBefore * exp(equityReturn));
  put('equityTrend', get('equityTrend') * exp(config.equity.trendGrowth / MONTHS_PER_YEAR));

  const vol = config.volatility;
  const overlay = recession ? humpShare(through, vol.recessionRampShare, vol.recessionEndShare) : 0;
  const lossPoints = vol.perPointOfLoss * Math.max(0, -equityReturn - vol.lossThreshold);
  const volatilityResidual = vol.persistence * get('volatilityResidual') + lossPoints + jolt.volatility + draw(vol.noiseSd);
  put('volatilityResidual', volatilityResidual);
  const volatility = Math.max(vol.lowest, vol.mean + volatilityResidual + (recession ? (recession.volatilityPeak - vol.mean) * overlay : 0));
  put('volatilityIndex', volatility);

  const bbb = config.spreads.bbb;
  const spreadBefore = get('bbbSpread');
  const bbbResidual = bbb.residualPersistence * get('bbbResidual') + jolt.spread + draw(bbb.noiseSd);
  put('bbbResidual', bbbResidual);
  const spread = Math.max(bbb.lowest, bbb.base + bbb.perVolatilityPoint * (volatility - vol.mean) + (recession ? recession.spreadAdd * overlay : 0) + bbbResidual);
  put('bbbSpread', spread);

  // ---- 7. The Federal Reserve ----
  const balance = get('balanceSheet');
  const lowerBefore = get('fedFundsTargetLower');
  const easing = recession !== null || (stage === 'recovery' && lowerBefore <= fed.lowestLower);
  put('balanceSheet', easing ? balance + fed.balanceSheet.easeSpeed * (-1 - balance) : balance + fed.balanceSheet.tightenSpeed * (fed.balanceSheet.runoffLevel - balance));
  const rule = get('neutralRealRate') + expectations + fed.inflationWeight * ((trend + inflation12m) / 2 - prices.target) + fed.gapWeight * gap + get('fedStance');
  put('policyRuleRate', rule);
  const snap = (rate: number) => clamp(Math.round(rate / fed.step) * fed.step, fed.lowestLower, fed.highestLower);
  const ruleLower = rule - fed.rangeWidth / 2;
  let lower = lowerBefore;
  let emergency = false;
  if (fed.meetingMonths.includes(ctx.monthOfYear)) lower = snap(lowerBefore + fed.smoothing * (ruleLower - lowerBefore));
  if (state.crisisMonths > 0 && lower >= lowerBefore && ruleLower < lowerBefore && (equityReturn < fed.emergency.equityReturn || spread - spreadBefore > fed.emergency.spreadJump)) {
    lower = snap(lowerBefore - clamp((lowerBefore - ruleLower) / 2, fed.emergency.cut, fed.emergency.largestCut));
    emergency = lower < lowerBefore;
  }
  if (lower !== lowerBefore) tell(model, state, { month: ctx.month, kind: 'rateDecision', from: lowerBefore, to: lower, emergency });
  const upper = lower + fed.rangeWidth;
  const effective = lower + fed.effectiveOverLower;
  put('fedFundsTargetLower', lower);
  put('fedFundsTargetUpper', upper);
  put('fedFundsEffective', effective);
  put('interestOnReserves', upper - fed.reservesUnderUpper);
  put('discountRate', upper + fed.discountOverUpper);
  put('sofr', Math.max(0, effective + fed.sofrOverEffective.mean + draw(fed.sofrOverEffective.sd)));
  put('primeRate', upper + fed.primeOverUpper);

  // ---- 8. The yield curve ----
  const { curve } = config;
  const premiumMean = curve.termPremium.mean + curve.termPremium.inflationLoading * Math.max(0, trend - curve.termPremium.inflationThreshold) + fed.balanceSheet.termPremiumEffect * get('balanceSheet');
  const premiumBefore = get('termPremium');
  const premiumSd = curve.termPremium.sd * Math.sqrt(1 - curve.termPremium.persistence * curve.termPremium.persistence);
  const premium = premiumBefore + (1 - curve.termPremium.persistence) * (premiumMean - premiumBefore) + draw(premiumSd);
  put('termPremium', premium);
  const curvature = curve.curvature.mean + curve.curvature.persistence * (get('curvature') - curve.curvature.mean) + draw(curve.curvature.sd);
  put('curvature', curvature);
  const middle = lower + fed.rangeWidth / 2;
  const weights = curve.expectedPolicyWeights;
  const expected = weights.policy * middle + weights.target * rule + weights.longRun * (get('neutralRealRate') + expectations);
  put('expectedPolicy10y', expected);
  const [slope10, curve10] = [layout.slopeLoading[layout.tenor10y] as number, layout.curveLoading[layout.tenor10y] as number];
  const level = (expected + premium - slope10 * effective - curve10 * curvature) / (1 - slope10);
  layout.tenors.forEach((months, t) => {
    const rest = curve.longEndPremium.find((p) => p.months === months)?.premium ?? 0;
    const residual = rest + curve.residualPersistence * ((state.curveResidual[t] as number) - rest);
    state.curveResidual[t] = residual;
    const fitted = level + (effective - level) * (layout.slopeLoading[t] as number) + curvature * (layout.curveLoading[t] as number);
    v[layout.yieldAt[t] as number] = Math.max(curve.lowestYield, fitted + residual);
  });
  const tenYear = v[layout.yieldAt[layout.tenor10y] as number] as number;
  put('bbbYield', tenYear + spread);
  const mortgageConfig = config.spreads.mortgage;
  const mortgageResidual = mortgageConfig.residualPersistence * get('mortgageResidual') + draw(mortgageConfig.noiseSd);
  put('mortgageResidual', mortgageResidual);
  const mortgageSpread = clamp(mortgageConfig.mean + mortgageConfig.perVolatilityPoint * (volatility - vol.mean) + mortgageResidual, mortgageConfig.lowest, mortgageConfig.highest);
  const mortgageBefore = get('mortgage30y');
  const mortgage = tenYear + mortgageSpread;
  put('mortgageSpread', mortgageSpread);
  put('mortgage30y', mortgage);

  // ---- 9. House prices ----
  const { housing } = config;
  const incomeTrend = housing.realIncomeTrendShare * (trend + get('potentialGrowth'));
  // Prices head for income growth, faster or slower as houses are cheap or dear to buy. In a recession's
  // aftermath they follow the fall it set instead: gently at first, fastest in the middle, gently at the end.
  let houseGrowth: number;
  if (state.houseDrag.monthsLeft > 0) {
    const { total, months, monthsLeft } = state.houseDrag;
    const done = months - monthsLeft;
    houseGrowth = total * (easedShare((done + 1) / months) - easedShare(done / months)) + draw(housing.noiseSd);
    state.houseDrag.monthsLeft -= 1;
  } else {
    const houseTarget = incomeTrend / MONTHS_PER_YEAR + housing.affordabilitySensitivity * (1 - get('affordability'));
    houseGrowth = housing.momentum * (get('housePriceGrowth') / MONTHS_PER_YEAR) + (1 - housing.momentum) * houseTarget + draw(housing.noiseSd);
  }
  put('housePriceGrowth', houseGrowth * MONTHS_PER_YEAR);
  const housePrices = get('housePriceIndex') * exp(houseGrowth);
  put('housePriceIndex', housePrices);
  put('housePriceGrowth12m', housePrices / past(layout, state, at.housePriceIndex, MONTHS_PER_YEAR - 1) - 1);
  // The cost of buying against income: prices over incomes, and the payment on today's mortgage rate over last month's.
  put('affordability', (get('affordability') * exp(houseGrowth - incomeTrend / MONTHS_PER_YEAR) * paymentFactor(mortgage, housing.mortgageTermMonths)) / paymentFactor(mortgageBefore, housing.mortgageTermMonths));

  // ---- 10. Commercial property ----
  const cre = config.commercialRealEstate;
  const anchorBefore = get('creRateAnchor');
  const anchor = anchorBefore + cre.rateAnchorSpeed * (tenYear + cre.spreadWeight * spread - anchorBefore);
  put('creRateAnchor', anchor);
  const creDragging = state.creDrag.monthsLeft > 0;
  if (creDragging) state.creDrag.monthsLeft -= 1;
  let allProperty = 0;
  cre.types.forEach((type, i) => {
    const vacancyAt = layout.creVacancyAt[i] as number;
    const vacancyBefore = v[vacancyAt] as number;
    const vacancy = clamp(vacancyBefore + cre.vacancySpeed * (type.vacancyNorm - type.vacancyPerGap * gap - vacancyBefore), MIN_VACANCY, MAX_VACANCY);
    v[vacancyAt] = vacancy;
    const fairAt = layout.creFairAt[i] as number;
    const fair = (v[fairAt] as number) * exp((trend + type.headwind) / MONTHS_PER_YEAR);
    v[fairAt] = fair;
    const change =
      (trend + type.headwind + cre.gapSensitivity * gap) / MONTHS_PER_YEAR +
      (creDragging ? 0 : cre.fairValueSpeed * log(fair / (v[layout.crePriceAt[i] as number] as number))) -
      cre.rateSensitivity * (anchor - anchorBefore) -
      cre.vacancySensitivity * (vacancy - vacancyBefore) +
      (creDragging ? (state.creDrag.perMonth[i] as number) : 0) +
      (type.id === 'office' ? jolt.office : 0) +
      draw(cre.noiseSd);
    const priceAt = layout.crePriceAt[i] as number;
    v[priceAt] = (v[priceAt] as number) * exp(change);
    allProperty += type.weight * change;
  });
  put('crePriceIndex', get('crePriceIndex') * exp(allProperty));

  // ---- 11. The credit cycle ----
  const credit = config.creditCycle;
  put('creditGap', clamp(credit.creditGap.persistence * get('creditGap') + (recession ? credit.creditGap.recessionDrift : credit.creditGap.expansionDrift) + draw(credit.creditGap.noiseSd), -credit.creditGap.limit, credit.creditGap.limit));
  const tighteningTarget = credit.tightening.base + credit.tightening.perRecessionProbability * (recession ? 0 : probabilityWithinYear(hazard)) + (recession ? credit.tightening.inRecession : 0) + credit.tightening.perIndustryLossRate * Math.max(0, ctx.industryLossRate ?? 0);
  let tighteningSum = 0;
  for (const name of ['tighteningBusiness', 'tighteningCommercialRealEstate', 'tighteningConsumer'] as const) {
    const value = clamp(credit.tightening.persistence * get(name) + (1 - credit.tightening.persistence) * tighteningTarget + draw(credit.tightening.noiseSd), credit.tightening.lowest, credit.tightening.highest);
    put(name, value);
    tighteningSum += value;
  }
  put('applicantShift', clamp(credit.applicantShift.perUnemploymentGap * (unemployment - get('nairu')), 0, credit.applicantShift.highest));
  put('bankStress', get('bankStress') * config.bankStress.persistence);

  // ---- 12. Series that follow the rest ----
  const inputs = {
    constant: 1,
    outputGap: gap,
    gapChange,
    unemploymentGap: unemployment - get('nairu'),
    inflationGap: inflation12m - prices.target,
    mortgageRateGap: mortgage - housing.normalMortgageRate,
    policyRate: effective,
    policyRateGap: effective - (get('neutralRealRate') + expectations),
    spreadGap: spread - bbb.base,
    housePriceGrowth: houseGrowth * MONTHS_PER_YEAR,
    equityReturn12m: get('equityIndex') / past(layout, state, at.equityIndex, MONTHS_PER_YEAR - 1) - 1,
    recession: recession ? 1 : 0,
    supply,
    tightening: tighteningSum / 3,
    nominalIncomeGrowth: trend + get('potentialGrowth') + real.income.gdpBeta * gapChange,
    farmPriceGrowth: 0,
    balanceSheet: get('balanceSheet'),
  };
  const oilDrift = state.oilDrift.monthsLeft > 0 ? state.oilDrift.perMonth : 0;
  if (state.oilDrift.monthsLeft > 0) state.oilDrift.monthsLeft -= 1;
  config.auxiliary.forEach((series, i) => {
    const seriesAt = layout.auxiliaryAt[i] as number;
    const before = v[seriesAt] as number;
    let pull = 0;
    for (const driver of series.drivers) pull += driver.weight * inputs[driver.input];
    if (series.kind === 'level') {
      let change = (series.trend + pull) / MONTHS_PER_YEAR + draw(series.noiseSd);
      if (series.reversion) change += series.reversion.speed * log((series.reversion.anchor * exp((series.reversion.anchorGrowth * ctx.month) / MONTHS_PER_YEAR)) / before);
      if (series.id === 'oilPrice') change += state.oilImpulse + oilDrift;
      if (series.id === 'farmPriceIndex') {
        change += state.farmImpulse;
        inputs.farmPriceGrowth = change * MONTHS_PER_YEAR;
      }
      v[seriesAt] = before * exp(change);
    } else {
      const moved = series.additive ? before + series.speed * (series.base + pull - before) + draw(series.noiseSd) : (before + series.speed * (series.base * exp(pull) - before)) * exp(draw(series.noiseSd));
      v[seriesAt] = clamp(moved, series.lowest ?? -Infinity, series.highest ?? Infinity);
    }
  });
  state.oilImpulse = 0;
  state.farmImpulse = 0;

  // ---- 13. Announcements, and what fades ----
  state.pendingAnnouncements = state.pendingAnnouncements.filter((pending) => {
    pending.announceIn -= 1;
    if (pending.announceIn > 0) return true;
    state.announced.push({ kind: pending.kind, at: pending.at, announcedIn: ctx.month });
    tell(model, state, { month: ctx.month, kind: 'turningPoint', point: pending.kind, at: pending.at });
    return false;
  });
  if (state.crisisMonths > 0) state.crisisMonths -= 1;
  state.hazardBoosts = state.hazardBoosts.filter((boost) => {
    boost.monthsLeft -= 1;
    return boost.monthsLeft > 0;
  });
  recordMonth(model, state);
}

/** The shock definitions by id, for readers that explain what happened. */
export function shockById(config: MacroModelConfig, id: string): ShockDefinition | undefined {
  return config.shocks.find((shock) => shock.id === id);
}
