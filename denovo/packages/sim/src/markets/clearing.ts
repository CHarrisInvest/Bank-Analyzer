/**
 * Clearing of deposits (05_markets_and_geography.md §3.1, §5; 08_deposits_funding_liquidity.md
 * §3.4): each month every county's deposits grow with the county, a share of every holder's
 * balances goes looking for a home, and the money in motion is split among the county's holders
 * by what each already holds, what it pays against the market, and how hard it is growing.
 * Every holder is cleared at once, on the rates of the month before. Nothing here is random.
 *
 * Terms of the attraction model that have no system yet (marketing, satisfaction, features,
 * capability) are left out, which is the same as holding them equal for every holder; a holder's
 * existing balances stand for its convenience, brand and incumbency together.
 *
 * Price is measured as a change, not a level. Banks have long paid different rates and held
 * their customers (a large bank pays less than a small one and keeps its share), so what moves
 * money is how far a bank's rate has moved against the nation's since the start, compared with
 * the other holders of the county. A county where nobody has moved keeps its shares.
 */
import type { MarketDynamicsConfig } from '@denovo/config';
import { exp } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import type { IndustryModel } from '../industry/model';
import type { IndustryState } from '../industry/state';
import { BANK, CHANNEL, CREDIT_UNION, type MarketModel } from './model';
import type { MarketState } from './state';

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Per segment, per deposit line of the industry's sheet: the share of the segment's balances held in lines of that line's type. */
export function segmentLineWeights(dynamics: MarketDynamicsConfig, segments: readonly string[], industry: IndustryModel): Float64Array {
  const D = industry.sheet.deposits.length;
  const weights = new Float64Array(segments.length * D);
  segments.forEach((id, s) => {
    const entry = dynamics.deposits.segments[id];
    if (!entry) throw new RangeError(`markets/dynamics.json has no entry for the deposit segment ${id}`);
    const types = new Set(industry.sheet.deposits.map((line) => line.type as string));
    const unknown = Object.keys(entry.lines).filter((type) => !types.has(type));
    if (unknown.length > 0) throw new RangeError(`markets/dynamics.json: segment ${id} names the line type ${unknown.join(', ')}, which no deposit line of industry/books.json has`);
    industry.sheet.deposits.forEach((line, d) => (weights[s * D + d] = entry.lines[line.type] ?? 0));
  });
  const extra = Object.keys(dynamics.deposits.segments).filter((id) => !segments.includes(id));
  if (extra.length > 0) throw new RangeError(`markets/dynamics.json has entries for deposit segments the market data does not have: ${extra.join(', ')}`);
  return weights;
}

/**
 * What each bank offers each segment: the rates it offers on the lines the segment's customers
 * hold, weighted by the segment's use of each kind of line. Lines of one kind (small and large
 * time deposits) count by their balances. Bank × segment.
 */
export function segmentRates(weights: Float64Array, segments: number, industry: IndustryModel, banks: IndustryState, out: Float64Array): Float64Array {
  const { count: n, sheet } = industry;
  const D = sheet.deposits.length;
  const L = sheet.count;
  const types = [...new Set(sheet.deposits.map((line) => line.type))];
  const linesOf = types.map((type) => sheet.deposits.flatMap((line, d) => (line.type === type ? [d] : [])));
  const typeRate = new Float64Array(types.length);
  for (let b = 0; b < n; b++) {
    const premium = banks.depositPremium[b] as number;
    types.forEach((type, k) => {
      if (type === 'nib') {
        typeRate[k] = 0;
        return;
      }
      let held = 0;
      let weighted = 0;
      let plain = 0;
      for (const d of linesOf[k] as number[]) {
        const offered = Math.max(0, (banks.depositOffered[b * D + d] as number) + premium);
        const balance = Math.max(0, banks.sheet[b * L + (sheet.deposits[d]?.line ?? 0)] as number);
        held += balance;
        weighted += balance * offered;
        plain += offered;
      }
      typeRate[k] = held > 0 ? weighted / held : plain / (linesOf[k] as number[]).length;
    });
    for (let s = 0; s < segments; s++) {
      let rate = 0;
      types.forEach((_, k) => {
        const d = (linesOf[k] as number[])[0] as number;
        rate += (weights[s * D + d] as number) * (typeRate[k] as number);
      });
      out[b * segments + s] = rate;
    }
  }
  return out;
}

