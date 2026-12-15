/** Industry > Failures and Industry > Supervision: what the regulators do to the other banks, which is public (10_capital_and_regulation.md §6, §8, §10, §13). */
import { ASSESSMENT_PRICINGS, ENFORCEMENT_ACTIONS, PCA_CATEGORIES, RESOLUTION_KINDS, type CraRating } from '@denovo/config';
import type { CapitalView, CraView, EnforcementView, FailuresView, InsuranceView, SupervisionView, ThresholdsView } from '@denovo/sim';
import { DataTable, Figure, Figures, Panel, formatMoney, formatNumber, type DataColumn } from '@denovo/ui';
import { NOTED } from '../components/noted';
import { monthShortAt, share } from '../figures';
import { CAPITAL_CATEGORY_NAMES } from '../labels';
import { ACTION_NAMES, FAILURE_REASON_NAMES, PRICING_NAMES, RESOLUTION_NAMES, craRatingName } from '../regulation';
import { useGame } from '../state/game';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import styles from './Markets.module.css';

const START_YEAR = 2026;

function Unavailable() {
  return (
    <Panel title="Industry">
      <p className={table.muted}>This game was started without the other banks, so there is no industry to show. A game founded with the full data set has every bank in it.</p>
    </Panel>
  );
}

type Closed = FailuresView['latest'][number] & { readonly when: string; readonly buyerName: string };

