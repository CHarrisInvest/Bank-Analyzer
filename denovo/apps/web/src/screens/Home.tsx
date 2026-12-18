import { Briefing } from './corporate/Briefing';
import type { HomeView, MonthPoint } from '@denovo/sim';
import { Delta, Figure, Figures, Panel, Sparkline, cx, formatMoney, formatMoneyFull, formatPercent } from '@denovo/ui';
import { ChangeList } from '../components/ChangeList';
import { alertText, monthName, monthShort } from '../labels';
import { useGame } from '../state/game';
import { useView } from '../state/use-view';
import styles from './Home.module.css';
import { PlanStanding, PostMortem } from './PlanStanding';

const SPARK_MONTHS = 12;

const money = (value: number) => formatMoney(value);
const ratio = (value: number | null) => formatPercent(value, { kind: 'ratio' });

function Trend({ history, pick, baseline, format = formatMoneyFull }: { format?: (value: number) => string; history: readonly MonthPoint[]; pick: (p: MonthPoint) => number | null; baseline?: number }) {
  const values = history.slice(-SPARK_MONTHS).map(pick);
  if (history.length === 1) return <span>First month</span>;
  if (values.filter(value => value !== null).length < 2) return <span>Too little history</span>;
  const points = history.slice(-SPARK_MONTHS).map((month, index) => {
    const value = values[index];
    return `${monthShort(month.month)} ${value === null || value === undefined ? 'unavailable' : format(value)}`;
  });
  return <Sparkline label={points.join(', ')} values={values} {...(baseline === undefined ? {} : { baseline })} />;
}

/** A balance with its change over the month and its recent path. */
function Balance({ label, history, pick }: { readonly label: string; readonly history: readonly MonthPoint[]; readonly pick: (p: MonthPoint) => number }) {
  const last = history[history.length - 1];
  const before = history[history.length - 2];
  if (!last) return null;
  const value = pick(last);
  const change = before ? value - pick(before) : null;
  return (
    <Figure label={label} value={formatMoney(value)} title={formatMoneyFull(value)}>
      {change !== null ? <Delta value={change} text={formatMoney(change, { signed: true })} good="none" /> : null}
      <Trend history={history} pick={pick} />
    </Figure>
  );
}

function Opening({ view }: { readonly view: HomeView }) {
  const shell = useGame((s) => s.shell);
  if (!shell) return null;
  return (
    <div className={styles.opening}>
      <Panel title="Opening position">
        <p className={styles.lead}>
          {shell.bankName} opens in {shell.countyName ? `${shell.countyName}, ${shell.homeState}` : shell.homeState} with cash at the Federal Reserve after startup costs and the first office investment. Capital funds the bank until it gathers deposits. Lending puts that cash to work and adds credit risk.
        </p>
        <Figures>
          <Figure label="Capital raised" value={formatMoney(view.opening.capitalRaised)} title={formatMoneyFull(view.opening.capitalRaised)} />
          <Figure label="Costs before opening" value={formatMoney(view.opening.preOpeningCosts)} title={formatMoneyFull(view.opening.preOpeningCosts)} />
          <Figure label="Equity at opening" value={formatMoney(view.opening.equity)} title={formatMoneyFull(view.opening.equity)} />
          <Figure label="Cash" value={formatMoney(view.opening.cash)} title={formatMoneyFull(view.opening.cash)} />
        </Figures>
      </Panel>
      <Panel title="Before the first month">
        <ol className={styles.steps}>
          <li>
            <a href="#/play/deposits/rates">Deposits</a> shows the rates the bank will pay. Higher rates gather balances faster and cost more.
          </li>
          <li>
            <a href="#/play/lending/pricing">Lending</a> sets how the bank prices loans against other lenders and how selective it is.
          </li>
          <li>
            <a href="#/play/treasury/securities">Treasury</a> decides how much cash is kept and what the rest is invested in.
          </li>
          <li>
            <a href="#/play/delegation">Delegation</a> sets which of these you decide yourself and which run by rule.
          </li>
        </ol>
        <p className={styles.note}>Continue plays {monthName(shell.month)}. Every setting can be changed again next month.</p>
      </Panel>
    </div>
  );
}