/** What banks pay each segment across the nation, weighted by each bank's deposits. */
export function nationalSegmentRates(rates: ArrayLike<number>, segments: number, industry: IndustryModel, banks: IndustryState, out: Float64Array): Float64Array {
  const { count: n, sheet } = industry;
  const L = sheet.count;
  out.fill(0);
  let total = 0;
  for (let b = 0; b < n; b++) {
    let held = 0;
    for (const entry of sheet.deposits) held += Math.max(0, banks.sheet[b * L + entry.line] as number);
    total += held;
    for (let s = 0; s < segments; s++) out[s] = (out[s] as number) + held * (rates[b * segments + s] as number);
  }
  if (total > 0) for (let s = 0; s < segments; s++) out[s] = (out[s] as number) / total;
  return out;
}

export interface DepositClearing {
  /**
   * Clears a month of deposits: moves every holder's balances in `state`, and returns for every
   * bank and deposit line the month's balance over the last (valid until the next call).
   * `countyGrowth` is each county's deposit growth this month at a yearly rate; null where the
   * game has no regional economy.
   */
  clear(state: MarketState, banks: IndustryState, countyGrowth: ArrayLike<number> | null): Float64Array;
}

export function createDepositClearing(dynamics: MarketDynamicsConfig, model: MarketModel, industry: IndustryModel): DepositClearing {
  const { counties: C, holders: H, segments } = model;
  const S = segments.length;
  const n = industry.count;
  const D = industry.sheet.deposits.length;
  const L = industry.sheet.count;
  const K = model.channels.length;
  const pools = model.poolStart.length;
  const d = dynamics.deposits;
  const weights = model.segmentLines;
  const settings = segments.map((id) => d.segments[id] as MarketDynamicsConfig['deposits']['segments'][string]);
  const churn = settings.map((entry) => entry.churnPerYear / MONTHS_PER_YEAR);
  const paceBounds = industry.config.behavior.growth;
  // Credit unions keep the pace of their last year, inside the bounds a bank's pace is held to.
  const unionPace = Float64Array.from(model.creditUnions, (union) => clamp(union.sharesGrowth1y ?? d.fallbackGrowth, paceBounds.lowest, paceBounds.highest));
  const isDomestic = industry.sheet.deposits.map((line) => line.type !== 'foreign');

  // ---- Working values, reused every month ----
  const target = new Float64Array(n * S);
  const national = new Float64Array(S);
  /** Bank × segment: how far the bank's rate has moved against the nation's since the start. */
  const moved = new Float64Array(n * S);
  const before = new Float64Array(n * S);
  const after = new Float64Array(n * S);
  const channelRate = new Float64Array(K * S);
  const channelPace = new Float64Array(K);
  const channelBefore = new Float64Array(K * S);
  const channelAfter = new Float64Array(K * S);
  const lineFactor = new Float64Array(n * D);
  const provisional = new Float64Array(D);
  const poolPull = new Float64Array(pools);
  let room = 64;
  let rate = new Float64Array(room);
  let pull = new Float64Array(room);
  let leaving = new Float64Array(room);

  /** Each bank's deposits in the markets by segment: its branches', and its share of each channel it reaches counties through. */
  function bankSegments(state: MarketState, channelTotals: Float64Array, out: Float64Array): void {
    out.fill(0);
    channelTotals.fill(0);
    for (let h = 0; h < H; h++) {
      const kind = model.holderKind[h] as number;
      if (kind === CREDIT_UNION) continue;
      const owner = model.holderOwner[h] as number;
      const into = kind === BANK ? out : channelTotals;
      for (let s = 0; s < S; s++) into[owner * S + s] = (into[owner * S + s] as number) + (state.deposits[h * S + s] as number);
    }
    for (let k = 0; k < pools; k++) {
      const bank = model.poolBank[k] as number;
      const channel = model.poolChannel[k] as number;
      for (let s = 0; s < S; s++) out[bank * S + s] = (out[bank * S + s] as number) + (state.poolShare[k] as number) * (channelTotals[channel * S + s] as number);
    }
  }

  function clear(state: MarketState, banks: IndustryState, countyGrowth: ArrayLike<number> | null): Float64Array {
    // Customers answer to a rate with a lag: what they act on moves part of the way each month to what a bank now offers.
    segmentRates(weights, S, industry, banks, target);
    for (let i = 0; i < n * S; i++) state.perceivedRate[i] = (state.perceivedRate[i] as number) + ((target[i] as number) - (state.perceivedRate[i] as number)) * d.partialAdjustment;
    const perceived = state.perceivedRate;
    nationalSegmentRates(perceived, S, industry, banks, national);
    for (let b = 0; b < n; b++) for (let s = 0; s < S; s++) moved[b * S + s] = (perceived[b * S + s] as number) - (national[s] as number) - (state.rateStanding[b * S + s] as number);
    bankSegments(state, channelBefore, before);

    // A channel has moved as the banks behind it have, and grows as they mean to, by their shares of it.
    channelRate.fill(0);
    channelPace.fill(0);
    for (let k = 0; k < pools; k++) {
      const bank = model.poolBank[k] as number;
      const channel = model.poolChannel[k] as number;
      const share = state.poolShare[k] as number;
      channelPace[channel] = (channelPace[channel] as number) + share * (banks.depositGrowth[bank] as number);
      for (let s = 0; s < S; s++) channelRate[channel * S + s] = (channelRate[channel * S + s] as number) + share * (moved[bank * S + s] as number);
    }

    // ---- County by county, segment by segment ----
    for (let c = 0; c < C; c++) {
      const from = model.countyStart[c] as number;
      const to = model.countyStart[c + 1] as number;
      const count = to - from;
      if (count > room) {
        room = count * 2;
        rate = new Float64Array(room);
        pull = new Float64Array(room);
        leaving = new Float64Array(room);
      }
      const growth = (countyGrowth ? (countyGrowth[c] as number) : d.fallbackGrowth) / MONTHS_PER_YEAR;
      for (let s = 0; s < S; s++) {
        // How far each holder's rate has moved, against the county's holders together, weighted by what they hold. Credit unions keep their standing.
        let weighted = 0;
        let squares = 0;
        let total = 0;
        for (let i = 0; i < count; i++) {
          const h = from + i;
          const balance = state.deposits[h * S + s] as number;
          const kind = model.holderKind[h] as number;
          const move = kind === BANK ? (moved[(model.holderOwner[h] as number) * S + s] as number) : kind === CHANNEL ? (channelRate[(model.holderOwner[h] as number) * S + s] as number) : 0;
          rate[i] = move;
          total += balance;
          weighted += balance * move;
          squares += balance * move * move;
        }
        if (!(total > 0)) continue;
        const mean = weighted / total;
        const dispersion = Math.max(d.minDispersion, Math.sqrt(Math.max(0, squares / total - mean * mean)));
        const setting = settings[s] as (typeof settings)[number];
        const monthly = churn[s] as number;
        const yearly = setting.churnPerYear + Math.max(0, growth * MONTHS_PER_YEAR);
        let moving = 0;
        let pulls = 0;
        let staying = 0;
        for (let i = 0; i < count; i++) {
          const h = from + i;
          const balance = state.deposits[h * S + s] as number;
          const kind = model.holderKind[h] as number;
          const owner = model.holderOwner[h] as number;
          const z = clamp(((rate[i] as number) - mean) / dispersion, -d.maxGapDispersions, d.maxGapDispersions);
          // Paying below the market loses balances faster; paying above it does not hold them better than usual.
          const lost = balance * Math.min(d.maxAttritionPerMonth, monthly * exp(setting.attritionSensitivity * Math.max(0, -z)));
          // A holder growing faster than its county draws more than its share of the money in motion, by as much as its pace takes.
          const pace = kind === BANK ? (banks.depositGrowth[owner] as number) : kind === CREDIT_UNION ? (unionPace[owner] as number) : (channelPace[owner] as number);
          const appetite = clamp(1 + (pace - growth * MONTHS_PER_YEAR) / (yearly > 0 ? yearly : 1), d.appetite.lowest, d.appetite.highest);
          leaving[i] = lost;
          pull[i] = balance * appetite * exp(setting.priceSensitivity * z);
          moving += lost;
          pulls += pull[i] as number;
          staying += balance - lost;
        }
        // The money in motion: what left its holder, and the county's growth. A county shrinking faster than balances churn takes the rest from everyone alike.
        const grown = total * (1 + growth);
        const inMotion = Math.max(0, moving + total * growth);
        const shrink = inMotion > 0 || !(staying > 0) ? 1 : grown / staying;
        let sum = 0;
        for (let i = 0; i < count; i++) {
          const h = from + i;
          const balance = ((state.deposits[h * S + s] as number) - (leaving[i] as number)) * shrink + (pulls > 0 ? (inMotion * (pull[i] as number)) / pulls : 0);
          state.deposits[h * S + s] = balance;
          sum += balance;
        }
        state.segments[c * S + s] = sum;
      }
    }

    // ---- Within each channel, the banks behind it compete for one another's share the same way ----
    bankSegments(state, channelAfter, after);
    for (let channel = 0; channel < K; channel++) {
      let total = 0;
      let monthly = 0;
      let sensitivity = 0;
      for (let s = 0; s < S; s++) {
        const amount = channelAfter[channel * S + s] as number;
        total += amount;
        monthly += amount * (churn[s] as number);
        sensitivity += amount * (settings[s]?.priceSensitivity ?? 0);
      }
      if (!(total > 0)) continue;
      monthly /= total;
      sensitivity /= total;
      // What each bank of the channel offers the channel's customers, by the channel's mix of segments.
      let mean = 0;
      let squares = 0;
      const offered = (bank: number): number => {
        let own = 0;
        for (let s = 0; s < S; s++) own += ((channelAfter[channel * S + s] as number) / total) * (moved[bank * S + s] as number);
        return own;
      };
      for (let k = 0; k < pools; k++) {
        if (model.poolChannel[k] !== channel) continue;
        const own = offered(model.poolBank[k] as number);
        mean += (state.poolShare[k] as number) * own;
        squares += (state.poolShare[k] as number) * own * own;
      }
      const dispersion = Math.max(d.minDispersion, Math.sqrt(Math.max(0, squares - mean * mean)));
      const pace = channelPace[channel] as number;
      const yearly = monthly * MONTHS_PER_YEAR + Math.max(0, pace);
      let pulls = 0;
      for (let k = 0; k < pools; k++) {
        if (model.poolChannel[k] !== channel) continue;
        const bank = model.poolBank[k] as number;
        const z = clamp((offered(bank) - mean) / dispersion, -d.maxGapDispersions, d.maxGapDispersions);
        const appetite = clamp(1 + ((banks.depositGrowth[bank] as number) - pace) / (yearly > 0 ? yearly : 1), d.appetite.lowest, d.appetite.highest);
        poolPull[k] = (state.poolShare[k] as number) * appetite * exp(sensitivity * z);
        pulls += poolPull[k] as number;
      }
      if (!(pulls > 0)) continue;
      let shares = 0;
      for (let k = 0; k < pools; k++) {
        if (model.poolChannel[k] !== channel) continue;
        const share = (state.poolShare[k] as number) * (1 - monthly) + (monthly * (poolPull[k] as number)) / pulls;
        state.poolShare[k] = share;
        shares += share;
      }
      for (let k = 0; k < pools; k++) if (model.poolChannel[k] === channel) state.poolShare[k] = (state.poolShare[k] as number) / shares;
    }
    bankSegments(state, channelAfter, after);

    // ---- What that does to each bank's deposit lines ----
    for (let b = 0; b < n; b++) {
      let was = 0;
      let now = 0;
      for (let s = 0; s < S; s++) {
        was += before[b * S + s] as number;
        now += after[b * S + s] as number;
      }
      const own = 1 + (banks.depositGrowth[b] as number) / MONTHS_PER_YEAR;
      let onSheet = 0;
      for (let line = 0; line < D; line++) if (isDomestic[line]) onSheet += banks.sheet[b * L + (industry.sheet.deposits[line]?.line ?? 0)] as number;
      // A bank with no deposits in the markets, or none on its balance sheet, grows at its own pace.
      if (!(was > 0) || !(onSheet > 0)) {
        for (let line = 0; line < D; line++) lineFactor[b * D + line] = own;
        continue;
      }
      // A line moves with the segments whose customers hold it, and the lines together with the bank's deposits in the markets.
      let lines = 0;
      for (let line = 0; line < D; line++) {
        provisional[line] = 0;
        if (!isDomestic[line]) continue;
        let held = 0;
        let holds = 0;
        for (let s = 0; s < S; s++) {
          held += (weights[s * D + line] as number) * (before[b * S + s] as number);
          holds += (weights[s * D + line] as number) * (after[b * S + s] as number);
        }
        provisional[line] = (banks.sheet[b * L + (industry.sheet.deposits[line]?.line ?? 0)] as number) * (held > 0 ? holds / held : now / was);
        lines += provisional[line] as number;
      }
      const scale = lines > 0 ? ((model.depositScale[b] as number) * now) / lines : 1;
      for (let line = 0; line < D; line++) {
        const balance = banks.sheet[b * L + (industry.sheet.deposits[line]?.line ?? 0)] as number;
        lineFactor[b * D + line] = !isDomestic[line] ? own : balance > 0 ? ((provisional[line] as number) * scale) / balance : 1;
      }
    }
    return lineFactor;
  }

  return { clear };
}

