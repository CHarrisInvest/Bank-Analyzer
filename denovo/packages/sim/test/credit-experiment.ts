/** One isolated vintage per product. Feed the actual pre-migration principal
 * and tier/age mix to both models every month. Keep each delinquency pipeline
 * separate. No legacy borrowers, position in the peer group or IPO burn. */
import { cohortsConfig, creditConfig, industryConfig, loanProducts, macroModelConfig, tiersConfig } from '@denovo/config';
import { addLifetimeLosses, buildCreditModel, buildIndustryModel, createAllowanceForecast, createAllowanceWork,
  createBookConditions, createDrivers, createIndustryCredit, createIndustryState, createReplayBook,
  createVintageRules, CREDIT_SERIES as S, industryCreditParts, LATE, LATE_SLOTS, marketRatesFromMacro,
  nationalConditions, nationalDrivers, parseSeed, replayMonth, vintageAges, type CreditSeriesSource } from '../src/index';
import { bookProvision } from '../src/industry/month';
import { derivedRng } from '../src/core/rng';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';

const quarters = cohortsConfig.playerVintageQuarters;
const widths = cohortsConfig.aiSeasoningBucketMonths;
const parts = industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig });
const model = buildIndustryModel(industryConfig, tiersConfig, widths, industryFixture({ banks: FIXTURE_BANKS.slice(0, 1) }), parts, true);
const player = buildCreditModel(creditConfig, loanProducts, tiersConfig, vintageAges(quarters),
  macroModelConfig.commercialRealEstate.types.map(t => t.id));
const products = model.books.map(book => loanProducts.findIndex(p => p.id === industryConfig.books[book.id]?.product));
const rules = createVintageRules({ products: player.products, tiers: player.tiers });
loanProducts.forEach(({ term }, p) => {
  if (term.balloon) {
    rules.balloonQuarter[p] = term.months / 3;
    rules.refinancedShare[p] = term.refinancedShare ?? 0;
  }
});
const interestOnlyQuarters = Int32Array.from(loanProducts, p => (p.term.ioMonths ?? 0) / 3);
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });

type Path = 'flat' | 'mild' | 'severe' | 'prolonged';
/** A common ramp over twelve months, hold, then recovery. Synthetic
 * sensitivities, separate from the calibrated scenario and the games. */
