import { TableScroll } from '../../components/TableScroll';
import { CAMELS_COMPONENTS, EXAM_METRICS, examsConfig } from '@denovo/config';
import type { FindingView, SupervisionView } from '@denovo/sim';
import { Figure, Figures, Panel, cx, formatMoney, formatNumber } from '@denovo/ui';
import { NOTED } from '../../components/noted';
import { monthNameAt } from '../../figures';
import { FINDING_NAMES } from '../../labels';
import { COMPONENT_NAMES, EXAMINER_NAMES, FINDING_STATUS, METRICS, ratingText, scoreText } from '../../regulation';
import { useGame } from '../../state/game';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';
import styles from '../Markets.module.css';

/** A finding's kind with a capital letter, as a row names it. */
const findingName = (kind: string) => {
  const name = FINDING_NAMES[kind] ?? kind;
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
};

function FindingRows({ findings, now }: { readonly findings: readonly FindingView[]; readonly now: { readonly period: number; readonly year: number; readonly monthOfYear: number } }) {
  return (
    <>
      {findings.map((finding) => (
        <tr key={finding.id}>
          <th scope="row" className={table.lead}>
            {findingName(finding.kind)}
          </th>
          <td className={finding.status === 'pastDue' ? table.outside : undefined}>{FINDING_STATUS[finding.status]}</td>
          <td>{finding.opened !== null ? monthNameAt(now, finding.opened) : monthNameAt(now, finding.found)}</td>
          <td>{finding.deadline !== null ? monthNameAt(now, finding.deadline) : ''}</td>
          <td className={table.prose}>
            {finding.status === 'met' && finding.closed !== null
              ? `Met in ${monthNameAt(now, finding.closed)}`
              : finding.holdsNow
                ? finding.needsMonths > 1
                  ? `Holds: ${String(finding.heldMonths)} of the ${String(finding.needsMonths)} months it must`
                  : 'Holds: it is met at the month’s end'
                : 'Does not hold yet'}
          </td>
        </tr>
      ))}
    </>
  );
}