export interface LoanClearing {
  /**
   * Clears a month of lending in every county loan market: moves every lender's loans in
   * `state`, and returns what each bank lends in each of its books (bank × book; below zero for a
   * book that is no county market, which the bank decides itself). `repaid` and `chargedOff` are
   * what left each bank's books this month; the banks' balance sheets must still show the books
   * as they were before that. `countyGrowth` is each county's growth of lending this month at a
   * yearly rate, or null; `shift` is added to it everywhere. Valid until the next call.
   */
  clear(state: MarketState, banks: IndustryState, repaid: ArrayLike<number>, chargedOff: ArrayLike<number>, countyGrowth: ArrayLike<number> | null, shift: number): Float64Array;
}

/**
 * Clearing of loans (05_markets_and_geography.md §3.2, §5). What borrowers of a county want in a
 * month is what its lenders were repaid, since most of what is repaid is borrowed again, plus
 * the county's growth. That is split among the banks with offices there, banks lending from
 * elsewhere, credit unions and other lenders. A lender's standing is what it needs to lend to
 * keep its place: what it was repaid, and its share of the county's growth. So a county where
 * nobody's pricing or appetite stands out keeps its shares, whether a lender's loans are repaid
 * in one year or in ten. Appetite and how far each has moved its pricing against the county
 * shift the split from there. Loans are an asset the lender chooses to make, so a bank that
 * prices up lends less; nothing here is random.
 */
