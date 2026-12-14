import { TableScroll } from '../components/TableScroll';
/** Bank > KPIs (19 §3; 13 §1; 22 §4): the bank's figures over its last twelve months, its efficiency and costs beside the banks of its size. */
import type { PeerFigure } from '@denovo/sim';
import { Figure, Figures, Panel, formatMoney, formatMoneyFull, formatPercent } from '@denovo/ui';
import { IndustryCostsPanel } from '../components/IndustryCosts';
import { NOTED } from '../components/noted';
import type { KpisView } from '../engine/api';
import { share } from '../figures';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import styles from './Markets.module.css';

const FIGURES: readonly { readonly id: PeerFigure; readonly label: string; readonly kind: 'rate' | 'ratio'; readonly lower: boolean }[] = [
  { id: 'returnOnAssets', label: 'Return on assets', kind: 'rate', lower: false },
  { id: 'netInterestMargin', label: 'Net interest margin', kind: 'rate', lower: false },
  { id: 'efficiencyRatio', label: 'Efficiency ratio', kind: 'ratio', lower: true },
  { id: 'equityToAssets', label: 'Equity to assets', kind: 'ratio', lower: false },
  { id: 'loansToDeposits', label: 'Loans to deposits', kind: 'ratio', lower: false },
  { id: 'chargeOffRate', label: 'Net charge-offs over loans', kind: 'rate', lower: true },
  { id: 'noncurrentShare', label: 'Loans 90 days late or on nonaccrual', kind: 'ratio', lower: true },
];

const show = (kind: 'rate' | 'ratio', value: number | null | undefined) => (value === null || value === undefined ? '—' : kind === 'rate' ? formatPercent(value) : formatPercent(value, { kind: 'ratio' }));

/** Where a figure stands among the group's quartiles, in words. */
function standing(value: number | null, range: { readonly p25: number; readonly median: number; readonly p75: number } | null): string {
  if (value === null || !range) return '';
  if (value < range.p25) return 'Under the lower quarter';
  if (value > range.p75) return 'Over the upper quarter';
  return value < range.median ? 'Between the lower quarter and the middle' : 'Between the middle and the upper quarter';
}

