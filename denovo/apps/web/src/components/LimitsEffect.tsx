import type { RateLimitView } from '@denovo/sim';
import { change } from '../figures';
import styles from './DecisionPage.module.css';

/** A limit on interest-rate risk as a line names it: the measure, and the size of the move. */
export function rateLimitName(limit: Pick<RateLimitView, 'measure' | 'shock'>): string {
  const points = Math.round(limit.shock * 100);
  return `${limit.measure === 'netInterestIncome' ? 'Net interest income' : 'Economic value of equity'}, ${points} ${points === 1 ? 'point' : 'points'}`;
}

/**
 * What a move in rates would do to each measure the board limits, as things stand and as they
 * would with hedges that are not yet ordered: the worse of a rise and a fall, for each limit.
 * Set in the guidance panel, under the projection.
 */
export function LimitsEffect({ title, note, before, after, pending }: { readonly title: string; readonly note?: string; readonly before: readonly RateLimitView[]; readonly after: readonly RateLimitView[]; readonly pending?: boolean }) {
  return (
    <>
      <h3>{title}</h3>
      {note ? <p className={styles.muted}>{note}</p> : null}
      <dl className={pending ? `${styles.effects} ${styles.stale}` : styles.effects}>
        {before.map((limit, at) => {
          const with_ = after[at] ?? limit;
          return (
            <div key={limit.id}>
              <dt>{rateLimitName(limit)}</dt>
              <dd>{`${change(limit.worst)} to ${change(with_.worst)}${with_.outside ? ', outside' : ''}`}</dd>
            </div>
          );
        })}
      </dl>
    </>
  );
}
