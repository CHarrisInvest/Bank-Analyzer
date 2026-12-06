import type { CreditProductView, CreditQualityView } from '@denovo/sim';
import { DataTable, Figure, Figures, Panel, formatMoney, formatMultiple, formatPercent, tableHeight, useUi, type DataColumn } from '@denovo/ui';
import { CREDIT_DRIVER_NAMES, LOAN_FAMILY_NAMES } from '../labels';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import styles from './Markets.module.css';

type Driver = NonNullable<CreditQualityView['drivers']>[number];

const rate = (value: number) => formatPercent(value);
const share = (value: number) => formatPercent(value, { kind: 'ratio' });
const multiple = (value: number) => formatMultiple(value);
const change = (value: number | null) => (value === null ? '' : formatPercent(value, { kind: 'ratio', signed: true }));
/** A change in a rate, in percentage points, signed unless it rounds to nothing. */
function points(value: number | null): string {
  if (value === null) return '';
  const shown = (Math.abs(value) * 100).toFixed(1);
  return `${Number(shown) === 0 ? '' : value < 0 ? '−' : '+'}${shown} points`;
}

/** How each driver's figure is written: a change in a rate in points, a change in a price in percent. */
const inPoints = (id: Driver['id']) => id === 'unemploymentChange' || id === 'unemploymentGap' || id === 'rateRise';

const COLUMNS: readonly DataColumn<CreditProductView>[] = [
  { id: 'name', header: 'Loan type', value: (row) => row.name, width: 250, hideable: false },
  { id: 'family', header: 'Kind', value: (row) => LOAN_FAMILY_NAMES[row.family], width: 180 },
  { id: 'balance', header: 'Balance', kind: 'number', value: (row) => row.balance, format: (v) => formatMoney(v as number), width: 110 },
  { id: 'chargedOff', header: 'Charged off, month', kind: 'number', value: (row) => row.chargedOff, format: (v) => formatMoney(v as number), width: 150, description: 'Net charge-offs in the month just played.' },
  { id: 'expected', header: 'Expected, a year', kind: 'number', value: (row) => row.expectedRate, format: (v) => rate(v as number), width: 140, description: 'What these loans would lose in a year as things stand: the chance of default times the loss on a default, cohort by cohort.', tone: (v, row) => ((v as number) > row.overCycle * 2 ? 'caution' : undefined) },
  { id: 'overCycle', header: 'Over the cycle', kind: 'number', value: (row) => row.overCycle, format: (v) => rate(v as number), width: 130, description: 'What a lender of ordinary standards loses on this kind of loan in a year, over good years and ordinary recessions.' },
  { id: 'severe', header: 'Severe recession', kind: 'number', value: (row) => row.severe, format: (v) => rate(v as number), width: 140, description: 'What such a lender loses in the worst quarter of a severe recession, at a yearly rate.' },
  { id: 'probability', header: 'Chance of default', kind: 'number', value: (row) => row.probability, format: (v) => rate(v as number), width: 144, description: 'The chance that a dollar of these loans defaults within a year.' },
  { id: 'loss', header: 'Loss on a default', kind: 'number', value: (row) => row.lossGivenDefault, format: (v) => share(v as number), width: 144, description: 'The share of a defaulted loan that is lost. For a secured loan it follows what the collateral is now worth against what is still owed.' },
  { id: 'ordinaryLoss', header: 'Loss on a default, ordinary', kind: 'number', value: (row) => row.ordinaryLoss, format: (v) => share(v as number), width: 200, description: 'The share lost on a default of this kind of loan in ordinary times.' },
  { id: 'economy', header: 'Economy', kind: 'number', value: (row) => row.economy, format: (v) => multiple(v as number), width: 104, description: 'What the economy where the bank lends multiplies the odds of default by. 1.00x is an economy at rest.' },
  { id: 'age', header: 'Age of loans', kind: 'number', value: (row) => row.age, format: (v) => multiple(v as number), width: 116, description: 'What the age of the bank’s loans multiplies the odds of default by. New loans default little; the risk peaks one to three years in, later for real estate.' },
  { id: 'terms', header: 'Terms', kind: 'number', value: (row) => row.terms, format: (v) => multiple(v as number), width: 92, description: 'What the standards and pricing the loans were made on multiply the odds of default by. 1.00x is ordinary standards at the market’s rate.' },
  { id: 'exposure', header: 'Draws on lines', kind: 'number', value: (row) => row.exposure, format: (v) => multiple(v as number), width: 128, description: 'For a line of credit: what a borrower draws before defaulting, against ordinary times.' },
];

