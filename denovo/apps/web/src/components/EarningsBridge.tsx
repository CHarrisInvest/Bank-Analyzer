import type { ImpactView } from '@denovo/sim';
import { formatMoneyFull } from '@denovo/ui';
import styles from './DecisionPage.module.css';

/** A signed amount that keeps its sign beside it at a line’s end. */
const Signed = ({ amount }: { readonly amount: number }) => <span className={styles.whole}>{formatMoneyFull(amount, { signed: true })}</span>;

/** Display the earnings side of each signed change, including reversals. */
export function EarningsBridge({ view }: { readonly view: ImpactView }) {
  const lines = [
    ['netInterestIncome', 'Net interest income', view.netInterestIncome],
    ['provision', 'Provision for credit losses', -view.provision],
    ['noninterestIncome', 'Noninterest income (RI 5)', view.noninterestIncome],
    ['securitiesGains', 'Realized securities gains and losses (RI 6)', view.securitiesGains],
    ['noninterestExpense', 'Operating expenses (RI 7)', -view.noninterestExpense],
    ['incomeTax', 'Income tax', -view.incomeTax],
  ] as const;
  const main = lines.find(([key]) => key === view.driver);
  const summary = main ? (
    <>
      {main[1]} has the largest effect, <Signed amount={main[2]} />.
    </>
  ) : lines.some(([, , value]) => value !== 0) ? 'The changes offset exactly.' : 'All six earnings lines are unchanged.';
  return (
    <>
      <p className={styles.total} role="status">Change in book net income <Signed amount={view.netIncome} />. {summary}</p>
      <p className={styles.muted}>Effects on earnings in dollars. Higher provision, expense or tax reduces profit.</p>
      <dl className={styles.effects} aria-label="Contributions to the change in book net income">
        {lines.map(([key, label, value]) => (
          <div key={key}><dt>{label}</dt><dd><Signed amount={value} /></dd></div>
        ))}
      </dl>
      {view.depositFees !== 0 ? <p>RI 5 includes <Signed amount={view.depositFees} /> from deposit service charges.</p> : null}
      {view.releaseBenefit !== 0 ? <p>Tax includes a change of <Signed amount={view.releaseBenefit} /> in the deferred benefit on valuation allowance release. A release is a one-time credit with no cash receipt.</p> : null}
    </>
  );
}
