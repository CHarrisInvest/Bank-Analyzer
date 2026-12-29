/**
 * The Operations screens that show and do not decide (13 §3, §5, §9): what the bank runs on and what each
 * part costs, its vendors among them; and its operational losses, the odds of each kind of incident, those
 * met, and what examiners read of its staffing and its back office.
 */
import { TableScroll } from '../../components/TableScroll';
import type { IncidentsView, OperationsView } from '@denovo/sim';
import { Figure, Figures, Panel, cx, formatMoney, formatMoneyFull, formatNumber } from '@denovo/ui';
import { NOTED } from '../../components/noted';
import { monthNameAt, share } from '../../figures';
import { BACK_OFFICE_NAMES, COST_PART_NAMES, EXPENSE_LINE_NAMES, INCIDENT_NAMES, LOAN_FAMILY_NAMES, PLATFORM_NAMES, PROGRAM_NAMES, TIER_NAMES, timesText } from '../../labels';
import { useGame } from '../../state/game';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';
import styles from '../Markets.module.css';

const LINE_ORDER = ['premises', 'dataProcessing', 'professional', 'other', 'salaries'];

function Vendors({ view }: { readonly view: OperationsView }) {
  const lines = LINE_ORDER.map((line) => ({ line, parts: view.parts.filter((part) => part.line === line && Math.abs(part.annual) >= 0.5) })).filter((group) => group.parts.length > 0);
  const bought = view.backOffice.filter((entry) => entry.sourcing === 'outsourced');
  const tier = (p: number) => TIER_NAMES[view.platforms.tiers[p] ?? 'basic'] ?? '';
  return (
    <div className={styles.page}>
      <Panel title="What the bank runs on">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="A year at last month’s pace" value={formatMoney(view.annual)} title={formatMoneyFull(view.annual, { cents: false })}>
              <span>{view.ofAssets === null ? '' : `${share(view.ofAssets, 2)} of assets, beside its people’s pay`}</span>
            </Figure>
          </Figures>
          <p className={table.muted}>Every operating cost but pay and marketing is built from what the bank runs on: its space, its platforms and the vendors and advisers it buys from. Pay is on Staffing, marketing on Marketing.</p>
        </div>
      </Panel>
      <Panel title="By expense line" flush>
        <TableScroll>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Part</th>
                <th scope="col" className={table.num}>
                  A year
                </th>
              </tr>
            </thead>
            {lines.map((group) => (
              <tbody key={group.line}>
                <tr>
                  <th scope="rowgroup" colSpan={2}>
                    {EXPENSE_LINE_NAMES[group.line] ?? group.line}
                  </th>
                </tr>
                {group.parts.map((part) => (
                  <tr key={part.id}>
                    <th scope="row" className={table.indent}>
                      {COST_PART_NAMES[part.id] ?? part.id}
                    </th>
                    <td className={table.num}>{formatMoney(part.annual)}</td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </TableScroll>
        <p className={table.note}>What is spent once (a fit-out, a conversion, an upgrade put in) is capitalized and depreciated, so it shows here as depreciation and amortization, not as it is paid.</p>
      </Panel>
      <Panel title="Platforms and what they run on">
        <Figures className={NOTED}>
          <Figure label="Core system" value={tier(0)}>
            <span>{`${formatNumber(Math.round(view.platforms.accounts))} accounts`}</span>
          </Figure>
          <Figure label="Digital banking" value={tier(1)}>
            <span>{`${formatNumber(Math.round(view.platforms.users))} users`}</span>
          </Figure>
          <Figure label="Loan origination system" value={tier(2)}>
            <span>{view.platforms.origination.length > 0 ? `applications last month: ${view.platforms.origination.map((entry) => `${entry.applications.toFixed(0)} for ${((LOAN_FAMILY_NAMES as Record<string, string>)[entry.family] ?? entry.family).toLowerCase()}`).join(', ')}` : 'no applications last month'}</span>
          </Figure>
        </Figures>
      </Panel>
      <Panel title="Bought from vendors" flush>
        {bought.length > 0 ? (
          <TableScroll>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Function</th>
                  <th scope="col" className={table.num}>
                    Fees, a year
                  </th>
                  <th scope="col" className={table.num}>
                    Quality
                  </th>
                </tr>
              </thead>
              <tbody>
                {bought.map((entry) => (
                  <tr key={entry.id}>
                    <th scope="row">{BACK_OFFICE_NAMES[entry.id] ?? entry.name}</th>
                    <td className={table.num}>{formatMoney(entry.annual)}</td>
                    <td className={table.num}>{share(entry.quality)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        ) : (
          <p className={table.note}>Every back-office function is run in-house.</p>
        )}
        <p className={table.note}>{`The ${PLATFORM_NAMES.core}, digital banking and the loan origination system are bought by account, user and application. Which functions are bought is set on Back office and outsourcing.`}</p>
      </Panel>
    </div>
  );
}

export function VendorsScreen() {
  const view = useView((engine) => engine.operations(), []);
  return view ? <Vendors view={view} /> : null;
}

function Incidents({ view }: { readonly view: IncidentsView }) {
  const shell = useGame((s) => s.shell);
  const now = shell?.month ?? { period: 0, year: 2026, monthOfYear: 7 };
  return (
    <div className={styles.page}>
      <Panel title="Operational losses">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Expected a year at the bank’s size and books" value={formatMoney(view.expectedYear)} />
            <Figure label="Last month" value={formatMoney(view.month.base + view.month.incidents)}>
              <span>{view.month.incidents > 0.5 ? `${formatMoney(view.month.incidents)} of it from an incident` : 'errors, fraud and small losses'}</span>
            </Figure>
            <Figure label="The last twelve months" value={formatMoney(view.year)} />
            <Figure label="Staff short of their work make errors" value={timesText(view.factors.errors)} />
            <Figure label="Fast growth makes losses" value={timesText(view.factors.growth)} />
          </Figures>
          <p className={table.muted}>Every business loses a little to errors and fraud. The losses expected are a rate on the accounts and each kind of loan, raised by staff held short of their work, fast growth and weak controls.</p>
        </div>
      </Panel>
      <Panel title="The odds of an incident" flush>
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Incident</th>
                <th scope="col" className={table.num}>
                  Odds, a year
                </th>
                <th scope="col" className={table.num}>
                  Met since opening
                </th>
              </tr>
            </thead>
            <tbody>
              {view.kinds.map((kind) => (
                <tr key={kind.id}>
                  <th scope="row">{INCIDENT_NAMES[kind.id] ?? kind.id}</th>
                  <td className={table.num}>{share(kind.annual, 1)}</td>
                  <td className={table.num}>{String(kind.met)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          The odds follow the bank’s size and what each kind of incident turns on: the platforms’ tiers and age for outages and cyber incidents, the back office’s quality, staff short of their work, and teaser offers ({share(view.teaser)} of marketing) for lawsuits and reputation. An incident costs money at once and strikes
          customers’ satisfaction.
        </p>
      </Panel>
      <Panel title="Incidents met" flush>
        {view.history.length > 0 ? (
          <TableScroll>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Month</th>
                  <th scope="col">Incident</th>
                  <th scope="col" className={table.num}>
                    Cost
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...view.history].reverse().map((entry, i) => (
                  <tr key={i}>
                    <th scope="row">{monthNameAt(now, entry.month)}</th>
                    <td>{`${INCIDENT_NAMES[entry.kind] ?? entry.kind}${entry.lenders > 0 ? `: ${entry.lenders.toFixed(1)} ${(entry.family ? ((LOAN_FAMILY_NAMES as Record<string, string>)[entry.family] ?? entry.family) : '').toLowerCase()} lending FTE` : ''}`}</td>
                    <td className={table.num}>{formatMoney(entry.loss)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        ) : (
          <p className={table.note}>The bank has met no incident.</p>
        )}
      </Panel>
      <Panel title="What examiners read">
        <Figures className={NOTED}>
          <Figure label="The most a control function stood short of its work over the year" value={view.staffing === null ? 'Nothing to measure yet' : share(view.staffing)} />
          <Figure label="The back office’s quality" value={share(view.controls)} />
          {view.findingOdds
            .filter((entry) => entry.multiple > 1.001)
            .map((entry) => (
              <Figure key={entry.program} label={`Odds of a finding in ${PROGRAM_NAMES[entry.program] ?? entry.program} at the next exam`} value={timesText(entry.multiple)} />
            ))}
        </Figures>
      </Panel>
    </div>
  );
}

export function IncidentsScreen() {
  const view = useView((engine) => engine.incidents(), []);
  return view ? <Incidents view={view} /> : null;
}
