/** The order that hands the customers of a closing desk to another company (Stage 35, E; every service desk has one): to whom, and what the bank pays for the move, no less than it usually costs. */
import { formatMoney, formatMoneyFull, Field, Select } from '@denovo/ui';
import { useState } from 'react';
import { NumberField } from '../../components/NumberField';
import type { UndatedOrders } from '../../state/signed';
import table from '../decision-table.module.css';
import styles from './Businesses.module.css';
import { SignOrder } from './Orders';

/** A sum as typed, in cents, or what is wrong with it: never less than the usual one. */
export function readSum(text: string | null, usual: number): { readonly cents: number; readonly problem?: string } {
  const cents = text === null ? usual : text.trim() === '' ? NaN : Math.round(Number(text.replace(/[\s,$]/g, '')) * 100);
  return cents >= usual && cents <= 1e13 ? { cents } : { cents: usual, problem: `Enter ${formatMoneyFull(usual / 100, { cents: false })} or more, what it usually costs.` };
}

export function HandoverForm({ companies, customers, usual, noun, order, sign, onSigned }: {
  /** Whom they may go to: one alone where the agreement names it. */
  readonly companies: readonly { readonly value: string; readonly label: string }[];
  readonly customers: number;
  /** Cents. */
  readonly usual: number;
  readonly noun: string;
  readonly order: (counterparty: string, cents: number) => UndatedOrders;
  readonly sign: string;
  readonly onSigned: () => void;
}) {
  const [to, setTo] = useState(companies[0]?.value ?? ''), [paid, setPaid] = useState<string | null>(null), { cents, problem } = readSum(paid, usual);
  return (
    <div className={table.stack}>
      <div className={styles.terms}>
        {companies.length > 1 ? <Field label="Company">{(control) => <Select {...control} value={to} onValueChange={setTo} options={companies} />}</Field> : <p>{`They go to ${companies[0]?.label ?? 'the company named'}, as the agreement has it.`}</p>}
        <NumberField label="Paid for the move" prefix="$" value={paid ?? (usual / 100).toLocaleString('en-US')} onChange={setPaid} hint={`At least ${formatMoney(usual / 100)}, what moving ${Math.ceil(customers).toLocaleString('en-US')} ${noun} usually costs.`} error={problem} />
      </div>
      <SignOrder order={problem ? null : order(to, cents)} sign={sign} onSigned={onSigned} />
    </div>
  );
}
