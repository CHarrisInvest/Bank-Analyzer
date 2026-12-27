/** Home's panels on the regulator: the bank against its de novo business plan, and the post-mortem of a bank that has been closed (21_new_game_and_onboarding.md §7; 10_capital_and_regulation.md §10). */
import type { BusinessPlanView, PlanFigure, PostMortemView } from '@denovo/sim';
import { Figure, Figures, Panel, cx, formatMoney, formatPercent } from '@denovo/ui';
import { NOTED } from '../components/noted';
import { monthNameAt, monthShortAt, share } from '../figures';
import { CAPITAL_CATEGORY_NAMES, CHARTER_NAMES, monthsText } from '../labels';
import { ACTION_NAMES, APPLICATION_LABELS, FAILURE_CAUSE_NAMES, FAILURE_REASON_NAMES, POST_MORTEM_EVENT_NAMES, signed } from '../regulation';
import { FINDING_NAMES, MODEL_NAMES } from '../labels';
import { useGame } from '../state/game';
import { TableScroll } from '../components/TableScroll';
import table from './decision-table.module.css';
import styles from './Home.module.css';

const PLAN_ROWS: readonly { readonly id: Exclude<PlanFigure, 'wholesale'>; readonly label: string }[] = [
  { id: 'assets', label: 'Total assets' },
  { id: 'loans', label: 'Loans' },
  { id: 'deposits', label: 'Deposits' },
  { id: 'equity', label: 'Equity' },
  { id: 'netIncome', label: 'Net income for the quarter' },
];

/** The bank beside its business plan at the last quarter it reported, and what the plan holds it to now. Nothing outside the de novo period. */
export function PlanStanding({ plan }: { readonly plan: BusinessPlanView }) {
  const shell = useGame((s) => s.shell);
  if (!shell || !plan.approved || plan.monthsLeft <= 0) return null;
  const now = shell.month;
  const reported = plan.quarters.filter((quarter) => quarter.actual !== null);
  const last = reported[reported.length - 1];
  const next = plan.quarters.find((quarter) => quarter.actual === null);
  return (
    <Panel title="Against the business plan" className={cx(styles.wide)}>
      {last?.actual ? (
        <TableScroll plain label="Against the business plan, sideways">
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">{`Quarter to ${monthNameAt(now, last.endsAt)}`}</th>
                <th scope="col" className={table.num}>
                  The plan
                </th>
                <th scope="col" className={table.num}>
                  The bank
                </th>
                <th scope="col" className={table.num}>
                  Over the plan
                </th>
              </tr>
            </thead>
            <tbody>
              {PLAN_ROWS.map((row) => {
                const planned = last.planned[row.id];
                const actual = last.actual?.[row.id] ?? 0;
                return (
                  <tr key={row.id}>
                    <th scope="row">{row.label}</th>
                    <td className={table.num}>{formatMoney(planned)}</td>
                    <td className={table.num}>{formatMoney(actual)}</td>
                    <td className={table.num}>{row.id === 'netIncome' ? signed(actual - planned) : planned > 0 ? formatPercent(actual / planned - 1, { kind: 'ratio', signed: true }) : ''}</td>
                  </tr>
                );
              })}
              <tr>
                <th scope="row">Wholesale funding for a term, of assets</th>
                <td className={table.num}>{share(last.planned.wholesale, 1)}</td>
                <td className={table.num}>{share(last.actual.wholesale, 1)}</td>
                <td className={table.num}>{`${formatPercent(last.actual.wholesale - last.planned.wholesale, { kind: 'ratio', signed: true })} pts`}</td>
              </tr>
            </tbody>
          </table>
        </TableScroll>
      ) : null}
      <Figures className={NOTED}>
        <Figure label="The de novo period" value={`${monthsText(plan.monthsLeft)} left`}>
          <span>{last?.outside ? 'The bank stands outside the plan’s bands: examiners judge management on it' : last ? 'Within the plan’s bands' : `The first quarter is set beside the plan at ${next ? monthNameAt(now, next.endsAt) : 'its end'}`}</span>
        </Figure>
        {plan.limits ? (
          <Figure label="What the plan holds the bank to this month" value={`Assets of ${formatMoney(plan.limits.assets)}`}>
            <span>{`Wholesale funding for a term up to ${share(plan.limits.wholesale)} of assets; more of either, a kind of lending or partners it does not cover need the regulator’s non-objection`}</span>
          </Figure>
        ) : null}
      </Figures>
    </Panel>
  );
}

