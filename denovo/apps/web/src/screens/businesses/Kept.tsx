import styles from './Businesses.module.css';

/** A sentence whose sums keep their sign at a line's end. */
export const Kept = ({ text }: { readonly text: string }) => <>{text.split(/(−\$[\d,.]*\d)/).map((part, i) => (part.startsWith('−') ? <span key={i} className={styles.sum}>{part}</span> : part))}</>;