function Exams({ view }: { readonly view: SupervisionView }) {
  const shell = useGame((s) => s.shell);
  const now = shell?.month ?? { period: 0, year: 2026, monthOfYear: 7 };
  const at = (period: number) => monthNameAt(now, period);
  const { findings, today } = view;
  const metricsByComponent = CAMELS_COMPONENTS.map((component) => ({ component, metrics: EXAM_METRICS.filter((metric) => examsConfig.metrics[metric].component === component) }));
  return (
    <div className={styles.page}>
      <Panel title="The examination cycle">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Last examination" value={view.lastExam !== null ? at(view.lastExam) : 'None yet'} />
            {view.reportDue !== null ? (
              <Figure label="The report" value={`Due in ${at(view.reportDue)}`}>
                <span>The examiners have finished their work in the bank</span>
              </Figure>
            ) : view.nextExam !== null ? (
              <Figure label="Next examination" value={at(view.nextExam)}>
                <span>{view.letter !== null ? `The first-day letter comes in ${at(view.letter)}` : ''}</span>
              </Figure>
            ) : null}
            <Figure label="Examined by" value={EXAMINER_NAMES[view.examiner]} />
            <Figure label="What an exam costs at today’s size" value={formatMoney(view.examCost)}>
              <span>In fees and the time of the bank’s people, in the exam’s month</span>
            </Figure>
            <Figure label="Months of the last year outside a limit of the board’s" value={formatNumber(view.breachMonths)} />
          </Figures>
          <p className={table.muted}>
            A new bank is examined in its first year and every year of its de novo period; then every {String(examsConfig.cycle.standardMonths)} months, or {String(examsConfig.cycle.extendedMonths)} for a small, sound, well-capitalized bank. Each exam is full scope: capital, asset quality, management,
            earnings, liquidity and sensitivity to market risk, with compliance, IT and the Bank Secrecy Act. The report comes {String(examsConfig.cycle.reportMonthsAfter)} months after.
          </p>
        </div>
      </Panel>

      <Panel title="Ratings" flush>
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Component</th>
                <th scope="col">Last report</th>
                <th scope="col" className={table.num}>
                  An exam today, before judgment
                </th>
                {view.history
                  .slice(0, -1)
                  .slice(-4)
                  .map((report) => (
                    <th key={report.month} scope="col" className={table.num}>
                      {`Exam of ${monthNameAt(now, report.month)}`}
                    </th>
                  ))}
              </tr>
            </thead>
            <tbody>
              {[...CAMELS_COMPONENTS, 'composite' as const].map((id) => (
                <tr key={id} className={id === 'composite' ? table.sum : undefined}>
                  <th scope="row">{id === 'composite' ? 'Composite' : COMPONENT_NAMES[id]}</th>
                  <td>{view.ratings ? ratingText(view.ratings[id]) : 'Not yet rated'}</td>
                  <td className={table.num}>{today ? scoreText(id === 'composite' ? today.scores.composite : today.scores.components[id]) : ''}</td>
                  {view.history
                    .slice(0, -1)
                    .slice(-4)
                    .map((report) => (
                      <td key={report.month} className={table.num}>
                        {String(report.ratings[id])}
                      </td>
                    ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          Ratings run from 1, the strongest, to 5. Examiners start from what the figures score, lean on the bank’s last ratings, and use their judgment. The composite is never much better than the worst of capital, asset quality and management. The ratings are confidential; what follows from them is
          not: the FDIC’s list of problem banks, the rate the bank pays for deposit insurance, and the odds of its applications.
        </p>
      </Panel>

      <Panel title="Findings" flush>
        {findings.standing.length + findings.met.length > 0 ? (
          <TableScroll>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Finding</th>
                  <th scope="col">Status</th>
                  <th scope="col">Reported</th>
                  <th scope="col">Deadline</th>
                  <th scope="col">Its condition</th>
                </tr>
              </thead>
              <tbody>
                <FindingRows findings={findings.standing} now={now} />
                <FindingRows findings={findings.met} now={now} />
              </tbody>
            </table>
          </TableScroll>
        ) : null}
        <p className={table.note}>
          {findings.wouldFind.length > 0
            ? `An exam held today would read from the books: ${findings.wouldFind.map((kind) => FINDING_NAMES[kind] ?? kind).join('; ')}. It would also judge each compliance program, at the odds shown under Compliance programs.`
            : 'An exam held today would find nothing in the books. It would still judge each compliance program, at the odds shown under Compliance programs.'}{' '}
          A finding comes with the report and must be met by its deadline: one left unmet raises the enforcement action a step.
        </p>
      </Panel>

      {today ? (
        <Panel title="What an exam today would measure" flush>
          <TableScroll>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Measure</th>
                  <th scope="col" className={table.num}>
                    The bank
                  </th>
                  <th scope="col" className={table.num}>
                    Scores
                  </th>
                </tr>
              </thead>
              <tbody>
                {metricsByComponent.flatMap(({ component, metrics }) =>
                  metrics.map((metric, i) => {
                    const value = today.figures[metric];
                    const score = today.scores.metrics[metric];
                    return (
                      <tr key={metric}>
                        <th scope="row" className={table.lead}>
                          {METRICS[metric].name}
                          {i === 0 ? <div className={table.under}>{COMPONENT_NAMES[component]}</div> : null}
                        </th>
                        <td className={table.num}>{value === null ? 'Not judged' : METRICS[metric].format(value)}</td>
                        <td className={table.num}>{score === undefined ? '' : scoreText(score)}</td>
                      </tr>
                    );
                  }),
                )}
              </tbody>
            </table>
          </TableScroll>
          <p className={table.note}>
            {today.figures.deNovo ? 'The bank is in its de novo period and keeping its capital: its losses are judged against its plan, and its growth and efficiency are not judged. ' : ''}
            {today.figures.emergency ? 'It borrows in an emergency or at the discount window, which caps how well its liquidity can score. ' : ''}
            Each measure scores from 1 to 5 against its lines; capital scores no better than its category allows.
          </p>
        </Panel>
      ) : null}

      {view.industry ? (
        <Panel title="Problem banks">
          <Figures className={NOTED}>
            <Figure label="Banks rated 4 or 5, as the FDIC publishes them" value={formatNumber(view.industry.problemBanks)}>
              <span>{`Holding ${formatMoney(view.industry.problemAssets)} of assets`}</span>
            </Figure>
          </Figures>
        </Panel>
      ) : null}
    </div>
  );
}

export function ExamsScreen() {
  const view = useView((engine) => engine.supervision(), []);
  return view ? <Exams view={view} /> : null;
}
