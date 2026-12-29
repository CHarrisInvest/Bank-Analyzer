import { TableScroll } from '../components/TableScroll';
import { liquidityConfig, type LiquidityLimit, type RunTerm } from '@denovo/config';
import type { DecisionPatch, DecisionsView, FundingView, RunsView } from '@denovo/sim';
import { Figure, Figures, Panel, TextField, cx, formatMoney, formatMoneyFull, formatMultiple, formatNumber } from '@denovo/ui';
import { useMemo } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { asPercent, readPercent } from '../components/NumberField';
import { SetAll } from '../components/SetAll';
import { limitMeasureOf, share, shareOrNone } from '../figures';
import { useDecision, useDraft } from '../state/use-decision';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import { NOTED } from '../components/noted';

/** The board's limits (08 §7.2): what each is a limit on, and how the bank's standing against it is said. */
const LIMITS: Record<LiquidityLimit, { readonly name: string; readonly asks: string }> = {
  liquidity: { name: 'Liquid assets, of assets', asks: 'At least' },
  loansToDeposits: { name: 'Loans, of deposits', asks: 'At most' },
  wholesale: { name: 'Wholesale funding, of liabilities', asks: 'At most' },
  brokered: { name: 'Brokered deposits, of deposits', asks: 'At most' },
  survivalDays: { name: 'Days the bank would last in its stress scenario', asks: 'At least' },
  concentration: { name: 'Deposits with the two kinds of depositor that hold the largest accounts', asks: 'At most' },
};

/** What depositors weigh (08 §8), as each term of the run score is named, and what its measure is a share of. */
const TERMS: Record<RunTerm, { readonly name: string; readonly of: string }> = {
  uninsured: { name: 'Deposits over the insurance limit that nothing secures', of: 'of deposits' },
  capital: { name: 'How far equity stands under what depositors take for sound', of: 'of the way to none' },
  allIn: { name: 'What unrealized losses take beyond that, where deposits are uninsured', of: 'of the way to none' },
  losses: { name: 'A year’s losses against equity', of: 'of what alarms them in full' },
  contagion: { name: 'Alarm among depositors everywhere, at a bank like those run on', of: 'of the most' },
  concentration: { name: 'How large the bank’s accounts are', of: 'of the largest counted' },
  stickiness: { name: 'Deposits that came with a relationship, not for the rate', of: 'of deposits' },
  insured: { name: 'Deposits that are insured or secured', of: 'of deposits' },
  rating: { name: 'Credit rating and recent downgrades', of: 'of exposed deposits, weighted' },
  cushion: { name: 'Capital to spare, with every mark counted', of: 'of what steadies them in full' },
};

const STANDING: Record<RunsView['standing'], string> = {
  calm: 'Depositors are calm',
  uneasy: 'Depositors are uneasy',
  atRisk: 'A run may begin',
  running: 'Depositors are running',
};

/** By limit: what is typed here and not yet applied. */
type Draft = Readonly<Partial<Record<LiquidityLimit, string>>>;
const EMPTY: Draft = {};