export function matchedCredit(seed: string, path: Path, level: number, principal: number, months = 72) {
  const run = createReplayBook(player, { loans: loanProducts, tiers: tiersConfig, quarters, rules,
    interestOnlyQuarters, coupon: creditConfig.referenceCoupon, standardsLevel: level });
  const ai = createIndustryCredit(model);
  const state = createIndustryState(model, rates);
  const { grid } = run;
  const size = model.books.length;
  const paid = new Float64Array(size);
  const lost = new Float64Array(size);
  const lending = new Float64Array(player.products);
  const work = createAllowanceWork(player);
  const forecast = createAllowanceForecast(player);
  const funded = new Float64Array(player.products);
  const unfunded = new Float64Array(player.products);
  const onset = 6 + Math.floor(derivedRng(parseSeed(seed), 'credit', 0, 0).uniform() * 12);
  const peak = path === 'flat' ? 0 : path === 'mild' ? 0.015 : 0.055;
  const end = path === 'prolonged' ? months : onset + 18;
  const severity = (m: number) => Math.max(0, Math.min(1, (m - onset) / 12, 1 - (m - end) / 24));
  const rows = [];
  const prior = new Float64Array(size);
  const reserve = new Float64Array(size);
  const reference = new Float64Array(size);
  for (let m = 0; m < months; m++) {
    const source: CreditSeriesSource = { value(series, ago) {
      const shock = severity(m - ago);
      if (series === S.naturalUnemployment) return 0.045;
      if (series === S.unemployment) return 0.045 + peak * shock;
      if (series === S.prime) return 0.07;
      return 100 * (1 - (series >= S.property ? 0.39 : 0.30) * shock * peak / 0.055);
    } };
    const conditions = nationalConditions(player, nationalDrivers(player, source, createDrivers(player)), null, createBookConditions(player));
    const industry = nationalConditions(model.credit, nationalDrivers(model.credit, source, createDrivers(model.credit)), null, createBookConditions(model.credit));
    lending.fill(m === 0 ? principal : 0);
    // Compress the same surviving vintages onto the industry's seasoning grid.
    // Month zero reads the reference only. An origination cannot be late.
    const before = state.late.slice();
    replayMonth(player, run, conditions, m % 3, 0, lending, () => {
      state.loans.balance.fill(0);
      products.forEach((p, b) => {
        const held = run.owed[p] as number;
        state.sheet[(model.books[b] as typeof model.books[number]).line] = held;
        state.risk[b] = run.terms.risk?.[p * grid.tiers] ?? 0;
        for (let t = 0; t < grid.tiers; t++) {
          let sum = 0;
          for (let k = 0; k < grid.buckets; k++) {
            const balance = grid.balance[(p * grid.tiers + t) * grid.buckets + k] as number;
            if (!balance) continue;
            let age = k * 3 + m % 3;
            let slot = 0;
            while (slot < widths.length && age >= (widths[slot] as number)) age -= (widths[slot++] as number);
            const at = b * model.buckets + slot;
            state.loans.balance[at] = (state.loans.balance[at] as number) + balance;
            sum += balance;
          }
          state.tierMix[b * grid.tiers + t] = held ? sum / held : 0;
        }
      });
      paid.fill(0);
      ai.step(state, { conditions: industry, source, historyMonths: m }, paid, lost);
      if (!m) {
        state.record.fill(1);
        state.peerRecord.fill(1);
        state.late.fill(0);
        lost.fill(0);
        paid.fill(0);
      }
    });
    // Hold today's drivers through the forecast window, then use normal reversion.
    funded.fill(0);
    unfunded.fill(0);
    forecast.stress = conditions.stress;
    const q = creditConfig.allowance.forecastQuarters;
    conditions.cycle.forEach((value, p) => forecast.cycle.fill(value, p * q, (p + 1) * q));
    addLifetimeLosses(player, grid, 0, run.rates, { balloonQuarter: rules.balloonQuarter,
      interestOnlyQuarters, smm: run.params.smm }, forecast, conditions.amplify, 1, work, funded, unfunded);
    rows.push(...products.map((p, b) => {
      const exposure = (run.owed[p] as number);
      const start = b * LATE_SLOTS;
      const old = before.slice(start, start + LATE_SLOTS);
      const factor = Math.min(1, exposure / (old.reduce((a, v) => a + v, 0) || 1));
      const late = state.late.slice(start, start + LATE_SLOTS);
      const own = run.late.slice(p * LATE_SLOTS, (p + 1) * LATE_SLOTS);
      const entry = (late[LATE.troubled] as number) + (late[LATE.missed] as number) - (old[LATE.missed] as number) * factor * (1 - (model.credit.lateCure[b] as number));
      const cured = factor * ((old[LATE.missed] as number) * (model.credit.lateCure[b] as number) + (old[LATE.days60] as number) * (model.credit.cure60[b] as number) + (old[LATE.days90] as number) * (model.credit.cure90[b] as number));
      const after = Math.max(0, exposure - (lost[b] as number) - (paid[b] as number));
      const acl = (funded[p] as number);
      const liability = (unfunded[p] as number);
      // Start with identical funded coverage, then apply the incumbent response.
      if (!m) reference[b] = exposure ? acl / exposure : 0;
      const settings = industryConfig.behavior.credit;
      const outlook = (ai.outlook[b] as number);
      const next = m ? (reserve[b] as number) - (lost[b] as number) + bookProvision((reserve[b] as number), (lost[b] as number), after, (reference[b] as number), outlook, settings) : acl;
      const row = { seed, path, level, principal, onset, month: m + 1, id: (model.books[b] as typeof model.books[number]).id, product: (loanProducts[p] as typeof loanProducts[number]).id,
        exposure, own, entry: (run.behind.entered[p] as number), cured: (run.behind.cured[p] as number), gross: (run.behind.chargedOff[p] as number),
        recovered: (run.recovered[p] as number), collectible: (run.behind.recoverable[p] as number), nco: (run.lost[p] as number),
        acl, liability, provision: (run.lost[p] as number) + acl + liability - (prior[b] as number),
        ai: { late, entry, cured, nco: (lost[b] as number), outlook, base: (state.referenceLoss[b] as number), acl: next,
          provision: (lost[b] as number) + next - (reserve[b] as number) } };
      prior[b] = acl + liability;
      reserve[b] = next;
      return row;
    }));
  }
  return rows;
}
