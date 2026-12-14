/**
 * Phase 7's acceptance check (23_roadmap.md, Phase 7: "CAC/LTV shown", "efficiency ratios by size near peer medians"; the log,
 * "Phase 7 plan", how the roadmap's criteria will be judged), run by `pnpm sim:calibrate --layer operations --markets`. Games of
 * the player's bank in the county markets with every other bank, each invariant checked every month:
 *
 *   1. The default bank, the ten-year game of `pnpm sim:run` (seed DE-NOVO, a consumer bank in the California county whose
 *      deposits are nearest $2 billion, the Balanced style, $30 million of capital). What it pays to win a customer of each kind at
 *      its default budget, all in (a year's spend on the kind over the customers marketing truly won) and in dollars of the start,
 *      each year from its second, against appendix B §8's anchors (`customers/marketing.json`, check: held), with what a customer is
 *      worth and the months it takes to pay back. Its efficiency ratio and noninterest expense over average assets, each over a year,
 *      against the quartiles of the banks of its size as filed, and its peers' in the game beside them: held between the quartiles as
 *      filed at each year's end from $100 million and its fifth year (`costs/operations.json`, check). The deposits a leased full-service
 *      branch breaks even at, at mid-cycle margins (the planner's figure), in its own county and in one at the median price of space, in
 *      dollars of the start: held within 13 §7.2's $40 to $70 million in the second.
 *   2. The same bank scripted to grow: a branch more in each of two neighbouring counties, decided in its fourth and sixth years.
 *      Its efficiency against its size's quartiles, held as 1 is in the middle of its years (a year it opens a branch or meets a
 *      recession may stand over them), and what it pays to win a customer, shown.
 *   3. A commercial bank, the same but its business model: shown.
 */
import { bankConfig, gameConfig, MARKETING_TARGETS, newGameConfig, playerDefaults, type BusinessModel, type MarketingTarget } from '@denovo/config';
import { bankSeedsMetaSchema, banksFileSchema, decodeColumns, macroInitialStateSchema, regionalMetaSchema } from '@denovo/data-schema';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { financialPeriod, reportingMonth } from '../src/game/reporting';
import { trailingYear } from '../src/accounting/period';
import { branchEconomics, costLevel, createEngine, createIndustryCosts, money, monthIndex, peerGroup, peerGroupOf, spaceIndex, type DecisionPatch, type EngineAssets, type GameState, type OfficeOrder } from '../src/index';
import { bridge, earnings, opening, playerClose, releaseBenefit } from './earnings';

export interface OperationsOptions {
  readonly earnings?: boolean;
  readonly strategies?: boolean;
  readonly dataRoot: string;
  readonly dataVersion: string;
  /** The county markets as shipped: without them marketing wins no one and the bank has no peers' prices of space. */
  readonly markets?: EngineAssets['markets'];
}

const MONTHS = 120;
const MONTHS_PER_YEAR = 12;
/** The default game's bank, as `pnpm sim:run` opens it. */
const OPENING = { seed: 'DE-NOVO', bankName: 'Headless Bank', homeState: 'CA', countyDeposits: 2_000_000_000, capital: 30_000_000, preOpening: 1_500_000 } as const;
/** The bank scripted to grow: branches decided in these months, in these counties (Monterey and Santa Clara, beside San Benito). */
const GROWTH: readonly { readonly after: number; readonly fips: string }[] = [
  { after: 36, fips: '06053' },
  { after: 60, fips: '06085' },
];

const pct = (value: number, digits = 1) => `${(value * 100).toFixed(digits)}%`;
const dollars = (value: number) => `$${Math.round(value).toLocaleString('en-US')}`;

interface Quartiles {
  readonly p25: number;
  readonly median: number;
  readonly p75: number;
}

/** One year of a game, at its last month. */
interface YearMeasured {
  readonly label: string;
  readonly month: number;
  readonly assets: number;
  readonly group: number;
  readonly efficiency: number | null;
  readonly costs: number;
  /** The quartiles of its peers in the game on efficiency, the banks of its size as they stand now. */
  readonly peers: Quartiles | null;
  /** By target: a year's spend over the customers marketing truly won, in dollars of the start; what one is worth; months to pay back. */
  readonly cac: readonly { readonly id: MarketingTarget; readonly cac: number | null; readonly won: number; readonly value: number | null; readonly payback: number | null }[];
  /** The deposits a leased full-service branch breaks even at, at mid-cycle margins, in dollars of the start: in the bank's own county and in one at the median price of space. */
  readonly breakEven: { readonly home: number | null; readonly median: number | null };
}

