import { TableScroll } from '../components/TableScroll';
import { hedgesConfig, policiesConfig, rateRiskConfig, type ControlMode } from '@denovo/config';
import type { DecisionPatch, DecisionsView, RateRiskView } from '@denovo/sim';
import { Button, Figure, Figures, Panel, PointChart, SegmentedControl, TextField, cx, formatMoney, formatPercent } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { LimitsEffect } from '../components/LimitsEffect';
import { ModeControl } from '../components/ModeControl';
import { NumberField, asPercent, asReckoned, readPercent } from '../components/NumberField';
import { PolicyPanel, RuleStatus } from '../components/PolicyPanel';
import { SetAll } from '../components/SetAll';
import { askForecaster } from '../engine/forecast-client';
import type { RateRuleView } from '../engine/api';
import { change, rate, readWhole, scenarioName, scenarioPoints, share, termText } from '../figures';
import { HEDGE_NAMES, RATE_LINE_NAMES, rateRuleReason } from '../labels';
import { useGame } from '../state/game';
import { forecastResult } from '../forecast-result';
import { useAsk, useProjection } from '../state/use-ask';
import { useDecision, useDraft, useTopics, useWhoDecides, type ModePatch } from '../state/use-decision';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import { NOTED } from '../components/noted';

const TOPICS = {
  mode: 'Who decides interest-rate risk',
  hedgeRule: 'The hedging rule',
  rateRiskLimits: 'The board’s limits on interest-rate risk',
  depositAssumptions: 'What is assumed of deposits without a term',
} as const;

const HOUSE = policiesConfig.rateRisk.house;
const EVERY = policiesConfig.rateRisk.everyMonths;
const SWAP_SHORTEST = Math.max(hedgesConfig.instruments.payFixedSwap.shortestMonths, hedgesConfig.instruments.receiveFixedSwap.shortestMonths);
const SWAP_LONGEST = Math.min(hedgesConfig.instruments.payFixedSwap.longestMonths, hedgesConfig.instruments.receiveFixedSwap.longestMonths);
const every = EVERY === 3 ? 'quarter' : `${EVERY} months`;

interface Draft {
  readonly mode: ControlMode | null;
  readonly low: string | null;
  readonly high: string | null;
  readonly swap: string | null;
  /** The board's limits as typed, by the limit's id ("netInterestIncome.200"). */
  readonly limits: Readonly<Record<string, string>>;
  /** What is assumed of each kind of depositor, as typed, by its id. */
  readonly life: Readonly<Record<string, string>>;
  readonly rising: Readonly<Record<string, string>>;
  readonly falling: Readonly<Record<string, string>>;
}
const EMPTY: Draft = { mode: null, low: null, high: null, swap: null, limits: {}, life: {}, rising: {}, falling: {} };

const beta = (text: string): number | null => {
  const value = Number(text.trim());
  return text.trim() !== '' && Number.isFinite(value) && value >= 0 && value <= 1 ? value : null;
};

/** What the rule would do, in a sentence. */
function ruleSentence(rule: RateRuleView): string {
  const acts: string[] = [];
  if (rule.close.length > 0) acts.push(`close ${rule.close.length === 1 ? 'a swap' : `${rule.close.length} swaps`}`);
  if (rule.open) acts.push(`write a ${HEDGE_NAMES[rule.open.instrument].toLowerCase()} on ${formatMoney(rule.open.notional)} for ${termText(rule.open.termMonths)}`);
  if (acts.length === 0) return rule.judged ? 'Reviewed today, the rule would order nothing: the bank is inside every limit and its band.' : 'Reviewed today, the rule would order nothing: the limits are not judged while the bank has no more deposits than equity.';
  return `Reviewed today, the rule would ${acts.join(' and ')}. ${rateRuleReason(rule) ?? ''}`.trim();
}

