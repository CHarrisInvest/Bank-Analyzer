/** What the player may order for a business, on its own page: each order that is open now with its words, what follows from it, its projection and its signing; and why the rest are not open. */
import { beyondUsual, businessOrdersUi, guidanceConfig, handoverFacts, handoverFields, handoverHolds, handoverOf, launchForm, type LaunchField } from '@denovo/config';
import type { BusinessAct, OrdersOpen } from '@denovo/sim';
import { Button, Panel, cx } from '@denovo/ui';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { stopOf } from '../../business-words';
import { NumberField } from '../../components/NumberField';
import { OrderProjection } from '../../components/OrderProjection';
import { monthName } from '../../labels';
import { useGame } from '../../state/game';
import { useSigned, type UndatedOrders } from '../../state/signed';
import { useImpact } from '../../state/use-impact';
import { useView } from '../../state/use-view';
import table from '../decision-table.module.css';
import styles from './Businesses.module.css';
import { Stops } from './LineDetail';
import { drawUp, Facts, TermFields, type Changes } from './TermFields';
import { closingTexts, worthOf, worthText } from './terms-words';
import type { Business, BusinessesView } from './words';

const words = businessOrdersUi;
const acts = Object.keys(words.acts) as BusinessAct[];

/** The words of a topic of the guidance config, set where the control stands: what it is, what it affects, and what it risks. */
export function TopicWords({ topic, risks = true }: { readonly topic: string; /** Left out where what follows is told beside it for this very business. */ readonly risks?: boolean }) {
  const told = guidanceConfig.controls[topic];
  if (!told) return null;
  return (
    <>
      <p>{told.what}</p>
      <p>{`What it affects: ${told.affects.map((text) => text.replace(/^./, (first) => first.toLowerCase())).join(', ')}.`}</p>
      {risks ? <p className={table.muted}>{told.risks}</p> : null}
      <p className={table.muted}>{told.peers}</p>
    </>
  );
}

/** One order drawn up: its projection, and the button that signs it. `order` is null while the form holds something to put right. */
export function SignOrder({ order, sign, onSigned }: { readonly order: UndatedOrders | null; readonly sign: string; readonly onSigned: () => void }) {
  const signed = useSigned();
  const submit = useGame((s) => s.submit);
  const month = useGame((s) => s.shell?.month);
  const [busy, setBusy] = useState(false);
  const key = JSON.stringify(order);
  // The same order is the same patch, however often the form is drawn.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const patch = useMemo(() => (order ? signed(order) : null), [signed, key]);
  const impact = useImpact(patch, true);
  if (!month) return null;
  return (
    <>
      {patch ? <OrderProjection impact={impact} /> : null}
      <p>
        <Button
          variant="primary"
          disabled={busy || !patch}
          onClick={() => {
            if (!patch) return;
            setBusy(true);
            void submit(patch)
              .then((result) => (result.ok ? onSigned() : undefined))
              .finally(() => setBusy(false));
          }}
        >
          {`${sign} in ${monthName(month)}`}
        </Button>
      </p>
    </>
  );
}

interface FormProps {
  readonly business: Business;
  readonly open: OrdersOpen;
  readonly onSigned: () => void;
}
const amountOf = (text: string): number | null => {
  const value = Number(text.replace(/[\s,$]/g, ''));
  return text.trim() === '' || !Number.isFinite(value) || value < 1 || value > 1e12 ? null : Math.round(value * 100);
};

function Offer({ business, onSigned }: FormProps) {
  const likely = worthOf(business)?.likely ?? 0;
  const [price, setPrice] = useState(likely > 0 ? Math.round(likely / 100).toLocaleString('en-US') : '');
  const [part, setPart] = useState('100');
  const askingCents = amountOf(price);
  const share = Number(part), partHolds = part.trim() !== '' && share > 0 && share <= 100;
  return (
    <>
      <p>{words.sale.buyer}</p>
      <p>{worthText(business)}</p>
      <div className={styles.terms}>
        <NumberField label="Price asked" prefix="$" value={price} onChange={setPrice} hint="For the part offered, in dollars." error={price !== '' && askingCents === null ? 'Enter an amount of $1 or more.' : undefined} />
        <NumberField label="Part of its customers offered" suffix="%" value={part} onChange={setPart} hint="All of them, or a part." error={partHolds ? undefined : 'Enter a figure over 0% and up to 100%.'} />
      </div>
      <SignOrder order={askingCents !== null && partHolds ? { business: { action: 'offer', id: business.id, askingCents, share: share / 100 } } : null} sign={words.acts.offer.sign} onSigned={onSigned} />
    </>
  );
}

