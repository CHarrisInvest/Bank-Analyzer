/**
 * Treasury > ALCO summary (09_securities_alm_irr.md §7): the one page an asset and liability
 * committee reads each month. Everything on it is decided on another screen, which each part
 * links to.
 */
import { TableScroll } from '../components/TableScroll';
import type { DecisionArea } from '@denovo/config';
import type { Alert, DecisionsView, DepositsView, FundingView, HedgesView, RateRiskView, RunsView, SecuritiesView } from '@denovo/sim';
import { Figure, Figures, Panel, cx, formatMoney, formatMultiple, formatShareSet } from '@denovo/ui';
import { ChangeList } from '../components/ChangeList';
import { rateLimitName } from '../components/LimitsEffect';
import { change, gainOrLoss, limitMeasureOf, rate, scenarioName, share, shareOrNone } from '../figures';
import { alertText, AREA_NAMES, MODE_NAMES, monthName, SECURITY_SECTOR_NAMES } from '../labels';
import { useGame } from '../state/game';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import styles from './Markets.module.css';
import { NOTED } from '../components/noted';

const AREAS: readonly { readonly area: DecisionArea; readonly href: string }[] = [
  { area: 'depositPricing', href: '#/play/deposits/rates' },
  { area: 'funding', href: '#/play/treasury/funding' },
  { area: 'securities', href: '#/play/treasury/securities' },
  { area: 'rateRisk', href: '#/play/treasury/rate-risk' },
];
const TREASURY: readonly DecisionArea[] = AREAS.map((entry) => entry.area);

/** The alerts a committee of the treasury answers for. */
const ALERTS: readonly Alert['kind'][] = [
  'borrowedFunds',
  'securitiesSoldForCash',
  'cashBelowMinimum',
  'brokeredRefused',
  'depositsUnsecured',
  'depositRatesCapped',
  'depositsForRate',
  'moneyFundsDrawing',
  'advanceRefused',
  'fedFundsLinesCut',
  'discountWindowUsed',
  'collateralShort',
  'liquidityLimitBreached',
  'heldToMaturityTainted',
  'investmentPolicyBreached',
  'unrealizedLossesLarge',
  'rateRiskLimitBreached',
  'rateAssumptionOff',
  'hedgeRefused',
  'hedgesBeyondHedged',
  'runRiskElevated',
  'depositRun',
  'depositRunEnded',
  'banksRunOn',
  'emergencyFacilityOpened',
  'netInterestNegative',
];

const LIQUIDITY_NAMES: Record<FundingView['limits'][number]['id'], string> = {
  liquidity: 'Liquid assets, of assets: at least',
  loansToDeposits: 'Loans, of deposits: at most',
  wholesale: 'Wholesale funding, of liabilities: at most',
  brokered: 'Brokered deposits, of deposits: at most',
  survivalDays: 'Days of survival in the stress scenario: at least',
  concentration: 'Deposits with the largest depositors: at most',
};
const STANDING: Record<RunsView['standing'], string> = { calm: 'Depositors are calm', uneasy: 'Depositors are uneasy', atRisk: 'A run may begin', running: 'Depositors are running' };

interface Views {
  readonly decisions: DecisionsView;
  readonly deposits: DepositsView;
  readonly funding: FundingView;
  readonly securities: SecuritiesView;
  readonly risk: RateRiskView;
  readonly hedges: HedgesView;
  readonly runs: RunsView;
}

