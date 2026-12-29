import { Fragment } from 'react';
import styles from './DecisionPage.module.css';

/** A sentence whose signed amounts keep their sign beside them where a line ends. */
export function Whole({ children }: { readonly children: string }) {
  return children.split(/([−+]\$?[\d.,]*\d[KMBT%]?)/).map((part, i) =>
    i % 2 === 1 ? (
      <span key={i} className={styles.whole}>
        {part}
      </span>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}