function Handover({ business, open, onSigned }: FormProps) {
  const month = useGame((s) => s.shell?.month);
  const [changes, setChanges] = useState<Changes>({});
  const [told, setTold] = useState<LaunchField | null>(null);
  const proposed = open.handover;
  if (!proposed || !month) return null;
  const { terms, problems } = drawUp(proposed, changes, month.period);
  // The same rule as at a launch: nobody pays less than is usual or claims more, whatever form drew the terms up.
  const wrong = !handoverHolds(terms) ? launchForm.together : beyondUsual(terms, proposed).length > 0 ? launchForm.beyond : null;
  const facts = handoverFacts(terms), given = facts.filter((fact) => fact.given), stated = facts.filter((fact) => !fact.given);
  return (
    <>
      <TermFields terms={terms} fields={handoverFields(terms, proposed)} changes={changes} problems={problems} now={month.period} set={(path, value) => setChanges((all) => ({ ...all, [path]: value }))} explain={setTold} />
      {told ? <p className={table.muted}>{`${told.label}. ${told.what} ${told.risks ?? ''}`.trim()}</p> : null}
      {given.length > 0 ? (
        <section aria-label="What comes with these terms">
          <Facts facts={given} now={month} given />
        </section>
      ) : null}
      {stated.length > 0 ? (
        <section aria-label="What signing states">
          <p>Signing states:</p>
          <Facts facts={stated} now={month} />
        </section>
      ) : null}
      {wrong === null ? null : (
        <p role="alert" className={table.outside}>
          {wrong}
        </p>
      )}
      <SignOrder order={wrong === null && Object.keys(problems).length === 0 ? { business: { action: 'convert', id: business.id, ...handoverOf(terms) } } : null} sign={words.acts.convert.sign} onSigned={onSigned} />
    </>
  );
}

function Closing({ view, business }: { readonly view: BusinessesView; readonly business: Business }) {
  return (
    <div>
      <p>What follows:</p>
      <ul className={styles.stops}>
        {closingTexts(view, business).map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
    </div>
  );
}

/** The orders that are not open, each reason once with the orders it stops. Pure, so that its words are tested at every status a business can have. */
export function NotOpen({ open }: { readonly open: OrdersOpen }) {
  const shut = acts.flatMap((action) => {
    const why = open.acts.find((act) => act.action === action)?.why;
    return why === null || why === undefined ? [] : [{ action, why }];
  });
  if (shut.length === 0) return null;
  const reasons = [...new Set(shut.map((act) => act.why))];
  return (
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
              {shut.filter((act) => act.why === why).map(({ action }) => (
                <span key={action} className={styles.said}>
                  {words.acts[action].name}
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
  );
}

export function BusinessOrders({ view, business }: { readonly view: BusinessesView; readonly business: Business }) {
  const open = useView((engine) => engine.ordersOpen(business.id), [business.id]);
  const month = useGame((s) => s.shell?.month);
  const [chosen, setChosen] = useState<BusinessAct | null>(null);
  const [signed, setSigned] = useState<{ readonly period: number; readonly text: string } | null>(null);
  const said = useRef<HTMLParagraphElement>(null);
  if (!open || !month || business.standing.finished) return null;
  // An approval to be renewed has a panel of its own over this one.
  const offered = acts.filter((action) => action !== 'renew' && open.acts.some((act) => act.action === action && act.why === null));
  const done = signed?.period === month.period ? signed.text : null;
  const onSigned = (action: BusinessAct) => () => {
    setChosen(null);
    setSigned({ period: month.period, text: `Signed for ${monthName(month)}: ${words.acts[action].name}. It stands in the list of orders signed until the month is played.` });
    // The button that signed it is gone with its order: what says so takes the focus.
    requestAnimationFrame(() => said.current?.focus());
  };
  const body: Partial<Record<BusinessAct, ReactNode>> = {};
  for (const action of offered) {
    const props = { business, open, onSigned: onSigned(action) };
    body[action] = action === 'offer' ? <Offer {...props} /> : action === 'convert' ? <Handover {...props} /> : (
      <>
        {action === 'runoff' ? <Closing view={view} business={business} /> : null}
        <SignOrder order={{ business: { action: action as 'restart', id: business.id } }} sign={words.acts[action].sign} onSigned={props.onSigned} />
      </>
    );
  }
  return (
    <Panel title="Orders for this business" flush>
      <p ref={said} tabIndex={-1} role="status" className={done === null ? 'sr-only' : styles.signedNote}>
        {done}
      </p>
      {offered.length > 0 ? (
        <ul className={styles.acts}>
          {offered.map((action) => (
            <li key={action}>
              <button type="button" className={styles.act} aria-expanded={chosen === action} onClick={() => setChosen(chosen === action ? null : action)}>
                {words.acts[action].name}
              </button>
              {chosen === action ? (
                <div className={styles.actBody}>
                  <TopicWords topic={words.acts[action].topic} risks={action !== 'runoff' && action !== 'offer'} />
                  {body[action]}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <NotOpen open={open} />
    </Panel>
  );
}
