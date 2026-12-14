/**
 * The engine behind `EngineApi`: holds the game and answers the UI. It runs in a worker in the
 * app and directly in tests.
 */
import {
  bankConfig,
  CHARTERS,
  chartersConfig,
  economyUiConfig,
  newGameConfig,
  officesConfig,
} from '@denovo/config';
import {
  branchesAllowed,
  charterFees,
  competitorsTable,
  examinerOf,
  consensusView,
  countyDeposits,
  countyLoans,
  marketsTable,
  peerGroup,
  countyEconomy,
  countyHazards,
  countyLabel,
  createEngine,
  compareTenures,
  networkView,
  officeQuote,
  decideHedges,
  decisionsView,
  disasterTable,
  economyView,
  fanView,
  fedView,
  forecastView,
  homeView,
  impactBetween,
  outcomeThrough,
  type Forecast,
  type ForecastOutcome,
  money,
  rateRiskSignals,
  ratesView,
  regionalTable,
  planYears,
  postingsView,
  readSaveHeader,
  SaveError,
  shellView,
  statementView,
  type Engine,
  type EngineAssets,
  type GameState,
  type HedgeOrder,
  type ImpactView,
  type OfficeOrder,
  type PeerFigure,
  type MonthRef,
  type MonthSummary,
  type NewGameSetup,
} from '@denovo/sim';
import type { CharterComparison, EngineApi, ForecastApi, OfficePlan, NewGameRequest, RecapPoint, RecapView, Snapshot } from './api';
import { splitCapital } from './split-capital';

const IMPACT_MONTHS = 12;
/** Months of the bank's own results set against its peers' latest year. */
const PEER_MONTHS = 12;
/** Years ahead the Network screen shows the bank with and without the offices being considered: long enough for a branch to open and find its feet. */
const OFFICE_PLAN_YEARS = 5;

export interface HostOptions {
  /** Check the accounting invariants every month: on in development and tests. */
  readonly checkInvariants: boolean;
}

export function buildEngine(options: HostOptions & { readonly assets?: EngineAssets }): Engine {
  return createEngine(
    bankConfig,
    { checkInvariants: options.checkInvariants, ...(options.assets ? { assets: options.assets } : {}) },
  );
}

function setupOf(request: NewGameRequest): NewGameSetup {
  const { commonStock, surplus } = splitCapital(request.capital);
  return {
    seed: request.seed,
    bankName: request.bankName,
    homeState: request.homeState,
    countyName: request.countyName,
    countyDeposits: request.countyDeposits,
    ...(request.homeCounty === undefined ? {} : { homeCounty: request.homeCounty }),
    charter: request.charter,
    charterNumber: request.charterNumber,
    businessModel: request.businessModel,
    style: request.style,
    commonStock: money.fromDollars(commonStock),
    surplus: money.fromDollars(surplus),
    preOpeningCosts: money.fromDollars(request.preOpeningCosts),
    volatility: request.volatility,
    ...(request.firstBranch ? { firstBranch: request.firstBranch } : {}),
  };
}

/** Founds a bank as the new-game flow has chosen it: its setup, then the platforms it opens on, set before its first month and so in force from the start. */
function found(engine: Engine, request: NewGameRequest, observe?: (path: ForecastOutcome) => void): GameState {
  const state = engine.newGame(setupOf(request), observe);
  if (request.tiers && Object.keys(request.tiers).length > 0) {
    const result = engine.submitDecisions(state, { platformTiers: request.tiers }, observe);
    if (!result.ok) throw new RangeError(`the platforms' tiers could not be set: ${result.issues.map((issue) => issue.control).join(', ')}`);
  }
  return state;
}