function Summary({ decisions, deposits, funding, securities, risk, hedges, runs }: Views) {
  const shell = useGame((s) => s.shell);
  if (!shell) return null;
  const { measures, survival } = funding;
  const { totals, allIn } = securities;
  const unrealized = totals.availableForSale.unrealized + totals.heldToMaturity.unrealized;
  const outside = { liquidity: funding.limits.filter((limit) => limit.breached).length, investment: securities.policy.limits.filter((limit) => limit.breached).length, rates: risk.limits.filter((limit) => limit.outside).length };
  const indicator = risk.scenarios.find((scenario) => scenario.id === risk.indicator.scenario);
  const alerts = shell.alerts.filter((alert) => ALERTS.includes(alert.kind));
  const changes = shell.changes.filter((entry) => entry.mode !== 'manual' && TREASURY.includes(entry.area as DecisionArea));
  // Selling everything available for sale and buying new issues of the same time to run (09 §7).
  const forSale = securities.lots.filter((lot) => lot.designation === 'afs');
  const realized = forSale.reduce((sum, lot) => sum + lot.unrealized, 0);
  const more = forSale.reduce((sum, lot) => sum + lot.marketValue * lot.marketYield - lot.par * lot.coupon, 0);
  const days = (value: number | null) => (value === null ? 'Not judged yet' : `${Math.round(value)}${survival.outlasts ? ' or more' : ''} days`);
  const standing = (breached: boolean, judged = true) => (!judged ? 'Not judged yet' : breached ? 'Outside the limit' : 'Inside');

  return (
    <div className={styles.page}>
      <Panel title={shell.lastMonth ? `For the committee, after ${monthName(shell.lastMonth.month)}` : 'For the committee, at opening'}>
        <Figures className={NOTED}>
          <Figure label="Liquid assets" value={formatMoney(measures.liquidAssets)}>
            <span>{`${shareOrNone(measures.liquidityRatio)} of assets; the bank would last ${days(survival.days)} of its stress scenario`}</span>
          </Figure>
          <Figure label="Wholesale funding" value={formatMoney(measures.wholesaleFunding)}>
            <span>{measures.wholesaleShare === null ? '' : `${share(measures.wholesaleShare)} of liabilities; loans are ${shareOrNone(measures.loansToDeposits)} of deposits`}</span>
          </Figure>
          <Figure label="Deposits" value={formatMoney(deposits.total)}>
            <span>{`Those that bear interest cost ${rate(deposits.betas.costInterestBearing)}; ${shareOrNone(deposits.uninsuredShare)} is over the insurance limit`}</span>
          </Figure>
          <Figure label="Securities, at market value" value={formatMoney(totals.marketValue)}>
            <span>{`Paying ${rate(totals.bookYield)}, duration ${totals.durationYears.toFixed(1)} years, a ${gainOrLoss(unrealized)} unrealized`}</span>
          </Figure>
          <Figure label="Tangible equity to assets, with every mark counted" value={allIn ? share(allIn.tangibleEquityAllInRatio, 1) : 'After the first month'}>
            <span>{allIn ? `${share(allIn.tangibleEquityRatio, 1)} by the books` : ''}</span>
          </Figure>
          <Figure label={`${indicator ? scenarioName(indicator) : 'A rise of 1 point'} at once: a year’s net interest income`} value={change(risk.indicator.changeShare) || 'Nothing to measure yet'}>
            <span>{`${share(risk.indicator.loansWithinYear)} of loans reprice within a year; deposits are taken to be paid ${risk.indicator.depositBeta.toFixed(2)} of a move`}</span>
          </Figure>
          <Figure label="Hedges" value={formatMoney(hedges.totals.notional)}>
            <span>{hedges.hedges.length === 0 ? 'None held' : `Worth ${formatMoney(hedges.totals.value, { signed: true })}; ${formatMoney(hedges.totals.yearAtTodaysRates, { signed: true })} a year at today’s rates`}</span>
          </Figure>
          <Figure label="Run score" value={runs.score.toFixed(2)}>
            <span>{`${STANDING[runs.standing]}; a run may begin from ${runs.threshold}`}</span>
          </Figure>
        </Figures>
      </Panel>

      <Panel title="Alerts">
        {alerts.length === 0 ? (
          <p className={table.muted}>Nothing of the treasury’s was flagged last month.</p>
        ) : (
          <ul className={table.plainText}>
            {alerts.map((alert, i) => (
              <li key={i}>{alertText(alert)}</li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="The board’s limits" flush>
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Limit</th>
                <th scope="col" className={table.num}>
                  The bank stands at
                </th>
                <th scope="col" className={table.num}>
                  The board’s limit
                </th>
                <th scope="col">Standing</th>
              </tr>
            </thead>
            <tbody>
              {funding.limits.map((limit) => (
                <tr key={limit.id}>
                  <th scope="row">{LIQUIDITY_NAMES[limit.id]}</th>
                  <td className={table.num}>{limit.id === 'survivalDays' ? days(limit.value) : shareOrNone(limitMeasureOf(limit, measures))}</td>
                  <td className={table.num}>{limit.id === 'survivalDays' ? `${Math.round(limit.limit)} days` : formatShareSet(limit.limit)}</td>
                  <td className={limit.breached ? table.outside : undefined}>{standing(limit.breached, limit.value !== null)}</td>
                </tr>
              ))}
              {securities.policy.limits.map((limit) => (
                <tr key={limit.id}>
                  <th scope="row">{limit.id === 'duration' ? 'Duration of the securities portfolio: at most' : `${SECURITY_SECTOR_NAMES[limit.id.slice('sector.'.length) as keyof typeof SECURITY_SECTOR_NAMES]}, of the portfolio: at most`}</th>
                  <td className={table.num}>{limit.id === 'duration' ? `${limit.value.toFixed(1)} years` : share(limit.value)}</td>
                  <td className={table.num}>{limit.id === 'duration' ? `${limit.limit} years` : formatShareSet(limit.limit)}</td>
                  <td className={limit.breached ? table.outside : undefined}>{standing(limit.breached)}</td>
                </tr>
              ))}
              {risk.limits.map((limit) => (
                <tr key={limit.id}>
                  <th scope="row">{`${rateLimitName(limit)}: may take off no more than`}</th>
                  <td className={table.num}>{change(limit.worst)}</td>
                  <td className={table.num}>{formatShareSet(limit.limit)}</td>
                  <td className={limit.outside ? table.outside : undefined}>{standing(limit.outside, risk.judged)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          {outside.liquidity + outside.investment + outside.rates === 0 ? 'The bank is inside every limit.' : `The bank is outside ${outside.liquidity + outside.investment + outside.rates} of them.`} The limits on liquidity are set under{' '}
          <a href="#/play/bank/liquidity">Bank, Liquidity</a>, the investment policy under <a href="#/play/treasury/securities">Securities</a>, and the limits on interest-rate risk under <a href="#/play/treasury/rate-risk">Interest-rate risk</a>.
        </p>
      </Panel>

      <Panel title="Who decides" flush>
        <TableScroll>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Area</th>
                <th scope="col">Decided by</th>
              </tr>
            </thead>
            <tbody>
              {AREAS.map(({ area, href }) => (
                <tr key={area}>
                  <th scope="row">
                    <a href={href}>{AREA_NAMES[area]}</a>
                  </th>
                  <td>{decisions.modes[area] === 'manual' ? 'You, by hand' : decisions.modes[area] === 'policy' ? 'Your policy' : `A department head (${MODE_NAMES.delegated.toLowerCase()})`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
      <Panel title={shell.lastMonth ? `Done for the treasury in ${monthName(shell.lastMonth.month)}` : 'Done for the treasury'}>
        <ChangeList changes={changes} emptyText={shell.lastMonth ? 'The treasury’s policies and department heads changed nothing last month.' : 'After each month, this lists what the treasury’s policies and department heads did.'} />
      </Panel>

      <Panel title="Selling the securities for sale and buying again">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Sold today, they would realize" value={gainOrLoss(realized)} />
            <Figure label="What they fetch, in new issues, would earn more a year" value={formatMoney(more, { signed: true })} />
            <Figure label="The loss is earned back in" value={realized >= -0.5 ? 'No loss to earn back' : more > 0.5 ? `${(-realized / more).toFixed(1)} years` : 'Never'} />
            <Figure label="Liquidity coverage and stable funding, rough estimates" value={measures.liquidityCoverage === null ? 'Nothing to measure yet' : formatMultiple(measures.liquidityCoverage)}>
              <span>{measures.stableFunding === null ? '' : `and ${formatMultiple(measures.stableFunding)}`}</span>
            </Figure>
          </Figures>
          <p className={table.muted}>
            A loss realized comes off income and regulatory capital at once; left unrealized, the rules leave it out and depositors do not. Class by class, the same sum is under <a href="#/play/treasury/securities">Securities</a>.
          </p>
        </div>
      </Panel>
    </div>
  );
}

export function AlcoScreen() {
  const decisions = useView((engine) => engine.decisions(), []);
  const deposits = useView((engine) => engine.deposits(), []);
  const funding = useView((engine) => engine.funding(), []);
  const securities = useView((engine) => engine.securities(), []);
  const risk = useView((engine) => engine.rateRisk(), []);
  const hedges = useView((engine) => engine.hedges(), []);
  const runs = useView((engine) => engine.runs(), []);
  return decisions && deposits && funding && securities && risk && hedges && runs ? <Summary decisions={decisions} deposits={deposits} funding={funding} securities={securities} risk={risk} hedges={hedges} runs={runs} /> : null;
}