export function HomeScreen() {
  const shell = useGame((s) => s.shell);
  const view = useView((engine) => engine.home(), []);
  const plan = useView((engine) => engine.plan(), []);
  const postMortem = useView(async (engine) => ({ view: await engine.postMortem() }), []);
  if (!shell || !view) return null;
  const { history } = view;
  const last = history[history.length - 1];
  if (!last) return <Opening view={view} />;
  const before = history[history.length - 2];
  const automated = shell.changes.filter((c) => c.mode !== 'manual');
  const month = monthShort(last.month);

  return (
    <div className={styles.grid}>
      {postMortem?.view ? <PostMortem view={postMortem.view} /> : null}
      {shell.alerts.length > 0 ? (
        <Panel title={`Alerts in ${monthName(last.month)}`} className={cx(styles.wide)}>
          <ul className={styles.alerts}>
            {shell.alerts.map((alert, i) => (
              <li key={i} data-severity={alert.severity}>
                <span className={styles.severity}>{alert.severity === 'red' ? 'Serious' : 'Notice'}</span>
                {alertText(alert)}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {history.length < SPARK_MONTHS ? (
        <p className={cx(styles.wide, styles.context)}>
          Opening capital can fund nearly all assets while cash awaits lending. Tier 1 leverage uses adjusted quarter-to-date average assets.
          Total capital can exceed 100% of a small risk-weighted base. Payroll and startup costs can exceed early revenue, pushing efficiency above 100% and depressing returns.
          {' '}<a href="#/play/bank/kpis">See ratios and peers</a>. A dash means no usable base.
        </p>
      ) : null}
      <Panel title="Earnings">
        <Figures>
          <Figure label={`Net income, ${month}`} value={money(last.netIncome)} title={formatMoneyFull(last.netIncome)}>
            {before ? <Delta value={last.netIncome - before.netIncome} text={formatMoney(last.netIncome - before.netIncome, { signed: true })} /> : null}
            <Trend history={history} pick={(p) => p.netIncome} baseline={0} />
          </Figure>
          <Figure label={`Net income, ${last.month.year} to date`} value={money(view.netIncomeYearToDate)} title={formatMoneyFull(view.netIncomeYearToDate)} />
          <Figure label="Net interest income" value={money(last.netInterestIncome)} title={formatMoneyFull(last.netInterestIncome)}>
            <Trend history={history} pick={(p) => p.netInterestIncome} />
          </Figure>
          <Figure label={`Tax-equivalent margin, ${month} annualized`} value={formatPercent(last.netInterestMargin)}>
            <Trend history={history} pick={(p) => p.netInterestMargin} format={formatPercent} />
          </Figure>
          <Figure label="Noninterest expense" value={money(last.noninterestExpense)} title={formatMoneyFull(last.noninterestExpense)} />
          <Figure label="Provision for credit losses" value={money(last.provision)} title={formatMoneyFull(last.provision)} />
          <Figure label={`Efficiency ratio, ${month} (TE)`} value={last.efficiencyRatio === null ? 'No positive revenue' : ratio(last.efficiencyRatio)}>
            {last.efficiencyRatio !== null && last.efficiencyRatio > 1 ? <span>Expenses exceed revenue</span> : null}
          </Figure>
        </Figures>
      </Panel>

      <Panel title="Capital and liquidity">
        <Figures>
          <Figure label="Tier 1 leverage ratio" value={ratio(view.capital.leverageRatio)}>
            <span>Minimum {ratio(view.capital.leverageMinimum)}</span>
            <Trend history={history} pick={(p) => p.leverageRatio} format={ratio} baseline={view.capital.leverageMinimum} />
          </Figure>
          {view.capital.cblr === 'qualifying' || view.capital.cblr === 'grace' ? (
            <Figure label="Capital framework" value="Community bank leverage ratio">
              {view.capital.cblr === 'grace' ? <span>In its grace period</span> : null}
            </Figure>
          ) : (
            <Figure label="Total capital ratio" value={ratio(view.capital.totalRatio)}>
              <span>Minimum {ratio(view.capital.totalMinimum)}</span>
            </Figure>
          )}
          <Figure label="Capital category" value={last.wellCapitalized ? 'Well capitalized' : 'Not well capitalized'} />
          {view.capital.deNovoMonthsLeft > 0 ? <Figure label="New-bank period" value={`${view.capital.deNovoMonthsLeft} months left`} /> : null}
          <Figure label="Cash to deposits" value={ratio(view.liquidity.cashToDeposits)}>
            <span>Minimum {ratio(view.liquidity.minimumCashToDeposits)}</span>
          </Figure>
          <Figure label="Loans to deposits" value={ratio(last.loansToDeposits)} />
        </Figures>
      </Panel>

      <Panel title="Balance sheet">
        <Figures>
          <Balance label="Total assets" history={history} pick={(p) => p.totalAssets} />
          <Balance label="Loans" history={history} pick={(p) => p.loans} />
          <Balance label="Securities" history={history} pick={(p) => p.securities} />
          <Balance label="Cash" history={history} pick={(p) => p.cash} />
          <Balance label="Deposits" history={history} pick={(p) => p.deposits} />
          <Balance label="Borrowings" history={history} pick={(p) => p.borrowed} />
          <Balance label="Equity" history={history} pick={(p) => p.equity} />
        </Figures>
      </Panel>

      <Panel title="Credit">
        <Figures>
          <Figure label="Allowance for credit losses" value={formatMoney(view.credit.allowance)} title={formatMoneyFull(view.credit.allowance)} />
          <Figure label="Allowance to loans" value={view.credit.allowanceToLoans === null ? 'No loans yet' : formatPercent(view.credit.allowanceToLoans)} />
          <Figure label={`Gross charge-offs, ${month}`} value={formatMoney(view.credit.chargeOffsLastMonth)} title={formatMoneyFull(view.credit.chargeOffsLastMonth)} />
          <Figure label={`Recoveries, ${month}`} value={formatMoney(view.credit.recovered)} title={formatMoneyFull(view.credit.recovered)} />
          <Figure label={`Net charge-offs, ${month}`} value={formatMoney(view.credit.netChargeOffs)} title={formatMoneyFull(view.credit.netChargeOffs)} />
        </Figures>
      </Panel>

      {plan ? <PlanStanding plan={plan} /> : null}

      <Panel title={`Done for you in ${monthName(last.month)}`} className={cx(styles.wide)}>
        <Briefing />
        <ChangeList changes={automated} emptyText="Your policies and department heads changed nothing this month." />
      </Panel>
    </div>
  );
}
