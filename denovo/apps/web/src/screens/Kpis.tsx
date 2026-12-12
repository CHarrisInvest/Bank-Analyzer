/** Bank > KPIs (19 §3; 13 §1; 22 §4): the bank's figures over its last twelve months, its efficiency and costs beside the banks of its size. */
import type { PeerFigure } from '@denovo/sim';
import { Figure, Figures, Panel, formatMoney, formatPercent } from '@denovo/ui';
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

const show = (kind: 'rate' | 'ratio', value: number | null | undefined) => (value === null || value === undefined ? 'Nothing to measure yet' : kind === 'rate' ? formatPercent(value) : formatPercent(value, { kind: 'ratio' }));

/** Where a figure stands among the group's quartiles, in words. */
function standing(value: number | null, range: { readonly p25: number; readonly median: number; readonly p75: number } | null): string {
  if (value === null || !range) return '';
  if (value < range.p25) return 'Under the lower quarter';
  if (value > range.p75) return 'Over the upper quarter';
  return value < range.median ? 'Between the lower quarter and the middle' : 'Between the middle and the upper quarter';
}

function Kpis({ view }: { readonly view: KpisView }) {
  const group = view.group;
  const costGroup = view.industry ? view.industry.costs.groups[view.industry.group] : null;
  return (
    <div className={styles.page}>
      <Panel title="The bank’s figures" flush>
        <div className={table.scroll}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Figure</th>
                <th scope="col" className={table.num}>
                  Your bank
                </th>
                {group ? (
                  <>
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
                        <td className={table.num}>{range ? show(figure.kind, range.p25) : ''}</td>
                        <td className={table.num}>{range ? show(figure.kind, range.median) : ''}</td>
                        <td className={table.num}>{range ? show(figure.kind, range.p75) : ''}</td>
                        <td>{standing(view.own[figure.id], range)}</td>
                      </>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className={table.note}>
          {`The bank’s last ${view.months === 0 ? 'twelve' : String(view.months)} ${view.months === 1 ? 'month' : 'months'}${group ? `, beside the ${String(group.banks)} banks of its size (${group.label}) over their latest twelve` : ''}. A new bank stands above its peers’ efficiency ratio for its first years, as the banks opened since 2022 do: it grows into its costs.`}
        </p>
      </Panel>
      <Panel title="Costs beside banks of its size">
        <Figures className={NOTED}>
          <Figure label="Noninterest expense over average assets" value={view.costs.ratio === null ? 'Nothing to measure yet' : share(view.costs.ratio, 2)}>
            <span>{costGroup ? `the middle bank of its size ${share(costGroup.costRatio ?? 0, 2)}, as filed ${share(costGroup.filedCostRatio ?? 0, 2)}` : ''}</span>
          </Figure>
          <Figure label="Efficiency ratio" value={show('ratio', view.own.efficiencyRatio)}>
            <span>{costGroup ? `the middle bank of its size ${share(costGroup.efficiency ?? 0, 1)}, as filed ${share(costGroup.filedEfficiency ?? 0, 1)}` : ''}</span>
          </Figure>
          <Figure label="People for each $1 million of assets" value={view.costs.staffPerMillion === null ? 'Nothing to measure yet' : view.costs.staffPerMillion.toFixed(2)}>
            <span>{costGroup?.staffPerMillion ? `the middle bank of its size ${costGroup.staffPerMillion.toFixed(2)}` : ''}</span>
          </Figure>
          <Figure label="Pay and benefits for each, a year" value={view.costs.payEach === null ? 'Nothing to measure yet' : formatMoney(view.costs.payEach)}>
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
