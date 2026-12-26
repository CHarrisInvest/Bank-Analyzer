/** What the pages of the desks that serve clients for a fee have alike (Stage 35, E7 and E8): the orders each takes beside its terms, among them the handing on of its clients, and its flows, months and trend. */
import { clientsUi, type FamilyTopic } from '@denovo/config';
import type { AssetFlows, ClientMonth, Handing, MonthRef } from '@denovo/sim';
import { Field, Panel, Select, cx } from '@denovo/ui';
import { Fragment, useState, type ReactNode } from 'react';
import { stopOf } from '../../../business-words';
import { monthNameAt } from '../../../figures';
import type { UndatedOrders } from '../../../state/signed';
import { useAsk } from '../../../state/use-ask';
import { useView } from '../../../state/use-view';
import table from '../../decision-table.module.css';
import styles from '../Businesses.module.css';
import { FamilyTrend, FigureTable } from '../FamilyFigures';
import { Stops } from '../LineDetail';
import { useMonthAhead } from '../MonthOrder';
import { SignOrder } from '../Orders';
import { useSaid } from '../use-said';
import { breakEvenText, flowRows, goesText, monthRows, paysText, spanText, successors } from './clients-words';

/** The words of a family's topic, set where the control stands: what it is, what it affects, what it risks, and what other banks show of it. */
export function FamilyTopicWords({ topic }: { readonly topic: FamilyTopic }) {
  return (
    <>
      <p>{topic.what}</p>
      <p>{`What it affects: ${topic.affects.map((text) => text.replace(/^./, (first) => first.toLowerCase())).join(', ')}.`}</p>
      <p className={table.muted}>{topic.risks}</p>
      <p className={table.muted}>{topic.peers}</p>
    </>
  );
}

export interface OwnAct {
  readonly id: string;
  readonly name: string;
  readonly topic: FamilyTopic;
  /** Why it cannot be ordered now; null where it can. */
  readonly why: string | null;
  readonly form: (onSigned: () => void) => ReactNode;
}
/** The orders of a desk's own, each with its words, its projection and its button, and why the rest are not open. */
export function OwnOrders({ business, now, acts }: { readonly business: number; readonly now: MonthRef; readonly acts: readonly OwnAct[] }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const signed = useView((engine) => engine.signedOrders(), []);
  const { line, done, say } = useSaid(now, Boolean(signed?.some((order) => order.id === business && order.key !== 'business' && order.key !== 'entityOrders')));
  const open = acts.filter((act) => act.why === null), shut = acts.filter((act) => act.why !== null);
  return (
    <Panel title="Orders for its clients" flush>
      <div className={done === null ? undefined : styles.signedNote}>{line}</div>
      {open.length > 0 ? (
        <ul className={styles.acts}>
          {open.map((act) => (
            <li key={act.id}>
              <button type="button" className={styles.act} aria-expanded={chosen === act.id} onClick={() => setChosen(chosen === act.id ? null : act.id)}>
                {act.name}
              </button>
              {chosen === act.id ? (
                <div className={styles.actBody}>
                  <FamilyTopicWords topic={act.topic} />
                  {act.form(() => {
                    setChosen(null);
                    say(`${act.name}.`);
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
            {shut.map((act) => (
              <tr key={act.id}>
                <th scope="row" className={table.lead}>
                  {act.name}
                </th>
                <td className={cx(table.prose, styles.reason)}>
                  <Stops stops={[stopOf(act.why ?? '')]} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </Panel>
  );
}

/** Handing its clients to a successor. `kind`: what such companies are called. */
export function HandingForm({ business, now, handing, kind, but = null, onSigned }: { readonly business: number; readonly now: MonthRef; readonly handing: Handing; readonly kind: string; readonly but?: string | null; readonly onSigned: () => void }) {
  const names = successors(kind, but), [to, setTo] = useState(names[0] ?? ''), { cost, key } = handing;
  const order = { [key]: { action: 'transfer', id: business, counterparty: to, cost, clientConsent: true, successorQualified: true } } as UndatedOrders;
  const goes = goesText(useMonthAhead(business, order).value, now);
  return (
    <>
      <p>{clientsUi.handing.says}</p>
      <div className={styles.terms}>
        <Field label={clientsUi.handing.successor}>{(control) => <Select {...control} value={to} onValueChange={setTo} options={names.map((name) => ({ value: name, label: name }))} />}</Field>
      </div>
      <p>{paysText(handing)}</p>
      <p>{clientsUi.handing.states}</p>
      <p role="status" className={goes && !goes.goes ? table.outside : table.muted}>
        {goes ? goes.says : 'Being worked out'}
      </p>
      <SignOrder order={order} sign={clientsUi.handing.sign} onSigned={onSigned} />
    </>
  );
}
export const handingAct = (business: number, now: MonthRef, handing: Handing, kind: string, but?: string | null): OwnAct => ({
  id: 'handing', name: clientsUi.handing.name, topic: clientsUi.topics.handing, why: handing.why,
  form: (onSigned) => <HandingForm business={business} now={now} handing={handing} kind={kind} but={but ?? null} onSigned={onSigned} />,
});

/** What moved clients' assets, in the last month and the last twelve. */
export function Flows({ flows, months, now, title = 'What moved clients’ assets' }: { readonly flows: { readonly last: AssetFlows; readonly year: AssetFlows }; readonly months: readonly ClientMonth[]; readonly now: MonthRef; readonly title?: string }) {
  const last = months.at(-1);
  if (!last) return null;
  return (
    <Panel title={title} flush>
      <FigureTable label={title} last={monthNameAt(now, last.month)} year={spanText(months)} rows={flowRows(flows)} />
    </Panel>
  );
}
/** Its months: what clients paid, what it cost and what was left, with the chart of them and how far it is from covering its costs. */
export function Months({ business, months, over, now }: { readonly business: number; readonly months: readonly ClientMonth[]; readonly over: boolean; readonly now: MonthRef }) {
  const reach = useAsk((engine) => engine.breakEvens(), over || months.length === 0 ? '' : `${String(business)}.${String(now.period)}`, 0).value;
  const last = months.at(-1), pays = breakEvenText(reach?.find((row) => row.id === business));
  if (!last) return null;
  return (
    <Panel title="Its figures" flush>
      <div className={table.noteBlock}>
        {pays ? <p>{`Break-even: ${pays}.`}</p> : null}
        <FamilyTrend label="Income, costs and what is left, month by month" now={now} months={months.map((m) => m.month)} series={[{ label: 'Income', values: months.map((m) => m.kept + m.lending) }, { label: 'Costs', values: months.map((m) => m.people + m.office + m.work) }, { label: 'Left before tax', values: months.map((m) => m.result) }]} />
      </div>
      <FigureTable label="Its figures" last={monthNameAt(now, last.month)} year={spanText(months)} rows={monthRows(months)} />
    </Panel>
  );
}
export function HowItWorks({ points }: { readonly points: readonly { readonly title: string; readonly says: string }[] }) {
  return (
    <Panel title="How it works">
      <dl className={cx(styles.facts, styles.agreed)}>
        {points.map(({ title, says }) => (
          <Fragment key={title}>
            <dt>{title}</dt>
            <dd>{says}</dd>
          </Fragment>
        ))}
      </dl>
    </Panel>
  );
}
