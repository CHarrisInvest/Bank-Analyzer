import { TableScroll } from '../components/TableScroll';
import type { VintageProductView, VintageView } from '@denovo/sim';
import { DataTable, Field, Figure, Figures, Panel, Select, TimeSeriesChart, formatMoney, formatPercent, tableHeight, useUi, type DataColumn, type TimeSeries } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { LOAN_FAMILY_NAMES } from '../labels';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import styles from './Markets.module.css';

const rate = (value: number) => formatPercent(value);
const share = (value: number) => formatPercent(value, { kind: 'ratio' });
/** Years of origination drawn on the chart: the latest few, so that the lines can be told apart. */
const YEARS_DRAWN = 6;

interface VintageRow extends VintageView {
  readonly id: string;
  readonly expected: number;
}

const VINTAGE_COLUMNS: readonly DataColumn<VintageRow>[] = [
  { id: 'made', header: 'Made in', value: (row) => `${row.year} Q${row.quarter}`, width: 110, hideable: false },
  { id: 'age', header: 'Age, quarters', kind: 'number', value: (row) => row.age, width: 124 },
  { id: 'lent', header: 'Lent', kind: 'number', value: (row) => row.made, format: (v) => formatMoney(v as number), width: 110 },
  { id: 'balance', header: 'Still owed', kind: 'number', value: (row) => row.balance, format: (v) => formatMoney(v as number), width: 110 },
  { id: 'rate', header: 'Rate', kind: 'number', value: (row) => row.rate, format: (v) => rate(v as number), width: 90 },
  { id: 'prepaying', header: 'Prepaying, a year', kind: 'number', value: (row) => row.prepaying, format: (v) => rate(v as number), width: 150, description: 'The yearly pace at which what is still owed is being paid off early, as rates stand. Loans at rates above the market’s are refinanced away; loans below it stay.' },
  { id: 'pastDue', header: 'Past due', kind: 'number', value: (row) => row.pastDue, format: (v) => rate(v as number), width: 100, description: 'Of what is still owed, the share that is 30 days late or more, or no longer accruing.' },
  { id: 'lost', header: 'Lost so far', kind: 'number', value: (row) => row.lost, format: (v) => rate(v as number), width: 110, description: 'Of what was lent in the quarter, the share charged off, less what is expected back.', tone: (v, row) => ((v as number) > row.expected * 1.5 && (v as number) > 0.0005 ? 'caution' : undefined) },
  { id: 'expected', header: 'Expected by this age', kind: 'number', value: (row) => row.expected, format: (v) => rate(v as number), width: 170, description: 'What loans made on ordinary standards have lost by this age when the economy runs as it does over the cycle.' },
];

/** The losses of a year's vintages together, by quarter of age: each vintage weighed by what was lent in it, for as long as every one of them has a figure. */
function yearPaths(product: VintageProductView): { year: number; path: number[] }[] {
  const years = [...new Set(product.vintages.map((vintage) => vintage.year))].sort((a, b) => b - a).slice(0, YEARS_DRAWN);
  return years
    .map((year) => {
      const members = product.vintages.filter((vintage) => vintage.year === year);
      const length = Math.min(...members.map((vintage) => vintage.path.length));
      const lent = members.reduce((sum, vintage) => sum + vintage.made, 0);
      const path = Array.from({ length }, (_, q) => (lent > 0 ? members.reduce((sum, vintage) => sum + vintage.made * (vintage.path[q] as number), 0) / lent : 0));
      return { year, path };
    })
    .reverse();
}

