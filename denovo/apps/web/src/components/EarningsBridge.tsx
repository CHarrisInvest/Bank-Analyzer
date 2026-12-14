import type { ImpactView } from '@denovo/sim';
import { formatMoneyFull } from '@denovo/ui';
import styles from './DecisionPage.module.css';

const signed = (amount: number) => formatMoneyFull(amount, { signed: true });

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
  const summary = main
    ? `${main[1]} has the largest effect, ${signed(main[2])}.`
    : lines.some(([, , value]) => value !== 0) ? 'The changes offset exactly.' : 'All six earnings lines are unchanged.';
  return (
    <>
      <p className={styles.total} role="status">Change in book net income {signed(view.netIncome)}. {summary}</p>
      <p className={styles.muted}>Effects on earnings in dollars. Higher provision, expense or tax reduces profit.</p>
      <dl className={styles.effects} aria-label="Contributions to the change in book net income">
        {lines.map(([key, label, value]) => (
          <div key={key}><dt>{label}</dt><dd>{signed(value)}</dd></div>
        ))}
      </dl>
      {view.depositFees !== 0 ? <p>RI 5 includes {signed(view.depositFees)} from deposit service charges.</p> : null}
      {view.releaseBenefit !== 0 ? <p>Tax includes a change of {signed(view.releaseBenefit)} in the deferred benefit on valuation allowance release. A release is a one-time credit with no cash receipt.</p> : null}
    </>
  );
}