function Failures({ view }: { readonly view: FailuresView }) {
  const shell = useGame((s) => s.shell);
  const now = shell?.month ?? { period: 0, year: 2026, monthOfYear: 7 };
  const rows: Closed[] = view.latest.map((entry) => ({ ...entry, when: monthShortAt(now, entry.month), buyerName: entry.buyer?.name ?? '' }));
  const columns: readonly DataColumn<Closed>[] = [
    { id: 'name', header: 'Bank', value: (row) => row.name, width: 240, hideable: false },
    { id: 'when', header: 'Closed', value: (row) => row.month, render: (row) => row.when, exportValue: (row) => row.when, width: 104 },
    { id: 'reason', header: 'For want of', value: (row) => FAILURE_REASON_NAMES[row.reason], width: 120 },
    { id: 'assets', header: 'Assets', kind: 'number', value: (row) => row.assets, format: (v) => formatMoney(v as number), width: 112 },
    { id: 'kind', header: 'Resolved', value: (row) => `${RESOLUTION_NAMES[row.kind]}${row.lossShare ? ', with loss share' : ''}${row.systemic ? ', under the exception' : ''}`, width: 230 },
    { id: 'buyer', header: 'Taken over by', value: (row) => row.buyerName, width: 220 },
    { id: 'cost', header: 'Cost to the fund', kind: 'number', value: (row) => row.cost, format: (v) => formatMoney(v as number), width: 136 },
    { id: 'payoff', header: 'A payoff would have cost', kind: 'number', value: (row) => row.payoffCost, format: (v) => formatMoney(v as number), width: 184, description: 'What paying off its insured depositors would have cost the fund: the least-cost test sets every bid against it.' },
  ];
  const losses = view.fund.losses.filter((quarter) => quarter.losses > 0.5);
  return (
    <div className={styles.page}>
      <Panel title="Banks closed by the FDIC">
        <Figures className={NOTED}>
          <Figure label="Closed since the game began" value={formatNumber(view.closed)}>
            <span>{`${formatNumber(view.open)} banks still open`}</span>
          </Figure>
          {RESOLUTION_KINDS.map((kind) => (
            <Figure key={kind} label={RESOLUTION_NAMES[kind]} value={formatNumber(view.byKind[kind])} />
          ))}
          <Figure label="The Deposit Insurance Fund" value={formatMoney(view.fund.balance)}>
            <span>{`A reserve ratio of ${share(view.fund.reserveRatio, 2)} of insured deposits`}</span>
          </Figure>
          <Figure label="The systemic risk exception" value={view.exceptionMonths > 0 ? `In force for ${String(view.exceptionMonths)} more months` : 'Not in force'}>
            <span>{view.exceptionMonths > 0 ? 'Failing banks’ uninsured depositors are covered too' : 'Invoked in a panic, it covers failing banks’ uninsured depositors'}</span>
          </Figure>
          {view.special.quartersLeft > 0 || view.special.levied > 0 ? (
            <Figure label="The special assessment" value={view.special.quartersLeft > 0 ? `${share(view.special.rate, 2)} a year` : 'Levied in full'}>
              <span>{`On uninsured deposits beyond the exemption; ${formatMoney(view.special.levied)} levied${view.special.quartersLeft > 0 ? `, ${String(view.special.quartersLeft)} quarters left` : ''}${view.special.playerYearly > 0 ? `; the bank pays ${formatMoney(view.special.playerYearly)} a year` : ''}`}</span>
            </Figure>
          ) : null}
        </Figures>
      </Panel>

      {view.byYear.length > 0 ? (
        <Panel title="By year" flush>
          <div className={table.scroll}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Year of the game</th>
                  <th scope="col" className={table.num}>
                    Banks closed
                  </th>
                  <th scope="col" className={table.num}>
                    Their assets
                  </th>
                  <th scope="col" className={table.num}>
                    Cost to the fund
                  </th>
                </tr>
              </thead>
              <tbody>
                {view.byYear.map((row) => (
                  <tr key={row.year}>
                    <th scope="row">{`July ${String(START_YEAR + row.year)} to June ${String(START_YEAR + row.year + 1)}`}</th>
                    <td className={table.num}>{formatNumber(row.banks)}</td>
                    <td className={table.num}>{formatMoney(row.assets)}</td>
                    <td className={table.num}>{formatMoney(row.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}

      <Panel title="The latest closures" flush>
        {rows.length ? <p className={table.note}>Scroll across for resolution costs or use the arrow keys in the table. End moves to the payoff estimate.</p> : null}
        {rows.length > 0 ? (
          <div className={styles.tableBox}>
            <DataTable label="Banks closed" rows={rows} columns={columns} rowId={(row) => `${String(row.bank)}-${String(row.month)}`} defaultView={{ sort: [{ id: 'when', desc: true }], hidden: [], filter: '' }} filterPlaceholder="Filter by bank" exportName="closed-banks" emptyText="No bank matches the filter." height="100%" />
          </div>
        ) : (
          <p className={table.note}>No bank has been closed. A bank critically undercapitalized for three month ends running, with no tangible equity left, or that cannot repay what it borrowed in an emergency, is closed and marketed to the banks in or beside its counties.</p>
        )}
      </Panel>
      <p className={table.muted}>
        {`The FDIC takes whichever resolution costs the fund least: a bank in or beside the failed bank’s counties buying it whole, its deposits or its insured deposits, or a payoff of its insured depositors, who take their money to their counties’ other banks. ${losses.length > 0 ? `The fund has lost money in ${String(losses.length)} ${losses.length === 1 ? 'quarter' : 'quarters'}.` : 'The fund has lost nothing yet.'} The bank may bid for a failing bank from a later phase of the game.`}
      </p>
    </div>
  );
}

export function FailuresScreen() {
  const answer = useView(async (engine) => ({ view: await engine.failures() }), []);
  if (!answer) return null;
  return answer.view ? <Failures view={answer.view} /> : <Unavailable />;
}

interface SupervisionViews {
  readonly supervision: SupervisionView;
  readonly enforcement: EnforcementView;
  readonly capital: CapitalView;
  readonly cra: CraView;
  readonly insurance: InsuranceView;
  readonly thresholds: ThresholdsView;
}

type PublicAction = NonNullable<EnforcementView['industry']>['public'][number] & { readonly when: string };
const CRA_ORDER: readonly CraRating[] = ['outstanding', 'satisfactory', 'needsToImprove', 'substantialNoncompliance'];

function Supervision({ supervision, enforcement, capital, cra, insurance, thresholds }: SupervisionViews) {
  const shell = useGame((s) => s.shell);
  const now = shell?.month ?? { period: 0, year: 2026, monthOfYear: 7 };
  const actions = enforcement.industry;
  const rows: PublicAction[] = (actions?.public ?? []).map((entry) => ({ ...entry, when: monthShortAt(now, entry.since) }));
  const columns: readonly DataColumn<PublicAction>[] = [
    { id: 'name', header: 'Bank', value: (row) => row.name, width: 260, hideable: false },
    { id: 'action', header: 'Action', value: (row) => ACTION_NAMES[row.action], width: 180 },
    { id: 'since', header: 'Since', value: (row) => row.since, render: (row) => row.when, exportValue: (row) => row.when, width: 112 },
    { id: 'assets', header: 'Assets', kind: 'number', value: (row) => row.assets, format: (v) => formatMoney(v as number), width: 120 },
  ];
  const fund = insurance.fund;
  const bunching = (thresholds.bunching ?? []).filter((entry) => entry.banks > 0);
  return (
    <div className={styles.page}>
      <div className={table.pair}>
        <Panel title="Problem banks and capital">
          <Figures className={NOTED}>
            {supervision.industry ? (
              <Figure label="Problem banks, rated 4 or 5" value={formatNumber(supervision.industry.problemBanks)}>
                <span>{`Holding ${formatMoney(supervision.industry.problemAssets)}`}</span>
              </Figure>
            ) : null}
            {capital.industry ? PCA_CATEGORIES.map((category, i) => <Figure key={category} label={CAPITAL_CATEGORY_NAMES[category]} value={formatNumber(capital.industry?.byCategory[i]?.banks ?? 0)} />) : null}
            {capital.industry ? <Figure label="Dividends held back by the buffer" value={formatNumber(capital.industry.payoutLimited)} /> : null}
            {capital.industry ? <Figure label="Dividends held back to rebuild capital" value={formatNumber(capital.industry.planPayout)} /> : null}
            {capital.industry ? <Figure label="Growth held back to rebuild capital" value={formatNumber(capital.industry.planGrowth)} /> : null}
          </Figures>
        </Panel>
        <Panel title="Ratings under the Community Reinvestment Act">
          <div className={table.stack}>
            {cra.industry ? (
              <Figures className={NOTED}>
                {CRA_ORDER.map((rating) => (
                  <Figure key={rating} label={craRatingName(rating)} value={formatNumber(cra.industry?.[rating] ?? 0)} />
                ))}
              </Figures>
            ) : null}
            <p className={table.muted}>Every bank’s rating is public, from its last evaluation. Ratings under CAMELS are confidential: what is published is how many banks are problem banks and what they hold.</p>
          </div>
        </Panel>
      </div>

      <Panel title="Enforcement actions" flush>
        <div className={table.noteBlock}>
          <Figures className={NOTED}>{actions ? ENFORCEMENT_ACTIONS.filter((action) => action !== 'none').map((action) => <Figure key={action} label={ACTION_NAMES[action]} value={formatNumber(actions.byAction[action])} />) : null}</Figures>
          <p className={table.muted}>A memorandum of understanding is private; formal agreements and consent orders are made public, and are listed here. A bank under one turns around: tighter credit, no growth and no dividends, its costs cut toward its peers’.</p>
        </div>
        {rows.length > 0 ? (
          <div className={styles.tableBox}>
            <DataTable label="Public enforcement actions" rows={rows} columns={columns} rowId={(row) => String(row.bank)} defaultView={{ sort: [{ id: 'assets', desc: true }], hidden: [], filter: '' }} filterPlaceholder="Filter by bank" exportName="enforcement-actions" emptyText="No bank matches the filter." height="100%" />
          </div>
        ) : (
          <p className={table.note}>No bank is under a formal agreement or a consent order.</p>
        )}
      </Panel>

      {fund ? (
        <Panel title="The Deposit Insurance Fund">
          <Figures className={NOTED}>
            <Figure label="Balance" value={formatMoney(fund.balance)}>
              <span>{`${share(insurance.reserveRatio, 2)} of ${formatMoney(fund.insured)} of insured deposits${fund.restoring ? ': under the line, so every bank pays more until it is restored' : ''}`}</span>
            </Figure>
            <Figure label="Every bank’s assessments, a year" value={formatMoney(fund.assessments)} />
            {ASSESSMENT_PRICINGS.map((pricing) => (
              <Figure key={pricing} label={PRICING_NAMES[pricing]} value={`${formatNumber(fund.banksByPricing[pricing])} banks`} />
            ))}
          </Figures>
        </Panel>
      ) : null}

      <Panel title="Banks slowing under a threshold">
        <p className={table.muted}>
          {bunching.length > 0
            ? `${bunching.map((entry) => `${formatNumber(entry.banks)} ${entry.banks === 1 ? 'bank holds' : 'banks hold'} its growth just under ${formatMoney(thresholds.thresholds.find((line) => line.id === entry.id)?.assets ?? 0)} of assets`).join('; ')}: crossing brings the CFPB’s supervision, a large bank’s deposit insurance and the end of the community bank leverage ratio.`
            : 'No bank is holding its growth just under a threshold.'}
        </p>
      </Panel>
    </div>
  );
}

export function SupervisionScreen() {
  const supervision = useView((engine) => engine.supervision(), []);
  const enforcement = useView((engine) => engine.enforcement(), []);
  const capital = useView((engine) => engine.capital(), []);
  const cra = useView((engine) => engine.cra(), []);
  const insurance = useView((engine) => engine.insurance(), []);
  const thresholds = useView((engine) => engine.thresholds(), []);
  if (!supervision || !enforcement || !capital || !cra || !insurance || !thresholds) return null;
  if (!enforcement.industry) return <Unavailable />;
  return <Supervision supervision={supervision} enforcement={enforcement} capital={capital} cra={cra} insurance={insurance} thresholds={thresholds} />;
}