function Editor({ view, decisions }: { readonly view: RateRiskView; readonly decisions: DecisionsView }) {
  const revision = useGame((s) => s.revision);
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'rateRiskLimits');
  const [reading, setReading] = useState<'assumed' | 'contract'>('assumed');
  const active = useGame((s) => s.shell?.status === 'active');
  const [asked, setAsked] = useState<{ revision: number; attempt: number } | null>(null);
  const who = useWhoDecides('rateRisk', decisions.modes, draft.mode);
  const { mode } = who;
  const policy = decisions.policies.rateRisk;

  // The rule.
  const lowText = draft.low ?? asPercent(policy.rule.hedgeBand.low);
  const highText = draft.high ?? asPercent(policy.rule.hedgeBand.high);
  const swapText = draft.swap ?? String(policy.rule.swapMonths);
  const low = readPercent(lowText, { min: 0, max: 100 });
  const high = readPercent(highText, { min: 0, max: 100 });
  const swap = readWhole(swapText);
  const inPolicy = mode === 'policy';
  const bandError = inPolicy && (low === null || high === null || low > high) ? 'Enter two shares from 0% to 100%, the first no more than the second.' : undefined;
  const swapError = inPolicy && (swap === null || swap < SWAP_SHORTEST || swap > SWAP_LONGEST) ? `Enter a term from ${SWAP_SHORTEST} to ${SWAP_LONGEST} months.` : undefined;

  // The limits and the assumptions are the board's, in every mode.
  const limitText = (limit: RateRiskView['limits'][number]) => draft.limits[limit.id] ?? asPercent(limit.limit);
  const limitOf = (limit: RateRiskView['limits'][number]) => readPercent(limitText(limit), { min: limit.lowest * 100, max: limit.highest * 100 });
  const limitError = view.limits.some((limit) => limitOf(limit) === null) ? 'Enter the most a move may take off, from 1% to 100%.' : undefined;
  const { assumptions } = view;
  const segments = assumptions.segments.filter((segment) => segment.balance > 0 || draft.life[segment.id] !== undefined);
  const lifeText = (s: (typeof segments)[number]) => draft.life[s.id] ?? asReckoned(s.lifeYears);
  const risingText = (s: (typeof segments)[number]) => draft.rising[s.id] ?? asReckoned(s.betaRising, 2);
  const fallingText = (s: (typeof segments)[number]) => draft.falling[s.id] ?? asReckoned(s.betaFalling, 2);
  const lifeOf = (s: (typeof segments)[number]) => {
    const value = Number(lifeText(s));
    return lifeText(s).trim() !== '' && Number.isFinite(value) && value >= assumptions.lifeYearsLowest && value <= assumptions.lifeYearsHighest ? value : null;
  };
  const assumedError = segments.some((s) => lifeOf(s) === null) ? `Enter how long deposits stay, from ${assumptions.lifeYearsLowest} to ${assumptions.lifeYearsHighest} years.` : segments.some((s) => beta(risingText(s)) === null || beta(fallingText(s)) === null) ? 'Enter the share of a move deposits are paid, from 0 to 1.' : undefined;
  const problem = bandError ?? swapError ?? limitError ?? assumedError ?? null;

  const patch = useMemo<DecisionPatch | null>(() => {
    const next: ModePatch & {
      rateRiskPolicy?: { hedgeBand?: { low?: number; high?: number }; swapMonths?: number };
      rateRiskLimits?: Record<string, Record<string, number>>;
      depositAssumptions?: { lifeYears?: Record<string, number>; betaRising?: Record<string, number>; betaFalling?: Record<string, number> };
    } = { ...who.patch };
    if (mode === 'policy' && low !== null && high !== null && swap !== null) {
      const band = { ...(Math.abs(low - policy.rule.hedgeBand.low) > 1e-9 ? { low } : {}), ...(Math.abs(high - policy.rule.hedgeBand.high) > 1e-9 ? { high } : {}) };
      const rule = { ...(Object.keys(band).length > 0 ? { hedgeBand: band } : {}), ...(swap !== policy.rule.swapMonths ? { swapMonths: swap } : {}) };
      if (Object.keys(rule).length > 0) next.rateRiskPolicy = rule;
    }
    const limits: Record<string, Record<string, number>> = {};
    for (const limit of view.limits) {
      const value = limitOf(limit);
      if (value !== null && Math.abs(value - limit.limit) > 1e-9) (limits[limit.measure] ??= {})[String(Math.round(limit.shock * 10_000))] = value;
    }
    if (Object.keys(limits).length > 0) next.rateRiskLimits = limits;
    const life: Record<string, number> = {};
    const rising: Record<string, number> = {};
    const falling: Record<string, number> = {};
    for (const s of segments) {
      const years = lifeOf(s);
      const up = beta(risingText(s));
      const down = beta(fallingText(s));
      if (years !== null && asReckoned(years) !== asReckoned(s.lifeYears)) life[s.id] = years;
      if (up !== null && asReckoned(up) !== asReckoned(s.betaRising)) rising[s.id] = up;
      if (down !== null && asReckoned(down) !== asReckoned(s.betaFalling)) falling[s.id] = down;
    }
    const assumed = { ...(Object.keys(life).length > 0 ? { lifeYears: life } : {}), ...(Object.keys(rising).length > 0 ? { betaRising: rising } : {}), ...(Object.keys(falling).length > 0 ? { betaFalling: falling } : {}) };
    if (Object.keys(assumed).length > 0) next.depositAssumptions = assumed;
    return Object.keys(next).length > 0 ? next : null;
    // The draft's parsed values are read from the draft, which is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, mode, who.patch, view.limits, assumptions.segments, policy.rule]);
  const decision = useDecision(patch, reset, { problem });

  // What the rule would order were the position reviewed now, on the settings as the draft would leave them. A forecast reviews no interest-rate risk, so this is the rule's preview.
  const ruleKey = mode === 'manual' || problem ? '' : `rule:${JSON.stringify(patch ?? {})}`;
  const rule = useAsk((engine) => engine.rateRule(patch ?? undefined), ruleKey);

  // Net interest income as the forecast has the bank grow: a forecast for each scenario, so only when asked for.
  const ahead = useProjection((at) => askForecaster(at, (worker) => worker.rateRiskAhead()), active && asked?.revision === revision ? String(asked.attempt) : '');
  const grown = ahead.value;

  const indicator = view.scenarios.find((scenario) => scenario.id === view.indicator.scenario);
  const gap = reading === 'assumed' ? view.gap : view.gapByContract;
  const lines = view.lines.filter((line) => Math.abs(line.amount) >= 0.5);
  const row = (line: RateRiskView['lines'][number]) => (reading === 'assumed' ? line.byBucket : line.byContract);
  const parallel = view.scenarios.filter((scenario) => scenario.kind === 'parallel');
  const yearAt = Math.max(0, view.horizons.indexOf(12));
  const modeNotes: Record<ControlMode, string> = {
    manual: 'No hedge is written or closed but those you order yourself, on Hedges. The bank is told when it stands outside a limit.',
    policy: `Each ${every} the bank’s position is reviewed. Outside a limit, your rule closes swaps that work against the bank or writes the swap that brings it back inside, and it keeps the share hedged inside your band.`,
    delegated: `Each ${every} the treasurer reviews the bank’s position and adds or removes plain swaps of ${termText(HOUSE.swapMonths)} to stay inside the board’s limits, hedging ${HOUSE.hedgeBand.low > 0 ? `at least ${share(HOUSE.hedgeBand.low)} of what is held at fixed rates and ` : ''}no more than ${share(HOUSE.hedgeBand.high)} of what there is to hedge.`,
  };
  const review = policy.nextReviewInMonths === 0 ? 'The position is reviewed in the coming month.' : `The next review is in ${policy.nextReviewInMonths} ${policy.nextReviewInMonths === 1 ? 'month' : 'months'}.`;
  const preview =
    mode !== 'manual' && rule.value?.after ? <LimitsEffect title="What the rule’s orders would do" note="The worse of a rise and a fall, as a share of each measure with rates unmoved: now, and with the orders filled." before={view.limits} after={rule.value.after} pending={rule.pending} /> : undefined;

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set interest-rate risk" preview={preview}>
      <Panel title="Where the bank stands">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Net interest income over the next 12 months, the balance sheet held as it is" value={formatMoney(view.base.income[yearAt] ?? 0)} />
            <Figure label={`${indicator ? scenarioName(indicator) : 'A rise of 1 point'} at once: what it does to that`} value={formatMoney(view.indicator.change, { signed: true })}>
              <span>{view.indicator.changeShare === null ? '' : change(view.indicator.changeShare)}</span>
            </Figure>
            <Figure label="Economic value of equity" value={formatMoney(view.base.value)}>
              <span>{`Equity by the books is ${formatMoney(view.equity)}`}</span>
            </Figure>
            <Figure label="Of its loans, reprice or come due within a year" value={share(view.indicator.loansWithinYear)} />
            <Figure label="Of everything that earns interest" value={share(view.indicator.assetsWithinYear)} />
            <Figure label="Of everything that costs interest" value={share(view.indicator.liabilitiesWithinYear)} />
            <Figure label="Of a move in rates, deposits that bear interest are taken to be paid" value={view.indicator.depositBeta.toFixed(2)} />
          </Figures>
          <p className={table.muted}>
            A bank whose assets reprice faster than what it owes earns more when rates rise and less when they fall; one that has lent long at fixed rates against deposits that reprice is the other way round. Net interest income shows what a move does to the next year or
            two; the economic value of equity, what it does to everything the bank holds and owes, worth today.
          </p>
        </div>
      </Panel>

      <ModeControl saved={who.saved} area="interest-rate risk" value={mode} notes={modeNotes} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic('mode')} />
      <PolicyPanel who={who} title="Your hedging rule">
        <div className={table.triple} onFocus={() => setTopic('hedgeRule')}>
          <NumberField label="Keep hedged at least" hint="Of what the bank holds at fixed rates, as far as the limits allow. Zero keeps no standing hedge." error={bandError} suffix="%" value={lowText} onChange={(low) => setDraft((d) => ({ ...d, low }))} />
          <NumberField label="Hedge no more than" hint="Of what there is to hedge, either way." suffix="%" value={highText} onChange={(high) => setDraft((d) => ({ ...d, high }))} />
          <NumberField label="Swaps the rule writes run for" error={swapError} suffix="months" inputMode="numeric" value={swapText} onChange={(swap) => setDraft((d) => ({ ...d, swap }))} />
        </div>
      </PolicyPanel>
      <RuleStatus>{mode === 'manual' ? null : rule.value ? `${ruleSentence(rule.value)} ${who.inForce ? review : ''}`.trim() : rule.pending ? 'Reading the bank’s position as a review would.' : null}</RuleStatus>

      <Panel
        title="The board’s limits"
        flush
        actions={
          <div className={table.bulk} onFocus={() => setTopic('rateRiskLimits')}>
            <SetAll label="Set every limit on interest-rate risk" placeholder="Set every limit" options={[{ value: 'house', label: 'As a bank opens with them' }]} onSet={() => setDraft((d) => ({ ...d, limits: Object.fromEntries(view.limits.map((limit) => [limit.id, asPercent(rateRiskConfig.limits[limit.measure][rateRiskConfig.limits.shocks.findIndex((shock) => Math.abs(shock - limit.shock) < 1e-9)]?.house ?? limit.limit)])) }))} />
          </div>
        }
      >
        <TableScroll label="Rate risk limits" onFocus={() => setTopic('rateRiskLimits')}>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">A move in rates of</th>
                <th scope="col" className={table.num}>
                  May take off no more than, %
                </th>
                <th scope="col" className={table.num}>
                  A rise would
                </th>
                <th scope="col" className={table.num}>
                  A fall would
                </th>
                <th scope="col">Standing</th>
              </tr>
            </thead>
            <tbody>
              {view.limits.map((limit) => {
                const points = Math.round(limit.shock * 100);
                const of = limit.measure === 'netInterestIncome' ? `net interest income over ${view.limitMonths} months` : 'the economic value of equity';
                return (
                  <tr key={limit.id}>
                    <th scope="row" className={table.lead}>{`${points} ${points === 1 ? 'point' : 'points'}, off ${of}`}</th>
                    <td className={table.num}>
                      <TextField numeric inputMode="decimal" className={table.rateInput} aria-label={`The most a move of ${points} ${points === 1 ? 'point' : 'points'} may take off ${of}, percent`} aria-invalid={limitOf(limit) === null ? true : undefined} value={limitText(limit)} onChange={(e) => setDraft((d) => ({ ...d, limits: { ...d.limits, [limit.id]: e.target.value } }))} />
                    </td>
                    <td className={table.num}>{change(limit.up)}</td>
                    <td className={table.num}>{change(limit.down)}</td>
                    <td className={limit.outside ? table.outside : undefined}>{!view.judged ? 'Not judged yet' : limit.outside ? 'Outside the limit' : 'Inside the limit'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          The limits are the board’s, and yours to set whoever decides interest-rate risk. Each is judged every month on the balance sheet held as it is, against a move at once and the same along the whole curve.{' '}
          {view.judged ? 'The bank is told in the month it goes outside one.' : 'They are not judged while the bank has no more deposits than equity, or no net interest income to lose.'}
        </p>
      </Panel>

      <Panel
        title="What a move in rates would do"
        flush
        actions={
          <Button onClick={() => setAsked({ revision, attempt: (asked?.attempt ?? 0) + 1 })} disabled={!active || ahead.pending || !!grown}>
            {!active ? 'Bank closed' : ahead.failed ? 'Forecast unavailable. Try again' : !ahead.pending && !grown ? 'Show as the forecast has the bank grow' : grown ? 'Shown as the forecast has it' : 'Forecasting each move'}
          </Button>
        }
      >
        <TableScroll label="Rate scenarios">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Rates</th>
                {view.horizons.map((months) => (
                  <th key={months} scope="col" className={table.num}>{`Net interest income, ${months} months`}</th>
                ))}
                <th scope="col" className={table.num}>
                  Economic value of equity
                </th>
                {grown
                  ? view.horizons.map((months) => (
                      <th key={months} scope="col" className={table.num}>{`As the forecast has it, ${months} months`}</th>
                    ))
                  : null}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" className={grown ? cx(table.wrap, table.prose) : undefined}>
                  Unmoved
                  {grown?.outcomes ? <div className={table.under}>Bank {forecastResult(grown.outcomes.base)}</div> : null}
                </th>
                {view.base.income.map((amount, h) => (
                  <td key={h} className={table.num}>
                    {formatMoney(amount)}
                  </td>
                ))}
                <td className={table.num}>{formatMoney(view.base.value)}</td>
                {grown
                  ? (grown.base.dynamic ?? []).map((amount, h) => (
                      <td key={h} className={table.num}>
                        {amount === null ? '—' : formatMoney(amount)}
                      </td>
                    ))
                  : null}
              </tr>
              {view.scenarios.map((scenario, at) => (
                <tr key={scenario.id}>
                  <th scope="row" className={grown ? cx(table.wrap, table.prose) : undefined}>
                    {scenarioName(scenario)}
                    {grown?.outcomes?.moved[at] ? <div className={table.under}>Bank {forecastResult(grown.outcomes.moved[at])}</div> : null}
                  </th>
                  {scenario.income.map((figure, h) => (
                    <td key={h} className={cx(table.num, table.figure)}>
                      {change(figure.changeShare)}
                      <span className={table.under}>{formatMoney(figure.change, { signed: true })}</span>
                    </td>
                  ))}
                  <td className={cx(table.num, table.figure)}>
                    {scenario.value ? change(scenario.value.changeShare) : 'No single move'}
                    {scenario.value ? <span className={table.under}>{formatMoney(scenario.value.change, { signed: true })}</span> : null}
                  </td>
                  {grown
                    ? (grown.scenarios[at]?.dynamic ?? []).map((figure, h) => (
                        <td key={h} className={cx(table.num, table.figure)}>
                          {figure === null ? '—' : change(figure.changeShare)}
                          {figure === null ? null : <span className={table.under}>{formatMoney(figure.change, { signed: true })}</span>}
                        </td>
                      ))
                    : null}
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          {grown ? 'A dash means one or both paths closed before the full period. Figures include the month of closure. ' : null}
          Each figure is the change from rates unmoved. The first columns hold the balance sheet as it is: what comes due is replaced by its like at the new rates. The forecast’s figures let the bank grow as its settings and its markets have it, on the consensus with the
          move laid over it; a forecast reviews no interest-rate risk, so it holds the bank’s hedges as they stand.
        </p>
      </Panel>
      <Panel title="A move along the whole curve">
        <PointChart
          label="What a move at once along the whole curve would do to net interest income and the economic value of equity"
          categories={parallel.map(scenarioPoints)}
          series={[
            { label: `Net interest income, ${view.horizons[yearAt] ?? 12} months`, slot: 0, values: parallel.map((scenario) => scenario.income[yearAt]?.changeShare ?? null) },
            { label: 'Economic value of equity', slot: 1, values: parallel.map((scenario) => scenario.value?.changeShare ?? null) },
          ]}
          format={(value) => formatPercent(value, { kind: 'ratio', decimals: 1, signed: true })}
          xHeader="Move, points"
          note="A move at once and the same along the whole curve, in points, against rates unmoved."
        />
      </Panel>

      <Panel title="Repricing gap" flush actions={<SegmentedControl label="How deposits without a term are placed" value={reading} onValueChange={setReading} options={[{ value: 'assumed', label: 'Deposits as assumed' }, { value: 'contract', label: 'By contract' }]} />}>
        <TableScroll label="Repricing buckets">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Reprices or comes due</th>
                {view.buckets.map((bucket) => (
                  <th key={bucket.id} scope="col" className={table.num}>
                    {bucket.label}
                  </th>
                ))}
                <th scope="col" className={table.num}>
                  All
                </th>
                <th scope="col" className={table.num}>
                  Rate
                </th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.id}>
                  <th scope="row">{RATE_LINE_NAMES[line.id]}</th>
                  {row(line).map((amount, b) => (
                    <td key={b} className={table.num}>
                      {Math.abs(amount) >= 0.5 ? formatMoney(amount) : ''}
                    </td>
                  ))}
                  <td className={table.num}>{formatMoney(line.amount)}</td>
                  <td className={table.num}>{rate(line.rate)}</td>
                </tr>
              ))}
              {(
                [
                  ['Assets', gap.assets],
                  ['Liabilities', gap.liabilities],
                  ['Gap', gap.gap],
                  ['Gap, added up', gap.cumulative],
                ] as const
              ).map(([name, values]) => (
                <tr key={name} className={table.sum}>
                  <th scope="row">{name}</th>
                  {values.map((amount, b) => (
                    <td key={b} className={table.num}>
                      {formatMoney(amount)}
                    </td>
                  ))}
                  <td className={table.num}>{name === 'Gap, added up' ? '' : formatMoney(values.reduce((sum, amount) => sum + amount, 0))}</td>
                  <td />
                </tr>
              ))}
              <tr className={table.sum}>
                <th scope="row">Added up, of assets</th>
                {gap.cumulativeShare.map((value, b) => (
                  <td key={b} className={table.num}>
                    {formatPercent(value, { kind: 'ratio', decimals: 0, signed: true })}
                  </td>
                ))}
                <td />
                <td />
              </tr>
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          What reprices or comes due in each span, assets less liabilities. By contract a deposit without a term can be repriced or withdrawn tomorrow; as assumed, it stays as long and is paid as much of a move as the table below has it. A swap’s two sides are shown at
          their notional, which is no balance of the bank’s and is left out of the sums of assets and liabilities. {formatMoney(view.notSensitive.assets)} of assets and {formatMoney(view.notSensitive.liabilities)} of liabilities answer to no rate.
        </p>
      </Panel>

      <Panel
        title="What is assumed of deposits without a term"
        flush
        actions={
          segments.length > 1 ? (
            <div className={table.bulk} onFocus={() => setTopic('depositAssumptions')}>
              <SetAll
                label="Set what is assumed of every kind of depositor"
                placeholder="Set every depositor"
                options={[{ value: 'house', label: 'As a bank opens assuming' }]}
                onSet={() => setDraft((d) => ({ ...d, life: Object.fromEntries(segments.map((s) => [s.id, String(Math.round(s.house.lifeYears * 100) / 100)])), rising: Object.fromEntries(segments.map((s) => [s.id, s.house.betaRising.toFixed(2)])), falling: Object.fromEntries(segments.map((s) => [s.id, s.house.betaFalling.toFixed(2)])) }))}
              />
            </div>
          ) : undefined
        }
      >
        {segments.length === 0 ? (
          <p className={table.note}>The bank holds no deposits without a term yet.</p>
        ) : (
          <TableScroll label="Deposit assumptions" onFocus={() => setTopic('depositAssumptions')}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Depositor</th>
                  <th scope="col" className={table.num}>
                    Without a term
                  </th>
                  <th scope="col" className={table.num}>
                    Stays, years
                  </th>
                  <th scope="col" className={table.num}>
                    Paid of a rise
                  </th>
                  <th scope="col" className={table.num}>
                    Paid of a fall
                  </th>
                </tr>
              </thead>
              <tbody>
                {segments.map((s) => (
                  <tr key={s.id}>
                    <th scope="row" className={table.lead}>
                      {s.name}
                      <div className={table.under}>{`A bank opens assuming ${Math.round(s.house.lifeYears * 10) / 10} years, ${s.house.betaRising.toFixed(2)} and ${s.house.betaFalling.toFixed(2)}`}</div>
                    </th>
                    <td className={table.num}>{formatMoney(s.balance)}</td>
                    <td className={table.num}>
                      <TextField numeric inputMode="decimal" className={table.tierInput} aria-label={`${s.name}: years deposits without a term are taken to stay`} aria-invalid={lifeOf(s) === null ? true : undefined} value={lifeText(s)} onChange={(e) => setDraft((d) => ({ ...d, life: { ...d.life, [s.id]: e.target.value } }))} />
                    </td>
                    <td className={table.num}>
                      <TextField numeric inputMode="decimal" className={table.tierInput} aria-label={`${s.name}: share of a rise in the policy rate its deposits are taken to be paid`} aria-invalid={beta(risingText(s)) === null ? true : undefined} value={risingText(s)} onChange={(e) => setDraft((d) => ({ ...d, rising: { ...d.rising, [s.id]: e.target.value } }))} />
                    </td>
                    <td className={table.num}>
                      <TextField numeric inputMode="decimal" className={table.tierInput} aria-label={`${s.name}: share of a fall in the policy rate its deposits are taken to be paid`} aria-invalid={beta(fallingText(s)) === null ? true : undefined} value={fallingText(s)} onChange={(e) => setDraft((d) => ({ ...d, falling: { ...d.falling, [s.id]: e.target.value } }))} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        )}
        <div className={table.noteBlock}>
          <Figures className={NOTED}>
            <Figure label="Beta assumed of deposits that bear interest" value={assumptions.assumedBeta.toFixed(2)}>
              <span className={assumptions.betaOff ? table.outside : undefined}>{assumptions.realizedBeta === null ? 'The policy rate has not moved enough to set a beta beside it' : `Since the policy rate last turned they have been paid ${assumptions.realizedBeta.toFixed(2)} of its move${assumptions.betaOff ? ': further off than a supervisor would let stand' : ''}`}</span>
            </Figure>
            <Figure label="Of deposits without a term, taken to leave within a year" value={share(assumptions.assumedDecay)}>
              <span className={assumptions.decayOff ? table.outside : undefined}>{assumptions.realizedDecay === null ? 'Not a year of withdrawals to set beside it yet' : `Over the last year ${share(assumptions.realizedDecay)} was withdrawn${assumptions.decayOff ? ': further off than a supervisor would let stand' : ''}`}</span>
            </Figure>
            <Figure label="Money that came for the rate" value={formatMoney(assumptions.rateMoney.balance)}>
              <span>{`Taken to stay ${Math.round(assumptions.rateMoney.lifeYears * 10) / 10} years and to be paid ${assumptions.rateMoney.betaRising.toFixed(2)} of a rise, whoever holds it`}</span>
            </Figure>
          </Figures>
        </div>
        <p className={table.note}>
          A deposit without a term has no date on it: how long it stays and how much of a move in rates it is paid are assumptions, and both measures rest on them. Longer lives and lower betas make deposits worth more and the bank look safer against a rise. They are yours
          to set whoever decides interest-rate risk; the bank is told when its deposits stop behaving as assumed. What is left after {termText(assumptions.longestMonths)} is taken to leave then.
        </p>
      </Panel>
    </DecisionPage>
  );
}

export function RateRiskScreen() {
  const view = useView((engine) => engine.rateRisk(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && decisions ? <Editor view={view} decisions={decisions} /> : null;
}
