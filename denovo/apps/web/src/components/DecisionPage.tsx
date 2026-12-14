import { guidanceConfig } from '@denovo/config';
import { Button, Delta, formatMoney } from '@denovo/ui';
import { useEffect, type ReactNode } from 'react';
import { changeInClosure, forecastResult } from '../forecast-result';
import { monthName } from '../labels';
import { useGame } from '../state/game';
import type { Impact } from '../state/use-impact';
import styles from './DecisionPage.module.css';

export interface DecisionPageProps {
  /** The control the guidance panel explains: a key of the guidance config. */
  readonly topic: string;
  /** Names the topic above its explanation, e.g. "Savings rate". */
  readonly topicLabel: string;
  readonly impact: Impact;
  /** True when the draft differs from what is in force. */
  readonly dirty: boolean;
  /** What stops the draft from being applied, if anything. */
  readonly problem?: string | null;
  /** What the apply button does, e.g. "Set deposit rates". */
  readonly applyLabel: string;
  readonly onApply: () => void;
  readonly onReset: () => void;
  /** What the draft would do that the twelve-month projection does not show (what a hedge does to the measures of interest-rate risk): set under the projection. */
  readonly preview?: ReactNode;
  readonly children: ReactNode;
}

/** One line on what accounts for most of the change in net income. */
const DRIVER_TEXT = {
  netInterestIncome: 'The largest change is in net interest income.',
  provision: 'The largest change is in the provision for credit losses.',
  noninterestExpense: 'The largest change is in noninterest expense.',
  incomeTax: 'The largest change is in income tax.',
  noninterestIncome: 'The largest change is in noninterest income, including fees.',
  securitiesGains: 'The largest change is in realized securities gains and losses.',
} as const;

/** A change in a ratio, in percentage points. */
const points = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value * 100).toFixed(2)} pts`;

function Effect({ label, value, text, good }: { readonly label: string; readonly value: number; readonly text: string; readonly good?: 'up' | 'down' | 'none' }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <Delta value={value} text={text} {...(good ? { good } : {})} />
      </dd>
    </div>
  );
}

/** A screen of controls with its guidance beside it and one action that puts the draft in force. */
export function DecisionPage({ topic, topicLabel, impact, dirty, problem, applyLabel, onApply, onReset, preview, children }: DecisionPageProps) {
  const shell = useGame((s) => s.shell);
  const guidance = guidanceConfig.controls[topic];
  const closed = shell?.status !== 'active';
  const setPendingDraft = useGame((s) => s.setPendingDraft);
  // Continue asks before playing a month over changes that have not been applied.
  const pending = dirty && !closed;
  useEffect(() => {
    setPendingDraft(pending ? applyLabel : null);
    return () => setPendingDraft(null);
  }, [pending, applyLabel, setPendingDraft]);
  const view = closed || impact.pending ? null : impact.view;
  const closure = view?.baseline.failure || view?.changed.failure;
  // Changes too small to show are shown as none.
  const shown = (ratio: number | undefined) => (ratio !== undefined && Math.abs(ratio) >= 0.00005 ? ratio : 0);
  const leverage = shown(view?.leverageRatio);
  const margin = shown(view?.netInterestMargin ?? undefined);
  const liquidity = shown(view?.cashToDeposits);
  return (
    <div className={styles.page}>
      <div className={styles.controls}>
        {children}
        <div className={styles.bar}>
          <p className={styles.barNote} role="status">
            {closed ? 'The bank is closed. Its settings can no longer be changed.' : problem ? problem : dirty ? `Not yet in force. Select ${applyLabel} to apply these changes to ${shell ? monthName(shell.month) : 'the coming month'}.` : 'No changes to apply.'}
          </p>
          <Button onClick={onReset} disabled={!dirty}>
            Discard changes
          </Button>
          <Button variant="primary" onClick={onApply} disabled={!dirty || Boolean(problem) || closed}>
            {applyLabel}
          </Button>
        </div>
      </div>
      <aside className={styles.guide} aria-label="Guidance">
        <h2>{topicLabel}</h2>
        {guidance ? (
          <>
            <p>{guidance.what}</p>
            <h3>What it affects</h3>
            <ul>
              {guidance.affects.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </>
        ) : null}
        <h3>Projected effect of your changes</h3>
        {!dirty ? (
          <p className={styles.muted}>Change a setting to see what it would do over the next 12 months.</p>
        ) : problem ? (
          <p className={styles.muted}>Fix the entry marked on the left to see a projection.</p>
        ) : impact.retry ? (
          <p role="alert">Preview unavailable. <Button onClick={impact.retry}>Retry preview</Button></p>
        ) : !view ? (
          <p className={styles.muted}>{impact.pending ? 'Calculating' : 'No projection is available.'}</p>
        ) : (
          <div>
            {closure ? (
              <>
                <p className={view.changed.failure ? styles.warning : undefined} role="status">
                  {changeInClosure(view.baseline, view.changed)} On the current plan the bank {forecastResult(view.baseline)}. With your changes it {forecastResult(view.changed)}.
                </p>
                <p className={styles.muted}>
                  {view.months === view.baseline.requestedMonths
                    ? `The figures include the closing month and cover all ${view.months} months.`
                    : `Figures cover only the first ${view.months} of ${view.baseline.requestedMonths} months, through the first closure.`}
                </p>
              </>
            ) : (
              <p className={styles.muted}>
                Over the next {view.months} {view.months === 1 ? 'month' : 'months'}, against leaving things as they are.
              </p>
            )}
            <dl className={styles.effects}>
              <Effect label="Net income" good={closure ? 'none' : 'up'} value={view.netIncome} text={formatMoney(view.netIncome, { signed: true })} />
              <Effect label="Net interest income" good={closure ? 'none' : 'up'} value={view.netInterestIncome} text={formatMoney(view.netInterestIncome, { signed: true })} />
              <Effect label="Provision for credit losses" value={view.provision} text={formatMoney(view.provision, { signed: true })} good={closure ? 'none' : 'down'} />
              <Effect label="Loans at the end" value={view.loans} text={formatMoney(view.loans, { signed: true })} good="none" />
              <Effect label="Deposits at the end" value={view.deposits} text={formatMoney(view.deposits, { signed: true })} good="none" />
              <Effect label="Leverage ratio at the end" good={closure ? 'none' : 'up'} value={leverage} text={points(leverage)} />
              <Effect label="Tax-equivalent margin" good={closure || view.netInterestMargin === null ? 'none' : 'up'} value={margin} text={view.netInterestMargin === null ? '—' : points(margin)} />
              <Effect label="Cash to deposits at the end" value={liquidity} text={points(liquidity)} good="none" />
            </dl>
            {view.driver !== 'none' ? <p className={styles.muted}>{DRIVER_TEXT[view.driver]}</p> : null}
          </div>
        )}
        {preview}
        {guidance?.risks ? (
          <>
            <h3>Risks and lags</h3>
            <p>{guidance.risks}</p>
          </>
        ) : null}
      </aside>
    </div>
  );
}
