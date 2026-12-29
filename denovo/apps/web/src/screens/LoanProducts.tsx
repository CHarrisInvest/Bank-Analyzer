import type { DecisionPatch, DecisionsView } from '@denovo/sim';
import { Checkbox, Panel, formatMoney, formatMoneyFull, formatPercent } from '@denovo/ui';
import { useMemo, useState, type ReactNode } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { BENCHMARK_NAMES, LOAN_FAMILY_NAMES } from '../labels';
import { useDecision, useDraft } from '../state/use-decision';
import { useView } from '../state/use-view';
import { ComesWith } from './businesses/ComesWith';
import { lineOfProduct, type BusinessesView } from './businesses/words';
import { TableScroll } from '../components/TableScroll';
import table from './decision-table.module.css';
import styles from './LoanProducts.module.css';

type Product = DecisionsView['loans'][number];

const MONTHS_PER_YEAR = 12;

/** A span of months in words: whole years where it is whole years. */
function span(months: number): string {
  if (months % MONTHS_PER_YEAR === 0) return months === MONTHS_PER_YEAR ? '1 year' : `${months / MONTHS_PER_YEAR} years`;
  return months === 1 ? '1 month' : `${months} months`;
}

/** The benchmark and what the product pays over or under it, for a borrower of middling credit at market pricing. */
function priced(rate: Product['rate']): string {
  const benchmark = BENCHMARK_NAMES[rate.benchmark];
  if (rate.spread === 0) return benchmark;
  return `${benchmark} ${rate.spread > 0 ? 'plus' : 'less'} ${formatPercent(Math.abs(rate.spread))}`;
}

function rateText(rate: Product['rate']): string {
  switch (rate.type) {
    case 'fixed':
      return `Fixed: ${priced(rate)}`;
    case 'floating':
      return `Floating: ${priced(rate)}`;
    case 'reset':
      return `Fixed ${span(rate.fixedMonths ?? 0)} at a time: ${priced(rate)}`;
    case 'hybrid':
      return `Fixed ${span(rate.fixedMonths ?? 0)}, then adjusts: ${priced(rate)}`;
  }
}

function termText(term: Product['term']): string {
  if (term.balloon) return term.interestOnlyMonths >= term.months ? `Interest only, due in ${span(term.months)}` : `Due in ${span(term.months)}, repaid as over ${span(term.amortMonths)}`;
  if (term.interestOnlyMonths > 0) return `Interest only for ${span(term.interestOnlyMonths)}, then repaid over ${span(term.amortMonths)}`;
  return `Repaid over ${span(term.months)}`;
}

function standing(product: Product, adding: boolean, stopping: boolean): ReactNode {
  if (stopping) return 'Stops when applied';
  if (adding) return `Offered ${span(product.toAdd.leadMonths)} after it is applied`;
  switch (product.status) {
    case 'offered':
      return 'Offered';
    case 'opening':
      return product.opensInMonths === 0 ? 'Offered from the coming month' : `Offered in ${span(product.opensInMonths ?? 0)}`;
    case 'available':
      return 'Not offered';
    case 'business':
      return 'Not open to the bank';
    case 'program':
      return `Comes through ${product.waitsFor ?? 'a partner'}, under Programs`;
    case 'approval':
      return product.approval?.standing === 'applied' ? `${product.approval.label}: applied for, decided in ${span(product.approval.decidedInMonths ?? 0)}` : `${product.waitsFor ?? 'Needs an approval.'} Apply under Programs.`;
    case 'purchase':
      return `Bought on ${product.waitsFor ?? 'the participations market'}, under Participations`;
  }
}