/** What went wrong at a bank its regulator closed: its last months, where its equity went, what happened and what to learn. */
export function PostMortem({ view }: { readonly view: PostMortemView }) {
  const shell = useGame((s) => s.shell);
  if (!shell) return null;
  const now = shell.month;
  const at = (period: number) => monthShortAt(now, period);
  const first = view.path[0];
  const last = view.path[view.path.length - 1];
  const detail = (event: PostMortemView['timeline'][number]): string => {
    switch (event.event) {
      case 'opened': {
        const model = MODEL_NAMES[event.detail as keyof typeof MODEL_NAMES] as string | undefined;
        return `${shell.bankName} opened${model ? ` as a ${model.toLowerCase()}` : ''}, chartered as a ${CHARTER_NAMES[shell.charter].toLowerCase()}`;
      }
      case 'examReport':
        return `Composite rating ${event.detail}`;
      case 'finding':
        return FINDING_NAMES[event.detail] ?? event.detail;
      case 'enforcement':
        return ACTION_NAMES[event.detail as keyof typeof ACTION_NAMES] ?? event.detail;
      case 'penalty':
        return `${formatMoney(event.value ?? 0)} with the consent order`;
      case 'application': {
        const [kind = '', outcome = ''] = event.detail.split(':');
        return `${APPLICATION_LABELS[kind as keyof typeof APPLICATION_LABELS] ?? kind}: ${outcome}`;
      }
      case 'category':
        return `${CAPITAL_CATEGORY_NAMES[event.detail as keyof typeof CAPITAL_CATEGORY_NAMES] ?? event.detail}, leverage ${share(event.value ?? 0, 1)}`;
      case 'depositRun':
        return `${formatMoney(event.value ?? 0)} of deposits gone${event.detail === 'underWay' ? ', the run still under way' : ''}`;
      case 'failed':
        return `For want of ${FAILURE_REASON_NAMES[event.detail as keyof typeof FAILURE_REASON_NAMES]?.toLowerCase() ?? event.detail}`;
    }
  };
  return (
    <>
      <Panel title="Post-mortem" className={cx(styles.wide)}>
        <Figures className={NOTED}>
          <Figure label="Closed" value={monthNameAt(now, view.month)}>
            <span>{`For want of ${FAILURE_REASON_NAMES[view.reason].toLowerCase()}, after ${String(view.monthsOpen)} months open`}</span>
          </Figure>
          <Figure label="Equity over the months the record keeps" value={`${formatMoney(view.equity.start)} to ${formatMoney(view.equity.end)}`}>
            <span>{first && last ? `${at(first.month)} to ${at(last.month)}` : ''}</span>
          </Figure>
          <Figure label="Net interest income" value={signed(view.equity.netInterestIncome)} />
          <Figure label="Provision for credit losses" value={signed(view.equity.provision)} />
          <Figure label="Noninterest expense" value={signed(view.equity.noninterestExpense)} />
          <Figure label="Fees, gains, taxes and the rest" value={signed(view.equity.other)} />
        </Figures>
      </Panel>
      <Panel title="What went wrong" className={cx(styles.wide)}>
        {view.causes.length > 0 ? (
          <Figures className={NOTED}>
            {view.causes.map((cause) => (
              <Figure key={cause.cause} label={FAILURE_CAUSE_NAMES[cause.cause]} value={formatMoney(cause.amount)} />
            ))}
          </Figures>
        ) : (
          <p className={table.muted}>Nothing stands out in the months the record keeps.</p>
        )}
      </Panel>
      <Panel title="Its last months" flush className={cx(styles.wide)}>
        <TableScroll plain label="Its last months, sideways">
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col" className={table.num}>
                  Assets
                </th>
                <th scope="col" className={table.num}>
                  Deposits
                </th>
                <th scope="col" className={table.num}>
                  Borrowed
                </th>
                <th scope="col" className={table.num}>
                  Cash
                </th>
                <th scope="col" className={table.num}>
                  Equity
                </th>
                <th scope="col" className={table.num}>
                  Leverage
                </th>
                <th scope="col">Category</th>
              </tr>
            </thead>
            <tbody>
              {view.path.slice(-12).map((month) => (
                <tr key={month.month}>
                  <th scope="row">{at(month.month)}</th>
                  <td className={table.num}>{formatMoney(month.totalAssets)}</td>
                  <td className={table.num}>{formatMoney(month.deposits)}</td>
                  <td className={table.num}>{formatMoney(month.borrowed)}</td>
                  <td className={table.num}>{formatMoney(month.cash)}</td>
                  <td className={table.num}>{formatMoney(month.equity)}</td>
                  <td className={table.num}>{share(month.leverageRatio, 1)}</td>
                  <td>{CAPITAL_CATEGORY_NAMES[month.category]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
      <Panel title="What the record shows" flush className={cx(styles.wide)}>
        <TableScroll plain label="What the record shows, sideways">
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col">Event</th>
                <th scope="col">What</th>
              </tr>
            </thead>
            <tbody>
              {view.timeline.map((event, i) => (
                <tr key={i}>
                  <th scope="row">{at(event.month)}</th>
                  <td>{POST_MORTEM_EVENT_NAMES[event.event]}</td>
                  <td className={table.prose}>{detail(event)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
    </>
  );
}
