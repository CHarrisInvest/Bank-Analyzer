import { Button, formatMoney, SegmentedControl } from '@denovo/ui';
import { changeInClosure } from '../forecast-result';
import table from '../screens/decision-table.module.css';
import type { Impact } from '../state/use-impact';
import { BusinessEffect } from './BusinessEffect';
import styles from './DecisionPage.module.css';

const HORIZONS = [
  { value: '1', label: '12 months' },
  { value: '5', label: '5 years' },
];

/** What one order would do, beside the button that signs it: the bank's income, the lines' own results, or why the game would refuse it. For an order that stands on a page without a guidance panel. */
export function OrderProjection({ impact }: { readonly impact: Impact }) {
  const { view, horizon } = impact;
  return (
    <section className={table.stack} aria-label="What it would do">
      {horizon && !impact.refused ? (
        <div className={styles.horizon}>
          <SegmentedControl label="How far ahead" value={String(horizon.years)} onValueChange={(years) => horizon.show(years === '5' ? 5 : 1)} options={HORIZONS} />
        </div>
      ) : null}
      {impact.retry ? (
        <p role="alert">
          The projection is not available. <Button onClick={impact.retry}>Try again</Button>
        </p>
      ) : impact.refused ? (
        <p role="status" className={table.outside}>{`This would be refused. ${impact.refused}`}</p>
      ) : !view ? (
        <p role="status" className={table.muted}>
          {impact.pending ? 'Calculating' : ''}
        </p>
      ) : (
        <>
          {view.baseline.failure || view.changed.failure ? <p className={view.changed.failure ? table.outside : undefined}>{changeInClosure(view.baseline, view.changed)}</p> : null}
          <p role="status">
            {`Over the next ${view.months} ${view.months === 1 ? 'month' : 'months'} the bank’s net income changes by `}
            <span className={styles.whole}>{formatMoney(view.netIncome, { signed: true })}</span>
            {` and its deposits at the end by `}
            <span className={styles.whole}>{formatMoney(view.deposits, { signed: true })}</span>
            {`, against leaving things as they are.`}
          </p>
          {impact.businesses ? <BusinessEffect impact={impact.businesses} /> : null}
        </>
      )}
    </section>
  );
}