export function createHost(options: HostOptions): EngineApi {
  // The engine is built again when the starting data arrives or changes; the catalog and calendar do not depend on it.
  let engine = buildEngine(options);
  const { catalog, calendar } = engine;
  let state: GameState | null = null;
  let revision = 0;
  /**
   * Set when a month stopped part-way through. The state is then neither the month before nor
   * the month after, so it is not played on or saved; opening a save or a new game clears it.
   */
  let halted = false;

  const game = (): GameState => {
    if (!state) throw new Error('no game is open');
    return state;
  };
  const whole = (): GameState => {
    if (halted) throw new Error('The last month stopped part-way through. Load a save to go on.');
    return game();
  };
  const snapshot = (): Snapshot => ({ shell: shellView(catalog, calendar, game()), revision });
  const changed = (): Snapshot => {
    revision += 1;
    return snapshot();
  };
  const indicators = economyUiConfig.indicators.map(({ id, show }) => ({ id, show }));
  const economyOf = <T>(view: (macro: NonNullable<GameState['macro']>) => T): T | null => {
    const { macro } = game();
    return macro ? view(macro) : null;
  };
  const countiesOf = <T>(view: (model: NonNullable<Engine['regional']>, counties: NonNullable<GameState['regional']>, macro: NonNullable<GameState['macro']>) => T): T | null => {
    const { regional, macro } = game();
    return regional && macro && engine.regional ? view(engine.regional, regional, macro) : null;
  };
  const monthOf = (period: number): MonthRef => {
    const m = period as Parameters<typeof calendar.year>[0];
    return { period, year: calendar.year(m), monthOfYear: calendar.monthOfYear(m) };
  };

  /** The bank's own figures over its last twelve months (or those it has played), as its peers' are measured. */
  const ownFigures = (current: GameState) => {
    const home = homeView(catalog, calendar, current);
    const quality = engine.creditQuality(current);
    const year = home.history.slice(-PEER_MONTHS);
    const last = year[year.length - 1];
    const mean = (values: readonly number[]) => (values.length > 0 ? values.reduce((total, value) => total + value, 0) / values.length : null);
    const sumOf = (pick: (point: (typeof year)[number]) => number) => year.reduce((total, point) => total + pick(point), 0);
    const assets = last?.totalAssets ?? 0;
    const averageAssets = mean(year.map((point) => point.totalAssets));
    // Revenue before the provision: what is left of pretax income once the provision and the expenses are put back.
    const revenue = sumOf((point) => point.pretaxIncome + point.provision + point.noninterestExpense);
    const yearly = year.length > 0 ? PEER_MONTHS / year.length : 0;
    const figures: Readonly<Record<PeerFigure, number | null>> = {
      netInterestMargin: mean(year.flatMap((point) => (point.netInterestMargin === null ? [] : [point.netInterestMargin]))),
      returnOnAssets: averageAssets ? (sumOf((point) => point.netIncome) * yearly) / averageAssets : null,
      efficiencyRatio: revenue > 0 ? sumOf((point) => point.noninterestExpense) / revenue : null,
      chargeOffRate: last && last.loans > 0 ? (home.credit.chargeOffsLastMonth * PEER_MONTHS) / last.loans : null,
      noncurrentShare: quality.loans > 0 ? (quality.days90 + quality.nonaccrual) / quality.loans : null,
      equityToAssets: last && last.totalAssets > 0 ? last.equity / last.totalAssets : null,
      loansToDeposits: last?.loansToDeposits ?? null,
    };
    return { assets, months: year.length, figures, costRatio: averageAssets ? (sumOf((point) => point.noninterestExpense) * yearly) / averageAssets : null };
  };

  return {
    setStartingData(macro, regional, industry, markets) {
      engine = buildEngine({ ...options, assets: { macro, ...(regional ? { regional } : {}), ...(industry ? { industry } : {}), ...(industry && markets ? { markets } : {}) } });
    },
    newGame(request) {
      state = found(engine, request);
      halted = false;
      return changed();
    },
    businessPlan(request) {
      // Approval can precede growth limits that apply to the subsequent projection.
      // Carried regulatory limits are not later operating quarters.
      let approval!: ForecastOutcome;
      const founded = found(engine, request, (path) => { approval = path; });
      const projection = engine.forecast(founded, { months: newGameConfig.planMonths });
      const plan = engine.businessPlan(founded);
      return {
        outcome: outcomeThrough(projection), approval, years: planYears(calendar, projection.months),
        plan: { ...plan, quarters: plan.quarters.filter((q) => q.endsAt < approval.simulatedMonths) },
      };
    },
    openingSetup(request) {
      const founded = found(engine, request);
      const tenures = compareTenures(catalog, engine.markets?.assets ?? null, request.homeCounty ?? -1, 'branch', founded.meta.monthIndex);
      // The team is hired whole in the bank's first month, as its work then calls for: that month is played on a copy no one keeps.
      engine.advanceMonth(founded);
      const staff = engine.staff(founded);
      return {
        failure: founded.failure,
        tenures,
        team: staff.functions.map((entry) => ({ id: entry.id, name: entry.name, people: entry.onStaff, annual: entry.annual })),
        lenders: staff.lenders.filter((entry) => entry.onStaff > 0).map((entry) => ({ family: entry.family, people: entry.onStaff })),
      };
    },
    charters(capital, sizes) {
      const { standard, reserveBankStock } = chartersConfig;
      return CHARTERS.map((charter): CharterComparison => {
        const examiner = examinerOf(charter, 0);
        return {
          charter,
          examiner: examiner === 'state' ? 'fdic' : examiner,
          alternatesWithState: charter !== 'national',
          fees: sizes.map((assets) => {
            const fees = charterFees(catalog, charter, assets);
            return { assets, fees, beyondLines: fees - charterFees(catalog, standard, assets) };
          }),
          // Capital raised is the bank's capital stock and surplus on the day it opens.
          reserveStock: reserveBankStock.charters.includes(charter) ? { held: capital * reserveBankStock.subscription * reserveBankStock.paidIn, dividendRate: reserveBankStock.dividend } : null,
        };
      });
    },
    loadGame(bytes) {
      try {
        state = engine.load(bytes);
      } catch (error) {
        if (error instanceof SaveError) return { ok: false, code: error.code };
        throw error;
      }
      halted = false;
      return { ok: true, value: changed() };
    },
    saveGame(savedAt) {
      const bytes = engine.save(whole(), savedAt);
      const header = readSaveHeader(bytes);
      return { revision, bytes, bankName: header.bankName, monthIndex: header.monthIndex, month: monthOf(header.monthIndex), status: header.status, stateHash: header.stateHash };
    },
    closeGame() {
      state = null;
      halted = false;
      revision += 1;
    },
    submitDecisions(patch) {
      const result = engine.submitDecisions(whole(), patch);
      return { result, snapshot: result.ok ? changed() : snapshot() };
    },
    // The counties are most of a save and no forecast reads them.
    forecastSnapshot(expectedRevision) {
      if (expectedRevision !== undefined && revision !== expectedRevision) throw new Error('The game has changed.');
      return engine.save(engine.forecastState(whole()));
    },
    advance(request) {
      const current = whole();
      const first = current.meta.monthIndex;
      let recap: ReturnType<typeof engine.advance>;
      try {
        recap = engine.advance(current, request);
      } catch (error) {
        // The engine changes the state in place, so a month that throws leaves it half played.
        halted = true;
        revision += 1;
        throw error;
      }
      const cents = 100;
      const point = (s: MonthSummary): RecapPoint => ({ totalAssets: s.totalAssets / cents, loans: s.loans / cents, deposits: s.deposits / cents, equity: s.equity / cents, leverageRatio: s.leverageRatio });
      const result: RecapView = {
        months: recap.turns.length,
        from: monthOf(first),
        to: monthOf(recap.end.month),
        stoppedBy: recap.stoppedBy,
        netIncome: recap.turns.reduce((total, turn) => total + turn.summary.netIncome, 0) / cents,
        start: recap.start ? point(recap.start) : null,
        end: point(recap.end),
        alerts: recap.turns.flatMap((turn) => turn.alerts.map((a) => ({ ...a, ...(a.amount === undefined ? {} : { amount: a.amount / cents }), when: monthOf(a.month) }))),
        automatedChanges: recap.automatedChanges,
      };
      return { recap: result, snapshot: changed() };
    },
    home: () => homeView(catalog, calendar, game()),
    statement: (kind, grouping, count) => statementView(catalog, calendar, game(), kind, grouping, count),
    postings: (code, from, to) => postingsView(catalog, calendar, game(), code, from, to),
    decisions: () => decisionsView(catalog, game(), engine.policySignals(game())),
    creditQuality: () => engine.creditQuality(game()),
    vintages: () => engine.vintages(game()),
    lending: () => engine.lending(game()),
    materialLoans: () => engine.materialLoans(game()),
    workouts: () => engine.workouts(game()),
    loanSales: () => engine.loanSales(game()),
    programs: () => engine.programs(game()),
    participations: () => engine.participations(game()),
    deposits: () => engine.deposits(game()),
    wholesale: () => engine.wholesale(game()),
    funding: () => engine.funding(game()),
    securities: () => engine.securities(game()),
    rateRisk: (orders) => engine.rateRisk(game(), orders && orders.length > 0 ? { orders } : undefined),
    hedges: () => engine.hedges(game()),
    runs: () => engine.runs(game()),
    capital: () => engine.capital(game()),
    supervision: () => engine.supervision(game()),
    compliance: () => engine.compliance(game()),
    enforcement: () => engine.enforcement(game()),
    plan: () => engine.businessPlan(game()),
    cra: () => engine.cra(game()),
    applications: () => engine.applications(game()),
    insurance: () => engine.insurance(game()),
    thresholds: () => engine.thresholds(game()),
    failures: () => engine.failures(game()),
    industryCosts: () => engine.industryCosts(game()),
    staff: () => engine.staff(game()),
    operations: () => engine.operations(game()),
    customers: () => engine.customers(game()),
    satisfaction: () => engine.satisfaction(game()),
    marketing: () => engine.marketing(game()),
    technology: () => engine.technology(game()),
    incidents: () => engine.incidents(game()),
    postMortem: () => engine.postMortem(game()),
    rateRule(patch) {
      const current = game();
      // The change is tried on a copy without the other banks, as a forecast is made from.
      const probe = engine.forecastState(current);
      if (patch && !engine.submitDecisions(probe, patch).ok) return null;
      const mode = probe.settings.modes.rateRisk;
      if (mode === 'manual') return null;
      // The position is read as a review would read it, whether or not the coming month is one.
      const signals = rateRiskSignals(catalog, probe, probe.meta.monthIndex);
      const call = decideHedges(catalog, mode, probe.settings, signals);
      const orders: HedgeOrder[] = [...call.close.map((hedge) => ({ kind: 'close' as const, hedge })), ...(call.open ? [{ kind: 'open' as const, ...call.open }] : [])];
      const rule = mode === 'delegated' ? catalog.config.policies.rateRisk.house : probe.settings.rateRiskPolicy;
      return {
        rule: { hedgeBand: { ...rule.hedgeBand }, swapMonths: rule.swapMonths },
        judged: signals.judged,
        open: call.open ? { ...call.open, notional: call.open.notional / 100 } : null,
        close: [...call.close],
        why: orders.length > 0 ? call.why : null,
        item: call.item ?? null,
        value: call.value ?? null,
        limit: call.limit ?? null,
        after: orders.length > 0 ? engine.rateRisk(current, { orders }).limits : null,
      };
    },
    economy: () => economyOf((macro) => economyView(catalog.macro, calendar, macro, indicators)),
    rates: () => economyOf((macro) => ratesView(catalog.macro, calendar, macro)),
    consensus: () => economyOf((macro) => consensusView(catalog.macro, calendar, macro)),
    fed: () => economyOf((macro) => fedView(catalog.macro, calendar, macro)),
    regional: () => countiesOf((model, counties) => regionalTable(model, counties)),
    county: (index) => countiesOf((model, counties, macro) => countyEconomy(model, catalog.macro, counties, macro, index)),
    disasters: (monthOfYear) => (engine.regional && state ? disasterTable(engine.regional, monthOfYear ?? calendar.monthOfYear(game().meta.monthIndex)) : null),
    countyHazards: (index) => (engine.regional && state ? countyHazards(engine.regional, index) : null),
    markets() {
      const current = game();
      return engine.markets && current.markets ? marketsTable(engine.markets, current.markets, current.franchise) : null;
    },
    marketCounty(index) {
      const current = game();
      const model = engine.markets;
      const banks = engine.industry;
      if (!model || !banks || !current.markets || !Number.isInteger(index) || index < 0 || index >= model.counties) return null;
      const held = current.markets;
      const guest = current.franchise;
      const deposits = countyDeposits(model, held, index, null, guest);
      const nameOf = (holder: (typeof deposits.holders)[number]): string => {
        if (holder.kind === 'player') return current.bank.name;
        if (holder.kind === 'bank') return banks.banks[holder.owner]?.name ?? '';
        if (holder.kind === 'creditUnion') return model.creditUnions[holder.owner]?.name ?? '';
        return model.channels[holder.owner] ?? '';
      };
      const loans = model.loanMarkets
        .map((market, m) => {
          const owed = countyLoans(model, held, index, m, guest);
          const first = owed.localBanks[0];
          return {
            id: market.id,
            label: market.label,
            stock: owed.stock,
            player: owed.player,
            localBanks: owed.localBanks.reduce((total, row) => total + row.share, 0),
            remoteBanks: owed.remoteBanks,
            creditUnions: owed.creditUnions,
            other: owed.other,
            largest: first && first.loans > 0 ? { name: banks.banks[first.bank]?.name ?? '', share: first.share } : null,
          };
        })
        .filter((market) => market.stock > 0)
        .sort((a, b) => b.stock - a.stock);
      return {
        county: index,
        deposits: deposits.held,
        unbanked: deposits.unbanked,
        hhi: deposits.hhi,
        holders: deposits.holders.map((holder) => ({ name: nameOf(holder), kind: holder.kind, offices: holder.fullService + holder.limited, deposits: holder.deposits, share: holder.share })),
        segments: model.segments.map((id, s) => ({ id, deposits: deposits.bySegment[s] ?? 0 })),
        loans,
      };
    },
    competitors() {
      const current = game();
      const model = engine.industry;
      if (!model || !current.industry) return null;
      return competitorsTable(model, current.industry).map((row) => ({ ...row, name: model.banks[row.bank]?.name ?? '', hqCounty: model.banks[row.bank]?.hqCounty ?? 0, offices: model.banks[row.bank]?.offices ?? 0 }));
    },
    peers() {
      const current = game();
      const model = engine.industry;
      if (!model || !current.industry) return null;
      const own = ownFigures(current);
      return { group: peerGroup(model, current.industry, own.assets), assets: own.assets, months: own.months, own: own.figures };
    },
    kpis() {
      const current = game();
      const model = engine.industry;
      const own = ownFigures(current);
      const group = model && current.industry ? peerGroup(model, current.industry, own.assets) : null;
      const costs = engine.industryCosts(current);
      const staff = engine.staff(current);
      return {
        assets: own.assets,
        months: own.months,
        own: own.figures,
        costs: { ratio: own.costRatio, staffPerMillion: staff.total.perMillionAssets, payEach: staff.total.payEach },
        group,
        industry: costs && group ? { costs, group: group.group } : null,
      };
    },
    network() {
      const current = game();
      const view = networkView(catalog, engine.markets, current);
      if (!view || !engine.markets || current.setup.homeCounty === null) return null;
      return {
        counties: view.counties,
        offices: view.offices,
        past: view.past,
        limited: view.limited,
        atms: view.atms,
        costLines: view.annualCost,
        books: view.books,
        margin: view.margin,
        opening: view.opening.map((office) => ({ ...office, startedMonth: monthOf(office.started), opensMonth: monthOf(office.opens) })),
        queued: view.queued,
        branches: view.branches,
        loanOffices: view.loanOffices,
        states: view.states,
        annualCost: Object.values(view.annualCost).reduce((total, amount) => total + amount, 0),
        room: Math.max(0, officesConfig.maxUnderWay - view.opening.length),
        branchesAllowed: branchesAllowed(catalog, current),
        homeCounty: current.setup.homeCounty,
      };
    },
    officePlan(orders, candidate) {
      const current = game();
      const markets = engine.markets;
      if (!markets || !current.franchise) return null;
      // Each office is quoted as if the ones before it in the list were already queued, so that a state is entered once.
      const quoted = (order: OfficeOrder, before: readonly OfficeOrder[]) => {
        const quote = officeQuote(catalog, markets, { ...current, settings: { ...current.settings, offices: [...before] } }, order.county, order.kind);
        return { ...quote, label: countyLabel(markets, order.county), opensMonth: monthOf(quote.opens) };
      };
      const inRange = (order: OfficeOrder) => Number.isInteger(order.county) && order.county >= 0 && order.county < markets.counties;
      // submitDecisions replaces settings (and the opening plan). Keep the markets
      // available for scouting new counties on both the plan and the projection.
      const probe = { ...current };
      const { issues } = engine.submitDecisions(probe, { offices: orders });
      const quotes = orders.filter(inRange).map((order, i) => quoted(order, orders.slice(0, i)));
      const spentAtOnce = quotes.reduce((total, quote) => total + quote.oneTime + (quote.newState?.oneTime ?? 0), 0);
      let years: OfficePlan['years'] = null;
      let impact: ImpactView | null = null;
      if (issues.length === 0 && current.status === 'active') {
        const months = OFFICE_PLAN_YEARS * 12;
        // Both forecasts are made from the game as it is; the counties the offices are in are read from the markets as they stand.
        const applied = engine.forecast(current, { months });
        let without = applied;
        if (current.settings.offices.length) {
          const empty = { ...current };
          engine.submitDecisions(empty, { offices: [] });
          without = engine.forecast(empty, { months });
        }
        const withOffices = engine.forecast(probe, { months });
        years = { baseline: outcomeThrough(without), proposed: outcomeThrough(withOffices), without: planYears(calendar, without.months), with: planYears(calendar, withOffices.months) };
        impact = impactBetween(applied, withOffices, IMPACT_MONTHS);
      }
      return { issues, quotes, candidate: candidate && inRange(candidate) ? quoted(candidate, orders) : null, spentAtOnce, years, impact };
    },
    officeActionPlan(actions, policy) {
      const current = game();
      if (!engine.markets || !current.franchise) return null;
      const probe = { ...current };
      const { issues } = engine.submitDecisions(probe, { ...policy, officeActions: actions });
      if (issues.length > 0 || current.status !== 'active') return { issues, impact: null };
      const request = { months: IMPACT_MONTHS };
      return { issues, impact: impactBetween(engine.forecast(current, request), engine.forecast(probe, request)) };
    },
  };
}

