import type { Charter } from '@denovo/config';
import { Seal, formatMoneyFull } from '@denovo/ui';
import { CHARTER_FACTS, CHARTER_NAMES, charterAuthority } from '../../labels';
import styles from './Certificate.module.css';

export interface CertificateProps {
  readonly bankName: string;
  readonly charter: Charter;
  readonly charterNumber: number;
  readonly countyName: string;
  readonly stateName: string;
  /** Capital raised, dollars. */
  readonly capital: number;
  /** The opening date in words. */
  readonly date: string;
}

/** The bank's charter, set as a document: the last thing seen before the doors open. */
export function Certificate({ bankName, charter, charterNumber, countyName, stateName, capital, date }: CertificateProps) {
  return (
    <article className={styles.certificate} aria-label={`Charter of ${bankName}`}>
      <p className={styles.authority}>{charterAuthority(charter, stateName)}</p>
      <h2 className={styles.heading}>Certificate of charter</h2>
      <p className={styles.body}>This certifies that</p>
      <p className={styles.name}>{bankName}</p>
      <p className={styles.body}>
        having raised capital of {formatMoneyFull(capital, { cents: false })} and met every requirement of law, is authorized to carry on the business of banking as a {CHARTER_NAMES[charter].toLowerCase()} from its main office in{' '}
        {countyName}, {stateName}.
      </p>
      <div className={styles.seal}>
        <Seal charter={charterNumber} size={168} label={`Seal of ${bankName}`} />
      </div>
      <dl className={styles.particulars}>
        <div>
          <dt>Charter number</dt>
          <dd>{charterNumber}</dd>
        </div>
        <div>
          <dt>Granted</dt>
          <dd>{date}</dd>
        </div>
        <div>
          <dt>Supervised by</dt>
          <dd>{CHARTER_FACTS[charter].supervisor}</dd>
        </div>
      </dl>
    </article>
  );
}