function Editor({ decisions, funding, runs }: { readonly decisions: DecisionsView; readonly funding: FundingView; readonly runs: RunsView }) {
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const { measures, survival } = funding;
  const days = (limit: FundingView['limits'][number]) => limit.id === 'survivalDays';
  const textOf = (limit: FundingView['limits'][number]) => draft[limit.id] ?? (days(limit) ? String(Math.round(limit.limit)) : asPercent(limit.limit));
  const read = (limit: FundingView['limits'][number]): number | null => {
    const text = textOf(limit);
    if (days(limit)) return /^\d+$/.test(text.trim()) && Number(text) >= limit.lowest && Number(text) <= limit.highest ? Number(text) : null;
    return readPercent(text, { min: limit.lowest * 100, max: limit.highest * 100 });
  };
  const bad = funding.limits.find((limit) => read(limit) === null);
  const problem = bad ? `${LIMITS[bad.id].name}: enter ${days(bad) ? `from ${bad.lowest} to ${bad.highest} days` : `from ${asPercent(bad.lowest)}% to ${asPercent(bad.highest)}%`}.` : null;
  const patch = useMemo<DecisionPatch | null>(() => {
    const changed = Object.fromEntries(
      funding.limits.flatMap((limit) => {
        const value = read(limit);
        return value !== null && Math.abs(value - limit.limit) > 1e-9 ? [[limit.id, value]] : [];
      }),
    );
    return Object.keys(changed).length > 0 ? { liquidityLimits: changed } : null;
    // `read` reads the draft and the limits, which are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, funding.limits]);
  const decision = useDecision(patch, reset, { problem });
  const stands = (limit: FundingView['limits'][number]) => {
    const value = limitMeasureOf(limit, measures);
    return value === null ? 'Nothing to measure yet' : days(limit) ? `${Math.round(value)}${survival.outlasts ? ' or more' : ''} days` : share(value);
  };
  const binds = decisions.modes.funding !== 'manual';
  const others = runs.otherBanks;

  return (
    <DecisionPage topic="liquidityLimits" topicLabel="The board’s limits on liquidity" {...decision} applyLabel="Set the limits">
      <Panel title="Liquidity">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Liquid assets: cash, and securities nothing is pledged against" value={formatMoney(measures.liquidAssets)} title={formatMoneyFull(measures.liquidAssets)}>
              <span>{`${shareOrNone(measures.liquidityRatio)} of assets`}</span>
            </Figure>
            <Figure label="Cash, of assets" value={shareOrNone(measures.cashShareOfAssets, 1)} />
            <Figure label="Loans, of deposits" value={shareOrNone(measures.loansToDeposits)} />
            <Figure label="Wholesale funding: what is borrowed, and deposits raised in Treasury" value={formatMoney(measures.wholesaleFunding)}>
              <span>{measures.wholesaleShare === null ? '' : `${share(measures.wholesaleShare)} of liabilities`}</span>
            </Figure>
            <Figure label="Brokered deposits" value={formatMoney(measures.brokered)}>
              <span>{measures.brokeredShare === null ? '' : `${share(measures.brokeredShare)} of deposits`}</span>
            </Figure>
            <Figure label="Deposits over the insurance limit" value={formatMoney(measures.uninsured)}>
              <span>{measures.uninsuredShare === null ? '' : `${share(measures.uninsuredShare)} of deposits`}</span>
            </Figure>
            <Figure label="What the Home Loan Bank and the discount window would still lend" value={formatMoney(measures.securedRoom)} />
            <Figure label="Liquidity coverage ratio, a rough estimate" value={measures.liquidityCoverage === null ? 'Nothing to measure yet' : formatMultiple(measures.liquidityCoverage)}>
              <span>{`Net stable funding ratio ${measures.stableFunding === null ? 'not measured yet' : formatMultiple(measures.stableFunding)}; neither applies to a bank under $100 billion`}</span>
            </Figure>
          </Figures>
        </div>
      </Panel>
      <Panel
        title="The board’s limits"
        flush
        actions={
          <div className={table.bulk}>
            <SetAll label="Set every limit on liquidity" placeholder="Set every limit" options={[{ value: 'house', label: 'As a bank opens with them' }]} onSet={() => setDraft(Object.fromEntries(funding.limits.map((limit) => [limit.id, days(limit) ? String(liquidityConfig.limits[limit.id].house) : asPercent(liquidityConfig.limits[limit.id].house)])))} />
          </div>
        }
      >
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Limit</th>
                <th scope="col" className={table.num}>
                  The bank stands at
                </th>
                <th scope="col" className={table.num}>
                  The board asks for
                </th>
                <th scope="col">Standing</th>
              </tr>
            </thead>
            <tbody>
              {funding.limits.map((limit) => {
                const label = LIMITS[limit.id];
                const invalid = read(limit) === null;
                return (
                  <tr key={limit.id}>
                    <th scope="row" className={table.lead}>
                      {label.name}
                    </th>
                    <td className={table.num}>{stands(limit)}</td>
                    <td className={cx(table.num, table.figure)}>
                      <TextField
                        numeric
                        inputMode={days(limit) ? 'numeric' : 'decimal'}
                        suffix={days(limit) ? 'days' : '%'}
                        className={table.bulkInput}
                        aria-label={`${label.name}: ${label.asks.toLowerCase()}`}
                        aria-invalid={invalid ? true : undefined}
                        value={textOf(limit)}
                        onChange={(e) => setDraft((d) => ({ ...d, [limit.id]: e.target.value }))}
                      />
                      <span className={table.under}>{label.asks}</span>
                    </td>
                    <td className={limit.breached ? table.outside : undefined}>{limit.value === null ? 'Not judged while deposits are no more than equity' : limit.breached ? 'Outside the limit' : 'Inside the limit'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          The limits are the board’s, and yours to set whoever decides funding. The bank is told in the month it goes outside one.{' '}
          {binds
            ? 'Funding is not run by hand, so the bank lends no further than the limits on liquid assets and wholesale funding leave, and the funding rule raises money for a term to bring liquid assets and the days of survival back inside theirs.'
            : 'Funding is run by hand, so no limit holds the bank’s lending back: staying inside them is yours to see to.'}
        </p>
      </Panel>
      <Panel title="The stress scenario">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Days the bank would last" value={survival.outlasts ? `${Math.round(survival.days)} or more: it outlasts the scenario` : String(Math.round(survival.days))} />
            <Figure label="What leaves in the first month" value={formatMoney(survival.firstMonthOutflow)} />
            <Figure label="What the bank could draw on" value={formatMoney(survival.sources)} />
          </Figures>
          <p className={table.muted}>The scenario is a run on the bank with its lenders as they would then be. What it takes and what can be raised in time are set out with the contingency plan, in Treasury.</p>
        </div>
      </Panel>
      <Panel title="How depositors read the bank" flush>
        <div className={table.noteBlock}>
          <Figures className={NOTED}>
            <Figure label="Run score, as last month closed" value={runs.score.toFixed(2)}>
              <span>{`${STANDING[runs.standing]}. They grow uneasy at ${runs.watch}, a run may begin from ${runs.threshold} and is certain at ${runs.certain}`}</span>
            </Figure>
            <Figure label="Chance that a run begins in the coming month" value={share(runs.chance)} />
            <Figure label="What a run could reach" value={formatMoney(runs.exposed)}>
              <span>{`The worst would take ${formatMoney(runs.worstFirstMonth)} in its first month`}</span>
            </Figure>
            <Figure label="Equity to assets, by the books" value={share(runs.traits.equityToAssets, 1)}>
              <span>{`${share(runs.traits.equityAllInToAssets, 1)} with every mark counted`}</span>
            </Figure>
            {runs.run ? (
              <Figure label={`The run, ${runs.run.months} ${runs.run.months === 1 ? 'month' : 'months'} in`} value={`${formatMoney(runs.run.fledInRun)} gone`}>
                <span>{`${formatMoney(runs.run.fledLastMonth)} last month; ${share(runs.run.rate)} of what is uninsured leaves this month`}</span>
              </Figure>
            ) : null}
          </Figures>
        </div>
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">What depositors weigh</th>
                <th scope="col" className={table.num}>
                  Where the bank stands
                </th>
                <th scope="col" className={table.num}>
                  Adds to the score
                </th>
              </tr>
            </thead>
            <tbody>
              {runs.terms.map((term) => (
                <tr key={term.id}>
                  <th scope="row" className={table.lead}>
                    {TERMS[term.id].name}
                    <div className={table.under}>{term.steadies ? 'Steadies them' : 'Alarms them'}</div>
                  </th>
                  <td className={table.num}>{`${share(term.measure)} ${TERMS[term.id].of}`}</td>
                  <td className={table.num}>{formatNumber(term.adds, { decimals: 2, signed: true })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          Depositors read the bank’s capital when it reports, each quarter’s end; the rest month by month. Over the level at which a run may begin, one begins by chance, more likely the higher the score. A run takes a share of what is over the insurance limit in its
          first month, half as much in each month after, and a little of what is insured; money that came for the rate goes first. It ends when depositors are calm again.
        </p>
      </Panel>
      <Panel title="Depositors everywhere">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Alarm among depositors" value={share(runs.alarm)}>
              <span>{runs.facility.open ? `The Federal Reserve’s emergency facility is open for ${runs.facility.monthsLeft} more ${runs.facility.monthsLeft === 1 ? 'month' : 'months'}: alarm reaches no bank’s depositors while it is` : 'No emergency facility is open'}</span>
            </Figure>
            {others ? (
              <>
                <Figure label="Other banks being run on" value={formatNumber(others.running)}>
                  <span>{others.running > 0 ? `Holding ${formatMoney(others.runningDeposits)} of deposits; ${formatMoney(others.fled)} left them last month` : `Of ${formatNumber(others.banks)}`}</span>
                </Figure>
                <Figure label="Whose depositors are uneasy" value={formatNumber(others.uneasy)} />
                <Figure label="Kept open on emergency borrowing" value={formatNumber(others.onEmergency)}>
                  <span>{others.onEmergency > 0 ? `Owing ${formatMoney(others.emergencyOwed)}` : ''}</span>
                </Figure>
              </>
            ) : null}
          </Figures>
          <p className={table.muted}>
            Runs at large banks, and strain in credit markets, alarm depositors everywhere for a few months. The alarm reaches a bank as far as it is like those run on: much of its money uninsured, and losses on its securities. The banks being run on are listed under
            Industry.
          </p>
        </div>
      </Panel>
    </DecisionPage>
  );
}

export function LiquidityScreen() {
  const decisions = useView((engine) => engine.decisions(), []);
  const funding = useView((engine) => engine.funding(), []);
  const runs = useView((engine) => engine.runs(), []);
  return decisions && funding && runs ? <Editor decisions={decisions} funding={funding} runs={runs} /> : null;
}