function Kpis({ view }: { readonly view: KpisView }) {
  const group = view.group;
  const detail = view.detail;
  const benchmark = (value: number | null, digits: number) => value === null ? '—' : share(value, digits);
  const costGroup = view.industry ? view.industry.costs.groups[view.industry.group] : null;
  return (
    <div className={styles.page}>
      <Panel title="The bank’s figures" flush>
        <TableScroll label="Performance and peers">
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Figure</th>
                <th scope="col" className={table.num}>
                  Management
                </th>
                {group ? (
                  <>
                    <th scope="col" className={table.num}>
                      Yours, peer basis
                    </th>
                    <th scope="col" className={table.num}>
                      Lower quarter
                    </th>
                    <th scope="col" className={table.num}>
                      Middle bank
                    </th>
                    <th scope="col" className={table.num}>
                      Upper quarter
                    </th>
                    <th scope="col">Where it stands</th>
                  </>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {FIGURES.map((figure) => {
                const range = group?.figures[figure.id] ?? null;
                return (
                  <tr key={figure.id}>
                    <th scope="row">{figure.label}</th>
                    <td className={table.num}>{show(figure.kind, view.own[figure.id])}</td>
                    {group ? (
                      <>
                        <td className={table.num}>{show(figure.kind, view.comparable[figure.id])}</td>
                        <td className={table.num}>{range ? show(figure.kind, range.p25) : '—'}</td>
                        <td className={table.num}>{range ? show(figure.kind, range.median) : '—'}</td>
                        <td className={table.num}>{range ? show(figure.kind, range.p75) : '—'}</td>
                        <td>{standing(view.comparable[figure.id], range)}</td>
                      </>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          {view.months ? `Your last ${view.months} ${view.months === 1 ? 'month' : 'months'}. ` : 'No months closed yet. '}
          Returns, margin and net losses are annualized. Multiply the period total by 12 divided by months observed. Return on assets uses book net income over average month-end assets.
          {view.months > 0 && view.months < 12 ? ' A short record magnifies startup losses and one-time gains. Compare cautiously with a full year.' : ''}{' '} Management uses average month-end loans for loss rates and tax-equivalent net interest income for margin and efficiency.
          {group ? ` Standing compares your bank with ${group.banks} banks (${group.label}) over their latest twelve months. Both sides use ending loans and book interest on the peer basis. Peers net expected recoveries immediately.` : ''}
        </p>
      </Panel>
      {detail ? (
        <Panel title="How the figures add up">
          <details>
            <summary>Period totals and average balances</summary>
            <Figures>
              {detail.losses ? <>
                <Figure label="Gross charge-offs" value={formatMoneyFull(detail.losses.chargedOff)} />
                <Figure label="Recoveries" value={formatMoneyFull(detail.losses.recovered)} />
                <Figure label="Net charge-offs" value={formatMoneyFull(detail.losses.net)} />
              </> : null}
              <Figure label="Average loans" value={formatMoneyFull(detail.averageLoans)} />
              <Figure label="Average assets" value={formatMoneyFull(detail.averageAssets)} />
              <Figure label="Average earning assets" value={formatMoneyFull(detail.averageEarning)} />
              <Figure label="Book net interest income" value={formatMoneyFull(detail.interest)} />
              <Figure label="Tax-equivalent adjustment" value={detail.adjustment === null ? '—' : formatMoneyFull(detail.adjustment)} />
              <Figure label="Noninterest income" value={formatMoneyFull(detail.noninterestIncome)} />
              <Figure label="Noninterest expense" value={formatMoneyFull(detail.expense)} />
            </Figures>
            <p className={table.note}>Margin divides annualized adjusted interest by average earning assets. Efficiency divides noninterest expense by adjusted net interest income plus noninterest income. Securities gains and losses are separate. A dash means the ratio has no positive base.</p>
          </details>
        </Panel>
      ) : null}
      <Panel title="Costs beside banks of its size">
        <Figures className={NOTED}>
          <Figure label="Annualized expense over average assets" value={view.costs.ratio === null ? 'Nothing to measure yet' : share(view.costs.ratio, 2)}>
            <span>{costGroup ? `median for current filers ${benchmark(costGroup.costRatio, 2)}, as filed ${benchmark(costGroup.filedCostRatio, 2)}` : ''}</span>
          </Figure>
          <Figure label="Efficiency ratio, book basis" value={show('ratio', view.comparable.efficiencyRatio)}>
            <span>{costGroup ? `median for current filers ${benchmark(costGroup.efficiency, 1)}, as filed ${benchmark(costGroup.filedEfficiency, 1)}` : ''}</span>
          </Figure>
          <Figure label="Full-time equivalents per $1 million of assets" value={view.costs.staffPerMillion === null ? 'Nothing to measure yet' : view.costs.staffPerMillion.toFixed(2)}>
            <span>{costGroup?.staffPerMillion ? `the middle bank of its size ${costGroup.staffPerMillion.toFixed(2)}` : ''}</span>
          </Figure>
          <Figure label="Annual pay and benefits per full-time equivalent" value={view.costs.payEach === null ? 'Nothing to measure yet' : formatMoney(view.costs.payEach)}>
            <span>{costGroup?.payEach ? `the middle bank of its size ${formatMoney(costGroup.payEach)}` : ''}</span>
          </Figure>
        </Figures>
      </Panel>
      {view.industry ? <IndustryCostsPanel view={view.industry.costs} mark={view.industry.group} /> : <p className={table.muted}>This game was started without the other banks: the bank’s figures stand alone.</p>}
    </div>
  );
}

export function KpisScreen() {
  const view = useView((engine) => engine.kpis(), []);
  return view ? <Kpis view={view} /> : null;
}