interface Played {
  readonly releases: readonly { month: number; benefit: number }[];
  readonly years: readonly YearMeasured[];
  readonly hash: string;
  readonly status: GameState['status'];
}

export function runOperations(options: OperationsOptions, fail: (message: string) => never): boolean {
  const shipped = resolve(options.dataRoot, options.dataVersion);
  const bytes = (file: string): Buffer => {
    try {
      return readFileSync(resolve(shipped, file));
    } catch {
      return fail(`cannot read ${resolve(shipped, file)}. Run pnpm data:build first.`);
    }
  };
  const json = (file: string): unknown => JSON.parse(bytes(file).toString('utf8'));
  const seedsMeta = bankSeedsMetaSchema.parse(json('institutions/seeds.json'));
  const regionalMeta = regionalMetaSchema.parse(json('markets/regional.json'));
  const assets: EngineAssets = {
    macro: macroInitialStateSchema.parse(json('macro/initial-state.json')),
    industry: { banks: banksFileSchema.parse(json('institutions/banks.json')), seeds: { meta: seedsMeta, table: decodeColumns(bytes(`institutions/${seedsMeta.file}`)) } },
    regional: { meta: regionalMeta, table: decodeColumns(bytes(`markets/${regionalMeta.file}`)) },
    ...(options.markets ? { markets: options.markets } : {}),
  };
  if (!options.markets) return fail('the check needs the county markets (--markets): outside them marketing wins no one');
  const engine = createEngine(bankConfig, { checkInvariants: true, assets });
  const model = engine.industry;
  if (!model) return fail('the engine was built without the banks');
  const anchors = bankConfig.marketing.check.anchors;
  const check = bankConfig.operations.check;

  // The quartiles of each size's banks as filed: efficiency ratio, and noninterest expense over assets (13 §8), of the banks with a year of filings.
  const costs = createIndustryCosts(model, bankConfig.industryCosts);
  const at = (sorted: readonly number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] as number;
  const quartiles = (values: number[]): Quartiles | null => {
    if (values.length === 0) return null;
    values.sort((a, b) => a - b);
    return { p25: at(values, 0.25), median: at(values, 0.5), p75: at(values, 0.75) };
  };
  const filed = model.peerGroups.map((_, g) => {
    const efficiency: number[] = [];
    const rate: number[] = [];
    for (let b = 0; b < model.count; b++) {
      if (model.peerGroup[b] !== g || model.filed[b] !== 1 || model.established[b] !== 1) continue;
      if (Number.isFinite(costs.filedEfficiency[b])) efficiency.push(costs.filedEfficiency[b] as number);
      rate.push(costs.filedRate[b] as number);
    }
    return { efficiency: quartiles(efficiency), costs: quartiles(rate) };
  });

  // The home county: the California county whose deposits are nearest $2 billion, as `pnpm sim:run` takes it.
  const { geo, states } = options.markets;
  const tam = options.markets.depositTam.table.columns.tamDeposits;
  let home = -1;
  if (tam) {
    geo.counties.forEach((county, c) => {
      if (states?.states[county.state]?.abbr !== OPENING.homeState) return;
      if (home < 0 || Math.abs((tam[c] as number) - OPENING.countyDeposits) < Math.abs((tam[home] as number) - OPENING.countyDeposits)) home = c;
    });
  }
  if (home < 0 || !tam) return fail(`no county of ${OPENING.homeState} in the data`);
  // A county at the median price of space (13 §7.2): the price the middle household's county pays, by its households, and of the counties at it the one with most.
  const households = options.markets.incomes?.households;
  const priced = geo.counties.map((_, c) => ({ c, index: spaceIndex(bankConfig.operations, options.markets ?? null, c), households: households ? (households[c] as number) : 1 })).sort((a, b) => a.index - b.index || b.households - a.households);
  const everyone = priced.reduce((sum, entry) => sum + entry.households, 0);
  let counted = 0;
  const halfway = priced.find((entry) => (counted += entry.households) >= everyone / 2) ?? priced[0];
  const median = halfway ? (priced.filter((entry) => entry.index === halfway.index).sort((a, b) => b.households - a.households)[0]?.c ?? halfway.c) : home;
  const countyOf = (fips: string): number => {
    const found = geo.counties.findIndex((county) => county.fips === fips);
    return found >= 0 ? found : fail(`the county ${fips} is not in the data`);
  };

  // The same all-in real cost as the calendar check, also available on operating anniversaries.
  const acquisition = (game: GameState, month: number) => {
    const level = costLevel(engine.catalog, Math.max(0, month - MONTHS_PER_YEAR / 2));
    return engine.marketing(game).targets.map(target => ({ id: target.id,
      cac: target.yearWon > 0 ? target.yearSpent / level / target.yearWon : null,
      won: target.yearWon, value: target.value, payback: target.paybackMonths }));
  };
  const baseline: ReturnType<typeof earnings>[] = [];
  const play = (businessModel: BusinessModel, offices: readonly { readonly after: number; readonly order: OfficeOrder }[], strategy: string = offices.length ? 'growth' : businessModel, patch?: DecisionPatch): Played => {
    const commonStock = money.fromDollars(OPENING.capital / 10);
    const game = engine.newGame({
      seed: OPENING.seed,
      bankName: OPENING.bankName,
      homeState: OPENING.homeState,
      countyDeposits: tam[home] as number,
      homeCounty: home,
      countyName: geo.counties[home]?.name ?? '',
      commonStock,
      surplus: money.cents(money.fromDollars(OPENING.capital) - commonStock),
      preOpeningCosts: money.fromDollars(OPENING.preOpening),
      style: playerDefaults.defaultStyle,
      businessModel,
      volatility: newGameConfig.defaultVolatility,
      charter: newGameConfig.defaultCharter,
    });
    if (patch) {
      const result = engine.submitDecisions(game, patch);
      if (!result.ok) return fail(JSON.stringify(result.issues));
    }
    const closes: ReturnType<typeof playerClose>[] = [];
    const years: YearMeasured[] = [];
    const releases: { month: number; benefit: number }[] = [];
    for (let ran = 0; ran < MONTHS && game.status === 'active'; ran++) {
      const due = offices.filter((entry) => entry.after === ran).map((entry) => entry.order);
      if (due.length > 0) {
        const result = engine.submitDecisions(game, { offices: due });
        if (!result.ok) return fail(`the offices of month ${ran} were refused: ${result.issues.map((issue) => `${issue.control} ${issue.code}`).join(', ')}`);
      }
      const before = opening(game);
      const turn = engine.advanceMonth(game);
      if (options.earnings) {
        const close = playerClose(engine, game, before);
        closes.push(close);
        if (closes.length % MONTHS_PER_YEAR === 0 || game.failure) {
          const year = Math.ceil(closes.length / MONTHS_PER_YEAR);
          const rows = closes.slice((year - 1) * MONTHS_PER_YEAR);
          const period = earnings(rows);
          const base = baseline[year - 1];
          if (!base && strategy === newGameConfig.defaultBusinessModel) baseline.push(period);
          const end = { ...close, cet1Capital: (game.bank.capital?.cet1 ?? 0) / 100 };
          console.log('H5 ' + JSON.stringify({ strategy, year, period, credit: rows.map(c => c.credit), end, failure: game.failure,
            changes: base && base.months === period.months ? bridge(base, period) : null,
            acquisition: rows.length === MONTHS_PER_YEAR ? acquisition(game, turn.month) : null,
            held: rows.filter(c => c.held).length,
            peers: game.industry ? peerGroup(model, game.industry, close.amounts.assets).figures : null,
            quarters: [0, 3, 6, 9].filter(i => i + 3 <= rows.length).map(i => {
              const p = earnings(rows.slice(i, i + 3));
              return { net: p.net, pretax: p.pretax, recurring: p.recurringPretax };
            }),
            switches: rows.filter(c => c.amounts.release || c.amounts.restoration).map(c =>
              ({ month: c.month, release: c.amounts.release, restoration: c.amounts.restoration })) }));
        }
      }
      // Separate recognition of the closing DTA from the earnings of the franchise.
      if (before.reserved && !game.bank.tax.valuationAllowanceInPlace) releases.push({ month: ran + 1, benefit: releaseBenefit(before.reserved, game.bank.tax) });
      if (!(turn.yearEnd || ran === MONTHS - 1)) continue;
      const month: number = turn.month;
      // Match the filed comparison on book NII (7.11.3). Costs are annualized even in the opening half-year.
      const period = financialPeriod(trailingYear(game.summaries).map(s => reportingMonth(engine.catalog, game.bank.ledger, s)));
      const assetsNow = turn.summary.totalAssets / 100;
      years.push({
        label: engine.calendar.monthLabel(monthIndex(month)),
        month,
        assets: assetsNow,
        group: peerGroupOf(model, assetsNow),
        efficiency: period.peerEfficiency,
        costs: period.costRatio ?? 0,
        peers: game.industry ? peerGroup(model, game.industry, assetsNow).figures.efficiencyRatio : null,
        cac: acquisition(game, month),
        breakEven: Object.fromEntries((['home', 'median'] as const).map((where) => {
          const found = branchEconomics(engine.catalog, engine.markets, game, where === 'home' ? home : median, 'branch', 'lease')?.breakEvenMidCycle ?? null;
          return [where, found === null ? null : found / costLevel(engine.catalog, month)];
        })) as YearMeasured['breakEven'],
      });
    }
    return { years, releases, hash: engine.hash(game), status: game.status };
  };

  let missed = 0;
  const verdict = (pass: boolean, held: boolean, text: string) => {
    if (held && !pass) missed += 1;
    console.log(`${pass ? 'ok  ' : held ? 'MISS' : '    '}  ${text}`);
  };
  const within = (value: number | null, range: Quartiles | null) => value !== null && range !== null && value >= range.p25 && value <= range.p75;
  /** Where a figure stands in its size's middle half: 0 at the lower quartile, 1 at the upper. */
  const place = (value: number | null, range: Quartiles | null) => (value === null || range === null || range.p75 <= range.p25 ? null : (value - range.p25) / (range.p75 - range.p25));
  const measuredYear = (entry: YearMeasured) => entry.month + 1 >= check.fromMonth && entry.assets >= check.fromAssets;

  /** The bank's efficiency each year beside its size's quartiles as filed and its peers' in the game; the years measured are marked. */
  const efficiencyTable = (played: Played) => {
    console.log(`  ${'Year'.padEnd(15)}${'Assets'.padStart(9)}  ${'Size'.padEnd(29)}${'Efficiency'.padStart(11)}  ${'as filed'.padEnd(15)}${'in the game'.padEnd(15)}${'Costs'.padStart(7)}  as filed`);
    for (const entry of played.years) {
      const size = filed[entry.group];
      const label = model.peerGroups[entry.group]?.label ?? '';
      const range = (q: Quartiles | null, digits: number) => (q ? `${pct(q.p25, digits)}-${pct(q.p75, digits)}` : '-');
      const flag = (inside: boolean) => (measuredYear(entry) ? (inside ? ' ' : '*') : ' ');
      console.log(`  ${entry.label.padEnd(15)}${`$${(entry.assets / 1e6).toFixed(0)}M`.padStart(9)}  ${label.padEnd(29)}${(entry.efficiency === null ? '-' : pct(entry.efficiency)).padStart(10)}${flag(within(entry.efficiency, size?.efficiency ?? null))}  ${range(size?.efficiency ?? null, 1).padEnd(15)}${range(entry.peers, 1).padEnd(15)}${pct(entry.costs, 2).padStart(7)}${flag(within(entry.costs, size?.costs ?? null))} ${range(size?.costs ?? null, 2)}`);
    }
  };
  /** What it pays to win each kind of customer each year, in dollars of the start, beside the anchors. */
  const cacTable = (played: Played) => {
    const shown = MARKETING_TARGETS.filter((id) => played.years.some((entry) => entry.cac.find((row) => row.id === id)?.cac !== null));
    console.log(`  ${'Year'.padEnd(15)}${shown.map((id) => id.padStart(15)).join('')}`);
    console.log(`  ${'Anchor'.padEnd(15)}${shown.map((id) => (anchors[id] ? `${anchors[id][0]}-${anchors[id][1]}` : '').padStart(15)).join('')}`);
    for (const entry of played.years) {
      const cells = shown.map((id) => {
        const row = entry.cac.find((item) => item.id === id);
        if (!row || row.cac === null) return '-'.padStart(15);
        const range = anchors[id];
        const outside = range && entry.month + 1 > MONTHS_PER_YEAR && (row.cac < range[0] || row.cac > range[1]);
        return `${dollars(row.cac)}${outside ? '*' : ' '}(${Math.round(row.won)})`.padStart(15);
      });
      console.log(`  ${entry.label.padEnd(15)}${cells.join('')}`);
    }
    const last = played.years.at(-1);
    if (last) console.log(`  What a customer is worth at the end, and the months to pay back what it cost: ${last.cac.filter((row) => row.value !== null && row.cac !== null).map((row) => `${row.id} ${dollars(row.value as number)}, ${row.payback === null ? '-' : row.payback.toFixed(0)} months`).join('; ')}.`);
  };

  const started = performance.now();
  console.log('Phase 7 acceptance: what the player’s bank pays to win customers, and its efficiency beside the banks of its size (every bank in the county markets, every invariant checked every month).');
  console.log(`The quartiles as filed, of each size's banks with a year of filings: ${model.peerGroups.slice(0, 5).map((group, g) => `${group.label}: efficiency ${filed[g]?.efficiency ? `${pct(filed[g].efficiency.p25)}-${pct(filed[g].efficiency.p75)}` : '-'}, costs ${filed[g]?.costs ? `${pct(filed[g].costs.p25, 2)}-${pct(filed[g].costs.p75, 2)}` : '-'}`).join('; ')}.`);

  // ---- 1: the default bank ----
  const played = play(newGameConfig.defaultBusinessModel, []);
  console.log(`\n1. The default bank, ${geo.counties[home]?.name ?? ''}, ${OPENING.homeState} (state hash ${played.hash}${played.status === 'active' ? '' : `, ${played.status}`}):`);
  console.log(`  What it pays to win a customer, all in and in dollars of the start, a year's spend over the customers marketing truly won (in brackets); * outside appendix B §8's anchor:`);
  cacTable(played);
  for (const { month, benefit } of played.releases) console.log(`  Month ${month} includes a one-time deferred tax benefit of $${(benefit / 100).toFixed(2)} on releasing the valuation allowance.`);
  const anchored = (Object.keys(anchors) as MarketingTarget[]).filter((id) => anchors[id]);
  for (const id of anchored) {
    const range = anchors[id] as readonly [number, number];
    const values = played.years.filter((entry) => entry.month + 1 > MONTHS_PER_YEAR).map((entry) => entry.cac.find((row) => row.id === id)?.cac ?? null);
    const known = values.filter((value): value is number => value !== null);
    const pass = known.length === values.length && known.every((value) => value >= range[0] && value <= range[1]);
    verdict(pass, true, `${id}: ${known.length > 0 ? `${dollars(Math.min(...known))} to ${dollars(Math.max(...known))}` : 'never won'} each year from its second, within ${dollars(range[0])} to ${dollars(range[1])}`);
  }
  console.log(`  Its efficiency and its noninterest expense over average assets, a year, beside its size's quartiles as filed and its peers' efficiency in the game; * outside them in a year measured (from ${dollars(check.fromAssets)} and its month ${check.fromMonth}):`);
  efficiencyTable(played);
  const measured = played.years.filter(measuredYear);
  const inside = measured.filter((entry) => within(entry.efficiency, filed[entry.group]?.efficiency ?? null) && within(entry.costs, filed[entry.group]?.costs ?? null));
  verdict(played.status === 'active', true, `The bank is open at ten years (${played.status}).`);
  verdict(measured.length > 0 && inside.length === measured.length, true, `Its efficiency and its costs over assets are between its size's quartiles as filed in ${inside.length} of the ${measured.length} years measured.`);
  const [low, high] = check.breakEven;
  const millions = (value: number | null) => (value === null ? '-' : `$${(value / 1e6).toFixed(1)}M`);
  console.log(`  The deposits a leased full-service branch breaks even at, at mid-cycle margins, in dollars of the start (the planner's figure, 13 §7.2), in ${geo.counties[home]?.name ?? ''} (space at ${spaceIndex(bankConfig.operations, options.markets, home).toFixed(2)} of the nation's price) and in ${geo.counties[median]?.name ?? ''}, ${states?.states[geo.counties[median]?.state ?? -1]?.abbr ?? ''}, a county at the median price of space (${spaceIndex(bankConfig.operations, options.markets, median).toFixed(2)}): ${played.years.map((entry) => `${entry.label.replace('December ', '')} ${millions(entry.breakEven.home)} and ${millions(entry.breakEven.median)}`).join('; ')}.`);
  const evens = played.years.map((entry) => entry.breakEven.median);
  const known = evens.filter((value): value is number => value !== null);
  verdict(known.length === evens.length && known.every((value) => value >= low && value <= high), true, `In a county at the median price of space it breaks even at ${known.length > 0 ? `${millions(Math.min(...known))} to ${millions(Math.max(...known))}` : 'nothing'} of deposits each year, within ${millions(low)} to ${millions(high)}.`);

  // ---- 2: scripted to grow ----
  const grower = play(newGameConfig.defaultBusinessModel, GROWTH.map((entry) => ({ after: entry.after, order: { county: countyOf(entry.fips), kind: 'branch' as const } })));
  console.log(`\n2. The same bank scripted to grow: a branch in ${GROWTH.map((entry) => `${geo.counties[countyOf(entry.fips)]?.name ?? entry.fips} (decided in month ${entry.after})`).join(' and ')} (state hash ${grower.hash}${grower.status === 'active' ? '' : `, ${grower.status}`}):`);
  efficiencyTable(grower);
  const grown = grower.years.filter(measuredYear);
  const middle = (values: readonly (number | null)[]) => {
    const known = values.filter((value): value is number => value !== null).sort((a, b) => a - b);
    return known.length === 0 ? null : (known[Math.floor((known.length - 1) / 2)] as number);
  };
  const efficiencyPlace = middle(grown.map((entry) => place(entry.efficiency, filed[entry.group]?.efficiency ?? null)));
  const costsPlace = middle(grown.map((entry) => place(entry.costs, filed[entry.group]?.costs ?? null)));
  const inMiddle = (value: number | null) => value !== null && value >= 0 && value <= 1;
  verdict(grower.status === 'active', true, `The bank is open at ten years (${grower.status}).`);
  verdict(grown.length > 0 && inMiddle(efficiencyPlace) && inMiddle(costsPlace), true, `In the middle of its ${grown.length} years measured it stands between its size's quartiles as filed: efficiency at ${efficiencyPlace === null ? '-' : efficiencyPlace.toFixed(2)} and costs at ${costsPlace === null ? '-' : costsPlace.toFixed(2)} of the way from the lower to the upper (${grown.filter((entry) => within(entry.efficiency, filed[entry.group]?.efficiency ?? null) && within(entry.costs, filed[entry.group]?.costs ?? null)).length} of the ${grown.length} years inside on both).`);
  console.log('  What it pays to win a customer, shown:');
  cacTable(grower);

  // ---- 3: a commercial bank ----
  const lender = play('commercial', []);
  console.log(`\n3. A commercial bank, the same but its business model (state hash ${lender.hash}${lender.status === 'active' ? '' : `, ${lender.status}`}), shown:`);
  efficiencyTable(lender);
  cacTable(lender);

  if (options.strategies) {
    play('consumer', [], 'conservative', { lendingPolicy: { appetite: 'conservative' } });
    play('consumer', [], 'above', { depositPolicy: { posture: {
      ib_transaction: 'above', savings: 'above', mmda: 'above', time: 'above',
    } } });
    play('consumer', [], 'manual', { modes: { depositPricing: 'manual' } });
  }
  const passed = missed === 0;
  console.log(`\n${passed ? 'PASS: the default bank wins its customers within appendix B §8’s anchors and stands between its size’s quartiles, a leased branch breaks even within 13 §7.2’s range, and the bank scripted to grow stands between the quartiles in the middle of its years' : `${missed} of the checks miss`} (${((performance.now() - started) / 1000).toFixed(0)} s; the profit by month ${gameConfig.profit.byMonth} is the ten-year game's own check).`);
  return passed;
}