function Drivers({ view }: { readonly view: CreditQualityView }) {
  if (!view.drivers) {
    return (
      <Panel title="What is moving losses">
        <p className={table.muted}>This game has no simulated economy, so every loan loses as in ordinary times.</p>
      </Panel>
    );
  }
  const { concentration: c } = view;
  return (
    <Panel title="What is moving losses" flush>
      <div className={table.scroll}>
        <table className={table.table}>
          <thead>
            <tr>
              <th scope="col">The economy</th>
              <th scope="col" className={table.num}>
                The nation
              </th>
              {view.local ? (
                <th scope="col" className={table.num}>
                  Where the bank lends
                </th>
              ) : null}
              <th scope="col">What it does</th>
            </tr>
          </thead>
          <tbody>
            {view.drivers.map((driver) => {
              const label = CREDIT_DRIVER_NAMES[driver.id];
              const show = inPoints(driver.id) ? points : change;
              return (
                <tr key={driver.id}>
                  <th scope="row">{label.name(view)}</th>
                  <td className={table.num}>{show(driver.nation)}</td>
                  {view.local ? <td className={table.num}>{driver.bank === null ? 'The same' : show(driver.bank)}</td> : null}
                  <td className={`${table.prose} ${table.muted}`}>{label.effect}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={table.note}>
        Commercial real estate lending is {multiple(c.commercialRealEstate)} total capital (supervisors’ guidance: {multiple(c.commercialRealEstateGuidance)}), and construction and land lending {multiple(c.construction)} (guidance:{' '}
        {multiple(c.constructionGuidance)}). {c.multiple > 1 ? `The bank is past the guidance, so its property loans answer ${multiple(c.multiple)} as sharply to the economy.` : 'Past either, the bank’s property loans answer more sharply to the economy.'}
        {view.local ? '' : ' The figures are the nation’s: this game has no county economies for the bank’s own markets.'}
      </p>
    </Panel>
  );
}

export function CreditQualityScreen() {
  const view = useView((engine) => engine.creditQuality(), []);
  const { density } = useUi();
  if (!view) return null;
  return (
    <div className={styles.page}>
      <Panel title="Credit quality">
        <Figures>
          <Figure label="Loans" value={formatMoney(view.loans)} />
          <Figure label="Net charge-offs, month" value={formatMoney(view.chargedOff)} />
          <Figure label="Net charge-offs, at a yearly rate" value={rate(view.chargeOffRate)} />
          <Figure label="Expected as things stand, a year" value={rate(view.expectedRate)} />
          <Figure label="Over the cycle, for these loans" value={rate(view.overCycle)} />
          <Figure label="Allowance for credit losses" value={`${formatMoney(view.allowance)} (${view.loans > 0 ? share(view.allowance / view.loans) : share(0)} of loans)`} />
        </Figures>
      </Panel>
      <Drivers view={view} />
      <Panel title="By loan type" flush>
        {view.products.length === 0 ? (
          <p className={table.note}>The bank has made no loans yet.</p>
        ) : (
          <DataTable
            label="Credit quality by loan type"
            rows={view.products}
            columns={COLUMNS}
            rowId={(row) => row.id}
            defaultView={{ sort: [{ id: 'balance', desc: true }], hidden: ['family', 'severe', 'ordinaryLoss', 'exposure'], filter: '' }}
            filterPlaceholder="Filter loan types"
            exportName="credit-quality"
            emptyText="No loan type matches the filter."
            height={tableHeight(view.products.length, density)}
          />
        )}
      </Panel>
      <p className={table.muted}>
        A loan that defaults is charged off in the month it defaults, for what its collateral does not cover. The chance of default follows the economy where the bank lends, the age of each loan, and the standards and pricing it was made on; the loss on a default follows
        the worth of the collateral against what is still owed.
      </p>
    </div>
  );
}