function Product({ product }: { readonly product: VintageProductView }) {
  const { density } = useUi();
  const rows = useMemo<VintageRow[]>(() => product.vintages.map((vintage) => ({ ...vintage, id: `${vintage.year}-${vintage.quarter}`, expected: product.expected[vintage.age] ?? 0 })), [product]);
  const years = useMemo(() => yearPaths(product), [product]);
  const length = Math.max(4, ...years.map((entry) => entry.path.length));
  const x = Array.from({ length }, (_, q) => `Quarter ${q + 1}`);
  const pad = (path: readonly number[]) => Array.from({ length }, (_, q) => path[q] ?? null);
  const series: TimeSeries[] = [...years.map((entry, i) => ({ label: `Made in ${entry.year}`, slot: i + 1, values: pad(entry.path) })), { label: 'Expected at ordinary standards', slot: 0, values: pad(product.expected.slice(0, length)), dashed: true }];
  const lent = product.vintages.reduce((sum, vintage) => sum + vintage.made, 0) + (product.older?.made ?? 0);
  return (
    <>
      <Panel title={product.name}>
        <Figures>
          <Figure label="Kind" value={LOAN_FAMILY_NAMES[product.family]} />
          <Figure label="Owed" value={formatMoney(product.balance)} />
          <Figure label="Lent since the bank opened" value={formatMoney(lent)} />
          <Figure label="Average rate" value={rate(product.rate)} />
          <Figure label="The market’s rate today, for middling credit" value={rate(product.marketRate)} />
          <Figure label="Prepaying, a year" value={product.answersToRates ? `${rate(product.prepaying)} (${rate(product.prepayingAtRest)} when its rates match the market’s)` : rate(product.prepaying)} />
          <Figure label="Average age of what is owed" value={`${(product.ageMonths / 12).toFixed(1)} years`} />
        </Figures>
      </Panel>
      <Panel title="By credit tier" flush>
        <TableScroll>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Tier</th>
                <th scope="col" className={table.num}>
                  Owed
                </th>
                <th scope="col" className={table.num}>
                  Share
                </th>
                <th scope="col" className={table.num}>
                  Rate
                </th>
                <th scope="col" className={table.num}>
                  Past due
                </th>
              </tr>
            </thead>
            <tbody>
              {product.tiers.map((tier) => (
                <tr key={tier.label}>
                  <th scope="row">
                    {tier.label} <span className={table.muted}>{tier.name}</span>
                  </th>
                  <td className={table.num}>{formatMoney(tier.balance)}</td>
                  <td className={table.num}>{share(tier.share)}</td>
                  <td className={table.num}>{tier.balance > 0 ? rate(tier.rate) : ''}</td>
                  <td className={table.num}>{tier.balance > 0 ? rate(tier.pastDue) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
      <Panel title="Losses by year made">
        <TimeSeriesChart
          label={`${product.name}: share of what was lent that has been lost, by quarters since the loans were made`}
          x={x}
          series={series}
          format={(value) => formatPercent(value)}
          xHeader="Quarters since the loans were made"
          baseline={0}
          note="Each line is the loans made in one year, followed from the quarter they were made. A line above the dashed one is losing more than loans made on ordinary standards do over the cycle: looser standards, a rate above the market’s, or a worse economy."
        />
      </Panel>
      <Panel title="By quarter made" flush>
        <DataTable label={`${product.name} by quarter made`} rows={rows} columns={VINTAGE_COLUMNS} rowId={(row) => row.id} defaultView={{ sort: [{ id: 'made', desc: true }], hidden: [], filter: '' }} filterPlaceholder="Filter quarters" exportName={`vintages-${product.id}`} emptyText="No quarter matches the filter." height={tableHeight(Math.min(rows.length, 12), density)} />
        {product.older ? (
          <p className={table.note}>
            Loans older than these, kept together: {formatMoney(product.older.balance)} still owed of {formatMoney(product.older.made)} lent, {rate(product.older.lost)} of it lost.
          </p>
        ) : null}
      </Panel>
    </>
  );
}

export function PortfolioScreen() {
  const view = useView((engine) => engine.vintages(), []);
  const [chosen, setChosen] = useState<string | null>(null);
  if (!view) return null;
  if (view.products.length === 0) {
    return (
      <Panel title="Portfolio and vintages">
        <p className={table.muted}>The bank has made no loans yet. Each kind of loan appears here from the quarter the bank first makes one.</p>
      </Panel>
    );
  }
  // The product last chosen, while the bank still has it; otherwise the one most is owed on.
  const largest = view.products.reduce((best, product) => (product.balance > best.balance ? product : best), view.products[0] as VintageProductView);
  const product = view.products.find((entry) => entry.id === chosen) ?? largest;
  return (
    <div className={styles.page}>
      <Panel title="Portfolio and vintages">
        <div className={table.inlineField}>
          <Field label="Loan type" hint="Every kind of loan the bank has made.">
            {(props) => <Select {...props} value={product.id} onValueChange={setChosen} options={view.products.map((entry) => ({ value: entry.id, label: `${entry.name} (${formatMoney(entry.balance)})` }))} />}
          </Field>
        </div>
      </Panel>
      <Product product={product} />
    </div>
  );
}