/**
 * The forecast worker's side: an engine of its own that holds a copy of the game and plays it
 * forward. The copy carries its economy with it, and no other banks; the worker is handed the
 * banks and county markets the game started with only to know the bank's place in them.
 */
export function createForecastHost(): ForecastApi {
  // Invariants are the game's business; a projection that broke one would already have failed there.
  let engine = buildEngine({ checkInvariants: false });
  const { catalog, calendar } = engine;
  let held: { state: GameState; revision: number } | null = null;
  /** The next twelve months as things stand, kept until the game changes. */
  let baseline: Forecast | null = null;
  const game = (): GameState => {
    if (!held) throw new Error('the forecast worker has no game');
    return held.state;
  };
  return {
    setStartingData(macro, industry, markets) {
      engine = buildEngine({ checkInvariants: false, assets: { macro, industry, markets } });
      held = null;
      baseline = null;
    },
    setGame(bytes, revision) {
      held = { state: engine.load(bytes), revision };
      baseline = null;
    },
    clearGame() {
      held = null;
      baseline = null;
    },
    revision: () => held?.revision ?? null,
    forecast: (request) => forecastView(catalog, calendar, game(), engine.forecast(game(), { months: request.months, scenario: request.scenario })),
    fan: (months) => fanView(calendar, engine.fan(game(), months)),
    previewImpact(patch) {
      const current = game();
      if (current.status !== 'active') return null;
      const copy = structuredClone(current);
      if (!engine.submitDecisions(copy, patch).ok) return null;
      baseline ??= engine.forecast(current, { months: IMPACT_MONTHS });
      return impactBetween(baseline, engine.forecast(copy, { months: IMPACT_MONTHS }));
    },
    rateRiskAhead: () => engine.rateRisk(game(), { dynamic: true }),
  };
}
