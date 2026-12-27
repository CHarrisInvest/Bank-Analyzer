/**
 * The orders of a service desk's own (Stage 35, E; treasury, cards, merchant services, programs, client banks, lines of credit, trust,
 * wealth, agencies), which stand beside `DeskPolicy`: each opens under its name with what it does, a form, its projection and its
 * signing; those not open stand under them with the reason. The words of the control in focus are shown where the form is.
 *
 *   <DeskOrders title="Orders for its clients" now signed={...} orders={[{ id, name, says, topic, closed, body: (say) => <Form onSigned={say} /> }]} />
 */
import type { FamilyTopic } from '@denovo/config';
import type { MonthRef } from '@denovo/sim';
import { Panel, cx, SubHeading } from '@denovo/ui';
import { useState, type ReactNode } from 'react';
import { stopOf } from '../../business-words';
import table from '../decision-table.module.css';
import styles from './Businesses.module.css';
import { Stops } from './LineDetail';
import { useSaid } from './use-said';

/** What a control is, what it moves and what it risks, in the family's own words. */
export function FamilyTopicWords({ topic }: { readonly topic: FamilyTopic }) {
  return (
    <section aria-label="What it does" className={styles.explained}>
      <SubHeading>{topic.label}</SubHeading>
      <p>{topic.what}</p>
      <p>{`What it affects: ${topic.affects.map((text) => text.replace(/^./, (first) => first.toLowerCase())).join(', ')}.`}</p>
      <p className={table.muted}>{topic.risks}</p>
      <p className={table.muted}>{topic.peers}</p>
    </section>
  );
}

export interface DeskOrder {
  readonly id: string;
  readonly name: string;
  readonly says: string;
  /** What is explained beside its form: the control in focus. */
  readonly topic: FamilyTopic;
  /** Why it cannot be signed now; null where it can. */
  readonly closed: string | null;
  /** Its form. `onSigned` says that it is signed, and takes the focus. */
  readonly body: (onSigned: () => void) => ReactNode;
}
export function DeskOrders({ title, now, signed, orders }: { readonly title: string; readonly now: MonthRef; /** Whether the engine has an order of these signed for the month. */ readonly signed: boolean; readonly orders: readonly DeskOrder[] }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const { line, done, say } = useSaid(now, signed);
  const open = orders.filter((one) => one.closed === null), shut = orders.filter((one) => one.closed !== null), reasons = [...new Set(shut.map((one) => one.closed ?? ''))];
  if (orders.length === 0) return null;
  return (
    <Panel title={title} flush>
      <div className={done === null ? undefined : styles.signedNote}>{line}</div>
      {open.length > 0 ? (
        <ul className={styles.acts}>
          {open.map((one) => (
            <li key={one.id}>
              <button type="button" className={styles.act} aria-expanded={chosen === one.id} onClick={() => setChosen(chosen === one.id ? null : one.id)}>
                {one.name}
              </button>
              {chosen === one.id ? (
                <div className={styles.actBody}>
                  <p>{one.says}</p>
                  <FamilyTopicWords topic={one.topic} />
                  {one.body(() => {
                    setChosen(null);
                    say(`${one.name}.`);
                  })}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {shut.length > 0 ? (
        <table className={table.table}>
          <thead>
            <tr>
              <th scope="col">Not open now</th>
              <th scope="col">Why not</th>
            </tr>
          </thead>
          <tbody>
            {reasons.map((why) => (
              <tr key={why}>
                <th scope="row" className={table.lead}>
                  {shut.filter((one) => one.closed === why).map((one) => (
                    <span key={one.id} className={styles.said}>
                      {one.name}
                    </span>
                  ))}
                </th>
                <td className={cx(table.prose, styles.reason)}>
                  <Stops stops={[stopOf(why)]} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </Panel>
  );
}