/** `businesses`: for products that come with a line of business, which start and stop with it and not from here; null until the engine has answered. */
function Products({ title, products, businesses, draft, onToggle, onFocus }: { readonly title: string; readonly businesses?: BusinessesView | null; readonly products: readonly Product[]; readonly draft: Readonly<Record<string, boolean>>; readonly onToggle: (product: Product, offer: boolean) => void; readonly onFocus: (product: Product) => void }) {
  if (products.length === 0) return null;
  const lines = businesses !== undefined;
  const choosable = !lines && products.some((p) => p.status === 'offered' || p.status === 'opening' || p.status === 'available');
  return (
    <Panel title={title} flush>
      <TableScroll plain label={`${title}, sideways`}>
        <table className={`${table.table} ${styles.products}`}>
          <colgroup>
            <col className={lines ? styles.brief : styles.name} />
            <col className={lines ? styles.narrow : styles.rate} />
            <col className={lines ? styles.narrow : styles.term} />
            <col className={lines ? styles.amount : styles.balance} />
            <col className={lines ? styles.line : styles.standing} />
            {choosable ? <col className={styles.offer} /> : null}
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Loan type</th>
              <th scope="col">Rate</th>
              <th scope="col">Term</th>
              <th scope="col" className={table.num}>
                Balance
              </th>
              <th scope="col">{lines ? 'Line of business' : 'Standing'}</th>
              {choosable ? <th scope="col">Offer</th> : null}
            </tr>
          </thead>
          <tbody>
            {products.map((p) => {
              const active = p.status === 'offered' || p.status === 'opening';
              const wanted = draft[p.id] ?? active;
              return (
                <tr key={p.id} onFocus={() => onFocus(p)}>
                  <th scope="row" className={`${table.prose} ${table.wrap}`}>
                    <div>{p.name}</div>
                    <div className={table.under}>{p.description}</div>
                  </th>
                  <td className={table.prose}>{rateText(p.rate)}</td>
                  <td className={table.prose}>{termText(p.term)}</td>
                  <td className={table.num} title={formatMoneyFull(p.balance)}>
                    {formatMoney(p.balance)}
                  </td>
                  <td className={table.prose}>{lines ? <ComesWith product={p.id} balance={p.balance} view={businesses} /> : standing(p, wanted && !active, !wanted && active)}</td>
                  {choosable ? (
                    <td>
                      <Checkbox checked={wanted} onCheckedChange={(checked) => onToggle(p, checked)} label={<span className="sr-only">{`Offer ${p.name}`}</span>} />
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableScroll>
    </Panel>
  );
}

/** By loan type id: whether it is to be offered, where that has been chosen here and not yet applied. */
const EMPTY: Readonly<Record<string, boolean>> = {};

function Editor({ view, businesses }: { readonly view: DecisionsView; readonly businesses: BusinessesView | null }) {
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [topic, setTopic] = useState<string>('Loan products');
  const isActive = (p: Product) => p.status === 'offered' || p.status === 'opening';
  const changed = useMemo(() => Object.fromEntries(view.loans.filter((p) => draft[p.id] !== undefined && draft[p.id] !== isActive(p)).map((p) => [p.id, draft[p.id] as boolean])), [draft, view.loans]);
  const patch = useMemo<DecisionPatch | null>(() => (Object.keys(changed).length > 0 ? { loanOffered: changed } : null), [changed]);
  const decision = useDecision(patch, reset);

  const families = [...new Set(view.loans.map((p) => p.family))];
  // Loans a partner sends and parts of loans bought are on the books without the bank offering them: they are listed with what it holds.
  // Those that come with a line of business are offered as long as it is at work, and stand by themselves whether the bank has it or not.
  const own = view.loans.filter((p) => lineOfProduct(p.id) === null), withLine = view.loans.filter((p) => lineOfProduct(p.id) !== null);
  const yours = own.filter(isActive);
  const open = own.filter((p) => p.status === 'available');
  const later = own.filter((p) => p.status === 'business' || p.status === 'program' || p.status === 'approval' || p.status === 'purchase');
  // What the additions in the draft would add to a year's costs: once for each family the bank does not lend in yet.
  const adding = view.loans.filter((p) => changed[p.id] === true);
  const newFamilies = new Map(adding.filter((p) => p.toAdd.annualCost > 0).map((p) => [p.family, p.toAdd.annualCost]));
  const cost = [...newFamilies.values()].reduce((sum, value) => sum + value, 0);
  const lead = view.loans[0]?.toAdd.leadMonths ?? 0;
  const toggle = (p: Product, offer: boolean) => setDraft((d) => ({ ...d, [p.id]: offer }));
  const focus = (p: Product) => setTopic(p.name);

  return (
    <DecisionPage topic="loanOffered" topicLabel={topic} {...decision} applyLabel="Change loan products">
      <p className={table.muted}>
        A product the bank adds is offered {span(lead)} after you decide. Lending in a kind of loan the bank does not make yet also adds the yearly cost of a loan platform for that kind. Stopping a product ends new lending at once, and the loans already made are repaid on their terms.
      </p>
      {adding.length > 0 ? (
        <p className={table.muted} role="status">
          {cost > 0
            ? `Adding ${adding.length === 1 ? 'this product' : `these ${adding.length} products`} brings ${newFamilies.size === 1 ? `${LOAN_FAMILY_NAMES[[...newFamilies.keys()][0] as Product['family']].toLowerCase()} lending` : `${newFamilies.size} kinds of lending`} the bank does not do yet: ${formatMoney(cost)} a year more in data processing, from the coming month.`
            : `Adding ${adding.length === 1 ? 'this product' : `these ${adding.length} products`} adds no platform cost: the bank already lends in ${adding.length === 1 ? 'its kind' : 'their kinds'}.`}
        </p>
      ) : null}
      {families.map((family) => (
        <Products key={`yours-${family}`} title={`${LOAN_FAMILY_NAMES[family]}: offered`} products={yours.filter((p) => p.family === family)} draft={draft} onToggle={toggle} onFocus={focus} />
      ))}
      {families.map((family) => (
        <Products key={`open-${family}`} title={`${LOAN_FAMILY_NAMES[family]}: available to add`} products={open.filter((p) => p.family === family)} draft={draft} onToggle={toggle} onFocus={focus} />
      ))}
      <Products title="With a line of business" products={withLine} businesses={businesses} draft={draft} onToggle={toggle} onFocus={focus} />
      <Products title="Not open to the bank yet" products={later} draft={draft} onToggle={toggle} onFocus={focus} />
      <p className={table.muted}>Rates are for a borrower of middling credit at market pricing. Set what the bank quotes, and to whom it lends, under Pricing and standards.</p>
    </DecisionPage>
  );
}

export function LoanProductsScreen() {
  const view = useView((engine) => engine.decisions(), []);
  const businesses = useView((engine) => engine.businesses(), []);
  return view ? <Editor view={view} businesses={businesses} /> : null;
}
