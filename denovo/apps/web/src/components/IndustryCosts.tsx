import { TableScroll } from './TableScroll';
import type { IndustryCostsView } from '@denovo/sim';
import { Panel, cx, formatMoney, formatNumber } from '@denovo/ui';
import { share } from '../figures';
import table from '../screens/decision-table.module.css';

const ratio = (value: number | null, decimals = 1) => (value === null ? '' : share(value, decimals));

/** The other banks' costs by size beside what the banks of each size filed (13 §1, 14 §4.4): Bank > KPIs and Industry > Peer group. `mark` is the size group the player's bank is in. */
export function IndustryCostsPanel({ view, mark }: { readonly view: IndustryCostsView; readonly mark?: number }) {
  return (
    <Panel title="The other banks’ costs by size" flush>
      <TableScroll>
        <table className={cx(table.table, table.wrapHead)}>
          <thead>
            <tr>
              <th scope="col">Size</th>
              <th scope="col" className={table.num}>
                Banks
              </th>
              <th scope="col" className={table.num}>
                Efficiency ratio, middle bank
              </th>
              <th scope="col" className={table.num}>
                As filed
              </th>
              <th scope="col" className={table.num}>
                Costs over assets
              </th>
              <th scope="col" className={table.num}>
                As filed
              </th>
              <th scope="col" className={table.num}>
                FTE per $1 million
              </th>
              <th scope="col" className={table.num}>
                Pay each, a year
              </th>
            </tr>
          </thead>
          <tbody>
            {view.groups.map((group, g) => (
              <tr key={group.label} className={g === mark ? table.own : undefined}>
                <th scope="row">{g === mark ? `${group.label}, your bank’s` : group.label}</th>
                <td className={table.num}>{formatNumber(group.banks)}</td>
                <td className={table.num}>{ratio(group.efficiency)}</td>
                <td className={table.num}>{ratio(group.filedEfficiency)}</td>
                <td className={table.num}>{ratio(group.costRatio, 2)}</td>
                <td className={table.num}>{ratio(group.filedCostRatio, 2)}</td>
                <td className={table.num}>{group.staffPerMillion === null ? '' : group.staffPerMillion.toFixed(2)}</td>
                <td className={table.num}>{group.payEach === null ? '' : formatMoney(group.payEach)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      <p className={table.note}>
        {`Medians cover banks with filings. Current figures use the latest twelve months and current size. Filed figures use starting size and a year of filings. Efficiency uses book interest income net of interest expense, plus noninterest income. Every open bank together spends ${formatMoney(view.salaries)} a year on its ${formatNumber(Math.round(view.employees))} people, ${formatMoney(view.premises)} on premises, ${formatMoney(view.marketing)} on marketing and ${formatMoney(view.other)} on the rest; pay has risen ${share(view.pay - 1, 1)} and prices ${share(view.prices - 1, 1)} since the start.`}
      </p>
    </Panel>
  );
}
