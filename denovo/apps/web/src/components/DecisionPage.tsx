import { economyUiConfig, guidanceConfig, type GuidanceTopic } from '@denovo/config';
import { Button, Delta, formatMoney, SegmentedControl } from '@denovo/ui';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { changeInClosure, forecastResult } from '../forecast-result';
import { BusinessEffect } from './BusinessEffect';
import { EarningsBridge } from './EarningsBridge';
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
  /** What the panel explains where that is no topic of the guidance config: a term of a launch has its words beside its bounds. */
  readonly guidance?: GuidanceTopic | undefined;
  /** What takes the place of the bar that applies and discards, on a screen of several steps. */
  readonly bar?: ReactNode;
  /** Whether leaving or continuing would lose what the player has drafted: where the draft is dirty, unless a screen says otherwise. */
  readonly unsaved?: boolean;
  /** What the draft would do that the twelve-month projection does not show (what a hedge does to the measures of interest-rate risk): set under the projection. */
  readonly preview?: ReactNode;
  readonly children: ReactNode;
}

const HORIZONS = [
  { value: '1', label: '12 months' },
  { value: '5', label: '5 years' },
];

/** What a player does with a page, or to its window. */
const ACTS = ['keydown', 'pointerdown', 'wheel', 'resize'] as const;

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
export function DecisionPage({ topic, topicLabel, impact, dirty, problem, applyLabel, onApply, onReset, guidance: told, bar, unsaved = dirty, preview, children }: DecisionPageProps) {
  const shell = useGame((s) => s.shell);
  const guidance = told ?? guidanceConfig.controls[topic];
  const closed = shell?.status !== 'active';
  const setPendingDraft = useGame((s) => s.setPendingDraft);
  // Continue asks before playing a month over changes that have not been applied.
  const pending = unsaved && !closed;
  useEffect(() => {
    setPendingDraft(pending ? applyLabel : null);
    return () => setPendingDraft(null);
  }, [pending, applyLabel, setPendingDraft]);
  // Applying and discarding disable the button that was pressed, and the focus would fall to the top of the page: the line that says what is left to apply takes it.
  // It stands beside the button and is seen where the page is, which stays there: the browser would scroll from a bar held at the window's foot to its place at the end of the controls.
  const actions = useRef<HTMLDivElement>(null), left = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    if (!dirty && actions.current?.contains(document.activeElement)) left.current?.focus({ preventScroll: true });
  }, [dirty]);
  // On a narrow page, or with larger text, the bar is held nowhere. What goes from over it with the draft, or once the engine has answered, may take the line out of the window.
  // It is brought back only where the player pressed a button of the bar with the line in sight and has done nothing since: a page someone reads is never moved under them.
  useEffect(() => {
    const bar = actions.current, over = bar?.parentElement, page = bar?.closest('main > *');
    if (!bar || !over || !page || typeof ResizeObserver === 'undefined') return;
    let waits = false, tall = over.offsetHeight;
    const inSight = () => {
      const at = left.current?.getBoundingClientRect(), seen = page.getBoundingClientRect();
      return at !== undefined && at.top >= seen.top && at.bottom <= seen.bottom;
    };
    // The press itself comes before the click it makes, and the click before the draft goes.
    const pressed = () => { waits = inSight(); }, acted = () => { waits = false; };
    // The browser scrolls too as the height changes, to hold what is seen in its place, and tells of it before the height is measured below.
    const scrolled = () => { if (over.offsetHeight === tall) waits &&= inSight(); };
    const observer = new ResizeObserver(() => {
      tall = over.offsetHeight;
      if (waits && document.activeElement === left.current && !inSight()) left.current?.scrollIntoView({ block: 'nearest' });
    });
    observer.observe(over);
    bar.addEventListener('click', pressed);
    page.addEventListener('scroll', scrolled);
    for (const act of ACTS) window.addEventListener(act, acted, { capture: true, passive: true });
    return () => {
      observer.disconnect();
      bar.removeEventListener('click', pressed);
      page.removeEventListener('scroll', scrolled);
      for (const act of ACTS) window.removeEventListener(act, acted, { capture: true });
    };
  }, []);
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
        {bar ? <div className={styles.bar}>{bar}</div> : (
          <div className={styles.bar} ref={actions}>
            <p className={styles.barNote} role="status" ref={left} tabIndex={-1}>
              {shell?.status === 'removed' ? 'The board removed the CEO. Settings are read-only.' : closed ? 'The bank is closed. Its settings can no longer be changed.' : problem ? problem : dirty ? `Not yet in force. Select ${applyLabel} to apply these changes to ${shell ? monthName(shell.month) : 'the coming month'}.` : 'No changes to apply.'}
            </p>
            <Button onClick={onReset} disabled={!dirty}>
              Discard changes
            </Button>
            <Button variant="primary" onClick={onApply} disabled={!dirty || Boolean(problem) || closed}>
              {applyLabel}
            </Button>
          </div>
        )}
      </div>
      <aside className={styles.guide} aria-label="Guidance" tabIndex={0}>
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
        {dirty && !problem && !closed && !impact.refused ? <p className={styles.muted}>Draft versus applied settings on the same consensus path. Competition is held fixed and some shocks are excluded.</p> : null}
        {impact.horizon && dirty && !problem && !closed ? (
          <div className={styles.horizon}>
            <SegmentedControl label="How far ahead" value={String(impact.horizon.years)} onValueChange={(years) => impact.horizon?.show(years === '5' ? 5 : 1)} options={HORIZONS} />
          </div>
        ) : null}
        {!dirty ? (
          <p className={styles.muted}>Change a setting to see what it would do over the next 12 months.</p>
        ) : problem ? (
          <p className={styles.muted}>Fix the entry marked on the left to see a projection.</p>
        ) : impact.retry ? (
          <p role="alert">Preview unavailable. <Button onClick={impact.retry}>Retry preview</Button></p>
        ) : impact.refused ? (
          <p role="status" className={styles.warning}>This would be refused. {impact.refused}</p>
        ) : !view ? (
          <p role="status" className={styles.muted}>{impact.pending ? 'Calculating' : 'No projection is available.'}</p>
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
            <EarningsBridge view={view} />
            <dl className={styles.effects}>
              <Effect label="Loans at the end" value={view.loans} text={formatMoney(view.loans, { signed: true })} good="none" />
              <Effect label="Deposits at the end" value={view.deposits} text={formatMoney(view.deposits, { signed: true })} good="none" />
              <Effect label="Leverage ratio at the end" good={closure ? 'none' : 'up'} value={leverage} text={points(leverage)} />
              <Effect label="Annualized tax-equivalent margin" good={closure || view.netInterestMargin === null ? 'none' : 'up'} value={margin} text={view.netInterestMargin === null ? '—' : points(margin)} />
              <Effect label="Cash to deposits at the end" value={liquidity} text={view.hasDepositBase ? points(liquidity) : '—'} good="none" />
            </dl>
            <p className={styles.muted}>Ratios change in percentage points. A dash means a missing base.</p>
            {impact.businesses ? <BusinessEffect impact={impact.businesses} launch={impact.launch ?? null} /> : null}
          </div>
        )}
        {preview}
        {dirty && !closed && !problem && !impact.refused ? (
          <details>
            <summary>Consensus forecast limits</summary>
            <p>{economyUiConfig.notes.forecast}</p>
          </details>
        ) : null}
        {guidance?.peers ? (
          <>
            <h3>Other banks</h3>
            <p>{guidance.peers}</p>
          </>
        ) : null}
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