export function createLoanClearing(dynamics: MarketDynamicsConfig, model: MarketModel, industry: IndustryModel): LoanClearing {
  const { counties: C } = model;
  const M = model.loanMarkets.length;
  const n = industry.count;
  const B = industry.books.length;
  const L = industry.sheet.count;
  const d = dynamics.loans;
  const originations = new Float64Array(n * B);
  const left = new Float64Array(n);
  const pull = new Float64Array(n);
  const awayPull = new Float64Array(n);
  const awayNew = new Float64Array(n);

  function clear(state: MarketState, banks: IndustryState, repaid: ArrayLike<number>, chargedOff: ArrayLike<number>, countyGrowth: ArrayLike<number> | null, shift: number): Float64Array {
    originations.fill(-1);
    for (let m = 0; m < M; m++) {
      const market = model.loanMarkets[m] as MarketModel['loanMarkets'][number];
      const book = market.book;
      const line = industry.books[book]?.line ?? 0;
      const others = market.turnover / MONTHS_PER_YEAR;
      // The share of each bank's book that left this month, and how hard each pulls on new lending wherever it lends.
      let away = 0;
      let awayGrowth = 0;
      for (let c = 0; c < C; c++) {
        const remote = state.loanRemote[c * M + m] as number;
        away += remote;
        awayGrowth += remote * (countyGrowth ? (countyGrowth[c] as number) : d.fallbackGrowth);
      }
      // Lending away from offices follows the growth of the counties it is in, taken together.
      awayGrowth = (away > 0 ? awayGrowth / away : d.fallbackGrowth) + shift;
      const awayYearly = market.turnover + Math.max(0, awayGrowth);
      const awayBase = Math.max(0, awayGrowth) / MONTHS_PER_YEAR;
      let leftAway = 0;
      let pullAway = 0;
      for (let b = 0; b < n; b++) {
        const held = banks.sheet[b * L + line] as number;
        originations[b * B + book] = 0;
        left[b] = held > 0 ? Math.min(1, ((repaid[b * B + book] as number) + (chargedOff[b * B + book] as number)) / held) : 0;
        const posture = clamp(banks.loanPosture[b] as number, -d.maxGapDispersions, d.maxGapDispersions);
        // Appetite is set against each county's growth below; what does not depend on the county is kept here.
        pull[b] = exp(-d.priceSensitivity * posture);
        const share = state.remoteShare[b * M + m] as number;
        leftAway += share * (left[b] as number);
        awayPull[b] = share * ((left[b] as number) + awayBase) * (pull[b] as number) * clamp(1 + ((banks.loanGrowth[b] as number) - awayGrowth) / (awayYearly > 0 ? awayYearly : 1), d.appetite.lowest, d.appetite.highest);
        pullAway += awayPull[b] as number;
      }

      // County by county: demand, and its split.
      let lentAway = 0;
      for (let c = 0; c < C; c++) {
        const growth = (countyGrowth ? (countyGrowth[c] as number) : d.fallbackGrowth) + shift;
        const from = model.countyStart[c] as number;
        const to = model.countyStart[c + 1] as number;
        const remote = state.loanRemote[c * M + m] as number;
        const unions = state.loanCreditUnions[c * M + m] as number;
        const other = state.loanOther[c * M + m] as number;
        let stock = remote + unions + other;
        let demand = remote * leftAway + (unions + other) * others;
        const base = Math.max(0, growth) / MONTHS_PER_YEAR;
        let pulls = remote * pullAway + (unions + other) * (others + base);
        const yearly = market.turnover + Math.max(0, growth);
        for (let h = from; h < to; h++) {
          const pair = model.holderPair[h] as number;
          if (pair < 0) continue;
          const held = state.loanLocal[pair * M + m] as number;
          if (!(held > 0)) continue;
          const bank = model.pairBank[pair] as number;
          stock += held;
          demand += held * (left[bank] as number);
          pulls += held * ((left[bank] as number) + base) * (pull[bank] as number) * clamp(1 + ((banks.loanGrowth[bank] as number) - growth) / (yearly > 0 ? yearly : 1), d.appetite.lowest, d.appetite.highest);
        }
        if (!(stock > 0)) continue;
        // What was repaid is borrowed again, and the county's growth is added; loans cannot shrink faster than they are repaid.
        const lending = Math.max(0, demand + (stock * growth) / MONTHS_PER_YEAR);
        const each = pulls > 0 ? lending / pulls : 0;
        for (let h = from; h < to; h++) {
          const pair = model.holderPair[h] as number;
          if (pair < 0) continue;
          const held = state.loanLocal[pair * M + m] as number;
          if (!(held > 0)) continue;
          const bank = model.pairBank[pair] as number;
          const lent = each * held * ((left[bank] as number) + base) * (pull[bank] as number) * clamp(1 + ((banks.loanGrowth[bank] as number) - growth) / (yearly > 0 ? yearly : 1), d.appetite.lowest, d.appetite.highest);
          state.loanLocal[pair * M + m] = held * (1 - (left[bank] as number)) + lent;
          originations[bank * B + book] = (originations[bank * B + book] as number) + lent;
        }
        const lentRemote = each * remote * pullAway;
        state.loanRemote[c * M + m] = remote * (1 - leftAway) + lentRemote;
        state.loanCreditUnions[c * M + m] = unions * (1 - others) + each * unions * (others + base);
        state.loanOther[c * M + m] = other * (1 - others) + each * other * (others + base);
        lentAway += lentRemote;
      }

      // Lending away from offices is shared among the banks that do it, by the same pulls.
      let total = 0;
      for (let b = 0; b < n; b++) {
        const lent = pullAway > 0 ? (lentAway * (awayPull[b] as number)) / pullAway : 0;
        awayNew[b] = (state.remoteShare[b * M + m] as number) * away * (1 - (left[b] as number)) + lent;
        originations[b * B + book] = (originations[b * B + book] as number) + lent;
        total += awayNew[b] as number;
      }
      if (total > 0) for (let b = 0; b < n; b++) state.remoteShare[b * M + m] = (awayNew[b] as number) / total;
    }
    return originations;
  }

  return { clear };
}
